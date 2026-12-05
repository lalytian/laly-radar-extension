import { useCallback, useRef, useState } from 'react';
import type React from 'react';
import { savePetPrefs } from '../features/pet-mover/types';
import { drainPendingPetNotifications } from '../lib/notifications';
import {
  coalesceEventsForPet,
  dispatchCoalescedPetCue,
  mapNotificationToPetEvent,
  type PetRoutableEvent,
} from '../lib/petEventRouter';
import type { UserPreferences } from '../lib/preferences';
import type { MainTabId } from '../types/radar';

export interface UseAppPetOptions {
  enabledTabsRef: React.MutableRefObject<MainTabId[]>;
  enabledDynamicIdsRef: React.MutableRefObject<string[]>;
  userPrefsRef: React.MutableRefObject<UserPreferences>;
}

export function useAppPet({
  enabledTabsRef,
  enabledDynamicIdsRef,
  userPrefsRef,
}: UseAppPetOptions) {
  const [petActive, setPetActive] = useState(false);
  const [gameWalletPoints, setGameWalletPoints] = useState(0);

  const petActiveRef = useRef(petActive);
  petActiveRef.current = petActive;
  const petTouchedRef = useRef(false);
  const petWelcomeReplayedRef = useRef(false);
  const petReplayInFlightRef = useRef(false);
  const replayedPetNotifIdsRef = useRef<Set<string>>(new Set());
  const lastAutoPetNotifAtRef = useRef<number>(0);

  const firePetEvent = useCallback(
    (ev: PetRoutableEvent) => {
      if (!petActive) return;
      const enabledSet = new Set<string>([
        ...enabledTabsRef.current,
        ...enabledDynamicIdsRef.current,
      ]);
      const decision = coalesceEventsForPet([ev], userPrefsRef.current, enabledSet);
      dispatchCoalescedPetCue(decision);
    },
    [petActive, enabledTabsRef, enabledDynamicIdsRef, userPrefsRef]
  );

  const replayPendingPetQueue = useCallback(async () => {
    if (!petActiveRef.current || petReplayInFlightRef.current) return;
    petReplayInFlightRef.current = true;
    try {
      const drained = await drainPendingPetNotifications();
      if (!drained || drained.length === 0) return;
      const freshItems = drained.filter((item) => !replayedPetNotifIdsRef.current.has(item.id));
      for (const item of drained) {
        replayedPetNotifIdsRef.current.add(item.id);
      }
      if (replayedPetNotifIdsRef.current.size > 200) {
        const recent = Array.from(replayedPetNotifIdsRef.current).slice(-150);
        replayedPetNotifIdsRef.current = new Set(recent);
      }
      if (freshItems.length === 0) return;
      const now = Date.now();
      if (now - lastAutoPetNotifAtRef.current < 15_000) return;

      const events: PetRoutableEvent[] = freshItems.map(mapNotificationToPetEvent);
      const enabledSet = new Set<string>([
        ...enabledTabsRef.current,
        ...enabledDynamicIdsRef.current,
      ]);
      const decision = coalesceEventsForPet(events, userPrefsRef.current, enabledSet);
      if (decision?.kind === 'cue') {
        lastAutoPetNotifAtRef.current = now;
      }
      dispatchCoalescedPetCue(decision);
    } finally {
      petReplayInFlightRef.current = false;
    }
  }, [enabledTabsRef, enabledDynamicIdsRef, userPrefsRef]);

  const handleTogglePet = useCallback(() => {
    petTouchedRef.current = true;
    setPetActive((prev) => {
      const next = !prev;
      void savePetPrefs({ enabled: next });
      return next;
    });
  }, []);

  const handleDisablePet = useCallback(() => {
    petTouchedRef.current = true;
    setPetActive(false);
    void savePetPrefs({ enabled: false });
  }, []);

  return {
    petActive,
    setPetActive,
    petActiveRef,
    petTouchedRef,
    petWelcomeReplayedRef,
    petReplayInFlightRef,
    gameWalletPoints,
    setGameWalletPoints,
    firePetEvent,
    replayPendingPetQueue,
    handleTogglePet,
    handleDisablePet,
  };
}
