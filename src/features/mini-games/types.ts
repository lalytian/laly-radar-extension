export type WoodenFishTone = 'crisp' | 'deep' | 'cyber';
export type WoodenFishSpeed = 'slow' | 'normal' | 'fast';
export type WoodenFishSkin = 'sandalwood' | 'classic' | 'cyber' | 'jade';

export interface WoodenFishState {
  totalCount: number;
  todayCount: number;
  todayDateKey: string;
  comboCount: number;
  bestCombo: number;
  customText: string;
  tone: WoodenFishTone;
  skin: WoodenFishSkin;
  autoEnabled: boolean;
  autoSpeed: WoodenFishSpeed;
  muted: boolean;
}

export type ForgeWeaponId =
  | 'starfall'
  | 'shadowless'
  | 'apophis'
  | 'cyberblade'
  | 'frostmourne';

export interface ForgeWeaponMeta {
  id: ForgeWeaponId;
  names: { zh: string; en: string };
  subtitles: { zh: string; en: string };
  baseAttack: number;
  accentHex: string;
}

export type ForgeFailPenalty = 'none' | 'downgrade' | 'shatter';
export type ForgeOutcome = 'success' | 'downgrade' | 'protected' | 'shattered';
export type ForgeSuccessGrade = 'normal' | 'great';

export interface ForgeTierRule {
  level: number;
  successRate: number;
  failPenalty: ForgeFailPenalty;
}

export interface ForgeLogEntry {
  id: string;
  ts: number;
  isFodder: boolean;
  weaponId: ForgeWeaponId;
  fromLevel: number;
  toLevel: number;
  outcome: ForgeOutcome;
  successGrade?: ForgeSuccessGrade;
}

export interface ForgeState {
  weaponId: ForgeWeaponId;
  level: number;
  maxLevelEver: number;
  attempts: number;
  successCount: number;
  failCount: number;
  protectedCount: number;
  shatterCount: number;
  protectionTickets: number;
  useProtection: boolean;
  fastMode: boolean;
  muted: boolean;
  fodderFailStreak: number;
  fodderTotal: number;
  logs: ForgeLogEntry[];
}

export type GoldMinesGridSize = 4 | 5 | 6 | 7 | 8 | 9 | 10;
export type GoldMinesPhase = 'idle' | 'playing' | 'cashed' | 'busted' | 'cleared';
export type GoldMinesEventKind =
  | 'inspect'
  | 'remove_mine'
  | 'add_bonus'
  | 'mutate_board'
  | 'super_lucky'
  | 'super_unlucky';

export interface GoldMinesEventTile {
  index: number;
  kind: GoldMinesEventKind;
  triggered: boolean;
}

export interface GoldMinesActiveBuff {
  kind: 'shield' | 'mutate_boost';
  remainingSteps: number;
  value: number;
}

export interface GoldMinesState {
  chips: number;
  bet: number;
  level: number;
  levelLocked: boolean;
  lockedLevel: number;
  gridSize: GoldMinesGridSize;
  mineCount: number;
  phase: GoldMinesPhase;
  mineIndices: number[];
  penaltyMineIndices: number[];
  flaggedMineIndices: number[];
  defusedMineIndices: number[];
  eventTiles: GoldMinesEventTile[];
  activeBuffs: GoldMinesActiveBuff[];
  bonusMultiplierAdd: number;
  bonusMultiplierFactor: number;
  revealedIndices: number[];
  hitMineIndex: number | null;
  roundStartChips: number;
  roundSpent: number;
  shallowCashoutStreak: number;
  lossStreak: number;
  lastPayout: number;
  lastMultiplier: number;
  lastNetProfit: number;
  lastInterestTax: number;
  lastPenaltyPaid: number;
  roundInterestPaid: number;
  totalInterestPaid: number;
  lastEventText: string;
  roundsPlayed: number;
  wins: number;
  busts: number;
  bestMultiplier: number;
  bestPayout: number;
  winStreak: number;
  bestWinStreak: number;
  muted: boolean;
}
