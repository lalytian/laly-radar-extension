import React from 'react';
import { Flame, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { WoodenFishSvg } from './WoodenFishSvg';
import {
  SPARK_VECTORS,
  type FloatingPopup,
  type ImpactBurst,
  type SkinTheme,
  type WoodenFishCopy,
} from './woodenFishThemes';
import type { WoodenFishState } from './types';

interface WoodenFishStageProps {
  copy: WoodenFishCopy;
  state: WoodenFishState;
  theme: SkinTheme;
  zenTitle: string;
  uid: string;
  isMalletReady: boolean;
  isStageHovered: boolean;
  popups: FloatingPopup[];
  burst: ImpactBurst | null;
  stageRef: React.RefObject<HTMLDivElement | null>;
  fishBtnRef: React.RefObject<HTMLButtonElement | null>;
  fishBodyRef: React.RefObject<SVGGElement | null>;
  malletOverlayRef: React.RefObject<HTMLDivElement | null>;
  malletOrientRef: React.RefObject<SVGGElement | null>;
  malletStrikeRef: React.RefObject<SVGGElement | null>;
  onPointerEnter: (e: React.PointerEvent<HTMLDivElement>) => void;
  onPointerMove: (e: React.PointerEvent<HTMLDivElement>) => void;
  onPointerLeave: () => void;
  onTap: (e: React.MouseEvent<HTMLButtonElement>) => void;
  onToggleMute: () => void;
  onReset: () => void;
}

export const WoodenFishStage: React.FC<WoodenFishStageProps> = ({
  copy,
  state,
  theme,
  zenTitle,
  uid,
  isMalletReady,
  isStageHovered,
  popups,
  burst,
  stageRef,
  fishBtnRef,
  fishBodyRef,
  malletOverlayRef,
  malletOrientRef,
  malletStrikeRef,
  onPointerEnter,
  onPointerMove,
  onPointerLeave,
  onTap,
  onToggleMute,
  onReset,
}) => (
  <div
    ref={stageRef}
    data-testid="fish-stage"
    data-mallet-state={isMalletReady ? 'ready' : 'resting'}
    data-mallet-side="right"
    onPointerEnter={onPointerEnter}
    onPointerMove={onPointerMove}
    onPointerLeave={onPointerLeave}
    className="relative z-0 isolate flex flex-col items-center justify-center rounded-xl border px-3 pt-12 pb-4 overflow-hidden select-none transition-colors duration-200"
    style={{ background: theme.stageBackground, borderColor: theme.stageBorder }}
  >
    <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
      <span
        data-testid="fish-rank-badge"
        className="inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold"
        style={{ background: theme.badgeBg, color: theme.badgeText }}
      >
        {zenTitle}
      </span>
      {state.comboCount >= 3 && (
        <span
          className="inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums"
          style={{ background: theme.badgeBg, color: theme.popupSecondary }}
        >
          <Flame className="h-2.5 w-2.5" />
          {state.comboCount}x
        </span>
      )}
    </div>

    <div className="absolute top-2 right-2 flex items-center gap-1">
      <button
        type="button"
        data-testid="fish-mute-btn"
        onClick={onToggleMute}
        title={state.muted ? copy.unmuteTitle : copy.muteTitle}
        aria-label={state.muted ? copy.unmuteTitle : copy.muteTitle}
        className="inline-flex h-7 w-7 items-center justify-center rounded-md border cursor-pointer transition-colors"
        style={{
          background: theme.iconBtnBg,
          borderColor: theme.iconBtnBorder,
          color: theme.iconBtnText,
        }}
      >
        {state.muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
      </button>
      <button
        type="button"
        data-testid="fish-reset-btn"
        onClick={onReset}
        title={copy.resetTitle}
        aria-label={copy.resetTitle}
        className="inline-flex h-7 w-7 items-center justify-center rounded-md border cursor-pointer transition-colors"
        style={{
          background: theme.iconBtnBg,
          borderColor: theme.iconBtnBorder,
          color: theme.iconBtnText,
        }}
      >
        <RotateCcw className="h-3.5 w-3.5" />
      </button>
    </div>

    {popups.map((popup) => (
      <span
        key={popup.id}
        className="laly-fish-float pointer-events-none absolute z-[3] font-bold text-[14px] whitespace-nowrap"
        style={{
          left: `${popup.x}px`,
          top: `${popup.y}px`,
          color: popup.isAltColor ? theme.popupSecondary : theme.popupPrimary,
        }}
      >
        {popup.text}
      </span>
    ))}

    {burst && (
      <span
        key={`sparks-${burst.id}`}
        aria-hidden="true"
        className="pointer-events-none absolute z-[1]"
        style={{ left: `${burst.x}px`, top: `${burst.y}px` }}
      >
        {SPARK_VECTORS.map((vec, idx) => (
          <span
            key={idx}
            className="laly-fish-spark absolute h-2 w-2 rounded-full"
            style={
              {
                background: idx % 2 === 0 ? theme.sparkPrimary : theme.sparkSecondary,
                '--sx': vec.sx,
                '--sy': vec.sy,
              } as React.CSSProperties
            }
          />
        ))}
      </span>
    )}

    <WoodenFishSvg
      skin={state.skin}
      theme={theme}
      uid={uid}
      tapHint={copy.tapHint}
      isStageHovered={isStageHovered}
      burst={burst}
      fishBtnRef={fishBtnRef}
      fishBodyRef={fishBodyRef}
      malletOverlayRef={malletOverlayRef}
      malletOrientRef={malletOrientRef}
      malletStrikeRef={malletStrikeRef}
      onTap={onTap}
    />

    <p className="text-[11px] mt-0.5 font-medium" style={{ color: theme.hintText }}>
      {copy.tapHint}
    </p>
  </div>
);
