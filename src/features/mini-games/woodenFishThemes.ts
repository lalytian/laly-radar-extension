import type { Lang } from '../../types/radar';
import type { WoodenFishSkin, WoodenFishSpeed, WoodenFishTone } from './types';

export interface FloatingPopup {
  id: number;
  text: string;
  x: number;
  y: number;
  isAltColor: boolean;
  expiresAt: number;
}

export interface ImpactBurst {
  id: number;
  x: number;
  y: number;
}

export interface SkinTheme {
  id: WoodenFishSkin;
  labels: Record<Lang, string>;
  swatchHex: string;
  isDarkStage: boolean;
  stageBackground: string;
  stageBorder: string;
  badgeBg: string;
  badgeText: string;
  iconBtnBg: string;
  iconBtnBorder: string;
  iconBtnText: string;
  hintText: string;
  popupPrimary: string;
  popupSecondary: string;
  ripplePrimary: string;
  rippleSecondary: string;
  sparkPrimary: string;
  sparkSecondary: string;
  shadowFill: string;
  cushionMain: string;
  cushionShade: string;
  cushionTrim: string;
  bodyStops: [string, string, string];
  bodyStroke: string;
  cavityFill: string;
  cavityStroke: string;
  highlightStroke: string;
  highlightOpacity: number;
  carvingStroke: string;
  carvingOpacity: number;
  malletShaft: string;
  malletShaftHighlight: string;
  malletCollar: string;
  malletHeadStops: [string, string];
  malletHeadStroke: string;
}

export const SKIN_ORDER: readonly WoodenFishSkin[] = ['sandalwood', 'classic', 'cyber', 'jade'];

