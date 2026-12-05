import { useRef, useState } from 'react';
import type React from 'react';
import { DEALS_PAGE_SIZE, fetchDeals, sortDealCards, type DealQuickMode } from '../adapters/deals';
import { RadarAuthError, searchRawPools } from '../adapters/deepSearch';
import { buildExternalSearchUrl, searchGithubFederated } from '../adapters/githubSearch';
import {
  GO_SEARCH_LIMIT,
  matchesNavTokens,
  mergeNavSearchResults,
  searchGoNav,
} from '../adapters/goNav';
import { fetchNavBootstrap, type NavResult } from '../adapters/navBootstrap';
import { fetchRawPool, RAW_POOL_PAGE_SIZE } from '../adapters/rawPool';
import { CACHE_TTL_MS, saveUiPrefs } from '../lib/cache';
import { normalizeSearch, openExternalUrl } from '../lib/format';
import { MAIN_TAB_LABELS, t } from '../lib/i18n';
import type {
  DealSortMode,
  Lang,
  MainTabId,
  PoolLayerKey,
  RadarCard,
  SearchEngineId,
  SearchHitMark,
  SearchState,
} from '../types/radar';
import { isSlotStale, type AsyncSlot, type SlotSetter, type UiTouchedFlags } from './types';

export interface UseAppSearchOptions {
  lang: Lang;
  activeTab: MainTabId;
  subTabs: Record<MainTabId, string>;
  dealSort: DealSortMode;
  dealQuickMode: DealQuickMode;
  radarToken: string;
  navData: AsyncSlot<NavResult>;
  setNavData: SlotSetter<NavResult>;
  currentPoolCards: RadarCard[];
  scrollContainerRef: React.RefObject<HTMLDivElement | null>;
  uiTouchedRef: React.MutableRefObject<UiTouchedFlags>;
  searchState: SearchState;
  setSearchState: React.Dispatch<React.SetStateAction<SearchState>>;
  setCalendarOpen: React.Dispatch<React.SetStateAction<boolean>>;
  loadSlot: <T>(setter: SlotSetter<T>, fetcher: () => Promise<T>) => Promise<void>;
  resolveFreshJwt: () => Promise<string | null>;
}

