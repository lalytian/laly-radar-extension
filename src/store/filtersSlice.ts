import type { StateCreator } from 'zustand';
import { DEALS_PAGE_SIZE } from '../adapters/deals';
import { RAW_POOL_PAGE_SIZE } from '../adapters/rawPool';
import type { MainTabId } from '../types/radar';
import {
  resolveSetStateAction,
  type AppStoreState,
  type FilterFieldsState,
  type FiltersSlice,
} from './types';

export function createInitialFilterFields(): FilterFieldsState {
  return {
    dealCategory: 'all',
    dealQuickMode: 'all',
    dealsCluesPage: 1,
    dealsCluesPageSize: DEALS_PAGE_SIZE,
    rawPoolChannel: '',
    rawPoolStage: '',
    rawPoolHours: 0,
    rawPoolPage: 1,
    rawPoolPageSize: RAW_POOL_PAGE_SIZE,
    rawPoolCursor: '',
    rawPoolCursorStack: {},
    rawPoolLangOverride: null,
    aiHotspotsHours: 48,
    aiHotspotsEntity: 'all',
    aiHotspotsIncludeDead: false,
    aiBenefitKind: 'all',
    aiBoard: 'all',
    aiRecOnly: false,
    aiNoCardOnly: false,
    aiFreeOnly: false,
    cloudKind: 'all',
    cloudStatus: 'all',
    vpsCnRenewSame: false,
    vpsCnOldUserOk: false,
    cloudProvisionType: 'all',
    cloudGate: 'all',
    cloudZeroTrap: false,
    cloudCnAccess: false,
    cloudNoKeepalive: false,
    cloudCommercial: false,
    navTag: 'all',
    navFavFolder: 'all',
    navAddFolderOpen: false,
    navAddFolderDraft: '',
    goBoardSlug: 'all',
    goSubFilter: 'all',
    goSort: 'clicks',
    trendingLang: 'all',
    blogCategory: 'all',
    blogTag: 'all',
    resetProduct: 'all',
    resetStatus: 'all',
    quickFilter: '',
  };
}

function pickFilterFields(s: FiltersSlice): FilterFieldsState {
  return {
    dealCategory: s.dealCategory,
    dealQuickMode: s.dealQuickMode,
    dealsCluesPage: s.dealsCluesPage,
    dealsCluesPageSize: s.dealsCluesPageSize,
    rawPoolChannel: s.rawPoolChannel,
    rawPoolStage: s.rawPoolStage,
    rawPoolHours: s.rawPoolHours,
    rawPoolPage: s.rawPoolPage,
    rawPoolPageSize: s.rawPoolPageSize,
    rawPoolCursor: s.rawPoolCursor,
    rawPoolCursorStack: s.rawPoolCursorStack,
    rawPoolLangOverride: s.rawPoolLangOverride,
    aiHotspotsHours: s.aiHotspotsHours,
    aiHotspotsEntity: s.aiHotspotsEntity,
    aiHotspotsIncludeDead: s.aiHotspotsIncludeDead,
    aiBenefitKind: s.aiBenefitKind,
    aiBoard: s.aiBoard,
    aiRecOnly: s.aiRecOnly,
    aiNoCardOnly: s.aiNoCardOnly,
    aiFreeOnly: s.aiFreeOnly,
    cloudKind: s.cloudKind,
    cloudStatus: s.cloudStatus,
    vpsCnRenewSame: s.vpsCnRenewSame,
    vpsCnOldUserOk: s.vpsCnOldUserOk,
    cloudProvisionType: s.cloudProvisionType,
    cloudGate: s.cloudGate,
    cloudZeroTrap: s.cloudZeroTrap,
    cloudCnAccess: s.cloudCnAccess,
    cloudNoKeepalive: s.cloudNoKeepalive,
    cloudCommercial: s.cloudCommercial,
    navTag: s.navTag,
    navFavFolder: s.navFavFolder,
    navAddFolderOpen: s.navAddFolderOpen,
    navAddFolderDraft: s.navAddFolderDraft,
    goBoardSlug: s.goBoardSlug,
    goSubFilter: s.goSubFilter,
    goSort: s.goSort,
    trendingLang: s.trendingLang,
    blogCategory: s.blogCategory,
    blogTag: s.blogTag,
    resetProduct: s.resetProduct,
    resetStatus: s.resetStatus,
    quickFilter: s.quickFilter,
  };
}

export function getInitialFiltersSliceState() {
  return {
    ...createInitialFilterFields(),
    filtersCollapsed: false,
    scrollFiltersCollapsed: false,
    tabSnapshots: {} as Partial<Record<MainTabId, FilterFieldsState>>,
    scrollTopByTab: {} as Partial<Record<MainTabId, number>>,
  };
}

export const createFiltersSlice: StateCreator<
  AppStoreState,
  [],
  [],
  FiltersSlice
> = (set, get) => ({
  ...getInitialFiltersSliceState(),
  setFilterField: (key, value) =>
    set((s) => ({
      [key]: resolveSetStateAction(s[key], value),
    }) as Partial<AppStoreState>),
  setFiltersCollapsed: (next) =>
    set((s) => ({ filtersCollapsed: resolveSetStateAction(s.filtersCollapsed, next) })),
  setScrollFiltersCollapsed: (next) =>
    set((s) => ({
      scrollFiltersCollapsed: resolveSetStateAction(s.scrollFiltersCollapsed, next),
    })),
  saveTabFilterAndScroll: (tab, scrollTop) =>
    set((s) => ({
      tabSnapshots: {
        ...s.tabSnapshots,
        [tab]: pickFilterFields(s),
      },
      scrollTopByTab: {
        ...s.scrollTopByTab,
        [tab]: Math.max(0, Math.round(scrollTop)),
      },
    })),
  restoreTabFilter: (tab) => {
    const state = get();
    const saved = state.tabSnapshots[tab];
    const scrollTop = state.scrollTopByTab[tab] ?? 0;
    set({
      ...(saved ?? createInitialFilterFields()),
      scrollFiltersCollapsed: false,
    });
    return scrollTop;
  },
  clearTabFilterSnapshot: (tab) =>
    set((s) => {
      if (!(tab in s.tabSnapshots) && !(tab in s.scrollTopByTab)) return s;
      const nextSnapshots = { ...s.tabSnapshots };
      const nextScrolls = { ...s.scrollTopByTab };
      delete nextSnapshots[tab];
      delete nextScrolls[tab];
      return {
        tabSnapshots: nextSnapshots,
        scrollTopByTab: nextScrolls,
      };
    }),
  resetActiveFilters: () =>
    set({
      ...createInitialFilterFields(),
      scrollFiltersCollapsed: false,
    }),
});
