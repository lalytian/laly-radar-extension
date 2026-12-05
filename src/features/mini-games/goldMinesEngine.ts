import { storageGet, storageSet } from '../../lib/cache';
import type { GoldMinesEventKind, GoldMinesState } from './types';
import {
  ABSOLUTE_MAX_MINES_GRID,
  BASE_MINES_RTP,
  CARD_WIDTH_OVERHEAD_PX,
  DEBT_FLIP_INTEREST_MIN,
  DEBT_FLIP_INTEREST_RATE,
  DEBT_PROFIT_TAX_RATE,
  DEFAULT_GOLD_MINES_STATE,
  DEFAULT_MINES_CHIPS,
  EMERGENCY_BAILOUT_AMOUNT,
  EMERGENCY_BAILOUT_THRESHOLD,
  GOLD_MINES_LEVELS,
  GOLD_MINES_STORAGE_KEY,
  MAX_MINES_RTP,
  MINES_DEBT_LOCK_THRESHOLD,
  MIN_MINES_BET,
  MIN_TILE_SIZE_PX,
  PENALTY_MINE_EXTRA_MULT,
  SHALLOW_STREAK_DECAY_STEP,
  SHALLOW_STREAK_MIN_FACTOR,
  STEALTH_BASE_FEE_RATE,
  SUPER_UNLUCKY_PENALTY_MULT,
  computeDebtProfitTax,
  computeFlipDebtInterest,
  computeLevelForChips,
  computeMinesMultiplier,
  computeShallowDecayFactor,
  getMaxGridSizeForWidth,
  getMinesBoardLayout,
  getMinesLevelTier,
} from './goldMinesConfig';
import type { GoldMinesLevelTier, MinesBoardLayout } from './goldMinesConfig';
import {
  sanitizeGoldMinesState,
  shuffleIndices,
  startMinesRound,
  syncMinesLevelFromChips,
  toggleMinesLevelLock,
  updateMinesConfig,
} from './goldMinesBoard';

export {
  ABSOLUTE_MAX_MINES_GRID,
  BASE_MINES_RTP,
  CARD_WIDTH_OVERHEAD_PX,
  DEBT_FLIP_INTEREST_MIN,
  DEBT_FLIP_INTEREST_RATE,
  DEBT_PROFIT_TAX_RATE,
  DEFAULT_GOLD_MINES_STATE,
  DEFAULT_MINES_CHIPS,
  EMERGENCY_BAILOUT_AMOUNT,
  EMERGENCY_BAILOUT_THRESHOLD,
  GOLD_MINES_LEVELS,
  GOLD_MINES_STORAGE_KEY,
  MAX_MINES_RTP,
  MINES_DEBT_LOCK_THRESHOLD,
  MIN_MINES_BET,
  MIN_TILE_SIZE_PX,
  PENALTY_MINE_EXTRA_MULT,
  SHALLOW_STREAK_DECAY_STEP,
  SHALLOW_STREAK_MIN_FACTOR,
  STEALTH_BASE_FEE_RATE,
  SUPER_UNLUCKY_PENALTY_MULT,
  computeDebtProfitTax,
  computeFlipDebtInterest,
  computeLevelForChips,
  computeMinesMultiplier,
  computeShallowDecayFactor,
  getMaxGridSizeForWidth,
  getMinesBoardLayout,
  getMinesLevelTier,
  sanitizeGoldMinesState,
  startMinesRound,
  syncMinesLevelFromChips,
  toggleMinesLevelLock,
  updateMinesConfig,
};
export type { GoldMinesLevelTier, MinesBoardLayout };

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
