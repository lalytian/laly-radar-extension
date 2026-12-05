import { storageGet, storageSet } from './cache';
import {
  checkNotificationsPermission,
  isInQuietHours,
  loadUserPreferences,
  type BadgeMode,
  type UserPreferences,
} from './preferences';
import type {
  ApiEnvelope,
  NotificationDtoV2,
  NotificationKind,
  NotificationsUnreadDtoV2,
} from '../types/contracts';

export type { NotificationKind };

export const ACCOUNT_NOTIFICATIONS_BASE = 'https://lalyvip.com/account/api/notifications';
export const NOTIF_ITEMS_KEY = 'laly_radar_notifications_v1';
export const NOTIF_UNREAD_COUNT_KEY = 'laly_notif_unread_count_v1';
export const NOTIF_ETAG_KEY = 'laly_notif_etag_v1';
export const NOTIF_PENDING_PET_KEY = 'laly_notif_pending_pet_queue_v1';
export const NOTIF_SEEN_IDS_KEY = 'laly_notif_seen_ids_v1';
const MAX_NOTIF_SEEN_IDS = 400;

let notifOpQueue: Promise<unknown> = Promise.resolve();

function runNotifOp<T>(fn: () => Promise<T>): Promise<T> {
  const run = notifOpQueue.then(fn, fn);
  notifOpQueue = run.catch(() => undefined);
  return run;
}

export interface NotificationItem {
  id: string;
  dedupeKey?: string;
  kind: NotificationKind;
  channelId: string;
  important?: boolean;
  title: string;
  body: string;
  targetUrl?: string;
  targetTab?: string;
  read: boolean;
  createdAt: string;
}

function sanitizeNotificationItem(raw: unknown): NotificationItem | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const id =
    typeof obj.id === 'string'
      ? obj.id.trim()
      : typeof obj.id === 'number' && Number.isFinite(obj.id) && obj.id > 0
        ? String(Math.floor(obj.id))
        : '';
  const title = typeof obj.title === 'string' ? obj.title.trim() : '';
  if (!id || !title) return null;
  const dedupeKeyRaw = obj.dedupeKey ?? obj.dedupe_key;
  const channelRaw = obj.channelId ?? obj.channel_id;
  const targetUrlRaw = obj.targetUrl ?? obj.target_url;
  const targetTabRaw = obj.targetTab ?? obj.target_tab;
  const createdAtRaw = obj.createdAt ?? obj.created_at;
  const isRead =
    typeof obj.is_read === 'boolean'
      ? obj.is_read
      : typeof obj.read === 'boolean'
        ? obj.read
        : Boolean(obj.read);
  return {
    id,
    ...(typeof dedupeKeyRaw === 'string' && dedupeKeyRaw.trim()
      ? { dedupeKey: dedupeKeyRaw.trim() }
      : {}),
    kind: (typeof obj.kind === 'string' ? obj.kind : 'system') as NotificationKind,
    channelId: typeof channelRaw === 'string' && channelRaw.trim() ? channelRaw.trim() : 'deals',
    ...(typeof obj.important === 'boolean' ? { important: obj.important } : {}),
    title,
    body: typeof obj.body === 'string' ? obj.body.trim() : '',
    targetUrl:
      typeof targetUrlRaw === 'string' && targetUrlRaw.trim() ? targetUrlRaw.trim() : undefined,
    targetTab:
      typeof targetTabRaw === 'string' && targetTabRaw.trim() ? targetTabRaw.trim() : undefined,
    read: isRead,
    createdAt:
      typeof createdAtRaw === 'string' && createdAtRaw.trim()
        ? createdAtRaw.trim()
        : new Date().toISOString(),
  };
}

export async function loadLocalNotifications(): Promise<NotificationItem[]> {
  const raw = await storageGet<unknown>(NOTIF_ITEMS_KEY);
  if (!Array.isArray(raw)) return [];
  return raw.map(sanitizeNotificationItem).filter((x): x is NotificationItem => x !== null);
}

export async function saveLocalNotifications(items: NotificationItem[]): Promise<void> {
  const sorted = [...items]
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    .slice(0, 120);
  await storageSet(NOTIF_ITEMS_KEY, sorted);
  const unread = sorted.reduce((n, it) => n + (it.read ? 0 : 1), 0);
  await storageSet(NOTIF_UNREAD_COUNT_KEY, unread);
}

