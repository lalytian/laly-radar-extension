import { storageGet, storageSet } from '../../lib/cache';
import type {
  ForgeLogEntry,
  ForgeOutcome,
  ForgeState,
  ForgeSuccessGrade,
  ForgeTierRule,
  ForgeWeaponId,
  ForgeWeaponMeta,
} from './types';

export const FORGE_STORAGE_KEY = 'laly_radar_game_forge_v1';
export const MAX_FORGE_LEVEL = 15;
export const DEFAULT_PROTECTION_TICKETS = 5;
export const MAX_PROTECTION_TICKETS = 20;
export const MAX_FORGE_LOGS = 12;
export const FODDER_SUCCESS_RATE = 0.4;
export const GREAT_SUCCESS_CRIT_SHARE = 0.35;

export const FORGE_WEAPONS: readonly ForgeWeaponMeta[] = [
  {
    id: 'starfall',
    names: { zh: '流光星陨刀', en: 'Starfall Katana' },
    subtitles: { zh: '经典太刀 · 炽焰流光', en: 'Classic Katana · Meteor Glow' },
    baseAttack: 420,
    accentHex: '#e11d48',
  },
  {
    id: 'shadowless',
    names: { zh: '无影剑·艾雷诺', en: 'Shadowless Blade' },
    subtitles: { zh: '传说短剑 · 无形剑影', en: 'Mythic Shortsword · Phantom' },
    baseAttack: 460,
    accentHex: '#0284c7',
  },
  {
    id: 'apophis',
    names: { zh: '魔剑·阿波菲斯', en: 'Apophis Greatsword' },
    subtitles: { zh: '暗夜巨剑 · 邪龙战意', en: 'Dark Greatsword · Abyssal' },
    baseAttack: 520,
    accentHex: '#7c3aed',
  },
  {
    id: 'cyberblade',
    names: { zh: '赛博光刃 MK-IV', en: 'Cyber Blade MK-IV' },
    subtitles: { zh: '等离子高频锋刃', en: 'High-Frequency Plasma Edge' },
    baseAttack: 480,
    accentHex: '#059669',
  },
  {
    id: 'frostmourne',
    names: { zh: '霜之哀伤', en: 'Frostmourne' },
    subtitles: { zh: '凛冬符文重剑', en: 'Runeblade of Winter' },
    baseAttack: 540,
    accentHex: '#2563eb',
  },
];

const WEAPON_MAP: Record<ForgeWeaponId, ForgeWeaponMeta> = FORGE_WEAPONS.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<ForgeWeaponId, ForgeWeaponMeta>
);

export function getForgeWeapon(id: ForgeWeaponId): ForgeWeaponMeta {
  return WEAPON_MAP[id] ?? FORGE_WEAPONS[0];
}

const ENHANCE_RULES: readonly ForgeTierRule[] = [
  { level: 0, successRate: 1.0, failPenalty: 'none' },
  { level: 1, successRate: 1.0, failPenalty: 'none' },
  { level: 2, successRate: 1.0, failPenalty: 'none' },
  { level: 3, successRate: 1.0, failPenalty: 'none' },
  { level: 4, successRate: 1.0, failPenalty: 'none' },
  { level: 5, successRate: 1.0, failPenalty: 'none' },
  { level: 6, successRate: 0.8, failPenalty: 'downgrade' },
  { level: 7, successRate: 0.7, failPenalty: 'downgrade' },
  { level: 8, successRate: 0.6, failPenalty: 'downgrade' },
  { level: 9, successRate: 0.5, failPenalty: 'downgrade' },
  { level: 10, successRate: 0.4, failPenalty: 'shatter' },
  { level: 11, successRate: 0.32, failPenalty: 'shatter' },
  { level: 12, successRate: 0.25, failPenalty: 'shatter' },
  { level: 13, successRate: 0.18, failPenalty: 'shatter' },
  { level: 14, successRate: 0.12, failPenalty: 'shatter' },
];

