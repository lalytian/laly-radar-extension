import {
  DEFAULT_ENABLED_TABS,
  normalizeEnabledTabs,
  shouldPollDeals,
} from '../lib/tabRegistry';
import {
  USER_PREFS_STORAGE_KEY,
  sanitizeUserPreferences,
} from '../lib/preferences';
import {
  CHANNELS_MANIFEST_LKG_KEY,
  fetchChannelsManifest,
  type loadCachedChannelsManifest,
} from '../lib/channelMarket';
import {
  NOTIF_ITEMS_KEY,
  NOTIF_UNREAD_COUNT_KEY,
  computeUnifiedBadgeCount,
  enqueueBackgroundAlerts,
  pollUnreadNotifications,
} from '../lib/notifications';
import { checkDueLocalReminders } from '../lib/reminders';
import type { AuthSession } from '../types/radar';
import {
  AI_HOTSPOTS_ETAG_KEY,
  AI_HOTSPOTS_LATEST_KEY,
  AI_HOTSPOTS_SEEN_KEY,
  AI_HOTSPOTS_UNSEEN_KEY,
  AUTH_SESSION_KEY,
  CHANNELS_LAST_CHECKED_KEY,
  CLUES_HEAD_KEY,
  DEALS_BACKOFF_UNTIL_KEY,
  LATEST_KEY,
  MUST_GRAB_UNSEEN_KEY,
  PULSE_ETAG_KEY,
  PULSE_URL,
  RADAR_COUNTS_CACHE_KEY,
  SEEN_KEY,
  UI_PREFS_KEY,
} from './constants';

export interface PulseHeadDeal {
  id?: string | number;
  event_id?: string;
  title?: string;
  display_title?: string;
  category?: string;
  score?: number;
}

export interface PulseHeadHotspot {
  id?: string | number;
  key?: string;
  event_id?: string;
  headline?: string;
  entity?: string;
  status?: string;
}

export interface PulsePayload {
  schema_version?: string;
  counts?: Record<string, unknown>;
  radar_counts?: Record<string, unknown>;
  ai_news?: { total?: number; items?: Array<Record<string, unknown>> };
  resets_pending?: { total?: number; items?: Array<Record<string, unknown>> };
  must_grab_head?: PulseHeadDeal[];
  deals_latest_cursor?: string | null;
  clues_head_id?: string | number | null;
  hotspot_head?: PulseHeadHotspot[];
  generated_at?: string;
  etag?: string;
}

function parseRetryAfterMs(raw: string | null): number {
  const s = String(raw ?? '').trim();
  if (!s) return 2000;
  const secs = Number(s);
  if (Number.isFinite(secs) && secs >= 0) {
    return Math.max(2000, Math.min(120000, Math.ceil(secs * 1000)));
  }
  const ts = Date.parse(s);
  if (!Number.isNaN(ts)) {
    return Math.max(2000, Math.min(120000, ts - Date.now()));
  }
  return 2000;
}

async function setBackoffFromResponse(res: Response): Promise<void> {
  const waitMs = parseRetryAfterMs(res.headers?.get?.('Retry-After') ?? null);
  await chrome.storage.local.set({ [DEALS_BACKOFF_UNTIL_KEY]: Date.now() + waitMs });
}

export async function syncActionBadge(): Promise<void> {
  try {
    const stored = await chrome.storage.local.get([
      MUST_GRAB_UNSEEN_KEY,
      AI_HOTSPOTS_UNSEEN_KEY,
      NOTIF_ITEMS_KEY,
      NOTIF_UNREAD_COUNT_KEY,
      USER_PREFS_STORAGE_KEY,
      UI_PREFS_KEY,
    ]);
    const userPrefs = sanitizeUserPreferences(stored[USER_PREFS_STORAGE_KEY]);
    const badgeMode = userPrefs.notifications.channels.extension.badgeMode;
    const notifUnread = Math.max(0, Number(stored[NOTIF_UNREAD_COUNT_KEY] ?? 0) || 0);
    const dealsAllowed = shouldPollDeals(stored[UI_PREFS_KEY]);
    const mustGrabCount = dealsAllowed
      ? Math.max(0, Number(stored[MUST_GRAB_UNSEEN_KEY] ?? 0) || 0)
      : 0;
    const hotspotsCount = dealsAllowed
      ? Math.max(0, Number(stored[AI_HOTSPOTS_UNSEEN_KEY] ?? 0) || 0)
      : 0;
    let overlap = 0;
    if (
      badgeMode !== 'off' &&
      badgeMode !== 'important' &&
      Array.isArray(stored[NOTIF_ITEMS_KEY])
    ) {
      for (const item of stored[NOTIF_ITEMS_KEY] as Array<{ id?: unknown; read?: unknown }>) {
        if (!item || item.read) continue;
        const id = typeof item.id === 'string' ? item.id : '';
        if (
          (mustGrabCount > 0 && id.startsWith('must_grab:')) ||
          (hotspotsCount > 0 && id.startsWith('hotspot:'))
        ) {
          overlap += 1;
        }
      }
    }
    const effectiveNotifUnread = Math.max(0, notifUnread - overlap);
    const total = computeUnifiedBadgeCount(
      badgeMode,
      effectiveNotifUnread,
      mustGrabCount,
      hotspotsCount
    );
    if (total > 0) {
      const text = total > 99 ? '+99' : `+${total}`;
      await chrome.action.setBadgeBackgroundColor({ color: '#285a40' });
      await chrome.action.setBadgeTextColor?.({ color: '#fffefa' });
      await chrome.action.setBadgeText({ text });
    } else {
      await chrome.action.setBadgeText({ text: '' });
    }
  } catch {
    // Ignore badge update failure
  }
}

