import React from 'react';
import { Play, Square, Store } from 'lucide-react';
import type { Lang } from '../../types/radar';
import { MERIT_PER_POINT } from './gameEconomy';
import type {
  WoodenFishSkin,
  WoodenFishSpeed,
  WoodenFishState,
  WoodenFishTone,
} from './types';
import { MAX_WOODEN_FISH_CUSTOM_TEXT_LEN, normalizeWoodenFishCustomText } from './woodenFishEngine';
import { SKIN_ORDER, SKIN_THEMES, type WoodenFishCopy } from './woodenFishThemes';

interface WoodenFishHeaderStripProps {
  lang: Lang;
  copy: WoodenFishCopy;
  state: WoodenFishState;
  wfTier: { level: number; meritPerTap: number; names: Record<Lang, string> };
  mlTier: { level: number; names: Record<Lang, string> };
  liveMerit: number;
  onOpenMall?: () => void;
  onBeforeOpenMall: () => void;
}

export const WoodenFishHeaderStrip: React.FC<WoodenFishHeaderStripProps> = ({
  lang,
  copy,
  state,
  wfTier,
  mlTier,
  liveMerit,
  onOpenMall,
  onBeforeOpenMall,
}) => (
  <>
    {/* Counters */}
    <div className="grid grid-cols-3 gap-2">
      <div
        className="rounded-lg border px-2.5 py-2 text-center min-w-0"
        style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
      >
        <div className="text-[10.5px] truncate" style={{ color: 'var(--muted)' }}>
          {copy.todayLabel}
        </div>
        <div
          data-testid="fish-today-count"
          className="text-[16px] font-bold tabular-nums leading-tight mt-0.5"
          style={{ color: 'var(--accent)' }}
        >
          {state.todayCount}
        </div>
      </div>
      <div
        className="rounded-lg border px-2.5 py-2 text-center min-w-0"
        style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
      >
        <div className="text-[10.5px] truncate" style={{ color: 'var(--muted)' }}>
          {copy.totalLabel}
        </div>
        <div
          data-testid="fish-total-count"
          className="text-[16px] font-bold tabular-nums leading-tight mt-0.5"
          style={{ color: 'var(--ink)' }}
        >
          {state.totalCount}
        </div>
      </div>
      <div
        className="rounded-lg border px-2.5 py-2 text-center min-w-0"
        style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
      >
        <div className="text-[10.5px] truncate" style={{ color: 'var(--muted)' }}>
          {copy.comboLabel}
        </div>
        <div
          data-testid="fish-best-combo"
          className="text-[16px] font-bold tabular-nums leading-tight mt-0.5"
          style={{ color: '#d97706' }}
        >
          {state.comboCount > 1 ? `${state.comboCount}x` : `${state.bestCombo}x`}
        </div>
      </div>
    </div>

    {/* Equipment Gear + Merit-to-Points Mall Strip */}
    <div
      className="flex flex-wrap items-center justify-between gap-1.5 rounded-lg border px-2.5 py-1.5 text-[10.5px]"
      style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
    >
      <div className="min-w-0 truncate" style={{ color: 'var(--muted)' }}>
        <strong style={{ color: 'var(--ink)' }}>
          {wfTier.names[lang]} Lv.{wfTier.level}
        </strong>{' '}
        (+{wfTier.meritPerTap}) · {mlTier.names[lang]} Lv.{mlTier.level} ·{' '}
        <span data-testid="fish-pending-merit" className="tabular-nums font-semibold" style={{ color: 'var(--accent)' }}>
          {lang === 'zh'
            ? `待兑 ${liveMerit.toLocaleString()} (${Math.floor(liveMerit / MERIT_PER_POINT)}分)`
            : `Merit ${liveMerit.toLocaleString()} (${Math.floor(liveMerit / MERIT_PER_POINT)}p)`}
        </span>
      </div>
      {onOpenMall && (
        <button
          type="button"
          data-testid="fish-open-mall-btn"
          onClick={() => {
            onBeforeOpenMall();
            onOpenMall();
          }}
          className="inline-flex h-6 shrink-0 items-center gap-1 rounded border px-2 text-[10.5px] font-semibold cursor-pointer hover:border-[var(--accent)]"
          style={{ background: 'var(--soft)', borderColor: 'var(--line)', color: 'var(--accent)' }}
        >
          <Store className="h-3 w-3" />
          <span>{lang === 'zh' ? '商城换分/升级' : 'Mall / Upgrade'}</span>
        </button>
      )}
    </div>
  </>
);

interface WoodenFishControlsProps {
  lang: Lang;
  copy: WoodenFishCopy;
  state: WoodenFishState;
  presets: readonly string[];
  onSetSkin: (skin: WoodenFishSkin) => void;
  onSetCustomText: (text: string) => void;
  onToggleAuto: () => void;
  onSetAutoSpeed: (speed: WoodenFishSpeed) => void;
  onSetTone: (tone: WoodenFishTone) => void;
}

