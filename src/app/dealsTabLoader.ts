import { fetchAiGuide } from '../adapters/aiGuide';
import {
  AI_HOTSPOTS_CACHE_TTL_MS,
  clearAiHotspotsMemCache,
  fetchAiHotspots,
} from '../adapters/aiHotspots';
import { fetchDeals, isDealsPagedSubTab, type DealQuickMode } from '../adapters/deals';
import {
  clearRawPoolMemCache,
  fetchRawPool,
  RAW_POOL_DEFAULT_CACHE_TTL_MS,
  type RawPoolDisplayLang,
} from '../adapters/rawPool';
import { CACHE_TTL_MS, clearBadge, DEALS_CACHE_TTL_MS } from '../lib/cache';
import type { DealSortMode, Lang } from '../types/radar';
import { isSlotStale } from './types';
import type { AppCoreLoaders } from './useAppCoreLoaders';
import type { AppFiltersController } from './useAppFilters';

export function loadDealsTab(
  currentSubTab: string,
  forceRefresh: boolean,
  targetLang: Lang,
  dealSort: DealSortMode,
  filters: AppFiltersController,
  core: AppCoreLoaders
) {
  void core.refreshRadarCounts(forceRefresh, targetLang);
  if (currentSubTab === 'raw') {
    if (forceRefresh) {
      clearRawPoolMemCache();
    }
    const effectiveRawDisplayLang: RawPoolDisplayLang =
      filters.rawPoolLangOverride ?? targetLang;
    const reqSig = `${core.rawPoolQuerySig}|p${filters.rawPoolPage}:s${filters.rawPoolPageSize}:c${filters.rawPoolCursor}|${effectiveRawDisplayLang}`;
    const alreadyFetchingSameRaw =
      core.rawPool.loading && core.rawPoolInFlightSigRef.current === reqSig;
    const rawChanged = Boolean(
      core.rawPool.data &&
        (core.rawPool.data.querySignature !== core.rawPoolQuerySig ||
          core.rawPool.data.pagination.page !== filters.rawPoolPage ||
          core.rawPool.data.pagination.page_size !== filters.rawPoolPageSize ||
          core.rawPool.data.displayLang !== effectiveRawDisplayLang)
    );
    if (
      forceRefresh ||
      (rawChanged && !alreadyFetchingSameRaw) ||
      (isSlotStale(core.rawPool, RAW_POOL_DEFAULT_CACHE_TTL_MS) && !core.rawPool.loading)
    ) {
      core.rawPoolAbortRef.current?.abort();
      const controller = new AbortController();
      core.rawPoolAbortRef.current = controller;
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
            forceRefresh,
            signal: controller.signal,
            lang: targetLang,
            displayLang: effectiveRawDisplayLang,
          });
        } finally {
          if (core.rawPoolInFlightSigRef.current === reqSig) {
            core.rawPoolInFlightSigRef.current = null;
          }
          if (core.rawPoolAbortRef.current === controller) {
            core.rawPoolAbortRef.current = null;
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
      core.aiHotspots.loading &&
      core.aiHotspotsInFlightSigRef.current === core.aiHotspotsQuerySig;
    const queryChanged = Boolean(
      core.aiHotspots.data && core.aiHotspots.data.querySignature !== core.aiHotspotsQuerySig
    );
    if (
      forceRefresh ||
      (queryChanged && !alreadyFetchingSameHotspots) ||
      (isSlotStale(core.aiHotspots, AI_HOTSPOTS_CACHE_TTL_MS) && !core.aiHotspots.loading)
    ) {
      const reqSig = core.aiHotspotsQuerySig;
      core.aiHotspotsInFlightSigRef.current = reqSig;
      void core.loadSlot(core.setAiHotspots, async () => {
        try {
          return await fetchAiHotspots({
            limit: 30,
            hours: filters.aiHotspotsHours,
            includeDead: filters.aiHotspotsIncludeDead,
            forceRefresh,
            lang: targetLang,
          });
        } finally {
          if (core.aiHotspotsInFlightSigRef.current === reqSig) {
            core.aiHotspotsInFlightSigRef.current = null;
          }
        }
      });
      clearBadge();
    }
    return;
  }

  if (currentSubTab === 'ai_daily') {
    if (isSlotStale(core.aiCn, CACHE_TTL_MS) && !core.aiCn.loading) {
      void core.loadSlot(core.setAiCn, () =>
        fetchAiGuide('cn', { forceRefresh: false, lang: targetLang })
      );
    }
    if (isSlotStale(core.aiGlobal, CACHE_TTL_MS) && !core.aiGlobal.loading) {
      void core.loadSlot(core.setAiGlobal, () =>
        fetchAiGuide('global', { forceRefresh: false, lang: targetLang })
      );
    }
    return;
  }

  if (currentSubTab === 'must_grab') {
    if (
      forceRefresh ||
      (isSlotStale(core.dealsMustGrab, DEALS_CACHE_TTL_MS) && !core.dealsMustGrab.loading)
    ) {
      void core.loadSlot(core.setDealsMustGrab, () =>
        fetchDeals('must_grab', { forceRefresh, lang: targetLang })
      );
      if (forceRefresh) clearBadge();
    }
    return;
  }

  const targetPool = isDealsPagedSubTab(currentSubTab) ? currentSubTab : 'clues';
  const poolSlot =
    targetPool === 'games'
      ? core.dealsGames
      : targetPool === 'tools'
        ? core.dealsTools
        : core.dealsClues;
  const poolSetter =
    targetPool === 'games'
      ? core.setDealsGames
      : targetPool === 'tools'
        ? core.setDealsTools
        : core.setDealsClues;
  const poolInFlightRef =
    targetPool === 'games'
      ? core.dealsGamesInFlightSigRef
      : targetPool === 'tools'
        ? core.dealsToolsInFlightSigRef
        : core.dealsCluesInFlightSigRef;
  const poolQuickMode: DealQuickMode = targetPool === 'clues' ? filters.dealQuickMode : 'all';

  const alreadyFetchingSameSig =
    poolSlot.loading && poolInFlightRef.current === core.dealsCluesQuerySig;
  const queryChanged = Boolean(
    poolSlot.data && poolSlot.data.querySignature !== core.dealsCluesQuerySig
  );
  if (
    forceRefresh ||
    (queryChanged && !alreadyFetchingSameSig) ||
    (isSlotStale(poolSlot, DEALS_CACHE_TTL_MS) && !poolSlot.loading)
  ) {
    const reqSig = core.dealsCluesQuerySig;
    poolInFlightRef.current = reqSig;
    const preserveExisting =
      !queryChanged &&
      filters.dealsCluesPage === 1 &&
      poolSlot.data &&
      poolSlot.data.querySignature === core.dealsCluesQuerySig &&
      poolSlot.data.cards.length > filters.dealsCluesPageSize
        ? poolSlot.data
        : null;
    void core.loadSlot(poolSetter, async () => {
      try {
        return await fetchDeals(targetPool, {
          forceRefresh,
          lang: targetLang,
          sort: dealSort,
          category: filters.dealCategory,
          query: core.debouncedDealQuery,
          quickMode: poolQuickMode,
          page: filters.dealsCluesPage,
          pageSize: filters.dealsCluesPageSize,
          limit: filters.dealsCluesPageSize,
          includeTotals: forceRefresh && filters.dealsCluesPage === 1 ? true : undefined,
          existingChips: poolSlot.data?.categoryChips,
          existingTotalCount: poolSlot.data?.totalCount,
          preserveExisting,
        });
      } finally {
        if (poolInFlightRef.current === reqSig) {
          poolInFlightRef.current = null;
        }
      }
    });
  }
}
