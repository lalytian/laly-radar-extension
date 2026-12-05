import React from 'react';
import { Flame, Hammer, Lock, Plus, RotateCcw, Shield, Sparkles, Store, Volume2, VolumeX, Zap } from 'lucide-react';
import type { Lang } from '../../types/radar';
import { FORGE_WEAPONS, type ForgeCastConfig } from './forgeEngine';
import { TICKET_LABELS, canClaimDailyFreeBasicTickets, computeForgeSellValue } from './gameEconomy';
import {
  BAR_FIREWORK_CENTERS,
  BAR_FIREWORK_PETALS,
  BAR_SPARKS,
  type ForgeCopy,
} from './forgeCopy';
import type { ForgeState, ForgeWeaponMeta, GameWalletState, PaidForgeWeaponId } from './types';

interface ForgeToolbarProps {
  lang: Lang;
  copy: ForgeCopy;
  state: ForgeState;
  wallet: GameWalletState;
  forging: boolean;
  onSelectWeapon: (item: ForgeWeaponMeta, isStarter: boolean, paidStock: number) => void;
  onToggleFast: () => void;
  onToggleMute: () => void;
  onReset: () => void;
}

export const ForgeToolbar: React.FC<ForgeToolbarProps> = React.memo(({
  lang,
  copy,
  state,
  wallet,
  forging,
  onSelectWeapon,
  onToggleFast,
  onToggleMute,
  onReset,
}) => (
  <div className="!mt-0 flex flex-wrap items-center justify-between gap-1.5">
    <div className="flex flex-wrap items-center gap-1 min-w-0">
      {FORGE_WEAPONS.map((item) => {
        const isCurrent = state.weaponId === item.id;
        const isStarter = item.id === 'wooden-sword';
        const paidStock = !isStarter ? wallet.weaponBlanks[item.id as PaidForgeWeaponId] ?? 0 : 1;
        const hasAccess = isCurrent || isStarter || paidStock > 0;
        return (
          <button
            key={item.id}
            type="button"
            data-testid={`forge-weapon-${item.id}`}
            disabled={forging}
            onClick={() => onSelectWeapon(item, isStarter, paidStock)}
            className={`laly-chip ${isCurrent ? 'active' : ''} ${!hasAccess ? 'opacity-65' : ''}`}
          >
            {!hasAccess && <Lock className="h-2.5 w-2.5 shrink-0" />}
            <span>{item.names[lang]}</span>
            {!isStarter && (
              <span className="text-[9.5px] opacity-80">
                {paidStock > 0 ? `×${paidStock}` : `${item.blankPrice}`}
              </span>
            )}
          </button>
        );
      })}
    </div>

    <div className="flex items-center gap-1 shrink-0">
      <button
        type="button"
        data-testid="forge-fast-toggle"
        aria-pressed={state.fastMode}
        onClick={onToggleFast}
        className="inline-flex h-6 items-center gap-1 rounded-md border px-1.5 text-[10.5px] font-semibold cursor-pointer transition-colors"
        style={{
          background: state.fastMode ? '#285a40' : 'var(--bg)',
          borderColor: state.fastMode ? '#285a40' : 'var(--line)',
          color: state.fastMode ? '#fffefa' : 'var(--ink)',
        }}
      >
        <Zap className="h-3 w-3" />
        <span>{copy.fastMode}</span>
      </button>
      <button
        type="button"
        data-testid="forge-mute-btn"
        onClick={onToggleMute}
        title={state.muted ? copy.unmuteTitle : copy.muteTitle}
        aria-label={state.muted ? copy.unmuteTitle : copy.muteTitle}
        className="inline-flex h-6 w-6 items-center justify-center rounded-md border cursor-pointer"
        style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--muted)' }}
      >
        {state.muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
      </button>
      <button
        type="button"
        data-testid="forge-reset-btn"
        disabled={forging}
        onClick={onReset}
        title={copy.resetTitle}
        aria-label={copy.resetTitle}
        className="inline-flex h-6 w-6 items-center justify-center rounded-md border cursor-pointer disabled:opacity-50"
        style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--muted)' }}
      >
        <RotateCcw className="h-3.5 w-3.5" />
      </button>
    </div>
  </div>
));

interface ForgeCastProgressBarProps {
  copy: ForgeCopy;
  forgingCast: { fromLevel: number; toLevel: number; config: ForgeCastConfig; key: number };
}

