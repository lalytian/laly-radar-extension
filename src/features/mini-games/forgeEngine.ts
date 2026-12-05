import { storageGet, storageSet } from '../../lib/cache';
import type {
  ForgeLogEntry,
  ForgeOutcome,
  ForgeState,
  ForgeSuccessGrade,
  ForgeTierRule,
  ForgeWeaponId,
} from './types';
import {
  DEFAULT_FORGE_STATE,
  DEFAULT_PROTECTION_TICKETS,
  FODDER_SUCCESS_RATE,
  FORGE_CAST_DURATION_MS,
  FORGE_STORAGE_KEY,
  FORGE_WEAPONS,
  GREAT_SUCCESS_CRIT_SHARE,
  MAX_FORGE_LEVEL,
  MAX_FORGE_LOGS,
  MAX_PROTECTION_TICKETS,
  WEAPON_MAP,
  computeWeaponPower,
  getForgeCastConfig,
  getForgeGlowTier,
  getForgeTierRule,
  getForgeVisualTier,
  getForgeWeapon,
} from './forgeConfig';
import type { ForgeCastConfig, ForgeVisualTier } from './forgeConfig';

export {
  DEFAULT_FORGE_STATE,
  DEFAULT_PROTECTION_TICKETS,
  FODDER_SUCCESS_RATE,
  FORGE_CAST_DURATION_MS,
  FORGE_STORAGE_KEY,
  FORGE_WEAPONS,
  GREAT_SUCCESS_CRIT_SHARE,
  MAX_FORGE_LEVEL,
  MAX_FORGE_LOGS,
  MAX_PROTECTION_TICKETS,
  computeWeaponPower,
  getForgeCastConfig,
  getForgeGlowTier,
  getForgeTierRule,
  getForgeVisualTier,
  getForgeWeapon,
};
export type { ForgeCastConfig, ForgeVisualTier };

function sanitizeNonNegInt(val: unknown, fallback = 0, max = Number.MAX_SAFE_INTEGER): number {
  if (typeof val !== 'number' || !Number.isFinite(val) || val < 0) return fallback;
  return Math.min(max, Math.floor(val));
}

const VALID_OUTCOMES = new Set<ForgeOutcome>(['success', 'downgrade', 'protected', 'shattered']);

export function sanitizeForgeState(raw: unknown): ForgeState {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const weaponId: ForgeWeaponId =
    typeof obj.weaponId === 'string' && obj.weaponId in WEAPON_MAP
      ? (obj.weaponId as ForgeWeaponId)
      : 'wooden-sword';
  const level = sanitizeNonNegInt(obj.level, 0, MAX_FORGE_LEVEL);
  const maxLevelEver = Math.max(level, sanitizeNonNegInt(obj.maxLevelEver, 0, MAX_FORGE_LEVEL));

  const rawLogs = Array.isArray(obj.logs) ? obj.logs : [];
  const logs: ForgeLogEntry[] = rawLogs
    .filter((entry): entry is ForgeLogEntry => {
      if (!entry || typeof entry !== 'object') return false;
      const e = entry as Record<string, unknown>;
      return (
        typeof e.id === 'string' &&
        typeof e.ts === 'number' &&
        typeof e.isFodder === 'boolean' &&
        typeof e.fromLevel === 'number' &&
        typeof e.toLevel === 'number' &&
        typeof e.outcome === 'string' &&
        VALID_OUTCOMES.has(e.outcome as ForgeOutcome)
      );
    })
    .slice(0, MAX_FORGE_LOGS)
    .map((entry) => {
      const grade =
        entry.successGrade === 'normal' || entry.successGrade === 'great'
          ? entry.successGrade
          : undefined;
      return grade ? { ...entry, successGrade: grade } : { ...entry, successGrade: undefined };
    });

  return {
    weaponId,
    level,
    maxLevelEver,
    attempts: sanitizeNonNegInt(obj.attempts, 0),
    successCount: sanitizeNonNegInt(obj.successCount, 0),
    failCount: sanitizeNonNegInt(obj.failCount, 0),
    protectedCount: sanitizeNonNegInt(obj.protectedCount, 0),
    shatterCount: sanitizeNonNegInt(obj.shatterCount, 0),
    protectionTickets: sanitizeNonNegInt(
      obj.protectionTickets,
      DEFAULT_PROTECTION_TICKETS,
      MAX_PROTECTION_TICKETS
    ),
    useProtection: typeof obj.useProtection === 'boolean' ? obj.useProtection : true,
    fastMode: typeof obj.fastMode === 'boolean' ? obj.fastMode : false,
    muted: typeof obj.muted === 'boolean' ? obj.muted : false,
    fodderFailStreak: sanitizeNonNegInt(obj.fodderFailStreak, 0),
    fodderTotal: sanitizeNonNegInt(obj.fodderTotal, 0),
    logs,
  };
}

