import React from 'react';
import type { Lang } from '../../types/radar';
import type { ForgeCastConfig, ForgeVisualTier } from './forgeEngine';
import type { ForgeCopy, SwordAnimState } from './forgeCopy';
import { STAGE_DEBRIS, STAGE_ENERGY_STREAMS } from './forgeCopy';
import { ForgeWeaponShowcaseTile } from './ForgeWeaponArt';
import { ForgeActionControls, ForgeCastProgressBar } from './ForgeUpgradePanel';
import type {
  ForgeState,
  ForgeSuccessGrade,
  ForgeTierRule,
  ForgeWeaponId,
  ForgeWeaponMeta,
  GameWalletState,
} from './types';

interface ForgeStageCardProps {
  lang: Lang;
  copy: ForgeCopy;
  state: ForgeState;
  wallet: GameWalletState;
  weapon: ForgeWeaponMeta;
  power: number;
  nextRule: ForgeTierRule;
  glow: { label: string; color: string; bg: string };
  visualLevel: number;
  visual: ForgeVisualTier;
  isMaxed: boolean;
  forging: boolean;
  shaking: boolean;
  forgePhase: 'charging' | 'success' | 'shattered' | 'idle';
  swordAnim: SwordAnimState;
  forgingCast: { fromLevel: number; toLevel: number; config: ForgeCastConfig; key: number } | null;
  successFx: {
    key: number;
    grade: ForgeSuccessGrade;
    colors: [string, string, string];
  } | null;
  shatterFx: {
    key: number;
    brokenWeaponId: ForgeWeaponId;
    colors: [string, string, string];
  } | null;
  banner: {
    text: string;
    tone: 'success' | 'great' | 'warn' | 'danger' | 'neutral';
  } | null;
  onEnhance: () => void;
  onFodder: () => void;
  onToggleProtection: (checked: boolean) => void;
  onClaimDaily: () => void;
  onOpenMall?: () => void;
}

