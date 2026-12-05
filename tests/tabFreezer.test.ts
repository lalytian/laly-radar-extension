import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  TAB_ACTIVITY_STORAGE_KEY,
  loadTabActivityMap,
} from '../src/features/browser-tools/activity';
import {
  DEFAULT_TAB_FREEZER_PREFS,
  TAB_FREEZER_PREFS_STORAGE_KEY,
  evaluateTabProtection,
  loadTabFreezerPrefs,
  saveTabFreezerPrefs,
} from '../src/features/browser-tools/protection';
import { executeFreezerDrop } from '../src/features/tab-freezer/freezerDropOps';
import {
  TabFreezerView,
  TAB_ACTIVITY_FLUSH_DEBOUNCE_MS,
  TAB_ACTIVITY_FLUSH_MAX_WAIT_MS,
  TAB_FREEZER_ALARM_NAME,
  TAB_FREEZER_SWEEP_PERIOD_MINUTES,
  activateTab,
  addWhitelistDomain,
  buildTabFreezerSnapshot,
  flushTabActivityUpdates,
  freezeAllInactiveTabs,
  freezeGroupTabs,
  freezeSelectedTabs,
  freezeTab,
  isTabActivityListenersAttached,
  isTabsPermissionChangeEvent,
  moveTabToGroup,
  queryFreezerSnapshot,
  queryTabGroups,
  recordTabActivated,
  recordTabUpdated,
  removeTabActivity,
  removeWhitelistDomain,
  resetTabFreezerBackgroundForTest,
  runTabFreezerSweep,
  scheduleTabUpdatedActivity,
  syncTabFreezerAlarm,
  syncTabFreezerBackground,
  toggleTabLock,
  ungroupTab,
  updateAutoFreezeMinutes,
  validateWhitelistDomainInput,
  wakeAllFrozenTabs,
  wakeSelectedTabs,
  wakeTab,
  whitelistActiveTabDomain,
} from '../src/features/tab-freezer';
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

function createChromeTestHarness(options?: {
  grantedPermissions?: string[];
  tabs?: chrome.tabs.Tab[];
  initialStorage?: Record<string, unknown>;
  discardImpl?: (tabId: number) => Promise<chrome.tabs.Tab>;
  reloadImpl?: (tabId: number) => Promise<void>;
}) {
  const granted = new Set<string>(options?.grantedPermissions ?? ['tabs', 'tabGroups']);
  const store: Record<string, unknown> = { ...(options?.initialStorage ?? {}) };
  const alarmsMap = new Map<string, chrome.alarms.Alarm>();
  let tabsList = [...(options?.tabs ?? [])];

  const onActivated = createEventMock<(info: chrome.tabs.TabActiveInfo) => void>();
  const onUpdated = createEventMock<
    (tabId: number, changeInfo: chrome.tabs.TabChangeInfo, tab: chrome.tabs.Tab) => void
  >();
  const onRemoved = createEventMock<(tabId: number) => void>();
  const onCreated = createEventMock<(tab: chrome.tabs.Tab) => void>();
  const onReplaced = createEventMock<(addedTabId: number, removedTabId: number) => void>();
  const onPermAdded = createEventMock<(perms: chrome.permissions.Permissions) => void>();
  const onPermRemoved = createEventMock<(perms: chrome.permissions.Permissions) => void>();
  const onAlarm = createEventMock<(alarm: chrome.alarms.Alarm) => void>();
  const onStorageChanged = createEventMock<
    (changes: Record<string, chrome.storage.StorageChange>, areaName: string) => void
  >();
  const onInstalled = createEventMock<() => void>();
  const onStartup = createEventMock<() => void>();
  const onUpdateAvailable = createEventMock<(details: { version: string }) => void>();
  const onMessage = createEventMock<
    (
      msg: unknown,
      sender: chrome.runtime.MessageSender,
      sendResponse: (resp: unknown) => void
    ) => boolean | void
  >();

  const tabsQuery = vi.fn(async (queryInfo: chrome.tabs.QueryInfo) => {
    if (queryInfo && queryInfo.currentWindow) {
      return tabsList.filter((t) => t.windowId === undefined || t.windowId === 1);
    }
    return [...tabsList];
  });

  const tabsDiscard = vi.fn(async (tabId?: number) => {
    if (typeof tabId !== 'number') throw new Error('Missing tabId');
    if (options?.discardImpl) {
      return options.discardImpl(tabId);
    }
    const found = tabsList.find((t) => t.id === tabId);
    if (!found) throw new Error(`No tab with id ${tabId}`);
    found.discarded = true;
    return { ...found };
  });

  const tabsReload = vi.fn(async (tabId: number) => {
    if (options?.reloadImpl) {
      return options.reloadImpl(tabId);
    }
    const found = tabsList.find((t) => t.id === tabId);
    if (!found) throw new Error(`No tab with id ${tabId}`);
    found.discarded = false;
  });

  const chromeMock = {
    sidePanel: {
      setPanelBehavior: vi.fn(async () => {}),
      open: vi.fn(async () => {}),
    },
    runtime: {
      onInstalled,
      onStartup,
      onUpdateAvailable,
      onMessage,
      sendMessage: vi.fn(async () => {}),
    },
    action: {
      setBadgeText: vi.fn(async () => {}),
      setBadgeBackgroundColor: vi.fn(async () => {}),
      setBadgeTextColor: vi.fn(async () => {}),
    },
    permissions: {
      contains: vi.fn(async ({ permissions }: { permissions?: string[] }) =>
        (permissions ?? []).every((p) => granted.has(p))
      ),
      request: vi.fn(async ({ permissions }: { permissions?: string[] }) => {
        for (const p of permissions ?? []) granted.add(p);
        return true;
      }),
      onAdded: onPermAdded,
      onRemoved: onPermRemoved,
    },
    tabs: {
      query: tabsQuery,
      discard: tabsDiscard,
      reload: tabsReload,
      onActivated,
      onUpdated,
      onRemoved,
      onCreated,
      onReplaced,
    },
    alarms: {
      get: vi.fn(async (name: string) => alarmsMap.get(name)),
      create: vi.fn(async (name: string, info: chrome.alarms.AlarmCreateInfo) => {
        alarmsMap.set(name, {
          name,
          scheduledTime: Date.now() + 60_000,
          periodInMinutes: info.periodInMinutes,
        });
      }),
      clear: vi.fn(async (name: string) => alarmsMap.delete(name)),
      onAlarm,
    },
    storage: {
      local: {
        get: vi.fn(async (keys?: string | string[] | null) => {
          if (!keys) return { ...store };
          const arr = Array.isArray(keys) ? keys : [keys];
          const out: Record<string, unknown> = {};
          for (const k of arr) {
            if (k in store) out[k] = store[k];
          }
          return out;
        }),
        set: vi.fn(async (obj: Record<string, unknown>) => {
          Object.assign(store, obj);
        }),
        remove: vi.fn(async (keys: string | string[]) => {
          const arr = Array.isArray(keys) ? keys : [keys];
          for (const k of arr) delete store[k];
        }),
      },
      onChanged: onStorageChanged,
    },
  };

  return {
    granted,
    store,
    alarmsMap,
    setTabs: (next: chrome.tabs.Tab[]) => {
      tabsList = [...next];
    },
    events: {
      onActivated,
      onUpdated,
      onRemoved,
      onCreated,
      onReplaced,
      onPermAdded,
      onPermRemoved,
      onAlarm,
      onStorageChanged,
      onInstalled,
      onStartup,
      onMessage,
    },
    spies: {
      tabsQuery,
      tabsDiscard,
      tabsReload,
    },
    chrome: chromeMock,
  };
}

