import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  BROWSER_SNAPSHOT_VERSION,
  formatBridgeSnapshotResponse,
  type CollectedBrowserSnapshot,
} from '../src/lib/browserSnapshot';
import {
  LOCAL_REMINDER_DAILY_DONE_KEY,
  LOCAL_REMINDER_FIRED_KEY,
  LOCAL_REMINDERS_KEY,
  computeNextReminderAlarmAt,
  type ReminderItem,
} from '../src/lib/reminders';

const ROOT = path.resolve(fileURLToPath(new URL('.', import.meta.url)), '..');

function createAlarmBgHarness(initialStore: Record<string, unknown> = {}) {
  const store: Record<string, unknown> = { ...initialStore };
  const alarmsMap = new Map<string, chrome.alarms.Alarm>();
  const alarmListeners: Array<(alarm: chrome.alarms.Alarm) => void> = [];
  const messageListeners: Array<
    (
      msg: Record<string, unknown>,
      sender: chrome.runtime.MessageSender,
      sendResponse: (res?: unknown) => void
    ) => boolean | void
  > = [];
  const storageListeners: Array<
    (changes: Record<string, chrome.storage.StorageChange>, areaName: string) => void
  > = [];

  const alarmsCreate = vi.fn(async (name: string, alarmInfo: chrome.alarms.AlarmCreateInfo) => {
    alarmsMap.set(name, {
      name,
      scheduledTime: alarmInfo.when ?? Date.now() + (alarmInfo.periodInMinutes ?? 1) * 60_000,
      periodInMinutes: alarmInfo.periodInMinutes,
    });
  });
  const alarmsClear = vi.fn(async (name?: string) => {
    if (!name) return false;
    return alarmsMap.delete(name);
  });
  const alarmsGet = vi.fn(async (name?: string) => {
    if (!name) return undefined;
    return alarmsMap.get(name);
  });

  const chromeMock = {
    sidePanel: { setPanelBehavior: vi.fn(async () => {}) },
    runtime: {
      getManifest: vi.fn(() => ({ version: '1.1.1' })),
      onInstalled: { addListener: vi.fn() },
      onStartup: { addListener: vi.fn() },
      onUpdateAvailable: { addListener: vi.fn() },
      onMessage: {
        addListener: vi.fn((cb) => {
          messageListeners.push(cb);
        }),
      },
      sendMessage: vi.fn(async () => {}),
    },
    permissions: {
      contains: vi.fn(async () => false),
      onAdded: { addListener: vi.fn() },
      onRemoved: { addListener: vi.fn() },
    },
    bookmarks: {
      getTree: vi.fn(async () => []),
    },
    alarms: {
      create: alarmsCreate,
      clear: alarmsClear,
      get: alarmsGet,
      onAlarm: {
        addListener: vi.fn((cb) => {
          alarmListeners.push(cb);
        }),
      },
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
      onChanged: {
        addListener: vi.fn((cb) => {
          storageListeners.push(cb);
        }),
      },
    },
    action: {
      setBadgeText: vi.fn(async () => {}),
      setBadgeBackgroundColor: vi.fn(async () => {}),
      setBadgeTextColor: vi.fn(async () => {}),
    },
    tabs: {
      onActivated: { addListener: vi.fn(), removeListener: vi.fn() },
      onUpdated: { addListener: vi.fn(), removeListener: vi.fn() },
      onRemoved: { addListener: vi.fn(), removeListener: vi.fn() },
    },
  };

  return {
    store,
    alarmsMap,
    alarmListeners,
    messageListeners,
    storageListeners,
    alarmsCreate,
    alarmsClear,
    alarmsGet,
    chromeMock,
  };
}

