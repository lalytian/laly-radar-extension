import {
  playBackflipSound,
  playBounceSound,
  playFeedSound,
  playStartleSound,
} from './petSound';
import { PET_THEMES, type PetTaskPayload } from './types';
import {
  BACKFLIP_HOP_VY,
  FILE_TYPE_CYCLE,
  FRESH_CLICK_HAUL_MS,
  MAX_PET_TASK_QUEUE,
  computeGroundClickCombo,
  isFreshClickHaul,
  isGroundComboEligible,
  resolveCryInterruptCleanup,
  resolveDoubleClickEligibility,
  resolveFeedGroundReset,
  resolveInterruptedTaskResumeState,
  type QueuedTask,
} from './petPhysicsMath';
import type { PetPhysicsRuntime } from './petPhysicsTypes';

export function enqueuePetTask(rt: PetPhysicsRuntime, payload: PetTaskPayload = {}): void {
  const idx = rt.demoCycleIdxRef.current++;
  const ft = payload.fileType ?? FILE_TYPE_CYCLE[idx % FILE_TYPE_CYCLE.length];
  const extLabel =
    payload.label ??
    (ft === 'md'
      ? 'notes.md'
      : ft === 'html'
        ? 'page.html'
        : ft === 'img'
          ? 'shot.png'
          : ft === 'json'
            ? 'feed.json'
            : 'notice.msg');
  const task: QueuedTask = {
    id: payload.id || `task-${Date.now()}-${idx}`,
    label: extLabel,
    fileType: ft,
    remainingTrips: Math.max(1, Math.min(5, Math.floor(payload.trips ?? 1))),
    jumpStyle: payload.jumpStyle,
  };
  if (
    payload.id &&
    (rt.activeTaskRef.current?.id === payload.id ||
      rt.queueRef.current.some((q) => q.id === payload.id))
  ) {
    return;
  }
  if (
    !rt.activeTaskRef.current &&
    (rt.stateRef.current === 'IDLE' ||
      rt.stateRef.current === 'PATROL' ||
      rt.stateRef.current === 'DASH_COAST')
  ) {
    rt.clearIdleAction(true);
    rt.backflipActiveRef.current = false;
    if (rt.yRef.current !== 0 || rt.vyRef.current !== 0) {
      rt.yRef.current = 0;
      rt.vyRef.current = 0;
      rt.syncPositionDom();
    }
    rt.syncLadderTopY();
    rt.vxRef.current = 0;
    rt.boostClicksThisTripRef.current = 0;
    rt.plannedJumpStyleRef.current = null;
    rt.activeJumpStyleRef.current = null;
    rt.activeJumpPhaseRef.current = null;
    rt.activeDropActionRef.current = null;
    rt.activeDropPhaseRef.current = null;
    rt.fallStageRef.current = null;
    rt.activeTaskRef.current = task;
    rt.stateRef.current = 'WALK_TO_INBOX';
    rt.facingRef.current = -1;
  } else if (rt.queueRef.current.length >= MAX_PET_TASK_QUEUE) {
    rt.queueRef.current[rt.queueRef.current.length - 1] = task;
  } else {
    rt.queueRef.current.push(task);
  }
  rt.wakeLoopRef.current?.();
  rt.emitSnap('keep');
}

