import { normalizeEnabledTabs, resolveActiveTab } from '../lib/tabRegistry';
import type { MainTabId } from '../types/radar';
import { useAppStore } from './useAppStore';

/**
 * Single coordinated bridge synchronizing external chrome.storage.local UI preference updates
 * into the Zustand runtime store (strictly one-way from storage -> store; writes stay in cache.ts).
 */
export function applyEnabledTabsRemovalToStore(
  prevTabs: MainTabId[],
  nextTabs: MainTabId[]
): void {
  const store = useAppStore.getState();
  store.syncVisitedKeepAliveWithEnabled(nextTabs);
  const nextSet = new Set<MainTabId>(nextTabs);
  for (const prevTab of prevTabs) {
    if (!nextSet.has(prevTab)) {
      store.clearTabFilterSnapshot(prevTab);
    }
  }
}

export function syncUiPrefsEnabledTabsChangeFromStorage(
  rawEnabledTabs: unknown,
  currentEnabledTabs: MainTabId[],
  currentActiveTab: MainTabId
): { changed: boolean; nextEnabledTabs: MainTabId[]; nextActiveTab: MainTabId } {
  if (!Array.isArray(rawEnabledTabs)) {
    return {
      changed: false,
      nextEnabledTabs: currentEnabledTabs,
      nextActiveTab: currentActiveTab,
    };
  }
  const nextEnabledTabs = normalizeEnabledTabs(rawEnabledTabs);
  const changed =
    nextEnabledTabs.length !== currentEnabledTabs.length ||
    nextEnabledTabs.some((id, idx) => id !== currentEnabledTabs[idx]);
  if (!changed) {
    return {
      changed: false,
      nextEnabledTabs: currentEnabledTabs,
      nextActiveTab: currentActiveTab,
    };
  }
  const nextActiveTab = resolveActiveTab(currentActiveTab, nextEnabledTabs);
  const store = useAppStore.getState();
  store.setEnabledTabs(nextEnabledTabs);
  applyEnabledTabsRemovalToStore(currentEnabledTabs, nextEnabledTabs);
  if (nextActiveTab !== currentActiveTab) {
    store.setActiveTab(nextActiveTab);
  }
  store.markKeepAliveTabVisited(nextActiveTab);
  return { changed: true, nextEnabledTabs, nextActiveTab };
}
