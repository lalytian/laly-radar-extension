import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { BrowserToolsPermissionCard } from '../src/features/browser-tools/BrowserToolsPermissionCard';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AUTO_FREEZE_MINUTES_OPTIONS,
  BROWSER_TOOLS_OPTIONAL_PERMISSIONS,
  DEFAULT_TAB_FREEZER_PREFS,
  TAB_ACTIVITY_STORAGE_KEY,
  TAB_FREEZER_PREFS_STORAGE_KEY,
  checkBrowserToolsPermissions,
  evaluateTabProtection,
  extractTabHostname,
  formatIdleDuration,
  hasBrowserToolsPermissionsApi,
  hasTabGroupsPermission,
  hasTabsPermission,
  isRestrictedTabUrl,
  loadTabActivityMap,
  loadTabFreezerPrefs,
  matchesWhitelistDomain,
  normalizeWhitelistDomain,
  requestBrowserToolsPermissions,
  sanitizeTabActivityMap,
  sanitizeTabFreezerPrefs,
  saveTabActivityMap,
  saveTabFreezerPrefs,
  subscribeBrowserToolsPermissionChanges,
} from '../src/features/browser-tools';
import { storageRemove } from '../src/lib/cache';

function createEventMock<T extends (...args: never[]) => void>() {
  const listeners = new Set<T>();
  return {
    addListener: vi.fn((fn: T) => {
      listeners.add(fn);
    }),
    removeListener: vi.fn((fn: T) => {
      listeners.delete(fn);
    }),
    emit: (...args: Parameters<T>) => {
      for (const fn of [...listeners]) {
        fn(...args);
      }
    },
    size: () => listeners.size,
  };
}

