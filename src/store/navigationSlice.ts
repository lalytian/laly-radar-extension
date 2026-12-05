import type { StateCreator } from 'zustand';
import {
  DEFAULT_PINNED_TOOL_IDS,
  getTabDomain,
  type StartupDomainMode,
  type TabDomainId,
} from '../lib/domainNavigation';
import { DEFAULT_ENABLED_TABS, getTabDefaultSubTabs } from '../lib/tabRegistry';
import type { MainTabId } from '../types/radar';
import { resolveSetStateAction, type AppStoreState, type NavigationSlice } from './types';

export function getInitialNavigationState(): Omit<
  NavigationSlice,
  | 'setActiveTab'
  | 'setActiveDomain'
  | 'setLastTabByDomain'
  | 'setPinnedToolIds'
  | 'setStartupDomainMode'
  | 'setEnabledTabs'
  | 'setSubTabs'
  | 'setActiveDynamicTabId'
  | 'setTabsCollapsed'
  | 'setLangPref'
  | 'setDealSort'
  | 'setBlogSort'
  | 'setTrendingSort'
> {
  return {
    activeTab: 'bookmarks' as MainTabId,
    activeDomain: 'tools' as TabDomainId,
    lastTabByDomain: { tools: 'bookmarks', radar: 'deals' },
    pinnedToolIds: [...DEFAULT_PINNED_TOOL_IDS],
    startupDomainMode: 'remember' as StartupDomainMode,
    enabledTabs: [...DEFAULT_ENABLED_TABS],
    subTabs: getTabDefaultSubTabs(),
    activeDynamicTabId: null,
    tabsCollapsed: false,
    langPref: 'auto',
    dealSort: 'newest',
    blogSort: 'newest',
    trendingSort: 'delta24h',
  };
}

export const createNavigationSlice: StateCreator<
  AppStoreState,
  [],
  [],
  NavigationSlice
> = (set) => ({
  ...getInitialNavigationState(),
  setActiveTab: (next) =>
    set((s) => {
      const nextTab = resolveSetStateAction(s.activeTab, next);
      const nextDomain = getTabDomain(nextTab);
      return {
        activeTab: nextTab,
        activeDomain: nextDomain,
        lastTabByDomain: { ...s.lastTabByDomain, [nextDomain]: nextTab },
      };
    }),
  setActiveDomain: (next) =>
    set((s) => ({ activeDomain: resolveSetStateAction(s.activeDomain, next) })),
  setLastTabByDomain: (next) =>
    set((s) => ({ lastTabByDomain: resolveSetStateAction(s.lastTabByDomain, next) })),
  setPinnedToolIds: (next) =>
    set((s) => ({ pinnedToolIds: resolveSetStateAction(s.pinnedToolIds, next) })),
  setStartupDomainMode: (next) =>
    set((s) => ({ startupDomainMode: resolveSetStateAction(s.startupDomainMode, next) })),
  setEnabledTabs: (next) =>
    set((s) => ({ enabledTabs: resolveSetStateAction(s.enabledTabs, next) })),
  setSubTabs: (next) =>
    set((s) => ({ subTabs: resolveSetStateAction(s.subTabs, next) })),
  setActiveDynamicTabId: (next) =>
    set((s) => ({ activeDynamicTabId: resolveSetStateAction(s.activeDynamicTabId, next) })),
  setTabsCollapsed: (next) =>
    set((s) => ({ tabsCollapsed: resolveSetStateAction(s.tabsCollapsed, next) })),
  setLangPref: (next) =>
    set((s) => ({ langPref: resolveSetStateAction(s.langPref, next) })),
  setDealSort: (next) =>
    set((s) => ({ dealSort: resolveSetStateAction(s.dealSort, next) })),
  setBlogSort: (next) =>
    set((s) => ({ blogSort: resolveSetStateAction(s.blogSort, next) })),
  setTrendingSort: (next) =>
    set((s) => ({ trendingSort: resolveSetStateAction(s.trendingSort, next) })),
});
