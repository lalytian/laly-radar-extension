import React from 'react';
import { DomainSwitcher } from '../components/DomainSwitcher';
import { FilterControls } from '../components/FilterControls';
import { GameTabBar } from '../components/GameTabBar';
import { MainTabBar } from '../components/MainTabBar';
import { ToolDockBar } from '../components/ToolDockBar';
import { TopSearchHeader } from '../components/TopSearchHeader';
import { saveUiPrefs } from '../lib/cache';
import { dismissAnnouncementId, type DynamicChannelDef } from '../lib/channelMarket';
import {
  DEFAULT_PINNED_TOOL_IDS,
  getTabDomain,
  pickTabForDomain,
  reorderPinnedTools,
  splitTabsByDomain,
  togglePinnedTool,
  type TabDomainId,
} from '../lib/domainNavigation';
import { isLocalWorkspaceTab } from '../lib/tabRegistry';
import { useAppStore } from '../store/useAppStore';
import type {
  AuthProvider,
  Lang,
  MainTabId,
  SearchState,
} from '../types/radar';
import { AppTopBanners, SearchOverlayBanner } from './AppBanners';
import type { ExternalDrawerIntent, FilterConfig } from './types';
import type { useAppAuthAndSync } from './useAppAuthAndSync';
import type { AppDataSlotsController } from './useAppDataSlots';
import type { AppFavoritesAndClaimsController } from './useAppFavoritesAndClaims';
import type { AppFiltersController } from './useAppFilters';
import type { useAppIntentAndPetActions } from './useAppIntentAndPetActions';
import type { useAppNavigationAndTabs } from './useAppNavigationAndTabs';
import type { useAppPet } from './useAppPet';
import type { useAppSearch } from './useAppSearch';

export interface AppTopShellProps {
  lang: Lang;
  activeTab: MainTabId;
  enabledTabs: MainTabId[];
  menuTabs: MainTabId[];
  gameTabs: MainTabId[];
  subTabs: Record<MainTabId, string>;
  uiPrefsLoaded: boolean;
  tabsCollapsed: boolean;
  calendarOpen: boolean;
  activeDynamicTabId: string | null;
  activeDynamicTabObj: DynamicChannelDef | null;
  searchState: SearchState;
  externalDrawerIntent: ExternalDrawerIntent;
  filterConfig: FilterConfig;
  visibleCount: number;
  totalCount: number;
  auth: ReturnType<typeof useAppAuthAndSync>;
  pet: ReturnType<typeof useAppPet>;
  favsAndClaims: AppFavoritesAndClaimsController;
  dataSlots: AppDataSlotsController;
  filters: AppFiltersController;
  nav: ReturnType<typeof useAppNavigationAndTabs>;
  intentAndPet: ReturnType<typeof useAppIntentAndPetActions>;
  search: ReturnType<typeof useAppSearch>;
  onToggleLang: () => void;
  onToggleCalendar: () => void;
  onMoveEnabledTab: (tabId: MainTabId, direction: 'up' | 'down') => void;
  onMoveGameTab: (tabId: MainTabId, direction: 'up' | 'down') => void;
  onSaveRadarSettings: (token: string, op: string) => void;
  onLogin: (provider: AuthProvider) => void;
  onLogout: () => void;
}

