import { useEffect } from 'react';
import { ensureGameStorageBridge } from '../features/game-platform/gameStorageBridge';
import { useGameStore } from '../features/game-platform/useGameStore';
import { hydrateGameWalletOnce } from '../features/game-platform/walletTransactionQueue';
import { loadPetPrefs } from '../features/pet-mover/types';
import { loadAuthSession, syncSessionFromWeb } from '../lib/auth';
import { LAST_SNAPSHOT_SYNC_KEY } from '../lib/browserSnapshot';
import {
  clearBadge,
  loadRadarApiSettings,
  loadUiPrefs,
  purgeLegacyCaches,
  saveRadarApiSettings,
  saveUiPrefs,
  storageGet,
} from '../lib/cache';
import {
  loadCachedChannelsManifest,
  loadDismissedAnnouncementIds,
  loadEnabledDynamicChannelIds,
  saveEnabledDynamicChannelIds,
} from '../lib/channelMarket';
import {
  getActiveClaimBadges,
  getActiveClaimLogs,
  loadLocalClaimsState,
} from '../lib/claims';
import {
  getActiveFavorites,
  loadAllLocalFavorites,
  loadFavoriteFolders,
  loadNavSiteFavIds,
} from '../lib/favorites';
import { loadLocalNotifications, pollUnreadNotifications } from '../lib/notifications';
import {
  checkAllOptionalPermissions,
  loadUserPreferences,
  PENDING_PANEL_INTENT_KEY,
  syncPreferencesFromCloud,
  type PendingPanelIntent,
} from '../lib/preferences';
import { isValidMainTabId, resolveActiveTab } from '../lib/tabRegistry';
import { isToolTab } from '../lib/domainNavigation';
import { checkExtensionUpdate, getDismissedUpdateVersion } from '../lib/updateCheck';
import { applyEnabledTabsRemovalToStore } from '../store/storageBridge';
import { useAppStore } from '../store/useAppStore';
import type { MainTabId } from '../types/radar';
import {
  useAppStorageListeners,
  type UseAppStorageListenersOptions,
} from './useAppStorageListeners';

export interface UseAppHydrationOptions extends UseAppStorageListenersOptions {
  gameTabsCount: number;
  petActive: boolean;
  petTouchedRef: React.MutableRefObject<boolean>;
  prefsLoadedRef: React.MutableRefObject<boolean>;
  uiPrefsLoadedRef: React.MutableRefObject<boolean>;
  setPetActive: React.Dispatch<React.SetStateAction<boolean>>;
  setGameWalletPoints: React.Dispatch<React.SetStateAction<number>>;
  setOptionalPermissions: React.Dispatch<
    React.SetStateAction<import('../lib/preferences').OptionalPermissionsMap>
  >;
  setDismissedAnnIds: React.Dispatch<React.SetStateAction<string[]>>;
  setSubTabs: React.Dispatch<React.SetStateAction<Record<MainTabId, string>>>;
  setSearchEngine: React.Dispatch<React.SetStateAction<import('../types/radar').SearchEngineId>>;
  setSearchCollapsed: React.Dispatch<React.SetStateAction<boolean>>;
  setTabsCollapsed: React.Dispatch<React.SetStateAction<boolean>>;
  setFiltersCollapsed: React.Dispatch<React.SetStateAction<boolean>>;
  setLangPref: React.Dispatch<React.SetStateAction<import('../types/radar').LangPref>>;
  setDealSort: React.Dispatch<React.SetStateAction<import('../types/radar').DealSortMode>>;
  setBlogSort: React.Dispatch<React.SetStateAction<import('../types/radar').BlogSortMode>>;
  setTrendingSort: React.Dispatch<React.SetStateAction<import('../types/radar').TrendingSortMode>>;
  setUiPrefsLoaded: React.Dispatch<React.SetStateAction<boolean>>;
  setPrefsLoaded: React.Dispatch<React.SetStateAction<boolean>>;
  setDismissedUpdateVersion: React.Dispatch<React.SetStateAction<string>>;
  setRadarToken: React.Dispatch<React.SetStateAction<string>>;
  setFavFolders: React.Dispatch<React.SetStateAction<string[]>>;
  setClaimLogs: React.Dispatch<React.SetStateAction<import('../types/radar').ClaimLogItem[]>>;
  setClaimBadges: React.Dispatch<React.SetStateAction<import('../types/radar').ClaimBadgeItem[]>>;
}

