/// <reference types="chrome" />
import { shouldPollDeals } from './lib/tabRegistry';
import {
  TAB_FREEZER_PREFS_STORAGE_KEY,
  sanitizeTabFreezerPrefs,
} from './features/browser-tools/protection';
import {
  TAB_FREEZER_ALARM_NAME,
  bootstrapTabFreezerBackground,
  isTabsPermissionChangeEvent,
  runTabFreezerSweep,
  syncTabFreezerAlarm,
  syncTabFreezerBackground,
} from './features/tab-freezer/sweep';

const ALARM_NAME = 'laly-radar-poll';
const POLL_URL = 'https://lalyvip.com/deal/api/deals?must_grab=1';
const CLUES_HEAD_URL =
  'https://lalyvip.com/deal/api/deals?sort=newest&limit=1&offset=0&include_totals=0';
const AI_HOTSPOTS_POLL_URL =
  'https://lalyvip.com/deal/api/plugin/ai-hotspots?limit=12&hours=48';
const SEEN_KEY = 'laly_badge_seen_ids';
const LATEST_KEY = 'laly_badge_latest_ids';
const MUST_GRAB_UNSEEN_KEY = 'laly_must_grab_unseen_count_v1';
const AI_HOTSPOTS_ETAG_KEY = 'laly_ai_hotspots_etag_v1';
const AI_HOTSPOTS_SEEN_KEY = 'laly_ai_hotspots_seen_keys_v1';
const AI_HOTSPOTS_LATEST_KEY = 'laly_ai_hotspots_latest_keys_v1';
const AI_HOTSPOTS_UNSEEN_KEY = 'laly_ai_hotspots_unseen_count_v1';
const CLUES_HEAD_KEY = 'laly_deals_latest_head_id';
const DEALS_BACKOFF_UNTIL_KEY = 'laly_deals_backoff_until_v1';
const CWS_PENDING_UPDATE_KEY = 'laly_cws_pending_update_v1';
const UI_PREFS_KEY = 'laly_radar_ui_prefs';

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

function ensureSidePanel(): void {
  try {
    if (typeof chrome === 'undefined') return;
    chrome.sidePanel
      ?.setPanelBehavior?.({ openPanelOnActionClick: true })
      .catch(() => {});
  } catch {
    // Ignore when sidePanel API is unavailable
  }
}

async function ensureAlarm(): Promise<void> {
  try {
    const existing = await chrome.alarms.get(ALARM_NAME);
    if (!existing) {
      await chrome.alarms.create(ALARM_NAME, { periodInMinutes: 5 });
    }
  } catch {
    // Ignore alarm registration failures
  }
}

