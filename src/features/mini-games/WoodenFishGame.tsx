import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Flame, Play, RotateCcw, Square, Volume2, VolumeX } from 'lucide-react';
import type { Lang } from '../../types/radar';
import { closeGameAudio, playWoodenFishSound } from './sound';
import type {
  WoodenFishSkin,
  WoodenFishSpeed,
  WoodenFishState,
  WoodenFishTone,
} from './types';
import {
  DEFAULT_WOODEN_FISH_STATE,
  MAX_WOODEN_FISH_CUSTOM_TEXT_LEN,
  WOODEN_FISH_PRESETS,
  WOODEN_FISH_SPEED_MS,
  applyWoodenFishTap,
  getWoodenFishTitle,
  loadWoodenFishState,
  normalizeWoodenFishCustomText,
  resetWoodenFishStats,
  saveWoodenFishState,
} from './woodenFishEngine';

interface WoodenFishGameProps {
  lang: Lang;
}

interface FloatingPopup {
  id: number;
  text: string;
  x: number;
  y: number;
  isAltColor: boolean;
}

interface ImpactBurst {
  id: number;
  x: number;
  y: number;
}

interface SkinTheme {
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

const SKIN_ORDER: readonly WoodenFishSkin[] = ['sandalwood', 'classic', 'cyber', 'jade'];

const SKIN_THEMES: Record<WoodenFishSkin, SkinTheme> = {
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

const SPARK_VECTORS = [
  { sx: '-24px', sy: '-22px' },
  { sx: '0px', sy: '-28px' },
  { sx: '24px', sy: '-20px' },
  { sx: '-28px', sy: '-6px' },
  { sx: '28px', sy: '-4px' },
  { sx: '12px', sy: '-26px' },
] as const;

const COPY: Record<
  Lang,
  {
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
> = {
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

function clampNum(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

const MALLET_HEAD_OFFSET_PX = 22.4;

function formatOverlayTransform(x: number, y: number): string {
  return `translate3d(${(x - MALLET_HEAD_OFFSET_PX).toFixed(1)}px, ${(y - MALLET_HEAD_OFFSET_PX).toFixed(1)}px, 0)`;
}

export const WoodenFishGame: React.FC<WoodenFishGameProps> = ({ lang }) => {
  const copy = COPY[lang];
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const [state, setState] = useState<WoodenFishState>(DEFAULT_WOODEN_FISH_STATE);
  const [hydrated, setHydrated] = useState(false);
  const [popups, setPopups] = useState<FloatingPopup[]>([]);
  const [burst, setBurst] = useState<ImpactBurst | null>(null);
  const [isStageHovered, setIsStageHovered] = useState(false);
  const [spaceWake, setSpaceWake] = useState(false);

  const stateRef = useRef<WoodenFishState>(state);
  stateRef.current = state;
  const lastTapAtRef = useRef<number>(0);
  const popupIdRef = useRef<number>(0);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const fishBtnRef = useRef<HTMLButtonElement | null>(null);
  const malletOverlayRef = useRef<HTMLDivElement | null>(null);
  const malletOrientRef = useRef<SVGGElement | null>(null);
  const malletStrikeRef = useRef<SVGGElement | null>(null);
  const fishBodyRef = useRef<SVGGElement | null>(null);
  const hasPointerPosRef = useRef<boolean>(false);
  const malletSideRef = useRef<'left' | 'right'>('right');
  const cursorPosRef = useRef<{ x: number; y: number }>({ x: 185, y: 108 });
  const poseInitializedRef = useRef<boolean>(false);
  const malletAnimRef = useRef<Animation | null>(null);
  const fishAnimRef = useRef<Animation | null>(null);
  const spaceWakeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cleanupTimersRef = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());

  const theme = SKIN_THEMES[state.skin] ?? SKIN_THEMES.sandalwood;
  const zenTitle = getWoodenFishTitle(state.totalCount, lang);
  const isMalletReady = isStageHovered || state.autoEnabled || spaceWake;

  useEffect(() => {
    let cancelled = false;
    void loadWoodenFishState().then((loaded) => {
      if (cancelled) return;
      setState(loaded);
      setHydrated(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const persistState = useCallback((next: WoodenFishState) => {
    stateRef.current = next;
    setState(next);
    void saveWoodenFishState(next);
  }, []);

  const getDefaultCrownPos = useCallback(() => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) {
      return { x: 185, y: 108, width: 334, height: 248 };
    }
    return {
      x: rect.width * 0.56,
      y: rect.height * 0.44,
      width: rect.width,
      height: rect.height,
    };
  }, []);

  const getRestingParkPos = useCallback(() => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) {
      return { x: 230, y: 124 };
    }
    return { x: rect.width * 0.72, y: rect.height * 0.5 };
  }, []);

  const getClampedStagePoint = useCallback((clientX: number, clientY: number) => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) {
      return { x: 185, y: 108, width: 334, height: 248 };
    }
    return {
      x: clampNum(clientX - rect.left, 18, rect.width - 18),
      y: clampNum(clientY - rect.top, 22, rect.height - 18),
      width: rect.width,
      height: rect.height,
    };
  }, []);

  const getWoodfishCenter = useCallback(() => {
    const stageRect = stageRef.current?.getBoundingClientRect();
    if (!stageRect || stageRect.width <= 0 || stageRect.height <= 0) {
      return { cx: 167, cy: 130 };
    }
    const fishRect = fishBtnRef.current?.getBoundingClientRect();
    if (!fishRect || fishRect.width <= 0 || fishRect.height <= 0) {
      return { cx: stageRect.width * 0.5, cy: stageRect.height * 0.54 };
    }
    return {
      cx: fishRect.left - stageRect.left + fishRect.width * 0.5,
      cy: fishRect.top - stageRect.top + fishRect.height * 0.52,
    };
  }, []);

  const applyMalletOrientation = useCallback(
    (mx: number, my: number, forceRight = false) => {
      const orientEl = malletOrientRef.current;
      const stageEl = stageRef.current;
      if (forceRight) {
        malletSideRef.current = 'right';
        if (stageEl) stageEl.setAttribute('data-mallet-side', 'right');
        if (orientEl) orientEl.style.transform = 'scaleX(1) rotate(0deg)';
        return;
      }
      const { cx, cy } = getWoodfishCenter();
      const dx = mx - cx;
      const dy = my - cy;
      let side = malletSideRef.current;
      if (dx < -6) side = 'left';
      else if (dx > 6) side = 'right';
      malletSideRef.current = side;
      if (stageEl) stageEl.setAttribute('data-mallet-side', side);
      if (orientEl) {
        const flipX = side === 'left' ? -1 : 1;
        const tiltDeg = clampNum(-dy * 0.12, -12, 14);
        orientEl.style.transform = `scaleX(${flipX}) rotate(${tiltDeg.toFixed(1)}deg)`;
      }
    },
    [getWoodfishCenter]
  );

  useEffect(() => {
    const overlayEl = malletOverlayRef.current;
    if (!overlayEl) return;
    const isInitial = !poseInitializedRef.current;
    poseInitializedRef.current = true;
    if (isStageHovered && hasPointerPosRef.current) {
      return;
    }
    const pos = isMalletReady ? getDefaultCrownPos() : getRestingParkPos();
    applyMalletOrientation(pos.x, pos.y, true);
    overlayEl.style.transition = isInitial
      ? 'none'
      : isMalletReady
        ? 'transform 260ms cubic-bezier(0.34, 1.56, 0.64, 1), opacity 200ms ease'
        : 'transform 360ms cubic-bezier(0.22, 1, 0.36, 1), opacity 220ms ease';
    overlayEl.style.transform = formatOverlayTransform(pos.x, pos.y);
    overlayEl.style.opacity = isMalletReady ? '1' : '0.72';
  }, [isMalletReady, isStageHovered, applyMalletOrientation, getDefaultCrownPos, getRestingParkPos]);

  const handleStagePointerEnter = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const overlayEl = malletOverlayRef.current;
      const pt = getClampedStagePoint(e.clientX, e.clientY);
      hasPointerPosRef.current = true;
      cursorPosRef.current = { x: pt.x, y: pt.y };
      applyMalletOrientation(pt.x, pt.y);
      setIsStageHovered(true);
      if (overlayEl) {
        const overUtility = Boolean(
          (e.target as HTMLElement | null)?.closest(
            '[data-testid="fish-mute-btn"], [data-testid="fish-reset-btn"]'
          )
        );
        overlayEl.style.transition = 'transform 120ms ease-out, opacity 160ms ease';
        overlayEl.style.transform = formatOverlayTransform(pt.x, pt.y);
        overlayEl.style.opacity = overUtility ? '0.35' : '1';
      }
    },
    [applyMalletOrientation, getClampedStagePoint]
  );

  const handleStagePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const overlayEl = malletOverlayRef.current;
      const pt = getClampedStagePoint(e.clientX, e.clientY);
      hasPointerPosRef.current = true;
      cursorPosRef.current = { x: pt.x, y: pt.y };
      applyMalletOrientation(pt.x, pt.y);
      if (!overlayEl) return;
      const overUtility = Boolean(
        (e.target as HTMLElement | null)?.closest(
          '[data-testid="fish-mute-btn"], [data-testid="fish-reset-btn"]'
        )
      );
      overlayEl.style.transition = 'opacity 140ms ease';
      overlayEl.style.transform = formatOverlayTransform(pt.x, pt.y);
      overlayEl.style.opacity = overUtility ? '0.35' : '1';
    },
    [applyMalletOrientation, getClampedStagePoint]
  );

  const handleStagePointerLeave = useCallback(() => {
    hasPointerPosRef.current = false;
    applyMalletOrientation(0, 0, true);
    setIsStageHovered(false);
  }, [applyMalletOrientation]);

  const playStrikeMotion = useCallback(() => {
    const malletEl = malletStrikeRef.current;
    if (malletEl && typeof malletEl.animate === 'function') {
      malletAnimRef.current?.cancel();
      malletAnimRef.current = malletEl.animate(
        [
          { transform: 'rotate(16deg)', easing: 'cubic-bezier(0.32, 0, 0.67, 0)' },
          { transform: 'rotate(-4deg)', offset: 0.24 },
          {
            transform: 'rotate(-4deg)',
            offset: 0.36,
            easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
          },
          { transform: 'rotate(19deg)', offset: 0.8 },
          { transform: 'rotate(16deg)' },
        ],
        { duration: 220, easing: 'linear' }
      );
    }

    const fishEl = fishBodyRef.current;
    if (fishEl && typeof fishEl.animate === 'function') {
      fishAnimRef.current?.cancel();
      fishAnimRef.current = fishEl.animate(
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
        { duration: 220, easing: 'linear' }
      );
    }
  }, []);

  const triggerStrike = useCallback(
    (e?: React.MouseEvent<HTMLButtonElement>) => {
      const now = Date.now();
      const prev = stateRef.current;
      const next = applyWoodenFishTap(prev, now, lastTapAtRef.current);
      lastTapAtRef.current = now;
      persistState(next);

      const defaults = getDefaultCrownPos();
      let hitX = hasPointerPosRef.current ? cursorPosRef.current.x : defaults.x;
      let hitY = hasPointerPosRef.current ? cursorPosRef.current.y : defaults.y;
      if (e && (e.clientX !== 0 || e.clientY !== 0)) {
        const pt = getClampedStagePoint(e.clientX, e.clientY);
        hitX = pt.x;
        hitY = pt.y;
        cursorPosRef.current = { x: hitX, y: hitY };
      }

      if (!next.muted) {
        const { cx, cy } = getWoodfishCenter();
        const offsetRatio = clampNum(Math.hypot(hitX - cx, hitY - cy) / 90, 0, 1);
        playWoodenFishSound(next.tone, { offsetRatio });
      }

      playStrikeMotion();

      const id = ++popupIdRef.current;
      setBurst({ id, x: hitX, y: hitY });

      const textX = clampNum(hitX + ((id % 3) - 1) * 10, 48, defaults.width - 48);
      const textY = clampNum(hitY - 32, 42, Math.max(42, defaults.height - 44));
      const text = next.customText || (lang === 'zh' ? '功德 +1' : 'Merit +1');
      setPopups((prevPopups) => [
        ...prevPopups.slice(-7),
        { id, text, x: textX, y: textY, isAltColor: id % 2 === 0 },
      ]);

      const removeTimer = setTimeout(() => {
        cleanupTimersRef.current.delete(removeTimer);
        setPopups((curr) => curr.filter((p) => p.id !== id));
      }, 880);
      cleanupTimersRef.current.add(removeTimer);
    },
    [getClampedStagePoint, getDefaultCrownPos, getWoodfishCenter, lang, persistState, playStrikeMotion]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || e.repeat) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      e.preventDefault();
      setSpaceWake(true);
      if (spaceWakeTimerRef.current !== null) {
        clearTimeout(spaceWakeTimerRef.current);
      }
      spaceWakeTimerRef.current = setTimeout(() => {
        spaceWakeTimerRef.current = null;
        setSpaceWake(false);
      }, 1800);
      triggerStrike();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [triggerStrike]);

  useEffect(() => {
    if (!hydrated || !state.autoEnabled) return;
    const ms = WOODEN_FISH_SPEED_MS[state.autoSpeed] ?? 450;
    const timer = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      triggerStrike();
    }, ms);
    return () => clearInterval(timer);
  }, [hydrated, state.autoEnabled, state.autoSpeed, triggerStrike]);

  useEffect(() => {
    return () => {
      malletAnimRef.current?.cancel();
      fishAnimRef.current?.cancel();
      if (spaceWakeTimerRef.current !== null) {
        clearTimeout(spaceWakeTimerRef.current);
      }
      for (const timer of cleanupTimersRef.current) {
        clearTimeout(timer);
      }
      cleanupTimersRef.current.clear();
      closeGameAudio();
    };
  }, []);

  const presets = WOODEN_FISH_PRESETS[lang];
  const bodyGradId = `${uid}-body`;
  const malletHeadGradId = `${uid}-mallet`;
  const stageAccentGradId = `${uid}-rim`;

  return (
    <div data-testid="wooden-fish-game" className="p-3 pb-14 space-y-3 min-w-0">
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

      {/* Interactive Stage */}
      <div
        ref={stageRef}
        data-testid="fish-stage"
        data-mallet-state={isMalletReady ? 'ready' : 'resting'}
        data-mallet-side="right"
        onPointerEnter={handleStagePointerEnter}
        onPointerMove={handleStagePointerMove}
        onPointerLeave={handleStagePointerLeave}
        className="relative flex flex-col items-center justify-center rounded-xl border px-3 pt-12 pb-4 overflow-hidden select-none transition-colors duration-200"
        style={{ background: theme.stageBackground, borderColor: theme.stageBorder }}
      >
        {/* Top-left rank & combo */}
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

        {/* Top-right sound & reset */}
        <div className="absolute top-2 right-2 flex items-center gap-1">
          <button
            type="button"
            data-testid="fish-mute-btn"
            onClick={() => persistState({ ...stateRef.current, muted: !stateRef.current.muted })}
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
            onClick={() => persistState(resetWoodenFishStats(stateRef.current))}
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

        {/* Floating merit popups at strike position */}
        {popups.map((popup) => (
          <span
            key={popup.id}
            className="laly-fish-float pointer-events-none absolute z-30 font-bold text-[14px] whitespace-nowrap"
            style={{
              left: `${popup.x}px`,
              top: `${popup.y}px`,
              color: popup.isAltColor ? theme.popupSecondary : theme.popupPrimary,
            }}
          >
            {popup.text}
          </span>
        ))}

        {/* Impact sparks at strike position */}
        {burst && (
          <span
            key={`sparks-${burst.id}`}
            aria-hidden="true"
            className="pointer-events-none absolute z-10"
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

        <button
          ref={fishBtnRef}
          type="button"
          data-testid="fish-tap-btn"
          onClick={triggerStrike}
          aria-label={copy.tapHint}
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
                stroke={state.skin === 'cyber' ? `url(#${stageAccentGradId})` : theme.bodyStroke}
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
              {state.skin === 'cyber' && (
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
          className="pointer-events-none absolute top-0 left-0 z-20 will-change-transform"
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

        <p className="text-[11px] mt-0.5 font-medium" style={{ color: theme.hintText }}>
          {copy.tapHint}
        </p>
      </div>

      {/* Controls: Skins + Presets + Custom Text + Auto */}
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
                  onClick={() => persistState({ ...stateRef.current, skin: skinId })}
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
                onClick={() => persistState({ ...stateRef.current, customText: preset })}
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
              persistState({
                ...stateRef.current,
                customText: normalizeWoodenFishCustomText(
                  e.target.value,
                  e.target.value ? e.target.value : presets[0]
                ),
              })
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
            onClick={() =>
              persistState({ ...stateRef.current, autoEnabled: !stateRef.current.autoEnabled })
            }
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
              onChange={(e) =>
                persistState({
                  ...stateRef.current,
                  autoSpeed: e.target.value as WoodenFishSpeed,
                })
              }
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
              onChange={(e) =>
                persistState({ ...stateRef.current, tone: e.target.value as WoodenFishTone })
              }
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
    </div>
  );
};
