import { petBus } from './petBus';
import { playBounceSound, playDropOffSound } from './petSound';
import {
  isValidPetAccessory,
  PET_THEMES,
  type PetAccessoryId,
  type PetDropPayload,
  type PetNotifyPayload,
  type PetStuntKind,
  type PetTaskPayload,
} from './types';
import {
  canStartStuntInState,
  clampDt,
  clampPetX,
  computeGroundClickCombo,
  computeIsHauling,
  computeTrackBounds,
  shouldEnqueueNotifyHaul,
  type PetVisualSnapshot,
} from './petPhysicsMath';
import type { PetPhysicsRuntime } from './petPhysicsTypes';
import { beginPetAirRelease, stepFallingPhysics } from './petDragHaul';
import { stepCryingAndStartled, stepEyeTracking, stepIdleAndPatrol } from './petIdleAndStunts';
import { stepJumpOffAndCoast, stepLadderClimbAndRest } from './petJumpAndClimb';

export function subscribePetBusEvents(
  rt: PetPhysicsRuntime,
  deps: {
    showNotice: (payload: PetNotifyPayload) => void;
    enqueueTask: (payload?: PetTaskPayload) => void;
    handleLeftClick: () => void;
    handleFeedSnack: (snack?: string) => void;
    onAccessoryChangeRef: { current?: (accessory: PetAccessoryId) => void };
  }
): () => void {
  const onTask = (payload: PetTaskPayload) => {
    if (!rt.prefsRef.current.enabled) return;
    rt.clearIdleAction(true);
    deps.enqueueTask(payload);
  };
  const onCelebrate = (payload: { text?: string }) => {
    if (!rt.prefsRef.current.enabled) return;
    rt.clearIdleAction(true);
    const palette = PET_THEMES[rt.prefsRef.current.theme];
    const { vx, vy } = rt.toViewportPoint(rt.xRef.current, rt.yRef.current);
    rt.triggerAnim('bounce');
    playDropOffSound(rt.prefsRef.current.muted);
    rt.vfxRef.current.onBurstSpark(vx, vy - 14, palette.sparkColors);
    if (payload?.text) rt.vfxRef.current.onFloatText(vx, vy - 38, payload.text, palette.stroke);
    rt.emitSnap('keep');
  };
  const onNotify = (payload: PetNotifyPayload) => {
    if (!rt.prefsRef.current.enabled) return;
    rt.clearIdleAction(true);
    deps.showNotice(payload);
    const palette = PET_THEMES[rt.prefsRef.current.theme];
    const { vx, vy } = rt.toViewportPoint(rt.xRef.current, rt.yRef.current);
    rt.vfxRef.current.onBurstSpark(vx, vy - 12, palette.sparkColors);
    playBounceSound(false, rt.prefsRef.current.muted);
    if (shouldEnqueueNotifyHaul(Boolean(rt.activeTaskRef.current), rt.queueRef.current.length, payload.triggerHaul)) {
      deps.enqueueTask({
        id: payload.id,
        label: payload.title.slice(0, 12),
        fileType: payload.fileType ?? 'msg',
        jumpStyle: payload.jumpStyle,
        trips: 1,
      });
    }
  };
  const onPoke = () => deps.handleLeftClick();
  const onFeed = (payload: { snack?: string }) => {
    if (rt.prefsRef.current.enabled) deps.handleFeedSnack(payload?.snack);
  };
  const onStunt = (payload: { kind: PetStuntKind }) => {
    if (!rt.prefsRef.current.enabled) return;
    const kind = payload?.kind;
    if (!canStartStuntInState(rt.stateRef.current, rt.yRef.current, rt.backflipActiveRef.current, kind)) return;
    if (kind === 'roll' || kind === 'jelly') {
      rt.clearIdleAction(true);
      rt.vxRef.current = 0;
      rt.stateRef.current = 'IDLE';
      rt.idleElapsedSecRef.current = 4.5;
      rt.idleActionRef.current = kind;
      rt.lastMicroActionRef.current = kind;
      rt.idleActionTimerRef.current = kind === 'roll' ? 1.6 : 1.4;
      if (kind === 'roll') {
        const w = typeof window !== 'undefined' ? window.innerWidth : 390;
        const { leftDockX, rightDockX } = computeTrackBounds(w);
        rt.rollDirRef.current = rt.xRef.current > (leftDockX + rightDockX) * 0.5 ? -1 : 1;
        rt.facingRef.current = rt.rollDirRef.current;
      } else {
        rt.triggerAnim('bounce');
      }
      rt.wakeLoopRef.current?.();
      rt.emitSnap('keep');
    } else if (kind === 'backflip') {
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const comboRes = computeGroundClickCombo(now, rt.lastGroundClickTsRef.current, rt.comboCountRef.current, 800);
      rt.lastGroundClickTsRef.current = now;
      rt.comboCountRef.current = comboRes.isCombo ? comboRes.comboCount : 1;
      rt.triggerBackflip(rt.comboCountRef.current);
    }
  };
  const onAccessory = (payload: { accessory: PetAccessoryId }) => {
    if (rt.prefsRef.current.enabled && isValidPetAccessory(payload?.accessory)) {
      deps.onAccessoryChangeRef.current?.(payload.accessory);
    }
  };
  const onWindowTask = (ev: Event) => {
    if (!rt.prefsRef.current.enabled) return;
    rt.clearIdleAction(true);
    deps.enqueueTask((ev as CustomEvent<PetTaskPayload>).detail ?? {});
  };
  const onWindowDrop = (ev: Event) => {
    if (!rt.prefsRef.current.enabled) return;
    rt.clearIdleAction(true);
    rt.backflipActiveRef.current = false;
    if (
      rt.stateRef.current !== 'DRAGGED' &&
      rt.stateRef.current !== 'FALLING' &&
      rt.stateRef.current !== 'STARTLED' &&
      rt.stateRef.current !== 'CRYING'
    ) {
      rt.prevStateBeforeInterruptRef.current = rt.stateRef.current;
    }
    const detail = (ev as CustomEvent<PetDropPayload>).detail ?? {};
    const w = typeof window !== 'undefined' ? window.innerWidth : 390;
    const h = typeof window !== 'undefined' ? window.innerHeight : 844;
    if (typeof detail.x === 'number' && Number.isFinite(detail.x)) rt.xRef.current = clampPetX(detail.x, w);
    const targetY = typeof detail.y === 'number' && Number.isFinite(detail.y) ? detail.y : 180;
    rt.yRef.current = Math.max(10, Math.min(Math.max(40, h - 100), targetY));
    rt.dropPeakYRef.current = rt.yRef.current;
    rt.dragVelXRef.current = 0;
    rt.dragVelYRef.current = 0;
    rt.activeJumpStyleRef.current = null;
    rt.activeJumpPhaseRef.current = null;
    rt.plannedJumpStyleRef.current = null;
    rt.syncPositionDom();
    beginPetAirRelease(rt, detail.dropAction);
    rt.wakeLoopRef.current?.();
  };

  petBus.on('task:enqueue', onTask);
  petBus.on('task:celebrate', onCelebrate);
  petBus.on('notify', onNotify);
  petBus.on('poke', onPoke);
  petBus.on('feed', onFeed);
  petBus.on('stunt', onStunt);
  petBus.on('accessory:change', onAccessory);
  window.addEventListener('laly-pet:task', onWindowTask);
  window.addEventListener('laly-pet:drop', onWindowDrop);
  return () => {
    petBus.off('task:enqueue', onTask);
    petBus.off('task:celebrate', onCelebrate);
    petBus.off('notify', onNotify);
    petBus.off('poke', onPoke);
    petBus.off('feed', onFeed);
    petBus.off('stunt', onStunt);
    petBus.off('accessory:change', onAccessory);
    window.removeEventListener('laly-pet:task', onWindowTask);
    window.removeEventListener('laly-pet:drop', onWindowDrop);
  };
}

