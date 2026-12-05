import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Coins,
  Lock,
  Maximize2,
  Shield,
  Shuffle,
  Store,
  Unlock,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { Lang } from '../../types/radar';
import { useGameSession } from '../game-platform/useGameSession';
import { generateForgeFireworkBursts, type ForgeFireworkBurstSpec } from './forgeEngine';
import { ForgeFireworksCanvas } from './ForgeFireworksCanvas';
import {
  GOLD_MINES_LEVELS,
  MINES_DEBT_LOCK_THRESHOLD,
  MIN_MINES_BET,
  cashOutMinesRound,
  computeDebtProfitTax,
  computeFlipDebtInterest,
  computeMinesMultiplier,
  getMinesBoardLayout,
  getMinesLevelTier,
  revealMinesTile,
  startMinesRound,
  toggleMinesLevelLock,
  updateMinesConfig,
} from './goldMinesEngine';
import { GOLD_MINES_COPY } from './goldMinesCopy';
import { GoldMinesControls, GoldMinesStatsStrip } from './GoldMinesControls';
import { GoldMinesGrid } from './GoldMinesGrid';
import {
  playMinesBoomSound,
  playMinesCashoutSound,
  playMinesEventSound,
  playMinesRevealSound,
} from './sound';
import type { GoldMinesState } from './types';

interface GoldMinesGameProps {
  lang: Lang;
  onOpenMall?: () => void;
}

export const GoldMinesGame: React.FC<GoldMinesGameProps> = ({ lang, onOpenMall }) => {
  const copy = GOLD_MINES_COPY[lang];
  const { state, stateRef, updateState } = useGameSession<GoldMinesState>('gold-mines');
  const [viewportWidth, setViewportWidth] = useState<number>(() =>
    typeof window !== 'undefined' ? Math.max(280, window.innerWidth || 360) : 360
  );
  const [shaking, setShaking] = useState(false);
  const [fireworksFx, setFireworksFx] = useState<{
    key: number;
    bursts: ForgeFireworkBurstSpec[];
    grade: 'normal' | 'great';
  } | null>(null);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const fxSeqRef = useRef(0);
  const shakeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fwTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const el = containerRef.current;
    if (el && typeof ResizeObserver === 'function') {
      const measure = () => {
        const w = el.clientWidth > 0 ? el.clientWidth : window.innerWidth;
        const next = Math.max(280, Math.round(w || 360));
        setViewportWidth((prev) => (Math.abs(prev - next) <= 1 ? prev : next));
      };
      measure();
      const observer = new ResizeObserver(measure);
      observer.observe(el);
      return () => observer.disconnect();
    }
    const onResize = () => setViewportWidth(Math.max(280, window.innerWidth || 360));
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    return () => {
      if (shakeTimerRef.current !== null) clearTimeout(shakeTimerRef.current);
      if (fwTimerRef.current !== null) clearTimeout(fwTimerRef.current);
    };
  }, []);

  const persistImmediate = useCallback(
    (next: GoldMinesState) => {
      updateState(next, { immediate: true });
    },
    [updateState]
  );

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
    persistImmediate(next);
    if (!next.muted) {
      playMinesRevealSound(1);
    }
  };

  const handleTileClick = useCallback(
    (tileIndex: number) => {
      const res = revealMinesTile(stateRef.current, tileIndex);
      if (!res.changed) return;
      const isTerminal = res.hitMine || res.cleared;
      updateState(res.nextState, isTerminal ? { immediate: true } : undefined);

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
    },
    [launchFireworks, stateRef, triggerShake, updateState]
  );

  const handleCashOut = () => {
    const res = cashOutMinesRound(stateRef.current);
    if (!res.cashed) return;
    persistImmediate(res.nextState);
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
  const isDebtLocked = state.chips <= MINES_DEBT_LOCK_THRESHOLD && !isPlaying;
  const flipInterestFee = computeFlipDebtInterest(state.chips);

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
    <div ref={containerRef} data-testid="gold-mines-game" className="p-3 pb-14 space-y-2 min-w-0">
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
            onClick={() => persistImmediate(toggleMinesLevelLock(stateRef.current))}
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

          {onOpenMall && (
            <button
              type="button"
              data-testid="mines-open-mall-btn"
              onClick={onOpenMall}
              className="inline-flex h-6 items-center gap-0.5 rounded-md border px-1.5 text-[10px] font-bold cursor-pointer"
              style={{
                background: isDebt ? 'rgba(220, 38, 38, 0.1)' : 'var(--soft)',
                borderColor: isDebt ? '#dc2626' : 'var(--accent)',
                color: isDebt ? '#dc2626' : 'var(--accent)',
              }}
            >
              <Store className="h-3 w-3 shrink-0" />
              <span>
                {isDebt
                  ? lang === 'zh'
                    ? '积分还债'
                    : 'Repay Debt'
                  : lang === 'zh'
                    ? '换筹码'
                    : 'Mall Chips'}
              </span>
            </button>
          )}

          <button
            type="button"
            data-testid="mines-mute-btn"
            onClick={() => persistImmediate({ ...stateRef.current, muted: !stateRef.current.muted })}
            title={state.muted ? copy.unmuteTitle : copy.muteTitle}
            aria-label={state.muted ? copy.unmuteTitle : copy.muteTitle}
            className="inline-flex h-6 w-6 items-center justify-center rounded-md border cursor-pointer"
            style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--muted)' }}
          >
            {state.muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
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

        <GoldMinesGrid
          lang={lang}
          state={state}
          displayGrid={displayGrid}
          totalTiles={totalTiles}
          onTileClick={handleTileClick}
        />

        <GoldMinesControls
          lang={lang}
          copy={copy}
          state={state}
          tier={tier}
          isPlaying={isPlaying}
          canCashOut={canCashOut}
          isDebtLocked={isDebtLocked}
          netPotential={netPotential}
          estNetProfit={estNetProfit}
          effectiveBetPreview={effectiveBetPreview}
          bannerText={bannerText}
          onCashOut={handleCashOut}
          onStartRound={handleStartRound}
          onOpenMall={onOpenMall}
          onUpdateConfig={(patch) => persistImmediate(updateMinesConfig(stateRef.current, patch))}
        />
      </div>

      <GoldMinesStatsStrip copy={copy} state={state} />
    </div>
  );
};