export const AppTopShell: React.FC<AppTopShellProps> = ({
  lang,
  activeTab,
  enabledTabs,
  menuTabs,
  gameTabs,
  subTabs,
  uiPrefsLoaded,
  tabsCollapsed,
  calendarOpen,
  activeDynamicTabId,
  activeDynamicTabObj,
  searchState,
  externalDrawerIntent,
  filterConfig,
  visibleCount,
  totalCount,
  auth,
  pet,
  favsAndClaims,
  dataSlots,
  filters,
  nav,
  intentAndPet,
  search,
  onToggleLang,
  onToggleCalendar,
  onMoveEnabledTab,
  onMoveGameTab,
  onSaveRadarSettings,
  onLogin,
  onLogout,
}) => {
  const activeDomain = useAppStore((s) => s.activeDomain);
  const lastTabByDomain = useAppStore((s) => s.lastTabByDomain);
  const pinnedToolIds = useAppStore((s) => s.pinnedToolIds);
  const setActiveDomain = useAppStore((s) => s.setActiveDomain);
  const setPinnedToolIds = useAppStore((s) => s.setPinnedToolIds);
  const setExternalDrawerIntent = useAppStore((s) => s.setExternalDrawerIntent);

  const { radar: radarTabs, games: domainGameTabs } = splitTabsByDomain(enabledTabs);
  const hasGames = domainGameTabs.length > 0;
  const effectiveDomain: TabDomainId = activeDynamicTabId
    ? 'radar'
    : activeDomain === 'games' && !hasGames
      ? 'tools'
      : getTabDomain(activeTab) === activeDomain
        ? activeDomain
        : getTabDomain(activeTab);

  const handleSelectDomain = (domain: TabDomainId) => {
    if (domain === 'games' && !hasGames) return;
    setActiveDomain(domain);
    const targetTab = pickTabForDomain(domain, {
      enabledTabs,
      pinnedToolIds,
      lastTabByDomain,
    });
    if (targetTab) {
      nav.handleSelectTab(targetTab);
    }
  };

  const handleTogglePinTool = (tabId: MainTabId) => {
    const res = togglePinnedTool(pinnedToolIds, tabId);
    if (res.changed) {
      setPinnedToolIds(res.pinned);
      void saveUiPrefs({ pinnedToolIds: res.pinned });
    }
    return { limitReached: res.limitReached };
  };

  const handleReorderPinnedTool = (fromId: MainTabId, toId: MainTabId) => {
    const next = reorderPinnedTools(pinnedToolIds, fromId, toId);
    setPinnedToolIds(next);
    void saveUiPrefs({ pinnedToolIds: next });
  };

  const handleResetPinnedTools = () => {
    const defaults = [...DEFAULT_PINNED_TOOL_IDS];
    setPinnedToolIds(defaults);
    void saveUiPrefs({ pinnedToolIds: defaults });
  };

  const handleOpenQuickTranslate = () => {
    setExternalDrawerIntent((prev) => ({ drawer: 'translate', seq: (prev?.seq ?? 0) + 1 }));
  };

  void menuTabs;
  void gameTabs;

  return (
    <>
      <TopSearchHeader
        lang={lang}
        onToggleLang={onToggleLang}
        cacheFetchedAt={dataSlots.activeMeta.fetchedAt}
        loading={dataSlots.activeMeta.loading}
        onRefresh={() => dataSlots.ensureCurrentTabLoaded(activeTab, subTabs[activeTab], true, lang)}
        mainQuery={search.mainQuery}
        onMainQueryChange={search.setMainQuery}
        searchEngine={search.searchEngine}
        onSearchEngineChange={search.handleEngineChange}
        onMainSearch={search.handleMainSearch}
        githubQuery={search.githubQuery}
        onGithubQueryChange={search.setGithubQuery}
        onGithubSearch={() => void search.runGithubSearch(search.githubQuery, 1)}
        searchCollapsed={search.searchCollapsed}
        onToggleSearchCollapsed={search.handleToggleSearchCollapsed}
        hasActiveSearch={searchState !== null}
        radarToken={auth.radarToken}
        operatorName={auth.operatorName}
        onSaveRadarSettings={onSaveRadarSettings}
        authSession={auth.authSession}
        authBusy={auth.authBusy}
        authError={auth.authError}
        onLogin={onLogin}
        onLogout={onLogout}
        onRefreshAuth={() => void auth.handleRefreshAuth()}
        onClearAuthError={() => auth.setAuthError(null)}
        calendarOpen={calendarOpen && !searchState}
        todayClaimCount={favsAndClaims.todayClaimedKeys.size}
        onToggleCalendar={onToggleCalendar}
        installedVersion={auth.installedVersion}
        updateInfo={auth.updateInfo}
        updateChecking={auth.updateChecking}
        updateStatusNote={auth.updateStatusNote}
        onCheckUpdate={() => void auth.handleManualCheckUpdate()}
        onOpenUpdateRelease={auth.handleApplyOrOpenUpdate}
        petEnabled={pet.petActive}
        onTogglePet={pet.handleTogglePet}
        enabledTabs={enabledTabs}
        activeTab={activeTab}
        prefsLoaded={uiPrefsLoaded}
        onToggleTab={nav.handleToggleEnabledTab}
        onMoveTab={onMoveEnabledTab}
        onResetDefaultTabs={nav.handleResetDefaultTabs}
        onSelectAllTabs={nav.handleSelectAllTabs}
        notifications={auth.notifications}
        notifUnreadCount={auth.notifUnreadCount}
        onSelectNotification={(item) => void intentAndPet.handleSelectNotification(item)}
        onMarkAllNotificationsRead={() => void auth.handleMarkAllNotificationsRead()}
        onClearReadNotifications={() => void auth.handleClearReadNotifications()}
        optionalPermissions={auth.optionalPermissions}
        onPermissionsChanged={() => void auth.refreshOptionalPermissions()}
        userPrefs={auth.userPrefs}
        onUpdateUserPrefs={(patch) => void auth.handleUpdateUserPrefs(patch)}
        syncingSnapshot={auth.syncingSnapshot}
        lastSnapshotSyncAt={auth.lastSnapshotSyncAt}
        snapshotStatusMsg={auth.snapshotStatusMsg}
        onSyncSnapshotNow={() => void auth.handleSyncSnapshotNow()}
        onWipeCloudSnapshots={() => void auth.handleWipeCloudSnapshots()}
        getAccessToken={auth.getOptionalAccessToken}
        channelsManifest={auth.channelsManifest}
        enabledDynamicChannels={auth.enabledDynamicIds}
        onToggleDynamicChannel={(id) => void nav.handleToggleDynamicChannel(id)}
        onApplyChannelBundle={(ids) => void nav.handleApplyChannelBundle(ids)}
        onRefreshChannelMarket={() => void auth.handleRefreshChannelMarket(pet.firePetEvent)}
        marketRefreshing={auth.marketRefreshing}
        externalDrawerIntent={externalDrawerIntent}
      />
      <AppTopBanners
        lang={lang}
        updateInfo={auth.updateInfo}
        dismissedUpdateVersion={auth.dismissedUpdateVersion}
        activeAnnouncements={auth.activeAnnouncements}
        onApplyOrOpenUpdate={auth.handleApplyOrOpenUpdate}
        onDismissUpdate={auth.handleDismissUpdate}
        onDismissAnnouncement={(id) => void dismissAnnouncementId(id).then(auth.setDismissedAnnIds)}
      />
      <DomainSwitcher
        lang={lang}
        activeDomain={effectiveDomain}
        hasGames={hasGames}
        walletPoints={pet.gameWalletPoints}
        radarBadgeCount={auth.notifUnreadCount}
        onSelectDomain={handleSelectDomain}
      />
      {effectiveDomain === 'tools' ? (
        <ToolDockBar
          lang={lang}
          activeTab={activeTab}
          pinnedToolIds={pinnedToolIds}
          onSelectTool={nav.handleSelectTab}
          onTogglePinTool={handleTogglePinTool}
          onReorderPinnedTool={handleReorderPinnedTool}
          onResetPinnedTools={handleResetPinnedTools}
          onOpenQuickTranslate={handleOpenQuickTranslate}
        />
      ) : effectiveDomain === 'games' && hasGames ? (
        <GameTabBar
          lang={lang}
          activeTab={activeTab}
          gameTabs={domainGameTabs}
          activeDynamicTabId={activeDynamicTabId}
          walletPoints={pet.gameWalletPoints}
          onSelectTab={nav.handleSelectTab}
          onOpenMallOrCatalog={nav.handleOpenGameMall}
          onMoveTab={onMoveGameTab}
          onReorderTab={nav.handleReorderEnabledTab}
          onPinTabTop={nav.handlePinEnabledTabTop}
        />
      ) : (
        <MainTabBar
          lang={lang}
          activeTab={activeTab}
          enabledTabs={radarTabs.length > 0 ? radarTabs : ['deals']}
          dynamicTabs={auth.visibleDynamicTabs}
          activeDynamicTabId={activeDynamicTabId}
          onSelectTab={nav.handleSelectTab}
          onSelectDynamicTab={nav.handleSelectDynamicTab}
          onMoveTab={onMoveEnabledTab}
          onReorderTab={nav.handleReorderEnabledTab}
          onPinTabTop={nav.handlePinEnabledTabTop}
          collapsed={tabsCollapsed}
          onToggleCollapsed={nav.handleToggleTabsCollapsed}
          allowEmpty={false}
        />
      )}
      {searchState ? (
        <SearchOverlayBanner
          lang={lang}
          searchState={searchState}
          onClearSearch={search.handleClearSearch}
        />
      ) : !calendarOpen &&
        !activeDynamicTabObj &&
        activeTab !== 'relays' &&
        activeTab !== 'ai-news' &&
        activeTab !== 'subscriptions' &&
        !isLocalWorkspaceTab(activeTab) ? (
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
          togglePills={filterConfig.togglePills}
          quickFilter={filters.quickFilter}
          onQuickFilterChange={filters.setQuickFilter}
          quickPlaceholder={filterConfig.quickPlaceholder}
          collapsed={filters.filtersCollapsed || filters.scrollFiltersCollapsed}
          autoCollapsedByScroll={filters.scrollFiltersCollapsed && !filters.filtersCollapsed}
          onToggleCollapsed={filters.handleToggleFiltersCollapsed}
          visibleCount={visibleCount}
          totalCount={totalCount}
        />
      ) : null}
    </>
  );
};
