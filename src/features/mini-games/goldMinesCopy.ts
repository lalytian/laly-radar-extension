import type { Lang } from '../../types/radar';
import { ABSOLUTE_MAX_MINES_GRID, EMERGENCY_BAILOUT_AMOUNT } from './goldMinesEngine';
import type { GoldMinesEventKind } from './types';

export const EVENT_SHORT_TAG: Record<Lang, Record<GoldMinesEventKind, string>> = {
  zh: {
    inspect: '查',
    remove_mine: '删',
    add_bonus: '增',
    mutate_board: '改',
    super_lucky: '幸',
    super_unlucky: '厄',
  },
  en: {
    inspect: 'SCN',
    remove_mine: 'DEF',
    add_bonus: 'SHD',
    mutate_board: 'MUT',
    super_lucky: 'LUK',
    super_unlucky: 'CUR',
  },
};

export interface GoldMinesCopy {
  chipsLabel: string;
  debtLabel: string;
  bailoutBtn: string;
  muteTitle: string;
  unmuteTitle: string;
  resetTitle: string;
  baseMultPrefix: string;
  pinLevel: string;
  pinnedLevel: (lv: number) => string;
  pinTitle: string;
  nextLevelHint: (lv: number, need: number) => string;
  maxLevelHint: string;
  widthCapHint: (w: number, eff: number, lv: number, target: number, reqW: number) => string;
  debtBarText: (flipFee: number, totalPaid: number) => string;
  currentMultLabel: string;
  nextMultLabel: string;
  payoutLabel: string;
  startBtn: string;
  cashoutBtn: (payout: number, net: number) => string;
  pickOneHint: string;
  gridInfo: (grid: number, events: number, penalty: number) => string;
  minesLabel: string;
  betLabel: string;
  shieldBuff: (steps: number) => string;
  mutateBuff: (steps: number) => string;
  bestMultLabel: string;
  winBustLabel: string;
  interestPaidLabel: string;
  banners: {
    idle: string;
    playing: (safeCount: number, safeLeft: number) => string;
    cashed: (payout: number, spent: number, net: number, mult: number, tax: number) => string;
    cleared: (payout: number, spent: number, net: number, mult: number, tax: number) => string;
    busted: (spent: number, net: number, penalty: number) => string;
  };
}