export const SKIN_THEMES: Record<WoodenFishSkin, SkinTheme> = {
  sandalwood: {
    id: 'sandalwood',
    labels: { zh: '檀木', en: 'Wood' },
    swatchHex: '#b45309',
    isDarkStage: false,
    stageBackground: 'radial-gradient(circle at 50% 42%, #fffbeb 0%, #f5efe0 68%, #ebe2ce 100%)',
    stageBorder: 'var(--line)',
    badgeBg: 'rgba(180, 83, 9, 0.12)',
    badgeText: '#92400e',
    iconBtnBg: 'rgba(255, 255, 255, 0.78)',
    iconBtnBorder: 'rgba(180, 83, 9, 0.22)',
    iconBtnText: '#78350f',
    hintText: '#7c6a53',
    popupPrimary: '#b45309',
    popupSecondary: '#285a40',
    ripplePrimary: 'rgba(180, 83, 9, 0.82)',
    rippleSecondary: 'rgba(153, 27, 27, 0.5)',
    sparkPrimary: '#d97706',
    sparkSecondary: '#991b1b',
    shadowFill: 'rgba(69, 26, 3, 0.16)',
    cushionMain: '#991b1b',
    cushionShade: '#7f1d1d',
    cushionTrim: '#f59e0b',
    bodyStops: ['#d97706', '#9a3412', '#5c1d0c'],
    bodyStroke: '#451a03',
    cavityFill: '#2a0d04',
    cavityStroke: '#451a03',
    highlightStroke: '#fde68a',
    highlightOpacity: 0.55,
    carvingStroke: '#fcd34d',
    carvingOpacity: 0.42,
    malletShaft: '#78350f',
    malletShaftHighlight: '#b45309',
    malletCollar: '#d97706',
    malletHeadStops: ['#fef3c7', '#d97706'],
    malletHeadStroke: '#78350f',
  },
  classic: {
    id: 'classic',
    labels: { zh: '禅黑', en: 'Zen' },
    swatchHex: '#18181b',
    isDarkStage: true,
    stageBackground: 'radial-gradient(circle at 50% 40%, #27272a 0%, #141418 70%, #09090b 100%)',
    stageBorder: '#27272a',
    badgeBg: 'rgba(250, 204, 21, 0.14)',
    badgeText: '#fde047',
    iconBtnBg: 'rgba(255, 255, 255, 0.08)',
    iconBtnBorder: 'rgba(255, 255, 255, 0.16)',
    iconBtnText: '#e4e4e7',
    hintText: '#a1a1aa',
    popupPrimary: '#fde047',
    popupSecondary: '#fafafa',
    ripplePrimary: 'rgba(250, 204, 21, 0.72)',
    rippleSecondary: 'rgba(244, 244, 245, 0.42)',
    sparkPrimary: '#fde047',
    sparkSecondary: '#fafafa',
    shadowFill: 'rgba(0, 0, 0, 0.45)',
    cushionMain: '#3f3f46',
    cushionShade: '#27272a',
    cushionTrim: '#d4d4d8',
    bodyStops: ['#fafafa', '#e4e4e7', '#a1a1aa'],
    bodyStroke: '#d4d4d8',
    cavityFill: '#141418',
    cavityStroke: '#71717a',
    highlightStroke: '#ffffff',
    highlightOpacity: 0.8,
    carvingStroke: '#71717a',
    carvingOpacity: 0.35,
    malletShaft: '#d4d4d8',
    malletShaftHighlight: '#ffffff',
    malletCollar: '#eab308',
    malletHeadStops: ['#ffffff', '#d4d4d8'],
    malletHeadStroke: '#a1a1aa',
  },
  cyber: {
    id: 'cyber',
    labels: { zh: '赛博', en: 'Cyber' },
    swatchHex: '#00f0ff',
    isDarkStage: true,
    stageBackground: 'radial-gradient(circle at 50% 38%, #1e0836 0%, #0d031c 68%, #05010d 100%)',
    stageBorder: '#3b0764',
    badgeBg: 'rgba(0, 240, 255, 0.14)',
    badgeText: '#67e8f9',
    iconBtnBg: 'rgba(0, 240, 255, 0.08)',
    iconBtnBorder: 'rgba(0, 240, 255, 0.28)',
    iconBtnText: '#a5f3fc',
    hintText: '#c4b5fd',
    popupPrimary: '#00f0ff',
    popupSecondary: '#ff4da6',
    ripplePrimary: 'rgba(0, 240, 255, 0.78)',
    rippleSecondary: 'rgba(255, 77, 166, 0.58)',
    sparkPrimary: '#00f0ff',
    sparkSecondary: '#ff4da6',
    shadowFill: 'rgba(0, 240, 255, 0.14)',
    cushionMain: '#1f0b38',
    cushionShade: '#0e031d',
    cushionTrim: '#00f0ff',
    bodyStops: ['#2e1065', '#170533', '#090216'],
    bodyStroke: '#00f0ff',
    cavityFill: '#0b021a',
    cavityStroke: '#ff4da6',
    highlightStroke: '#a5f3fc',
    highlightOpacity: 0.68,
    carvingStroke: '#ff4da6',
    carvingOpacity: 0.68,
    malletShaft: '#67e8f9',
    malletShaftHighlight: '#ecfeff',
    malletCollar: '#ff4da6',
    malletHeadStops: ['#67e8f9', '#7c3aed'],
    malletHeadStroke: '#ff4da6',
  },
  jade: {
    id: 'jade',
    labels: { zh: '禅玉', en: 'Jade' },
    swatchHex: '#10b981',
    isDarkStage: false,
    stageBackground: 'radial-gradient(circle at 50% 42%, #ecfdf5 0%, #dcf5eb 68%, #c7eadc 100%)',
    stageBorder: '#a7f3d0',
    badgeBg: 'rgba(16, 185, 129, 0.14)',
    badgeText: '#065f46',
    iconBtnBg: 'rgba(255, 255, 255, 0.8)',
    iconBtnBorder: 'rgba(16, 185, 129, 0.25)',
    iconBtnText: '#065f46',
    hintText: '#3f6e5c',
    popupPrimary: '#047857',
    popupSecondary: '#b45309',
    ripplePrimary: 'rgba(5, 150, 105, 0.78)',
    rippleSecondary: 'rgba(217, 119, 6, 0.48)',
    sparkPrimary: '#059669',
    sparkSecondary: '#d97706',
    shadowFill: 'rgba(6, 78, 59, 0.14)',
    cushionMain: '#78350f',
    cushionShade: '#451a03',
    cushionTrim: '#fbbf24',
    bodyStops: ['#6ee7b7', '#10b981', '#065f46'],
    bodyStroke: '#064e3b',
    cavityFill: '#022c22',
    cavityStroke: '#064e3b',
    highlightStroke: '#ecfdf5',
    highlightOpacity: 0.72,
    carvingStroke: '#d1fae5',
    carvingOpacity: 0.55,
    malletShaft: '#065f46',
    malletShaftHighlight: '#34d399',
    malletCollar: '#f59e0b',
    malletHeadStops: ['#fef9c3', '#34d399'],
    malletHeadStroke: '#064e3b',
  },
};

export const SPARK_VECTORS = [
  { sx: '-24px', sy: '-22px' },
  { sx: '0px', sy: '-28px' },
  { sx: '24px', sy: '-20px' },
  { sx: '-28px', sy: '-6px' },
  { sx: '28px', sy: '-4px' },
  { sx: '12px', sy: '-26px' },
] as const;