export function advancePetPhysicsFrame(rt: PetPhysicsRuntime, rawDtSec: number): boolean {
  const dt = clampDt(rawDtSec);
  const w = window.innerWidth;
  const { leftDockX, rightDockX } = computeTrackBounds(w);
  const ladderTopY = rt.ladderTopYRef.current;
  let dirty = false;

  if (rt.boostRemainingMsRef.current > 0) {
    rt.boostRemainingMsRef.current = Math.max(0, rt.boostRemainingMsRef.current - dt * 1000);
    if (rt.boostRemainingMsRef.current === 0) dirty = true;
  }

  const curState = rt.stateRef.current;
  let res: { moved: boolean; dirty: boolean } = { moved: false, dirty: false };

  if (curState === 'FALLING') {
    res = stepFallingPhysics(rt, dt, w, leftDockX, rightDockX);
  } else if (curState === 'CRYING' || curState === 'STARTLED') {
    res = stepCryingAndStartled(rt, curState, dt, leftDockX);
  } else if (curState === 'IDLE' || curState === 'PATROL') {
    res = stepIdleAndPatrol(rt, curState, dt, w, leftDockX, rightDockX);
  } else if (
    curState === 'WALK_TO_INBOX' ||
    curState === 'PICK_UP' ||
    curState === 'CLIMB_UP' ||
    curState === 'DROP_OFF' ||
    curState === 'RESTING' ||
    curState === 'CLIMB_DOWN'
  ) {
    res = stepLadderClimbAndRest(rt, curState, dt, leftDockX, ladderTopY);
  } else if (curState === 'JUMP_OFF' || curState === 'DASH_COAST') {
    res = stepJumpOffAndCoast(rt, curState, dt, w, leftDockX, rightDockX);
  }

  if (res.dirty) dirty = true;
  stepEyeTracking(rt, curState, dt);
  if (res.moved) rt.syncPositionDom();
  if (dirty) rt.emitSnap('keep');

  return (
    rt.prefsRef.current.paused &&
    rt.stateRef.current === 'IDLE' &&
    rt.idleActionRef.current === 'sleep' &&
    !rt.backflipActiveRef.current &&
    !rt.activeTaskRef.current &&
    rt.queueRef.current.length === 0 &&
    !rt.pointerPosRef.current.active &&
    rt.yRef.current === 0 &&
    rt.vyRef.current === 0 &&
    rt.eyeCurrentRef.current.x === 0 &&
    rt.eyeCurrentRef.current.y === 0
  );
}

