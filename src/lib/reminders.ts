import { storageGet, storageSet } from './cache';
import { enqueueBackgroundAlerts, type NotificationItem } from './notifications';

export const ACCOUNT_REMINDERS_BASE = 'https://lalyvip.com/account/api/reminders';
export const LOCAL_REMINDERS_KEY = 'laly_radar_reminders_v1';
export const LOCAL_REMINDER_DAILY_DONE_KEY = 'laly_radar_reminder_daily_done_v1';
export const LOCAL_REMINDER_FIRED_KEY = 'laly_radar_reminder_fired_v1';

export type ReminderMode = 'daily' | 'countdown';
export type ReminderChannel = 'web' | 'extension' | 'email' | 'telegram';

export interface ReminderItem {
  id: string;
  mode: ReminderMode;
  target: string;
  sourceModule?: string;
  triggerTimeCst?: string; // HH:mm
  targetDate?: string; // YYYY-MM-DD
  notifyDaysBefore?: number;
  channels: ReminderChannel[];
  note?: string;
  active: boolean;
  doneToday?: boolean;
  createdAt?: string;
  localOnly?: boolean;
}

export interface ReminderCalendarDaySummary {
  claims?: number;
  dailyCount?: number;
  subscriptionDue?: Array<{ name: string; amount?: string }>;
  subscriptionNotify?: Array<{ name: string }>;
  countdowns?: Array<{ id: string; title: string }>;
}

export interface ReminderCalendarResponse {
  month: string;
  days: Record<string, ReminderCalendarDaySummary>;
}

export interface CreateReminderInput {
  mode: ReminderMode;
  target: string;
  sourceModule?: string;
  triggerTimeCst?: string;
  targetDate?: string;
  notifyDaysBefore?: number;
  channels?: ReminderChannel[];
  note?: string;
}

function sanitizeChannels(raw: unknown): ReminderChannel[] {
  if (!Array.isArray(raw)) return ['web', 'extension'];
  const valid = new Set<ReminderChannel>(['web', 'extension', 'email', 'telegram']);
  const out = raw
    .map((x) => String(x).trim() as ReminderChannel)
    .filter((x) => valid.has(x));
  return out.length > 0 ? out : ['web', 'extension'];
}

function sanitizeReminderItem(raw: unknown): ReminderItem | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const id = String(r.id ?? '').trim();
  const target = String(r.target ?? r.title ?? '').trim();
  if (!id || !target) return null;
  const mode: ReminderMode = r.mode === 'countdown' ? 'countdown' : 'daily';
  const targetDate =
    typeof (r.due_date ?? r.targetDate ?? r.target_date) === 'string'
      ? String(r.due_date ?? r.targetDate ?? r.target_date)
      : undefined;
  const triggerTimeRaw = r.triggerTimeCst ?? r.trigger_time_cst ?? r.time_text;
  const triggerMatch =
    typeof triggerTimeRaw === 'string' ? triggerTimeRaw.match(/(\d{2}:\d{2})/) : null;
  return {
    id,
    mode,
    target,
    sourceModule:
      typeof (r.source ?? r.sourceModule ?? r.source_module) === 'string'
        ? String(r.source ?? r.sourceModule ?? r.source_module)
        : undefined,
    triggerTimeCst: triggerMatch ? triggerMatch[1] : undefined,
    targetDate,
    notifyDaysBefore:
      typeof (r.notifyDaysBefore ?? r.notify_days_before) === 'number'
        ? Number(r.notifyDaysBefore ?? r.notify_days_before)
        : undefined,
    channels: sanitizeChannels(r.channels),
    note: typeof r.note === 'string' ? r.note : undefined,
    active: typeof r.active === 'boolean' ? r.active : true,
    doneToday: Boolean(r.doneToday ?? r.done_today),
    createdAt:
      typeof (r.createdAt ?? r.created_at) === 'string'
        ? String(r.createdAt ?? r.created_at)
        : undefined,
    localOnly: Boolean(r.localOnly),
  };
}

export async function loadLocalReminders(): Promise<ReminderItem[]> {
  const raw = await storageGet<unknown>(LOCAL_REMINDERS_KEY);
  if (!Array.isArray(raw)) return [];
  return raw.map(sanitizeReminderItem).filter((x): x is ReminderItem => x !== null);
}