describe('browser-tools/permissions', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('returns safe false defaults when chrome.permissions API is unavailable', async () => {
    vi.stubGlobal('chrome', undefined);
    expect(hasBrowserToolsPermissionsApi()).toBe(false);
    expect(await hasTabsPermission()).toBe(false);
    expect(await hasTabGroupsPermission()).toBe(false);
    expect(await checkBrowserToolsPermissions()).toEqual({
      tabs: false,
      tabGroups: false,
      granted: false,
    });
    expect(await requestBrowserToolsPermissions()).toEqual({
      tabs: false,
      tabGroups: false,
      granted: false,
    });
    const unsub = subscribeBrowserToolsPermissionChanges(() => {});
    expect(() => unsub()).not.toThrow();
  });

  it('checks combined and partial permission states independently of bookmarks', async () => {
    const granted = new Set<string>(['tabs']);
    const contains = vi.fn(async ({ permissions }: { permissions: string[] }) =>
      permissions.every((p) => granted.has(p))
    );
    const request = vi.fn(async () => false);
    vi.stubGlobal('chrome', {
      permissions: { contains, request },
    });

    expect(hasBrowserToolsPermissionsApi()).toBe(true);
    expect(await hasTabsPermission()).toBe(true);
    expect(await hasTabGroupsPermission()).toBe(false);
    expect(await checkBrowserToolsPermissions()).toEqual({
      tabs: true,
      tabGroups: false,
      granted: false,
    });

    granted.add('tabGroups');
    expect(await checkBrowserToolsPermissions()).toEqual({
      tabs: true,
      tabGroups: true,
      granted: true,
    });

    granted.delete('tabs');
    expect(await checkBrowserToolsPermissions()).toEqual({
      tabs: false,
      tabGroups: true,
      granted: false,
    });
  });

  it('handles contains() errors gracefully without throwing', async () => {
    vi.stubGlobal('chrome', {
      permissions: {
        contains: vi.fn(async () => {
          throw new Error('permission check error');
        }),
        request: vi.fn(),
      },
    });

    expect(await hasTabsPermission()).toBe(false);
    expect(await hasTabGroupsPermission()).toBe(false);
    expect(await checkBrowserToolsPermissions()).toEqual({
      tabs: false,
      tabGroups: false,
      granted: false,
    });
  });

  it('invokes chrome.permissions.request synchronously before any await and handles accept/deny/reject', async () => {
    let resolveRequest!: (val: boolean) => void;
    const request = vi.fn(
      (_perms: { permissions: string[] }) =>
        new Promise<boolean>((resolve) => {
          resolveRequest = resolve;
        })
    );
    const contains = vi.fn(async ({ permissions }: { permissions: string[] }) =>
      permissions.length === 1 && permissions[0] === 'tabs'
    );

    vi.stubGlobal('chrome', {
      permissions: { contains, request },
    });

    const pending = requestBrowserToolsPermissions();
    // Must be called synchronously in the same tick before any microtask/await
    expect(request).toHaveBeenCalledTimes(1);
    expect(request).toHaveBeenCalledWith({
      permissions: [...BROWSER_TOOLS_OPTIONAL_PERMISSIONS],
    });
    const firstArg = request.mock.calls[0]?.[0];
    expect(Array.isArray(firstArg?.permissions)).toBe(true);

    resolveRequest(true);
    expect(await pending).toEqual({ tabs: true, tabGroups: true, granted: true });

    // Denial falls back to re-checking actual partial permissions
    request.mockImplementationOnce(async () => false);
    expect(await requestBrowserToolsPermissions()).toEqual({
      tabs: true,
      tabGroups: false,
      granted: false,
    });

    // Rejection falls back to re-checking actual permissions without throwing
    request.mockImplementationOnce(async () => {
      throw new Error('User gesture required');
    });
    expect(await requestBrowserToolsPermissions()).toEqual({
      tabs: true,
      tabGroups: false,
      granted: false,
    });
  });

  it('subscribes only to tabs/tabGroups/empty permission events and cleans up listeners', () => {
    const onAdded = createEventMock<(perms: { permissions?: string[] }) => void>();
    const onRemoved = createEventMock<(perms: { permissions?: string[] }) => void>();
    vi.stubGlobal('chrome', {
      permissions: { onAdded, onRemoved },
    });

    const onChange = vi.fn();
    const unsub = subscribeBrowserToolsPermissionChanges(onChange);
    expect(onAdded.size()).toBe(1);
    expect(onRemoved.size()).toBe(1);

    // Unrelated permissions (bookmarks/favicon) must NOT fire browser-tools change callback
    onAdded.emit({ permissions: ['bookmarks', 'favicon'] });
    onRemoved.emit({ permissions: ['bookmarks'] });
    expect(onChange).toHaveBeenCalledTimes(0);

    // Target permissions or empty/unspecified permissions fire callback
    onAdded.emit({ permissions: ['tabs'] });
    onRemoved.emit({ permissions: ['tabGroups'] });
    onAdded.emit({});
    expect(onChange).toHaveBeenCalledTimes(3);

    unsub();
    expect(onAdded.size()).toBe(0);
    expect(onRemoved.size()).toBe(0);
  });
});

