import type { StateCreator } from 'zustand';
import type { MainTabId } from '../types/radar';
import {
  resolveSetStateAction,
  type AppStoreState,
  type KeepAliveTabId,
  type WorkspaceSlice,
} from './types';

/** Strictly bounded whitelist of lightweight local tool views allowed to stay mounted after first visit. */
export const KEEP_ALIVE_TAB_IDS = [
  'bookmarks',
  'tab-stash',
  'tab-freezer',
  'notes',
] as const satisfies readonly KeepAliveTabId[];

const KEEP_ALIVE_SET = new Set<string>(KEEP_ALIVE_TAB_IDS);

export function isKeepAliveTab(tab: MainTabId): tab is KeepAliveTabId {
  return KEEP_ALIVE_SET.has(tab);
}

export function getInitialWorkspaceState(): Omit<
  WorkspaceSlice,
  | 'markKeepAliveTabVisited'
  | 'evictKeepAliveTab'
  | 'syncVisitedKeepAliveWithEnabled'
  | 'setPrefsLoaded'
  | 'setUiPrefsLoaded'
> {
  return {
    visitedKeepAliveTabs: [],
    prefsLoaded: false,
    uiPrefsLoaded: false,
  };
}

export const createWorkspaceSlice: StateCreator<
  AppStoreState,
  [],
  [],
  WorkspaceSlice
> = (set) => ({
  ...getInitialWorkspaceState(),
  markKeepAliveTabVisited: (tab) => {
    if (!isKeepAliveTab(tab)) return;
    set((s) =>
      s.visitedKeepAliveTabs.includes(tab)
        ? s
        : { visitedKeepAliveTabs: [...s.visitedKeepAliveTabs, tab] }
    );
  },
  evictKeepAliveTab: (tab) => {
    if (!isKeepAliveTab(tab)) return;
    set((s) =>
      s.visitedKeepAliveTabs.includes(tab)
        ? { visitedKeepAliveTabs: s.visitedKeepAliveTabs.filter((t) => t !== tab) }
        : s
    );
  },
  syncVisitedKeepAliveWithEnabled: (enabledTabs) => {
    const enabledSet = new Set<MainTabId>(enabledTabs);
    set((s) => {
      const next = s.visitedKeepAliveTabs.filter((t) => enabledSet.has(t));
      return next.length === s.visitedKeepAliveTabs.length
        ? s
        : { visitedKeepAliveTabs: next };
    });
  },
  setPrefsLoaded: (next) =>
    set((s) => ({ prefsLoaded: resolveSetStateAction(s.prefsLoaded, next) })),
  setUiPrefsLoaded: (next) =>
    set((s) => ({ uiPrefsLoaded: resolveSetStateAction(s.uiPrefsLoaded, next) })),
});