export async function saveLocalReminders(items: ReminderItem[]): Promise<void> {
  await storageSet(LOCAL_REMINDERS_KEY, items.slice(0, 60));
}

export async function loadLocalDailyDoneMap(): Promise<Record<string, string[]>> {
  const raw = await storageGet<unknown>(LOCAL_REMINDER_DAILY_DONE_KEY);
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: Record<string, string[]> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (Array.isArray(v)) {
      out[k] = v.map((x) => String(x)).filter(Boolean);
    }
  }
  return out;
}

export async function saveLocalDailyDoneMap(map: Record<string, string[]>): Promise<void> {
  await storageSet(LOCAL_REMINDER_DAILY_DONE_KEY, map);
}

function authHeaders(accessToken?: string): Record<string, string> {
  return {
    Accept: 'application/json',
    ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
  };
}

export async function fetchReminderCalendar(
  month: string,
  accessToken?: string
): Promise<{ data: ReminderCalendarResponse | null; cloudAvailable: boolean }> {
  if (!accessToken) {
    return { data: null, cloudAvailable: false };
  }
  try {
    const res = await fetch(
      `${ACCOUNT_REMINDERS_BASE}/calendar?month=${encodeURIComponent(month)}`,
      {
        headers: authHeaders(accessToken),
        credentials: 'include',
        cache: 'no-store',
        signal: AbortSignal.timeout(8000),
      }
    );
    if (!res.ok) {
      return { data: null, cloudAvailable: false };
    }
    const raw = (await res.json()) as {
      month?: string;
      days?: Record<string, ReminderCalendarDaySummary>;
      data?: { month?: string; days?: Record<string, ReminderCalendarDaySummary> };
    };
    const payload = raw.data && typeof raw.data === 'object' ? raw.data : raw;
    return {
      data: {
        month: String(payload.month ?? month),
        days: payload.days && typeof payload.days === 'object' ? payload.days : {},
      },
      cloudAvailable: true,
    };
  } catch {
    return { data: null, cloudAvailable: false };
  }
}

export async function fetchRemindersList(
  accessToken?: string
): Promise<{ items: ReminderItem[]; cloudAvailable: boolean }> {
  const local = await loadLocalReminders();
  if (!accessToken) {
    return { items: local, cloudAvailable: false };
  }
  try {
    const res = await fetch(
      `${ACCOUNT_REMINDERS_BASE}?mode=all&page=1&page_size=50`,
      {
        headers: authHeaders(accessToken),
        credentials: 'include',
        cache: 'no-store',
        signal: AbortSignal.timeout(8000),
      }
    );
    if (!res.ok) {
      return { items: local, cloudAvailable: false };
    }
    const raw = (await res.json()) as {
      items?: unknown[];
      reminders?: unknown[];
      data?: { items?: unknown[]; reminders?: unknown[] };
    };
    const payload = raw.data && typeof raw.data === 'object' ? raw.data : raw;
    const rawList = Array.isArray(payload.items)
      ? payload.items
      : Array.isArray(payload.reminders)
        ? payload.reminders
        : [];
    const cloudItems = rawList
      .map(sanitizeReminderItem)
      .filter((x): x is ReminderItem => x !== null);
    await saveLocalReminders(cloudItems);
    return { items: cloudItems, cloudAvailable: true };
  } catch {
    return { items: local, cloudAvailable: false };
  }
}