describe('browser-tools/activity', () => {
  beforeEach(async () => {
    await storageRemove(TAB_ACTIVITY_STORAGE_KEY);
  });

  afterEach(async () => {
    vi.unstubAllGlobals();
    await storageRemove(TAB_ACTIVITY_STORAGE_KEY);
  });

  it('classifies restricted URLs and allows http/https/file URLs', () => {
    expect(isRestrictedTabUrl(undefined)).toBe(true);
    expect(isRestrictedTabUrl(null)).toBe(true);
    expect(isRestrictedTabUrl('')).toBe(true);
    expect(isRestrictedTabUrl('   ')).toBe(true);
    expect(isRestrictedTabUrl('https://example.com\n')).toBe(false); // trimmed
    expect(isRestrictedTabUrl('https://example.com/\x00bad')).toBe(true);
    expect(isRestrictedTabUrl('chrome://discards/')).toBe(true);
    expect(isRestrictedTabUrl('CHROME://settings')).toBe(true);
    expect(isRestrictedTabUrl('chrome-extension://abcdef/sidepanel.html')).toBe(true);
    expect(isRestrictedTabUrl('chrome-untrusted://media-app/')).toBe(true);
    expect(isRestrictedTabUrl('chrome-search://local-ntp/')).toBe(true);
    expect(isRestrictedTabUrl('about:blank')).toBe(true);
    expect(isRestrictedTabUrl('edge://settings')).toBe(true);
    expect(isRestrictedTabUrl('devtools://devtools/bundled/inspector.html')).toBe(true);
    expect(isRestrictedTabUrl('view-source:https://example.com')).toBe(true);
    expect(isRestrictedTabUrl('javascript:void(0)')).toBe(true);
    expect(isRestrictedTabUrl('data:text/html,hi')).toBe(true);

    expect(isRestrictedTabUrl('https://example.com/path')).toBe(false);
    expect(isRestrictedTabUrl('http://localhost:3000')).toBe(false);
    expect(isRestrictedTabUrl('file:///tmp/test.html')).toBe(false);
  });

  it('extracts lowercase hostnames preserving www. and stripping ports', () => {
    expect(extractTabHostname('https://WWW.GitHub.com:443/org/repo?x=1')).toBe('www.github.com');
    expect(extractTabHostname('http://LocalHost:5173/test')).toBe('localhost');
    expect(extractTabHostname('chrome://extensions')).toBe('');
    expect(extractTabHostname('file:///Users/test/a.html')).toBe('');
    expect(extractTabHostname('not a url')).toBe('');
    expect(extractTabHostname(undefined)).toBe('');
  });

  it('formats idle durations across boundaries in zh and en', () => {
    const now = 1_700_000_000_000;
    expect(formatIdleDuration(undefined, now, 'zh')).toBe('—');
    expect(formatIdleDuration(0, now, 'en')).toBe('—');
    expect(formatIdleDuration(Number.NaN, now, 'en')).toBe('—');
    expect(formatIdleDuration(now + 5_000, now, 'zh')).toBe('刚刚');
    expect(formatIdleDuration(now + 5_000, now, 'en')).toBe('Just now');
    expect(formatIdleDuration(now - 30_000, now, 'zh')).toBe('刚刚');
    expect(formatIdleDuration(now - 30_000, now, 'en')).toBe('Just now');
    expect(formatIdleDuration(now - 5 * 60_000, now, 'zh')).toBe('5 分钟');
    expect(formatIdleDuration(now - 5 * 60_000, now, 'en')).toBe('5m');
    expect(formatIdleDuration(now - 3 * 60 * 60_000, now, 'zh')).toBe('3 小时');
    expect(formatIdleDuration(now - 3 * 60 * 60_000, now, 'en')).toBe('3h');
    expect(formatIdleDuration(now - 2 * 24 * 60 * 60_000, now, 'zh')).toBe('2 天');
    expect(formatIdleDuration(now - 2 * 24 * 60 * 60_000, now, 'en')).toBe('2d');
  });

  it('sanitizes and persists tab activity maps', async () => {
    expect(sanitizeTabActivityMap(null)).toEqual({});
    expect(sanitizeTabActivityMap([1, 2])).toEqual({});
    expect(
      sanitizeTabActivityMap({
        '0': 1000,
        '-1': 1000,
        abc: 1000,
        '12': -5,
        '13': Number.NaN,
        '14': '1000',
        '15': 1700000000123.9,
      })
    ).toEqual({
      '15': 1700000000123,
    });

    await saveTabActivityMap({ '101': 1_700_000_000_000.4, invalid: 123 } as Record<string, number>);
    expect(await loadTabActivityMap()).toEqual({ '101': 1_700_000_000_000 });

    vi.stubGlobal('chrome', {
      storage: {
        local: {
          get: vi.fn(async () => {
            throw new Error('Transient storage read failure');
          }),
          set: vi.fn(async () => {}),
        },
      },
    });
    expect(await loadTabActivityMap()).toEqual({});
  });
});

