import { useCallback, useEffect, useState } from 'react';
import { isDealsPagedSubTab } from '../adapters/deals';
import {
  fetchMoreGoBoard,
  GO_SEARCH_LIMIT,
  searchGoNav,
  type GoBoardResult,
} from '../adapters/goNav';
import { fetchNavBootstrap, type NavResult } from '../adapters/navBootstrap';
import { clampRawPoolQuery, type RawPoolResult } from '../adapters/rawPool';
import { CACHE_TTL_MS } from '../lib/cache';
import { t } from '../lib/i18n';
import type { PageSizeOption } from '../lib/pagination';
import type { Lang, MainTabId, SearchState } from '../types/radar';
import { isSlotStale, type AsyncSlot, type GoSearchState, type SlotSetter } from './types';
import type { AppFiltersController } from './useAppFilters';

export interface UseAppPaginationAndGoSearchOptions {
  lang: Lang;
  activeTab: MainTabId;
  enabledTabs: MainTabId[];
  subTabs: Record<MainTabId, string>;
  calendarOpen: boolean;
  searchState: SearchState;
  filters: AppFiltersController;
  scrollMainToTop: () => void;
  navData: AsyncSlot<NavResult>;
  setNavData: SlotSetter<NavResult>;
  rawPool: AsyncSlot<RawPoolResult>;
  goBoard: AsyncSlot<GoBoardResult>;
  setGoBoard: SlotSetter<GoBoardResult>;
  goBoardQuerySig: string;
  loadSlot: <T>(setter: SlotSetter<T>, fetcher: () => Promise<T>) => Promise<void>;
}

