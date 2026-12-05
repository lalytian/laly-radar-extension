import { playCrySound, playLandSound } from './petSound';
import { PET_THEMES, type PetState } from './types';
import {
  BACKFLIP_GRAVITY,
  HAULING_STATES,
  clampPetX,
  computeEyeTargetOffset,
  resolveInterruptedTaskResumeState,
  selectIdleAction,
  shouldClearDropVisualsOnStartledExit,
  toLocalEyeOffset,
} from './petPhysicsMath';
import type { PetPhysicsRuntime } from './petPhysicsTypes';

export function stepCryingAndStartled(
  rt: PetPhysicsRuntime,
  curState: 'CRYING' | 'STARTLED',
  dt: number,
  leftDockX: number
): { moved: boolean; dirty: boolean } {
  let moved = false;
  let dirty = false;

  if (curState === 'CRYING') {
    rt.stateTimerRef.current -= dt;
    if (rt.fallStageRef.current === 'bawling') {
      rt.tearCooldownMsRef.current -= dt * 1000;
      if (rt.tearCooldownMsRef.current <= 0) {
        rt.tearCooldownMsRef.current = 260;
        const { vx, vy } = rt.toViewportPoint(rt.xRef.current, rt.yRef.current);
        rt.vfxRef.current.onShedTears(vx, vy + 2);
      }
    }
    if (rt.stateTimerRef.current <= 0) {
      const { vx, vy } = rt.toViewportPoint(rt.xRef.current, rt.yRef.current);
      if (rt.fallStageRef.current === 'dizzy' && rt.fallPlanRef.current.tearySec > 0) {
        rt.fallStageRef.current = 'teary';
        rt.stateTimerRef.current = rt.fallPlanRef.current.tearySec;
        rt.vfxRef.current.onFloatText(
          vx,
          vy - 36,
          rt.langRef.current === 'zh' ? '委屈...' : 'Sniffle...',
          '#3b82f6'
        );
        dirty = true;
      } else if (rt.fallStageRef.current === 'teary' && rt.fallPlanRef.current.bawlingSec > 0) {
        rt.fallStageRef.current = 'bawling';
        rt.stateTimerRef.current = rt.fallPlanRef.current.bawlingSec;
        rt.tearCooldownMsRef.current = 260;
        rt.vfxRef.current.onShedTears(vx, vy + 2);
        rt.vfxRef.current.onFloatText(
          vx,
          vy - 36,
          rt.langRef.current === 'zh' ? '呜呜呜...' : 'Waaah!',
          '#2563eb'
        );
        playCrySound(rt.prefsRef.current.muted);
        dirty = true;
      } else {
        rt.activeDropActionRef.current = null;
        rt.activeDropPhaseRef.current = null;
        rt.fallStageRef.current = null;
        const nextState = resolveInterruptedTaskResumeState(Boolean(rt.activeTaskRef.current));
        rt.stateRef.current = nextState;
        if (nextState === 'WALK_TO_INBOX') {
          rt.facingRef.current = -1;
        }
        rt.prevStateBeforeInterruptRef.current = 'IDLE';
        rt.stateTimerRef.current = 18 + Math.random() * 10;
        rt.idleElapsedSecRef.current = 0;
        rt.nextMicroActionAtSecRef.current = 4.5 + Math.random() * 2.5;
        rt.idleActionRef.current = null;
        dirty = true;
      }
    }
    return { moved, dirty };
  }

  // STARTLED
  rt.stateTimerRef.current -= dt;
  if (rt.stateTimerRef.current <= 0) {
    const resume = rt.prevStateBeforeInterruptRef.current;
    const canResumeLadder =
      Boolean(rt.activeTaskRef.current) &&
      (resume === 'CLIMB_UP' ||
        resume === 'DROP_OFF' ||
        resume === 'RESTING' ||
        resume === 'CLIMB_DOWN') &&
      Math.abs(rt.xRef.current - leftDockX) <= 2;
    if (rt.yRef.current > 2 && !canResumeLadder) {
      rt.stateTimerRef.current = 18 + Math.random() * 10;
      rt.idleElapsedSecRef.current = 0;
      rt.nextMicroActionAtSecRef.current = 4.5 + Math.random() * 2.5;
      rt.idleActionRef.current = null;
      rt.beginAirRelease();
      dirty = true;
    } else if (rt.activeTaskRef.current) {
      if (shouldClearDropVisualsOnStartledExit(rt.yRef.current, canResumeLadder)) {
        rt.activeDropActionRef.current = null;
        rt.activeDropPhaseRef.current = null;
        rt.fallStageRef.current = null;
      }
      const nextHaulState = HAULING_STATES.has(resume) ? resume : 'WALK_TO_INBOX';
      rt.stateRef.current = nextHaulState;
      if (nextHaulState === 'WALK_TO_INBOX') {
        rt.facingRef.current = -1;
      }
      rt.stateTimerRef.current =
        nextHaulState === 'PICK_UP' || nextHaulState === 'DROP_OFF'
          ? 0.25
          : nextHaulState === 'RESTING'
            ? 0.5
            : 18 + Math.random() * 10;
      rt.idleElapsedSecRef.current = 0;
      rt.nextMicroActionAtSecRef.current = 4.5 + Math.random() * 2.5;
      rt.idleActionRef.current = null;
      dirty = true;
    } else {
      if (shouldClearDropVisualsOnStartledExit(rt.yRef.current, canResumeLadder)) {
        rt.activeDropActionRef.current = null;
        rt.activeDropPhaseRef.current = null;
        rt.fallStageRef.current = null;
      }
      rt.yRef.current = 0;
      rt.vyRef.current = 0;
      moved = true;
      rt.stateRef.current = 'IDLE';
      rt.stateTimerRef.current = 18 + Math.random() * 10;
      rt.idleElapsedSecRef.current = 0;
      rt.nextMicroActionAtSecRef.current = 4.5 + Math.random() * 2.5;
      rt.idleActionRef.current = null;
      dirty = true;
    }
  }
  return { moved, dirty };
}

