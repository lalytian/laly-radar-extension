import { useCallback } from 'react';
import type React from 'react';
import { stopWoodenFishAutoInStorage } from '../features/mini-games/woodenFishEngine';
import { saveUiPrefs } from '../lib/cache';
import {
  isDynamicChannelId,
  saveEnabledDynamicChannelIds,
} from '../lib/channelMarket';
import {
  isValidMainTabId,
  moveTabToFirst,
  reorderTabOrder,
  resetDefaultTabs,
  resolveActiveTab,
  selectAllTabs,
  toggleTabEnabled,
} from '../lib/tabRegistry';
import { applyEnabledTabsRemovalToStore } from '../store/storageBridge';
import type { MainTabId } from '../types/radar';
import type { UiTouchedFlags } from './types';

export interface UseAppTabOrderOptions {
  activeTabRef: React.MutableRefObject<MainTabId>;
  enabledTabsRef: React.MutableRefObject<MainTabId[]>;
  uiPrefsLoadedRef: React.MutableRefObject<boolean>;
  uiTouchedRef: React.MutableRefObject<UiTouchedFlags>;
  enabledDynamicIds: string[];
  activeDynamicTabId: string | null;
  setActiveTab: React.Dispatch<React.SetStateAction<MainTabId>>;
  setEnabledTabs: React.Dispatch<React.SetStateAction<MainTabId[]>>;
  setEnabledDynamicIds: React.Dispatch<React.SetStateAction<string[]>>;
  setActiveDynamicTabId: React.Dispatch<React.SetStateAction<string | null>>;
  resetTabFilterView: () => void;
  persistUserChannelRecord: (
    nextBuiltins: MainTabId[],
    nextDynamics: string[],
    hasCustomized?: boolean
  ) => void;
}

