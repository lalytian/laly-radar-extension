import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpCircle, X } from 'lucide-react';
import {
  buildDealsQuerySignature,
  DEALS_PAGE_SIZE,
  fetchDeals,
  sortDealCards,
  type DealQuickMode,
  type DealsResult,
} from './adapters/deals';
import {
  AI_HOTSPOTS_CACHE_TTL_MS,
  buildAiHotspotsQuerySignature,
  clearAiHotspotsMemCache,
  fetchAiHotspots,
  type AiHotspotsHours,
  type AiHotspotsResult,
} from './adapters/aiHotspots';
import {
  buildRawPoolQuerySignature,
  clampRawPoolQuery,
  clearRawPoolMemCache,
  fetchRawPool,
  getRawPoolChannelLabel,
  RAW_POOL_CHANNELS,
  RAW_POOL_DEFAULT_CACHE_TTL_MS,
  RAW_POOL_PAGE_SIZE,
  type RawPoolChannel,
  type RawPoolDisplayLang,
  type RawPoolHours,
  type RawPoolResult,
  type RawPoolStage,
} from './adapters/rawPool';
import {
  fetchAiGuide,
  type AiGuideResult,
  type AiSubTab,
  type BenefitKindFilter,
} from './adapters/aiGuide';
import { fetchCloudProviders, type CloudResult } from './adapters/cloudProviders';
import { fetchNavBootstrap, type NavResult } from './adapters/navBootstrap';
import {
  buildGoBoardSignature,
  clearGoSearchCache,
  fetchGoBoard,
  fetchGoMeta,
  fetchMoreGoBoard,
  GO_BOARD_PAGE_SIZE,
  GO_CACHE_TTL_MS,
  GO_SEARCH_LIMIT,
  matchesNavTokens,
  mergeNavSearchResults,
  searchGoNav,
  type GoBoardResult,
  type GoMetaResult,
} from './adapters/goNav';
import {
  fetchGithubTrending,
  sortTrendingRepos,
  trendingRepoToSearchCard,
  type TrendingResult,
} from './adapters/githubTrending';
import { fetchBlogPosts, sortBlogCards, type BlogResult, type BlogSubTab } from './adapters/blog';
import { fetchResetRadar, type ResetRadarResult } from './adapters/resetRadar';
import {
  fetchRankings,
  rankingsToSearchCards,
  type RankingsCategory,
  type RankingsResult,
} from './adapters/rankings';
import { buildExternalSearchUrl, searchGithubFederated } from './adapters/githubSearch';
import { RadarAuthError, searchRawPools } from './adapters/deepSearch';
import {
  AUTH_SESSION_KEY,
  AuthBackendUnavailableError,
  AuthCancelledError,
  fetchAuthMe,
  getValidAccessToken,
  loadAuthSession,
  loginWithProvider,
  logoutAuthSession,
  refreshAuthSession,
  saveAuthSession,
  syncSessionFromWeb,
} from './lib/auth';
import {
  BLOG_CACHE_TTL_MS,
  CACHE_TTL_MS,
  DEALS_CACHE_TTL_MS,
  RANKINGS_CACHE_TTL_MS,
  RESET_CACHE_TTL_MS,
  TRENDING_CACHE_TTL_MS,
  clearBadge,
  loadRadarApiSettings,
  loadUiPrefs,
  purgeLegacyCaches,
  saveRadarApiSettings,
  saveUiPrefs,
} from './lib/cache';
import {
  getActiveFavorites,
  loadAllLocalFavorites,
  loadNavSiteFavIds,
  mergeNavSiteIdsIntoFavorites,
  NAV_FAV_IDS_STORAGE_KEY,
  normalizeBookmarkFavoriteKey,
  normalizeRepoKey,
  normalizeSiteKey,
  normalizeUrlForBookmarkMatch,
  saveNavSiteFavIds,
  syncFavoritesWithAccount,
  toggleFavoriteItem,
} from './lib/favorites';
import {
  deriveClaimKey,
  deriveClaimSourceTab,
  getActiveClaimBadges,
  getActiveClaimLogs,
  getLocalDateKey,
  loadLocalClaimsState,
  setClaimBadgeMode,
  stampClaim,
  syncClaimsWithAccount,
  unstampClaim,
  type ClaimBadgeTarget,
} from './lib/claims';
import { normalizeSearch, openExternalUrl } from './lib/format';
import { extractHostname } from './lib/vendorIcons';
import {
  checkExtensionUpdate,
  CWS_PENDING_UPDATE_KEY,
  dismissUpdateVersion,
  getDismissedUpdateVersion,
  getInstalledVersion,
  type UpdateCheckResult,
} from './lib/updateCheck';
import {
  BLOG_SORT_LABELS,
  DEAL_SORT_LABELS,
  MAIN_TAB_LABELS,
  resolveLang,
  t,
  TRENDING_SORT_LABELS,
} from './lib/i18n';
import type {
  AuthProvider,
  AuthSession,
  BlogSortMode,
  ClaimBadgeItem,
  ClaimLogItem,
  DealSortMode,
  FavoriteItem,
  FilterChip,
  Lang,
  LangPref,
  MainTabId,
  PoolLayerKey,
  RadarCard,
  SearchEngineId,
  SearchHitMark,
  SearchState,
  TrendingRepoItem,
  TrendingSortMode,
} from './types/radar';
import { TopSearchHeader } from './components/TopSearchHeader';
import { MainTabBar } from './components/MainTabBar';
import { FilterControls, type SortOption, type SubTabOption } from './components/FilterControls';
import { InfiniteCardList } from './components/InfiniteCardList';
import { PaginationBar } from './components/PaginationBar';
import type { PageSizeOption } from './lib/pagination';
import { NavTreeView } from './components/NavTreeView';
import { NavFederatedSearchView } from './components/NavFederatedSearchView';
import { GithubTrendingView, type RepoTogglePayload } from './components/GithubTrendingView';
import { AiHotspotsView } from './components/AiHotspotsView';
import { SavedFavoritesView } from './components/SavedFavoritesView';
import { NotesView } from './components/NotesView';
import { ClaimCalendarView } from './components/ClaimCalendarView';
import { ResetSourcesView } from './components/ResetSourcesView';
import { RankingsView } from './components/RankingsView';
import { GithubSearchView } from './components/GithubSearchView';
import { DeepSearchView } from './components/DeepSearchView';
import { ErrorCard } from './components/ErrorCard';
import { loadPetPrefs, savePetPrefs } from './features/pet-mover/types';
import { BookmarksView } from './features/browser-bookmarks/BookmarksView';
import { TabStashView } from './features/tab-stash';
import { TabFreezerView } from './features/tab-freezer';
import {
  DEFAULT_ENABLED_TABS,
  getTabDefaultSubTabs,
  isLocalWorkspaceTab,
  moveTabOrder,
  resetDefaultTabs,
  resolveActiveTab,
  selectAllTabs,
  toggleTabEnabled,
} from './lib/tabRegistry';

const PetMoverOverlay = React.lazy(() =>
  import('./features/pet-mover/PetMoverOverlay').then((m) => ({
    default: m.PetMoverOverlay,
  }))
);

const WoodenFishGame = React.lazy(() =>
  import('./features/mini-games/WoodenFishGame').then((m) => ({
    default: m.WoodenFishGame,
  }))
);

const ForgeGame = React.lazy(() =>
  import('./features/mini-games/ForgeGame').then((m) => ({
    default: m.ForgeGame,
  }))
);

const GoldMinesGame = React.lazy(() =>
  import('./features/mini-games/GoldMinesGame').then((m) => ({
    default: m.GoldMinesGame,
  }))
);

interface AsyncSlot<T> {
  data: T | null;
  loading: boolean;
  error: string | null;
}

function emptySlot<T>(): AsyncSlot<T> {
  return { data: null, loading: false, error: null };
}