export function stepIdleAndPatrol(
  rt: PetPhysicsRuntime,
  curState: 'IDLE' | 'PATROL',
  dt: number,
  w: number,
  leftDockX: number,
  rightDockX: number
): { moved: boolean; dirty: boolean } {
  let moved = false;
  let dirty = false;

  if (curState === 'IDLE') {
    if (rt.backflipActiveRef.current) {
      rt.vyRef.current -= BACKFLIP_GRAVITY * dt;
      rt.yRef.current += rt.vyRef.current * dt;
      moved = true;
      if (rt.yRef.current <= 0) {
        rt.yRef.current = 0;
        rt.vyRef.current = 0;
        rt.backflipActiveRef.current = false;
        const palette = PET_THEMES[rt.prefsRef.current.theme];
        const { vx, vy } = rt.toViewportPoint(rt.xRef.current, 0);
        rt.vfxRef.current.onLandingRing(vx, vy + 18, palette.bodyTop);
        playLandSound(rt.prefsRef.current.muted);
        rt.triggerAnim('land');
        dirty = true;
      }
    } else if (rt.idleActionRef.current === 'chew') {
      rt.idleActionTimerRef.current -= dt;
      if (rt.idleActionTimerRef.current <= 1.1 && !rt.chewMidHeartSentRef.current) {
        rt.chewMidHeartSentRef.current = true;
        const { vx, vy } = rt.toViewportPoint(rt.xRef.current, rt.yRef.current);
        rt.vfxRef.current.onBurstSpark(vx, vy - 18, ['#fb7185', '#f472b6', '#fda4af'], ['heart']);
      }
      if (rt.idleActionTimerRef.current <= 0) {
        rt.idleActionRef.current = null;
        rt.idleElapsedSecRef.current = 0;
        rt.nextMicroActionAtSecRef.current = 4.5 + Math.random() * 2.5;
        rt.chewMidHeartSentRef.current = false;
        dirty = true;
      }
    } else if (!rt.prefsRef.current.paused && !rt.activeTaskRef.current && rt.queueRef.current.length > 0) {
      rt.clearIdleAction(true);
      rt.backflipActiveRef.current = false;
      if (rt.yRef.current !== 0 || rt.vyRef.current !== 0) {
        rt.yRef.current = 0;
        rt.vyRef.current = 0;
        moved = true;
      }
      rt.syncLadderTopY();
      rt.vxRef.current = 0;
      rt.boostClicksThisTripRef.current = 0;
      rt.activeTaskRef.current = rt.queueRef.current.shift() ?? null;
      rt.stateRef.current = 'WALK_TO_INBOX';
      rt.facingRef.current = -1;
      dirty = true;
    } else {
      rt.idleElapsedSecRef.current += dt;
      if (rt.idleActionRef.current === null) {
        if (rt.idleElapsedSecRef.current >= 14.0) {
          rt.idleActionRef.current = 'sleep';
          rt.sleepBubbleCooldownMsRef.current = 0;
          dirty = true;
        } else if (rt.idleElapsedSecRef.current >= rt.nextMicroActionAtSecRef.current) {
          const picked = selectIdleAction(
            rt.idleElapsedSecRef.current,
            Math.random(),
            rt.lastMicroActionRef.current
          );
          if (picked && picked !== 'sleep') {
            rt.idleActionRef.current = picked;
            rt.lastMicroActionRef.current = picked;
            const palette = PET_THEMES[rt.prefsRef.current.theme];
            const { vx, vy } = rt.toViewportPoint(rt.xRef.current, rt.yRef.current);
            if (picked === 'yawn') {
              rt.idleActionTimerRef.current = 1.8;
              rt.vfxRef.current.onFloatText(
                vx,
                vy - 34,
                rt.langRef.current === 'zh' ? '哈欠~' : '*yawn*',
                palette.stroke
              );
            } else if (picked === 'jelly') {
              rt.idleActionTimerRef.current = 1.4;
              rt.triggerAnim('bounce');
              rt.vfxRef.current.onFloatText(
                vx,
                vy - 34,
                rt.langRef.current === 'zh' ? 'Q弹~' : 'Boing~',
                palette.stroke
              );
            } else if (picked === 'peek') {
              rt.idleActionTimerRef.current = 2.4;
              const midX = (leftDockX + rightDockX) * 0.5;
              rt.peekTargetXRef.current = rt.xRef.current <= midX ? leftDockX : rightDockX;
              rt.facingRef.current = rt.peekTargetXRef.current === leftDockX ? 1 : -1;
            } else if (picked === 'roll') {
              rt.idleActionTimerRef.current = 1.6;
              rt.rollDirRef.current = rt.xRef.current > (leftDockX + rightDockX) * 0.5 ? -1 : 1;
              rt.facingRef.current = rt.rollDirRef.current;
            }
            dirty = true;
          }
        }
      } else if (rt.idleActionRef.current === 'sleep') {
        rt.sleepBubbleCooldownMsRef.current -= dt * 1000;
        if (rt.sleepBubbleCooldownMsRef.current <= 0) {
          rt.sleepBubbleCooldownMsRef.current = 1800;
          const palette = PET_THEMES[rt.prefsRef.current.theme];
          const { vx, vy } = rt.toViewportPoint(rt.xRef.current, rt.yRef.current);
          rt.vfxRef.current.onFloatText(vx + rt.facingRef.current * 10, vy - 32, 'zZ', palette.stroke);
        }
        if (!rt.prefsRef.current.paused && rt.idleElapsedSecRef.current >= 34.0) {
          rt.idleActionRef.current = null;
          rt.idleElapsedSecRef.current = 0;
          rt.nextMicroActionAtSecRef.current = 4.5 + Math.random() * 2.5;
          rt.stateTimerRef.current = 0.1;
          dirty = true;
        }
      } else {
        rt.idleActionTimerRef.current -= dt;
        if (rt.idleActionRef.current === 'peek') {
          const target = clampPetX(rt.peekTargetXRef.current, w);
          const dx = target - rt.xRef.current;
          const stepPx = 58 * dt;
          if (Math.abs(dx) > 0.5) {
            rt.xRef.current =
              Math.abs(dx) <= stepPx
                ? target
                : clampPetX(rt.xRef.current + Math.sign(dx) * stepPx, w);
            moved = true;
          }
        } else if (rt.idleActionRef.current === 'roll') {
          const minRollX = leftDockX + 6;
          const maxRollX = rightDockX - 6;
          let nextX = rt.xRef.current + rt.rollDirRef.current * 72 * dt;
          if (nextX >= maxRollX) {
            nextX = maxRollX;
            rt.rollDirRef.current = -1;
            rt.facingRef.current = -1;
            dirty = true;
          } else if (nextX <= minRollX) {
            nextX = minRollX;
            rt.rollDirRef.current = 1;
            rt.facingRef.current = 1;
            dirty = true;
          }
          rt.xRef.current = clampPetX(nextX, w);
          moved = true;
        }
        if (rt.idleActionTimerRef.current <= 0) {
          rt.idleActionRef.current = null;
          rt.nextMicroActionAtSecRef.current = rt.idleElapsedSecRef.current + 3.5 + Math.random() * 2.5;
          dirty = true;
        }
      }

      if (!rt.prefsRef.current.paused && rt.idleActionRef.current === null) {
        rt.stateTimerRef.current -= dt;
        if (rt.stateTimerRef.current <= 0) {
          const span = Math.max(60, rightDockX - leftDockX - 40);
          rt.patrolTargetRef.current = clampPetX(leftDockX + 20 + Math.random() * span, w);
          rt.facingRef.current = rt.patrolTargetRef.current >= rt.xRef.current ? 1 : -1;
          rt.idleElapsedSecRef.current = 0;
          rt.nextMicroActionAtSecRef.current = 4.5 + Math.random() * 2.5;
          rt.stateRef.current = 'PATROL';
          dirty = true;
        }
      }
    }
    return { moved, dirty };
  }

  // PATROL
  if (rt.prefsRef.current.paused) {
    rt.stateRef.current = 'IDLE';
    rt.stateTimerRef.current = 18 + Math.random() * 10;
    rt.idleElapsedSecRef.current = 0;
    rt.nextMicroActionAtSecRef.current = 4.5 + Math.random() * 2.5;
    rt.idleActionRef.current = null;
    dirty = true;
  } else if (!rt.activeTaskRef.current && rt.queueRef.current.length > 0) {
    rt.syncLadderTopY();
    rt.vxRef.current = 0;
    rt.boostClicksThisTripRef.current = 0;
    rt.activeTaskRef.current = rt.queueRef.current.shift() ?? null;
    rt.stateRef.current = 'WALK_TO_INBOX';
    rt.facingRef.current = -1;
    dirty = true;
  } else {
    const dx = rt.patrolTargetRef.current - rt.xRef.current;
    const stepPx = 40 * dt;
    if (Math.abs(dx) <= stepPx) {
      rt.xRef.current = rt.patrolTargetRef.current;
      moved = true;
      rt.stateRef.current = 'IDLE';
      rt.stateTimerRef.current = 18 + Math.random() * 10;
      rt.idleElapsedSecRef.current = 0;
      rt.nextMicroActionAtSecRef.current = 4.5 + Math.random() * 2.5;
      rt.idleActionRef.current = null;
      dirty = true;
    } else {
      const dir: 1 | -1 = dx >= 0 ? 1 : -1;
      if (rt.facingRef.current !== dir) {
        rt.facingRef.current = dir;
        dirty = true;
      }
      rt.xRef.current = clampPetX(rt.xRef.current + dir * stepPx, w);
      moved = true;
    }
  }
  return { moved, dirty };
}

