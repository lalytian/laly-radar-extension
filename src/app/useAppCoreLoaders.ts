import { useCallback, useMemo, useRef, useState } from 'react';
import type React from 'react';
import type { AiGuideResult } from '../adapters/aiGuide';
import {
  buildAiHotspotsQuerySignature,
  type AiHotspotsResult,
} from '../adapters/aiHotspots';
import type { BlogResult } from '../adapters/blog';
import type { CloudResult } from '../adapters/cloudProviders';
import {
  buildDealsQuerySignature,
  fetchRadarCounts,
  type DealQuickMode,
  type DealsResult,
  type RadarCounts,
} from '../adapters/deals';
import type { TrendingResult } from '../adapters/githubTrending';
import {
  buildGoBoardSignature,
  type GoBoardResult,
  type GoMetaResult,
} from '../adapters/goNav';
import type { NavResult } from '../adapters/navBootstrap';
import type { RankingsResult } from '../adapters/rankings';
import {
  buildRawPoolQuerySignature,
  type RawPoolResult,
} from '../adapters/rawPool';
import type { ResetRadarResult } from '../adapters/resetRadar';
import { DEALS_CACHE_TTL_MS } from '../lib/cache';
import type { ResetPlatformStatus, ResetVoteEntry } from '../lib/resetEnhancements';
import type { DealSortMode, Lang, MainTabId, SearchState } from '../types/radar';
import { emptySlot, type AsyncSlot } from './types';
import type { AppFiltersController } from './useAppFilters';
import { useAppPaginationAndGoSearch } from './useAppPaginationAndGoSearch';

export interface UseAppCoreLoadersOptions {
  lang: Lang;
  activeTab: MainTabId;
  enabledTabs: MainTabId[];
  subTabs: Record<MainTabId, string>;
  dealSort: DealSortMode;
  calendarOpen: boolean;
  searchState: SearchState;
  filters: AppFiltersController;
  scrollMainToTop: () => void;
}

