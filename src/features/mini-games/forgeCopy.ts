import type { Lang } from '../../types/radar';
import type { ForgeOutcome } from './types';

export const SPARKLE_PARTICLES = [
  { fx: '-34px', fy: '-28px', size: 6 },
  { fx: '34px', fy: '-26px', size: 6 },
  { fx: '-42px', fy: '2px', size: 5 },
  { fx: '42px', fy: '4px', size: 5 },
  { fx: '-24px', fy: '-42px', size: 5 },
  { fx: '24px', fy: '-40px', size: 7 },
  { fx: '-30px', fy: '30px', size: 5 },
  { fx: '30px', fy: '30px', size: 6 },
  { fx: '0px', fy: '-46px', size: 6 },
  { fx: '14px', fy: '38px', size: 5 },
] as const;

export const SHATTER_SHARDS = [
  { sx: '-34px', sy: '42px', sr: '-145deg', size: 7 },
  { sx: '32px', sy: '46px', sr: '165deg', size: 8 },
  { sx: '-22px', sy: '52px', sr: '-210deg', size: 6 },
  { sx: '18px', sy: '54px', sr: '195deg', size: 6 },
  { sx: '-44px', sy: '28px', sr: '-110deg', size: 5 },
  { sx: '44px', sy: '30px', sr: '125deg', size: 5 },
  { sx: '-8px', sy: '58px', sr: '-85deg', size: 7 },
  { sx: '8px', sy: '56px', sr: '95deg', size: 6 },
  { sx: '-28px', sy: '34px', sr: '240deg', size: 5 },
  { sx: '26px', sy: '34px', sr: '-230deg', size: 5 },
] as const;

export const BAR_SPARKS = [
  { left: '16%', bx: '-8px', by: '-16px', delay: '0s', size: 4 },
  { left: '28%', bx: '6px', by: '-18px', delay: '0.14s', size: 5 },
  { left: '41%', bx: '-5px', by: '-20px', delay: '0.28s', size: 4 },
  { left: '53%', bx: '9px', by: '-17px', delay: '0.08s', size: 5 },
  { left: '66%', bx: '-7px', by: '-19px', delay: '0.22s', size: 4 },
  { left: '78%', bx: '8px', by: '-16px', delay: '0.36s', size: 5 },
  { left: '34%', bx: '4px', by: '-15px', delay: '0.44s', size: 4 },
  { left: '72%', bx: '-6px', by: '-18px', delay: '0.52s', size: 4 },
] as const;

export const BAR_FIREWORK_CENTERS = [
  { left: '22%', top: '-4px', delay: '0s' },
  { left: '50%', top: '-6px', delay: '0.26s' },
  { left: '78%', top: '-4px', delay: '0.52s' },
] as const;

export const BAR_FIREWORK_PETALS = [
  { bx: '-15px', by: '-12px' },
  { bx: '0px', by: '-17px' },
  { bx: '15px', by: '-12px' },
  { bx: '-14px', by: '7px' },
  { bx: '14px', by: '7px' },
  { bx: '0px', by: '12px' },
] as const;

export const STAGE_ENERGY_STREAMS = [
  { left: '20%', ex: '-12px', ey: '-92px', delay: '0s', size: 6 },
  { left: '34%', ex: '-36px', ey: '-108px', delay: '0.14s', size: 7 },
  { left: '48%', ex: '-64px', ey: '-114px', delay: '0.28s', size: 6 },
  { left: '62%', ex: '-92px', ey: '-106px', delay: '0.08s', size: 7 },
  { left: '76%', ex: '-122px', ey: '-98px', delay: '0.42s', size: 6 },
  { left: '42%', ex: '-52px', ey: '-104px', delay: '0.56s', size: 6 },
  { left: '56%', ex: '-82px', ey: '-112px', delay: '0.22s', size: 6 },
  { left: '70%', ex: '-110px', ey: '-102px', delay: '0.64s', size: 6 },
] as const;

