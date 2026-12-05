import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import type { Lang } from '../../types/radar';
import { useGameSession } from '../game-platform/useGameSession';
import { playWoodenFishSound, unlockGameAudio } from './sound';
import {
  addUnconvertedMerit,
  computeWoodfishTapMerit,
  getMalletTierMeta,
  getWoodfishTierMeta,
} from './gameEconomy';
import type { WoodenFishState } from './types';
import {
  WOODEN_FISH_PRESETS,
  WOODEN_FISH_SPEED_MS,
  applyWoodenFishTap,
  getWoodenFishTitle,
  resetWoodenFishStats,
} from './woodenFishEngine';
import {
  SKIN_THEMES,
  WOODEN_FISH_COPY,
  animateWoodenFishStrike,
  clampNum,
  formatOverlayTransform,
  type FloatingPopup,
  type ImpactBurst,
} from './woodenFishThemes';
import { WoodenFishControls, WoodenFishHeaderStrip } from './WoodenFishControls';
import { WoodenFishStage } from './WoodenFishStage';

interface WoodenFishGameProps {
  lang: Lang;
  onOpenMall?: () => void;
}

export const WoodenFishGame: React.FC<WoodenFishGameProps> = ({ lang, onOpenMall }) => {
  const copy = WOODEN_FISH_COPY[lang];
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const {
    state,
    stateRef,
    hydrated,
    wallet,
    walletRef,
    sessionVisible,
    updateState,
    flushNow,
    mutateWallet,
  } = useGameSession<WoodenFishState>('wooden-fish');

  const [popups, setPopups] = useState<FloatingPopup[]>([]);
  const [burst, setBurst] = useState<ImpactBurst | null>(null);
  const [isStageHovered, setIsStageHovered] = useState(false);
  const [spaceWake, setSpaceWake] = useState(false);

  const pendingMeritDeltaRef = useRef<number>(0);
  const meritFlushTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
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
  const idleVisualTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastBurstAtRef = useRef<number>(0);
  const stageMetricsRef = useRef<{ width: number; height: number; cx: number; cy: number }>({
    width: 334,
    height: 248,
    cx: 167,
    cy: 130,
  });

  const theme = SKIN_THEMES[state.skin] ?? SKIN_THEMES.sandalwood;
  const zenTitle = getWoodenFishTitle(state.totalCount, lang);
  const isMalletReady = isStageHovered || state.autoEnabled || spaceWake;

  const flushPendingMerit = useCallback(() => {
    if (meritFlushTimerRef.current !== null) {
      clearTimeout(meritFlushTimerRef.current);
      meritFlushTimerRef.current = null;
    }
    const delta = pendingMeritDeltaRef.current;
    if (delta <= 0) return;
    pendingMeritDeltaRef.current = 0;
    void mutateWallet((latest) => ({
      nextWallet: addUnconvertedMerit(latest, delta),
      result: undefined,
    })).catch(() => undefined);
  }, [mutateWallet]);

  const flushPendingSave = useCallback(() => {
    flushNow();
    flushPendingMerit();
  }, [flushNow, flushPendingMerit]);

  const persistImmediate = useCallback(
    (next: WoodenFishState) => {
      updateState(next, { immediate: true });
      flushPendingMerit();
    },
    [flushPendingMerit, updateState]
  );

  const scheduleTapPersist = useCallback(
    (next: WoodenFishState) => {
      updateState(next);
      if (meritFlushTimerRef.current === null) {
        meritFlushTimerRef.current = setTimeout(() => {
          meritFlushTimerRef.current = null;
          flushPendingMerit();
        }, 800);
      }
    },
    [flushPendingMerit, updateState]
  );

  const measureStageMetrics = useCallback(() => {
    const stageRect = stageRef.current?.getBoundingClientRect();
    if (!stageRect || stageRect.width <= 0 || stageRect.height <= 0) return;
    const fishRect = fishBtnRef.current?.getBoundingClientRect();
    const cx =
      fishRect && fishRect.width > 0
        ? fishRect.left - stageRect.left + fishRect.width * 0.5
        : stageRect.width * 0.5;
    const cy =
      fishRect && fishRect.height > 0
        ? fishRect.top - stageRect.top + fishRect.height * 0.52
        : stageRect.height * 0.54;
    stageMetricsRef.current = { width: stageRect.width, height: stageRect.height, cx, cy };
  }, []);

  useEffect(() => {
    measureStageMetrics();
    const stageEl = stageRef.current;
    let observer: ResizeObserver | null = null;
    if (stageEl && typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(() => measureStageMetrics());
      observer.observe(stageEl);
    }
    window.addEventListener('resize', measureStageMetrics);
    return () => {
      window.removeEventListener('resize', measureStageMetrics);
      observer?.disconnect();
    };
  }, [measureStageMetrics]);

  const getClampedStagePoint = useCallback((clientX: number, clientY: number) => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) {
      const m = stageMetricsRef.current;
      return { x: m.width * 0.56, y: m.height * 0.44, width: m.width, height: m.height };
    }
    return {
      x: clampNum(clientX - rect.left, 18, rect.width - 18),
      y: clampNum(clientY - rect.top, 22, rect.height - 18),
      width: rect.width,
      height: rect.height,
    };
  }, []);

  const applyMalletOrientation = useCallback((mx: number, my: number, forceRight = false) => {
    const orientEl = malletOrientRef.current;
    const stageEl = stageRef.current;
    if (forceRight) {
      malletSideRef.current = 'right';
      if (stageEl) stageEl.setAttribute('data-mallet-side', 'right');
      if (orientEl) orientEl.style.transform = 'scaleX(1) rotate(0deg)';
      return;
    }
    const { cx, cy } = stageMetricsRef.current;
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
  }, []);

  useEffect(() => {
    const overlayEl = malletOverlayRef.current;
    if (!overlayEl) return;
    const isInitial = !poseInitializedRef.current;
    poseInitializedRef.current = true;
    if (isStageHovered && hasPointerPosRef.current) return;
    const m = stageMetricsRef.current;
    const pos = isMalletReady
      ? { x: m.width * 0.56, y: m.height * 0.44 }
      : { x: m.width * 0.72, y: m.height * 0.5 };
    applyMalletOrientation(pos.x, pos.y, true);
    overlayEl.style.transition = isInitial
      ? 'none'
      : isMalletReady
        ? 'transform 260ms cubic-bezier(0.34, 1.56, 0.64, 1), opacity 200ms ease'
        : 'transform 360ms cubic-bezier(0.22, 1, 0.36, 1), opacity 220ms ease';
    overlayEl.style.transform = formatOverlayTransform(pos.x, pos.y);
    overlayEl.style.opacity = isMalletReady ? '1' : '0.72';
  }, [isMalletReady, isStageHovered, applyMalletOrientation]);

  const handleStagePointerEnter = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      measureStageMetrics();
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
    [applyMalletOrientation, getClampedStagePoint, measureStageMetrics]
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

  const playStrikeMotion = useCallback((durationMs = 220) => {
    animateWoodenFishStrike(
      malletStrikeRef.current,
      fishBodyRef.current,
      malletAnimRef,
      fishAnimRef,
      durationMs
    );
  }, []);

  const triggerStrike = useCallback(
    (
      e?: React.MouseEvent<HTMLButtonElement>,
      strikeOptions?: { isAuto?: boolean; intervalMs?: number }
    ) => {
      const tapGain = computeWoodfishTapMerit(
        walletRef.current.woodfishLevel,
        walletRef.current.malletLevel
      );
      pendingMeritDeltaRef.current += tapGain.merit;

      const now = Date.now();
      const isAuto = Boolean(strikeOptions?.isAuto);
      const next = applyWoodenFishTap(stateRef.current, now, lastTapAtRef.current);
      lastTapAtRef.current = now;
      scheduleTapPersist(next);

      const m = stageMetricsRef.current;
      const defaults = { x: m.width * 0.56, y: m.height * 0.44, width: m.width, height: m.height };
      let hitX = !isAuto && hasPointerPosRef.current ? cursorPosRef.current.x : defaults.x;
      let hitY = !isAuto && hasPointerPosRef.current ? cursorPosRef.current.y : defaults.y;
      if (!isAuto && e && (e.clientX !== 0 || e.clientY !== 0)) {
        const pt = getClampedStagePoint(e.clientX, e.clientY);
        hitX = pt.x;
        hitY = pt.y;
        cursorPosRef.current = { x: hitX, y: hitY };
      }

      if (!next.muted) {
        const offsetRatio = clampNum(Math.hypot(hitX - m.cx, hitY - m.cy) / 90, 0, 1);
        playWoodenFishSound(next.tone, { offsetRatio, isAuto });
      }

      const motionMs =
        isAuto && strikeOptions?.intervalMs
          ? Math.min(200, Math.max(120, strikeOptions.intervalMs - 20))
          : 220;
      playStrikeMotion(motionMs);

      const id = ++popupIdRef.current;
      if (!isAuto || now - lastBurstAtRef.current >= 380) {
        lastBurstAtRef.current = now;
        setBurst({ id, x: hitX, y: hitY });
      }

      const textX = clampNum(hitX + ((id % 3) - 1) * 10, 48, defaults.width - 48);
      const textY = clampNum(hitY - 32, 42, Math.max(42, defaults.height - 44));
      const baseText = next.customText || (lang === 'zh' ? '功德 +1' : 'Merit +1');
      const text = tapGain.isCrit
        ? lang === 'zh'
          ? `暴击 +${tapGain.merit}!`
          : `CRIT +${tapGain.merit}!`
        : tapGain.merit > 1
          ? /\+\s*1$/.test(baseText)
            ? baseText.replace(/\+\s*1$/, `+${tapGain.merit}`)
            : `${baseText} +${tapGain.merit}`
          : baseText;
      setPopups((prevPopups) => [
        ...prevPopups.filter((p) => p.expiresAt > now).slice(-4),
        {
          id,
          text,
          x: textX,
          y: textY,
          isAltColor: tapGain.isCrit || id % 2 === 0,
          expiresAt: now + 880,
        },
      ]);

      if (idleVisualTimerRef.current !== null) clearTimeout(idleVisualTimerRef.current);
      idleVisualTimerRef.current = setTimeout(() => {
        idleVisualTimerRef.current = null;
        setPopups([]);
        setBurst(null);
      }, 920);
    },
    [getClampedStagePoint, lang, playStrikeMotion, scheduleTapPersist]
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
      if (spaceWakeTimerRef.current !== null) clearTimeout(spaceWakeTimerRef.current);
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
    if (!sessionVisible) {
      malletAnimRef.current?.cancel();
      fishAnimRef.current?.cancel();
      setPopups([]);
      setBurst(null);
      flushPendingMerit();
    }
  }, [flushPendingMerit, sessionVisible]);

  useEffect(() => {
    if (!hydrated || !state.autoEnabled || !sessionVisible) return;
    let cancelled = false;
    let autoTimer: ReturnType<typeof setTimeout> | null = null;
    const ms = WOODEN_FISH_SPEED_MS[state.autoSpeed] ?? 450;

    const clearAutoTimer = () => {
      if (autoTimer !== null) {
        clearTimeout(autoTimer);
        autoTimer = null;
      }
    };

    const tick = () => {
      autoTimer = null;
      if (cancelled) return;
      triggerStrike(undefined, { isAuto: true, intervalMs: ms });
      if (!cancelled) autoTimer = setTimeout(tick, ms);
    };

    autoTimer = setTimeout(tick, ms);
    return () => {
      cancelled = true;
      clearAutoTimer();
    };
  }, [hydrated, sessionVisible, state.autoEnabled, state.autoSpeed, triggerStrike]);

  useEffect(() => {
    return () => {
      malletAnimRef.current?.cancel();
      fishAnimRef.current?.cancel();
      if (spaceWakeTimerRef.current !== null) {
        clearTimeout(spaceWakeTimerRef.current);
        spaceWakeTimerRef.current = null;
      }
      if (idleVisualTimerRef.current !== null) {
        clearTimeout(idleVisualTimerRef.current);
        idleVisualTimerRef.current = null;
      }
      if (stateRef.current.autoEnabled) {
        updateState({ ...stateRef.current, autoEnabled: false }, { immediate: true });
      }
      flushPendingSave();
    };
  }, [flushPendingSave, updateState]);

  const handleToggleMute = useCallback(() => {
    persistImmediate({ ...stateRef.current, muted: !stateRef.current.muted });
  }, [persistImmediate]);

  const handleReset = useCallback(() => {
    persistImmediate(resetWoodenFishStats(stateRef.current));
  }, [persistImmediate]);

  const handleSetSkin = useCallback(
    (skin: WoodenFishState['skin']) => {
      persistImmediate({ ...stateRef.current, skin });
    },
    [persistImmediate]
  );

  const handleSetCustomText = useCallback(
    (customText: string) => {
      persistImmediate({ ...stateRef.current, customText });
    },
    [persistImmediate]
  );

  const handleToggleAuto = useCallback(() => {
    const nextAuto = !stateRef.current.autoEnabled;
    if (nextAuto && !stateRef.current.muted) unlockGameAudio();
    persistImmediate({ ...stateRef.current, autoEnabled: nextAuto });
  }, [persistImmediate]);

  const handleSetAutoSpeed = useCallback(
    (autoSpeed: WoodenFishState['autoSpeed']) => {
      persistImmediate({ ...stateRef.current, autoSpeed });
    },
    [persistImmediate]
  );

  const handleSetTone = useCallback(
    (tone: WoodenFishState['tone']) => {
      persistImmediate({ ...stateRef.current, tone });
    },
    [persistImmediate]
  );

  const presets = WOODEN_FISH_PRESETS[lang];
  const wfTier = getWoodfishTierMeta(wallet.woodfishLevel);
  const mlTier = getMalletTierMeta(wallet.malletLevel);
  const liveMerit = wallet.unconvertedMerit + pendingMeritDeltaRef.current;

  return (
    <div data-testid="wooden-fish-game" className="p-3 pb-14 space-y-2.5 min-w-0">
      <WoodenFishHeaderStrip
        lang={lang}
        copy={copy}
        state={state}
        wfTier={wfTier}
        mlTier={mlTier}
        liveMerit={liveMerit}
        onOpenMall={onOpenMall}
        onBeforeOpenMall={flushPendingSave}
      />

      <WoodenFishStage
        copy={copy}
        state={state}
        theme={theme}
        zenTitle={zenTitle}
        uid={uid}
        isMalletReady={isMalletReady}
        isStageHovered={isStageHovered}
        popups={popups}
        burst={burst}
        stageRef={stageRef}
        fishBtnRef={fishBtnRef}
        fishBodyRef={fishBodyRef}
        malletOverlayRef={malletOverlayRef}
        malletOrientRef={malletOrientRef}
        malletStrikeRef={malletStrikeRef}
        onPointerEnter={handleStagePointerEnter}
        onPointerMove={handleStagePointerMove}
        onPointerLeave={handleStagePointerLeave}
        onTap={triggerStrike}
        onToggleMute={handleToggleMute}
        onReset={handleReset}
      />

      <WoodenFishControls
        lang={lang}
        copy={copy}
        state={state}
        presets={presets}
        onSetSkin={handleSetSkin}
        onSetCustomText={handleSetCustomText}
        onToggleAuto={handleToggleAuto}
        onSetAutoSpeed={handleSetAutoSpeed}
        onSetTone={handleSetTone}
      />
    </div>
  );
};