function makeTab(overrides: Partial<chrome.tabs.Tab> & { id: number }): chrome.tabs.Tab {
  return {
    index: 0,
    windowId: 1,
    highlighted: false,
    active: false,
    pinned: false,
    incognito: false,
    selected: false,
    discarded: false,
    frozen: false,
    autoDiscardable: true,
    groupId: -1,
    title: `Tab ${overrides.id}`,
    url: `https://example${overrides.id}.com/page`,
    ...overrides,
  };
}

beforeEach(async () => {
  resetTabFreezerBackgroundForTest();
  await storageRemove(TAB_FREEZER_PREFS_STORAGE_KEY);
  await storageRemove(TAB_ACTIVITY_STORAGE_KEY);
});

afterEach(async () => {
  resetTabFreezerBackgroundForTest();
  vi.unstubAllGlobals();
  await storageRemove(TAB_FREEZER_PREFS_STORAGE_KEY);
  await storageRemove(TAB_ACTIVITY_STORAGE_KEY);
});

describe('tab-freezer/freezerApi — manual freeze, wake & permission gating', () => {
  it('short-circuits safely with zero chrome.tabs calls when tabs permission is not granted', async () => {
    const harness = createChromeTestHarness({
      grantedPermissions: [],
      tabs: [
        makeTab({ id: 1, active: true, url: 'https://a.com' }),
        makeTab({ id: 2, active: false, url: 'https://b.com' }),
        makeTab({ id: 3, discarded: true, url: 'https://c.com' }),
      ],
    });
    vi.stubGlobal('chrome', harness.chrome);

    const snapshot = await queryFreezerSnapshot();
    expect(snapshot.tabs).toEqual([]);
    expect(snapshot.summary.total).toBe(0);

    expect(await freezeTab(2)).toBe(false);
    expect(await wakeTab(3)).toBe(false);

    const fakeItems = buildTabFreezerSnapshot(
      [makeTab({ id: 2, url: 'https://b.com' }), makeTab({ id: 3, discarded: true, url: 'https://c.com' })],
      DEFAULT_TAB_FREEZER_PREFS,
      {}
    ).tabs;

    expect(await freezeAllInactiveTabs(fakeItems)).toEqual({
      attempted: 0,
      succeeded: 0,
      failed: 0,
      skipped: 2,
    });
    expect(await wakeAllFrozenTabs(fakeItems)).toEqual({
      attempted: 0,
      succeeded: 0,
      failed: 0,
      skipped: 2,
    });

    expect(harness.spies.tabsQuery).not.toHaveBeenCalled();
    expect(harness.spies.tabsDiscard).not.toHaveBeenCalled();
    expect(harness.spies.tabsReload).not.toHaveBeenCalled();
  });

  it('queries currentWindow tabs, computes summary, and handles query failures gracefully', async () => {
    const now = 1_700_000_000_000;
    const harness = createChromeTestHarness({
      tabs: [
        makeTab({ id: 10, index: 0, active: true, url: 'https://docs.github.com/en' }),
        makeTab({ id: 11, index: 1, pinned: true, url: 'https://pinned.example.com' }),
        makeTab({ id: 12, index: 2, discarded: true, url: 'https://frozen.example.com' }),
        makeTab({ id: 13, index: 3, url: 'https://idle.example.com' }),
        makeTab({ id: 99, windowId: 2, index: 0, url: 'https://other-window.com' }),
      ],
      initialStorage: {
        [TAB_FREEZER_PREFS_STORAGE_KEY]: {
          autoFreezeMinutes: 15,
          lockedTabIds: [],
          domainWhitelist: [],
        },
        [TAB_ACTIVITY_STORAGE_KEY]: {
          '13': now - 600_000,
        },
      },
    });
    vi.stubGlobal('chrome', harness.chrome);

    const snapshot = await queryFreezerSnapshot();
    expect(harness.spies.tabsQuery).toHaveBeenCalledWith({ currentWindow: true });
    expect(snapshot.activeTabHostname).toBe('docs.github.com');
    expect(snapshot.tabs.map((t) => t.id)).toEqual([10, 11, 12, 13]);
    expect(snapshot.summary).toEqual({
      total: 4,
      active: 3,
      frozen: 1,
      protectedCount: 2,
      freezable: 1,
    });
    expect(snapshot.tabs.find((t) => t.id === 13)?.lastActiveAt).toBe(now - 600_000);

    // Query error returns empty snapshot without throwing
    harness.spies.tabsQuery.mockRejectedValueOnce(new Error('Window closed'));
    const fallback = await queryFreezerSnapshot();
    expect(fallback.tabs).toEqual([]);
  });

  it('switches cleanly between currentWindow and all-windows scope in queryFreezerSnapshot', async () => {
    const harness = createChromeTestHarness({
      tabs: [
        makeTab({ id: 1, windowId: 1, index: 0, active: true, url: 'https://win1.dev' }),
        makeTab({ id: 2, windowId: 2, index: 0, active: false, url: 'https://win2.dev' }),
      ],
    });
    vi.stubGlobal('chrome', harness.chrome);

    await queryFreezerSnapshot(undefined, {}, 'current');
    expect(harness.spies.tabsQuery).toHaveBeenLastCalledWith({ currentWindow: true });

    const allSnap = await queryFreezerSnapshot(undefined, {}, 'all');
    expect(harness.spies.tabsQuery).toHaveBeenLastCalledWith({});
    expect(allSnap.tabs.map((t) => t.id)).toEqual([1, 2]);
  });

  it('freezes & wakes single and batch tabs using Promise.allSettled on partial failures', async () => {
    const harness = createChromeTestHarness({
      tabs: [
        makeTab({ id: 1, index: 0, active: true, url: 'https://active.com' }),
        makeTab({ id: 2, index: 1, url: 'https://ok-one.com' }),
        makeTab({ id: 3, index: 2, url: 'https://fails-discard.com' }),
        makeTab({ id: 4, index: 3, url: 'https://ok-two.com' }),
        makeTab({ id: 5, index: 4, pinned: true, url: 'https://pinned.com' }),
        makeTab({ id: 6, index: 5, discarded: true, url: 'https://already-frozen.com' }),
      ],
      discardImpl: async (tabId) => {
        if (tabId === 3) throw new Error('Tab cannot be discarded');
        return makeTab({ id: tabId, discarded: true });
      },
      reloadImpl: async (tabId) => {
        if (tabId === 6) return;
        throw new Error('Reload failed');
      },
    });
    vi.stubGlobal('chrome', harness.chrome);

    const snapshot = await queryFreezerSnapshot();
    const freezeRes = await freezeAllInactiveTabs(snapshot.tabs);
    expect(freezeRes).toEqual({
      attempted: 3, // tabs 2, 3, 4 (1 active, 5 pinned, 6 discarded skipped)
      succeeded: 2,
      failed: 1,
      skipped: 3,
    });
    expect(harness.spies.tabsDiscard).toHaveBeenCalledTimes(3);

    // Single invalid ID & single wake
    expect(await freezeTab(-1)).toBe(false);
    expect(await wakeTab(0)).toBe(false);
    expect(await wakeTab(6)).toBe(true);
    expect(await wakeTab(999)).toBe(false);

    // Batch wake with partial failure
    const wakeSnapshot = buildTabFreezerSnapshot(
      [
        makeTab({ id: 6, discarded: true }),
        makeTab({ id: 7, discarded: true }),
        makeTab({ id: 1, active: true, discarded: false }),
      ],
      DEFAULT_TAB_FREEZER_PREFS,
      {}
    );
    const wakeRes = await wakeAllFrozenTabs(wakeSnapshot.tabs);
    expect(wakeRes).toEqual({
      attempted: 2,
      succeeded: 1,
      failed: 1,
      skipped: 1,
    });

    // Selective freeze & selective wake operate only on requested tab IDs
    const selectiveSnap = buildTabFreezerSnapshot(
      [
        makeTab({ id: 2, discarded: false }),
        makeTab({ id: 3, discarded: false }),
        makeTab({ id: 4, discarded: false }),
        makeTab({ id: 1, active: true, discarded: false }),
      ],
      DEFAULT_TAB_FREEZER_PREFS,
      {}
    );
    harness.spies.tabsDiscard.mockClear();
    const selFreeze = await freezeSelectedTabs(selectiveSnap.tabs, [1, 2, 4], DEFAULT_TAB_FREEZER_PREFS);
    expect(selFreeze).toEqual({ attempted: 2, succeeded: 2, failed: 0, skipped: 1 });
    expect(harness.spies.tabsDiscard.mock.calls.map((c) => c[0])).toEqual([2, 4]);

    harness.spies.tabsReload.mockClear();
    const selWake = await wakeSelectedTabs(wakeSnapshot.tabs, [6]);
    expect(selWake).toEqual({ attempted: 1, succeeded: 1, failed: 0, skipped: 0 });
    expect(harness.spies.tabsReload).toHaveBeenCalledWith(6);
  });

  it('persists lock toggles and auto-freeze minutes', async () => {
    const harness = createChromeTestHarness();
    vi.stubGlobal('chrome', harness.chrome);

    let prefs = await loadTabFreezerPrefs();
    prefs = await toggleTabLock(prefs, 22);
    expect(prefs.lockedTabIds).toEqual([22]);

    prefs = await updateAutoFreezeMinutes(prefs, 30);
    expect(prefs.autoFreezeMinutes).toBe(30);

    prefs = await toggleTabLock(prefs, 22);
    expect(prefs.lockedTabIds).toEqual([]);
    expect((await loadTabFreezerPrefs()).autoFreezeMinutes).toBe(30);
  });
});

