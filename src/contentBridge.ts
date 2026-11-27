/// <reference types="chrome" />

(function () {
  const version = chrome.runtime?.getManifest?.().version || '0.1.0';
  try {
    document.documentElement.dataset.lalyRadarExt = version;
  } catch {
    // Ignore DOM dataset restrictions
  }

  window.addEventListener('message', (ev) => {
    if (ev.source !== window || !ev.data || typeof ev.data !== 'object') return;
    const msg = ev.data as { type?: string; source?: string; authenticated?: boolean };
    const targetOrigin = window.location.origin;

    if (msg.type === 'LALY_EXT_PING') {
      window.postMessage({ type: 'LALY_EXT_PONG', version }, targetOrigin);
      return;
    }

    if (msg.type === 'LALY_EXT_AUTH_CHANGED') {
      if (chrome.runtime?.sendMessage) {
        try {
          chrome.runtime.sendMessage(
            { type: 'AUTH_STATE_CHANGED', authenticated: Boolean(msg.authenticated) },
            () => {
              void chrome.runtime?.lastError;
            },
          );
        } catch {
          // Ignore extension context errors
        }
      }
      return;
    }

    if (msg.type === 'LALY_EXT_OPEN_PANEL') {
      if (!chrome.runtime?.sendMessage) {
        window.postMessage({ type: 'LALY_EXT_OPEN_RESULT', ok: false, reason: 'runtime_unavailable' }, targetOrigin);
        return;
      }
      chrome.runtime.sendMessage(
        { type: 'OPEN_SIDE_PANEL', source: typeof msg.source === 'string' ? msg.source : '' },
        (res?: { ok?: boolean; reason?: string }) => {
          const lastErr = chrome.runtime.lastError?.message;
          if (lastErr) {
            window.postMessage({ type: 'LALY_EXT_OPEN_RESULT', ok: false, reason: lastErr }, targetOrigin);
            return;
          }
          window.postMessage(
            { type: 'LALY_EXT_OPEN_RESULT', ok: Boolean(res?.ok), reason: res?.reason || '' },
            targetOrigin,
          );
        },
      );
    }
  });

  const NAV_FAV_IDS_KEY = 'laly_radar_nav_site_ids';
  const FAVORITES_KEY = 'laly_radar_favorites_v1';
  const isNavSite =
    location.pathname.startsWith('/fuli') ||
    location.pathname.startsWith('/go') ||
    location.hostname === 'nav.lalyvip.com';

  let lastNavFavJson = '';

  function readWebNavFavIds(): string[] {
    try {
      const raw = localStorage.getItem('laly_go_favs');
      if (!raw) return [];
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      if (!parsed || typeof parsed !== 'object') return [];
      return Object.keys(parsed)
        .filter((k) => Boolean(parsed[k]))
        .sort();
    } catch {
      return [];
    }
  }

  function pushWebFavsToExtension(): void {
    if (!isNavSite || !chrome.storage?.local) return;
    const ids = readWebNavFavIds();
    const json = JSON.stringify(ids);
    if (json === lastNavFavJson) return;
    lastNavFavJson = json;
    try {
      chrome.storage.local.set({ [NAV_FAV_IDS_KEY]: ids });
    } catch {
      // Ignore quota or runtime teardown
    }
  }

  if (isNavSite) {
    pushWebFavsToExtension();
    window.addEventListener('storage', (ev) => {
      if (ev.key === 'laly_go_favs') pushWebFavsToExtension();
    });
    document.addEventListener(
      'click',
      (ev) => {
        const target = ev.target as Element | null;
        if (target?.closest?.('.fav-btn')) {
          setTimeout(pushWebFavsToExtension, 40);
        }
      },
      true
    );
  }

  if (chrome.storage?.onChanged) {
    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (areaName !== 'local') return;

      if (isNavSite && NAV_FAV_IDS_KEY in changes) {
        const nextIds = Array.isArray(changes[NAV_FAV_IDS_KEY]?.newValue)
          ? (changes[NAV_FAV_IDS_KEY].newValue as string[]).map(String).filter(Boolean).sort()
          : [];
        const json = JSON.stringify(nextIds);
        if (json !== lastNavFavJson) {
          lastNavFavJson = json;
          const obj: Record<string, number> = {};
          for (const id of nextIds) obj[id] = 1;
          try {
            localStorage.setItem('laly_go_favs', JSON.stringify(obj));
          } catch {
            // Ignore localStorage restrictions
          }
        }
      }

      if (FAVORITES_KEY in changes && typeof BroadcastChannel !== 'undefined') {
        try {
          const bc = new BroadcastChannel('laly_account_sync');
          bc.postMessage({ type: 'favorites_changed' });
          bc.close();
        } catch {
          // Ignore BroadcastChannel errors
        }
      }
    });
  }
})();
