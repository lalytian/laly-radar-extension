import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  DropAction,
  FallStage,
  JumpPhase,
  JumpStyle,
  PetAnimKind,
  PetIdleAction,
  PetNotifyPayload,
  PetState,
  PetTaskPayload,
} from './types';
import {
  BACKFLIP_ANIM_DURATION_SEC,
  BACKFLIP_GRAVITY,
  BACKFLIP_HOP_VY,
  FRESH_CLICK_HAUL_MS,
  IDLE_MICRO_ACTIONS,
  LADDER_WIDTH,
  MAX_PET_TASK_QUEUE,
  canStartStuntInState,
  clampDt,
  clampPetX,
  computeEyeTargetOffset,
  computeFallStagePlan,
  computeGroundClickCombo,
  computeIsHauling,
  computeJumpOffParams,
  computeLadderTopY,
  computeRestDurationSec,
  computeTrackBounds,
  isCrashDropAction,
  isFreshClickHaul,
  isGroundComboEligible,
  measureFeedTopPx,
  pickDropAction,
  pickJumpStyle,
  resolveCryInterruptCleanup,
  resolveDoubleClickEligibility,
  resolveFeedGroundReset,
  resolveInterruptedTaskResumeState,
  selectIdleAction,
  shouldClearDropVisualsOnStartledExit,
  shouldEnqueueNotifyHaul,
  toLocalEyeOffset,
  type PetVisualSnapshot,
  type QueuedTask,
  type TrackBounds,
  type UsePetPhysicsOptions,
} from './petPhysicsMath';
import type { PetPhysicsRuntime } from './petPhysicsTypes';
import {
  enqueuePetTask,
  handlePetDoubleClick,
  handlePetFeedSnack,
  handlePetLeftClick,
  handlePetRightClick,
  triggerPetBackflip,
} from './petActionPlanner';
import { beginPetAirRelease, endPetDrag, movePetDrag, startPetDrag } from './petDragHaul';
import {
  buildNextPetSnapshot,
  startPetAnimationLoop,
  subscribePetBusEvents,
} from './petPhysicsRunner';

export {
  BACKFLIP_ANIM_DURATION_SEC,
  BACKFLIP_GRAVITY,
  BACKFLIP_HOP_VY,
  FRESH_CLICK_HAUL_MS,
  IDLE_MICRO_ACTIONS,
  LADDER_WIDTH,
  MAX_PET_TASK_QUEUE,
  canStartStuntInState,
  clampDt,
  clampPetX,
  computeEyeTargetOffset,
  computeFallStagePlan,
  computeGroundClickCombo,
  computeJumpOffParams,
  computeLadderTopY,
  computeRestDurationSec,
  computeTrackBounds,
  isCrashDropAction,
  isFreshClickHaul,
  isGroundComboEligible,
  pickDropAction,
  pickJumpStyle,
  resolveCryInterruptCleanup,
  resolveDoubleClickEligibility,
  resolveFeedGroundReset,
  resolveInterruptedTaskResumeState,
  selectIdleAction,
  shouldClearDropVisualsOnStartledExit,
  shouldEnqueueNotifyHaul,
  toLocalEyeOffset,
};
export type { PetVisualSnapshot, TrackBounds, UsePetPhysicsOptions };

