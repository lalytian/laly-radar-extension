import type { Lang } from '../../types/radar';
import { MERIT_PER_POINT } from './gameEconomy';
import type { GameMallSubTab } from './types';

export interface GameMallCopy {
  pointsLabel: string;
  meritLabel: string;
  chipsLabel: string;
  debtTag: string;
  tabs: Record<GameMallSubTab, string>;
  meritTitle: string;
  meritRate: string;
  convertiblePrefix: string;
  convertAllBtn: string;
  minesTitle: string;
  minesPlayingNotice: string;
  goMinesBtn: string;
  debtBanner: (debt: number, lockLimit: number) => string;
  repayAllBtn: string;
  repay100Btn: string;
  depositLabel: string;
  withdrawLabel: string;
  allBtn: string;
  woodfishWorkshopTitle: string;
  malletWorkshopTitle: string;
  ownedTag: string;
  lockedPrevTag: (prevLv: number) => string;
  upgradeBtn: (price: number) => string;
  perTap: (n: number) => string;
  critInfo: (pct: number, mult: number) => string;
  sellTitle: string;
  sellMinHint: (lv: number) => string;
  sellBtn: string;
  cannotSellText: string;
  blanksTitle: string;
  stockLabel: (n: number) => string;
  buyBlankBtn: (price: number) => string;
  ticketsTitle: string;
  dailyClaimBtn: string;
  dailyClaimedBtn: string;
  buyTicketBtn: (price: number) => string;
  msgInsufficient: string;
  msgConverted: (pts: number) => string;
  msgDeposited: (n: number) => string;
  msgWithdrawn: (n: number) => string;
  msgRepaid: (n: number) => string;
  msgUpgraded: string;
  msgBlankBought: (name: string) => string;
  msgWeaponSold: (pts: number) => string;
  msgDailyClaimed: (n: number) => string;
  msgTicketBought: (name: string) => string;
}

