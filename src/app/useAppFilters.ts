import { useCallback, useEffect, useMemo, useRef } from 'react';
import type React from 'react';
import { useShallow } from 'zustand/react/shallow';
import { saveUiPrefs } from '../lib/cache';
import { isLocalWorkspaceTab } from '../lib/tabRegistry';
import { useAppStore } from '../store/useAppStore';
import type { Lang, MainTabId, SearchState } from '../types/radar';
import type { UiTouchedFlags } from './types';

export interface UseAppFiltersOptions {
  lang: Lang;
  activeTab: MainTabId;
  calendarOpen: boolean;
  activeDynamicTabId: string | null;
  searchState: SearchState;
  scrollContainerRef: React.RefObject<HTMLDivElement | null>;
  uiTouchedRef: React.MutableRefObject<UiTouchedFlags>;
}

export function useAppFilters({
  lang,
  activeTab,
  calendarOpen,
  activeDynamicTabId,
  searchState,
  scrollContainerRef,
  uiTouchedRef,
}: UseAppFiltersOptions) {
  const slice = useAppStore(
    useShallow((s) => ({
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
      filtersCollapsed: s.filtersCollapsed,
      scrollFiltersCollapsed: s.scrollFiltersCollapsed,
      setFilterField: s.setFilterField,
      setFiltersCollapsed: s.setFiltersCollapsed,
      setScrollFiltersCollapsed: s.setScrollFiltersCollapsed,
      saveTabFilterAndScroll: s.saveTabFilterAndScroll,
      restoreTabFilter: s.restoreTabFilter,
      clearTabFilterSnapshot: s.clearTabFilterSnapshot,
      resetActiveFilters: s.resetActiveFilters,
    }))
  );

  const { setFilterField, setFiltersCollapsed, setScrollFiltersCollapsed, resetActiveFilters } = slice;
  const rawPoolDisplayLang = slice.rawPoolLangOverride ?? lang;

  const lastScrollTopRef = useRef<number>(0);
  const lastAutoToggleAtRef = useRef<number>(0);
  const manualExpandWhileScrolledRef = useRef<boolean>(false);

  const setters = useMemo(
    () => ({
      setDealCategory: (v: Parameters<typeof setFilterField<'dealCategory'>>[1]) => setFilterField('dealCategory', v),
      setDealQuickMode: (v: Parameters<typeof setFilterField<'dealQuickMode'>>[1]) => setFilterField('dealQuickMode', v),
      setDealsCluesPage: (v: Parameters<typeof setFilterField<'dealsCluesPage'>>[1]) => setFilterField('dealsCluesPage', v),
      setDealsCluesPageSize: (v: Parameters<typeof setFilterField<'dealsCluesPageSize'>>[1]) => setFilterField('dealsCluesPageSize', v),
      setRawPoolChannel: (v: Parameters<typeof setFilterField<'rawPoolChannel'>>[1]) => setFilterField('rawPoolChannel', v),
      setRawPoolStage: (v: Parameters<typeof setFilterField<'rawPoolStage'>>[1]) => setFilterField('rawPoolStage', v),
      setRawPoolHours: (v: Parameters<typeof setFilterField<'rawPoolHours'>>[1]) => setFilterField('rawPoolHours', v),
      setRawPoolPage: (v: Parameters<typeof setFilterField<'rawPoolPage'>>[1]) => setFilterField('rawPoolPage', v),
      setRawPoolPageSize: (v: Parameters<typeof setFilterField<'rawPoolPageSize'>>[1]) => setFilterField('rawPoolPageSize', v),
      setRawPoolCursor: (v: Parameters<typeof setFilterField<'rawPoolCursor'>>[1]) => setFilterField('rawPoolCursor', v),
      setRawPoolCursorStack: (v: Parameters<typeof setFilterField<'rawPoolCursorStack'>>[1]) => setFilterField('rawPoolCursorStack', v),
      setRawPoolLangOverride: (v: Parameters<typeof setFilterField<'rawPoolLangOverride'>>[1]) => setFilterField('rawPoolLangOverride', v),
      setAiHotspotsHours: (v: Parameters<typeof setFilterField<'aiHotspotsHours'>>[1]) => setFilterField('aiHotspotsHours', v),
      setAiHotspotsEntity: (v: Parameters<typeof setFilterField<'aiHotspotsEntity'>>[1]) => setFilterField('aiHotspotsEntity', v),
      setAiHotspotsIncludeDead: (v: Parameters<typeof setFilterField<'aiHotspotsIncludeDead'>>[1]) => setFilterField('aiHotspotsIncludeDead', v),
      setAiBenefitKind: (v: Parameters<typeof setFilterField<'aiBenefitKind'>>[1]) => setFilterField('aiBenefitKind', v),
      setAiBoard: (v: Parameters<typeof setFilterField<'aiBoard'>>[1]) => setFilterField('aiBoard', v),
      setAiRecOnly: (v: Parameters<typeof setFilterField<'aiRecOnly'>>[1]) => setFilterField('aiRecOnly', v),
      setAiNoCardOnly: (v: Parameters<typeof setFilterField<'aiNoCardOnly'>>[1]) => setFilterField('aiNoCardOnly', v),
      setAiFreeOnly: (v: Parameters<typeof setFilterField<'aiFreeOnly'>>[1]) => setFilterField('aiFreeOnly', v),
      setCloudKind: (v: Parameters<typeof setFilterField<'cloudKind'>>[1]) => setFilterField('cloudKind', v),
      setCloudStatus: (v: Parameters<typeof setFilterField<'cloudStatus'>>[1]) => setFilterField('cloudStatus', v),
      setVpsCnRenewSame: (v: Parameters<typeof setFilterField<'vpsCnRenewSame'>>[1]) => setFilterField('vpsCnRenewSame', v),
      setVpsCnOldUserOk: (v: Parameters<typeof setFilterField<'vpsCnOldUserOk'>>[1]) => setFilterField('vpsCnOldUserOk', v),
      setCloudProvisionType: (v: Parameters<typeof setFilterField<'cloudProvisionType'>>[1]) => setFilterField('cloudProvisionType', v),
      setCloudGate: (v: Parameters<typeof setFilterField<'cloudGate'>>[1]) => setFilterField('cloudGate', v),
      setCloudZeroTrap: (v: Parameters<typeof setFilterField<'cloudZeroTrap'>>[1]) => setFilterField('cloudZeroTrap', v),
      setCloudCnAccess: (v: Parameters<typeof setFilterField<'cloudCnAccess'>>[1]) => setFilterField('cloudCnAccess', v),
      setCloudNoKeepalive: (v: Parameters<typeof setFilterField<'cloudNoKeepalive'>>[1]) => setFilterField('cloudNoKeepalive', v),
      setCloudCommercial: (v: Parameters<typeof setFilterField<'cloudCommercial'>>[1]) => setFilterField('cloudCommercial', v),
      setNavTag: (v: Parameters<typeof setFilterField<'navTag'>>[1]) => setFilterField('navTag', v),
      setNavFavFolder: (v: Parameters<typeof setFilterField<'navFavFolder'>>[1]) => setFilterField('navFavFolder', v),
      setNavAddFolderOpen: (v: Parameters<typeof setFilterField<'navAddFolderOpen'>>[1]) => setFilterField('navAddFolderOpen', v),
      setNavAddFolderDraft: (v: Parameters<typeof setFilterField<'navAddFolderDraft'>>[1]) => setFilterField('navAddFolderDraft', v),
      setGoBoardSlug: (v: Parameters<typeof setFilterField<'goBoardSlug'>>[1]) => setFilterField('goBoardSlug', v),
      setGoSubFilter: (v: Parameters<typeof setFilterField<'goSubFilter'>>[1]) => setFilterField('goSubFilter', v),
      setGoSort: (v: Parameters<typeof setFilterField<'goSort'>>[1]) => setFilterField('goSort', v),
      setTrendingLang: (v: Parameters<typeof setFilterField<'trendingLang'>>[1]) => setFilterField('trendingLang', v),
      setBlogCategory: (v: Parameters<typeof setFilterField<'blogCategory'>>[1]) => setFilterField('blogCategory', v),
      setBlogTag: (v: Parameters<typeof setFilterField<'blogTag'>>[1]) => setFilterField('blogTag', v),
      setResetProduct: (v: Parameters<typeof setFilterField<'resetProduct'>>[1]) => setFilterField('resetProduct', v),
      setResetStatus: (v: Parameters<typeof setFilterField<'resetStatus'>>[1]) => setFilterField('resetStatus', v),
      setQuickFilter: (v: Parameters<typeof setFilterField<'quickFilter'>>[1]) => setFilterField('quickFilter', v),
    }),
    [setFilterField]
  );

  const resetFilterValues = useCallback(() => {
    resetActiveFilters();
    manualExpandWhileScrolledRef.current = false;
    lastScrollTopRef.current = 0;
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }
  }, [resetActiveFilters, scrollContainerRef]);

  const handleToggleFiltersCollapsed = useCallback(() => {
    if (slice.scrollFiltersCollapsed && !slice.filtersCollapsed) {
      manualExpandWhileScrolledRef.current = true;
      lastAutoToggleAtRef.current = Date.now();
      setScrollFiltersCollapsed(false);
      return;
    }
    setScrollFiltersCollapsed(false);
    manualExpandWhileScrolledRef.current = false;
    uiTouchedRef.current.filtersCollapsed = true;
    setFiltersCollapsed((prev) => {
      const next = !prev;
      void saveUiPrefs({ filtersCollapsed: next });
      return next;
    });
  }, [
    slice.scrollFiltersCollapsed,
    slice.filtersCollapsed,
    setScrollFiltersCollapsed,
    setFiltersCollapsed,
    uiTouchedRef,
  ]);

  const scrollCollapseActive =
    !searchState &&
    !calendarOpen &&
    !activeDynamicTabId &&
    activeTab !== 'relays' &&
    activeTab !== 'ai-news' &&
    activeTab !== 'subscriptions' &&
    !isLocalWorkspaceTab(activeTab);

  useEffect(() => {
    if (!scrollCollapseActive) {
      setScrollFiltersCollapsed(false);
      manualExpandWhileScrolledRef.current = false;
      lastScrollTopRef.current = 0;
      return;
    }
    const el = scrollContainerRef.current;
    if (!el) return;

    const handleScroll = () => {
      const now = Date.now();
      const st = el.scrollTop;
      const delta = st - lastScrollTopRef.current;
      lastScrollTopRef.current = st;

      if (now - lastAutoToggleAtRef.current < 380) return;
      if (slice.filtersCollapsed) return;
      if (st <= 16) {
        manualExpandWhileScrolledRef.current = false;
        setScrollFiltersCollapsed((was) => {
          if (!was) return was;
          lastAutoToggleAtRef.current = now;
          return false;
        });
        return;
      }
      if (delta > 10 && st > 64 && (el.scrollHeight - el.clientHeight > 110 || st > 80)) {
        if (manualExpandWhileScrolledRef.current) {
          if (delta > 48) manualExpandWhileScrolledRef.current = false;
          else return;
        }
        setScrollFiltersCollapsed((was) => {
          if (was) return was;
          lastAutoToggleAtRef.current = now;
          return true;
        });
      }
    };

    el.addEventListener('scroll', handleScroll, { passive: true });
    return () => el.removeEventListener('scroll', handleScroll);
  }, [scrollCollapseActive, slice.filtersCollapsed, setScrollFiltersCollapsed, scrollContainerRef]);

  return {
    ...slice,
    ...setters,
    rawPoolDisplayLang,
    resetFilterValues,
    handleToggleFiltersCollapsed,
  };
}

export type AppFiltersController = ReturnType<typeof useAppFilters>;