async function syncActionBadge(): Promise<void> {
  try {
    const stored = await chrome.storage.local.get([MUST_GRAB_UNSEEN_KEY, AI_HOTSPOTS_UNSEEN_KEY]);
    const mustGrabCount = Math.max(0, Number(stored[MUST_GRAB_UNSEEN_KEY] ?? 0) || 0);
    const hotspotsCount = Math.max(0, Number(stored[AI_HOTSPOTS_UNSEEN_KEY] ?? 0) || 0);
    const total = mustGrabCount + hotspotsCount;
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

async function pollMustGrab(): Promise<void> {
  try {
    const res = await fetch(POLL_URL, {
      signal: AbortSignal.timeout(10000),
      cache: 'no-store',
    });
    if (res.status === 429) {
      await setBackoffFromResponse(res);
      return;
    }
    if (!res.ok) return;
    const json = (await res.json()) as { deals?: Array<{ id?: string | number }> };
    const ids = Array.isArray(json.deals)
      ? json.deals.map((d) => String(d.id ?? '')).filter(Boolean)
      : [];
    if (ids.length === 0) return;

    const stored = await chrome.storage.local.get([SEEN_KEY]);
    const seenList = stored[SEEN_KEY] as string[] | undefined;

    if (!Array.isArray(seenList) || seenList.length === 0) {
      await chrome.storage.local.set({
        [SEEN_KEY]: ids,
        [LATEST_KEY]: ids,
        [MUST_GRAB_UNSEEN_KEY]: 0,
      });
      return;
    }

    const seenSet = new Set(seenList);
    let newCount = 0;
    for (const id of ids) {
      if (!seenSet.has(id)) newCount += 1;
    }

    await chrome.storage.local.set({
      [LATEST_KEY]: ids,
      [MUST_GRAB_UNSEEN_KEY]: newCount,
    });
  } catch {
    // Silent background poll failure; sidepanel handles UI errors per source
  }
}

async function pollAiHotspots(): Promise<void> {
  try {
    const stored = await chrome.storage.local.get([AI_HOTSPOTS_ETAG_KEY, AI_HOTSPOTS_SEEN_KEY]);
    const etag =
      typeof stored[AI_HOTSPOTS_ETAG_KEY] === 'string' ? stored[AI_HOTSPOTS_ETAG_KEY] : '';

    const res = await fetch(AI_HOTSPOTS_POLL_URL, {
      signal: AbortSignal.timeout(10000),
      cache: 'no-store',
      headers: etag ? { 'If-None-Match': etag } : undefined,
    });
    if (res.status === 304) {
      return;
    }
    if (res.status === 429) {
      await setBackoffFromResponse(res);
      return;
    }
    if (!res.ok) return;

    const json = (await res.json()) as {
      etag?: string;
      items?: Array<{ key?: string; id?: string | number }>;
    };
    const nextEtag =
      res.headers?.get?.('etag')?.trim() ||
      (typeof json.etag === 'string' ? json.etag.trim() : '') ||
      etag;
    const keys = Array.isArray(json.items)
      ? json.items.map((it) => String(it.key || it.id || '')).filter(Boolean)
      : [];

    const seenList = stored[AI_HOTSPOTS_SEEN_KEY] as string[] | undefined;
    if (!Array.isArray(seenList) || seenList.length === 0) {
      await chrome.storage.local.set({
        ...(nextEtag ? { [AI_HOTSPOTS_ETAG_KEY]: nextEtag } : {}),
        ...(keys.length > 0
          ? { [AI_HOTSPOTS_SEEN_KEY]: keys, [AI_HOTSPOTS_LATEST_KEY]: keys }
          : {}),
        [AI_HOTSPOTS_UNSEEN_KEY]: 0,
      });
      return;
    }

    const seenSet = new Set(seenList);
    let newCount = 0;
    for (const k of keys) {
      if (!seenSet.has(k)) newCount += 1;
    }

    await chrome.storage.local.set({
      ...(nextEtag ? { [AI_HOTSPOTS_ETAG_KEY]: nextEtag } : {}),
      [AI_HOTSPOTS_LATEST_KEY]: keys,
      [AI_HOTSPOTS_UNSEEN_KEY]: newCount,
    });
  } catch {
    // Silent background poll failure
  }
}

async function pollCluesHead(): Promise<void> {
  try {
    const res = await fetch(CLUES_HEAD_URL, {
      signal: AbortSignal.timeout(10000),
      cache: 'no-store',
    });
    if (res.status === 429) {
      await setBackoffFromResponse(res);
      return;
    }
    if (!res.ok) return;
    const json = (await res.json()) as {
      deals?: Array<{ id?: string | number; created_at?: string; published_at?: string | null }>;
    };
    const top = Array.isArray(json.deals) ? json.deals[0] : undefined;
    if (!top?.id) return;
    const head = `${top.id}:${top.created_at ?? top.published_at ?? ''}`;
    const stored = await chrome.storage.local.get([CLUES_HEAD_KEY]);
    if (stored[CLUES_HEAD_KEY] !== head) {
      await chrome.storage.local.set({ [CLUES_HEAD_KEY]: head });
    }
  } catch {
    // Silent background poll failure
  }
}

export async function pollUpdates(): Promise<void> {
  try {
    const stored = await chrome.storage.local.get([DEALS_BACKOFF_UNTIL_KEY, UI_PREFS_KEY]);
    if (!shouldPollDeals(stored[UI_PREFS_KEY])) {
      await chrome.action?.setBadgeText?.({ text: '' });
      return;
    }
    const until = Number(stored[DEALS_BACKOFF_UNTIL_KEY] ?? 0);
    if (Number.isFinite(until) && until > Date.now()) {
      return;
    }
  } catch {
    // Ignore storage read failure
  }
  await Promise.allSettled([pollMustGrab(), pollCluesHead(), pollAiHotspots()]);
  await syncActionBadge();
}

export function handleUiPrefsStorageChange(
  changes: Record<string, chrome.storage.StorageChange>,
  areaName: string
): void {
  if (areaName !== 'local' || !(UI_PREFS_KEY in changes)) return;
  const change = changes[UI_PREFS_KEY];
  const wasEnabled = shouldPollDeals(change.oldValue);
  const isEnabled = shouldPollDeals(change.newValue);
  if (!isEnabled) {
    void chrome.action?.setBadgeText?.({ text: '' });
    return;
  }
  if (!wasEnabled && isEnabled) {
    void pollUpdates();
  }
}

export function handleTabFreezerPrefsStorageChange(
  changes: Record<string, chrome.storage.StorageChange>,
  areaName: string
): void {
  if (areaName !== 'local' || !(TAB_FREEZER_PREFS_STORAGE_KEY in changes)) return;
  const prev = sanitizeTabFreezerPrefs(changes[TAB_FREEZER_PREFS_STORAGE_KEY].oldValue);
  const next = sanitizeTabFreezerPrefs(changes[TAB_FREEZER_PREFS_STORAGE_KEY].newValue);
  if (prev.autoFreezeMinutes !== next.autoFreezeMinutes) {
    void syncTabFreezerAlarm();
  }
}

export function handleBackgroundStorageChange(
  changes: Record<string, chrome.storage.StorageChange>,
  areaName: string
): void {
  handleUiPrefsStorageChange(changes, areaName);
  handleTabFreezerPrefsStorageChange(changes, areaName);
}

ensureSidePanel();

if (typeof chrome !== 'undefined') {
  const handlePermissionsChanged = (perms?: chrome.permissions.Permissions) => {
    if (isTabsPermissionChangeEvent(perms)) {
      void syncTabFreezerBackground();
    }
  };

  chrome.runtime?.onInstalled?.addListener(() => {
    ensureSidePanel();
    void chrome.storage?.local?.remove?.(CWS_PENDING_UPDATE_KEY);
    void ensureAlarm();
    void pollUpdates();
    void syncTabFreezerBackground();
  });

  chrome.runtime?.onStartup?.addListener(() => {
    ensureSidePanel();
    void ensureAlarm();
    void pollUpdates();
    void syncTabFreezerBackground();
  });

  chrome.runtime?.onUpdateAvailable?.addListener((details) => {
    const version = String(details?.version ?? '').trim();
    if (version) {
      void chrome.storage?.local?.set?.({ [CWS_PENDING_UPDATE_KEY]: version });
    }
  });

  chrome.alarms?.onAlarm?.addListener((alarm) => {
    if (alarm.name === ALARM_NAME) {
      // Jitter 0–5s so active clients do not hit the server on the exact same second
      const jitterMs = Math.floor(Math.random() * 5000);
      setTimeout(() => {
        void pollUpdates();
      }, jitterMs);
    } else if (alarm.name === TAB_FREEZER_ALARM_NAME) {
      void runTabFreezerSweep();
    }
  });

  chrome.storage?.onChanged?.addListener(handleBackgroundStorageChange);
  chrome.permissions?.onAdded?.addListener?.(handlePermissionsChanged);
  chrome.permissions?.onRemoved?.addListener?.(handlePermissionsChanged);
  void bootstrapTabFreezerBackground();

  chrome.runtime?.onMessage?.addListener((msg, sender, sendResponse) => {
    if (msg && msg.type === 'OPEN_SIDE_PANEL') {
      try {
        const openApi = chrome.sidePanel?.open;
        if (!openApi) {
          sendResponse({ ok: false, reason: 'sidePanel_api_unavailable' });
          return false;
        }
        const winId = sender.tab?.windowId;
        const tabId = sender.tab?.id;
        const target = typeof winId === 'number' ? { windowId: winId } : typeof tabId === 'number' ? { tabId } : null;
        if (!target) {
          sendResponse({ ok: false, reason: 'missing_tab_context' });
          return false;
        }
        openApi(target)
          .then(() => sendResponse({ ok: true }))
          .catch((err: unknown) =>
            sendResponse({ ok: false, reason: err instanceof Error ? err.message : 'user_gesture_required' }),
          );
        return true;
      } catch (err: unknown) {
        sendResponse({ ok: false, reason: err instanceof Error ? err.message : 'open_failed' });
        return false;
      }
    }
    if (msg && msg.type === 'AUTH_STATE_CHANGED') {
      (async () => {
        try {
          const authenticated = Boolean(msg.authenticated);
          if (!authenticated) {
            await chrome.storage.local.remove('laly_radar_auth_session');
          }
          chrome.runtime.sendMessage({ type: 'LALY_AUTH_SYNC_REQUEST', authenticated }).catch(() => {});
          sendResponse({ ok: true });
        } catch {
          sendResponse({ ok: false });
        }
      })();
      return true;
    }
    if (msg && msg.type === 'CLEAR_BADGE') {
      (async () => {
        try {
          const stored = await chrome.storage.local.get([
            LATEST_KEY,
            SEEN_KEY,
            AI_HOTSPOTS_LATEST_KEY,
            AI_HOTSPOTS_SEEN_KEY,
          ]);
          const latest = stored[LATEST_KEY] as string[] | undefined;
          const latestHotspots = stored[AI_HOTSPOTS_LATEST_KEY] as string[] | undefined;
          const updates: Record<string, unknown> = {
            [MUST_GRAB_UNSEEN_KEY]: 0,
            [AI_HOTSPOTS_UNSEEN_KEY]: 0,
          };
          if (Array.isArray(latest) && latest.length > 0) {
            updates[SEEN_KEY] = latest;
          }
          if (Array.isArray(latestHotspots) && latestHotspots.length > 0) {
            updates[AI_HOTSPOTS_SEEN_KEY] = latestHotspots;
          }
          await chrome.storage.local.set(updates);
          await chrome.action?.setBadgeText?.({ text: '' });
          sendResponse({ ok: true });
        } catch {
          sendResponse({ ok: false });
        }
      })();
      return true;
    }
    return false;
  });
}
