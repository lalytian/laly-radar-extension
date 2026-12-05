import { lazyWithRetry } from '../../lib/lazyWithRetry';
import {
  DEFAULT_FORGE_STATE,
  sanitizeForgeState,
} from '../mini-games/forgeEngine';
import {
  DEFAULT_GOLD_MINES_STATE,
  sanitizeGoldMinesState,
} from '../mini-games/goldMinesEngine';
import {
  DEFAULT_WOODEN_FISH_STATE,
  sanitizeWoodenFishState,
} from '../mini-games/woodenFishEngine';
import { GAME_META_MAP } from './gameMeta';
import type { GameMallPluginSection, GameModuleManifest, GamePlayableId } from './types';

const WoodenFishGame = lazyWithRetry(() =>
  import('../mini-games/WoodenFishGame').then((m) => ({ default: m.WoodenFishGame }))
);
const ForgeGame = lazyWithRetry(() =>
  import('../mini-games/ForgeGame').then((m) => ({ default: m.ForgeGame }))
);
const GoldMinesGame = lazyWithRetry(() =>
  import('../mini-games/GoldMinesGame').then((m) => ({ default: m.GoldMinesGame }))
);

export const LazyGameMallView = lazyWithRetry(() =>
  import('../mini-games/GameMallView').then((m) => ({ default: m.GameMallView }))
);

export const GAME_MANIFESTS: Record<GamePlayableId, GameModuleManifest<unknown>> = {
  'wooden-fish': {
    ...GAME_META_MAP['wooden-fish'],
    defaultState: () => DEFAULT_WOODEN_FISH_STATE,
    sanitizeState: (raw) => sanitizeWoodenFishState(raw),
    Component: WoodenFishGame,
  },
  'weapon-forge': {
    ...GAME_META_MAP['weapon-forge'],
    defaultState: () => DEFAULT_FORGE_STATE,
    sanitizeState: sanitizeForgeState,
    Component: ForgeGame,
  },
  'gold-mines': {
    ...GAME_META_MAP['gold-mines'],
    defaultState: () => DEFAULT_GOLD_MINES_STATE,
    sanitizeState: sanitizeGoldMinesState,
    Component: GoldMinesGame,
  },
};

export function getGameManifest(id: GamePlayableId): GameModuleManifest<unknown> {
  return GAME_MANIFESTS[id];
}

/** Extension slot for future mini-game mall sub-tabs (e.g. slime-holo-pack, slime-monopoly). */
export const GAME_MALL_EXTRA_SECTIONS: readonly GameMallPluginSection[] = [];