export async function createReminder(
  input: CreateReminderInput,
  accessToken?: string
): Promise<{ item: ReminderItem; syncedCloud: boolean }> {
  const cleanTarget = input.target.trim();
  const channels = input.channels?.length ? input.channels : (['web', 'extension'] as ReminderChannel[]);
  const localFallback: ReminderItem = {
    id: `local_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    mode: input.mode,
    target: cleanTarget,
    sourceModule: input.sourceModule ?? 'extension_calendar',
    triggerTimeCst: input.triggerTimeCst || '09:00',
    targetDate: input.targetDate,
    notifyDaysBefore: input.notifyDaysBefore ?? 0,
    channels,
    note: input.note?.trim() || undefined,
    active: true,
    doneToday: false,
    createdAt: new Date().toISOString(),
    localOnly: !accessToken,
  };

  let created = localFallback;
  let syncedCloud = false;

  if (accessToken) {
    try {
      const timeText = input.targetDate
        ? `${input.targetDate.slice(5)} ${input.triggerTimeCst || '09:00'} CST`
        : `${input.triggerTimeCst || '09:00'} CST`;
      const res = await fetch(ACCOUNT_REMINDERS_BASE, {
        method: 'POST',
        headers: {
          ...authHeaders(accessToken),
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({
          mode: input.mode,
          target: cleanTarget,
          title: cleanTarget,
          source: input.sourceModule ?? 'extension_calendar',
          source_module: input.sourceModule ?? 'extension_calendar',
          due_date: input.targetDate,
          target_date: input.targetDate,
          time_text: timeText,
          trigger_time_cst: input.triggerTimeCst || '09:00',
          notify_days_before: input.notifyDaysBefore ?? 0,
          channels,
          active: true,
          note: input.note?.trim() || undefined,
        }),
        signal: AbortSignal.timeout(8000),
      });
      if (res.ok) {
        const raw = (await res.json()) as {
          item?: unknown;
          reminder?: unknown;
          data?: { id?: string | number; item?: unknown };
          id?: string | number;
        };
        const candidateObj = raw.data?.item ?? raw.item ?? raw.reminder ?? raw.data ?? raw;
        const candidate = sanitizeReminderItem(candidateObj);
        const serverId = String(
          candidate?.id ??
            (raw.data && typeof raw.data === 'object' ? raw.data.id : undefined) ??
            raw.id ??
            ''
        ).trim();
        if (candidate) {
          created = { ...candidate, localOnly: false };
        } else if (serverId) {
          created = { ...localFallback, id: serverId, localOnly: false };
        } else {
          created = { ...localFallback, localOnly: false };
        }
        syncedCloud = true;
      }
    } catch {
      syncedCloud = false;
    }
  }

  const existing = await loadLocalReminders();
  const next = [created, ...existing.filter((x) => x.id !== created.id)];
  await saveLocalReminders(next);
  return { item: created, syncedCloud };
}

export async function toggleReminderDailyDone(
  id: string,
  dateKey: string,
  done: boolean,
  accessToken?: string
): Promise<{ syncedCloud: boolean }> {
  const [doneMap, items] = await Promise.all([loadLocalDailyDoneMap(), loadLocalReminders()]);
  const set = new Set(doneMap[dateKey] ?? []);
  if (done) set.add(id);
  else set.delete(id);
  doneMap[dateKey] = Array.from(set);
  await saveLocalDailyDoneMap(doneMap);

  const nextItems = items.map((it) => (it.id === id ? { ...it, doneToday: done } : it));
  await saveLocalReminders(nextItems);

  if (!accessToken || id.startsWith('local_')) {
    return { syncedCloud: false };
  }
  try {
    const res = await fetch(
      `${ACCOUNT_REMINDERS_BASE}/${encodeURIComponent(id)}/daily-done`,
      {
        method: 'POST',
        headers: {
          ...authHeaders(accessToken),
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({ date: dateKey, done }),
        signal: AbortSignal.timeout(8000),
      }
    );
    return { syncedCloud: res.ok };
  } catch {
    return { syncedCloud: false };
  }
}

export async function deleteReminder(
  id: string,
  accessToken?: string
): Promise<{ deleted: boolean; syncedCloud: boolean }> {
  const existing = await loadLocalReminders();
  await saveLocalReminders(existing.filter((x) => x.id !== id));
  if (!accessToken || id.startsWith('local_')) {
    return { deleted: true, syncedCloud: false };
  }
  try {
    const res = await fetch(`${ACCOUNT_REMINDERS_BASE}/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: authHeaders(accessToken),
      credentials: 'include',
      signal: AbortSignal.timeout(8000),
    });
    return { deleted: true, syncedCloud: res.ok };
  } catch {
    return { deleted: true, syncedCloud: false };
  }
}