function isSlotStale(slot: AsyncSlot<{ fetchedAt: number }>, ttlMs: number): boolean {
  if (!slot.data) return true;
  return Date.now() - slot.data.fetchedAt >= ttlMs;
}

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<MainTabId>('deals');
  const [enabledTabs, setEnabledTabs] = useState<MainTabId[]>([...DEFAULT_ENABLED_TABS]);
  const activeTabRef = useRef<MainTabId>(activeTab);
  const enabledTabsRef = useRef<MainTabId[]>(enabledTabs);
  activeTabRef.current = activeTab;
  enabledTabsRef.current = enabledTabs;
  const [subTabs, setSubTabs] = useState<Record<MainTabId, string>>(() => getTabDefaultSubTabs());

  // Language & Sort preferences
  const [langPref, setLangPref] = useState<LangPref>('auto');
  const lang: Lang = useMemo(() => resolveLang(langPref), [langPref]);
  const [dealSort, setDealSort] = useState<DealSortMode>('newest');
  const [blogSort, setBlogSort] = useState<BlogSortMode>('newest');
  const [trendingSort, setTrendingSort] = useState<TrendingSortMode>('delta24h');
  const [prefsLoaded, setPrefsLoaded] = useState(false);
  const [uiPrefsLoaded, setUiPrefsLoaded] = useState(false);
  const [clockTick, setClockTick] = useState(0);

  // Per-tab filter states
  const [dealCategory, setDealCategory] = useState('all');
  const [dealQuickMode, setDealQuickMode] = useState<DealQuickMode>('all');
  const [dealsCluesPage, setDealsCluesPage] = useState(1);
  const [dealsCluesPageSize, setDealsCluesPageSize] = useState<PageSizeOption>(DEALS_PAGE_SIZE);
  const [rawPoolChannel, setRawPoolChannel] = useState<RawPoolChannel>('');
  const [rawPoolStage, setRawPoolStage] = useState<RawPoolStage>('');
  const [rawPoolHours, setRawPoolHours] = useState<RawPoolHours>(0);
  const [rawPoolPage, setRawPoolPage] = useState(1);
  const [rawPoolPageSize, setRawPoolPageSize] = useState<PageSizeOption>(RAW_POOL_PAGE_SIZE);
  const [rawPoolCursor, setRawPoolCursor] = useState('');
  const [rawPoolCursorStack, setRawPoolCursorStack] = useState<Record<number, string>>({});
  const [rawPoolLangOverride, setRawPoolLangOverride] = useState<RawPoolDisplayLang | null>(null);
  const rawPoolDisplayLang: RawPoolDisplayLang = rawPoolLangOverride ?? lang;
  const [aiHotspotsHours, setAiHotspotsHours] = useState<AiHotspotsHours>(48);
  const [aiHotspotsEntity, setAiHotspotsEntity] = useState<string>('all');
  const [aiHotspotsIncludeDead, setAiHotspotsIncludeDead] = useState<boolean>(false);
  const [aiBenefitKind, setAiBenefitKind] = useState<BenefitKindFilter>('all');
  const [aiBoard, setAiBoard] = useState('all');
  const [cloudKind, setCloudKind] = useState('all');
  const [cloudStatus, setCloudStatus] = useState('all');
  const [navTag, setNavTag] = useState('all');
  const [goBoardSlug, setGoBoardSlug] = useState('ai');
  const [goSubFilter, setGoSubFilter] = useState('all');
  const [trendingLang, setTrendingLang] = useState('all');
  const [blogCategory, setBlogCategory] = useState('all');
  const [blogTag, setBlogTag] = useState('all');
  const [resetProduct, setResetProduct] = useState('all');
  const [resetStatus, setResetStatus] = useState('all');
  const [quickFilter, setQuickFilter] = useState('');

  // Search bar state
  const [mainQuery, setMainQuery] = useState('');
  const [searchEngine, setSearchEngine] = useState<SearchEngineId>('pool');
  const [githubQuery, setGithubQuery] = useState('');
  const [searchCollapsed, setSearchCollapsed] = useState(false);
  const [tabsCollapsed, setTabsCollapsed] = useState(false);
  const [filtersCollapsed, setFiltersCollapsed] = useState(false);
  const [searchState, setSearchState] = useState<SearchState>(null);
  const [radarToken, setRadarToken] = useState('');
  const [operatorName, setOperatorName] = useState('operator');
  const [authSession, setAuthSession] = useState<AuthSession | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const installedVersion = useMemo(() => getInstalledVersion(), []);
  const [updateInfo, setUpdateInfo] = useState<UpdateCheckResult | null>(null);
  const [dismissedUpdateVersion, setDismissedUpdateVersion] = useState('');
  const [updateChecking, setUpdateChecking] = useState(false);
  const [updateStatusNote, setUpdateStatusNote] = useState<'latest' | 'found' | 'error' | null>(
    null
  );
  const [favorites, setFavorites] = useState<FavoriteItem[]>([]);
  const [favoritesSyncing, setFavoritesSyncing] = useState(false);
  const [navSiteFavIds, setNavSiteFavIds] = useState<string[]>([]);
  const [claimLogs, setClaimLogs] = useState<ClaimLogItem[]>([]);
  const [claimBadges, setClaimBadges] = useState<ClaimBadgeItem[]>([]);
  const [claimsSyncing, setClaimsSyncing] = useState(false);
  const [claimsCloudUnavailable, setClaimsCloudUnavailable] = useState(false);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [petActive, setPetActive] = useState(false);

  // Per-source data slots
  const [dealsClues, setDealsClues] = useState<AsyncSlot<DealsResult>>(emptySlot);
  const [debouncedDealQuery, setDebouncedDealQuery] = useState('');
  const [dealsMustGrab, setDealsMustGrab] = useState<AsyncSlot<DealsResult>>(emptySlot);
  const [aiHotspots, setAiHotspots] = useState<AsyncSlot<AiHotspotsResult>>(emptySlot);
  const [rawPool, setRawPool] = useState<AsyncSlot<RawPoolResult>>(emptySlot);
  const [debouncedRawQuery, setDebouncedRawQuery] = useState('');
  const [aiCn, setAiCn] = useState<AsyncSlot<AiGuideResult>>(emptySlot);
  const [aiGlobal, setAiGlobal] = useState<AsyncSlot<AiGuideResult>>(emptySlot);
  const [cloudCn, setCloudCn] = useState<AsyncSlot<CloudResult>>(emptySlot);
  const [cloudGlobal, setCloudGlobal] = useState<AsyncSlot<CloudResult>>(emptySlot);
  const [navData, setNavData] = useState<AsyncSlot<NavResult>>(emptySlot);
  const [goMeta, setGoMeta] = useState<AsyncSlot<GoMetaResult>>(emptySlot);
  const [goBoard, setGoBoard] = useState<AsyncSlot<GoBoardResult>>(emptySlot);
  const [goLoadingMore, setGoLoadingMore] = useState(false);
  const [goSearchState, setGoSearchState] = useState<{
    query: string;
    cards: RadarCard[];
    loading: boolean;
    degradedMessage: string | null;
  }>({
    query: '',
    cards: [],
    loading: false,
    degradedMessage: null,
  });
  const [goSearchRetryTick, setGoSearchRetryTick] = useState(0);
  const [trendingData, setTrendingData] = useState<AsyncSlot<TrendingResult>>(emptySlot);
  const [blogData, setBlogData] = useState<AsyncSlot<BlogResult>>(emptySlot);
  const [resetData, setResetData] = useState<AsyncSlot<ResetRadarResult>>(emptySlot);
  const [rankingsData, setRankingsData] = useState<AsyncSlot<RankingsResult>>(emptySlot);

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const savedScrollTopRef = useRef<number>(0);
  const authSessionRef = useRef<AuthSession | null>(null);
  const slotSeqRef = useRef(new Map<unknown, number>());
  const dealsCluesInFlightSigRef = useRef<string | null>(null);
  const aiHotspotsInFlightSigRef = useRef<string | null>(null);
  const rawPoolInFlightSigRef = useRef<string | null>(null);
  const rawPoolAbortRef = useRef<AbortController | null>(null);
  const goBoardInFlightSigRef = useRef<string | null>(null);
  const lastWakeupCheckRef = useRef<number>(0);
  const petTouchedRef = useRef(false);
  const prefsLoadedRef = useRef(false);
  const uiPrefsLoadedRef = useRef(false);
  const uiTouchedRef = useRef({
    activeTab: false,
    enabledTabs: false,
    subTabs: new Set<MainTabId>(),
    searchEngine: false,
    searchCollapsed: false,
    tabsCollapsed: false,
    filtersCollapsed: false,
    langPref: false,
    dealSort: false,
    blogSort: false,
    trendingSort: false,
    radarToken: false,
    operatorName: false,
    authSession: false,
    favorites: false,
    navSiteFavIds: false,
    claims: false,
    dismissedUpdateVersion: false,
    updateInfo: false,
  });

  useEffect(() => {
    authSessionRef.current = authSession;
  }, [authSession]);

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
  }, []);

  const handleTogglePet = useCallback(() => {
    petTouchedRef.current = true;
    setPetActive((prev) => {
      const next = !prev;
      void savePetPrefs({ enabled: next });
      return next;
    });
  }, []);

  const handleDisablePet = useCallback(() => {
    petTouchedRef.current = true;
    setPetActive(false);
    void savePetPrefs({ enabled: false });
  }, []);

  const runCloudFavoriteSync = useCallback(async (explicitToken?: string) => {
    setFavoritesSyncing(true);
    try {
      const jwt =
        explicitToken !== undefined ? explicitToken : (await getValidAccessToken()) ?? undefined;
      const merged = await syncFavoritesWithAccount(jwt);
      setFavorites(merged);
    } finally {
      setFavoritesSyncing(false);
    }
  }, []);

  const runCloudClaimsSync = useCallback(async (explicitToken?: string) => {
    setClaimsSyncing(true);
    try {
      const jwt =
        explicitToken !== undefined ? explicitToken : (await getValidAccessToken()) ?? undefined;
      const res = await syncClaimsWithAccount(jwt);
      setClaimLogs(res.logs);
      setClaimBadges(res.badges);
      setClaimsCloudUnavailable(Boolean(res.unavailable));
    } finally {
      setClaimsSyncing(false);
    }
  }, []);

  // Restore UI prefs, local favorites/claims, nav site favorites bridge & clear badge on open
  useEffect(() => {
    let alive = true;
    const uiPrefsPromise = loadUiPrefs().then((prefs) => {
      if (!alive) return prefs;
      const touched = uiTouchedRef.current;
      const prevActiveTab = activeTabRef.current;
      const nextEnabledTabs = touched.enabledTabs ? enabledTabsRef.current : prefs.enabledTabs;
      const candidateActiveTab = touched.activeTab ? prevActiveTab : prefs.activeTab;
      const nextActiveTab = resolveActiveTab(candidateActiveTab, nextEnabledTabs);
      enabledTabsRef.current = nextEnabledTabs;
      activeTabRef.current = nextActiveTab;
      if (!touched.enabledTabs) {
        setEnabledTabs(nextEnabledTabs);
      }
      if (nextActiveTab !== prevActiveTab) {
        setActiveTab(nextActiveTab);
      }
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
    }).catch(() => {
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
      if (!touched.favorites) setFavorites(getActiveFavorites(localAllFavs));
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
        }
      }
    });
    return () => {
      alive = false;
    };
  }, [runCloudFavoriteSync, runCloudClaimsSync]);

  // Bidirectional web <-> extension auth state synchronization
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
  }, [runCloudFavoriteSync, runCloudClaimsSync]);

  const loadSlot = useCallback(
    async <T,>(
      setter: React.Dispatch<React.SetStateAction<AsyncSlot<T>>>,
      fetcher: () => Promise<T>
    ) => {
      const seq = (slotSeqRef.current.get(setter) ?? 0) + 1;
      slotSeqRef.current.set(setter, seq);
      setter((prev) =>
        prev.loading && prev.error === null ? prev : { ...prev, loading: true, error: null }
      );
      try {
        const data = await fetcher();
        if (slotSeqRef.current.get(setter) !== seq) return;
        setter({ data, loading: false, error: null });
      } catch (err) {
        if (slotSeqRef.current.get(setter) !== seq) return;
        if ((err as { name?: string })?.name === 'AbortError') {
          setter((prev) => ({ ...prev, loading: false }));
          return;
        }
        setter((prev) => ({
          data: prev.data,
          loading: false,
          error: err instanceof Error ? err.message : '网络请求失败',
        }));
      }
    },
    []
  );

  const dealsCluesQuerySig = useMemo(
    () =>
      buildDealsQuerySignature({
        sort: dealSort,
        category: dealCategory,
        query: debouncedDealQuery,
        quickMode: dealQuickMode,
        page: dealsCluesPage,
        pageSize: dealsCluesPageSize,
      }),
    [dealSort, dealCategory, debouncedDealQuery, dealQuickMode, dealsCluesPage, dealsCluesPageSize]
  );

  const rawPoolQuerySig = useMemo(
    () =>
      buildRawPoolQuerySignature({
        query: debouncedRawQuery,
        stage: rawPoolStage,
        channel: rawPoolChannel,
        hours: rawPoolHours,
      }),
    [debouncedRawQuery, rawPoolStage, rawPoolChannel, rawPoolHours]
  );

  const aiHotspotsQuerySig = useMemo(
    () =>
      buildAiHotspotsQuerySignature({
        hours: aiHotspotsHours,
        includeDead: aiHotspotsIncludeDead,
        limit: 30,
      }),
    [aiHotspotsHours, aiHotspotsIncludeDead]
  );

  const activeGoBoardMeta = useMemo(() => {
    const boards = goMeta.data?.boards ?? [];
    if (boards.length === 0) return null;
    return boards.find((b) => b.slug === goBoardSlug) ?? boards[0];
  }, [goMeta.data, goBoardSlug]);

  const effectiveGoSlug = activeGoBoardMeta?.slug ?? goBoardSlug;
  const effectiveGoCategory =
    activeGoBoardMeta?.has_two_tier && goSubFilter !== 'all' ? goSubFilter : '';
  const effectiveGoGroup =
    !activeGoBoardMeta?.has_two_tier && goSubFilter !== 'all' ? goSubFilter : '';
  const goBoardQuerySig = useMemo(
    () =>
      buildGoBoardSignature(
        effectiveGoSlug,
        effectiveGoCategory || 'all',
        effectiveGoGroup || 'all'
      ),
    [effectiveGoSlug, effectiveGoCategory, effectiveGoGroup]
  );

  // Debounce quickFilter for server-side filtering on deals:clues (280ms) and deals:raw (450ms)
  useEffect(() => {
    const isClues =
      enabledTabs.includes('deals') && activeTab === 'deals' && subTabs.deals === 'clues';
    if (!isClues) {
      if (debouncedDealQuery !== '') {
        setDebouncedDealQuery('');
        setDealsCluesPage(1);
      }
    } else {
      const clean = quickFilter.trim().toLowerCase();
      if (!clean) {
        if (debouncedDealQuery !== '') {
          setDebouncedDealQuery('');
          setDealsCluesPage(1);
        }
      } else if (clean !== debouncedDealQuery) {
        const timer = window.setTimeout(() => {
          setDealsCluesPage(1);
          setDebouncedDealQuery(clean);
        }, 280);
        return () => window.clearTimeout(timer);
      }
    }

    const isRaw =
      enabledTabs.includes('deals') && activeTab === 'deals' && subTabs.deals === 'raw';
    if (!isRaw) {
      if (debouncedRawQuery !== '') {
        setDebouncedRawQuery('');
        setRawPoolPage(1);
        setRawPoolCursor('');
        setRawPoolCursorStack({});
      }
      return;
    }
    const cleanRaw = clampRawPoolQuery(quickFilter);
    if (!cleanRaw) {
      if (debouncedRawQuery !== '') {
        setDebouncedRawQuery('');
        setRawPoolPage(1);
        setRawPoolCursor('');
        setRawPoolCursorStack({});
      }
      return;
    }
    if (cleanRaw === debouncedRawQuery) return;
    const rawTimer = window.setTimeout(() => {
      setRawPoolPage(1);
      setRawPoolCursor('');
      setRawPoolCursorStack({});
      setDebouncedRawQuery(cleanRaw);
    }, 450);
    return () => window.clearTimeout(rawTimer);
  }, [enabledTabs, activeTab, subTabs.deals, quickFilter, debouncedDealQuery, debouncedRawQuery]);

  const ensureCurrentTabLoaded = useCallback(
    (tab: MainTabId, currentSubTab: string, forceRefresh = false, targetLang: Lang = lang) => {
      if (!enabledTabs.includes(tab)) return;
      if (isLocalWorkspaceTab(tab)) {
        if (
          tab === 'saved' &&
          enabledTabs.includes('trending') &&
          isSlotStale(trendingData, TRENDING_CACHE_TTL_MS) &&
          !trendingData.loading
        ) {
          void loadSlot(setTrendingData, () => fetchGithubTrending({ forceRefresh: false }));
        }
        return;
      }
      if (tab === 'deals') {
        if (currentSubTab === 'raw') {
          if (forceRefresh) {
            clearRawPoolMemCache();
          }
          const effectiveRawDisplayLang: RawPoolDisplayLang = rawPoolLangOverride ?? targetLang;
          const reqSig = `${rawPoolQuerySig}|p${rawPoolPage}:s${rawPoolPageSize}:c${rawPoolCursor}|${effectiveRawDisplayLang}`;
          const alreadyFetchingSameRaw =
            rawPool.loading && rawPoolInFlightSigRef.current === reqSig;
          const rawChanged = Boolean(
            rawPool.data &&
              (rawPool.data.querySignature !== rawPoolQuerySig ||
                rawPool.data.pagination.page !== rawPoolPage ||
                rawPool.data.pagination.page_size !== rawPoolPageSize ||
                rawPool.data.displayLang !== effectiveRawDisplayLang)
          );
          if (
            forceRefresh ||
            (rawChanged && !alreadyFetchingSameRaw) ||
            (isSlotStale(rawPool, RAW_POOL_DEFAULT_CACHE_TTL_MS) && !rawPool.loading)
          ) {
            rawPoolAbortRef.current?.abort();
            const controller = new AbortController();
            rawPoolAbortRef.current = controller;
            rawPoolInFlightSigRef.current = reqSig;
            void loadSlot(setRawPool, async () => {
              try {
                return await fetchRawPool({
                  query: debouncedRawQuery,
                  stage: rawPoolStage,
                  channel: rawPoolChannel,
                  hours: rawPoolHours,
                  page: rawPoolPage,
                  pageSize: rawPoolPageSize,
                  limit: rawPoolPageSize,
                  cursor: rawPoolCursor || undefined,
                  forceRefresh,
                  signal: controller.signal,
                  lang: targetLang,
                  displayLang: effectiveRawDisplayLang,
                });
              } finally {
                if (rawPoolInFlightSigRef.current === reqSig) {
                  rawPoolInFlightSigRef.current = null;
                }
                if (rawPoolAbortRef.current === controller) {
                  rawPoolAbortRef.current = null;
                }
              }
            });
          }
          return;
        }

        if (currentSubTab === 'ai_hotspots') {
          if (forceRefresh) {
            clearAiHotspotsMemCache();
          }
          const alreadyFetchingSameHotspots =
            aiHotspots.loading && aiHotspotsInFlightSigRef.current === aiHotspotsQuerySig;
          const queryChanged = Boolean(
            aiHotspots.data && aiHotspots.data.querySignature !== aiHotspotsQuerySig
          );
          if (
            forceRefresh ||
            (queryChanged && !alreadyFetchingSameHotspots) ||
            (isSlotStale(aiHotspots, AI_HOTSPOTS_CACHE_TTL_MS) && !aiHotspots.loading)
          ) {
            const reqSig = aiHotspotsQuerySig;
            aiHotspotsInFlightSigRef.current = reqSig;
            void loadSlot(setAiHotspots, async () => {
              try {
                return await fetchAiHotspots({
                  limit: 30,
                  hours: aiHotspotsHours,
                  includeDead: aiHotspotsIncludeDead,
                  forceRefresh,
                  lang: targetLang,
                });
              } finally {
                if (aiHotspotsInFlightSigRef.current === reqSig) {
                  aiHotspotsInFlightSigRef.current = null;
                }
              }
            });
            clearBadge();
          }
          return;
        }

        if (currentSubTab === 'must_grab') {
          if (forceRefresh || (isSlotStale(dealsMustGrab, DEALS_CACHE_TTL_MS) && !dealsMustGrab.loading)) {
            void loadSlot(setDealsMustGrab, () =>
              fetchDeals('must_grab', { forceRefresh, lang: targetLang })
            );
            if (forceRefresh) clearBadge();
          }
          return;
        }

        const alreadyFetchingSameSig =
          dealsClues.loading && dealsCluesInFlightSigRef.current === dealsCluesQuerySig;
        const queryChanged = Boolean(
          dealsClues.data && dealsClues.data.querySignature !== dealsCluesQuerySig
        );
        if (
          forceRefresh ||
          (queryChanged && !alreadyFetchingSameSig) ||
          (isSlotStale(dealsClues, DEALS_CACHE_TTL_MS) && !dealsClues.loading)
        ) {
          const reqSig = dealsCluesQuerySig;
          dealsCluesInFlightSigRef.current = reqSig;
          const preserveExisting =
            !queryChanged &&
            dealsCluesPage === 1 &&
            dealsClues.data &&
            dealsClues.data.querySignature === dealsCluesQuerySig &&
            dealsClues.data.cards.length > dealsCluesPageSize
              ? dealsClues.data
              : null;
          void loadSlot(setDealsClues, async () => {
            try {
              return await fetchDeals('clues', {
                forceRefresh,
                lang: targetLang,
                sort: dealSort,
                category: dealCategory,
                query: debouncedDealQuery,
                quickMode: dealQuickMode,
                page: dealsCluesPage,
                pageSize: dealsCluesPageSize,
                limit: dealsCluesPageSize,
                includeTotals: forceRefresh && dealsCluesPage === 1 ? true : undefined,
                existingChips: dealsClues.data?.categoryChips,
                existingTotalCount: dealsClues.data?.totalCount,
                preserveExisting,
              });
            } finally {
              if (dealsCluesInFlightSigRef.current === reqSig) {
                dealsCluesInFlightSigRef.current = null;
              }
            }
          });
        }
        return;
      }
      if (tab === 'ai-cn') {
        if (forceRefresh || (isSlotStale(aiCn, CACHE_TTL_MS) && !aiCn.loading)) {
          void loadSlot(setAiCn, () => fetchAiGuide('cn', { forceRefresh, lang: targetLang }));
        }
        return;
      }
      if (tab === 'ai-global') {
        if (forceRefresh || (isSlotStale(aiGlobal, CACHE_TTL_MS) && !aiGlobal.loading)) {
          void loadSlot(setAiGlobal, () =>
            fetchAiGuide('global', { forceRefresh, lang: targetLang })
          );
        }
        return;
      }
      if (tab === 'cloud-cn') {
        if (forceRefresh || (isSlotStale(cloudCn, CACHE_TTL_MS) && !cloudCn.loading)) {
          void loadSlot(setCloudCn, () =>
            fetchCloudProviders('cn', { forceRefresh, lang: targetLang })
          );
        }
        return;
      }
      if (tab === 'cloud-global') {
        if (forceRefresh || (isSlotStale(cloudGlobal, CACHE_TTL_MS) && !cloudGlobal.loading)) {
          void loadSlot(setCloudGlobal, () =>
            fetchCloudProviders('global', { forceRefresh, lang: targetLang })
          );
        }
        return;
      }
      if (tab === 'nav') {
        if (currentSubTab === 'go') {
          if (forceRefresh) {
            clearGoSearchCache();
          }
          if (forceRefresh || (isSlotStale(goMeta, GO_CACHE_TTL_MS) && !goMeta.loading)) {
            void loadSlot(setGoMeta, () => fetchGoMeta({ forceRefresh }));
          }
          const alreadyFetchingSameBoard =
            goBoard.loading && goBoardInFlightSigRef.current === goBoardQuerySig;
          const boardQueryChanged = Boolean(
            goBoard.data && goBoard.data.querySignature !== goBoardQuerySig
          );
          if (
            forceRefresh ||
            (boardQueryChanged && !alreadyFetchingSameBoard) ||
            (isSlotStale(goBoard, GO_CACHE_TTL_MS) && !goBoard.loading)
          ) {
            const reqSig = goBoardQuerySig;
            goBoardInFlightSigRef.current = reqSig;
            void loadSlot(setGoBoard, async () => {
              try {
                return await fetchGoBoard(effectiveGoSlug, {
                  category: effectiveGoCategory,
                  group: effectiveGoGroup,
                  page: 1,
                  limit: GO_BOARD_PAGE_SIZE,
                  forceRefresh,
                  lang: targetLang,
                });
              } finally {
                if (goBoardInFlightSigRef.current === reqSig) {
                  goBoardInFlightSigRef.current = null;
                }
              }
            });
          }
        } else if (forceRefresh || (isSlotStale(navData, CACHE_TTL_MS) && !navData.loading)) {
          void loadSlot(setNavData, () => fetchNavBootstrap({ forceRefresh, lang: targetLang }));
        }
        return;
      }
      if (tab === 'trending') {
        if (forceRefresh || (isSlotStale(trendingData, TRENDING_CACHE_TTL_MS) && !trendingData.loading)) {
          void loadSlot(setTrendingData, () => fetchGithubTrending({ forceRefresh }));
        }
        return;
      }
      if (tab === 'blog') {
        if (forceRefresh || (isSlotStale(blogData, BLOG_CACHE_TTL_MS) && !blogData.loading)) {
          void loadSlot(setBlogData, () => fetchBlogPosts({ forceRefresh, lang: targetLang }));
        }
        return;
      }
      if (tab === 'reset') {
        if (forceRefresh || (isSlotStale(resetData, RESET_CACHE_TTL_MS) && !resetData.loading)) {
          void loadSlot(setResetData, () => fetchResetRadar({ forceRefresh, lang: targetLang }));
        }
        return;
      }
      if (tab === 'rankings') {
        if (forceRefresh || (isSlotStale(rankingsData, RANKINGS_CACHE_TTL_MS) && !rankingsData.loading)) {
          void loadSlot(setRankingsData, () => fetchRankings({ forceRefresh }));
        }
        return;
      }
    },
    [
      aiCn,
      aiGlobal,
      aiHotspots,
      aiHotspotsHours,
      aiHotspotsIncludeDead,
      aiHotspotsQuerySig,
      blogData,
      cloudCn,
      cloudGlobal,
      dealsClues,
      dealsCluesPage,
      dealsCluesPageSize,
      dealsCluesQuerySig,
      dealCategory,
      dealQuickMode,
      dealSort,
      debouncedDealQuery,
      debouncedRawQuery,
      dealsMustGrab,
      effectiveGoCategory,
      effectiveGoGroup,
      effectiveGoSlug,
      enabledTabs,
      goBoard,
      goBoardQuerySig,
      goMeta,
      lang,
      loadSlot,
      navData,
      rankingsData,
      rawPool,
      rawPoolChannel,
      rawPoolCursor,
      rawPoolHours,
      rawPoolLangOverride,
      rawPoolPage,
      rawPoolPageSize,
      rawPoolQuerySig,
      rawPoolStage,
      resetData,
      trendingData,
    ]
  );

  const scrollMainToTop = useCallback(() => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  const handleDealsCluesPageChange = useCallback(
    (nextPage: number) => {
      const safePage = Math.max(1, Math.floor(nextPage));
      setDealsCluesPage(safePage);
      scrollMainToTop();
    },
    [scrollMainToTop]
  );

  const handleDealsCluesPageSizeChange = useCallback(
    (nextSize: PageSizeOption) => {
      setDealsCluesPage(1);
      setDealsCluesPageSize(nextSize);
      scrollMainToTop();
    },
    [scrollMainToTop]
  );

  const handleRawPoolPageChange = useCallback(
    (nextPage: number) => {
      const maxJump =
        rawPool.data?.pagination.max_jump_page ??
        Math.floor(5000 / rawPoolPageSize) + 1;
      const clamped = Math.min(Math.max(1, maxJump), Math.max(1, Math.floor(nextPage)));
      setRawPoolCursor('');
      setRawPoolCursorStack({});
      setRawPoolPage(clamped);
      scrollMainToTop();
    },
    [rawPool.data?.pagination.max_jump_page, rawPoolPageSize, scrollMainToTop]
  );

  const handleRawPoolPageSizeChange = useCallback(
    (nextSize: PageSizeOption) => {
      setRawPoolCursor('');
      setRawPoolCursorStack({});
      setRawPoolPage(1);
      setRawPoolPageSize(nextSize);
      scrollMainToTop();
    },
    [scrollMainToTop]
  );

  const handleRawPoolNextCursor = useCallback(() => {
    const nextCursor = rawPool.data?.pagination.next_cursor;
    if (!nextCursor) {
      handleRawPoolPageChange(rawPoolPage + 1);
      return;
    }
    const nextPage = rawPoolPage + 1;
    setRawPoolCursorStack((prev) => ({
      ...prev,
      [rawPoolPage]: rawPoolCursor,
      [nextPage]: nextCursor,
    }));
    setRawPoolCursor(nextCursor);
    setRawPoolPage(nextPage);
    scrollMainToTop();
  }, [
    rawPool.data?.pagination.next_cursor,
    rawPoolPage,
    rawPoolCursor,
    handleRawPoolPageChange,
    scrollMainToTop,
  ]);

  const handleRawPoolPrevCursor = useCallback(() => {
    const maxJump =
      rawPool.data?.pagination.max_jump_page ??
      Math.floor(5000 / rawPoolPageSize) + 1;
    const prevPage = Math.max(1, rawPoolPage - 1);
    if (prevPage <= maxJump) {
      handleRawPoolPageChange(prevPage);
      return;
    }
    const prevCursor = rawPoolCursorStack[prevPage] ?? '';
    setRawPoolCursor(prevCursor);
    setRawPoolPage(prevPage);
    scrollMainToTop();
  }, [
    rawPool.data?.pagination.max_jump_page,
    rawPoolPageSize,
    rawPoolPage,
    rawPoolCursorStack,
    handleRawPoolPageChange,
    scrollMainToTop,
  ]);

  const handleLoadMoreGoBoard = useCallback(async () => {
    const current = goBoard.data;
    if (
      goLoadingMore ||
      goBoard.loading ||
      !current ||
      !current.hasMore ||
      current.querySignature !== goBoardQuerySig
    ) {
      return;
    }
    const expectedSig = current.querySignature;
    setGoLoadingMore(true);
    try {
      const next = await fetchMoreGoBoard(current, { lang });
      setGoBoard((prev) => {
        if (!prev.data || prev.data.querySignature !== expectedSig) return prev;
        return { data: next, loading: false, error: null };
      });
    } catch (err) {
      setGoBoard((prev) => ({
        ...prev,
        error: err instanceof Error ? err.message : '加载更多失败',
      }));
    } finally {
      setGoLoadingMore(false);
    }
  }, [goBoard.data, goBoard.loading, goLoadingMore, goBoardQuerySig, lang]);

  // Lazily warm local Fuli navData when searching inside 全量导航
  useEffect(() => {
    if (
      enabledTabs.includes('nav') &&
      activeTab === 'nav' &&
      subTabs.nav !== 'favs' &&
      quickFilter.trim().length >= 1 &&
      isSlotStale(navData, CACHE_TTL_MS) &&
      !navData.loading
    ) {
      void loadSlot(setNavData, () => fetchNavBootstrap({ forceRefresh: false, lang }));
    }
  }, [enabledTabs, activeTab, subTabs.nav, quickFilter, navData, lang, loadSlot]);

  // 300ms debounced federated /go/api/search alongside instant local Fuli filtering
  useEffect(() => {
    const isNavFederated =
      enabledTabs.includes('nav') &&
      activeTab === 'nav' &&
      subTabs.nav !== 'favs' &&
      !calendarOpen &&
      searchState === null;
    const q = quickFilter.trim();
    if (!isNavFederated || q.length < 1) {
      setGoSearchState((prev) =>
        prev.query === '' && !prev.loading && prev.cards.length === 0 && !prev.degradedMessage
          ? prev
          : { query: '', cards: [], loading: false, degradedMessage: null }
      );
      return;
    }

    const controller = new AbortController();
    setGoSearchState((prev) => ({
      query: q,
      cards: prev.query === q ? prev.cards : [],
      loading: true,
      degradedMessage: null,
    }));

    const timer = window.setTimeout(() => {
      void searchGoNav(q, {
        limit: GO_SEARCH_LIMIT,
        signal: controller.signal,
        lang,
        bypassCache: goSearchRetryTick > 0,
      })
        .then((res) => {
          if (controller.signal.aborted) return;
          setGoSearchState({
            query: q,
            cards: res.cards,
            loading: false,
            degradedMessage: null,
          });
        })
        .catch(() => {
          if (controller.signal.aborted) return;
          setGoSearchState({
            query: q,
            cards: [],
            loading: false,
            degradedMessage: t(lang, 'navGoDegradedBusy'),
          });
        });
    }, 300);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [enabledTabs, activeTab, subTabs.nav, calendarOpen, searchState, quickFilter, lang, goSearchRetryTick]);

  useEffect(() => {
    if (!prefsLoaded) return;
    ensureCurrentTabLoaded(activeTab, subTabs[activeTab], false, lang);
  }, [prefsLoaded, activeTab, subTabs, lang, ensureCurrentTabLoaded]);

  const refreshCtxRef = useRef({
    activeTab,
    enabledTabs,
    subTabs,
    lang,
    ensureCurrentTabLoaded,
  });
  refreshCtxRef.current = { activeTab, enabledTabs, subTabs, lang, ensureCurrentTabLoaded };

  // Live relative-time clock tick & periodic foreground staleness check every 60s
  // Stable interval bound only to [prefsLoaded] so frequent slot updates never reset the timer
  useEffect(() => {
    if (!prefsLoaded) return;
    let jitterTimer: number | null = null;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'hidden') return;
      setClockTick((n) => n + 1);
      if (jitterTimer !== null) window.clearTimeout(jitterTimer);
      jitterTimer = window.setTimeout(() => {
        jitterTimer = null;
        if (document.visibilityState === 'hidden') return;
        const {
          activeTab: tab,
          enabledTabs: tabs,
          subTabs: subs,
          lang: l,
          ensureCurrentTabLoaded: load,
        } = refreshCtxRef.current;
        if (tabs.includes(tab) && !isLocalWorkspaceTab(tab)) {
          load(tab, subs[tab], false, l);
        }
      }, Math.floor(Math.random() * 5000));
    }, 60_000);
    return () => {
      window.clearInterval(timer);
      if (jitterTimer !== null) window.clearTimeout(jitterTimer);
    };
  }, [prefsLoaded]);

  // Revalidate immediately when the Side Panel becomes visible, regains focus, or receives pointer entry
  useEffect(() => {
    if (!prefsLoaded) return;
    const triggerRevalidate = (throttled: boolean) => {
      if (document.visibilityState === 'hidden') return;
      const now = Date.now();
      if (throttled && now - lastWakeupCheckRef.current < 15_000) return;
      lastWakeupCheckRef.current = now;
      setClockTick((n) => n + 1);
      const {
        activeTab: tab,
        enabledTabs: tabs,
        subTabs: subs,
        lang: l,
        ensureCurrentTabLoaded: load,
      } = refreshCtxRef.current;
      if (tabs.includes(tab) && !isLocalWorkspaceTab(tab)) {
        load(tab, subs[tab], false, l);
      }
    };
    const handleWakeup = () => triggerRevalidate(false);
    const handlePointerWakeup = () => triggerRevalidate(true);
    document.addEventListener('visibilitychange', handleWakeup);
    window.addEventListener('focus', handleWakeup);
    document.addEventListener('pointerenter', handlePointerWakeup, { passive: true });
    return () => {
      document.removeEventListener('visibilitychange', handleWakeup);
      window.removeEventListener('focus', handleWakeup);
      document.removeEventListener('pointerenter', handlePointerWakeup);
    };
  }, [prefsLoaded]);

  // Sync with background poller & nav site content bridge via chrome.storage.onChanged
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
  }, [prefsLoaded]);

  // Merge website `laly_go_favs` site IDs into extension favorites whenever nav directory loads
  useEffect(() => {
    if (!navData.data || navSiteFavIds.length === 0) return;
    void mergeNavSiteIdsIntoFavorites(navSiteFavIds, navData.data.allCards).then(
      ({ items, changed }) => {
        if (changed) {
          setFavorites(items);
          if (authSessionRef.current) {
            void runCloudFavoriteSync();
          }
        }
      }
    );
  }, [navData.data, navSiteFavIds, runCloudFavoriteSync]);

  // Re-normalize already-loaded tabs from cache when language switches (zero extra network requests when cached)
  const handleToggleLang = () => {
    const nextLang: Lang = lang === 'zh' ? 'en' : 'zh';
    uiTouchedRef.current.langPref = true;
    setLangPref(nextLang);
    setRawPoolLangOverride(null);
    setAiBoard('all');
    void saveUiPrefs({ langPref: nextLang });

    if (enabledTabs.includes('deals') && dealsClues.data) {
      const reqSig = dealsCluesQuerySig;
      dealsCluesInFlightSigRef.current = reqSig;
      void loadSlot(setDealsClues, async () => {
        try {
          return await fetchDeals('clues', {
            forceRefresh: false,
            lang: nextLang,
            sort: dealSort,
            category: dealCategory,
            query: debouncedDealQuery,
            quickMode: dealQuickMode,
            page: dealsCluesPage,
            pageSize: dealsCluesPageSize,
            limit: dealsCluesPageSize,
          });
        } finally {
          if (dealsCluesInFlightSigRef.current === reqSig) {
            dealsCluesInFlightSigRef.current = null;
          }
        }
      });
    }
    if (enabledTabs.includes('deals') && dealsMustGrab.data) {
      void loadSlot(setDealsMustGrab, () =>
        fetchDeals('must_grab', { forceRefresh: false, lang: nextLang })
      );
    }
    if (enabledTabs.includes('deals') && aiHotspots.data) {
      const reqSig = aiHotspotsQuerySig;
      aiHotspotsInFlightSigRef.current = reqSig;
      void loadSlot(setAiHotspots, async () => {
        try {
          return await fetchAiHotspots({
            limit: 30,
            hours: aiHotspotsHours,
            includeDead: aiHotspotsIncludeDead,
            forceRefresh: false,
            lang: nextLang,
          });
        } finally {
          if (aiHotspotsInFlightSigRef.current === reqSig) {
            aiHotspotsInFlightSigRef.current = null;
          }
        }
      });
    }
    if (enabledTabs.includes('deals') && rawPool.data) {
      const reqSig = `${rawPoolQuerySig}|p${rawPoolPage}:s${rawPoolPageSize}:c${rawPoolCursor}|${nextLang}`;
      rawPoolInFlightSigRef.current = reqSig;
      void loadSlot(setRawPool, async () => {
        try {
          return await fetchRawPool({
            query: debouncedRawQuery,
            stage: rawPoolStage,
            channel: rawPoolChannel,
            hours: rawPoolHours,
            page: rawPoolPage,
            pageSize: rawPoolPageSize,
            limit: rawPoolPageSize,
            cursor: rawPoolCursor || undefined,
            forceRefresh: false,
            lang: nextLang,
            displayLang: nextLang,
          });
        } finally {
          if (rawPoolInFlightSigRef.current === reqSig) {
            rawPoolInFlightSigRef.current = null;
          }
        }
      });
    }
    if (enabledTabs.includes('ai-cn') && aiCn.data) {
      void loadSlot(setAiCn, () => fetchAiGuide('cn', { forceRefresh: false, lang: nextLang }));
    }
    if (enabledTabs.includes('ai-global') && aiGlobal.data) {
      void loadSlot(setAiGlobal, () =>
        fetchAiGuide('global', { forceRefresh: false, lang: nextLang })
      );
    }
    if (enabledTabs.includes('cloud-cn') && cloudCn.data) {
      void loadSlot(setCloudCn, () =>
        fetchCloudProviders('cn', { forceRefresh: false, lang: nextLang })
      );
    }
    if (enabledTabs.includes('cloud-global') && cloudGlobal.data) {
      void loadSlot(setCloudGlobal, () =>
        fetchCloudProviders('global', { forceRefresh: false, lang: nextLang })
      );
    }
    if (enabledTabs.includes('nav') && navData.data) {
      void loadSlot(setNavData, () => fetchNavBootstrap({ forceRefresh: false, lang: nextLang }));
    }
    if (enabledTabs.includes('nav') && goBoard.data) {
      const reqSig = goBoardQuerySig;
      goBoardInFlightSigRef.current = reqSig;
      void loadSlot(setGoBoard, async () => {
        try {
          return await fetchGoBoard(effectiveGoSlug, {
            category: effectiveGoCategory,
            group: effectiveGoGroup,
            page: 1,
            limit: GO_BOARD_PAGE_SIZE,
            forceRefresh: false,
            lang: nextLang,
          });
        } finally {
          if (goBoardInFlightSigRef.current === reqSig) {
            goBoardInFlightSigRef.current = null;
          }
        }
      });
    }
    if (enabledTabs.includes('blog') && blogData.data) {
      void loadSlot(setBlogData, () => fetchBlogPosts({ forceRefresh: false, lang: nextLang }));
    }
    if (enabledTabs.includes('reset') && resetData.data) {
      void loadSlot(setResetData, () => fetchResetRadar({ forceRefresh: false, lang: nextLang }));
    }
  };

  const favoritedKeys = useMemo(() => new Set(favorites.map((f) => f.item_key)), [favorites]);
  const todayKey = useMemo(() => {
    void clockTick;
    return getLocalDateKey();
  }, [clockTick]);
  const todayClaimedKeys = useMemo(() => {
    const s = new Set<string>();
    for (const l of claimLogs) {
      if (!l.deleted_at && l.claim_date === todayKey) {
        s.add(l.claim_key);
      }
    }
    return s;
  }, [claimLogs, todayKey]);
  const claimBadgesMap = useMemo(() => {
    const m = new Map<string, ClaimBadgeItem>();
    for (const b of claimBadges) {
      if (!b.deleted_at) m.set(b.claim_key, b);
    }
    return m;
  }, [claimBadges]);
  const navIconByHost = useMemo(() => {
    const map = new Map<string, string>();
    const addCards = (list?: RadarCard[]) => {
      for (const c of list ?? []) {
        if (!c.url || !c.iconUrl) continue;
        const host = extractHostname(c.url);
        if (host && !map.has(host)) {
          map.set(host, c.iconUrl);
        }
      }
    };
    addCards(navData.data?.allCards);
    addCards(goBoard.data?.cards);
    addCards(goSearchState.cards);
    return map;
  }, [navData.data, goBoard.data, goSearchState.cards]);
  const savedRepoFavs = useMemo(
    () => favorites.filter((f) => f.item_type === 'repo'),
    [favorites]
  );
  const allTrendingMap = useMemo(() => {
    const map = new Map<string, TrendingRepoItem>();
    for (const item of trendingData.data?.items ?? []) {
      map.set(item.full_name.toLowerCase(), item);
    }
    return map;
  }, [trendingData.data]);

  // Active sub-tab raw pool
  const currentPoolCards = useMemo<RadarCard[]>(() => {
    const sub = subTabs[activeTab];
    switch (activeTab) {
      case 'deals':
        if (sub === 'raw') return rawPool.data?.cards ?? [];
        return sub === 'must_grab'
          ? (dealsMustGrab.data?.cards ?? [])
          : (dealsClues.data?.cards ?? []);
      case 'ai-cn': {
        const d = aiCn.data;
        if (!d) return [];
        if (sub === 'activities') return d.activities;
        if (sub === 'pricing') return d.pricing;
        return d.benefits;
      }
      case 'ai-global': {
        const d = aiGlobal.data;
        if (!d) return [];
        if (sub === 'activities') return d.activities;
        if (sub === 'pricing') return d.pricing;
        return d.benefits;
      }
      case 'cloud-cn':
        return cloudCn.data?.cards ?? [];
      case 'cloud-global':
        return cloudGlobal.data?.cards ?? [];
      case 'nav': {
        if (sub === 'go') {
          return goBoard.data?.cards ?? [];
        }
        const fuliAll = navData.data?.allCards ?? [];
        if (sub === 'favs') {
          const favCards = fuliAll.filter((c) => c.favKey && favoritedKeys.has(c.favKey));
          const presentKeys = new Set(favCards.map((c) => c.favKey).filter(Boolean));
          const extraSiteCards: RadarCard[] = favorites
            .filter((f) => f.item_type === 'site' && !presentKeys.has(f.item_key))
            .map((f) => {
              const goLabel = lang === 'zh' ? '全量导航' : 'Full Directory';
              return {
                id: `nav:fav:${f.item_key}`,
                title: f.title || f.url,
                badges: [{ text: goLabel, tone: 'blue' }],
                url: f.url,
                favKey: f.item_key,
                filterKeys: {},
                searchText: [f.title, f.url, f.source_site].filter(Boolean).join(' ').toLowerCase(),
              };
            });
          return [...favCards, ...extraSiteCards];
        }
        return fuliAll;
      }
      case 'trending':
        return (trendingData.data?.items ?? []).map((item) => trendingRepoToSearchCard(item, lang));
      case 'blog': {
        const all = blogData.data?.cards ?? [];
        if (sub === 'originals') return all.filter((c) => c.filterKeys.kind === 'originals');
        if (sub === 'guides') return all.filter((c) => c.filterKeys.kind === 'guides');
        return all;
      }
      case 'reset': {
        const all = resetData.data?.cards ?? [];
        if (sub === 'teaser' || sub === 'reset' || sub === 'card') {
          return all.filter((c) => c.filterKeys.kind === sub);
        }
        return all;
      }
      case 'rankings':
        return rankingsData.data ? rankingsToSearchCards(rankingsData.data, lang) : [];
      case 'bookmarks':
      case 'tab-stash':
      case 'tab-freezer':
      case 'notes':
      case 'saved':
      case 'wooden-fish':
      case 'weapon-forge':
      case 'gold-mines':
        return [];
    }
  }, [
    activeTab,
    subTabs,
    dealsClues.data,
    dealsMustGrab.data,
    rawPool.data,
    aiCn.data,
    aiGlobal.data,
    cloudCn.data,
    cloudGlobal.data,
    goBoard.data,
    navData.data,
    favorites,
    favoritedKeys,
    trendingData.data,
    lang,
    blogData.data,
    resetData.data,
    rankingsData.data,
  ]);

  const activeMeta = useMemo(() => {
    if (isLocalWorkspaceTab(activeTab)) {
      return { fetchedAt: null, loading: false, error: null };
    }
    const sub = subTabs[activeTab];
    if (activeTab === 'nav' && sub === 'go') {
      return {
        fetchedAt: goBoard.data?.fetchedAt ?? goMeta.data?.fetchedAt ?? null,
        loading: goMeta.loading || goBoard.loading,
        error: goMeta.error ?? goBoard.error ?? null,
      };
    }
    const slot: AsyncSlot<{ fetchedAt: number }> | undefined =
      activeTab === 'deals'
        ? sub === 'raw'
          ? rawPool
          : sub === 'ai_hotspots'
            ? aiHotspots
            : sub === 'must_grab'
              ? dealsMustGrab
              : dealsClues
        : activeTab === 'reset'
          ? resetData
          : activeTab === 'rankings'
            ? rankingsData
            : activeTab === 'ai-cn'
              ? aiCn
              : activeTab === 'ai-global'
                ? aiGlobal
                : activeTab === 'cloud-cn'
                  ? cloudCn
                  : activeTab === 'cloud-global'
                    ? cloudGlobal
                    : activeTab === 'trending'
                      ? trendingData
                      : activeTab === 'blog'
                        ? blogData
                        : navData;
    return {
      fetchedAt: slot?.data?.fetchedAt ?? null,
      loading: Boolean(slot?.loading),
      error: slot?.error ?? null,
    };
  }, [
    activeTab,
    subTabs,
    dealsClues,
    dealsMustGrab,
    aiHotspots,
    rawPool,
    resetData,
    rankingsData,
    aiCn,
    aiGlobal,
    cloudCn,
    cloudGlobal,
    goBoard,
    goMeta,
    navData,
    trendingData,
    blogData,
  ]);

  const resetTabFilterView = useCallback(() => {
    setCalendarOpen(false);
    setSearchState(null);
    setQuickFilter('');
    setDealCategory('all');
    setDealQuickMode('all');
    setDealsCluesPage(1);
    setAiHotspotsEntity('all');
    setRawPoolChannel('');
    setRawPoolStage('');
    setRawPoolHours(0);
    setRawPoolPage(1);
    setRawPoolCursor('');
    setRawPoolCursorStack({});
    setAiBenefitKind('all');
    setAiBoard('all');
    setCloudKind('all');
    setCloudStatus('all');
    setNavTag('all');
    setGoSubFilter('all');
    setTrendingLang('all');
    setBlogCategory('all');
    setBlogTag('all');
    setResetProduct('all');
    setResetStatus('all');
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }
  }, []);

  const handleSelectTab = (tab: MainTabId) => {
    resetTabFilterView();
    uiTouchedRef.current.activeTab = true;
    activeTabRef.current = tab;
    setActiveTab(tab);
    void saveUiPrefs(
      uiPrefsLoadedRef.current || uiTouchedRef.current.enabledTabs
        ? { enabledTabs: enabledTabsRef.current, activeTab: tab }
        : { activeTab: tab }
    );
  };

  const handleToggleEnabledTab = useCallback(
    (tabId: MainTabId) => {
      if (!uiPrefsLoadedRef.current) return;
      const currentEnabled = enabledTabsRef.current;
      const currentActive = activeTabRef.current;
      const res = toggleTabEnabled(currentEnabled, tabId, currentActive);
      if (!res.changed) return;
      uiTouchedRef.current.enabledTabs = true;
      enabledTabsRef.current = res.enabledTabs;
      activeTabRef.current = res.activeTab;
      setEnabledTabs(res.enabledTabs);
      if (res.activeTab !== currentActive) {
        uiTouchedRef.current.activeTab = true;
        resetTabFilterView();
        setActiveTab(res.activeTab);
      }
      void saveUiPrefs({
        enabledTabs: res.enabledTabs,
        activeTab: res.activeTab,
      });
    },
    [resetTabFilterView]
  );

  const handleMoveEnabledTab = useCallback((tabId: MainTabId, direction: 'up' | 'down') => {
    if (!uiPrefsLoadedRef.current) return;
    const prev = enabledTabsRef.current;
    const next = moveTabOrder(prev, tabId, direction);
    if (next === prev) return;
    uiTouchedRef.current.enabledTabs = true;
    enabledTabsRef.current = next;
    setEnabledTabs(next);
    void saveUiPrefs({
      enabledTabs: next,
      activeTab: activeTabRef.current,
    });
  }, []);

  const handleResetDefaultTabs = useCallback(() => {
    if (!uiPrefsLoadedRef.current) return;
    const currentActive = activeTabRef.current;
    const nextTabs = resetDefaultTabs();
    const nextActive = resolveActiveTab(currentActive, nextTabs);
    uiTouchedRef.current.enabledTabs = true;
    enabledTabsRef.current = nextTabs;
    activeTabRef.current = nextActive;
    setEnabledTabs(nextTabs);
    if (nextActive !== currentActive) {
      uiTouchedRef.current.activeTab = true;
      resetTabFilterView();
      setActiveTab(nextActive);
    }
    void saveUiPrefs({
      enabledTabs: nextTabs,
      activeTab: nextActive,
    });
  }, [resetTabFilterView]);

  const handleSelectAllTabs = useCallback(() => {
    if (!uiPrefsLoadedRef.current) return;
    const nextTabs = selectAllTabs();
    uiTouchedRef.current.enabledTabs = true;
    enabledTabsRef.current = nextTabs;
    setEnabledTabs(nextTabs);
    void saveUiPrefs({
      enabledTabs: nextTabs,
      activeTab: activeTabRef.current,
    });
  }, []);

  const handleSelectSubTab = (sub: string) => {
    const targetTab = activeTabRef.current;
    uiTouchedRef.current.subTabs.add(targetTab);
    setSubTabs((prev) => {
      const next = { ...prev, [targetTab]: sub };
      void saveUiPrefs(
        uiPrefsLoadedRef.current ? { activeSubTabs: next } : { activeSubTabs: { [targetTab]: sub } }
      );
      return next;
    });
    setQuickFilter('');
    setDealCategory('all');
    setDealQuickMode('all');
    setDealsCluesPage(1);
    setRawPoolChannel('');
    setRawPoolStage('');
    setRawPoolHours(0);
    setRawPoolPage(1);
    setRawPoolCursor('');
    setRawPoolCursorStack({});
    setAiBenefitKind('all');
    setAiBoard('all');
    setNavTag('all');
    setGoSubFilter('all');
    setTrendingLang('all');
    setBlogCategory('all');
    setBlogTag('all');
    setResetProduct('all');
    setResetStatus('all');
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }
  };

  const handleJumpToRawPool = useCallback(
    (rawQuery: string) => {
      const cleanQ = clampRawPoolQuery(rawQuery);
      const currentEnabled = enabledTabsRef.current;
      const nextEnabledTabs: MainTabId[] = currentEnabled.includes('deals')
        ? currentEnabled
        : [...currentEnabled, 'deals'];
      if (!currentEnabled.includes('deals')) {
        uiTouchedRef.current.enabledTabs = true;
        enabledTabsRef.current = nextEnabledTabs;
        setEnabledTabs(nextEnabledTabs);
      }
      uiTouchedRef.current.activeTab = true;
      uiTouchedRef.current.subTabs.add('deals');
      activeTabRef.current = 'deals';
      const nextSubTabs = { ...refreshCtxRef.current.subTabs, deals: 'raw' };
      setCalendarOpen(false);
      setSearchState(null);
      setActiveTab('deals');
      setSubTabs(nextSubTabs);
      void saveUiPrefs(
        uiPrefsLoadedRef.current || uiTouchedRef.current.enabledTabs
          ? {
              activeTab: 'deals',
              enabledTabs: nextEnabledTabs,
              activeSubTabs: { deals: 'raw' },
            }
          : {
              activeTab: 'deals',
              activeSubTabs: { deals: 'raw' },
            }
      );
      setRawPoolChannel('');
      setRawPoolStage('');
      setRawPoolHours(0);
      setRawPoolPage(1);
      setRawPoolCursor('');
      setRawPoolCursorStack({});
      setQuickFilter(cleanQ);
      setDebouncedRawQuery(cleanQ);
      if (scrollContainerRef.current) {
        scrollContainerRef.current.scrollTop = 0;
      }
    },
    []
  );

  const handleEngineChange = (eng: SearchEngineId) => {
    uiTouchedRef.current.searchEngine = true;
    setSearchEngine(eng);
    void saveUiPrefs({ searchEngine: eng });
  };

  const handleDealSortChange = (nextSort: string) => {
    const mode = nextSort as DealSortMode;
    uiTouchedRef.current.dealSort = true;
    setDealSort(mode);
    setDealsCluesPage(1);
    void saveUiPrefs({ dealSort: mode });
  };

  const handleBlogSortChange = (nextSort: string) => {
    const mode = nextSort as BlogSortMode;
    uiTouchedRef.current.blogSort = true;
    setBlogSort(mode);
    void saveUiPrefs({ blogSort: mode });
  };

  const handleTrendingSortChange = (nextSort: string) => {
    const mode = nextSort as TrendingSortMode;
    uiTouchedRef.current.trendingSort = true;
    setTrendingSort(mode);
    void saveUiPrefs({ trendingSort: mode });
  };

  const enterOverlaySearch = (nextState: SearchState) => {
    setCalendarOpen(false);
    if (!searchState && scrollContainerRef.current) {
      savedScrollTopRef.current = scrollContainerRef.current.scrollTop;
    }
    setSearchState(nextState);
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }
  };

  const handleClearSearch = () => {
    if (searchState?.mode === 'pool' || searchState?.mode === 'penetrate') {
      setMainQuery('');
    } else if (searchState?.mode === 'github') {
      setGithubQuery('');
    }
    setSearchState(null);
    requestAnimationFrame(() => {
      if (scrollContainerRef.current) {
        scrollContainerRef.current.scrollTop = savedScrollTopRef.current;
      }
    });
  };

  const handleToggleSearchCollapsed = () => {
    uiTouchedRef.current.searchCollapsed = true;
    setSearchCollapsed((prev) => {
      const next = !prev;
      void saveUiPrefs({ searchCollapsed: next });
      return next;
    });
  };

  const handleToggleTabsCollapsed = () => {
    uiTouchedRef.current.tabsCollapsed = true;
    setTabsCollapsed((prev) => {
      const next = !prev;
      void saveUiPrefs({ tabsCollapsed: next });
      return next;
    });
  };

  const handleToggleFiltersCollapsed = () => {
    uiTouchedRef.current.filtersCollapsed = true;
    setFiltersCollapsed((prev) => {
      const next = !prev;
      void saveUiPrefs({ filtersCollapsed: next });
      return next;
    });
  };

  const resolveFreshJwt = useCallback(async (): Promise<string | null> => {
    const token = await getValidAccessToken();
    const current = await loadAuthSession();
    setAuthSession((prev) => {
      if (prev?.access_token === current?.access_token) return prev;
      return current;
    });
    return token;
  }, []);

  const runDeepSearch = async (
    query: string,
    tokenOverride?: string,
    accessTokenOverride?: string
  ) => {
    const q = query.trim();
    if (!q) return;
    const effToken = (tokenOverride ?? radarToken).trim();

    enterOverlaySearch({
      mode: 'penetrate',
      query: q,
      loading: true,
    });

    try {
      const effectiveJwt =
        accessTokenOverride !== undefined
          ? accessTokenOverride || undefined
          : (await resolveFreshJwt()) ?? undefined;
      const data = await searchRawPools(q, effToken, {
        limit: 25,
        accessToken: effectiveJwt,
      });

      if (data.mode === 'public') {
        try {
          const publicRaw = await fetchRawPool({
            query: q,
            limit: RAW_POOL_PAGE_SIZE,
            lang,
          });
          setSearchState({
            mode: 'penetrate',
            query: q,
            loading: false,
            data,
            publicRawCards: publicRaw.cards,
            publicRawTotal: publicRaw.total,
          });
        } catch (rawErr) {
          setSearchState({
            mode: 'penetrate',
            query: q,
            loading: false,
            data,
            publicRawError:
              rawErr instanceof Error ? rawErr.message : 'Public raw pool unavailable',
          });
        }
        return;
      }

      setSearchState({
        mode: 'penetrate',
        query: q,
        loading: false,
        data,
      });
    } catch (err) {
      const isAuth = err instanceof RadarAuthError;
      const msg = err instanceof Error ? err.message : 'Deep search failed';
      setSearchState({
        mode: 'penetrate',
        query: q,
        loading: false,
        authError: isAuth,
        error: msg,
      });
    }
  };

  const handleSaveRadarSettings = (token: string, operator: string) => {
    const cleanToken = token.trim();
    const cleanOp = operator.trim() || 'operator';
    uiTouchedRef.current.radarToken = true;
    uiTouchedRef.current.operatorName = true;
    setRadarToken(cleanToken);
    setOperatorName(cleanOp);
    void saveRadarApiSettings({ token: cleanToken, operator: cleanOp });
    if (searchState?.mode === 'penetrate' && cleanToken) {
      void runDeepSearch(searchState.query, cleanToken);
    }
  };

  const handleUpdateDeepMarks = (signalId: number, marks: SearchHitMark[]) => {
    setSearchState((prev) => {
      if (!prev || prev.mode !== 'penetrate' || !prev.data) return prev;
      const nextLayers = { ...prev.data.layers };
      const markedSignals = new Set<number>();

      (['raw_signals', 'primary_filtered_pool', 'classified_pool'] as PoolLayerKey[]).forEach(
        (key) => {
          const layer = nextLayers[key];
          if (!layer) return;
          const updatedRows = layer.rows.map((r) =>
            r.signal_id === signalId ? { ...r, marks } : r
          );
          updatedRows.forEach((r) => {
            if (r.marks.length > 0) markedSignals.add(r.signal_id);
          });
          nextLayers[key] = { ...layer, rows: updatedRows };
        }
      );

      return {
        ...prev,
        data: {
          ...prev.data,
          marked_total: markedSignals.size,
          layers: nextLayers,
        },
      };
    });
  };

  const handleManualCheckUpdate = async () => {
    setUpdateChecking(true);
    setUpdateStatusNote(null);
    try {
      const info = await checkExtensionUpdate({ forceRefresh: true });
      if (!info) {
        setUpdateStatusNote('error');
        return;
      }
      uiTouchedRef.current.updateInfo = true;
      setUpdateInfo(info);
      if (info.hasUpdate) {
        uiTouchedRef.current.dismissedUpdateVersion = true;
        await dismissUpdateVersion('');
        setDismissedUpdateVersion('');
        setUpdateStatusNote('found');
      } else {
        setUpdateStatusNote('latest');
      }
    } catch {
      setUpdateStatusNote('error');
    } finally {
      setUpdateChecking(false);
    }
  };

  const handleApplyOrOpenUpdate = () => {
    if (!updateInfo) return;
    if (updateInfo.cwsPendingVersion && typeof chrome !== 'undefined' && chrome.runtime?.reload) {
      chrome.runtime.reload();
      return;
    }
    openExternalUrl(
      updateInfo.isCws
        ? updateInfo.storeUrl
        : updateInfo.downloadUrl || updateInfo.releaseUrl
    );
  };

  const handleDismissUpdate = () => {
    if (!updateInfo?.latestVersion) return;
    uiTouchedRef.current.dismissedUpdateVersion = true;
    setDismissedUpdateVersion(updateInfo.latestVersion);
    void dismissUpdateVersion(updateInfo.latestVersion);
  };

  const handleLogin = async (provider: AuthProvider) => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      const session = await loginWithProvider(provider);
      uiTouchedRef.current.authSession = true;
      setAuthSession(session);
      if (session.user.display_name) {
        uiTouchedRef.current.operatorName = true;
        setOperatorName(session.user.display_name);
        void saveRadarApiSettings({ operator: session.user.display_name });
      }
      void runCloudFavoriteSync(session.access_token);
      void runCloudClaimsSync(session.access_token);
      if (searchState?.mode === 'penetrate') {
        void runDeepSearch(searchState.query, undefined, session.access_token);
      }
    } catch (err) {
      if (err instanceof AuthBackendUnavailableError) {
        setAuthError(t(lang, 'authBackendNotReady'));
      } else if (err instanceof AuthCancelledError) {
        setAuthError(t(lang, 'authCancelled'));
      } else {
        setAuthError(err instanceof Error ? err.message : 'Sign-in failed');
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handleToggleFavoriteCard = async (card: RadarCard) => {
    const key = card.favKey || (card.url ? normalizeSiteKey(card.url, card.navSiteId) : '');
    if (!key) return;
    const itemType: FavoriteItem['item_type'] = key.startsWith('repo:')
      ? 'repo'
      : key.startsWith('deal:')
        ? 'deal'
        : key.startsWith('post:')
          ? 'post'
          : 'site';
    const sourceSite =
      itemType === 'repo'
        ? 'trending.lalyvip.com'
        : itemType === 'post'
          ? 'halo.lalyvip.com'
          : key.startsWith('deal:reset:')
            ? 'lalyvip.com/reset'
            : key.startsWith('deal:ai:cn:')
              ? 'ai.lalyvip.com'
              : key.startsWith('deal:ai:global:')
                ? 'aiglobal.lalyvip.com'
                : key.startsWith('deal:cloud:')
                  ? 'cloud.lalyvip.com'
                  : itemType === 'deal'
                    ? 'deal.lalyvip.com'
                    : 'lalyvip.com';

    const jwt = authSessionRef.current ? (await resolveFreshJwt()) ?? undefined : undefined;
    const res = await toggleFavoriteItem(
      {
        item_key: key,
        item_type: itemType,
        source_site: sourceSite,
        title: card.title,
        url: card.url || '',
        meta:
          typeof card.navSiteId === 'number'
            ? { nav_site_id: card.navSiteId }
            : itemType === 'repo'
              ? { full_name: card.title, stars: card.score }
              : {
                  source_tab: card.claimSourceTab || activeTab,
                  vendor: card.vendor || '',
                  summary: (card.summary || card.metaLine || '').slice(0, 220),
                  badges: card.badges.slice(0, 3).map((b) => b.text),
                },
      },
      jwt,
      Boolean(authSessionRef.current)
    );
    uiTouchedRef.current.favorites = true;
    setFavorites(res.items);

    if (typeof card.navSiteId === 'number') {
      const sid = String(card.navSiteId);
      const nextIds = res.favorited
        ? Array.from(new Set([...navSiteFavIds, sid])).sort()
        : navSiteFavIds.filter((id) => id !== sid);
      uiTouchedRef.current.navSiteFavIds = true;
      setNavSiteFavIds(nextIds);
      void saveNavSiteFavIds(nextIds);
    }
  };

  const handleToggleFavoriteRepo = async (repo: RepoTogglePayload) => {
    const key = normalizeRepoKey(repo.full_name);
    const jwt = authSessionRef.current ? (await resolveFreshJwt()) ?? undefined : undefined;
    const res = await toggleFavoriteItem(
      {
        item_key: key,
        item_type: 'repo',
        source_site: 'trending.lalyvip.com',
        title: repo.full_name,
        url: repo.html_url,
        meta: {
          full_name: repo.full_name,
          stars: repo.stars,
          language: repo.language,
          description: repo.description,
        },
      },
      jwt,
      Boolean(authSessionRef.current)
    );
    uiTouchedRef.current.favorites = true;
    setFavorites(res.items);
  };

  const favoritedUrlSet = useMemo(() => {
    const set = new Set<string>();
    for (const fav of favorites) {
      if (fav.url) {
        const key = normalizeUrlForBookmarkMatch(fav.url);
        if (key) set.add(key);
      }
    }
    return set;
  }, [favorites]);

  const handleToggleUrlFavorite = async (item: {
    title: string;
    url: string;
    sourceTab: 'bookmarks' | 'tab-stash' | 'tab-freezer';
  }) => {
    const key = normalizeBookmarkFavoriteKey(item.url);
    if (!key) return;
    const host = extractHostname(item.url) || 'chrome-bookmarks';
    const jwt = authSessionRef.current ? (await resolveFreshJwt()) ?? undefined : undefined;
    const res = await toggleFavoriteItem(
      {
        item_key: key,
        item_type: 'site',
        source_site: host,
        title: item.title || host,
        url: item.url,
        meta: {
          source_tab: item.sourceTab,
        },
      },
      jwt,
      Boolean(authSessionRef.current)
    );
    uiTouchedRef.current.favorites = true;
    setFavorites(res.items);
  };

  const handleEnsureUrlFavorite = async (item: {
    title: string;
    url: string;
    sourceTab: 'bookmarks' | 'tab-stash' | 'tab-freezer';
  }) => {
    const matchKey = normalizeUrlForBookmarkMatch(item.url);
    if (!matchKey || favoritedUrlSet.has(matchKey)) return;
    await handleToggleUrlFavorite(item);
  };

  const handleAutoStampCard = useCallback(
    async (card: RadarCard) => {
      const jwt = authSessionRef.current ? (await resolveFreshJwt()) ?? undefined : undefined;
      const res = await stampClaim(card, {
        dateKey: getLocalDateKey(),
        sourceTab: activeTab,
        accessToken: jwt,
        authenticated: Boolean(authSessionRef.current),
      });
      uiTouchedRef.current.claims = true;
      setClaimLogs(res.logs);
      setClaimBadges(res.badges);
    },
    [activeTab, resolveFreshJwt]
  );

  const handleToggleTodayStamp = useCallback(
    async (card: RadarCard) => {
      const key = deriveClaimKey(card);
      if (!key) return;
      const today = getLocalDateKey();
      const jwt = authSessionRef.current ? (await resolveFreshJwt()) ?? undefined : undefined;
      if (todayClaimedKeys.has(key)) {
        const res = await unstampClaim(key, today, {
          accessToken: jwt,
          authenticated: Boolean(authSessionRef.current),
        });
        uiTouchedRef.current.claims = true;
        setClaimLogs(res.logs);
        setClaimBadges(res.badges);
      } else {
        const res = await stampClaim(card, {
          dateKey: today,
          sourceTab: activeTab,
          accessToken: jwt,
          authenticated: Boolean(authSessionRef.current),
        });
        uiTouchedRef.current.claims = true;
        setClaimLogs(res.logs);
        setClaimBadges(res.badges);
      }
    },
    [activeTab, resolveFreshJwt, todayClaimedKeys]
  );

  const handleTogglePermanentBadge = useCallback(
    async (card: RadarCard) => {
      const key = deriveClaimKey(card);
      if (!key) return;
      const curPerm = claimBadgesMap.get(key)?.badge_mode === 'permanent';
      const jwt = authSessionRef.current ? (await resolveFreshJwt()) ?? undefined : undefined;
      const res = await setClaimBadgeMode(
        {
          claim_key: key,
          source_tab: deriveClaimSourceTab(card, activeTab),
          title: card.title,
          vendor: card.vendor || '',
          url: card.url || '',
        },
        curPerm ? 'daily' : 'permanent',
        { accessToken: jwt, authenticated: Boolean(authSessionRef.current) }
      );
      uiTouchedRef.current.claims = true;
      setClaimLogs(res.logs);
      setClaimBadges(res.badges);
    },
    [activeTab, claimBadgesMap, resolveFreshJwt]
  );

  const handleUnstampByKey = useCallback(
    async (claimKey: string, dateKey: string) => {
      const jwt = authSessionRef.current ? (await resolveFreshJwt()) ?? undefined : undefined;
      const res = await unstampClaim(claimKey, dateKey, {
        accessToken: jwt,
        authenticated: Boolean(authSessionRef.current),
      });
      uiTouchedRef.current.claims = true;
      setClaimLogs(res.logs);
      setClaimBadges(res.badges);
    },
    [resolveFreshJwt]
  );

  const handleTogglePermanentByMeta = useCallback(
    async (target: ClaimBadgeTarget, currentlyPermanent: boolean) => {
      const jwt = authSessionRef.current ? (await resolveFreshJwt()) ?? undefined : undefined;
      const res = await setClaimBadgeMode(
        target,
        currentlyPermanent ? 'daily' : 'permanent',
        { accessToken: jwt, authenticated: Boolean(authSessionRef.current) }
      );
      uiTouchedRef.current.claims = true;
      setClaimLogs(res.logs);
      setClaimBadges(res.badges);
    },
    [resolveFreshJwt]
  );

  const handleRemoveSavedFavorite = async (item: FavoriteItem) => {
    const jwt = authSessionRef.current ? (await resolveFreshJwt()) ?? undefined : undefined;
    const res = await toggleFavoriteItem(
      {
        item_key: item.item_key,
        item_type: item.item_type,
        source_site: item.source_site,
        title: item.title,
        url: item.url,
        meta: item.meta,
      },
      jwt,
      Boolean(authSessionRef.current)
    );
    uiTouchedRef.current.favorites = true;
    setFavorites(res.items);

    const navSiteId = item.meta?.nav_site_id;
    if (navSiteId !== undefined && navSiteId !== null) {
      const sid = String(navSiteId);
      const nextIds = navSiteFavIds.filter((id) => id !== sid);
      uiTouchedRef.current.navSiteFavIds = true;
      setNavSiteFavIds(nextIds);
      void saveNavSiteFavIds(nextIds);
    }
  };

  const handleLogout = async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      await logoutAuthSession();
      uiTouchedRef.current.authSession = true;
      setAuthSession(null);
      if (searchState?.mode === 'penetrate') {
        void runDeepSearch(searchState.query, undefined, '');
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handleRefreshAuth = async () => {
    if (!authSession) return;
    setAuthBusy(true);
    setAuthError(null);
    try {
      const activeSession =
        authSession.expires_at - Date.now() > 60_000
          ? authSession
          : await refreshAuthSession(authSession);
      const user = await fetchAuthMe(activeSession.access_token);
      const updated: AuthSession = { ...activeSession, user };
      await saveAuthSession(updated);
      setAuthSession(updated);
    } catch (err) {
      if (err instanceof AuthBackendUnavailableError) {
        setAuthError(t(lang, 'authBackendNotReady'));
      } else {
        setAuthError(err instanceof Error ? err.message : 'Refresh failed');
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handleMainSearch = () => {
    const q = mainQuery.trim();
    if (!q) return;

    if (searchEngine === 'penetrate') {
      void runDeepSearch(q);
      return;
    }

    if (searchEngine !== 'pool') {
      const url = buildExternalSearchUrl(searchEngine, q);
      if (url) openExternalUrl(url);
      return;
    }

    const tabLabel = MAIN_TAB_LABELS[lang][activeTab];

    if (activeTab === 'nav') {
      const fuliLocal = (navData.data?.allCards ?? []).filter((c) =>
        matchesNavTokens(c.searchText, q)
      );
      if (isSlotStale(navData, CACHE_TTL_MS) && !navData.loading) {
        void loadSlot(setNavData, () => fetchNavBootstrap({ forceRefresh: false, lang }));
      }
      enterOverlaySearch({
        mode: 'pool',
        query: q,
        cards: mergeNavSearchResults(fuliLocal, [], lang).allCards,
        sourceLabel: tabLabel,
      });
      void searchGoNav(q, { limit: GO_SEARCH_LIMIT, lang })
        .then((res) => {
          setSearchState((prev) =>
            prev && prev.mode === 'pool' && prev.query === q
              ? {
                  ...prev,
                  cards: mergeNavSearchResults(fuliLocal, res.cards, lang).allCards,
                  notice: undefined,
                }
              : prev
          );
        })
        .catch(() => {
          setSearchState((prev) =>
            prev && prev.mode === 'pool' && prev.query === q
              ? { ...prev, notice: t(lang, 'navGoDegradedBusy') }
              : prev
          );
        });
      return;
    }

    const needle = normalizeSearch(q);
    const matched = currentPoolCards.filter((c) => c.searchText.includes(needle));
    const ordered = activeTab === 'deals' ? sortDealCards(matched, dealSort) : matched;
    enterOverlaySearch({
      mode: 'pool',
      query: q,
      cards: ordered,
      sourceLabel: tabLabel,
    });
    if (activeTab === 'deals' && subTabs.deals === 'clues') {
      void fetchDeals('clues', {
        query: q,
        sort: dealSort,
        quickMode: dealQuickMode,
        lang,
        forceRefresh: true,
        limit: DEALS_PAGE_SIZE,
      })
        .then((res) => {
          setSearchState((prev) =>
            prev && prev.mode === 'pool' && prev.query === q
              ? {
                  ...prev,
                  cards: dealSort === 'expires' ? sortDealCards(res.cards, 'expires') : res.cards,
                }
              : prev
          );
        })
        .catch(() => {
          // Keep instant local matches if live search query fails
        });
    } else if (activeTab === 'deals' && subTabs.deals === 'raw') {
      void fetchRawPool({
        query: q,
        limit: RAW_POOL_PAGE_SIZE,
        lang,
      })
        .then((res) => {
          setSearchState((prev) =>
            prev && prev.mode === 'pool' && prev.query === q
              ? { ...prev, cards: res.cards }
              : prev
          );
        })
        .catch(() => {
          // Keep local matches on rate-limit
        });
    }
  };

  const runGithubSearch = async (query: string, page = 1) => {
    const q = query.trim();
    if (q.length < 2) {
      enterOverlaySearch({
        mode: 'github',
        query: q,
        total: 0,
        page: 1,
        pages: 1,
        items: [],
        loading: false,
        loadingMore: false,
        error: t(lang, 'githubMinChars'),
      });
      return;
    }

    if (page === 1) {
      enterOverlaySearch({
        mode: 'github',
        query: q,
        total: 0,
        page: 1,
        pages: 1,
        items: [],
        loading: true,
        loadingMore: false,
      });
    } else {
      setSearchState((prev) =>
        prev && prev.mode === 'github' ? { ...prev, loadingMore: true, error: undefined } : prev
      );
    }

    try {
      const res = await searchGithubFederated(q, { page, limit: 30, full: true });
      setSearchState((prev) => {
        const prevItems = prev && prev.mode === 'github' && page > 1 ? prev.items : [];
        return {
          mode: 'github',
          query: q,
          total: res.total,
          page: res.page,
          pages: res.pages,
          items: [...prevItems, ...res.items],
          loading: false,
          loadingMore: false,
        };
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'GitHub search failed';
      setSearchState((prev) =>
        prev && prev.mode === 'github'
          ? { ...prev, loading: false, loadingMore: false, error: msg }
          : prev
      );
    }
  };

  const filteredTrendingItems = useMemo<TrendingRepoItem[]>(() => {
    const items = trendingData.data?.items ?? [];
    const q = normalizeSearch(quickFilter);
    const filtered = items.filter((item) => {
      if (trendingLang !== 'all' && item.language !== trendingLang) return false;
      if (q && !item.searchText.includes(q)) return false;
      return true;
    });
    return sortTrendingRepos(filtered, trendingSort);
  }, [trendingData.data, quickFilter, trendingLang, trendingSort]);

  const isNavFederatedSearchActive =
    activeTab === 'nav' && subTabs.nav !== 'favs' && quickFilter.trim().length >= 1;

  const navFederatedSearch = useMemo(() => {
    if (!isNavFederatedSearchActive) {
      return { goCards: [], fuliCards: [], allCards: [], totalCount: 0 };
    }
    const q = quickFilter.trim();
    const localFuli = (navData.data?.allCards ?? []).filter((card) => {
      if (subTabs.nav !== 'go' && navTag !== 'all' && !(card.filterKeys.tags ?? []).includes(navTag)) {
        return false;
      }
      return matchesNavTokens(card.searchText, q);
    });
    const remoteGo = goSearchState.query === q ? goSearchState.cards : [];
    return mergeNavSearchResults(localFuli, remoteGo, lang);
  }, [
    isNavFederatedSearchActive,
    quickFilter,
    navData.data,
    subTabs.nav,
    navTag,
    goSearchState.query,
    goSearchState.cards,
    lang,
  ]);

  const filteredAiHotspots = useMemo(() => {
    const list = aiHotspots.data?.items ?? [];
    const q = normalizeSearch(quickFilter);
    return list.filter((item) => {
      if (aiHotspotsEntity !== 'all' && item.entity !== aiHotspotsEntity) {
        return false;
      }
      if (q && !item.searchText.includes(q)) {
        return false;
      }
      return true;
    });
  }, [aiHotspots.data?.items, aiHotspotsEntity, quickFilter]);

  // Filtered + sorted cards for current Tab + SubTab + Chips + QuickFilter
  const filteredCards = useMemo<RadarCard[]>(() => {
    const q = normalizeSearch(quickFilter);
    const sub = subTabs[activeTab];

    if (
      activeTab === 'deals' &&
      sub === 'clues' &&
      dealsClues.data?.querySignature === dealsCluesQuerySig
    ) {
      const serverFiltered =
        q && q !== debouncedDealQuery
          ? currentPoolCards.filter((card) => card.searchText.includes(q))
          : currentPoolCards;
      return dealSort === 'expires'
        ? sortDealCards(serverFiltered, 'expires')
        : serverFiltered;
    }

    if (
      activeTab === 'deals' &&
      sub === 'raw' &&
      rawPool.data?.querySignature === rawPoolQuerySig
    ) {
      return currentPoolCards;
    }

    if (activeTab === 'nav' && sub === 'go' && !q) {
      return goBoard.data?.cards ?? [];
    }

    const filtered = currentPoolCards.filter((card) => {
      if (activeTab === 'deals') {
        if (sub !== 'raw' && dealCategory !== 'all' && card.filterKeys.category !== dealCategory) {
          return false;
        }
      } else if (activeTab === 'ai-cn' || activeTab === 'ai-global') {
        if (sub === 'benefits' && aiBenefitKind !== 'all') {
          if (aiBenefitKind === 'daily' && !card.filterKeys.daily) return false;
          if (aiBenefitKind !== 'daily' && card.filterKeys.kind !== aiBenefitKind) return false;
        }
        if (aiBoard !== 'all' && !(card.filterKeys.boards ?? []).includes(aiBoard)) return false;
      } else if (activeTab === 'cloud-cn' || activeTab === 'cloud-global') {
        if (cloudKind !== 'all' && card.filterKeys.kind !== cloudKind) return false;
        if (cloudStatus !== 'all' && card.filterKeys.status !== cloudStatus) return false;
      } else if (activeTab === 'nav') {
        if (sub !== 'go' && navTag !== 'all' && !(card.filterKeys.tags ?? []).includes(navTag)) {
          return false;
        }
        return matchesNavTokens(card.searchText, quickFilter);
      } else if (activeTab === 'blog') {
        if (blogCategory !== 'all' && !(card.filterKeys.boards ?? []).includes(blogCategory)) {
          return false;
        }
        if (blogTag !== 'all' && !(card.filterKeys.tags ?? []).includes(blogTag)) {
          return false;
        }
      } else if (activeTab === 'reset') {
        if (resetProduct !== 'all' && card.filterKeys.category !== resetProduct) return false;
        if (resetStatus !== 'all' && card.filterKeys.status !== resetStatus) return false;
      }

      if (q && !card.searchText.includes(q)) return false;
      return true;
    });

    if (activeTab === 'deals' && sub !== 'raw') {
      return sortDealCards(filtered, dealSort);
    }
    if (activeTab === 'blog') {
      return sortBlogCards(filtered, blogSort);
    }
    return filtered;
  }, [
    activeTab,
    subTabs,
    currentPoolCards,
    dealsClues.data?.querySignature,
    dealsCluesQuerySig,
    rawPool.data?.querySignature,
    rawPoolQuerySig,
    debouncedDealQuery,
    goBoard.data?.cards,
    quickFilter,
    dealCategory,
    dealSort,
    aiBenefitKind,
    aiBoard,
    cloudKind,
    cloudStatus,
    navTag,
    blogCategory,
    blogTag,
    blogSort,
    resetProduct,
    resetStatus,
  ]);

  const filterConfig = useMemo(() => {
    const sub = subTabs[activeTab];

    if (activeTab === 'deals') {
      const subTabsList: SubTabOption[] = [
        {
          key: 'clues',
          label: t(lang, 'dealsCluesTab'),
          count: dealsClues.data?.totalCount,
        },
        {
          key: 'ai_hotspots',
          label: t(lang, 'dealsAiHotspotsTab'),
          count: aiHotspots.data?.badgeCount ?? aiHotspots.data?.items.length,
        },
        {
          key: 'raw',
          label: t(lang, 'dealsRawTab'),
          count: rawPool.data?.meta.total ?? dealsClues.data?.rawPoolTotal,
        },
        {
          key: 'must_grab',
          label: t(lang, 'dealsMustGrabTab'),
          count: dealsMustGrab.data?.totalCount,
        },
      ];

      if (sub === 'ai_hotspots') {
        const entityCounts = new Map<string, number>();
        for (const item of aiHotspots.data?.items ?? []) {
          if (!item.entity) continue;
          entityCounts.set(item.entity, (entityCounts.get(item.entity) ?? 0) + 1);
        }
        const entityChips: FilterChip[] = Array.from(entityCounts.entries())
          .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
          .map(([entity, count]) => ({
            key: entity,
            label: entity,
            count,
          }));
        const hoursOptions: SortOption[] = [
          { key: '24', label: t(lang, 'aiHotspotsHours24') },
          { key: '48', label: t(lang, 'aiHotspotsHours48') },
          { key: '72', label: t(lang, 'aiHotspotsHours72') },
          { key: '168', label: t(lang, 'aiHotspotsHours168') },
        ];
        return {
          subTabs: subTabsList,
          activeSubTab: 'ai_hotspots',
          onSelectSubTab: handleSelectSubTab,
          sortOptions: hoursOptions,
          activeSort: String(aiHotspotsHours),
          onSelectSort: (val: string) => {
            const parsed = Number(val);
            if (parsed === 24 || parsed === 48 || parsed === 72 || parsed === 168) {
              setAiHotspotsHours(parsed);
            }
          },
          primaryChips: entityChips,
          activePrimary: aiHotspotsEntity,
          onSelectPrimary: setAiHotspotsEntity,
          primaryAllLabel: t(lang, 'allLabel'),
          primaryAllCount: aiHotspots.data?.items.length,
          quickPlaceholder: t(lang, 'aiHotspotsPlaceholder'),
        };
      }

      if (sub === 'raw') {
        const byChannel = rawPool.data?.meta.by_channel;
        const channelChips: FilterChip[] = RAW_POOL_CHANNELS.map((ch) => ({
          key: ch,
          label: getRawPoolChannelLabel(ch, lang),
          count:
            byChannel && typeof byChannel[ch] === 'number'
              ? byChannel[ch]
              : (rawPool.data?.cards ?? []).filter((c) => c.filterKeys.status === ch).length,
        }));
        const stageChips: FilterChip[] = [
          {
            key: 'raw_only',
            label: t(lang, 'rawPoolStageRawOnly'),
            count: rawPool.data?.meta.raw_only_total ?? 0,
          },
          {
            key: 'refined',
            label: t(lang, 'rawPoolStageRefined'),
            count: rawPool.data?.meta.refined_total ?? 0,
          },
        ];
        const hoursOptions: SortOption[] = [
          { key: '0', label: t(lang, 'rawPoolHoursAll') },
          { key: '24', label: t(lang, 'rawPoolHours24') },
          { key: '72', label: t(lang, 'rawPoolHours72') },
          { key: '168', label: t(lang, 'rawPoolHours168') },
          { key: '720', label: t(lang, 'rawPoolHours720') },
        ];
        return {
          subTabs: subTabsList,
          activeSubTab: 'raw',
          onSelectSubTab: handleSelectSubTab,
          sortOptions: hoursOptions,
          activeSort: String(rawPoolHours),
          onSelectSort: (val: string) => {
            setRawPoolPage(1);
            setRawPoolCursor('');
            setRawPoolCursorStack({});
            setRawPoolHours(Number(val) as RawPoolHours);
          },
          primaryChips: channelChips,
          activePrimary: rawPoolChannel || 'all',
          onSelectPrimary: (k: string) => {
            setRawPoolPage(1);
            setRawPoolCursor('');
            setRawPoolCursorStack({});
            setRawPoolChannel(k === 'all' ? '' : (k as RawPoolChannel));
          },
          primaryAllLabel: t(lang, 'rawPoolAllChannels'),
          primaryAllCount: rawPool.data?.total ?? rawPool.data?.meta.total,
          secondaryChips: stageChips,
          activeSecondary: rawPoolStage || 'all',
          onSelectSecondary: (k: string) => {
            setRawPoolPage(1);
            setRawPoolCursor('');
            setRawPoolCursorStack({});
            setRawPoolStage(k === 'all' ? '' : (k as RawPoolStage));
          },
          secondaryLabel: t(lang, 'rawPoolStagePrefix'),
          quickPlaceholder: t(lang, 'rawPoolPlaceholder'),
        };
      }

      const activeData = sub === 'must_grab' ? dealsMustGrab.data : dealsClues.data;
      const sortLabels = DEAL_SORT_LABELS[lang];
      const sortOptions: SortOption[] = [
        { key: 'newest', label: sortLabels.newest },
        { key: 'score', label: sortLabels.score },
        { key: 'expires', label: sortLabels.expires },
        { key: 'server', label: sortLabels.server },
      ];
      const quickChips: FilterChip[] | undefined =
        sub === 'clues'
          ? [
              { key: 'freebie', label: t(lang, 'dealQuickFreebie'), count: 0 },
              { key: 'social', label: t(lang, 'dealQuickSocial'), count: 0 },
              { key: 'has_code', label: t(lang, 'dealQuickHasCode'), count: 0 },
            ]
          : undefined;
      return {
        subTabs: subTabsList,
        activeSubTab: sub,
        onSelectSubTab: handleSelectSubTab,
        sortOptions,
        activeSort: dealSort,
        onSelectSort: handleDealSortChange,
        primaryChips: activeData?.categoryChips ?? [],
        activePrimary: dealCategory,
        onSelectPrimary: (k: string) => {
          setDealsCluesPage(1);
          setDealCategory(k);
        },
        primaryAllLabel: t(lang, 'allCategories'),
        primaryAllCount: activeData?.totalCount,
        secondaryChips: quickChips,
        activeSecondary: dealQuickMode === 'all' ? 'all' : dealQuickMode,
        onSelectSecondary: (k: string) => {
          setDealsCluesPage(1);
          setDealQuickMode(k === 'all' ? 'all' : (k as DealQuickMode));
        },
        secondaryLabel: t(lang, 'dealQuickPrefix'),
        quickPlaceholder: t(lang, 'quickPlaceholderDeals'),
      };
    }

    if (activeTab === 'ai-cn' || activeTab === 'ai-global') {
      const data = activeTab === 'ai-cn' ? aiCn.data : aiGlobal.data;
      const aiSub = (sub as AiSubTab) || 'benefits';
      const subTabsList: SubTabOption[] = [
        { key: 'benefits', label: lang === 'zh' ? '福利' : 'Benefits', count: data?.benefits.length },
        {
          key: 'activities',
          label: lang === 'zh' ? '活动' : 'Promos',
          count: data?.activities.length,
        },
        { key: 'pricing', label: lang === 'zh' ? '价格' : 'Pricing', count: data?.pricing.length },
      ];
      const benefitKindChips: FilterChip[] = data
        ? [
            {
              key: 'daily',
              label: lang === 'zh' ? '每日可领' : 'Daily',
              count: data.benefitCounts.daily,
            },
            {
              key: 'free',
              label: lang === 'zh' ? '免费额度' : 'Free Tier',
              count: data.benefitCounts.free,
            },
            {
              key: 'new',
              label: lang === 'zh' ? '新客福利' : 'New User',
              count: data.benefitCounts.new,
            },
            {
              key: 'education',
              label: lang === 'zh' ? '教育福利' : 'Education',
              count: data.benefitCounts.education,
            },
          ]
        : [];
      const boards = data?.boardChips[aiSub] ?? [];

      return {
        subTabs: subTabsList,
        activeSubTab: aiSub,
        onSelectSubTab: handleSelectSubTab,
        primaryChips: aiSub === 'benefits' ? benefitKindChips : boards,
        activePrimary: aiSub === 'benefits' ? aiBenefitKind : aiBoard,
        onSelectPrimary: (k: string) =>
          aiSub === 'benefits' ? setAiBenefitKind(k as BenefitKindFilter) : setAiBoard(k),
        primaryAllLabel: aiSub === 'benefits' ? t(lang, 'allBenefits') : t(lang, 'allBoards'),
        primaryAllCount:
          aiSub === 'benefits'
            ? data?.benefitCounts.all
            : aiSub === 'activities'
              ? data?.activities.length
              : data?.pricing.length,
        secondaryChips: aiSub === 'benefits' ? boards : undefined,
        activeSecondary: aiBoard,
        onSelectSecondary: setAiBoard,
        secondaryLabel: t(lang, 'boardPrefix'),
        quickPlaceholder: t(lang, 'quickPlaceholderAi'),
      };
    }

    if (activeTab === 'cloud-cn' || activeTab === 'cloud-global') {
      const data = activeTab === 'cloud-cn' ? cloudCn.data : cloudGlobal.data;
      return {
        subTabs: [
          {
            key: 'all',
            label:
              activeTab === 'cloud-cn'
                ? lang === 'zh'
                  ? '国内注册云厂商'
                  : 'CN Cloud'
                : lang === 'zh'
                  ? '海外云与免费资源'
                  : 'Global Cloud',
            count: data?.totalCount,
          },
        ],
        activeSubTab: 'all',
        primaryChips: data?.freeKindChips ?? [],
        activePrimary: cloudKind,
        onSelectPrimary: setCloudKind,
        primaryAllLabel: t(lang, 'allTypes'),
        primaryAllCount: data?.totalCount,
        secondaryChips: data?.statusChips ?? [],
        activeSecondary: cloudStatus,
        onSelectSecondary: setCloudStatus,
        secondaryLabel: t(lang, 'statusPrefix'),
        quickPlaceholder: t(lang, 'quickPlaceholderCloud'),
      };
    }

    if (activeTab === 'blog') {
      const blogSub = (sub as BlogSubTab) || 'all';
      const data = blogData.data;
      const sortLabels = BLOG_SORT_LABELS[lang];
      const sortOptions: SortOption[] = [
        { key: 'newest', label: sortLabels.newest },
        { key: 'views', label: sortLabels.views },
        { key: 'pinned', label: sortLabels.pinned },
      ];
      return {
        subTabs: [
          {
            key: 'all',
            label: lang === 'zh' ? '全部文章' : 'All Posts',
            count: data?.totalCount,
          },
          {
            key: 'originals',
            label: lang === 'zh' ? '原创专栏' : 'Originals',
            count: data?.originalsCount,
          },
          {
            key: 'guides',
            label: lang === 'zh' ? '飞轮攻略' : 'Guides',
            count: data?.guidesCount,
          },
        ],
        activeSubTab: blogSub,
        onSelectSubTab: handleSelectSubTab,
        sortOptions,
        activeSort: blogSort,
        onSelectSort: handleBlogSortChange,
        primaryChips: data?.categoryChips ?? [],
        activePrimary: blogCategory,
        onSelectPrimary: setBlogCategory,
        primaryAllLabel: t(lang, 'allCategories'),
        primaryAllCount: data?.totalCount,
        secondaryChips: data?.tagChips ?? [],
        activeSecondary: blogTag,
        onSelectSecondary: setBlogTag,
        secondaryLabel: t(lang, 'tagPrefix'),
        quickPlaceholder: t(lang, 'quickPlaceholderBlog'),
      };
    }

    if (activeTab === 'reset') {
      const data = resetData.data;
      const resetSub = sub || 'all';
      return {
        subTabs: [
          { key: 'all', label: t(lang, 'resetAllTab'), count: data?.kindCounts.all },
          { key: 'teaser', label: t(lang, 'resetTeaserTab'), count: data?.kindCounts.teaser },
          { key: 'reset', label: t(lang, 'resetLandedTab'), count: data?.kindCounts.reset },
          { key: 'card', label: t(lang, 'resetCardTab'), count: data?.kindCounts.card },
          { key: 'sources', label: t(lang, 'resetSourcesTab'), count: data?.sourcesTotal },
        ],
        activeSubTab: resetSub,
        onSelectSubTab: handleSelectSubTab,
        primaryChips: resetSub === 'sources' ? [] : (data?.productChips ?? []),
        activePrimary: resetProduct,
        onSelectPrimary: setResetProduct,
        primaryAllLabel: t(lang, 'resetAllProducts'),
        primaryAllCount: currentPoolCards.length,
        secondaryChips: resetSub === 'sources' ? undefined : (data?.statusChips ?? []),
        activeSecondary: resetStatus,
        onSelectSecondary: setResetStatus,
        secondaryLabel: t(lang, 'resetStatusPrefix'),
        quickPlaceholder: t(lang, 'quickPlaceholderReset'),
      };
    }

    if (activeTab === 'rankings') {
      const data = rankingsData.data;
      const rankSub: RankingsCategory =
        sub === 'general' || sub === 'coding' || sub === 'traffic' ? sub : 'all';
      const boards = data?.externalBoards ?? [];
      const hasAa = Boolean(data?.modelsCard);
      return {
        subTabs: [
          {
            key: 'all',
            label: t(lang, 'rankAllThirdParty'),
            count: data ? boards.length + (hasAa ? 1 : 0) : undefined,
          },
          {
            key: 'general',
            label: t(lang, 'rankGeneralTab'),
            count: data
              ? boards.filter((b) => b.category === 'general').length + (hasAa ? 1 : 0)
              : undefined,
          },
          {
            key: 'coding',
            label: t(lang, 'rankCodingTab'),
            count: data ? boards.filter((b) => b.category === 'coding').length : undefined,
          },
          {
            key: 'traffic',
            label: t(lang, 'rankTrafficTab'),
            count: data ? boards.filter((b) => b.category === 'traffic').length : undefined,
          },
        ],
        activeSubTab: rankSub,
        onSelectSubTab: handleSelectSubTab,
        primaryChips: [],
        activePrimary: 'all',
        onSelectPrimary: () => undefined,
        primaryAllLabel: t(lang, 'allLabel'),
        quickPlaceholder: t(lang, 'rankQuickPlaceholder'),
      };
    }

    if (activeTab === 'trending') {
      const trSub = sub === 'watchlist' ? 'watchlist' : 'hot';
      const data = trendingData.data;
      const sortLabels = TRENDING_SORT_LABELS[lang];
      const sortOptions: SortOption[] =
        trSub === 'hot'
          ? [
              { key: 'delta24h', label: sortLabels.delta24h },
              { key: 'delta7d', label: sortLabels.delta7d },
              { key: 'stars', label: sortLabels.stars },
              { key: 'newest', label: sortLabels.newest },
            ]
          : [];
      return {
        subTabs: [
          {
            key: 'hot',
            label: t(lang, 'trendingHotTab'),
            count: data?.totalCount,
          },
          {
            key: 'watchlist',
            label: `${t(lang, 'trendingWatchTab')} ★`,
            count: savedRepoFavs.length,
          },
        ],
        activeSubTab: trSub,
        onSelectSubTab: handleSelectSubTab,
        sortOptions,
        activeSort: trendingSort,
        onSelectSort: handleTrendingSortChange,
        primaryChips: trSub === 'hot' ? (data?.languageChips ?? []) : [],
        activePrimary: trendingLang,
        onSelectPrimary: setTrendingLang,
        primaryAllLabel: t(lang, 'allLanguages'),
        primaryAllCount: data?.totalCount,
        quickPlaceholder: t(lang, 'quickPlaceholderTrending'),
      };
    }

    if (isLocalWorkspaceTab(activeTab)) {
      return {
        quickPlaceholder: '',
      };
    }

    const navSub = sub === 'go' || sub === 'all' || sub === 'favs' ? sub : 'tree';
    const data = navData.data;
    const navFavCount = favorites.filter((f) => f.item_type === 'site').length;

    const goPrimaryChips: FilterChip[] = (goMeta.data?.boards ?? []).map((b) => ({
      key: b.slug,
      label: b.emoji ? `${b.emoji} ${b.name}` : b.name,
      count: b.count,
    }));

    const rawGoSubChips: FilterChip[] = activeGoBoardMeta
      ? activeGoBoardMeta.has_two_tier
        ? (activeGoBoardMeta.categories ?? []).map((c) => ({
            key: c.name,
            label: c.name,
            count: c.count,
          }))
        : (activeGoBoardMeta.groups ?? []).map((g) => ({
            key: g.name,
            label: g.name,
            count: g.count,
          }))
      : [];

    const navSubTabs: SubTabOption[] = [
      {
        key: 'tree',
        label: t(lang, 'navFuliTreeTab'),
        count: data?.totalSites,
      },
      {
        key: 'go',
        label: t(lang, 'navGoFullTab'),
        count: goMeta.data?.activeTotal,
      },
      {
        key: 'all',
        label: t(lang, 'navFuliAllTab'),
        count: data?.totalSites,
      },
      {
        key: 'favs',
        label: `${t(lang, 'navFavoritesTab')} ★`,
        count: navFavCount,
      },
    ];

    if (navSub === 'go') {
      return {
        subTabs: navSubTabs,
        activeSubTab: navSub,
        onSelectSubTab: handleSelectSubTab,
        primaryChips: goPrimaryChips,
        activePrimary: effectiveGoSlug,
        onSelectPrimary: (slug: string) => {
          setGoBoardSlug(slug);
          setGoSubFilter('all');
        },
        hidePrimaryAll: true,
        secondaryChips: rawGoSubChips.length > 1 ? rawGoSubChips : [],
        activeSecondary: goSubFilter,
        onSelectSecondary: setGoSubFilter,
        secondaryLabel: activeGoBoardMeta?.has_two_tier
          ? t(lang, 'navGoCategoriesLabel')
          : t(lang, 'navGoGroupsLabel'),
        quickPlaceholder: t(lang, 'quickPlaceholderNav'),
      };
    }

    return {
      subTabs: navSubTabs,
      activeSubTab: navSub,
      onSelectSubTab: handleSelectSubTab,
      primaryChips: data?.topTagChips ?? [],
      activePrimary: navTag,
      onSelectPrimary: setNavTag,
      primaryAllLabel: t(lang, 'allTags'),
      primaryAllCount: navSub === 'favs' ? navFavCount : data?.totalSites,
      quickPlaceholder: t(lang, 'quickPlaceholderNav'),
    };
  }, [
    lang,
    activeTab,
    subTabs,
    dealsClues.data,
    dealsMustGrab.data,
    aiHotspots.data,
    aiHotspotsHours,
    aiHotspotsEntity,
    rawPool.data,
    rawPoolChannel,
    rawPoolStage,
    rawPoolHours,
    dealCategory,
    dealQuickMode,
    dealSort,
    aiCn.data,
    aiGlobal.data,
    aiBenefitKind,
    aiBoard,
    cloudCn.data,
    cloudGlobal.data,
    cloudKind,
    cloudStatus,
    navData.data,
    goMeta.data,
    activeGoBoardMeta,
    effectiveGoSlug,
    goSubFilter,
    navTag,
    favorites,
    trendingData.data,
    trendingLang,
    trendingSort,
    savedRepoFavs.length,
    blogData.data,
    blogCategory,
    blogTag,
    blogSort,
    resetData.data,
    resetProduct,
    resetStatus,
    currentPoolCards.length,
    rankingsData.data,
  ]);

  const tabLabel = MAIN_TAB_LABELS[lang][activeTab];

  const renderNormalContent = () => {
    if (calendarOpen) {
      return (
        <ClaimCalendarView
          lang={lang}
          logs={claimLogs}
          badges={claimBadges}
          navIconByHost={navIconByHost}
          signedIn={Boolean(authSession?.user)}
          syncing={claimsSyncing}
          cloudUnavailable={claimsCloudUnavailable}
          todayKey={todayKey}
          onSyncCloud={() => void runCloudClaimsSync()}
          onClose={() => setCalendarOpen(false)}
          onUnstamp={(k, d) => void handleUnstampByKey(k, d)}
          onTogglePermanent={(target, curPerm) => void handleTogglePermanentByMeta(target, curPerm)}
        />
      );
    }

    if (activeTab === 'bookmarks') {
      return (
        <BookmarksView
          lang={lang}
          favoritedUrlSet={favoritedUrlSet}
          onToggleLalyFavorite={(item) =>
            void handleToggleUrlFavorite({ ...item, sourceTab: 'bookmarks' })
          }
        />
      );
    }

    if (activeTab === 'tab-stash') {
      return (
        <TabStashView
          lang={lang}
          isActive={activeTab === 'tab-stash'}
          favoritedUrlSet={favoritedUrlSet}
          onSaveToLalyFavorite={(item) =>
            void handleEnsureUrlFavorite({ ...item, sourceTab: 'tab-stash' })
          }
        />
      );
    }

    if (activeTab === 'tab-freezer') {
      return (
        <TabFreezerView
          lang={lang}
          isActive={activeTab === 'tab-freezer'}
          favoritedUrlSet={favoritedUrlSet}
          onSaveToLalyFavorite={(item) =>
            void handleEnsureUrlFavorite({ ...item, sourceTab: 'tab-freezer' })
          }
        />
      );
    }

    if (activeTab === 'notes') {
      return <NotesView lang={lang} />;
    }

    if (activeTab === 'saved') {
      return (
        <SavedFavoritesView
          lang={lang}
          favorites={favorites}
          signedIn={Boolean(authSession?.user)}
          syncing={favoritesSyncing}
          trendingMap={allTrendingMap}
          navIconByHost={navIconByHost}
          onSyncCloud={() => void runCloudFavoriteSync()}
          onRemoveFavorite={(item) => void handleRemoveSavedFavorite(item)}
        />
      );
    }

    if (activeTab === 'wooden-fish') {
      return (
        <React.Suspense
          fallback={
            <div className="p-4 text-[12px]" style={{ color: 'var(--muted)' }}>
              {lang === 'zh' ? '正在加载敲木鱼…' : 'Loading Wooden Fish…'}
            </div>
          }
        >
          <div className="h-full overflow-y-auto radar-scroll">
            <WoodenFishGame lang={lang} />
          </div>
        </React.Suspense>
      );
    }

    if (activeTab === 'weapon-forge') {
      return (
        <React.Suspense
          fallback={
            <div className="p-4 text-[12px]" style={{ color: 'var(--muted)' }}>
              {lang === 'zh' ? '正在加载强化打造…' : 'Loading Weapon Forge…'}
            </div>
          }
        >
          <div className="h-full overflow-y-auto radar-scroll">
            <ForgeGame lang={lang} />
          </div>
        </React.Suspense>
      );
    }

    if (activeTab === 'gold-mines') {
      return (
        <React.Suspense
          fallback={
            <div className="p-4 text-[12px]" style={{ color: 'var(--muted)' }}>
              {lang === 'zh' ? '正在加载翻金寻宝…' : 'Loading Gold Mines…'}
            </div>
          }
        >
          <div className="h-full overflow-y-auto radar-scroll">
            <GoldMinesGame lang={lang} />
          </div>
        </React.Suspense>
      );
    }

    if (isNavFederatedSearchActive) {
      return (
        <NavFederatedSearchView
          lang={lang}
          query={quickFilter}
          goCards={navFederatedSearch.goCards}
          fuliCards={navFederatedSearch.fuliCards}
          goLoading={goSearchState.loading}
          goDegradedMessage={goSearchState.degradedMessage}
          onRetryGoSearch={() => setGoSearchRetryTick((n) => n + 1)}
          favoritedKeys={favoritedKeys}
          onToggleFavorite={(card) => void handleToggleFavoriteCard(card)}
        />
      );
    }

    const isDealsAiHotspots = activeTab === 'deals' && subTabs.deals === 'ai_hotspots';
    const activeHasItems = isDealsAiHotspots
      ? (aiHotspots.data?.items.length ?? 0) > 0
      : currentPoolCards.length > 0;

    if (activeMeta.loading && !activeHasItems) {
      return (
        <div className="p-3 space-y-2.5">
          {[1, 2, 3, 4, 5].map((i) => (
            <div
              key={i}
              className="h-24 animate-pulse rounded-xl border p-3"
              style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
            />
          ))}
        </div>
      );
    }

    if (activeMeta.error && !activeHasItems) {
      return (
        <ErrorCard
          lang={lang}
          sourceName={tabLabel}
          message={activeMeta.error}
          onRetry={() => ensureCurrentTabLoaded(activeTab, subTabs[activeTab], true, lang)}
        />
      );
    }

    if (isDealsAiHotspots && aiHotspots.data) {
      return (
        <AiHotspotsView
          lang={lang}
          items={filteredAiHotspots}
          totalItems={aiHotspots.data.items.length}
          badgeCount={aiHotspots.data.badgeCount}
          from304={aiHotspots.data.from304}
          includeDead={aiHotspotsIncludeDead}
          onToggleIncludeDead={() => {
            setAiHotspotsEntity('all');
            setAiHotspotsIncludeDead((v) => !v);
          }}
        />
      );
    }

    if (activeTab === 'trending') {
      return (
        <GithubTrendingView
          lang={lang}
          mode={subTabs.trending === 'watchlist' ? 'watchlist' : 'hot'}
          items={filteredTrendingItems}
          allTrendingMap={allTrendingMap}
          savedRepoFavs={savedRepoFavs}
          favoritedKeys={favoritedKeys}
          onToggleFavoriteRepo={(repo) => void handleToggleFavoriteRepo(repo)}
          onRefreshTrending={() => ensureCurrentTabLoaded('trending', subTabs.trending, true, lang)}
          quickFilter={quickFilter}
          resetKey={`${lang}:${subTabs.trending}:${trendingLang}:${trendingSort}:${quickFilter}`}
        />
      );
    }

    if (activeTab === 'reset' && subTabs.reset === 'sources' && resetData.data) {
      return (
        <ResetSourcesView
          lang={lang}
          sources={resetData.data.sources}
          sourcesLive={resetData.data.sourcesLive}
          sourcesTotal={resetData.data.sourcesTotal}
          generatedCst={resetData.data.generatedCst}
          quickFilter={quickFilter}
        />
      );
    }

    if (activeTab === 'rankings' && rankingsData.data) {
      const rankCat: RankingsCategory =
        subTabs.rankings === 'general' ||
        subTabs.rankings === 'coding' ||
        subTabs.rankings === 'traffic'
          ? subTabs.rankings
          : 'all';
      return (
        <RankingsView
          lang={lang}
          categoryFilter={rankCat}
          data={rankingsData.data}
          quickFilter={quickFilter}
          navIconByHost={navIconByHost}
        />
      );
    }

    if (activeTab === 'nav' && subTabs.nav === 'tree' && navData.data) {
      return (
        <NavTreeView
          lang={lang}
          groups={navData.data.treeGroups}
          activeTag={navTag}
          quickFilter={quickFilter}
          favoritedKeys={favoritedKeys}
          onToggleFavorite={(card) => void handleToggleFavoriteCard(card)}
        />
      );
    }

    const isDealsClues = activeTab === 'deals' && subTabs.deals === 'clues';
    const isDealsCluesSynced =
      isDealsClues && dealsClues.data?.querySignature === dealsCluesQuerySig;
    const isDealsRaw = activeTab === 'deals' && subTabs.deals === 'raw';
    const isDealsRawSynced =
      isDealsRaw &&
      Boolean(
        rawPool.data &&
          rawPool.data.querySignature === rawPoolQuerySig &&
          rawPool.data.pagination.page === rawPoolPage &&
          rawPool.data.pagination.page_size === rawPoolPageSize
      );
    const isNavGo = activeTab === 'nav' && subTabs.nav === 'go';
    const isNavGoSynced = isNavGo && goBoard.data?.querySignature === goBoardQuerySig;

    const showRawDeepDigBanner =
      isDealsCluesSynced &&
      Boolean(debouncedDealQuery) &&
      (dealsClues.data?.rawPoolHits ?? 0) > 0 &&
      ((dealsClues.data?.matchedTotal ?? 0) <= 15 ||
        (dealsClues.data?.rawPoolHits ?? 0) > (dealsClues.data?.matchedTotal ?? 0));

    return (
      <>
        {showRawDeepDigBanner && (
          <div
            className="mx-3 mt-2.5 flex items-center justify-between gap-2 rounded-xl border px-2.5 py-2 text-[11.5px]"
            style={{
              background: 'var(--soft)',
              borderColor: 'var(--accent)',
              color: 'var(--accent)',
            }}
          >
            <button
              type="button"
              onClick={() => handleJumpToRawPool(quickFilter.trim())}
              className="min-w-0 flex-1 text-left font-semibold cursor-pointer hover:underline"
            >
              {t(lang, 'rawPoolHintPrefix')} {dealsClues.data?.rawPoolHits} {t(lang, 'rawPoolHintSuffix')}
            </button>
            <a
              href={`https://lalyvip.com/deal/?tab=raw&q=${encodeURIComponent(quickFilter.trim())}`}
              onClick={(e) => {
                e.preventDefault();
                openExternalUrl(
                  `https://lalyvip.com/deal/?tab=raw&q=${encodeURIComponent(quickFilter.trim())}`
                );
              }}
              className="shrink-0 rounded border px-1.5 py-0.5 text-[10.5px] font-medium hover:opacity-80"
              style={{
                background: 'var(--paper)',
                borderColor: 'var(--line)',
                color: 'var(--ink)',
              }}
            >
              {t(lang, 'rawPoolOpenWeb')}
            </a>
          </div>
        )}
        {isDealsRaw && (
          <div
            className="mx-3 mt-2 flex items-center justify-between gap-2 rounded-lg border px-2 py-1 text-[11px]"
            style={{
              background: 'var(--soft)',
              borderColor: 'var(--line)',
            }}
          >
            <div className="flex shrink-0 items-center gap-1">
              <span className="mr-0.5 text-[10.5px]" style={{ color: 'var(--muted)' }}>
                {t(lang, 'rawPoolLangLabel')}
              </span>
              {(
                [
                  ['zh', t(lang, 'rawPoolLangZh')],
                  ['en', t(lang, 'rawPoolLangEn')],
                  ['orig', t(lang, 'rawPoolLangOrig')],
                ] as const
              ).map(([mode, label]) => {
                const active = rawPoolDisplayLang === mode;
                return (
                  <button
                    key={mode}
                    type="button"
                    data-testid={`raw-lang-${mode}`}
                    onClick={() => setRawPoolLangOverride(mode)}
                    className="rounded border px-1.5 py-0.5 text-[10.5px] font-medium cursor-pointer transition-colors"
                    style={
                      active
                        ? {
                            background: 'var(--accent)',
                            borderColor: 'var(--accent)',
                            color: '#fff',
                          }
                        : {
                            background: 'var(--paper)',
                            borderColor: 'var(--line)',
                            color: 'var(--ink)',
                          }
                    }
                  >
                    {label}
                  </button>
                );
              })}
            </div>
            {((rawPool.data?.meta.translated_zh_total ?? 0) > 0 ||
              (rawPool.data?.meta.translated_en_total ?? 0) > 0) && (
              <span
                className="truncate text-[10.5px] tabular-nums"
                style={{ color: 'var(--muted)' }}
              >
                {lang === 'zh'
                  ? `${t(lang, 'rawPoolTranslatedStat')} ${(rawPool.data?.meta.translated_zh_total ?? 0).toLocaleString()} 中 · ${(rawPool.data?.meta.translated_en_total ?? 0).toLocaleString()} EN`
                  : `${(rawPool.data?.meta.translated_zh_total ?? 0).toLocaleString()} ZH · ${(rawPool.data?.meta.translated_en_total ?? 0).toLocaleString()} EN`}
              </span>
            )}
          </div>
        )}
        <InfiniteCardList
          lang={lang}
          cards={filteredCards}
          resetKey={`${lang}:${activeTab}:${subTabs[activeTab]}:${dealCategory}:${dealQuickMode}:${dealSort}:${dealsCluesPage}:${dealsCluesPageSize}:${rawPoolQuerySig}:${rawPoolPage}:${rawPoolPageSize}:${rawPoolDisplayLang}:${aiBenefitKind}:${aiBoard}:${cloudKind}:${cloudStatus}:${navTag}:${goBoardQuerySig}:${blogCategory}:${blogTag}:${blogSort}:${quickFilter}`}
          disableClientPaging={isDealsClues || isDealsRaw}
          serverHasMore={isNavGoSynced ? Boolean(goBoard.data?.hasMore) : false}
          loadingMore={isNavGo ? goLoadingMore || goBoard.loading : false}
          serverTotalCount={isNavGoSynced ? goBoard.data?.total : undefined}
          onLoadMore={isNavGoSynced ? () => void handleLoadMoreGoBoard() : undefined}
          footer={
            isDealsCluesSynced && dealsClues.data ? (
              <PaginationBar
                lang={lang}
                pagination={dealsClues.data.pagination}
                loading={dealsClues.loading}
                itemCount={filteredCards.length}
                onPageChange={handleDealsCluesPageChange}
                onPageSizeChange={handleDealsCluesPageSizeChange}
              />
            ) : isDealsRawSynced && rawPool.data ? (
              <PaginationBar
                lang={lang}
                pagination={rawPool.data.pagination}
                loading={rawPool.loading}
                itemCount={filteredCards.length}
                onPageChange={handleRawPoolPageChange}
                onNextCursor={handleRawPoolNextCursor}
                onPrevCursor={handleRawPoolPrevCursor}
                onPageSizeChange={handleRawPoolPageSizeChange}
              />
            ) : undefined
          }
          favoritedKeys={favoritedKeys}
          onToggleFavorite={(card) => void handleToggleFavoriteCard(card)}
          todayClaimedKeys={todayClaimedKeys}
          claimBadgesMap={claimBadgesMap}
          navIconByHost={navIconByHost}
          onAutoStampCard={(card) => void handleAutoStampCard(card)}
          onToggleTodayStamp={(card) => void handleToggleTodayStamp(card)}
          onTogglePermanentBadge={(card) => void handleTogglePermanentBadge(card)}
        />
      </>
    );
  };

  return (
    <div className="flex h-full flex-col overflow-hidden" style={{ background: 'var(--bg)' }}>
      <TopSearchHeader
        lang={lang}
        onToggleLang={handleToggleLang}
        cacheFetchedAt={activeMeta.fetchedAt}
        loading={activeMeta.loading}
        onRefresh={() => ensureCurrentTabLoaded(activeTab, subTabs[activeTab], true, lang)}
        mainQuery={mainQuery}
        onMainQueryChange={setMainQuery}
        searchEngine={searchEngine}
        onSearchEngineChange={handleEngineChange}
        onMainSearch={handleMainSearch}
        githubQuery={githubQuery}
        onGithubQueryChange={setGithubQuery}
        onGithubSearch={() => void runGithubSearch(githubQuery, 1)}
        searchCollapsed={searchCollapsed}
        onToggleSearchCollapsed={handleToggleSearchCollapsed}
        hasActiveSearch={searchState !== null}
        radarToken={radarToken}
        operatorName={operatorName}
        onSaveRadarSettings={handleSaveRadarSettings}
        authSession={authSession}
        authBusy={authBusy}
        authError={authError}
        onLogin={(p) => void handleLogin(p)}
        onLogout={() => void handleLogout()}
        onRefreshAuth={() => void handleRefreshAuth()}
        onClearAuthError={() => setAuthError(null)}
        calendarOpen={calendarOpen && !searchState}
        todayClaimCount={todayClaimedKeys.size}
        onToggleCalendar={() => {
          if (searchState) setSearchState(null);
          setCalendarOpen((v) => !v);
        }}
        installedVersion={installedVersion}
        updateInfo={updateInfo}
        updateChecking={updateChecking}
        updateStatusNote={updateStatusNote}
        onCheckUpdate={() => void handleManualCheckUpdate()}
        onOpenUpdateRelease={handleApplyOrOpenUpdate}
        petEnabled={petActive}
        onTogglePet={handleTogglePet}
        enabledTabs={enabledTabs}
        activeTab={activeTab}
        prefsLoaded={uiPrefsLoaded}
        onToggleTab={handleToggleEnabledTab}
        onMoveTab={handleMoveEnabledTab}
        onResetDefaultTabs={handleResetDefaultTabs}
        onSelectAllTabs={handleSelectAllTabs}
      />

      {updateInfo?.hasUpdate && dismissedUpdateVersion !== updateInfo.latestVersion && (
        <div
          className="shrink-0 flex items-center justify-between gap-2 border-b px-3 py-1.5 text-[11px]"
          style={{
            background: 'var(--soft)',
            borderColor: 'var(--line)',
            color: 'var(--accent)',
          }}
        >
          <div className="flex items-center gap-1.5 min-w-0">
            <ArrowUpCircle className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate font-semibold">
              {t(lang, 'updateAvailable')} v{updateInfo.latestVersion}
            </span>
            <span className="shrink-0 text-[10px]" style={{ color: 'var(--muted)' }}>
              ({t(lang, 'updateCurrentPrefix')} v{updateInfo.currentVersion})
            </span>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={handleApplyOrOpenUpdate}
              className="rounded px-2 py-0.5 text-[10.5px] font-semibold cursor-pointer"
              style={{ background: '#285a40', color: '#fffefa' }}
            >
              {updateInfo.cwsPendingVersion
                ? t(lang, 'updateApplyNow')
                : updateInfo.isCws
                  ? t(lang, 'updateOpenStore')
                  : t(lang, 'updateDownloadZip')}
            </button>
            <button
              type="button"
              onClick={() => openExternalUrl(updateInfo.releaseUrl)}
              className="rounded border px-1.5 py-0.5 text-[10.5px] cursor-pointer"
              style={{
                background: 'var(--paper)',
                borderColor: 'var(--line)',
                color: 'var(--ink)',
              }}
            >
              {t(lang, 'updateChangelog')}
            </button>
            <button
              type="button"
              onClick={handleDismissUpdate}
              title={t(lang, 'updateDismissTitle')}
              aria-label={t(lang, 'updateDismissTitle')}
              className="inline-flex h-5 w-5 items-center justify-center rounded cursor-pointer hover:opacity-75"
              style={{ color: 'var(--muted)' }}
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        </div>
      )}

      <MainTabBar
        lang={lang}
        activeTab={activeTab}
        enabledTabs={enabledTabs}
        onSelectTab={handleSelectTab}
        collapsed={tabsCollapsed}
        onToggleCollapsed={handleToggleTabsCollapsed}
      />

      {searchState ? (
        <div
          className="shrink-0 flex items-center justify-between gap-2 border-b px-3 py-2"
          style={{ background: 'var(--soft)', borderColor: 'var(--line)' }}
        >
          <span className="truncate text-[12px] font-semibold" style={{ color: 'var(--accent)' }}>
            {searchState.mode === 'pool'
              ? `${t(lang, 'poolBannerPrefix')}「${searchState.sourceLabel}」${t(lang, 'poolBannerMid')} "${searchState.query}"：${searchState.cards.length} ${t(lang, 'poolBannerUnit')}${searchState.notice ? ` · ${searchState.notice}` : ''}`
              : searchState.mode === 'penetrate'
                ? `${t(lang, 'penetrateBannerPrefix')} "${searchState.query}"：${
                    searchState.loading
                      ? t(lang, 'penetrateSearching')
                      : `${searchState.data?.total ?? 0} ${t(lang, 'penetrateHitsUnit')}`
                  }`
                : `${t(lang, 'githubBannerPrefix')} "${searchState.query}"：${
                    searchState.loading
                      ? t(lang, 'githubSearching')
                      : `${t(lang, 'githubTotalPrefix')} ${searchState.total}`
                  }`}
          </span>
          <button
            type="button"
            onClick={handleClearSearch}
            className="inline-flex shrink-0 items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold cursor-pointer"
            style={{
              background: 'var(--paper)',
              borderColor: 'var(--line)',
              color: 'var(--ink)',
            }}
          >
            <X className="h-3 w-3" />
            {t(lang, 'clearSearch')}
          </button>
        </div>
      ) : !calendarOpen && !isLocalWorkspaceTab(activeTab) ? (
        <FilterControls
          lang={lang}
          subTabs={filterConfig.subTabs}
          activeSubTab={filterConfig.activeSubTab}
          onSelectSubTab={filterConfig.onSelectSubTab}
          sortOptions={filterConfig.sortOptions}
          activeSort={filterConfig.activeSort}
          onSelectSort={filterConfig.onSelectSort}
          primaryChips={filterConfig.primaryChips}
          activePrimary={filterConfig.activePrimary}
          onSelectPrimary={filterConfig.onSelectPrimary}
          primaryAllLabel={filterConfig.primaryAllLabel}
          primaryAllCount={filterConfig.primaryAllCount}
          hidePrimaryAll={filterConfig.hidePrimaryAll}
          secondaryChips={filterConfig.secondaryChips}
          activeSecondary={filterConfig.activeSecondary}
          onSelectSecondary={filterConfig.onSelectSecondary}
          secondaryLabel={filterConfig.secondaryLabel}
          quickFilter={quickFilter}
          onQuickFilterChange={setQuickFilter}
          quickPlaceholder={filterConfig.quickPlaceholder}
          collapsed={filtersCollapsed}
          onToggleCollapsed={handleToggleFiltersCollapsed}
          visibleCount={
            activeTab === 'trending'
              ? subTabs.trending === 'watchlist'
                ? savedRepoFavs.length
                : filteredTrendingItems.length
              : activeTab === 'reset' && subTabs.reset === 'sources'
                ? (resetData.data?.sources.filter(
                    (s) =>
                      !normalizeSearch(quickFilter) ||
                      normalizeSearch(`${s.name} ${s.tierLabel ?? ''} ${s.note ?? ''} ${s.products.join(' ')}`).includes(
                        normalizeSearch(quickFilter)
                      )
                  ).length ?? 0)
                : activeTab === 'rankings'
                  ? (() => {
                      const d = rankingsData.data;
                      if (!d) return 0;
                      const cat: RankingsCategory =
                        subTabs.rankings === 'general' ||
                        subTabs.rankings === 'coding' ||
                        subTabs.rankings === 'traffic'
                          ? subTabs.rankings
                          : 'all';
                      const q = normalizeSearch(quickFilter);
                      const mc = d.modelsCard;
                      const aaHit =
                        Boolean(mc) &&
                        (cat === 'all' || cat === 'general') &&
                        (!q ||
                          normalizeSearch(
                            `artificial analysis ${mc?.subtitle ?? ''} ${mc?.attribution ?? ''} ${mc?.note ?? ''}`
                          ).includes(q))
                          ? 1
                          : 0;
                      const extHits = d.externalBoards.filter((b) => {
                        if (cat !== 'all' && b.category !== cat) return false;
                        if (!q) return true;
                        return normalizeSearch(
                          `${b.name} ${b.nameEn} ${b.provider} ${b.tag} ${b.summary}`
                        ).includes(q);
                      }).length;
                      return aaHit + extHits;
                    })()
                  : isNavFederatedSearchActive
                    ? navFederatedSearch.totalCount
                    : activeTab === 'deals' &&
                        subTabs.deals === 'clues' &&
                        dealsClues.data &&
                        dealsClues.data.querySignature === dealsCluesQuerySig &&
                        normalizeSearch(quickFilter) === debouncedDealQuery
                      ? dealsClues.data.matchedTotal
                      : activeTab === 'deals' && subTabs.deals === 'ai_hotspots'
                        ? filteredAiHotspots.length
                        : activeTab === 'deals' &&
                            subTabs.deals === 'raw' &&
                            rawPool.data &&
                            rawPool.data.querySignature === rawPoolQuerySig
                          ? rawPool.data.total
                          : filteredCards.length
          }
          totalCount={
            activeTab === 'trending'
              ? subTabs.trending === 'watchlist'
                ? savedRepoFavs.length
                : (trendingData.data?.totalCount ?? 0)
              : activeTab === 'reset' && subTabs.reset === 'sources'
                ? (resetData.data?.sourcesTotal ?? 0)
                : activeTab === 'rankings'
                  ? (rankingsData.data?.externalBoards.length ?? 0) +
                    (rankingsData.data?.modelsCard ? 1 : 0)
                  : isNavFederatedSearchActive
                    ? (goMeta.data?.activeTotal ?? 0) + (navData.data?.totalSites ?? 0) ||
                      navFederatedSearch.totalCount
                    : activeTab === 'nav' && subTabs.nav === 'go'
                      ? (goBoard.data?.total ?? activeGoBoardMeta?.count ?? 0)
                      : activeTab === 'deals' && subTabs.deals === 'clues'
                        ? (dealsClues.data?.totalCount ?? 0)
                        : activeTab === 'deals' && subTabs.deals === 'ai_hotspots'
                          ? (aiHotspots.data?.items.length ?? 0)
                          : activeTab === 'deals' && subTabs.deals === 'raw'
                            ? (rawPool.data?.meta.total ?? rawPool.data?.total ?? 0)
                            : currentPoolCards.length
          }
        />
      ) : null}

      <main
        ref={scrollContainerRef}
        data-pet-feed-area="true"
        className={
          !searchState && (calendarOpen || isLocalWorkspaceTab(activeTab))
            ? 'flex-1 min-h-0 overflow-hidden'
            : `flex-1 overflow-y-auto radar-scroll${petActive ? ' pb-14' : ''}`
        }
      >
        {searchState?.mode === 'pool' ? (
          <InfiniteCardList
            lang={lang}
            cards={searchState.cards}
            emptyText={`${t(lang, 'emptyPoolPrefix')} "${searchState.query}"`}
            resetKey={`pool:${lang}:${searchState.query}`}
            favoritedKeys={favoritedKeys}
            onToggleFavorite={(card) => void handleToggleFavoriteCard(card)}
            todayClaimedKeys={todayClaimedKeys}
            claimBadgesMap={claimBadgesMap}
            navIconByHost={navIconByHost}
            onAutoStampCard={(card) => void handleAutoStampCard(card)}
            onToggleTodayStamp={(card) => void handleToggleTodayStamp(card)}
            onTogglePermanentBadge={(card) => void handleTogglePermanentBadge(card)}
          />
        ) : searchState?.mode === 'penetrate' ? (
          <DeepSearchView
            lang={lang}
            query={searchState.query}
            loading={searchState.loading}
            error={searchState.error}
            authError={searchState.authError}
            data={searchState.data}
            radarToken={radarToken}
            accessToken={authSession?.access_token}
            authUser={authSession?.user ?? null}
            authBusy={authBusy}
            loginError={authError}
            operatorName={operatorName}
            onSaveToken={handleSaveRadarSettings}
            onLogin={(p) => void handleLogin(p)}
            onRefreshAccessToken={resolveFreshJwt}
            onRetry={() => void runDeepSearch(searchState.query)}
            onUpdateRowMarks={handleUpdateDeepMarks}
            publicRawCards={searchState.publicRawCards}
            publicRawTotal={searchState.publicRawTotal}
            publicRawError={searchState.publicRawError}
            onOpenRawPoolTab={handleJumpToRawPool}
          />
        ) : searchState?.mode === 'github' ? (
          <GithubSearchView
            lang={lang}
            query={searchState.query}
            items={searchState.items}
            total={searchState.total}
            page={searchState.page}
            pages={searchState.pages}
            loading={searchState.loading}
            loadingMore={searchState.loadingMore}
            error={searchState.error}
            favoritedKeys={favoritedKeys}
            onToggleFavoriteRepo={(repo) => void handleToggleFavoriteRepo(repo)}
            onRetry={() => void runGithubSearch(searchState.query, 1)}
            onLoadMore={() => void runGithubSearch(searchState.query, searchState.page + 1)}
          />
        ) : (
          <>
            {!calendarOpen &&
              !isLocalWorkspaceTab(activeTab) &&
              activeMeta.error &&
              activeMeta.fetchedAt !== null && (
                <div
                  className="mx-3 mt-2 flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-[11px]"
                  style={{
                    background: 'var(--warn-bg)',
                    borderColor: 'var(--line)',
                    color: 'var(--warn-fg)',
                  }}
                >
                  <span className="min-w-0 truncate">
                    {lang === 'zh'
                      ? `刷新失败（当前展示缓存）：${activeMeta.error}`
                      : `Refresh failed (cached): ${activeMeta.error}`}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      ensureCurrentTabLoaded(activeTab, subTabs[activeTab], true, lang)
                    }
                    className="shrink-0 rounded border px-2 py-0.5 font-semibold cursor-pointer"
                    style={{
                      background: 'var(--paper)',
                      borderColor: 'var(--line)',
                      color: 'var(--ink)',
                    }}
                  >
                    {lang === 'zh' ? '重试' : 'Retry'}
                  </button>
                </div>
              )}
            {renderNormalContent()}
          </>
        )}
      </main>
      {petActive && (
        <React.Suspense fallback={null}>
          <PetMoverOverlay lang={lang} onDisable={handleDisablePet} />
        </React.Suspense>
      )}
    </div>
  );
};
export default App;