export const ForgeStageCard: React.FC<ForgeStageCardProps> = ({
  lang,
  copy,
  state,
  wallet,
  weapon,
  power,
  nextRule,
  glow,
  visualLevel,
  visual,
  isMaxed,
  forging,
  shaking,
  forgePhase,
  swordAnim,
  forgingCast,
  successFx,
  shatterFx,
  banner,
  onEnhance,
  onFodder,
  onToggleProtection,
  onClaimDaily,
  onOpenMall,
}) => (
  <div
    data-testid="forge-stage-card"
    data-forge-phase={forgePhase}
    data-success-grade={successFx?.grade ?? 'none'}
    className={`relative overflow-hidden rounded-xl border p-3 space-y-2.5 transition-all ${
      shaking
        ? 'laly-forge-shake'
        : forgingCast && forgingCast.config.fxLevel >= 3
          ? 'laly-stage-card-rumble'
          : ''
    }`}
    style={{
      background: 'var(--paper)',
      borderColor: forgingCast
        ? forgingCast.config.barColor
        : state.level >= 10
          ? glow.color
          : 'var(--line)',
      boxShadow: forgingCast
        ? `0 0 0 1px ${forgingCast.config.barColor}`
        : state.level >= 10
          ? `0 0 0 1px ${glow.color}`
          : undefined,
    }}
  >
    {forgingCast && (
      <div
        aria-hidden="true"
        className="laly-stage-aura-pulse pointer-events-none absolute inset-0 z-0"
        style={{
          background: `radial-gradient(circle at 26% 28%, ${forgingCast.config.trackBg} 0%, transparent 72%)`,
        }}
      />
    )}

    {forgingCast && forgingCast.config.fxLevel >= 2 && (
      <span
        data-testid="forge-stage-energy"
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-10 overflow-hidden"
      >
        {STAGE_ENERGY_STREAMS.map((st, idx) => (
          <span
            key={idx}
            className="laly-stage-energy-rise absolute top-[56%] rounded-full"
            style={
              {
                left: st.left,
                width: `${st.size}px`,
                height: `${st.size}px`,
                background:
                  idx % 3 === 0
                    ? forgingCast.config.barColor
                    : forgingCast.config.fxColors[idx % forgingCast.config.fxColors.length],
                animationDelay: st.delay,
                '--ex': st.ex,
                '--ey': st.ey,
              } as React.CSSProperties
            }
          />
        ))}
      </span>
    )}

    {successFx && (
      <span
        key={`stage-win-${successFx.key}`}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-20 overflow-hidden"
      >
        <span
          className="laly-stage-success-sweep absolute inset-y-0 left-0 w-1/2"
          style={{
            background: `linear-gradient(90deg, transparent 0%, ${visual.auraColor} 50%, transparent 100%)`,
          }}
        />
      </span>
    )}

    {shatterFx && (
      <span
        key={`stage-shatter-${shatterFx.key}`}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-20 overflow-hidden"
      >
        <span
          className="laly-stage-shatter-flash absolute inset-0"
          style={{ background: 'rgba(239, 68, 68, 0.24)' }}
        />
        {STAGE_DEBRIS.map((db, idx) => (
          <span
            key={idx}
            className="laly-stage-debris-rain absolute"
            style={
              {
                left: db.left,
                top: db.top,
                width: `${db.size}px`,
                height: `${db.size}px`,
                clipPath: 'polygon(50% 0%, 100% 42%, 65% 100%, 0% 58%)',
                background:
                  idx % 3 === 0 ? '#ef4444' : shatterFx.colors[idx % shatterFx.colors.length],
                '--dx': db.dx,
                '--dy': db.dy,
                '--dr': db.dr,
              } as React.CSSProperties
            }
          />
        ))}
      </span>
    )}

    <div className="relative z-10 flex items-center gap-3 min-w-0">
      <ForgeWeaponShowcaseTile
        level={state.level}
        visualLevel={visualLevel}
        weaponId={state.weaponId}
        visual={visual}
        swordAnim={swordAnim}
        glowColor={glow.color}
        forgingCast={forgingCast}
        successFx={successFx}
        shatterFx={shatterFx}
      />

      <div className="min-w-0 flex-1 space-y-0.5">
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="text-[13px] font-bold truncate" style={{ color: 'var(--ink)' }}>
            +{state.level} {weapon.names[lang]}
          </span>
          <span
            className="rounded px-1.5 py-0.5 text-[9.5px] font-bold"
            style={{ background: glow.bg, color: glow.color }}
          >
            {glow.label}
          </span>
        </div>
        <div className="text-[11px]" style={{ color: 'var(--muted)' }}>
          {weapon.subtitles[lang]}
        </div>
        <div className="flex items-center gap-2.5 text-[11px] pt-0.5 flex-wrap">
          <span>
            {copy.atkLabel}:{' '}
            <strong
              key={successFx ? `atk-${successFx.key}` : 'atk-idle'}
              data-testid="forge-power-value"
              className={`tabular-nums ${successFx ? 'laly-stat-pop' : ''}`}
            >
              {power}
            </strong>
          </span>
          {!isMaxed && (
            <span>
              {copy.nextRateLabel}:{' '}
              <strong className="tabular-nums" style={{ color: 'var(--accent)' }}>
                {Math.round(nextRule.successRate * 100)}%
              </strong>
            </span>
          )}
          {!isMaxed && (
            <span
              className="rounded px-1.5 py-0 text-[10px] font-semibold"
              style={{
                background:
                  nextRule.failPenalty === 'shatter'
                    ? 'var(--danger-bg)'
                    : nextRule.failPenalty === 'downgrade'
                      ? 'var(--warn-bg)'
                      : 'var(--soft)',
                color:
                  nextRule.failPenalty === 'shatter'
                    ? 'var(--danger-fg)'
                    : nextRule.failPenalty === 'downgrade'
                      ? 'var(--warn-fg)'
                      : 'var(--accent)',
              }}
            >
              {copy.riskLabels[nextRule.failPenalty]}
            </span>
          )}
        </div>
      </div>
    </div>

    {forgingCast && <ForgeCastProgressBar copy={copy} forgingCast={forgingCast} />}

    {banner && (
      <div
        data-testid="forge-result-banner"
        data-success-grade={
          banner.tone === 'great' ? 'great' : banner.tone === 'success' ? 'normal' : 'none'
        }
        className="rounded-lg px-2.5 py-1.5 text-[11.5px] font-semibold"
        style={{
          background:
            banner.tone === 'great'
              ? 'linear-gradient(90deg, #fef3c7 0%, #fde68a 55%, #fecdd3 100%)'
              : banner.tone === 'success'
                ? 'var(--soft)'
                : banner.tone === 'warn'
                  ? 'var(--warn-bg)'
                  : banner.tone === 'danger'
                    ? 'var(--danger-bg)'
                    : 'var(--bg)',
          border: banner.tone === 'great' ? '1.5px solid #d97706' : undefined,
          color:
            banner.tone === 'great'
              ? '#9a3412'
              : banner.tone === 'success'
                ? 'var(--accent)'
                : banner.tone === 'warn'
                  ? 'var(--warn-fg)'
                  : banner.tone === 'danger'
                    ? 'var(--danger-fg)'
                    : 'var(--ink)',
        }}
      >
        {banner.text}
      </div>
    )}

    <ForgeActionControls
      lang={lang}
      copy={copy}
      state={state}
      wallet={wallet}
      weapon={weapon}
      forgingCast={forgingCast}
      forging={forging}
      isMaxed={isMaxed}
      onEnhance={onEnhance}
      onFodder={onFodder}
      onToggleProtection={onToggleProtection}
      onClaimDaily={onClaimDaily}
      onOpenMall={onOpenMall}
    />
  </div>
);
