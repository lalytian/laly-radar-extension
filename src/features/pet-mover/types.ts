import { storageGet, storageSet } from '../../lib/cache';

export type PetState =
  | 'IDLE'
  | 'PATROL'
  | 'WALK_TO_INBOX'
  | 'PICK_UP'
  | 'CLIMB_UP'
  | 'DROP_OFF'
  | 'RESTING'
  | 'CLIMB_DOWN'
  | 'JUMP_OFF'
  | 'DASH_COAST'
  | 'STARTLED'
  | 'DRAGGED'
  | 'FALLING'
  | 'CRYING';

export type PetIdleAction = 'sleep' | 'yawn' | 'peek' | 'jelly' | 'roll' | 'chew';

export type PetAnimKind = 'bounce' | 'pickup' | 'drop' | 'startle' | 'land' | 'backflip';

export type PetStuntKind = 'backflip' | 'roll' | 'jelly';

export type PetAccessoryId = 'none' | 'magic-hat' | 'sunglasses' | 'bow' | 'headphones';

export const PET_ACCESSORIES: readonly PetAccessoryId[] = [
  'none',
  'magic-hat',
  'sunglasses',
  'bow',
  'headphones',
] as const;

export const PET_ACCESSORY_META: Record<
  PetAccessoryId,
  { id: PetAccessoryId; labelZh: string; labelEn: string }
> = {
  none: { id: 'none', labelZh: '无', labelEn: 'None' },
  'magic-hat': { id: 'magic-hat', labelZh: '魔法帽', labelEn: 'Magic Hat' },
  sunglasses: { id: 'sunglasses', labelZh: '墨镜', labelEn: 'Sunglasses' },
  bow: { id: 'bow', labelZh: '蝴蝶结', labelEn: 'Bow' },
  headphones: { id: 'headphones', labelZh: '耳机', labelEn: 'Headphones' },
};

export type PetThemeId = 'moss' | 'soda' | 'peach' | 'berry';

export type PetFileType = 'md' | 'html' | 'img' | 'json' | 'msg' | 'default';

export type JumpStyle =
  | 'leap_right'
  | 'left_wall_super_bounce'
  | 'pinball_bounce'
  | 'hover_drop'
  | 'leaf_sway'
  | 'drone_head'
  | 'parachute';

export const JUMP_STYLES: readonly JumpStyle[] = [
  'leap_right',
  'left_wall_super_bounce',
  'pinball_bounce',
  'hover_drop',
  'leaf_sway',
  'drone_head',
  'parachute',
] as const;

export type JumpPhase = 'arc' | 'float';

export type DropAction =
  | 'heavy_plunge'
  | 'tumble_crash'
  | 'wall_slam_fall'
  | 'save_parachute'
  | 'save_drone'
  | 'save_leaf_float'
  | 'save_superhero_land';

export const DROP_ACTIONS: readonly DropAction[] = [
  'heavy_plunge',
  'tumble_crash',
  'wall_slam_fall',
  'save_parachute',
  'save_drone',
  'save_leaf_float',
  'save_superhero_land',
] as const;

export const CRASH_DROP_ACTIONS: readonly DropAction[] = [
  'heavy_plunge',
  'tumble_crash',
  'wall_slam_fall',
] as const;

export type FallStage = 'panic' | 'dizzy' | 'teary' | 'bawling';

export interface PetDropPayload {
  x?: number;
  y?: number;
  dropAction?: DropAction;
}

export interface PetTaskPayload {
  id?: string;
  label?: string;
  fileType?: PetFileType;
  trips?: number;
  jumpStyle?: JumpStyle;
}

export interface PetNotifyPayload {
  id?: string;
  title: string;
  body?: string;
  fileType?: PetFileType;
  jumpStyle?: JumpStyle;
  triggerHaul?: boolean;
  durationMs?: number;
  targetTab?: string;
  notifIds?: string[];
}

export interface PetPrefs {
  enabled: boolean;
  muted: boolean;
  paused: boolean;
  theme: PetThemeId;
  accessory: PetAccessoryId;
}

export const PET_PREFS_STORAGE_KEY = 'laly_pet_mover_prefs_v1';

export const DEFAULT_PET_PREFS: PetPrefs = {
  enabled: false,
  muted: false,
  paused: false,
  theme: 'moss',
  accessory: 'none',
};

