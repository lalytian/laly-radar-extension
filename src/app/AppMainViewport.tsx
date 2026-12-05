import React from 'react';
import type { QuickActionTarget } from '../components/CardQuickActionModal';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { ErrorCard } from '../components/ErrorCard';
import type { RepoTogglePayload } from '../components/GithubTrendingView';
import { NavFederatedSearchView } from '../components/NavFederatedSearchView';
import { GAME_TAB_IDS } from '../features/game-platform/gameMeta';
import type { DynamicChannelDef } from '../lib/channelMarket';
import type { ClaimBadgeTarget } from '../lib/claims';
import { isLocalWorkspaceTab } from '../lib/tabRegistry';
import { useAppStore } from '../store/useAppStore';
import { isKeepAliveTab } from '../store/workspaceSlice';
import type {
  AuthProvider,
  BlogSortMode,
  DealSortMode,
  Lang,
  MainTabId,
  RadarCard,
  SearchState,
  TrendingSortMode,
} from '../types/radar';
import { CachedErrorBanner } from './AppBanners';
import { BlogAndNewsTabView } from './BlogAndNewsTabView';
import { DealsSubView } from './DealsSubView';
import { ResetAndNavTabView } from './ResetAndNavTabView';
import { SearchViewportRouter } from './SearchViewportRouter';
import { ToolsTabRouter } from './ToolsTabRouter';
import { VisitedKeepAliveHost } from './VisitedKeepAliveHost';
import type { AiNewsFavoritePayload } from './types';
import type { useAppAuthAndSync } from './useAppAuthAndSync';
import type { AppDataSlotsController } from './useAppDataSlots';
import type { AppFavoritesAndClaimsController } from './useAppFavoritesAndClaims';
import type { AppFiltersController } from './useAppFilters';
import type { useAppNavigationAndTabs } from './useAppNavigationAndTabs';
import type { useAppSearch } from './useAppSearch';

export interface AppMainViewportProps {
  scrollContainerRef: React.RefObject<HTMLDivElement | null>;
  lang: Lang;
  tabLabel: string;
  activeTab: MainTabId;
  subTabs: Record<MainTabId, string>;
  dealSort: DealSortMode;
  blogSort: BlogSortMode;
  trendingSort: TrendingSortMode;
  calendarOpen: boolean;
  activeDynamicTabId: string | null;
  activeDynamicTabObj: DynamicChannelDef | null;
  subscriptionDayFilter: string | null;
  petActive: boolean;
  searchState: SearchState;
  onSaveRadarSettings: (token: string, operator: string) => void;
  onLogin: (provider: AuthProvider) => void;
  onClearSubscriptionDayFilter: () => void;
  onCloseCalendar: () => void;
  onOpenCalendar: () => void;
  onQuickRemind: (target: QuickActionTarget) => void;
  onQuickReport: (target: QuickActionTarget) => void;
  auth: ReturnType<typeof useAppAuthAndSync>;
  nav: ReturnType<typeof useAppNavigationAndTabs>;
  search: ReturnType<typeof useAppSearch>;
  filters: AppFiltersController;
  dataSlots: AppDataSlotsController;
  favsAndClaims: AppFavoritesAndClaimsController;
}

const LOCAL_OR_TOOL_TABS = new Set<MainTabId>([
  'bookmarks',
  'tab-stash',
  'tab-freezer',
  'ip-check',
  'qr-shortlink',
  'totp-calc',
  'notes',
  'relays',
  'saved',
  'subscriptions',
  ...GAME_TAB_IDS,
]);