/** Return success probability and failure penalty for attempting (level -> level + 1). */
export function getForgeTierRule(level: number): ForgeTierRule {
  const safe = Math.max(0, Math.floor(level));
  if (safe >= MAX_FORGE_LEVEL) {
    return { level: MAX_FORGE_LEVEL, successRate: 0, failPenalty: 'none' };
  }
  return ENHANCE_RULES[safe];
}

export function computeWeaponPower(weapon: ForgeWeaponMeta, level: number): number {
  const safe = Math.max(0, Math.min(MAX_FORGE_LEVEL, Math.floor(level)));
  const bonus = safe * 0.22 + (safe > 10 ? (safe - 10) * 0.18 : 0);
  return Math.round(weapon.baseAttack * (1 + bonus));
}

export function getForgeGlowTier(level: number): {
  label: string;
  color: string;
  bg: string;
} {
  if (level >= 15) {
    return { label: 'MYTHIC +15', color: '#be123c', bg: 'rgba(244, 63, 94, 0.14)' };
  }
  if (level >= 13) {
    return { label: 'BLAZING', color: '#c2410c', bg: 'rgba(249, 115, 22, 0.14)' };
  }
  if (level >= 10) {
    return { label: 'RADIANT', color: '#b45309', bg: 'rgba(245, 158, 11, 0.14)' };
  }
  if (level >= 7) {
    return { label: 'TEMPERED', color: '#0369a1', bg: 'rgba(14, 165, 233, 0.14)' };
  }
  return { label: 'STANDARD', color: 'var(--accent)', bg: 'var(--soft)' };
}

export interface ForgeVisualTier {
  tier: 'raw' | 'steel' | 'mithril' | 'radiant' | 'blazing' | 'mythic';
  scale: number;
  bladeStops: [string, string, string];
  edgeStroke: string;
  guardColor: string;
  gemColor: string;
  tileBg: string;
  tileBorder: string;
  auraColor: string;
  sparkColors: [string, string, string];
  showGuardWings: boolean;
  showBladeRunes: boolean;
  showFlameFins: boolean;
  showDivineHalo: boolean;
  isDarkTile: boolean;
}