export function triggerPetBackflip(rt: PetPhysicsRuntime, combo: number): void {
  const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
  rt.lastBackflipTsRef.current = now;
  rt.clearIdleAction(true);
  if (rt.activeTaskRef.current) {
    rt.queueRef.current.unshift(rt.activeTaskRef.current);
    rt.activeTaskRef.current = null;
  }
  rt.clickHaulOriginTsRef.current = 0;
  rt.boostRemainingMsRef.current = 0;
  rt.boostClicksThisTripRef.current = 0;
  rt.plannedJumpStyleRef.current = null;
  if (rt.stateRef.current !== 'IDLE') {
    rt.vxRef.current = 0;
    rt.stateRef.current = 'IDLE';
  }
  rt.backflipActiveRef.current = true;
  rt.vyRef.current = BACKFLIP_HOP_VY;
  rt.stateTimerRef.current = 18 + Math.random() * 10;
  rt.triggerAnim('backflip');
  const palette = PET_THEMES[rt.prefsRef.current.theme];
  const { vx, vy } = rt.toViewportPoint(rt.xRef.current, rt.yRef.current);
  rt.vfxRef.current.onBurstSpark(vx, vy - 18, palette.sparkColors, ['star', 'dot']);
  rt.vfxRef.current.onFloatText(
    vx,
    vy - 42,
    rt.langRef.current === 'zh' ? `后空翻 x${combo}!` : `Backflip x${combo}!`,
    palette.stroke
  );
  playBackflipSound(combo, rt.prefsRef.current.muted);
  rt.wakeLoopRef.current?.();
  rt.emitSnap('keep');
}

export function handlePetFeedSnack(rt: PetPhysicsRuntime, _snack?: string): void {
  if (!rt.prefsRef.current.enabled) return;
  const resetPlan = resolveFeedGroundReset(
    rt.stateRef.current,
    rt.yRef.current,
    Boolean(rt.activeTaskRef.current),
    rt.backflipActiveRef.current
  );
  if (!resetPlan.allowed) return;
  rt.clearIdleAction(true);
  rt.backflipActiveRef.current = false;
  rt.activeTaskRef.current = null;
  rt.clickHaulOriginTsRef.current = 0;
  rt.prevStateBeforeInterruptRef.current = 'IDLE';
  rt.boostRemainingMsRef.current = 0;
  rt.boostClicksThisTripRef.current = 0;
  rt.plannedJumpStyleRef.current = null;
  rt.activeJumpStyleRef.current = null;
  rt.activeJumpPhaseRef.current = null;
  rt.activeDropActionRef.current = null;
  rt.activeDropPhaseRef.current = null;
  rt.fallStageRef.current = null;
  rt.dropPeakYRef.current = 0;
  rt.bounceCountRef.current = 0;
  rt.vxRef.current = 0;
  rt.vyRef.current = 0;
  if (rt.yRef.current !== 0) {
    rt.yRef.current = 0;
    rt.syncPositionDom();
  }
  rt.stateRef.current = 'IDLE';
  rt.idleActionRef.current = 'chew';
  rt.idleActionTimerRef.current = 2.2;
  rt.chewMidHeartSentRef.current = false;
  rt.stateTimerRef.current = 18 + Math.random() * 10;
  rt.triggerAnim('bounce');
  playFeedSound(rt.prefsRef.current.muted);
  const { vx, vy } = rt.toViewportPoint(rt.xRef.current, rt.yRef.current);
  rt.vfxRef.current.onBurstSpark(
    vx,
    vy - 16,
    ['#fb7185', '#f472b6', '#fda4af', '#fbbf24'],
    ['heart']
  );
  rt.vfxRef.current.onFloatText(
    vx,
    vy - 38,
    rt.langRef.current === 'zh' ? '真香!' : 'Yum!',
    '#e11d48'
  );
  rt.wakeLoopRef.current?.();
  rt.emitSnap('keep');
}

