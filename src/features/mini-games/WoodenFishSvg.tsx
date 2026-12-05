import React from 'react';
import type { WoodenFishSkin } from './types';
import type { ImpactBurst, SkinTheme } from './woodenFishThemes';

interface WoodenFishSvgProps {
  skin: WoodenFishSkin;
  theme: SkinTheme;
  uid: string;
  tapHint: string;
  isStageHovered: boolean;
  burst: ImpactBurst | null;
  fishBtnRef: React.RefObject<HTMLButtonElement | null>;
  fishBodyRef: React.RefObject<SVGGElement | null>;
  malletOverlayRef: React.RefObject<HTMLDivElement | null>;
  malletOrientRef: React.RefObject<SVGGElement | null>;
  malletStrikeRef: React.RefObject<SVGGElement | null>;
  onTap: (e: React.MouseEvent<HTMLButtonElement>) => void;
}

export const WoodenFishSvg: React.FC<WoodenFishSvgProps> = ({
  skin,
  theme,
  uid,
  tapHint,
  isStageHovered,
  burst,
  fishBtnRef,
  fishBodyRef,
  malletOverlayRef,
  malletOrientRef,
  malletStrikeRef,
  onTap,
}) => {
  const bodyGradId = `${uid}-body`;
  const malletHeadGradId = `${uid}-mallet`;
  const stageAccentGradId = `${uid}-rim`;

  return (
    <>
      <button
        ref={fishBtnRef}
        type="button"
        data-testid="fish-tap-btn"
        onClick={onTap}
        aria-label={tapHint}
        className={`relative flex items-center justify-center p-1 focus:outline-none ${
          isStageHovered ? 'cursor-none' : 'cursor-pointer'
        }`}
      >
        {/* Dual shockwave rings centered on woodfish */}
        {burst && (
          <React.Fragment key={burst.id}>
            <span
              aria-hidden="true"
              className="laly-fish-ripple pointer-events-none absolute inset-3 rounded-full border-2"
              style={{ borderColor: theme.ripplePrimary }}
            />
            <span
              aria-hidden="true"
              className="laly-fish-ripple-outer pointer-events-none absolute inset-1 rounded-full border"
              style={{ borderColor: theme.rippleSecondary }}
            />
          </React.Fragment>
        )}

        {/* Classic Side-Profile Temple/Cyber Wooden Fish (centered viewBox, zero SVG filter:drop-shadow) */}
        <svg
          viewBox="0 0 248 206"
          className="w-52 h-[172px] max-w-full overflow-visible"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id={bodyGradId} x1="0.18" y1="0.05" x2="0.82" y2="0.95">
              <stop offset="0%" stopColor={theme.bodyStops[0]} />
              <stop offset="52%" stopColor={theme.bodyStops[1]} />
              <stop offset="100%" stopColor={theme.bodyStops[2]} />
            </linearGradient>
            <linearGradient id={stageAccentGradId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor={theme.bodyStroke} />
              <stop offset="100%" stopColor={theme.cavityStroke} />
            </linearGradient>
          </defs>

          {/* Cushion ground shadow */}
          <ellipse cx="124" cy="193" rx="84" ry="9" fill={theme.shadowFill} />

          {/* Brocade cushion */}
          <path
            d="M42 174c0-7 36-10 82-10s82 3 82 10v10c0 7-36 11-82 11s-82-4-82-11v-10Z"
            fill={theme.cushionShade}
          />
          <path
            d="M42 174c0-7 36-10 82-10s82 3 82 10v4c0 6-36 9-82 9s-82-3-82-9v-4Z"
            fill={theme.cushionMain}
          />
          <path
            d="M48 176q76 7 152 0"
            fill="none"
            stroke={theme.cushionTrim}
            strokeWidth="1.8"
            strokeLinecap="round"
            opacity="0.85"
          />

          {/* Wooden fish body (squashes gently on strike) */}
          <g ref={fishBodyRef} style={{ transformOrigin: '124px 172px' }}>
            {/* Seated shadow into cushion */}
            <ellipse cx="126" cy="173" rx="68" ry="5.5" fill="rgba(0,0,0,0.22)" />

            {/* Hollow inner throat depth visible inside the mouth notch */}
            <ellipse
              cx="166"
              cy="117"
              rx="32"
              ry="16"
              fill={theme.cavityFill}
              stroke={theme.cavityStroke}
              strokeWidth="1.6"
              opacity="0.92"
            />

            {/* Iconic side-profile silhouette with tail knob + open right-edge mouth & circular resonance cavity */}
            <path
              d="M47 114 C56 68 92 38 140 38 C184 38 212 64 218 107 L168 111 A17 17 0 1 0 168 123 L218 122 C214 154 192 174 146 175 C104 176 66 174 48 168 C34 166 25 156 25 142 C25 128 34 118 47 114 Z"
              fill={`url(#${bodyGradId})`}
              stroke={skin === 'cyber' ? `url(#${stageAccentGradId})` : theme.bodyStroke}
              strokeWidth="2.8"
              strokeLinejoin="round"
            />

            {/* Specular crown rim highlight */}
            <path
              d="M78 60 C102 45 140 42 169 50"
              fill="none"
              stroke={theme.highlightStroke}
              strokeOpacity={theme.highlightOpacity}
              strokeWidth="4.5"
              strokeLinecap="round"
            />

            {/* Carved gill scroll & scales on left flank */}
            <path
              d="M66 114 C57 104 59 88 72 82 C80 79 87 83 86 91 C86 98 79 101 74 96"
              fill="none"
              stroke={theme.carvingStroke}
              strokeOpacity={theme.carvingOpacity}
              strokeWidth="2.3"
              strokeLinecap="round"
            />
            <path
              d="M54 130 C66 135 71 144 65 155"
              fill="none"
              stroke={theme.carvingStroke}
              strokeOpacity={theme.carvingOpacity}
              strokeWidth="2.1"
              strokeLinecap="round"
            />
            <path
              d="M74 136 C85 140 89 149 84 159"
              fill="none"
              stroke={theme.carvingStroke}
              strokeOpacity={theme.carvingOpacity}
              strokeWidth="2.1"
              strokeLinecap="round"
            />

            {/* Cyber circuit accent nodes */}
            {skin === 'cyber' && (
              <g fill="#f7ff3c" opacity="0.85">
                <circle cx="86" cy="91" r="2" />
                <circle cx="169" cy="50" r="2" />
              </g>
            )}
          </g>
        </svg>
      </button>

      {/* Free-moving cursor-following mallet overlay (DOM-tracked via ref for 0 re-renders) */}
      <div
        ref={malletOverlayRef}
        data-testid="fish-mallet-pose"
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-0 z-[2] will-change-transform"
      >
        <svg
          viewBox="0 0 120 120"
          className="w-[112px] h-[112px] overflow-visible"
          aria-hidden="true"
        >
          <defs>
            <radialGradient id={malletHeadGradId} cx="0.35" cy="0.32" r="0.68">
              <stop offset="0%" stopColor={theme.malletHeadStops[0]} />
              <stop offset="100%" stopColor={theme.malletHeadStops[1]} />
            </radialGradient>
          </defs>
          <g
            ref={malletOrientRef}
            style={{
              transformOrigin: '24px 24px',
              transition: 'transform 180ms cubic-bezier(0.22, 1, 0.36, 1)',
            }}
          >
            <g
              ref={malletStrikeRef}
              style={{
                transformOrigin: '96px 96px',
                transform: 'rotate(16deg)',
              }}
            >
              {/* Mallet handle */}
              <line
                x1="96"
                y1="96"
                x2="32"
                y2="32"
                stroke={theme.malletShaft}
                strokeWidth="6"
                strokeLinecap="round"
              />
              <line
                x1="94"
                y1="94"
                x2="34"
                y2="34"
                stroke={theme.malletShaftHighlight}
                strokeWidth="1.6"
                strokeLinecap="round"
                opacity="0.65"
              />
              {/* Ferrule collar */}
              <rect
                x="30"
                y="31"
                width="9"
                height="5"
                rx="2"
                transform="rotate(-45 34.5 33.5)"
                fill={theme.malletCollar}
              />
              {/* Grip pommel */}
              <circle
                cx="96"
                cy="96"
                r="4.5"
                fill={theme.malletShaft}
                stroke={theme.malletHeadStroke}
                strokeWidth="1.4"
              />
              {/* Padded striking head centered at (24, 24) */}
              <circle
                cx="24"
                cy="24"
                r="12"
                fill={`url(#${malletHeadGradId})`}
                stroke={theme.malletHeadStroke}
                strokeWidth="2.2"
              />
              <circle cx="20" cy="19.5" r="3" fill="#ffffff" opacity="0.65" />
            </g>
          </g>
        </svg>
      </div>
    </>
  );
};
