import { useCallback, useEffect, useRef } from 'react';
import { closeGameAudio } from '../mini-games/sound';
import type { GameWalletState } from '../mini-games/types';
import {
  ensureGameStorageBridge,
  flushGameStateSave,
  getDefaultGameState,
  hydrateGameStateOnce,
  scheduleGameStateSave,
} from './gameStorageBridge';
import type { GamePlayableId, RunWalletTxFn } from './types';
import { useGameStore } from './useGameStore';
import { hydrateGameWalletOnce, runWalletTransaction } from './walletTransactionQueue';

export interface GameSessionController<TState> {
  state: TState;
  stateRef: React.MutableRefObject<TState>;
  hydrated: boolean;
  wallet: GameWalletState;
  walletRef: React.MutableRefObject<GameWalletState>;
  walletHydrated: boolean;
  sessionVisible: boolean;
  updateState: (next: TState, opts?: { immediate?: boolean }) => void;
  flushNow: () => void;
  mutateWallet: RunWalletTxFn;
}

/**
 * Unified lifecycle hook for every mini-game view:
 * - Zero cold-flash reads from useGameStore cache
 * - Single ref-counted storage bridge & visibility pause tracking
 * - Serialized wallet mutations & debounced state saves flushed cleanly on unmount/pagehide
 */
export function useGameSession<TState>(gameId: GamePlayableId): GameSessionController<TState> {
  const cachedState = useGameStore((s) => s.gameCache[gameId] as TState | undefined);
  const hydrated = useGameStore((s) => Boolean(s.hydratedGames[gameId]));
  const wallet = useGameStore((s) => s.wallet);
  const walletHydrated = useGameStore((s) => s.walletHydrated);
  const sessionVisible = useGameStore((s) => s.sessionVisible);

  const state = cachedState ?? getDefaultGameState<TState>(gameId);
  const stateRef = useRef<TState>(state);
  stateRef.current = state;
  const walletRef = useRef<GameWalletState>(wallet);
  walletRef.current = wallet;

  useEffect(() => {
    const seq = useGameStore.getState().beginGameSession(gameId);
    const releaseBridge = ensureGameStorageBridge();
    void hydrateGameWalletOnce();
    void hydrateGameStateOnce<TState>(gameId);

    const onVisibility = () => {
      const visible = !document.hidden;
      useGameStore.getState().setSessionVisible(visible);
      if (!visible) {
        flushGameStateSave(gameId);
      }
    };
    const onPageHide = () => {
      flushGameStateSave(gameId);
    };

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVisibility);
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('pagehide', onPageHide);
    }

    return () => {
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisibility);
      }
      if (typeof window !== 'undefined') {
        window.removeEventListener('pagehide', onPageHide);
      }
      flushGameStateSave(gameId);
      closeGameAudio();
      releaseBridge();
      useGameStore.getState().endGameSession(gameId, seq);
    };
  }, [gameId]);

  const updateState = useCallback(
    (next: TState, opts?: { immediate?: boolean }) => {
      stateRef.current = next;
      scheduleGameStateSave(gameId, next, opts);
    },
    [gameId]
  );

  const flushNow = useCallback(() => {
    flushGameStateSave(gameId);
  }, [gameId]);

  return {
    state,
    stateRef,
    hydrated,
    wallet,
    walletRef,
    walletHydrated,
    sessionVisible,
    updateState,
    flushNow,
    mutateWallet: runWalletTransaction,
  };
}