export function useAppHydration(opts: UseAppHydrationOptions) {
  const {
    gameTabsCount,
    petActive,
    activeTabRef,
    enabledTabsRef,
    authSessionRef,
    petTouchedRef,
    petWelcomeReplayedRef,
    prefsLoadedRef,
    uiPrefsLoadedRef,
    uiTouchedRef,
    setPetActive,
    setGameWalletPoints,
    setUserPrefs,
    setOptionalPermissions,
    setNotifications,
    setChannelsManifest,
    setEnabledDynamicIds,
    setDismissedAnnIds,
    setLastSnapshotSyncAt,
    setEnabledTabs,
    setActiveTab,
    setSubTabs,
    setSearchEngine,
    setSearchCollapsed,
    setTabsCollapsed,
    setFiltersCollapsed,
    setLangPref,
    setDealSort,
    setBlogSort,
    setTrendingSort,
    setUiPrefsLoaded,
    setPrefsLoaded,
    setDismissedUpdateVersion,
    setUpdateInfo,
    setRadarToken,
    setOperatorName,
    setAuthSession,
    setFavorites,
    setFavFolders,
    setNavSiteFavIds,
    setClaimLogs,
    setClaimBadges,
    applyPendingPanelIntent,
    replayPendingPetQueue,
    runCloudFavoriteSync,
    runCloudClaimsSync,
  } = opts;

  useAppStorageListeners(opts);

  useEffect(() => {
    if (gameTabsCount === 0) return;
    let alive = true;
    const syncPoints = (points: number) => {
      if (alive) setGameWalletPoints((prev) => (prev === points ? prev : points));
    };
    syncPoints(useGameStore.getState().wallet.points);
    const releaseBridge = ensureGameStorageBridge();
    const unsub = useGameStore.subscribe((s) => syncPoints(s.wallet.points));
    void hydrateGameWalletOnce().then((w) => syncPoints(w.points));
    return () => {
      alive = false;
      unsub();
      releaseBridge();
    };
  }, [gameTabsCount, setGameWalletPoints]);

  useEffect(() => {
    let alive = true;
    void loadPetPrefs().then((p) => {
      if (alive && !petTouchedRef.current) {
        setPetActive(p.enabled);
      }
    });
    return () => {
      alive = false;
    };
  }, [petTouchedRef, setPetActive]);

  useEffect(() => {
    let alive = true;
    void Promise.all([
      loadUserPreferences(),
      checkAllOptionalPermissions(),
      loadLocalNotifications(),
      loadCachedChannelsManifest(),
      loadEnabledDynamicChannelIds(),
      loadDismissedAnnouncementIds(),
      storageGet<string>(LAST_SNAPSHOT_SYNC_KEY),
      storageGet<PendingPanelIntent>(PENDING_PANEL_INTENT_KEY),
    ]).then(([prefs, perms, notifs, manifest, dynIds, dismissed, lastSync, intent]) => {
      if (!alive) return;
      setUserPrefs(prefs);
      setOptionalPermissions(perms);
      setNotifications(notifs);
      setChannelsManifest(manifest);
      setEnabledDynamicIds(dynIds);
      setDismissedAnnIds(dismissed);
      setLastSnapshotSyncAt(typeof lastSync === 'string' && lastSync ? lastSync : null);
      if (intent) {
        applyPendingPanelIntent(intent);
      }
    });
    return () => {
      alive = false;
    };
  }, [
    setUserPrefs,
    setOptionalPermissions,
    setNotifications,
    setChannelsManifest,
    setEnabledDynamicIds,
    setDismissedAnnIds,
    setLastSnapshotSyncAt,
    applyPendingPanelIntent,
  ]);

  useEffect(() => {
    if (!petActive || petWelcomeReplayedRef.current) return;
    const timer = window.setTimeout(() => {
      if (petWelcomeReplayedRef.current) return;
      petWelcomeReplayedRef.current = true;
      void replayPendingPetQueue();
    }, 600);
    return () => window.clearTimeout(timer);
  }, [petActive, petWelcomeReplayedRef, replayPendingPetQueue]);

  useEffect(() => {
    let alive = true;
    const uiPrefsPromise = loadUiPrefs()
      .then((prefs) => {
        if (!alive) return prefs;
        const touched = uiTouchedRef.current;
        const prevActiveTab = activeTabRef.current;
        const nextEnabledTabs = touched.enabledTabs ? enabledTabsRef.current : prefs.enabledTabs;
        const candidateActiveTab = touched.activeTab ? prevActiveTab : prefs.activeTab;
        const nextActiveTab = isToolTab(candidateActiveTab) ? candidateActiveTab : resolveActiveTab(candidateActiveTab, nextEnabledTabs);
        enabledTabsRef.current = nextEnabledTabs;
        activeTabRef.current = nextActiveTab;
        if (!touched.enabledTabs) setEnabledTabs(nextEnabledTabs);
        applyEnabledTabsRemovalToStore(enabledTabsRef.current, nextEnabledTabs);
        useAppStore.setState({
          pinnedToolIds: prefs.pinnedToolIds,
          startupDomainMode: prefs.startupDomainMode,
          lastTabByDomain: prefs.lastTabByDomain,
        });
        if (nextActiveTab !== prevActiveTab) setActiveTab(nextActiveTab);
        useAppStore.getState().markKeepAliveTabVisited(nextActiveTab);
        setSubTabs((prev) => {
          if (touched.subTabs.size === 0) {
            return { ...prev, ...prefs.activeSubTabs };
          }
          const merged = { ...prev, ...prefs.activeSubTabs };
          for (const tabId of touched.subTabs) {
            merged[tabId] = prev[tabId];
          }
          return merged;
        });
        if (!touched.searchEngine) setSearchEngine(prefs.searchEngine);
        if (!touched.searchCollapsed) setSearchCollapsed(prefs.searchCollapsed);
        if (!touched.tabsCollapsed) setTabsCollapsed(prefs.tabsCollapsed);
        if (!touched.filtersCollapsed) setFiltersCollapsed(prefs.filtersCollapsed);
        if (!touched.langPref) setLangPref(prefs.langPref);
        if (!touched.dealSort) setDealSort(prefs.dealSort);
        if (!touched.blogSort) setBlogSort(prefs.blogSort);
        if (!touched.trendingSort) setTrendingSort(prefs.trendingSort);
        uiPrefsLoadedRef.current = true;
        setUiPrefsLoaded(true);
        return prefs;
      })
      .catch(() => {
        if (alive) {
          uiPrefsLoadedRef.current = true;
          setUiPrefsLoaded(true);
        }
        return null;
      });
    clearBadge();
    void purgeLegacyCaches();
    void Promise.all([getDismissedUpdateVersion(), checkExtensionUpdate({ forceRefresh: false })])
      .then(([dismissed, info]) => {
        if (!alive) return;
        if (dismissed && !uiTouchedRef.current.dismissedUpdateVersion) {
          setDismissedUpdateVersion(dismissed);
        }
        if (info && !uiTouchedRef.current.updateInfo) {
          setUpdateInfo(info);
        }
      })
      .catch(() => {
        // Ignore silent update check errors
      });
    void Promise.all([
      uiPrefsPromise,
      loadRadarApiSettings(),
      loadAuthSession(),
      loadAllLocalFavorites(),
      loadNavSiteFavIds(),
      loadLocalClaimsState(),
    ]).then(async ([, radarCfg, savedSession, localAllFavs, savedNavIds, localClaims]) => {
      if (!alive) return;
      const touched = uiTouchedRef.current;
      if (!touched.radarToken) setRadarToken(radarCfg.token);
      if (!touched.operatorName) setOperatorName(radarCfg.operator);
      if (!touched.authSession) setAuthSession(savedSession);
      if (!touched.favorites) {
        const activeFavs = getActiveFavorites(localAllFavs);
        setFavorites(activeFavs);
        void loadFavoriteFolders(activeFavs).then((loadedFolders) => {
          if (alive) setFavFolders(loadedFolders);
        });
      }
      if (!touched.navSiteFavIds) setNavSiteFavIds(savedNavIds);
      if (!touched.claims) {
        setClaimLogs(getActiveClaimLogs(localClaims.logs));
        setClaimBadges(getActiveClaimBadges(localClaims.badges));
      }
      prefsLoadedRef.current = true;
      setPrefsLoaded(true);

      const effectiveSession = touched.authSession ? authSessionRef.current : savedSession;
      if (effectiveSession) {
        void runCloudFavoriteSync(effectiveSession.access_token);
        void runCloudClaimsSync(effectiveSession.access_token);
        void syncPreferencesFromCloud(effectiveSession.access_token).then(({ prefs, synced }) => {
          if (!alive || !synced) return;
          setUserPrefs(prefs);
          if (
            prefs.channels.syncOrderToCloud &&
            prefs.channels.hasCustomizedOrder &&
            !uiTouchedRef.current.enabledTabs
          ) {
            const validBuiltins = prefs.channels.enabledIds.filter((id): id is MainTabId =>
              isValidMainTabId(id)
            );
            if (validBuiltins.length > 0) {
              const prevBuiltins = enabledTabsRef.current;
              enabledTabsRef.current = validBuiltins;
              setEnabledTabs(validBuiltins);
              applyEnabledTabsRemovalToStore(prevBuiltins, validBuiltins);
              const nextActive = resolveActiveTab(activeTabRef.current, validBuiltins);
              activeTabRef.current = nextActive;
              setActiveTab(nextActive);
              useAppStore.getState().markKeepAliveTabVisited(nextActive);
              void saveUiPrefs({ enabledTabs: validBuiltins, activeTab: nextActive });
            }
            if (prefs.channels.dynamicEnabledIds.length > 0) {
              setEnabledDynamicIds(prefs.channels.dynamicEnabledIds);
              void saveEnabledDynamicChannelIds(prefs.channels.dynamicEnabledIds);
            }
          }
        });
        void pollUnreadNotifications(effectiveSession.access_token).then(() => {
          if (alive) void loadLocalNotifications().then(setNotifications);
        });
      } else if (!touched.authSession) {
        const synced = await syncSessionFromWeb();
        if (alive && synced && !touched.authSession) {
          setAuthSession(synced);
          if (synced.user.display_name && !touched.operatorName) {
            setOperatorName(synced.user.display_name);
            void saveRadarApiSettings({ operator: synced.user.display_name });
          }
          void runCloudFavoriteSync(synced.access_token);
          void runCloudClaimsSync(synced.access_token);
          void syncPreferencesFromCloud(synced.access_token).then(({ prefs, synced: pSynced }) => {
            if (alive && pSynced) setUserPrefs(prefs);
          });
          void pollUnreadNotifications(synced.access_token).then(() => {
            if (alive) void loadLocalNotifications().then(setNotifications);
          });
        }
      }
    });
    return () => {
      alive = false;
    };
  }, [
    activeTabRef,
    enabledTabsRef,
    authSessionRef,
    prefsLoadedRef,
    uiPrefsLoadedRef,
    uiTouchedRef,
    setEnabledTabs,
    setActiveTab,
    setSubTabs,
    setSearchEngine,
    setSearchCollapsed,
    setTabsCollapsed,
    setFiltersCollapsed,
    setLangPref,
    setDealSort,
    setBlogSort,
    setTrendingSort,
    setUiPrefsLoaded,
    setPrefsLoaded,
    setDismissedUpdateVersion,
    setUpdateInfo,
    setRadarToken,
    setOperatorName,
    setAuthSession,
    setFavorites,
    setFavFolders,
    setNavSiteFavIds,
    setClaimLogs,
    setClaimBadges,
    setUserPrefs,
    setEnabledDynamicIds,
    setNotifications,
    runCloudFavoriteSync,
    runCloudClaimsSync,
  ]);
}
