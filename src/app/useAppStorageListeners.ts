import { useEffect } from 'react';
import type React from 'react';
import type { NavResult } from '../adapters/navBootstrap';
import { AUTH_SESSION_KEY, syncSessionFromWeb } from '../lib/auth';
import { LAST_SNAPSHOT_SYNC_KEY } from '../lib/browserSnapshot';
import { saveRadarApiSettings } from '../lib/cache';
import {
  CHANNELS_MANIFEST_LKG_KEY,
  DYNAMIC_ENABLED_IDS_KEY,
  loadCachedChannelsManifest,
  loadEnabledDynamicChannelIds,
  type ChannelsManifestV1,
} from '../lib/channelMarket';
import {
  mergeNavSiteIdsIntoFavorites,
  NAV_FAV_IDS_STORAGE_KEY,
} from '../lib/favorites';
import {
  loadLocalNotifications,
  NOTIF_ITEMS_KEY,
  NOTIF_PENDING_PET_KEY,
  type NotificationItem,
} from '../lib/notifications';
import {
  PENDING_PANEL_INTENT_KEY,
  sanitizeUserPreferences,
  USER_PREFS_STORAGE_KEY,
  type PendingPanelIntent,
  type UserPreferences,
} from '../lib/preferences';
import { syncUiPrefsEnabledTabsChangeFromStorage } from '../store/storageBridge';
import {
  checkExtensionUpdate,
  CWS_PENDING_UPDATE_KEY,
  type UpdateCheckResult,
} from '../lib/updateCheck';
import type { AuthSession, FavoriteItem, MainTabId } from '../types/radar';
import type { AppRefreshContext, UiTouchedFlags } from './types';

export interface UseAppStorageListenersOptions {
  prefsLoaded: boolean;
  navDataValue: NavResult | null;
  navSiteFavIds: string[];
  activeTabRef: React.MutableRefObject<MainTabId>;
  enabledTabsRef: React.MutableRefObject<MainTabId[]>;
  authSessionRef: React.MutableRefObject<AuthSession | null>;
  petActiveRef: React.MutableRefObject<boolean>;
  petWelcomeReplayedRef: React.MutableRefObject<boolean>;
  petReplayInFlightRef: React.MutableRefObject<boolean>;
  uiTouchedRef: React.MutableRefObject<UiTouchedFlags>;
  refreshCtxRef: React.MutableRefObject<AppRefreshContext>;
  setUserPrefs: React.Dispatch<React.SetStateAction<UserPreferences>>;
  setNotifications: React.Dispatch<React.SetStateAction<NotificationItem[]>>;
  setChannelsManifest: React.Dispatch<React.SetStateAction<ChannelsManifestV1 | null>>;
  setEnabledDynamicIds: React.Dispatch<React.SetStateAction<string[]>>;
  setLastSnapshotSyncAt: React.Dispatch<React.SetStateAction<string | null>>;
  setEnabledTabs: React.Dispatch<React.SetStateAction<MainTabId[]>>;
  setActiveTab: React.Dispatch<React.SetStateAction<MainTabId>>;
  setUpdateInfo: React.Dispatch<React.SetStateAction<UpdateCheckResult | null>>;
  setOperatorName: React.Dispatch<React.SetStateAction<string>>;
  setAuthSession: React.Dispatch<React.SetStateAction<AuthSession | null>>;
  setFavorites: React.Dispatch<React.SetStateAction<FavoriteItem[]>>;
  setNavSiteFavIds: React.Dispatch<React.SetStateAction<string[]>>;
  applyPendingPanelIntent: (intent: PendingPanelIntent | null | undefined) => void;
  refreshOptionalPermissions: () => Promise<void>;
  replayPendingPetQueue: () => Promise<void>;
  runCloudFavoriteSync: (explicitToken?: string) => Promise<void>;
  runCloudClaimsSync: (explicitToken?: string) => Promise<void>;
}