export interface WoodenFishCopy {
  todayLabel: string;
  totalLabel: string;
  comboLabel: string;
  tapHint: string;
  autoStart: string;
  autoStop: string;
  speedLabel: string;
  speeds: Record<WoodenFishSpeed, string>;
  toneLabel: string;
  tones: Record<WoodenFishTone, string>;
  skinLabel: string;
  textLabel: string;
  textPlaceholder: string;
  resetTitle: string;
  muteTitle: string;
  unmuteTitle: string;
}

export const WOODEN_FISH_COPY: Record<Lang, WoodenFishCopy> = {
  zh: {
    todayLabel: '今日敲击',
    totalLabel: '累计次数',
    comboLabel: '最高连击',
    tapHint: '点击木鱼 或 按空格键敲击',
    autoStart: '自动敲击',
    autoStop: '停止自动',
    speedLabel: '节奏',
    speeds: { slow: '慢禅', normal: '常速', fast: '急敲' },
    toneLabel: '音色',
    tones: { crisp: '清脆木鱼', deep: '沉稳古寺', cyber: '赛博电子' },
    skinLabel: '皮肤',
    textLabel: '飘字文案',
    textPlaceholder: '自定义飘字（最多16字）',
    resetTitle: '清零统计',
    muteTitle: '静音',
    unmuteTitle: '开启音效',
  },
  en: {
    todayLabel: 'Today',
    totalLabel: 'Total',
    comboLabel: 'Best Combo',
    tapHint: 'Click woodfish or press Space',
    autoStart: 'Auto Tap',
    autoStop: 'Stop Auto',
    speedLabel: 'Pace',
    speeds: { slow: 'Slow', normal: 'Normal', fast: 'Fast' },
    toneLabel: 'Tone',
    tones: { crisp: 'Crisp Wood', deep: 'Deep Temple', cyber: 'Cyber Pulse' },
    skinLabel: 'Skin',
    textLabel: 'Floating Text',
    textPlaceholder: 'Custom popup text (max 16)',
    resetTitle: 'Reset stats',
    muteTitle: 'Mute sound',
    unmuteTitle: 'Enable sound',
  },
};

export function clampNum(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

export const MALLET_HEAD_OFFSET_PX = 22.4;

export function formatOverlayTransform(x: number, y: number): string {
  return `translate3d(${(x - MALLET_HEAD_OFFSET_PX).toFixed(1)}px, ${(y - MALLET_HEAD_OFFSET_PX).toFixed(1)}px, 0)`;
}

export function animateWoodenFishStrike(
  malletEl: SVGGElement | null,
  fishEl: SVGGElement | null,
  malletAnimRef: { current: Animation | null },
  fishAnimRef: { current: Animation | null },
  durationMs = 220
): void {
  const dur = clampNum(Math.round(durationMs), 120, 220);
  if (malletEl && typeof malletEl.animate === 'function') {
    malletAnimRef.current?.cancel();
    const anim = malletEl.animate(
      [
        { transform: 'rotate(16deg)', easing: 'cubic-bezier(0.32, 0, 0.67, 0)' },
        { transform: 'rotate(-4deg)', offset: 0.24 },
        { transform: 'rotate(-4deg)', offset: 0.36, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
        { transform: 'rotate(19deg)', offset: 0.8 },
        { transform: 'rotate(16deg)' },
      ],
      { duration: dur, easing: 'linear' }
    );
    const release = () => {
      if (malletAnimRef.current === anim) malletAnimRef.current = null;
    };
    anim.onfinish = release;
    anim.oncancel = release;
    malletAnimRef.current = anim;
  }

  if (fishEl && typeof fishEl.animate === 'function') {
    fishAnimRef.current?.cancel();
    const anim = fishEl.animate(
      [
        { transform: 'scale(1, 1) translateY(0px)', easing: 'cubic-bezier(0.32, 0, 0.67, 0)' },
        { transform: 'scale(1.045, 0.925) translateY(3px)', offset: 0.24 },
        {
          transform: 'scale(1.045, 0.925) translateY(3px)',
          offset: 0.36,
          easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
        },
        { transform: 'scale(0.985, 1.02) translateY(-1px)', offset: 0.78 },
        { transform: 'scale(1, 1) translateY(0px)' },
      ],
      { duration: dur, easing: 'linear' }
    );
    const release = () => {
      if (fishAnimRef.current === anim) fishAnimRef.current = null;
    };
    anim.onfinish = release;
    anim.oncancel = release;
    fishAnimRef.current = anim;
  }
}
