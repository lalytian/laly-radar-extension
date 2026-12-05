import type { StateCreator } from 'zustand';
import {
  resolveSetStateAction,
  type AppStoreState,
  type InteractionSlice,
} from './types';

export function getInitialInteractionState(): Omit<
  InteractionSlice,
  | 'setActiveDragSession'
  | 'clearActiveDragSession'
  | 'setGlobalToast'
  | 'setCalendarOpen'
  | 'setQuickActionModal'
  | 'setExternalDrawerIntent'
  | 'setSubscriptionDayFilter'
  | 'setSearchState'
> {
  return {
    activeDragSession: null,
    globalToast: '',
    calendarOpen: false,
    quickActionModal: null,
    externalDrawerIntent: null,
    subscriptionDayFilter: null,
    searchState: null,
  };
}

export const createInteractionSlice: StateCreator<
  AppStoreState,
  [],
  [],
  InteractionSlice
> = (set) => ({
  ...getInitialInteractionState(),
  setActiveDragSession: (payload) =>
    set({
      activeDragSession: payload && payload.items.length > 0 ? payload : null,
    }),
  clearActiveDragSession: () => set({ activeDragSession: null }),
  setGlobalToast: (message) => set({ globalToast: message }),
  setCalendarOpen: (next) =>
    set((s) => ({ calendarOpen: resolveSetStateAction(s.calendarOpen, next) })),
  setQuickActionModal: (next) =>
    set((s) => ({ quickActionModal: resolveSetStateAction(s.quickActionModal, next) })),
  setExternalDrawerIntent: (next) =>
    set((s) => ({ externalDrawerIntent: resolveSetStateAction(s.externalDrawerIntent, next) })),
  setSubscriptionDayFilter: (next) =>
    set((s) => ({
      subscriptionDayFilter: resolveSetStateAction(s.subscriptionDayFilter, next),
    })),
  setSearchState: (next) =>
    set((s) => ({ searchState: resolveSetStateAction(s.searchState, next) })),
});