/** Return progressive material, size, ornament, and celebration palette across +0..+15. */
export function getForgeVisualTier(level: number, accentHex = '#e11d48'): ForgeVisualTier {
  const safe = Math.max(0, Math.min(MAX_FORGE_LEVEL, Math.floor(level)));
  if (safe >= 14) {
    return {
      tier: 'mythic',
      scale: 1.13,
      bladeStops: ['#fef9c3', '#f43f5e', '#7e22ce'],
      edgeStroke: '#fde047',
      guardColor: '#facc15',
      gemColor: '#38bdf8',
      tileBg: 'radial-gradient(circle at 50% 45%, #3b0764 0%, #1e0836 68%, #0d031c 100%)',
      tileBorder: '#f43f5e',
      auraColor: 'rgba(250, 204, 21, 0.48)',
      sparkColors: ['#facc15', '#f43f5e', '#c084fc'],
      showGuardWings: true,
      showBladeRunes: true,
      showFlameFins: true,
      showDivineHalo: true,
      isDarkTile: true,
    };
  }
  if (safe >= 11) {
    return {
      tier: 'blazing',
      scale: 1.07,
      bladeStops: ['#ffedd5', '#f97316', '#991b1b'],
      edgeStroke: '#fdba74',
      guardColor: '#f59e0b',
      gemColor: '#f43f5e',
      tileBg: 'radial-gradient(circle at 50% 45%, #431407 0%, #270b06 70%, #140503 100%)',
      tileBorder: '#ea580c',
      auraColor: 'rgba(249, 115, 22, 0.4)',
      sparkColors: ['#fb923c', '#facc15', '#ef4444'],
      showGuardWings: true,
      showBladeRunes: true,
      showFlameFins: true,
      showDivineHalo: false,
      isDarkTile: true,
    };
  }
  if (safe >= 9) {
    return {
      tier: 'radiant',
      scale: 1.01,
      bladeStops: ['#fef3c7', '#fbbf24', '#b45309'],
      edgeStroke: '#fde68a',
      guardColor: '#d97706',
      gemColor: accentHex,
      tileBg: 'radial-gradient(circle at 50% 45%, #fffbeb 0%, #fef3c7 68%, #fde68a 100%)',
      tileBorder: '#d97706',
      auraColor: 'rgba(245, 158, 11, 0.34)',
      sparkColors: ['#f59e0b', '#fde047', '#fb7185'],
      showGuardWings: true,
      showBladeRunes: true,
      showFlameFins: false,
      showDivineHalo: false,
      isDarkTile: false,
    };
  }
  if (safe >= 6) {
    return {
      tier: 'mithril',
      scale: 0.94,
      bladeStops: ['#e0f2fe', '#38bdf8', '#1d4ed8'],
      edgeStroke: '#bae6fd',
      guardColor: '#2563eb',
      gemColor: '#22d3ee',
      tileBg: 'radial-gradient(circle at 50% 45%, #f0f9ff 0%, #e0f2fe 70%, #bae6fd 100%)',
      tileBorder: '#0284c7',
      auraColor: 'rgba(14, 165, 233, 0.28)',
      sparkColors: ['#38bdf8', '#818cf8', '#facc15'],
      showGuardWings: true,
      showBladeRunes: false,
      showFlameFins: false,
      showDivineHalo: false,
      isDarkTile: false,
    };
  }
  if (safe >= 3) {
    return {
      tier: 'steel',
      scale: 0.86,
      bladeStops: ['#f8fafc', '#94a3b8', '#475569'],
      edgeStroke: '#e2e8f0',
      guardColor: '#0f766e',
      gemColor: accentHex,
      tileBg: 'radial-gradient(circle at 50% 45%, #f8fafc 0%, #f1f5f9 72%, #e2e8f0 100%)',
      tileBorder: '#0891b2',
      auraColor: 'rgba(6, 182, 212, 0.2)',
      sparkColors: ['#2dd4bf', '#38bdf8', '#fde047'],
      showGuardWings: false,
      showBladeRunes: false,
      showFlameFins: false,
      showDivineHalo: false,
      isDarkTile: false,
    };
  }
  return {
    tier: 'raw',
    scale: 0.78,
    bladeStops: ['#cbd5e1', '#64748b', '#334155'],
    edgeStroke: '#94a3b8',
    guardColor: '#475569',
    gemColor: '#64748b',
    tileBg: 'var(--bg)',
    tileBorder: 'var(--line)',
    auraColor: 'rgba(16, 185, 129, 0.14)',
    sparkColors: ['#34d399', '#fbbf24', '#60a5fa'],
    showGuardWings: false,
    showBladeRunes: false,
    showFlameFins: false,
    showDivineHalo: false,
    isDarkTile: false,
  };
}

export interface ForgeCastConfig {
  durationMs: number;
  tier: ForgeVisualTier['tier'];
  barGradient: string;
  barColor: string;
  trackBg: string;
  fxLevel: 0 | 1 | 2 | 3 | 4 | 5;
  hasShimmer: boolean;
  hasFlicker: boolean;
  hasTremble: boolean;
  hasSparks: boolean;
  hasFireworks: boolean;
  fxColors: [string, string, string];
}

export const FORGE_CAST_DURATION_MS: readonly number[] = [
  320, 380, 440, 520, 600, 700, 850, 1000, 1180, 1380, 1650, 1950, 2250, 2600, 3000,
];

