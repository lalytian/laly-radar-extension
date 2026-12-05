import { loadTabActivityMap, saveTabActivityMap } from '../browser-tools/activity';
import { hasTabsPermission } from '../browser-tools/permissions';
import { evaluateTabProtection, loadTabFreezerPrefs } from '../browser-tools/protection';
import type { TabFreezerSweepResult } from './types';

export const TAB_FREEZER_ALARM_NAME = 'laly-tab-freezer-sweep';
export const TAB_FREEZER_SWEEP_PERIOD_MINUTES = 1;
export const TAB_ACTIVITY_FLUSH_DEBOUNCE_MS = 6000;
export const TAB_ACTIVITY_FLUSH_MAX_WAIT_MS = 10000;

let activityQueue: Promise<unknown> = Promise.resolve();
let inFlightSweep: Promise<TabFreezerSweepResult> | null = null;
let syncChain: Promise<unknown> = Promise.resolve();
let tabListenersAttached = false;

const pendingActivityUpdates = new Map<string, number>();
const pendingActivityRemovals = new Set<string>();
const lastRemovedSeqByTab = new Map<string, number>();
const lastActivatedByTab = new Map<string, { seq: number; ts: number }>();
const lastScheduledSeqByTab = new Map<string, number>();
let tabActivityMutationSeq = 0;
let activityFlushTimer: ReturnType<typeof setTimeout> | null = null;
let activityFirstPendingAt: number | null = null;

function enqueueSyncTask<T>(task: () => Promise<T>): Promise<T> {
  const run = syncChain.then(task, task);
  syncChain = run.catch(() => undefined);
  return run;
}

function normalizeTimestamp(now: number): number {
  return Number.isFinite(now) && now > 0 ? Math.trunc(now) : Date.now();
}

function isValidTabId(tabId: unknown): tabId is number {
  return typeof tabId === 'number' && Number.isSafeInteger(tabId) && tabId > 0;
}

function enqueueActivityTask<T>(task: () => Promise<T>): Promise<T> {
  const run = activityQueue.then(task, task);
  activityQueue = run.catch(() => undefined);
  return run;
}

function clearActivityFlushTimer(): void {
  if (activityFlushTimer !== null) {
    clearTimeout(activityFlushTimer);
    activityFlushTimer = null;
  }
}

function clearPendingActivityState(): void {
  clearActivityFlushTimer();
  activityFirstPendingAt = null;
  pendingActivityUpdates.clear();
  pendingActivityRemovals.clear();
  lastRemovedSeqByTab.clear();
  lastActivatedByTab.clear();
  lastScheduledSeqByTab.clear();
  tabActivityMutationSeq = 0;
}

function drainPendingActivityIntoMap(map: Record<string, number>): boolean {
  clearActivityFlushTimer();
  activityFirstPendingAt = null;
  if (pendingActivityUpdates.size === 0 && pendingActivityRemovals.size === 0) {
    return false;
  }
  let changed = false;
  for (const key of pendingActivityRemovals) {
    if (Object.prototype.hasOwnProperty.call(map, key)) {
      delete map[key];
      changed = true;
    }
  }
  for (const [key, ts] of pendingActivityUpdates.entries()) {
    const nextTs = Math.max(map[key] ?? 0, ts);
    if (map[key] !== nextTs) {
      map[key] = nextTs;
      changed = true;
    }
  }
  pendingActivityUpdates.clear();
  pendingActivityRemovals.clear();
  return changed;
}

function isMeaningfulTabUpdateSignal(
  changeInfo: chrome.tabs.TabChangeInfo,
  tab?: chrome.tabs.Tab
): boolean {
  if (changeInfo.discarded === true) return false;
  return (
    tab?.active === true ||
    changeInfo.discarded === false ||
    typeof changeInfo.url === 'string' ||
    changeInfo.status === 'loading' ||
    changeInfo.status === 'complete' ||
    changeInfo.audible === true
  );
}

function scheduleActivityFlushTimer(): void {
  const wallNow = Date.now();
  if (activityFirstPendingAt === null) {
    activityFirstPendingAt = wallNow;
  }
  const elapsed = Math.max(0, wallNow - activityFirstPendingAt);
  const remainingMaxWait = TAB_ACTIVITY_FLUSH_MAX_WAIT_MS - elapsed;
  if (remainingMaxWait <= 0) {
    clearActivityFlushTimer();
    void flushTabActivityUpdates();
    return;
  }
  const delayMs = Math.min(TAB_ACTIVITY_FLUSH_DEBOUNCE_MS, remainingMaxWait);
  clearActivityFlushTimer();
  activityFlushTimer = setTimeout(() => {
    activityFlushTimer = null;
    void flushTabActivityUpdates();
  }, delayMs);
}

