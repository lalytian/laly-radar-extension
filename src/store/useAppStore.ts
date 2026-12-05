import { create } from 'zustand';
import { createFiltersSlice, getInitialFiltersSliceState } from './filtersSlice';
import { createInteractionSlice, getInitialInteractionState } from './interactionSlice';
import { createNavigationSlice, getInitialNavigationState } from './navigationSlice';
import type { AppStoreState } from './types';
import { createWorkspaceSlice, getInitialWorkspaceState } from './workspaceSlice';

/** Sidepanel runtime Zustand store (memory-only; chrome.storage.local remains the sole source of truth). */
export const useAppStore = create<AppStoreState>()((...args) => ({
  ...createNavigationSlice(...args),
  ...createFiltersSlice(...args),
  ...createInteractionSlice(...args),
  ...createWorkspaceSlice(...args),
}));

export function resetAppStoreForTest(): void {
  useAppStore.setState({
    ...getInitialNavigationState(),
    ...getInitialFiltersSliceState(),
    ...getInitialInteractionState(),
    ...getInitialWorkspaceState(),
  });
}