export function useAppPaginationAndGoSearch({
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
}: UseAppPaginationAndGoSearchOptions) {
  const [debouncedDealQuery, setDebouncedDealQuery] = useState('');
  const [debouncedRawQuery, setDebouncedRawQuery] = useState('');
  const [goLoadingMore, setGoLoadingMore] = useState(false);
  const [goSearchState, setGoSearchState] = useState<GoSearchState>({
    query: '',
    cards: [],
    loading: false,
    degradedMessage: null,
  });
  const [goSearchRetryTick, setGoSearchRetryTick] = useState(0);

  const {
    quickFilter,
    setDealsCluesPage,
    setDealsCluesPageSize,
    setRawPoolPage,
    setRawPoolPageSize,
    setRawPoolCursor,
    setRawPoolCursorStack,
    rawPoolPage,
    rawPoolPageSize,
    rawPoolCursor,
    rawPoolCursorStack,
  } = filters;

  useEffect(() => {
    const isPagedDeals =
      enabledTabs.includes('deals') &&
      activeTab === 'deals' &&
      isDealsPagedSubTab(subTabs.deals);
    if (!isPagedDeals) {
      if (debouncedDealQuery !== '') {
        setDebouncedDealQuery('');
        setDealsCluesPage(1);
      }
    } else {
      const clean = quickFilter.trim().toLowerCase();
      if (!clean) {
        if (debouncedDealQuery !== '') {
          setDebouncedDealQuery('');
          setDealsCluesPage(1);
        }
      } else if (clean !== debouncedDealQuery) {
        const timer = window.setTimeout(() => {
          setDealsCluesPage(1);
          setDebouncedDealQuery(clean);
        }, 280);
        return () => window.clearTimeout(timer);
      }
    }

    const isRaw =
      enabledTabs.includes('deals') && activeTab === 'deals' && subTabs.deals === 'raw';
    if (!isRaw) {
      if (debouncedRawQuery !== '') {
        setDebouncedRawQuery('');
        setRawPoolPage(1);
        setRawPoolCursor('');
        setRawPoolCursorStack({});
      }
      return;
    }
    const cleanRaw = clampRawPoolQuery(quickFilter);
    if (!cleanRaw) {
      if (debouncedRawQuery !== '') {
        setDebouncedRawQuery('');
        setRawPoolPage(1);
        setRawPoolCursor('');
        setRawPoolCursorStack({});
      }
      return;
    }
    if (cleanRaw === debouncedRawQuery) return;
    const rawTimer = window.setTimeout(() => {
      setRawPoolPage(1);
      setRawPoolCursor('');
      setRawPoolCursorStack({});
      setDebouncedRawQuery(cleanRaw);
    }, 450);
    return () => window.clearTimeout(rawTimer);
  }, [
    enabledTabs,
    activeTab,
    subTabs.deals,
    quickFilter,
    debouncedDealQuery,
    debouncedRawQuery,
    setDealsCluesPage,
    setRawPoolPage,
    setRawPoolCursor,
    setRawPoolCursorStack,
  ]);

  useEffect(() => {
    if (
      enabledTabs.includes('nav') &&
      activeTab === 'nav' &&
      subTabs.nav !== 'favs' &&
      quickFilter.trim().length >= 1 &&
      isSlotStale(navData, CACHE_TTL_MS) &&
      !navData.loading
    ) {
      void loadSlot(setNavData, () => fetchNavBootstrap({ forceRefresh: false, lang }));
    }
  }, [enabledTabs, activeTab, subTabs.nav, quickFilter, navData, setNavData, lang, loadSlot]);

  useEffect(() => {
    const isNavFederated =
      enabledTabs.includes('nav') &&
      activeTab === 'nav' &&
      subTabs.nav !== 'favs' &&
      !calendarOpen &&
      searchState === null;
    const q = quickFilter.trim();
    if (!isNavFederated || q.length < 1) {
      setGoSearchState((prev) =>
        prev.query === '' && !prev.loading && prev.cards.length === 0 && !prev.degradedMessage
          ? prev
          : { query: '', cards: [], loading: false, degradedMessage: null }
      );
      return;
    }

    const controller = new AbortController();
    setGoSearchState((prev) => ({
      query: q,
      cards: prev.query === q ? prev.cards : [],
      loading: true,
      degradedMessage: null,
    }));

    const timer = window.setTimeout(() => {
      void searchGoNav(q, {
        limit: GO_SEARCH_LIMIT,
        signal: controller.signal,
        lang,
        bypassCache: goSearchRetryTick > 0,
      })
        .then((res) => {
          if (controller.signal.aborted) return;
          setGoSearchState({
            query: q,
            cards: res.cards,
            loading: false,
            degradedMessage: null,
          });
        })
        .catch(() => {
          if (controller.signal.aborted) return;
          setGoSearchState({
            query: q,
            cards: [],
            loading: false,
            degradedMessage: t(lang, 'navGoDegradedBusy'),
          });
        });
    }, 300);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [enabledTabs, activeTab, subTabs.nav, calendarOpen, searchState, quickFilter, lang, goSearchRetryTick]);

  const handleDealsCluesPageChange = useCallback(
    (nextPage: number) => {
      setDealsCluesPage(Math.max(1, Math.floor(nextPage)));
      scrollMainToTop();
    },
    [setDealsCluesPage, scrollMainToTop]
  );

  const handleDealsCluesPageSizeChange = useCallback(
    (nextSize: PageSizeOption) => {
      setDealsCluesPage(1);
      setDealsCluesPageSize(nextSize);
      scrollMainToTop();
    },
    [setDealsCluesPage, setDealsCluesPageSize, scrollMainToTop]
  );

  const handleRawPoolPageChange = useCallback(
    (nextPage: number) => {
      const maxJump =
        rawPool.data?.pagination.max_jump_page ?? Math.floor(5000 / rawPoolPageSize) + 1;
      const clamped = Math.min(Math.max(1, maxJump), Math.max(1, Math.floor(nextPage)));
      setRawPoolCursor('');
      setRawPoolCursorStack({});
      setRawPoolPage(clamped);
      scrollMainToTop();
    },
    [
      rawPool.data?.pagination.max_jump_page,
      rawPoolPageSize,
      setRawPoolCursor,
      setRawPoolCursorStack,
      setRawPoolPage,
      scrollMainToTop,
    ]
  );

  const handleRawPoolPageSizeChange = useCallback(
    (nextSize: PageSizeOption) => {
      setRawPoolCursor('');
      setRawPoolCursorStack({});
      setRawPoolPage(1);
      setRawPoolPageSize(nextSize);
      scrollMainToTop();
    },
    [setRawPoolCursor, setRawPoolCursorStack, setRawPoolPage, setRawPoolPageSize, scrollMainToTop]
  );

  const handleRawPoolNextCursor = useCallback(() => {
    const nextCursor = rawPool.data?.pagination.next_cursor;
    if (!nextCursor) {
      handleRawPoolPageChange(rawPoolPage + 1);
      return;
    }
    const nextPage = rawPoolPage + 1;
    setRawPoolCursorStack((prev) => ({
      ...prev,
      [rawPoolPage]: rawPoolCursor,
      [nextPage]: nextCursor,
    }));
    setRawPoolCursor(nextCursor);
    setRawPoolPage(nextPage);
    scrollMainToTop();
  }, [
    rawPool.data?.pagination.next_cursor,
    rawPoolPage,
    rawPoolCursor,
    setRawPoolCursorStack,
    setRawPoolCursor,
    setRawPoolPage,
    handleRawPoolPageChange,
    scrollMainToTop,
  ]);

  const handleRawPoolPrevCursor = useCallback(() => {
    const maxJump =
      rawPool.data?.pagination.max_jump_page ?? Math.floor(5000 / rawPoolPageSize) + 1;
    const prevPage = Math.max(1, rawPoolPage - 1);
    if (prevPage <= maxJump) {
      handleRawPoolPageChange(prevPage);
      return;
    }
    const prevCursor = rawPoolCursorStack[prevPage] ?? '';
    setRawPoolCursor(prevCursor);
    setRawPoolPage(prevPage);
    scrollMainToTop();
  }, [
    rawPool.data?.pagination.max_jump_page,
    rawPoolPageSize,
    rawPoolPage,
    rawPoolCursorStack,
    setRawPoolCursor,
    setRawPoolPage,
    handleRawPoolPageChange,
    scrollMainToTop,
  ]);

  const handleLoadMoreGoBoard = useCallback(async () => {
    const current = goBoard.data;
    if (
      goLoadingMore ||
      goBoard.loading ||
      !current ||
      !current.hasMore ||
      current.querySignature !== goBoardQuerySig
    ) {
      return;
    }
    const expectedSig = current.querySignature;
    setGoLoadingMore(true);
    try {
      const next = await fetchMoreGoBoard(current, { lang });
      setGoBoard((prev) => {
        if (!prev.data || prev.data.querySignature !== expectedSig) return prev;
        return { data: next, loading: false, error: null };
      });
    } catch (err) {
      setGoBoard((prev) => ({
        ...prev,
        error: err instanceof Error ? err.message : '加载更多失败',
      }));
    } finally {
      setGoLoadingMore(false);
    }
  }, [goBoard.data, goBoard.loading, goLoadingMore, goBoardQuerySig, setGoBoard, lang]);

  return {
    debouncedDealQuery,
    setDebouncedDealQuery,
    debouncedRawQuery,
    setDebouncedRawQuery,
    goLoadingMore,
    goSearchState,
    setGoSearchRetryTick,
    handleDealsCluesPageChange,
    handleDealsCluesPageSizeChange,
    handleRawPoolPageChange,
    handleRawPoolPageSizeChange,
    handleRawPoolNextCursor,
    handleRawPoolPrevCursor,
    handleLoadMoreGoBoard,
  };
}
