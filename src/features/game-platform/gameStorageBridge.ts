import { storageGet } from '../../lib/cache';
import {
  DEFAULT_FORGE_STATE,
  FORGE_STORAGE_KEY,
  sanitizeForgeState,
  saveForgeState,
} from '../mini-games/forgeEngine';
import {
  GAME_WALLET_EVENT,
  GAME_WALLET_STORAGE_KEY,
  sanitizeGameWallet,
} from '../mini-games/gameEconomy';
import {
  DEFAULT_GOLD_MINES_STATE,
  GOLD_MINES_STORAGE_KEY,
  sanitizeGoldMinesState,
  saveGoldMinesState,
} from '../mini-games/goldMinesEngine';
import type { GameWalletState } from '../mini-games/types';
import {
  DEFAULT_WOODEN_FISH_STATE,
  WOODEN_FISH_STORAGE_KEY,
  sanitizeWoodenFishState,
  saveWoodenFishState,
} from '../mini-games/woodenFishEngine';
import { GAME_META_MAP, GAME_PLAYABLE_IDS } from './gameMeta';
import type { GamePlayableId } from './types';
import { useGameStore } from './useGameStore';

interface GameCodec<TState = unknown> {
  storageKey: string;
  defaultState: () => TState;
  sanitize: (raw: unknown) => TState;
  save: (state: TState) => Promise<void>;
}

const GAME_STATE_CODECS: Record<GamePlayableId, GameCodec<unknown>> = {
  'wooden-fish': {
    storageKey: WOODEN_FISH_STORAGE_KEY,
    defaultState: () => DEFAULT_WOODEN_FISH_STATE,
    sanitize: (raw) => sanitizeWoodenFishState(raw),
    save: (state) => saveWoodenFishState(state as typeof DEFAULT_WOODEN_FISH_STATE),
  },
  'weapon-forge': {
    storageKey: FORGE_STORAGE_KEY,
    defaultState: () => DEFAULT_FORGE_STATE,
    sanitize: sanitizeForgeState,
    save: (state) => saveForgeState(state as typeof DEFAULT_FORGE_STATE),
  },
  'gold-mines': {
    storageKey: GOLD_MINES_STORAGE_KEY,
    defaultState: () => DEFAULT_GOLD_MINES_STATE,
    sanitize: sanitizeGoldMinesState,
    save: (state) => saveGoldMinesState(state as typeof DEFAULT_GOLD_MINES_STATE),
  },
};

const inflightHydrations = new Map<GamePlayableId, Promise<unknown>>();
const pendingTimers = new Map<GamePlayableId, ReturnType<typeof setTimeout>>();
const pendingStates = new Map<GamePlayableId, unknown>();

let bridgeRefCount = 0;
let attachedStorageListener:
  | ((changes: Record<string, chrome.storage.StorageChange>, area: string) => void)
  | null = null;
let attachedWalletEventListener: ((e: Event) => void) | null = null;

function detachListeners(): void {
  if (
    attachedStorageListener &&
    typeof chrome !== 'undefined' &&
    chrome.storage?.onChanged?.removeListener
  ) {
    chrome.storage.onChanged.removeListener(attachedStorageListener);
  }
  attachedStorageListener = null;
  if (attachedWalletEventListener && typeof window !== 'undefined') {
    window.removeEventListener(GAME_WALLET_EVENT, attachedWalletEventListener);
  }
  attachedWalletEventListener = null;
}

/**
 * Acquire the single shared listener bridge syncing external chrome.storage.local &
 * legacy GAME_WALLET_EVENT updates into useGameStore.
 */