export function usePetPhysics({
  lang,
  prefs,
  onBurstSpark,
  onPuffDust,
  onLandingRing,
  onFloatText,
  onShedTears,
  onAccessoryChange,
}: UsePetPhysicsOptions) {
  const getInitialX = () => {
    const w = typeof window !== 'undefined' ? window.innerWidth : 390;
    const { leftDockX, rightDockX } = computeTrackBounds(w);
    return Math.round((leftDockX + rightDockX) * 0.5);
  };
  const getInitialLadderTopY = () => {
    const h = typeof window !== 'undefined' ? window.innerHeight : 844;
    return computeLadderTopY(h, measureFeedTopPx());
  };

  const stateRef = useRef<PetState>('IDLE');
  const prevStateBeforeInterruptRef = useRef<PetState>('IDLE');
  const idleActionRef = useRef<PetIdleAction | null>(null);
  const idleElapsedSecRef = useRef<number>(0);
  const idleActionTimerRef = useRef<number>(0);
  const nextMicroActionAtSecRef = useRef<number>(4.5 + Math.random() * 2.5);
  const lastMicroActionRef = useRef<PetIdleAction | null>(null);
  const sleepBubbleCooldownMsRef = useRef<number>(0);
  const rollDirRef = useRef<1 | -1>(1);
  const peekTargetXRef = useRef<number>(0);
  const chewMidHeartSentRef = useRef<boolean>(false);

  const lastGroundClickTsRef = useRef<number>(0);
  const comboCountRef = useRef<number>(0);
  const clickHaulOriginTsRef = useRef<number>(0);
  const lastBackflipTsRef = useRef<number>(0);
  const backflipActiveRef = useRef<boolean>(false);

  const hitboxElRef = useRef<HTMLDivElement | null>(null);
  const pupilElRef = useRef<SVGGElement | null>(null);
  const pointerPosRef = useRef<{ x: number; y: number; active: boolean }>({ x: 0, y: 0, active: false });
  const eyeCurrentRef = useRef({ x: 0, y: 0, lastWrittenLocalX: 0, lastWrittenY: 0 });

  const xRef = useRef<number>(getInitialX());
  const yRef = useRef<number>(0);
  const vxRef = useRef<number>(0);
  const vyRef = useRef<number>(0);
  const ladderTopYRef = useRef<number>(getInitialLadderTopY());
  const dropPeakYRef = useRef<number>(0);
  const bounceCountRef = useRef<number>(0);
  const tearCooldownMsRef = useRef<number>(0);
  const facingRef = useRef<1 | -1>(1);
  const patrolTargetRef = useRef<number>(getInitialX() + 40);
  const stateTimerRef = useRef<number>(18 + Math.random() * 10);
  const boostRemainingMsRef = useRef<number>(0);
  const boostClicksThisTripRef = useRef<number>(0);
  const climbDownSpeedRef = useRef<number>(155);
  const restBreathCooldownMsRef = useRef<number>(0);
  const dustCooldownMsRef = useRef<number>(0);
  const plannedJumpStyleRef = useRef<JumpStyle | null>(null);
  const lastJumpStyleRef = useRef<JumpStyle | null>(null);
  const activeJumpStyleRef = useRef<JumpStyle | null>(null);
  const activeJumpPhaseRef = useRef<JumpPhase | null>(null);
  const jumpGravityRef = useRef<number>(1200);
  const jumpElapsedSecRef = useRef<number>(0);
  const jumpFloatStartSecRef = useRef<number>(0);
  const wallBounceCountRef = useRef<number>(0);
  const superBouncedRef = useRef<boolean>(false);
  const jumpDriftBiasRef = useRef<number>(0);
  const jumpDistScaleRef = useRef<number>(1);
  const activeDropActionRef = useRef<DropAction | null>(null);
  const activeDropPhaseRef = useRef<'arc' | 'float' | null>(null);
  const lastDropActionRef = useRef<DropAction | null>(null);
  const fallStageRef = useRef<FallStage | null>(null);
  const fallPlanRef = useRef({ dizzySec: 0, tearySec: 0, bawlingSec: 0 });
  const dropElapsedSecRef = useRef<number>(0);
  const dropFloatStartSecRef = useRef<number>(0);
  const dropWallHitRef = useRef<boolean>(false);
  const dragVelXRef = useRef<number>(0);
  const dragVelYRef = useRef<number>(0);
  const lastDragTsRef = useRef<number>(0);
  const queueRef = useRef<QueuedTask[]>([]);
  const activeTaskRef = useRef<QueuedTask | null>(null);
  const deliveredRef = useRef<number>(0);
  const archivePopRef = useRef<number>(0);
  const animSeqRef = useRef<number>(0);
  const animKindRef = useRef<PetAnimKind>('bounce');
  const demoCycleIdxRef = useRef<number>(0);
  const noticeTimerRef = useRef<number | null>(null);
  const wakeLoopRef = useRef<(() => void) | null>(null);

  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;
  const langRef = useRef(lang);
  langRef.current = lang;
  const onAccessoryChangeRef = useRef(onAccessoryChange);
  onAccessoryChangeRef.current = onAccessoryChange;
  const vfxRef = useRef({ onBurstSpark, onPuffDust, onLandingRing, onFloatText, onShedTears });
  vfxRef.current = { onBurstSpark, onPuffDust, onLandingRing, onFloatText, onShedTears };

  const [snapshot, setSnapshot] = useState<PetVisualSnapshot>(() => ({
    facing: 1,
    state: 'IDLE',
    idleAction: null,
    boosted: false,
    isHauling: false,
    jumpStyle: null,
    jumpPhase: null,
    dropAction: null,
    dropPhase: null,
    fallStage: null,
    ladderCenterX: computeTrackBounds(typeof window !== 'undefined' ? window.innerWidth : 390).leftDockX,
    ladderTopY: ladderTopYRef.current,
    carriedFile: null,
    archivePopTick: 0,
    inboxCount: 0,
    deliveredCount: 0,
    activeNotice: null,
    animSeq: 0,
    animKind: 'bounce',
  }));

  const syncPositionDom = useCallback(() => {
    const el = hitboxElRef.current;
    if (!el) return;
    el.style.transform = `translate3d(${(xRef.current - 28).toFixed(2)}px, ${(-yRef.current).toFixed(2)}px, 0)`;
  }, []);

  const bindHitboxEl = useCallback(
    (el: HTMLDivElement | null) => {
      hitboxElRef.current = el;
      if (el) syncPositionDom();
    },
    [syncPositionDom]
  );

  const bindPupilEl = useCallback((el: SVGGElement | null) => {
    pupilElRef.current = el;
    if (el) {
      const cur = eyeCurrentRef.current;
      const local = toLocalEyeOffset(cur.x, cur.y, facingRef.current);
      const lx = Math.max(-2.4, Math.min(2.4, local.x));
      const ly = Math.max(-1.8, Math.min(1.8, local.y));
      cur.lastWrittenLocalX = lx;
      cur.lastWrittenY = ly;
      el.style.transform = `translate3d(${lx.toFixed(2)}px, ${ly.toFixed(2)}px, 0)`;
    }
  }, []);

  const getPosition = useCallback(() => ({ x: xRef.current, y: yRef.current }), []);

  const toViewportPoint = useCallback((petX: number, petY: number) => {
    const h = typeof window !== 'undefined' ? window.innerHeight : 600;
    return { vx: petX, vy: Math.max(60, h - 10) - 26 - petY };
  }, []);

  const emitSnap = useCallback((noticeOverride?: PetVisualSnapshot['activeNotice'] | 'keep') => {
    setSnapshot((prev) => buildNextPetSnapshot(rtRef.current!, prev, noticeOverride));
  }, []);

  const syncLadderTopY = useCallback((): boolean => {
    const h = typeof window !== 'undefined' ? window.innerHeight : 844;
    const nextTopY = computeLadderTopY(h, measureFeedTopPx());
    if (nextTopY === ladderTopYRef.current) return false;
    ladderTopYRef.current = nextTopY;
    if (yRef.current > nextTopY && stateRef.current !== 'DRAGGED' && stateRef.current !== 'FALLING') {
      yRef.current = nextTopY;
      syncPositionDom();
    }
    return true;
  }, [syncPositionDom]);

  const triggerAnim = useCallback((kind: PetAnimKind) => {
    animSeqRef.current += 1;
    animKindRef.current = kind;
  }, []);

  const clearIdleAction = useCallback((resetElapsed = true): boolean => {
    let changed = false;
    if (idleActionRef.current !== null) {
      idleActionRef.current = null;
      idleActionTimerRef.current = 0;
      changed = true;
    }
    if (resetElapsed) {
      idleElapsedSecRef.current = 0;
      nextMicroActionAtSecRef.current = 4.5 + Math.random() * 2.5;
      sleepBubbleCooldownMsRef.current = 0;
      chewMidHeartSentRef.current = false;
    }
    return changed;
  }, []);

  const rtRef = useRef<PetPhysicsRuntime | null>(null);
  if (!rtRef.current) {
    const rt: PetPhysicsRuntime = {
      stateRef,
      prevStateBeforeInterruptRef,
      idleActionRef,
      idleElapsedSecRef,
      idleActionTimerRef,
      nextMicroActionAtSecRef,
      lastMicroActionRef,
      sleepBubbleCooldownMsRef,
      rollDirRef,
      peekTargetXRef,
      chewMidHeartSentRef,
      lastGroundClickTsRef,
      comboCountRef,
      clickHaulOriginTsRef,
      lastBackflipTsRef,
      backflipActiveRef,
      hitboxElRef,
      pupilElRef,
      pointerPosRef,
      eyeCurrentRef,
      xRef,
      yRef,
      vxRef,
      vyRef,
      ladderTopYRef,
      dropPeakYRef,
      bounceCountRef,
      tearCooldownMsRef,
      facingRef,
      patrolTargetRef,
      stateTimerRef,
      boostRemainingMsRef,
      boostClicksThisTripRef,
      climbDownSpeedRef,
      restBreathCooldownMsRef,
      dustCooldownMsRef,
      plannedJumpStyleRef,
      lastJumpStyleRef,
      activeJumpStyleRef,
      activeJumpPhaseRef,
      jumpGravityRef,
      jumpElapsedSecRef,
      jumpFloatStartSecRef,
      wallBounceCountRef,
      superBouncedRef,
      jumpDriftBiasRef,
      jumpDistScaleRef,
      activeDropActionRef,
      activeDropPhaseRef,
      lastDropActionRef,
      fallStageRef,
      fallPlanRef,
      dropElapsedSecRef,
      dropFloatStartSecRef,
      dropWallHitRef,
      dragVelXRef,
      dragVelYRef,
      lastDragTsRef,
      queueRef,
      activeTaskRef,
      deliveredRef,
      archivePopRef,
      animSeqRef,
      animKindRef,
      demoCycleIdxRef,
      wakeLoopRef,
      prefsRef,
      langRef,
      vfxRef,
      syncPositionDom,
      toViewportPoint,
      emitSnap,
      syncLadderTopY,
      triggerAnim,
      clearIdleAction,
      enqueueTask: (payload) => enqueuePetTask(rt, payload),
      triggerBackflip: (combo) => triggerPetBackflip(rt, combo),
      beginAirRelease: (forced) => beginPetAirRelease(rt, forced),
    };
    rtRef.current = rt;
  }
  const rt = rtRef.current;

  const dismissNotice = useCallback(() => {
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
      noticeTimerRef.current = null;
    }
    emitSnap(null);
  }, [emitSnap]);

  const showNotice = useCallback(
    (payload: PetNotifyPayload) => {
      if (noticeTimerRef.current !== null) window.clearTimeout(noticeTimerRef.current);
      const id = payload.id || `notice-${Date.now()}`;
      const duration = Math.max(1500, Math.min(12000, payload.durationMs ?? 5000));
      triggerAnim('bounce');
      emitSnap({
        id,
        title: payload.title,
        body: payload.body,
        x: xRef.current,
        y: yRef.current,
        targetTab: payload.targetTab,
        notifIds: payload.notifIds,
      });
      noticeTimerRef.current = window.setTimeout(() => {
        noticeTimerRef.current = null;
        emitSnap(null);
      }, duration);
    },
    [emitSnap, triggerAnim]
  );

  const enqueueTask = useCallback((payload: PetTaskPayload = {}) => enqueuePetTask(rt, payload), [rt]);
  const handleFeedSnack = useCallback((snack?: string) => handlePetFeedSnack(rt, snack), [rt]);
  const handleLeftClick = useCallback(() => handlePetLeftClick(rt), [rt]);
  const handleDoubleClick = useCallback(() => handlePetDoubleClick(rt), [rt]);
  const handleRightClick = useCallback(() => handlePetRightClick(rt), [rt]);
  const startDrag = useCallback(() => startPetDrag(rt), [rt]);
  const moveDrag = useCallback((nx: number, ny: number) => movePetDrag(rt, nx, ny), [rt]);
  const endDrag = useCallback(() => endPetDrag(rt), [rt]);

  useEffect(
    () =>
      subscribePetBusEvents(rt, {
        showNotice,
        enqueueTask,
        handleLeftClick,
        handleFeedSnack,
        onAccessoryChangeRef,
      }),
    [enqueueTask, handleFeedSnack, handleLeftClick, rt, showNotice]
  );

  useEffect(() => {
    if (!prefs.enabled) {
      pointerPosRef.current.active = false;
      return;
    }
    const onPointerMove = (e: PointerEvent) => {
      pointerPosRef.current.x = e.clientX;
      pointerPosRef.current.y = e.clientY;
      pointerPosRef.current.active = true;
      wakeLoopRef.current?.();
    };
    const onPointerLeave = () => {
      pointerPosRef.current.active = false;
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    document.addEventListener('pointerleave', onPointerLeave);
    window.addEventListener('blur', onPointerLeave);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('pointerleave', onPointerLeave);
      window.removeEventListener('blur', onPointerLeave);
      pointerPosRef.current.active = false;
    };
  }, [prefs.enabled]);

  useEffect(() => {
    const onResize = () => {
      const w = typeof window !== 'undefined' ? window.innerWidth : 390;
      const clampedX = clampPetX(xRef.current, w);
      const changed = syncLadderTopY();
      if (clampedX !== xRef.current) {
        xRef.current = clampedX;
        syncPositionDom();
      }
      if (changed && computeIsHauling(stateRef.current, prevStateBeforeInterruptRef.current)) {
        emitSnap('keep');
      }
    };
    onResize();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(onResize) : null;
    ro?.observe(document.documentElement);
    const feedEl = typeof document !== 'undefined' ? document.querySelector('[data-pet-feed-area="true"]') : null;
    if (feedEl) ro?.observe(feedEl);
    window.addEventListener('resize', onResize);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', onResize);
    };
  }, [emitSnap, syncLadderTopY, syncPositionDom]);

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current !== null) window.clearTimeout(noticeTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!prefs.enabled) return;
    return startPetAnimationLoop(rt);
  }, [prefs.enabled, rt]);

  useEffect(() => {
    if (prefs.enabled && !prefs.paused) wakeLoopRef.current?.();
  }, [prefs.enabled, prefs.paused]);

  return {
    snapshot,
    bindHitboxEl,
    bindPupilEl,
    getPosition,
    enqueueTask,
    showNotice,
    dismissNotice,
    handleLeftClick,
    handleDoubleClick,
    handleRightClick,
    handleFeedSnack,
    startDrag,
    moveDrag,
    endDrag,
  };
}