export function useAppStorageListeners({
  prefsLoaded,
  navDataValue,
  navSiteFavIds,
  activeTabRef,
  enabledTabsRef,
  authSessionRef,
  petActiveRef,
  petWelcomeReplayedRef,
  petReplayInFlightRef,
  uiTouchedRef,
  refreshCtxRef,
  setUserPrefs,
  setNotifications,
  setChannelsManifest,
  setEnabledDynamicIds,
  setLastSnapshotSyncAt,
  setEnabledTabs,
  setActiveTab,
  setUpdateInfo,
  setOperatorName,
  setAuthSession,
  setFavorites,
  setNavSiteFavIds,
  applyPendingPanelIntent,
  refreshOptionalPermissions,
  replayPendingPetQueue,
  runCloudFavoriteSync,
  runCloudClaimsSync,
}: UseAppStorageListenersOptions) {
  useEffect(() => {
    let alive = true;
    const handleStorage = (
      changes: Record<string, chrome.storage.StorageChange>,
      areaName: string
    ) => {
      if (areaName !== 'local') return;
      if (USER_PREFS_STORAGE_KEY in changes) {
        setUserPrefs(sanitizeUserPreferences(changes[USER_PREFS_STORAGE_KEY]?.newValue));
      }
      if (NOTIF_ITEMS_KEY in changes) {
        void loadLocalNotifications().then((items) => {
          if (alive) setNotifications(items);
        });
      }
      if (
        NOTIF_PENDING_PET_KEY in changes &&
        Array.isArray(changes[NOTIF_PENDING_PET_KEY]?.newValue) &&
        changes[NOTIF_PENDING_PET_KEY].newValue.length > 0 &&
        petActiveRef.current &&
        petWelcomeReplayedRef.current &&
        !petReplayInFlightRef.current
      ) {
        void replayPendingPetQueue();
      }
      if (CHANNELS_MANIFEST_LKG_KEY in changes) {
        void loadCachedChannelsManifest().then((m) => {
          if (alive) setChannelsManifest(m);
        });
      }
      if (DYNAMIC_ENABLED_IDS_KEY in changes) {
        void loadEnabledDynamicChannelIds().then((ids) => {
          if (alive) setEnabledDynamicIds(ids);
        });
      }
      if ('laly_radar_ui_prefs' in changes) {
        const rawUi = changes.laly_radar_ui_prefs?.newValue as { enabledTabs?: unknown[] } | undefined;
        const synced = syncUiPrefsEnabledTabsChangeFromStorage(
          rawUi?.enabledTabs,
          enabledTabsRef.current,
          activeTabRef.current
        );
        if (synced.changed) {
          enabledTabsRef.current = synced.nextEnabledTabs;
          setEnabledTabs(synced.nextEnabledTabs);
          if (synced.nextActiveTab !== activeTabRef.current) {
            activeTabRef.current = synced.nextActiveTab;
            setActiveTab(synced.nextActiveTab);
          }
        }
      }
      if (LAST_SNAPSHOT_SYNC_KEY in changes) {
        const val = changes[LAST_SNAPSHOT_SYNC_KEY]?.newValue;
        setLastSnapshotSyncAt(typeof val === 'string' && val ? val : null);
      }
      if (PENDING_PANEL_INTENT_KEY in changes && changes[PENDING_PANEL_INTENT_KEY]?.newValue) {
        applyPendingPanelIntent(changes[PENDING_PANEL_INTENT_KEY].newValue as PendingPanelIntent);
      }
    };

    const handlePermChange = () => {
      void refreshOptionalPermissions();
    };

    if (typeof chrome !== 'undefined') {
      chrome.storage?.onChanged?.addListener(handleStorage);
      chrome.permissions?.onAdded?.addListener?.(handlePermChange);
      chrome.permissions?.onRemoved?.addListener?.(handlePermChange);
    }
    return () => {
      alive = false;
      if (typeof chrome !== 'undefined') {
        chrome.storage?.onChanged?.removeListener(handleStorage);
        chrome.permissions?.onAdded?.removeListener?.(handlePermChange);
        chrome.permissions?.onRemoved?.removeListener?.(handlePermChange);
      }
    };
  }, [
    activeTabRef,
    enabledTabsRef,
    petActiveRef,
    petWelcomeReplayedRef,
    petReplayInFlightRef,
    setUserPrefs,
    setNotifications,
    setChannelsManifest,
    setEnabledDynamicIds,
    setLastSnapshotSyncAt,
    setEnabledTabs,
    setActiveTab,
    applyPendingPanelIntent,
    refreshOptionalPermissions,
    replayPendingPetQueue,
  ]);

  useEffect(() => {
    if (typeof chrome === 'undefined') return;
    let disposed = false;

    const trySyncFromWeb = async () => {
      if (disposed || authSessionRef.current) return;
      const synced = await syncSessionFromWeb();
      if (!disposed && synced) {
        setAuthSession(synced);
        if (synced.user.display_name) {
          setOperatorName(synced.user.display_name);
          void saveRadarApiSettings({ operator: synced.user.display_name });
        }
        void runCloudFavoriteSync(synced.access_token);
        void runCloudClaimsSync(synced.access_token);
      }
    };

    const handleStorageChange = (
      changes: Record<string, chrome.storage.StorageChange>,
      areaName: string
    ) => {
      if (areaName !== 'local' || !(AUTH_SESSION_KEY in changes)) return;
      uiTouchedRef.current.authSession = true;
      const nextVal = changes[AUTH_SESSION_KEY]?.newValue as AuthSession | undefined;
      setAuthSession(nextVal && nextVal.access_token ? nextVal : null);
    };

    const handleRuntimeMsg = (msg: unknown) => {
      if (!msg || typeof msg !== 'object') return;
      const payload = msg as { type?: string; authenticated?: boolean };
      if (payload.type !== 'LALY_AUTH_SYNC_REQUEST') return;
      if (payload.authenticated === false) {
        uiTouchedRef.current.authSession = true;
        setAuthSession(null);
      } else if (payload.authenticated === true && !authSessionRef.current) {
        void trySyncFromWeb();
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && !authSessionRef.current) {
        void trySyncFromWeb();
      }
    };

    chrome.storage?.onChanged?.addListener(handleStorageChange);
    chrome.runtime?.onMessage?.addListener(handleRuntimeMsg);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      disposed = true;
      chrome.storage?.onChanged?.removeListener(handleStorageChange);
      chrome.runtime?.onMessage?.removeListener(handleRuntimeMsg);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [
    authSessionRef,
    uiTouchedRef,
    setAuthSession,
    setOperatorName,
    runCloudFavoriteSync,
    runCloudClaimsSync,
  ]);

  useEffect(() => {
    if (!prefsLoaded) return;
    if (typeof chrome === 'undefined' || !chrome.storage?.onChanged) return;
    const onStorageChanged = (
      changes: Record<string, chrome.storage.StorageChange>,
      areaName: string
    ) => {
      if (areaName !== 'local') return;
      const {
        activeTab: tab,
        enabledTabs: tabs,
        subTabs: subs,
        lang: l,
        ensureCurrentTabLoaded: load,
      } = refreshCtxRef.current;
      if (
        changes.laly_badge_latest_ids &&
        tabs.includes('deals') &&
        tab === 'deals' &&
        subs.deals !== 'raw'
      ) {
        load('deals', subs.deals, true, l);
      }
      if (
        changes.laly_deals_latest_head_id &&
        tabs.includes('deals') &&
        tab === 'deals' &&
        subs.deals === 'clues'
      ) {
        load('deals', 'clues', true, l);
      }
      if (NAV_FAV_IDS_STORAGE_KEY in changes) {
        const nextIds = Array.isArray(changes[NAV_FAV_IDS_STORAGE_KEY]?.newValue)
          ? (changes[NAV_FAV_IDS_STORAGE_KEY].newValue as string[]).map(String).filter(Boolean)
          : [];
        setNavSiteFavIds(nextIds);
      }
      if (CWS_PENDING_UPDATE_KEY in changes) {
        void checkExtensionUpdate({ forceRefresh: false }).then((info) => {
          if (info) setUpdateInfo(info);
        });
      }
    };
    chrome.storage.onChanged.addListener(onStorageChanged);
    return () => chrome.storage.onChanged.removeListener(onStorageChanged);
  }, [prefsLoaded, refreshCtxRef, setNavSiteFavIds, setUpdateInfo]);

  useEffect(() => {
    if (!navDataValue || navSiteFavIds.length === 0) return;
    void mergeNavSiteIdsIntoFavorites(navSiteFavIds, navDataValue.allCards).then(
      ({ items, changed }) => {
        if (changed) {
          setFavorites(items);
          if (authSessionRef.current) {
            void runCloudFavoriteSync();
          }
        }
      }
    );
  }, [navDataValue, navSiteFavIds, authSessionRef, setFavorites, runCloudFavoriteSync]);
}
