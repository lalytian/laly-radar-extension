import { useCallback } from 'react';
import type React from 'react';
import { clampRawPoolQuery } from '../adapters/rawPool';
import { saveUiPrefs } from '../lib/cache';
import { useAppStore } from '../store/useAppStore';
import type { MainTabId, SearchState } from '../types/radar';
import type { AppRefreshContext, ExternalDrawerIntent, UiTouchedFlags } from './types';
import type { AppFiltersController } from './useAppFilters';
import { useAppTabOrder } from './useAppTabOrder';

export interface UseAppNavigationAndTabsOptions {
  activeTabRef: React.MutableRefObject<MainTabId>;
  enabledTabsRef: React.MutableRefObject<MainTabId[]>;
  uiPrefsLoadedRef: React.MutableRefObject<boolean>;
  uiTouchedRef: React.MutableRefObject<UiTouchedFlags>;
  scrollContainerRef: React.RefObject<HTMLDivElement | null>;
  refreshCtxRef: React.MutableRefObject<AppRefreshContext>;
  gameTabs: MainTabId[];
  enabledDynamicIds: string[];
  activeDynamicTabId: string | null;
  filters: AppFiltersController;
  setActiveTab: React.Dispatch<React.SetStateAction<MainTabId>>;
  setEnabledTabs: React.Dispatch<React.SetStateAction<MainTabId[]>>;
  setSubTabs: React.Dispatch<React.SetStateAction<Record<MainTabId, string>>>;
  setEnabledDynamicIds: React.Dispatch<React.SetStateAction<string[]>>;
  setActiveDynamicTabId: React.Dispatch<React.SetStateAction<string | null>>;
  setCalendarOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setSubscriptionDayFilter: React.Dispatch<React.SetStateAction<string | null>>;
  setTabsCollapsed: React.Dispatch<React.SetStateAction<boolean>>;
  setExternalDrawerIntent: React.Dispatch<React.SetStateAction<ExternalDrawerIntent>>;
  setSearchState: React.Dispatch<React.SetStateAction<SearchState>>;
  setDebouncedRawQuery: React.Dispatch<React.SetStateAction<string>>;
  persistUserChannelRecord: (
    nextBuiltins: MainTabId[],
    nextDynamics: string[],
    hasCustomized?: boolean
  ) => void;
}