export async function flushTabActivityUpdates(): Promise<void> {
  clearActivityFlushTimer();
  activityFirstPendingAt = null;
  if (pendingActivityUpdates.size === 0 && pendingActivityRemovals.size === 0) {
    return;
  }
  const updates = new Map(pendingActivityUpdates);
  const removals = new Set(pendingActivityRemovals);
  pendingActivityUpdates.clear();
  pendingActivityRemovals.clear();

  await enqueueActivityTask(async () => {
    try {
      const map = await loadTabActivityMap();
      let changed = false;
      for (const key of removals) {
        if (Object.prototype.hasOwnProperty.call(map, key)) {
          delete map[key];
          changed = true;
        }
      }
      for (const [key, ts] of updates.entries()) {
        const nextTs = Math.max(map[key] ?? 0, ts);
        if (map[key] !== nextTs) {
          map[key] = nextTs;
          changed = true;
        }
      }
      if (changed) {
        await saveTabActivityMap(map);
      }
    } catch {
      // Ignore storage failures in background activity tracking
    }
  });
}

export function isTabsPermissionChangeEvent(perms?: chrome.permissions.Permissions): boolean {
  const list = perms?.permissions;
  if (!Array.isArray(list) || list.length === 0) return true;
  return list.includes('tabs');
}

export async function recordTabActivated(tabId: number, now: number = Date.now()): Promise<void> {
  if (!isValidTabId(tabId)) return;
  const ts = normalizeTimestamp(now);
  const key = String(tabId);
  const seq = ++tabActivityMutationSeq;
  const prevAct = lastActivatedByTab.get(key);
  lastActivatedByTab.set(key, { seq, ts: Math.max(prevAct?.ts ?? 0, ts) });
  pendingActivityRemovals.delete(key);
  if (!(await hasTabsPermission())) return;
  await enqueueActivityTask(async () => {
    try {
      if ((lastRemovedSeqByTab.get(key) ?? 0) > seq) return;
      const map = await loadTabActivityMap();
      drainPendingActivityIntoMap(map);
      map[key] = Math.max(map[key] ?? 0, ts);
      await saveTabActivityMap(map);
    } catch {
      // Ignore storage failures in background activity tracking
    }
  });
}

export async function recordTabUpdated(
  tabId: number,
  changeInfo: chrome.tabs.TabChangeInfo,
  tab?: chrome.tabs.Tab,
  now: number = Date.now()
): Promise<void> {
  if (!isValidTabId(tabId)) return;
  // Chrome fires tabs.onUpdated({ discarded: true }) when chrome.tabs.discard() runs;
  // never treat a discard transition as fresh user activity.
  if (!isMeaningfulTabUpdateSignal(changeInfo, tab)) return;
  const ts = normalizeTimestamp(now);
  const key = String(tabId);
  const seq = ++tabActivityMutationSeq;
  if (!(await hasTabsPermission())) return;

  await enqueueActivityTask(async () => {
    try {
      if ((lastRemovedSeqByTab.get(key) ?? 0) > seq) return;
      const act = lastActivatedByTab.get(key);
      if (act && act.seq > seq) return;
      lastScheduledSeqByTab.set(key, Math.max(lastScheduledSeqByTab.get(key) ?? 0, seq));
      const map = await loadTabActivityMap();
      drainPendingActivityIntoMap(map);
      map[key] = Math.max(map[key] ?? 0, ts);
      await saveTabActivityMap(map);
    } catch {
      // Ignore storage failures in background activity tracking
    }
  });
}

export async function scheduleTabUpdatedActivity(
  tabId: number,
  changeInfo: chrome.tabs.TabChangeInfo,
  tab?: chrome.tabs.Tab,
  now: number = Date.now()
): Promise<void> {
  if (!isValidTabId(tabId)) return;
  if (!isMeaningfulTabUpdateSignal(changeInfo, tab)) return;
  const ts = normalizeTimestamp(now);
  const key = String(tabId);
  const seq = ++tabActivityMutationSeq;
  if (!(await hasTabsPermission())) return;

  if ((lastRemovedSeqByTab.get(key) ?? 0) > seq) return;
  const act = lastActivatedByTab.get(key);
  if (act && (act.seq > seq || act.ts > ts)) return;
  const prevPending = pendingActivityUpdates.get(key);
  if (prevPending !== undefined && prevPending > ts) return;

  lastScheduledSeqByTab.set(key, Math.max(lastScheduledSeqByTab.get(key) ?? 0, seq));
  pendingActivityRemovals.delete(key);
  pendingActivityUpdates.set(key, Math.max(prevPending ?? 0, ts));
  scheduleActivityFlushTimer();
}