export const ForgeCastProgressBar: React.FC<ForgeCastProgressBarProps> = ({ copy, forgingCast }) => (
  <div
    data-testid="forge-progress-bar"
    data-progress-tier={forgingCast.config.tier}
    data-duration-ms={forgingCast.config.durationMs}
    data-fx-level={forgingCast.config.fxLevel}
    className="space-y-1 pt-1"
  >
    <div className="flex items-center justify-between text-[10.5px] font-semibold">
      <span style={{ color: forgingCast.config.barColor }}>
        {copy.forgingCastLabel(forgingCast.fromLevel, forgingCast.toLevel)}
      </span>
      <span className="tabular-nums" style={{ color: forgingCast.config.barColor }}>
        {(forgingCast.config.durationMs / 1000).toFixed(2)}s
      </span>
    </div>

    <div
      className={`relative ${
        forgingCast.config.hasTremble
          ? forgingCast.config.fxLevel >= 4
            ? 'laly-forge-bar-tremble-intense'
            : 'laly-forge-bar-tremble'
          : ''
      }`}
    >
      {forgingCast.config.hasSparks && (
        <span
          data-testid="forge-bar-sparks"
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-10 overflow-visible"
        >
          {BAR_SPARKS.map((sp, idx) => (
            <span
              key={idx}
              className="laly-forge-bar-spark absolute top-0 rounded-full"
              style={
                {
                  left: sp.left,
                  width: `${sp.size}px`,
                  height: `${sp.size}px`,
                  background: forgingCast.config.fxColors[idx % forgingCast.config.fxColors.length],
                  animationDelay: sp.delay,
                  '--bx': sp.bx,
                  '--by': sp.by,
                } as React.CSSProperties
              }
            />
          ))}
        </span>
      )}

      {forgingCast.config.hasFireworks && (
        <span
          data-testid="forge-bar-fireworks"
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-20 overflow-visible"
        >
          {BAR_FIREWORK_CENTERS.map((fw, fIdx) => (
            <span key={fIdx} className="absolute" style={{ left: fw.left, top: fw.top }}>
              <span
                className="laly-forge-bar-fw-ring absolute h-5 w-5 rounded-full border"
                style={{
                  borderColor: forgingCast.config.fxColors[fIdx % forgingCast.config.fxColors.length],
                  animationDelay: fw.delay,
                }}
              />
              {BAR_FIREWORK_PETALS.map((pt, pIdx) => (
                <span
                  key={pIdx}
                  className="laly-forge-bar-firework absolute h-1.5 w-1.5 rounded-full"
                  style={
                    {
                      background:
                        pIdx === 5
                          ? '#ffffff'
                          : forgingCast.config.fxColors[(fIdx + pIdx) % forgingCast.config.fxColors.length],
                      animationDelay: fw.delay,
                      '--bx': pt.bx,
                      '--by': pt.by,
                    } as React.CSSProperties
                  }
                />
              ))}
            </span>
          ))}
        </span>
      )}

      <div
        className="relative h-2.5 w-full overflow-hidden rounded-full"
        style={{
          background: forgingCast.config.trackBg,
          boxShadow: forgingCast.config.hasFlicker ? `0 0 0 1px ${forgingCast.config.barColor}` : undefined,
        }}
      >
        <div
          key={forgingCast.key}
          data-testid="forge-progress-fill"
          className={`laly-forge-fill relative h-full w-full rounded-full ${
            forgingCast.config.hasFlicker ? 'laly-forge-bar-flicker' : ''
          }`}
          style={{
            background: forgingCast.config.barGradient,
            animationDuration: `${forgingCast.config.durationMs}ms`,
          }}
        />
        {forgingCast.config.hasShimmer && (
          <span
            data-testid="forge-bar-shimmer"
            aria-hidden="true"
            className="laly-forge-bar-shimmer pointer-events-none absolute inset-y-0 left-0 w-10"
            style={{
              background:
                'linear-gradient(90deg, rgba(255,255,255,0) 0%, rgba(255,255,255,0.65) 50%, rgba(255,255,255,0) 100%)',
            }}
          />
        )}
      </div>
    </div>
  </div>
);

interface ForgeActionControlsProps {
  lang: Lang;
  copy: ForgeCopy;
  state: ForgeState;
  wallet: GameWalletState;
  weapon: ForgeWeaponMeta;
  forgingCast: { fromLevel: number; config: ForgeCastConfig } | null;
  forging: boolean;
  isMaxed: boolean;
  onEnhance: () => void;
  onFodder: () => void;
  onToggleProtection: (checked: boolean) => void;
  onClaimDaily: () => void;
  onOpenMall?: () => void;
}