export async function loadPendingPetNotifications(): Promise<NotificationItem[]> {
  const raw = await storageGet<unknown>(NOTIF_PENDING_PET_KEY);
  if (!Array.isArray(raw)) return [];
  return raw.map(sanitizeNotificationItem).filter((x): x is NotificationItem => x !== null);
}

export async function clearPendingPetNotifications(): Promise<void> {
  await runNotifOp(async () => {
    await storageSet(NOTIF_PENDING_PET_KEY, []);
  });
}

export async function drainPendingPetNotifications(): Promise<NotificationItem[]> {
  return runNotifOp(async () => {
    const items = await loadPendingPetNotifications();
    if (items.length > 0) {
      await storageSet(NOTIF_PENDING_PET_KEY, []);
    }
    return items;
  });
}

async function loadNotifSeenIds(): Promise<string[]> {
  const raw = await storageGet<unknown>(NOTIF_SEEN_IDS_KEY);
  if (!Array.isArray(raw)) return [];
  return raw.map((x) => String(x ?? '').trim()).filter(Boolean);
}

async function recordNotifSeenIds(newIds: string[]): Promise<void> {
  if (newIds.length === 0) return;
  const existing = await loadNotifSeenIds();
  const merged = Array.from(new Set([...existing, ...newIds]));
  const capped =
    merged.length > MAX_NOTIF_SEEN_IDS ? merged.slice(-MAX_NOTIF_SEEN_IDS) : merged;
  await storageSet(NOTIF_SEEN_IDS_KEY, capped);
}

export function computeUnifiedBadgeCount(
  mode: BadgeMode,
  notifUnread: number,
  dealsUnseen: number,
  hotspotsUnseen: number
): number {
  const safeNotif = Math.max(0, Math.floor(Number(notifUnread) || 0));
  const safeDeals = Math.max(0, Math.floor(Number(dealsUnseen) || 0));
  const safeHotspots = Math.max(0, Math.floor(Number(hotspotsUnseen) || 0));

  if (mode === 'off') return 0;
  if (mode === 'important') return safeNotif;
  return safeNotif + safeDeals + safeHotspots;
}

async function dispatchNewItemsToPetAndOs(
  brandNew: NotificationItem[],
  prefsOverride?: UserPreferences,
  now: Date = new Date()
): Promise<void> {
  if (brandNew.length === 0) return;

  const pending = await loadPendingPetNotifications();
  const pendingIds = new Set(pending.map((p) => p.id));
  const unreadNew = brandNew.filter((b) => !b.read && !pendingIds.has(b.id));
  if (unreadNew.length > 0) {
    const nextPending = [...pending, ...unreadNew].slice(-12);
    await storageSet(NOTIF_PENDING_PET_KEY, nextPending);
  }

  const prefs = prefsOverride ?? (await loadUserPreferences());
  const quiet = isInQuietHours(prefs.notifications.quietHours, now);
  if (prefs.notifications.channels.extension.enabled && !quiet) {
    const popupCandidates = brandNew.filter((item) => {
      const rule = prefs.notifications.perChannelRules[item.channelId];
      return rule
        ? rule.popup
        : item.kind === 'reminder' || item.kind === 'reset' || item.kind === 'subscription';
    });
    if (popupCandidates.length > 0 && (await checkNotificationsPermission())) {
      await createCoalescedChromeNotification(popupCandidates);
    }
  }
}

export async function enqueueBackgroundAlerts(
  incoming: NotificationItem[],
  prefsOverride?: UserPreferences,
  now: Date = new Date()
): Promise<{ added: NotificationItem[]; unreadCount: number }> {
  const sanitized = incoming
    .map(sanitizeNotificationItem)
    .filter((x): x is NotificationItem => x !== null);

  return runNotifOp(async () => {
    const [existing, seenList] = await Promise.all([
      loadLocalNotifications(),
      loadNotifSeenIds(),
    ]);
    const currentUnread = existing.reduce((n, x) => n + (x.read ? 0 : 1), 0);
    if (sanitized.length === 0) {
      return { added: [], unreadCount: currentUnread };
    }

    const existingMap = new Map(existing.map((it) => [it.id, it]));
    const seenIds = new Set(seenList);
    const brandNew: NotificationItem[] = [];
    for (const item of sanitized) {
      if (!existingMap.has(item.id) && !seenIds.has(item.id)) {
        brandNew.push(item);
        existingMap.set(item.id, item);
        seenIds.add(item.id);
      }
    }

    if (brandNew.length === 0) {
      return { added: [], unreadCount: currentUnread };
    }

    const merged = Array.from(existingMap.values());
    await saveLocalNotifications(merged);
    await recordNotifSeenIds(brandNew.map((b) => b.id));
    const unreadCount = merged.reduce((n, x) => n + (x.read ? 0 : 1), 0);
    await dispatchNewItemsToPetAndOs(brandNew, prefsOverride, now);

    return { added: brandNew, unreadCount };
  });
}

