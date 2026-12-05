import { create } from 'zustand';
import { DEFAULT_GAME_WALLET } from '../mini-games/gameEconomy';
import type { GamePlayableId, GameStoreState, GameTabId } from './types';

function createInitialGameStoreData() {
  return {
    wallet: {
      ...DEFAULT_GAME_WALLET,
      weaponBlanks: { ...DEFAULT_GAME_WALLET.weaponBlanks },
      tickets: { ...DEFAULT_GAME_WALLET.tickets },
    },
    walletHydrated: false,
    activeGameId: null as GameTabId | null,
    activeSessionSeq: 0,
    sessionVisible: typeof document === 'undefined' ? true : !document.hidden,
    gameCache: {} as Partial<Record<GamePlayableId, unknown>>,
    hydratedGames: {} as Partial<Record<GamePlayableId, boolean>>,
  };
}

export const useGameStore = create<GameStoreState>()((set) => ({
  ...createInitialGameStoreData(),
  setWalletSnapshot: (wallet, hydrated = true) =>
    set((s) => {
      const sameHydrated = s.walletHydrated === hydrated;
      const sameWallet = sameHydrated && JSON.stringify(s.wallet) === JSON.stringify(wallet);
      return sameWallet ? s : { wallet, walletHydrated: hydrated };
    }),
  setGameSnapshot: (id, state, hydrated = true) =>
    set((s) => {
      const prev = s.gameCache[id];
      const prevHydrated = Boolean(s.hydratedGames[id]);
      if (prevHydrated === hydrated && prev === state) {
        return s;
      }
      return {
        gameCache: { ...s.gameCache, [id]: state },
        hydratedGames: hydrated
          ? { ...s.hydratedGames, [id]: true }
          : s.hydratedGames,
      };
    }),
  beginGameSession: (id) => {
    let nextSeq = 1;
    set((s) => {
      nextSeq = s.activeSessionSeq + 1;
      return {
        activeGameId: id,
        activeSessionSeq: nextSeq,
        sessionVisible: typeof document === 'undefined' ? true : !document.hidden,
      };
    });
    return nextSeq;
  },
  endGameSession: (id, seq) =>
    set((s) =>
      s.activeGameId === id && s.activeSessionSeq === seq ? { activeGameId: null } : s
    ),
  setSessionVisible: (visible) =>
    set((s) => (s.sessionVisible === visible ? s : { sessionVisible: visible })),
  reset: () => set(createInitialGameStoreData()),
}));

export function resetGameStoreForTest(): void {
  useGameStore.getState().reset();
}