describe('browser-tools/protection', () => {
  beforeEach(async () => {
    await storageRemove(TAB_FREEZER_PREFS_STORAGE_KEY);
  });

  afterEach(async () => {
    vi.unstubAllGlobals();
    await storageRemove(TAB_FREEZER_PREFS_STORAGE_KEY);
  });

  it('normalizes and matches whitelist domains with dot-boundary safety', () => {
    expect(normalizeWhitelistDomain(' https://*.GitHub.com:443/docs?a=1 ')).toBe('github.com');
    expect(normalizeWhitelistDomain('.docs.example.com/path')).toBe('docs.example.com');
    expect(normalizeWhitelistDomain('[::1]:8080')).toBe('[::1]');
    expect(normalizeWhitelistDomain('ftp://example.com')).toBe('');
    expect(normalizeWhitelistDomain('*.')).toBe('');
    expect(normalizeWhitelistDomain('.')).toBe('');
    expect(normalizeWhitelistDomain('*')).toBe('');
    expect(normalizeWhitelistDomain('bad host.com')).toBe('');
    expect(normalizeWhitelistDomain('a.*.b.com')).toBe('');
    expect(normalizeWhitelistDomain('[:::a]')).toBe('');
    expect(normalizeWhitelistDomain('example.com:99999')).toBe('');
    expect(normalizeWhitelistDomain('example.com:0')).toBe('');
    expect(normalizeWhitelistDomain('https://example.com:99999')).toBe('');
    expect(normalizeWhitelistDomain('foo:8080:9090')).toBe('');
    expect(normalizeWhitelistDomain('example.com:')).toBe('');
    expect(normalizeWhitelistDomain('https://example.com:')).toBe('');
    expect(normalizeWhitelistDomain('[::1]:8080:9090')).toBe('');

    expect(matchesWhitelistDomain('github.com', 'github.com')).toBe(true);
    expect(matchesWhitelistDomain('docs.github.com', 'github.com')).toBe(true);
    expect(matchesWhitelistDomain('Docs.GitHub.COM', ' https://*.github.com:443/path ')).toBe(true);
    expect(matchesWhitelistDomain('mygithub.com', 'github.com')).toBe(false);
    expect(matchesWhitelistDomain('example.com', '.')).toBe(false);
    expect(matchesWhitelistDomain('example.com', '*')).toBe(false);
    expect(matchesWhitelistDomain('', 'example.com')).toBe(false);
  });

  it('evaluates tab protection in exact priority order: active > pinned > audible > system > locked > whitelist > null', () => {
    const prefs = {
      lockedTabIds: [42],
      domainWhitelist: ['github.com'],
    };

    expect(
      evaluateTabProtection(
        { id: 42, active: true, pinned: true, audible: true, url: 'chrome://discards' },
        prefs
      )
    ).toBe('active');
    expect(
      evaluateTabProtection(
        { id: 42, active: false, pinned: true, audible: true, url: 'chrome://discards' },
        prefs
      )
    ).toBe('pinned');
    expect(
      evaluateTabProtection(
        { id: 42, active: false, pinned: false, audible: true, url: 'chrome://discards' },
        prefs
      )
    ).toBe('audible');
    expect(
      evaluateTabProtection(
        { id: 42, active: false, pinned: false, audible: false, url: 'chrome://discards' },
        prefs
      )
    ).toBe('system');
    expect(
      evaluateTabProtection(
        { id: 42, active: false, pinned: false, audible: false, url: 'https://docs.github.com' },
        prefs
      )
    ).toBe('locked');
    expect(
      evaluateTabProtection(
        { id: 99, active: false, pinned: false, audible: false, url: 'https://docs.github.com' },
        prefs
      )
    ).toBe('whitelist');
    expect(
      evaluateTabProtection(
        { id: 99, active: false, pinned: false, audible: false, url: 'https://mygithub.com' },
        prefs
      )
    ).toBeNull();
  });

  it('sanitizes and persists TabFreezerPrefs cleanly', async () => {
    expect(AUTO_FREEZE_MINUTES_OPTIONS).toEqual([0, 5, 15, 30, 60]);
    expect(DEFAULT_TAB_FREEZER_PREFS).toEqual({
      autoFreezeMinutes: 0,
      lockedTabIds: [],
      domainWhitelist: [],
    });

    expect(
      sanitizeTabFreezerPrefs({
        autoFreezeMinutes: 99,
        lockedTabIds: [12, 12, -3, 1.5, '9', 25],
        domainWhitelist: [' https://GitHub.com/foo ', 'github.com', '*', 'docs.example.com:8443'],
      })
    ).toEqual({
      autoFreezeMinutes: 0,
      lockedTabIds: [12, 25],
      domainWhitelist: ['github.com', 'docs.example.com'],
    });

    const saved = await saveTabFreezerPrefs({
      autoFreezeMinutes: 15,
      lockedTabIds: [7, 7, 9],
      domainWhitelist: ['*.LalyVIP.com', 'lalyvip.com'],
    });
    expect(saved).toEqual({
      autoFreezeMinutes: 15,
      lockedTabIds: [7, 9],
      domainWhitelist: ['lalyvip.com'],
    });
    expect(await loadTabFreezerPrefs()).toEqual(saved);
  });

  it('propagates chrome.storage.local.set rejections from saveTabFreezerPrefs (GAP-10)', async () => {
    vi.stubGlobal('chrome', {
      storage: {
        local: {
          set: vi.fn(async () => {
            throw new Error('QUOTA_BYTES quota exceeded');
          }),
        },
      },
    });

    await expect(
      saveTabFreezerPrefs({
        autoFreezeMinutes: 30,
        lockedTabIds: [],
        domainWhitelist: [],
      })
    ).rejects.toThrow(/QUOTA_BYTES/);
  });
});

