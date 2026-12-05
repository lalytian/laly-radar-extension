import { useMemo } from 'react';
import type { BlogSubTab } from '../adapters/blog';
import type { GoNavSort } from '../adapters/goNav';
import type { RankingsCategory } from '../adapters/rankings';
import type { SortOption, SubTabOption } from '../components/FilterControls';
import { BLOG_SORT_LABELS, t, TRENDING_SORT_LABELS } from '../lib/i18n';
import { isLocalWorkspaceTab } from '../lib/tabRegistry';
import type {
  BlogSortMode,
  FavoriteItem,
  FilterChip,
  Lang,
  MainTabId,
  TrendingSortMode,
} from '../types/radar';
import type { FilterConfig } from './types';
import type { AppDataSlotsController } from './useAppDataSlots';
import type { AppFiltersController } from './useAppFilters';

export interface UseNavBlogFilterConfigOptions {
  lang: Lang;
  activeTab: MainTabId;
  sub: string;
  blogSort: BlogSortMode;
  trendingSort: TrendingSortMode;
  favorites: FavoriteItem[];
  favFolders: string[];
  filters: AppFiltersController;
  dataSlots: AppDataSlotsController;
  onSelectSubTab: (sub: string) => void;
  onSelectBlogSort: (nextSort: string) => void;
  onSelectTrendingSort: (nextSort: string) => void;
}

export function useNavBlogFilterConfig({
  lang,
  activeTab,
  sub,
  blogSort,
  trendingSort,
  favorites,
  favFolders,
  filters,
  dataSlots,
  onSelectSubTab,
  onSelectBlogSort,
  onSelectTrendingSort,
}: UseNavBlogFilterConfigOptions): FilterConfig {
  const {
    blogData,
    resetData,
    rankingsData,
    trendingData,
    navData,
    goMeta,
    activeGoBoardMeta,
    effectiveGoSlug,
    savedRepoFavs,
    currentPoolCards,
  } = dataSlots;

  const {
    blogCategory,
    setBlogCategory,
    blogTag,
    setBlogTag,
    resetProduct,
    setResetProduct,
    resetStatus,
    setResetStatus,
    trendingLang,
    setTrendingLang,
    goSubFilter,
    setGoSubFilter,
    goSort,
    setGoSort,
    setGoBoardSlug,
    navFavFolder,
    setNavFavFolder,
    navTag,
    setNavTag,
  } = filters;

  return useMemo(() => {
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
        onSelectSubTab,
        sortOptions,
        activeSort: blogSort,
        onSelectSort: onSelectBlogSort,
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
        onSelectSubTab,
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
        onSelectSubTab,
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
        onSelectSubTab,
        sortOptions,
        activeSort: trendingSort,
        onSelectSort: onSelectTrendingSort,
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

    const navSub = sub === 'go' || sub === 'favs' ? sub : 'tree';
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
        key: 'favs',
        label: t(lang, 'navFavoritesTab'),
        count: navFavCount,
      },
    ];

    if (navSub === 'go') {
      const goSortOptions: SortOption[] = [
        { key: 'clicks', label: lang === 'zh' ? '热度' : 'Popular' },
        { key: 'az', label: 'A-Z' },
        { key: 'newest', label: lang === 'zh' ? '最新' : 'Newest' },
      ];
      return {
        subTabs: navSubTabs,
        activeSubTab: navSub,
        onSelectSubTab,
        sortOptions: goSortOptions,
        activeSort: goSort,
        onSelectSort: (nextSort: string) => setGoSort(nextSort as GoNavSort),
        primaryChips: goPrimaryChips,
        activePrimary: effectiveGoSlug,
        onSelectPrimary: (slug: string) => {
          setGoBoardSlug(slug);
          setGoSubFilter('all');
        },
        primaryAllLabel: lang === 'zh' ? '全部板块' : 'All Boards',
        primaryAllCount: goMeta.data?.activeTotal,
        hidePrimaryAll: false,
        secondaryChips: rawGoSubChips.length > 1 ? rawGoSubChips : [],
        activeSecondary: goSubFilter,
        onSelectSecondary: setGoSubFilter,
        secondaryLabel: activeGoBoardMeta?.has_two_tier
          ? t(lang, 'navGoCategoriesLabel')
          : t(lang, 'navGoGroupsLabel'),
        quickPlaceholder: t(lang, 'quickPlaceholderNav'),
      };
    }

    if (navSub === 'favs') {
      const siteFavs = favorites.filter((f) => f.item_type === 'site');
      const favFolderChips: FilterChip[] = [
        {
          key: 'default',
          label: lang === 'zh' ? '未分组' : 'Default',
          count: siteFavs.filter((f) => ((f.folder || 'default').trim() || 'default') === 'default')
            .length,
        },
        ...favFolders.map((folder) => ({
          key: folder,
          label: folder,
          count: siteFavs.filter((f) => (f.folder || '').trim() === folder).length,
        })),
      ];
      return {
        subTabs: navSubTabs,
        activeSubTab: navSub,
        onSelectSubTab,
        primaryChips: favFolderChips,
        activePrimary: navFavFolder,
        onSelectPrimary: setNavFavFolder,
        primaryAllLabel: t(lang, 'allLabel'),
        primaryAllCount: navFavCount,
        quickPlaceholder: t(lang, 'quickPlaceholderNav'),
      };
    }

    return {
      subTabs: navSubTabs,
      activeSubTab: navSub,
      onSelectSubTab,
      primaryChips: data?.topTagChips ?? [],
      activePrimary: navTag,
      onSelectPrimary: setNavTag,
      primaryAllLabel: t(lang, 'allTags'),
      primaryAllCount: data?.totalSites,
      quickPlaceholder: t(lang, 'quickPlaceholderNav'),
    };
  }, [
    lang,
    activeTab,
    sub,
    blogData.data,
    blogCategory,
    blogTag,
    blogSort,
    resetData.data,
    resetProduct,
    resetStatus,
    currentPoolCards.length,
    rankingsData.data,
    trendingData.data,
    trendingLang,
    trendingSort,
    savedRepoFavs.length,
    navData.data,
    goMeta.data,
    activeGoBoardMeta,
    effectiveGoSlug,
    goSubFilter,
    goSort,
    navTag,
    navFavFolder,
    favFolders,
    favorites,
    onSelectSubTab,
    onSelectBlogSort,
    onSelectTrendingSort,
    setBlogCategory,
    setBlogTag,
    setResetProduct,
    setResetStatus,
    setTrendingLang,
    setGoSubFilter,
    setGoSort,
    setGoBoardSlug,
    setNavFavFolder,
    setNavTag,
  ]);
}
