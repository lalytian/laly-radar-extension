import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import {
  Flame,
  Hammer,
  Plus,
  RotateCcw,
  Shield,
  Sparkles,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import type { Lang } from '../../types/radar';
import type {
  ForgeCastConfig,
  ForgeFireworkBurstSpec,
  ForgeVisualTier,
} from './forgeEngine';
import {
  DEFAULT_FORGE_STATE,
  FORGE_WEAPONS,
  MAX_FORGE_LEVEL,
  MAX_PROTECTION_TICKETS,
  attemptFodderForge,
  attemptForge,
  computeWeaponPower,
  generateForgeFireworkBursts,
  getForgeCastConfig,
  getForgeFireworkQuota,
  getForgeGlowTier,
  getForgeTierRule,
  getForgeVisualTier,
  getForgeWeapon,
  loadForgeState,
  refillProtectionTickets,
  resetForgeStats,
  saveForgeState,
} from './forgeEngine';
import { ForgeFireworksCanvas } from './ForgeFireworksCanvas';
import { closeGameAudio, playForgeResultSound, playForgeStrikeSound } from './sound';
import type { ForgeOutcome, ForgeState, ForgeSuccessGrade, ForgeWeaponId } from './types';

interface ForgeGameProps {
  lang: Lang;
}

const SPARKLE_PARTICLES = [
  { fx: '-34px', fy: '-28px', size: 6 },
  { fx: '34px', fy: '-26px', size: 6 },
  { fx: '-42px', fy: '2px', size: 5 },
  { fx: '42px', fy: '4px', size: 5 },
  { fx: '-24px', fy: '-42px', size: 5 },
  { fx: '24px', fy: '-40px', size: 7 },
  { fx: '-30px', fy: '30px', size: 5 },
  { fx: '30px', fy: '30px', size: 6 },
  { fx: '0px', fy: '-46px', size: 6 },
  { fx: '14px', fy: '38px', size: 5 },
] as const;

const SHATTER_SHARDS = [
  { sx: '-34px', sy: '42px', sr: '-145deg', size: 7 },
  { sx: '32px', sy: '46px', sr: '165deg', size: 8 },
  { sx: '-22px', sy: '52px', sr: '-210deg', size: 6 },
  { sx: '18px', sy: '54px', sr: '195deg', size: 6 },
  { sx: '-44px', sy: '28px', sr: '-110deg', size: 5 },
  { sx: '44px', sy: '30px', sr: '125deg', size: 5 },
  { sx: '-8px', sy: '58px', sr: '-85deg', size: 7 },
  { sx: '8px', sy: '56px', sr: '95deg', size: 6 },
  { sx: '-28px', sy: '34px', sr: '240deg', size: 5 },
  { sx: '26px', sy: '34px', sr: '-230deg', size: 5 },
] as const;

const BAR_SPARKS = [
  { left: '16%', bx: '-8px', by: '-16px', delay: '0s', size: 4 },
  { left: '28%', bx: '6px', by: '-18px', delay: '0.14s', size: 5 },
  { left: '41%', bx: '-5px', by: '-20px', delay: '0.28s', size: 4 },
  { left: '53%', bx: '9px', by: '-17px', delay: '0.08s', size: 5 },
  { left: '66%', bx: '-7px', by: '-19px', delay: '0.22s', size: 4 },
  { left: '78%', bx: '8px', by: '-16px', delay: '0.36s', size: 5 },
  { left: '34%', bx: '4px', by: '-15px', delay: '0.44s', size: 4 },
  { left: '72%', bx: '-6px', by: '-18px', delay: '0.52s', size: 4 },
] as const;

const BAR_FIREWORK_CENTERS = [
  { left: '22%', top: '-4px', delay: '0s' },
  { left: '50%', top: '-6px', delay: '0.26s' },
  { left: '78%', top: '-4px', delay: '0.52s' },
] as const;

const BAR_FIREWORK_PETALS = [
  { bx: '-15px', by: '-12px' },
  { bx: '0px', by: '-17px' },
  { bx: '15px', by: '-12px' },
  { bx: '-14px', by: '7px' },
  { bx: '14px', by: '7px' },
  { bx: '0px', by: '12px' },
] as const;

const STAGE_ENERGY_STREAMS = [
  { left: '20%', ex: '-12px', ey: '-92px', delay: '0s', size: 6 },
  { left: '34%', ex: '-36px', ey: '-108px', delay: '0.14s', size: 7 },
  { left: '48%', ex: '-64px', ey: '-114px', delay: '0.28s', size: 6 },
  { left: '62%', ex: '-92px', ey: '-106px', delay: '0.08s', size: 7 },
  { left: '76%', ex: '-122px', ey: '-98px', delay: '0.42s', size: 6 },
  { left: '42%', ex: '-52px', ey: '-104px', delay: '0.56s', size: 6 },
  { left: '56%', ex: '-82px', ey: '-112px', delay: '0.22s', size: 6 },
  { left: '70%', ex: '-110px', ey: '-102px', delay: '0.64s', size: 6 },
] as const;

const STAGE_DEBRIS = [
  { left: '18%', top: '30%', dx: '26px', dy: '108px', dr: '195deg', size: 8 },
  { left: '28%', top: '22%', dx: '-22px', dy: '122px', dr: '-220deg', size: 7 },
  { left: '38%', top: '34%', dx: '48px', dy: '115px', dr: '165deg', size: 9 },
  { left: '52%', top: '24%', dx: '34px', dy: '128px', dr: '-180deg', size: 7 },
  { left: '64%', top: '32%', dx: '-18px', dy: '118px', dr: '240deg', size: 8 },
  { left: '76%', top: '26%', dx: '28px', dy: '124px', dr: '-210deg', size: 7 },
  { left: '22%', top: '46%', dx: '-24px', dy: '98px', dr: '145deg', size: 8 },
  { left: '46%', top: '42%', dx: '62px', dy: '104px', dr: '-155deg', size: 9 },
  { left: '58%', top: '48%', dx: '-34px', dy: '92px', dr: '205deg', size: 7 },
  { left: '72%', top: '44%', dx: '22px', dy: '96px', dr: '-175deg', size: 8 },
  { left: '34%', top: '56%', dx: '-28px', dy: '84px', dr: '185deg', size: 7 },
  { left: '84%', top: '38%', dx: '-16px', dy: '112px', dr: '-245deg', size: 8 },
  { left: '14%', top: '38%', dx: '36px', dy: '105px', dr: '230deg', size: 7 },
  { left: '66%', top: '58%', dx: '18px', dy: '82px', dr: '-160deg', size: 7 },
] as const;

type SwordAnimState = 'idle' | 'charging' | 'triumph' | 'shattered';

const COPY: Record<
  Lang,
  {
    fastMode: string;
    resetTitle: string;
    muteTitle: string;
    unmuteTitle: string;
    atkLabel: string;
    nextRateLabel: string;
    riskLabels: Record<'none' | 'downgrade' | 'shatter', string>;
    enhanceBtn: (from: number) => string;
    maxedBtn: string;
    forgingBtn: (from: number) => string;
    forgingCastLabel: (from: number, to: number) => string;
    fodderBtn: string;
    fodderStreak: (n: number) => string;
    protectionLabel: string;
    ticketsCount: (n: number) => string;
    refillBtn: string;
    maxLevelLabel: string;
    attemptsLabel: string;
    successRateStatLabel: string;
    shatterLabel: string;
    logsTitle: string;
    logsEmpty: string;
    outcomes: Record<ForgeOutcome, (from: number, to: number) => string>;
    greatOutcome: (from: number, to: number, bonusTicket: boolean) => string;
    normalToast: (to: number) => string;
    greatBadge: string;
    greatToast: (to: number) => string;
    greatSubtitle: (to: number, bonusTicket: boolean) => string;
    logGreatTag: string;
    fodderOutcome: (ok: boolean, streak: number) => string;
  }
> = {
  zh: {
    fastMode: '极速连点',
    resetTitle: '重置锻造记录',
    muteTitle: '静音',
    unmuteTitle: '开启音效',
    atkLabel: '物理/魔法攻击',
    nextRateLabel: '下级成功率',
    riskLabels: {
      none: '稳过保底',
      downgrade: '失败掉1级',
      shatter: '失败破碎归零',
    },
    enhanceBtn: (from) => `强化 +${from} → +${from + 1}`,
    maxedBtn: '已达巅峰 +15',
    forgingBtn: (from) => `蓄力淬炼 +${from + 1}…`,
    forgingCastLabel: (from, to) => `锻造充能 +${from} → +${to}`,
    fodderBtn: '砸垫子',
    fodderStreak: (n) => `垫子连碎 ${n}`,
    protectionLabel: '高强保护券（+11起防碎保底+10）',
    ticketsCount: (n) => `余 ${n} 张`,
    refillBtn: '免费领 5 张',
    maxLevelLabel: '历史最高',
    attemptsLabel: '总强化',
    successRateStatLabel: '成 / 败',
    shatterLabel: '碎装备',
    logsTitle: '近期锻造流水',
    logsEmpty: '点击下方按钮开始你的第一锤！',
    outcomes: {
      success: (from, to) => `普通成功！+${from} → +${to}`,
      downgrade: (from, to) =>
        from === to ? `未发生升降 (+${to})` : `强化失败，退回 +${to}`,
      protected: () => '强化失败！保护券生效，安全留在 +10',
      shattered: () => '叮嚓！装备破碎归零 (+0)',
    },
    greatOutcome: (from, to, bonusTicket) =>
      `大成功！+${from} → +${to}${bonusTicket ? '（赠保护券 +1）' : ''}`,
    normalToast: (to) => `普通成功 · +${to}`,
    greatBadge: '锻造大成功',
    greatToast: (to) => `大成功！+${to}`,
    greatSubtitle: (to, bonusTicket) => {
      const tierText = to >= 15 ? '神话登顶 · 巅峰神兵' : to >= 10 ? '高强破境' : '天选暴击';
      return bonusTicket ? `${tierText} · 赠保护券 +1` : tierText;
    },
    logGreatTag: '大成功',
    fodderOutcome: (ok, streak) =>
      ok ? '垫子意外成了！连碎清零…' : `垫子碎了！已连续碎 ${streak} 次（玄学+1）`,
  },
  en: {
    fastMode: 'Fast Mode',
    resetTitle: 'Reset forge stats',
    muteTitle: 'Mute sound',
    unmuteTitle: 'Enable sound',
    atkLabel: 'Attack Power',
    nextRateLabel: 'Success Rate',
    riskLabels: {
      none: 'Safe (+100%)',
      downgrade: 'Fail: -1 Lv',
      shatter: 'Fail: Shatters!',
    },
    enhanceBtn: (from) => `Enhance +${from} → +${from + 1}`,
    maxedBtn: 'Maxed +15',
    forgingBtn: (from) => `Forging +${from + 1}…`,
    forgingCastLabel: (from, to) => `Channeling +${from} → +${to}`,
    fodderBtn: 'Fodder Roll',
    fodderStreak: (n) => `Fodder x${n}`,
    protectionLabel: 'Protection Ticket (+11+ saves at +10)',
    ticketsCount: (n) => `${n} left`,
    refillBtn: '+5 Free',
    maxLevelLabel: 'Best',
    attemptsLabel: 'Attempts',
    successRateStatLabel: 'Win / Fail',
    shatterLabel: 'Shattered',
    logsTitle: 'Recent Forge Log',
    logsEmpty: 'Hit Enhance below to start forging!',
    outcomes: {
      success: (from, to) => `Normal Success! +${from} → +${to}`,
      downgrade: (from, to) =>
        from === to ? `No change (+${to})` : `Failed! Dropped to +${to}`,
      protected: () => 'Failed! Protection Ticket saved weapon at +10',
      shattered: () => 'SHATTERED! Weapon broke back to +0',
    },
    greatOutcome: (from, to, bonusTicket) =>
      `GREAT SUCCESS! +${from} → +${to}${bonusTicket ? ' (+1 Protection Ticket)' : ''}`,
    normalToast: (to) => `Normal Success · +${to}`,
    greatBadge: 'GREAT SUCCESS',
    greatToast: (to) => `GREAT! +${to}`,
    greatSubtitle: (to, bonusTicket) => {
      const tierText =
        to >= 15 ? 'Mythic Pinnacle' : to >= 10 ? 'High-Tier Breakthrough' : 'Lucky Critical';
      return bonusTicket ? `${tierText} · +1 Ticket` : tierText;
    },
    logGreatTag: 'GREAT',
    fodderOutcome: (ok, streak) =>
      ok ? 'Fodder succeeded! Streak reset.' : `Fodder broke! Fail streak ${streak}`,
  },
};

interface ForgeWeaponArtProps {
  weaponId: ForgeWeaponId;
  level: number;
  visual: ForgeVisualTier;
  animState: SwordAnimState;
  castFxLevel?: number;
}

function getWeaponBladePath(weaponId: ForgeWeaponId): string {
  switch (weaponId) {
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

const ForgeWeaponArt: React.FC<ForgeWeaponArtProps> = React.memo(({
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

      {/* Ambient material aura */}
      {level >= 3 && !isShattered && <circle cx="48" cy="48" r="38" fill={`url(#${auraGradId})`} />}

      {/* Living weapon motion container */}
      <g className={outerAnimClass} style={{ transformOrigin: '48px 48px' }}>
        {/* +14+ Mythic Counter-Rotating Celestial Halos */}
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

        {/* +11+ Living Flickering Flame Fins + Orbiting Energy Motes */}
        {visual.showFlameFins && !isShattered && (
          <>
            <g
              className="laly-sword-flame-pulse"
              style={{ transformOrigin: '54px 42px' }}
              fill="none"
              strokeLinecap="round"
            >
              <path
                d="M36 48 Q46 28 69 20"
                stroke={visual.sparkColors[0]}
                strokeWidth="2.5"
              />
              <path
                d="M48 60 Q68 50 76 27"
                stroke={visual.sparkColors[1]}
                strokeWidth="2.5"
              />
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

        {/* Upper Blade Half (flies up-right violently on shatter) */}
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

          {/* +9+ Staggered Pulsing Blade Runes */}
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

        {/* Crossguard + Hilt Half (recoils down-left violently on shatter) */}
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

      {/* Fracture Crack Overlay on shatter */}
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

export const ForgeGame: React.FC<ForgeGameProps> = ({ lang }) => {
  const copy = COPY[lang];
  const [state, setState] = useState<ForgeState>(DEFAULT_FORGE_STATE);
  const [forgingCast, setForgingCast] = useState<{
    fromLevel: number;
    toLevel: number;
    config: ForgeCastConfig;
    key: number;
  } | null>(null);
  const [shaking, setShaking] = useState(false);
  const [successFx, setSuccessFx] = useState<{
    key: number;
    grade: ForgeSuccessGrade;
    toLevel: number;
    bonusTicketGranted: boolean;
    largeCount: number;
    smallCount: number;
    bursts: ForgeFireworkBurstSpec[];
    colors: [string, string, string];
  } | null>(null);
  const [shatterFx, setShatterFx] = useState<{
    key: number;
    brokenWeaponId: ForgeWeaponId;
    fromLevel: number;
    colors: [string, string, string];
  } | null>(null);
  const [banner, setBanner] = useState<{
    text: string;
    tone: 'success' | 'great' | 'warn' | 'danger' | 'neutral';
  } | null>(null);

  const stateRef = useRef<ForgeState>(state);
  stateRef.current = state;
  const successStreakRef = useRef<number>(0);
  const fxKeyRef = useRef<number>(0);
  const forgeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const shakeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const successFxTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const shatterFxTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const forging = forgingCast !== null;

  useEffect(() => {
    let cancelled = false;
    void loadForgeState().then((loaded) => {
      if (cancelled) return;
      setState(loaded);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    return () => {
      if (forgeTimerRef.current !== null) clearTimeout(forgeTimerRef.current);
      if (shakeTimerRef.current !== null) clearTimeout(shakeTimerRef.current);
      if (successFxTimerRef.current !== null) clearTimeout(successFxTimerRef.current);
      if (shatterFxTimerRef.current !== null) clearTimeout(shatterFxTimerRef.current);
      closeGameAudio();
    };
  }, []);

  const persistState = useCallback((next: ForgeState) => {
    stateRef.current = next;
    setState(next);
    void saveForgeState(next);
  }, []);

  const triggerShake = useCallback(() => {
    setShaking(true);
    if (shakeTimerRef.current !== null) clearTimeout(shakeTimerRef.current);
    shakeTimerRef.current = setTimeout(() => {
      shakeTimerRef.current = null;
      setShaking(false);
    }, 360);
  }, []);

  const triggerSuccessCelebration = useCallback(
    (
      toLevel: number,
      accentHex: string,
      grade: ForgeSuccessGrade,
      bonusTicketGranted: boolean
    ) => {
      const visual = getForgeVisualTier(toLevel, accentHex);
      const quota = getForgeFireworkQuota(toLevel, grade);
      const bursts = generateForgeFireworkBursts(toLevel, grade);
      const key = ++fxKeyRef.current;
      setSuccessFx({
        key,
        grade,
        toLevel,
        bonusTicketGranted,
        largeCount: quota.largeCount,
        smallCount: quota.smallCount,
        bursts,
        colors: visual.sparkColors,
      });
      if (successFxTimerRef.current !== null) clearTimeout(successFxTimerRef.current);
      successFxTimerRef.current = setTimeout(
        () => {
          successFxTimerRef.current = null;
          setSuccessFx(null);
        },
        grade === 'great' ? 1750 : 1200
      );
    },
    []
  );

  const triggerShatterDebris = useCallback(
    (brokenWeaponId: ForgeWeaponId, fromLevel: number, accentHex: string) => {
      const preVisual = getForgeVisualTier(fromLevel, accentHex);
      const key = ++fxKeyRef.current;
      setShatterFx({
        key,
        brokenWeaponId,
        fromLevel,
        colors: preVisual.sparkColors,
      });
      if (shatterFxTimerRef.current !== null) clearTimeout(shatterFxTimerRef.current);
      shatterFxTimerRef.current = setTimeout(() => {
        shatterFxTimerRef.current = null;
        setShatterFx(null);
      }, 760);
    },
    []
  );

  const executeEnhance = useCallback(() => {
    const res = attemptForge(stateRef.current);
    persistState(res.nextState);

    if (res.outcome === 'success') {
      successStreakRef.current += 1;
    } else {
      successStreakRef.current = 0;
    }

    const grade: ForgeSuccessGrade = res.successGrade ?? 'normal';

    if (!res.nextState.muted) {
      playForgeResultSound(res.outcome, {
        level: res.toLevel,
        streak: successStreakRef.current,
        isGreat: res.outcome === 'success' && grade === 'great',
      });
    }

    const activeWeapon = getForgeWeapon(res.nextState.weaponId);
    if (res.outcome === 'success') {
      triggerSuccessCelebration(res.toLevel, activeWeapon.accentHex, grade, res.bonusTicketGranted);
    } else if (res.outcome === 'shattered') {
      triggerShake();
      triggerShatterDebris(res.nextState.weaponId, res.fromLevel, activeWeapon.accentHex);
    } else if (res.outcome === 'downgrade') {
      triggerShake();
    }

    setBanner({
      text:
        res.outcome === 'success' && grade === 'great'
          ? copy.greatOutcome(res.fromLevel, res.toLevel, res.bonusTicketGranted)
          : copy.outcomes[res.outcome](res.fromLevel, res.toLevel),
      tone:
        res.outcome === 'success'
          ? grade === 'great'
            ? 'great'
            : 'success'
          : res.outcome === 'protected'
            ? 'warn'
            : 'danger',
    });
  }, [copy, persistState, triggerShake, triggerShatterDebris, triggerSuccessCelebration]);

  const handleEnhanceClick = () => {
    if (forging || state.level >= MAX_FORGE_LEVEL) return;
    if (!state.muted) {
      playForgeStrikeSound(state.level);
    }
    if (state.fastMode) {
      executeEnhance();
      return;
    }
    const castConfig = getForgeCastConfig(state.level);
    const castKey = ++fxKeyRef.current;
    setForgingCast({
      fromLevel: state.level,
      toLevel: state.level + 1,
      config: castConfig,
      key: castKey,
    });
    forgeTimerRef.current = setTimeout(() => {
      forgeTimerRef.current = null;
      setForgingCast(null);
      executeEnhance();
    }, castConfig.durationMs);
  };

  const handleFodderClick = () => {
    if (forging) return;
    const res = attemptFodderForge(stateRef.current);
    persistState(res.nextState);
    if (!res.nextState.muted) {
      playForgeResultSound(res.succeeded ? 'success' : 'downgrade', {
        level: res.succeeded ? 4 : 0,
        streak: 1,
      });
    }
    if (!res.succeeded) triggerShake();
    setBanner({
      text: copy.fodderOutcome(res.succeeded, res.nextState.fodderFailStreak),
      tone: res.succeeded ? 'neutral' : 'warn',
    });
  };

  const weapon = getForgeWeapon(state.weaponId);
  const power = computeWeaponPower(weapon, state.level);
  const nextRule = getForgeTierRule(state.level);
  const glow = getForgeGlowTier(state.level);
  const visualLevel = shatterFx ? shatterFx.fromLevel : state.level;
  const visual = getForgeVisualTier(visualLevel, weapon.accentHex);
  const isMaxed = state.level >= MAX_FORGE_LEVEL;
  const forgePhase: 'charging' | 'success' | 'shattered' | 'idle' = forgingCast
    ? 'charging'
    : shatterFx
      ? 'shattered'
      : successFx
        ? 'success'
        : 'idle';
  const swordAnim: SwordAnimState = shatterFx
    ? 'shattered'
    : forgingCast
      ? 'charging'
      : successFx
        ? 'triumph'
        : 'idle';
  return (
    <div data-testid="forge-game" className="p-3 pb-14 space-y-2.5 min-w-0">
      {/* Full-Viewport Ballistic Canvas 2D Fireworks & Normal/Great Prompt */}
      {successFx && (
        <div
          key={`page-fw-${successFx.grade}`}
          data-testid="forge-page-fireworks"
          data-success-grade={successFx.grade}
          data-large-count={successFx.largeCount}
          data-small-count={successFx.smallCount}
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-50 !mt-0 overflow-hidden"
        >
          <ForgeFireworksCanvas
            triggerKey={successFx.key}
            bursts={successFx.bursts}
            grade={successFx.grade}
          />

          {successFx.grade === 'great' ? (
            <div
              key={`toast-${successFx.key}`}
              data-testid="forge-celebration-toast"
              data-success-grade="great"
              className="laly-toast-pop-great absolute left-1/2 top-[13%] flex flex-col items-center gap-0.5 rounded-2xl px-3.5 py-1.5 text-center"
              style={{
                background: 'linear-gradient(135deg, #7c2d12 0%, #be123c 50%, #d97706 100%)',
                border: '1.5px solid #fde047',
                color: '#fffbeb',
                boxShadow: '0 8px 22px rgba(190, 18, 60, 0.3)',
                minWidth: '176px',
              }}
            >
              <span
                className="text-[9.5px] font-extrabold tracking-widest uppercase"
                style={{ color: '#fde047' }}
              >
                ★ {copy.greatBadge} ★
              </span>
              <span className="text-[16px] font-black leading-tight tracking-tight tabular-nums">
                {copy.greatToast(successFx.toLevel)}
              </span>
              <span className="text-[10px] font-semibold" style={{ color: '#fef3c7' }}>
                {copy.greatSubtitle(successFx.toLevel, successFx.bonusTicketGranted)}
              </span>
            </div>
          ) : (
            <div
              key={`toast-${successFx.key}`}
              data-testid="forge-celebration-toast"
              data-success-grade="normal"
              className="laly-toast-pop-normal absolute left-1/2 top-[10%] inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1 text-[11.5px] font-bold"
              style={{
                background: 'rgba(20, 83, 45, 0.94)',
                border: '1.5px solid #34d399',
                color: '#ecfdf5',
                boxShadow: '0 6px 16px rgba(5, 150, 105, 0.24)',
              }}
            >
              <Sparkles className="h-3.5 w-3.5 shrink-0" style={{ color: '#6ee7b7' }} />
              <span>{copy.normalToast(successFx.toLevel)}</span>
            </div>
          )}
        </div>
      )}
      {/* Weapon selector + toolbar toggles */}
      <div className="!mt-0 flex flex-wrap items-center justify-between gap-1.5">
        <div className="flex flex-wrap items-center gap-1 min-w-0">
          {FORGE_WEAPONS.map((item) => (
            <button
              key={item.id}
              type="button"
              data-testid={`forge-weapon-${item.id}`}
              disabled={forging}
              onClick={() => persistState({ ...stateRef.current, weaponId: item.id })}
              className={`laly-chip ${state.weaponId === item.id ? 'active' : ''}`}
            >
              {item.names[lang]}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            data-testid="forge-fast-toggle"
            aria-pressed={state.fastMode}
            onClick={() =>
              persistState({ ...stateRef.current, fastMode: !stateRef.current.fastMode })
            }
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
            data-testid="forge-reset-btn"
            disabled={forging}
            onClick={() => {
              if (shakeTimerRef.current !== null) {
                clearTimeout(shakeTimerRef.current);
                shakeTimerRef.current = null;
              }
              if (successFxTimerRef.current !== null) {
                clearTimeout(successFxTimerRef.current);
                successFxTimerRef.current = null;
              }
              if (shatterFxTimerRef.current !== null) {
                clearTimeout(shatterFxTimerRef.current);
                shatterFxTimerRef.current = null;
              }
              successStreakRef.current = 0;
              setShaking(false);
              setBanner(null);
              setSuccessFx(null);
              setShatterFx(null);
              persistState(resetForgeStats(stateRef.current));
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

      {/* Weapon Enhancement Stage Card (Stage-wide linked choreography) */}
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
        {/* Linked Stage Ambient Aura while Charging */}
        {forgingCast && (
          <div
            aria-hidden="true"
            className="laly-stage-aura-pulse pointer-events-none absolute inset-0 z-0"
            style={{
              background: `radial-gradient(circle at 26% 28%, ${forgingCast.config.trackBg} 0%, transparent 72%)`,
            }}
          />
        )}

        {/* Linked Energy Infusion Streams flowing from bar up into weapon (+6+) */}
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

        {/* Linked Stage-Wide Success Light Sweep */}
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

        {/* Linked Stage-Wide Shatter Crimson Veil & Debris Rain */}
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
                      idx % 3 === 0
                        ? '#ef4444'
                        : shatterFx.colors[idx % shatterFx.colors.length],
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
          {/* Progressive Living Weapon Art Showcase */}
          <div
            data-testid="forge-weapon-art"
            data-visual-tier={visual.tier}
            data-weapon-level={state.level}
            data-sword-anim={swordAnim}
            className={`relative flex h-20 w-20 shrink-0 items-center justify-center rounded-xl border transition-all duration-300 ${
              successFx ? 'laly-forge-levelup' : ''
            }`}
            style={{
              background: visual.tileBg,
              borderColor: forgingCast
                ? forgingCast.config.barColor
                : visual.tileBorder,
              boxShadow: forgingCast
                ? `inset 0 0 16px ${forgingCast.config.trackBg}`
                : state.level >= 9
                  ? `inset 0 0 14px ${visual.auraColor}`
                  : undefined,
            }}
          >
            {/* Converging Energy Charge Rings while forging */}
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
                    style={{
                      borderColor: forgingCast.config.barColor,
                      animationDelay: '0.32s',
                    }}
                  />
                )}
              </span>
            )}

            {/* Clipped sheen layer for +11+ */}
            {state.level >= 11 && !shatterFx && (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 overflow-hidden rounded-xl"
              >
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
              weaponId={shatterFx ? shatterFx.brokenWeaponId : state.weaponId}
              level={visualLevel}
              visual={visual}
              animState={swordAnim}
              castFxLevel={forgingCast?.config.fxLevel ?? 0}
            />

            {/* Success Color Burst Overlay */}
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
                        background:
                          idx % 4 === 3
                            ? '#ffffff'
                            : successFx.colors[idx % successFx.colors.length],
                        '--fx': pt.fx,
                        '--fy': pt.fy,
                      } as React.CSSProperties
                    }
                  />
                ))}
              </span>
            )}

            {/* Shatter Falling Debris Overlay */}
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
                        background:
                          idx % 3 === 0
                            ? '#ef4444'
                            : shatterFx.colors[idx % shatterFx.colors.length],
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
              style={{ background: state.level >= 10 ? glow.color : '#285a40', color: '#fffefa' }}
            >
              +{state.level}
            </span>
          </div>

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

        {/* Level-Scaled, Color-Shifting Cast Progress Bar with Cumulative VFX */}
        {forgingCast && (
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
              {/* +11+ Rising Ember Sparks */}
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
                          background:
                            forgingCast.config.fxColors[idx % forgingCast.config.fxColors.length],
                          animationDelay: sp.delay,
                          '--bx': sp.bx,
                          '--by': sp.by,
                        } as React.CSSProperties
                      }
                    />
                  ))}
                </span>
              )}

              {/* +13+ Mythic Staggered Fireworks Bursts */}
              {forgingCast.config.hasFireworks && (
                <span
                  data-testid="forge-bar-fireworks"
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 z-20 overflow-visible"
                >
                  {BAR_FIREWORK_CENTERS.map((fw, fIdx) => (
                    <span
                      key={fIdx}
                      className="absolute"
                      style={{ left: fw.left, top: fw.top }}
                    >
                      <span
                        className="laly-forge-bar-fw-ring absolute h-5 w-5 rounded-full border"
                        style={{
                          borderColor:
                            forgingCast.config.fxColors[
                              fIdx % forgingCast.config.fxColors.length
                            ],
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
                                  : forgingCast.config.fxColors[
                                      (fIdx + pIdx) % forgingCast.config.fxColors.length
                                    ],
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

              {/* Progress Track & Clipped Fill / Shimmer */}
              <div
                className="relative h-2.5 w-full overflow-hidden rounded-full"
                style={{
                  background: forgingCast.config.trackBg,
                  boxShadow: forgingCast.config.hasFlicker
                    ? `0 0 0 1px ${forgingCast.config.barColor}`
                    : undefined,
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
        )}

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

        {/* Action buttons */}
        <div className="relative z-10 flex items-center gap-2">
          <button
            type="button"
            data-testid="forge-enhance-btn"
            disabled={forging || isMaxed}
            onClick={handleEnhanceClick}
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
            {isMaxed ? (
              <Sparkles className="h-3.5 w-3.5" />
            ) : (
              <Flame className="h-3.5 w-3.5" />
            )}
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
            onClick={handleFodderClick}
            className="inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-[11.5px] font-semibold cursor-pointer hover:border-[var(--accent)] disabled:opacity-50"
            style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--ink)' }}
          >
            <Hammer className="h-3.5 w-3.5" />
            <span>{copy.fodderBtn}</span>
          </button>
        </div>

        {/* Protection Ticket & Fodder Streak Bar */}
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
              onChange={(e) =>
                persistState({ ...stateRef.current, useProtection: e.target.checked })
              }
              className="h-3.5 w-3.5 accent-[#285a40]"
            />
            <Shield className="h-3.5 w-3.5 shrink-0" style={{ color: '#d97706' }} />
            <span className="truncate">{copy.protectionLabel}</span>
          </label>

          <div className="flex items-center gap-1.5 shrink-0">
            <span
              data-testid="forge-ticket-count"
              className="font-bold tabular-nums"
              style={{ color: 'var(--accent)' }}
            >
              {copy.ticketsCount(state.protectionTickets)}
            </span>
            <button
              type="button"
              data-testid="forge-refill-tickets-btn"
              disabled={state.protectionTickets >= MAX_PROTECTION_TICKETS}
              onClick={() => persistState(refillProtectionTickets(stateRef.current))}
              className="inline-flex items-center gap-0.5 rounded border px-1.5 py-0.5 text-[10px] font-medium cursor-pointer hover:border-[var(--accent)] disabled:opacity-45 disabled:cursor-not-allowed"
              style={{
                background: 'var(--paper)',
                borderColor: 'var(--line)',
                color: 'var(--ink)',
              }}
            >
              <Plus className="h-2.5 w-2.5" />
              <span>{copy.refillBtn}</span>
            </button>
            <span
              data-testid="forge-fodder-streak"
              className="rounded px-1.5 py-0.5 text-[10px] font-semibold tabular-nums"
              style={{ background: 'var(--soft)', color: 'var(--muted)' }}
            >
              {copy.fodderStreak(state.fodderFailStreak)}
            </span>
          </div>
        </div>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-4 gap-1.5">
        <div
          className="rounded-lg border px-2 py-1.5 text-center"
          style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
        >
          <div className="text-[10px]" style={{ color: 'var(--muted)' }}>
            {copy.maxLevelLabel}
          </div>
          <div data-testid="forge-max-level" className="text-[13px] font-bold tabular-nums">
            +{state.maxLevelEver}
          </div>
        </div>
        <div
          className="rounded-lg border px-2 py-1.5 text-center"
          style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
        >
          <div className="text-[10px]" style={{ color: 'var(--muted)' }}>
            {copy.attemptsLabel}
          </div>
          <div className="text-[13px] font-bold tabular-nums">{state.attempts}</div>
        </div>
        <div
          className="rounded-lg border px-2 py-1.5 text-center"
          style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
        >
          <div className="text-[10px]" style={{ color: 'var(--muted)' }}>
            {copy.successRateStatLabel}
          </div>
          <div className="text-[13px] font-bold tabular-nums">
            {state.successCount}/{state.failCount}
          </div>
        </div>
        <div
          className="rounded-lg border px-2 py-1.5 text-center"
          style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
        >
          <div className="text-[10px]" style={{ color: 'var(--muted)' }}>
            {copy.shatterLabel}
          </div>
          <div
            className="text-[13px] font-bold tabular-nums"
            style={{ color: state.shatterCount > 0 ? 'var(--danger-fg)' : 'var(--ink)' }}
          >
            {state.shatterCount}
          </div>
        </div>
      </div>

      {/* Recent Logs */}
      <div
        className="rounded-xl border p-2.5 space-y-1.5"
        style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
      >
        <div className="text-[11px] font-semibold" style={{ color: 'var(--muted)' }}>
          {copy.logsTitle}
        </div>
        {state.logs.length === 0 ? (
          <div className="text-[11px] py-1" style={{ color: 'var(--muted)' }}>
            {copy.logsEmpty}
          </div>
        ) : (
          <ul data-testid="forge-log-list" className="space-y-1 max-h-36 overflow-y-auto radar-scroll">
            {state.logs.map((entry) => {
              const isGreatLog =
                !entry.isFodder &&
                entry.outcome === 'success' &&
                entry.successGrade === 'great';
              const badgeColor =
                entry.outcome === 'success'
                  ? isGreatLog
                    ? '#b45309'
                    : 'var(--accent)'
                  : entry.outcome === 'protected'
                    ? 'var(--warn-fg)'
                    : 'var(--danger-fg)';
              return (
                <li
                  key={entry.id}
                  className="flex items-center justify-between gap-2 text-[11px] rounded px-1.5 py-0.5"
                  style={{
                    background: isGreatLog ? '#fef3c7' : 'var(--bg)',
                  }}
                >
                  <span className="truncate font-medium flex items-center gap-1" style={{ color: badgeColor }}>
                    {isGreatLog && (
                      <span
                        className="shrink-0 rounded px-1 py-0 text-[9.5px] font-bold"
                        style={{ background: '#be123c', color: '#fffbeb' }}
                      >
                        {copy.logGreatTag}
                      </span>
                    )}
                    <span className="truncate">
                      {entry.isFodder
                        ? entry.outcome === 'success'
                          ? lang === 'zh'
                            ? '[垫子] 意外成功'
                            : '[Fodder] Success'
                          : lang === 'zh'
                            ? '[垫子] 破碎'
                            : '[Fodder] Broke'
                        : isGreatLog
                          ? copy.greatOutcome(entry.fromLevel, entry.toLevel, false)
                          : copy.outcomes[entry.outcome](entry.fromLevel, entry.toLevel)}
                    </span>
                  </span>
                  <span className="text-[10px] shrink-0 tabular-nums" style={{ color: 'var(--muted)' }}>
                    +{entry.fromLevel}→+{entry.toLevel}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
};
