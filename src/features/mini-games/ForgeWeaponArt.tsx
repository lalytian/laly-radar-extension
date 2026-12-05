import React, { useId } from 'react';
import type { ForgeCastConfig, ForgeVisualTier } from './forgeEngine';
import type { ForgeSuccessGrade, ForgeWeaponId } from './types';
import { SHATTER_SHARDS, SPARKLE_PARTICLES, type SwordAnimState } from './forgeCopy';

interface ForgeWeaponArtProps {
  weaponId: ForgeWeaponId;
  level: number;
  visual: ForgeVisualTier;
  animState: SwordAnimState;
  castFxLevel?: number;
}

export function getWeaponBladePath(weaponId: ForgeWeaponId): string {
  switch (weaponId) {
    case 'wooden-sword':
      return 'M33 60 L60 28 L76 20 L69 35 L41 65 Z';
    case 'starfall':
      return 'M31 61 Q51 39 78 18 L74 26 Q56 47 38 66 Z';
    case 'shadowless':
      return 'M34 59 L63 26 L77 19 L70 33 L39 64 Z';
    case 'apophis':
      return 'M30 58 L46 41 L43 38 L57 26 L56 22 L77 18 L74 39 L70 38 L59 52 L55 49 L38 66 Z';
    case 'cyberblade':
      return 'M32 60 L58 28 L77 19 L73 35 L41 66 Z';
    case 'frostmourne':
      return 'M30 58 L61 25 L78 18 L71 35 L40 66 Z';
  }
}