export function stepEyeTracking(rt: PetPhysicsRuntime, curState: PetState, dt: number): void {
  const eyeSuppressed =
    curState === 'STARTLED' ||
    curState === 'CRYING' ||
    curState === 'RESTING' ||
    curState === 'DRAGGED' ||
    curState === 'FALLING' ||
    curState === 'JUMP_OFF' ||
    curState === 'DASH_COAST' ||
    rt.boostRemainingMsRef.current > 0 ||
    (curState === 'IDLE' && rt.idleActionRef.current !== null);

  let targetEyeX = 0;
  let targetEyeY = 0;
  if (!eyeSuppressed && rt.pointerPosRef.current.active) {
    const { vx, vy } = rt.toViewportPoint(rt.xRef.current, rt.yRef.current);
    const offset = computeEyeTargetOffset(
      rt.pointerPosRef.current.x,
      rt.pointerPosRef.current.y,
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
  const curEye = rt.eyeCurrentRef.current;
  curEye.x += (targetEyeX - curEye.x) * eyeAlpha;
  curEye.y += (targetEyeY - curEye.y) * eyeAlpha;
  if (Math.abs(curEye.x) < 0.01 && targetEyeX === 0) curEye.x = 0;
  if (Math.abs(curEye.y) < 0.01 && targetEyeY === 0) curEye.y = 0;

  const pupilEl = rt.pupilElRef.current;
  if (pupilEl) {
    const local = toLocalEyeOffset(curEye.x, curEye.y, rt.facingRef.current);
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
}
