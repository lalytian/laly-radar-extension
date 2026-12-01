import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bomb,
  Check,
  Coins,
  Flag,
  Gem,
  Lock,
  Maximize2,
  Pickaxe,
  Plus,
  Radar,
  RotateCcw,
  Shield,
  Shuffle,
  Skull,
  Sparkles,
  Unlock,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import type { Lang } from '../../types/radar';
import {
  generateForgeFireworkBursts,
  type ForgeFireworkBurstSpec,
} from './forgeEngine';
import { ForgeFireworksCanvas } from './ForgeFireworksCanvas';
import {
  ABSOLUTE_MAX_MINES_GRID,
  DEFAULT_GOLD_MINES_STATE,
  EMERGENCY_BAILOUT_AMOUNT,
  EMERGENCY_BAILOUT_THRESHOLD,
  GOLD_MINES_LEVELS,
  MIN_MINES_BET,
  cashOutMinesRound,
  claimMinesBailout,
  computeDebtProfitTax,
  computeFlipDebtInterest,
  computeMinesMultiplier,
  getMinesBoardLayout,
  getMinesLevelTier,
  loadGoldMinesState,
  resetGoldMinesState,
  revealMinesTile,
  saveGoldMinesState,
  startMinesRound,
  toggleMinesLevelLock,
  updateMinesConfig,
} from './goldMinesEngine';
import {
  closeGameAudio,
  playMinesBoomSound,
  playMinesCashoutSound,
  playMinesEventSound,
  playMinesRevealSound,
} from './sound';
import type { GoldMinesEventKind, GoldMinesState } from './types';

interface GoldMinesGameProps {
  lang: Lang;
}

