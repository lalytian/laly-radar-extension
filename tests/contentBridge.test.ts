import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';

const ROOT = path.resolve(fileURLToPath(new URL('.', import.meta.url)), '..');

function createContentBridgeHarness(origin = 'https://lalyvip.com') {
  const windowListeners = new Map<string, Set<(ev: unknown) => void>>();
  const storageListeners: Array<
    (changes: Record<string, chrome.storage.StorageChange>, areaName: string) => void
  > = [];
  const postMessageSpy = vi.fn();
  const sendMessageSpy = vi.fn(
    (_msg: Record<string, unknown>, cb?: (res?: Record<string, unknown>) => void) => {
      cb?.({ ok: true });
    }
  );

  const locationObj = {
    origin,
    pathname: '/',
    hostname: new URL(origin).hostname,
  };

  const windowMock = {
    location: locationObj,
    postMessage: postMessageSpy,
    addEventListener: vi.fn((type: string, fn: (ev: unknown) => void) => {
      if (!windowListeners.has(type)) windowListeners.set(type, new Set());
      windowListeners.get(type)!.add(fn);
    }),
    removeEventListener: vi.fn((type: string, fn: (ev: unknown) => void) => {
      windowListeners.get(type)?.delete(fn);
    }),
  };

  const documentMock = {
    documentElement: {
      dataset: {} as Record<string, string>,
    },
    addEventListener: vi.fn(),
  };

  const chromeMock = {
    runtime: {
      lastError: undefined as { message?: string } | undefined,
      getManifest: vi.fn(() => ({ version: '1.1.1' })),
      sendMessage: sendMessageSpy,
    },
    storage: {
      local: {
        get: vi.fn(async () => ({})),
        set: vi.fn(async () => {}),
      },
      onChanged: {
        addListener: vi.fn((cb) => {
          storageListeners.push(cb);
        }),
      },
    },
  };

  const dispatchWindowMessage = (data: unknown, evOrigin = origin) => {
    for (const fn of windowListeners.get('message') ?? []) {
      fn({ source: windowMock, origin: evOrigin, data });
    }
  };

  const emitStorageChange = (
    changes: Record<string, chrome.storage.StorageChange>,
    areaName = 'local'
  ) => {
    for (const fn of storageListeners) {
      fn(changes, areaName);
    }
  };

  return {
    windowMock,
    locationObj,
    documentMock,
    chromeMock,
    postMessageSpy,
    sendMessageSpy,
    dispatchWindowMessage,
    emitStorageChange,
  };
}