export function handlePetLeftClick(rt: PetPhysicsRuntime): void {
  if (!rt.prefsRef.current.enabled) return;
  const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const palette = PET_THEMES[rt.prefsRef.current.theme];
  const { vx, vy } = rt.toViewportPoint(rt.xRef.current, rt.yRef.current);
  rt.clearIdleAction(true);

  if (rt.stateRef.current === 'CRYING') {
    rt.activeDropActionRef.current = null;
    rt.activeDropPhaseRef.current = null;
    rt.fallStageRef.current = null;
    const nextState = resolveInterruptedTaskResumeState(Boolean(rt.activeTaskRef.current));
    rt.stateRef.current = nextState;
    if (nextState === 'WALK_TO_INBOX') {
      rt.facingRef.current = -1;
    }
    rt.prevStateBeforeInterruptRef.current = nextState;
    rt.stateTimerRef.current = 18 + Math.random() * 10;
    rt.triggerAnim('bounce');
    rt.vfxRef.current.onBurstSpark(vx, vy - 10, palette.sparkColors);
    playBounceSound(false, rt.prefsRef.current.muted);
    rt.vfxRef.current.onFloatText(
      vx,
      vy - 34,
      rt.langRef.current === 'zh' ? '好啦!' : 'All better!',
      palette.stroke
    );
    rt.wakeLoopRef.current?.();
    rt.emitSnap('keep');
    return;
  }

  const isFresh = isFreshClickHaul(
    rt.stateRef.current,
    rt.clickHaulOriginTsRef.current,
    now,
    FRESH_CLICK_HAUL_MS
  );

  const canGroundCombo =
    rt.backflipActiveRef.current ||
    (isGroundComboEligible(rt.stateRef.current, rt.yRef.current) &&
      ((rt.stateRef.current !== 'WALK_TO_INBOX' && rt.stateRef.current !== 'PICK_UP') ||
        isFresh));

  if (canGroundCombo) {
    const comboRes = computeGroundClickCombo(
      now,
      rt.lastGroundClickTsRef.current,
      rt.comboCountRef.current,
      320
    );
    rt.lastGroundClickTsRef.current = now;
    rt.comboCountRef.current = comboRes.comboCount;
    if (comboRes.isCombo) {
      if (isFresh) {
        rt.activeTaskRef.current = null;
        rt.clickHaulOriginTsRef.current = 0;
        rt.boostClicksThisTripRef.current = 0;
        rt.boostRemainingMsRef.current = 0;
        rt.plannedJumpStyleRef.current = null;
        rt.stateRef.current = 'IDLE';
        rt.facingRef.current = 1;
      }
      rt.triggerBackflip(comboRes.comboCount);
      return;
    }
  }

  rt.triggerAnim('bounce');
  rt.vfxRef.current.onBurstSpark(vx, vy - 10, palette.sparkColors);

  const isAscendingTask =
    rt.stateRef.current === 'WALK_TO_INBOX' ||
    rt.stateRef.current === 'PICK_UP' ||
    rt.stateRef.current === 'CLIMB_UP';

  if (isAscendingTask) {
    rt.boostClicksThisTripRef.current += 1;
    const clicks = rt.boostClicksThisTripRef.current;
    rt.boostRemainingMsRef.current = 3200;
    playBounceSound(true, rt.prefsRef.current.muted);
    rt.vfxRef.current.onFloatText(
      vx,
      vy - 34,
      clicks === 1
        ? rt.langRef.current === 'zh'
          ? '加速!'
          : 'Boost!'
        : rt.langRef.current === 'zh'
          ? `超速 x${clicks}!`
          : `Turbo x${clicks}!`,
      palette.stroke
    );
    rt.emitSnap('keep');
  } else if (rt.stateRef.current === 'CLIMB_DOWN') {
    rt.boostRemainingMsRef.current = 3000;
    rt.climbDownSpeedRef.current = Math.min(420, Math.max(rt.climbDownSpeedRef.current + 95, 290));
    playBounceSound(true, rt.prefsRef.current.muted);
    rt.vfxRef.current.onFloatText(
      vx,
      vy - 34,
      rt.langRef.current === 'zh' ? '速降!' : 'Fast slide!',
      palette.stroke
    );
    rt.emitSnap('keep');
  } else if (rt.stateRef.current === 'RESTING') {
    playBounceSound(false, rt.prefsRef.current.muted);
    rt.vfxRef.current.onFloatText(
      vx,
      vy - 34,
      rt.langRef.current === 'zh' ? '呼~歇会儿' : 'Catching breath...',
      palette.stroke
    );
    rt.emitSnap('keep');
  } else {
    playBounceSound(false, rt.prefsRef.current.muted);
    rt.vfxRef.current.onFloatText(
      vx,
      vy - 34,
      rt.langRef.current === 'zh' ? '干活!' : 'Go!',
      palette.stroke
    );
    if (
      rt.stateRef.current === 'IDLE' ||
      rt.stateRef.current === 'PATROL' ||
      rt.stateRef.current === 'DASH_COAST'
    ) {
      rt.clickHaulOriginTsRef.current = now;
      rt.enqueueTask();
    } else {
      rt.wakeLoopRef.current?.();
      rt.emitSnap('keep');
    }
  }
}

