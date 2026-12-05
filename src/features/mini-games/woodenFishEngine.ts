import { storageGet, storageSet } from '../../lib/cache';
import type { Lang } from '../../types/radar';
import type { WoodenFishSkin, WoodenFishSpeed, WoodenFishState, WoodenFishTone } from './types';

export const WOODEN_FISH_STORAGE_KEY = 'laly_radar_game_wooden_fish_v1';
export const WOODEN_FISH_COMBO_WINDOW_MS = 2000;
export const MAX_WOODEN_FISH_CUSTOM_TEXT_LEN = 16;

export const WOODEN_FISH_SPEED_MS: Record<WoodenFishSpeed, number> = {
  slow: 900,
  normal: 450,
  fast: 200,
};

export const WOODEN_FISH_PRESETS: Record<Lang, readonly string[]> = {
  zh: ['功德 +1', 'Bug -1', '焦虑 -1', '发财 +1', '摸鱼 +1'],
  en: ['Merit +1', 'Bug -1', 'Stress -1', 'Luck +1', 'Chill +1'],
};

const VALID_TONES = new Set<WoodenFishTone>(['crisp', 'deep', 'cyber']);
const VALID_SPEEDS = new Set<WoodenFishSpeed>(['slow', 'normal', 'fast']);
const VALID_SKINS = new Set<WoodenFishSkin>(['sandalwood', 'classic', 'cyber', 'jade']);

/** Derive a zen milestone title from cumulative wooden fish strikes. */
export function getWoodenFishTitle(totalCount: number, lang: Lang): string {
  const count = Number.isFinite(totalCount) && totalCount > 0 ? totalCount : 0;
  if (count >= 5000) return lang === 'zh' ? '电子佛祖' : 'Cyber Buddha';
  if (count >= 1000) return lang === 'zh' ? '赛博罗汉' : 'Cyber Arhat';
  if (count >= 200) return lang === 'zh' ? '功德无量' : 'Boundless Merit';
  if (count >= 50) return lang === 'zh' ? '心静如水' : 'Still Water';
  return lang === 'zh' ? '初入禅门' : 'Zen Initiate';
}

export function getLocalDateKey(now = Date.now()): string {
  const d = new Date(now);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function normalizeWoodenFishCustomText(value: unknown, fallback = '功德 +1'): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim().slice(0, MAX_WOODEN_FISH_CUSTOM_TEXT_LEN);
  return trimmed || fallback;
}

export const DEFAULT_WOODEN_FISH_STATE: WoodenFishState = {
  totalCount: 0,
  todayCount: 0,
  todayDateKey: '',
  comboCount: 0,
  bestCombo: 0,
  customText: '功德 +1',
  tone: 'crisp',
  skin: 'sandalwood',
  autoEnabled: false,
  autoSpeed: 'normal',
  muted: false,
};

function sanitizeNonNegInt(val: unknown): number {
  return typeof val === 'number' && Number.isFinite(val) && val >= 0
    ? Math.floor(val)
    : 0;
}

/** Validate stored wooden fish state and roll over todayCount cleanly across local midnight. */
export function sanitizeWoodenFishState(
  raw: unknown,
  todayKey = getLocalDateKey()
): WoodenFishState {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const storedDay = typeof obj.todayDateKey === 'string' ? obj.todayDateKey : '';
  const sameDay = storedDay === todayKey;

  const totalCount = sanitizeNonNegInt(obj.totalCount);
  const todayCount = sameDay ? sanitizeNonNegInt(obj.todayCount) : 0;
  const comboCount = sameDay ? sanitizeNonNegInt(obj.comboCount) : 0;
  const bestCombo = Math.max(sanitizeNonNegInt(obj.bestCombo), comboCount);
  const tone: WoodenFishTone =
    typeof obj.tone === 'string' && VALID_TONES.has(obj.tone as WoodenFishTone)
      ? (obj.tone as WoodenFishTone)
      : 'crisp';
  const skin: WoodenFishSkin =
    typeof obj.skin === 'string' && VALID_SKINS.has(obj.skin as WoodenFishSkin)
      ? (obj.skin as WoodenFishSkin)
      : 'sandalwood';
  const autoSpeed: WoodenFishSpeed =
    typeof obj.autoSpeed === 'string' && VALID_SPEEDS.has(obj.autoSpeed as WoodenFishSpeed)
      ? (obj.autoSpeed as WoodenFishSpeed)
      : 'normal';

  return {
    totalCount,
    todayCount,
    todayDateKey: todayKey,
    comboCount,
    bestCombo,
    customText: normalizeWoodenFishCustomText(obj.customText),
    tone,
    skin,
    autoEnabled: false,
    autoSpeed,
    muted: typeof obj.muted === 'boolean' ? obj.muted : false,
  };
}

/** Apply a single tap or auto-tap strike, tracking daily rollover and combo streaks. */
export function applyWoodenFishTap(
  state: WoodenFishState,
  now = Date.now(),
  lastTapAt = 0
): WoodenFishState {
  const todayKey = getLocalDateKey(now);
  const sameDay = state.todayDateKey === todayKey;
  const inComboWindow = lastTapAt > 0 && now - lastTapAt <= WOODEN_FISH_COMBO_WINDOW_MS;
  const nextCombo = inComboWindow ? state.comboCount + 1 : 1;

  return {
    ...state,
    totalCount: state.totalCount + 1,
    todayCount: (sameDay ? state.todayCount : 0) + 1,
    todayDateKey: todayKey,
    comboCount: nextCombo,
    bestCombo: Math.max(state.bestCombo, nextCombo),
  };
}

export function resetWoodenFishStats(
  state: WoodenFishState,
  now = Date.now()
): WoodenFishState {
  return {
    ...state,
    totalCount: 0,
    todayCount: 0,
    todayDateKey: getLocalDateKey(now),
    comboCount: 0,
    bestCombo: 0,
    autoEnabled: false,
  };
}

export async function loadWoodenFishState(now = Date.now()): Promise<WoodenFishState> {
  const saved = await storageGet<unknown>(WOODEN_FISH_STORAGE_KEY);
  return sanitizeWoodenFishState(saved, getLocalDateKey(now));
}

export async function saveWoodenFishState(state: WoodenFishState): Promise<void> {
  // Never persist an active auto-tap loop across view unmounts, channel closes, or reloads.
  const toPersist: WoodenFishState = state.autoEnabled ? { ...state, autoEnabled: false } : state;
  await storageSet(WOODEN_FISH_STORAGE_KEY, toPersist);
}

/** Ensure any stored Wooden Fish auto-tap flag is cleared when the channel is disabled. */
export async function stopWoodenFishAutoInStorage(): Promise<void> {
  const saved = await storageGet<Record<string, unknown>>(WOODEN_FISH_STORAGE_KEY);
  if (saved && typeof saved === 'object' && saved.autoEnabled === true) {
    await storageSet(WOODEN_FISH_STORAGE_KEY, { ...saved, autoEnabled: false });
  }
}