describe('MV3 background alarms, precision reminders & v2 bookmark snapshot bridge (AC-2, AC-5)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it('contains zero setTimeout calls inside chrome.alarms.onAlarm in src/background.ts', () => {
    const src = fs.readFileSync(path.join(ROOT, 'src', 'background.ts'), 'utf8');
    const onAlarmMatch = src.match(/chrome\.alarms\?\.onAlarm\?\.addListener\(([\s\S]*?)\n\s*\}\);/);
    expect(onAlarmMatch, 'Expected chrome.alarms.onAlarm listener in src/background.ts').not.toBeNull();
    expect(onAlarmMatch![1]).not.toMatch(/\bsetTimeout\b/);
    expect(src).not.toMatch(/create\?\.\(\s*REMINDER_ALARM_NAME[^)]*periodInMinutes/);
  });

  it('computes earliest UTC+8 (CST) reminder timestamp cleanly for daily and countdown reminders', () => {
    // 2026-12-04 08:00 CST == 2026-12-04 00:00:00Z
    const now = new Date('2026-12-04T00:00:00Z');
    const reminders: ReminderItem[] = [
      {
        id: 'rem-inactive',
        mode: 'daily',
        target: 'Disabled',
        triggerTimeCst: '08:15',
        channels: ['extension'],
        active: false,
      },
      {
        id: 'rem-done',
        mode: 'daily',
        target: 'Already Done Today',
        triggerTimeCst: '09:00',
        channels: ['extension'],
        active: true,
      },
      {
        id: 'rem-countdown',
        mode: 'countdown',
        target: 'Oracle Keepalive',
        targetDate: '2026-12-06',
        notifyDaysBefore: 2,
        triggerTimeCst: '10:30',
        channels: ['extension'],
        active: true,
      },
      {
        id: 'rem-daily-next',
        mode: 'daily',
        target: 'Daily Claim',
        triggerTimeCst: '11:00',
        channels: ['extension'],
        active: true,
      },
    ];

    expect(computeNextReminderAlarmAt([], {}, {}, now)).toBeNull();
    expect(computeNextReminderAlarmAt([reminders[0]], {}, {}, now)).toBeNull();

    // Countdown window starts 2026-12-04 (2 days before 2026-12-06) at 10:30 CST = 02:30 UTC
    const nextTs = computeNextReminderAlarmAt(
      reminders,
      { '2026-12-04': ['rem-done'] },
      {},
      now
    );
    expect(nextTs).toBe(Date.parse('2026-12-04T02:30:00.000Z'));

    // Once countdown today has fired, earliest becomes daily at 11:00 CST = 03:00 UTC
    const nextAfterCountdown = computeNextReminderAlarmAt(
      reminders,
      { '2026-12-04': ['rem-done'] },
      { 'rem-countdown:2026-12-04': now.getTime() },
      now
    );
    expect(nextAfterCountdown).toBe(Date.parse('2026-12-04T03:00:00.000Z'));

    // When all today's daily reminders are done/fired and countdown is fired through targetDate,
    // rem-done rolls to tomorrow 09:00 CST = 2026-12-05T01:00:00Z
    const tomorrowTs = computeNextReminderAlarmAt(
      [reminders[1]],
      { '2026-12-04': ['rem-done'] },
      {},
      now
    );
    expect(tomorrowTs).toBe(Date.parse('2026-12-05T01:00:00.000Z'));
  });

  it('schedules zero reminder wakeups when 0 active reminders exist, one-shot { when } when active, and clears legacy laly-channels-poll', async () => {
    vi.resetModules();
    const h = createAlarmBgHarness({
      [LOCAL_REMINDERS_KEY]: [],
      [LOCAL_REMINDER_DAILY_DONE_KEY]: {},
      [LOCAL_REMINDER_FIRED_KEY]: {},
    });
    h.alarmsMap.set('laly-channels-poll', {
      name: 'laly-channels-poll',
      scheduledTime: Date.now() + 60_000,
      periodInMinutes: 360,
    });

    vi.stubGlobal('chrome', h.chromeMock);
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        status: 200,
        headers: new Headers(),
        json: async () => ({ ok: true, data: {} }),
      }))
    );

    const bg = await import('../src/background');

    await bg.syncReminderAlarm(new Date('2026-12-04T00:00:00Z'));
    expect(h.alarmsClear).toHaveBeenCalledWith(bg.REMINDER_ALARM_NAME);
    expect(h.alarmsMap.has(bg.REMINDER_ALARM_NAME)).toBe(false);

    await bg.syncDynamicAlarms(null);
    expect(h.alarmsClear).toHaveBeenCalledWith(bg.CHANNELS_ALARM_NAME);
    expect(h.alarmsMap.has(bg.CHANNELS_ALARM_NAME)).toBe(false);

    // 0-reminder daily background wakeup budget check: <= 290/day (288/day from 5-min pulse + 0 reminder + 0 freezer)
    const pulseAlarm = h.alarmsMap.get(bg.ALARM_NAME);
    expect(pulseAlarm?.periodInMinutes).toBe(5);
    const reminderAlarm = h.alarmsMap.get(bg.REMINDER_ALARM_NAME);
    const pulsePerDay = pulseAlarm?.periodInMinutes ? Math.floor(1440 / pulseAlarm.periodInMinutes) : 0;
    const reminderPerDay = reminderAlarm ? (reminderAlarm.periodInMinutes ? Math.floor(1440 / reminderAlarm.periodInMinutes) : 1) : 0;
    const totalZeroReminderWakeupsPerDay = pulsePerDay + reminderPerDay;
    expect(totalZeroReminderWakeupsPerDay).toBe(288);
    expect(totalZeroReminderWakeupsPerDay).toBeLessThanOrEqual(290);

    // Adding an active reminder schedules strictly one-shot { when } (zero periodInMinutes)
    const futureReminder: ReminderItem = {
      id: 'rem-future-1',
      mode: 'daily',
      target: 'Future Check',
      triggerTimeCst: '23:55',
      channels: ['extension'],
      active: true,
    };
    h.store[LOCAL_REMINDERS_KEY] = [futureReminder];
    h.alarmsCreate.mockClear();

    const fixedNow = new Date(Date.now());
    await bg.syncReminderAlarm(fixedNow);

    const remCalls = h.alarmsCreate.mock.calls.filter(([name]) => name === bg.REMINDER_ALARM_NAME);
    expect(remCalls).toHaveLength(1);
    const createInfo = remCalls[0][1];
    expect(typeof createInfo.when).toBe('number');
    expect(createInfo.when).toBeGreaterThan(Date.now());
    expect(createInfo.periodInMinutes).toBeUndefined();
    expect(h.alarmsMap.get(bg.REMINDER_ALARM_NAME)?.periodInMinutes).toBeUndefined();
  });

  it('formats browser snapshot v2 payloads cleanly via formatBridgeSnapshotResponse and EXT_READ_LOCAL_BOOKMARKS', async () => {
    const sampleSnapshot: CollectedBrowserSnapshot = {
      version: BROWSER_SNAPSHOT_VERSION,
      totalCount: 1,
      filteredCount: 2,
      overflowTrimmedCount: 0,
      folders: [
        {
          id: 'stash:grp-1',
          title: 'Work Tabs',
          kind: 'stash_group',
          count: 1,
          items: [
            {
              id: 'tab-1',
              title: 'Portal',
              url: 'https://lalyvip.com/',
              addedAt: '2026-12-04T00:00:00.000Z',
              updatedAtTs: 1700000000000,
            },
          ],
        },
      ],
    };

    expect(formatBridgeSnapshotResponse(sampleSnapshot)).toEqual({
      version: 2,
      totalCount: 1,
      filteredCount: 2,
      folders: [
        {
          id: 'stash:grp-1',
          title: 'Work Tabs',
          kind: 'stash_group',
          count: 1,
          items: [
            {
              id: 'tab-1',
              title: 'Portal',
              url: 'https://lalyvip.com/',
              addedAt: '2026-12-04T00:00:00.000Z',
            },
          ],
        },
      ],
    });

    vi.resetModules();
    const h = createAlarmBgHarness({
      laly_radar_tab_stash_groups_v1: [
        {
          id: 'grp-9',
          name: 'Research',
          createdAt: 1700000000000,
          tabs: [
            {
              id: 't-public',
              title: 'Docs',
              url: 'https://lalyvip.com/docs?token=secret&q=1',
              stashedAt: 1700000000000,
            },
            {
              id: 't-private',
              title: 'Localhost',
              url: 'http://127.0.0.1:8080/admin',
              stashedAt: 1700000000000,
            },
          ],
        },
      ],
    });
    vi.stubGlobal('chrome', h.chromeMock);

    await import('../src/background');
    expect(h.messageListeners.length).toBeGreaterThan(0);

    const response = await new Promise<Record<string, unknown>>((resolve) => {
      h.messageListeners[0](
        {
          type: 'EXT_READ_LOCAL_BOOKMARKS',
          includeBookmarks: false,
          includeTabStash: true,
          applyPrivacySanitizer: true,
        },
        {} as chrome.runtime.MessageSender,
        (res) => resolve(res as Record<string, unknown>)
      );
    });

    expect(response.ok).toBe(true);
    expect(response.version).toBe(2);
    expect(response.totalCount).toBe(1);
    expect(response.filteredCount).toBe(1);
    expect(response.folders).toEqual([
      {
        id: 'stash:grp-9',
        title: 'Research',
        kind: 'stash_group',
        count: 1,
        items: [
          {
            id: 't-public',
            title: 'Docs',
            url: 'https://lalyvip.com/docs?q=1',
            addedAt: new Date(1700000000000).toISOString(),
          },
        ],
      },
    ]);
  });
});