export function ensureGameStorageBridge(): () => void {
  bridgeRefCount += 1;
  if (bridgeRefCount === 1) {
    const onStorage = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
      if (area !== 'local') return;
      if (GAME_WALLET_STORAGE_KEY in changes) {
        useGameStore
          .getState()
          .setWalletSnapshot(sanitizeGameWallet(changes[GAME_WALLET_STORAGE_KEY]?.newValue), true);
      }
      for (const id of GAME_PLAYABLE_IDS) {
        const codec = GAME_STATE_CODECS[id];
        if (codec.storageKey in changes) {
          const store = useGameStore.getState();
          let nextState = codec.sanitize(changes[codec.storageKey]?.newValue);
          // saveWoodenFishState persists autoEnabled=false intentionally; preserve active in-session autoEnabled.
          if (id === 'wooden-fish' && store.activeGameId === 'wooden-fish') {
            const cur = store.gameCache['wooden-fish'] as { autoEnabled?: boolean } | undefined;
            if (cur?.autoEnabled) {
              nextState = { ...(nextState as Record<string, unknown>), autoEnabled: true };
            }
          }
          store.setGameSnapshot(id, nextState, true);
        }
      }
    };
    const onWalletEvent = (e: Event) => {
      const detail = (e as CustomEvent<GameWalletState>).detail;
      if (detail) {
        useGameStore.getState().setWalletSnapshot(sanitizeGameWallet(detail), true);
      }
    };
    if (typeof chrome !== 'undefined' && chrome.storage?.onChanged?.addListener) {
      attachedStorageListener = onStorage;
      chrome.storage.onChanged.addListener(onStorage);
    }
    if (typeof window !== 'undefined') {
      attachedWalletEventListener = onWalletEvent;
      window.addEventListener(GAME_WALLET_EVENT, onWalletEvent);
    }
  }

  let released = false;
  return () => {
    if (released) return;
    released = true;
    bridgeRefCount = Math.max(0, bridgeRefCount - 1);
    if (bridgeRefCount === 0) {
      detachListeners();
    }
  };
}

export async function hydrateGameStateOnce<TState>(
  id: GamePlayableId,
  force = false
): Promise<TState> {
  const store = useGameStore.getState();
  if (!force && store.hydratedGames[id] && store.gameCache[id] !== undefined) {
    return store.gameCache[id] as TState;
  }
  const existing = inflightHydrations.get(id);
  if (!force && existing) {
    return existing as Promise<TState>;
  }
  const codec = GAME_STATE_CODECS[id];
  const pending = storageGet<unknown>(codec.storageKey)
    .then((raw) => {
      const sanitized = codec.sanitize(raw);
      useGameStore.getState().setGameSnapshot(id, sanitized, true);
      return sanitized as TState;
    })
    .finally(() => {
      if (inflightHydrations.get(id) === pending) {
        inflightHydrations.delete(id);
      }
    });
  inflightHydrations.set(id, pending);
  return pending;
}

export function flushGameStateSave(id: GamePlayableId): void {
  const timer = pendingTimers.get(id);
  if (timer !== undefined) {
    clearTimeout(timer);
    pendingTimers.delete(id);
  }
  if (!pendingStates.has(id)) return;
  const toSave = pendingStates.get(id);
  pendingStates.delete(id);
  void GAME_STATE_CODECS[id].save(toSave).catch(() => undefined);
}

export function flushAllPendingGameSaves(): void {
  for (const id of GAME_PLAYABLE_IDS) {
    flushGameStateSave(id);
  }
}

export function scheduleGameStateSave<TState>(
  id: GamePlayableId,
  state: TState,
  opts?: { immediate?: boolean }
): void {
  useGameStore.getState().setGameSnapshot(id, state, true);
  const debounceMs = GAME_META_MAP[id].saveDebounceMs;
  if (opts?.immediate || debounceMs <= 0) {
    const timer = pendingTimers.get(id);
    if (timer !== undefined) {
      clearTimeout(timer);
      pendingTimers.delete(id);
    }
    pendingStates.delete(id);
    void GAME_STATE_CODECS[id].save(state).catch(() => undefined);
    return;
  }
  pendingStates.set(id, state);
  const prevTimer = pendingTimers.get(id);
  if (prevTimer !== undefined) {
    clearTimeout(prevTimer);
  }
  const nextTimer = setTimeout(() => {
    pendingTimers.delete(id);
    const snapshot = pendingStates.get(id);
    if (snapshot !== undefined) {
      pendingStates.delete(id);
      void GAME_STATE_CODECS[id].save(snapshot).catch(() => undefined);
    }
  }, debounceMs);
  pendingTimers.set(id, nextTimer);
}

export function getDefaultGameState<TState>(id: GamePlayableId): TState {
  return GAME_STATE_CODECS[id].defaultState() as TState;
}

export function resetGameBridgeForTest(): void {
  for (const timer of pendingTimers.values()) {
    clearTimeout(timer);
  }
  pendingTimers.clear();
  pendingStates.clear();
  inflightHydrations.clear();
  bridgeRefCount = 0;
  detachListeners();
}