export function handlePetDoubleClick(rt: PetPhysicsRuntime): void {
  if (!rt.prefsRef.current.enabled) return;
  const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
  if (now - rt.lastBackflipTsRef.current < 160) return;

  const dblCheck = resolveDoubleClickEligibility(
    rt.stateRef.current,
    rt.yRef.current,
    rt.backflipActiveRef.current,
    rt.clickHaulOriginTsRef.current,
    now,
    FRESH_CLICK_HAUL_MS
  );
  if (!dblCheck.eligible) return;

  rt.clearIdleAction(true);
  if (dblCheck.cancelActiveHaul) {
    rt.activeTaskRef.current = null;
    rt.clickHaulOriginTsRef.current = 0;
    rt.boostClicksThisTripRef.current = 0;
    rt.boostRemainingMsRef.current = 0;
    rt.plannedJumpStyleRef.current = null;
    rt.stateRef.current = 'IDLE';
    rt.facingRef.current = 1;
  } else if (rt.stateRef.current === 'PATROL' || rt.stateRef.current === 'DASH_COAST') {
    rt.vxRef.current = 0;
    rt.stateRef.current = 'IDLE';
  }
  const nextCombo =
    now - rt.lastGroundClickTsRef.current <= 320 ? Math.max(2, rt.comboCountRef.current + 1) : 2;
  rt.lastGroundClickTsRef.current = now;
  rt.comboCountRef.current = nextCombo;
  rt.triggerBackflip(nextCombo);
}

export function handlePetRightClick(rt: PetPhysicsRuntime): void {
  if (!rt.prefsRef.current.enabled) return;
  if (rt.backflipActiveRef.current) {
    rt.backflipActiveRef.current = false;
    rt.yRef.current = 0;
    rt.vyRef.current = 0;
    rt.syncPositionDom();
  }
  const { vx, vy } = rt.toViewportPoint(rt.xRef.current, rt.yRef.current);
  rt.clearIdleAction(true);

  if (rt.stateRef.current === 'CRYING') {
    const cryCleanup = resolveCryInterruptCleanup(Boolean(rt.activeTaskRef.current));
    if (cryCleanup.clearDropVisuals) {
      rt.activeDropActionRef.current = null;
      rt.activeDropPhaseRef.current = null;
      rt.fallStageRef.current = null;
      rt.dropPeakYRef.current = 0;
      rt.bounceCountRef.current = 0;
    }
    rt.prevStateBeforeInterruptRef.current = cryCleanup.nextResumeState;
  } else if (
    rt.stateRef.current !== 'STARTLED' &&
    rt.stateRef.current !== 'DRAGGED' &&
    rt.stateRef.current !== 'FALLING'
  ) {
    rt.prevStateBeforeInterruptRef.current = rt.stateRef.current;
  }
  rt.stateRef.current = 'STARTLED';
  rt.stateTimerRef.current = 0.55;
  rt.triggerAnim('startle');
  playStartleSound(rt.prefsRef.current.muted);
  rt.vfxRef.current.onPuffDust(vx, vy + 12, rt.facingRef.current, 6);
  rt.vfxRef.current.onFloatText(
    vx,
    vy - 38,
    rt.langRef.current === 'zh' ? '哎呀!' : 'Whoa!',
    '#c2410c'
  );
  rt.wakeLoopRef.current?.();
  rt.emitSnap('keep');
}