export function useAppSearch({
  lang,
  activeTab,
  subTabs,
  dealSort,
  dealQuickMode,
  radarToken,
  navData,
  setNavData,
  currentPoolCards,
  scrollContainerRef,
  uiTouchedRef,
  searchState,
  setSearchState,
  setCalendarOpen,
  loadSlot,
  resolveFreshJwt,
}: UseAppSearchOptions) {
  const [mainQuery, setMainQuery] = useState('');
  const [searchEngine, setSearchEngine] = useState<SearchEngineId>('pool');
  const [githubQuery, setGithubQuery] = useState('');
  const [searchCollapsed, setSearchCollapsed] = useState(false);
  const savedScrollTopRef = useRef<number>(0);

  const handleEngineChange = (eng: SearchEngineId) => {
    uiTouchedRef.current.searchEngine = true;
    setSearchEngine(eng);
    void saveUiPrefs({ searchEngine: eng });
  };

  const enterOverlaySearch = (nextState: SearchState) => {
    setCalendarOpen(false);
    if (!searchState && scrollContainerRef.current) {
      savedScrollTopRef.current = scrollContainerRef.current.scrollTop;
    }
    setSearchState(nextState);
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }
  };

  const handleClearSearch = () => {
    if (searchState?.mode === 'pool' || searchState?.mode === 'penetrate') {
      setMainQuery('');
    } else if (searchState?.mode === 'github') {
      setGithubQuery('');
    }
    setSearchState(null);
    requestAnimationFrame(() => {
      if (scrollContainerRef.current) {
        scrollContainerRef.current.scrollTop = savedScrollTopRef.current;
      }
    });
  };

  const handleToggleSearchCollapsed = () => {
    uiTouchedRef.current.searchCollapsed = true;
    setSearchCollapsed((prev) => {
      const next = !prev;
      void saveUiPrefs({ searchCollapsed: next });
      return next;
    });
  };

  const runDeepSearch = async (
    query: string,
    tokenOverride?: string,
    accessTokenOverride?: string
  ) => {
    const q = query.trim();
    if (!q) return;
    const effToken = (tokenOverride ?? radarToken).trim();

    enterOverlaySearch({
      mode: 'penetrate',
      query: q,
      loading: true,
    });

    try {
      const effectiveJwt =
        accessTokenOverride !== undefined
          ? accessTokenOverride || undefined
          : (await resolveFreshJwt()) ?? undefined;
      const data = await searchRawPools(q, effToken, {
        limit: 25,
        accessToken: effectiveJwt,
      });

      if (data.mode === 'public') {
        try {
          const publicRaw = await fetchRawPool({
            query: q,
            limit: RAW_POOL_PAGE_SIZE,
            lang,
          });
          setSearchState({
            mode: 'penetrate',
            query: q,
            loading: false,
            data,
            publicRawCards: publicRaw.cards,
            publicRawTotal: publicRaw.total,
          });
        } catch (rawErr) {
          setSearchState({
            mode: 'penetrate',
            query: q,
            loading: false,
            data,
            publicRawError:
              rawErr instanceof Error ? rawErr.message : 'Public raw pool unavailable',
          });
        }
        return;
      }

      setSearchState({
        mode: 'penetrate',
        query: q,
        loading: false,
        data,
      });
    } catch (err) {
      const isAuth = err instanceof RadarAuthError;
      const msg = err instanceof Error ? err.message : 'Deep search failed';
      setSearchState({
        mode: 'penetrate',
        query: q,
        loading: false,
        authError: isAuth,
        error: msg,
      });
    }
  };

  const handleUpdateDeepMarks = (signalId: number, marks: SearchHitMark[]) => {
    setSearchState((prev) => {
      if (!prev || prev.mode !== 'penetrate' || !prev.data) return prev;
      const nextLayers = { ...prev.data.layers };
      const markedSignals = new Set<number>();

      (['raw_signals', 'primary_filtered_pool', 'classified_pool'] as PoolLayerKey[]).forEach(
        (key) => {
          const layer = nextLayers[key];
          if (!layer) return;
          const updatedRows = layer.rows.map((r) =>
            r.signal_id === signalId ? { ...r, marks } : r
          );
          updatedRows.forEach((r) => {
            if (r.marks.length > 0) markedSignals.add(r.signal_id);
          });
          nextLayers[key] = { ...layer, rows: updatedRows };
        }
      );

      return {
        ...prev,
        data: {
          ...prev.data,
          marked_total: markedSignals.size,
          layers: nextLayers,
        },
      };
    });
  };

  const handleMainSearch = () => {
    const q = mainQuery.trim();
    if (!q) return;

    if (searchEngine === 'penetrate') {
      void runDeepSearch(q);
      return;
    }

    if (searchEngine !== 'pool') {
      const url = buildExternalSearchUrl(searchEngine, q);
      if (url) openExternalUrl(url);
      return;
    }

    const tabLabel = MAIN_TAB_LABELS[lang][activeTab];

    if (activeTab === 'nav') {
      const fuliLocal = (navData.data?.allCards ?? []).filter((c) =>
        matchesNavTokens(c.searchText, q)
      );
      if (isSlotStale(navData, CACHE_TTL_MS) && !navData.loading) {
        void loadSlot(setNavData, () => fetchNavBootstrap({ forceRefresh: false, lang }));
      }
      enterOverlaySearch({
        mode: 'pool',
        query: q,
        cards: mergeNavSearchResults(fuliLocal, [], lang).allCards,
        sourceLabel: tabLabel,
      });
      void searchGoNav(q, { limit: GO_SEARCH_LIMIT, lang })
        .then((res) => {
          setSearchState((prev) =>
            prev && prev.mode === 'pool' && prev.query === q
              ? {
                  ...prev,
                  cards: mergeNavSearchResults(fuliLocal, res.cards, lang).allCards,
                  notice: undefined,
                }
              : prev
          );
        })
        .catch(() => {
          setSearchState((prev) =>
            prev && prev.mode === 'pool' && prev.query === q
              ? { ...prev, notice: t(lang, 'navGoDegradedBusy') }
              : prev
          );
        });
      return;
    }

    const needle = normalizeSearch(q);
    const matched = currentPoolCards.filter((c) => c.searchText.includes(needle));
    const ordered = activeTab === 'deals' ? sortDealCards(matched, dealSort) : matched;
    enterOverlaySearch({
      mode: 'pool',
      query: q,
      cards: ordered,
      sourceLabel: tabLabel,
    });
    if (activeTab === 'deals' && subTabs.deals === 'clues') {
      void fetchDeals('clues', {
        query: q,
        sort: dealSort,
        quickMode: dealQuickMode,
        lang,
        forceRefresh: true,
        limit: DEALS_PAGE_SIZE,
      })
        .then((res) => {
          setSearchState((prev) =>
            prev && prev.mode === 'pool' && prev.query === q
              ? {
                  ...prev,
                  cards: dealSort === 'expires' ? sortDealCards(res.cards, 'expires') : res.cards,
                }
              : prev
          );
        })
        .catch(() => {
          // Keep instant local matches if live search query fails
        });
    } else if (activeTab === 'deals' && subTabs.deals === 'raw') {
      void fetchRawPool({
        query: q,
        limit: RAW_POOL_PAGE_SIZE,
        lang,
      })
        .then((res) => {
          setSearchState((prev) =>
            prev && prev.mode === 'pool' && prev.query === q
              ? { ...prev, cards: res.cards }
              : prev
          );
        })
        .catch(() => {
          // Keep local matches on rate-limit
        });
    }
  };

  const runGithubSearch = async (query: string, page = 1) => {
    const q = query.trim();
    if (q.length < 2) {
      enterOverlaySearch({
        mode: 'github',
        query: q,
        total: 0,
        page: 1,
        pages: 1,
        items: [],
        loading: false,
        loadingMore: false,
        error: t(lang, 'githubMinChars'),
      });
      return;
    }

    if (page === 1) {
      enterOverlaySearch({
        mode: 'github',
        query: q,
        total: 0,
        page: 1,
        pages: 1,
        items: [],
        loading: true,
        loadingMore: false,
      });
    } else {
      setSearchState((prev) =>
        prev && prev.mode === 'github' ? { ...prev, loadingMore: true, error: undefined } : prev
      );
    }

    try {
      const res = await searchGithubFederated(q, { page, limit: 30, full: true });
      setSearchState((prev) => {
        const prevItems = prev && prev.mode === 'github' && page > 1 ? prev.items : [];
        return {
          mode: 'github',
          query: q,
          total: res.total,
          page: res.page,
          pages: res.pages,
          items: [...prevItems, ...res.items],
          loading: false,
          loadingMore: false,
        };
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'GitHub search failed';
      setSearchState((prev) =>
        prev && prev.mode === 'github'
          ? { ...prev, loading: false, loadingMore: false, error: msg }
          : prev
      );
    }
  };

  return {
    mainQuery,
    setMainQuery,
    searchEngine,
    setSearchEngine,
    githubQuery,
    setGithubQuery,
    searchCollapsed,
    setSearchCollapsed,
    handleEngineChange,
    handleClearSearch,
    handleToggleSearchCollapsed,
    runDeepSearch,
    handleUpdateDeepMarks,
    handleMainSearch,
    runGithubSearch,
  };
}
