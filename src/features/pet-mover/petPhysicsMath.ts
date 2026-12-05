import type { Lang } from '../../types/radar';
import {
  CRASH_DROP_ACTIONS,
  DROP_ACTIONS,
  JUMP_STYLES,
  type DropAction,
  type FallStage,
  type JumpPhase,
  type JumpStyle,
  type PetAccessoryId,
  type PetAnimKind,
  type PetFileType,
  type PetIdleAction,
  type PetPrefs,
  type PetState,
  type PetStuntKind,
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
export const MAX_PET_TASK_QUEUE = 2;

export function shouldEnqueueNotifyHaul(
  hasActiveTask: boolean,
  queueLength: number,
  triggerHaul?: boolean
): boolean {
  return triggerHaul !== false && !hasActiveTask && queueLength <= 0;
}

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

export function measureFeedTopPx(): number {
  if (typeof document === 'undefined') return 180;
  const el = document.querySelector('[data-pet-feed-area="true"]');
  if (!el) return 180;
  const rect = el.getBoundingClientRect();
  return Number.isFinite(rect.top) && rect.top >= 0 ? Math.round(rect.top) : 180;
}

export const HAULING_STATES: ReadonlySet<PetState> = new Set([
  'WALK_TO_INBOX',
  'PICK_UP',
  'CLIMB_UP',
  'DROP_OFF',
  'RESTING',
  'CLIMB_DOWN',
]);

export function computeIsHauling(state: PetState, prev: PetState): boolean {
  if (HAULING_STATES.has(state)) return true;
  return state === 'STARTLED' && HAULING_STATES.has(prev);
}

export const FILE_TYPE_CYCLE: PetFileType[] = ['md', 'html', 'img', 'json', 'msg'];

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
  activeNotice: {
    id: string;
    title: string;
    body?: string;
    x: number;
    y: number;
    targetTab?: string;
    notifIds?: string[];
  } | null;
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

export interface QueuedTask {
  id: string;
  label: string;
  fileType: PetFileType;
  remainingTrips: number;
  jumpStyle?: JumpStyle;
}