/** Return progressive cast duration, bar palette, and cumulative VFX tiers for attempting level -> level + 1. */
export function getForgeCastConfig(level: number): ForgeCastConfig {
  const safe = Math.max(0, Math.min(MAX_FORGE_LEVEL - 1, Math.floor(level)));
  const durationMs = FORGE_CAST_DURATION_MS[safe] ?? 3000;
  if (safe >= 13) {
    return {
      durationMs,
      tier: 'mythic',
      barGradient: 'linear-gradient(90deg, #c084fc 0%, #f43f5e 52%, #facc15 100%)',
      barColor: '#be185d',
      trackBg: 'rgba(192, 132, 252, 0.16)',
      fxLevel: 5,
      hasShimmer: true,
      hasFlicker: true,
      hasTremble: true,
      hasSparks: true,
      hasFireworks: true,
      fxColors: ['#c084fc', '#f43f5e', '#facc15'],
    };
  }
  if (safe >= 11) {
    return {
      durationMs,
      tier: 'blazing',
      barGradient: 'linear-gradient(90deg, #fb923c 0%, #e11d48 100%)',
      barColor: '#c2410c',
      trackBg: 'rgba(249, 115, 22, 0.16)',
      fxLevel: 4,
      hasShimmer: true,
      hasFlicker: true,
      hasTremble: true,
      hasSparks: true,
      hasFireworks: false,
      fxColors: ['#fb923c', '#f43f5e', '#fde047'],
    };
  }
  if (safe >= 9) {
    return {
      durationMs,
      tier: 'radiant',
      barGradient: 'linear-gradient(90deg, #fbbf24 0%, #d97706 100%)',
      barColor: '#b45309',
      trackBg: 'rgba(245, 158, 11, 0.16)',
      fxLevel: 3,
      hasShimmer: true,
      hasFlicker: true,
      hasTremble: true,
      hasSparks: false,
      hasFireworks: false,
      fxColors: ['#fbbf24', '#f59e0b', '#fef08a'],
    };
  }
  if (safe >= 6) {
    return {
      durationMs,
      tier: 'mithril',
      barGradient: 'linear-gradient(90deg, #3b82f6 0%, #6366f1 100%)',
      barColor: '#1d4ed8',
      trackBg: 'rgba(59, 130, 246, 0.15)',
      fxLevel: 2,
      hasShimmer: true,
      hasFlicker: true,
      hasTremble: false,
      hasSparks: false,
      hasFireworks: false,
      fxColors: ['#60a5fa', '#818cf8', '#bae6fd'],
    };
  }
  if (safe >= 3) {
    return {
      durationMs,
      tier: 'steel',
      barGradient: 'linear-gradient(90deg, #06b6d4 0%, #0284c7 100%)',
      barColor: '#0369a1',
      trackBg: 'rgba(6, 182, 212, 0.15)',
      fxLevel: 1,
      hasShimmer: true,
      hasFlicker: false,
      hasTremble: false,
      hasSparks: false,
      hasFireworks: false,
      fxColors: ['#38bdf8', '#22d3ee', '#e0f2fe'],
    };
  }
  return {
    durationMs,
    tier: 'raw',
    barGradient: 'linear-gradient(90deg, #10b981 0%, #059669 100%)',
    barColor: '#047857',
    trackBg: 'rgba(16, 185, 129, 0.15)',
    fxLevel: 0,
    hasShimmer: false,
    hasFlicker: false,
    hasTremble: false,
    hasSparks: false,
    hasFireworks: false,
    fxColors: ['#34d399', '#10b981', '#a7f3d0'],
  };
}

export const DEFAULT_FORGE_STATE: ForgeState = {
  weaponId: 'starfall',
  level: 0,
  maxLevelEver: 0,
  attempts: 0,
  successCount: 0,
  failCount: 0,
  protectedCount: 0,
  shatterCount: 0,
  protectionTickets: DEFAULT_PROTECTION_TICKETS,
  useProtection: true,
  fastMode: false,
  muted: false,
  fodderFailStreak: 0,
  fodderTotal: 0,
  logs: [],
};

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
      : 'starfall';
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