export interface ForgeAttemptResult {
  nextState: ForgeState;
  outcome: ForgeOutcome;
  fromLevel: number;
  toLevel: number;
  successGrade?: ForgeSuccessGrade;
  bonusTicketGranted: boolean;
  logEntry: ForgeLogEntry;
}

/** Classify a successful forge into normal vs. great (+10+ breakthroughs or risky-tier crits). */
export function classifyForgeSuccess(
  fromLevel: number,
  toLevel: number,
  rule: ForgeTierRule,
  roll: number
): ForgeSuccessGrade {
  if (toLevel >= 10) return 'great';
  if (fromLevel >= 6 && rule.successRate < 1 && roll < rule.successRate * GREAT_SUCCESS_CRIT_SHARE) {
    return 'great';
  }
  return 'normal';
}

/** Execute one enhancement roll using classic +0..+15 probabilities and fail penalties. */
export function attemptForge(
  state: ForgeState,
  rng: () => number = Math.random,
  now = Date.now()
): ForgeAttemptResult {
  const fromLevel = Math.max(0, Math.min(MAX_FORGE_LEVEL, state.level));
  if (fromLevel >= MAX_FORGE_LEVEL) {
    const noopLog: ForgeLogEntry = {
      id: `fg-${now}-${state.attempts}`,
      ts: now,
      isFodder: false,
      weaponId: state.weaponId,
      fromLevel,
      toLevel: fromLevel,
      outcome: 'success',
    };
    return {
      nextState: state,
      outcome: 'success',
      fromLevel,
      toLevel: fromLevel,
      bonusTicketGranted: false,
      logEntry: noopLog,
    };
  }

  const rule = getForgeTierRule(fromLevel);
  const roll = rng();
  const succeeded = roll < rule.successRate;

  let outcome: ForgeOutcome = 'success';
  let toLevel = fromLevel;
  let successGrade: ForgeSuccessGrade | undefined;
  let bonusTicketGranted = false;
  let tickets = state.protectionTickets;
  let protectedCount = state.protectedCount;
  let shatterCount = state.shatterCount;
  let successCount = state.successCount;
  let failCount = state.failCount;

  if (succeeded) {
    outcome = 'success';
    toLevel = fromLevel + 1;
    successCount += 1;
    successGrade = classifyForgeSuccess(fromLevel, toLevel, rule, roll);
    if (successGrade === 'great' && tickets < MAX_PROTECTION_TICKETS) {
      tickets += 1;
      bonusTicketGranted = true;
    }
  } else {
    failCount += 1;
    if (rule.failPenalty === 'downgrade') {
      outcome = 'downgrade';
      toLevel = Math.max(0, fromLevel - 1);
    } else if (rule.failPenalty === 'shatter') {
      if (state.useProtection && tickets > 0) {
        outcome = 'protected';
        tickets -= 1;
        protectedCount += 1;
        toLevel = 10;
      } else {
        outcome = 'shattered';
        shatterCount += 1;
        toLevel = 0;
      }
    } else {
      outcome = 'downgrade';
      toLevel = fromLevel;
    }
  }

  const attempts = state.attempts + 1;
  const logEntry: ForgeLogEntry = {
    id: `fg-${now}-${attempts}`,
    ts: now,
    isFodder: false,
    weaponId: state.weaponId,
    fromLevel,
    toLevel,
    outcome,
    ...(successGrade ? { successGrade } : {}),
  };

  const nextState: ForgeState = {
    ...state,
    level: toLevel,
    maxLevelEver: Math.max(state.maxLevelEver, toLevel),
    attempts,
    successCount,
    failCount,
    protectedCount,
    shatterCount,
    protectionTickets: tickets,
    logs: [logEntry, ...state.logs].slice(0, MAX_FORGE_LOGS),
  };

  return { nextState, outcome, fromLevel, toLevel, successGrade, bonusTicketGranted, logEntry };
}

/** Independent fodder weapon roll (40% success) to track failure streaks without risking main weapon. */
export function attemptFodderForge(
  state: ForgeState,
  rng: () => number = Math.random,
  now = Date.now()
): { nextState: ForgeState; succeeded: boolean; logEntry: ForgeLogEntry } {
  const succeeded = rng() < FODDER_SUCCESS_RATE;
  const fodderTotal = state.fodderTotal + 1;
  const fodderFailStreak = succeeded ? 0 : state.fodderFailStreak + 1;
  const logEntry: ForgeLogEntry = {
    id: `fod-${now}-${fodderTotal}`,
    ts: now,
    isFodder: true,
    weaponId: state.weaponId,
    fromLevel: 10,
    toLevel: succeeded ? 11 : 0,
    outcome: succeeded ? 'success' : 'shattered',
  };

  return {
    succeeded,
    logEntry,
    nextState: {
      ...state,
      fodderTotal,
      fodderFailStreak,
      logs: [logEntry, ...state.logs].slice(0, MAX_FORGE_LOGS),
    },
  };
}