export const AppMainViewport: React.FC<AppMainViewportProps> = ({
  scrollContainerRef,
  lang,
  tabLabel,
  activeTab,
  subTabs,
  dealSort,
  blogSort,
  trendingSort,
  calendarOpen,
  activeDynamicTabId,
  activeDynamicTabObj,
  subscriptionDayFilter,
  petActive,
  searchState,
  onSaveRadarSettings,
  onLogin,
  onClearSubscriptionDayFilter,
  onCloseCalendar,
  onOpenCalendar,
  onQuickRemind,
  onQuickReport,
  auth,
  nav,
  search,
  filters,
  dataSlots,
  favsAndClaims,
}) => {
  const { activeMeta, currentPoolCards, aiHotspots } = dataSlots;
  const enabledTabs = useAppStore((s) => s.enabledTabs);
  const showingKeepAliveTab =
    !searchState && !calendarOpen && !activeDynamicTabObj && isKeepAliveTab(activeTab);
  const listResetKey = `${lang}:${activeTab}:${subTabs[activeTab]}:${filters.dealCategory}:${filters.dealQuickMode}:${dealSort}:${filters.dealsCluesPage}:${filters.dealsCluesPageSize}:${dataSlots.rawPoolQuerySig}:${filters.rawPoolPage}:${filters.rawPoolPageSize}:${filters.rawPoolDisplayLang}:${filters.aiBenefitKind}:${filters.aiBoard}:${filters.cloudKind}:${filters.cloudStatus}:${filters.navTag}:${filters.navFavFolder}:${dataSlots.goBoardQuerySig}:${filters.blogCategory}:${filters.blogTag}:${blogSort}:${filters.quickFilter}`;

  const sharedCardHandlers = {
    favoritedKeys: favsAndClaims.favoritedKeys,
    todayClaimedKeys: favsAndClaims.todayClaimedKeys,
    claimBadgesMap: favsAndClaims.claimBadgesMap,
    navIconByHost: dataSlots.navIconByHost,
    onToggleFavorite: (card: RadarCard) => void favsAndClaims.handleToggleFavoriteCard(card),
    onAutoStampCard: (card: RadarCard) => void favsAndClaims.handleAutoStampCard(card),
    onToggleTodayStamp: (card: RadarCard) => void favsAndClaims.handleToggleTodayStamp(card),
    onTogglePermanentBadge: (card: RadarCard) =>
      void favsAndClaims.handleTogglePermanentBadge(card),
  };

  const renderNormalContent = () => {
    if (showingKeepAliveTab) return null;
    if (calendarOpen || activeDynamicTabObj || LOCAL_OR_TOOL_TABS.has(activeTab)) {
      return (
        <ToolsTabRouter
          lang={lang} calendarOpen={calendarOpen} activeDynamicTabObj={activeDynamicTabObj} activeTab={activeTab}
          signedIn={Boolean(auth.authSession?.user)} getAccessToken={auth.getOptionalAccessToken} onLogin={() => onLogin('google')}
          favoritedUrlSet={favsAndClaims.favoritedUrlSet} favorites={favsAndClaims.favorites} favFolders={favsAndClaims.favFolders}
          favoritesSyncing={favsAndClaims.favoritesSyncing} allTrendingMap={dataSlots.allTrendingMap} navIconByHost={dataSlots.navIconByHost}
          claimLogs={favsAndClaims.claimLogs} claimBadges={favsAndClaims.claimBadges} claimsSyncing={favsAndClaims.claimsSyncing}
          claimsCloudUnavailable={favsAndClaims.claimsCloudUnavailable} todayKey={favsAndClaims.todayKey} subscriptionDayFilter={subscriptionDayFilter}
          onCloseCalendar={onCloseCalendar} onOpenCalendar={onOpenCalendar}
          onSyncCloudClaims={() => void favsAndClaims.runCloudClaimsSync()}
          onUnstampByKey={(k, d) => void favsAndClaims.handleUnstampByKey(k, d)}
          onTogglePermanentByMeta={(target: ClaimBadgeTarget, curPerm: boolean) => void favsAndClaims.handleTogglePermanentByMeta(target, curPerm)}
          onOpenSubscriptions={nav.openSubscriptionsChannel} onClearSubscriptionDayFilter={onClearSubscriptionDayFilter}
          onToggleUrlFavorite={(item) => void favsAndClaims.handleToggleUrlFavorite(item)}
          onEnsureUrlFavorite={(item) => void favsAndClaims.handleEnsureUrlFavorite(item)}
          onSyncCloudFavorites={() => void favsAndClaims.runCloudFavoriteSync()}
          onRemoveSavedFavorite={(item) => void favsAndClaims.handleRemoveSavedFavorite(item)}
          onAddFavFolder={(name) => void favsAndClaims.handleAddFavFolder(name)}
          onChangeFavoriteFolder={(item, folder) => void favsAndClaims.handleChangeFavoriteFolder(item, folder)}
          onOpenGameMall={nav.handleOpenGameMall} onSelectTab={nav.handleSelectTab}
        />
      );
    }

    if (dataSlots.isNavFederatedSearchActive) {
      return (
        <NavFederatedSearchView
          lang={lang} query={filters.quickFilter} goCards={dataSlots.navFederatedSearch.goCards} fuliCards={dataSlots.navFederatedSearch.fuliCards}
          goLoading={dataSlots.goSearchState.loading} goDegradedMessage={dataSlots.goSearchState.degradedMessage}
          onRetryGoSearch={() => dataSlots.setGoSearchRetryTick((n) => n + 1)} favoritedKeys={favsAndClaims.favoritedKeys}
          onToggleFavorite={(card) => void favsAndClaims.handleToggleFavoriteCard(card)}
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
          onRetry={() => dataSlots.ensureCurrentTabLoaded(activeTab, subTabs[activeTab], true, lang)}
        />
      );
    }

    if (activeTab === 'deals') {
      const dailyFallbackCards =
        subTabs.deals === 'ai_daily'
          ? [...(dataSlots.aiCn.data?.benefits ?? []), ...(dataSlots.aiGlobal.data?.benefits ?? [])].filter(
              (c) => Boolean(c.filterKeys.daily)
            )
          : [];
      return (
        <DealsSubView
          lang={lang}
          dealsSubTab={subTabs.deals}
          aiHotspots={aiHotspots}
          filteredAiHotspots={dataSlots.filteredAiHotspots}
          aiHotspotsIncludeDead={filters.aiHotspotsIncludeDead}
          onToggleIncludeDead={() => {
            filters.setAiHotspotsEntity('all');
            filters.setAiHotspotsIncludeDead((v) => !v);
          }}
          dailyFallbackCards={dailyFallbackCards}
          dealsClues={dataSlots.dealsClues}
          dealsGames={dataSlots.dealsGames}
          dealsTools={dataSlots.dealsTools}
          dealsCluesQuerySig={dataSlots.dealsCluesQuerySig}
          debouncedDealQuery={dataSlots.debouncedDealQuery}
          rawPool={dataSlots.rawPool}
          rawPoolQuerySig={dataSlots.rawPoolQuerySig}
          rawPoolPage={filters.rawPoolPage}
          rawPoolPageSize={filters.rawPoolPageSize}
          rawPoolDisplayLang={filters.rawPoolDisplayLang}
          onSetRawPoolLangOverride={filters.setRawPoolLangOverride}
          quickFilter={filters.quickFilter}
          onJumpToRawPool={nav.handleJumpToRawPool}
          filteredCards={dataSlots.filteredCards}
          listResetKey={listResetKey}
          {...sharedCardHandlers}
          onQuickRemind={onQuickRemind}
          onQuickReport={onQuickReport}
          onDealsCluesPageChange={dataSlots.handleDealsCluesPageChange}
          onDealsCluesPageSizeChange={dataSlots.handleDealsCluesPageSizeChange}
          onRawPoolPageChange={dataSlots.handleRawPoolPageChange}
          onRawPoolNextCursor={dataSlots.handleRawPoolNextCursor}
          onRawPoolPrevCursor={dataSlots.handleRawPoolPrevCursor}
          onRawPoolPageSizeChange={dataSlots.handleRawPoolPageSizeChange}
        />
      );
    }

    if (activeTab === 'reset' || activeTab === 'nav') {
      return (
        <ResetAndNavTabView
          lang={lang}
          activeTab={activeTab}
          subTab={subTabs[activeTab]}
          quickFilter={filters.quickFilter}
          resetData={dataSlots.resetData}
          resetPlatforms={dataSlots.resetPlatforms}
          resetProduct={filters.resetProduct}
          onSelectResetProduct={filters.setResetProduct}
          resetSubscribedKeys={dataSlots.resetSubscribedKeys}
          onToggleResetSubscribe={(pk) => void dataSlots.handleToggleResetSubscribe(pk)}
          resetVoteHint={dataSlots.resetVoteHint}
          onDismissResetVoteHint={() => dataSlots.setResetVoteHint(null)}
          resetVoteMap={dataSlots.resetVoteMap}
          onResetVote={(id, vote) => void dataSlots.handleSubmitResetVote(id, vote)}
          navData={dataSlots.navData}
          navTag={filters.navTag}
          goBoard={dataSlots.goBoard}
          goBoardQuerySig={dataSlots.goBoardQuerySig}
          goLoadingMore={dataSlots.goLoadingMore}
          onLoadMoreGoBoard={() => void dataSlots.handleLoadMoreGoBoard()}
          navAddFolderOpen={filters.navAddFolderOpen}
          onSetNavAddFolderOpen={filters.setNavAddFolderOpen}
          navAddFolderDraft={filters.navAddFolderDraft}
          onSetNavAddFolderDraft={filters.setNavAddFolderDraft}
          onAddFavFolder={(name) => void favsAndClaims.handleAddFavFolder(name)}
          onSetNavFavFolder={filters.setNavFavFolder}
          filteredCards={dataSlots.filteredCards}
          listResetKey={listResetKey}
          {...sharedCardHandlers}
          onQuickRemind={onQuickRemind}
          onQuickReport={onQuickReport}
        />
      );
    }

    return (
      <BlogAndNewsTabView
        lang={lang}
        activeTab={activeTab}
        subTab={subTabs[activeTab]}
        signedIn={Boolean(auth.authSession?.user)}
        accessToken={auth.authSession?.access_token}
        getAccessToken={auth.getOptionalAccessToken}
        quickFilter={filters.quickFilter}
        trendingLang={filters.trendingLang}
        trendingSort={trendingSort}
        filteredTrendingItems={dataSlots.filteredTrendingItems}
        allTrendingMap={dataSlots.allTrendingMap}
        savedRepoFavs={dataSlots.savedRepoFavs}
        onToggleFavoriteRepo={(repo: RepoTogglePayload) =>
          void favsAndClaims.handleToggleFavoriteRepo(repo)
        }
        onRefreshTrending={() =>
          dataSlots.ensureCurrentTabLoaded('trending', subTabs.trending, true, lang)
        }
        onToggleFavoriteEvent={(ev: AiNewsFavoritePayload) =>
          void favsAndClaims.handleToggleFavoriteEvent(ev)
        }
        rankingsData={dataSlots.rankingsData}
        filteredCards={dataSlots.filteredCards}
        listResetKey={listResetKey}
        {...sharedCardHandlers}
        onQuickRemind={onQuickRemind}
        onQuickReport={onQuickReport}
      />
    );
  };

  return (
    <main
      ref={scrollContainerRef}
      data-pet-feed-area="true"
      className={
        !searchState && (calendarOpen || isLocalWorkspaceTab(activeTab))
          ? 'flex-1 min-h-0 overflow-hidden'
          : `flex-1 overflow-y-auto radar-scroll${petActive ? ' pb-14' : ''}`
      }
    >
      <ErrorBoundary
        scope="view"
        lang={lang}
        resetKey={`${activeTab}:${activeDynamicTabId ?? ''}:${searchState?.mode ?? ''}`}
      >
        <React.Suspense
          fallback={
            <div className="px-4 py-8 text-center text-xs" style={{ color: 'var(--muted)' }}>
              {lang === 'zh' ? '正在加载视图…' : 'Loading view...'}
            </div>
          }
        >
          <VisitedKeepAliveHost
            lang={lang}
            activeTab={activeTab}
            enabledTabs={enabledTabs}
            hiddenAll={!showingKeepAliveTab}
            favoritedUrlSet={favsAndClaims.favoritedUrlSet}
            onToggleUrlFavorite={(item) => void favsAndClaims.handleToggleUrlFavorite(item)}
            onEnsureUrlFavorite={(item) => void favsAndClaims.handleEnsureUrlFavorite(item)}
          />
          {searchState ? (
            <SearchViewportRouter
              lang={lang}
              searchState={searchState}
              radarToken={auth.radarToken}
              operatorName={auth.operatorName}
              authSession={auth.authSession}
              authBusy={auth.authBusy}
              authError={auth.authError}
              resolveFreshJwt={auth.resolveFreshJwt}
              onSaveRadarSettings={onSaveRadarSettings}
              onLogin={onLogin}
              onRunDeepSearch={(q) => void search.runDeepSearch(q)}
              onUpdateDeepMarks={search.handleUpdateDeepMarks}
              onRunGithubSearch={(q, page) => void search.runGithubSearch(q, page)}
              onJumpToRawPool={nav.handleJumpToRawPool}
              {...sharedCardHandlers}
              onToggleFavoriteRepo={(repo) => void favsAndClaims.handleToggleFavoriteRepo(repo)}
            />
          ) : (
            <>
              {!calendarOpen &&
                !activeDynamicTabObj &&
                activeTab !== 'relays' &&
                activeTab !== 'ai-news' &&
                activeTab !== 'subscriptions' &&
                !isLocalWorkspaceTab(activeTab) &&
                activeMeta.error &&
                activeMeta.fetchedAt !== null && (
                  <CachedErrorBanner
                    lang={lang}
                    errorMessage={activeMeta.error}
                    onRetry={() =>
                      dataSlots.ensureCurrentTabLoaded(activeTab, subTabs[activeTab], true, lang)
                    }
                  />
                )}
              {renderNormalContent()}
            </>
          )}
        </React.Suspense>
      </ErrorBoundary>
    </main>
  );
};
