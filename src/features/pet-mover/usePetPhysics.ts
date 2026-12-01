import { useCallback, useEffect, useRef, useState } from 'react';
import type { Lang } from '../../types/radar';
import { petBus } from './petBus';
import {
  playBackflipSound,
  playBounceSound,
  playCrySound,
  playDropOffSound,
  playFeedSound,
  playLandSound,
  playStartleSound,
} from './petSound';
import {
  CRASH_DROP_ACTIONS,
  DROP_ACTIONS,
  isValidPetAccessory,
  JUMP_STYLES,
  PET_THEMES,
  type DropAction,
  type FallStage,
  type JumpPhase,
  type JumpStyle,
  type PetAccessoryId,
  type PetAnimKind,
  type PetDropPayload,
  type PetFileType,
  type PetIdleAction,
  type PetNotifyPayload,
  type PetPrefs,
  type PetState,
  type PetStuntKind,
  type PetTaskPayload,
} from './types';
import type { SparkShape } from './usePetVfxCanvas';

export interface TrackBounds {
  leftDockX: number;
  rightDockX: number;
}

export const LADDER_WIDTH = 14;
export const BACKFLIP_HOP_VY = 240;
export const BACKFLIP_GRAVITY = 1000;
export const BACKFLIP_ANIM_DURATION_SEC = 0.46;
export const FRESH_CLICK_HAUL_MS = 500;

export function computeTrackBounds(containerWidth: number): TrackBounds {
  const safeW = Number.isFinite(containerWidth) && containerWidth > 0 ? containerWidth : 390;
  const leftDockX = 22;
  const rightDockX = Math.max(120, Math.round(safeW - 28));
  return { leftDockX, rightDockX };
}

export function clampPetX(x: number, containerWidth: number): number {
  const { leftDockX, rightDockX } = computeTrackBounds(containerWidth);
  return Math.min(rightDockX, Math.max(leftDockX, x));
}

export function clampDt(rawDtSec: number): number {
  if (!Number.isFinite(rawDtSec) || rawDtSec <= 0) return 0;
  return Math.min(rawDtSec, 0.05);
}

export function computeLadderTopY(containerHeight: number, feedTopPx = 180): number {
  const safeH = Number.isFinite(containerHeight) && containerHeight > 0 ? containerHeight : 844;
  const safeTop = Number.isFinite(feedTopPx) && feedTopPx >= 0 ? feedTopPx : 180;
  return Math.max(160, Math.round(safeH - safeTop - 64));
}

export function computeRestDurationSec(boostClicks: number): number {
  if (!Number.isFinite(boostClicks) || boostClicks <= 0) return 0;
  const n = Math.floor(boostClicks);
  if (n <= 0) return 0;
  if (n === 1) return 1.6;
  return Math.min(5.0, Number((0.9 + n * 0.9).toFixed(2)));
}

export function pickJumpStyle(
  _descentSpeed: number,
  rand = Math.random(),
  prevStyle?: JumpStyle | null
): JumpStyle {
  const safeRand = Number.isFinite(rand) ? Math.max(0, Math.min(0.999999, rand)) : 0;
  let idx = Math.floor(safeRand * JUMP_STYLES.length);
  if (JUMP_STYLES[idx] === prevStyle) {
    idx = (idx + 1) % JUMP_STYLES.length;
  }
  return JUMP_STYLES[idx];
}

export function computeJumpOffParams(
  descentSpeed: number,
  ladderTopY: number,
  style: JumpStyle = 'leap_right',
  distanceScale = 1
): {
  jumpTriggerY: number;
  vx: number;
  vy: number;
  gravity: number;
  initialPhase: JumpPhase;
} {
  const rawSpd = Number.isFinite(descentSpeed) ? descentSpeed : 150;
  const speed = Math.max(120, Math.min(440, rawSpd));
  const safeTop = Number.isFinite(ladderTopY) && ladderTopY > 0 ? ladderTopY : 320;
  const ratio = Math.max(0, Math.min(1, (speed - 140) / 220));
  const dist = Number.isFinite(distanceScale)
    ? Math.max(0.8, Math.min(1.3, distanceScale))
    : 1;

  switch (style) {
    case 'left_wall_super_bounce':
      return {
        jumpTriggerY: Math.round(Math.min(Math.max(60, safeTop * 0.62), 95 + ratio * 95)),
        vx: -Math.round(165 + ratio * 65),
        vy: Math.round(115 + ratio * 45),
        gravity: 1050,
        initialPhase: 'arc',
      };
    case 'pinball_bounce':
      return {
        jumpTriggerY: Math.round(Math.min(Math.max(90, safeTop * 0.68), 145 + ratio * 85)),
        vx: Math.round((370 + ratio * 140) * dist),
        vy: Math.round(200 + ratio * 85),
        gravity: 640,
        initialPhase: 'arc',
      };
    case 'hover_drop':
      return {
        jumpTriggerY: Math.round(Math.min(Math.max(100, safeTop * 0.68), 150 + ratio * 75)),
        vx: Math.round((220 + ratio * 90) * dist),
        vy: Math.round(155 + ratio * 55),
        gravity: 920,
        initialPhase: 'arc',
      };
    case 'leaf_sway':
      return {
        jumpTriggerY: Math.round(Math.min(Math.max(110, safeTop * 0.7), 165 + ratio * 75)),
        vx: Math.round((155 + ratio * 80) * dist),
        vy: Math.round(135 + ratio * 50),
        gravity: 920,
        initialPhase: 'arc',
      };
    case 'drone_head':
      return {
        jumpTriggerY: Math.round(Math.min(Math.max(115, safeTop * 0.7), 175 + ratio * 75)),
        vx: Math.round((145 + ratio * 95) * dist),
        vy: Math.round(45 + ratio * 35),
        gravity: 320,
        initialPhase: 'float',
      };
    case 'parachute':
      return {
        jumpTriggerY: Math.round(Math.min(Math.max(120, safeTop * 0.72), 180 + ratio * 75)),
        vx: Math.round((165 + ratio * 85) * dist),
        vy: Math.round(150 + ratio * 55),
        gravity: 980,
        initialPhase: 'arc',
      };
    case 'leap_right':
    default:
      return {
        jumpTriggerY: Math.round(Math.min(Math.max(36, safeTop * 0.55), 42 + ratio * 88)),
        vx: Math.round((135 + ratio * 225) * dist),
        vy: Math.round(95 + ratio * 95),
        gravity: 1200,
        initialPhase: 'arc',
      };
  }
}

export function isCrashDropAction(action: DropAction | null | undefined): boolean {
  return action === 'heavy_plunge' || action === 'tumble_crash' || action === 'wall_slam_fall';
}

export function pickDropAction(
  dropHeight: number,
  dragVy = 0,
  rand = Math.random(),
  prevAction?: DropAction | null
): DropAction {
  const safeH = Number.isFinite(dropHeight) ? Math.max(0, dropHeight) : 0;
  const safeVy = Number.isFinite(dragVy) ? dragVy : 0;
  const safeRand = Number.isFinite(rand) ? Math.max(0, Math.min(0.999999, rand)) : 0;

  let pool: readonly DropAction[];
  if (safeVy < -280) {
    pool = CRASH_DROP_ACTIONS;
  } else if (safeH < 45) {
    pool = ['heavy_plunge', 'save_superhero_land'];
  } else {
    pool = DROP_ACTIONS;
  }

  let idx = Math.floor(safeRand * pool.length);
  if (pool[idx] === prevAction) {
    idx = (idx + 1) % pool.length;
  }
  return pool[idx];
}

export function computeFallStagePlan(
  dropPeakY: number,
  action: DropAction
): { dizzySec: number; tearySec: number; bawlingSec: number } {
  const safePeak = Number.isFinite(dropPeakY) ? dropPeakY : 0;
  if (!isCrashDropAction(action) || safePeak < 20) {
    return { dizzySec: 0, tearySec: 0, bawlingSec: 0 };
  }
  if (safePeak < 110 && action !== 'wall_slam_fall') {
    return { dizzySec: 0.55, tearySec: 1.25, bawlingSec: 0 };
  }
  return { dizzySec: 0.65, tearySec: 0.85, bawlingSec: 2.0 };
}

export const IDLE_MICRO_ACTIONS = ['yawn', 'peek', 'jelly', 'roll'] as const;

export function selectIdleAction(
  idleElapsedSec: number,
  rand = Math.random(),
  prevAction?: PetIdleAction | null
): PetIdleAction | null {
  if (!Number.isFinite(idleElapsedSec) || idleElapsedSec < 4) {
    return null;
  }
  if (idleElapsedSec >= 14) {
    return 'sleep';
  }
  const safeRand = Number.isFinite(rand) ? Math.max(0, Math.min(0.999999, rand)) : 0;
  let idx = Math.floor(safeRand * IDLE_MICRO_ACTIONS.length);
  if (IDLE_MICRO_ACTIONS[idx] === prevAction) {
    idx = (idx + 1) % IDLE_MICRO_ACTIONS.length;
  }
  return IDLE_MICRO_ACTIONS[idx];
}

export function isGroundComboEligible(state: PetState, y: number): boolean {
  if (!Number.isFinite(y) || y > 2) return false;
  return (
    state === 'IDLE' ||
    state === 'PATROL' ||
    state === 'DASH_COAST' ||
    state === 'WALK_TO_INBOX' ||
    state === 'PICK_UP'
  );
}

export function isFreshClickHaul(
  state: PetState,
  clickHaulOriginTsMs: number,
  nowMs: number,
  windowMs = FRESH_CLICK_HAUL_MS
): boolean {
  if (state !== 'WALK_TO_INBOX' && state !== 'PICK_UP') return false;
  if (!Number.isFinite(clickHaulOriginTsMs) || clickHaulOriginTsMs <= 0) return false;
  if (!Number.isFinite(nowMs) || !Number.isFinite(windowMs) || windowMs <= 0) return false;
  const elapsed = nowMs - clickHaulOriginTsMs;
  return elapsed >= 0 && elapsed <= windowMs;
}

export function resolveDoubleClickEligibility(
  state: PetState,
  y: number,
  backflipActive: boolean,
  clickHaulOriginTsMs: number,
  nowMs: number,
  freshWindowMs = FRESH_CLICK_HAUL_MS
): { eligible: boolean; cancelActiveHaul: boolean } {
  if (state === 'WALK_TO_INBOX' || state === 'PICK_UP') {
    const fresh =
      isGroundComboEligible(state, y) &&
      isFreshClickHaul(state, clickHaulOriginTsMs, nowMs, freshWindowMs);
    return { eligible: fresh, cancelActiveHaul: fresh };
  }
  if (backflipActive || isGroundComboEligible(state, y)) {
    return { eligible: true, cancelActiveHaul: false };
  }
  return { eligible: false, cancelActiveHaul: false };
}

export function resolveFeedGroundReset(
  state: PetState,
  y: number,
  hasActiveTask: boolean,
  backflipActive: boolean
): {
  allowed: boolean;
  nextState: PetState;
  resetYToZero: boolean;
  clearActiveTask: boolean;
  clearBackflip: boolean;
} {
  if (state === 'DRAGGED') {
    return {
      allowed: false,
      nextState: state,
      resetYToZero: false,
      clearActiveTask: false,
      clearBackflip: false,
    };
  }
  return {
    allowed: true,
    nextState: 'IDLE',
    resetYToZero: backflipActive || (Number.isFinite(y) ? y !== 0 : true),
    clearActiveTask: hasActiveTask,
    clearBackflip: backflipActive,
  };
}