export function useAppCoreLoaders({
  lang,
  activeTab,
  enabledTabs,
  subTabs,
  dealSort,
  calendarOpen,
  searchState,
  filters,
  scrollMainToTop,
}: UseAppCoreLoadersOptions) {
  const [dealsClues, setDealsClues] = useState<AsyncSlot<DealsResult>>(emptySlot);
  const [dealsGames, setDealsGames] = useState<AsyncSlot<DealsResult>>(emptySlot);
  const [dealsTools, setDealsTools] = useState<AsyncSlot<DealsResult>>(emptySlot);
  const [radarCounts, setRadarCounts] = useState<RadarCounts | null>(null);
  const [dealsMustGrab, setDealsMustGrab] = useState<AsyncSlot<DealsResult>>(emptySlot);
  const [aiHotspots, setAiHotspots] = useState<AsyncSlot<AiHotspotsResult>>(emptySlot);
  const [rawPool, setRawPool] = useState<AsyncSlot<RawPoolResult>>(emptySlot);
  const [aiCn, setAiCn] = useState<AsyncSlot<AiGuideResult>>(emptySlot);
  const [aiGlobal, setAiGlobal] = useState<AsyncSlot<AiGuideResult>>(emptySlot);
  const [cloudCn, setCloudCn] = useState<AsyncSlot<CloudResult>>(emptySlot);
  const [cloudGlobal, setCloudGlobal] = useState<AsyncSlot<CloudResult>>(emptySlot);
  const [navData, setNavData] = useState<AsyncSlot<NavResult>>(emptySlot);
  const [goMeta, setGoMeta] = useState<AsyncSlot<GoMetaResult>>(emptySlot);
  const [goBoard, setGoBoard] = useState<AsyncSlot<GoBoardResult>>(emptySlot);
  const [trendingData, setTrendingData] = useState<AsyncSlot<TrendingResult>>(emptySlot);
  const [blogData, setBlogData] = useState<AsyncSlot<BlogResult>>(emptySlot);
  const [resetData, setResetData] = useState<AsyncSlot<ResetRadarResult>>(emptySlot);
  const [rankingsData, setRankingsData] = useState<AsyncSlot<RankingsResult>>(emptySlot);

  const [resetPlatforms, setResetPlatforms] = useState<ResetPlatformStatus[]>([]);
  const [resetSubscribedKeys, setResetSubscribedKeys] = useState<Set<string>>(() => new Set());
  const [resetVoteMap, setResetVoteMap] = useState<Record<string, ResetVoteEntry>>({});
  const [resetVoteHint, setResetVoteHint] = useState<string | null>(null);

  const slotSeqRef = useRef(new Map<unknown, number>());
  const dealsCluesInFlightSigRef = useRef<string | null>(null);
  const dealsGamesInFlightSigRef = useRef<string | null>(null);
  const dealsToolsInFlightSigRef = useRef<string | null>(null);
  const radarCountsFetchedAtRef = useRef<number>(0);
  const radarCountsLoadingRef = useRef<boolean>(false);
  const aiHotspotsInFlightSigRef = useRef<string | null>(null);
  const rawPoolInFlightSigRef = useRef<string | null>(null);
  const rawPoolAbortRef = useRef<AbortController | null>(null);
  const goBoardInFlightSigRef = useRef<string | null>(null);
  const resetMetaFetchedAtRef = useRef<number>(0);
  const resetMetaLoadingRef = useRef<boolean>(false);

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

  const refreshRadarCounts = useCallback(
    async (forceRefresh = false, targetLang: Lang = lang) => {
      if (radarCountsLoadingRef.current && !forceRefresh) return;
      if (
        !forceRefresh &&
        radarCountsFetchedAtRef.current > 0 &&
        Date.now() - radarCountsFetchedAtRef.current < DEALS_CACHE_TTL_MS
      ) {
        return;
      }
      radarCountsLoadingRef.current = true;
      try {
        const counts = await fetchRadarCounts({ forceRefresh, lang: targetLang });
        radarCountsFetchedAtRef.current = counts.fetchedAt || Date.now();
        setRadarCounts(counts);
      } catch {
        // Counts badge enhancement must never block feed rendering
      } finally {
        radarCountsLoadingRef.current = false;
      }
    },
    [lang]
  );

  const activeGoBoardMeta = useMemo(() => {
    if (filters.goBoardSlug === 'all') return null;
    const boards = goMeta.data?.boards ?? [];
    if (boards.length === 0) return null;
    return boards.find((b) => b.slug === filters.goBoardSlug) ?? boards[0];
  }, [goMeta.data, filters.goBoardSlug]);

  const effectiveGoSlug =
    filters.goBoardSlug === 'all' ? 'all' : activeGoBoardMeta?.slug ?? filters.goBoardSlug;
  const effectiveGoCategory =
    activeGoBoardMeta?.has_two_tier && filters.goSubFilter !== 'all' ? filters.goSubFilter : '';
  const effectiveGoGroup =
    !activeGoBoardMeta?.has_two_tier && filters.goSubFilter !== 'all' ? filters.goSubFilter : '';
  const goBoardQuerySig = useMemo(
    () =>
      buildGoBoardSignature(
        effectiveGoSlug,
        effectiveGoCategory || 'all',
        effectiveGoGroup || 'all',
        filters.goSort
      ),
    [effectiveGoSlug, effectiveGoCategory, effectiveGoGroup, filters.goSort]
  );

  const paginationAndGo = useAppPaginationAndGoSearch({
    lang,
    activeTab,
    enabledTabs,
    subTabs,
    calendarOpen,
    searchState,
    filters,
    scrollMainToTop,
    navData,
    setNavData,
    rawPool,
    goBoard,
    setGoBoard,
    goBoardQuerySig,
    loadSlot,
  });

  const dealsPagedQuickMode: DealQuickMode =
    subTabs.deals === 'clues' ? filters.dealQuickMode : 'all';

  const dealsCluesQuerySig = useMemo(
    () =>
      buildDealsQuerySignature({
        sort: dealSort,
        category: filters.dealCategory,
        query: paginationAndGo.debouncedDealQuery,
        quickMode: dealsPagedQuickMode,
        page: filters.dealsCluesPage,
        pageSize: filters.dealsCluesPageSize,
      }),
    [
      dealSort,
      filters.dealCategory,
      paginationAndGo.debouncedDealQuery,
      dealsPagedQuickMode,
      filters.dealsCluesPage,
      filters.dealsCluesPageSize,
    ]
  );

  const rawPoolQuerySig = useMemo(
    () =>
      buildRawPoolQuerySignature({
        query: paginationAndGo.debouncedRawQuery,
        stage: filters.rawPoolStage,
        channel: filters.rawPoolChannel,
        hours: filters.rawPoolHours,
      }),
    [
      paginationAndGo.debouncedRawQuery,
      filters.rawPoolStage,
      filters.rawPoolChannel,
      filters.rawPoolHours,
    ]
  );

  const aiHotspotsQuerySig = useMemo(
    () =>
      buildAiHotspotsQuerySignature({
        hours: filters.aiHotspotsHours,
        includeDead: filters.aiHotspotsIncludeDead,
        limit: 30,
      }),
    [filters.aiHotspotsHours, filters.aiHotspotsIncludeDead]
  );

  return {
    dealsClues,
    setDealsClues,
    dealsGames,
    setDealsGames,
    dealsTools,
    setDealsTools,
    radarCounts,
    dealsMustGrab,
    setDealsMustGrab,
    aiHotspots,
    setAiHotspots,
    rawPool,
    setRawPool,
    aiCn,
    setAiCn,
    aiGlobal,
    setAiGlobal,
    cloudCn,
    setCloudCn,
    cloudGlobal,
    setCloudGlobal,
    navData,
    setNavData,
    goMeta,
    setGoMeta,
    goBoard,
    setGoBoard,
    trendingData,
    setTrendingData,
    blogData,
    setBlogData,
    resetData,
    setResetData,
    rankingsData,
    setRankingsData,
    resetPlatforms,
    setResetPlatforms,
    resetSubscribedKeys,
    setResetSubscribedKeys,
    resetVoteMap,
    setResetVoteMap,
    resetVoteHint,
    setResetVoteHint,
    dealsCluesInFlightSigRef,
    dealsGamesInFlightSigRef,
    dealsToolsInFlightSigRef,
    aiHotspotsInFlightSigRef,
    rawPoolInFlightSigRef,
    rawPoolAbortRef,
    goBoardInFlightSigRef,
    resetMetaFetchedAtRef,
    resetMetaLoadingRef,
    loadSlot,
    dealsCluesQuerySig,
    rawPoolQuerySig,
    aiHotspotsQuerySig,
    activeGoBoardMeta,
    effectiveGoSlug,
    effectiveGoCategory,
    effectiveGoGroup,
    goBoardQuerySig,
    refreshRadarCounts,
    ...paginationAndGo,
  };
}

export type AppCoreLoaders = ReturnType<typeof useAppCoreLoaders>;
