import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../src/App';
import {
  AppTopBanners,
  CachedErrorBanner,
  SearchOverlayBanner,
} from '../../src/app/AppBanners';
import { BlogAndNewsTabView } from '../../src/app/BlogAndNewsTabView';
import { DealsSubView } from '../../src/app/DealsSubView';
import { ResetAndNavTabView } from '../../src/app/ResetAndNavTabView';
import { SearchViewportRouter } from '../../src/app/SearchViewportRouter';
import { ToolsTabRouter } from '../../src/app/ToolsTabRouter';
import { emptySlot } from '../../src/app/types';
import { AiHotspotsView } from '../../src/components/AiHotspotsView';
import { AiNewsView } from '../../src/components/AiNewsView';
import { CardQuickActionModal } from '../../src/components/CardQuickActionModal';
import { ClaimCalendarView } from '../../src/components/ClaimCalendarView';
import { DailyClaimsView } from '../../src/components/DailyClaimsView';
import { DeepSearchView } from '../../src/components/DeepSearchView';
import { DynamicChannelView } from '../../src/components/DynamicChannelView';
import { ErrorCard } from '../../src/components/ErrorCard';
import { ExtensionSettingsSection } from '../../src/components/ExtensionSettingsSection';
import { FilterControls } from '../../src/components/FilterControls';
import { GameTabBar } from '../../src/components/GameTabBar';
import { GithubSearchView } from '../../src/components/GithubSearchView';
import { GithubTrendingView } from '../../src/components/GithubTrendingView';
import { InfiniteCardList } from '../../src/components/InfiniteCardList';
import { MainTabBar } from '../../src/components/MainTabBar';
import { NavFederatedSearchView } from '../../src/components/NavFederatedSearchView';
import { NavTreeView } from '../../src/components/NavTreeView';
import { NotesView } from '../../src/components/NotesView';
import { NotificationDrawer } from '../../src/components/NotificationDrawer';
import { PaginationBar } from '../../src/components/PaginationBar';
import { RankingsView } from '../../src/components/RankingsView';
import { RelaysView } from '../../src/components/RelaysView';
import { ResetEnhanceStrip } from '../../src/components/ResetEnhanceStrip';
import { ResetSourcesView } from '../../src/components/ResetSourcesView';
import { SavedFavoritesView } from '../../src/components/SavedFavoritesView';
import { SubscriptionsView } from '../../src/components/SubscriptionsView';
import { TopSearchHeader } from '../../src/components/TopSearchHeader';
import { VendorMedal } from '../../src/components/VendorMedal';
import { CalendarMonthGrid } from '../../src/components/calendar/CalendarMonthGrid';
import { ClaimSelectedDaySection, ClaimSummaryAndBadges } from '../../src/components/calendar/ClaimBadgesSection';
import { RemindersSection } from '../../src/components/calendar/RemindersSection';
import { DeepSearchLayerCard } from '../../src/components/deep-search/DeepSearchLayerCard';
import { DeepSearchPublicSection } from '../../src/components/deep-search/DeepSearchPublicSection';
import { HeaderAccountDrawer } from '../../src/components/header/HeaderAccountDrawer';
import { NoteEditorPane } from '../../src/components/notes/NoteEditorPane';
import { NoteImagePreviewModal, NoteSidebarList } from '../../src/components/notes/NoteSidebarList';
import { RelayItemCard } from '../../src/components/relays/RelayItemCard';
import { SavedClaimsSection } from '../../src/components/saved/SavedClaimsSection';
import { SavedFavoriteRow } from '../../src/components/saved/SavedFavoriteRow';
import { SavedToolbar } from '../../src/components/saved/SavedToolbar';
import { ChannelRecordCard } from '../../src/components/settings/ChannelRecordCard';
import { NotificationsSettingsCard } from '../../src/components/settings/NotificationsSettingsCard';
import { SyncAndDevicesCard } from '../../src/components/settings/SyncAndDevicesCard';
import { SubscriptionFormModal } from '../../src/components/subscriptions/SubscriptionFormModal';
import { SubscriptionItemRow } from '../../src/components/subscriptions/SubscriptionItemRow';
import { SubscriptionSummaryCard } from '../../src/components/subscriptions/SubscriptionSummaryCard';
import type { AiHotspotsResult } from '../../src/adapters/aiHotspots';
import type { DealsResult } from '../../src/adapters/deals.filters';
import type { GoBoardResult } from '../../src/adapters/goNav.parsers';
import type { NavResult } from '../../src/adapters/navBootstrap';
import type { RankingsResult } from '../../src/adapters/rankings';
import type { RawPoolResult } from '../../src/adapters/rawPool.parsers';
import { DEFAULT_USER_PREFERENCES } from '../../src/lib/preferencesSchema';
import type {
  AuthSession,
  ClaimBadgeItem,
  ClaimLogItem,
  FavoriteItem,
  Lang,
  NoteItem,
  RadarCard,
  TrendingRepoItem,
} from '../../src/types/radar';

const sampleCard: RadarCard = {
  id: 'deal:1',
  favKey: 'deal:1',
  claimKey: 'deal:1',
  claimSourceTab: 'deals',
  title: 'Claude Free API Credit',
  vendor: 'Anthropic',
  url: 'https://anthropic.com',
  summary: 'Get $5 credit',
  metaLine: 'Score 9.2 · AI',
  badges: [{ text: 'AI 额度', tone: 'accent' }],
  score: 9.2,
  createdAt: '2026-12-04T00:00:00Z',
  filterKeys: { category: 'ai_credit', kind: 'free', status: 'ok' },
  searchText: 'claude free api credit anthropic',
};

const sampleRepo: TrendingRepoItem = {
  id: 'r1',
  full_name: 'org/awesome-ai',
  description: 'Open source AI toolkit',
  aiSummary: '开源 AI 工具箱',
  html_url: 'https://github.com/org/awesome-ai',
  homepage: 'https://awesome.dev',
  language: 'TypeScript',
  topics: ['ai', 'agents'],
  stars: 4200,
  delta24h: 120,
  delta72h: 300,
  delta7d: 750,
  enteredAt: 1700000000000,
  observedAt: 1700000000000,
  searchText: 'org/awesome-ai open source ai toolkit',
};