const EVENT_SHORT_TAG: Record<Lang, Record<GoldMinesEventKind, string>> = {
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

const COPY: Record<
  Lang,
  {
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
> = {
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
      playing: (safeCount, safeLeft) =>
        `${safeCount} cleared · ${safeLeft} safe tiles left`,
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

function renderEventIcon(kind: GoldMinesEventKind, compact: boolean) {
  const cls = compact ? 'h-3 w-3' : 'h-3.5 w-3.5';
  switch (kind) {
    case 'inspect':
      return <Radar className={cls} style={{ color: '#0284c7' }} />;
    case 'remove_mine':
      return <Check className={cls} style={{ color: '#059669' }} />;
    case 'add_bonus':
      return <Shield className={cls} style={{ color: '#0d9488' }} />;
    case 'mutate_board':
      return <Shuffle className={cls} style={{ color: '#7c3aed' }} />;
    case 'super_lucky':
      return <Sparkles className={cls} style={{ color: '#e11d48' }} />;
    case 'super_unlucky':
      return <Skull className={cls} style={{ color: '#991b1b' }} />;
  }
}

export const GoldMinesGame: React.FC<GoldMinesGameProps> = ({ lang }) => {
  const copy = COPY[lang];
  const [state, setState] = useState<GoldMinesState>(DEFAULT_GOLD_MINES_STATE);
  const [viewportWidth, setViewportWidth] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerWidth : 360
  );
  const [shaking, setShaking] = useState(false);
  const [fireworksFx, setFireworksFx] = useState<{
    key: number;
    bursts: ForgeFireworkBurstSpec[];
    grade: 'normal' | 'great';
  } | null>(null);

  const stateRef = useRef<GoldMinesState>(state);
  stateRef.current = state;
  const fxSeqRef = useRef(0);
  const shakeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fwTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let cancelled = false;
    void loadGoldMinesState().then((loaded) => {
      if (cancelled) return;
      setState(loaded);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onResize = () => setViewportWidth(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    return () => {
      if (shakeTimerRef.current !== null) clearTimeout(shakeTimerRef.current);
      if (fwTimerRef.current !== null) clearTimeout(fwTimerRef.current);
      closeGameAudio();
    };
  }, []);

  const persistState = useCallback((next: GoldMinesState) => {
    stateRef.current = next;
    setState(next);
    void saveGoldMinesState(next);
  }, []);

  const launchFireworks = useCallback((grade: 'normal' | 'great', levelHint = 10) => {
    const key = ++fxSeqRef.current;
    const bursts = generateForgeFireworkBursts(levelHint, grade);
    setFireworksFx({ key, bursts, grade });
    if (fwTimerRef.current !== null) clearTimeout(fwTimerRef.current);
    fwTimerRef.current = setTimeout(() => {
      fwTimerRef.current = null;
      setFireworksFx(null);
    }, 1550);
  }, []);

  const triggerShake = useCallback(() => {
    setShaking(true);
    if (shakeTimerRef.current !== null) clearTimeout(shakeTimerRef.current);
    shakeTimerRef.current = setTimeout(() => {
      shakeTimerRef.current = null;
      setShaking(false);
    }, 360);
  }, []);

  const handleStartRound = () => {
    const next = startMinesRound(stateRef.current, viewportWidth);
    if (next === stateRef.current) return;
    persistState(next);
    if (!next.muted) {
      playMinesRevealSound(1);
    }
  };

  const handleTileClick = (tileIndex: number) => {
    const res = revealMinesTile(stateRef.current, tileIndex);
    if (!res.changed) return;
    persistState(res.nextState);

    if (res.shieldBlocked) {
      if (!res.nextState.muted) {
        playMinesEventSound('utility');
      }
      return;
    }

    if (res.hitMine) {
      triggerShake();
      if (!res.nextState.muted) {
        playMinesBoomSound();
      }
      return;
    }

    if (res.triggeredEvent === 'super_lucky') {
      launchFireworks('great', 14);
      if (!res.nextState.muted) {
        playMinesEventSound('lucky');
      }
    } else if (res.triggeredEvent === 'super_unlucky') {
      triggerShake();
      if (!res.nextState.muted) {
        playMinesEventSound('unlucky');
      }
    } else if (res.triggeredEvent) {
      if (!res.nextState.muted) {
        playMinesEventSound('utility');
      }
    }

    if (res.cleared) {
      launchFireworks('great', 15);
      if (!res.nextState.muted) {
        playMinesCashoutSound(res.multiplier);
      }
      return;
    }

    if (!res.triggeredEvent && !res.nextState.muted) {
      playMinesRevealSound(res.nextState.revealedIndices.length);
    }
  };

  const handleCashOut = () => {
    const res = cashOutMinesRound(stateRef.current);
    if (!res.cashed) return;
    persistState(res.nextState);
    if (!res.nextState.muted) {
      playMinesCashoutSound(res.multiplier);
    }
    if (res.leveledUpTo || res.multiplier >= 2.2) {
      launchFireworks(res.leveledUpTo || res.multiplier >= 3.5 ? 'great' : 'normal', 11);
    }
  };

  const isPlaying = state.phase === 'playing';
  const tier = getMinesLevelTier(state.level);
  const nextTier =
    state.level < GOLD_MINES_LEVELS.length ? getMinesLevelTier(state.level + 1) : null;
  const layout = getMinesBoardLayout(state.level, viewportWidth);
  const displayGrid = isPlaying ? state.gridSize : layout.effectiveGrid;
  const totalTiles = displayGrid * displayGrid;
  const activeMineCount = isPlaying ? state.mineIndices.length : Math.min(totalTiles - 1, state.mineCount);
  const safeTotal = Math.max(1, totalTiles - activeMineCount);

  const revealedSet = new Set(state.revealedIndices);
  const mineSet = new Set(state.mineIndices);
  const penaltyMineSet = new Set(state.penaltyMineIndices);
  const flaggedSet = new Set(state.flaggedMineIndices);
  const defusedSet = new Set(state.defusedMineIndices);
  const eventMap = new Map(state.eventTiles.map((e) => [e.index, e]));

  const revealedCount = state.revealedIndices.length;
  const effectiveBetPreview = Math.max(MIN_MINES_BET, Math.floor(state.bet));
  const canCashOut = isPlaying && revealedCount > 0;

  const multOpts = {
    level: state.level,
    baseMultiplier: tier.baseMultiplier,
    bonusAdd: state.bonusMultiplierAdd,
    bonusFactor: state.bonusMultiplierFactor,
    shallowCashoutStreak: state.lossStreak > 0 ? 0 : state.shallowCashoutStreak,
  };
  const currentMult =
    state.phase === 'busted'
      ? 0
      : state.phase === 'cashed' || state.phase === 'cleared'
        ? state.lastMultiplier > 0
          ? state.lastMultiplier
          : computeMinesMultiplier(totalTiles, activeMineCount, revealedCount, multOpts)
        : computeMinesMultiplier(totalTiles, activeMineCount, revealedCount, multOpts);
  const nextMult =
    isPlaying && revealedCount < safeTotal
      ? computeMinesMultiplier(totalTiles, activeMineCount, revealedCount + 1, multOpts)
      : state.phase === 'idle'
        ? computeMinesMultiplier(totalTiles, activeMineCount, 1, multOpts)
        : 0;

  const grossPotential =
    isPlaying && revealedCount > 0 ? Math.floor(state.bet * currentMult) : 0;
  const previewTax =
    grossPotential > 0 ? computeDebtProfitTax(state.chips, grossPotential) : 0;
  const netPotential = grossPotential - previewTax;
  const estNetProfit = isPlaying
    ? state.chips + netPotential - state.roundStartChips
    : state.lastNetProfit;
  const displayedNet =
    state.phase === 'idle'
      ? 0
      : isPlaying && revealedCount === 0
        ? state.chips - state.roundStartChips
        : estNetProfit;

  const formatSigned = (n: number) =>
    n > 0 ? `+${n.toLocaleString()}` : n < 0 ? `-${Math.abs(n).toLocaleString()}` : '0';

  const isDebt = state.chips < 0;
  const flipInterestFee = computeFlipDebtInterest(state.chips);
  const compactTile = displayGrid >= 8;

  const bannerText =
    state.phase === 'playing'
      ? state.lastEventText || copy.banners.playing(revealedCount, Math.max(0, safeTotal - revealedCount))
      : state.phase === 'cashed'
        ? copy.banners.cashed(state.lastPayout, state.roundSpent, state.lastNetProfit, currentMult, state.lastInterestTax)
        : state.phase === 'cleared'
          ? copy.banners.cleared(state.lastPayout, state.roundSpent, state.lastNetProfit, currentMult, state.lastInterestTax)
          : state.phase === 'busted'
            ? copy.banners.busted(state.roundSpent, state.lastNetProfit, state.lastPenaltyPaid)
            : state.lastEventText || copy.banners.idle;

  return (
    <div data-testid="gold-mines-game" className="p-3 pb-14 space-y-2 min-w-0">
      {fireworksFx && (
        <div
          data-testid="mines-page-fireworks"
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-50 !mt-0 overflow-hidden"
        >
          <ForgeFireworksCanvas
            triggerKey={fireworksFx.key}
            bursts={fireworksFx.bursts}
            grade={fireworksFx.grade}
          />
        </div>
      )}

      {/* Top HUD: Chips / Debt + Level Badge + Lock + Controls */}
      <div className="!mt-0 flex flex-wrap items-center justify-between gap-1.5">
        <div className="flex flex-wrap items-center gap-1 min-w-0">
          <span
            className="laly-badge font-bold tabular-nums"
            style={{
              background: isDebt ? 'var(--danger-bg)' : '#fef3c7',
              border: `1px solid ${isDebt ? 'var(--danger-fg)' : '#f59e0b'}`,
              color: isDebt ? 'var(--danger-fg)' : '#92400e',
            }}
          >
            {isDebt ? (
              <AlertTriangle className="h-3 w-3 shrink-0" />
            ) : (
              <Coins className="h-3 w-3 shrink-0" />
            )}
            <span>{isDebt ? copy.debtLabel : copy.chipsLabel}:</span>
            <strong data-testid="mines-chips">{state.chips.toLocaleString()}</strong>
          </span>

          <span
            data-testid="mines-level-badge"
            className="laly-badge laly-badge-accent tabular-nums"
          >
            Lv.{state.level} {tier.names[lang]} · {copy.baseMultPrefix}{' '}
            {tier.baseMultiplier.toFixed(2)}x
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            data-testid="mines-lock-btn"
            aria-pressed={state.levelLocked}
            title={copy.pinTitle}
            onClick={() => persistState(toggleMinesLevelLock(stateRef.current))}
            className="inline-flex h-6 items-center gap-1 rounded-md border px-1.5 text-[10px] font-semibold cursor-pointer transition-colors"
            style={{
              background: state.levelLocked ? '#285a40' : 'var(--bg)',
              borderColor: state.levelLocked ? '#285a40' : 'var(--line)',
              color: state.levelLocked ? '#fffefa' : 'var(--ink)',
            }}
          >
            {state.levelLocked ? (
              <Lock className="h-3 w-3 shrink-0" />
            ) : (
              <Unlock className="h-3 w-3 shrink-0" />
            )}
            <span>{state.levelLocked ? copy.pinnedLevel(state.lockedLevel) : copy.pinLevel}</span>
          </button>

          {state.chips <= EMERGENCY_BAILOUT_THRESHOLD && !isPlaying && (
            <button
              type="button"
              data-testid="mines-bailout-btn"
              onClick={() => persistState(claimMinesBailout(stateRef.current))}
              className="inline-flex h-6 items-center gap-0.5 rounded-md border px-1.5 text-[10px] font-bold cursor-pointer"
              style={{
                background: 'var(--soft)',
                borderColor: 'var(--accent)',
                color: 'var(--accent)',
              }}
            >
              <Plus className="h-2.5 w-2.5" />
              <span>{copy.bailoutBtn}</span>
            </button>
          )}

          <button
            type="button"
            data-testid="mines-mute-btn"
            onClick={() => persistState({ ...stateRef.current, muted: !stateRef.current.muted })}
            title={state.muted ? copy.unmuteTitle : copy.muteTitle}
            aria-label={state.muted ? copy.unmuteTitle : copy.muteTitle}
            className="inline-flex h-6 w-6 items-center justify-center rounded-md border cursor-pointer"
            style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--muted)' }}
          >
            {state.muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            data-testid="mines-reset-btn"
            disabled={isPlaying}
            onClick={() => {
              if (shakeTimerRef.current !== null) {
                clearTimeout(shakeTimerRef.current);
                shakeTimerRef.current = null;
              }
              if (fwTimerRef.current !== null) {
                clearTimeout(fwTimerRef.current);
                fwTimerRef.current = null;
              }
              setShaking(false);
              setFireworksFx(null);
              persistState(resetGoldMinesState(stateRef.current));
            }}
            title={copy.resetTitle}
            aria-label={copy.resetTitle}
            className="inline-flex h-6 w-6 items-center justify-center rounded-md border cursor-pointer disabled:opacity-50"
            style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--muted)' }}
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Level Progress + Width-Cap Expand Prompt */}
      <div className="flex flex-wrap items-center justify-between gap-1 text-[10.5px]" style={{ color: 'var(--muted)' }}>
        <span className="tabular-nums">
          {nextTier
            ? copy.nextLevelHint(nextTier.level, Math.max(0, nextTier.minChips - state.chips))
            : copy.maxLevelHint}
        </span>
        <span className="tabular-nums font-medium">
          {copy.gridInfo(displayGrid, tier.eventCount, tier.penaltyMines)}
        </span>
      </div>

      {layout.widthCapped && (
        <div
          data-testid="mines-width-hint"
          className="flex items-start gap-1.5 rounded-lg border px-2 py-1 text-[10.5px] leading-snug"
          style={{
            background: 'var(--blue-bg)',
            borderColor: '#93c5fd',
            color: 'var(--blue-fg)',
          }}
        >
          <Maximize2 className="mt-0.5 h-3 w-3 shrink-0" />
          <span>
            {copy.widthCapHint(
              Math.round(viewportWidth),
              layout.effectiveGrid,
              state.level,
              layout.targetGrid,
              layout.requiredWidthPx
            )}
          </span>
        </div>
      )}

      {isDebt && (
        <div
          data-testid="mines-debt-bar"
          className="flex items-start gap-1.5 rounded-lg border px-2 py-1 text-[10.5px] font-semibold leading-snug"
          style={{
            background: 'var(--danger-bg)',
            borderColor: 'var(--danger-fg)',
            color: 'var(--danger-fg)',
          }}
        >
          <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
          <span>{copy.debtBarText(flipInterestFee, state.totalInterestPaid)}</span>
        </div>
      )}

      {/* Main Board & Live Multiplier Card */}
      <div
        className={`rounded-xl border p-2 space-y-1.5 transition-all ${
          shaking ? 'laly-forge-shake' : ''
        }`}
        style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
      >
        <div className="grid grid-cols-3 gap-1.5 text-center">
          <div
            className="rounded-lg border px-1.5 py-1"
            style={{ background: 'var(--bg)', borderColor: 'var(--line)' }}
          >
            <div className="text-[10px]" style={{ color: 'var(--muted)' }}>
              {copy.currentMultLabel}
            </div>
            <div
              data-testid="mines-multiplier"
              className="text-[13px] font-extrabold tabular-nums"
              style={{
                color:
                  state.phase === 'busted'
                    ? 'var(--danger-fg)'
                    : currentMult > 1
                      ? '#b45309'
                      : 'var(--ink)',
              }}
            >
              {currentMult.toFixed(2)}x
            </div>
          </div>

          <div
            className="rounded-lg border px-1.5 py-1"
            style={{ background: 'var(--bg)', borderColor: 'var(--line)' }}
          >
            <div className="text-[10px]" style={{ color: 'var(--muted)' }}>
              {copy.nextMultLabel}
            </div>
            <div
              data-testid="mines-next-multiplier"
              className="text-[13px] font-bold tabular-nums"
              style={{ color: nextMult > 0 ? 'var(--accent)' : 'var(--muted)' }}
            >
              {nextMult > 0 ? `${nextMult.toFixed(2)}x` : '—'}
            </div>
          </div>

          <div
            className="rounded-lg border px-1.5 py-1"
            style={{ background: 'var(--bg)', borderColor: 'var(--line)' }}
          >
            <div className="text-[10px]" style={{ color: 'var(--muted)' }}>
              {copy.payoutLabel}
            </div>
            <div
              data-testid="mines-potential-payout"
              className="text-[13px] font-extrabold tabular-nums"
              style={{
                color:
                  displayedNet > 0
                    ? '#15803d'
                    : displayedNet < 0
                      ? 'var(--danger-fg)'
                      : 'var(--muted)',
              }}
            >
              {formatSigned(displayedNet)}
            </div>
          </div>
        </div>

        {/* Active Round Buff Pills */}
        {isPlaying && state.activeBuffs.length > 0 && (
          <div data-testid="mines-buffs" className="flex flex-wrap items-center gap-1">
            {state.activeBuffs.map((b, idx) => (
              <span
                key={`${b.kind}-${idx}`}
                className="laly-badge"
                style={{
                  background: b.kind === 'shield' ? '#ccfbf1' : '#f3e8ff',
                  border: `1px solid ${b.kind === 'shield' ? '#14b8a6' : '#a855f7'}`,
                  color: b.kind === 'shield' ? '#0f766e' : '#6b21a8',
                }}
              >
                {b.kind === 'shield' ? (
                  <Shield className="h-2.5 w-2.5 shrink-0" />
                ) : (
                  <Shuffle className="h-2.5 w-2.5 shrink-0" />
                )}
                <span>
                  {b.kind === 'shield'
                    ? copy.shieldBuff(b.remainingSteps)
                    : copy.mutateBuff(b.remainingSteps)}
                </span>
              </span>
            ))}
          </div>
        )}

        {/* Dynamic NxN Minefield Grid (4x4..10x10) */}
        <div
          data-testid="mines-board"
          data-phase={state.phase}
          data-grid-size={displayGrid}
          className="grid"
          style={{
            gridTemplateColumns: `repeat(${displayGrid}, minmax(0, 1fr))`,
            gap: displayGrid >= 9 ? '3px' : displayGrid >= 6 ? '4px' : '6px',
          }}
        >
          {Array.from({ length: totalTiles }, (_, idx) => {
            const isRevealed = revealedSet.has(idx);
            const isMine = mineSet.has(idx);
            const isPenalty = penaltyMineSet.has(idx);
            const isFlagged = flaggedSet.has(idx);
            const isDefused = defusedSet.has(idx);
            const eventTile = eventMap.get(idx);
            const roundEnded =
              state.phase === 'cashed' || state.phase === 'busted' || state.phase === 'cleared';
            const isHitMine = state.phase === 'busted' && state.hitMineIndex === idx;
            const showGhostMine = roundEnded && isMine && !isHitMine && !isFlagged;
            const showGhostSafe = roundEnded && !isMine && !isRevealed && !isDefused;

            const isTriggeredEvent = Boolean(isRevealed && eventTile?.triggered);
            const tileState = isHitMine
              ? 'mine-hit'
              : isFlagged
                ? 'flagged'
                : isDefused
                  ? 'defused'
                  : isTriggeredEvent
                    ? eventTile?.kind === 'super_lucky'
                      ? 'event-lucky'
                      : eventTile?.kind === 'super_unlucky'
                        ? 'event-unlucky'
                        : 'event-util'
                    : isRevealed
                      ? 'safe'
                      : showGhostMine
                        ? isPenalty
                          ? 'mine-penalty-reveal'
                          : 'mine-reveal'
                        : showGhostSafe
                          ? 'safe-reveal'
                          : 'hidden';

            const canClick = isPlaying && !isRevealed && !isFlagged;

            return (
              <button
                key={idx}
                type="button"
                data-testid={`mines-tile-${idx}`}
                data-tile-state={tileState}
                disabled={!canClick}
                onClick={() => handleTileClick(idx)}
                aria-label={`Tile ${idx + 1}`}
                className={`aspect-square relative flex flex-col items-center justify-center rounded-md border transition-all ${
                  canClick
                    ? 'cursor-pointer hover:-translate-y-0.5 hover:border-[#d97706] active:scale-95'
                    : 'cursor-default'
                } ${isRevealed ? 'laly-mine-flip' : isHitMine ? 'laly-mine-boom' : ''}`}
                style={{
                  background: isHitMine
                    ? isPenalty
                      ? '#fee2e2'
                      : 'var(--danger-bg)'
                    : isFlagged
                      ? '#ffedd5'
                      : isDefused
                        ? '#d1fae5'
                        : isTriggeredEvent
                          ? eventTile?.kind === 'super_lucky'
                            ? 'linear-gradient(135deg, #ffe4e6 0%, #fef08a 100%)'
                            : eventTile?.kind === 'super_unlucky'
                              ? '#f3e8ff'
                              : '#e0f2fe'
                          : isRevealed
                            ? 'linear-gradient(135deg, #fef3c7 0%, #fde68a 100%)'
                            : showGhostMine
                              ? isPenalty
                                ? 'rgba(185, 28, 28, 0.16)'
                                : 'rgba(239, 68, 68, 0.1)'
                              : showGhostSafe
                                ? 'rgba(16, 185, 129, 0.08)'
                                : 'var(--bg)',
                  borderColor: isHitMine
                    ? 'var(--danger-fg)'
                    : isFlagged
                      ? '#ea580c'
                      : isDefused
                        ? '#059669'
                        : isTriggeredEvent
                          ? eventTile?.kind === 'super_lucky'
                            ? '#e11d48'
                            : eventTile?.kind === 'super_unlucky'
                              ? '#7e22ce'
                              : '#0284c7'
                          : isRevealed
                            ? '#d97706'
                            : showGhostMine
                              ? 'rgba(220, 38, 38, 0.35)'
                              : 'var(--line)',
                  opacity: showGhostMine || showGhostSafe ? 0.65 : 1,
                }}
              >
                {isHitMine || showGhostMine ? (
                  <>
                    <Bomb
                      className={compactTile ? 'h-3 w-3' : 'h-4 w-4'}
                      style={{ color: isPenalty ? '#991b1b' : 'var(--danger-fg)' }}
                    />
                    {isPenalty && (
                      <span
                        className="absolute top-0.5 right-0.5 inline-flex items-center justify-center rounded-full p-0.5"
                        style={{ background: '#991b1b', color: '#fde047' }}
                      >
                        <Zap className="h-2 w-2" />
                      </span>
                    )}
                  </>
                ) : isFlagged ? (
                  <Flag
                    className={compactTile ? 'h-3 w-3' : 'h-4 w-4'}
                    style={{ color: '#ea580c' }}
                  />
                ) : isDefused ? (
                  <Check
                    className={compactTile ? 'h-3 w-3' : 'h-4 w-4'}
                    style={{ color: '#059669' }}
                  />
                ) : isTriggeredEvent && eventTile ? (
                  <span className="flex flex-col items-center leading-none">
                    {renderEventIcon(eventTile.kind, compactTile)}
                    {displayGrid <= 7 && (
                      <span className="text-[8px] font-extrabold mt-0.5">
                        {EVENT_SHORT_TAG[lang][eventTile.kind]}
                      </span>
                    )}
                  </span>
                ) : isRevealed ? (
                  <Gem
                    className={compactTile ? 'h-3 w-3' : 'h-4 w-4'}
                    style={{ color: '#b45309' }}
                  />
                ) : showGhostSafe && eventTile ? (
                  renderEventIcon(eventTile.kind, true)
                ) : showGhostSafe ? (
                  <Sparkles
                    className={compactTile ? 'h-2.5 w-2.5' : 'h-3.5 w-3.5'}
                    style={{ color: 'var(--accent)' }}
                  />
                ) : (
                  <span
                    className="h-1.5 w-1.5 rounded-full"
                    style={{ background: isPlaying ? '#d97706' : 'var(--line)', opacity: 0.6 }}
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* Status / Event Feedback Banner */}
        <div
          data-testid="mines-banner"
          className="rounded-lg px-2.5 py-1.5 text-[11px] font-semibold"
          style={{
            background:
              state.phase === 'busted'
                ? 'var(--danger-bg)'
                : state.phase === 'cashed' || state.phase === 'cleared'
                  ? '#fef3c7'
                  : 'var(--bg)',
            border:
              state.phase === 'cashed' || state.phase === 'cleared'
                ? '1px solid #f59e0b'
                : undefined,
            color:
              state.phase === 'busted'
                ? 'var(--danger-fg)'
                : state.phase === 'cashed' || state.phase === 'cleared'
                  ? '#92400e'
                  : 'var(--muted)',
          }}
        >
          {bannerText}
        </div>

        {/* Action Button */}
        {isPlaying ? (
          <button
            type="button"
            data-testid="mines-cashout-btn"
            disabled={!canCashOut}
            onClick={handleCashOut}
            className="w-full inline-flex h-8 items-center justify-center gap-1.5 rounded-lg px-2.5 text-[11.5px] font-bold cursor-pointer hover:opacity-95 disabled:opacity-60 disabled:cursor-not-allowed"
            style={{
              backgroundColor: canCashOut ? '#d97706' : 'var(--bg)',
              backgroundImage: canCashOut
                ? 'linear-gradient(90deg, #d97706 0%, #ea580c 100%)'
                : 'none',
              border: !canCashOut ? '1px solid var(--line)' : '1px solid #d97706',
              color: canCashOut ? '#fffefa' : 'var(--muted)',
            }}
          >
            <Coins className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">
              {canCashOut
                ? copy.cashoutBtn(netPotential, estNetProfit)
                : copy.pickOneHint}
            </span>
          </button>
        ) : (
          <button
            type="button"
            data-testid="mines-start-btn"
            onClick={handleStartRound}
            className="w-full inline-flex h-8 items-center justify-center gap-1.5 rounded-lg px-2.5 text-[11.5px] font-bold cursor-pointer transition-opacity hover:opacity-92"
            style={{ background: '#285a40', color: '#fffefa' }}
          >
            <Pickaxe className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">
              {copy.startBtn} (-{effectiveBetPreview.toLocaleString()})
            </span>
          </button>
        )}

        {/* Level-Scaled Mine & Bet Presets */}
        <div className="space-y-1 pt-0.5 text-[10.5px]">
          <div className="flex flex-wrap items-center gap-1">
            <span style={{ color: 'var(--muted)' }}>{copy.minesLabel}:</span>
            {tier.minePresets.map((m) => (
              <button
                key={m}
                type="button"
                data-testid={`mines-count-${m}`}
                disabled={isPlaying}
                onClick={() => persistState(updateMinesConfig(stateRef.current, { mineCount: m }))}
                className={`laly-chip !py-0.5 !px-1.5 !text-[10.5px] tabular-nums ${
                  state.mineCount === m ? 'active' : ''
                } disabled:opacity-50`}
              >
                {m}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1">
            <span style={{ color: 'var(--muted)' }}>{copy.betLabel}:</span>
            {tier.betPresets.map((b) => (
              <button
                key={b}
                type="button"
                data-testid={`mines-bet-${b}`}
                disabled={isPlaying}
                onClick={() => persistState(updateMinesConfig(stateRef.current, { bet: b }))}
                className={`laly-chip !py-0.5 !px-2 !text-[10.5px] tabular-nums ${
                  state.bet === b ? 'active' : ''
                } disabled:opacity-50`}
              >
                {b.toLocaleString()}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom 3-Stat Strip */}
      <div className="grid grid-cols-3 gap-1.5">
        <div
          className="rounded-lg border px-2 py-1 text-center"
          style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
        >
          <div className="text-[10px]" style={{ color: 'var(--muted)' }}>
            {copy.bestMultLabel}
          </div>
          <div data-testid="mines-best-mult" className="text-[13px] font-bold tabular-nums">
            {state.bestMultiplier.toFixed(2)}x
          </div>
        </div>
        <div
          className="rounded-lg border px-2 py-1 text-center"
          style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
        >
          <div className="text-[10px]" style={{ color: 'var(--muted)' }}>
            {copy.winBustLabel}
          </div>
          <div className="text-[13px] font-bold tabular-nums">
            {state.wins}/{state.busts}
          </div>
        </div>
        <div
          className="rounded-lg border px-2 py-1 text-center"
          style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
        >
          <div className="text-[10px]" style={{ color: 'var(--muted)' }}>
            {copy.interestPaidLabel}
          </div>
          <div
            data-testid="mines-interest-paid"
            className="text-[13px] font-bold tabular-nums"
            style={{ color: state.totalInterestPaid > 0 ? 'var(--danger-fg)' : 'var(--ink)' }}
          >
            {state.totalInterestPaid.toLocaleString()}
          </div>
        </div>
      </div>
    </div>
  );
};