export const STAGE_DEBRIS = [
  { left: '18%', top: '30%', dx: '26px', dy: '108px', dr: '195deg', size: 8 },
  { left: '28%', top: '22%', dx: '-22px', dy: '122px', dr: '-220deg', size: 7 },
  { left: '38%', top: '34%', dx: '48px', dy: '115px', dr: '165deg', size: 9 },
  { left: '52%', top: '24%', dx: '34px', dy: '128px', dr: '-180deg', size: 7 },
  { left: '64%', top: '32%', dx: '-18px', dy: '118px', dr: '240deg', size: 8 },
  { left: '76%', top: '26%', dx: '28px', dy: '124px', dr: '-210deg', size: 7 },
  { left: '22%', top: '46%', dx: '-24px', dy: '98px', dr: '145deg', size: 8 },
  { left: '46%', top: '42%', dx: '62px', dy: '104px', dr: '-155deg', size: 9 },
  { left: '58%', top: '48%', dx: '-34px', dy: '92px', dr: '205deg', size: 7 },
  { left: '72%', top: '44%', dx: '22px', dy: '96px', dr: '-175deg', size: 8 },
  { left: '34%', top: '56%', dx: '-28px', dy: '84px', dr: '185deg', size: 7 },
  { left: '84%', top: '38%', dx: '-16px', dy: '112px', dr: '-245deg', size: 8 },
  { left: '14%', top: '38%', dx: '36px', dy: '105px', dr: '230deg', size: 7 },
  { left: '66%', top: '58%', dx: '18px', dy: '82px', dr: '-160deg', size: 7 },
] as const;

export type SwordAnimState = 'idle' | 'charging' | 'triumph' | 'shattered';

export interface ForgeCopy {
  fastMode: string;
  resetTitle: string;
  muteTitle: string;
  unmuteTitle: string;
  atkLabel: string;
  nextRateLabel: string;
  riskLabels: Record<'none' | 'downgrade' | 'shatter', string>;
  enhanceBtn: (from: number) => string;
  maxedBtn: string;
  forgingBtn: (from: number) => string;
  forgingCastLabel: (from: number, to: number) => string;
  fodderBtn: string;
  fodderStreak: (n: number) => string;
  protectionLabel: string;
  ticketsCount: (n: number) => string;
  refillBtn: string;
  maxLevelLabel: string;
  attemptsLabel: string;
  successRateStatLabel: string;
  shatterLabel: string;
  logsTitle: string;
  logsEmpty: string;
  outcomes: Record<ForgeOutcome, (from: number, to: number) => string>;
  greatOutcome: (from: number, to: number, bonusTicket: boolean) => string;
  normalToast: (to: number) => string;
  greatBadge: string;
  greatToast: (to: number) => string;
  greatSubtitle: (to: number, bonusTicket: boolean) => string;
  logGreatTag: string;
  fodderOutcome: (ok: boolean, streak: number) => string;
}

