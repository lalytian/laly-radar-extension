import { fetchAiGuide } from '../adapters/aiGuide';
import { fetchAiHotspots } from '../adapters/aiHotspots';
import { fetchBlogPosts } from '../adapters/blog';
import { fetchCloudProviders } from '../adapters/cloudProviders';
import { fetchDeals } from '../adapters/deals';
import { fetchGoBoard, GO_BOARD_PAGE_SIZE } from '../adapters/goNav';
import { fetchNavBootstrap } from '../adapters/navBootstrap';
import { fetchRawPool } from '../adapters/rawPool';
import { fetchResetRadar } from '../adapters/resetRadar';
import type { DealSortMode, Lang, MainTabId } from '../types/radar';
import type { AppCoreLoaders } from './useAppCoreLoaders';
import type { AppFiltersController } from './useAppFilters';

export function reloadCachedTabsForLangHelper(
  nextLang: Lang,
  enabledTabs: MainTabId[],
  dealSort: DealSortMode,
  filters: AppFiltersController,
  core: AppCoreLoaders
) {
  if (enabledTabs.includes('deals') && core.dealsClues.data) {
    const reqSig = core.dealsCluesQuerySig;
    core.dealsCluesInFlightSigRef.current = reqSig;
    void core.loadSlot(core.setDealsClues, async () => {
      try {
        return await fetchDeals('clues', {
          forceRefresh: false,
          lang: nextLang,
          sort: dealSort,
          category: filters.dealCategory,
          query: core.debouncedDealQuery,
          quickMode: filters.dealQuickMode,
          page: filters.dealsCluesPage,
          pageSize: filters.dealsCluesPageSize,
          limit: filters.dealsCluesPageSize,
        });
      } finally {
        if (core.dealsCluesInFlightSigRef.current === reqSig) {
          core.dealsCluesInFlightSigRef.current = null;
        }
      }
    });
  }
  if (enabledTabs.includes('deals') && core.dealsGames.data) {
    const reqSig = core.dealsCluesQuerySig;
    core.dealsGamesInFlightSigRef.current = reqSig;
    void core.loadSlot(core.setDealsGames, async () => {
      try {
        return await fetchDeals('games', {
          forceRefresh: false,
          lang: nextLang,
          sort: dealSort,
          category: filters.dealCategory,
          query: core.debouncedDealQuery,
          page: filters.dealsCluesPage,
          pageSize: filters.dealsCluesPageSize,
          limit: filters.dealsCluesPageSize,
        });
      } finally {
        if (core.dealsGamesInFlightSigRef.current === reqSig) {
          core.dealsGamesInFlightSigRef.current = null;
        }
      }
    });
  }
  if (enabledTabs.includes('deals') && core.dealsTools.data) {
    const reqSig = core.dealsCluesQuerySig;
    core.dealsToolsInFlightSigRef.current = reqSig;
    void core.loadSlot(core.setDealsTools, async () => {
      try {
        return await fetchDeals('tools', {
          forceRefresh: false,
          lang: nextLang,
          sort: dealSort,
          category: filters.dealCategory,
          query: core.debouncedDealQuery,
          page: filters.dealsCluesPage,
          pageSize: filters.dealsCluesPageSize,
          limit: filters.dealsCluesPageSize,
        });
      } finally {
        if (core.dealsToolsInFlightSigRef.current === reqSig) {
          core.dealsToolsInFlightSigRef.current = null;
        }
      }
    });
  }
  if (enabledTabs.includes('deals') && core.dealsMustGrab.data) {
    void core.loadSlot(core.setDealsMustGrab, () =>
      fetchDeals('must_grab', { forceRefresh: false, lang: nextLang })
    );
  }
  if (enabledTabs.includes('deals') && core.aiHotspots.data) {
    const reqSig = core.aiHotspotsQuerySig;
    core.aiHotspotsInFlightSigRef.current = reqSig;
    void core.loadSlot(core.setAiHotspots, async () => {
      try {
        return await fetchAiHotspots({
          limit: 30,
          hours: filters.aiHotspotsHours,
          includeDead: filters.aiHotspotsIncludeDead,
          forceRefresh: false,
          lang: nextLang,
        });
      } finally {
        if (core.aiHotspotsInFlightSigRef.current === reqSig) {
          core.aiHotspotsInFlightSigRef.current = null;
        }
      }
    });
  }
  if (enabledTabs.includes('deals') && core.rawPool.data) {
    const reqSig = `${core.rawPoolQuerySig}|p${filters.rawPoolPage}:s${filters.rawPoolPageSize}:c${filters.rawPoolCursor}|${nextLang}`;
    core.rawPoolInFlightSigRef.current = reqSig;
    void core.loadSlot(core.setRawPool, async () => {
      try {
        return await fetchRawPool({
          query: core.debouncedRawQuery,
          stage: filters.rawPoolStage,
          channel: filters.rawPoolChannel,
          hours: filters.rawPoolHours,
          page: filters.rawPoolPage,
          pageSize: filters.rawPoolPageSize,
          limit: filters.rawPoolPageSize,
          cursor: filters.rawPoolCursor || undefined,
          forceRefresh: false,
          lang: nextLang,
          displayLang: nextLang,
        });
      } finally {
        if (core.rawPoolInFlightSigRef.current === reqSig) {
          core.rawPoolInFlightSigRef.current = null;
        }
      }
    });
  }
  if (enabledTabs.includes('ai-cn') && core.aiCn.data) {
    void core.loadSlot(core.setAiCn, () =>
      fetchAiGuide('cn', { forceRefresh: false, lang: nextLang })
    );
  }
  if (enabledTabs.includes('ai-global') && core.aiGlobal.data) {
    void core.loadSlot(core.setAiGlobal, () =>
      fetchAiGuide('global', { forceRefresh: false, lang: nextLang })
    );
  }
  if (enabledTabs.includes('cloud-cn') && core.cloudCn.data) {
    void core.loadSlot(core.setCloudCn, () =>
      fetchCloudProviders('cn', { forceRefresh: false, lang: nextLang })
    );
  }
  if (enabledTabs.includes('cloud-global') && core.cloudGlobal.data) {
    void core.loadSlot(core.setCloudGlobal, () =>
      fetchCloudProviders('global', { forceRefresh: false, lang: nextLang })
    );
  }
  if (enabledTabs.includes('nav') && core.navData.data) {
    void core.loadSlot(core.setNavData, () =>
      fetchNavBootstrap({ forceRefresh: false, lang: nextLang })
    );
  }
  if (enabledTabs.includes('nav') && core.goBoard.data) {
    const reqSig = core.goBoardQuerySig;
    core.goBoardInFlightSigRef.current = reqSig;
    void core.loadSlot(core.setGoBoard, async () => {
      try {
        return await fetchGoBoard(core.effectiveGoSlug, {
          category: core.effectiveGoCategory,
          group: core.effectiveGoGroup,
          sort: filters.goSort,
          page: 1,
          limit: GO_BOARD_PAGE_SIZE,
          forceRefresh: false,
          lang: nextLang,
        });
      } finally {
        if (core.goBoardInFlightSigRef.current === reqSig) {
          core.goBoardInFlightSigRef.current = null;
        }
      }
    });
  }
  if (enabledTabs.includes('blog') && core.blogData.data) {
    void core.loadSlot(core.setBlogData, () =>
      fetchBlogPosts({ forceRefresh: false, lang: nextLang })
    );
  }
  if (enabledTabs.includes('reset') && core.resetData.data) {
    void core.loadSlot(core.setResetData, () =>
      fetchResetRadar({ forceRefresh: false, lang: nextLang })
    );
  }
}
