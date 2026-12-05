import { useShallow } from 'zustand/react/shallow';
import { useAppStore } from '../store/useAppStore';

export function useAppShellState() {
  return useAppStore(
    useShallow((s) => ({
      activeTab: s.activeTab,
      activeDomain: s.activeDomain,
      lastTabByDomain: s.lastTabByDomain,
      pinnedToolIds: s.pinnedToolIds,
      startupDomainMode: s.startupDomainMode,
      enabledTabs: s.enabledTabs,
      subTabs: s.subTabs,
      activeDynamicTabId: s.activeDynamicTabId,
      tabsCollapsed: s.tabsCollapsed,
      langPref: s.langPref,
      dealSort: s.dealSort,
      blogSort: s.blogSort,
      trendingSort: s.trendingSort,
      setActiveTab: s.setActiveTab,
      setActiveDomain: s.setActiveDomain,
      setLastTabByDomain: s.setLastTabByDomain,
      setPinnedToolIds: s.setPinnedToolIds,
      setStartupDomainMode: s.setStartupDomainMode,
      setEnabledTabs: s.setEnabledTabs,
      setSubTabs: s.setSubTabs,
      setActiveDynamicTabId: s.setActiveDynamicTabId,
      setTabsCollapsed: s.setTabsCollapsed,
      setLangPref: s.setLangPref,
      setDealSort: s.setDealSort,
      setBlogSort: s.setBlogSort,
      setTrendingSort: s.setTrendingSort,
      calendarOpen: s.calendarOpen,
      quickActionModal: s.quickActionModal,
      externalDrawerIntent: s.externalDrawerIntent,
      subscriptionDayFilter: s.subscriptionDayFilter,
      searchState: s.searchState,
      setCalendarOpen: s.setCalendarOpen,
      setQuickActionModal: s.setQuickActionModal,
      setExternalDrawerIntent: s.setExternalDrawerIntent,
      setSubscriptionDayFilter: s.setSubscriptionDayFilter,
      setSearchState: s.setSearchState,
      prefsLoaded: s.prefsLoaded,
      uiPrefsLoaded: s.uiPrefsLoaded,
      setPrefsLoaded: s.setPrefsLoaded,
      setUiPrefsLoaded: s.setUiPrefsLoaded,
    }))
  );
}
