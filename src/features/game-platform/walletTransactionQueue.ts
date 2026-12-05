import { loadGameWallet, sanitizeGameWallet, saveGameWallet } from '../mini-games/gameEconomy';
import type { GameWalletState } from '../mini-games/types';
import type { WalletMutatorResult } from './types';
import { useGameStore } from './useGameStore';

let txQueue: Promise<void> = Promise.resolve();
let inflightWalletHydration: Promise<GameWalletState> | null = null;

/** Hydrate shared wallet into useGameStore at most once unless forced. */
export async function hydrateGameWalletOnce(force = false): Promise<GameWalletState> {
  const store = useGameStore.getState();
  if (!force && store.walletHydrated) {
    return store.wallet;
  }
  if (!force && inflightWalletHydration) {
    return inflightWalletHydration;
  }
  const pending = loadGameWallet()
    .then((loaded) => {
      useGameStore.getState().setWalletSnapshot(loaded, true);
      return useGameStore.getState().wallet;
    })
    .finally(() => {
      if (inflightWalletHydration === pending) {
        inflightWalletHydration = null;
      }
    });
  inflightWalletHydration = pending;
  return pending;
}

/**
 * Serialize every wallet read-modify-write through a single promise queue so concurrent
 * merit flushes, forge spends, mines transfers, and mall buys never overwrite each other.
 */
export function runWalletTransaction<TResult = void>(
  mutator: (latest: GameWalletState) => WalletMutatorResult<TResult>
): Promise<{ wallet: GameWalletState; result: TResult }> {
  const task = txQueue.then(async () => {
    const state = useGameStore.getState();
    const latest = state.walletHydrated ? state.wallet : await hydrateGameWalletOnce();
    const { nextWallet, result, shouldPersist = true } = mutator(latest);
    const sanitized = sanitizeGameWallet(nextWallet);
    useGameStore.getState().setWalletSnapshot(sanitized, true);
    if (shouldPersist) {
      await saveGameWallet(sanitized);
    }
    return { wallet: sanitized, result };
  });

  txQueue = task.then(
    () => undefined,
    () => undefined
  );
  return task;
}

export async function commitWalletSnapshot(wallet: GameWalletState): Promise<GameWalletState> {
  const { wallet: saved } = await runWalletTransaction(() => ({
    nextWallet: wallet,
    result: undefined,
  }));
  return saved;
}

export function resetWalletQueueForTest(): void {
  txQueue = Promise.resolve();
  inflightWalletHydration = null;
}
