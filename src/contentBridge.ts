/// <reference types="chrome" />

(function () {
  // MV3 content script must stay self-contained (zero runtime imports).
  const ALLOWED_ORIGIN_RE = /^https:\/\/([a-z0-9-]+\.)*lalyvip\.com$/i;
  const EXT_MESSAGE_SOURCE = 'laly-radar-extension';
  const AUTH_SESSION_KEY = 'laly_radar_auth_session';
  const USER_PREFS_KEY = 'laly_radar_user_prefs_v1';
  const UI_PREFS_KEY = 'laly_radar_ui_prefs';
  const NAV_FAV_IDS_KEY = 'laly_radar_nav_site_ids';
  const FAVORITES_KEY = 'laly_radar_favorites_v1';
  const ECHO_SUPPRESS_MS = 3000;

  const version = chrome.runtime?.getManifest?.().version || '1.2.0';
  try {
    document.documentElement.dataset.lalyRadarExt = version;
    document.documentElement.dataset.lalyRadarExtProtocol = '2';
  } catch {
    // Ignore DOM dataset restrictions
  }

  let suppressAuthEchoUntil = 0;
  let suppressAuthExpectedLoggedIn: boolean | null = null;
  const suppressPrefsUntilByDomain = new Map<string, number>();

  function markPrefsSuppressed(rawDomain: string): void {
    const until = Date.now() + ECHO_SUPPRESS_MS;
    if (rawDomain === 'extension' || rawDomain === 'notifications') {
      suppressPrefsUntilByDomain.set(rawDomain, until);
      return;
    }
    suppressPrefsUntilByDomain.set('extension', until);
    suppressPrefsUntilByDomain.set('notifications', until);
  }

  function isPrefsSuppressed(domain: 'extension' | 'notifications'): boolean {
    return (suppressPrefsUntilByDomain.get(domain) ?? 0) > Date.now();
  }

  function extractExtensionSection(val: unknown): Record<string, unknown> | undefined {
    if (!val || typeof val !== 'object' || Array.isArray(val)) return undefined;
    const obj = val as Record<string, unknown>;
    if (obj.extension && typeof obj.extension === 'object' && !Array.isArray(obj.extension)) {
      return obj.extension as Record<string, unknown>;
    }
    const picked: Record<string, unknown> = {};
    let hasAny = false;
    for (const key of ['searchDepthFull', 'channels', 'bookmarkSync', 'pet'] as const) {
      if (obj[key] !== undefined) {
        picked[key] = obj[key];
        hasAny = true;
      }
    }
    return hasAny ? picked : undefined;
  }

  function extractNotificationsSection(val: unknown): unknown {
    if (!val || typeof val !== 'object' || Array.isArray(val)) return undefined;
    return (val as Record<string, unknown>).notifications;
  }

  function stableEqual(a: unknown, b: unknown): boolean {
    if (a === b) return true;
    try {
      return JSON.stringify(a) === JSON.stringify(b);
    } catch {
      return false;
    }
  }

  function forwardBridgeRequest(
    bgType: string,
    payload: Record<string, unknown>,
    reqId: unknown,
    targetOrigin: string,
    unwrapData?: (res: Record<string, unknown>) => unknown
  ): void {
    const reqIdStr = typeof reqId === 'string' ? reqId : '';
    const postResult = (ok: boolean, data?: unknown, error?: string) => {
      if (!reqIdStr) return;
      window.postMessage(
        {
          type: 'LALY_BRIDGE_RESPONSE',
          reqId: reqIdStr,
          ok,
          ...(data !== undefined ? { data } : {}),
          ...(error ? { error } : {}),
        },
        targetOrigin
      );
    };
    if (!chrome.runtime?.sendMessage) {
      postResult(false, undefined, 'runtime_unavailable');
      return;
    }
    try {
      chrome.runtime.sendMessage({ type: bgType, ...payload }, (res?: Record<string, unknown>) => {
        const lastErr = chrome.runtime?.lastError?.message;
        if (lastErr) {
          postResult(false, undefined, lastErr);
          return;
        }
        const raw = res ?? {};
        const ok = Boolean(raw.ok);
        const err = !ok ? String(raw.reason ?? raw.error ?? 'runtime_error') : undefined;
        const data = ok ? (unwrapData ? unwrapData(raw) : raw) : undefined;
        postResult(ok, data, err);
      });
    } catch {
      postResult(false, undefined, 'runtime_error');
    }
  }

  function unwrapSnapshotBridgeResponse(res: Record<string, unknown>): Record<string, unknown> {
    const payload = Array.isArray(res.folders)
      ? res
      : res.data &&
          typeof res.data === 'object' &&
          Array.isArray((res.data as Record<string, unknown>).folders)
        ? (res.data as Record<string, unknown>)
        : res;
    const rawFolders = Array.isArray(payload.folders) ? payload.folders : [];
    const folders = rawFolders
      .filter((folder): folder is Record<string, unknown> =>
        Boolean(folder && typeof folder === 'object')
      )
      .map((folder) => {
        const rawItems = Array.isArray(folder.items) ? folder.items : [];
        const items = rawItems
          .filter((item): item is Record<string, unknown> =>
            Boolean(item && typeof item === 'object')
          )
          .map((item) => {
            const mapped: Record<string, unknown> = {
              id: String(item.id ?? ''),
              title: String(item.title ?? ''),
              url: String(item.url ?? ''),
            };
            if (typeof item.addedAt === 'string' && item.addedAt) {
              mapped.addedAt = item.addedAt;
            }
            return mapped;
          });
        return {
          id: String(folder.id ?? ''),
          title: String(folder.title ?? ''),
          kind: folder.kind === 'stash_group' ? 'stash_group' : 'bookmark_folder',
          count: typeof folder.count === 'number' ? folder.count : items.length,
          items,
        };
      });
    const totalCount =
      typeof payload.totalCount === 'number'
        ? payload.totalCount
        : folders.reduce((sum, f) => sum + f.items.length, 0);
    const filteredCount = typeof payload.filteredCount === 'number' ? payload.filteredCount : 0;
    return {
      version: 2,
      totalCount,
      filteredCount,
      folders,
    };
  }

  window.addEventListener('message', (ev) => {
    if (ev.source !== window || !ev.data || typeof ev.data !== 'object') return;
    const targetOrigin = window.location.origin;
    if (!ALLOWED_ORIGIN_RE.test(targetOrigin)) return;
    if (ev.origin !== targetOrigin) return;

    const msg = ev.data as Record<string, unknown>;
    if (msg.source === EXT_MESSAGE_SOURCE) return;
    const msgType = typeof msg.type === 'string' ? msg.type : '';

    if (msgType === 'LALY_AUTH_CHANGED') {
      const authenticated =
        msg.loggedIn !== undefined ? Boolean(msg.loggedIn) : Boolean(msg.authenticated);
      suppressAuthEchoUntil = Date.now() + ECHO_SUPPRESS_MS;
      suppressAuthExpectedLoggedIn = authenticated;
      if (chrome.runtime?.sendMessage) {
        try {
          chrome.runtime.sendMessage(
            { type: 'AUTH_STATE_CHANGED', authenticated },
            () => {
              void chrome.runtime?.lastError;
            }
          );
        } catch {
          // Ignore extension context errors
        }
      }
      return;
    }

    if (msgType === 'LALY_PREFS_UPDATED') {
      const rawDomain = typeof msg.domain === 'string' ? msg.domain.trim() : '';
      markPrefsSuppressed(rawDomain);
      if (chrome.runtime?.sendMessage) {
        try {
          chrome.runtime.sendMessage(
            {
              type: 'EXT_PREFS_UPDATED_FROM_WEB',
              domain: rawDomain || undefined,
              updatedAt: typeof msg.updatedAt === 'string' ? msg.updatedAt : undefined,
            },
            () => {
              void chrome.runtime?.lastError;
            }
          );
        } catch {
          // Ignore runtime errors
        }
      }
      return;
    }

    if (msgType === 'LALY_OPEN_SIDE_PANEL') {
      const tabVal =
        typeof msg.tab === 'string'
          ? msg.tab
          : typeof msg.targetTab === 'string'
            ? msg.targetTab
            : '';
      const sectionVal =
        typeof msg.section === 'string' && msg.section
          ? msg.section
          : typeof msg.targetSection === 'string'
            ? msg.targetSection
            : '';
      const payload = {
        source: typeof msg.source === 'string' ? msg.source : 'web_bridge',
        targetTab: tabVal,
        targetSection: sectionVal,
        focusItemId: typeof msg.focusItemId === 'string' ? msg.focusItemId : '',
      };
      if (typeof msg.reqId === 'string' && msg.reqId) {
        forwardBridgeRequest('OPEN_SIDE_PANEL', payload, msg.reqId, targetOrigin);
      } else {
        chrome.runtime?.sendMessage?.({ type: 'OPEN_SIDE_PANEL', ...payload }, () => {
          void chrome.runtime?.lastError;
        });
      }
      return;
    }

    if (msgType === 'LALY_BRIDGE_REQUEST') {
      const action = typeof msg.action === 'string' ? msg.action.trim() : '';
      const p = (msg.payload && typeof msg.payload === 'object' ? msg.payload : msg) as Record<
        string,
        unknown
      >;
      if (action === 'GET_PERMISSIONS') {
        forwardBridgeRequest(
          'EXT_GET_PERMISSIONS',
          {},
          msg.reqId,
          targetOrigin,
          (res) => res.permissions
        );
      } else if (action === 'GET_TAB_STASH') {
        forwardBridgeRequest(
          'EXT_READ_LOCAL_BOOKMARKS',
          {
            includeBookmarks: false,
            includeTabStash: true,
            applyPrivacySanitizer: true,
          },
          msg.reqId,
          targetOrigin,
          unwrapSnapshotBridgeResponse
        );
      } else if (action === 'GET_BOOKMARKS_TREE') {
        forwardBridgeRequest(
          'EXT_READ_LOCAL_BOOKMARKS',
          {
            includeBookmarks: true,
            includeTabStash: false,
            applyPrivacySanitizer: true,
          },
          msg.reqId,
          targetOrigin,
          unwrapSnapshotBridgeResponse
        );
      } else if (action === 'GET_STATUS') {
        forwardBridgeRequest('EXT_GET_STATUS', {}, msg.reqId, targetOrigin);
      } else if (action === 'ENABLE_CHANNEL') {
        const channelIds = Array.isArray(p.channelIds)
          ? p.channelIds.map((x) => String(x)).filter(Boolean)
          : [];
        forwardBridgeRequest(
          'EXT_ENABLE_CHANNEL',
          { channelIds, activateFirst: Boolean(p.activateFirst) },
          msg.reqId,
          targetOrigin
        );
      } else if (action === 'SYNC_USER_CHANNELS') {
        const enabledIds = Array.isArray(p.enabledIds)
          ? p.enabledIds.map((x) => String(x).trim()).filter(Boolean)
          : [];
        const dynamicEnabledIds = Array.isArray(p.dynamicEnabledIds)
          ? p.dynamicEnabledIds.map((x) => String(x).trim()).filter(Boolean)
          : [];
        forwardBridgeRequest(
          'EXT_SYNC_USER_CHANNELS',
          { enabledIds, dynamicEnabledIds },
          msg.reqId,
          targetOrigin
        );
      } else if (action === 'SYNC_NOW') {
        forwardBridgeRequest(
          'EXT_SYNC_NOW',
          { scope: typeof p.scope === 'string' ? p.scope : 'bookmarks_and_stash' },
          msg.reqId,
          targetOrigin
        );
      } else {
        window.postMessage(
          {
            type: 'LALY_BRIDGE_RESPONSE',
            reqId: typeof msg.reqId === 'string' ? msg.reqId : '',
            ok: false,
            error: `unsupported_action:${action}`,
          },
          targetOrigin
        );
      }
    }
  });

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

      if (AUTH_SESSION_KEY in changes) {
        const change = changes[AUTH_SESSION_KEY];
        const nextSession = change?.newValue as { access_token?: unknown } | undefined;
        const prevSession = change?.oldValue as { access_token?: unknown } | undefined;
        const nextLoggedIn = Boolean(nextSession?.access_token);
        const hasOldValue = Boolean(change && 'oldValue' in change && change.oldValue !== undefined);
        const prevLoggedIn = Boolean(prevSession?.access_token);

        if (!hasOldValue || prevLoggedIn !== nextLoggedIn) {
          const suppressed =
            Date.now() < suppressAuthEchoUntil &&
            (suppressAuthExpectedLoggedIn === null ||
              suppressAuthExpectedLoggedIn === nextLoggedIn);
          if (!suppressed) {
            const targetOrigin = window.location.origin;
            if (ALLOWED_ORIGIN_RE.test(targetOrigin)) {
              try {
                window.postMessage(
                  {
                    source: EXT_MESSAGE_SOURCE,
                    type: 'LALY_AUTH_CHANGED',
                    loggedIn: nextLoggedIn,
                  },
                  targetOrigin
                );
              } catch {
                // Ignore window postMessage errors
              }
            }
          }
        }
      }

      if (USER_PREFS_KEY in changes || UI_PREFS_KEY in changes) {
        const targetOrigin = window.location.origin;
        if (ALLOWED_ORIGIN_RE.test(targetOrigin)) {
          const domainsToEmit: Array<'extension' | 'notifications'> = [];
          let updatedAt = new Date().toISOString();

          if (USER_PREFS_KEY in changes) {
            const change = changes[USER_PREFS_KEY];
            const oldVal = change?.oldValue;
            const newVal = change?.newValue as Record<string, unknown> | undefined;
            if (newVal && typeof newVal.updatedAt === 'string' && newVal.updatedAt) {
              updatedAt = newVal.updatedAt;
            }
            if (
              !stableEqual(
                extractNotificationsSection(oldVal),
                extractNotificationsSection(newVal)
              )
            ) {
              domainsToEmit.push('notifications');
            }
            if (!stableEqual(extractExtensionSection(oldVal), extractExtensionSection(newVal))) {
              domainsToEmit.push('extension');
            }
          }

          if (UI_PREFS_KEY in changes) {
            const uiChange = changes[UI_PREFS_KEY];
            const uiNew = uiChange?.newValue as Record<string, unknown> | undefined;
            if (
              !(USER_PREFS_KEY in changes) &&
              uiNew &&
              typeof uiNew.updatedAt === 'string' &&
              uiNew.updatedAt
            ) {
              updatedAt = uiNew.updatedAt;
            }
            if (!domainsToEmit.includes('extension')) {
              domainsToEmit.push('extension');
            }
          }

          for (const domain of domainsToEmit) {
            if (isPrefsSuppressed(domain)) continue;
            try {
              window.postMessage(
                {
                  source: EXT_MESSAGE_SOURCE,
                  type: 'LALY_PREFS_UPDATED',
                  domain,
                  updatedAt,
                },
                targetOrigin
              );
            } catch {
              // Ignore window postMessage errors
            }
          }
        }
      }
    });
  }
})();
