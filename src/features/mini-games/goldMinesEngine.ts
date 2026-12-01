import { storageGet, storageSet } from '../../lib/cache';
import type {
  GoldMinesActiveBuff,
  GoldMinesEventKind,
  GoldMinesEventTile,
  GoldMinesGridSize,
  GoldMinesPhase,
  GoldMinesState,
} from './types';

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

function sanitizeSignedInt(val: unknown, fallback: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.trunc(val);
}

function sanitizeNonNegInt(val: unknown, fallback: number, max = Number.MAX_SAFE_INTEGER): number {
  if (typeof val !== 'number' || !Number.isFinite(val) || val < 0) return fallback;
  return Math.min(max, Math.floor(val));
}

function clampGridSize(raw: unknown): GoldMinesGridSize {
  if (typeof raw === 'number' && Number.isInteger(raw) && raw >= 4 && raw <= 10) {
    return raw as GoldMinesGridSize;
  }
  return 4;
}

function clampMineCount(gridSize: GoldMinesGridSize, rawMines: number): number {
  const maxMines = gridSize * gridSize - 1;
  return Math.max(1, Math.min(maxMines, Math.floor(rawMines)));
}

function scaleMineCountForGrid(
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

const VALID_PHASES = new Set<GoldMinesPhase>(['idle', 'playing', 'cashed', 'busted', 'cleared']);
const VALID_EVENTS = new Set<GoldMinesEventKind>([
  'inspect',
  'remove_mine',
  'add_bonus',
  'mutate_board',
  'super_lucky',
  'super_unlucky',
]);

function sanitizeIndexArray(raw: unknown, totalTiles: number): number[] {
  if (!Array.isArray(raw)) return [];
  const out = new Set<number>();
  for (const n of raw) {
    if (typeof n === 'number' && Number.isInteger(n) && n >= 0 && n < totalTiles) {
      out.add(n);
    }
  }
  return Array.from(out);
}

export function sanitizeGoldMinesState(raw: unknown): GoldMinesState {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const chips = sanitizeSignedInt(obj.chips, DEFAULT_MINES_CHIPS);
  const chipLv = computeLevelForChips(chips);
  const levelLocked = typeof obj.levelLocked === 'boolean' ? obj.levelLocked : false;
  const rawLockedLv = sanitizeNonNegInt(obj.lockedLevel, 1, GOLD_MINES_LEVELS.length);
  const lockedLevel = Math.max(1, Math.min(GOLD_MINES_LEVELS.length, rawLockedLv));
  const rawLevel = sanitizeNonNegInt(obj.level, chipLv, GOLD_MINES_LEVELS.length);
  const level = Math.max(1, levelLocked ? Math.max(lockedLevel, chipLv) : rawLevel || chipLv);
  const tier = getMinesLevelTier(level);

  const phase: GoldMinesPhase =
    typeof obj.phase === 'string' && VALID_PHASES.has(obj.phase as GoldMinesPhase)
      ? (obj.phase as GoldMinesPhase)
      : 'idle';

  const gridSize =
    phase === 'playing' ? clampGridSize(obj.gridSize) : clampGridSize(obj.gridSize ?? tier.targetGrid);
  const totalTiles = gridSize * gridSize;
  const mineCount = clampMineCount(
    gridSize,
    typeof obj.mineCount === 'number' && Number.isFinite(obj.mineCount)
      ? obj.mineCount
      : tier.defaultMines
  );

  const mineIndices = phase === 'idle' ? [] : sanitizeIndexArray(obj.mineIndices, totalTiles);
  const safePhase: GoldMinesPhase =
    phase === 'playing' && mineIndices.length === 0 ? 'idle' : phase;

  const eventTiles: GoldMinesEventTile[] = [];
  if (safePhase !== 'idle' && Array.isArray(obj.eventTiles)) {
    const seenIdx = new Set<number>();
    for (const item of obj.eventTiles) {
      if (!item || typeof item !== 'object') continue;
      const e = item as Record<string, unknown>;
      if (
        typeof e.index === 'number' &&
        Number.isInteger(e.index) &&
        e.index >= 0 &&
        e.index < totalTiles &&
        !seenIdx.has(e.index) &&
        typeof e.kind === 'string' &&
        VALID_EVENTS.has(e.kind as GoldMinesEventKind)
      ) {
        seenIdx.add(e.index);
        eventTiles.push({
          index: e.index,
          kind: e.kind as GoldMinesEventKind,
          triggered: Boolean(e.triggered),
        });
      }
    }
  }

  const activeBuffs: GoldMinesActiveBuff[] = [];
  if (safePhase === 'playing' && Array.isArray(obj.activeBuffs)) {
    for (const item of obj.activeBuffs) {
      if (!item || typeof item !== 'object') continue;
      const b = item as Record<string, unknown>;
      if (
        (b.kind === 'shield' || b.kind === 'mutate_boost') &&
        typeof b.remainingSteps === 'number' &&
        b.remainingSteps > 0 &&
        typeof b.value === 'number' &&
        Number.isFinite(b.value)
      ) {
        activeBuffs.push({
          kind: b.kind,
          remainingSteps: Math.floor(b.remainingSteps),
          value: b.value,
        });
      }
    }
  }

  const hitMineIndex =
    typeof obj.hitMineIndex === 'number' &&
    Number.isInteger(obj.hitMineIndex) &&
    obj.hitMineIndex >= 0 &&
    obj.hitMineIndex < totalTiles
      ? obj.hitMineIndex
      : null;

  const sanitizedBet = Math.max(MIN_MINES_BET, sanitizeNonNegInt(obj.bet, tier.betPresets[1], 100000));
  return {
    chips,
    bet: sanitizedBet,
    level,
    levelLocked,
    lockedLevel: levelLocked ? Math.max(lockedLevel, level) : level,
    gridSize,
    mineCount,
    phase: safePhase,
    mineIndices,
    penaltyMineIndices:
      safePhase === 'idle' ? [] : sanitizeIndexArray(obj.penaltyMineIndices, totalTiles),
    flaggedMineIndices:
      safePhase === 'idle' ? [] : sanitizeIndexArray(obj.flaggedMineIndices, totalTiles),
    defusedMineIndices:
      safePhase === 'idle' ? [] : sanitizeIndexArray(obj.defusedMineIndices, totalTiles),
    eventTiles,
    activeBuffs,
    bonusMultiplierAdd:
      typeof obj.bonusMultiplierAdd === 'number' &&
      Number.isFinite(obj.bonusMultiplierAdd) &&
      obj.bonusMultiplierAdd >= 0
        ? Number(obj.bonusMultiplierAdd.toFixed(2))
        : 0,
    bonusMultiplierFactor:
      typeof obj.bonusMultiplierFactor === 'number' &&
      Number.isFinite(obj.bonusMultiplierFactor) &&
      obj.bonusMultiplierFactor >= 0.25
        ? Number(obj.bonusMultiplierFactor.toFixed(2))
        : 1,
    revealedIndices:
      safePhase === 'idle' ? [] : sanitizeIndexArray(obj.revealedIndices, totalTiles),
    hitMineIndex: safePhase === 'busted' ? hitMineIndex : null,
    roundStartChips: sanitizeSignedInt(obj.roundStartChips, chips),
    roundSpent: sanitizeNonNegInt(obj.roundSpent, safePhase === 'playing' ? sanitizedBet : 0),
    shallowCashoutStreak: sanitizeNonNegInt(obj.shallowCashoutStreak, 0, 50),
    lossStreak: sanitizeNonNegInt(obj.lossStreak, 0, 50),
    lastPayout: sanitizeNonNegInt(obj.lastPayout, 0),
    lastMultiplier:
      typeof obj.lastMultiplier === 'number' &&
      Number.isFinite(obj.lastMultiplier) &&
      obj.lastMultiplier >= 0
        ? Number(obj.lastMultiplier.toFixed(2))
        : 0,
    lastNetProfit: sanitizeSignedInt(obj.lastNetProfit, 0),
    lastInterestTax: sanitizeNonNegInt(obj.lastInterestTax, 0),
    lastPenaltyPaid: sanitizeNonNegInt(obj.lastPenaltyPaid, 0),
    roundInterestPaid: sanitizeNonNegInt(obj.roundInterestPaid, 0),
    totalInterestPaid: sanitizeNonNegInt(obj.totalInterestPaid, 0),
    lastEventText: typeof obj.lastEventText === 'string' ? obj.lastEventText.slice(0, 140) : '',
    roundsPlayed: sanitizeNonNegInt(obj.roundsPlayed, 0),
    wins: sanitizeNonNegInt(obj.wins, 0),
    busts: sanitizeNonNegInt(obj.busts, 0),
    bestMultiplier:
      typeof obj.bestMultiplier === 'number' &&
      Number.isFinite(obj.bestMultiplier) &&
      obj.bestMultiplier >= 0
        ? Number(obj.bestMultiplier.toFixed(2))
        : 0,
    bestPayout: sanitizeNonNegInt(obj.bestPayout, 0),
    winStreak: sanitizeNonNegInt(obj.winStreak, 0),
    bestWinStreak: sanitizeNonNegInt(obj.bestWinStreak, 0),
    muted: typeof obj.muted === 'boolean' ? obj.muted : false,
  };
}

/** Sync rank, default bet tier, and target map size to chips while respecting manual levelLocked floor. */
export function syncMinesLevelFromChips(state: GoldMinesState): GoldMinesState {
  const chipLv = computeLevelForChips(state.chips);
  const nextLevel = state.levelLocked ? Math.max(state.lockedLevel, chipLv) : chipLv;
  const nextLockedLevel = state.levelLocked ? Math.max(state.lockedLevel, chipLv) : nextLevel;

  if (nextLevel === state.level) {
    return state.lockedLevel === nextLockedLevel
      ? state
      : { ...state, lockedLevel: nextLockedLevel };
  }

  const tier = getMinesLevelTier(nextLevel);
  const minBet = tier.betPresets[0];
  const maxBet = tier.betPresets[3];
  const nextBet =
    state.bet < minBet || state.bet > maxBet ? tier.betPresets[1] : state.bet;

  return {
    ...state,
    level: nextLevel,
    lockedLevel: nextLockedLevel,
    gridSize: tier.targetGrid,
    mineCount: tier.defaultMines,
    bet: nextBet,
    ...(nextLevel <= 1 ? { shallowCashoutStreak: 0, lossStreak: 0 } : {}),
  };
}

/** Toggle manual freeze of current level/map/initial multiplier so losses never downgrade the board. */
export function toggleMinesLevelLock(state: GoldMinesState): GoldMinesState {
  if (!state.levelLocked) {
    return {
      ...state,
      levelLocked: true,
      lockedLevel: state.level,
    };
  }
  const unlocked: GoldMinesState = {
    ...state,
    levelLocked: false,
    lockedLevel: state.level,
  };
  return state.phase === 'playing' ? unlocked : syncMinesLevelFromChips(unlocked);
}

/** Update mines count or wager between active rounds. */
export function updateMinesConfig(
  state: GoldMinesState,
  patch: { mineCount?: number; bet?: number }
): GoldMinesState {
  if (state.phase === 'playing') return state;
  const tier = getMinesLevelTier(state.level);
  const grid = tier.targetGrid;
  const mineCount = clampMineCount(grid, patch.mineCount ?? state.mineCount);
  const bet = Math.max(MIN_MINES_BET, Math.floor(patch.bet ?? state.bet));
  return {
    ...state,
    gridSize: grid,
    mineCount,
    bet,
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
    roundStartChips: state.chips,
    roundSpent: 0,
    lastPayout: 0,
    lastMultiplier: 0,
    lastNetProfit: 0,
    lastInterestTax: 0,
    lastPenaltyPaid: 0,
    roundInterestPaid: 0,
    lastEventText: '',
  };
}

function shuffleIndices(indices: number[], rng: () => number): number[] {
  const arr = [...indices];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.min(0.999999999, Math.max(0, rng())) * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

const WEIGHTED_EVENTS: readonly { kind: GoldMinesEventKind; weight: number }[] = [
  { kind: 'inspect', weight: 20 },
  { kind: 'remove_mine', weight: 16 },
  { kind: 'add_bonus', weight: 18 },
  { kind: 'mutate_board', weight: 18 },
  { kind: 'super_lucky', weight: 10 },
  { kind: 'super_unlucky', weight: 18 },
];

function pickRandomEventKind(rng: () => number): GoldMinesEventKind {
  let roll = rng() * 100;
  for (const item of WEIGHTED_EVENTS) {
    roll -= item.weight;
    if (roll < 0) return item.kind;
  }
  return 'add_bonus';
}

/** Start a round sized cleanly to viewportWidth, placing mines, penalty mines, and event tiles. */
export function startMinesRound(
  state: GoldMinesState,
  viewportWidth = 360,
  rng: () => number = Math.random
): GoldMinesState {
  if (state.phase === 'playing') return state;

  const synced = syncMinesLevelFromChips(state);
  const tier = getMinesLevelTier(synced.level);
  const layout = getMinesBoardLayout(synced.level, viewportWidth);
  const effectiveGrid = layout.effectiveGrid;
  const totalTiles = layout.totalTiles;
  const effectiveMines = scaleMineCountForGrid(synced.mineCount, tier.targetGrid, effectiveGrid);
  const effectiveBet = Math.max(MIN_MINES_BET, Math.floor(synced.bet));

  const shuffled = shuffleIndices(
    Array.from({ length: totalTiles }, (_, i) => i),
    rng
  );
  const mineIndices = shuffled.slice(0, effectiveMines).sort((a, b) => a - b);
  const penaltyCount = Math.min(tier.penaltyMines, Math.max(0, effectiveMines - 1));
  const penaltyMineIndices =
    penaltyCount > 0 ? shuffleIndices(mineIndices, rng).slice(0, penaltyCount).sort((a, b) => a - b) : [];

  const safePool = shuffled.slice(effectiveMines);
  const maxEvents = Math.min(tier.eventCount, Math.max(0, safePool.length - 1));
  const eventTiles: GoldMinesEventTile[] = safePool.slice(0, maxEvents).map((index) => ({
    index,
    kind: pickRandomEventKind(rng),
    triggered: false,
  }));

  return {
    ...synced,
    roundStartChips: synced.chips,
    chips: synced.chips - effectiveBet,
    bet: effectiveBet,
    gridSize: effectiveGrid,
    mineCount: effectiveMines,
    phase: 'playing',
    mineIndices,
    penaltyMineIndices,
    flaggedMineIndices: [],
    defusedMineIndices: [],
    eventTiles,
    activeBuffs: [],
    bonusMultiplierAdd: 0,
    bonusMultiplierFactor: 1,
    revealedIndices: [],
    hitMineIndex: null,
    roundSpent: effectiveBet,
    lastPayout: 0,
    lastMultiplier: 0,
    lastNetProfit: 0,
    lastInterestTax: 0,
    lastPenaltyPaid: 0,
    roundInterestPaid: 0,
    lastEventText: '',
  };
}

export interface MinesRevealResult {
  nextState: GoldMinesState;
  changed: boolean;
  hitMine: boolean;
  shieldBlocked: boolean;
  cleared: boolean;
  triggeredEvent?: GoldMinesEventKind;
  multiplier: number;
  payout: number;
  interestDeducted: number;
  penaltyDeducted: number;
  interestTaxPaid: number;
}

/** Reveal one tile, charging debt interest if negative, resolving buffs/events/mines, or auto-clearing. */
export function revealMinesTile(
  state: GoldMinesState,
  tileIndex: number,
  rng: () => number = Math.random
): MinesRevealResult {
  const totalTiles = state.gridSize * state.gridSize;
  if (
    state.phase !== 'playing' ||
    !Number.isInteger(tileIndex) ||
    tileIndex < 0 ||
    tileIndex >= totalTiles ||
    state.revealedIndices.includes(tileIndex) ||
    state.flaggedMineIndices.includes(tileIndex)
  ) {
    return {
      nextState: state,
      changed: false,
      hitMine: false,
      shieldBlocked: false,
      cleared: false,
      multiplier: 0,
      payout: 0,
      interestDeducted: 0,
      penaltyDeducted: 0,
      interestTaxPaid: 0,
    };
  }

  let chips = state.chips;
  const interestDeducted = computeFlipDebtInterest(chips);
  if (interestDeducted > 0) {
    chips -= interestDeducted;
  }
  const roundInterestPaid = state.roundInterestPaid + interestDeducted;
  const totalInterestPaid = state.totalInterestPaid + interestDeducted;
  let roundSpent = state.roundSpent + interestDeducted;

  const tier = getMinesLevelTier(state.level);
  let mineIndices = [...state.mineIndices];
  let penaltyMineIndices = [...state.penaltyMineIndices];
  const flaggedMineIndices = [...state.flaggedMineIndices];
  const defusedMineIndices = [...state.defusedMineIndices];
  const eventTiles = state.eventTiles.map((e) => ({ ...e }));
  let revealedIndices = [...state.revealedIndices];
  let bonusAdd = state.bonusMultiplierAdd;
  let bonusFactor = state.bonusMultiplierFactor;
  let lastEventText = '';
  let penaltyDeducted = 0;

  // Check active mutate_boost before ticking steps
  const mutateBuff = state.activeBuffs.find((b) => b.kind === 'mutate_boost' && b.remainingSteps > 0);
  if (mutateBuff && !mineIndices.includes(tileIndex)) {
    bonusAdd = Number((bonusAdd + mutateBuff.value).toFixed(2));
  }

  const activeBuffs = state.activeBuffs
    .map((b) => ({ ...b, remainingSteps: b.remainingSteps - 1 }))
    .filter((b) => b.remainingSteps > 0);

  // Mine hit check (with Shield protection support!)
  if (mineIndices.includes(tileIndex)) {
    const shieldIdx = state.activeBuffs.findIndex((b) => b.kind === 'shield' && b.remainingSteps > 0);
    if (shieldIdx !== -1) {
      const consumedBuffs = state.activeBuffs
        .map((b, i) =>
          i === shieldIdx
            ? { ...b, remainingSteps: b.remainingSteps - 1 }
            : b.kind === 'mutate_boost'
              ? { ...b, remainingSteps: b.remainingSteps - 1 }
              : b
        )
        .filter((b) => b.remainingSteps > 0);
      flaggedMineIndices.push(tileIndex);
      const mult = computeMinesMultiplier(totalTiles, mineIndices.length, revealedIndices.length, {
        level: state.level,
        baseMultiplier: tier.baseMultiplier,
        bonusAdd,
        bonusFactor,
        shallowCashoutStreak: state.lossStreak > 0 ? 0 : state.shallowCashoutStreak,
      });
      return {
        changed: true,
        hitMine: false,
        shieldBlocked: true,
        cleared: false,
        multiplier: mult,
        payout: Math.floor(state.bet * mult),
        interestDeducted,
        penaltyDeducted: 0,
        interestTaxPaid: 0,
        nextState: {
          ...state,
          chips,
          flaggedMineIndices,
          activeBuffs: consumedBuffs,
          roundSpent,
          roundInterestPaid,
          totalInterestPaid,
          lastEventText: '护盾生效！成功抵挡并标出 1 颗地雷',
        },
      };
    }

    if (penaltyMineIndices.includes(tileIndex)) {
      penaltyDeducted = Math.round(state.bet * PENALTY_MINE_EXTRA_MULT);
      chips -= penaltyDeducted;
      roundSpent += penaltyDeducted;
      lastEventText = `高压雷超级赔付 -${penaltyDeducted} 筹码！`;
    } else {
      lastEventText = `踩中炸弹，本轮累计净亏 -${roundSpent} 筹码`;
    }

    const lastNetProfit = chips - state.roundStartChips;
    const bustedState = syncMinesLevelFromChips({
      ...state,
      chips,
      phase: 'busted',
      hitMineIndex: tileIndex,
      activeBuffs: [],
      shallowCashoutStreak: 0,
      lossStreak: state.level >= 2 ? state.lossStreak + 1 : 0,
      roundSpent,
      lastPayout: 0,
      lastMultiplier: 0,
      lastNetProfit,
      lastInterestTax: 0,
      lastPenaltyPaid: penaltyDeducted,
      roundInterestPaid,
      totalInterestPaid,
      lastEventText,
      roundsPlayed: state.roundsPlayed + 1,
      busts: state.busts + 1,
      winStreak: 0,
    });

    return {
      changed: true,
      hitMine: true,
      shieldBlocked: false,
      cleared: false,
      multiplier: 0,
      payout: 0,
      interestDeducted,
      penaltyDeducted,
      interestTaxPaid: 0,
      nextState: bustedState,
    };
  }

  // Safe tile uncovered!
  revealedIndices.push(tileIndex);
  let triggeredEvent: GoldMinesEventKind | undefined;
  const hitEvent = eventTiles.find((e) => e.index === tileIndex && !e.triggered);

  const eventIndexSet = new Set(eventTiles.map((e) => e.index));
  const getHiddenSafeNonEventCandidates = () =>
    Array.from({ length: totalTiles }, (_, idx) => idx).filter(
      (idx) =>
        !mineIndices.includes(idx) &&
        !revealedIndices.includes(idx) &&
        !flaggedMineIndices.includes(idx) &&
        !eventIndexSet.has(idx)
    );

  if (hitEvent) {
    hitEvent.triggered = true;
    triggeredEvent = hitEvent.kind;

    if (hitEvent.kind === 'inspect') {
      const hiddenMines = mineIndices.filter((m) => !flaggedMineIndices.includes(m));
      const spotted = shuffleIndices(hiddenMines, rng).slice(0, 2);
      flaggedMineIndices.push(...spotted);
      lastEventText =
        spotted.length > 0
          ? `事件【查】：雷达标记了 ${spotted.length} 颗炸弹位置！`
          : '事件【查】：场上已无可标记炸弹，+0.20x';
      if (spotted.length === 0) bonusAdd = Number((bonusAdd + 0.2).toFixed(2));
    } else if (hitEvent.kind === 'remove_mine') {
      const candidates = mineIndices.filter((m) => !flaggedMineIndices.includes(m));
      const pickList = candidates.length > 0 ? candidates : mineIndices;
      if (pickList.length > 1) {
        const target = pickList[Math.floor(Math.min(0.999999, Math.max(0, rng())) * pickList.length)];
        mineIndices = mineIndices.filter((m) => m !== target);
        penaltyMineIndices = penaltyMineIndices.filter((m) => m !== target);
        defusedMineIndices.push(target);
        lastEventText = '事件【删】：成功拆除 1 颗隐藏炸弹！';
      } else {
        bonusAdd = Number((bonusAdd + 0.35).toFixed(2));
        lastEventText = '事件【删】：保底安全，附加 +0.35x 倍率';
      }
    } else if (hitEvent.kind === 'add_bonus') {
      bonusAdd = Number((bonusAdd + 0.25).toFixed(2));
      const existingShield = activeBuffs.find((b) => b.kind === 'shield');
      if (existingShield) {
        existingShield.remainingSteps += 1;
      } else {
        activeBuffs.push({ kind: 'shield', remainingSteps: 1, value: 1 });
      }
      lastEventText = '事件【增】：+0.25x 倍率 + 1 步防爆护盾！';
    } else if (hitEvent.kind === 'mutate_board') {
      const existingBoost = activeBuffs.find((b) => b.kind === 'mutate_boost');
      if (existingBoost) {
        existingBoost.remainingSteps += 2;
      } else {
        activeBuffs.push({ kind: 'mutate_boost', remainingSteps: 2, value: 0.2 });
      }
      const unflaggedMines = mineIndices.filter((m) => !flaggedMineIndices.includes(m));
      const pool = Array.from({ length: totalTiles }, (_, idx) => idx).filter(
        (idx) =>
          !revealedIndices.includes(idx) &&
          !flaggedMineIndices.includes(idx) &&
          !eventIndexSet.has(idx) &&
          !defusedMineIndices.includes(idx)
      );
      if (pool.length >= unflaggedMines.length && unflaggedMines.length > 0) {
        const nextUnflagged = shuffleIndices(pool, rng).slice(0, unflaggedMines.length);
        const flaggedPart = mineIndices.filter((m) => flaggedMineIndices.includes(m));
        mineIndices = [...flaggedPart, ...nextUnflagged].sort((a, b) => a - b);
        const penaltyKeep = penaltyMineIndices.length;
        penaltyMineIndices = shuffleIndices(mineIndices, rng)
          .slice(0, Math.min(penaltyKeep, mineIndices.length))
          .sort((a, b) => a - b);
      }
      lastEventText = '事件【改】：未翻暗雷已重排，下 2 步每步 +0.20x！';
    } else if (hitEvent.kind === 'super_lucky') {
      bonusFactor = Number(Math.min(2.4, bonusFactor * 1.4).toFixed(2));
      const extraBonus = Math.round(state.bet * 0.5);
      chips += extraBonus;
      const safeExtras = shuffleIndices(getHiddenSafeNonEventCandidates(), rng).slice(0, 2);
      revealedIndices = [...revealedIndices, ...safeExtras];
      lastEventText = `超级幸运！倍率 ×1.40 · 横财 +${extraBonus} · 自动透翻 ${safeExtras.length} 格`;
    } else if (hitEvent.kind === 'super_unlucky') {
      penaltyDeducted = Math.round(state.bet * SUPER_UNLUCKY_PENALTY_MULT);
      chips -= penaltyDeducted;
      roundSpent += penaltyDeducted;
      bonusFactor = Number(Math.max(0.5, bonusFactor * 0.75).toFixed(2));
      const openSlots = getHiddenSafeNonEventCandidates();
      if (openSlots.length > 1) {
        const addedMine = openSlots[Math.floor(Math.min(0.999999, Math.max(0, rng())) * openSlots.length)];
        mineIndices = [...mineIndices, addedMine].sort((a, b) => a - b);
      }
      lastEventText = `超级倒霉！赔付罚金 -${penaltyDeducted} · 暗增 1 雷 · 倍率 ×0.75`;
    }
  }

  const multiplier = computeMinesMultiplier(totalTiles, mineIndices.length, revealedIndices.length, {
    level: state.level,
    baseMultiplier: tier.baseMultiplier,
    bonusAdd,
    bonusFactor,
    shallowCashoutStreak: state.lossStreak > 0 ? 0 : state.shallowCashoutStreak,
  });
  const grossPayout = Math.floor(state.bet * multiplier);
  const safeTotal = totalTiles - mineIndices.length;
  const cleared = revealedIndices.length >= safeTotal;

  if (!cleared) {
    return {
      changed: true,
      hitMine: false,
      shieldBlocked: false,
      cleared: false,
      triggeredEvent,
      multiplier,
      payout: grossPayout,
      interestDeducted,
      penaltyDeducted,
      interestTaxPaid: 0,
      nextState: {
        ...state,
        chips,
        mineCount: mineIndices.length,
        mineIndices,
        penaltyMineIndices,
        flaggedMineIndices,
        defusedMineIndices,
        eventTiles,
        activeBuffs,
        bonusMultiplierAdd: bonusAdd,
        bonusMultiplierFactor: bonusFactor,
        revealedIndices,
        roundSpent,
        roundInterestPaid,
        totalInterestPaid,
        lastPenaltyPaid: penaltyDeducted > 0 ? penaltyDeducted : state.lastPenaltyPaid,
        lastEventText,
      },
    };
  }

  // Full board cleared -> apply debt profit skim if chips < 0, credit payout, and auto-sync level!
  const tax = computeDebtProfitTax(chips, grossPayout);
  const netPayout = grossPayout - tax;
  const finalChips = chips + netPayout;
  const lastNetProfit = finalChips - state.roundStartChips;
  const nextStreak = state.winStreak + 1;
  const clearedState = syncMinesLevelFromChips({
    ...state,
    chips: finalChips,
    mineCount: mineIndices.length,
    phase: 'cleared',
    mineIndices,
    penaltyMineIndices,
    flaggedMineIndices,
    defusedMineIndices,
    eventTiles,
    activeBuffs: [],
    shallowCashoutStreak: 0,
    lossStreak: 0,
    bonusMultiplierAdd: bonusAdd,
    bonusMultiplierFactor: bonusFactor,
    revealedIndices,
    roundSpent,
    lastPayout: netPayout,
    lastMultiplier: multiplier,
    lastNetProfit,
    lastInterestTax: tax,
    lastPenaltyPaid: penaltyDeducted,
    roundInterestPaid,
    totalInterestPaid: totalInterestPaid + tax,
    lastEventText:
      lastEventText ||
      `全盘扫空！${multiplier.toFixed(2)}x 回款 ${netPayout} · 净${lastNetProfit >= 0 ? `赚 +${lastNetProfit}` : `亏 ${lastNetProfit}`}`,
    roundsPlayed: state.roundsPlayed + 1,
    wins: state.wins + 1,
    bestMultiplier: Math.max(state.bestMultiplier, multiplier),
    bestPayout: Math.max(state.bestPayout, netPayout),
    winStreak: nextStreak,
    bestWinStreak: Math.max(state.bestWinStreak, nextStreak),
  });

  return {
    changed: true,
    hitMine: false,
    shieldBlocked: false,
    cleared: true,
    triggeredEvent,
    multiplier,
    payout: netPayout,
    interestDeducted,
    penaltyDeducted,
    interestTaxPaid: tax,
    nextState: clearedState,
  };
}

export interface MinesCashoutResult {
  nextState: GoldMinesState;
  cashed: boolean;
  multiplier: number;
  grossPayout: number;
  interestTaxPaid: number;
  payout: number;
  netProfit: number;
  roundSpent: number;
  leveledUpTo?: number;
}

/** Bank current treasure round winnings, tracking consecutive 1-tile cashout streak for silent decay. */
export function cashOutMinesRound(state: GoldMinesState): MinesCashoutResult {
  if (state.phase !== 'playing' || state.revealedIndices.length === 0) {
    return {
      nextState: state,
      cashed: false,
      multiplier: 0,
      grossPayout: 0,
      interestTaxPaid: 0,
      payout: 0,
      netProfit: 0,
      roundSpent: state.roundSpent,
    };
  }
  const tier = getMinesLevelTier(state.level);
  const totalTiles = state.gridSize * state.gridSize;
  const effectiveShallowStreak = state.lossStreak > 0 ? 0 : state.shallowCashoutStreak;
  const multiplier = computeMinesMultiplier(
    totalTiles,
    state.mineIndices.length,
    state.revealedIndices.length,
    {
      level: state.level,
      baseMultiplier: tier.baseMultiplier,
      bonusAdd: state.bonusMultiplierAdd,
      bonusFactor: state.bonusMultiplierFactor,
      shallowCashoutStreak: effectiveShallowStreak,
    }
  );
  const grossPayout = Math.floor(state.bet * multiplier);
  const interestTaxPaid = computeDebtProfitTax(state.chips, grossPayout);
  const payout = grossPayout - interestTaxPaid;
  const finalChips = state.chips + payout;
  const netProfit = finalChips - state.roundStartChips;
  const nextStreak = state.winStreak + 1;
  let nextLossStreak = 0;
  let nextShallowStreak = 0;
  if (state.level >= 2 && state.revealedIndices.length === 1) {
    if (state.lossStreak > 0) {
      nextLossStreak = state.lossStreak - 1;
      nextShallowStreak = 0;
    } else {
      nextLossStreak = 0;
      nextShallowStreak =
        netProfit > 0 || state.shallowCashoutStreak > 0 ? state.shallowCashoutStreak + 1 : 0;
    }
  }

  const synced = syncMinesLevelFromChips({
    ...state,
    chips: finalChips,
    phase: 'cashed',
    activeBuffs: [],
    shallowCashoutStreak: nextShallowStreak,
    lossStreak: nextLossStreak,
    lastPayout: payout,
    lastMultiplier: multiplier,
    lastNetProfit: netProfit,
    lastInterestTax: interestTaxPaid,
    totalInterestPaid: state.totalInterestPaid + interestTaxPaid,
    lastEventText:
      interestTaxPaid > 0
        ? `回款 +${grossPayout}，抽水还息 -${interestTaxPaid}，实入 +${payout}（净${netProfit >= 0 ? `+${netProfit}` : netProfit}）`
        : state.lastEventText,
    roundsPlayed: state.roundsPlayed + 1,
    wins: state.wins + 1,
    bestMultiplier: Math.max(state.bestMultiplier, multiplier),
    bestPayout: Math.max(state.bestPayout, payout),
    winStreak: nextStreak,
    bestWinStreak: Math.max(state.bestWinStreak, nextStreak),
  });

  return {
    cashed: true,
    multiplier,
    grossPayout,
    interestTaxPaid,
    payout,
    netProfit,
    roundSpent: state.roundSpent,
    leveledUpTo: synced.level > state.level ? synced.level : undefined,
    nextState: synced,
  };
}

/** Emergency debt bailout when chips sink deeply into negative territory. */
export function claimMinesBailout(state: GoldMinesState): GoldMinesState {
  if (state.phase === 'playing' || state.chips > EMERGENCY_BAILOUT_THRESHOLD) {
    return state;
  }
  return syncMinesLevelFromChips({
    ...state,
    chips: state.chips + EMERGENCY_BAILOUT_AMOUNT,
    lastEventText: `紧急纾困 +${EMERGENCY_BAILOUT_AMOUNT} 筹码已入账`,
  });
}

export function resetGoldMinesState(state: GoldMinesState): GoldMinesState {
  return {
    ...DEFAULT_GOLD_MINES_STATE,
    muted: state.muted,
  };
}

export async function loadGoldMinesState(): Promise<GoldMinesState> {
  const saved = await storageGet<unknown>(GOLD_MINES_STORAGE_KEY);
  return sanitizeGoldMinesState(saved);
}

export async function saveGoldMinesState(state: GoldMinesState): Promise<void> {
  await storageSet(GOLD_MINES_STORAGE_KEY, state);
}
