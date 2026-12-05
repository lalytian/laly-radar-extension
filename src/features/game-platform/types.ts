import type React from 'react';
import type { Lang, MainTabId } from '../../types/radar';
import type { GameWalletState } from '../mini-games/types';
import type { JumpStyle, PetFileType } from '../pet-mover/types';

export type GamePlayableId = 'wooden-fish' | 'weapon-forge' | 'gold-mines';
export type GameTabId = GamePlayableId | 'game-mall';

export interface GameViewProps {
  lang: Lang;
  onOpenMall: () => void;
}

export interface WalletMutatorResult<TResult = void> {
  nextWallet: GameWalletState;
  result: TResult;
  shouldPersist?: boolean;
}

export type RunWalletTxFn = <TResult = void>(
  mutator: (latest: GameWalletState) => WalletMutatorResult<TResult>
) => Promise<{ wallet: GameWalletState; result: TResult }>;

export interface GameMallSectionContext {
  lang: Lang;
  wallet: GameWalletState;
  mutateWallet: RunWalletTxFn;
  onNavigateGame: (tab: MainTabId) => void;
  flashMsg: (text: string, isError?: boolean) => void;
}

export interface GameMallPluginSection {
  id: string;
  labels: Record<Lang, string>;
  render: (ctx: GameMallSectionContext) => React.ReactNode;
}

export interface GamePetCueMeta {
  parcel: PetFileType;
  entryStyle: JumpStyle;
  action: 'celebrate' | 'notify' | 'haul' | 'feed';
}

export interface GameMetaEntry {
  id: GamePlayableId;
  storageKey: string;
  saveDebounceMs: number;
  loadingLabel: Record<Lang, string>;
  petCue: GamePetCueMeta;
}

export interface GameModuleManifest<TState = unknown> extends GameMetaEntry {
  defaultState: () => TState;
  sanitizeState: (raw: unknown) => TState;
  Component: React.LazyExoticComponent<React.ComponentType<GameViewProps>>;
}

export interface GameStoreState {
  wallet: GameWalletState;
  walletHydrated: boolean;
  activeGameId: GameTabId | null;
  activeSessionSeq: number;
  sessionVisible: boolean;
  gameCache: Partial<Record<GamePlayableId, unknown>>;
  hydratedGames: Partial<Record<GamePlayableId, boolean>>;
  setWalletSnapshot: (wallet: GameWalletState, hydrated?: boolean) => void;
  setGameSnapshot: (id: GamePlayableId, state: unknown, hydrated?: boolean) => void;
  beginGameSession: (id: GameTabId) => number;
  endGameSession: (id: GameTabId, seq: number) => void;
  setSessionVisible: (visible: boolean) => void;
  reset: () => void;
}