describe('tab-freezer — smart protection priority & whitelist validation', () => {
  it('enforces protection priority and subdomain dot-boundary matching', () => {
    const prefs = {
      lockedTabIds: [50],
      domainWhitelist: ['github.com'],
    };

    expect(
      evaluateTabProtection(
        { id: 50, active: true, pinned: true, audible: true, url: 'chrome://settings' },
        prefs
      )
    ).toBe('active');
    expect(
      evaluateTabProtection(
        { id: 50, active: false, pinned: true, audible: true, url: 'chrome://settings' },
        prefs
      )
    ).toBe('pinned');
    expect(
      evaluateTabProtection(
        { id: 50, active: false, pinned: false, audible: true, url: 'chrome://settings' },
        prefs
      )
    ).toBe('audible');
    expect(
      evaluateTabProtection(
        { id: 50, active: false, pinned: false, audible: false, url: 'about:blank' },
        prefs
      )
    ).toBe('system');
    expect(
      evaluateTabProtection(
        { id: 50, active: false, pinned: false, audible: false, url: 'https://gist.github.com' },
        prefs
      )
    ).toBe('locked');
    expect(
      evaluateTabProtection(
        { id: 51, active: false, pinned: false, audible: false, url: 'https://gist.github.com' },
        prefs
      )
    ).toBe('whitelist');
    expect(
      evaluateTabProtection(
        { id: 52, active: false, pinned: false, audible: false, url: 'https://mygithub.com' },
        prefs
      )
    ).toBeNull();
  });

  it('validates domain whitelist inputs, rejecting unbracketed colons, restricted schemes, and empty labels', async () => {
    expect(validateWhitelistDomainInput('')).toEqual({ ok: false, error: 'empty' });
    expect(validateWhitelistDomainInput('   ')).toEqual({ ok: false, error: 'empty' });

    // Restricted schemes / non-http(s) URLs
    expect(validateWhitelistDomainInput('chrome://settings')).toEqual({
      ok: false,
      error: 'invalid_domain',
    });
    expect(validateWhitelistDomainInput('chrome-extension://abc/sidepanel.html')).toEqual({
      ok: false,
      error: 'invalid_domain',
    });
    expect(validateWhitelistDomainInput('ftp://example.com')).toEqual({
      ok: false,
      error: 'invalid_domain',
    });
    expect(validateWhitelistDomainInput('about:blank')).toEqual({
      ok: false,
      error: 'invalid_domain',
    });

    // Unbracketed colons (M1 Advisory #2)
    expect(validateWhitelistDomainInput('::1')).toEqual({ ok: false, error: 'invalid_domain' });
    expect(validateWhitelistDomainInput('foo:bar')).toEqual({ ok: false, error: 'invalid_domain' });
    expect(validateWhitelistDomainInput('example.com:abc')).toEqual({
      ok: false,
      error: 'invalid_domain',
    });

    // Empty dot labels
    expect(validateWhitelistDomainInput('example..com')).toEqual({
      ok: false,
      error: 'invalid_domain',
    });
    expect(validateWhitelistDomainInput('.foo')).toEqual({ ok: false, error: 'invalid_domain' });
    expect(validateWhitelistDomainInput('foo.')).toEqual({ ok: false, error: 'invalid_domain' });

    // Valid domains, ports, URLs, and bracketed IPv6
    expect(validateWhitelistDomainInput('example.com:8443')).toEqual({
      ok: true,
      domain: 'example.com',
    });
    expect(validateWhitelistDomainInput('https://*.GitHub.com:443/org/repo')).toEqual({
      ok: true,
      domain: 'github.com',
    });
    expect(validateWhitelistDomainInput('[::1]')).toEqual({ ok: true, domain: '[::1]' });
    expect(validateWhitelistDomainInput('[::1]:8080')).toEqual({ ok: true, domain: '[::1]' });

    const harness = createChromeTestHarness();
    vi.stubGlobal('chrome', harness.chrome);

    let prefs = DEFAULT_TAB_FREEZER_PREFS;
    const oneClick = await whitelistActiveTabDomain(prefs, 'https://Docs.LalyVIP.com/guide');
    expect(oneClick.ok).toBe(true);
    if (oneClick.ok) {
      expect(oneClick.domain).toBe('docs.lalyvip.com');
      prefs = oneClick.prefs;
    }

    const manual = await addWhitelistDomain(prefs, 'example.com:8443');
    expect(manual.ok).toBe(true);
    if (manual.ok) {
      expect(manual.prefs.domainWhitelist).toEqual(['docs.lalyvip.com', 'example.com']);
      prefs = manual.prefs;
    }

    const duplicate = await addWhitelistDomain(prefs, 'https://example.com/test');
    expect(duplicate.ok).toBe(true);
    if (duplicate.ok) {
      expect(duplicate.added).toBe(false);
    }

    const afterRemove = await removeWhitelistDomain(prefs, 'docs.lalyvip.com');
    expect(afterRemove.domainWhitelist).toEqual(['example.com']);
  });
});