export const FORGE_COPY: Record<Lang, ForgeCopy> = {
  zh: {
    fastMode: '极速连点',
    resetTitle: '重置锻造记录',
    muteTitle: '静音',
    unmuteTitle: '开启音效',
    atkLabel: '物理/魔法攻击',
    nextRateLabel: '下级成功率',
    riskLabels: {
      none: '稳过保底',
      downgrade: '失败掉1级',
      shatter: '失败破碎归零',
    },
    enhanceBtn: (from) => `强化 +${from} → +${from + 1}`,
    maxedBtn: '已达巅峰 +15',
    forgingBtn: (from) => `蓄力淬炼 +${from + 1}…`,
    forgingCastLabel: (from, to) => `锻造充能 +${from} → +${to}`,
    fodderBtn: '砸垫子',
    fodderStreak: (n) => `垫子连碎 ${n}`,
    protectionLabel: '高强保护券（+11起防碎保底+10）',
    ticketsCount: (n) => `余 ${n} 张`,
    refillBtn: '免费领 5 张',
    maxLevelLabel: '历史最高',
    attemptsLabel: '总强化',
    successRateStatLabel: '成 / 败',
    shatterLabel: '碎装备',
    logsTitle: '近期锻造流水',
    logsEmpty: '点击下方按钮开始你的第一锤！',
    outcomes: {
      success: (from, to) => `普通成功！+${from} → +${to}`,
      downgrade: (from, to) => (from === to ? `未发生升降 (+${to})` : `强化失败，退回 +${to}`),
      protected: () => '强化失败！保护券生效，安全留在 +10',
      shattered: () => '叮嚓！装备破碎归零 (+0)',
    },
    greatOutcome: (from, to, bonusTicket) =>
      `大成功！+${from} → +${to}${bonusTicket ? '（赠保护券 +1）' : ''}`,
    normalToast: (to) => `普通成功 · +${to}`,
    greatBadge: '锻造大成功',
    greatToast: (to) => `大成功！+${to}`,
    greatSubtitle: (to, bonusTicket) => {
      const tierText = to >= 15 ? '神话登顶 · 巅峰神兵' : to >= 10 ? '高强破境' : '天选暴击';
      return bonusTicket ? `${tierText} · 赠保护券 +1` : tierText;
    },
    logGreatTag: '大成功',
    fodderOutcome: (ok, streak) =>
      ok ? '垫子意外成了！连碎清零…' : `垫子碎了！已连续碎 ${streak} 次（玄学+1）`,
  },
  en: {
    fastMode: 'Fast Mode',
    resetTitle: 'Reset forge stats',
    muteTitle: 'Mute sound',
    unmuteTitle: 'Enable sound',
    atkLabel: 'Attack Power',
    nextRateLabel: 'Success Rate',
    riskLabels: {
      none: 'Safe (+100%)',
      downgrade: 'Fail: -1 Lv',
      shatter: 'Fail: Shatters!',
    },
    enhanceBtn: (from) => `Enhance +${from} → +${from + 1}`,
    maxedBtn: 'Maxed +15',
    forgingBtn: (from) => `Forging +${from + 1}…`,
    forgingCastLabel: (from, to) => `Channeling +${from} → +${to}`,
    fodderBtn: 'Fodder Roll',
    fodderStreak: (n) => `Fodder x${n}`,
    protectionLabel: 'Protection Ticket (+11+ saves at +10)',
    ticketsCount: (n) => `${n} left`,
    refillBtn: '+5 Free',
    maxLevelLabel: 'Best',
    attemptsLabel: 'Attempts',
    successRateStatLabel: 'Win / Fail',
    shatterLabel: 'Shattered',
    logsTitle: 'Recent Forge Log',
    logsEmpty: 'Hit Enhance below to start forging!',
    outcomes: {
      success: (from, to) => `Normal Success! +${from} → +${to}`,
      downgrade: (from, to) => (from === to ? `No change (+${to})` : `Failed! Dropped to +${to}`),
      protected: () => 'Failed! Protection Ticket saved weapon at +10',
      shattered: () => 'SHATTERED! Weapon broke back to +0',
    },
    greatOutcome: (from, to, bonusTicket) =>
      `GREAT SUCCESS! +${from} → +${to}${bonusTicket ? ' (+1 Protection Ticket)' : ''}`,
    normalToast: (to) => `Normal Success · +${to}`,
    greatBadge: 'GREAT SUCCESS',
    greatToast: (to) => `GREAT! +${to}`,
    greatSubtitle: (to, bonusTicket) => {
      const tierText =
        to >= 15 ? 'Mythic Pinnacle' : to >= 10 ? 'High-Tier Breakthrough' : 'Lucky Critical';
      return bonusTicket ? `${tierText} · +1 Ticket` : tierText;
    },
    logGreatTag: 'GREAT',
    fodderOutcome: (ok, streak) =>
      ok ? 'Fodder succeeded! Streak reset.' : `Fodder broke! Fail streak ${streak}`,
  },
};
