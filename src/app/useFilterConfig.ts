import { useMemo } from 'react';
import { isDealsPagedSubTab } from '../adapters/deals';
import type { RankingsCategory } from '../adapters/rankings';
import { normalizeSearch } from '../lib/format';
import type {
  BlogSortMode,
  DealSortMode,
  FavoriteItem,
  Lang,
  MainTabId,
  TrendingSortMode,
} from '../types/radar';
import type { AppDataSlotsController } from './useAppDataSlots';
import type { AppFiltersController } from './useAppFilters';
import { useDealsFilterConfig } from './useDealsFilterConfig';
import { useGuideFilterConfig } from './useGuideFilterConfig';
import { useNavBlogFilterConfig } from './useNavBlogFilterConfig';

export interface UseFilterConfigOptions {
  lang: Lang;
  activeTab: MainTabId;
  subTabs: Record<MainTabId, string>;
  dealSort: DealSortMode;
  blogSort: BlogSortMode;
  trendingSort: TrendingSortMode;
  favorites: FavoriteItem[];
  favFolders: string[];
  filters: AppFiltersController;
  dataSlots: AppDataSlotsController;
  onSelectSubTab: (sub: string) => void;
  onSelectDealSort: (nextSort: string) => void;
  onSelectBlogSort: (nextSort: string) => void;
  onSelectTrendingSort: (nextSort: string) => void;
}

export function useFilterConfig({
  lang,
  activeTab,
  subTabs,
  dealSort,
  blogSort,
  trendingSort,
  favorites,
  favFolders,
  filters,
  dataSlots,
  onSelectSubTab,
  onSelectDealSort,
  onSelectBlogSort,
  onSelectTrendingSort,
}: UseFilterConfigOptions) {
  const sub = subTabs[activeTab];

  const dealsConfig = useDealsFilterConfig({
    lang,
    sub,
    dealSort,
    filters,
    dataSlots,
    onSelectSubTab,
    onSelectDealSort,
  });

  const guideConfig = useGuideFilterConfig({
    lang,
    activeTab,
    sub,
    filters,
    dataSlots,
    onSelectSubTab,
  });

  const navBlogConfig = useNavBlogFilterConfig({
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
  });

  const filterConfig =
    activeTab === 'deals'
      ? dealsConfig
      : activeTab === 'ai-cn' ||
          activeTab === 'ai-global' ||
          activeTab === 'cloud-cn' ||
          activeTab === 'cloud-global'
        ? guideConfig
        : navBlogConfig;

  const { visibleCount, totalCount } = useMemo(() => {
    const q = normalizeSearch(filters.quickFilter);
    const {
      trendingData,
      savedRepoFavs,
      filteredTrendingItems,
      resetData,
      rankingsData,
      isNavFederatedSearchActive,
      navFederatedSearch,
      goMeta,
      navData,
      goBoard,
      activeGoBoardMeta,
      dealsClues,
      dealsGames,
      dealsTools,
      dealsCluesQuerySig,
      debouncedDealQuery,
      radarCounts,
      aiHotspots,
      filteredAiHotspots,
      rawPool,
      rawPoolQuerySig,
      filteredCards,
      currentPoolCards,
    } = dataSlots;

    const activeDealsPagedData =
      subTabs.deals === 'games'
        ? dealsGames.data
        : subTabs.deals === 'tools'
          ? dealsTools.data
          : dealsClues.data;

    let visible: number;
    if (activeTab === 'trending') {
      visible = subTabs.trending === 'watchlist' ? savedRepoFavs.length : filteredTrendingItems.length;
    } else if (activeTab === 'reset' && subTabs.reset === 'sources') {
      visible =
        resetData.data?.sources.filter(
          (s) =>
            !q ||
            normalizeSearch(
              `${s.name} ${s.tierLabel ?? ''} ${s.note ?? ''} ${s.products.join(' ')}`
            ).includes(q)
        ).length ?? 0;
    } else if (activeTab === 'rankings') {
      const d = rankingsData.data;
      if (!d) {
        visible = 0;
      } else {
        const cat: RankingsCategory =
          subTabs.rankings === 'general' ||
          subTabs.rankings === 'coding' ||
          subTabs.rankings === 'traffic'
            ? subTabs.rankings
            : 'all';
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
          return normalizeSearch(`${b.name} ${b.nameEn} ${b.provider} ${b.tag} ${b.summary}`).includes(
            q
          );
        }).length;
        visible = aaHit + extHits;
      }
    } else if (isNavFederatedSearchActive) {
      visible = navFederatedSearch.totalCount;
    } else if (
      activeTab === 'deals' &&
      isDealsPagedSubTab(subTabs.deals) &&
      activeDealsPagedData &&
      activeDealsPagedData.querySignature === dealsCluesQuerySig &&
      q === debouncedDealQuery
    ) {
      visible = activeDealsPagedData.matchedTotal ?? 0;
    } else if (activeTab === 'deals' && subTabs.deals === 'ai_hotspots') {
      visible = filteredAiHotspots.length;
    } else if (
      activeTab === 'deals' &&
      subTabs.deals === 'raw' &&
      rawPool.data &&
      rawPool.data.querySignature === rawPoolQuerySig
    ) {
      visible = rawPool.data.total;
    } else {
      visible = filteredCards.length;
    }

    let total: number;
    if (activeTab === 'trending') {
      total =
        subTabs.trending === 'watchlist'
          ? savedRepoFavs.length
          : (trendingData.data?.totalCount ?? 0);
    } else if (activeTab === 'reset' && subTabs.reset === 'sources') {
      total = resetData.data?.sourcesTotal ?? 0;
    } else if (activeTab === 'rankings') {
      total =
        (rankingsData.data?.externalBoards.length ?? 0) + (rankingsData.data?.modelsCard ? 1 : 0);
    } else if (isNavFederatedSearchActive) {
      total =
        (goMeta.data?.activeTotal ?? 0) + (navData.data?.totalSites ?? 0) ||
        navFederatedSearch.totalCount;
    } else if (activeTab === 'nav' && subTabs.nav === 'go') {
      total = goBoard.data?.total ?? activeGoBoardMeta?.count ?? 0;
    } else if (activeTab === 'deals' && subTabs.deals === 'clues') {
      total = dealsClues.data?.totalCount ?? radarCounts?.clues ?? 0;
    } else if (activeTab === 'deals' && subTabs.deals === 'games') {
      total = dealsGames.data?.totalCount ?? radarCounts?.games ?? 0;
    } else if (activeTab === 'deals' && subTabs.deals === 'tools') {
      total = dealsTools.data?.totalCount ?? radarCounts?.tools ?? 0;
    } else if (activeTab === 'deals' && subTabs.deals === 'ai_hotspots') {
      total = aiHotspots.data?.items.length ?? radarCounts?.hotspots ?? 0;
    } else if (activeTab === 'deals' && subTabs.deals === 'raw') {
      total = rawPool.data?.meta.total ?? rawPool.data?.total ?? radarCounts?.raw ?? 0;
    } else {
      total = currentPoolCards.length;
    }

    return { visibleCount: visible, totalCount: total };
  }, [activeTab, subTabs, filters.quickFilter, dataSlots]);

  return {
    filterConfig,
    visibleCount,
    totalCount,
  };
}
