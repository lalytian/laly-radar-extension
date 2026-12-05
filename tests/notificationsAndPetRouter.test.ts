import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_USER_PREFERENCES,
  isInQuietHours,
  mergeUserPreferences,
  sanitizeUserPreferences,
} from '../src/lib/preferences';
import {
  clearReadNotifications,
  computeUnifiedBadgeCount,
  drainPendingPetNotifications,
  enqueueBackgroundAlerts,
  loadLocalNotifications,
  loadPendingPetNotifications,
  markNotificationsRead,
  NOTIF_ETAG_KEY,
  NOTIF_ITEMS_KEY,
  NOTIF_PENDING_PET_KEY,
  NOTIF_SEEN_IDS_KEY,
  NOTIF_UNREAD_COUNT_KEY,
  pollUnreadNotifications,
} from '../src/lib/notifications';
import {
  coalesceEventsForPet,
  mapNotificationToPetEvent,
  type PetRoutableEvent,
} from '../src/lib/petEventRouter';
import { evaluateDueReminders, type ReminderItem } from '../src/lib/reminders';
import { storageRemove } from '../src/lib/cache';

describe('preferences, notifications badge & petEventRouter', () => {
  it('checks cross-midnight and same-day quiet hours accurately', () => {
    const nightWindow = { enabled: true, start: '23:00', end: '08:00' };
    expect(isInQuietHours(nightWindow, new Date(2026, 11, 2, 23, 30))).toBe(true);
    expect(isInQuietHours(nightWindow, new Date(2026, 11, 2, 3, 15))).toBe(true);
    expect(isInQuietHours(nightWindow, new Date(2026, 11, 2, 8, 0))).toBe(false);
    expect(isInQuietHours(nightWindow, new Date(2026, 11, 2, 14, 0))).toBe(false);

    const noonWindow = { enabled: true, start: '12:00', end: '14:00' };
    expect(isInQuietHours(noonWindow, new Date(2026, 11, 2, 13, 0))).toBe(true);
    expect(isInQuietHours(noonWindow, new Date(2026, 11, 2, 15, 0))).toBe(false);

    expect(isInQuietHours({ enabled: false, start: '00:00', end: '23:59' })).toBe(false);
  });

  it('keeps cloudSyncEnabled=false by default and computes unified badge modes', () => {
    expect(DEFAULT_USER_PREFERENCES.bookmarkSync.cloudSyncEnabled).toBe(false);
    expect(computeUnifiedBadgeCount('all', 2, 3, 1)).toBe(6);
    expect(computeUnifiedBadgeCount('important', 2, 3, 1)).toBe(2);
    expect(computeUnifiedBadgeCount('off', 5, 5, 5)).toBe(0);
  });

  it('coalesces 10 simultaneous events into a single highest-priority pet cue', () => {
    const events: PetRoutableEvent[] = [
      { id: 'n1', channelId: 'deals', kind: 'must_grab', title: '必抢优惠 1' },
      { id: 'n2', channelId: 'deals', kind: 'must_grab', title: '必抢优惠 2' },
      { id: 'n3', channelId: 'reset', kind: 'reset', title: 'Claude 额度已重置' },
      { id: 'n4', channelId: 'reminders', kind: 'reminder', title: 'Oracle ARM 保活到期', notifIds: ['rem-1'] },
      { id: 'n5', channelId: 'trending', kind: 'hotspot', title: 'GitHub 飙升仓库' },
      { id: 'n6', channelId: 'bookmarks', kind: 'bookmark', title: '书签同步完成' },
    ];

    const prefs = structuredClone(DEFAULT_USER_PREFERENCES);
    const enabled = new Set(['deals', 'reset', 'trending', 'bookmarks']);

    const decision = coalesceEventsForPet(events, prefs, enabled, new Date(2026, 11, 2, 15, 0));
    expect(decision).not.toBeNull();
    expect(decision!.kind).toBe('cue');
    if (decision?.kind === 'cue') {
      expect(decision.title).toContain('Oracle ARM 保活到期');
      expect(decision.title).toContain('(+3)'); // only 4 important events out of 6 match 'important' level
      expect(decision.jumpStyle).toBe('left_wall_super_bounce');
      expect(decision.notifIds).toContain('rem-1');
    }

    // All activity level includes hotspot + bookmark too -> +5
    const allPrefs = mergeUserPreferences(prefs, {
      pet: { activityLevel: 'all' },
      notifications: { perChannelRules: { trending: { badge: true, popup: false, petCue: true } } },
    });
    const allDecision = coalesceEventsForPet(events, allPrefs, enabled, new Date(2026, 11, 2, 15, 0));
    if (allDecision?.kind === 'cue') {
      expect(allDecision.title).toContain('(+5)');
    }

    // Quiet level suppresses auto animations
    const quietPrefs = mergeUserPreferences(prefs, { pet: { activityLevel: 'quiet' } });
    expect(coalesceEventsForPet(events, quietPrefs, enabled, new Date(2026, 11, 2, 15, 0))).toBeNull();

    // During quiet hours returns sleep state instead of popping bubbles
    const sleepPrefs = mergeUserPreferences(prefs, {
      notifications: { quietHours: { enabled: true, start: '23:00', end: '08:00' } },
    });
    expect(
      coalesceEventsForPet(events, sleepPrefs, enabled, new Date(2026, 11, 2, 23, 45))
    ).toEqual({ kind: 'sleep' });

    vi.restoreAllMocks();
  });

  it('stores and sanitizes user selected channel order & dynamic channels independently of admin defaults', () => {
    expect(DEFAULT_USER_PREFERENCES.channels.enabledIds).toEqual([
      'deals',
      'bookmarks',
      'tab-stash',
      'tab-freezer',
      'notes',
      'saved',
    ]);
    expect(DEFAULT_USER_PREFERENCES.channels.dynamicEnabledIds).toEqual([]);

    const updated = mergeUserPreferences(DEFAULT_USER_PREFERENCES, {
      channels: {
        syncOrderToCloud: true,
        hasCustomizedOrder: true,
        enabledIds: ['deals', 'relays', 'relays', 'saved'],
        dynamicEnabledIds: ['dyn-ai-news', 'dyn-ai-news'],
        updatedAt: '2026-12-02T15:10:00Z',
      },
    });
    expect(updated.channels.enabledIds).toEqual(['deals', 'relays', 'saved']);
    expect(updated.channels.dynamicEnabledIds).toEqual(['dyn-ai-news']);
    expect(updated.channels.hasCustomizedOrder).toBe(true);
    expect(updated.channels.updatedAt).toBe('2026-12-02T15:10:00Z');

    const fallback = sanitizeUserPreferences({ channels: { enabledIds: [] } });
    expect(fallback.channels.enabledIds.length).toBeGreaterThan(0);
  });

  afterEach(async () => {
    await storageRemove(NOTIF_ITEMS_KEY);
    await storageRemove(NOTIF_PENDING_PET_KEY);
    await storageRemove(NOTIF_UNREAD_COUNT_KEY);
    await storageRemove(NOTIF_SEEN_IDS_KEY);
    await storageRemove(NOTIF_ETAG_KEY);
  });

  it('enqueues background feed alerts cleanly, deduplicates by id, and routes deals & reminders to Slime Pet', async () => {
    const first = await enqueueBackgroundAlerts([
      {
        id: 'clue:9001',
        kind: 'deal',
        channelId: 'deals',
        title: '福利上新：免费 Claude API 额度',
        body: '5 分钟雷达发现新福利线索',
        targetTab: 'deals',
        read: false,
        createdAt: '2026-12-02T15:00:00Z',
      },
    ]);
    expect(first.added).toHaveLength(1);
    expect(first.unreadCount).toBe(1);

    // Duplicate ID must not duplicate notification or pet queue
    const dup = await enqueueBackgroundAlerts([
      {
        id: 'clue:9001',
        kind: 'deal',
        channelId: 'deals',
        title: '福利上新：免费 Claude API 额度',
        body: 'dup',
        targetTab: 'deals',
        read: false,
        createdAt: '2026-12-02T15:01:00Z',
      },
    ]);
    expect(dup.added).toHaveLength(0);

    const all = await loadLocalNotifications();
    const pendingPet = await loadPendingPetNotifications();
    expect(all).toHaveLength(1);
    expect(pendingPet).toHaveLength(1);

    const petEvents = pendingPet.map(mapNotificationToPetEvent);
    const decision = coalesceEventsForPet(
      petEvents,
      DEFAULT_USER_PREFERENCES,
      new Set(['deals']),
      new Date(2026, 11, 2, 15, 0)
    );
    expect(decision?.kind).toBe('cue');
    if (decision?.kind === 'cue') {
      expect(decision.title).toContain('免费 Claude API 额度');
      expect(decision.targetTab).toBe('deals');
    }
  });

  it('evaluates due daily & countdown reminders in Beijing time (UTC+8) with daily idempotency', () => {
    const reminders: ReminderItem[] = [
      {
        id: 'r-daily',
        mode: 'daily',
        target: 'Codex 领额度',
        triggerTimeCst: '09:00',
        channels: ['web', 'extension'],
        active: true,
      },
      {
        id: 'r-done',
        mode: 'daily',
        target: '已完成提醒',
        triggerTimeCst: '08:00',
        channels: ['web', 'extension'],
        active: true,
      },
      {
        id: 'r-count',
        mode: 'countdown',
        target: 'Oracle 保活续签',
        targetDate: '2026-12-04',
        notifyDaysBefore: 2,
        channels: ['web', 'extension'],
        active: true,
      },
      {
        id: 'r-count-pm',
        mode: 'countdown',
        target: 'Claude 重置提醒',
        triggerTimeCst: '14:30',
        targetDate: '2026-12-02',
        notifyDaysBefore: 0,
        channels: ['web', 'extension'],
        active: true,
      },
    ];

    // 2026-12-02 01:30 UTC === 2026-12-02 09:30 Beijing Time (UTC+8)
    const cstNow = new Date('2026-12-02T01:30:00Z');
    const doneMap = { '2026-12-02': ['r-done'] };
    const firedMap: Record<string, number> = {};

    const res1 = evaluateDueReminders(reminders, doneMap, firedMap, cstNow);
    expect(res1.dueAlerts.map((a) => a.id)).toEqual([
      'rem:r-daily:2026-12-02',
      'rem:r-count:2026-12-02',
    ]);
    expect(res1.dueAlerts[0].kind).toBe('reminder');
    expect(res1.dueAlerts[0].targetTab).toBe('reminders');

    // Marking fired prevents duplicate trigger on the same day; 14:30 CST fires r-count-pm
    for (const fk of res1.firedKeys) firedMap[fk] = cstNow.getTime();
    const res2 = evaluateDueReminders(reminders, doneMap, firedMap, cstNow);
    expect(res2.dueAlerts).toHaveLength(0);

    const cstPm = new Date('2026-12-02T06:30:00Z');
    const res3 = evaluateDueReminders(reminders, doneMap, firedMap, cstPm);
    expect(res3.dueAlerts.map((a) => a.id)).toEqual(['rem:r-count-pm:2026-12-02']);
    expect(res3.dueAlerts[0].body).toContain('14:30');
  });

  it('prevents cleared notification IDs from re-triggering and drains pending pet queue atomically across concurrent callers', async () => {
    await enqueueBackgroundAlerts([
      {
        id: 'must_grab:777',
        kind: 'must_grab',
        channelId: 'deals',
        title: '必抢一次通知',
        body: 'first',
        targetTab: 'deals',
        read: false,
        createdAt: '2026-12-04T07:00:00Z',
      },
    ]);
    await markNotificationsRead('all');
    await clearReadNotifications();
    expect(await loadLocalNotifications()).toHaveLength(0);

    // Re-enqueuing same id after read+clear must be suppressed by NOTIF_SEEN_IDS_KEY
    const replayAttempt = await enqueueBackgroundAlerts([
      {
        id: 'must_grab:777',
        kind: 'must_grab',
        channelId: 'deals',
        title: '必抢一次通知',
        body: 'second',
        targetTab: 'deals',
        read: false,
        createdAt: '2026-12-04T07:05:00Z',
      },
    ]);
    expect(replayAttempt.added).toHaveLength(0);
    expect(await loadPendingPetNotifications()).toHaveLength(0);

    // Concurrent enqueue + atomic drain must serialize cleanly without re-inserting drained items
    const [, , drain1, drain2] = await Promise.all([
      enqueueBackgroundAlerts([
        {
          id: 'rem:conc-1',
          kind: 'reminder',
          channelId: 'reminders',
          title: '并发提醒 A',
          body: 'a',
          targetTab: 'reminders',
          read: false,
          createdAt: '2026-12-04T07:10:00Z',
        },
      ]),
      enqueueBackgroundAlerts([
        {
          id: 'rem:conc-2',
          kind: 'reminder',
          channelId: 'reminders',
          title: '并发提醒 B',
          body: 'b',
          targetTab: 'reminders',
          read: false,
          createdAt: '2026-12-04T07:11:00Z',
        },
      ]),
      drainPendingPetNotifications(),
      drainPendingPetNotifications(),
    ]);
    expect(drain1.map((x) => x.id).sort()).toEqual(['rem:conc-1', 'rem:conc-2']);
    expect(drain2).toHaveLength(0);
    expect(await loadPendingPetNotifications()).toHaveLength(0);
  });

  it('coerces numeric IDs, hydrates from /notifications when digestItems is absent, and deduplicates by dedupe_key', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Headers({ etag: '"rev-num-1"' }),
        json: async () => ({
          ok: true,
          data: {
            unread_count: 1,
            latest_id: 'rev-num-1',
            digestItems: [
              {
                id: 42,
                dedupe_key: 'rem:42',
                kind: 'reminder',
                channel_id: 'reminders',
                title: '云端整数 ID 提醒',
                body: 'numeric id test',
                target_tab: 'reminders',
                is_read: false,
                created_at: '2026-12-04T07:15:00Z',
              },
            ],
          },
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Headers({ etag: '"rev-num-1"' }),
        json: async () => ({
          ok: true,
          data: {
            unread_count: 1,
            latest_id: 'rev-num-1',
            digestItems: [
              {
                id: 42,
                dedupe_key: 'rem:42',
                kind: 'reminder',
                channel_id: 'reminders',
                title: '云端整数 ID 提醒',
                body: 'dup',
                target_tab: 'reminders',
                is_read: false,
                created_at: '2026-12-04T07:15:00Z',
              },
            ],
          },
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Headers({ etag: '"rev-num-2"' }),
        json: async () => ({
          ok: true,
          data: { unread_count: 2, latest_id: 'rev-num-2' },
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Headers(),
        json: async () => ({
          ok: true,
          data: {
            items: [
              {
                id: 43,
                dedupe_key: 'must_grab:ev-99',
                kind: 'must_grab',
                channel_id: 'deals',
                title: '轻量 /unread 拉取真实列表回填',
                body: 'hydrated from GET /notifications?unread=1',
                target_tab: 'deals',
                is_read: false,
                created_at: '2026-12-04T08:00:00Z',
              },
            ],
          },
        }),
      });
    vi.stubGlobal('fetch', fetchMock);
    try {
      const r1 = await pollUnreadNotifications('jwt-test');
      expect(r1.newItems.map((x) => x.id)).toEqual(['42']);
      expect((await loadPendingPetNotifications()).map((x) => x.id)).toEqual(['42']);

      await drainPendingPetNotifications();
      await markNotificationsRead('all');
      await clearReadNotifications();

      const r2 = await pollUnreadNotifications('jwt-test');
      expect(r2.newItems).toHaveLength(0);
      expect(await loadPendingPetNotifications()).toHaveLength(0);

      const r3 = await pollUnreadNotifications('jwt-test');
      expect(r3.newItems.map((x) => x.id)).toEqual(['43']);
      expect(String(fetchMock.mock.calls[3][0])).toContain(
        '/account/api/notifications?unread=1&page=1&page_size=30'
      );
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
