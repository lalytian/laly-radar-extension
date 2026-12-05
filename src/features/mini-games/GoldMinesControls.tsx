import React from 'react';
import { Coins, Pickaxe } from 'lucide-react';
import type { Lang } from '../../types/radar';
import { MINES_DEBT_LOCK_THRESHOLD, type GoldMinesLevelTier } from './goldMinesEngine';
import type { GoldMinesCopy } from './goldMinesCopy';
import type { GoldMinesState } from './types';

interface GoldMinesControlsProps {
  lang: Lang;
  copy: GoldMinesCopy;
  state: GoldMinesState;
  tier: GoldMinesLevelTier;
  isPlaying: boolean;
  canCashOut: boolean;
  isDebtLocked: boolean;
  netPotential: number;
  estNetProfit: number;
  effectiveBetPreview: number;
  bannerText: string;
  onCashOut: () => void;
  onStartRound: () => void;
  onOpenMall?: () => void;
  onUpdateConfig: (patch: { mineCount?: number; bet?: number }) => void;
}

export const GoldMinesControls: React.FC<GoldMinesControlsProps> = ({
  lang,
  copy,
  state,
  tier,
  isPlaying,
  canCashOut,
  isDebtLocked,
  netPotential,
  estNetProfit,
  effectiveBetPreview,
  bannerText,
  onCashOut,
  onStartRound,
  onOpenMall,
  onUpdateConfig,
}) => (
  <>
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
        onClick={onCashOut}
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
          {canCashOut ? copy.cashoutBtn(netPotential, estNetProfit) : copy.pickOneHint}
        </span>
      </button>
    ) : (
      <div className="space-y-1.5">
        {isDebtLocked && (
          <div
            data-testid="mines-debt-lock-banner"
            className="flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-[10.5px] font-semibold"
            style={{
              background: 'var(--danger-bg)',
              borderColor: 'var(--danger-fg)',
              color: 'var(--danger-fg)',
            }}
          >
            <span className="min-w-0">
              {lang === 'zh'
                ? `负债已达信用上限 (${MINES_DEBT_LOCK_THRESHOLD})，请先用积分还债解锁开局`
                : `Credit limit (${MINES_DEBT_LOCK_THRESHOLD}) reached. Repay debt in Game Mall.`}
            </span>
            {onOpenMall && (
              <button
                type="button"
                onClick={onOpenMall}
                className="shrink-0 rounded px-2 py-0.5 text-[10px] font-bold cursor-pointer"
                style={{ background: '#dc2626', color: '#fffefa' }}
              >
                {lang === 'zh' ? '去还债' : 'Repay'}
              </button>
            )}
          </div>
        )}
        <button
          type="button"
          data-testid="mines-start-btn"
          disabled={isDebtLocked}
          onClick={onStartRound}
          className="w-full inline-flex h-8 items-center justify-center gap-1.5 rounded-lg px-2.5 text-[11.5px] font-bold cursor-pointer transition-opacity hover:opacity-92 disabled:opacity-45 disabled:cursor-not-allowed"
          style={{ background: '#285a40', color: '#fffefa' }}
        >
          <Pickaxe className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">
            {copy.startBtn} (-{effectiveBetPreview.toLocaleString()})
          </span>
        </button>
      </div>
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
            onClick={() => onUpdateConfig({ mineCount: m })}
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
            onClick={() => onUpdateConfig({ bet: b })}
            className={`laly-chip !py-0.5 !px-2 !text-[10.5px] tabular-nums ${
              state.bet === b ? 'active' : ''
            } disabled:opacity-50`}
          >
            {b.toLocaleString()}
          </button>
        ))}
      </div>
    </div>
  </>
);

interface GoldMinesStatsStripProps {
  copy: GoldMinesCopy;
  state: GoldMinesState;
}

export const GoldMinesStatsStrip: React.FC<GoldMinesStatsStripProps> = ({ copy, state }) => (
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
);