export function useAppTabOrder({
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
}: UseAppTabOrderOptions) {
  const handleToggleDynamicChannel = useCallback(
    async (dynId: string) => {
      if (!isDynamicChannelId(dynId)) return;
      const exists = enabledDynamicIds.includes(dynId);
      const next = exists
        ? enabledDynamicIds.filter((id) => id !== dynId)
        : [...enabledDynamicIds, dynId];
      await saveEnabledDynamicChannelIds(next);
      setEnabledDynamicIds(next);
      persistUserChannelRecord(enabledTabsRef.current, next, true);
      if (exists && activeDynamicTabId === dynId) {
        setActiveDynamicTabId(null);
      }
    },
    [
      enabledDynamicIds,
      activeDynamicTabId,
      enabledTabsRef,
      setEnabledDynamicIds,
      setActiveDynamicTabId,
      persistUserChannelRecord,
    ]
  );

  const handleApplyChannelBundle = useCallback(
    async (channelIds: string[]) => {
      const builtins = channelIds.filter((id): id is MainTabId => isValidMainTabId(id));
      const dynamics = channelIds.filter((id) => isDynamicChannelId(id));
      let nextBuiltins = enabledTabsRef.current;
      let nextDynamics = enabledDynamicIds;
      if (builtins.length > 0) {
        nextBuiltins = Array.from(new Set([...enabledTabsRef.current, ...builtins]));
        uiTouchedRef.current.enabledTabs = true;
        enabledTabsRef.current = nextBuiltins;
        setEnabledTabs(nextBuiltins);
        void saveUiPrefs({ enabledTabs: nextBuiltins, activeTab: activeTabRef.current });
      }
      if (dynamics.length > 0) {
        nextDynamics = Array.from(new Set([...enabledDynamicIds, ...dynamics]));
        await saveEnabledDynamicChannelIds(nextDynamics);
        setEnabledDynamicIds(nextDynamics);
      }
      persistUserChannelRecord(nextBuiltins, nextDynamics, true);
    },
    [
      enabledDynamicIds,
      enabledTabsRef,
      activeTabRef,
      uiTouchedRef,
      setEnabledTabs,
      setEnabledDynamicIds,
      persistUserChannelRecord,
    ]
  );

  const handleToggleEnabledTab = useCallback(
    (tabId: MainTabId) => {
      if (!uiPrefsLoadedRef.current) return;
      const currentEnabled = enabledTabsRef.current;
      const currentActive = activeTabRef.current;
      const res = toggleTabEnabled(currentEnabled, tabId, currentActive);
      if (!res.changed) return;
      uiTouchedRef.current.enabledTabs = true;
      enabledTabsRef.current = res.enabledTabs;
      activeTabRef.current = res.activeTab;
      setEnabledTabs(res.enabledTabs);
      applyEnabledTabsRemovalToStore(currentEnabled, res.enabledTabs);
      if (currentEnabled.includes('wooden-fish') && !res.enabledTabs.includes('wooden-fish')) {
        void stopWoodenFishAutoInStorage().catch(() => undefined);
      }
      if (res.activeTab !== currentActive) {
        uiTouchedRef.current.activeTab = true;
        resetTabFilterView();
        setActiveTab(res.activeTab);
      }
      void saveUiPrefs({
        enabledTabs: res.enabledTabs,
        activeTab: res.activeTab,
      });
      persistUserChannelRecord(res.enabledTabs, enabledDynamicIds, true);
    },
    [
      uiPrefsLoadedRef,
      enabledTabsRef,
      activeTabRef,
      uiTouchedRef,
      setEnabledTabs,
      setActiveTab,
      resetTabFilterView,
      enabledDynamicIds,
      persistUserChannelRecord,
    ]
  );

  const commitEnabledTabsOrder = useCallback(
    (computeNext: (prev: MainTabId[]) => MainTabId[]) => {
      if (!uiPrefsLoadedRef.current) return;
      const prev = enabledTabsRef.current;
      const next = computeNext(prev);
      if (next === prev) return;
      uiTouchedRef.current.enabledTabs = true;
      enabledTabsRef.current = next;
      setEnabledTabs(next);
      void saveUiPrefs({
        enabledTabs: next,
        activeTab: activeTabRef.current,
      });
      persistUserChannelRecord(next, enabledDynamicIds, true);
    },
    [
      uiPrefsLoadedRef,
      enabledTabsRef,
      activeTabRef,
      uiTouchedRef,
      setEnabledTabs,
      enabledDynamicIds,
      persistUserChannelRecord,
    ]
  );

  const handleMoveSubsetTab = useCallback(
    (subset: MainTabId[], tabId: MainTabId, direction: 'up' | 'down') => {
      const idx = subset.indexOf(tabId);
      if (idx === -1) return;
      const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
      if (swapIdx < 0 || swapIdx >= subset.length) return;
      const targetId = subset[swapIdx];
      commitEnabledTabsOrder((prev) => reorderTabOrder(prev, tabId, targetId));
    },
    [commitEnabledTabsOrder]
  );

  const handleReorderEnabledTab = useCallback(
    (fromTabId: MainTabId, toTabId: MainTabId) => {
      if (fromTabId === 'game-mall' || toTabId === 'game-mall') return;
      commitEnabledTabsOrder((prev) => reorderTabOrder(prev, fromTabId, toTabId));
    },
    [commitEnabledTabsOrder]
  );

  const handlePinEnabledTabTop = useCallback(
    (tabId: MainTabId) => {
      if (tabId === 'game-mall') return;
      commitEnabledTabsOrder((prev) => moveTabToFirst(prev, tabId));
    },
    [commitEnabledTabsOrder]
  );

  const handleResetDefaultTabs = useCallback(() => {
    if (!uiPrefsLoadedRef.current) return;
    const currentEnabled = enabledTabsRef.current;
    const currentActive = activeTabRef.current;
    const nextTabs = resetDefaultTabs();
    const nextActive = resolveActiveTab(currentActive, nextTabs);
    uiTouchedRef.current.enabledTabs = true;
    enabledTabsRef.current = nextTabs;
    activeTabRef.current = nextActive;
    setEnabledTabs(nextTabs);
    applyEnabledTabsRemovalToStore(currentEnabled, nextTabs);
    if (nextActive !== currentActive) {
      uiTouchedRef.current.activeTab = true;
      resetTabFilterView();
      setActiveTab(nextActive);
    }
    void saveUiPrefs({
      enabledTabs: nextTabs,
      activeTab: nextActive,
    });
    setEnabledDynamicIds([]);
    void saveEnabledDynamicChannelIds([]);
    persistUserChannelRecord(nextTabs, [], false);
  }, [
    uiPrefsLoadedRef,
    activeTabRef,
    enabledTabsRef,
    uiTouchedRef,
    setEnabledTabs,
    setActiveTab,
    setEnabledDynamicIds,
    resetTabFilterView,
    persistUserChannelRecord,
  ]);

  const handleSelectAllTabs = useCallback(() => {
    if (!uiPrefsLoadedRef.current) return;
    const nextTabs = selectAllTabs();
    uiTouchedRef.current.enabledTabs = true;
    enabledTabsRef.current = nextTabs;
    setEnabledTabs(nextTabs);
    void saveUiPrefs({
      enabledTabs: nextTabs,
      activeTab: activeTabRef.current,
    });
    persistUserChannelRecord(nextTabs, enabledDynamicIds, true);
  }, [
    uiPrefsLoadedRef,
    enabledTabsRef,
    activeTabRef,
    uiTouchedRef,
    setEnabledTabs,
    enabledDynamicIds,
    persistUserChannelRecord,
  ]);

  return {
    handleToggleDynamicChannel,
    handleApplyChannelBundle,
    handleToggleEnabledTab,
    handleMoveSubsetTab,
    handleReorderEnabledTab,
    handlePinEnabledTabTop,
    handleResetDefaultTabs,
    handleSelectAllTabs,
  };
}