export const ForgeWeaponArt: React.FC<ForgeWeaponArtProps> = React.memo(({
  weaponId,
  level,
  visual,
  animState,
  castFxLevel = 0,
}) => {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const bladeGradId = `${uid}-blade`;
  const auraGradId = `${uid}-aura`;
  const bladePath = getWeaponBladePath(weaponId);
  const isShattered = animState === 'shattered';

  const outerAnimClass =
    animState === 'triumph'
      ? 'laly-sword-triumph'
      : animState === 'charging'
        ? castFxLevel >= 3
          ? 'laly-sword-charge-vibe-intense'
          : 'laly-sword-charge-vibe'
        : animState === 'idle' && level >= 3
          ? 'laly-sword-float'
          : '';

  return (
    <svg
      viewBox="0 0 96 96"
      className="h-16 w-16 overflow-visible"
      style={{
        transform: `scale(${visual.scale})`,
        transition: 'transform 360ms cubic-bezier(0.34, 1.56, 0.64, 1)',
      }}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={bladeGradId} x1="0.2" y1="0.85" x2="0.85" y2="0.15">
          <stop offset="0%" stopColor={visual.bladeStops[2]} />
          <stop offset="48%" stopColor={visual.bladeStops[1]} />
          <stop offset="100%" stopColor={visual.bladeStops[0]} />
        </linearGradient>
        <radialGradient id={auraGradId} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0%" stopColor={visual.auraColor} />
          <stop offset="100%" stopColor="rgba(0,0,0,0)" />
        </radialGradient>
      </defs>

      {level >= 3 && !isShattered && <circle cx="48" cy="48" r="38" fill={`url(#${auraGradId})`} />}

      <g className={outerAnimClass} style={{ transformOrigin: '48px 48px' }}>
        {visual.showDivineHalo && !isShattered && (
          <g transform="translate(48 48)">
            <g className="laly-sword-halo-spin" style={{ transformOrigin: '0px 0px' }}>
              <circle
                cx="0"
                cy="0"
                r="41"
                fill="none"
                stroke={visual.edgeStroke}
                strokeWidth="1.2"
                strokeDasharray="4 4"
                opacity="0.78"
              />
              <path
                d="M0 -44 L2 -37 L0 -35 L-2 -37 Z M44 0 L37 2 L35 0 L37 -2 Z M0 44 L2 37 L0 35 L-2 37 Z M-44 0 L-37 2 L-35 0 L-37 -2 Z"
                fill={visual.edgeStroke}
                opacity="0.85"
              />
            </g>
            <g className="laly-sword-halo-spin-rev" style={{ transformOrigin: '0px 0px' }}>
              <circle
                cx="0"
                cy="0"
                r="44"
                fill="none"
                stroke={visual.sparkColors[1]}
                strokeWidth="0.9"
                strokeDasharray="2 5"
                opacity="0.52"
              />
            </g>
          </g>
        )}

        {visual.showFlameFins && !isShattered && (
          <>
            <g
              className="laly-sword-flame-pulse"
              style={{ transformOrigin: '54px 42px' }}
              fill="none"
              strokeLinecap="round"
            >
              <path d="M36 48 Q46 28 69 20" stroke={visual.sparkColors[0]} strokeWidth="2.5" />
              <path d="M48 60 Q68 50 76 27" stroke={visual.sparkColors[1]} strokeWidth="2.5" />
            </g>
            <g transform="translate(48 48)">
              <g className="laly-sword-orbit" style={{ transformOrigin: '0px 0px' }}>
                <circle cx="-24" cy="-14" r="1.9" fill={visual.edgeStroke} />
                <circle cx="18" cy="16" r="1.9" fill={visual.sparkColors[1]} />
                <circle cx="28" cy="0" r="1.6" fill={visual.sparkColors[0]} />
                <circle cx="-6" cy="-28" r="1.6" fill={visual.sparkColors[2]} />
              </g>
            </g>
          </>
        )}

        <g
          className={isShattered ? 'laly-sword-break-top' : ''}
          style={{ transformOrigin: '56px 40px' }}
        >
          <path
            d={bladePath}
            fill={`url(#${bladeGradId})`}
            stroke={isShattered ? '#ef4444' : visual.edgeStroke}
            strokeWidth={level >= 9 ? 2.1 : 1.7}
            strokeLinejoin="round"
          />
          <path
            d={weaponId === 'starfall' ? 'M36 60 Q54 41 74 23' : 'M38 59 L73 24'}
            fill="none"
            stroke="#ffffff"
            strokeOpacity={animState === 'triumph' ? 0.95 : level >= 6 ? 0.72 : 0.4}
            strokeWidth={animState === 'triumph' ? 2 : 1.3}
            strokeLinecap="round"
          />

          {weaponId === 'shadowless' && (
            <path
              d="M44 53 L68 27"
              fill="none"
              stroke={visual.gemColor}
              strokeWidth="2"
              strokeOpacity="0.65"
              strokeLinecap="round"
            />
          )}
          {weaponId === 'frostmourne' && (
            <path
              d="M33 52 L25 46 L29 56 M44 63 L50 71 L40 67"
              fill="none"
              stroke={visual.guardColor}
              strokeWidth="2.1"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {visual.showBladeRunes && !isShattered && (
            <g fill={visual.edgeStroke}>
              <circle
                cx="46"
                cy="50"
                r="1.6"
                className="laly-sword-rune-pulse"
                style={{ transformOrigin: '46px 50px', animationDelay: '0s' }}
              />
              <circle
                cx="54"
                cy="42"
                r="1.8"
                className="laly-sword-rune-pulse"
                style={{ transformOrigin: '54px 42px', animationDelay: '0.28s' }}
              />
              <circle
                cx="62"
                cy="34"
                r="1.6"
                className="laly-sword-rune-pulse"
                style={{ transformOrigin: '62px 34px', animationDelay: '0.56s' }}
              />
            </g>
          )}
        </g>

        <g
          className={isShattered ? 'laly-sword-break-bottom' : ''}
          style={{ transformOrigin: '28px 68px' }}
        >
          {visual.showGuardWings && (
            <path
              d="M28 55 Q19 48 22 40 M41 68 Q48 77 56 74"
              fill="none"
              stroke={visual.guardColor}
              strokeWidth="2.5"
              strokeLinecap="round"
            />
          )}
          <path
            d={weaponId === 'starfall' ? 'M26 56 L40 70' : 'M24 54 L42 72'}
            stroke={visual.guardColor}
            strokeWidth={level >= 6 ? 4 : 3.2}
            strokeLinecap="round"
          />
          <line
            x1="31"
            y1="65"
            x2="18"
            y2="78"
            stroke={visual.isDarkTile ? '#cbd5e1' : '#334155'}
            strokeWidth="4.2"
            strokeLinecap="round"
          />
          <circle cx="17" cy="79" r={level >= 9 ? 3.5 : 2.6} fill={visual.guardColor} />
          {level >= 3 && (
            <circle
              cx="33.5"
              cy="62.5"
              r={level >= 9 ? 3.4 : 2.6}
              fill={visual.gemColor}
              stroke="#ffffff"
              strokeWidth="0.9"
            />
          )}
        </g>
      </g>

      {isShattered && (
        <path
          d="M40 39 L48 48 L43 54 L57 59 M48 48 L56 40"
          fill="none"
          stroke="#ef4444"
          strokeWidth="2.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
    </svg>
  );
});
ForgeWeaponArt.displayName = 'ForgeWeaponArt';

interface ForgeWeaponShowcaseTileProps {
  level: number;
  visualLevel: number;
  weaponId: ForgeWeaponId;
  visual: ForgeVisualTier;
  swordAnim: SwordAnimState;
  glowColor: string;
  forgingCast: { config: ForgeCastConfig } | null;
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
}

export const ForgeWeaponShowcaseTile: React.FC<ForgeWeaponShowcaseTileProps> = ({
  level,
  visualLevel,
  weaponId,
  visual,
  swordAnim,
  glowColor,
  forgingCast,
  successFx,
  shatterFx,
}) => (
  <div
    data-testid="forge-weapon-art"
    data-visual-tier={visual.tier}
    data-weapon-level={level}
    data-sword-anim={swordAnim}
    className={`relative flex h-20 w-20 shrink-0 items-center justify-center rounded-xl border transition-all duration-300 ${
      successFx ? 'laly-forge-levelup' : ''
    }`}
    style={{
      background: visual.tileBg,
      borderColor: forgingCast ? forgingCast.config.barColor : visual.tileBorder,
      boxShadow: forgingCast
        ? `inset 0 0 16px ${forgingCast.config.trackBg}`
        : level >= 9
          ? `inset 0 0 14px ${visual.auraColor}`
          : undefined,
    }}
  >
    {forgingCast && (
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 flex items-center justify-center"
      >
        <span
          className="laly-sword-charge-ring absolute h-16 w-16 rounded-full border-2"
          style={{ borderColor: forgingCast.config.fxColors[0] }}
        />
        {forgingCast.config.fxLevel >= 2 && (
          <span
            className="laly-sword-charge-ring absolute h-16 w-16 rounded-full border-2"
            style={{ borderColor: forgingCast.config.barColor, animationDelay: '0.32s' }}
          />
        )}
      </span>
    )}

    {level >= 11 && !shatterFx && (
      <span aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden rounded-xl">
        <span
          className="laly-forge-sheen absolute inset-y-0 left-0 w-7"
          style={{
            background:
              'linear-gradient(90deg, rgba(255,255,255,0) 0%, rgba(255,255,255,0.45) 50%, rgba(255,255,255,0) 100%)',
          }}
        />
      </span>
    )}

    <ForgeWeaponArt
      key={successFx ? `tri-${successFx.key}` : shatterFx ? `brk-${shatterFx.key}` : 'live'}
      weaponId={shatterFx ? shatterFx.brokenWeaponId : weaponId}
      level={visualLevel}
      visual={visual}
      animState={swordAnim}
      castFxLevel={forgingCast?.config.fxLevel ?? 0}
    />

    {successFx && (
      <span
        key={successFx.key}
        data-testid="forge-success-burst"
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
      >
        <span
          className="laly-forge-halo absolute inset-0 rounded-xl border-2"
          style={{ borderColor: successFx.colors[0] }}
        />
        {SPARKLE_PARTICLES.map((pt, idx) => (
          <span
            key={idx}
            className="laly-forge-sparkle absolute top-1/2 left-1/2 rounded-full"
            style={
              {
                width: `${pt.size}px`,
                height: `${pt.size}px`,
                background: idx % 4 === 3 ? '#ffffff' : successFx.colors[idx % successFx.colors.length],
                '--fx': pt.fx,
                '--fy': pt.fy,
              } as React.CSSProperties
            }
          />
        ))}
      </span>
    )}

    {shatterFx && (
      <span
        key={shatterFx.key}
        data-testid="forge-shatter-effect"
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-visible"
      >
        {SHATTER_SHARDS.map((shard, idx) => (
          <span
            key={idx}
            className="laly-forge-shard-fall absolute top-1/2 left-1/2"
            style={
              {
                width: `${shard.size}px`,
                height: `${shard.size}px`,
                clipPath: 'polygon(50% 0%, 100% 45%, 65% 100%, 0% 60%)',
                background: idx % 3 === 0 ? '#ef4444' : shatterFx.colors[idx % shatterFx.colors.length],
                '--sx': shard.sx,
                '--sy': shard.sy,
                '--sr': shard.sr,
              } as React.CSSProperties
            }
          />
        ))}
      </span>
    )}

    <span
      key={successFx ? `lv-${successFx.key}` : 'lv-idle'}
      data-testid="forge-level-badge"
      className={`absolute -top-1.5 -right-1.5 z-10 rounded-full px-1.5 py-0.5 text-[10.5px] font-bold tabular-nums shadow-sm ${
        successFx ? 'laly-stat-pop' : ''
      }`}
      style={{ background: level >= 10 ? glowColor : '#285a40', color: '#fffefa' }}
    >
      +{level}
    </span>
  </div>
);
