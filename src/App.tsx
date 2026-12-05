import React, { useCallback, useMemo, useRef, useState } from 'react';
import { AppMainViewport } from './app/AppMainViewport';
import { AppTopShell } from './app/AppTopShell';
import { createInitialUiTouchedFlags } from './app/types';
import { useAppAuthAndSync } from './app/useAppAuthAndSync';
import { useAppDataSlots } from './app/useAppDataSlots';
import { useAppFavoritesAndClaims } from './app/useAppFavoritesAndClaims';
import { useAppFilters } from './app/useAppFilters';
import { useAppHydration } from './app/useAppHydration';
import { useAppIntentAndPetActions } from './app/useAppIntentAndPetActions';
import { useAppNavigationAndTabs } from './app/useAppNavigationAndTabs';
import { useAppPet } from './app/useAppPet';
import { useAppSearch } from './app/useAppSearch';
import { useAppShellHandlers } from './app/useAppShellHandlers';
import { useAppShellState } from './app/useAppShellState';
import { useFilterConfig } from './app/useFilterConfig';
import { CardQuickActionModal } from './components/CardQuickActionModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { GlobalTabDropShell } from './features/browser-tools/GlobalTabDropDock';
import { TranslateFloatingControl } from './features/translate/TranslateFloatingControl';
import { MAIN_TAB_LABELS, resolveLang } from './lib/i18n';
import { lazyWithRetry } from './lib/lazyWithRetry';
import { splitMenuAndGameTabs } from './lib/tabRegistry';
import type { Lang, MainTabId } from './types/radar';

const PetMoverOverlay = lazyWithRetry(() => import('./features/pet-mover/PetMoverOverlay').then((m) => ({ default: m.PetMoverOverlay })));

