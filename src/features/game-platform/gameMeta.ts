import type { MainTabId } from '../../types/radar';
import type { GameMetaEntry, GamePetCueMeta, GamePlayableId, GameTabId } from './types';

export const GAME_PLAYABLE_IDS = [
  'wooden-fish',
  'weapon-forge',
  'gold-mines',
] as const satisfies readonly GamePlayableId[];

export const GAME_TAB_IDS = [
  ...GAME_PLAYABLE_IDS,
  'game-mall',
] as const satisfies readonly GameTabId[];

const GAME_PLAYABLE_SET = new Set<string>(GAME_PLAYABLE_IDS);
const GAME_TAB_SET = new Set<string>(GAME_TAB_IDS);

export const GAME_MALL_META = {
  id: 'game-mall' as const,
  loadingLabel: {
    zh: '正在加载游戏商城…',
    en: 'Loading Game Mall…',
  },
  petCue: {
    parcel: 'default',
    entryStyle: 'hover_drop',
    action: 'celebrate',
  } satisfies GamePetCueMeta,
};

export const GAME_META_LIST: readonly GameMetaEntry[] = [
  {
    id: 'wooden-fish',
    storageKey: 'laly_radar_game_wooden_fish_v1',
    saveDebounceMs: 500,
    loadingLabel: {
      zh: '正在加载敲木鱼…',
      en: 'Loading Wooden Fish…',
    },
    petCue: { parcel: 'default', entryStyle: 'hover_drop', action: 'celebrate' },
  },
  {
    id: 'weapon-forge',
    storageKey: 'laly_radar_game_forge_v1',
    saveDebounceMs: 0,
    loadingLabel: {
      zh: '正在加载强化打造…',
      en: 'Loading Weapon Forge…',
    },
    petCue: { parcel: 'default', entryStyle: 'hover_drop', action: 'celebrate' },
  },
  {
    id: 'gold-mines',
    storageKey: 'laly_radar_game_gold_mines_v1',
    saveDebounceMs: 250,
    loadingLabel: {
      zh: '正在加载翻金寻宝…',
      en: 'Loading Gold Mines…',
    },
    petCue: { parcel: 'default', entryStyle: 'hover_drop', action: 'celebrate' },
  },
];

export const GAME_META_MAP: Record<GamePlayableId, GameMetaEntry> = {
  'wooden-fish': GAME_META_LIST[0],
  'weapon-forge': GAME_META_LIST[1],
  'gold-mines': GAME_META_LIST[2],
};

export function isPlayableGameTab(tab: MainTabId): tab is GamePlayableId {
  return GAME_PLAYABLE_SET.has(tab);
}

export function isAnyGameTab(tab: MainTabId): tab is GameTabId {
  return GAME_TAB_SET.has(tab);
}

export function buildGamePetCues(): Record<GameTabId, GamePetCueMeta> {
  return {
    'wooden-fish': GAME_META_MAP['wooden-fish'].petCue,
    'weapon-forge': GAME_META_MAP['weapon-forge'].petCue,
    'gold-mines': GAME_META_MAP['gold-mines'].petCue,
    'game-mall': GAME_MALL_META.petCue,
  };
}