export function useAppNavigationAndTabs(opts: UseAppNavigationAndTabsOptions) {
  const {
    activeTabRef,
    enabledTabsRef,
    uiPrefsLoadedRef,
    uiTouchedRef,
    scrollContainerRef,
    refreshCtxRef,
    gameTabs,
    enabledDynamicIds,
    activeDynamicTabId,
    filters,
    setActiveTab,
    setEnabledTabs,
    setSubTabs,
    setEnabledDynamicIds,
    setActiveDynamicTabId,
    setCalendarOpen,
    setSubscriptionDayFilter,
    setTabsCollapsed,
    setExternalDrawerIntent,
    setSearchState,
    setDebouncedRawQuery,
    persistUserChannelRecord,
  } = opts;

  const {
    resetFilterValues,
    setRawPoolChannel,
    setRawPoolStage,
    setRawPoolHours,
    setRawPoolPage,
    setRawPoolCursor,
    setRawPoolCursorStack,
    setQuickFilter,
  } = filters;

  const resetTabFilterView = useCallback(() => {
    setCalendarOpen(false);
    setSearchState(null);
    resetFilterValues();
  }, [setCalendarOpen, setSearchState, resetFilterValues]);

  const tabOrder = useAppTabOrder({
    activeTabRef,
    enabledTabsRef,
    uiPrefsLoadedRef,
    uiTouchedRef,
    enabledDynamicIds,
    activeDynamicTabId,
    setActiveTab,
    setEnabledTabs,
    setEnabledDynamicIds,
    setActiveDynamicTabId,
    resetTabFilterView,
    persistUserChannelRecord,
  });

  const handleSelectTab = useCallback(
    (tab: MainTabId) => {
      const prevTab = activeTabRef.current;
      if (prevTab !== tab) {
        filters.saveTabFilterAndScroll(prevTab, scrollContainerRef.current?.scrollTop ?? 0);
      }
      setCalendarOpen(false);
      setSearchState(null);
      const savedScroll = filters.restoreTabFilter(tab);
      useAppStore.getState().markKeepAliveTabVisited(tab);
      setActiveDynamicTabId(null);
      uiTouchedRef.current.activeTab = true;
      activeTabRef.current = tab;
      setActiveTab(tab);
      if (scrollContainerRef.current) {
        scrollContainerRef.current.scrollTop = savedScroll;
      }
      void saveUiPrefs(
        uiPrefsLoadedRef.current || uiTouchedRef.current.enabledTabs
          ? { enabledTabs: enabledTabsRef.current, activeTab: tab }
          : { activeTab: tab }
      );
    },
    [
      activeTabRef,
      scrollContainerRef,
      filters,
      setCalendarOpen,
      setSearchState,
      setActiveDynamicTabId,
      uiTouchedRef,
      setActiveTab,
      uiPrefsLoadedRef,
      enabledTabsRef,
    ]
  );

  const handleSelectDynamicTab = useCallback(
    (dynId: string) => {
      filters.saveTabFilterAndScroll(activeTabRef.current, scrollContainerRef.current?.scrollTop ?? 0);
      resetTabFilterView();
      setCalendarOpen(false);
      setSearchState(null);
      setActiveDynamicTabId(dynId);
    },
    [activeTabRef, scrollContainerRef, filters, resetTabFilterView, setCalendarOpen, setSearchState, setActiveDynamicTabId]
  );

  const handleOpenGameMall = useCallback(() => {
    if (gameTabs.length > 0) {
      const prevTab = activeTabRef.current;
      if (prevTab !== 'game-mall') {
        filters.saveTabFilterAndScroll(prevTab, scrollContainerRef.current?.scrollTop ?? 0);
      }
      resetTabFilterView();
      setActiveDynamicTabId(null);
      uiTouchedRef.current.activeTab = true;
      activeTabRef.current = 'game-mall';
      setActiveTab('game-mall');
      if (scrollContainerRef.current) {
        scrollContainerRef.current.scrollTop = 0;
      }
      void saveUiPrefs(
        uiPrefsLoadedRef.current || uiTouchedRef.current.enabledTabs
          ? { enabledTabs: enabledTabsRef.current, activeTab: 'game-mall' }
          : { activeTab: 'game-mall' }
      );
      return;
    }
    setExternalDrawerIntent((prev) => ({
      drawer: 'catalog',
      seq: (prev?.seq ?? 0) + 1,
    }));
  }, [
    gameTabs.length,
    filters,
    scrollContainerRef,
    resetTabFilterView,
    setActiveDynamicTabId,
    uiTouchedRef,
    activeTabRef,
    setActiveTab,
    uiPrefsLoadedRef,
    enabledTabsRef,
    setExternalDrawerIntent,
  ]);

  const handleSelectSubTab = useCallback(
    (sub: string) => {
      const targetTab = activeTabRef.current;
      uiTouchedRef.current.subTabs.add(targetTab);
      setSubTabs((prev) => {
        const next = { ...prev, [targetTab]: sub };
        void saveUiPrefs(
          uiPrefsLoadedRef.current ? { activeSubTabs: next } : { activeSubTabs: { [targetTab]: sub } }
        );
        return next;
      });
      resetFilterValues();
    },
    [activeTabRef, uiTouchedRef, uiPrefsLoadedRef, setSubTabs, resetFilterValues]
  );

  const handleJumpToRawPool = useCallback(
    (rawQuery: string) => {
      const cleanQ = clampRawPoolQuery(rawQuery);
      const currentEnabled = enabledTabsRef.current;
      const nextEnabledTabs: MainTabId[] = currentEnabled.includes('deals')
        ? currentEnabled
        : [...currentEnabled, 'deals'];
      if (!currentEnabled.includes('deals')) {
        uiTouchedRef.current.enabledTabs = true;
        enabledTabsRef.current = nextEnabledTabs;
        setEnabledTabs(nextEnabledTabs);
      }
      const prevTab = activeTabRef.current;
      if (prevTab !== 'deals') {
        filters.saveTabFilterAndScroll(prevTab, scrollContainerRef.current?.scrollTop ?? 0);
      }
      uiTouchedRef.current.activeTab = true;
      uiTouchedRef.current.subTabs.add('deals');
      activeTabRef.current = 'deals';
      const nextSubTabs = { ...refreshCtxRef.current.subTabs, deals: 'raw' };
      setCalendarOpen(false);
      setSearchState(null);
      setActiveTab('deals');
      setSubTabs(nextSubTabs);
      void saveUiPrefs(
        uiPrefsLoadedRef.current || uiTouchedRef.current.enabledTabs
          ? {
              activeTab: 'deals',
              enabledTabs: nextEnabledTabs,
              activeSubTabs: { deals: 'raw' },
            }
          : {
              activeTab: 'deals',
              activeSubTabs: { deals: 'raw' },
            }
      );
      setRawPoolChannel('');
      setRawPoolStage('');
      setRawPoolHours(0);
      setRawPoolPage(1);
      setRawPoolCursor('');
      setRawPoolCursorStack({});
      setQuickFilter(cleanQ);
      setDebouncedRawQuery(cleanQ);
      if (scrollContainerRef.current) {
        scrollContainerRef.current.scrollTop = 0;
      }
    },
    [
      enabledTabsRef,
      activeTabRef,
      uiTouchedRef,
      uiPrefsLoadedRef,
      refreshCtxRef,
      scrollContainerRef,
      filters,
      setEnabledTabs,
      setCalendarOpen,
      setSearchState,
      setActiveTab,
      setSubTabs,
      setRawPoolChannel,
      setRawPoolStage,
      setRawPoolHours,
      setRawPoolPage,
      setRawPoolCursor,
      setRawPoolCursorStack,
      setQuickFilter,
      setDebouncedRawQuery,
    ]
  );

  const openSubscriptionsChannel = useCallback(
    (day?: string) => {
      const currentEnabled = enabledTabsRef.current;
      const nextEnabledTabs: MainTabId[] = currentEnabled.includes('subscriptions')
        ? currentEnabled
        : [...currentEnabled, 'subscriptions'];
      if (!currentEnabled.includes('subscriptions')) {
        uiTouchedRef.current.enabledTabs = true;
        enabledTabsRef.current = nextEnabledTabs;
        setEnabledTabs(nextEnabledTabs);
      }
      const prevTab = activeTabRef.current;
      if (prevTab !== 'subscriptions') {
        filters.saveTabFilterAndScroll(prevTab, scrollContainerRef.current?.scrollTop ?? 0);
      }
      uiTouchedRef.current.activeTab = true;
      activeTabRef.current = 'subscriptions';
      setActiveDynamicTabId(null);
      setCalendarOpen(false);
      setSearchState(null);
      setSubscriptionDayFilter(day ?? null);
      setActiveTab('subscriptions');
      void saveUiPrefs(
        uiPrefsLoadedRef.current || uiTouchedRef.current.enabledTabs
          ? { activeTab: 'subscriptions', enabledTabs: nextEnabledTabs }
          : { activeTab: 'subscriptions' }
      );
      if (scrollContainerRef.current) {
        scrollContainerRef.current.scrollTop = 0;
      }
    },
    [
      enabledTabsRef,
      activeTabRef,
      uiTouchedRef,
      uiPrefsLoadedRef,
      scrollContainerRef,
      filters,
      setEnabledTabs,
      setActiveDynamicTabId,
      setCalendarOpen,
      setSearchState,
      setSubscriptionDayFilter,
      setActiveTab,
    ]
  );

  const handleToggleTabsCollapsed = useCallback(() => {
    uiTouchedRef.current.tabsCollapsed = true;
    setTabsCollapsed((prev) => {
      const next = !prev;
      void saveUiPrefs({ tabsCollapsed: next });
      return next;
    });
  }, [uiTouchedRef, setTabsCollapsed]);

  return {
    resetTabFilterView,
    handleSelectTab,
    handleSelectDynamicTab,
    handleOpenGameMall,
    handleSelectSubTab,
    handleJumpToRawPool,
    openSubscriptionsChannel,
    handleToggleTabsCollapsed,
    ...tabOrder,
  };
}
