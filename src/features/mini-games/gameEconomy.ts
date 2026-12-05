import { storageGet, storageSet } from '../../lib/cache';
import { FORGE_WEAPONS, getForgeWeapon } from './forgeEngine';
import { syncMinesLevelFromChips } from './goldMinesEngine';
import type {
  ForgeState,
  ForgeWeaponId,
  GameWalletState,
  GoldMinesState,
  PaidForgeWeaponId,
  ProtectionTicketTier,
} from './types';
import { getLocalDateKey } from './woodenFishEngine';

export const GAME_WALLET_STORAGE_KEY = 'laly_radar_game_wallet_v1';
export const GAME_WALLET_EVENT = 'laly-game-wallet-changed';
export const MERIT_PER_POINT = 100;
export const DAILY_FREE_BASIC_TICKETS = 2;
export const MAX_TICKETS_PER_TIER = 99;

export interface WoodfishTierMeta {
  level: number;
  price: number;
  meritPerTap: number;
  names: { zh: string; en: string };
}

export interface MalletTierMeta {
  level: number;
  price: number;
  critChance: number;
  critMultiplier: number;
  names: { zh: string; en: string };
}

export const WOODFISH_TIERS: readonly WoodfishTierMeta[] = [
  { level: 1, price: 0, meritPerTap: 1, names: { zh: '朽木木鱼', en: 'Rough Woodfish' } },
  { level: 2, price: 300, meritPerTap: 2, names: { zh: '老檀木鱼', en: 'Aged Sandalwood' } },
  { level: 3, price: 1200, meritPerTap: 4, names: { zh: '金丝楠木', en: 'Golden Phoebe' } },
  { level: 4, price: 4500, meritPerTap: 8, names: { zh: '翡翠禅玉', en: 'Zen Jade' } },
  { level: 5, price: 15000, meritPerTap: 16, names: { zh: '赛博量子', en: 'Quantum Cyber' } },
];

export const MALLET_TIERS: readonly MalletTierMeta[] = [
  { level: 1, price: 0, critChance: 0, critMultiplier: 1, names: { zh: '粗木槌', en: 'Rough Mallet' } },
  { level: 2, price: 200, critChance: 0.08, critMultiplier: 2, names: { zh: '包绒硬木槌', en: 'Felt Hardwood' } },
  { level: 3, price: 900, critChance: 0.15, critMultiplier: 2.5, names: { zh: '鎏金禅槌', en: 'Gilded Zen' } },
  { level: 4, price: 3500, critChance: 0.22, critMultiplier: 3, names: { zh: '玉髓灵槌', en: 'Chalcedony' } },
  { level: 5, price: 12000, critChance: 0.3, critMultiplier: 4, names: { zh: '雷霆光槌', en: 'Thunderlight' } },
];

export const PAID_FORGE_WEAPON_IDS: readonly PaidForgeWeaponId[] = FORGE_WEAPONS.filter(
  (w): w is typeof w & { id: PaidForgeWeaponId } => w.id !== 'wooden-sword'
).map((w) => w.id);

export const TICKET_PRICES: Record<ProtectionTicketTier, number> = {
  basic: 60,
  intermediate: 320,
  advanced: 1500,
};

export const TICKET_LABELS: Record<
  ProtectionTicketTier,
  { zh: string; en: string; descZh: string; descEn: string }
> = {
  basic: {
    zh: '初级保护券',
    en: 'Basic Ticket',
    descZh: '适配 T0 练习木剑 · T1 流光星陨刀',
    descEn: 'Fits T0 Wooden Sword & T1 Starfall',
  },
  intermediate: {
    zh: '中级保护券',
    en: 'Mid Ticket',
    descZh: '适配 T2 无影剑 · T3 赛博光刃',
    descEn: 'Fits T2 Shadowless & T3 Cyber Blade',
  },
  advanced: {
    zh: '高级保护券',
    en: 'Adv Ticket',
    descZh: '适配 T4 阿波菲斯 · T5 霜之哀伤',
    descEn: 'Fits T4 Apophis & T5 Frostmourne',
  },
};

export const FORGE_BASE_SELL_VALUES: Readonly<Record<number, number>> = {
  9: 160,
  10: 240,
  11: 520,
  12: 1400,
  13: 4200,
  14: 15000,
  15: 60000,
};