export function getCstDateAndHHMM(now: Date = new Date()): {
  dateKey: string;
  hhmm: string;
} {
  const cstMs = now.getTime() + 8 * 3600 * 1000;
  const cst = new Date(cstMs);
  const y = cst.getUTCFullYear();
  const m = String(cst.getUTCMonth() + 1).padStart(2, '0');
  const d = String(cst.getUTCDate()).padStart(2, '0');
  const hh = String(cst.getUTCHours()).padStart(2, '0');
  const mm = String(cst.getUTCMinutes()).padStart(2, '0');
  return {
    dateKey: `${y}-${m}-${d}`,
    hhmm: `${hh}:${mm}`,
  };
}

export function parseDayEpoch(dateStr: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
  const [y, m, d] = dateStr.split('-').map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / 86_400_000);
}

function parseTriggerTimeCst(raw?: string): { hhmm: string; hh: number; mm: number } {
  const candidate = typeof raw === 'string' && /^\d{2}:\d{2}$/.test(raw) ? raw : '09:00';
  const hh = Number(candidate.slice(0, 2));
  const mm = Number(candidate.slice(3, 5));
  if (Number.isInteger(hh) && hh >= 0 && hh <= 23 && Number.isInteger(mm) && mm >= 0 && mm <= 59) {
    return { hhmm: candidate, hh, mm };
  }
  return { hhmm: '09:00', hh: 9, mm: 0 };
}

