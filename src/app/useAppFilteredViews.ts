import { useMemo } from 'react';
import { sortTrendingRepos } from '../adapters/githubTrending';
import { matchesNavTokens, mergeNavSearchResults } from '../adapters/goNav';
import { normalizeSearch } from '../lib/format';
import { extractHostname } from '../lib/vendorIcons';
import type {
  BlogSortMode,
  DealSortMode,
  FavoriteItem,
  Lang,
  MainTabId,
  RadarCard,
  TrendingRepoItem,
  TrendingSortMode,
} from '../types/radar';
import { filterCardsForTab } from './cardFilterSelectors';
import { computeActiveMeta, computeCurrentPoolCards } from './poolSelectors';
import type { AppCoreLoaders } from './useAppCoreLoaders';
import type { AppFiltersController } from './useAppFilters';

export interface UseAppFilteredViewsOptions {
  lang: Lang;
  activeTab: MainTabId;
  subTabs: Record<MainTabId, string>;
  dealSort: DealSortMode;
  blogSort: BlogSortMode;
  trendingSort: TrendingSortMode;
  favorites: FavoriteItem[];
  favoritedKeys: Set<string>;
  filters: AppFiltersController;
  core: AppCoreLoaders;
}

export function useAppFilteredViews({
  lang,
  activeTab,
  subTabs,
  dealSort,
  blogSort,
  trendingSort,
  favorites,
  favoritedKeys,
  filters,
  core,
}: UseAppFilteredViewsOptions) {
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
    addCards(core.navData.data?.allCards);
    addCards(core.goBoard.data?.cards);
    addCards(core.goSearchState.cards);
    return map;
  }, [core.navData.data, core.goBoard.data, core.goSearchState.cards]);

  const savedRepoFavs = useMemo(
    () => favorites.filter((f) => f.item_type === 'repo'),
    [favorites]
  );

  const allTrendingMap = useMemo(() => {
    const map = new Map<string, TrendingRepoItem>();
    for (const item of core.trendingData.data?.items ?? []) {
      map.set(item.full_name.toLowerCase(), item);
    }
    return map;
  }, [core.trendingData.data]);

  const poolSlots = useMemo(
    () => ({
      dealsClues: core.dealsClues,
      dealsGames: core.dealsGames,
      dealsTools: core.dealsTools,
      dealsMustGrab: core.dealsMustGrab,
      aiHotspots: core.aiHotspots,
      rawPool: core.rawPool,
      aiCn: core.aiCn,
      aiGlobal: core.aiGlobal,
      cloudCn: core.cloudCn,
      cloudGlobal: core.cloudGlobal,
      navData: core.navData,
      goMeta: core.goMeta,
      goBoard: core.goBoard,
      trendingData: core.trendingData,
      blogData: core.blogData,
      resetData: core.resetData,
      rankingsData: core.rankingsData,
    }),
    [
      core.dealsClues,
      core.dealsGames,
      core.dealsTools,
      core.dealsMustGrab,
      core.aiHotspots,
      core.rawPool,
      core.aiCn,
      core.aiGlobal,
      core.cloudCn,
      core.cloudGlobal,
      core.navData,
      core.goMeta,
      core.goBoard,
      core.trendingData,
      core.blogData,
      core.resetData,
      core.rankingsData,
    ]
  );

  const currentPoolCards = useMemo<RadarCard[]>(
    () => computeCurrentPoolCards(activeTab, subTabs, poolSlots, favorites, favoritedKeys, lang),
    [activeTab, subTabs, poolSlots, favorites, favoritedKeys, lang]
  );

  const activeMeta = useMemo(
    () => computeActiveMeta(activeTab, subTabs, poolSlots),
    [activeTab, subTabs, poolSlots]
  );

  const filteredTrendingItems = useMemo<TrendingRepoItem[]>(() => {
    const items = core.trendingData.data?.items ?? [];
    const q = normalizeSearch(filters.quickFilter);
    const filtered = items.filter((item) => {
      if (filters.trendingLang !== 'all' && item.language !== filters.trendingLang) return false;
      if (q && !item.searchText.includes(q)) return false;
      return true;
    });
    return sortTrendingRepos(filtered, trendingSort);
  }, [core.trendingData.data, filters.quickFilter, filters.trendingLang, trendingSort]);

  const isNavFederatedSearchActive =
    activeTab === 'nav' && subTabs.nav !== 'favs' && filters.quickFilter.trim().length >= 1;

  const navFederatedSearch = useMemo(() => {
    if (!isNavFederatedSearchActive) {
      return { goCards: [], fuliCards: [], allCards: [], totalCount: 0 };
    }
    const q = filters.quickFilter.trim();
    const localFuli = (core.navData.data?.allCards ?? []).filter((card) => {
      if (
        subTabs.nav !== 'go' &&
        filters.navTag !== 'all' &&
        !(card.filterKeys.tags ?? []).includes(filters.navTag)
      ) {
        return false;
      }
      return matchesNavTokens(card.searchText, q);
    });
    const remoteGo = core.goSearchState.query === q ? core.goSearchState.cards : [];
    return mergeNavSearchResults(localFuli, remoteGo, lang);
  }, [
    isNavFederatedSearchActive,
    filters.quickFilter,
    core.navData.data,
    subTabs.nav,
    filters.navTag,
    core.goSearchState.query,
    core.goSearchState.cards,
    lang,
  ]);

  const filteredAiHotspots = useMemo(() => {
    const list = core.aiHotspots.data?.items ?? [];
    const q = normalizeSearch(filters.quickFilter);
    return list.filter((item) => {
      if (filters.aiHotspotsEntity !== 'all' && item.entity !== filters.aiHotspotsEntity) {
        return false;
      }
      if (q && !item.searchText.includes(q)) {
        return false;
      }
      return true;
    });
  }, [core.aiHotspots.data?.items, filters.aiHotspotsEntity, filters.quickFilter]);

  const activeDealsPagedSlot =
    subTabs.deals === 'games'
      ? core.dealsGames
      : subTabs.deals === 'tools'
        ? core.dealsTools
        : core.dealsClues;

  const filteredCards = useMemo<RadarCard[]>(
    () =>
      filterCardsForTab({
        activeTab,
        subTabs,
        currentPoolCards,
        dealsPagedQuerySignature: activeDealsPagedSlot.data?.querySignature,
        dealsCluesQuerySig: core.dealsCluesQuerySig,
        rawPoolQuerySignature: core.rawPool.data?.querySignature,
        rawPoolQuerySig: core.rawPoolQuerySig,
        debouncedDealQuery: core.debouncedDealQuery,
        goBoardCards: core.goBoard.data?.cards,
        quickFilter: filters.quickFilter,
        dealCategory: filters.dealCategory,
        dealSort,
        aiBenefitKind: filters.aiBenefitKind,
        aiBoard: filters.aiBoard,
        aiRecOnly: filters.aiRecOnly,
        aiNoCardOnly: filters.aiNoCardOnly,
        aiFreeOnly: filters.aiFreeOnly,
        cloudKind: filters.cloudKind,
        cloudStatus: filters.cloudStatus,
        vpsCnRenewSame: filters.vpsCnRenewSame,
        vpsCnOldUserOk: filters.vpsCnOldUserOk,
        cloudProvisionType: filters.cloudProvisionType,
        cloudGate: filters.cloudGate,
        cloudZeroTrap: filters.cloudZeroTrap,
        cloudCnAccess: filters.cloudCnAccess,
        cloudNoKeepalive: filters.cloudNoKeepalive,
        cloudCommercial: filters.cloudCommercial,
        navTag: filters.navTag,
        navFavFolder: filters.navFavFolder,
        blogCategory: filters.blogCategory,
        blogTag: filters.blogTag,
        blogSort,
        resetProduct: filters.resetProduct,
        resetStatus: filters.resetStatus,
      }),
    [
      activeTab,
      subTabs,
      currentPoolCards,
      activeDealsPagedSlot.data?.querySignature,
      core.dealsCluesQuerySig,
      core.rawPool.data?.querySignature,
      core.rawPoolQuerySig,
      core.debouncedDealQuery,
      core.goBoard.data?.cards,
      filters.quickFilter,
      filters.dealCategory,
      dealSort,
      filters.aiBenefitKind,
      filters.aiBoard,
      filters.aiRecOnly,
      filters.aiNoCardOnly,
      filters.aiFreeOnly,
      filters.cloudKind,
      filters.cloudStatus,
      filters.vpsCnRenewSame,
      filters.vpsCnOldUserOk,
      filters.cloudProvisionType,
      filters.cloudGate,
      filters.cloudZeroTrap,
      filters.cloudCnAccess,
      filters.cloudNoKeepalive,
      filters.cloudCommercial,
      filters.navTag,
      filters.navFavFolder,
      filters.blogCategory,
      filters.blogTag,
      blogSort,
      filters.resetProduct,
      filters.resetStatus,
    ]
  );

  return {
    navIconByHost,
    savedRepoFavs,
    allTrendingMap,
    currentPoolCards,
    activeMeta,
    filteredTrendingItems,
    isNavFederatedSearchActive,
    navFederatedSearch,
    filteredAiHotspots,
    filteredCards,
  };
}
