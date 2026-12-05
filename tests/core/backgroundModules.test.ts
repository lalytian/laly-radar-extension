import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  AI_HOTSPOTS_LATEST_KEY,
  AI_HOTSPOTS_SEEN_KEY,
  AI_HOTSPOTS_UNSEEN_KEY,
  AUTH_SESSION_KEY,
  CHANNELS_LAST_CHECKED_KEY,
  DEALS_BACKOFF_UNTIL_KEY,
  LATEST_KEY,
  MUST_GRAB_UNSEEN_KEY,
  PULSE_ETAG_KEY,
  SEEN_KEY,
  UI_PREFS_KEY,
} from '../../src/background/constants';
import {
  pollPluginPulse,
  readStoredAccessToken,
  runPollUpdates,
  shouldPollHotspotsFromPrefs,
  syncActionBadge,
} from '../../src/background/pulsePoller';
import {
  createRuntimeMessageHandler,
  handleNotificationClicked,
} from '../../src/background/runtimeMessages';

function makeBgTestEnv(initial: Record<string, unknown> = {}) {
  const store: Record<string, unknown> = { ...initial };
  const setBadgeText = vi.fn(async () => {});
  const setBadgeBackgroundColor = vi.fn(async () => {});
  const setBadgeTextColor = vi.fn(async () => {});
  const tabsCreate = vi.fn(async () => ({}));
  const tabsQuery = vi.fn(async () => [{ id: 10, windowId: 77 }]);
  const sidePanelOpen = vi.fn(async () => {});
  const sendMessage = vi.fn(async () => {});
  const permissionsContains = vi.fn(async () => false);

  const chromeMock = {
    runtime: {
      getManifest: vi.fn(() => ({ version: '1.1.1' })),
      sendMessage,
    },
    action: {
      setBadgeText,
      setBadgeBackgroundColor,
      setBadgeTextColor,
    },
    tabs: {
      create: tabsCreate,
      query: tabsQuery,
    },
    sidePanel: {
      open: sidePanelOpen,
    },
    permissions: {
      contains: permissionsContains,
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
    },
  };

  return {
    store,
    setBadgeText,
    setBadgeBackgroundColor,
    tabsCreate,
    tabsQuery,
    sidePanelOpen,
    sendMessage,
    permissionsContains,
    chromeMock,
  };
}