const sampleAuth: AuthSession = {
  access_token: 'tok-1',
  refresh_token: 'rt-1',
  expires_at: Date.now() + 3600_000,
  user: {
    id: 'u1',
    display_name: 'Laly User',
    email: 'user@lalyvip.com',
    role: 'admin',
    avatar_url: 'https://lalyvip.com/avatar.png',
  },
};

const sampleFav: FavoriteItem = {
  id: 'fav-1',
  item_key: 'repo:org/awesome-ai',
  item_type: 'repo',
  source_site: 'trending.lalyvip.com',
  title: 'org/awesome-ai',
  url: 'https://github.com/org/awesome-ai',
  folder: 'AI 工作流',
  note: 'Great repo',
  updated_at: '2026-12-04T00:00:00Z',
};

const sampleClaimLogs: ClaimLogItem[] = [
  {
    claim_key: 'deal:1',
    source_tab: 'deals',
    title: 'Claude Free API Credit',
    vendor: 'Anthropic',
    url: 'https://anthropic.com',
    claim_date: '2026-12-04',
    updated_at: '2026-12-04T08:00:00Z',
  },
];

const sampleClaimBadges: ClaimBadgeItem[] = [
  {
    claim_key: 'deal:1',
    badge_mode: 'permanent',
    source_tab: 'deals',
    title: 'Claude Free API Credit',
    vendor: 'Anthropic',
    url: 'https://anthropic.com',
    updated_at: '2026-12-04T08:00:00Z',
  },
];

const noop = () => {};
const asyncNoop = async () => undefined;
const samplePermissions = {
  bookmarks: true,
  favicon: true,
  tabs: true,
  tabGroups: false,
  notifications: true,
};