export const ForgeActionControls: React.FC<ForgeActionControlsProps> = ({
  lang,
  copy,
  state,
  wallet,
  weapon,
  forgingCast,
  forging,
  isMaxed,
  onEnhance,
  onFodder,
  onToggleProtection,
  onClaimDaily,
  onOpenMall,
}) => {
  const sellVal = computeForgeSellValue(state.weaponId, state.level);
  return (
    <>
      <div className="relative z-10 flex items-center gap-2">
        <button
          type="button"
          data-testid="forge-enhance-btn"
          disabled={forging || isMaxed}
          onClick={onEnhance}
          className="flex-1 inline-flex h-8 items-center justify-center gap-1.5 rounded-lg px-3 text-[12px] font-bold cursor-pointer transition-all hover:opacity-90 disabled:opacity-90 disabled:cursor-not-allowed"
          style={{
            background: forgingCast
              ? forgingCast.config.barGradient
              : isMaxed
                ? '#be123c'
                : '#285a40',
            color: '#fffefa',
          }}
        >
          {isMaxed ? <Sparkles className="h-3.5 w-3.5" /> : <Flame className="h-3.5 w-3.5" />}
          <span>
            {forgingCast
              ? copy.forgingBtn(forgingCast.fromLevel)
              : isMaxed
                ? copy.maxedBtn
                : copy.enhanceBtn(state.level)}
          </span>
        </button>

        <button
          type="button"
          data-testid="forge-fodder-btn"
          disabled={forging}
          onClick={onFodder}
          className="inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-[11.5px] font-semibold cursor-pointer hover:border-[var(--accent)] disabled:opacity-50"
          style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--ink)' }}
        >
          <Hammer className="h-3.5 w-3.5" />
          <span>{copy.fodderBtn}</span>
        </button>
      </div>

      <div
        data-testid="forge-protection-bar"
        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-[11px]"
        style={{ background: 'var(--bg)', borderColor: 'var(--line)' }}
      >
        <label className="flex items-center gap-1.5 cursor-pointer min-w-0">
          <input
            type="checkbox"
            data-testid="forge-protection-toggle"
            checked={state.useProtection}
            onChange={(e) => onToggleProtection(e.target.checked)}
            className="h-3.5 w-3.5 accent-[#285a40]"
          />
          <Shield className="h-3.5 w-3.5 shrink-0" style={{ color: '#d97706' }} />
          <span className="truncate">{copy.protectionLabel}</span>
        </label>

        <div className="flex items-center gap-1.5 flex-wrap shrink-0">
          <span
            data-testid="forge-ticket-count"
            className="font-bold tabular-nums"
            style={{ color: 'var(--accent)' }}
          >
            {lang === 'zh'
              ? `${TICKET_LABELS[weapon.ticketTier].zh} 余 ${wallet.tickets[weapon.ticketTier] ?? 0}`
              : `${TICKET_LABELS[weapon.ticketTier].en}: ${wallet.tickets[weapon.ticketTier] ?? 0}`}
          </span>
          {canClaimDailyFreeBasicTickets(wallet) && (
            <button
              type="button"
              data-testid="forge-daily-ticket-btn"
              onClick={onClaimDaily}
              className="inline-flex items-center gap-0.5 rounded border px-1.5 py-0.5 text-[10px] font-medium cursor-pointer hover:border-[var(--accent)]"
              style={{ background: 'var(--soft)', borderColor: 'var(--line)', color: 'var(--accent)' }}
            >
              <Plus className="h-2.5 w-2.5" />
              <span>{lang === 'zh' ? '每日 +2 初级券' : 'Daily +2 Basic'}</span>
            </button>
          )}
          {onOpenMall && (
            <button
              type="button"
              data-testid="forge-open-mall-btn"
              onClick={onOpenMall}
              className="inline-flex items-center gap-0.5 rounded border px-1.5 py-0.5 text-[10px] font-medium cursor-pointer hover:border-[var(--accent)]"
              style={{ background: 'var(--paper)', borderColor: 'var(--line)', color: 'var(--ink)' }}
            >
              <Store className="h-2.5 w-2.5" />
              <span>
                {sellVal > 0
                  ? lang === 'zh'
                    ? `卖剑 +${sellVal}分`
                    : `Sell +${sellVal}p`
                  : lang === 'zh'
                    ? '商城购券/卖剑'
                    : 'Mall / Sell'}
              </span>
            </button>
          )}
          <span
            data-testid="forge-fodder-streak"
            className="rounded px-1.5 py-0.5 text-[10px] font-semibold tabular-nums"
            style={{ background: 'var(--soft)', color: 'var(--muted)' }}
          >
            {copy.fodderStreak(state.fodderFailStreak)}
          </span>
        </div>
      </div>
    </>
  );
};