describe('src/background/pulsePoller.ts & runtimeMessages.ts', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('syncActionBadge deduplicates overlapping alerts, caps at +99, and respects badgeMode=off', async () => {
    const env = makeBgTestEnv({
      [MUST_GRAB_UNSEEN_KEY]: 2,
      [AI_HOTSPOTS_UNSEEN_KEY]: 1,
      laly_notif_unread_count_v1: 4,
      laly_radar_notifications_v1: [
        { id: 'must_grab:1', read: false },
        { id: 'hotspot:2', read: false },
        { id: 'rem:3', read: false },
      ],
      [UI_PREFS_KEY]: { enabledTabs: ['deals'] },
    });
    vi.stubGlobal('chrome', env.chromeMock);

    await syncActionBadge();
    expect(env.setBadgeText).toHaveBeenLastCalledWith({ text: '+5' });

    env.store[MUST_GRAB_UNSEEN_KEY] = 150;
    await syncActionBadge();
    expect(env.setBadgeText).toHaveBeenLastCalledWith({ text: '+99' });

    env.store.laly_radar_user_prefs_v1 = {
      notifications: { channels: { extension: { badgeMode: 'off' } } },
    };
    await syncActionBadge();
    expect(env.setBadgeText).toHaveBeenLastCalledWith({ text: '' });
  });

  it('shouldPollHotspotsFromPrefs & readStoredAccessToken handle missing, expired, and valid values', async () => {
    expect(shouldPollHotspotsFromPrefs(null)).toBe(true);
    expect(shouldPollHotspotsFromPrefs({ enabledTabs: ['bookmarks'] })).toBe(false);
    expect(shouldPollHotspotsFromPrefs({ enabledTabs: ['reset'] })).toBe(true);
    expect(shouldPollHotspotsFromPrefs({ enabledTabs: ['ai-news'] })).toBe(true);

    const env = makeBgTestEnv({
      [AUTH_SESSION_KEY]: { access_token: 'expired-tok', expires_at: Date.now() - 1000 },
    });
    vi.stubGlobal('chrome', env.chromeMock);
    expect(await readStoredAccessToken()).toBeUndefined();

    env.store[AUTH_SESSION_KEY] = { access_token: 'live-tok', expires_at: Date.now() + 60_000 };
    expect(await readStoredAccessToken()).toBe('live-tok');
  });

  it('pollPluginPulse handles 200 resets_pending/must_grab_head, 304, and 429 Retry-After backoff', async () => {
    const env = makeBgTestEnv({
      [SEEN_KEY]: ['d-old'],
      [AI_HOTSPOTS_SEEN_KEY]: ['h-old'],
    });
    vi.stubGlobal('chrome', env.chromeMock);

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Headers({ etag: 'W/"p-1"' }),
        json: async () => ({
          ok: true,
          data: {
            radar_counts: { clues: 50 },
            deals_latest_cursor: 'cur-9',
            must_grab_head: [
              { event_id: 'd-new-1', display_title: 'Deal One' },
              { event_id: 'd-new-2', title: 'Deal Two' },
            ],
            resets_pending: {
              items: [{ id: 88, event_key: 'codex-reset', product_name: 'Codex' }],
            },
          },
        }),
      })
      .mockResolvedValueOnce({
        ok: false,
        status: 304,
        headers: new Headers(),
      })
      .mockResolvedValueOnce({
        ok: false,
        status: 429,
        headers: new Headers({ 'Retry-After': '15' }),
      });
    vi.stubGlobal('fetch', fetchMock);

    await pollPluginPulse({ dealsEnabled: true, hotspotsEnabled: true });
    expect(env.store[PULSE_ETAG_KEY]).toBe('W/"p-1"');
    expect(env.store[MUST_GRAB_UNSEEN_KEY]).toBe(2);
    expect(env.store[AI_HOTSPOTS_UNSEEN_KEY]).toBe(1);
    expect(env.store[LATEST_KEY]).toEqual(['d-new-1', 'd-new-2']);

    await pollPluginPulse({ dealsEnabled: true, hotspotsEnabled: true });
    await pollPluginPulse({ dealsEnabled: true, hotspotsEnabled: true });
    expect(Number(env.store[DEALS_BACKOFF_UNTIL_KEY])).toBeGreaterThan(Date.now());

    // runPollUpdates under backoff skips network pulse
    fetchMock.mockClear();
    env.store[CHANNELS_LAST_CHECKED_KEY] = Date.now();
    await runPollUpdates({
      syncReminderAlarm: vi.fn(async () => {}),
      syncDynamicAlarms: vi.fn(async () => {}),
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('handleNotificationClicked and runtimeMessages cover all bridge & panel message types', async () => {
    const env = makeBgTestEnv({
      laly_radar_notifications_v1: [{ id: 'n1', targetTab: 'reset', read: false }],
      [UI_PREFS_KEY]: { enabledTabs: ['deals', 'bookmarks'] },
      [LATEST_KEY]: ['d1'],
      [AI_HOTSPOTS_LATEST_KEY]: ['h1'],
      laly_radar_auth_session: { access_token: 'tok-1', expires_at: Date.now() + 60_000 },
    });
    vi.stubGlobal('chrome', env.chromeMock);
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        status: 200,
        headers: new Headers(),
        json: async () => ({ ok: true, data: {} }),
      }))
    );

    await handleNotificationClicked('laly-notif:n1');
    expect(env.sidePanelOpen).toHaveBeenCalledWith({ windowId: 77 });

    env.store.laly_radar_user_prefs_v1 = {
      notifications: { channels: { extension: { clickTarget: 'portal' } } },
    };
    await handleNotificationClicked('laly-notif:n1');
    expect(env.tabsCreate).toHaveBeenCalledWith({ url: 'https://lalyvip.com/' });

    const handler = createRuntimeMessageHandler({
      pollUpdates: vi.fn(async () => {}),
      syncDynamicAlarms: vi.fn(async () => {}),
    });

    const dispatch = (msg: Record<string, unknown>, sender: chrome.runtime.MessageSender = {}) =>
      new Promise<Record<string, unknown>>((resolve) => {
        const isAsync = handler(msg, sender, (res) => resolve((res ?? {}) as Record<string, unknown>));
        if (!isAsync && sender.tab === undefined && msg.type === 'UNKNOWN') {
          resolve({ handled: false });
        }
      });

    expect(handler({ type: 'UNKNOWN' }, {}, vi.fn())).toBe(false);

    const openMissing = await dispatch({ type: 'OPEN_SIDE_PANEL' }, {});
    expect(openMissing.ok).toBe(false);

    const openOk = await dispatch(
      { type: 'OPEN_SIDE_PANEL', targetTab: 'deals', targetSection: 'account' },
      { tab: { id: 1, windowId: 9, index: 0, pinned: false, highlighted: false, incognito: false, selected: false, active: true, discarded: false, autoDiscardable: true, frozen: false, groupId: -1 } }
    );
    expect(openOk.ok).toBe(true);

    const status = await dispatch({ type: 'EXT_GET_STATUS' });
    expect(status.ok).toBe(true);
    expect(status.authenticated).toBe(true);

    const enabledRes = await dispatch({
      type: 'EXT_ENABLE_CHANNEL',
      channelIds: ['relays'],
      activateFirst: true,
    });
    expect(enabledRes).toEqual({ ok: true, enabledIds: ['relays'] });

    const syncChRes = await dispatch({
      type: 'EXT_SYNC_USER_CHANNELS',
      enabledIds: ['deals', 'saved'],
      dynamicEnabledIds: [],
    });
    expect(syncChRes.ok).toBe(true);

    const permsRes = await dispatch({ type: 'EXT_GET_PERMISSIONS' });
    expect(permsRes.ok).toBe(true);

    const readMissingPerm = await dispatch({
      type: 'EXT_READ_LOCAL_BOOKMARKS',
      includeBookmarks: true,
      includeTabStash: false,
    });
    expect(readMissingPerm).toMatchObject({ ok: false, reason: 'missing_bookmarks_perm', version: 2 });

    const syncPrefsRes = await dispatch({ type: 'EXT_SYNC_NOW', scope: 'preferences' });
    expect(syncPrefsRes.ok).toBe(true);

    const notifRes = await dispatch({ type: 'EXT_NOTIF_READ_SYNC', action: 'clear_read' });
    expect(notifRes.ok).toBe(true);

    const refreshChRes = await dispatch({ type: 'EXT_REFRESH_CHANNELS' });
    expect(refreshChRes).toHaveProperty('lkgKey');

    const prefsWebRes = await dispatch({ type: 'EXT_PREFS_UPDATED_FROM_WEB' });
    expect(prefsWebRes).toHaveProperty('ok');

    const logoutRes = await dispatch({ type: 'AUTH_STATE_CHANGED', authenticated: false });
    expect(logoutRes.ok).toBe(true);
    expect(env.store[AUTH_SESSION_KEY]).toBeUndefined();

    const clearBadgeRes = await dispatch({ type: 'CLEAR_BADGE' });
    expect(clearBadgeRes.ok).toBe(true);
    expect(env.store[SEEN_KEY]).toEqual(['d1']);
    expect(env.store[AI_HOTSPOTS_SEEN_KEY]).toEqual(['h1']);
  });
});