export async function removeTabActivity(tabId: number): Promise<void> {
  if (!isValidTabId(tabId)) return;
  const key = String(tabId);
  const seq = ++tabActivityMutationSeq;
  lastRemovedSeqByTab.set(key, seq);
  lastActivatedByTab.delete(key);
  lastScheduledSeqByTab.delete(key);
  pendingActivityUpdates.delete(key);
  pendingActivityRemovals.add(key);
  if (!(await hasTabsPermission())) {
    pendingActivityRemovals.delete(key);
    return;
  }
  await enqueueActivityTask(async () => {
    try {
      const map = await loadTabActivityMap();
      const pendingChanged = drainPendingActivityIntoMap(map);
      const superseded =
        (lastScheduledSeqByTab.get(key) ?? 0) > seq ||
        (lastActivatedByTab.get(key)?.seq ?? 0) > seq;
      const existed = !superseded && Object.prototype.hasOwnProperty.call(map, key);
      if (!existed && !pendingChanged) return;
      if (existed) {
        delete map[key];
      }
      await saveTabActivityMap(map);
    } catch {
      // Ignore storage failures in background activity cleanup
    }
  });
}

const handleTabActivated = (activeInfo: chrome.tabs.TabActiveInfo): void => {
  void recordTabActivated(activeInfo.tabId);
};

const handleTabUpdated = (
  tabId: number,
  changeInfo: chrome.tabs.TabChangeInfo,
  tab: chrome.tabs.Tab
): void => {
  void scheduleTabUpdatedActivity(tabId, changeInfo, tab);
};

const handleTabRemoved = (tabId: number): void => {
  void removeTabActivity(tabId);
};

export function attachTabActivityListeners(): void {
  if (tabListenersAttached) return;
  if (typeof chrome === 'undefined' || !chrome.tabs) return;
  chrome.tabs.onActivated?.addListener?.(handleTabActivated);
  chrome.tabs.onUpdated?.addListener?.(handleTabUpdated);
  chrome.tabs.onRemoved?.addListener?.(handleTabRemoved);
  tabListenersAttached = true;
}

export function detachTabActivityListeners(): void {
  if (typeof chrome !== 'undefined' && chrome.tabs) {
    chrome.tabs.onActivated?.removeListener?.(handleTabActivated);
    chrome.tabs.onUpdated?.removeListener?.(handleTabUpdated);
    chrome.tabs.onRemoved?.removeListener?.(handleTabRemoved);
  }
  clearPendingActivityState();
  tabListenersAttached = false;
}

export function isTabActivityListenersAttached(): boolean {
  return tabListenersAttached;
}

async function clearSweepAlarmIfExists(): Promise<void> {
  try {
    if (typeof chrome === 'undefined' || !chrome.alarms) return;
    const existing = await chrome.alarms.get?.(TAB_FREEZER_ALARM_NAME);
    if (existing) {
      await chrome.alarms.clear?.(TAB_FREEZER_ALARM_NAME);
    }
  } catch {
    // Ignore alarm clear failures in restricted contexts or partial mocks
  }
}

async function syncTabFreezerAlarmInternal(): Promise<boolean> {
  if (typeof chrome === 'undefined' || !chrome.alarms) return false;
  const granted = await hasTabsPermission();
  if (!granted) {
    await clearSweepAlarmIfExists();
    return false;
  }

  let prefs;
  try {
    prefs = await loadTabFreezerPrefs();
  } catch {
    await clearSweepAlarmIfExists();
    return false;
  }
  if (prefs.autoFreezeMinutes <= 0) {
    await clearSweepAlarmIfExists();
    return false;
  }

  try {
    const existing = await chrome.alarms.get?.(TAB_FREEZER_ALARM_NAME);
    if (!existing || existing.periodInMinutes !== TAB_FREEZER_SWEEP_PERIOD_MINUTES) {
      await chrome.alarms.create?.(TAB_FREEZER_ALARM_NAME, {
        periodInMinutes: TAB_FREEZER_SWEEP_PERIOD_MINUTES,
      });
    }
    return true;
  } catch {
    return false;
  }
}

export function syncTabFreezerAlarm(): Promise<boolean> {
  return enqueueSyncTask(syncTabFreezerAlarmInternal);
}

export function syncTabFreezerBackground(): Promise<{
  tabsGranted: boolean;
  alarmActive: boolean;
}> {
  return enqueueSyncTask(async () => {
    const tabsGranted = await hasTabsPermission();
    if (tabsGranted) {
      attachTabActivityListeners();
    } else {
      detachTabActivityListeners();
    }
    const alarmActive = await syncTabFreezerAlarmInternal();
    return { tabsGranted, alarmActive };
  });
}

export function bootstrapTabFreezerBackground(): Promise<{
  tabsGranted: boolean;
  alarmActive: boolean;
}> {
  attachTabActivityListeners();
  return syncTabFreezerBackground();
}