export function shouldPollHotspotsFromPrefs(prefs: unknown): boolean {
  if (!prefs || typeof prefs !== 'object') return true;
  const rawTabs = (prefs as { enabledTabs?: unknown }).enabledTabs;
  if (!Array.isArray(rawTabs)) return true;
  const valid = normalizeEnabledTabs(rawTabs, DEFAULT_ENABLED_TABS);
  return valid.includes('deals') || valid.includes('reset') || valid.includes('ai-news');
}

function mapResetsToHotspotList(body: PulsePayload): PulseHeadHotspot[] {
  if (Array.isArray(body.hotspot_head)) return body.hotspot_head;
  if (!Array.isArray(body.resets_pending?.items)) return [];
  return body.resets_pending.items.map((it) => ({
    id: typeof it.id === 'string' || typeof it.id === 'number' ? it.id : undefined,
    event_id:
      typeof it.event_key === 'string'
        ? it.event_key
        : it.id !== undefined
          ? String(it.id)
          : undefined,
    key:
      typeof it.event_key === 'string'
        ? it.event_key
        : typeof it.product_key === 'string'
          ? it.product_key
          : undefined,
    headline:
      typeof it.title === 'string'
        ? it.title
        : typeof it.product_name === 'string'
          ? it.product_name
          : undefined,
    entity: typeof it.product_name === 'string' ? it.product_name : undefined,
    status: 'quota_reset',
  }));
}

