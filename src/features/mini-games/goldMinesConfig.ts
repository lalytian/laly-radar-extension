import type { GoldMinesGridSize, GoldMinesState } from './types';

export const GOLD_MINES_STORAGE_KEY = 'laly_radar_game_gold_mines_v1';
export const DEFAULT_MINES_CHIPS = 1000;
export const MIN_MINES_BET = 10;
export const ABSOLUTE_MAX_MINES_GRID: GoldMinesGridSize = 10;
export const CARD_WIDTH_OVERHEAD_PX = 46;
export const MIN_TILE_SIZE_PX = 36;

export const DEBT_FLIP_INTEREST_RATE = 0.03;
export const DEBT_FLIP_INTEREST_MIN = 5;
export const DEBT_PROFIT_TAX_RATE = 0.25;
export const STEALTH_BASE_FEE_RATE = 0.04;
export const SHALLOW_STREAK_DECAY_STEP = 0.12;
export const SHALLOW_STREAK_MIN_FACTOR = 0.35;
export const BASE_MINES_RTP = 0.92;
export const MAX_MINES_RTP = 0.9752;
export const PENALTY_MINE_EXTRA_MULT = 1.5;
export const SUPER_UNLUCKY_PENALTY_MULT = 1.2;
export const EMERGENCY_BAILOUT_THRESHOLD = -2000;
export const MINES_DEBT_LOCK_THRESHOLD = EMERGENCY_BAILOUT_THRESHOLD;
export const EMERGENCY_BAILOUT_AMOUNT = 1000;

export interface GoldMinesLevelTier {
  level: number;
  minChips: number;
  targetGrid: GoldMinesGridSize;
  minWidthPx: number;
  baseMultiplier: number;
  defaultMines: number;
  minePresets: readonly [number, number, number, number];
  betPresets: readonly [number, number, number, number];
  penaltyMines: number;
  eventCount: number;
  names: { zh: string; en: string };
}

export const GOLD_MINES_LEVELS: readonly GoldMinesLevelTier[] = [
  {
    level: 1,
    minChips: 0,
    targetGrid: 4,
    minWidthPx: 300,
    baseMultiplier: 1.0,
    defaultMines: 3,
    minePresets: [1, 3, 5, 6],
    betPresets: [10, 25, 50, 100],
    penaltyMines: 0,
    eventCount: 0,
    names: { zh: '见习矿工', en: 'Novice' },
  },
  {
    level: 2,
    minChips: 1500,
    targetGrid: 5,
    minWidthPx: 300,
    baseMultiplier: 1.01,
    defaultMines: 5,
    minePresets: [2, 5, 8, 10],
    betPresets: [25, 50, 100, 250],
    penaltyMines: 0,
    eventCount: 2,
    names: { zh: '青铜掘金', en: 'Bronze' },
  },
  {
    level: 3,
    minChips: 4000,
    targetGrid: 6,
    minWidthPx: 300,
    baseMultiplier: 1.02,
    defaultMines: 7,
    minePresets: [3, 7, 11, 15],
    betPresets: [50, 150, 300, 600],
    penaltyMines: 1,
    eventCount: 3,
    names: { zh: '秘银探险', en: 'Silver' },
  },
  {
    level: 4,
    minChips: 10000,
    targetGrid: 7,
    minWidthPx: 340,
    baseMultiplier: 1.03,
    defaultMines: 10,
    minePresets: [4, 10, 15, 20],
    betPresets: [100, 300, 600, 1200],
    penaltyMines: 1,
    eventCount: 4,
    names: { zh: '黄金猎手', en: 'Gold' },
  },
  {
    level: 5,
    minChips: 25000,
    targetGrid: 8,
    minWidthPx: 400,
    baseMultiplier: 1.04,
    defaultMines: 14,
    minePresets: [6, 14, 20, 28],
    betPresets: [250, 750, 1500, 3000],
    penaltyMines: 2,
    eventCount: 6,
    names: { zh: '翡翠大亨', en: 'Emerald' },
  },
  {
    level: 6,
    minChips: 60000,
    targetGrid: 9,
    minWidthPx: 460,
    baseMultiplier: 1.05,
    defaultMines: 18,
    minePresets: [8, 18, 26, 36],
    betPresets: [500, 1500, 3000, 6000],
    penaltyMines: 2,
    eventCount: 7,
    names: { zh: '钻石领主', en: 'Diamond' },
  },
  {
    level: 7,
    minChips: 150000,
    targetGrid: 10,
    minWidthPx: 520,
    baseMultiplier: 1.06,
    defaultMines: 24,
    minePresets: [10, 24, 34, 48],
    betPresets: [1000, 3000, 6000, 12000],
    penaltyMines: 3,
    eventCount: 9,
    names: { zh: '星辰矿王', en: 'Astral' },
  },
];