export async function pollUnreadNotifications(
  accessToken: string | undefined,
  prefsOverride?: UserPreferences,
  now: Date = new Date()
): Promise<{
  unreadCount: number;
  newItems: NotificationItem[];
  rateLimitedRetryAfterMs?: number;
}> {
  const existing = await loadLocalNotifications();
  const currentUnread = existing.reduce((n, x) => n + (x.read ? 0 : 1), 0);
  if (!accessToken) {
    return { unreadCount: currentUnread, newItems: [] };
  }

  const prefs = prefsOverride ?? (await loadUserPreferences());
  const etag = (await storageGet<string>(NOTIF_ETAG_KEY)) ?? '';

  try {
    const res = await fetch(`${ACCOUNT_NOTIFICATIONS_BASE}/unread`, {
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${accessToken}`,
        ...(etag ? { 'If-None-Match': etag } : {}),
      },
      credentials: 'include',
      cache: 'no-store',
      signal: AbortSignal.timeout(8000),
    });

    if (res.status === 304) {
      return { unreadCount: currentUnread, newItems: [] };
    }
    if (res.status === 429) {
      const ra = Number(res.headers?.get?.('Retry-After') ?? '2');
      const retryMs = Number.isFinite(ra) ? Math.max(2000, Math.min(120_000, ra * 1000)) : 2000;
      return { unreadCount: currentUnread, newItems: [], rateLimitedRetryAfterMs: retryMs };
    }
    if (!res.ok) {
      return { unreadCount: currentUnread, newItems: [] };
    }

    const rawJson = (await res.json()) as ApiEnvelope<NotificationsUnreadDtoV2> &
      NotificationsUnreadDtoV2;
    const json: NotificationsUnreadDtoV2 =
      rawJson.data && typeof rawJson.data === 'object' ? rawJson.data : rawJson;
    const nextEtag =
      res.headers?.get?.('etag')?.trim() ||
      json.latestRevision ||
      (json.latest_id !== undefined && json.latest_id !== null ? String(json.latest_id) : '') ||
      '';
    if (nextEtag) {
      await storageSet(NOTIF_ETAG_KEY, nextEtag);
    }

    let rawIncoming = Array.isArray(json.digestItems)
      ? json.digestItems
      : Array.isArray(json.items)
        ? json.items
        : null;

    const reportedUnread = Number(json.unread_count ?? json.unreadCount ?? NaN);
    if (rawIncoming === null && Number.isFinite(reportedUnread) && reportedUnread > 0) {
      try {
        const listRes = await fetch(`${ACCOUNT_NOTIFICATIONS_BASE}?unread=1&page=1&page_size=30`, {
          headers: {
            Accept: 'application/json',
            Authorization: `Bearer ${accessToken}`,
          },
          credentials: 'include',
          cache: 'no-store',
          signal: AbortSignal.timeout(8000),
        });
        if (listRes.ok) {
          const listRaw = (await listRes.json()) as ApiEnvelope<{ items?: NotificationDtoV2[] }> & {
            items?: NotificationDtoV2[];
          };
          const listArr = listRaw.data?.items ?? listRaw.items;
          if (Array.isArray(listArr)) {
            rawIncoming = listArr;
          }
        }
      } catch {
        // Keep empty list if full list fetch fails
      }
    }

    const incoming = Array.isArray(rawIncoming)
      ? rawIncoming.map(sanitizeNotificationItem).filter((x): x is NotificationItem => x !== null)
      : [];

    return await runNotifOp(async () => {
      const [latestExisting, seenList] = await Promise.all([
        loadLocalNotifications(),
        loadNotifSeenIds(),
      ]);
      const existingMap = new Map(latestExisting.map((it) => [it.id, it]));
      const existingDedupeKeys = new Set(
        latestExisting.map((it) => it.dedupeKey || it.id)
      );
      const seenIds = new Set(seenList);
      const brandNew: NotificationItem[] = [];
      for (const item of incoming) {
        const dedupeToken = item.dedupeKey || item.id;
        if (
          !existingMap.has(item.id) &&
          !existingDedupeKeys.has(dedupeToken) &&
          !seenIds.has(item.id) &&
          !seenIds.has(dedupeToken)
        ) {
          brandNew.push(item);
          seenIds.add(item.id);
          seenIds.add(dedupeToken);
        }
        existingMap.set(item.id, item);
        existingDedupeKeys.add(dedupeToken);
      }

      const merged = Array.from(existingMap.values());
      await saveLocalNotifications(merged);
      if (brandNew.length > 0) {
        await recordNotifSeenIds(brandNew.flatMap((b) => (b.dedupeKey ? [b.id, b.dedupeKey] : [b.id])));
      }

      const serverUnread = Number.isFinite(reportedUnread)
        ? Math.max(0, Math.floor(reportedUnread))
        : merged.reduce((n, x) => n + (x.read ? 0 : 1), 0);
      await storageSet(NOTIF_UNREAD_COUNT_KEY, serverUnread);

      await dispatchNewItemsToPetAndOs(brandNew, prefs, now);

      return { unreadCount: serverUnread, newItems: brandNew };
    });
  } catch {
    return { unreadCount: currentUnread, newItems: [] };
  }
}

async function createCoalescedChromeNotification(items: NotificationItem[]): Promise<void> {
  if (typeof chrome === 'undefined' || !chrome.notifications?.create) return;
  const first = items[0];
  const title =
    items.length === 1
      ? first.title
      : `Laly 雷达：${items.length} 条重要提醒`;
  const message =
    items.length === 1
      ? first.body || '点击查看详情'
      : `${first.title} 等 ${items.length} 条新消息`;

  try {
    chrome.notifications.create(`laly-notif:${first.id}`, {
      type: 'basic',
      iconUrl: chrome.runtime?.getURL?.('icons/icon128.png') || 'icons/icon128.png',
      title,
      message,
      priority: 1,
    });
  } catch {
    // Ignore OS notification errors
  }
}

export async function markNotificationsRead(
  target: string[] | 'all',
  accessToken?: string
): Promise<number> {
  const remainingUnread = await runNotifOp(async () => {
    const items = await loadLocalNotifications();
    const idSet = Array.isArray(target) ? new Set(target) : null;

    const updated = items.map((item) => {
      if (target === 'all' || (idSet && idSet.has(item.id))) {
        return { ...item, read: true };
      }
      return item;
    });
    await saveLocalNotifications(updated);

    const pending = await loadPendingPetNotifications();
    if (pending.length > 0) {
      if (target === 'all') {
        await storageSet(NOTIF_PENDING_PET_KEY, []);
      } else if (idSet) {
        const filtered = pending.filter((p) => !idSet.has(p.id));
        if (filtered.length !== pending.length) {
          await storageSet(NOTIF_PENDING_PET_KEY, filtered);
        }
      }
    }

    return updated.reduce((n, x) => n + (x.read ? 0 : 1), 0);
  });

  if (accessToken) {
    try {
      await fetch(`${ACCOUNT_NOTIFICATIONS_BASE}/read`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        credentials: 'include',
        body: JSON.stringify(target === 'all' ? { all: true } : { ids: target }),
        signal: AbortSignal.timeout(8000),
      });
    } catch {
      // Ignore offline read sync failure; local state is already updated
    }
  }

  return remainingUnread;
}

export async function clearReadNotifications(accessToken?: string): Promise<NotificationItem[]> {
  const remaining = await runNotifOp(async () => {
    const items = await loadLocalNotifications();
    const unread = items.filter((it) => !it.read);
    await saveLocalNotifications(unread);
    return unread;
  });

  if (accessToken) {
    try {
      await fetch(`${ACCOUNT_NOTIFICATIONS_BASE}/read`, {
        method: 'DELETE',
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        credentials: 'include',
        signal: AbortSignal.timeout(8000),
      });
    } catch {
      // Ignore offline sync failure
    }
  }

  return remaining;
}