export const DEFAULT_GAME_WALLET: GameWalletState = {
  points: 0,
  woodfishLevel: 1,
  malletLevel: 1,
  unconvertedMerit: 0,
  weaponBlanks: {
    starfall: 0,
    shadowless: 0,
    apophis: 0,
    cyberblade: 0,
    frostmourne: 0,
  },
  tickets: {
    basic: 2,
    intermediate: 0,
    advanced: 0,
  },
  dailyBasicClaimDate: '',
};

function sanitizeNonNegInt(val: unknown, fallback = 0, max = Number.MAX_SAFE_INTEGER): number {
  if (typeof val !== 'number' || !Number.isFinite(val) || val < 0) return fallback;
  return Math.min(max, Math.floor(val));
}

function clampTierLevel(val: unknown, maxLevel: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return 1;
  return Math.max(1, Math.min(maxLevel, Math.floor(val)));
}

/** Sanitize stored unified game wallet state. */
export function sanitizeGameWallet(raw: unknown): GameWalletState {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const rawBlanks =
    obj.weaponBlanks && typeof obj.weaponBlanks === 'object'
      ? (obj.weaponBlanks as Record<string, unknown>)
      : {};
  const rawTickets =
    obj.tickets && typeof obj.tickets === 'object'
      ? (obj.tickets as Record<string, unknown>)
      : {};

  return {
    points: sanitizeNonNegInt(obj.points, DEFAULT_GAME_WALLET.points),
    woodfishLevel: clampTierLevel(obj.woodfishLevel, WOODFISH_TIERS.length),
    malletLevel: clampTierLevel(obj.malletLevel, MALLET_TIERS.length),
    unconvertedMerit: sanitizeNonNegInt(obj.unconvertedMerit, 0),
    weaponBlanks: {
      starfall: sanitizeNonNegInt(rawBlanks.starfall, 0, 999),
      shadowless: sanitizeNonNegInt(rawBlanks.shadowless, 0, 999),
      apophis: sanitizeNonNegInt(rawBlanks.apophis, 0, 999),
      cyberblade: sanitizeNonNegInt(rawBlanks.cyberblade, 0, 999),
      frostmourne: sanitizeNonNegInt(rawBlanks.frostmourne, 0, 999),
    },
    tickets: {
      basic: sanitizeNonNegInt(rawTickets.basic, DEFAULT_GAME_WALLET.tickets.basic, MAX_TICKETS_PER_TIER),
      intermediate: sanitizeNonNegInt(rawTickets.intermediate, 0, MAX_TICKETS_PER_TIER),
      advanced: sanitizeNonNegInt(rawTickets.advanced, 0, MAX_TICKETS_PER_TIER),
    },
    dailyBasicClaimDate:
      typeof obj.dailyBasicClaimDate === 'string' ? obj.dailyBasicClaimDate.slice(0, 16) : '',
  };
}

export function getWoodfishTierMeta(level: number): WoodfishTierMeta {
  const idx = clampTierLevel(level, WOODFISH_TIERS.length) - 1;
  return WOODFISH_TIERS[idx];
}

export function getMalletTierMeta(level: number): MalletTierMeta {
  const idx = clampTierLevel(level, MALLET_TIERS.length) - 1;
  return MALLET_TIERS[idx];
}

/** Calculate merit gained on a single woodfish strike (base tier * optional mallet crit). */
export function computeWoodfishTapMerit(
  woodfishLevel: number,
  malletLevel: number,
  rng: () => number = Math.random
): { merit: number; isCrit: boolean; baseMerit: number; multiplier: number } {
  const wf = getWoodfishTierMeta(woodfishLevel);
  const ml = getMalletTierMeta(malletLevel);
  const isCrit = ml.critChance > 0 && rng() < ml.critChance;
  const multiplier = isCrit ? ml.critMultiplier : 1;
  const merit = Math.max(1, Math.round(wf.meritPerTap * multiplier));
  return {
    merit,
    isCrit,
    baseMerit: wf.meritPerTap,
    multiplier,
  };
}

export function addUnconvertedMerit(wallet: GameWalletState, meritDelta: number): GameWalletState {
  const safeDelta = Number.isFinite(meritDelta) && meritDelta > 0 ? Math.floor(meritDelta) : 0;
  if (safeDelta <= 0) return wallet;
  return {
    ...wallet,
    unconvertedMerit: wallet.unconvertedMerit + safeDelta,
  };
}