export function getMinesLevelTier(level: number): GoldMinesLevelTier {
  const safe = Math.max(1, Math.min(GOLD_MINES_LEVELS.length, Math.floor(level)));
  return GOLD_MINES_LEVELS[safe - 1];
}

export function computeLevelForChips(chips: number): number {
  if (!Number.isFinite(chips) || chips < GOLD_MINES_LEVELS[1].minChips) {
    return 1;
  }
  for (let i = GOLD_MINES_LEVELS.length - 1; i >= 0; i -= 1) {
    if (chips >= GOLD_MINES_LEVELS[i].minChips) {
      return GOLD_MINES_LEVELS[i].level;
    }
  }
  return 1;
}

/** Calculate maximum comfortable grid N (NxN) that fits inside sidepanel width without cramped tiles or overflow. */
export function getMaxGridSizeForWidth(viewportWidth: number): GoldMinesGridSize {
  const safeW = Number.isFinite(viewportWidth) ? viewportWidth : 360;
  if (safeW >= 520) return 10;
  if (safeW >= 460) return 9;
  if (safeW >= 400) return 8;
  if (safeW >= 340) return 7;
  return 6;
}

export interface MinesBoardLayout {
  targetGrid: GoldMinesGridSize;
  maxGridForWidth: GoldMinesGridSize;
  effectiveGrid: GoldMinesGridSize;
  widthCapped: boolean;
  requiredWidthPx: number;
  totalTiles: number;
}

export function getMinesBoardLayout(level: number, viewportWidth: number): MinesBoardLayout {
  const tier = getMinesLevelTier(level);
  const maxGridForWidth = getMaxGridSizeForWidth(viewportWidth);
  const effectiveGrid = Math.min(tier.targetGrid, maxGridForWidth) as GoldMinesGridSize;
  return {
    targetGrid: tier.targetGrid,
    maxGridForWidth,
    effectiveGrid,
    widthCapped: maxGridForWidth < tier.targetGrid,
    requiredWidthPx: tier.minWidthPx,
    totalTiles: effectiveGrid * effectiveGrid,
  };
}

export const DEFAULT_GOLD_MINES_STATE: GoldMinesState = {
  chips: DEFAULT_MINES_CHIPS,
  bet: 25,
  level: 1,
  levelLocked: false,
  lockedLevel: 1,
  gridSize: 4,
  mineCount: 3,
  phase: 'idle',
  mineIndices: [],
  penaltyMineIndices: [],
  flaggedMineIndices: [],
  defusedMineIndices: [],
  eventTiles: [],
  activeBuffs: [],
  bonusMultiplierAdd: 0,
  bonusMultiplierFactor: 1,
  revealedIndices: [],
  hitMineIndex: null,
  roundStartChips: DEFAULT_MINES_CHIPS,
  roundSpent: 0,
  shallowCashoutStreak: 0,
  lossStreak: 0,
  lastPayout: 0,
  lastMultiplier: 0,
  lastNetProfit: 0,
  lastInterestTax: 0,
  lastPenaltyPaid: 0,
  roundInterestPaid: 0,
  totalInterestPaid: 0,
  lastEventText: '',
  roundsPlayed: 0,
  wins: 0,
  busts: 0,
  bestMultiplier: 0,
  bestPayout: 0,
  winStreak: 0,
  bestWinStreak: 0,
  muted: false,
};