describe('src/contentBridge.ts — v2 bidirectional protocol, unwrapping & echo-loop guard (AC-5, AC-6)', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it('removes all deprecated LALY_EXT_* symbols from src/contentBridge.ts', () => {
    const content = fs.readFileSync(path.join(ROOT, 'src', 'contentBridge.ts'), 'utf8');
    expect(content).not.toContain('LALY_EXT_');
  });

  it('unwraps GET_TAB_STASH & GET_BOOKMARKS_TREE LALY_BRIDGE_RESPONSE.data cleanly without leaking ok:true', async () => {
    vi.resetModules();
    const h = createContentBridgeHarness();
    h.sendMessageSpy.mockImplementation((msg, cb) => {
      if (msg.type === 'EXT_READ_LOCAL_BOOKMARKS') {
        cb?.({
          ok: true,
          version: 2,
          totalCount: 1,
          filteredCount: 0,
          folders: [
            {
              id: msg.includeTabStash ? 'stash:1' : 'bm:1',
              title: msg.includeTabStash ? 'Stashed' : 'Bookmarks Bar',
              kind: msg.includeTabStash ? 'stash_group' : 'bookmark_folder',
              count: 1,
              items: [
                {
                  id: 'item-1',
                  title: 'Example',
                  url: 'https://lalyvip.com/',
                  addedAt: '2026-12-04T00:00:00.000Z',
                  extraFieldShouldBeStripped: true,
                },
              ],
            },
          ],
        });
        return;
      }
      cb?.({ ok: true });
    });

    vi.stubGlobal('window', h.windowMock);
    vi.stubGlobal('location', h.locationObj);
    vi.stubGlobal('document', h.documentMock);
    vi.stubGlobal('chrome', h.chromeMock);

    await import('../src/contentBridge');
    expect(h.documentMock.documentElement.dataset.lalyRadarExt).toBe('1.1.1');
    expect(h.documentMock.documentElement.dataset.lalyRadarExtProtocol).toBe('2');

    h.dispatchWindowMessage({
      type: 'LALY_BRIDGE_REQUEST',
      action: 'GET_TAB_STASH',
      reqId: 'req-stash-1',
    });
    h.dispatchWindowMessage({
      type: 'LALY_BRIDGE_REQUEST',
      action: 'GET_BOOKMARKS_TREE',
      reqId: 'req-bm-1',
    });

    expect(h.postMessageSpy).toHaveBeenCalledTimes(2);
    const [stashMsg] = h.postMessageSpy.mock.calls[0];
    expect(stashMsg).toEqual({
      type: 'LALY_BRIDGE_RESPONSE',
      reqId: 'req-stash-1',
      ok: true,
      data: {
        version: 2,
        totalCount: 1,
        filteredCount: 0,
        folders: [
          {
            id: 'stash:1',
            title: 'Stashed',
            kind: 'stash_group',
            count: 1,
            items: [
              {
                id: 'item-1',
                title: 'Example',
                url: 'https://lalyvip.com/',
                addedAt: '2026-12-04T00:00:00.000Z',
              },
            ],
          },
        ],
      },
    });
    expect('ok' in stashMsg.data).toBe(false);

    const [bmMsg] = h.postMessageSpy.mock.calls[1];
    expect(bmMsg.ok).toBe(true);
    expect(bmMsg.reqId).toBe('req-bm-1');
    expect(bmMsg.data.version).toBe(2);
    expect(bmMsg.data.folders[0].kind).toBe('bookmark_folder');
    expect('ok' in bmMsg.data).toBe(false);
  });

  it('emits Ext->Web LALY_AUTH_CHANGED & dynamic-domain LALY_PREFS_UPDATED and enforces echo-loop guard', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-04T12:00:00Z'));
    vi.resetModules();

    const h = createContentBridgeHarness();
    vi.stubGlobal('window', h.windowMock);
    vi.stubGlobal('location', h.locationObj);
    vi.stubGlobal('document', h.documentMock);
    vi.stubGlobal('chrome', h.chromeMock);

    await import('../src/contentBridge');

    // 1. Ext -> Web LALY_AUTH_CHANGED on storage change
    h.emitStorageChange({
      laly_radar_auth_session: {
        oldValue: undefined,
        newValue: { access_token: 'tok-1' },
      },
    });
    expect(h.postMessageSpy).toHaveBeenLastCalledWith(
      {
        source: 'laly-radar-extension',
        type: 'LALY_AUTH_CHANGED',
        loggedIn: true,
      },
      'https://lalyvip.com'
    );

    // 2. Ext -> Web LALY_PREFS_UPDATED with dynamic domain ('notifications' vs 'extension')
    h.postMessageSpy.mockClear();
    h.emitStorageChange({
      laly_radar_user_prefs_v1: {
        oldValue: {
          updatedAt: '2026-12-04T11:00:00Z',
          notifications: { quietHours: { enabled: false } },
          channels: { enabledIds: ['deals'] },
        },
        newValue: {
          updatedAt: '2026-12-04T12:00:00Z',
          notifications: { quietHours: { enabled: true } },
          channels: { enabledIds: ['deals'] },
        },
      },
    });
    expect(h.postMessageSpy).toHaveBeenCalledTimes(1);
    expect(h.postMessageSpy).toHaveBeenLastCalledWith(
      {
        source: 'laly-radar-extension',
        type: 'LALY_PREFS_UPDATED',
        domain: 'notifications',
        updatedAt: '2026-12-04T12:00:00Z',
      },
      'https://lalyvip.com'
    );

    h.postMessageSpy.mockClear();
    h.emitStorageChange({
      laly_radar_user_prefs_v1: {
        oldValue: {
          updatedAt: '2026-12-04T12:00:00Z',
          notifications: { quietHours: { enabled: true } },
          channels: { enabledIds: ['deals'] },
        },
        newValue: {
          updatedAt: '2026-12-04T12:01:00Z',
          notifications: { quietHours: { enabled: true } },
          channels: { enabledIds: ['deals', 'relays'] },
        },
      },
    });
    expect(h.postMessageSpy).toHaveBeenCalledTimes(1);
    expect(h.postMessageSpy).toHaveBeenLastCalledWith(
      {
        source: 'laly-radar-extension',
        type: 'LALY_PREFS_UPDATED',
        domain: 'extension',
        updatedAt: '2026-12-04T12:01:00Z',
      },
      'https://lalyvip.com'
    );

    // 3. Echo-loop guard: ignore messages tagged with source === 'laly-radar-extension'
    h.sendMessageSpy.mockClear();
    h.dispatchWindowMessage({
      source: 'laly-radar-extension',
      type: 'LALY_AUTH_CHANGED',
      loggedIn: false,
    });
    expect(h.sendMessageSpy).not.toHaveBeenCalled();

    // 4. Web -> Ext LALY_AUTH_CHANGED suppresses immediate storage echo for matching state
    h.postMessageSpy.mockClear();
    h.dispatchWindowMessage({
      type: 'LALY_AUTH_CHANGED',
      loggedIn: false,
    });
    expect(h.sendMessageSpy).toHaveBeenCalledWith(
      { type: 'AUTH_STATE_CHANGED', authenticated: false },
      expect.any(Function)
    );
    h.emitStorageChange({
      laly_radar_auth_session: {
        oldValue: { access_token: 'tok-1' },
        newValue: undefined,
      },
    });
    expect(h.postMessageSpy).not.toHaveBeenCalled();

    // 5. Web -> Ext LALY_PREFS_UPDATED(domain: 'notifications') suppresses notifications echo only
    h.dispatchWindowMessage({
      type: 'LALY_PREFS_UPDATED',
      domain: 'notifications',
      updatedAt: '2026-12-04T12:02:00Z',
    });
    expect(h.sendMessageSpy).toHaveBeenCalledWith(
      {
        type: 'EXT_PREFS_UPDATED_FROM_WEB',
        domain: 'notifications',
        updatedAt: '2026-12-04T12:02:00Z',
      },
      expect.any(Function)
    );
    h.emitStorageChange({
      laly_radar_user_prefs_v1: {
        oldValue: {
          notifications: { quietHours: { enabled: true } },
          channels: { enabledIds: ['deals', 'relays'] },
        },
        newValue: {
          updatedAt: '2026-12-04T12:02:05Z',
          notifications: { quietHours: { enabled: false } },
          channels: { enabledIds: ['deals', 'relays'] },
        },
      },
    });
    expect(h.postMessageSpy).not.toHaveBeenCalled();

    // Domain-scoped: extension change still emits while notifications is suppressed
    h.emitStorageChange({
      laly_radar_user_prefs_v1: {
        oldValue: {
          notifications: { quietHours: { enabled: false } },
          channels: { enabledIds: ['deals', 'relays'] },
        },
        newValue: {
          updatedAt: '2026-12-04T12:02:06Z',
          notifications: { quietHours: { enabled: false } },
          channels: { enabledIds: ['deals', 'relays', 'notes'] },
        },
      },
    });
    expect(h.postMessageSpy).toHaveBeenCalledTimes(1);
    expect(h.postMessageSpy).toHaveBeenLastCalledWith(
      {
        source: 'laly-radar-extension',
        type: 'LALY_PREFS_UPDATED',
        domain: 'extension',
        updatedAt: '2026-12-04T12:02:06Z',
      },
      'https://lalyvip.com'
    );

    // After echo suppression window expires (>3000ms), auth/notifications emit again
    vi.advanceTimersByTime(3500);
    h.postMessageSpy.mockClear();
    h.emitStorageChange({
      laly_radar_auth_session: {
        oldValue: undefined,
        newValue: { access_token: 'tok-2' },
      },
    });
    expect(h.postMessageSpy).toHaveBeenCalledTimes(1);
  });

  it('suppresses rapid back-to-back notifications & extension domains independently, rejects empty ev.origin, and forwards section on LALY_OPEN_SIDE_PANEL', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-04T12:00:00Z'));
    vi.resetModules();

    const h = createContentBridgeHarness('https://lalyvip.com');
    vi.stubGlobal('window', h.windowMock);
    vi.stubGlobal('location', h.locationObj);
    vi.stubGlobal('document', h.documentMock);
    vi.stubGlobal('chrome', h.chromeMock);

    await import('../src/contentBridge');

    // (a) Rapid back-to-back Web->Ext LALY_PREFS_UPDATED for notifications then extension suppresses BOTH domains independently
    h.dispatchWindowMessage({
      type: 'LALY_PREFS_UPDATED',
      domain: 'notifications',
      updatedAt: '2026-12-04T12:00:01Z',
    });
    h.dispatchWindowMessage({
      type: 'LALY_PREFS_UPDATED',
      domain: 'extension',
      updatedAt: '2026-12-04T12:00:02Z',
    });
    h.postMessageSpy.mockClear();
    h.emitStorageChange({
      laly_radar_user_prefs_v1: {
        oldValue: {
          notifications: { quietHours: { enabled: false } },
          channels: { enabledIds: ['deals'] },
        },
        newValue: {
          updatedAt: '2026-12-04T12:00:03Z',
          notifications: { quietHours: { enabled: true } },
          channels: { enabledIds: ['deals', 'notes'] },
        },
      },
    });
    expect(h.postMessageSpy).not.toHaveBeenCalled();

    // (b) Empty ev.origin === '' is rejected on HTTPS origin
    h.sendMessageSpy.mockClear();
    h.dispatchWindowMessage(
      {
        type: 'LALY_BRIDGE_REQUEST',
        reqId: 'req-empty-origin',
        action: 'GET_STATUS',
      },
      ''
    );
    expect(h.sendMessageSpy).not.toHaveBeenCalled();
    expect(h.postMessageSpy).not.toHaveBeenCalled();

    // (c) LALY_OPEN_SIDE_PANEL supports section field (fire-and-forget + reqId bridge)
    h.dispatchWindowMessage({
      type: 'LALY_OPEN_SIDE_PANEL',
      tab: 'settings',
      section: 'notifications',
    });
    expect(h.sendMessageSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'OPEN_SIDE_PANEL',
        targetTab: 'settings',
        targetSection: 'notifications',
      }),
      expect.any(Function)
    );
  });
});