export function buildNextPetSnapshot(
  rt: PetPhysicsRuntime,
  prev: PetVisualSnapshot,
  noticeOverride?: PetVisualSnapshot['activeNotice'] | 'keep'
): PetVisualSnapshot {
  const totalPending =
    rt.queueRef.current.reduce((sum, t) => sum + t.remainingTrips, 0) +
    (rt.activeTaskRef.current ? rt.activeTaskRef.current.remainingTrips : 0);
  const curState = rt.stateRef.current;
  const carried =
    curState === 'CLIMB_UP' ||
    curState === 'DROP_OFF' ||
    ((curState === 'STARTLED' || curState === 'DRAGGED' || curState === 'FALLING') &&
      rt.activeTaskRef.current &&
      rt.prevStateBeforeInterruptRef.current === 'CLIMB_UP')
      ? rt.activeTaskRef.current
        ? { label: rt.activeTaskRef.current.label, fileType: rt.activeTaskRef.current.fileType }
        : null
      : null;

  const nextBoosted = rt.boostRemainingMsRef.current > 0;
  const nextHauling = computeIsHauling(curState, rt.prevStateBeforeInterruptRef.current);
  const nextCenterX = computeTrackBounds(
    typeof window !== 'undefined' ? window.innerWidth : 390
  ).leftDockX;
  const nextNotice = noticeOverride === 'keep' ? prev.activeNotice : (noticeOverride ?? null);
  const sameCarried =
    prev.carriedFile === carried ||
    (prev.carriedFile !== null &&
      carried !== null &&
      prev.carriedFile.label === carried.label &&
      prev.carriedFile.fileType === carried.fileType);

  if (
    prev.facing === rt.facingRef.current &&
    prev.state === curState &&
    prev.idleAction === rt.idleActionRef.current &&
    prev.boosted === nextBoosted &&
    prev.isHauling === nextHauling &&
    prev.jumpStyle === rt.activeJumpStyleRef.current &&
    prev.jumpPhase === rt.activeJumpPhaseRef.current &&
    prev.dropAction === rt.activeDropActionRef.current &&
    prev.dropPhase === rt.activeDropPhaseRef.current &&
    prev.fallStage === rt.fallStageRef.current &&
    prev.ladderCenterX === nextCenterX &&
    prev.ladderTopY === rt.ladderTopYRef.current &&
    sameCarried &&
    prev.archivePopTick === rt.archivePopRef.current &&
    prev.inboxCount === totalPending &&
    prev.deliveredCount === rt.deliveredRef.current &&
    prev.activeNotice === nextNotice &&
    prev.animSeq === rt.animSeqRef.current &&
    prev.animKind === rt.animKindRef.current
  ) {
    return prev;
  }

  return {
    facing: rt.facingRef.current,
    state: curState,
    idleAction: rt.idleActionRef.current,
    boosted: nextBoosted,
    isHauling: nextHauling,
    jumpStyle: rt.activeJumpStyleRef.current,
    jumpPhase: rt.activeJumpPhaseRef.current,
    dropAction: rt.activeDropActionRef.current,
    dropPhase: rt.activeDropPhaseRef.current,
    fallStage: rt.fallStageRef.current,
    ladderCenterX: nextCenterX,
    ladderTopY: rt.ladderTopYRef.current,
    carriedFile: carried,
    archivePopTick: rt.archivePopRef.current,
    inboxCount: totalPending,
    deliveredCount: rt.deliveredRef.current,
    activeNotice: nextNotice,
    animSeq: rt.animSeqRef.current,
    animKind: rt.animKindRef.current,
  };
}

