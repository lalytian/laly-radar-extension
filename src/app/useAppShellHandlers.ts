import { useCallback } from 'react';
import type React from 'react';
import { saveUiPrefs } from '../lib/cache';
import { isPlayableGameTab } from '../lib/tabRegistry';
import type {
  AuthProvider,
  BlogSortMode,
  DealSortMode,
  Lang,
  LangPref,
  MainTabId,
  SearchState,
  TrendingSortMode,
} from '../types/radar';
import type { UiTouchedFlags } from './types';
import type { useAppAuthAndSync } from './useAppAuthAndSync';
import type { AppDataSlotsController } from './useAppDataSlots';
import type { AppFavoritesAndClaimsController } from './useAppFavoritesAndClaims';
import type { AppFiltersController } from './useAppFilters';
import type { useAppNavigationAndTabs } from './useAppNavigationAndTabs';
import type { useAppSearch } from './useAppSearch';

export interface UseAppShellHandlersOptions {
  lang: Lang;
  menuTabs: MainTabId[];
  gameTabs: MainTabId[];
  searchState: SearchState;
  uiTouchedRef: React.MutableRefObject<UiTouchedFlags>;
  setLangPref: React.Dispatch<React.SetStateAction<LangPref>>;
  setDealSort: React.Dispatch<React.SetStateAction<DealSortMode>>;
  setBlogSort: React.Dispatch<React.SetStateAction<BlogSortMode>>;
  setTrendingSort: React.Dispatch<React.SetStateAction<TrendingSortMode>>;
  filters: AppFiltersController;
  auth: ReturnType<typeof useAppAuthAndSync>;
  favsAndClaims: AppFavoritesAndClaimsController;
  dataSlots: AppDataSlotsController;
  nav: ReturnType<typeof useAppNavigationAndTabs>;
  search: ReturnType<typeof useAppSearch>;
}

export function useAppShellHandlers({
  lang,
  menuTabs,
  gameTabs,
  searchState,
  uiTouchedRef,
  setLangPref,
  setDealSort,
  setBlogSort,
  setTrendingSort,
  filters,
  auth,
  favsAndClaims,
  dataSlots,
  nav,
  search,
}: UseAppShellHandlersOptions) {
  const handleToggleLang = () => {
    const nextLang: Lang = lang === 'zh' ? 'en' : 'zh';
    uiTouchedRef.current.langPref = true;
    setLangPref(nextLang);
    filters.setRawPoolLangOverride(null);
    filters.setAiBoard('all');
    void saveUiPrefs({ langPref: nextLang });
    dataSlots.reloadCachedTabsForLang(nextLang);
  };

  const handleDealSortChange = useCallback(
    (nextSort: string) => {
      const mode = nextSort as DealSortMode;
      uiTouchedRef.current.dealSort = true;
      setDealSort(mode);
      filters.setDealsCluesPage(1);
      void saveUiPrefs({ dealSort: mode });
    },
    [filters, setDealSort, uiTouchedRef]
  );

  const handleBlogSortChange = useCallback(
    (nextSort: string) => {
      const mode = nextSort as BlogSortMode;
      uiTouchedRef.current.blogSort = true;
      setBlogSort(mode);
      void saveUiPrefs({ blogSort: mode });
    },
    [setBlogSort, uiTouchedRef]
  );

  const handleTrendingSortChange = useCallback(
    (nextSort: string) => {
      const mode = nextSort as TrendingSortMode;
      uiTouchedRef.current.trendingSort = true;
      setTrendingSort(mode);
      void saveUiPrefs({ trendingSort: mode });
    },
    [setTrendingSort, uiTouchedRef]
  );

  const { handleMoveSubsetTab } = nav;
  const handleMoveEnabledTab = useCallback(
    (tabId: MainTabId, direction: 'up' | 'down') => {
      handleMoveSubsetTab(menuTabs, tabId, direction);
    },
    [handleMoveSubsetTab, menuTabs]
  );

  const handleMoveGameTab = useCallback(
    (tabId: MainTabId, direction: 'up' | 'down') => {
      if (tabId === 'game-mall') return;
      handleMoveSubsetTab(gameTabs.filter(isPlayableGameTab), tabId, direction);
    },
    [handleMoveSubsetTab, gameTabs]
  );

  const onSaveRadarSettings = (token: string, op: string) =>
    auth.handleSaveRadarSettings(token, op, (cleanToken) => {
      if (searchState?.mode === 'penetrate' && cleanToken) {
        void search.runDeepSearch(searchState.query, cleanToken);
      }
    });

  const onLogin = (p: AuthProvider) =>
    void auth.handleLogin(p, (session) => {
      void favsAndClaims.runCloudFavoriteSync(session.access_token);
      void favsAndClaims.runCloudClaimsSync(session.access_token);
      if (searchState?.mode === 'penetrate') {
        void search.runDeepSearch(searchState.query, undefined, session.access_token);
      }
    });

  const onLogout = () =>
    void auth.handleLogout(() => {
      if (searchState?.mode === 'penetrate') {
        void search.runDeepSearch(searchState.query, undefined, '');
      }
    });

  return {
    handleToggleLang,
    handleDealSortChange,
    handleBlogSortChange,
    handleTrendingSortChange,
    handleMoveEnabledTab,
    handleMoveGameTab,
    onSaveRadarSettings,
    onLogin,
    onLogout,
  };
}