export interface PetThemePalette {
  id: PetThemeId;
  labelZh: string;
  labelEn: string;
  bodyTop: string;
  bodyBottom: string;
  stroke: string;
  highlight: string;
  cheek: string;
  sparkColors: string[];
}

export const PET_THEMES: Record<PetThemeId, PetThemePalette> = {
  moss: {
    id: 'moss',
    labelZh: '翡翠冻',
    labelEn: 'Moss Jelly',
    bodyTop: '#6fd396',
    bodyBottom: '#2d7a4f',
    stroke: '#1e5235',
    highlight: '#e6fff0',
    cheek: '#fda4af',
    sparkColors: ['#34d399', '#fbbf24', '#60a5fa', '#f472b6'],
  },
  soda: {
    id: 'soda',
    labelZh: '海盐苏打',
    labelEn: 'Blue Soda',
    bodyTop: '#7cd4fd',
    bodyBottom: '#2576b8',
    stroke: '#164d7a',
    highlight: '#effaff',
    cheek: '#fca5a5',
    sparkColors: ['#38bdf8', '#fde047', '#a78bfa', '#5eead4'],
  },
  peach: {
    id: 'peach',
    labelZh: '奶油蜜桃',
    labelEn: 'Cream Peach',
    bodyTop: '#ffb49a',
    bodyBottom: '#e06458',
    stroke: '#993832',
    highlight: '#fff3ef',
    cheek: '#fb7185',
    sparkColors: ['#fb923c', '#f472b6', '#facc15', '#fda4af'],
  },
  berry: {
    id: 'berry',
    labelZh: '星夜紫莓',
    labelEn: 'Star Berry',
    bodyTop: '#c4a8ff',
    bodyBottom: '#6a44b8',
    stroke: '#43277a',
    highlight: '#f7f2ff',
    cheek: '#f9a8d4',
    sparkColors: ['#a78bfa', '#f472b6', '#60a5fa', '#fde047'],
  },
};

export function isValidPetTheme(val: unknown): val is PetThemeId {
  return val === 'moss' || val === 'soda' || val === 'peach' || val === 'berry';
}

export function isValidPetAccessory(val: unknown): val is PetAccessoryId {
  return (
    val === 'none' ||
    val === 'magic-hat' ||
    val === 'sunglasses' ||
    val === 'bow' ||
    val === 'headphones'
  );
}

export async function loadPetPrefs(): Promise<PetPrefs> {
  const saved = await storageGet<Partial<PetPrefs>>(PET_PREFS_STORAGE_KEY);
  if (!saved || typeof saved !== 'object') {
    return { ...DEFAULT_PET_PREFS };
  }
  return {
    enabled: typeof saved.enabled === 'boolean' ? saved.enabled : DEFAULT_PET_PREFS.enabled,
    muted: typeof saved.muted === 'boolean' ? saved.muted : DEFAULT_PET_PREFS.muted,
    paused: typeof saved.paused === 'boolean' ? saved.paused : DEFAULT_PET_PREFS.paused,
    theme: isValidPetTheme(saved.theme) ? saved.theme : DEFAULT_PET_PREFS.theme,
    accessory: isValidPetAccessory(saved.accessory)
      ? saved.accessory
      : DEFAULT_PET_PREFS.accessory,
  };
}

let petPrefsSaveQueue: Promise<unknown> = Promise.resolve();

export function savePetPrefs(partial: Partial<PetPrefs>): Promise<PetPrefs> {
  const run = petPrefsSaveQueue.then(async () => {
    const current = await loadPetPrefs();
    const next: PetPrefs = {
      enabled: typeof partial.enabled === 'boolean' ? partial.enabled : current.enabled,
      muted: typeof partial.muted === 'boolean' ? partial.muted : current.muted,
      paused: typeof partial.paused === 'boolean' ? partial.paused : current.paused,
      theme: isValidPetTheme(partial.theme) ? partial.theme : current.theme,
      accessory: isValidPetAccessory(partial.accessory) ? partial.accessory : current.accessory,
    };
    await storageSet(PET_PREFS_STORAGE_KEY, next);
    return next;
  });
  petPrefsSaveQueue = run.catch(() => undefined);
  return run;
}
