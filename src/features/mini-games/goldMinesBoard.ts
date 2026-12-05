import type {
  GoldMinesActiveBuff,
  GoldMinesEventKind,
  GoldMinesEventTile,
  GoldMinesPhase,
  GoldMinesState,
} from './types';
import {
  DEFAULT_MINES_CHIPS,
  GOLD_MINES_LEVELS,
  MINES_DEBT_LOCK_THRESHOLD,
  MIN_MINES_BET,
  clampGridSize,
  clampMineCount,
  computeLevelForChips,
  getMinesBoardLayout,
  getMinesLevelTier,
  scaleMineCountForGrid,
} from './goldMinesConfig';

const VALID_PHASES = new Set<GoldMinesPhase>(['idle', 'playing', 'cashed', 'busted', 'cleared']);
const VALID_EVENTS = new Set<GoldMinesEventKind>([
  'inspect',
  'remove_mine',
  'add_bonus',
  'mutate_board',
  'super_lucky',
  'super_unlucky',
]);

function sanitizeSignedInt(val: unknown, fallback: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.trunc(val);
}

function sanitizeNonNegInt(val: unknown, fallback: number, max = Number.MAX_SAFE_INTEGER): number {
  if (typeof val !== 'number' || !Number.isFinite(val) || val < 0) return fallback;
  return Math.min(max, Math.floor(val));
}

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

export function shuffleIndices(indices: number[], rng: () => number): number[] {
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

export function pickRandomEventKind(rng: () => number): GoldMinesEventKind {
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
  if (state.chips <= MINES_DEBT_LOCK_THRESHOLD) return state;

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
