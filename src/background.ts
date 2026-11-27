/// <reference types="chrome" />

const ALARM_NAME = 'laly-radar-poll';
const POLL_URL = 'https://lalyvip.com/deal/api/deals?must_grab=1';
const CLUES_HEAD_URL = 'https://lalyvip.com/deal/api/deals?sort=newest&limit=1&offset=0';
const SEEN_KEY = 'laly_badge_seen_ids';
const LATEST_KEY = 'laly_badge_latest_ids';
const CLUES_HEAD_KEY = 'laly_deals_latest_head_id';
const CWS_PENDING_UPDATE_KEY = 'laly_cws_pending_update_v1';

function ensureSidePanel(): void {
  try {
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

async function pollMustGrab(): Promise<void> {
  try {
    const res = await fetch(POLL_URL, {
      signal: AbortSignal.timeout(10000),
      cache: 'no-store',
    });
    if (!res.ok) return;
    const json = (await res.json()) as { deals?: Array<{ id?: string | number }> };
    const ids = Array.isArray(json.deals)
      ? json.deals.map((d) => String(d.id ?? '')).filter(Boolean)
      : [];
    if (ids.length === 0) return;

    const stored = await chrome.storage.local.get([SEEN_KEY]);
    const seenList = stored[SEEN_KEY] as string[] | undefined;

    if (!Array.isArray(seenList) || seenList.length === 0) {
      await chrome.storage.local.set({ [SEEN_KEY]: ids, [LATEST_KEY]: ids });
      await chrome.action.setBadgeText({ text: '' });
      return;
    }

    const seenSet = new Set(seenList);
    let newCount = 0;
    for (const id of ids) {
      if (!seenSet.has(id)) newCount += 1;
    }

    await chrome.storage.local.set({ [LATEST_KEY]: ids });

    if (newCount > 0) {
      const text = newCount > 99 ? '+99' : `+${newCount}`;
      await chrome.action.setBadgeBackgroundColor({ color: '#285a40' });
      await chrome.action.setBadgeTextColor?.({ color: '#fffefa' });
      await chrome.action.setBadgeText({ text });
    }
  } catch {
    // Silent background poll failure; sidepanel handles UI errors per source
  }
}

async function pollCluesHead(): Promise<void> {
  try {
    const res = await fetch(CLUES_HEAD_URL, {
      signal: AbortSignal.timeout(10000),
      cache: 'no-store',
    });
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

async function pollUpdates(): Promise<void> {
  await Promise.allSettled([pollMustGrab(), pollCluesHead()]);
}

ensureSidePanel();

chrome.runtime.onInstalled.addListener(() => {
  ensureSidePanel();
  void chrome.storage.local.remove(CWS_PENDING_UPDATE_KEY);
  void ensureAlarm();
  void pollUpdates();
});

chrome.runtime.onStartup.addListener(() => {
  ensureSidePanel();
  void ensureAlarm();
  void pollUpdates();
});

chrome.runtime.onUpdateAvailable?.addListener((details) => {
  const version = String(details?.version ?? '').trim();
  if (version) {
    void chrome.storage.local.set({ [CWS_PENDING_UPDATE_KEY]: version });
  }
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === ALARM_NAME) {
    void pollUpdates();
  }
});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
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
        const stored = await chrome.storage.local.get([LATEST_KEY, SEEN_KEY]);
        const latest = stored[LATEST_KEY] as string[] | undefined;
        if (Array.isArray(latest) && latest.length > 0) {
          await chrome.storage.local.set({ [SEEN_KEY]: latest });
        }
        await chrome.action.setBadgeText({ text: '' });
        sendResponse({ ok: true });
      } catch {
        sendResponse({ ok: false });
      }
    })();
    return true;
  }
  return false;
});