export function getConvertibleMeritPoints(wallet: GameWalletState): {
  points: number;
  consumedMerit: number;
  remainingMerit: number;
} {
  const total = Math.max(0, Math.floor(wallet.unconvertedMerit));
  const points = Math.floor(total / MERIT_PER_POINT);
  const consumedMerit = points * MERIT_PER_POINT;
  return {
    points,
    consumedMerit,
    remainingMerit: total - consumedMerit,
  };
}

/** Convert unconverted woodfish merit to Mall Points (100:1, uncapped, remainder kept). */
export function convertMeritToPoints(wallet: GameWalletState): {
  nextWallet: GameWalletState;
  pointsGained: number;
  consumedMerit: number;
} {
  const { points, consumedMerit, remainingMerit } = getConvertibleMeritPoints(wallet);
  if (points <= 0) {
    return { nextWallet: wallet, pointsGained: 0, consumedMerit: 0 };
  }
  return {
    nextWallet: {
      ...wallet,
      points: wallet.points + points,
      unconvertedMerit: remainingMerit,
    },
    pointsGained: points,
    consumedMerit,
  };
}

export function buyWoodfishUpgrade(
  wallet: GameWalletState,
  targetLevel: number
): { ok: boolean; nextWallet: GameWalletState; reason?: string } {
  const safeTarget = Math.floor(targetLevel);
  if (safeTarget <= wallet.woodfishLevel || safeTarget > WOODFISH_TIERS.length) {
    return { ok: false, nextWallet: wallet, reason: 'invalid_tier' };
  }
  if (safeTarget !== wallet.woodfishLevel + 1) {
    return { ok: false, nextWallet: wallet, reason: 'require_sequential_upgrade' };
  }
  const tier = getWoodfishTierMeta(safeTarget);
  if (wallet.points < tier.price) {
    return { ok: false, nextWallet: wallet, reason: 'insufficient_points' };
  }
  return {
    ok: true,
    nextWallet: {
      ...wallet,
      points: wallet.points - tier.price,
      woodfishLevel: safeTarget,
    },
  };
}

export function buyMalletUpgrade(
  wallet: GameWalletState,
  targetLevel: number
): { ok: boolean; nextWallet: GameWalletState; reason?: string } {
  const safeTarget = Math.floor(targetLevel);
  if (safeTarget <= wallet.malletLevel || safeTarget > MALLET_TIERS.length) {
    return { ok: false, nextWallet: wallet, reason: 'invalid_tier' };
  }
  if (safeTarget !== wallet.malletLevel + 1) {
    return { ok: false, nextWallet: wallet, reason: 'require_sequential_upgrade' };
  }
  const tier = getMalletTierMeta(safeTarget);
  if (wallet.points < tier.price) {
    return { ok: false, nextWallet: wallet, reason: 'insufficient_points' };
  }
  return {
    ok: true,
    nextWallet: {
      ...wallet,
      points: wallet.points - tier.price,
      malletLevel: safeTarget,
    },
  };
}

export function buyWeaponBlank(
  wallet: GameWalletState,
  weaponId: PaidForgeWeaponId,
  qty = 1
): { ok: boolean; nextWallet: GameWalletState; reason?: string } {
  const count = Math.max(1, Math.floor(qty));
  const meta = getForgeWeapon(weaponId);
  if (meta.id === 'wooden-sword' || meta.blankPrice <= 0) {
    return { ok: false, nextWallet: wallet, reason: 'not_purchasable' };
  }
  const totalCost = meta.blankPrice * count;
  if (wallet.points < totalCost) {
    return { ok: false, nextWallet: wallet, reason: 'insufficient_points' };
  }
  return {
    ok: true,
    nextWallet: {
      ...wallet,
      points: wallet.points - totalCost,
      weaponBlanks: {
        ...wallet.weaponBlanks,
        [weaponId]: Math.min(999, (wallet.weaponBlanks[weaponId] ?? 0) + count),
      },
    },
  };
}