export function canStartStuntInState(
  state: PetState,
  y: number,
  backflipActive: boolean,
  kind: PetStuntKind
): boolean {
  if (kind !== 'backflip' && kind !== 'roll' && kind !== 'jelly') return false;
  if (state !== 'IDLE' && state !== 'PATROL' && state !== 'DASH_COAST') return false;
  if (kind === 'roll' || kind === 'jelly') {
    if (backflipActive) return false;
    return Number.isFinite(y) && y <= 2;
  }
  return backflipActive || (Number.isFinite(y) && y <= 2);
}

export function resolveInterruptedTaskResumeState(
  hasActiveTask: boolean
): 'WALK_TO_INBOX' | 'IDLE' {
  return hasActiveTask ? 'WALK_TO_INBOX' : 'IDLE';
}

export function resolveCryInterruptCleanup(hasActiveTask: boolean): {
  nextResumeState: 'WALK_TO_INBOX' | 'IDLE';
  clearDropVisuals: true;
} {
  return {
    nextResumeState: resolveInterruptedTaskResumeState(hasActiveTask),
    clearDropVisuals: true,
  };
}

export function shouldClearDropVisualsOnStartledExit(
  y: number,
  canResumeLadder: boolean
): boolean {
  const safeY = Number.isFinite(y) ? y : 0;
  return !(safeY > 2 && !canResumeLadder);
}

export function computeGroundClickCombo(
  nowMs: number,
  lastClickMs: number,
  currentCombo: number,
  windowMs = 320
): { isCombo: boolean; comboCount: number } {
  if (!Number.isFinite(nowMs) || !Number.isFinite(lastClickMs) || lastClickMs <= 0) {
    return { isCombo: false, comboCount: 1 };
  }
  const elapsed = nowMs - lastClickMs;
  if (elapsed >= 0 && elapsed <= windowMs) {
    const prev = Number.isFinite(currentCombo) && currentCombo >= 1 ? Math.floor(currentCombo) : 1;
    return { isCombo: true, comboCount: prev + 1 };
  }
  return { isCombo: false, comboCount: 1 };
}

export function computeEyeTargetOffset(
  pointerX: number,
  pointerY: number,
  petCenterX: number,
  petCenterY: number,
  viewportHeight: number,
  maxOffsetPx = 2.2,
  bottomZonePx = 240
): { x: number; y: number; active: boolean } {
  if (
    !Number.isFinite(pointerX) ||
    !Number.isFinite(pointerY) ||
    !Number.isFinite(petCenterX) ||
    !Number.isFinite(petCenterY) ||
    !Number.isFinite(viewportHeight) ||
    viewportHeight <= 0
  ) {
    return { x: 0, y: 0, active: false };
  }
  if (pointerY < viewportHeight - bottomZonePx) {
    return { x: 0, y: 0, active: false };
  }
  const dx = pointerX - petCenterX;
  const dy = pointerY - petCenterY;
  const dist = Math.hypot(dx, dy);
  if (dist < 1) {
    return { x: 0, y: 0, active: true };
  }
  const mag = Math.min(maxOffsetPx, (dist / 90) * maxOffsetPx);
  const scale = mag / dist;
  return {
    x: dx * scale,
    y: Math.max(-1.8, Math.min(1.8, dy * scale)),
    active: true,
  };
}

export function toLocalEyeOffset(
  worldDx: number,
  worldDy: number,
  facing: 1 | -1
): { x: number; y: number } {
  const safeDx = Number.isFinite(worldDx) ? worldDx : 0;
  const safeDy = Number.isFinite(worldDy) ? worldDy : 0;
  return {
    x: safeDx === 0 ? 0 : safeDx * facing,
    y: safeDy,
  };
}

function measureFeedTopPx(): number {
  if (typeof document === 'undefined') return 180;
  const el = document.querySelector('[data-pet-feed-area="true"]');
  if (!el) return 180;
  const rect = el.getBoundingClientRect();
  return Number.isFinite(rect.top) && rect.top >= 0 ? Math.round(rect.top) : 180;
}

const HAULING_STATES: ReadonlySet<PetState> = new Set([
  'WALK_TO_INBOX',
  'PICK_UP',
  'CLIMB_UP',
  'DROP_OFF',
  'RESTING',
  'CLIMB_DOWN',
]);

function computeIsHauling(state: PetState, prev: PetState): boolean {
  if (HAULING_STATES.has(state)) return true;
  return state === 'STARTLED' && HAULING_STATES.has(prev);
}

const FILE_TYPE_CYCLE: PetFileType[] = ['md', 'html', 'img', 'json', 'msg'];

export interface PetVisualSnapshot {
  facing: 1 | -1;
  state: PetState;
  idleAction: PetIdleAction | null;
  boosted: boolean;
  isHauling: boolean;
  jumpStyle: JumpStyle | null;
  jumpPhase: JumpPhase | null;
  dropAction: DropAction | null;
  dropPhase: 'arc' | 'float' | null;
  fallStage: FallStage | null;
  ladderCenterX: number;
  ladderTopY: number;
  carriedFile: { label: string; fileType: PetFileType } | null;
  archivePopTick: number;
  inboxCount: number;
  deliveredCount: number;
  activeNotice: { id: string; title: string; body?: string; x: number; y: number } | null;
  animSeq: number;
  animKind: PetAnimKind;
}

export interface UsePetPhysicsOptions {
  lang: Lang;
  prefs: PetPrefs;
  onBurstSpark: (x: number, y: number, colors?: string[], shapes?: SparkShape[]) => void;
  onPuffDust: (x: number, y: number, dir: number, count?: number) => void;
  onLandingRing: (x: number, y: number, color?: string) => void;
  onFloatText: (x: number, y: number, text: string, color?: string) => void;
  onShedTears: (x: number, y: number) => void;
  onAccessoryChange?: (accessory: PetAccessoryId) => void;
}