export function startPetAnimationLoop(rt: PetPhysicsRuntime): () => void {
  let rafId: number | null = null;
  let sleepTimerId: number | null = null;
  let lastTs = performance.now();

  const step = (now: number) => {
    if (!rt.prefsRef.current.enabled || document.visibilityState === 'hidden') {
      rafId = null;
      return;
    }
    const rawDtSec = (now - lastTs) / 1000;
    lastTs = now;
    if (advancePetPhysicsFrame(rt, rawDtSec)) {
      rafId = null;
      if (sleepTimerId === null) {
        const waitMs = Math.max(400, Math.min(2000, rt.sleepBubbleCooldownMsRef.current || 1800));
        sleepTimerId = window.setTimeout(() => {
          sleepTimerId = null;
          startLoop();
        }, waitMs);
      }
      return;
    }
    rafId = window.requestAnimationFrame(step);
  };

  const startLoop = () => {
    if (sleepTimerId !== null) {
      window.clearTimeout(sleepTimerId);
      sleepTimerId = null;
    }
    if (rafId !== null || document.visibilityState === 'hidden' || !rt.prefsRef.current.enabled) return;
    lastTs = performance.now();
    rafId = window.requestAnimationFrame(step);
  };
  rt.wakeLoopRef.current = startLoop;

  const onVisibility = () => {
    if (document.visibilityState === 'hidden') {
      if (sleepTimerId !== null) {
        window.clearTimeout(sleepTimerId);
        sleepTimerId = null;
      }
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
    } else {
      startLoop();
    }
  };

  document.addEventListener('visibilitychange', onVisibility);
  startLoop();
  return () => {
    rt.wakeLoopRef.current = null;
    document.removeEventListener('visibilitychange', onVisibility);
    if (sleepTimerId !== null) window.clearTimeout(sleepTimerId);
    if (rafId !== null) window.cancelAnimationFrame(rafId);
  };
}