describe('tab-freezer/TabFreezerView — SSR markup & data-testid contracts', () => {
  it('renders loading and shared permission card states with tab-freezer-view root', () => {
    const loadingHtml = renderToStaticMarkup(
      React.createElement(TabFreezerView, { lang: 'zh', isActive: true })
    );
    expect(loadingHtml).toContain('data-testid="tab-freezer-view"');
    expect(loadingHtml).toContain('正在检查浏览器权限');

    const ungrantedHtml = renderToStaticMarkup(
      React.createElement(TabFreezerView, {
        lang: 'en',
        isActive: true,
        initialPermissionState: {
          checked: true,
          tabs: false,
          tabGroups: false,
          granted: false,
          error: 'Permission denied',
        },
      })
    );
    expect(ungrantedHtml).toContain('data-testid="tab-freezer-view"');
    expect(ungrantedHtml).toContain('data-testid="browser-tools-permission-card"');
    expect(ungrantedHtml).toContain('data-testid="browser-tools-grant-btn"');
    expect(ungrantedHtml).toContain('data-testid="browser-tools-permission-error"');
    expect(ungrantedHtml).toContain('Tab Freezer');
  });

  it('renders full TabFreezerView controls, whitelist chips, tab actions, and pb-14 clearance', () => {
    const prefs = {
      autoFreezeMinutes: 15 as const,
      lockedTabIds: [3],
      domainWhitelist: ['github.com'],
    };
    const snapshot = buildTabFreezerSnapshot(
      [
        makeTab({ id: 1, index: 0, active: true, title: 'Active Docs', url: 'https://docs.example.com' }),
        makeTab({ id: 2, index: 1, title: 'Idle Page', url: 'https://idle.example.org' }),
        makeTab({ id: 3, index: 2, title: 'Locked Repo', url: 'https://github.com/a/b' }),
        makeTab({ id: 4, index: 3, discarded: true, title: 'Frozen Tab', url: 'https://frozen.net' }),
      ],
      prefs,
      { '2': Date.now() - 120_000 }
    );

    const html = renderToStaticMarkup(
      React.createElement(TabFreezerView, {
        lang: 'zh',
        isActive: true,
        initialPermissionState: {
          checked: true,
          tabs: true,
          tabGroups: true,
          granted: true,
          error: null,
        },
        initialPrefs: prefs,
        initialSnapshot: snapshot,
      })
    );

    for (const testId of [
      'tab-freezer-view',
      'freezer-freeze-all-btn',
      'freezer-wake-all-btn',
      'freezer-scope-current',
      'freezer-scope-all',
      'freezer-multiselect-toggle',
      'freezer-auto-select',
      'freezer-whitelist-current-btn',
      'freezer-whitelist-input',
      'freezer-whitelist-add-btn',
      'freezer-whitelist-remove-github.com',
      'freezer-tab-item-1',
      'freezer-tab-item-2',
      'freezer-tab-item-3',
      'freezer-tab-item-4',
      'freezer-tab-lock-1',
      'freezer-tab-lock-2',
      'freezer-tab-freeze-1',
      'freezer-tab-freeze-2',
      'freezer-tab-wake-4',
    ]) {
      expect(html).toContain(`data-testid="${testId}"`);
    }
    expect(html).not.toContain('data-testid="freezer-selection-bar"');
    expect(html).not.toContain('data-testid="freezer-tab-checkbox-2"');
    expect(html).toContain('多选');
    expect(html).toContain('一键冻结 (1)');
    expect(html).toContain('pb-14');
    expect(html).toContain('value="0"');
    expect(html).toContain('value="5"');
    expect(html).toContain('value="15" selected=""');
    expect(html).toContain('value="30"');
    expect(html).toContain('value="60"');
  });
});

