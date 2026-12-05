import {
  DEFAULT_ENABLED_TABS,
  isValidMainTabId,
  normalizeEnabledTabs,
} from '../lib/tabRegistry';
import {
  PENDING_PANEL_INTENT_KEY,
  checkAllOptionalPermissions,
  loadUserPreferences,
  saveUserPreferences,
  syncPreferencesFromCloud,
  type PanelTargetSection,
} from '../lib/preferences';
import {
  LAST_SNAPSHOT_SYNC_KEY,
  collectLocalBrowserSnapshot,
  formatBridgeSnapshotResponse,
  getOrCreateDeviceId,
  uploadBrowserSnapshot,
} from '../lib/browserSnapshot';
import {
  CHANNELS_MANIFEST_LKG_KEY,
  DYNAMIC_ENABLED_IDS_KEY,
  getCompatibleDynamicChannels,
  isDynamicChannelId,
  loadCachedChannelsManifest,
  loadEnabledDynamicChannelIds,
} from '../lib/channelMarket';
import {
  NOTIF_UNREAD_COUNT_KEY,
  clearReadNotifications,
  computeUnifiedBadgeCount,
  loadLocalNotifications,
  markNotificationsRead,
} from '../lib/notifications';
import { syncSessionFromWeb } from '../lib/auth';
import {
  AI_HOTSPOTS_LATEST_KEY,
  AI_HOTSPOTS_SEEN_KEY,
  AI_HOTSPOTS_UNSEEN_KEY,
  AUTH_SESSION_KEY,
  LATEST_KEY,
  MUST_GRAB_UNSEEN_KEY,
  SEEN_KEY,
  UI_PREFS_KEY,
  VALID_TARGET_SECTIONS,
} from './constants';
import {
  readStoredAccessToken,
  refreshChannelsManifestAndAlarms,
  syncActionBadge,
} from './pulsePoller';
import { handleTranslateRuntimeMessage } from '../features/translate/backgroundTranslate';

export async function handleNotificationClicked(notificationId: string): Promise<void> {
  try {
    const rawId =
      typeof notificationId === 'string' && notificationId.startsWith('laly-notif:')
        ? notificationId.slice('laly-notif:'.length)
        : '';
    if (rawId) {
      const allNotifs = await loadLocalNotifications();
      const matched = allNotifs.find((n) => n.id === rawId);
      if (matched?.targetTab) {
        await chrome.storage?.local?.set?.({
          [PENDING_PANEL_INTENT_KEY]: {
            source: 'os_notification',
            targetTab: matched.targetTab,
            ts: Date.now(),
          },
        });
      }
    }
    const prefs = await loadUserPreferences();
    if (prefs.notifications.channels.extension.clickTarget === 'portal') {
      await chrome.tabs?.create?.({ url: 'https://lalyvip.com/' });
      return;
    }
    const [activeTab] =
      (await chrome.tabs?.query?.({
        active: true,
        lastFocusedWindow: true,
      })) ?? [];
    if (activeTab?.windowId && chrome.sidePanel?.open) {
      await chrome.sidePanel.open({ windowId: activeTab.windowId });
    } else {
      await chrome.tabs?.create?.({ url: 'https://lalyvip.com/' });
    }
  } catch {
    // Ignore click open fallback error
  }
}

export interface BackgroundRuntimeDeps {
  pollUpdates: () => Promise<void>;
  syncDynamicAlarms: (
    manifest: Awaited<ReturnType<typeof loadCachedChannelsManifest>>
  ) => Promise<void>;
}

function handleOpenSidePanel(
  msg: Record<string, unknown>,
  sender: chrome.runtime.MessageSender,
  sendResponse: (res?: unknown) => void
): boolean {
  try {
    const openApi = chrome.sidePanel?.open;
    if (!openApi) {
      sendResponse({ ok: false, reason: 'sidePanel_api_unavailable' });
      return false;
    }
    const winId = sender.tab?.windowId;
    const tabId = sender.tab?.id;
    const target =
      typeof winId === 'number'
        ? { windowId: winId }
        : typeof tabId === 'number'
          ? { tabId }
          : null;
    if (!target) {
      sendResponse({ ok: false, reason: 'missing_tab_context' });
      return false;
    }
    const targetSection =
      typeof msg.targetSection === 'string' &&
      VALID_TARGET_SECTIONS.has(msg.targetSection as PanelTargetSection)
        ? (msg.targetSection as PanelTargetSection)
        : undefined;
    const targetTab =
      typeof msg.targetTab === 'string' && msg.targetTab.trim() ? msg.targetTab.trim() : undefined;
    const focusItemId =
      typeof msg.focusItemId === 'string' && msg.focusItemId.trim()
        ? msg.focusItemId.trim()
        : undefined;
    if (targetSection || targetTab || focusItemId || msg.source) {
      void chrome.storage?.local?.set?.({
        [PENDING_PANEL_INTENT_KEY]: {
          source: typeof msg.source === 'string' ? msg.source : undefined,
          targetTab,
          targetSection,
          focusItemId,
          ts: Date.now(),
        },
      });
    }
    openApi(target)
      .then(() => sendResponse({ ok: true }))
      .catch((err: unknown) =>
        sendResponse({
          ok: false,
          reason: err instanceof Error ? err.message : 'user_gesture_required',
        })
      );
    return true;
  } catch (err: unknown) {
    sendResponse({ ok: false, reason: err instanceof Error ? err.message : 'open_failed' });
    return false;
  }
}

