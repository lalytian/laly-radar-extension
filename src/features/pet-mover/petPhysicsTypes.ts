import type { MutableRefObject } from 'react';
import type { Lang } from '../../types/radar';
import type {
  DropAction,
  FallStage,
  JumpPhase,
  JumpStyle,
  PetAnimKind,
  PetIdleAction,
  PetPrefs,
  PetState,
  PetTaskPayload,
} from './types';
import type { SparkShape } from './usePetVfxCanvas';
import type { PetVisualSnapshot, QueuedTask } from './petPhysicsMath';

export interface PetVfxCallbacks {
  onBurstSpark: (x: number, y: number, colors?: string[], shapes?: SparkShape[]) => void;
  onPuffDust: (x: number, y: number, dir: number, count?: number) => void;
  onLandingRing: (x: number, y: number, color?: string) => void;
  onFloatText: (x: number, y: number, text: string, color?: string) => void;
  onShedTears: (x: number, y: number) => void;
}

export interface PetPhysicsRuntime {
  stateRef: MutableRefObject<PetState>;
  prevStateBeforeInterruptRef: MutableRefObject<PetState>;
  idleActionRef: MutableRefObject<PetIdleAction | null>;
  idleElapsedSecRef: MutableRefObject<number>;
  idleActionTimerRef: MutableRefObject<number>;
  nextMicroActionAtSecRef: MutableRefObject<number>;
  lastMicroActionRef: MutableRefObject<PetIdleAction | null>;
  sleepBubbleCooldownMsRef: MutableRefObject<number>;
  rollDirRef: MutableRefObject<1 | -1>;
  peekTargetXRef: MutableRefObject<number>;
  chewMidHeartSentRef: MutableRefObject<boolean>;

  lastGroundClickTsRef: MutableRefObject<number>;
  comboCountRef: MutableRefObject<number>;
  clickHaulOriginTsRef: MutableRefObject<number>;
  lastBackflipTsRef: MutableRefObject<number>;
  backflipActiveRef: MutableRefObject<boolean>;

  hitboxElRef: MutableRefObject<HTMLDivElement | null>;
  pupilElRef: MutableRefObject<SVGGElement | null>;
  pointerPosRef: MutableRefObject<{ x: number; y: number; active: boolean }>;
  eyeCurrentRef: MutableRefObject<{
    x: number;
    y: number;
    lastWrittenLocalX: number;
    lastWrittenY: number;
  }>;

  xRef: MutableRefObject<number>;
  yRef: MutableRefObject<number>;
  vxRef: MutableRefObject<number>;
  vyRef: MutableRefObject<number>;
  ladderTopYRef: MutableRefObject<number>;
  dropPeakYRef: MutableRefObject<number>;
  bounceCountRef: MutableRefObject<number>;
  tearCooldownMsRef: MutableRefObject<number>;
  facingRef: MutableRefObject<1 | -1>;
  patrolTargetRef: MutableRefObject<number>;
  stateTimerRef: MutableRefObject<number>;
  boostRemainingMsRef: MutableRefObject<number>;
  boostClicksThisTripRef: MutableRefObject<number>;
  climbDownSpeedRef: MutableRefObject<number>;
  restBreathCooldownMsRef: MutableRefObject<number>;
  dustCooldownMsRef: MutableRefObject<number>;
  plannedJumpStyleRef: MutableRefObject<JumpStyle | null>;
  lastJumpStyleRef: MutableRefObject<JumpStyle | null>;
  activeJumpStyleRef: MutableRefObject<JumpStyle | null>;
  activeJumpPhaseRef: MutableRefObject<JumpPhase | null>;
  jumpGravityRef: MutableRefObject<number>;
  jumpElapsedSecRef: MutableRefObject<number>;
  jumpFloatStartSecRef: MutableRefObject<number>;
  wallBounceCountRef: MutableRefObject<number>;
  superBouncedRef: MutableRefObject<boolean>;
  jumpDriftBiasRef: MutableRefObject<number>;
  jumpDistScaleRef: MutableRefObject<number>;
  activeDropActionRef: MutableRefObject<DropAction | null>;
  activeDropPhaseRef: MutableRefObject<'arc' | 'float' | null>;
  lastDropActionRef: MutableRefObject<DropAction | null>;
  fallStageRef: MutableRefObject<FallStage | null>;
  fallPlanRef: MutableRefObject<{ dizzySec: number; tearySec: number; bawlingSec: number }>;
  dropElapsedSecRef: MutableRefObject<number>;
  dropFloatStartSecRef: MutableRefObject<number>;
  dropWallHitRef: MutableRefObject<boolean>;
  dragVelXRef: MutableRefObject<number>;
  dragVelYRef: MutableRefObject<number>;
  lastDragTsRef: MutableRefObject<number>;
  queueRef: MutableRefObject<QueuedTask[]>;
  activeTaskRef: MutableRefObject<QueuedTask | null>;
  deliveredRef: MutableRefObject<number>;
  archivePopRef: MutableRefObject<number>;
  animSeqRef: MutableRefObject<number>;
  animKindRef: MutableRefObject<PetAnimKind>;
  demoCycleIdxRef: MutableRefObject<number>;
  wakeLoopRef: MutableRefObject<(() => void) | null>;

  prefsRef: MutableRefObject<PetPrefs>;
  langRef: MutableRefObject<Lang>;
  vfxRef: MutableRefObject<PetVfxCallbacks>;

  syncPositionDom: () => void;
  toViewportPoint: (petX: number, petY: number) => { vx: number; vy: number };
  emitSnap: (noticeOverride?: PetVisualSnapshot['activeNotice'] | 'keep') => void;
  syncLadderTopY: () => boolean;
  triggerAnim: (kind: PetAnimKind) => void;
  clearIdleAction: (resetElapsed?: boolean) => boolean;
  enqueueTask: (payload?: PetTaskPayload) => void;
  triggerBackflip: (combo: number) => void;
  beginAirRelease: (forcedAction?: DropAction) => void;
}