export const GAME_MALL_COPY: Record<Lang, GameMallCopy> = {
  zh: {
    pointsLabel: '商城积分',
    meritLabel: '待兑功德',
    chipsLabel: '寻宝筹码',
    debtTag: '欠账',
    tabs: {
      exchange: '功德与筹码',
      woodfish: '木鱼工坊',
      forge: '铁匠铺',
    },
    meritTitle: '木鱼功德兑换积分',
    meritRate: `汇率 ${MERIT_PER_POINT} 功德 = 1 积分（无每日上限）`,
    convertiblePrefix: '当前可兑：',
    convertAllBtn: '全部兑换',
    minesTitle: '翻金寻宝筹码台（1:1 双向）',
    minesPlayingNotice: '寻宝对局进行中，结算本局后方可兑换筹码或还债。',
    goMinesBtn: '前往寻宝',
    debtBanner: (debt, lockLimit) =>
      `当前欠账 ${debt.toLocaleString()} 筹码，已锁定提现；请赚取积分 1:1 偿还（达到 ${lockLimit.toLocaleString()} 将禁止开局）。`,
    repayAllBtn: '积分还债',
    repay100Btn: '还 100',
    depositLabel: '积分换筹码 (1:1)',
    withdrawLabel: '筹码兑积分 (1:1)',
    allBtn: '全部',
    woodfishWorkshopTitle: '木鱼材质升级 (Lv.1~5)',
    malletWorkshopTitle: '木槌暴击升级 (Lv.1~5)',
    ownedTag: '已拥有',
    lockedPrevTag: (prevLv) => `需先升 Lv.${prevLv}`,
    upgradeBtn: (price) => `${price.toLocaleString()} 分升级`,
    perTap: (n) => `+${n} 功德/敲`,
    critInfo: (pct, mult) => (pct > 0 ? `暴击 ${pct}% · ${mult}×` : '无暴击'),
    sellTitle: '当前武器回收估值',
    sellMinHint: (lv) => `至少强化至 +${lv} 可回收（重置为免费练习木剑）`,
    sellBtn: '出售换积分',
    cannotSellText: '未达可售等级',
    blanksTitle: '武器胚子购买（铁匠铺专属材料）',
    stockLabel: (n) => `库存 x${n}`,
    buyBlankBtn: (price) => `${price.toLocaleString()} 分购买`,
    ticketsTitle: '分级保护券（每日免费 + 商城扩充）',
    dailyClaimBtn: '每日免费领 +2 初级券',
    dailyClaimedBtn: '今日已领免费券',
    buyTicketBtn: (price) => `${price.toLocaleString()} 分购 1 张`,
    msgInsufficient: '积分不足，请先敲木鱼或强化武器赚取积分',
    msgConverted: (pts) => `已兑换 +${pts.toLocaleString()} 积分`,
    msgDeposited: (n) => `已存入 ${n.toLocaleString()} 寻宝筹码`,
    msgWithdrawn: (n) => `已提取 ${n.toLocaleString()} 积分`,
    msgRepaid: (n) => `已偿还 ${n.toLocaleString()} 欠账筹码`,
    msgUpgraded: '升级成功，效果已立即生效',
    msgBlankBought: (name) => `已购入「${name}」胚子 x1`,
    msgWeaponSold: (pts) => `武器出售成功，获得 +${pts.toLocaleString()} 积分`,
    msgDailyClaimed: (n) => `已领取今日免费初级保护券 +${n}`,
    msgTicketBought: (name) => `已购入「${name}」x1`,
  },
  en: {
    pointsLabel: 'Mall Points',
    meritLabel: 'Pending Merit',
    chipsLabel: 'Mines Chips',
    debtTag: 'Debt',
    tabs: {
      exchange: 'Exchange',
      woodfish: 'Woodfish',
      forge: 'Blacksmith',
    },
    meritTitle: 'Convert Woodfish Merit',
    meritRate: `Rate: ${MERIT_PER_POINT} Merit = 1 Pt (No daily cap)`,
    convertiblePrefix: 'Convertible: ',
    convertAllBtn: 'Convert All',
    minesTitle: 'Gold Mines Chips Desk (1:1)',
    minesPlayingNotice: 'Finish the active Gold Mines round before moving chips or repaying debt.',
    goMinesBtn: 'Open Mines',
    debtBanner: (debt, lockLimit) =>
      `In debt (${debt.toLocaleString()} chips). Withdrawals locked; repay 1:1 with points (locked at ${lockLimit.toLocaleString()}).`,
    repayAllBtn: 'Repay Debt',
    repay100Btn: 'Repay 100',
    depositLabel: 'Points → Chips (1:1)',
    withdrawLabel: 'Chips → Points (1:1)',
    allBtn: 'All',
    woodfishWorkshopTitle: 'Woodfish Upgrades (Lv.1–5)',
    malletWorkshopTitle: 'Mallet Crit Upgrades (Lv.1–5)',
    ownedTag: 'Owned',
    lockedPrevTag: (prevLv) => `Need Lv.${prevLv}`,
    upgradeBtn: (price) => `Upgrade ${price.toLocaleString()}`,
    perTap: (n) => `+${n} merit/tap`,
    critInfo: (pct, mult) => (pct > 0 ? `${pct}% crit · ${mult}×` : 'No crit'),
    sellTitle: 'Anvil Weapon Appraisal',
    sellMinHint: (lv) => `Reach +${lv} to sell (resets anvil to free Wooden Sword)`,
    sellBtn: 'Sell for Points',
    cannotSellText: 'Too low to sell',
    blanksTitle: 'Weapon Blanks Shop',
    stockLabel: (n) => `Stock x${n}`,
    buyBlankBtn: (price) => `Buy ${price.toLocaleString()}`,
    ticketsTitle: 'Tiered Protection Tickets',
    dailyClaimBtn: 'Claim Daily +2 Basic',
    dailyClaimedBtn: 'Daily Claimed',
    buyTicketBtn: (price) => `Buy 1 (${price.toLocaleString()})`,
    msgInsufficient: 'Not enough points. Tap Woodfish or sell forged blades!',
    msgConverted: (pts) => `Converted +${pts.toLocaleString()} pts`,
    msgDeposited: (n) => `Deposited ${n.toLocaleString()} chips`,
    msgWithdrawn: (n) => `Withdrew ${n.toLocaleString()} pts`,
    msgRepaid: (n) => `Repaid ${n.toLocaleString()} debt`,
    msgUpgraded: 'Upgrade unlocked!',
    msgBlankBought: (name) => `Bought ${name} blank x1`,
    msgWeaponSold: (pts) => `Sold blade for +${pts.toLocaleString()} pts`,
    msgDailyClaimed: (n) => `Claimed +${n} daily free Basic ticket`,
    msgTicketBought: (name) => `Bought ${name} x1`,
  },
};