describe('browser-tools/BrowserToolsPermissionCard', () => {
  it('renders required data-testids, busy/error states, bilingual copy, and featureFocus variants', () => {
    const noop = () => {};

    const zhStashHtml = renderToStaticMarkup(
      React.createElement(BrowserToolsPermissionCard, {
        lang: 'zh',
        busy: false,
        error: null,
        onGrant: noop,
        featureFocus: 'stash',
      })
    );
    expect(zhStashHtml).toContain('data-testid="browser-tools-permission-card"');
    expect(zhStashHtml).toContain('data-testid="browser-tools-grant-btn"');
    expect(zhStashHtml).not.toContain('data-testid="browser-tools-permission-error"');
    expect(zhStashHtml).toContain('标签收纳箱');
    expect(zhStashHtml).toContain('授权连接');
    expect(zhStashHtml).not.toContain('disabled=""');

    const enFreezerBusyErrorHtml = renderToStaticMarkup(
      React.createElement(BrowserToolsPermissionCard, {
        lang: 'en',
        busy: true,
        error: 'User declined permission prompt',
        onGrant: noop,
        featureFocus: 'freezer',
      })
    );
    expect(enFreezerBusyErrorHtml).toContain('data-testid="browser-tools-permission-card"');
    expect(enFreezerBusyErrorHtml).toContain('data-testid="browser-tools-permission-error"');
    expect(enFreezerBusyErrorHtml).toContain('User declined permission prompt');
    expect(enFreezerBusyErrorHtml).toContain('Tab Freezer');
    expect(enFreezerBusyErrorHtml).toContain('Requesting…');
    expect(enFreezerBusyErrorHtml).toContain('disabled=""');

    const enDefaultHtml = renderToStaticMarkup(
      React.createElement(BrowserToolsPermissionCard, {
        lang: 'en',
        busy: false,
        error: null,
        onGrant: noop,
      })
    );
    expect(enDefaultHtml).toContain('Connect browser tabs &amp; tab groups');
    expect(enDefaultHtml).toContain('Connect Permissions');
  });
});
