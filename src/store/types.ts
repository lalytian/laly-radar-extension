import type { SetStateAction } from 'react';
import type { BenefitKindFilter } from '../adapters/aiGuide';
import type { AiHotspotsHours } from '../adapters/aiHotspots';
import type { DealQuickMode } from '../adapters/deals';
import type { GoNavSort } from '../adapters/goNav';
import type {
  RawPoolChannel,
  RawPoolDisplayLang,
  RawPoolHours,
  RawPoolStage,
} from '../adapters/rawPool';
import type { ExternalDrawerIntent, QuickActionModalState } from '../app/types';
import type { TabDropPayload } from '../features/browser-tools/tabDropProtocol';
import type { PageSizeOption } from '../lib/pagination';
import type { StartupDomainMode, TabDomainId } from '../lib/domainNavigation';
import type {
  BlogSortMode,
  DealSortMode,
  LangPref,
  MainTabId,
  SearchState,
  TrendingSortMode,
} from '../types/radar';

export type KeepAliveTabId = 'bookmarks' | 'tab-stash' | 'tab-freezer' | 'notes';

export function resolveSetStateAction<T>(prev: T, updater: SetStateAction<T>): T {
  return typeof updater === 'function' ? (updater as (p: T) => T)(prev) : updater;
}

export interface FilterFieldsState {
  dealCategory: string;
  dealQuickMode: DealQuickMode;
  dealsCluesPage: number;
  dealsCluesPageSize: PageSizeOption;
  rawPoolChannel: RawPoolChannel;
  rawPoolStage: RawPoolStage;
  rawPoolHours: RawPoolHours;
  rawPoolPage: number;
  rawPoolPageSize: PageSizeOption;
  rawPoolCursor: string;
  rawPoolCursorStack: Record<number, string>;
  rawPoolLangOverride: RawPoolDisplayLang | null;
  aiHotspotsHours: AiHotspotsHours;
  aiHotspotsEntity: string;
  aiHotspotsIncludeDead: boolean;
  aiBenefitKind: BenefitKindFilter;
  aiBoard: string;
  aiRecOnly: boolean;
  aiNoCardOnly: boolean;
  aiFreeOnly: boolean;
  cloudKind: string;
  cloudStatus: string;
  vpsCnRenewSame: boolean;
  vpsCnOldUserOk: boolean;
  cloudProvisionType: string;
  cloudGate: string;
  cloudZeroTrap: boolean;
  cloudCnAccess: boolean;
  cloudNoKeepalive: boolean;
  cloudCommercial: boolean;
  navTag: string;
  navFavFolder: string;
  navAddFolderOpen: boolean;
  navAddFolderDraft: string;
  goBoardSlug: string;
  goSubFilter: string;
  goSort: GoNavSort;
  trendingLang: string;
  blogCategory: string;
  blogTag: string;
  resetProduct: string;
  resetStatus: string;
  quickFilter: string;
}

export type FilterFieldKey = keyof FilterFieldsState;
export type TabFilterSnapshot = FilterFieldsState;

export interface NavigationSlice {
  activeTab: MainTabId;
  activeDomain: TabDomainId;
  lastTabByDomain: Partial<Record<TabDomainId, MainTabId>>;
  pinnedToolIds: MainTabId[];
  startupDomainMode: StartupDomainMode;
  enabledTabs: MainTabId[];
  subTabs: Record<MainTabId, string>;
  activeDynamicTabId: string | null;
  tabsCollapsed: boolean;
  langPref: LangPref;
  dealSort: DealSortMode;
  blogSort: BlogSortMode;
  trendingSort: TrendingSortMode;
  setActiveTab: (next: SetStateAction<MainTabId>) => void;
  setActiveDomain: (next: SetStateAction<TabDomainId>) => void;
  setLastTabByDomain: (next: SetStateAction<Partial<Record<TabDomainId, MainTabId>>>) => void;
  setPinnedToolIds: (next: SetStateAction<MainTabId[]>) => void;
  setStartupDomainMode: (next: SetStateAction<StartupDomainMode>) => void;
  setEnabledTabs: (next: SetStateAction<MainTabId[]>) => void;
  setSubTabs: (next: SetStateAction<Record<MainTabId, string>>) => void;
  setActiveDynamicTabId: (next: SetStateAction<string | null>) => void;
  setTabsCollapsed: (next: SetStateAction<boolean>) => void;
  setLangPref: (next: SetStateAction<LangPref>) => void;
  setDealSort: (next: SetStateAction<DealSortMode>) => void;
  setBlogSort: (next: SetStateAction<BlogSortMode>) => void;
  setTrendingSort: (next: SetStateAction<TrendingSortMode>) => void;
}

export interface FiltersSlice extends FilterFieldsState {
  filtersCollapsed: boolean;
  scrollFiltersCollapsed: boolean;
  tabSnapshots: Partial<Record<MainTabId, TabFilterSnapshot>>;
  scrollTopByTab: Partial<Record<MainTabId, number>>;
  setFilterField: <K extends FilterFieldKey>(
    key: K,
    value: SetStateAction<FilterFieldsState[K]>
  ) => void;
  setFiltersCollapsed: (next: SetStateAction<boolean>) => void;
  setScrollFiltersCollapsed: (next: SetStateAction<boolean>) => void;
  saveTabFilterAndScroll: (tab: MainTabId, scrollTop: number) => void;
  restoreTabFilter: (tab: MainTabId) => number;
  clearTabFilterSnapshot: (tab: MainTabId) => void;
  resetActiveFilters: () => void;
}

export interface InteractionSlice {
  activeDragSession: TabDropPayload | null;
  globalToast: string;
  calendarOpen: boolean;
  quickActionModal: QuickActionModalState;
  externalDrawerIntent: ExternalDrawerIntent;
  subscriptionDayFilter: string | null;
  searchState: SearchState;
  setActiveDragSession: (payload: TabDropPayload | null) => void;
  clearActiveDragSession: () => void;
  setGlobalToast: (message: string) => void;
  setCalendarOpen: (next: SetStateAction<boolean>) => void;
  setQuickActionModal: (next: SetStateAction<QuickActionModalState>) => void;
  setExternalDrawerIntent: (next: SetStateAction<ExternalDrawerIntent>) => void;
  setSubscriptionDayFilter: (next: SetStateAction<string | null>) => void;
  setSearchState: (next: SetStateAction<SearchState>) => void;
}

export interface WorkspaceSlice {
  visitedKeepAliveTabs: KeepAliveTabId[];
  prefsLoaded: boolean;
  uiPrefsLoaded: boolean;
  markKeepAliveTabVisited: (tab: MainTabId) => void;
  evictKeepAliveTab: (tab: MainTabId) => void;
  syncVisitedKeepAliveWithEnabled: (enabledTabs: MainTabId[]) => void;
  setPrefsLoaded: (next: SetStateAction<boolean>) => void;
  setUiPrefsLoaded: (next: SetStateAction<boolean>) => void;
}

export type AppStoreState = NavigationSlice &
  FiltersSlice &
  InteractionSlice &
  WorkspaceSlice;