async function getStatusResponse(): Promise<Record<string, unknown>> {
  const extVersion = chrome.runtime?.getManifest?.().version || '1.2.0';
  const [permissions, prefs, deviceId, accessToken, stored, dynIds] = await Promise.all([
    checkAllOptionalPermissions(),
    loadUserPreferences(),
    getOrCreateDeviceId(),
    readStoredAccessToken(),
    chrome.storage.local.get([
      UI_PREFS_KEY,
      LAST_SNAPSHOT_SYNC_KEY,
      NOTIF_UNREAD_COUNT_KEY,
      MUST_GRAB_UNSEEN_KEY,
      AI_HOTSPOTS_UNSEEN_KEY,
      'laly_pet_mover_prefs_v1',
    ]),
    loadEnabledDynamicChannelIds(),
  ]);
  const ui = (stored[UI_PREFS_KEY] && typeof stored[UI_PREFS_KEY] === 'object'
    ? stored[UI_PREFS_KEY]
    : {}) as { enabledTabs?: unknown[] };
  const currentBuiltins = Array.isArray(ui.enabledTabs)
    ? normalizeEnabledTabs(ui.enabledTabs, DEFAULT_ENABLED_TABS)
    : [...DEFAULT_ENABLED_TABS];
  const petObj = (stored.laly_pet_mover_prefs_v1 &&
  typeof stored.laly_pet_mover_prefs_v1 === 'object'
    ? stored.laly_pet_mover_prefs_v1
    : {}) as { enabled?: boolean };
  const unreadBadgeCount = computeUnifiedBadgeCount(
    prefs.notifications.channels.extension.badgeMode,
    Number(stored[NOTIF_UNREAD_COUNT_KEY] ?? 0) || 0,
    Number(stored[MUST_GRAB_UNSEEN_KEY] ?? 0) || 0,
    Number(stored[AI_HOTSPOTS_UNSEEN_KEY] ?? 0) || 0
  );
  return {
    ok: true,
    version: extVersion,
    minProtocolVersion: '1.1.0',
    authenticated: Boolean(accessToken),
    deviceId,
    permissions,
    bookmarkCloudSyncEnabled: prefs.bookmarkSync.cloudSyncEnabled,
    lastBookmarkSyncAt:
      typeof stored[LAST_SNAPSHOT_SYNC_KEY] === 'string' && stored[LAST_SNAPSHOT_SYNC_KEY]
        ? stored[LAST_SNAPSHOT_SYNC_KEY]
        : null,
    enabledChannelCount: currentBuiltins.length + dynIds.length,
    selectedChannels: {
      enabledIds: currentBuiltins,
      dynamicEnabledIds: dynIds,
      hasCustomizedOrder: prefs.channels.hasCustomizedOrder,
      updatedAt: prefs.channels.updatedAt,
    },
    unreadBadgeCount,
    petEnabled: Boolean(petObj.enabled),
  };
}