const WoodenFishControlsInner: React.FC<WoodenFishControlsProps> = ({
  lang,
  copy,
  state,
  presets,
  onSetSkin,
  onSetCustomText,
  onToggleAuto,
  onSetAutoSpeed,
  onSetTone,
}) => (
  <div
    className="rounded-xl border p-2.5 space-y-2.5"
    style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
  >
    {/* Community Skin Selector */}
    <div className="flex items-center justify-between gap-2 flex-wrap">
      <span className="text-[11px] font-semibold" style={{ color: 'var(--muted)' }}>
        {copy.skinLabel}
      </span>
      <div className="flex flex-wrap gap-1.5">
        {SKIN_ORDER.map((skinId) => {
          const sk = SKIN_THEMES[skinId];
          const active = state.skin === skinId;
          return (
            <button
              key={skinId}
              type="button"
              data-testid={`fish-skin-${skinId}`}
              aria-pressed={active}
              onClick={() => onSetSkin(skinId)}
              className={`laly-chip ${active ? 'active' : ''}`}
            >
              <span
                aria-hidden="true"
                className="h-2.5 w-2.5 rounded-full border border-black/15"
                style={{ background: sk.swatchHex }}
              />
              <span>{sk.labels[lang]}</span>
            </button>
          );
        })}
      </div>
    </div>

    {/* Presets + Custom Text */}
    <div className="space-y-1.5 pt-2 border-t" style={{ borderColor: 'var(--line)' }}>
      <div className="text-[11px] font-semibold" style={{ color: 'var(--muted)' }}>
        {copy.textLabel}
      </div>
      <div className="flex flex-wrap gap-1.5">
        {presets.map((preset) => (
          <button
            key={preset}
            type="button"
            onClick={() => onSetCustomText(preset)}
            className={`laly-chip ${state.customText === preset ? 'active' : ''}`}
          >
            {preset}
          </button>
        ))}
      </div>
      <input
        type="text"
        data-testid="fish-text-input"
        maxLength={MAX_WOODEN_FISH_CUSTOM_TEXT_LEN}
        value={state.customText}
        onChange={(e) =>
          onSetCustomText(
            normalizeWoodenFishCustomText(
              e.target.value,
              e.target.value ? e.target.value : presets[0]
            )
          )
        }
        placeholder={copy.textPlaceholder}
        className="h-7 w-full rounded-md border px-2 text-[11.5px] outline-none"
        style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--ink)' }}
      />
    </div>

    {/* Auto-tap & Pace + Tone */}
    <div
      className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t"
      style={{ borderColor: 'var(--line)' }}
    >
      <button
        type="button"
        data-testid="fish-auto-toggle"
        aria-pressed={state.autoEnabled}
        onClick={onToggleAuto}
        className="inline-flex h-7 items-center gap-1.5 rounded-md border px-2.5 text-[11.5px] font-semibold cursor-pointer transition-colors"
        style={{
          background: state.autoEnabled ? '#285a40' : 'var(--bg)',
          borderColor: state.autoEnabled ? '#285a40' : 'var(--line)',
          color: state.autoEnabled ? '#fffefa' : 'var(--ink)',
        }}
      >
        {state.autoEnabled ? (
          <Square className="h-3 w-3 fill-current" />
        ) : (
          <Play className="h-3 w-3 fill-current" />
        )}
        <span>{state.autoEnabled ? copy.autoStop : copy.autoStart}</span>
      </button>

      <div className="flex items-center gap-1.5 flex-wrap">
        <select
          aria-label={copy.speedLabel}
          value={state.autoSpeed}
          onChange={(e) => onSetAutoSpeed(e.target.value as WoodenFishSpeed)}
          className="h-7 rounded-md border px-1.5 text-[11px] outline-none cursor-pointer"
          style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--ink)' }}
        >
          {(['slow', 'normal', 'fast'] as WoodenFishSpeed[]).map((spd) => (
            <option key={spd} value={spd}>
              {copy.speeds[spd]}
            </option>
          ))}
        </select>

        <select
          aria-label={copy.toneLabel}
          value={state.tone}
          onChange={(e) => onSetTone(e.target.value as WoodenFishTone)}
          className="h-7 rounded-md border px-1.5 text-[11px] outline-none cursor-pointer"
          style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--ink)' }}
        >
          {(['crisp', 'deep', 'cyber'] as WoodenFishTone[]).map((tn) => (
            <option key={tn} value={tn}>
              {copy.tones[tn]}
            </option>
          ))}
        </select>
      </div>
    </div>
  </div>
);

export const WoodenFishControls = React.memo(
  WoodenFishControlsInner,
  (prev, next) =>
    prev.lang === next.lang &&
    prev.copy === next.copy &&
    prev.presets === next.presets &&
    prev.state.skin === next.state.skin &&
    prev.state.customText === next.state.customText &&
    prev.state.autoEnabled === next.state.autoEnabled &&
    prev.state.autoSpeed === next.state.autoSpeed &&
    prev.state.tone === next.state.tone &&
    prev.onSetSkin === next.onSetSkin &&
    prev.onSetCustomText === next.onSetCustomText &&
    prev.onToggleAuto === next.onToggleAuto &&
    prev.onSetAutoSpeed === next.onSetAutoSpeed &&
    prev.onSetTone === next.onSetTone
);