export const App: React.FC = () => {
  const {
    activeTab, enabledTabs, subTabs, activeDynamicTabId, tabsCollapsed,
    langPref, dealSort, blogSort, trendingSort,
    setActiveTab, setEnabledTabs, setSubTabs, setActiveDynamicTabId, setTabsCollapsed,
    setLangPref, setDealSort, setBlogSort, setTrendingSort,
    calendarOpen, quickActionModal, externalDrawerIntent, subscriptionDayFilter, searchState,
    setCalendarOpen, setQuickActionModal, setExternalDrawerIntent, setSubscriptionDayFilter, setSearchState,
    prefsLoaded, uiPrefsLoaded, setPrefsLoaded, setUiPrefsLoaded,
  } = useAppShellState();
  const activeTabRef = useRef<MainTabId>(activeTab);
  const enabledTabsRef = useRef<MainTabId[]>(enabledTabs);
  activeTabRef.current = activeTab;
  enabledTabsRef.current = enabledTabs;
  const lang: Lang = useMemo(() => resolveLang(langPref), [langPref]);
  const [clockTick, setClockTick] = useState(0);

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const prefsLoadedRef = useRef(false);
  const uiPrefsLoadedRef = useRef(false);
  const uiTouchedRef = useRef(createInitialUiTouchedFlags());

  const { menuTabs, gameTabs } = useMemo(() => splitMenuAndGameTabs(enabledTabs), [enabledTabs]);

  const scrollMainToTop = useCallback(() => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);
  const bumpClockTick = useCallback(() => setClockTick((n) => n + 1), []);

  const filters = useAppFilters({
    lang,
    activeTab,
    calendarOpen,
    activeDynamicTabId,
    searchState,
    scrollContainerRef,
    uiTouchedRef,
  });

  const auth = useAppAuthAndSync({ lang, uiTouchedRef });

  const pet = useAppPet({
    enabledTabsRef,
    enabledDynamicIdsRef: auth.enabledDynamicIdsRef,
    userPrefsRef: auth.userPrefsRef,
  });

  const favsAndClaims = useAppFavoritesAndClaims({
    lang,
    activeTab,
    clockTick,
    authSessionRef: auth.authSessionRef,
    uiTouchedRef,
    resolveFreshJwt: auth.resolveFreshJwt,
    firePetEvent: pet.firePetEvent,
  });

  const dataSlots = useAppDataSlots({
    lang,
    activeTab,
    enabledTabs,
    subTabs,
    dealSort,
    blogSort,
    trendingSort,
    prefsLoaded,
    calendarOpen,
    searchState,
    favorites: favsAndClaims.favorites,
    favoritedKeys: favsAndClaims.favoritedKeys,
    authSessionRef: auth.authSessionRef,
    filters,
    scrollMainToTop,
    onClockTick: bumpClockTick,
  });

  const nav = useAppNavigationAndTabs({
    activeTabRef,
    enabledTabsRef,
    uiPrefsLoadedRef,
    uiTouchedRef,
    scrollContainerRef,
    refreshCtxRef: dataSlots.refreshCtxRef,
    gameTabs,
    enabledDynamicIds: auth.enabledDynamicIds,
    activeDynamicTabId,
    filters,
    setActiveTab,
    setEnabledTabs,
    setSubTabs,
    setEnabledDynamicIds: auth.setEnabledDynamicIds,
    setActiveDynamicTabId,
    setCalendarOpen,
    setSubscriptionDayFilter,
    setTabsCollapsed,
    setExternalDrawerIntent,
    setSearchState,
    setDebouncedRawQuery: dataSlots.setDebouncedRawQuery,
    persistUserChannelRecord: auth.persistUserChannelRecord,
  });

  const intentAndPet = useAppIntentAndPetActions({
    authSessionRef: auth.authSessionRef,
    enabledTabsRef,
    refreshCtxRef: dataSlots.refreshCtxRef,
    resolveFreshJwt: auth.resolveFreshJwt,
    setActiveTab,
    setSubTabs,
    setActiveDynamicTabId,
    setCalendarOpen,
    setSearchState,
    setExternalDrawerIntent,
    setNotifications: auth.setNotifications,
    handleSelectTab: nav.handleSelectTab,
    handleSelectDynamicTab: nav.handleSelectDynamicTab,
    openSubscriptionsChannel: nav.openSubscriptionsChannel,
  });

  const search = useAppSearch({
    lang,
    activeTab,
    subTabs,
    dealSort,
    dealQuickMode: filters.dealQuickMode,
    radarToken: auth.radarToken,
    navData: dataSlots.navData,
    setNavData: dataSlots.setNavData,
    currentPoolCards: dataSlots.currentPoolCards,
    scrollContainerRef,
    uiTouchedRef,
    searchState,
    setSearchState,
    setCalendarOpen,
    loadSlot: dataSlots.loadSlot,
    resolveFreshJwt: auth.resolveFreshJwt,
  });

  useAppHydration({
    prefsLoaded,
    gameTabsCount: gameTabs.length,
    petActive: pet.petActive,
    navDataValue: dataSlots.navData.data,
    navSiteFavIds: favsAndClaims.navSiteFavIds,
    activeTabRef,
    enabledTabsRef,
    authSessionRef: auth.authSessionRef,
    petActiveRef: pet.petActiveRef,
    petTouchedRef: pet.petTouchedRef,
    petWelcomeReplayedRef: pet.petWelcomeReplayedRef,
    petReplayInFlightRef: pet.petReplayInFlightRef,
    prefsLoadedRef,
    uiPrefsLoadedRef,
    uiTouchedRef,
    refreshCtxRef: dataSlots.refreshCtxRef,
    setPetActive: pet.setPetActive,
    setGameWalletPoints: pet.setGameWalletPoints,
    setUserPrefs: auth.setUserPrefs,
    setOptionalPermissions: auth.setOptionalPermissions,
    setNotifications: auth.setNotifications,
    setChannelsManifest: auth.setChannelsManifest,
    setEnabledDynamicIds: auth.setEnabledDynamicIds,
    setDismissedAnnIds: auth.setDismissedAnnIds,
    setLastSnapshotSyncAt: auth.setLastSnapshotSyncAt,
    setEnabledTabs,
    setActiveTab,
    setSubTabs,
    setSearchEngine: search.setSearchEngine,
    setSearchCollapsed: search.setSearchCollapsed,
    setTabsCollapsed,
    setFiltersCollapsed: filters.setFiltersCollapsed,
    setLangPref,
    setDealSort,
    setBlogSort,
    setTrendingSort,
    setUiPrefsLoaded,
    setPrefsLoaded,
    setDismissedUpdateVersion: auth.setDismissedUpdateVersion,
    setUpdateInfo: auth.setUpdateInfo,
    setRadarToken: auth.setRadarToken,
    setOperatorName: auth.setOperatorName,
    setAuthSession: auth.setAuthSession,
    setFavorites: favsAndClaims.setFavorites,
    setFavFolders: favsAndClaims.setFavFolders,
    setNavSiteFavIds: favsAndClaims.setNavSiteFavIds,
    setClaimLogs: favsAndClaims.setClaimLogs,
    setClaimBadges: favsAndClaims.setClaimBadges,
    applyPendingPanelIntent: intentAndPet.applyPendingPanelIntent,
    refreshOptionalPermissions: auth.refreshOptionalPermissions,
    replayPendingPetQueue: pet.replayPendingPetQueue,
    runCloudFavoriteSync: favsAndClaims.runCloudFavoriteSync,
    runCloudClaimsSync: favsAndClaims.runCloudClaimsSync,
  });

  const shell = useAppShellHandlers({
    lang,
    menuTabs,
    gameTabs,
    searchState,
    uiTouchedRef,
    setLangPref,
    setDealSort,
    setBlogSort,
    setTrendingSort,
    filters,
    auth,
    favsAndClaims,
    dataSlots,
    nav,
    search,
  });

  const { filterConfig, visibleCount, totalCount } = useFilterConfig({
    lang,
    activeTab,
    subTabs,
    dealSort,
    blogSort,
    trendingSort,
    favorites: favsAndClaims.favorites,
    favFolders: favsAndClaims.favFolders,
    filters,
    dataSlots,
    onSelectSubTab: nav.handleSelectSubTab,
    onSelectDealSort: shell.handleDealSortChange,
    onSelectBlogSort: shell.handleBlogSortChange,
    onSelectTrendingSort: shell.handleTrendingSortChange,
  });

  const activeDynamicTabObj = useMemo(
    () =>
      activeDynamicTabId
        ? auth.visibleDynamicTabs.find((d) => d.id === activeDynamicTabId) ?? null
        : null,
    [activeDynamicTabId, auth.visibleDynamicTabs]
  );
  const tabLabel = activeDynamicTabObj
    ? activeDynamicTabObj.labels[lang]
    : MAIN_TAB_LABELS[lang][activeTab];

  return (
    <div className="flex h-full flex-col overflow-hidden" style={{ background: 'var(--bg)' }}>
      <GlobalTabDropShell lang={lang} enabledTabs={enabledTabs} activeTab={activeTab} activeDynamicTabId={activeDynamicTabId} onSelectTab={nav.handleSelectTab}>
        <AppTopShell
        lang={lang}
        activeTab={activeTab}
        enabledTabs={enabledTabs}
        menuTabs={menuTabs}
        gameTabs={gameTabs}
        subTabs={subTabs}
        uiPrefsLoaded={uiPrefsLoaded}
        tabsCollapsed={tabsCollapsed}
        calendarOpen={calendarOpen}
        activeDynamicTabId={activeDynamicTabId}
        activeDynamicTabObj={activeDynamicTabObj}
        searchState={searchState}
        externalDrawerIntent={externalDrawerIntent}
        filterConfig={filterConfig}
        visibleCount={visibleCount}
        totalCount={totalCount}
        auth={auth}
        pet={pet}
        favsAndClaims={favsAndClaims}
        dataSlots={dataSlots}
        filters={filters}
        nav={nav}
        intentAndPet={intentAndPet}
        search={search}
        onToggleLang={shell.handleToggleLang}
        onToggleCalendar={() => {
          if (searchState) setSearchState(null);
          setCalendarOpen((v) => !v);
        }}
        onMoveEnabledTab={shell.handleMoveEnabledTab}
        onMoveGameTab={shell.handleMoveGameTab}
        onSaveRadarSettings={shell.onSaveRadarSettings}
        onLogin={shell.onLogin}
        onLogout={shell.onLogout}
      />
      <AppMainViewport
        scrollContainerRef={scrollContainerRef}
        lang={lang}
        tabLabel={tabLabel}
        activeTab={activeTab}
        subTabs={subTabs}
        dealSort={dealSort}
        blogSort={blogSort}
        trendingSort={trendingSort}
        calendarOpen={calendarOpen}
        activeDynamicTabId={activeDynamicTabId}
        activeDynamicTabObj={activeDynamicTabObj}
        subscriptionDayFilter={subscriptionDayFilter}
        petActive={pet.petActive}
        searchState={searchState}
        onSaveRadarSettings={shell.onSaveRadarSettings}
        onLogin={shell.onLogin}
        onClearSubscriptionDayFilter={() => setSubscriptionDayFilter(null)}
        onCloseCalendar={() => setCalendarOpen(false)}
        onOpenCalendar={() => setCalendarOpen(true)}
        onQuickRemind={(target) => setQuickActionModal({ mode: 'reminder', target })}
        onQuickReport={(target) => setQuickActionModal({ mode: 'report', target })}
        auth={auth}
        nav={nav}
        search={search}
        filters={filters}
        dataSlots={dataSlots}
        favsAndClaims={favsAndClaims}
      />
      {pet.petActive && (
        <ErrorBoundary scope="view" lang={lang} fallback={null}>
          <React.Suspense fallback={null}>
            <PetMoverOverlay
              lang={lang}
              enabledTabs={enabledTabs}
              unreadNotifCount={auth.notifUnreadCount}
              onDisable={pet.handleDisablePet}
              onRefreshCurrent={intentAndPet.handlePetRefreshCurrent}
              onOpenNotifications={intentAndPet.handlePetOpenNotifications}
              onChannelAction={intentAndPet.handlePetChannelAction}
              onNoticeClick={intentAndPet.handlePetNoticeClick}
            />
          </React.Suspense>
        </ErrorBoundary>
      )}
      {quickActionModal && (
        <CardQuickActionModal
          lang={lang}
          mode={quickActionModal.mode}
          target={quickActionModal.target}
          signedIn={Boolean(auth.authSession?.user)}
          getAccessToken={auth.getOptionalAccessToken}
          todayKey={favsAndClaims.todayKey}
          onClose={() => setQuickActionModal(null)}
        />
      )}
      <TranslateFloatingControl
        lang={lang}
        onOpenQuickTranslate={() =>
          setExternalDrawerIntent((prev) => ({ drawer: 'translate', seq: (prev?.seq ?? 0) + 1 }))
        }
      />
      </GlobalTabDropShell>
    </div>
  );
};
export default App;