export async function pollPluginPulse(opts: {
  dealsEnabled: boolean;
  hotspotsEnabled: boolean;
}): Promise<void> {
  if (!opts.dealsEnabled && !opts.hotspotsEnabled) return;
  try {
    const stored = await chrome.storage.local.get([
      PULSE_ETAG_KEY,
      AI_HOTSPOTS_ETAG_KEY,
      SEEN_KEY,
      AI_HOTSPOTS_SEEN_KEY,
      CLUES_HEAD_KEY,
    ]);
    const etag =
      (typeof stored[PULSE_ETAG_KEY] === 'string' && stored[PULSE_ETAG_KEY]) ||
      (typeof stored[AI_HOTSPOTS_ETAG_KEY] === 'string' ? stored[AI_HOTSPOTS_ETAG_KEY] : '');

    const res = await fetch(PULSE_URL, {
      signal: AbortSignal.timeout(10000),
      cache: 'no-store',
      headers: etag ? { 'If-None-Match': etag } : undefined,
    });
    if (res.status === 304) return;
    if (res.status === 429) {
      await setBackoffFromResponse(res);
      return;
    }
    if (!res.ok) return;

    const json = (await res.json()) as { data?: PulsePayload } & PulsePayload;
    const body: PulsePayload =
      json?.data && typeof json.data === 'object' && !Array.isArray(json.data) ? json.data : json;

    const nextEtag =
      res.headers?.get?.('etag')?.trim() ||
      (typeof body.etag === 'string' ? body.etag.trim() : '') ||
      etag;
    const updates: Record<string, unknown> = {};
    if (nextEtag) updates[PULSE_ETAG_KEY] = nextEtag;

    const countsObj =
      body.radar_counts &&
      typeof body.radar_counts === 'object' &&
      !Array.isArray(body.radar_counts)
        ? body.radar_counts
        : body.counts && typeof body.counts === 'object' && !Array.isArray(body.counts)
          ? body.counts
          : null;
    if (countsObj) {
      const now = Date.now();
      updates[RADAR_COUNTS_CACHE_KEY] = { data: { ...countsObj, fetchedAt: now }, fetchedAt: now };
    }

    const alertsToEnqueue: Parameters<typeof enqueueBackgroundAlerts>[0] = [];

    if (opts.dealsEnabled && Array.isArray(body.must_grab_head)) {
      const parsedDeals = body.must_grab_head
        .map((d) => ({
          id: String(d.event_id ?? d.id ?? '').trim(),
          rawId: String(d.id ?? d.event_id ?? '').trim(),
          title: String(d.display_title ?? d.title ?? '').trim(),
        }))
        .filter((d) => Boolean(d.id));

      if (parsedDeals.length > 0) {
        const ids = parsedDeals.map((d) => d.id);
        const seenList = stored[SEEN_KEY] as string[] | undefined;
        if (!Array.isArray(seenList) || seenList.length === 0) {
          updates[SEEN_KEY] = ids;
          updates[LATEST_KEY] = ids;
          updates[MUST_GRAB_UNSEEN_KEY] = 0;
        } else {
          const seenSet = new Set(seenList);
          const newDeals = parsedDeals.filter((d) => !seenSet.has(d.id) && !seenSet.has(d.rawId));
          updates[LATEST_KEY] = ids;
          updates[MUST_GRAB_UNSEEN_KEY] = newDeals.length;
          if (newDeals.length > 0) {
            const firstTitle = newDeals[0].title || `必抢福利 #${newDeals[0].id}`;
            alertsToEnqueue.push({
              id: `must_grab:${newDeals[0].id}`,
              dedupeKey: newDeals[0].id,
              kind: 'must_grab',
              channelId: 'deals',
              important: true,
              title:
                newDeals.length === 1
                  ? `必抢上新：${firstTitle}`
                  : `${firstTitle} 等 ${newDeals.length} 条必抢福利`,
              body: '5 分钟雷达发现新必抢优惠，点击查看',
              targetTab: 'deals',
              read: false,
              createdAt: new Date().toISOString(),
            });
          }
        }
      }
    }

    if (opts.dealsEnabled) {
      const nextCursor =
        typeof body.deals_latest_cursor === 'string' && body.deals_latest_cursor.trim()
          ? body.deals_latest_cursor.trim()
          : body.clues_head_id !== undefined && body.clues_head_id !== null
            ? String(body.clues_head_id).trim()
            : '';
      if (nextCursor && stored[CLUES_HEAD_KEY] !== nextCursor) {
        updates[CLUES_HEAD_KEY] = nextCursor;
      }
    }

    const hotspotSourceList = mapResetsToHotspotList(body);
    if (opts.hotspotsEnabled && hotspotSourceList.length > 0) {
      const parsedItems = hotspotSourceList
        .map((it) => ({
          eventId: String(it.event_id ?? it.key ?? it.id ?? '').trim(),
          key: String(it.key ?? it.id ?? it.event_id ?? '').trim(),
          headline: String(it.headline ?? it.entity ?? '').trim(),
          status: String(it.status ?? '').trim(),
        }))
        .filter((it) => Boolean(it.eventId));

      if (parsedItems.length > 0) {
        const keys = parsedItems.map((it) => it.eventId);
        const seenList = stored[AI_HOTSPOTS_SEEN_KEY] as string[] | undefined;
        if (!Array.isArray(seenList) || seenList.length === 0) {
          updates[AI_HOTSPOTS_SEEN_KEY] = keys;
          updates[AI_HOTSPOTS_LATEST_KEY] = keys;
          updates[AI_HOTSPOTS_UNSEEN_KEY] = 0;
        } else {
          const seenSet = new Set(seenList);
          const newItems = parsedItems.filter(
            (it) => !seenSet.has(it.eventId) && !seenSet.has(it.key)
          );
          updates[AI_HOTSPOTS_LATEST_KEY] = keys;
          updates[AI_HOTSPOTS_UNSEEN_KEY] = newItems.length;
          if (newItems.length > 0) {
            const isReset = newItems.some((it) => it.status === 'quota_reset');
            const headline = newItems[0].headline || 'AI 热点 / 重置新动态';
            alertsToEnqueue.push({
              id: `hotspot:${newItems[0].eventId}`,
              dedupeKey: newItems[0].eventId,
              kind: isReset ? 'reset' : 'hotspot',
              channelId: isReset ? 'reset' : 'deals',
              important: isReset,
              title: newItems.length === 1 ? headline : `${headline} (+${newItems.length - 1})`,
              body: isReset ? '监测到 AI 额度重置异动，点击查看' : '跨平台 AI 热点有新动态',
              targetTab: isReset ? 'reset' : 'deals',
              read: false,
              createdAt: new Date().toISOString(),
            });
          }
        }
      }
    }

    if (Object.keys(updates).length > 0) {
      await chrome.storage.local.set(updates);
    }
    if (alertsToEnqueue.length > 0) {
      await enqueueBackgroundAlerts(alertsToEnqueue);
    }
  } catch {
    // Silent background pulse poll failure; sidepanel handles UI errors per source
  }
}