function epochDayToDateKey(epochDay: number): string {
  const d = new Date(epochDay * 86_400_000);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function cstDateEpochAndTimeToUtcMs(epochDay: number, hh: number, mm: number): number {
  return epochDay * 86_400_000 + (hh - 8) * 3_600_000 + mm * 60_000;
}

/**
 * Pure UTC+8 (CST) scheduler computing the earliest next trigger timestamp (UTC epoch ms)
 * across all active reminders, or `null` when zero active future triggers exist.
 */
export function computeNextReminderAlarmAt(
  reminders: ReminderItem[],
  dailyDoneMap: Record<string, string[]>,
  firedMap: Record<string, number>,
  now: Date = new Date()
): number | null {
  const { dateKey: todayKey } = getCstDateAndHHMM(now);
  const todayEpoch = parseDayEpoch(todayKey);
  if (todayEpoch === null) return null;
  const doneSet = new Set(dailyDoneMap[todayKey] ?? []);
  let minTriggerMs: number | null = null;

  const consider = (ts: number) => {
    if (minTriggerMs === null || ts < minTriggerMs) {
      minTriggerMs = ts;
    }
  };

  for (const r of reminders) {
    if (!r || r.active !== true) continue;
    const { hh, mm } = parseTriggerTimeCst(r.triggerTimeCst);

    if (r.mode === 'daily') {
      const todayFiredKey = `${r.id}:${todayKey}`;
      if (!doneSet.has(r.id) && !firedMap[todayFiredKey]) {
        consider(cstDateEpochAndTimeToUtcMs(todayEpoch, hh, mm));
      } else {
        consider(cstDateEpochAndTimeToUtcMs(todayEpoch + 1, hh, mm));
      }
      continue;
    }

    if (r.mode === 'countdown' && r.targetDate) {
      const targetEpoch = parseDayEpoch(r.targetDate);
      if (targetEpoch === null || targetEpoch < todayEpoch) continue;
      const windowDays = Math.max(0, Number(r.notifyDaysBefore) || 0);
      const windowStartEpoch = targetEpoch - windowDays;
      const scanStart = Math.max(todayEpoch, windowStartEpoch);
      for (let dayEpoch = scanStart; dayEpoch <= targetEpoch; dayEpoch += 1) {
        const dayKey = epochDayToDateKey(dayEpoch);
        if (!firedMap[`${r.id}:${dayKey}`]) {
          consider(cstDateEpochAndTimeToUtcMs(dayEpoch, hh, mm));
          break;
        }
      }
    }
  }

  return minTriggerMs;
}

export async function getNextReminderTriggerTimestamp(
  now: Date = new Date()
): Promise<number | null> {
  const [reminders, dailyDoneMap, rawFired] = await Promise.all([
    loadLocalReminders(),
    loadLocalDailyDoneMap(),
    storageGet<Record<string, number>>(LOCAL_REMINDER_FIRED_KEY),
  ]);
  if (reminders.length === 0) return null;

  const nowMs = now.getTime();
  const firedMap: Record<string, number> = {};
  if (rawFired && typeof rawFired === 'object' && !Array.isArray(rawFired)) {
    for (const [k, ts] of Object.entries(rawFired)) {
      if (typeof ts === 'number' && nowMs - ts < 7 * 86_400_000) {
        firedMap[k] = ts;
      }
    }
  }

  return computeNextReminderAlarmAt(reminders, dailyDoneMap, firedMap, now);
}

/**
 * Pure due-reminder evaluator aligned to Beijing Time (UTC+8).
 * Guarantees once-per-day idempotency via `(reminderId:dateKey)`.
 */
export function evaluateDueReminders(
  reminders: ReminderItem[],
  dailyDoneMap: Record<string, string[]>,
  firedMap: Record<string, number>,
  now: Date = new Date()
): { dueAlerts: NotificationItem[]; firedKeys: string[] } {
  const { dateKey, hhmm } = getCstDateAndHHMM(now);
  const todayEpoch = parseDayEpoch(dateKey) ?? 0;
  const doneSet = new Set(dailyDoneMap[dateKey] ?? []);
  const dueAlerts: NotificationItem[] = [];
  const firedKeys: string[] = [];

  for (const r of reminders) {
    if (!r.active) continue;
    const firedKey = `${r.id}:${dateKey}`;
    if (firedMap[firedKey]) continue;

    if (r.mode === 'daily') {
      if (doneSet.has(r.id)) continue;
      const { hhmm: targetTime } = parseTriggerTimeCst(r.triggerTimeCst);
      if (hhmm >= targetTime) {
        firedKeys.push(firedKey);
        dueAlerts.push({
          id: `rem:${firedKey}`,
          kind: 'reminder',
          channelId: 'reminders',
          title: `提醒：${r.target}`,
          body: r.note || `每日定时 ${targetTime} 已到点，点击查看日程`,
          targetTab: 'reminders',
          read: false,
          createdAt: now.toISOString(),
        });
      }
      continue;
    }

    if (r.mode === 'countdown' && r.targetDate) {
      const targetEpoch = parseDayEpoch(r.targetDate);
      if (targetEpoch === null) continue;
      const daysLeft = targetEpoch - todayEpoch;
      const windowDays = Math.max(0, Number(r.notifyDaysBefore) || 0);
      const { hhmm: targetTime } = parseTriggerTimeCst(r.triggerTimeCst);
      if (daysLeft >= 0 && daysLeft <= windowDays && hhmm >= targetTime) {
        firedKeys.push(firedKey);
        const remainText = daysLeft === 0 ? '今日到期' : `还剩 ${daysLeft} 天`;
        dueAlerts.push({
          id: `rem:${firedKey}`,
          kind: 'reminder',
          channelId: 'reminders',
          title: `倒计时${remainText}：${r.target}`,
          body: r.note || `目标日期 ${r.targetDate} ${targetTime}`,
          targetTab: 'reminders',
          read: false,
          createdAt: now.toISOString(),
        });
      }
    }
  }

  return { dueAlerts, firedKeys };
}

export async function checkDueLocalReminders(
  now: Date = new Date()
): Promise<NotificationItem[]> {
  const [reminders, dailyDoneMap, rawFired] = await Promise.all([
    loadLocalReminders(),
    loadLocalDailyDoneMap(),
    storageGet<Record<string, number>>(LOCAL_REMINDER_FIRED_KEY),
  ]);
  if (reminders.length === 0) return [];

  const nowMs = now.getTime();
  const firedMap: Record<string, number> = {};
  if (rawFired && typeof rawFired === 'object' && !Array.isArray(rawFired)) {
    for (const [k, ts] of Object.entries(rawFired)) {
      if (typeof ts === 'number' && nowMs - ts < 7 * 86_400_000) {
        firedMap[k] = ts;
      }
    }
  }

  const { dueAlerts, firedKeys } = evaluateDueReminders(
    reminders,
    dailyDoneMap,
    firedMap,
    now
  );
  if (dueAlerts.length === 0) return [];

  for (const fk of firedKeys) {
    firedMap[fk] = nowMs;
  }
  await storageSet(LOCAL_REMINDER_FIRED_KEY, firedMap);
  await enqueueBackgroundAlerts(dueAlerts, undefined, now);
  return dueAlerts;
}