interface QueuedTask {
  id: string;
  label: string;
  fileType: PetFileType;
  remainingTrips: number;
  jumpStyle?: JumpStyle;
}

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
  const pointerPosRef = useRef<{ x: number; y: number; active: boolean }>({
    x: 0,
    y: 0,
    active: false,
  });
  const eyeCurrentRef = useRef<{
    x: number;
    y: number;
    lastWrittenLocalX: number;
    lastWrittenY: number;
  }>({
    x: 0,
    y: 0,
    lastWrittenLocalX: 0,
    lastWrittenY: 0,
  });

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
  const fallPlanRef = useRef<{ dizzySec: number; tearySec: number; bawlingSec: number }>({
    dizzySec: 0,
    tearySec: 0,
    bawlingSec: 0,
  });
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

  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;
  const langRef = useRef(lang);
  langRef.current = lang;
  const onAccessoryChangeRef = useRef(onAccessoryChange);
  onAccessoryChangeRef.current = onAccessoryChange;

  const vfxRef = useRef({
    onBurstSpark,
    onPuffDust,
    onLandingRing,
    onFloatText,
    onShedTears,
  });
  vfxRef.current = {
    onBurstSpark,
    onPuffDust,
    onLandingRing,
    onFloatText,
    onShedTears,
  };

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
      if (el) {
        syncPositionDom();
      }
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

  const getGroundY = useCallback(() => {
    const h = typeof window !== 'undefined' ? window.innerHeight : 600;
    return Math.max(60, h - 10);
  }, []);

  const toViewportPoint = useCallback(
    (petX: number, petY: number) => ({
      vx: petX,
      vy: getGroundY() - 26 - petY,
    }),
    [getGroundY]
  );

  const emitSnap = useCallback((noticeOverride?: PetVisualSnapshot['activeNotice'] | 'keep') => {
    const totalPending =
      queueRef.current.reduce((sum, t) => sum + t.remainingTrips, 0) +
      (activeTaskRef.current ? activeTaskRef.current.remainingTrips : 0);
    const carried =
      stateRef.current === 'CLIMB_UP' ||
      stateRef.current === 'DROP_OFF' ||
      ((stateRef.current === 'STARTLED' ||
        stateRef.current === 'DRAGGED' ||
        stateRef.current === 'FALLING') &&
        activeTaskRef.current &&
        prevStateBeforeInterruptRef.current === 'CLIMB_UP')
        ? activeTaskRef.current
          ? { label: activeTaskRef.current.label, fileType: activeTaskRef.current.fileType }
          : null
        : null;

    const nextBoosted = boostRemainingMsRef.current > 0;
    const nextHauling = computeIsHauling(stateRef.current, prevStateBeforeInterruptRef.current);
    const nextCenterX = computeTrackBounds(
      typeof window !== 'undefined' ? window.innerWidth : 390
    ).leftDockX;

    setSnapshot((prev) => {
      const nextNotice = noticeOverride === 'keep' ? prev.activeNotice : (noticeOverride ?? null);
      const sameCarried =
        prev.carriedFile === carried ||
        (prev.carriedFile !== null &&
          carried !== null &&
          prev.carriedFile.label === carried.label &&
          prev.carriedFile.fileType === carried.fileType);
      if (
        prev.facing === facingRef.current &&
        prev.state === stateRef.current &&
        prev.idleAction === idleActionRef.current &&
        prev.boosted === nextBoosted &&
        prev.isHauling === nextHauling &&
        prev.jumpStyle === activeJumpStyleRef.current &&
        prev.jumpPhase === activeJumpPhaseRef.current &&
        prev.dropAction === activeDropActionRef.current &&
        prev.dropPhase === activeDropPhaseRef.current &&
        prev.fallStage === fallStageRef.current &&
        prev.ladderCenterX === nextCenterX &&
        prev.ladderTopY === ladderTopYRef.current &&
        sameCarried &&
        prev.archivePopTick === archivePopRef.current &&
        prev.inboxCount === totalPending &&
        prev.deliveredCount === deliveredRef.current &&
        prev.activeNotice === nextNotice &&
        prev.animSeq === animSeqRef.current &&
        prev.animKind === animKindRef.current
      ) {
        return prev;
      }
      return {
        facing: facingRef.current,
        state: stateRef.current,
        idleAction: idleActionRef.current,
        boosted: nextBoosted,
        isHauling: nextHauling,
        jumpStyle: activeJumpStyleRef.current,
        jumpPhase: activeJumpPhaseRef.current,
        dropAction: activeDropActionRef.current,
        dropPhase: activeDropPhaseRef.current,
        fallStage: fallStageRef.current,
        ladderCenterX: nextCenterX,
        ladderTopY: ladderTopYRef.current,
        carriedFile: carried,
        archivePopTick: archivePopRef.current,
        inboxCount: totalPending,
        deliveredCount: deliveredRef.current,
        activeNotice: nextNotice,
        animSeq: animSeqRef.current,
        animKind: animKindRef.current,
      };
    });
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

  const dismissNotice = useCallback(() => {
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
      noticeTimerRef.current = null;
    }
    emitSnap(null);
  }, [emitSnap]);

  const showNotice = useCallback(
    (payload: PetNotifyPayload) => {
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
      }
      const id = payload.id || `notice-${Date.now()}`;
      const duration = Math.max(1500, Math.min(12000, payload.durationMs ?? 5000));
      triggerAnim('bounce');
      emitSnap({
        id,
        title: payload.title,
        body: payload.body,
        x: xRef.current,
        y: yRef.current,
      });
      noticeTimerRef.current = window.setTimeout(() => {
        noticeTimerRef.current = null;
        emitSnap(null);
      }, duration);
    },
    [emitSnap, triggerAnim]
  );

  const enqueueTask = useCallback(
    (payload: PetTaskPayload = {}) => {
      const idx = demoCycleIdxRef.current++;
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
        !activeTaskRef.current &&
        (stateRef.current === 'IDLE' ||
          stateRef.current === 'PATROL' ||
          stateRef.current === 'DASH_COAST')
      ) {
        clearIdleAction(true);
        backflipActiveRef.current = false;
        if (yRef.current !== 0 || vyRef.current !== 0) {
          yRef.current = 0;
          vyRef.current = 0;
          syncPositionDom();
        }
        syncLadderTopY();
        vxRef.current = 0;
        boostClicksThisTripRef.current = 0;
        plannedJumpStyleRef.current = null;
        activeJumpStyleRef.current = null;
        activeJumpPhaseRef.current = null;
        activeDropActionRef.current = null;
        activeDropPhaseRef.current = null;
        fallStageRef.current = null;
        activeTaskRef.current = task;
        stateRef.current = 'WALK_TO_INBOX';
        facingRef.current = -1;
      } else {
        queueRef.current.push(task);
      }
      emitSnap('keep');
    },
    [clearIdleAction, emitSnap, syncLadderTopY, syncPositionDom]
  );

  const triggerBackflip = useCallback(
    (combo: number) => {
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      lastBackflipTsRef.current = now;
      clearIdleAction(true);
      if (activeTaskRef.current) {
        queueRef.current.unshift(activeTaskRef.current);
        activeTaskRef.current = null;
      }
      clickHaulOriginTsRef.current = 0;
      boostRemainingMsRef.current = 0;
      boostClicksThisTripRef.current = 0;
      plannedJumpStyleRef.current = null;
      if (stateRef.current !== 'IDLE') {
        vxRef.current = 0;
        stateRef.current = 'IDLE';
      }
      backflipActiveRef.current = true;
      vyRef.current = BACKFLIP_HOP_VY;
      stateTimerRef.current = 18 + Math.random() * 10;
      triggerAnim('backflip');
      const palette = PET_THEMES[prefsRef.current.theme];
      const { vx, vy } = toViewportPoint(xRef.current, yRef.current);
      vfxRef.current.onBurstSpark(vx, vy - 18, palette.sparkColors, ['star', 'dot']);
      vfxRef.current.onFloatText(
        vx,
        vy - 42,
        langRef.current === 'zh' ? `后空翻 x${combo}!` : `Backflip x${combo}!`,
        palette.stroke
      );
      playBackflipSound(combo, prefsRef.current.muted);
      emitSnap('keep');
    },
    [clearIdleAction, emitSnap, toViewportPoint, triggerAnim]
  );

  const handleFeedSnack = useCallback(
    (_snack?: string) => {
      if (!prefsRef.current.enabled) return;
      const resetPlan = resolveFeedGroundReset(
        stateRef.current,
        yRef.current,
        Boolean(activeTaskRef.current),
        backflipActiveRef.current
      );
      if (!resetPlan.allowed) return;
      clearIdleAction(true);
      backflipActiveRef.current = false;
      activeTaskRef.current = null;
      clickHaulOriginTsRef.current = 0;
      prevStateBeforeInterruptRef.current = 'IDLE';
      boostRemainingMsRef.current = 0;
      boostClicksThisTripRef.current = 0;
      plannedJumpStyleRef.current = null;
      activeJumpStyleRef.current = null;
      activeJumpPhaseRef.current = null;
      activeDropActionRef.current = null;
      activeDropPhaseRef.current = null;
      fallStageRef.current = null;
      dropPeakYRef.current = 0;
      bounceCountRef.current = 0;
      vxRef.current = 0;
      vyRef.current = 0;
      if (yRef.current !== 0) {
        yRef.current = 0;
        syncPositionDom();
      }
      stateRef.current = 'IDLE';
      idleActionRef.current = 'chew';
      idleActionTimerRef.current = 2.2;
      chewMidHeartSentRef.current = false;
      stateTimerRef.current = 18 + Math.random() * 10;
      triggerAnim('bounce');
      playFeedSound(prefsRef.current.muted);
      const { vx, vy } = toViewportPoint(xRef.current, yRef.current);
      vfxRef.current.onBurstSpark(
        vx,
        vy - 16,
        ['#fb7185', '#f472b6', '#fda4af', '#fbbf24'],
        ['heart']
      );
      vfxRef.current.onFloatText(
        vx,
        vy - 38,
        langRef.current === 'zh' ? '真香!' : 'Yum!',
        '#e11d48'
      );
      emitSnap('keep');
    },
    [clearIdleAction, emitSnap, syncPositionDom, toViewportPoint, triggerAnim]
  );

  const handleLeftClick = useCallback(() => {
    if (!prefsRef.current.enabled) return;
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const palette = PET_THEMES[prefsRef.current.theme];
    const { vx, vy } = toViewportPoint(xRef.current, yRef.current);
    clearIdleAction(true);

    if (stateRef.current === 'CRYING') {
      activeDropActionRef.current = null;
      activeDropPhaseRef.current = null;
      fallStageRef.current = null;
      const nextState = resolveInterruptedTaskResumeState(Boolean(activeTaskRef.current));
      stateRef.current = nextState;
      if (nextState === 'WALK_TO_INBOX') {
        facingRef.current = -1;
      }
      prevStateBeforeInterruptRef.current = nextState;
      stateTimerRef.current = 18 + Math.random() * 10;
      triggerAnim('bounce');
      vfxRef.current.onBurstSpark(vx, vy - 10, palette.sparkColors);
      playBounceSound(false, prefsRef.current.muted);
      vfxRef.current.onFloatText(
        vx,
        vy - 34,
        langRef.current === 'zh' ? '好啦!' : 'All better!',
        palette.stroke
      );
      emitSnap('keep');
      return;
    }

    const isFresh = isFreshClickHaul(
      stateRef.current,
      clickHaulOriginTsRef.current,
      now,
      FRESH_CLICK_HAUL_MS
    );

    const canGroundCombo =
      backflipActiveRef.current ||
      (isGroundComboEligible(stateRef.current, yRef.current) &&
        ((stateRef.current !== 'WALK_TO_INBOX' && stateRef.current !== 'PICK_UP') ||
          isFresh));

    if (canGroundCombo) {
      const comboRes = computeGroundClickCombo(
        now,
        lastGroundClickTsRef.current,
        comboCountRef.current,
        320
      );
      lastGroundClickTsRef.current = now;
      comboCountRef.current = comboRes.comboCount;
      if (comboRes.isCombo) {
        if (isFresh) {
          activeTaskRef.current = null;
          clickHaulOriginTsRef.current = 0;
          boostClicksThisTripRef.current = 0;
          boostRemainingMsRef.current = 0;
          plannedJumpStyleRef.current = null;
          stateRef.current = 'IDLE';
          facingRef.current = 1;
        }
        triggerBackflip(comboRes.comboCount);
        return;
      }
    }

    triggerAnim('bounce');
    vfxRef.current.onBurstSpark(vx, vy - 10, palette.sparkColors);

    const isAscendingTask =
      stateRef.current === 'WALK_TO_INBOX' ||
      stateRef.current === 'PICK_UP' ||
      stateRef.current === 'CLIMB_UP';

    if (isAscendingTask) {
      boostClicksThisTripRef.current += 1;
      const clicks = boostClicksThisTripRef.current;
      boostRemainingMsRef.current = 3200;
      playBounceSound(true, prefsRef.current.muted);
      vfxRef.current.onFloatText(
        vx,
        vy - 34,
        clicks === 1
          ? langRef.current === 'zh'
            ? '加速!'
            : 'Boost!'
          : langRef.current === 'zh'
            ? `超速 x${clicks}!`
            : `Turbo x${clicks}!`,
        palette.stroke
      );
      emitSnap('keep');
    } else if (stateRef.current === 'CLIMB_DOWN') {
      boostRemainingMsRef.current = 3000;
      climbDownSpeedRef.current = Math.min(420, Math.max(climbDownSpeedRef.current + 95, 290));
      playBounceSound(true, prefsRef.current.muted);
      vfxRef.current.onFloatText(
        vx,
        vy - 34,
        langRef.current === 'zh' ? '速降!' : 'Fast slide!',
        palette.stroke
      );
      emitSnap('keep');
    } else if (stateRef.current === 'RESTING') {
      playBounceSound(false, prefsRef.current.muted);
      vfxRef.current.onFloatText(
        vx,
        vy - 34,
        langRef.current === 'zh' ? '呼~歇会儿' : 'Catching breath...',
        palette.stroke
      );
      emitSnap('keep');
    } else {
      playBounceSound(false, prefsRef.current.muted);
      vfxRef.current.onFloatText(
        vx,
        vy - 34,
        langRef.current === 'zh' ? '干活!' : 'Go!',
        palette.stroke
      );
      if (
        stateRef.current === 'IDLE' ||
        stateRef.current === 'PATROL' ||
        stateRef.current === 'DASH_COAST'
      ) {
        clickHaulOriginTsRef.current = now;
        enqueueTask();
      } else {
        emitSnap('keep');
      }
    }
  }, [clearIdleAction, emitSnap, enqueueTask, toViewportPoint, triggerAnim, triggerBackflip]);

  const handleDoubleClick = useCallback(() => {
    if (!prefsRef.current.enabled) return;
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (now - lastBackflipTsRef.current < 160) return;

    const dblCheck = resolveDoubleClickEligibility(
      stateRef.current,
      yRef.current,
      backflipActiveRef.current,
      clickHaulOriginTsRef.current,
      now,
      FRESH_CLICK_HAUL_MS
    );
    if (!dblCheck.eligible) {
      return;
    }

    clearIdleAction(true);
    if (dblCheck.cancelActiveHaul) {
      activeTaskRef.current = null;
      clickHaulOriginTsRef.current = 0;
      boostClicksThisTripRef.current = 0;
      boostRemainingMsRef.current = 0;
      plannedJumpStyleRef.current = null;
      stateRef.current = 'IDLE';
      facingRef.current = 1;
    } else if (stateRef.current === 'PATROL' || stateRef.current === 'DASH_COAST') {
      vxRef.current = 0;
      stateRef.current = 'IDLE';
    }
    const nextCombo =
      now - lastGroundClickTsRef.current <= 320
        ? Math.max(2, comboCountRef.current + 1)
        : 2;
    lastGroundClickTsRef.current = now;
    comboCountRef.current = nextCombo;
    triggerBackflip(nextCombo);
  }, [clearIdleAction, triggerBackflip]);

  const handleRightClick = useCallback(() => {
    if (!prefsRef.current.enabled) return;
    if (backflipActiveRef.current) {
      backflipActiveRef.current = false;
      yRef.current = 0;
      vyRef.current = 0;
      syncPositionDom();
    }
    const { vx, vy } = toViewportPoint(xRef.current, yRef.current);
    clearIdleAction(true);

    if (stateRef.current === 'CRYING') {
      const cryCleanup = resolveCryInterruptCleanup(Boolean(activeTaskRef.current));
      if (cryCleanup.clearDropVisuals) {
        activeDropActionRef.current = null;
        activeDropPhaseRef.current = null;
        fallStageRef.current = null;
        dropPeakYRef.current = 0;
        bounceCountRef.current = 0;
      }
      prevStateBeforeInterruptRef.current = cryCleanup.nextResumeState;
    } else if (
      stateRef.current !== 'STARTLED' &&
      stateRef.current !== 'DRAGGED' &&
      stateRef.current !== 'FALLING'
    ) {
      prevStateBeforeInterruptRef.current = stateRef.current;
    }
    stateRef.current = 'STARTLED';
    stateTimerRef.current = 0.55;
    triggerAnim('startle');
    playStartleSound(prefsRef.current.muted);
    vfxRef.current.onPuffDust(vx, vy + 12, facingRef.current, 6);
    vfxRef.current.onFloatText(
      vx,
      vy - 38,
      langRef.current === 'zh' ? '哎呀!' : 'Whoa!',
      '#c2410c'
    );
    emitSnap('keep');
  }, [clearIdleAction, emitSnap, syncPositionDom, toViewportPoint, triggerAnim]);

  const startDrag = useCallback(() => {
    if (!prefsRef.current.enabled) return;
    clearIdleAction(true);
    backflipActiveRef.current = false;
    if (stateRef.current === 'CRYING') {
      const cryCleanup = resolveCryInterruptCleanup(Boolean(activeTaskRef.current));
      if (cryCleanup.clearDropVisuals) {
        activeDropActionRef.current = null;
        activeDropPhaseRef.current = null;
        fallStageRef.current = null;
      }
      prevStateBeforeInterruptRef.current = cryCleanup.nextResumeState;
    } else if (
      stateRef.current !== 'DRAGGED' &&
      stateRef.current !== 'FALLING' &&
      stateRef.current !== 'STARTLED'
    ) {
      prevStateBeforeInterruptRef.current = stateRef.current;
    }
    stateRef.current = 'DRAGGED';
    vxRef.current = 0;
    vyRef.current = 0;
    dragVelXRef.current = 0;
    dragVelYRef.current = 0;
    lastDragTsRef.current = typeof performance !== 'undefined' ? performance.now() : Date.now();
    activeJumpStyleRef.current = null;
    activeJumpPhaseRef.current = null;
    plannedJumpStyleRef.current = null;
    activeDropActionRef.current = null;
    activeDropPhaseRef.current = null;
    fallStageRef.current = null;
    dropPeakYRef.current = yRef.current;
    bounceCountRef.current = 0;
    emitSnap('keep');
  }, [clearIdleAction, emitSnap]);

  const moveDrag = useCallback(
    (nextX: number, nextY: number) => {
      if (stateRef.current !== 'DRAGGED') return;
      const w = typeof window !== 'undefined' ? window.innerWidth : 390;
      const h = typeof window !== 'undefined' ? window.innerHeight : 600;
      const clampedX = clampPetX(nextX, w);
      const clampedY = Math.max(0, Math.min(Math.max(40, h - 100), nextY));
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const dtDrag = Math.max(0.008, (now - lastDragTsRef.current) / 1000);
      lastDragTsRef.current = now;
      const rawVx = (clampedX - xRef.current) / dtDrag;
      const rawVy = (clampedY - yRef.current) / dtDrag;
      dragVelXRef.current = Math.max(
        -600,
        Math.min(600, dragVelXRef.current * 0.45 + rawVx * 0.55)
      );
      dragVelYRef.current = Math.max(
        -600,
        Math.min(600, dragVelYRef.current * 0.45 + rawVy * 0.55)
      );
      const dx = clampedX - xRef.current;
      if (Math.abs(dx) > 1.5) {
        facingRef.current = dx >= 0 ? 1 : -1;
      }
      xRef.current = clampedX;
      yRef.current = clampedY;
      dropPeakYRef.current = Math.max(dropPeakYRef.current, yRef.current);
      syncPositionDom();
      emitSnap('keep');
    },
    [emitSnap, syncPositionDom]
  );

  const beginAirRelease = useCallback(
    (forcedAction?: DropAction) => {
      const w = typeof window !== 'undefined' ? window.innerWidth : 390;
      const action =
        forcedAction ??
        pickDropAction(
          yRef.current,
          dragVelYRef.current,
          Math.random(),
          lastDropActionRef.current
        );

      stateRef.current = 'FALLING';
      activeDropActionRef.current = action;
      lastDropActionRef.current = action;
      dropElapsedSecRef.current = 0;
      dropFloatStartSecRef.current = 0;
      dropWallHitRef.current = false;
      bounceCountRef.current = 0;

      const palette = PET_THEMES[prefsRef.current.theme];
      const { vx: vptX, vy: vptY } = toViewportPoint(xRef.current, yRef.current);

      if (isCrashDropAction(action)) {
        fallStageRef.current = 'panic';
        activeDropPhaseRef.current = 'arc';
        if (action === 'wall_slam_fall') {
          const dir: 1 | -1 =
            Math.abs(dragVelXRef.current) > 35
              ? dragVelXRef.current >= 0
                ? 1
                : -1
              : xRef.current > w * 0.5
                ? 1
                : -1;
          vxRef.current = dir * 310;
          vyRef.current = 70;
          facingRef.current = dir;
          vfxRef.current.onFloatText(
            vptX,
            vptY - 34,
            langRef.current === 'zh' ? '要撞墙啦!' : 'Wall incoming!',
            '#c2410c'
          );
        } else if (action === 'tumble_crash') {
          vxRef.current =
            Math.abs(dragVelXRef.current) > 40
              ? Math.max(-180, Math.min(180, dragVelXRef.current * 0.45))
              : facingRef.current * 125;
          vyRef.current = 45;
          vfxRef.current.onFloatText(
            vptX,
            vptY - 34,
            langRef.current === 'zh' ? '咕噜咕噜!' : 'Tumbling!',
            '#c2410c'
          );
        } else {
          vxRef.current = Math.max(-90, Math.min(90, dragVelXRef.current * 0.25));
          vyRef.current = Math.min(0, dragVelYRef.current * 0.25);
          vfxRef.current.onFloatText(
            vptX,
            vptY - 34,
            langRef.current === 'zh' ? '啊呀!要摔啦!' : 'Whoa! Falling!',
            '#c2410c'
          );
        }
      } else {
        fallStageRef.current = null;
        if (action === 'save_parachute') {
          activeDropPhaseRef.current = 'arc';
          vxRef.current = Math.max(-70, Math.min(70, dragVelXRef.current * 0.2));
          vyRef.current = -30;
        } else if (action === 'save_drone') {
          activeDropPhaseRef.current = 'float';
          vxRef.current = Math.max(-80, Math.min(80, dragVelXRef.current * 0.25));
          vyRef.current = -20;
          playBounceSound(false, prefsRef.current.muted);
          vfxRef.current.onFloatText(
            vptX,
            vptY - 34,
            langRef.current === 'zh' ? '无人机救场!' : 'Drone rescue!',
            palette.stroke
          );
        } else if (action === 'save_leaf_float') {
          activeDropPhaseRef.current = 'float';
          vxRef.current = 0;
          vyRef.current = -35;
          vfxRef.current.onFloatText(
            vptX,
            vptY - 34,
            langRef.current === 'zh' ? '轻飘飘~' : 'Feather float!',
            palette.stroke
          );
        } else {
          activeDropPhaseRef.current = 'arc';
          vxRef.current = Math.max(-95, Math.min(95, dragVelXRef.current * 0.25));
          vyRef.current = 60;
          playBounceSound(true, prefsRef.current.muted);
          vfxRef.current.onFloatText(
            vptX,
            vptY - 34,
            langRef.current === 'zh' ? '空中翻身!' : 'Air flip!',
            palette.stroke
          );
        }
      }
      emitSnap('keep');
    },
    [emitSnap, toViewportPoint]
  );

  const beginAirReleaseRef = useRef(beginAirRelease);
  beginAirReleaseRef.current = beginAirRelease;

  const endDrag = useCallback(() => {
    if (stateRef.current !== 'DRAGGED') return;
    if (yRef.current > 2) {
      beginAirRelease();
      return;
    }
    yRef.current = 0;
    vyRef.current = 0;
    dropPeakYRef.current = 0;
    activeDropActionRef.current = null;
    activeDropPhaseRef.current = null;
    fallStageRef.current = null;
    const nextState = resolveInterruptedTaskResumeState(Boolean(activeTaskRef.current));
    stateRef.current = nextState;
    if (nextState === 'WALK_TO_INBOX') {
      facingRef.current = -1;
    }
    prevStateBeforeInterruptRef.current = 'IDLE';
    stateTimerRef.current = 18 + Math.random() * 10;
    idleElapsedSecRef.current = 0;
    nextMicroActionAtSecRef.current = 4.5 + Math.random() * 2.5;
    syncPositionDom();
    emitSnap('keep');
  }, [beginAirRelease, emitSnap, syncPositionDom]);

  // Subscribe to external/manual petBus notifications and task triggers
  useEffect(() => {
    const onTask = (payload: PetTaskPayload) => {
      if (!prefsRef.current.enabled) return;
      clearIdleAction(true);
      enqueueTask(payload);
    };
    const onCelebrate = (payload: { text?: string }) => {
      if (!prefsRef.current.enabled) return;
      clearIdleAction(true);
      const palette = PET_THEMES[prefsRef.current.theme];
      const { vx, vy } = toViewportPoint(xRef.current, yRef.current);
      triggerAnim('bounce');
      playDropOffSound(prefsRef.current.muted);
      vfxRef.current.onBurstSpark(vx, vy - 14, palette.sparkColors);
      if (payload?.text) {
        vfxRef.current.onFloatText(vx, vy - 38, payload.text, palette.stroke);
      }
      emitSnap('keep');
    };
    const onNotify = (payload: PetNotifyPayload) => {
      if (!prefsRef.current.enabled) return;
      clearIdleAction(true);
      showNotice(payload);
      const palette = PET_THEMES[prefsRef.current.theme];
      const { vx, vy } = toViewportPoint(xRef.current, yRef.current);
      vfxRef.current.onBurstSpark(vx, vy - 12, palette.sparkColors);
      playBounceSound(false, prefsRef.current.muted);
      if (payload.triggerHaul !== false) {
        enqueueTask({
          id: payload.id,
          label: payload.title.slice(0, 12),
          fileType: payload.fileType ?? 'msg',
          trips: 1,
        });
      }
    };
    const onPoke = () => {
      handleLeftClick();
    };
    const onFeed = (payload: { snack?: string }) => {
      if (!prefsRef.current.enabled) return;
      handleFeedSnack(payload?.snack);
    };
    const onStunt = (payload: { kind: PetStuntKind }) => {
      if (!prefsRef.current.enabled) return;
      const kind = payload?.kind;
      if (!canStartStuntInState(stateRef.current, yRef.current, backflipActiveRef.current, kind)) {
        return;
      }
      if (kind === 'roll' || kind === 'jelly') {
        clearIdleAction(true);
        vxRef.current = 0;
        stateRef.current = 'IDLE';
        idleElapsedSecRef.current = 4.5;
        idleActionRef.current = kind;
        lastMicroActionRef.current = kind;
        idleActionTimerRef.current = kind === 'roll' ? 1.6 : 1.4;
        if (kind === 'roll') {
          const w = typeof window !== 'undefined' ? window.innerWidth : 390;
          const { leftDockX, rightDockX } = computeTrackBounds(w);
          rollDirRef.current = xRef.current > (leftDockX + rightDockX) * 0.5 ? -1 : 1;
          facingRef.current = rollDirRef.current;
        } else {
          triggerAnim('bounce');
        }
        emitSnap('keep');
      } else if (kind === 'backflip') {
        const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
        const comboRes = computeGroundClickCombo(
          now,
          lastGroundClickTsRef.current,
          comboCountRef.current,
          800
        );
        lastGroundClickTsRef.current = now;
        comboCountRef.current = comboRes.isCombo ? comboRes.comboCount : 1;
        triggerBackflip(comboCountRef.current);
      }
    };
    const onAccessory = (payload: { accessory: PetAccessoryId }) => {
      if (!prefsRef.current.enabled || !isValidPetAccessory(payload?.accessory)) return;
      onAccessoryChangeRef.current?.(payload.accessory);
    };

    const onWindowTask = (ev: Event) => {
      if (!prefsRef.current.enabled) return;
      clearIdleAction(true);
      const customEv = ev as CustomEvent<PetTaskPayload>;
      enqueueTask(customEv.detail ?? {});
    };
    const onWindowDrop = (ev: Event) => {
      if (!prefsRef.current.enabled) return;
      clearIdleAction(true);
      backflipActiveRef.current = false;
      if (
        stateRef.current !== 'DRAGGED' &&
        stateRef.current !== 'FALLING' &&
        stateRef.current !== 'STARTLED' &&
        stateRef.current !== 'CRYING'
      ) {
        prevStateBeforeInterruptRef.current = stateRef.current;
      }
      const detail = (ev as CustomEvent<PetDropPayload>).detail ?? {};
      const w = typeof window !== 'undefined' ? window.innerWidth : 390;
      const h = typeof window !== 'undefined' ? window.innerHeight : 844;
      if (typeof detail.x === 'number' && Number.isFinite(detail.x)) {
        xRef.current = clampPetX(detail.x, w);
      }
      const targetY =
        typeof detail.y === 'number' && Number.isFinite(detail.y) ? detail.y : 180;
      yRef.current = Math.max(10, Math.min(Math.max(40, h - 100), targetY));
      dropPeakYRef.current = yRef.current;
      dragVelXRef.current = 0;
      dragVelYRef.current = 0;
      activeJumpStyleRef.current = null;
      activeJumpPhaseRef.current = null;
      plannedJumpStyleRef.current = null;
      syncPositionDom();
      beginAirRelease(detail.dropAction);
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
  }, [
    beginAirRelease,
    clearIdleAction,
    emitSnap,
    enqueueTask,
    handleFeedSnack,
    handleLeftClick,
    showNotice,
    syncPositionDom,
    toViewportPoint,
    triggerAnim,
    triggerBackflip,
  ]);

  // Passive window pointermove for bottom-area eye tracking (zero React re-renders)
  useEffect(() => {
    if (!prefs.enabled) {
      pointerPosRef.current.active = false;
      return;
    }
    const onPointerMove = (e: PointerEvent) => {
      pointerPosRef.current.x = e.clientX;
      pointerPosRef.current.y = e.clientY;
      pointerPosRef.current.active = true;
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

  // Clamp pet X and ladder height immediately whenever Chrome Side Panel or feed top changes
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
    const feedEl =
      typeof document !== 'undefined' ? document.querySelector('[data-pet-feed-area="true"]') : null;
    if (feedEl) {
      ro?.observe(feedEl);
    }
    window.addEventListener('resize', onResize);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', onResize);
    };
  }, [emitSnap, syncLadderTopY, syncPositionDom]);

  // Cleanup notification timer
  useEffect(() => {
    return () => {
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
      }
    };
  }, []);

  // Main single rAF physics loop: 0 CPU when !enabled or document.hidden
  useEffect(() => {
    if (!prefs.enabled) {
      return;
    }

    let rafId: number | null = null;
    let lastTs = performance.now();

    const step = (now: number) => {
      if (!prefsRef.current.enabled || document.visibilityState === 'hidden') {
        rafId = null;
        return;
      }

      const dt = clampDt((now - lastTs) / 1000);
      lastTs = now;

      const w = window.innerWidth;
      const { leftDockX, rightDockX } = computeTrackBounds(w);
      const ladderTopY = ladderTopYRef.current;
      let moved = false;
      let dirty = false;

      if (boostRemainingMsRef.current > 0) {
        boostRemainingMsRef.current = Math.max(0, boostRemainingMsRef.current - dt * 1000);
        if (boostRemainingMsRef.current === 0) dirty = true;
      }

      const curState = stateRef.current;

      if (curState === 'FALLING') {
        const dropAction = activeDropActionRef.current ?? 'heavy_plunge';
        dropElapsedSecRef.current += dt;
        moved = true;

        if (!isCrashDropAction(dropAction)) {
          if (dropAction === 'save_parachute') {
            if (activeDropPhaseRef.current === 'arc') {
              vyRef.current -= 900 * dt;
              yRef.current += vyRef.current * dt;
              xRef.current += vxRef.current * dt;
              if (dropElapsedSecRef.current >= 0.16) {
                activeDropPhaseRef.current = 'float';
                dropFloatStartSecRef.current = dropElapsedSecRef.current;
                vyRef.current = -40;
                const palette = PET_THEMES[prefsRef.current.theme];
                const { vx, vy } = toViewportPoint(xRef.current, yRef.current);
                vfxRef.current.onBurstSpark(vx, vy - 22, palette.sparkColors);
                playBounceSound(false, prefsRef.current.muted);
                vfxRef.current.onFloatText(
                  vx,
                  vy - 40,
                  langRef.current === 'zh' ? '还好带了伞!' : 'Saved by chute!',
                  palette.stroke
                );
                dirty = true;
              }
            } else {
              const ft = dropElapsedSecRef.current - dropFloatStartSecRef.current;
              vxRef.current = Math.sin(ft * 3.1) * 68;
              vyRef.current = -78;
              yRef.current += vyRef.current * dt;
              xRef.current += vxRef.current * dt;
            }
          } else if (dropAction === 'save_drone') {
            vxRef.current *= Math.max(0, 1 - 1.2 * dt);
            vyRef.current = -84 + Math.sin(dropElapsedSecRef.current * 6.5) * 16;
            yRef.current += vyRef.current * dt;
            xRef.current += vxRef.current * dt;
          } else if (dropAction === 'save_leaf_float') {
            vxRef.current = Math.cos(dropElapsedSecRef.current * 4.8) * 118;
            vyRef.current = -76;
            yRef.current += vyRef.current * dt;
            xRef.current += vxRef.current * dt;
            if (Math.abs(vxRef.current) > 25) {
              const nextFacing: 1 | -1 = vxRef.current >= 0 ? 1 : -1;
              if (facingRef.current !== nextFacing) {
                facingRef.current = nextFacing;
                dirty = true;
              }
            }
          } else {
            vyRef.current -= 1250 * dt;
            yRef.current += vyRef.current * dt;
            xRef.current += vxRef.current * dt;
            if (activeDropPhaseRef.current === 'arc' && dropElapsedSecRef.current >= 0.24) {
              activeDropPhaseRef.current = 'float';
              dirty = true;
            }
          }
          xRef.current = clampPetX(xRef.current, w);

          if (yRef.current <= 0) {
            yRef.current = 0;
            vyRef.current = 0;
            dropPeakYRef.current = 0;
            const completedAction = activeDropActionRef.current;
            activeDropActionRef.current = null;
            activeDropPhaseRef.current = null;
            fallStageRef.current = null;
            const palette = PET_THEMES[prefsRef.current.theme];
            const { vx, vy } = toViewportPoint(xRef.current, 0);
            vfxRef.current.onLandingRing(vx, vy + 18, palette.bodyTop);
            playLandSound(prefsRef.current.muted);
            triggerAnim('land');
            if (completedAction === 'save_superhero_land') {
              vfxRef.current.onBurstSpark(vx, vy - 8, palette.sparkColors);
              vfxRef.current.onFloatText(
                vx,
                vy - 34,
                langRef.current === 'zh' ? '稳稳落地!' : 'Nailed it!',
                palette.stroke
              );
            }
            if (activeTaskRef.current) {
              queueRef.current.unshift(activeTaskRef.current);
              activeTaskRef.current = null;
            }
            clickHaulOriginTsRef.current = 0;
            prevStateBeforeInterruptRef.current = 'IDLE';
            const sign: 1 | -1 = facingRef.current;
            vxRef.current = sign * 82;
            stateRef.current = 'DASH_COAST';
            dustCooldownMsRef.current = 0;
            dirty = true;
          }
        } else {
          vyRef.current -= 1620 * dt;
          yRef.current += vyRef.current * dt;
          xRef.current += vxRef.current * dt;
          if (xRef.current <= leftDockX || xRef.current >= rightDockX) {
            xRef.current = xRef.current <= leftDockX ? leftDockX : rightDockX;
            vxRef.current = -vxRef.current * 0.45;
            if (dropAction === 'wall_slam_fall' && !dropWallHitRef.current) {
              dropWallHitRef.current = true;
              fallStageRef.current = 'dizzy';
              const palette = PET_THEMES[prefsRef.current.theme];
              const { vx, vy } = toViewportPoint(xRef.current, yRef.current);
              vfxRef.current.onBurstSpark(vx, vy, palette.sparkColors);
              vfxRef.current.onLandingRing(vx, vy + 8, palette.bodyTop);
              playLandSound(prefsRef.current.muted);
              vfxRef.current.onFloatText(
                xRef.current <= leftDockX ? vx + 18 : vx - 18,
                vy - 30,
                langRef.current === 'zh' ? '咚!好晕!' : 'Bonk! Dizzy!',
                '#c2410c'
              );
              dirty = true;
            }
          }

          if (yRef.current <= 0) {
            yRef.current = 0;
            const impact = Math.abs(vyRef.current);
            const palette = PET_THEMES[prefsRef.current.theme];
            const { vx, vy } = toViewportPoint(xRef.current, 0);
            vfxRef.current.onLandingRing(vx, vy + 18, palette.bodyTop);
            playLandSound(prefsRef.current.muted);
            triggerAnim('land');
            fallStageRef.current = 'dizzy';
            dirty = true;

            if (bounceCountRef.current < 2 && impact > 240) {
              vyRef.current = impact * 0.48;
              vxRef.current *= 0.6;
              bounceCountRef.current += 1;
            } else {
              vyRef.current = 0;
              vxRef.current = 0;
              const plan = computeFallStagePlan(dropPeakYRef.current, dropAction);
              dropPeakYRef.current = 0;
              if (plan.dizzySec > 0) {
                fallPlanRef.current = plan;
                stateRef.current = 'CRYING';
                fallStageRef.current = 'dizzy';
                stateTimerRef.current = plan.dizzySec;
                vfxRef.current.onFloatText(
                  vx,
                  vy - 36,
                  langRef.current === 'zh' ? '好痛...转圈圈' : 'Oof... dizzy!',
                  '#c2410c'
                );
              } else {
                activeDropActionRef.current = null;
                activeDropPhaseRef.current = null;
                fallStageRef.current = null;
                const nextState = resolveInterruptedTaskResumeState(Boolean(activeTaskRef.current));
                stateRef.current = nextState;
                if (nextState === 'WALK_TO_INBOX') {
                  facingRef.current = -1;
                }
                prevStateBeforeInterruptRef.current = 'IDLE';
                stateTimerRef.current = 18 + Math.random() * 10;
                idleElapsedSecRef.current = 0;
                nextMicroActionAtSecRef.current = 4.5 + Math.random() * 2.5;
                idleActionRef.current = null;
              }
            }
          }
        }
      } else if (curState === 'CRYING') {
        stateTimerRef.current -= dt;
        if (fallStageRef.current === 'bawling') {
          tearCooldownMsRef.current -= dt * 1000;
          if (tearCooldownMsRef.current <= 0) {
            tearCooldownMsRef.current = 260;
            const { vx, vy } = toViewportPoint(xRef.current, yRef.current);
            vfxRef.current.onShedTears(vx, vy + 2);
          }
        }
        if (stateTimerRef.current <= 0) {
          const { vx, vy } = toViewportPoint(xRef.current, yRef.current);
          if (fallStageRef.current === 'dizzy' && fallPlanRef.current.tearySec > 0) {
            fallStageRef.current = 'teary';
            stateTimerRef.current = fallPlanRef.current.tearySec;
            vfxRef.current.onFloatText(
              vx,
              vy - 36,
              langRef.current === 'zh' ? '委屈...' : 'Sniffle...',
              '#3b82f6'
            );
            dirty = true;
          } else if (fallStageRef.current === 'teary' && fallPlanRef.current.bawlingSec > 0) {
            fallStageRef.current = 'bawling';
            stateTimerRef.current = fallPlanRef.current.bawlingSec;
            tearCooldownMsRef.current = 260;
            vfxRef.current.onShedTears(vx, vy + 2);
            vfxRef.current.onFloatText(
              vx,
              vy - 36,
              langRef.current === 'zh' ? '呜呜呜...' : 'Waaah!',
              '#2563eb'
            );
            playCrySound(prefsRef.current.muted);
            dirty = true;
          } else {
            activeDropActionRef.current = null;
            activeDropPhaseRef.current = null;
            fallStageRef.current = null;
            const nextState = resolveInterruptedTaskResumeState(Boolean(activeTaskRef.current));
            stateRef.current = nextState;
            if (nextState === 'WALK_TO_INBOX') {
              facingRef.current = -1;
            }
            prevStateBeforeInterruptRef.current = 'IDLE';
            stateTimerRef.current = 18 + Math.random() * 10;
            idleElapsedSecRef.current = 0;
            nextMicroActionAtSecRef.current = 4.5 + Math.random() * 2.5;
            idleActionRef.current = null;
            dirty = true;
          }
        }
      } else if (curState === 'STARTLED') {
        stateTimerRef.current -= dt;
        if (stateTimerRef.current <= 0) {
          const resume = prevStateBeforeInterruptRef.current;
          const canResumeLadder =
            Boolean(activeTaskRef.current) &&
            (resume === 'CLIMB_UP' ||
              resume === 'DROP_OFF' ||
              resume === 'RESTING' ||
              resume === 'CLIMB_DOWN') &&
            Math.abs(xRef.current - leftDockX) <= 2;
          if (yRef.current > 2 && !canResumeLadder) {
            stateTimerRef.current = 18 + Math.random() * 10;
            idleElapsedSecRef.current = 0;
            nextMicroActionAtSecRef.current = 4.5 + Math.random() * 2.5;
            idleActionRef.current = null;
            beginAirReleaseRef.current();
            dirty = true;
          } else if (activeTaskRef.current) {
            if (shouldClearDropVisualsOnStartledExit(yRef.current, canResumeLadder)) {
              activeDropActionRef.current = null;
              activeDropPhaseRef.current = null;
              fallStageRef.current = null;
            }
            const nextHaulState = HAULING_STATES.has(resume) ? resume : 'WALK_TO_INBOX';
            stateRef.current = nextHaulState;
            if (nextHaulState === 'WALK_TO_INBOX') {
              facingRef.current = -1;
            }
            stateTimerRef.current =
              nextHaulState === 'PICK_UP' || nextHaulState === 'DROP_OFF'
                ? 0.25
                : nextHaulState === 'RESTING'
                  ? 0.5
                  : 18 + Math.random() * 10;
            idleElapsedSecRef.current = 0;
            nextMicroActionAtSecRef.current = 4.5 + Math.random() * 2.5;
            idleActionRef.current = null;
            dirty = true;
          } else {
            if (shouldClearDropVisualsOnStartledExit(yRef.current, canResumeLadder)) {
              activeDropActionRef.current = null;
              activeDropPhaseRef.current = null;
              fallStageRef.current = null;
            }
            yRef.current = 0;
            vyRef.current = 0;
            moved = true;
            stateRef.current = 'IDLE';
            stateTimerRef.current = 18 + Math.random() * 10;
            idleElapsedSecRef.current = 0;
            nextMicroActionAtSecRef.current = 4.5 + Math.random() * 2.5;
            idleActionRef.current = null;
            dirty = true;
          }
        }
      } else if (curState === 'IDLE') {
        if (backflipActiveRef.current) {
          vyRef.current -= BACKFLIP_GRAVITY * dt;
          yRef.current += vyRef.current * dt;
          moved = true;
          if (yRef.current <= 0) {
            yRef.current = 0;
            vyRef.current = 0;
            backflipActiveRef.current = false;
            const palette = PET_THEMES[prefsRef.current.theme];
            const { vx, vy } = toViewportPoint(xRef.current, 0);
            vfxRef.current.onLandingRing(vx, vy + 18, palette.bodyTop);
            playLandSound(prefsRef.current.muted);
            triggerAnim('land');
            dirty = true;
          }
        } else if (idleActionRef.current === 'chew') {
          idleActionTimerRef.current -= dt;
          if (idleActionTimerRef.current <= 1.1 && !chewMidHeartSentRef.current) {
            chewMidHeartSentRef.current = true;
            const { vx, vy } = toViewportPoint(xRef.current, yRef.current);
            vfxRef.current.onBurstSpark(
              vx,
              vy - 18,
              ['#fb7185', '#f472b6', '#fda4af'],
              ['heart']
            );
          }
          if (idleActionTimerRef.current <= 0) {
            idleActionRef.current = null;
            idleElapsedSecRef.current = 0;
            nextMicroActionAtSecRef.current = 4.5 + Math.random() * 2.5;
            chewMidHeartSentRef.current = false;
            dirty = true;
          }
        } else if (!prefsRef.current.paused && !activeTaskRef.current && queueRef.current.length > 0) {
          clearIdleAction(true);
          backflipActiveRef.current = false;
          if (yRef.current !== 0 || vyRef.current !== 0) {
            yRef.current = 0;
            vyRef.current = 0;
            moved = true;
          }
          syncLadderTopY();
          vxRef.current = 0;
          boostClicksThisTripRef.current = 0;
          activeTaskRef.current = queueRef.current.shift() ?? null;
          stateRef.current = 'WALK_TO_INBOX';
          facingRef.current = -1;
          dirty = true;
        } else {
          idleElapsedSecRef.current += dt;
          if (idleActionRef.current === null) {
            if (idleElapsedSecRef.current >= 14.0) {
              idleActionRef.current = 'sleep';
              sleepBubbleCooldownMsRef.current = 0;
              dirty = true;
            } else if (idleElapsedSecRef.current >= nextMicroActionAtSecRef.current) {
              const picked = selectIdleAction(
                idleElapsedSecRef.current,
                Math.random(),
                lastMicroActionRef.current
              );
              if (picked && picked !== 'sleep') {
                idleActionRef.current = picked;
                lastMicroActionRef.current = picked;
                const palette = PET_THEMES[prefsRef.current.theme];
                const { vx, vy } = toViewportPoint(xRef.current, yRef.current);
                if (picked === 'yawn') {
                  idleActionTimerRef.current = 1.8;
                  vfxRef.current.onFloatText(
                    vx,
                    vy - 34,
                    langRef.current === 'zh' ? '哈欠~' : '*yawn*',
                    palette.stroke
                  );
                } else if (picked === 'jelly') {
                  idleActionTimerRef.current = 1.4;
                  triggerAnim('bounce');
                  vfxRef.current.onFloatText(
                    vx,
                    vy - 34,
                    langRef.current === 'zh' ? 'Q弹~' : 'Boing~',
                    palette.stroke
                  );
                } else if (picked === 'peek') {
                  idleActionTimerRef.current = 2.4;
                  const midX = (leftDockX + rightDockX) * 0.5;
                  peekTargetXRef.current = xRef.current <= midX ? leftDockX : rightDockX;
                  facingRef.current = peekTargetXRef.current === leftDockX ? 1 : -1;
                } else if (picked === 'roll') {
                  idleActionTimerRef.current = 1.6;
                  rollDirRef.current = xRef.current > (leftDockX + rightDockX) * 0.5 ? -1 : 1;
                  facingRef.current = rollDirRef.current;
                }
                dirty = true;
              }
            }
          } else if (idleActionRef.current === 'sleep') {
            sleepBubbleCooldownMsRef.current -= dt * 1000;
            if (sleepBubbleCooldownMsRef.current <= 0) {
              sleepBubbleCooldownMsRef.current = 1800;
              const palette = PET_THEMES[prefsRef.current.theme];
              const { vx, vy } = toViewportPoint(xRef.current, yRef.current);
              vfxRef.current.onFloatText(
                vx + facingRef.current * 10,
                vy - 32,
                'zZ',
                palette.stroke
              );
            }
            if (!prefsRef.current.paused && idleElapsedSecRef.current >= 34.0) {
              idleActionRef.current = null;
              idleElapsedSecRef.current = 0;
              nextMicroActionAtSecRef.current = 4.5 + Math.random() * 2.5;
              stateTimerRef.current = 0.1;
              dirty = true;
            }
          } else {
            idleActionTimerRef.current -= dt;
            if (idleActionRef.current === 'peek') {
              const target = clampPetX(peekTargetXRef.current, w);
              const dx = target - xRef.current;
              const stepPx = 58 * dt;
              if (Math.abs(dx) > 0.5) {
                xRef.current =
                  Math.abs(dx) <= stepPx
                    ? target
                    : clampPetX(xRef.current + Math.sign(dx) * stepPx, w);
                moved = true;
              }
            } else if (idleActionRef.current === 'roll') {
              const minRollX = leftDockX + 6;
              const maxRollX = rightDockX - 6;
              let nextX = xRef.current + rollDirRef.current * 72 * dt;
              if (nextX >= maxRollX) {
                nextX = maxRollX;
                rollDirRef.current = -1;
                facingRef.current = -1;
                dirty = true;
              } else if (nextX <= minRollX) {
                nextX = minRollX;
                rollDirRef.current = 1;
                facingRef.current = 1;
                dirty = true;
              }
              xRef.current = clampPetX(nextX, w);
              moved = true;
            }
            if (idleActionTimerRef.current <= 0) {
              idleActionRef.current = null;
              nextMicroActionAtSecRef.current = idleElapsedSecRef.current + 3.5 + Math.random() * 2.5;
              dirty = true;
            }
          }

          if (!prefsRef.current.paused && idleActionRef.current === null) {
            stateTimerRef.current -= dt;
            if (stateTimerRef.current <= 0) {
              const span = Math.max(60, rightDockX - leftDockX - 40);
              patrolTargetRef.current = clampPetX(
                leftDockX + 20 + Math.random() * span,
                w
              );
              facingRef.current = patrolTargetRef.current >= xRef.current ? 1 : -1;
              idleElapsedSecRef.current = 0;
              nextMicroActionAtSecRef.current = 4.5 + Math.random() * 2.5;
              stateRef.current = 'PATROL';
              dirty = true;
            }
          }
        }
      } else if (curState === 'PATROL') {
        if (prefsRef.current.paused) {
          stateRef.current = 'IDLE';
          stateTimerRef.current = 18 + Math.random() * 10;
          idleElapsedSecRef.current = 0;
          nextMicroActionAtSecRef.current = 4.5 + Math.random() * 2.5;
          idleActionRef.current = null;
          dirty = true;
        } else if (!activeTaskRef.current && queueRef.current.length > 0) {
          syncLadderTopY();
          vxRef.current = 0;
          boostClicksThisTripRef.current = 0;
          activeTaskRef.current = queueRef.current.shift() ?? null;
          stateRef.current = 'WALK_TO_INBOX';
          facingRef.current = -1;
          dirty = true;
        } else {
          const dx = patrolTargetRef.current - xRef.current;
          const stepPx = 40 * dt;
          if (Math.abs(dx) <= stepPx) {
            xRef.current = patrolTargetRef.current;
            moved = true;
            stateRef.current = 'IDLE';
            stateTimerRef.current = 18 + Math.random() * 10;
            idleElapsedSecRef.current = 0;
            nextMicroActionAtSecRef.current = 4.5 + Math.random() * 2.5;
            idleActionRef.current = null;
            dirty = true;
          } else {
            const dir: 1 | -1 = dx >= 0 ? 1 : -1;
            if (facingRef.current !== dir) {
              facingRef.current = dir;
              dirty = true;
            }
            xRef.current = clampPetX(xRef.current + dir * stepPx, w);
            moved = true;
          }
        }
      } else if (curState === 'WALK_TO_INBOX') {
        const speed = boostRemainingMsRef.current > 0 ? 145 : 85;
        const stepPx = speed * dt;
        if (facingRef.current !== -1) {
          facingRef.current = -1;
          dirty = true;
        }
        moved = true;
        if (xRef.current - stepPx <= leftDockX) {
          xRef.current = leftDockX;
          stateRef.current = 'PICK_UP';
          stateTimerRef.current = 0.28;
          triggerAnim('pickup');
          dirty = true;
        } else {
          xRef.current -= stepPx;
        }
      } else if (curState === 'PICK_UP') {
        stateTimerRef.current -= dt;
        if (stateTimerRef.current <= 0) {
          facingRef.current = 1;
          stateRef.current = 'CLIMB_UP';
          dirty = true;
        }
      } else if (curState === 'CLIMB_UP') {
        const boosted = boostRemainingMsRef.current > 0;
        const speed = boosted
          ? Math.min(300, 210 + Math.max(0, boostClicksThisTripRef.current - 1) * 20)
          : 115;
        const stepPx = speed * dt;
        xRef.current = leftDockX;
        if (facingRef.current !== 1) {
          facingRef.current = 1;
          dirty = true;
        }
        moved = true;
        if (boosted) {
          dustCooldownMsRef.current -= dt * 1000;
          if (dustCooldownMsRef.current <= 0) {
            dustCooldownMsRef.current = 120;
            const { vx, vy } = toViewportPoint(xRef.current, yRef.current);
            vfxRef.current.onPuffDust(vx, vy + 18, 0, 3);
          }
        }
        if (yRef.current + stepPx >= ladderTopY) {
          yRef.current = ladderTopY;
          stateRef.current = 'DROP_OFF';
          stateTimerRef.current = 0.3;
          archivePopRef.current += 1;
          deliveredRef.current += 1;
          triggerAnim('drop');
          const palette = PET_THEMES[prefsRef.current.theme];
          const { vx, vy } = toViewportPoint(leftDockX, ladderTopY);
          playDropOffSound(prefsRef.current.muted);
          vfxRef.current.onBurstSpark(vx, vy - 14, palette.sparkColors);
          vfxRef.current.onFloatText(vx + 16, vy - 30, '+1', palette.stroke);
          dirty = true;
        } else {
          yRef.current += stepPx;
        }
      } else if (curState === 'DROP_OFF') {
        stateTimerRef.current -= dt;
        if (stateTimerRef.current <= 0) {
          const restSec = computeRestDurationSec(boostClicksThisTripRef.current);
          if (restSec > 0) {
            stateRef.current = 'RESTING';
            stateTimerRef.current = restSec;
            boostRemainingMsRef.current = 0;
            restBreathCooldownMsRef.current = 700;
            const palette = PET_THEMES[prefsRef.current.theme];
            const { vx, vy } = toViewportPoint(leftDockX, ladderTopY);
            vfxRef.current.onFloatText(
              vx + 10,
              vy - 34,
              boostClicksThisTripRef.current >= 2
                ? langRef.current === 'zh'
                  ? '累趴啦...呼哧'
                  : 'So tired...'
                : langRef.current === 'zh'
                  ? '呼哧~歇会儿'
                  : 'Phew~',
              palette.stroke
            );
          } else {
            plannedJumpStyleRef.current = null;
            stateRef.current = 'CLIMB_DOWN';
            climbDownSpeedRef.current = boostRemainingMsRef.current > 0 ? 280 : 155;
          }
          dirty = true;
        }
      } else if (curState === 'RESTING') {
        xRef.current = leftDockX;
        yRef.current = ladderTopY;
        stateTimerRef.current -= dt;
        restBreathCooldownMsRef.current -= dt * 1000;
        if (restBreathCooldownMsRef.current <= 0 && stateTimerRef.current > 0.35) {
          restBreathCooldownMsRef.current = 750;
          const palette = PET_THEMES[prefsRef.current.theme];
          const { vx, vy } = toViewportPoint(leftDockX, ladderTopY);
          vfxRef.current.onFloatText(
            vx + 6,
            vy - 26,
            langRef.current === 'zh' ? '呼~' : 'phew',
            palette.stroke
          );
        }
        if (stateTimerRef.current <= 0) {
          boostClicksThisTripRef.current = 0;
          plannedJumpStyleRef.current = null;
          stateRef.current = 'CLIMB_DOWN';
          climbDownSpeedRef.current = 155;
          dirty = true;
        }
      } else if (curState === 'CLIMB_DOWN') {
        const hasMoreTrips = Boolean(
          (activeTaskRef.current && activeTaskRef.current.remainingTrips > 1) ||
            queueRef.current.length > 0
        );
        const boosted = boostRemainingMsRef.current > 0;
        const accel = boosted ? 220 : 65;
        const maxSpd = boosted ? 420 : 215;
        climbDownSpeedRef.current = Math.min(maxSpd, climbDownSpeedRef.current + accel * dt);
        const stepPx = climbDownSpeedRef.current * dt;
        xRef.current = leftDockX;
        yRef.current -= stepPx;
        moved = true;

        if (!hasMoreTrips) {
          if (!plannedJumpStyleRef.current) {
            plannedJumpStyleRef.current =
              activeTaskRef.current?.jumpStyle ??
              pickJumpStyle(climbDownSpeedRef.current, Math.random(), lastJumpStyleRef.current);
            jumpDistScaleRef.current = 0.85 + Math.random() * 0.4;
          }
          const style = plannedJumpStyleRef.current;
          const jump = computeJumpOffParams(
            climbDownSpeedRef.current,
            ladderTopY,
            style,
            jumpDistScaleRef.current
          );
          if (yRef.current <= jump.jumpTriggerY) {
            yRef.current = Math.max(4, yRef.current);
            activeTaskRef.current = null;
            plannedJumpStyleRef.current = null;
            activeJumpStyleRef.current = style;
            lastJumpStyleRef.current = style;
            activeJumpPhaseRef.current = jump.initialPhase;
            jumpGravityRef.current = jump.gravity;
            jumpElapsedSecRef.current = 0;
            jumpFloatStartSecRef.current = 0;
            wallBounceCountRef.current = 0;
            superBouncedRef.current = false;
            jumpDriftBiasRef.current = (Math.random() - 0.3) * 32;
            stateRef.current = 'JUMP_OFF';
            vxRef.current = jump.vx;
            vyRef.current = jump.vy;
            facingRef.current = jump.vx >= 0 ? 1 : -1;
            const palette = PET_THEMES[prefsRef.current.theme];
            const { vx, vy } = toViewportPoint(xRef.current, yRef.current);
            vfxRef.current.onPuffDust(vx, vy + 14, -facingRef.current, boosted ? 6 : 4);
            playBounceSound(boosted, prefsRef.current.muted);
            if (style === 'drone_head') {
              vfxRef.current.onFloatText(
                vx + 16,
                vy - 34,
                langRef.current === 'zh' ? '嗡嗡~起飞!' : 'Bzz~ Drone!',
                palette.stroke
              );
            } else if (style === 'pinball_bounce') {
              vfxRef.current.onFloatText(
                vx + 16,
                vy - 32,
                langRef.current === 'zh' ? '弹球模式!' : 'Pinball!',
                palette.stroke
              );
            } else if (jump.vx >= 220) {
              vfxRef.current.onFloatText(
                vx + 12,
                vy - 28,
                langRef.current === 'zh' ? '咻!' : 'Whee!',
                palette.stroke
              );
            }
            dirty = true;
          }
        } else if (yRef.current <= 0) {
          yRef.current = 0;
          boostClicksThisTripRef.current = 0;
          plannedJumpStyleRef.current = null;
          const active = activeTaskRef.current;
          if (active && active.remainingTrips > 1) {
            active.remainingTrips -= 1;
            stateRef.current = 'PICK_UP';
            stateTimerRef.current = 0.28;
            triggerAnim('pickup');
          } else if (queueRef.current.length > 0) {
            activeTaskRef.current = queueRef.current.shift() ?? null;
            stateRef.current = 'PICK_UP';
            stateTimerRef.current = 0.28;
            triggerAnim('pickup');
          }
          dirty = true;
        }
      } else if (curState === 'JUMP_OFF') {
        const style = activeJumpStyleRef.current ?? 'leap_right';
        jumpElapsedSecRef.current += dt;
        moved = true;

        if (style === 'left_wall_super_bounce') {
          vyRef.current -= jumpGravityRef.current * dt;
          yRef.current += vyRef.current * dt;
          xRef.current += vxRef.current * dt;
          if (!superBouncedRef.current && xRef.current <= 8) {
            superBouncedRef.current = true;
            xRef.current = 10;
            wallBounceCountRef.current = 1;
            vxRef.current = Math.round(
              (310 + Math.min(140, climbDownSpeedRef.current * 0.35)) * jumpDistScaleRef.current
            );
            vyRef.current = 165 + Math.min(70, climbDownSpeedRef.current * 0.18);
            facingRef.current = 1;
            const palette = PET_THEMES[prefsRef.current.theme];
            const { vx, vy } = toViewportPoint(xRef.current, yRef.current);
            vfxRef.current.onBurstSpark(vx + 6, vy, palette.sparkColors);
            vfxRef.current.onLandingRing(vx + 4, vy + 8, palette.bodyTop);
            playBounceSound(true, prefsRef.current.muted);
            triggerAnim('bounce');
            vfxRef.current.onFloatText(
              vx + 22,
              vy - 30,
              langRef.current === 'zh' ? '超级反弹!' : 'Super Bounce!',
              palette.stroke
            );
            dirty = true;
          } else if (superBouncedRef.current) {
            if (xRef.current >= rightDockX) {
              xRef.current = rightDockX;
              vxRef.current = -Math.abs(vxRef.current) * 0.55;
              if (facingRef.current !== -1) {
                facingRef.current = -1;
                dirty = true;
              }
            } else if (xRef.current <= leftDockX) {
              xRef.current = leftDockX;
              vxRef.current = Math.abs(vxRef.current) * 0.55;
              if (facingRef.current !== 1) {
                facingRef.current = 1;
                dirty = true;
              }
            }
          }
        } else if (style === 'pinball_bounce') {
          vyRef.current -= jumpGravityRef.current * dt;
          yRef.current += vyRef.current * dt;
          xRef.current += vxRef.current * dt;
          const hitRight = xRef.current >= rightDockX;
          const hitLeft = xRef.current <= leftDockX;
          if (hitRight || hitLeft) {
            xRef.current = hitRight ? rightDockX : leftDockX;
            const palette = PET_THEMES[prefsRef.current.theme];
            const { vx, vy } = toViewportPoint(xRef.current, yRef.current);
            if (wallBounceCountRef.current < 3) {
              wallBounceCountRef.current += 1;
              const bounceDir: 1 | -1 = hitRight ? -1 : 1;
              vxRef.current = bounceDir * Math.max(280, Math.abs(vxRef.current) * 0.96);
              vyRef.current = Math.max(vyRef.current, 115 + (3 - wallBounceCountRef.current) * 35);
              facingRef.current = bounceDir;
              vfxRef.current.onBurstSpark(vx, vy, palette.sparkColors);
              vfxRef.current.onPuffDust(vx, vy + 10, bounceDir, 4);
              playBounceSound(true, prefsRef.current.muted);
              vfxRef.current.onFloatText(
                hitRight ? vx - 14 : vx + 14,
                vy - 26,
                langRef.current === 'zh' ? '咚!' : 'Boing!',
                palette.stroke
              );
              dirty = true;
            } else {
              const bounceDir: 1 | -1 = hitRight ? -1 : 1;
              vxRef.current = bounceDir * Math.abs(vxRef.current) * 0.5;
              if (facingRef.current !== bounceDir) {
                facingRef.current = bounceDir;
                dirty = true;
              }
            }
          }
        } else if (style === 'hover_drop') {
          if (activeJumpPhaseRef.current === 'arc') {
            vyRef.current -= jumpGravityRef.current * dt;
            yRef.current += vyRef.current * dt;
            xRef.current += vxRef.current * dt;
            if (
              jumpElapsedSecRef.current >= 0.42 ||
              (vyRef.current <= 0 && xRef.current > leftDockX + 65)
            ) {
              activeJumpPhaseRef.current = 'float';
              const palette = PET_THEMES[prefsRef.current.theme];
              const { vx, vy } = toViewportPoint(xRef.current, yRef.current);
              vfxRef.current.onFloatText(
                vx,
                vy - 30,
                langRef.current === 'zh' ? '飘落~' : 'Float~',
                palette.stroke
              );
              dirty = true;
            }
          } else {
            vxRef.current *= Math.max(0, 1 - 10 * dt);
            vyRef.current += (-82 - vyRef.current) * Math.min(1, 8 * dt);
            yRef.current += vyRef.current * dt;
            xRef.current += vxRef.current * dt;
          }
          if (xRef.current >= rightDockX) {
            xRef.current = rightDockX;
            vxRef.current = -Math.abs(vxRef.current) * 0.4;
          } else if (xRef.current <= leftDockX) {
            xRef.current = leftDockX;
            vxRef.current = Math.abs(vxRef.current) * 0.4;
          }
        } else if (style === 'leaf_sway') {
          if (activeJumpPhaseRef.current === 'arc') {
            vyRef.current -= jumpGravityRef.current * dt;
            yRef.current += vyRef.current * dt;
            xRef.current += vxRef.current * dt;
            if (jumpElapsedSecRef.current >= 0.28 || vyRef.current <= 15) {
              activeJumpPhaseRef.current = 'float';
              jumpFloatStartSecRef.current = jumpElapsedSecRef.current;
              dirty = true;
            }
          } else {
            const ft = jumpElapsedSecRef.current - jumpFloatStartSecRef.current;
            vxRef.current = Math.cos(ft * 5.0) * 125;
            vyRef.current = -78;
            yRef.current += vyRef.current * dt;
            xRef.current += vxRef.current * dt;
            if (Math.abs(vxRef.current) > 25) {
              const nextFacing: 1 | -1 = vxRef.current >= 0 ? 1 : -1;
              if (facingRef.current !== nextFacing) {
                facingRef.current = nextFacing;
                dirty = true;
              }
            }
          }
          xRef.current = clampPetX(xRef.current, w);
        } else if (style === 'drone_head') {
          vxRef.current *= Math.max(0, 1 - 0.55 * dt);
          vyRef.current = -82 + Math.sin(jumpElapsedSecRef.current * 6.5) * 18;
          yRef.current += vyRef.current * dt;
          xRef.current += vxRef.current * dt;
          if (xRef.current >= rightDockX) {
            xRef.current = rightDockX;
            vxRef.current = -Math.abs(vxRef.current) * 0.6;
            if (facingRef.current !== -1) {
              facingRef.current = -1;
              dirty = true;
            }
          } else if (xRef.current <= leftDockX) {
            xRef.current = leftDockX;
            vxRef.current = Math.abs(vxRef.current) * 0.6;
            if (facingRef.current !== 1) {
              facingRef.current = 1;
              dirty = true;
            }
          }
        } else if (style === 'parachute') {
          if (activeJumpPhaseRef.current === 'arc') {
            vyRef.current -= jumpGravityRef.current * dt;
            yRef.current += vyRef.current * dt;
            xRef.current += vxRef.current * dt;
            if (jumpElapsedSecRef.current >= 0.24 || vyRef.current <= 20) {
              activeJumpPhaseRef.current = 'float';
              jumpFloatStartSecRef.current = jumpElapsedSecRef.current;
              vyRef.current = Math.max(-40, vyRef.current * 0.2);
              const palette = PET_THEMES[prefsRef.current.theme];
              const { vx, vy } = toViewportPoint(xRef.current, yRef.current);
              vfxRef.current.onBurstSpark(vx, vy - 22, palette.sparkColors);
              playBounceSound(false, prefsRef.current.muted);
              vfxRef.current.onFloatText(
                vx,
                vy - 42,
                langRef.current === 'zh' ? '降落伞!' : 'Chute!',
                palette.stroke
              );
              dirty = true;
            }
          } else {
            const ft = jumpElapsedSecRef.current - jumpFloatStartSecRef.current;
            vxRef.current = Math.sin(ft * 3.0) * 72 + jumpDriftBiasRef.current;
            vyRef.current = -72;
            yRef.current += vyRef.current * dt;
            xRef.current += vxRef.current * dt;
            if (Math.abs(vxRef.current) > 25) {
              const nextFacing: 1 | -1 = vxRef.current >= 0 ? 1 : -1;
              if (facingRef.current !== nextFacing) {
                facingRef.current = nextFacing;
                dirty = true;
              }
            }
          }
          xRef.current = clampPetX(xRef.current, w);
        } else {
          vyRef.current -= jumpGravityRef.current * dt;
          yRef.current += vyRef.current * dt;
          xRef.current += vxRef.current * dt;
          if (xRef.current >= rightDockX) {
            xRef.current = rightDockX;
            vxRef.current = -Math.abs(vxRef.current) * 0.5;
            if (facingRef.current !== -1) {
              facingRef.current = -1;
              dirty = true;
            }
          } else if (xRef.current <= leftDockX) {
            xRef.current = leftDockX;
            vxRef.current = Math.abs(vxRef.current) * 0.5;
            if (facingRef.current !== 1) {
              facingRef.current = 1;
              dirty = true;
            }
          }
        }

        if (yRef.current <= 0) {
          yRef.current = 0;
          vyRef.current = 0;
          const isFloatingStyle =
            style === 'hover_drop' ||
            style === 'leaf_sway' ||
            style === 'drone_head' ||
            style === 'parachute';
          activeJumpStyleRef.current = null;
          activeJumpPhaseRef.current = null;
          const palette = PET_THEMES[prefsRef.current.theme];
          const { vx, vy } = toViewportPoint(xRef.current, 0);
          vfxRef.current.onLandingRing(vx, vy + 18, palette.bodyTop);
          playLandSound(prefsRef.current.muted);
          triggerAnim('land');
          const sign: 1 | -1 =
            Math.abs(vxRef.current) > 15 ? (vxRef.current >= 0 ? 1 : -1) : facingRef.current;
          const groundSpeed = isFloatingStyle
            ? Math.max(76, Math.min(120, Math.abs(vxRef.current) * 0.8 + 76))
            : Math.max(120, Math.min(340, Math.abs(vxRef.current) * 0.88));
          vxRef.current = sign * groundSpeed;
          facingRef.current = sign;
          stateRef.current = 'DASH_COAST';
          dustCooldownMsRef.current = 0;
          dirty = true;
        }
      } else if (curState === 'DASH_COAST') {
        xRef.current += vxRef.current * dt;
        moved = true;
        if (xRef.current >= rightDockX) {
          xRef.current = rightDockX;
          vxRef.current = -Math.abs(vxRef.current) * 0.65;
          if (facingRef.current !== -1) {
            facingRef.current = -1;
            dirty = true;
          }
        } else if (xRef.current <= leftDockX) {
          xRef.current = leftDockX;
          vxRef.current = Math.abs(vxRef.current) * 0.65;
          if (facingRef.current !== 1) {
            facingRef.current = 1;
            dirty = true;
          }
        }
        if (Math.abs(vxRef.current) > 85) {
          dustCooldownMsRef.current -= dt * 1000;
          if (dustCooldownMsRef.current <= 0) {
            dustCooldownMsRef.current = 110;
            const { vx, vy } = toViewportPoint(xRef.current, 0);
            vfxRef.current.onPuffDust(vx, vy + 18, facingRef.current, 3);
          }
        }
        const nextAbs = Math.max(0, Math.abs(vxRef.current) - 185 * dt);
        vxRef.current = (vxRef.current >= 0 ? 1 : -1) * nextAbs;
        if (nextAbs <= 44) {
          const dir: 1 | -1 = vxRef.current >= 0 ? 1 : -1;
          const delta = 48 + Math.random() * 42;
          let target = xRef.current + dir * delta;
          if (target > rightDockX - 8 || target < leftDockX + 8) {
            target = xRef.current - dir * delta;
          }
          patrolTargetRef.current = clampPetX(target, w);
          facingRef.current = patrolTargetRef.current >= xRef.current ? 1 : -1;
          vxRef.current = 0;
          boostRemainingMsRef.current = 0;
          stateRef.current = 'PATROL';
          dirty = true;
        }
      }

      // Pure DOM bottom-area eye tracking (zero React re-renders)
      const eyeSuppressed =
        curState === 'STARTLED' ||
        curState === 'CRYING' ||
        curState === 'RESTING' ||
        curState === 'DRAGGED' ||
        curState === 'FALLING' ||
        curState === 'JUMP_OFF' ||
        curState === 'DASH_COAST' ||
        boostRemainingMsRef.current > 0 ||
        (curState === 'IDLE' && idleActionRef.current !== null);

      let targetEyeX = 0;
      let targetEyeY = 0;
      if (!eyeSuppressed && pointerPosRef.current.active) {
        const { vx, vy } = toViewportPoint(xRef.current, yRef.current);
        const offset = computeEyeTargetOffset(
          pointerPosRef.current.x,
          pointerPosRef.current.y,
          vx,
          vy,
          window.innerHeight,
          2.2,
          240
        );
        targetEyeX = offset.x;
        targetEyeY = offset.y;
      }
      const eyeAlpha = Math.min(1, dt * 14);
      const curEye = eyeCurrentRef.current;
      curEye.x += (targetEyeX - curEye.x) * eyeAlpha;
      curEye.y += (targetEyeY - curEye.y) * eyeAlpha;
      if (Math.abs(curEye.x) < 0.01 && targetEyeX === 0) curEye.x = 0;
      if (Math.abs(curEye.y) < 0.01 && targetEyeY === 0) curEye.y = 0;

      const pupilEl = pupilElRef.current;
      if (pupilEl) {
        const local = toLocalEyeOffset(curEye.x, curEye.y, facingRef.current);
        const lx = Math.max(-2.4, Math.min(2.4, local.x));
        const ly = Math.max(-1.8, Math.min(1.8, local.y));
        if (
          Math.abs(lx - curEye.lastWrittenLocalX) > 0.015 ||
          Math.abs(ly - curEye.lastWrittenY) > 0.015 ||
          (lx === 0 && ly === 0 && (curEye.lastWrittenLocalX !== 0 || curEye.lastWrittenY !== 0))
        ) {
          curEye.lastWrittenLocalX = lx;
          curEye.lastWrittenY = ly;
          pupilEl.style.transform = `translate3d(${lx.toFixed(2)}px, ${ly.toFixed(2)}px, 0)`;
        }
      }

      if (moved) {
        syncPositionDom();
      }
      if (dirty) {
        emitSnap('keep');
      }

      rafId = window.requestAnimationFrame(step);
    };

    const startLoop = () => {
      if (rafId !== null || document.visibilityState === 'hidden' || !prefsRef.current.enabled) {
        return;
      }
      lastTs = performance.now();
      rafId = window.requestAnimationFrame(step);
    };

    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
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
      document.removeEventListener('visibilitychange', onVisibility);
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, [clearIdleAction, prefs.enabled, emitSnap, syncLadderTopY, syncPositionDom, toViewportPoint, triggerAnim]);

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