describe('tab-freezer/sweep — background idle tracking, mutex, seeding & dynamic permissions', () => {
  it('returns no-permission silently with zero tabs or storage calls when ungranted', async () => {
    const harness = createChromeTestHarness({
      grantedPermissions: [],
      tabs: [makeTab({ id: 1, url: 'https://a.com' })],
    });
    harness.alarmsMap.set(TAB_FREEZER_ALARM_NAME, {
      name: TAB_FREEZER_ALARM_NAME,
      scheduledTime: Date.now(),
      periodInMinutes: 1,
    });
    vi.stubGlobal('chrome', harness.chrome);

    const res = await runTabFreezerSweep(1_700_000_000_000);
    expect(res).toEqual({
      skipped: 'no-permission',
      discardedTabIds: [],
      failedTabIds: [],
      seededCount: 0,
      prunedCount: 0,
    });
    expect(harness.spies.tabsQuery).not.toHaveBeenCalled();
    expect(harness.spies.tabsDiscard).not.toHaveBeenCalled();
    expect(harness.chrome.storage.local.get).not.toHaveBeenCalled();

    expect(await syncTabFreezerAlarm()).toBe(false);
    expect(harness.alarmsMap.has(TAB_FREEZER_ALARM_NAME)).toBe(false);
  });

  it('returns disabled when autoFreezeMinutes === 0 without calling chrome.tabs', async () => {
    const harness = createChromeTestHarness({
      grantedPermissions: ['tabs'],
      initialStorage: {
        [TAB_FREEZER_PREFS_STORAGE_KEY]: {
          autoFreezeMinutes: 0,
          lockedTabIds: [],
          domainWhitelist: [],
        },
      },
    });
    harness.alarmsMap.set(TAB_FREEZER_ALARM_NAME, {
      name: TAB_FREEZER_ALARM_NAME,
      scheduledTime: Date.now(),
      periodInMinutes: 1,
    });
    vi.stubGlobal('chrome', harness.chrome);

    const res = await runTabFreezerSweep(1_700_000_000_000);
    expect(res.skipped).toBe('disabled');
    expect(harness.spies.tabsQuery).not.toHaveBeenCalled();

    expect(await syncTabFreezerAlarm()).toBe(false);
    expect(harness.alarmsMap.has(TAB_FREEZER_ALARM_NAME)).toBe(false);
  });

  it('seeds unseen tabs, prunes closed tabs, protects rules, and discards idle tabs via Promise.allSettled', async () => {
    const t0 = 1_700_000_000_000;
    const tenMin = 10 * 60_000;
    const harness = createChromeTestHarness({
      grantedPermissions: ['tabs'],
      tabs: [
        makeTab({ id: 1, active: true, url: 'https://active.com' }),
        makeTab({ id: 2, url: 'https://unseen-inactive.com' }), // unseen -> seed only
        makeTab({ id: 3, url: 'https://idle-freezable.com' }), // old -> discard
        makeTab({ id: 4, url: 'https://idle-discard-fails.com' }), // old -> reject tolerated
        makeTab({ id: 5, pinned: true, url: 'https://pinned.com' }), // protected
        makeTab({ id: 6, audible: true, url: 'https://audible.com' }), // protected
        makeTab({ id: 7, url: 'chrome://extensions' }), // protected
        makeTab({ id: 8, url: 'https://locked.com' }), // protected via lock
        makeTab({ id: 9, url: 'https://docs.lalyvip.com' }), // protected via whitelist
        makeTab({ id: 10, discarded: true, url: 'https://already-frozen.com' }), // already frozen
      ],
      initialStorage: {
        [TAB_FREEZER_PREFS_STORAGE_KEY]: {
          autoFreezeMinutes: 5,
          lockedTabIds: [8],
          domainWhitelist: ['lalyvip.com'],
        },
        [TAB_ACTIVITY_STORAGE_KEY]: {
          '3': t0 - tenMin,
          '4': t0 - tenMin,
          '5': t0 - tenMin,
          '6': t0 - tenMin,
          '7': t0 - tenMin,
          '8': t0 - tenMin,
          '9': t0 - tenMin,
          '10': t0 - tenMin,
          '999': t0 - tenMin, // closed tab -> prune
        },
      },
      discardImpl: async (tabId) => {
        if (tabId === 4) throw new Error('Discard error');
        return makeTab({ id: tabId, discarded: true });
      },
    });
    vi.stubGlobal('chrome', harness.chrome);

    const res = await runTabFreezerSweep(t0);
    expect(res).toEqual({
      skipped: null,
      discardedTabIds: [3],
      failedTabIds: [4],
      seededCount: 1, // tab 2
      prunedCount: 1, // tab 999
    });

    const map = await loadTabActivityMap();
    expect(map['999']).toBeUndefined();
    expect(map['1']).toBe(t0);
    expect(map['2']).toBe(t0);

    // Subsequent sweep 5 minutes later now discards tab 2
    const res2 = await runTabFreezerSweep(t0 + 5 * 60_000);
    expect(res2.discardedTabIds).toContain(2);
  });

  it('ignores discarded:true in recordTabUpdated and serializes concurrent activity writes', async () => {
    const t0 = 1_700_000_000_000;
    const harness = createChromeTestHarness({
      grantedPermissions: ['tabs'],
      tabs: [
        makeTab({ id: 1, active: true, url: 'https://a.com' }),
        makeTab({ id: 2, url: 'https://b.com' }),
      ],
      initialStorage: {
        [TAB_FREEZER_PREFS_STORAGE_KEY]: {
          autoFreezeMinutes: 5,
          lockedTabIds: [],
          domainWhitelist: [],
        },
        [TAB_ACTIVITY_STORAGE_KEY]: {
          '2': t0 - 600_000,
        },
      },
    });
    vi.stubGlobal('chrome', harness.chrome);

    // Chrome fires onUpdated({ discarded: true }) on discard — must NOT reset lastActiveAt
    await recordTabUpdated(2, { discarded: true }, makeTab({ id: 2, discarded: true }), t0);
    expect((await loadTabActivityMap())['2']).toBe(t0 - 600_000);

    // Non-activity update (e.g. favIconUrl only) is ignored
    await recordTabUpdated(2, { favIconUrl: 'https://b.com/fav.ico' }, makeTab({ id: 2 }), t0);
    expect((await loadTabActivityMap())['2']).toBe(t0 - 600_000);

    // Genuine wake (discarded: false) or navigation updates timestamp
    await recordTabUpdated(2, { discarded: false }, makeTab({ id: 2 }), t0 + 1000);
    expect((await loadTabActivityMap())['2']).toBe(t0 + 1000);

    // Concurrent activated/updated/removed writes must all survive serialization
    await Promise.all([
      recordTabActivated(10, t0 + 2000),
      recordTabUpdated(11, { url: 'https://eleven.com' }, makeTab({ id: 11 }), t0 + 3000),
      recordTabActivated(12, t0 + 4000),
      removeTabActivity(2),
    ]);

    const finalMap = await loadTabActivityMap();
    expect(finalMap['2']).toBeUndefined();
    expect(finalMap['10']).toBe(t0 + 2000);
    expect(finalMap['11']).toBe(t0 + 3000);
    expect(finalMap['12']).toBe(t0 + 4000);
  });

  it('deduplicates overlapping sweep calls and dynamically attaches/detaches tab listeners', async () => {
    const t0 = 1_700_000_000_000;
    let resolveQuery!: (tabs: chrome.tabs.Tab[]) => void;
    const harness = createChromeTestHarness({
      grantedPermissions: ['tabs'],
      initialStorage: {
        [TAB_FREEZER_PREFS_STORAGE_KEY]: {
          autoFreezeMinutes: 5,
          lockedTabIds: [],
          domainWhitelist: [],
        },
      },
    });
    harness.spies.tabsQuery.mockImplementationOnce(
      () =>
        new Promise<chrome.tabs.Tab[]>((resolve) => {
          resolveQuery = resolve;
        })
    );
    vi.stubGlobal('chrome', harness.chrome);

    const p1 = runTabFreezerSweep(t0);
    const p2 = runTabFreezerSweep(t0 + 100);
    await vi.waitFor(() => {
      expect(typeof resolveQuery).toBe('function');
    });
    resolveQuery([makeTab({ id: 1, active: true })]);
    const [r1, r2] = await Promise.all([p1, p2]);
    expect(r1).toEqual(r2);
    expect(harness.spies.tabsQuery).toHaveBeenCalledTimes(1);

    // Dynamic listener attach/detach & permission filtering
    expect(isTabsPermissionChangeEvent({ permissions: ['bookmarks'] })).toBe(false);
    expect(isTabsPermissionChangeEvent({ permissions: ['system.memory'] })).toBe(false);
    expect(isTabsPermissionChangeEvent({ permissions: ['tabs'] })).toBe(true);
    expect(isTabsPermissionChangeEvent({})).toBe(true);

    const state1 = await syncTabFreezerBackground();
    expect(state1).toEqual({ tabsGranted: true, alarmActive: true });
    expect(isTabActivityListenersAttached()).toBe(true);
    expect(harness.events.onActivated.size()).toBe(1);
    expect(harness.events.onUpdated.size()).toBe(1);
    expect(harness.events.onRemoved.size()).toBe(1);
    expect(harness.alarmsMap.get(TAB_FREEZER_ALARM_NAME)?.periodInMinutes).toBe(
      TAB_FREEZER_SWEEP_PERIOD_MINUTES
    );

    // Repeated sync does not double-attach
    await syncTabFreezerBackground();
    expect(harness.events.onActivated.size()).toBe(1);

    // Revoking tabs detaches listeners & clears alarm
    harness.granted.delete('tabs');
    const state2 = await syncTabFreezerBackground();
    expect(state2).toEqual({ tabsGranted: false, alarmActive: false });
    expect(isTabActivityListenersAttached()).toBe(false);
    expect(harness.events.onActivated.size()).toBe(0);
    expect(harness.events.onUpdated.size()).toBe(0);
    expect(harness.events.onRemoved.size()).toBe(0);
    expect(harness.alarmsMap.has(TAB_FREEZER_ALARM_NAME)).toBe(false);
  });

  it('debounces rapid scheduleTabUpdatedActivity & tabs.onUpdated writes, respects max-wait, flushes on demand, and gates sweep alarm (AC-3)', async () => {
    vi.useFakeTimers();
    try {
      const t0 = 1_700_000_000_000;
      vi.setSystemTime(t0);
      const harness = createChromeTestHarness({
        grantedPermissions: ['tabs'],
        tabs: [
          makeTab({ id: 1, active: true, url: 'https://a.com' }),
          makeTab({ id: 2, url: 'https://b.com' }),
        ],
        initialStorage: {
          [TAB_FREEZER_PREFS_STORAGE_KEY]: {
            autoFreezeMinutes: 5,
            lockedTabIds: [],
            domainWhitelist: [],
          },
        },
      });
      vi.stubGlobal('chrome', harness.chrome);

      expect(TAB_ACTIVITY_FLUSH_DEBOUNCE_MS).toBe(6000);
      expect(TAB_ACTIVITY_FLUSH_MAX_WAIT_MS).toBe(10000);

      // Attach chrome.tabs.onUpdated listener via syncTabFreezerBackground
      await syncTabFreezerBackground();
      expect(harness.alarmsMap.has(TAB_FREEZER_ALARM_NAME)).toBe(true);
      harness.chrome.storage.local.set.mockClear();

      // Rapid updates must NOT write to storage immediately
      await scheduleTabUpdatedActivity(1, { status: 'loading' }, makeTab({ id: 1, active: true }), t0 + 100);
      harness.events.onUpdated.emit(2, { url: 'https://b.com/1' }, makeTab({ id: 2 }));
      await Promise.resolve();
      await Promise.resolve();
      expect(harness.chrome.storage.local.set).not.toHaveBeenCalled();

      // Still buffered before 6s debounce expires
      await vi.advanceTimersByTimeAsync(5000);
      expect(harness.chrome.storage.local.set).not.toHaveBeenCalled();

      // Completing debounce (total 6s since last update) coalesces into 1 storage.local.set call
      await vi.advanceTimersByTimeAsync(1100);
      expect(harness.chrome.storage.local.set).toHaveBeenCalledTimes(1);
      const mapAfterDebounce = await loadTabActivityMap();
      expect(mapAfterDebounce['1']).toBe(t0 + 100);
      expect(typeof mapAfterDebounce['2']).toBe('number');

      // Continuous updates every 3s must still flush at TAB_ACTIVITY_FLUSH_MAX_WAIT_MS (10s)
      harness.chrome.storage.local.set.mockClear();
      await scheduleTabUpdatedActivity(1, { status: 'loading' }, makeTab({ id: 1, active: true }), t0 + 10_000);
      await vi.advanceTimersByTimeAsync(3000);
      await scheduleTabUpdatedActivity(1, { status: 'complete' }, makeTab({ id: 1, active: true }), t0 + 13_000);
      await vi.advanceTimersByTimeAsync(3000);
      await scheduleTabUpdatedActivity(1, { status: 'loading' }, makeTab({ id: 1, active: true }), t0 + 16_000);
      await vi.advanceTimersByTimeAsync(3000);
      await scheduleTabUpdatedActivity(1, { status: 'complete' }, makeTab({ id: 1, active: true }), t0 + 19_000);
      expect(harness.chrome.storage.local.set).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(1000);
      expect(harness.chrome.storage.local.set).toHaveBeenCalledTimes(1);
      expect((await loadTabActivityMap())['1']).toBe(t0 + 19_000);

      // flushTabActivityUpdates() flushes buffered writes immediately and skips storage when empty
      harness.chrome.storage.local.set.mockClear();
      await scheduleTabUpdatedActivity(2, { status: 'complete' }, makeTab({ id: 2 }), t0 + 25_000);
      expect(harness.chrome.storage.local.set).not.toHaveBeenCalled();
      await flushTabActivityUpdates();
      expect(harness.chrome.storage.local.set).toHaveBeenCalledTimes(1);
      expect((await loadTabActivityMap())['2']).toBe(t0 + 25_000);

      harness.chrome.storage.local.set.mockClear();
      await flushTabActivityUpdates();
      expect(harness.chrome.storage.local.set).not.toHaveBeenCalled();

      // syncTabFreezerAlarm clears/skips alarm when autoFreezeMinutes === 0 or tabs ungranted
      await saveTabFreezerPrefs({
        autoFreezeMinutes: 0,
        lockedTabIds: [],
        domainWhitelist: [],
      });
      expect(await syncTabFreezerAlarm()).toBe(false);
      expect(harness.alarmsMap.has(TAB_FREEZER_ALARM_NAME)).toBe(false);

      await saveTabFreezerPrefs({
        autoFreezeMinutes: 15,
        lockedTabIds: [],
        domainWhitelist: [],
      });
      expect(await syncTabFreezerAlarm()).toBe(true);
      expect(harness.alarmsMap.has(TAB_FREEZER_ALARM_NAME)).toBe(true);

      harness.granted.delete('tabs');
      expect(await syncTabFreezerAlarm()).toBe(false);
      expect(harness.alarmsMap.has(TAB_FREEZER_ALARM_NAME)).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it('prevents pending scheduleTabUpdatedActivity permission checks from resurrecting removed tabs or overwriting newer activations', async () => {
    vi.useFakeTimers();
    try {
      let resolveContains: ((granted: boolean) => void) | undefined;
      const harness = createChromeTestHarness({
        grantedPermissions: ['tabs'],
        tabs: [
          makeTab({ id: 50, url: 'https://tab50.com' }),
          makeTab({ id: 51, url: 'https://tab51.com' }),
        ],
      });
      const origContains = harness.chrome.permissions.contains;
      let holdNext = true;
      harness.chrome.permissions.contains = vi.fn(
        (query: chrome.permissions.Permissions) => {
          if (holdNext) {
            holdNext = false;
            return new Promise<boolean>((resolve) => {
              resolveContains = resolve;
            });
          }
          return origContains(query);
        }
      );
      vi.stubGlobal('chrome', harness.chrome);

      // (a) scheduleTabUpdatedActivity paused on permissions.contains -> removeTabActivity -> resolve -> advance 7s
      const pUpdateRemoved = scheduleTabUpdatedActivity(
        50,
        { url: 'https://tab50.com/updated' },
        makeTab({ id: 50, url: 'https://tab50.com/updated' }),
        1000
      );
      await removeTabActivity(50);
      (resolveContains as ((granted: boolean) => void) | undefined)?.(true);
      await pUpdateRemoved;
      await vi.advanceTimersByTimeAsync(7000);
      expect((await loadTabActivityMap())['50']).toBeUndefined();

      // (b) scheduleTabUpdatedActivity paused on permissions.contains -> recordTabActivated(2000) -> resolve -> advance 7s
      holdNext = true;
      resolveContains = undefined;
      const pUpdateOlder = scheduleTabUpdatedActivity(
        51,
        { url: 'https://tab51.com/updated' },
        makeTab({ id: 51, url: 'https://tab51.com/updated' }),
        1000
      );
      await recordTabActivated(51, 2000);
      (resolveContains as ((granted: boolean) => void) | undefined)?.(true);
      await pUpdateOlder;
      await vi.advanceTimersByTimeAsync(7000);
      expect((await loadTabActivityMap())['51']).toBe(2000);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('src/background.ts — service worker permission, storage & alarm integration', () => {
  it('registers a single storage.onChanged listener and dynamically manages tabs listeners & sweep alarm', async () => {
    vi.resetModules();
    const t0 = Date.now();
    const harness = createChromeTestHarness({
      grantedPermissions: [],
      tabs: [
        makeTab({ id: 1, active: true, url: 'https://active.com' }),
        makeTab({ id: 2, active: false, url: 'https://stale.com' }),
      ],
      initialStorage: {
        laly_radar_ui_prefs: {
          enabledTabs: ['nav', 'bookmarks'],
          activeTab: 'nav',
        },
        [TAB_FREEZER_PREFS_STORAGE_KEY]: {
          autoFreezeMinutes: 0,
          lockedTabIds: [],
          domainWhitelist: [],
        },
        [TAB_ACTIVITY_STORAGE_KEY]: {
          '2': t0 - 20 * 60_000,
        },
      },
    });
    vi.stubGlobal('chrome', harness.chrome);
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        status: 200,
        headers: new Headers(),
        json: async () => ({ deals: [] }),
      }))
    );

    const bg = await import('../src/background');

    // Critical invariant for tests/tabRegistry.test.ts:551
    expect(harness.events.onStorageChanged.size()).toBe(1);

    // Wait for initial top-level bootstrapTabFreezerBackground() -> syncTabFreezerBackground()
    await vi.waitFor(() => {
      expect(harness.chrome.permissions.contains).toHaveBeenCalled();
      expect(harness.events.onActivated.size()).toBe(0);
    });
    expect(harness.alarmsMap.has(TAB_FREEZER_ALARM_NAME)).toBe(false);

    // Unrelated permission grant ('bookmarks') must not attach tabs listeners
    harness.events.onPermAdded.emit({ permissions: ['bookmarks'] });
    expect(harness.events.onActivated.size()).toBe(0);

    // Granting 'tabs' + setting autoFreezeMinutes=15 creates alarm & attaches listeners
    harness.granted.add('tabs');
    harness.events.onPermAdded.emit({ permissions: ['tabs'] });
    await vi.waitFor(() => {
      expect(harness.events.onActivated.size()).toBe(1);
    });
    expect(harness.alarmsMap.has(TAB_FREEZER_ALARM_NAME)).toBe(false); // autoFreezeMinutes still 0

    // Storage change: autoFreezeMinutes 0 -> 15 creates sweep alarm
    await saveTabFreezerPrefs({
      autoFreezeMinutes: 15,
      lockedTabIds: [],
      domainWhitelist: [],
    });
    harness.events.onStorageChanged.emit(
      {
        [TAB_FREEZER_PREFS_STORAGE_KEY]: {
          oldValue: { autoFreezeMinutes: 0, lockedTabIds: [], domainWhitelist: [] },
          newValue: { autoFreezeMinutes: 15, lockedTabIds: [], domainWhitelist: [] },
        },
      },
      'local'
    );
    await vi.waitFor(() => {
      expect(harness.alarmsMap.has(TAB_FREEZER_ALARM_NAME)).toBe(true);
    });

    // Alarm trigger runs sweep and discards stale tab 2
    harness.events.onAlarm.emit({
      name: TAB_FREEZER_ALARM_NAME,
      scheduledTime: Date.now(),
    });
    await vi.waitFor(() => {
      expect(harness.spies.tabsDiscard).toHaveBeenCalledWith(2);
    });

    // Storage change in sync area is ignored; local change 15 -> 0 clears alarm
    harness.events.onStorageChanged.emit(
      {
        [TAB_FREEZER_PREFS_STORAGE_KEY]: {
          oldValue: { autoFreezeMinutes: 15, lockedTabIds: [], domainWhitelist: [] },
          newValue: { autoFreezeMinutes: 0, lockedTabIds: [], domainWhitelist: [] },
        },
      },
      'sync'
    );
    expect(harness.alarmsMap.has(TAB_FREEZER_ALARM_NAME)).toBe(true);

    await saveTabFreezerPrefs({
      autoFreezeMinutes: 0,
      lockedTabIds: [],
      domainWhitelist: [],
    });
    harness.events.onStorageChanged.emit(
      {
        [TAB_FREEZER_PREFS_STORAGE_KEY]: {
          oldValue: { autoFreezeMinutes: 15, lockedTabIds: [], domainWhitelist: [] },
          newValue: { autoFreezeMinutes: 0, lockedTabIds: [], domainWhitelist: [] },
        },
      },
      'local'
    );
    await vi.waitFor(() => {
      expect(harness.alarmsMap.has(TAB_FREEZER_ALARM_NAME)).toBe(false);
    });

    // Revoking 'tabs' detaches listeners
    harness.granted.delete('tabs');
    harness.events.onPermRemoved.emit({ permissions: ['tabs'] });
    await vi.waitFor(() => {
      expect(harness.events.onActivated.size()).toBe(0);
    });

    // Existing pollUpdates & CLEAR_BADGE message handler remain intact
    await bg.pollUpdates();
    expect(harness.chrome.action.setBadgeText).toHaveBeenCalledWith({ text: '' });

    const sendResponse = vi.fn();
    harness.events.onMessage.emit(
      { type: 'CLEAR_BADGE' },
      {} as chrome.runtime.MessageSender,
      sendResponse
    );
    await vi.waitFor(() => {
      expect(sendResponse).toHaveBeenCalledWith({ ok: true });
    });
  });

  it('treats chrome.tabs.discard resolving undefined as failed, not discarded (GAP-7)', async () => {
    const t0 = 1_700_000_000_000;
    const harness = createChromeTestHarness({
      grantedPermissions: ['tabs'],
      tabs: [
        makeTab({ id: 1, active: true, url: 'https://a.com' }),
        makeTab({ id: 2, active: false, autoDiscardable: false, url: 'https://b.com' }),
      ],
      initialStorage: {
        [TAB_FREEZER_PREFS_STORAGE_KEY]: {
          autoFreezeMinutes: 5,
          lockedTabIds: [],
          domainWhitelist: [],
        },
        [TAB_ACTIVITY_STORAGE_KEY]: { '2': t0 - 10 * 60_000 },
      },
      discardImpl: async () => undefined as unknown as chrome.tabs.Tab,
    });
    vi.stubGlobal('chrome', harness.chrome);

    expect(await freezeTab(2)).toBe(false);
    const sweep = await runTabFreezerSweep(t0);
    expect(sweep.discardedTabIds).toEqual([]);
    expect(sweep.failedTabIds).toEqual([2]);
  });

  it('serializes syncTabFreezerAlarm with syncTabFreezerBackground so stale sync cannot resurrect cleared alarm (GAP-3)', async () => {
    const harness = createChromeTestHarness({
      grantedPermissions: ['tabs'],
      initialStorage: {
        [TAB_FREEZER_PREFS_STORAGE_KEY]: {
          autoFreezeMinutes: 15,
          lockedTabIds: [],
          domainWhitelist: [],
        },
      },
    });
    let resolveAlarmGet!: (a: chrome.alarms.Alarm | undefined) => void;
    harness.chrome.alarms.get.mockImplementationOnce(
      () =>
        new Promise<chrome.alarms.Alarm | undefined>((resolve) => {
          resolveAlarmGet = resolve;
        })
    );
    vi.stubGlobal('chrome', harness.chrome);

    const pBg = syncTabFreezerBackground();
    await vi.waitFor(() => expect(typeof resolveAlarmGet).toBe('function'));

    await saveTabFreezerPrefs({
      autoFreezeMinutes: 0,
      lockedTabIds: [],
      domainWhitelist: [],
    });
    const pClear = syncTabFreezerAlarm();
    resolveAlarmGet(undefined);
    await Promise.all([pBg, pClear]);

    expect(harness.alarmsMap.has(TAB_FREEZER_ALARM_NAME)).toBe(false);
  });

  it('attaches tabs listeners synchronously in background.ts cold-wake and verifies permission before writing (GAP-2)', async () => {
    vi.resetModules();
    const harness = createChromeTestHarness({
      grantedPermissions: ['tabs'],
      initialStorage: {
        [TAB_FREEZER_PREFS_STORAGE_KEY]: {
          autoFreezeMinutes: 5,
          lockedTabIds: [],
          domainWhitelist: [],
        },
      },
    });
    let resolvePerm!: (v: boolean) => void;
    harness.chrome.permissions.contains.mockImplementation(
      () =>
        new Promise<boolean>((r) => {
          resolvePerm = r;
        })
    );
    vi.stubGlobal('chrome', harness.chrome);

    await import('../src/background');
    // Listener must already be attached synchronously before permissions.contains resolves
    expect(harness.events.onActivated.size()).toBe(1);
    harness.events.onActivated.emit({ tabId: 77, windowId: 1 });
    resolvePerm(true);

    await vi.waitFor(async () => {
      const map = await loadTabActivityMap();
      expect(map['77']).toBeGreaterThan(0);
    });
  });

  it('uses pendingUrl fallback, strips data: favicons, and rejects malformed IPv6/port inputs (GAP-8a, GAP-8b, GAP-8d)', () => {
    const snap = buildTabFreezerSnapshot(
      [
        makeTab({
          id: 1,
          active: true,
          url: '',
          pendingUrl: 'https://docs.github.com/en',
          favIconUrl: 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg"/>',
        }),
        makeTab({
          id: 2,
          active: false,
          url: '',
          pendingUrl: 'https://github.com/explore',
          favIconUrl: 'https://github.com/favicon.ico',
        }),
      ],
      { autoFreezeMinutes: 0, lockedTabIds: [], domainWhitelist: ['github.com'] },
      {}
    );
    expect(snap.activeTabHostname).toBe('docs.github.com');
    expect(snap.tabs[0].favIconUrl).toBeUndefined();
    expect(snap.tabs[1].favIconUrl).toBe('https://github.com/favicon.ico');
    expect(snap.tabs[1].protectionReason).toBe('whitelist');

    expect(validateWhitelistDomainInput('[:::a]')).toEqual({ ok: false, error: 'invalid_domain' });
    expect(validateWhitelistDomainInput('example.com:99999')).toEqual({
      ok: false,
      error: 'invalid_domain',
    });
    expect(validateWhitelistDomainInput('example.com:0')).toEqual({
      ok: false,
      error: 'invalid_domain',
    });
    expect(validateWhitelistDomainInput('https://example.com:99999')).toEqual({
      ok: false,
      error: 'invalid_domain',
    });
    expect(validateWhitelistDomainInput('[::1]:65535')).toEqual({
      ok: true,
      domain: '[::1]',
    });
    expect(validateWhitelistDomainInput('foo:8080:9090')).toEqual({
      ok: false,
      error: 'invalid_domain',
    });
    expect(validateWhitelistDomainInput('example.com:')).toEqual({
      ok: false,
      error: 'invalid_domain',
    });
    expect(validateWhitelistDomainInput('https://example.com:')).toEqual({
      ok: false,
      error: 'invalid_domain',
    });
    expect(validateWhitelistDomainInput('[::1]:8080:9090')).toEqual({
      ok: false,
      error: 'invalid_domain',
    });
  });

  it('activates tabs with window focus, builds tabGroups tree, and handles group/ungroup + freezeGroupTabs', async () => {
    const tabsUpdate = vi.fn(async () => ({}));
    const tabsMove = vi.fn(async () => ({}));
    const tabsGroup = vi.fn(async () => 10);
    const tabsUngroup = vi.fn(async () => {});
    const tabsDiscard = vi.fn(async (id: number) => ({ id, discarded: true }));
    const windowsUpdate = vi.fn(async () => ({}));
    const tabGroupsQuery = vi.fn(async () => [
      { id: 10, windowId: 1, title: 'Work', color: 'blue' as const, collapsed: false },
    ]);

    vi.stubGlobal('chrome', {
      permissions: { contains: vi.fn(async () => true) },
      tabs: {
        query: vi.fn(async () => [
          makeTab({ id: 1, windowId: 1, groupId: 10, index: 0, active: false, discarded: true, url: 'https://work.dev' }),
          makeTab({ id: 2, windowId: 2, groupId: -1, index: 0, active: false, discarded: false, url: 'https://free.dev' }),
        ]),
        update: tabsUpdate,
        move: tabsMove,
        group: tabsGroup,
        ungroup: tabsUngroup,
        discard: tabsDiscard,
      },
      windows: { update: windowsUpdate },
      tabGroups: { query: tabGroupsQuery },
    });

    expect(await queryTabGroups('current', 1)).toEqual([
      { id: 10, windowId: 1, title: 'Work', color: 'blue', collapsed: false },
    ]);
    const snap = await queryFreezerSnapshot(DEFAULT_TAB_FREEZER_PREFS, {}, 'all');
    expect(snap.groups).toEqual([
      { id: 10, windowId: 1, title: 'Work', color: 'blue', collapsed: false },
    ]);
    expect(snap.tabs[0].groupId).toBe(10);
    expect(snap.tabs[1].groupId).toBe(-1);

    expect(await activateTab(1, 2)).toBe(true);
    expect(tabsUpdate).toHaveBeenCalledWith(1, { active: true });
    expect(windowsUpdate).toHaveBeenCalledWith(2, { focused: true });

    // Cross-window drag moves window first, then groups
    expect(await moveTabToGroup(2, 10, 1, 2)).toBe(true);
    expect(tabsMove).toHaveBeenCalledWith(2, { windowId: 1, index: -1 });
    expect(tabsGroup).toHaveBeenCalledWith({ groupId: 10, tabIds: 2 });

    expect(await ungroupTab(1)).toBe(true);
    expect(tabsUngroup).toHaveBeenCalledWith(1);

    const freezeGroupRes = await freezeGroupTabs(
      [
        {
          id: 2,
          windowId: 1,
          groupId: 10,
          index: 1,
          title: 'Free',
          url: 'https://free.dev',
          hostname: 'free.dev',
          active: false,
          pinned: false,
          audible: false,
          discarded: false,
          locked: false,
          protectionReason: null,
          canFreeze: true,
        },
        {
          id: 3,
          windowId: 1,
          groupId: -1,
          index: 2,
          title: 'Other',
          url: 'https://other.dev',
          hostname: 'other.dev',
          active: false,
          pinned: false,
          audible: false,
          discarded: false,
          locked: false,
          protectionReason: null,
          canFreeze: true,
        },
      ],
      10,
      DEFAULT_TAB_FREEZER_PREFS
    );
    expect(freezeGroupRes.attempted).toBe(1);
    expect(tabsDiscard).toHaveBeenCalledWith(2);

    const groupedHtml = renderToStaticMarkup(
      React.createElement(TabFreezerView, {
        lang: 'zh',
        isActive: true,
        initialPermissionState: { checked: true, tabs: true, tabGroups: true, granted: true, error: null },
        initialPrefs: DEFAULT_TAB_FREEZER_PREFS,
        initialSnapshot: snap,
      })
    );
    expect(groupedHtml).toContain('data-testid="freezer-group-10"');
    expect(groupedHtml).toContain('data-testid="freezer-ungrouped-zone"');
    expect(groupedHtml).toContain('data-testid="freezer-tab-activate-1"');
    expect(groupedHtml).toContain('data-testid="freezer-tab-bookmark-1"');
  });

  it('executes external URL drops in TabFreezer: moves to target group, freezes freezable tab, counts protected/unmatched', async () => {
    const tabsGroup = vi.fn(async () => 10);
    const tabsDiscard = vi.fn(async (id: number) => ({ id, discarded: true }));
    vi.stubGlobal('chrome', {
      permissions: { contains: vi.fn(async () => true) },
      tabs: {
        query: vi.fn(async () => [
          { id: 2, windowId: 1, groupId: -1, active: false, pinned: false, audible: false, url: 'https://free.dev/' },
          { id: 3, windowId: 1, groupId: -1, active: true, pinned: false, audible: false, url: 'https://active.dev/' },
        ]),
        group: tabsGroup,
        discard: tabsDiscard,
      },
    });

    const snapshot = buildTabFreezerSnapshot(
      [
        makeTab({ id: 2, windowId: 1, groupId: -1, active: false, discarded: false, url: 'https://free.dev/' }),
        makeTab({ id: 3, windowId: 1, groupId: -1, active: true, discarded: false, url: 'https://active.dev/' }),
      ],
      DEFAULT_TAB_FREEZER_PREFS,
      {},
      [{ id: 10, windowId: 1, title: 'Work', color: 'blue', collapsed: false }]
    );

    const res = await executeFreezerDrop(
      {
        sourceKind: 'external_url',
        items: [
          { url: 'https://free.dev/', title: 'Free', source: 'external_url' },
          { url: 'https://active.dev/', title: 'Active', source: 'external_url' },
          { url: 'https://unknown.dev/', title: 'Unknown', source: 'external_url' },
        ],
      },
      snapshot,
      DEFAULT_TAB_FREEZER_PREFS,
      { id: 10, windowId: 1, title: 'Work', color: 'blue', collapsed: false }
    );

    expect(res).toEqual({
      totalMatched: 2,
      movedToGroup: 2,
      frozen: 1,
      skippedProtected: 1,
      unmatched: 1,
    });
    expect(tabsGroup).toHaveBeenCalledWith({ groupId: 10, tabIds: 2 });
    expect(tabsDiscard).toHaveBeenCalledTimes(1);
    expect(tabsDiscard).toHaveBeenCalledWith(2);
  });
});