export async function readStoredAccessToken(): Promise<string | undefined> {
  try {
    const res = await chrome.storage.local.get([AUTH_SESSION_KEY]);
    const session = res[AUTH_SESSION_KEY] as AuthSession | undefined;
    if (!session?.access_token) return undefined;
    if (typeof session.expires_at === 'number' && session.expires_at <= Date.now()) {
      return undefined;
    }
    return session.access_token;
  } catch {
    return undefined;
  }
}

export async function refreshChannelsManifestAndAlarms(
  syncDynamicAlarms: (
    manifest: Awaited<ReturnType<typeof loadCachedChannelsManifest>>
  ) => Promise<void>,
  force = false
): Promise<Awaited<ReturnType<typeof fetchChannelsManifest>>> {
  const extVersion = chrome.runtime?.getManifest?.().version || '1.2.0';
  const res = await fetchChannelsManifest({ ...(force ? { force: true } : {}), extVersion });
  await chrome.storage?.local
    ?.set?.({ [CHANNELS_LAST_CHECKED_KEY]: Date.now() })
    .catch(() => {});
  await syncDynamicAlarms(res.manifest);
  return res;
}

export async function runPollUpdates(deps: {
  syncReminderAlarm: () => Promise<void>;
  syncDynamicAlarms: (
    manifest: Awaited<ReturnType<typeof loadCachedChannelsManifest>>
  ) => Promise<void>;
}): Promise<void> {
  let dealsEnabled = true;
  let hotspotsEnabled = true;
  let backoffActive = false;
  let shouldRefreshChannels = false;
  try {
    const stored = await chrome.storage.local.get([
      DEALS_BACKOFF_UNTIL_KEY,
      UI_PREFS_KEY,
      CHANNELS_LAST_CHECKED_KEY,
      CHANNELS_MANIFEST_LKG_KEY,
    ]);
    dealsEnabled = shouldPollDeals(stored[UI_PREFS_KEY]);
    hotspotsEnabled = shouldPollHotspotsFromPrefs(stored[UI_PREFS_KEY]);
    const until = Number(stored[DEALS_BACKOFF_UNTIL_KEY] ?? 0);
    backoffActive = Number.isFinite(until) && until > Date.now();
    const manifestLkg = stored[CHANNELS_MANIFEST_LKG_KEY] as
      | { pollIntervals?: { channelsMinutes?: unknown } }
      | undefined;
    const rawChannels = Number(manifestLkg?.pollIntervals?.channelsMinutes ?? 360);
    const channelsMinutes = Number.isFinite(rawChannels)
      ? Math.min(1440, Math.max(30, Math.round(rawChannels)))
      : 360;
    const lastChannelsCheckAt = Number(stored[CHANNELS_LAST_CHECKED_KEY] ?? 0);
    shouldRefreshChannels =
      (dealsEnabled || hotspotsEnabled) &&
      !backoffActive &&
      Number.isFinite(lastChannelsCheckAt) &&
      lastChannelsCheckAt > 0 &&
      Date.now() - lastChannelsCheckAt >= channelsMinutes * 60_000;
  } catch {
    // Ignore storage read failure
  }

  const dueReminders = await checkDueLocalReminders();
  if (dueReminders.length > 0) {
    await deps.syncReminderAlarm();
  }
  const accessToken = await readStoredAccessToken();
  if (!dealsEnabled && !hotspotsEnabled && !accessToken) {
    if (dueReminders.length > 0) {
      await syncActionBadge();
    } else {
      await chrome.action?.setBadgeText?.({ text: '' });
    }
    return;
  }

  const tasks: Promise<unknown>[] = [];
  if ((dealsEnabled || hotspotsEnabled) && !backoffActive) {
    tasks.push(pollPluginPulse({ dealsEnabled, hotspotsEnabled }));
  }
  if (shouldRefreshChannels) {
    tasks.push(refreshChannelsManifestAndAlarms(deps.syncDynamicAlarms, false));
  }
  if (accessToken) {
    tasks.push(pollUnreadNotifications(accessToken));
  }

  if (tasks.length > 0) {
    await Promise.allSettled(tasks);
  }
  await syncActionBadge();
}