async function runTabFreezerSweepInternal(now: number): Promise<TabFreezerSweepResult> {
  if (!(await hasTabsPermission())) {
    return {
      skipped: 'no-permission',
      discardedTabIds: [],
      failedTabIds: [],
      seededCount: 0,
      prunedCount: 0,
    };
  }

  let prefs;
  try {
    prefs = await loadTabFreezerPrefs();
  } catch {
    return {
      skipped: 'disabled',
      discardedTabIds: [],
      failedTabIds: [],
      seededCount: 0,
      prunedCount: 0,
    };
  }
  if (prefs.autoFreezeMinutes <= 0) {
    return {
      skipped: 'disabled',
      discardedTabIds: [],
      failedTabIds: [],
      seededCount: 0,
      prunedCount: 0,
    };
  }

  if (typeof chrome === 'undefined' || typeof chrome.tabs?.query !== 'function') {
    return {
      skipped: 'tabs-api-unavailable',
      discardedTabIds: [],
      failedTabIds: [],
      seededCount: 0,
      prunedCount: 0,
    };
  }

  const ts = normalizeTimestamp(now);
  await flushTabActivityUpdates();

  const prep = await enqueueActivityTask(async () => {
    let tabs: chrome.tabs.Tab[];
    try {
      tabs = await chrome.tabs.query({});
    } catch {
      return null;
    }

    const currentMap = await loadTabActivityMap();
    const pendingFlushed = drainPendingActivityIntoMap(currentMap);
    const openIds = new Set<number>();
    for (const tab of tabs) {
      if (isValidTabId(tab.id)) {
        openIds.add(tab.id);
      }
    }

    const nextMap: Record<string, number> = {};
    let prunedCount = 0;
    let seededCount = 0;
    let changed = pendingFlushed;

    for (const [key, value] of Object.entries(currentMap)) {
      const id = Number(key);
      if (openIds.has(id)) {
        nextMap[key] = value;
      } else {
        prunedCount += 1;
        changed = true;
      }
    }

    for (const tab of tabs) {
      if (!isValidTabId(tab.id)) continue;
      const key = String(tab.id);
      if (tab.active) {
        if (nextMap[key] !== ts) {
          nextMap[key] = ts;
          changed = true;
        }
      } else if (!Object.prototype.hasOwnProperty.call(nextMap, key)) {
        // Seed newly observed inactive tabs with `now` so they are never immediately discarded on first sight.
        nextMap[key] = ts;
        seededCount += 1;
        changed = true;
      }
    }

    if (changed) {
      await saveTabActivityMap(nextMap);
    }

    return { tabs, nextMap, seededCount, prunedCount };
  });

  if (!prep) {
    return {
      skipped: 'tabs-api-unavailable',
      discardedTabIds: [],
      failedTabIds: [],
      seededCount: 0,
      prunedCount: 0,
    };
  }

  const thresholdMs = prefs.autoFreezeMinutes * 60_000;
  const candidateIds: number[] = [];

  for (const tab of prep.tabs) {
    if (!isValidTabId(tab.id)) continue;
    if (tab.discarded) continue;
    if (evaluateTabProtection(tab, prefs) !== null) continue;
    const lastActiveAt = prep.nextMap[String(tab.id)];
    if (typeof lastActiveAt !== 'number' || ts - lastActiveAt < thresholdMs) continue;
    candidateIds.push(tab.id);
  }

  const discardedTabIds: number[] = [];
  const failedTabIds: number[] = [];

  if (candidateIds.length > 0 && typeof chrome.tabs?.discard === 'function') {
    const settled = await Promise.allSettled(
      candidateIds.map((tabId) => chrome.tabs.discard(tabId))
    );
    for (let i = 0; i < settled.length; i += 1) {
      const outcome = settled[i];
      const tabId = candidateIds[i];
      if (outcome.status === 'fulfilled' && outcome.value?.discarded === true) {
        discardedTabIds.push(tabId);
      } else {
        failedTabIds.push(tabId);
      }
    }
  }

  return {
    skipped: null,
    discardedTabIds,
    failedTabIds,
    seededCount: prep.seededCount,
    prunedCount: prep.prunedCount,
  };
}

export function runTabFreezerSweep(now: number = Date.now()): Promise<TabFreezerSweepResult> {
  if (inFlightSweep) {
    return inFlightSweep;
  }
  const task = runTabFreezerSweepInternal(now).finally(() => {
    if (inFlightSweep === task) {
      inFlightSweep = null;
    }
  });
  inFlightSweep = task;
  return task;
}

export function resetTabFreezerBackgroundForTest(): void {
  detachTabActivityListeners();
  clearPendingActivityState();
  activityQueue = Promise.resolve();
  inFlightSweep = null;
  syncChain = Promise.resolve();
}