export const GOLD_MINES_COPY: Record<Lang, GoldMinesCopy> = {
  zh: {
    chipsLabel: '寻宝筹码',
    debtLabel: '负债',
    bailoutBtn: `+${EMERGENCY_BAILOUT_AMOUNT} 纾困`,
    muteTitle: '静音',
    unmuteTitle: '开启音效',
    resetTitle: '重置寻宝存档',
    baseMultPrefix: '档位',
    pinLevel: '固化等级',
    pinnedLevel: (lv) => `已固化 Lv.${lv}`,
    pinTitle: '固化当前等级、地图与档位系数（亏损不降级）',
    nextLevelHint: (lv, need) => `再攒 ${need.toLocaleString()} 筹码升至 Lv.${lv}`,
    maxLevelHint: `已达最高 Lv.7（支持拉宽侧边栏至 ${ABSOLUTE_MAX_MINES_GRID}×${ABSOLUTE_MAX_MINES_GRID}）`,
    widthCapHint: (w, eff, lv, target, reqW) =>
      `当前侧边宽度 ${w}px 上限为 ${eff}×${eff}（${eff * eff}格）；Lv.${lv} 支持 ${target}×${target}，向右拉宽至 ${reqW}px+ 可展开更大地图（最高 10×10 = 100格）`,
    debtBarText: (flipFee, totalPaid) =>
      `负债中：每次翻牌扣息 -${flipFee} · 下次盈利自动抽水 25% 还息（累计已付 ${totalPaid.toLocaleString()}）`,
    currentMultLabel: '当前倍率',
    nextMultLabel: '下格倍率',
    payoutLabel: '本轮净盈亏',
    startBtn: '开始寻宝',
    cashoutBtn: (payout, net) =>
      `见好就收 · 回款 ${payout.toLocaleString()} (净${net >= 0 ? `+${net.toLocaleString()}` : net.toLocaleString()})`,
    pickOneHint: '请至少翻开 1 个安全格',
    gridInfo: (grid, events, penalty) =>
      `地图 ${grid}×${grid} (${grid * grid}格) · 事件格 ${events} · 高压雷 ${penalty}`,
    minesLabel: '炸弹数',
    betLabel: '下注额',
    shieldBuff: (steps) => `护盾 剩 ${steps} 步`,
    mutateBuff: (steps) => `改写增幅 +0.20x (${steps})`,
    bestMultLabel: '最高倍率',
    winBustLabel: '胜 / 爆',
    interestPaidLabel: '累计付息',
    banners: {
      idle: '筹码达标自动升阶，扩大地图并提升档位系数；高阶含事件格与高压赔付雷！',
      playing: (safeCount, safeLeft) => `已翻开 ${safeCount} 格 · 场上剩余 ${safeLeft} 枚安全格`,
      cashed: (payout, spent, net, mult, tax) => {
        const netStr = net >= 0 ? `净赚 +${net.toLocaleString()}` : `净亏 ${net.toLocaleString()}`;
        return tax > 0
          ? `见好就收 ${mult.toFixed(2)}x！实入 +${payout.toLocaleString()} (已扣息 -${tax.toLocaleString()}) · 投入 -${spent.toLocaleString()} · ${netStr}`
          : `见好就收 ${mult.toFixed(2)}x！回款 ${payout.toLocaleString()} · 投入 -${spent.toLocaleString()} · ${netStr}`;
      },
      cleared: (payout, spent, net, mult, tax) => {
        const netStr = net >= 0 ? `净赚 +${net.toLocaleString()}` : `净亏 ${net.toLocaleString()}`;
        return tax > 0
          ? `全盘扫空 ${mult.toFixed(2)}x！实入 +${payout.toLocaleString()} (扣息 -${tax.toLocaleString()}) · 投入 -${spent.toLocaleString()} · ${netStr}`
          : `全盘扫空大满贯！${mult.toFixed(2)}x 回款 ${payout.toLocaleString()} · 投入 -${spent.toLocaleString()} · ${netStr}`;
      },
      busted: (spent, net, penalty) =>
        penalty > 0
          ? `踩中高压赔付雷！额外赔付 -${penalty.toLocaleString()} · 本轮累计投入 -${spent.toLocaleString()} · 净亏 ${net.toLocaleString()}`
          : `轰！踩中炸弹，本轮投入 -${spent.toLocaleString()} · 净亏 ${net.toLocaleString()}`,
    },
  },
  en: {
    chipsLabel: 'Chips',
    debtLabel: 'Debt',
    bailoutBtn: `+${EMERGENCY_BAILOUT_AMOUNT} Bailout`,
    muteTitle: 'Mute',
    unmuteTitle: 'Unmute',
    resetTitle: 'Reset Gold Mines',
    baseMultPrefix: 'Tier',
    pinLevel: 'Lock Lv',
    pinnedLevel: (lv) => `Locked Lv.${lv}`,
    pinTitle: 'Lock current level, map size & tier bonus (prevents downgrade)',
    nextLevelHint: (lv, need) => `${need.toLocaleString()} more chips for Lv.${lv}`,
    maxLevelHint: `Max Lv.7 unlocked (expand side panel for up to ${ABSOLUTE_MAX_MINES_GRID}x${ABSOLUTE_MAX_MINES_GRID})`,
    widthCapHint: (w, eff, lv, target, reqW) =>
      `Panel width ${w}px caps grid at ${eff}x${eff}; Lv.${lv} supports ${target}x${target} — widen side panel to ${reqW}px+ to expand (max 10x10)`,
    debtBarText: (flipFee, totalPaid) =>
      `In Debt: -${flipFee}/flip interest · 25% profit skim repays debt (Paid: ${totalPaid.toLocaleString()})`,
    currentMultLabel: 'Multiplier',
    nextMultLabel: 'Next Tile',
    payoutLabel: 'Round Net',
    startBtn: 'Start Hunt',
    cashoutBtn: (payout, net) =>
      `Cash Out ${payout.toLocaleString()} (Net ${net >= 0 ? `+${net.toLocaleString()}` : net.toLocaleString()})`,
    pickOneHint: 'Flip at least 1 safe tile first',
    gridInfo: (grid, events, penalty) =>
      `Map ${grid}×${grid} (${grid * grid}) · ${events} Events · ${penalty} Penalty Mines`,
    minesLabel: 'Mines',
    betLabel: 'Wager',
    shieldBuff: (steps) => `Shield (${steps})`,
    mutateBuff: (steps) => `Mutate +0.20x (${steps})`,
    bestMultLabel: 'Best Mult',
    winBustLabel: 'Win / Bust',
    interestPaidLabel: 'Interest Paid',
    banners: {
      idle: 'Higher chips auto-level grid size, map capacity & wagers, unlocking event tiles!',
      playing: (safeCount, safeLeft) => `${safeCount} cleared · ${safeLeft} safe tiles left`,
      cashed: (payout, spent, net, mult, tax) => {
        const netStr = `Net ${net >= 0 ? `+${net.toLocaleString()}` : net.toLocaleString()}`;
        return tax > 0
          ? `Cashed ${mult.toFixed(2)}x! In +${payout.toLocaleString()} (-${tax.toLocaleString()} int) · Spent -${spent.toLocaleString()} · ${netStr}`
          : `Cashed ${mult.toFixed(2)}x! Return ${payout.toLocaleString()} · Spent -${spent.toLocaleString()} · ${netStr}`;
      },
      cleared: (payout, spent, net, mult, tax) => {
        const netStr = `Net ${net >= 0 ? `+${net.toLocaleString()}` : net.toLocaleString()}`;
        return tax > 0
          ? `BOARD CLEAR ${mult.toFixed(2)}x! In +${payout.toLocaleString()} (-${tax.toLocaleString()} int) · Spent -${spent.toLocaleString()} · ${netStr}`
          : `FULL BOARD CLEAR! ${mult.toFixed(2)}x Return ${payout.toLocaleString()} · Spent -${spent.toLocaleString()} · ${netStr}`;
      },
      busted: (spent, net, penalty) =>
        penalty > 0
          ? `PENALTY MINE HIT! Extra -${penalty.toLocaleString()} · Spent -${spent.toLocaleString()} · Net ${net.toLocaleString()}`
          : `BOOM! Hit a mine · Spent -${spent.toLocaleString()} · Net ${net.toLocaleString()}`,
    },
  },
};