export function buyProtectionTicket(
  wallet: GameWalletState,
  tier: ProtectionTicketTier,
  qty = 1
): { ok: boolean; nextWallet: GameWalletState; reason?: string } {
  const count = Math.max(1, Math.floor(qty));
  const unitPrice = TICKET_PRICES[tier];
  const current = wallet.tickets[tier] ?? 0;
  if (current >= MAX_TICKETS_PER_TIER) {
    return { ok: false, nextWallet: wallet, reason: 'ticket_cap_reached' };
  }
  const actualCount = Math.min(count, MAX_TICKETS_PER_TIER - current);
  const cost = unitPrice * actualCount;
  if (wallet.points < cost) {
    return { ok: false, nextWallet: wallet, reason: 'insufficient_points' };
  }
  return {
    ok: true,
    nextWallet: {
      ...wallet,
      points: wallet.points - cost,
      tickets: {
        ...wallet.tickets,
        [tier]: current + actualCount,
      },
    },
  };
}

export function canClaimDailyFreeBasicTickets(
  wallet: GameWalletState,
  todayKey = getLocalDateKey()
): boolean {
  return wallet.dailyBasicClaimDate !== todayKey && wallet.tickets.basic < MAX_TICKETS_PER_TIER;
}

export function claimDailyFreeBasicTickets(
  wallet: GameWalletState,
  todayKey = getLocalDateKey()
): { ok: boolean; nextWallet: GameWalletState; granted: number } {
  if (!canClaimDailyFreeBasicTickets(wallet, todayKey)) {
    return { ok: false, nextWallet: wallet, granted: 0 };
  }
  const nextCount = Math.min(MAX_TICKETS_PER_TIER, wallet.tickets.basic + DAILY_FREE_BASIC_TICKETS);
  const granted = nextCount - wallet.tickets.basic;
  return {
    ok: granted > 0,
    nextWallet: {
      ...wallet,
      tickets: {
        ...wallet.tickets,
        basic: nextCount,
      },
      dailyBasicClaimDate: todayKey,
    },
    granted,
  };
}

/** Appraise an enhanced weapon on the anvil; levels below minSellLevel return 0 to block free +6 farming. */
export function computeForgeSellValue(weaponId: ForgeWeaponId, level: number): number {
  const safeLv = Math.max(0, Math.floor(level));
  const meta = getForgeWeapon(weaponId);
  if (safeLv < meta.minSellLevel) return 0;
  const base = FORGE_BASE_SELL_VALUES[safeLv] ?? 0;
  if (base <= 0) return 0;
  return Math.max(1, Math.round(base * meta.sellMultiplier));
}

export function sellForgedWeapon(
  wallet: GameWalletState,
  forgeState: ForgeState
): {
  ok: boolean;
  nextWallet: GameWalletState;
  nextForge: ForgeState;
  pointsGained: number;
  reason?: string;
} {
  const value = computeForgeSellValue(forgeState.weaponId, forgeState.level);
  if (value <= 0) {
    return {
      ok: false,
      nextWallet: wallet,
      nextForge: forgeState,
      pointsGained: 0,
      reason: 'level_too_low',
    };
  }
  return {
    ok: true,
    nextWallet: {
      ...wallet,
      points: wallet.points + value,
    },
    nextForge: {
      ...forgeState,
      weaponId: 'wooden-sword',
      level: 0,
    },
    pointsGained: value,
  };
}

export function depositPointsToChips(
  wallet: GameWalletState,
  minesState: GoldMinesState,
  amount: number
): {
  ok: boolean;
  nextWallet: GameWalletState;
  nextMines: GoldMinesState;
  moved: number;
  reason?: string;
} {
  if (minesState.phase === 'playing') {
    return { ok: false, nextWallet: wallet, nextMines: minesState, moved: 0, reason: 'round_in_progress' };
  }
  if (minesState.chips < 0) {
    return { ok: false, nextWallet: wallet, nextMines: minesState, moved: 0, reason: 'debt_must_be_repaid_first' };
  }
  const safeAmount = Math.floor(amount);
  if (safeAmount <= 0 || wallet.points < safeAmount) {
    return { ok: false, nextWallet: wallet, nextMines: minesState, moved: 0, reason: 'insufficient_points' };
  }
  const updatedMines = syncMinesLevelFromChips({
    ...minesState,
    chips: minesState.chips + safeAmount,
  });
  return {
    ok: true,
    nextWallet: {
      ...wallet,
      points: wallet.points - safeAmount,
    },
    nextMines: updatedMines,
    moved: safeAmount,
  };
}