export function clampGridSize(raw: unknown): GoldMinesGridSize {
  if (typeof raw === 'number' && Number.isInteger(raw) && raw >= 4 && raw <= 10) {
    return raw as GoldMinesGridSize;
  }
  return 4;
}

export function clampMineCount(gridSize: GoldMinesGridSize, rawMines: number): number {
  const maxMines = gridSize * gridSize - 1;
  return Math.max(1, Math.min(maxMines, Math.floor(rawMines)));
}

export function scaleMineCountForGrid(
  mineCount: number,
  targetGrid: GoldMinesGridSize,
  effectiveGrid: GoldMinesGridSize
): number {
  if (effectiveGrid === targetGrid) {
    return clampMineCount(effectiveGrid, mineCount);
  }
  const scaled = Math.round(
    mineCount * ((effectiveGrid * effectiveGrid) / (targetGrid * targetGrid))
  );
  return clampMineCount(effectiveGrid, Math.max(1, scaled));
}

/** Silent multiplier decay factor for consecutive 1-tile cashouts; resets when flipping 2+ tiles or busting. */
export function computeShallowDecayFactor(shallowCashoutStreak: number): number {
  const safeStreak = Math.max(0, Math.floor(shallowCashoutStreak));
  return Number(
    Math.max(SHALLOW_STREAK_MIN_FACTOR, 1 - safeStreak * SHALLOW_STREAK_DECAY_STEP).toFixed(2)
  );
}

/** Classic Lv.1 generous curve; Lv.2+ applies silent 4% stealth fee & consecutive 1-tile decay. */
export function computeMinesMultiplier(
  totalTiles: number,
  mineCount: number,
  safeRevealed: number,
  options?: {
    level?: number;
    baseMultiplier?: number;
    bonusAdd?: number;
    bonusFactor?: number;
    shallowCashoutStreak?: number;
  }
): number {
  if (safeRevealed <= 0) {
    return 0;
  }
  const level = Math.max(1, Math.floor(options?.level ?? 2));
  const baseMult = Math.max(1, options?.baseMultiplier ?? 1);
  const bonusAdd = Math.max(0, options?.bonusAdd ?? 0);
  const bonusFactor = Math.max(0.25, options?.bonusFactor ?? 1);

  const maxSafe = Math.max(0, totalTiles - mineCount);
  const clamped = Math.min(safeRevealed, maxSafe);
  if (clamped <= 0) {
    return 0;
  }
  let prob = 1;
  for (let i = 0; i < clamped; i += 1) {
    prob *= (totalTiles - mineCount - i) / (totalTiles - i);
  }
  if (level <= 1) {
    const classicComb = prob > 0 ? Math.max(1.01, (1 / prob) * 0.98) : 1.01;
    return Math.max(1.01, Number(((classicComb + bonusAdd) * bonusFactor).toFixed(2)));
  }
  const rtp = Math.min(MAX_MINES_RTP, Math.max(0.75, BASE_MINES_RTP * baseMult));
  const decay = clamped === 1 ? computeShallowDecayFactor(options?.shallowCashoutStreak ?? 0) : 1;
  const stealthFactor = (1 - STEALTH_BASE_FEE_RATE) * decay;
  const fairComb = prob > 0 ? (rtp / prob) * stealthFactor : 0.2;
  return Math.max(0.2, Number(((fairComb + bonusAdd) * bonusFactor).toFixed(2)));
}

/** Interest charged on every tile flip while player chips remain in negative debt. */
export function computeFlipDebtInterest(chips: number): number {
  if (chips >= 0) return 0;
  return Math.max(DEBT_FLIP_INTEREST_MIN, Math.round(Math.abs(chips) * DEBT_FLIP_INTEREST_RATE));
}

/** Automatic 25% profit skim deducted from round winnings toward debt interest when in negative balance. */
export function computeDebtProfitTax(chipsBeforePayout: number, grossPayout: number): number {
  if (chipsBeforePayout >= 0 || grossPayout <= 0) return 0;
  return Math.max(1, Math.round(grossPayout * DEBT_PROFIT_TAX_RATE));
}