describe('Core App views, routers, and components SSR markup coverage', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('renders App root and src/app/* banner & sub-view components cleanly in zh and en', () => {
    const appHtml = renderToStaticMarkup(React.createElement(App));
    expect(appHtml).toContain('Laly');

    for (const lang of ['zh', 'en'] as Lang[]) {
      const banners = renderToStaticMarkup(
        React.createElement(AppTopBanners, {
          lang,
          updateInfo: {
            hasUpdate: true,
            latestVersion: '1.2.0',
            currentVersion: '1.1.1',
            releaseName: 'v1.2.0',
            releaseUrl: 'https://github.com/lalytian/laly-radar-extension/releases',
            downloadUrl: 'https://lalyvip.com/ext.zip',
            publishedAt: '2026-12-04T00:00:00Z',
            isCws: false,
            checkedAt: Date.now(),
            storeUrl: 'https://chromewebstore.google.com',
            cwsPendingVersion: undefined,
          },
          dismissedUpdateVersion: '',
          activeAnnouncements: [
            {
              id: 'ann-1',
              level: 'warn',
              zh: '维护通知',
              en: 'Maintenance Notice',
              actionUrl: 'https://lalyvip.com/',
              dismissible: true,
            },
          ],
          onApplyOrOpenUpdate: noop,
          onDismissUpdate: noop,
          onDismissAnnouncement: noop,
        })
      );
      expect(banners).toContain('1.2.0');

      const searchBanner = renderToStaticMarkup(
        React.createElement(SearchOverlayBanner, {
          lang,
          searchState: { mode: 'pool', query: 'claude', sourceLabel: 'Deals', cards: [sampleCard], notice: 'Note' },
          onClearSearch: noop,
        })
      );
      expect(searchBanner).toContain('claude');

      const cachedErr = renderToStaticMarkup(
        React.createElement(CachedErrorBanner, {
          lang,
          errorMessage: 'Timeout',
          onRetry: noop,
        })
      );
      expect(cachedErr).toContain('Timeout');

      const dealsSub = renderToStaticMarkup(
        React.createElement(DealsSubView, {
          lang,
          dealsSubTab: 'clues',
          aiHotspots: emptySlot<AiHotspotsResult>(),
          filteredAiHotspots: [],
          aiHotspotsIncludeDead: false,
          onToggleIncludeDead: noop,
          dailyFallbackCards: [sampleCard],
          dealsClues: {
            data: {
              cards: [sampleCard],
              categoryChips: [],
              mustGrab: false,
              totalCount: 1,
              matchedTotal: 1,
              hasMore: false,
              nextOffset: 0,
              pagination: { page: 1, page_size: 20, total: 1, total_pages: 1, offset: 0, has_prev: false, has_more: false, max_jump_page: 1 },
              querySignature: 'sig',
              fetchedAt: Date.now(),
            },
            loading: false,
            error: null,
          },
          dealsGames: emptySlot<DealsResult>(),
          dealsTools: emptySlot<DealsResult>(),
          dealsCluesQuerySig: 'sig',
          debouncedDealQuery: '',
          rawPool: emptySlot<RawPoolResult>(),
          rawPoolQuerySig: 'raw-sig',
          rawPoolPage: 1,
          rawPoolPageSize: 50,
          rawPoolDisplayLang: lang,
          onSetRawPoolLangOverride: noop,
          quickFilter: 'claude',
          onJumpToRawPool: noop,
          filteredCards: [sampleCard],
          listResetKey: 'k1',
          favoritedKeys: new Set(['deal:1']),
          todayClaimedKeys: new Set(['deal:1']),
          claimBadgesMap: new Map([['deal:1', sampleClaimBadges[0]]]),
          navIconByHost: new Map(),
          onToggleFavorite: noop,
          onAutoStampCard: noop,
          onToggleTodayStamp: noop,
          onTogglePermanentBadge: noop,
          onQuickRemind: noop,
          onQuickReport: noop,
          onDealsCluesPageChange: noop,
          onDealsCluesPageSizeChange: noop,
          onRawPoolPageChange: noop,
          onRawPoolNextCursor: noop,
          onRawPoolPrevCursor: noop,
          onRawPoolPageSizeChange: noop,
        })
      );
      expect(dealsSub).toContain('Claude Free API Credit');

      const resetView = renderToStaticMarkup(
        React.createElement(ResetAndNavTabView, {
          lang,
          activeTab: 'reset',
          subTab: 'all',
          quickFilter: '',
          resetData: {
            data: {
              cards: [sampleCard],
              sources: [],
              productChips: [{ key: 'codex', label: 'Codex', count: 1 }],
              statusChips: [],
              kindCounts: { all: 1, teaser: 0, reset: 1, card: 0 },
              sourcesLive: 1,
              sourcesTotal: 1,
              generatedCst: '2026-12-04 12:00',
              totalCount: 1,
              fetchedAt: Date.now(),
            },
            loading: false,
            error: null,
          },
          resetPlatforms: [{ key: 'codex', name: 'Codex', status: 'landed', statusLabel: 'Restored' }],
          resetProduct: 'all',
          onSelectResetProduct: noop,
          resetSubscribedKeys: new Set(['codex']),
          onToggleResetSubscribe: noop,
          resetVoteHint: 'Sign in to vote',
          onDismissResetVoteHint: noop,
          resetVoteMap: {},
          onResetVote: noop,
          navData: emptySlot<NavResult>(),
          navTag: 'all',
          goBoard: emptySlot<GoBoardResult>(),
          goBoardQuerySig: 'go',
          goLoadingMore: false,
          onLoadMoreGoBoard: noop,
          navAddFolderOpen: false,
          onSetNavAddFolderOpen: noop,
          navAddFolderDraft: '',
          onSetNavAddFolderDraft: noop,
          onAddFavFolder: noop,
          onSetNavFavFolder: noop,
          filteredCards: [sampleCard],
          listResetKey: 'reset-k',
          favoritedKeys: new Set<string>(),
          todayClaimedKeys: new Set<string>(),
          claimBadgesMap: new Map<string, ClaimBadgeItem>(),
          navIconByHost: new Map<string, string>(),
          onToggleFavorite: noop,
          onAutoStampCard: noop,
          onToggleTodayStamp: noop,
          onTogglePermanentBadge: noop,
          onQuickRemind: noop,
          onQuickReport: noop,
        })
      );
      expect(resetView).toContain('Codex');

      const blogView = renderToStaticMarkup(
        React.createElement(BlogAndNewsTabView, {
          lang,
          activeTab: 'blog',
          subTab: 'all',
          signedIn: true,
          accessToken: 'tok-1',
          getAccessToken: asyncNoop,
          quickFilter: '',
          trendingLang: 'all',
          trendingSort: 'delta24h',
          filteredTrendingItems: [sampleRepo],
          allTrendingMap: new Map([['org/awesome-ai', sampleRepo]]),
          savedRepoFavs: [sampleFav],
          favoritedKeys: new Set(['deal:1']),
          onToggleFavoriteRepo: noop,
          onRefreshTrending: noop,
          onToggleFavoriteEvent: noop,
          rankingsData: emptySlot<RankingsResult>(),
          navIconByHost: new Map<string, string>(),
          filteredCards: [sampleCard],
          listResetKey: 'blog-k',
          todayClaimedKeys: new Set<string>(),
          claimBadgesMap: new Map<string, ClaimBadgeItem>(),
          onToggleFavorite: noop,
          onAutoStampCard: noop,
          onToggleTodayStamp: noop,
          onTogglePermanentBadge: noop,
          onQuickRemind: noop,
          onQuickReport: noop,
        })
      );
      expect(blogView).toContain('Claude Free API Credit');

      const dynRouter = renderToStaticMarkup(
        React.createElement(ToolsTabRouter, {
          lang,
          calendarOpen: false,
          activeDynamicTabObj: {
            id: 'dyn-ai',
            group: 'radar',
            template: 'feed',
            minExtVersion: '1.0.0',
            defaultEnabled: true,
            defaultSubTab: 'feed',
            webUrl: 'https://lalyvip.com/digest',
            labels: { zh: 'AI 晚报', en: 'AI Digest' },
            descriptions: { zh: '描述', en: 'Desc' },
            endpoint: 'https://lalyvip.com/deal/api/digest',
            supportsNotify: true,
            defaultNotifyLevel: 'badge',
          },
          activeTab: 'deals',
          signedIn: true,
          getAccessToken: asyncNoop,
          favoritedUrlSet: new Set<string>(),
          favorites: [sampleFav],
          favFolders: ['AI 工作流'],
          favoritesSyncing: false,
          allTrendingMap: new Map(),
          navIconByHost: new Map(),
          claimLogs: sampleClaimLogs,
          claimBadges: sampleClaimBadges,
          claimsSyncing: false,
          claimsCloudUnavailable: false,
          todayKey: '2026-12-04',
          subscriptionDayFilter: null,
          onCloseCalendar: noop,
          onOpenCalendar: noop,
          onSyncCloudClaims: noop,
          onUnstampByKey: noop,
          onTogglePermanentByMeta: noop,
          onOpenSubscriptions: noop,
          onClearSubscriptionDayFilter: noop,
          onToggleUrlFavorite: noop,
          onEnsureUrlFavorite: noop,
          onSyncCloudFavorites: noop,
          onRemoveSavedFavorite: noop,
          onAddFavFolder: noop,
          onChangeFavoriteFolder: noop,
          onOpenGameMall: noop,
          onSelectTab: noop,
        })
      );
      expect(dynRouter).toContain('AI');

      const searchRouter = renderToStaticMarkup(
        React.createElement(SearchViewportRouter, {
          lang,
          searchState: { mode: 'pool', query: 'claude', sourceLabel: 'Deals', cards: [sampleCard] },
          radarToken: 'tok',
          operatorName: 'op',
          authSession: sampleAuth,
          authBusy: false,
          authError: null,
          favoritedKeys: new Set<string>(),
          todayClaimedKeys: new Set<string>(),
          claimBadgesMap: new Map(),
          navIconByHost: new Map(),
          resolveFreshJwt: async () => 'tok',
          onSaveRadarSettings: noop,
          onLogin: noop,
          onRunDeepSearch: noop,
          onUpdateDeepMarks: noop,
          onRunGithubSearch: noop,
          onJumpToRawPool: noop,
          onToggleFavorite: noop,
          onToggleFavoriteRepo: noop,
          onAutoStampCard: noop,
          onToggleTodayStamp: noop,
          onTogglePermanentBadge: noop,
        })
      );
      expect(searchRouter).toContain('Claude Free API Credit');
    }
  });

  it('renders all primary components (Header, TabBars, Filters, Pagination, Views) cleanly in zh and en', () => {
    for (const lang of ['zh', 'en'] as Lang[]) {
      const headerHtml = renderToStaticMarkup(
        React.createElement(TopSearchHeader, {
          lang,
          onToggleLang: noop,
          cacheFetchedAt: Date.now() - 60_000,
          loading: false,
          onRefresh: noop,
          mainQuery: 'claude',
          onMainQueryChange: noop,
          searchEngine: 'pool',
          onSearchEngineChange: noop,
          onMainSearch: noop,
          githubQuery: 'agent',
          onGithubQueryChange: noop,
          onGithubSearch: noop,
          searchCollapsed: false,
          onToggleSearchCollapsed: noop,
          hasActiveSearch: true,
          radarToken: 'rtok',
          operatorName: 'op',
          onSaveRadarSettings: noop,
          authSession: sampleAuth,
          authBusy: false,
          authError: null,
          onLogin: noop,
          onLogout: noop,
          onRefreshAuth: noop,
          onClearAuthError: noop,
          calendarOpen: false,
          todayClaimCount: 2,
          onToggleCalendar: noop,
          installedVersion: '1.1.1',
          updateInfo: null,
          updateChecking: false,
          updateStatusNote: 'latest',
          onCheckUpdate: noop,
          onOpenUpdateRelease: noop,
          petEnabled: true,
          onTogglePet: noop,
          enabledTabs: ['deals', 'bookmarks', 'notes', 'saved'],
          activeTab: 'deals',
          onToggleTab: noop,
          onMoveTab: noop,
          onResetDefaultTabs: noop,
          onSelectAllTabs: noop,
          notifications: [
            {
              id: 'n1',
              kind: 'deal',
              channelId: 'deals',
              title: 'New Deal',
              body: 'Check now',
              read: false,
              createdAt: '2026-12-04T00:00:00Z',
            },
          ],
          notifUnreadCount: 1,
          userPrefs: DEFAULT_USER_PREFERENCES,
          enabledDynamicChannels: [],
        })
      );
      expect(headerHtml).toContain('Laly');

      expect(
        renderToStaticMarkup(
          React.createElement(MainTabBar, {
            lang,
            activeTab: 'deals',
            enabledTabs: ['deals', 'bookmarks', 'notes', 'saved'],
            onSelectTab: noop,
            collapsed: false,
            onToggleCollapsed: noop,
          })
        )
      ).toContain('data-testid="main-tab-deals"');

      expect(
        renderToStaticMarkup(
          React.createElement(GameTabBar, {
            lang,
            activeTab: 'wooden-fish',
            gameTabs: ['game-mall', 'wooden-fish', 'weapon-forge', 'gold-mines'],
            walletPoints: 120,
            onSelectTab: noop,
            onOpenMallOrCatalog: noop,
          })
        )
      ).toContain('120');

      expect(
        renderToStaticMarkup(
          React.createElement(FilterControls, {
            lang,
            subTabs: [
              { key: 'clues', label: 'Clues', count: 10 },
              { key: 'raw', label: 'Raw', count: 100 },
            ],
            activeSubTab: 'clues',
            onSelectSubTab: noop,
            sortOptions: [{ key: 'newest', label: 'Newest' }],
            activeSort: 'newest',
            onSelectSort: noop,
            primaryChips: [{ key: 'ai_credit', label: 'AI', count: 5 }],
            activePrimary: 'all',
            onSelectPrimary: noop,
            secondaryChips: [{ key: 'sub', label: 'Sub', count: 2 }],
            activeSecondary: 'all',
            onSelectSecondary: noop,
            togglePills: [{ key: 'rec', label: 'Rec', active: true, onToggle: noop }],
            quickFilter: 'api',
            onQuickFilterChange: noop,
            visibleCount: 5,
            totalCount: 10,
            collapsed: false,
            onToggleCollapsed: noop,
          })
        )
      ).toContain('data-testid="filter-controls-expanded"');

      expect(
        renderToStaticMarkup(
          React.createElement(PaginationBar, {
            lang,
            pagination: { page: 2, page_size: 20, total: 100, total_pages: 5, offset: 20, max_jump_page: 5, has_prev: true, has_more: true },
            itemCount: 20,
            onPageChange: noop,
            onPageSizeChange: noop,
          })
        )
      ).toContain('100');

      expect(
        renderToStaticMarkup(
          React.createElement(ErrorCard, { lang, sourceName: 'Deals', message: 'Net error', onRetry: noop })
        )
      ).toContain('Net error');

      expect(
        renderToStaticMarkup(
          React.createElement(InfiniteCardList, {
            lang,
            cards: [sampleCard],
            resetKey: 'k',
            favoritedKeys: new Set(['deal:1']),
            onToggleFavorite: noop,
          })
        )
      ).toContain('Claude Free API Credit');

      expect(
        renderToStaticMarkup(
          React.createElement(VendorMedal, { vendor: 'OpenAI', title: 'OpenAI', variant: 'permanent', size: 'md' })
        )
      ).toContain('<svg');

      expect(
        renderToStaticMarkup(
          React.createElement(AiHotspotsView, {
            lang,
            items: [
              {
                id: 1,
                key: 'k1',
                entity: 'OpenAI',
                bucket: 'model',
                status: 'active_claim',
                statusLabel: 'Active',
                score: 95,
                headline: 'GPT Update',
                claimGuide: 'Open link and claim',
                verdict: 'Worth claiming',
                platforms: 1,
                platformCounts: { 'x.com': 1 },
                mentions: 5,
                recent2h: 2,
                primaryUrl: 'https://x.com/1',
                samples: [{ signal_id: 1, title: 'Tweet', url: 'https://x.com/1', platform: 'x.com' }],
                searchText: 'openai gpt update',
              },
            ],
            totalItems: 1,
            badgeCount: 1,
            from304: false,
            includeDead: false,
            onToggleIncludeDead: noop,
            initialExpandedIds: [1],
          })
        )
      ).toContain('GPT Update');

      expect(
        renderToStaticMarkup(
          React.createElement(AiNewsView, {
            lang,
            signedIn: true,
            favoritedKeys: new Set<string>(),
            onToggleFavoriteEvent: noop,
          })
        )
      ).toContain('AI');

      expect(
        renderToStaticMarkup(
          React.createElement(DynamicChannelView, {
            lang,
            channel: {
              id: 'dyn-1',
              group: 'radar',
              template: 'feed',
              minExtVersion: '1.0.0',
              defaultEnabled: true,
              defaultSubTab: 'feed',
              webUrl: 'https://lalyvip.com/dyn',
              labels: { zh: '动态', en: 'Dynamic' },
              descriptions: { zh: '描述', en: 'Desc' },
              endpoint: 'https://lalyvip.com/deal/api/dyn',
              supportsNotify: true,
              defaultNotifyLevel: 'badge',
            },
          })
        )
      ).toBeTruthy();

      expect(
        renderToStaticMarkup(
          React.createElement(DailyClaimsView, {
            lang,
            fallbackCards: [sampleCard],
            todayClaimedKeys: new Set<string>(),
            claimBadgesMap: new Map<string, ClaimBadgeItem>(),
            onToggleStampCard: noop,
            onTogglePermanentCard: noop,
          })
        )
      ).toContain('data-testid="daily-countdown-cst"');

      expect(
        renderToStaticMarkup(
          React.createElement(GithubSearchView, {
            lang,
            query: 'ai',
            items: [
              {
                id: 1,
                full_name: 'org/ai',
                html_url: 'https://github.com/org/ai',
                description: 'AI repo',
                stargazers_count: 100,
                language: 'TypeScript',
                topics: ['ai'],
                tracked: true,
              },
            ],
            total: 1,
            page: 1,
            pages: 1,
            loading: false,
            loadingMore: false,
            onRetry: noop,
            onLoadMore: noop,
          })
        )
      ).toContain('org/ai');

      expect(
        renderToStaticMarkup(
          React.createElement(GithubTrendingView, {
            lang,
            mode: 'hot',
            items: [sampleRepo],
            allTrendingMap: new Map([['org/awesome-ai', sampleRepo]]),
            savedRepoFavs: [sampleFav],
            favoritedKeys: new Set(['repo:org/awesome-ai']),
            onToggleFavoriteRepo: noop,
            quickFilter: '',
            resetKey: 'gh-k',
          })
        )
      ).toContain('org/awesome-ai');

      expect(
        renderToStaticMarkup(
          React.createElement(RankingsView, {
            lang,
            categoryFilter: 'all',
            data: {
              generatedDate: '2026-12-04',
              modelsCard: {
                key: 'value',
                mode: 'table',
                subtitle: 'Value Rankings',
                ctaLabel: 'Open',
                links: { trends: 'https://lalyvip.com/rankings' },
                items: [{ rank: 1, name: 'Claude', creator: 'Anthropic', score: 99, url: 'https://anthropic.com' }],
              },
              externalBoards: [
                {
                  id: 'b1',
                  category: 'coding',
                  name: 'Vibe',
                  nameEn: 'Vibe',
                  provider: 'Vals',
                  tag: 'Coding',
                  tagEn: 'Coding',
                  summary: 'Benchmark',
                  summaryEn: 'Benchmark',
                  url: 'https://vals.ai',
                  featured: true,
                },
              ],
              fetchedAt: Date.now(),
            },
            quickFilter: '',
          })
        )
      ).toContain('Vibe');

      expect(
        renderToStaticMarkup(
          React.createElement(RelaysView, {
            lang,
            signedIn: true,
            favoritedUrlSet: new Set<string>(),
            onToggleFavorite: noop,
          })
        )
      ).toContain('data-testid="relays-view"');

      expect(
        renderToStaticMarkup(
          React.createElement(ResetSourcesView, {
            lang,
            sources: [{ id: 's1', name: 'X Feed', products: ['codex'], status: 'ok', statusLabel: 'OK', count: 12 }],
            sourcesLive: 1,
            sourcesTotal: 1,
            generatedCst: '2026-12-04 12:00',
            quickFilter: '',
          })
        )
      ).toContain('X Feed');

      expect(
        renderToStaticMarkup(
          React.createElement(ResetEnhanceStrip, {
            lang,
            platforms: [{ key: 'codex', name: 'Codex', status: 'landed', statusLabel: 'Restored' }],
            fallbackChips: [],
            activeProduct: 'all',
            onSelectProduct: noop,
            subscribedKeys: new Set(['codex']),
            onToggleSubscribe: noop,
          })
        )
      ).toContain('Codex');

      expect(
        renderToStaticMarkup(
          React.createElement(NavTreeView, {
            lang,
            groups: [
              {
                category: { id: 1, slug: 'ai', name: 'AI Tools', sort_order: 1 },
                cards: [sampleCard],
              },
            ],
            activeTag: 'all',
            quickFilter: '',
          })
        )
      ).toContain('AI Tools');

      expect(
        renderToStaticMarkup(
          React.createElement(NavFederatedSearchView, {
            lang,
            query: 'claude',
            goCards: [sampleCard],
            fuliCards: [sampleCard],
            goLoading: false,
            goDegradedMessage: 'Fallback active',
            onRetryGoSearch: noop,
          })
        )
      ).toContain('Fallback active');

      expect(
        renderToStaticMarkup(
          React.createElement(NotesView, { lang })
        )
      ).toBeTruthy();

      expect(
        renderToStaticMarkup(
          React.createElement(SubscriptionsView, {
            lang,
            signedIn: true,
            initialDayFilter: '2026-12-20',
            onClearDayFilter: noop,
            onOpenCalendar: noop,
          })
        )
      ).toBeTruthy();

      expect(
        renderToStaticMarkup(
          React.createElement(SavedFavoritesView, {
            lang,
            favorites: [sampleFav],
            folders: ['AI 工作流'],
            signedIn: true,
            syncing: false,
            trendingMap: new Map([['org/awesome-ai', sampleRepo]]),
            claimLogs: sampleClaimLogs,
            claimBadges: sampleClaimBadges,
            todayKey: '2026-12-04',
            onSyncCloud: noop,
            onRemoveFavorite: noop,
            onAddFolder: noop,
            onChangeItemFolder: noop,
            onOpenCalendar: noop,
            onTogglePermanent: noop,
          })
        )
      ).toContain('org/awesome-ai');

      expect(
        renderToStaticMarkup(
          React.createElement(ClaimCalendarView, {
            lang,
            logs: sampleClaimLogs,
            badges: sampleClaimBadges,
            signedIn: true,
            syncing: false,
            cloudUnavailable: false,
            todayKey: '2026-12-04',
            onSyncCloud: noop,
            onClose: noop,
            onUnstamp: noop,
            onTogglePermanent: noop,
            onOpenSubscriptions: noop,
          })
        )
      ).toContain('data-testid="calendar-reminders-section"');

      expect(
        renderToStaticMarkup(
          React.createElement(CardQuickActionModal, {
            lang,
            mode: 'reminder',
            target: { id: 'deal:1', title: 'Claude Credit', url: 'https://anthropic.com' },
            signedIn: true,
            todayKey: '2026-12-04',
            onClose: noop,
          })
        )
      ).toContain('data-testid="card-quick-action-modal"');

      expect(
        renderToStaticMarkup(
          React.createElement(NotificationDrawer, {
            lang,
            items: [
              {
                id: 'n1',
                kind: 'deal',
                channelId: 'deals',
                title: 'New Deal',
                body: 'Details',
                read: false,
                createdAt: '2026-12-04T00:00:00Z',
              },
            ],
            quietHoursActive: true,
            onSelectItem: noop,
            onMarkAllRead: noop,
            onClearRead: noop,
            onOpenSettings: noop,
            onClose: noop,
          })
        )
      ).toContain('data-testid="notif-drawer"');

      expect(
        renderToStaticMarkup(
          React.createElement(ExtensionSettingsSection, {
            lang,
            signedIn: true,
            permissions: { bookmarks: true, favicon: true, tabs: true, tabGroups: true, notifications: false },
            onPermissionsChanged: noop,
            userPrefs: DEFAULT_USER_PREFERENCES,
            onUpdatePrefs: noop,
            enabledBuiltins: ['deals', 'relays'],
            enabledDynamics: [],
            onOpenChannelCatalog: noop,
            syncingSnapshot: false,
            lastSnapshotSyncAt: '2026-12-04T00:00:00Z',
            snapshotStatusMsg: 'Synced',
            onSyncSnapshotNow: noop,
            onWipeCloudSnapshots: noop,
          })
        )
      ).toContain('data-testid="ext-settings-section"');

      expect(
        renderToStaticMarkup(
          React.createElement(DeepSearchView, {
            lang,
            query: 'claude',
            loading: false,
            radarToken: 'tok',
            accessToken: 'jwt',
            authUser: sampleAuth.user,
            operatorName: 'op',
            onSaveToken: noop,
            onRetry: noop,
            onUpdateRowMarks: noop,
            publicRawCards: [sampleCard],
            publicRawTotal: 1,
            onOpenRawPoolTab: noop,
            data: {
              query: 'claude',
              mode: 'penetrated',
              total: 1,
              marked_total: 1,
              layers: {
                raw_signals: {
                  count_hint: 1,
                  rows: [
                    {
                      id: 1,
                      signal_id: 1,
                      title: 'Raw Hit',
                      url: 'https://lalyvip.com',
                      marks: [{ signal_id: 1, mark_type: 'useful', marked_by: 'op' }],
                    },
                  ],
                },
                primary_filtered_pool: { count_hint: 0, rows: [] },
                classified_pool: { count_hint: 0, rows: [] },
              },
            },
          })
        )
      ).toContain('Raw Hit');
    }
  });

  it('renders decomposed subcomponents (notes, subscriptions, header, settings, saved, calendar, relays, deep-search)', () => {
    const refNull = { current: null };
    const noteItem: NoteItem = {
      id: 'n-1',
      title: 'Note Title',
      content: 'Markdown body',
      createdAt: 1700000000000,
      updatedAt: 1700000001000,
      images: [{ id: 'img-1', mimeType: 'image/png', width: 100, height: 100, size: 100, createdAt: 1700000000000 }],
    };

    for (const lang of ['zh', 'en'] as Lang[]) {
      expect(
        renderToStaticMarkup(
          React.createElement(NoteEditorPane, {
            lang,
            activeNote: noteItem,
            notesCount: 2,
            activeImages: noteItem.images!,
            imageUrls: { 'img-1': 'blob:test' },
            saving: true,
            copied: false,
            draggingImage: true,
            imageError: 'Too large',
            textareaRef: refNull,
            imageStripRef: refNull,
            onUpdateNote: noop,
            onFlushSave: noop,
            onBodyKeyDown: noop,
            onPickImages: noop,
            onCopyNote: noop,
            onExportNote: noop,
            onDeleteOrClear: noop,
            onClearImageError: noop,
            onPreviewImage: noop,
            onRemoveImage: noop,
          })
        )
      ).toContain('Markdown body');

      expect(
        renderToStaticMarkup(
          React.createElement(NoteSidebarList, {
            lang,
            notes: [noteItem],
            activeNoteId: 'n-1',
            tabsRef: refNull,
            noticeDismissed: false,
            onSelectNote: noop,
            onDeleteOrClear: noop,
            onAddNote: noop,
            onDismissNotice: noop,
          })
        )
      ).toContain('Note Title');

      expect(
        renderToStaticMarkup(
          React.createElement(NoteImagePreviewModal, {
            lang,
            previewMeta: noteItem.images![0],
            previewUrl: 'blob:test',
            copiedImage: true,
            onCopyImage: noop,
            onDownloadImage: noop,
            onRemoveImage: noop,
            onClose: noop,
          })
        )
      ).toContain('blob:test');

      expect(
        renderToStaticMarkup(
          React.createElement(SubscriptionSummaryCard, {
            lang,
            baseCurrency: 'CNY',
            kpis: {
              baseCurrency: 'CNY',
              monthlyTotal: 145,
              yearlyTotal: 1740,
              activeCount: 2,
              autoRenewCount: 1,
              due7dCount: 1,
              due7dTotal: 145,
            },
            syncedCloud: true,
            loading: false,
            notice: null,
            initialDayFilter: '2026-12-20',
            query: '',
            sortMode: 'next_due',
            catFilter: 'all',
            categoryChips: ['AI'],
            onChangeBaseCurrency: noop,
            onClearDayFilter: noop,
            onOpenCalendar: noop,
            onOpenCreateForm: noop,
            onToggleImport: noop,
            onExportIcs: noop,
            onRefresh: noop,
            onDismissNotice: noop,
            onChangeQuery: noop,
            onChangeSortMode: noop,
            onChangeCatFilter: noop,
          })
        )
      ).toContain('145');

      expect(
        renderToStaticMarkup(
          React.createElement(SubscriptionItemRow, {
            lang,
            item: {
              id: 'sub-1',
              name: 'Claude Pro',
              category: 'AI',
              price: 20,
              currency: 'USD',
              freq: 1,
              unit: 'month',
              nextDate: '2026-12-20',
              paymentMethod: 'Visa',
              notifyDaysBefore: 3,
              channels: [],
              autoRenew: true,
              active: true,
              paidCycles: 1,
              notes: 'Team plan',
              monthlyAmount: 20,
              yearlyAmount: 240,
              baseCurrency: 'USD',
            },
            todayIso: '2026-12-04',
            baseCurrency: 'CNY',
            paymentsOpen: true,
            payState: {
              loading: false,
              items: [
                {
                  id: 'p1',
                  subscriptionId: 'sub-1',
                  billingDate: '2026-11-20',
                  amount: 20,
                  currency: 'USD',
                  amountCny: 144,
                  note: 'Auto',
                  paidAt: '2026-11-20T00:00:00Z',
                },
              ],
              totalAmount: 20,
              totalAmountCny: 144,
              currency: 'USD',
            },
            onRoll: noop,
            onTogglePayments: noop,
            onEdit: noop,
            onToggleActive: noop,
            onDelete: noop,
          })
        )
      ).toContain('Claude Pro');

      expect(
        renderToStaticMarkup(
          React.createElement(SubscriptionFormModal, {
            lang,
            formOpen: true,
            editingId: null,
            formName: 'Cursor',
            formPrice: '20',
            formCurrency: 'USD',
            formFreq: '1',
            formUnit: 'month',
            formNextDate: '2026-12-20',
            formCategory: 'AI',
            formPayment: 'Visa',
            formNotifyDays: '3',
            formUrl: 'https://cursor.com',
            formNotes: 'Pro',
            formAutoRenew: true,
            formSubmitting: false,
            formError: 'Test error',
            importOpen: true,
            importText: '[]',
            importing: false,
            onChangeName: noop,
            onChangePrice: noop,
            onChangeCurrency: noop,
            onChangeFreq: noop,
            onChangeUnit: noop,
            onChangeNextDate: noop,
            onChangeCategory: noop,
            onChangePayment: noop,
            onChangeNotifyDays: noop,
            onChangeUrl: noop,
            onChangeNotes: noop,
            onChangeAutoRenew: noop,
            onCancelForm: noop,
            onSubmitForm: noop,
            onChangeImportText: noop,
            onCloseImport: noop,
            onSubmitImport: noop,
          })
        )
      ).toContain('Cursor');

      expect(
        renderToStaticMarkup(
          React.createElement(HeaderAccountDrawer, {
            lang,
            isSignedIn: true,
            authSession: sampleAuth,
            avatarFailed: false,
            authBusy: false,
            authError: null,
            installedVersion: '1.1.1',
            updateInfo: null,
            updateChecking: false,
            updateStatusNote: null,
            optionalPermissions: { bookmarks: true, favicon: true, tabs: false, tabGroups: false, notifications: false },
            userPrefs: DEFAULT_USER_PREFERENCES,
            enabledTabs: ['deals', 'bookmarks'],
            enabledDynObjects: [],
            syncingSnapshot: false,
            lastSnapshotSyncAt: null,
            snapshotStatusMsg: null,
            onAvatarError: noop,
            onClose: noop,
            onLogin: noop,
            onLogout: noop,
            onRefreshAuth: noop,
            onOpenChannelCatalog: noop,
            onCheckUpdate: noop,
            onOpenUpdateRelease: noop,
          })
        )
      ).toContain('Laly User');

      expect(
        renderToStaticMarkup(
          React.createElement(ChannelRecordCard, {
            lang,
            permissions: samplePermissions,
            userPrefs: DEFAULT_USER_PREFERENCES,
            enabledBuiltins: ['deals', 'relays'],
            enabledDynamics: [],
            onOpenChannelCatalog: noop,
            onUpdatePrefs: noop,
            onPermissionToggle: noop,
          })
        )
      ).toContain('data-testid="ext-user-channels-record"');

      expect(
        renderToStaticMarkup(
          React.createElement(NotificationsSettingsCard, {
            lang,
            signedIn: true,
            userPrefs: DEFAULT_USER_PREFERENCES,
            matrixOpen: true,
            tgBusy: false,
            tgBindInfo: { code: 'C1', command: '/start C1', deepLink: 'https://t.me/bot?start=C1', expiresAt: '', ttlSeconds: 600 },
            tgError: null,
            onUpdatePrefs: noop,
            onToggleMatrix: noop,
            onRequestTgBind: noop,
            onUnbindTg: noop,
          })
        )
      ).toContain('/start C1');

      expect(
        renderToStaticMarkup(
          React.createElement(SyncAndDevicesCard, {
            lang,
            signedIn: true,
            userPrefs: DEFAULT_USER_PREFERENCES,
            syncingSnapshot: false,
            lastSnapshotSyncAt: '2026-12-04T00:00:00Z',
            snapshotStatusMsg: 'Done',
            confirmWipe: true,
            devicesOpen: true,
            sessions: [
              { id: 'dev-1', deviceName: 'Chrome Side Panel', clientType: 'chrome_extension', extVersion: '1.1.1', lastSeenAt: '2026-12-04T00:00:00Z', isCurrent: true },
            ],
            sessionsLoading: false,
            onUpdatePrefs: noop,
            onSyncSnapshotNow: noop,
            onSetConfirmWipe: noop,
            onWipeCloudSnapshots: noop,
            onToggleDevices: noop,
            onRevokeSession: noop,
          })
        )
      ).toContain('Chrome Side Panel');

      expect(
        renderToStaticMarkup(
          React.createElement(DeepSearchPublicSection, {
            lang,
            query: 'claude',
            data: {
              query: 'claude',
              mode: 'public',
              total: 1,
              marked_total: 0,
              public_summary: { offers_matched: 2, specs_matched: 1 },
              layers: {
                raw_signals: { count_hint: 0, rows: [] },
                primary_filtered_pool: { count_hint: 0, rows: [] },
                classified_pool: { count_hint: 0, rows: [] },
              },
            },
            publicRawCards: [sampleCard],
            publicRawTotal: 1,
            onOpenRawPoolTab: noop,
          })
        )
      ).toContain('claude');

      expect(
        renderToStaticMarkup(
          React.createElement(DeepSearchLayerCard, {
            lang,
            row: {
              id: 1,
              signal_id: 1,
              title: 'Signal One',
              url: 'https://lalyvip.com',
              marks: [{ signal_id: 1, mark_type: 'useful', marked_by: 'op' }],
            },
            canWriteMarks: true,
            noteOpen: true,
            noteDraft: 'Check',
            busyKey: null,
            onToggleNoteOpen: noop,
            onChangeNoteDraft: noop,
            onToggleMark: noop,
          })
        )
      ).toContain('Signal One');

      expect(
        renderToStaticMarkup(
          React.createElement(CalendarMonthGrid, {
            lang,
            viewMonth: '2026-12',
            todayKey: '2026-12-04',
            selectedDate: '2026-12-04',
            calendarCells: [{ dateKey: '2026-12-04', day: 4 }],
            logsByDate: new Map([['2026-12-04', sampleClaimLogs]]),
            calendarAgg: null,
            dailyRemindersCount: 1,
            countdownsByDate: new Map(),
            localSubDueMap: new Map([['2026-12-04', [{ name: 'Claude', amount: '$20' }]]]),
            localSubNotifyMap: new Map(),
            onPrevMonth: noop,
            onNextMonth: noop,
            onBackToday: noop,
            onSelectDate: noop,
          })
        )
      ).toContain('2026');

      expect(
        renderToStaticMarkup(
          React.createElement(ClaimSummaryAndBadges, {
            lang,
            todayCount: 1,
            streakDays: 3,
            permanentBadges: sampleClaimBadges,
            onTogglePermanent: noop,
          })
        )
      ).toContain('Claude Free API Credit');

      expect(
        renderToStaticMarkup(
          React.createElement(ClaimSelectedDaySection, {
            lang,
            selectedDate: '2026-12-04',
            selectedLogs: sampleClaimLogs,
            badgeByKey: new Map<string, ClaimBadgeItem>(),
            calendarAgg: null,
            localSubDueMap: new Map(),
            localSubNotifyMap: new Map(),
            onUnstamp: noop,
            onTogglePermanent: noop,
            onOpenSubscriptions: noop,
          })
        )
      ).toContain('2026-12-04');

      expect(
        renderToStaticMarkup(
          React.createElement(RemindersSection, {
            lang,
            reminders: [
              { id: 'r1', mode: 'daily', target: 'Claim Daily', triggerTimeCst: '09:00', channels: ['extension'], active: true },
            ],
            dailyDoneSetToday: new Set<string>(),
            addFormOpen: true,
            newMode: 'countdown',
            newTitle: 'Oracle',
            newTime: '14:30',
            newTargetDate: '2026-12-05',
            newNotifyDays: '1',
            creatingReminder: false,
            onToggleAddForm: noop,
            onChangeNewMode: noop,
            onChangeNewTitle: noop,
            onChangeNewTime: noop,
            onChangeNewTargetDate: noop,
            onChangeNewNotifyDays: noop,
            onCreateReminder: noop,
            onToggleDaily: noop,
            onDeleteReminder: noop,
          })
        )
      ).toContain('Claim Daily');

      expect(
        renderToStaticMarkup(
          React.createElement(SavedToolbar, {
            lang,
            subTab: 'favorites',
            favoritesCount: 1,
            claimsAndBadgesCount: 2,
            signedIn: true,
            syncing: false,
            quota: { total: 1, limit: 100, pct: 1, nearLimit: false },
            filteredCount: 1,
            bookmarkSyncBusy: false,
            bookmarkSyncNotice: 'Synced',
            folders: ['AI 工作流'],
            folderFilter: 'all',
            folderCounts: { 'AI 工作流': 1 },
            canAddFolder: true,
            newFolderOpen: true,
            newFolderDraft: 'New',
            filterTabs: [{ key: 'all', label: 'All', count: 1 }],
            kindFilter: 'all',
            query: '',
            onSelectSubTab: noop,
            onExportJson: noop,
            onBatchExportToBookmarks: noop,
            onSyncCloud: noop,
            onClearNotice: noop,
            onSelectFolder: noop,
            onSetNewFolderOpen: noop,
            onChangeNewFolderDraft: noop,
            onConfirmNewFolder: noop,
            onSelectKindFilter: noop,
            onChangeQuery: noop,
          })
        )
      ).toContain('data-testid="saved-quota-bar"');

      expect(
        renderToStaticMarkup(
          React.createElement(SavedFavoriteRow, {
            lang,
            fav: sampleFav,
            folders: ['AI 工作流'],
            trendingMap: new Map([['org/awesome-ai', sampleRepo]]),
            bookmarkedUrlSet: new Set<string>(),
            bookmarkSyncBusy: false,
            onExportSingleToBookmark: noop,
            onChangeItemFolder: noop,
            onRemoveFavorite: noop,
          })
        )
      ).toContain('org/awesome-ai');

      const haloPostHtml = renderToStaticMarkup(
        React.createElement(SavedFavoriteRow, {
          lang,
          fav: {
            id: 'fav-post-1',
            item_key: 'post:blog:halo-42',
            item_type: 'post',
            source_site: 'halo.lalyvip.com',
            title: 'Halo AI Post',
            url: 'https://halo.lalyvip.com/archives/halo-42',
            folder: 'AI 工作流',
            badge: 'AI 指南',
            route: '/blog',
            updated_at: '2026-12-04T00:00:00Z',
          },
          folders: ['AI 工作流'],
          trendingMap: new Map(),
          bookmarkedUrlSet: new Set<string>(),
          bookmarkSyncBusy: false,
          onExportSingleToBookmark: noop,
          onChangeItemFolder: noop,
          onRemoveFavorite: noop,
        })
      );
      expect(haloPostHtml).toContain('Halo AI Post');
      expect(haloPostHtml).toContain('>AI 指南<');
      expect(haloPostHtml).not.toContain('内容收藏');
      expect(haloPostHtml).not.toContain('>Content<');

      expect(
        renderToStaticMarkup(
          React.createElement(SavedClaimsSection, {
            lang,
            todayClaims: sampleClaimLogs,
            permanentBadges: sampleClaimBadges,
            onOpenCalendar: noop,
            onTogglePermanent: noop,
          })
        )
      ).toContain('data-testid="saved-claims-panel"');

      expect(
        renderToStaticMarkup(
          React.createElement(RelayItemCard, {
            lang,
            item: {
              id: 'r1',
              domain: 'relay.example.com',
              name: 'Relay One',
              url: 'https://relay.example.com',
              framework: 'New-API',
              statusBucket: 'declared_official',
              checkinEnabled: true,
              pingMs: 85,
              modelsPreview: ['claude-sonnet-4'],
              mentionCount: 10,
              requiresLogin: false,
              reportCount24h: 0,
              avail24h: 99,
            },
            isFav: false,
            isReporting: true,
            reportNote: 'Slow',
            onToggleFavorite: noop,
            onToggleReport: noop,
            onCancelReport: noop,
            onChangeReportNote: noop,
            onSubmitReport: noop,
          })
        )
      ).toContain('Relay One');
    }
  });
});
