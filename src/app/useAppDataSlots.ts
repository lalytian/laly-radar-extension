import { useEffect, useRef } from 'react';
import type React from 'react';
import { isLocalWorkspaceTab } from '../lib/tabRegistry';
import type {
  AuthSession,
  BlogSortMode,
  DealSortMode,
  FavoriteItem,
  Lang,
  MainTabId,
  SearchState,
  TrendingSortMode,
} from '../types/radar';
import type { AppRefreshContext } from './types';
import { useAppCoreLoaders } from './useAppCoreLoaders';
import { useAppFeedLoaders } from './useAppFeedLoaders';
import type { AppFiltersController } from './useAppFilters';
import { useAppFilteredViews } from './useAppFilteredViews';

export interface UseAppDataSlotsOptions {
  lang: Lang;
  activeTab: MainTabId;
  enabledTabs: MainTabId[];
  subTabs: Record<MainTabId, string>;
  dealSort: DealSortMode;
  blogSort: BlogSortMode;
  trendingSort: TrendingSortMode;
  prefsLoaded: boolean;
  calendarOpen: boolean;
  searchState: SearchState;
  favorites: FavoriteItem[];
  favoritedKeys: Set<string>;
  authSessionRef: React.MutableRefObject<AuthSession | null>;
  filters: AppFiltersController;
  scrollMainToTop: () => void;
  onClockTick: () => void;
}

export function useAppDataSlots({
  lang,
  activeTab,
  enabledTabs,
  subTabs,
  dealSort,
  blogSort,
  trendingSort,
  prefsLoaded,
  calendarOpen,
  searchState,
  favorites,
  favoritedKeys,
  authSessionRef,
  filters,
  scrollMainToTop,
  onClockTick,
}: UseAppDataSlotsOptions) {
  const core = useAppCoreLoaders({
    lang,
    activeTab,
    enabledTabs,
    subTabs,
    dealSort,
    calendarOpen,
    searchState,
    filters,
    scrollMainToTop,
  });

  const {
    ensureCurrentTabLoaded,
    reloadCachedTabsForLang,
    handleToggleResetSubscribe,
    handleSubmitResetVote,
  } = useAppFeedLoaders({
    lang,
    enabledTabs,
    dealSort,
    authSessionRef,
    filters,
    core,
  });

  useEffect(() => {
    if (!prefsLoaded) return;
    ensureCurrentTabLoaded(activeTab, subTabs[activeTab], false, lang);
  }, [prefsLoaded, activeTab, subTabs, lang, ensureCurrentTabLoaded]);

  const refreshCtxRef = useRef<AppRefreshContext>({
    activeTab,
    enabledTabs,
    subTabs,
    lang,
    ensureCurrentTabLoaded,
  });
  refreshCtxRef.current = { activeTab, enabledTabs, subTabs, lang, ensureCurrentTabLoaded };

  const lastWakeupCheckRef = useRef<number>(0);

  useEffect(() => {
    if (!prefsLoaded) return;
    let jitterTimer: number | null = null;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'hidden') return;
      onClockTick();
      if (jitterTimer !== null) window.clearTimeout(jitterTimer);
      jitterTimer = window.setTimeout(() => {
        jitterTimer = null;
        if (document.visibilityState === 'hidden') return;
        const {
          activeTab: tab,
          enabledTabs: tabs,
          subTabs: subs,
          lang: l,
          ensureCurrentTabLoaded: load,
        } = refreshCtxRef.current;
        if (tabs.includes(tab) && !isLocalWorkspaceTab(tab)) {
          load(tab, subs[tab], false, l);
        }
      }, Math.floor(Math.random() * 5000));
    }, 60_000);
    return () => {
      window.clearInterval(timer);
      if (jitterTimer !== null) window.clearTimeout(jitterTimer);
    };
  }, [prefsLoaded, onClockTick]);

  useEffect(() => {
    if (!prefsLoaded) return;
    const triggerRevalidate = (throttled: boolean) => {
      if (document.visibilityState === 'hidden') return;
      const now = Date.now();
      if (throttled && now - lastWakeupCheckRef.current < 15_000) return;
      lastWakeupCheckRef.current = now;
      if (!throttled) {
        onClockTick();
      }
      const {
        activeTab: tab,
        enabledTabs: tabs,
        subTabs: subs,
        lang: l,
        ensureCurrentTabLoaded: load,
      } = refreshCtxRef.current;
      if (tabs.includes(tab) && !isLocalWorkspaceTab(tab)) {
        load(tab, subs[tab], false, l);
      }
    };
    const handleWakeup = () => triggerRevalidate(false);
    const handlePointerWakeup = () => triggerRevalidate(true);
    document.addEventListener('visibilitychange', handleWakeup);
    window.addEventListener('focus', handleWakeup);
    document.addEventListener('pointerenter', handlePointerWakeup, { passive: true });
    return () => {
      document.removeEventListener('visibilitychange', handleWakeup);
      window.removeEventListener('focus', handleWakeup);
      document.removeEventListener('pointerenter', handlePointerWakeup);
    };
  }, [prefsLoaded, onClockTick]);

  const views = useAppFilteredViews({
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
  });

  return {
    ...core,
    ...views,
    ensureCurrentTabLoaded,
    reloadCachedTabsForLang,
    handleToggleResetSubscribe,
    handleSubmitResetVote,
    refreshCtxRef,
  };
}

export type AppDataSlotsController = ReturnType<typeof useAppDataSlots>;