export function refillProtectionTickets(state: ForgeState, add = DEFAULT_PROTECTION_TICKETS): ForgeState {
  const safeAdd = Math.max(0, Math.floor(add));
  return {
    ...state,
    protectionTickets: Math.min(MAX_PROTECTION_TICKETS, state.protectionTickets + safeAdd),
  };
}

export function resetForgeStats(state: ForgeState): ForgeState {
  return {
    ...state,
    level: 0,
    maxLevelEver: 0,
    attempts: 0,
    successCount: 0,
    failCount: 0,
    protectedCount: 0,
    shatterCount: 0,
    protectionTickets: DEFAULT_PROTECTION_TICKETS,
    fodderFailStreak: 0,
    fodderTotal: 0,
    logs: [],
  };
}

export async function loadForgeState(): Promise<ForgeState> {
  const saved = await storageGet<unknown>(FORGE_STORAGE_KEY);
  return sanitizeForgeState(saved);
}

export async function saveForgeState(state: ForgeState): Promise<void> {
  await storageSet(FORGE_STORAGE_KEY, state);
}

export interface ForgeFireworkQuota {
  largeCount: number;
  smallCount: number;
}

export type ForgeFireworkStyle = 'chrysanthemum' | 'willow' | 'peony';

export interface ForgeFireworkBurstSpec {
  size: 'large' | 'small';
  xRatio: number;
  yRatio: number;
  radiusPx: number;
  sparkCount: number;
  delayMs: number;
  paletteIndex: number;
  style: ForgeFireworkStyle;
}

const FIREWORK_STYLES: readonly ForgeFireworkStyle[] = ['chrysanthemum', 'willow', 'peony'];

/** Determine allowed large and small aerial firework bursts by enhancement level & success grade. */
export function getForgeFireworkQuota(
  toLevel: number,
  grade: ForgeSuccessGrade
): ForgeFireworkQuota {
  const safeLv = Math.max(1, Math.min(MAX_FORGE_LEVEL, Math.floor(toLevel)));
  if (grade === 'normal') {
    if (safeLv <= 3) return { largeCount: 0, smallCount: 2 };
    if (safeLv <= 6) return { largeCount: 1, smallCount: 2 };
    return { largeCount: 1, smallCount: 3 };
  }
  if (safeLv <= 9) return { largeCount: 2, smallCount: 3 };
  if (safeLv <= 12) return { largeCount: 3, smallCount: 4 };
  if (safeLv <= 14) return { largeCount: 4, smallCount: 5 };
  return { largeCount: 5, smallCount: 6 };
}

/** Generate organically scattered firework bursts with randomized sizes, positions & styles within tier quota. */
export function generateForgeFireworkBursts(
  toLevel: number,
  grade: ForgeSuccessGrade,
  rng: () => number = Math.random
): ForgeFireworkBurstSpec[] {
  const quota = getForgeFireworkQuota(toLevel, grade);
  const specs: ForgeFireworkBurstSpec[] = [];
  const sizes: Array<'large' | 'small'> = [
    ...Array.from({ length: quota.largeCount }, () => 'large' as const),
    ...Array.from({ length: quota.smallCount }, () => 'small' as const),
  ];

  for (let idx = 0; idx < sizes.length; idx += 1) {
    const size = sizes[idx];
    const isLarge = size === 'large';
    const minDist = isLarge ? 0.18 : 0.13;

    let bestX = 0.14 + rng() * 0.72;
    let bestY = 0.1 + rng() * 0.66;
    let bestNearest = -1;

    for (let attempt = 0; attempt < 6; attempt += 1) {
      const cx = attempt === 0 ? bestX : 0.14 + rng() * 0.72;
      const cy = attempt === 0 ? bestY : 0.1 + rng() * 0.66;
      let nearest = Infinity;
      for (const prev of specs) {
        const d = Math.hypot(cx - prev.xRatio, cy - prev.yRatio);
        if (d < nearest) nearest = d;
      }
      if (nearest >= minDist) {
        bestX = cx;
        bestY = cy;
        break;
      }
      if (nearest > bestNearest) {
        bestNearest = nearest;
        bestX = cx;
        bestY = cy;
      }
    }

    const radiusPx = isLarge ? 62 + rng() * 42 : 30 + rng() * 24;
    const sparkCount = isLarge
      ? 32 + Math.floor(rng() * 15)
      : 16 + Math.floor(rng() * 9);
    const delayMs = idx === 0 ? 0 : Math.round(90 + rng() * 460);
    const paletteIndex = Math.floor(rng() * 5);
    const style = FIREWORK_STYLES[Math.floor(rng() * FIREWORK_STYLES.length)];

    specs.push({
      size,
      xRatio: Number(bestX.toFixed(4)),
      yRatio: Number(bestY.toFixed(4)),
      radiusPx: Math.round(radiusPx),
      sparkCount,
      delayMs,
      paletteIndex,
      style,
    });
  }

  return specs;
}