export function createRuntimeMessageHandler(deps: BackgroundRuntimeDeps) {
  return (
    msg: Record<string, unknown>,
    sender: chrome.runtime.MessageSender,
    sendResponse: (res?: unknown) => void
  ): boolean => {
    if (!msg) return false;
    if (handleTranslateRuntimeMessage(msg, sender, sendResponse)) {
      return true;
    }
    if (msg.type === 'OPEN_SIDE_PANEL') {
      return handleOpenSidePanel(msg, sender, sendResponse);
    }
    if (msg.type === 'EXT_GET_STATUS') {
      getStatusResponse()
        .then((res) => sendResponse(res))
        .catch(() => sendResponse({ ok: false, reason: 'status_error' }));
      return true;
    }
    if (msg.type === 'EXT_ENABLE_CHANNEL') {
      (async () => {
        try {
          const extVersion = chrome.runtime?.getManifest?.().version || '1.2.0';
          const rawIds = Array.isArray(msg.channelIds)
            ? msg.channelIds.map((x: unknown) => String(x).trim()).filter(Boolean)
            : [];
          const manifest = await loadCachedChannelsManifest();
          const validDynamicIds = new Set(
            getCompatibleDynamicChannels(manifest, extVersion).map((d) => d.id)
          );
          const stored = await chrome.storage.local.get([UI_PREFS_KEY]);
          const ui = (stored[UI_PREFS_KEY] && typeof stored[UI_PREFS_KEY] === 'object'
            ? { ...(stored[UI_PREFS_KEY] as Record<string, unknown>) }
            : {}) as Record<string, unknown>;
          const currentBuiltins = Array.isArray(ui.enabledTabs)
            ? ui.enabledTabs.map((x) => String(x))
            : ['deals', 'bookmarks', 'tab-stash', 'tab-freezer', 'notes', 'saved'];
          const currentDyn = await loadEnabledDynamicChannelIds();
          const enabledIds: string[] = [];

          for (const id of rawIds) {
            if (isValidMainTabId(id)) {
              if (!currentBuiltins.includes(id)) currentBuiltins.push(id);
              enabledIds.push(id);
            } else if (isDynamicChannelId(id) && validDynamicIds.has(id)) {
              if (!currentDyn.includes(id)) currentDyn.push(id);
              enabledIds.push(id);
            }
          }

          ui.enabledTabs = currentBuiltins;
          if (msg.activateFirst && enabledIds[0]) {
            ui.activeTab = enabledIds[0];
          }
          await chrome.storage.local.set({
            [UI_PREFS_KEY]: ui,
            [DYNAMIC_ENABLED_IDS_KEY]: currentDyn,
          });
          await saveUserPreferences({
            channels: {
              hasCustomizedOrder: true,
              enabledIds: currentBuiltins,
              dynamicEnabledIds: currentDyn,
              updatedAt: new Date().toISOString(),
            },
          });
          sendResponse({ ok: enabledIds.length > 0, enabledIds });
        } catch {
          sendResponse({ ok: false, enabledIds: [], reason: 'enable_failed' });
        }
      })();
      return true;
    }
    if (msg.type === 'EXT_SYNC_USER_CHANNELS') {
      (async () => {
        try {
          const extVersion = chrome.runtime?.getManifest?.().version || '1.2.0';
          const rawBuiltins = Array.isArray(msg.enabledIds)
            ? msg.enabledIds
                .map((x: unknown) => String(x).trim())
                .filter((id: string) => isValidMainTabId(id))
            : [];
          const nextBuiltins =
            rawBuiltins.length > 0
              ? normalizeEnabledTabs(rawBuiltins, DEFAULT_ENABLED_TABS)
              : [...DEFAULT_ENABLED_TABS];
          const manifest = await loadCachedChannelsManifest();
          const validDyn = new Set(
            getCompatibleDynamicChannels(manifest, extVersion).map((d) => d.id)
          );
          const rawDyn = Array.isArray(msg.dynamicEnabledIds)
            ? msg.dynamicEnabledIds
                .map((x: unknown) => String(x).trim())
                .filter((id: string) => isDynamicChannelId(id) && validDyn.has(id))
            : [];
          const stored = await chrome.storage.local.get([UI_PREFS_KEY]);
          const ui = (stored[UI_PREFS_KEY] && typeof stored[UI_PREFS_KEY] === 'object'
            ? { ...(stored[UI_PREFS_KEY] as Record<string, unknown>) }
            : {}) as Record<string, unknown>;
          ui.enabledTabs = nextBuiltins;
          await chrome.storage.local.set({
            [UI_PREFS_KEY]: ui,
            [DYNAMIC_ENABLED_IDS_KEY]: rawDyn,
          });
          await saveUserPreferences({
            channels: {
              hasCustomizedOrder: true,
              enabledIds: nextBuiltins,
              dynamicEnabledIds: rawDyn,
              updatedAt: new Date().toISOString(),
            },
          });
          sendResponse({
            ok: true,
            enabledIds: nextBuiltins,
            dynamicEnabledIds: rawDyn,
          });
        } catch {
          sendResponse({ ok: false, reason: 'sync_channels_failed' });
        }
      })();
      return true;
    }
    if (msg.type === 'EXT_READ_LOCAL_BOOKMARKS') {
      (async () => {
        try {
          const permissions = await checkAllOptionalPermissions();
          const includeBookmarks = msg.includeBookmarks !== false;
          const includeTabStash = msg.includeTabStash !== false;
          if (includeBookmarks && !permissions.bookmarks && !includeTabStash) {
            sendResponse({
              ok: false,
              reason: 'missing_bookmarks_perm',
              version: 2,
              totalCount: 0,
              filteredCount: 0,
              folders: [],
            });
            return;
          }
          const prefs = await loadUserPreferences();
          const snapshot = await collectLocalBrowserSnapshot({
            includeBookmarks: includeBookmarks && permissions.bookmarks,
            includeTabStash,
            overflowPolicy: prefs.bookmarkSync.overflowPolicy,
            skipPrivateNetworks:
              msg.applyPrivacySanitizer !== false
                ? prefs.bookmarkSync.privacyFilter.skipPrivateNetworks
                : false,
            stripSensitiveQuery:
              msg.applyPrivacySanitizer !== false
                ? prefs.bookmarkSync.privacyFilter.stripSensitiveQuery
                : false,
          });
          sendResponse({
            ok: true,
            ...formatBridgeSnapshotResponse(snapshot),
          });
        } catch {
          sendResponse({
            ok: false,
            reason: 'runtime_error',
            version: 2,
            totalCount: 0,
            filteredCount: 0,
            folders: [],
          });
        }
      })();
      return true;
    }
    if (msg.type === 'EXT_SYNC_NOW') {
      (async () => {
        try {
          const extVersion = chrome.runtime?.getManifest?.().version || '1.2.0';
          const accessToken = await readStoredAccessToken();
          if (msg.scope === 'preferences' || msg.scope === 'all') {
            await syncPreferencesFromCloud(accessToken);
          }
          if (msg.scope === 'preferences') {
            sendResponse({ ok: Boolean(accessToken), syncedAt: new Date().toISOString() });
            return;
          }
          const prefs = await loadUserPreferences();
          const outcome = await uploadBrowserSnapshot(accessToken, prefs, extVersion);
          sendResponse(outcome);
        } catch {
          sendResponse({ ok: false, reason: 'network_error' });
        }
      })();
      return true;
    }
    if (msg.type === 'EXT_NOTIF_READ_SYNC') {
      (async () => {
        try {
          const accessToken = await readStoredAccessToken();
          if (msg.action === 'clear_read') {
            await clearReadNotifications(accessToken);
          } else if (msg.action === 'mark_read' && Array.isArray(msg.notifIds)) {
            await markNotificationsRead(msg.notifIds.map(String), accessToken);
          } else {
            await markNotificationsRead('all', accessToken);
          }
          await syncActionBadge();
          sendResponse({ ok: true });
        } catch {
          sendResponse({ ok: false });
        }
      })();
      return true;
    }
    if (msg.type === 'EXT_REFRESH_CHANNELS') {
      (async () => {
        try {
          const res = await refreshChannelsManifestAndAlarms(deps.syncDynamicAlarms, true);
          sendResponse({ ok: Boolean(res.manifest), ...res, lkgKey: CHANNELS_MANIFEST_LKG_KEY });
        } catch {
          sendResponse({ ok: false });
        }
      })();
      return true;
    }
    if (msg.type === 'AUTH_STATE_CHANGED') {
      (async () => {
        try {
          const authenticated = Boolean(msg.authenticated);
          if (!authenticated) {
            await chrome.storage.local.remove(AUTH_SESSION_KEY);
          } else {
            const existingToken = await readStoredAccessToken();
            if (!existingToken) {
              const synced = await syncSessionFromWeb();
              if (synced?.access_token) {
                await syncPreferencesFromCloud(synced.access_token).catch(() => {});
                await deps.pollUpdates().catch(() => {});
              }
            }
          }
          Promise.resolve(
            chrome.runtime.sendMessage({ type: 'LALY_AUTH_SYNC_REQUEST', authenticated })
          ).catch(() => {});
          sendResponse({ ok: true });
        } catch {
          sendResponse({ ok: false });
        }
      })();
      return true;
    }
    if (msg.type === 'EXT_GET_PERMISSIONS') {
      checkAllOptionalPermissions()
        .then((permissions) => sendResponse({ ok: true, permissions }))
        .catch(() => sendResponse({ ok: false, reason: 'permissions_check_failed' }));
      return true;
    }
    if (msg.type === 'EXT_PREFS_UPDATED_FROM_WEB') {
      (async () => {
        try {
          const accessToken = await readStoredAccessToken();
          const res = await syncPreferencesFromCloud(accessToken);
          chrome.runtime
            .sendMessage({ type: 'LALY_PREFS_SYNC_REQUEST', synced: res.synced })
            .catch(() => {});
          sendResponse({ ok: res.synced });
        } catch {
          sendResponse({ ok: false });
        }
      })();
      return true;
    }
    if (msg.type === 'CLEAR_BADGE') {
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
          if (Array.isArray(latest) && latest.length > 0) updates[SEEN_KEY] = latest;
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
  };
}