export function withdrawChipsToPoints(
  wallet: GameWalletState,
  minesState: GoldMinesState,
  amount: number
): {
  ok: boolean;
  nextWallet: GameWalletState;
  nextMines: GoldMinesState;
  moved: number;
  reason?: string;
} {
  if (minesState.phase === 'playing') {
    return { ok: false, nextWallet: wallet, nextMines: minesState, moved: 0, reason: 'round_in_progress' };
  }
  if (minesState.chips <= 0) {
    return { ok: false, nextWallet: wallet, nextMines: minesState, moved: 0, reason: 'no_positive_chips' };
  }
  const safeAmount = Math.floor(amount);
  if (safeAmount <= 0 || minesState.chips < safeAmount) {
    return { ok: false, nextWallet: wallet, nextMines: minesState, moved: 0, reason: 'insufficient_chips' };
  }
  const updatedMines = syncMinesLevelFromChips({
    ...minesState,
    chips: minesState.chips - safeAmount,
  });
  return {
    ok: true,
    nextWallet: {
      ...wallet,
      points: wallet.points + safeAmount,
    },
    nextMines: updatedMines,
    moved: safeAmount,
  };
}

/** Repay Gold Mines negative chip debt 1:1 with Mall Points toward 0. */
export function repayMinesDebt(
  wallet: GameWalletState,
  minesState: GoldMinesState,
  amount?: number
): {
  ok: boolean;
  nextWallet: GameWalletState;
  nextMines: GoldMinesState;
  repaid: number;
  reason?: string;
} {
  if (minesState.phase === 'playing') {
    return { ok: false, nextWallet: wallet, nextMines: minesState, repaid: 0, reason: 'round_in_progress' };
  }
  if (minesState.chips >= 0) {
    return { ok: false, nextWallet: wallet, nextMines: minesState, repaid: 0, reason: 'not_in_debt' };
  }
  const debt = Math.abs(minesState.chips);
  const requested = typeof amount === 'number' && Number.isFinite(amount) ? Math.floor(amount) : debt;
  const actual = Math.min(debt, requested, wallet.points);
  if (actual <= 0) {
    return { ok: false, nextWallet: wallet, nextMines: minesState, repaid: 0, reason: 'insufficient_points' };
  }
  const updatedMines = syncMinesLevelFromChips({
    ...minesState,
    chips: minesState.chips + actual,
  });
  return {
    ok: true,
    nextWallet: {
      ...wallet,
      points: wallet.points - actual,
    },
    nextMines: updatedMines,
    repaid: actual,
  };
}

export async function loadGameWallet(): Promise<GameWalletState> {
  const saved = await storageGet<unknown>(GAME_WALLET_STORAGE_KEY);
  return sanitizeGameWallet(saved);
}

export async function saveGameWallet(wallet: GameWalletState): Promise<void> {
  const sanitized = sanitizeGameWallet(wallet);
  await storageSet(GAME_WALLET_STORAGE_KEY, sanitized);
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    window.dispatchEvent(new CustomEvent<GameWalletState>(GAME_WALLET_EVENT, { detail: sanitized }));
  }
}

export function subscribeGameWallet(onChange: (wallet: GameWalletState) => void): () => void {
  const onCustom = (e: Event) => {
    const detail = (e as CustomEvent<GameWalletState>).detail;
    if (detail) {
      onChange(sanitizeGameWallet(detail));
    } else {
      void loadGameWallet().then(onChange);
    }
  };
  if (typeof window !== 'undefined') {
    window.addEventListener(GAME_WALLET_EVENT, onCustom);
  }
  const hasChromeStorageListener =
    typeof chrome !== 'undefined' && Boolean(chrome.storage?.onChanged?.addListener);
  const onStorageChanged = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
    if (area !== 'local' || !(GAME_WALLET_STORAGE_KEY in changes)) return;
    onChange(sanitizeGameWallet(changes[GAME_WALLET_STORAGE_KEY]?.newValue));
  };
  if (hasChromeStorageListener) {
    chrome.storage.onChanged.addListener(onStorageChanged);
  }
  return () => {
    if (typeof window !== 'undefined') {
      window.removeEventListener(GAME_WALLET_EVENT, onCustom);
    }
    if (hasChromeStorageListener) {
      chrome.storage.onChanged.removeListener(onStorageChanged);
    }
  };
}
