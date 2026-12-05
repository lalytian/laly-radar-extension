import { playBounceSound, playLandSound } from './petSound';
import { PET_THEMES, type DropAction } from './types';
import {
  clampPetX,
  computeFallStagePlan,
  isCrashDropAction,
  pickDropAction,
  resolveCryInterruptCleanup,
  resolveInterruptedTaskResumeState,
} from './petPhysicsMath';
import type { PetPhysicsRuntime } from './petPhysicsTypes';

export function startPetDrag(rt: PetPhysicsRuntime): void {
  if (!rt.prefsRef.current.enabled) return;
  rt.clearIdleAction(true);
  rt.backflipActiveRef.current = false;
  if (rt.stateRef.current === 'CRYING') {
    const cryCleanup = resolveCryInterruptCleanup(Boolean(rt.activeTaskRef.current));
    if (cryCleanup.clearDropVisuals) {
      rt.activeDropActionRef.current = null;
      rt.activeDropPhaseRef.current = null;
      rt.fallStageRef.current = null;
    }
    rt.prevStateBeforeInterruptRef.current = cryCleanup.nextResumeState;
  } else if (
    rt.stateRef.current !== 'DRAGGED' &&
    rt.stateRef.current !== 'FALLING' &&
    rt.stateRef.current !== 'STARTLED'
  ) {
    rt.prevStateBeforeInterruptRef.current = rt.stateRef.current;
  }
  rt.stateRef.current = 'DRAGGED';
  rt.vxRef.current = 0;
  rt.vyRef.current = 0;
  rt.dragVelXRef.current = 0;
  rt.dragVelYRef.current = 0;
  rt.lastDragTsRef.current = typeof performance !== 'undefined' ? performance.now() : Date.now();
  rt.activeJumpStyleRef.current = null;
  rt.activeJumpPhaseRef.current = null;
  rt.plannedJumpStyleRef.current = null;
  rt.activeDropActionRef.current = null;
  rt.activeDropPhaseRef.current = null;
  rt.fallStageRef.current = null;
  rt.dropPeakYRef.current = rt.yRef.current;
  rt.bounceCountRef.current = 0;
  rt.wakeLoopRef.current?.();
  rt.emitSnap('keep');
}

export function movePetDrag(rt: PetPhysicsRuntime, nextX: number, nextY: number): void {
  if (rt.stateRef.current !== 'DRAGGED') return;
  const w = typeof window !== 'undefined' ? window.innerWidth : 390;
  const h = typeof window !== 'undefined' ? window.innerHeight : 600;
  const clampedX = clampPetX(nextX, w);
  const clampedY = Math.max(0, Math.min(Math.max(40, h - 100), nextY));
  const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const dtDrag = Math.max(0.008, (now - rt.lastDragTsRef.current) / 1000);
  rt.lastDragTsRef.current = now;
  const rawVx = (clampedX - rt.xRef.current) / dtDrag;
  const rawVy = (clampedY - rt.yRef.current) / dtDrag;
  rt.dragVelXRef.current = Math.max(-600, Math.min(600, rt.dragVelXRef.current * 0.45 + rawVx * 0.55));
  rt.dragVelYRef.current = Math.max(-600, Math.min(600, rt.dragVelYRef.current * 0.45 + rawVy * 0.55));
  const dx = clampedX - rt.xRef.current;
  if (Math.abs(dx) > 1.5) {
    rt.facingRef.current = dx >= 0 ? 1 : -1;
  }
  rt.xRef.current = clampedX;
  rt.yRef.current = clampedY;
  rt.dropPeakYRef.current = Math.max(rt.dropPeakYRef.current, rt.yRef.current);
  rt.syncPositionDom();
  rt.emitSnap('keep');
}

export function beginPetAirRelease(rt: PetPhysicsRuntime, forcedAction?: DropAction): void {
  const w = typeof window !== 'undefined' ? window.innerWidth : 390;
  const action =
    forcedAction ??
    pickDropAction(
      rt.yRef.current,
      rt.dragVelYRef.current,
      Math.random(),
      rt.lastDropActionRef.current
    );

  rt.stateRef.current = 'FALLING';
  rt.activeDropActionRef.current = action;
  rt.lastDropActionRef.current = action;
  rt.dropElapsedSecRef.current = 0;
  rt.dropFloatStartSecRef.current = 0;
  rt.dropWallHitRef.current = false;
  rt.bounceCountRef.current = 0;

  const palette = PET_THEMES[rt.prefsRef.current.theme];
  const { vx: vptX, vy: vptY } = rt.toViewportPoint(rt.xRef.current, rt.yRef.current);

  if (isCrashDropAction(action)) {
    rt.fallStageRef.current = 'panic';
    rt.activeDropPhaseRef.current = 'arc';
    if (action === 'wall_slam_fall') {
      const dir: 1 | -1 =
        Math.abs(rt.dragVelXRef.current) > 35
          ? rt.dragVelXRef.current >= 0
            ? 1
            : -1
          : rt.xRef.current > w * 0.5
            ? 1
            : -1;
      rt.vxRef.current = dir * 310;
      rt.vyRef.current = 70;
      rt.facingRef.current = dir;
      rt.vfxRef.current.onFloatText(
        vptX,
        vptY - 34,
        rt.langRef.current === 'zh' ? '要撞墙啦!' : 'Wall incoming!',
        '#c2410c'
      );
    } else if (action === 'tumble_crash') {
      rt.vxRef.current =
        Math.abs(rt.dragVelXRef.current) > 40
          ? Math.max(-180, Math.min(180, rt.dragVelXRef.current * 0.45))
          : rt.facingRef.current * 125;
      rt.vyRef.current = 45;
      rt.vfxRef.current.onFloatText(
        vptX,
        vptY - 34,
        rt.langRef.current === 'zh' ? '咕噜咕噜!' : 'Tumbling!',
        '#c2410c'
      );
    } else {
      rt.vxRef.current = Math.max(-90, Math.min(90, rt.dragVelXRef.current * 0.25));
      rt.vyRef.current = Math.min(0, rt.dragVelYRef.current * 0.25);
      rt.vfxRef.current.onFloatText(
        vptX,
        vptY - 34,
        rt.langRef.current === 'zh' ? '啊呀!要摔啦!' : 'Whoa! Falling!',
        '#c2410c'
      );
    }
  } else {
    rt.fallStageRef.current = null;
    if (action === 'save_parachute') {
      rt.activeDropPhaseRef.current = 'arc';
      rt.vxRef.current = Math.max(-70, Math.min(70, rt.dragVelXRef.current * 0.2));
      rt.vyRef.current = -30;
    } else if (action === 'save_drone') {
      rt.activeDropPhaseRef.current = 'float';
      rt.vxRef.current = Math.max(-80, Math.min(80, rt.dragVelXRef.current * 0.25));
      rt.vyRef.current = -20;
      playBounceSound(false, rt.prefsRef.current.muted);
      rt.vfxRef.current.onFloatText(
        vptX,
        vptY - 34,
        rt.langRef.current === 'zh' ? '无人机救场!' : 'Drone rescue!',
        palette.stroke
      );
    } else if (action === 'save_leaf_float') {
      rt.activeDropPhaseRef.current = 'float';
      rt.vxRef.current = 0;
      rt.vyRef.current = -35;
      rt.vfxRef.current.onFloatText(
        vptX,
        vptY - 34,
        rt.langRef.current === 'zh' ? '轻飘飘~' : 'Feather float!',
        palette.stroke
      );
    } else {
      rt.activeDropPhaseRef.current = 'arc';
      rt.vxRef.current = Math.max(-95, Math.min(95, rt.dragVelXRef.current * 0.25));
      rt.vyRef.current = 60;
      playBounceSound(true, rt.prefsRef.current.muted);
      rt.vfxRef.current.onFloatText(
        vptX,
        vptY - 34,
        rt.langRef.current === 'zh' ? '空中翻身!' : 'Air flip!',
        palette.stroke
      );
    }
  }
  rt.emitSnap('keep');
}

export function endPetDrag(rt: PetPhysicsRuntime): void {
  if (rt.stateRef.current !== 'DRAGGED') return;
  if (rt.yRef.current > 2) {
    rt.beginAirRelease();
    return;
  }
  rt.yRef.current = 0;
  rt.vyRef.current = 0;
  rt.dropPeakYRef.current = 0;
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
  rt.syncPositionDom();
  rt.emitSnap('keep');
}

export function stepFallingPhysics(
  rt: PetPhysicsRuntime,
  dt: number,
  w: number,
  leftDockX: number,
  rightDockX: number
): { moved: boolean; dirty: boolean } {
  const dropAction = rt.activeDropActionRef.current ?? 'heavy_plunge';
  rt.dropElapsedSecRef.current += dt;
  const moved = true;
  let dirty = false;

  if (!isCrashDropAction(dropAction)) {
    if (dropAction === 'save_parachute') {
      if (rt.activeDropPhaseRef.current === 'arc') {
        rt.vyRef.current -= 900 * dt;
        rt.yRef.current += rt.vyRef.current * dt;
        rt.xRef.current += rt.vxRef.current * dt;
        if (rt.dropElapsedSecRef.current >= 0.16) {
          rt.activeDropPhaseRef.current = 'float';
          rt.dropFloatStartSecRef.current = rt.dropElapsedSecRef.current;
          rt.vyRef.current = -40;
          const palette = PET_THEMES[rt.prefsRef.current.theme];
          const { vx, vy } = rt.toViewportPoint(rt.xRef.current, rt.yRef.current);
          rt.vfxRef.current.onBurstSpark(vx, vy - 22, palette.sparkColors);
          playBounceSound(false, rt.prefsRef.current.muted);
          rt.vfxRef.current.onFloatText(
            vx,
            vy - 40,
            rt.langRef.current === 'zh' ? '还好带了伞!' : 'Saved by chute!',
            palette.stroke
          );
          dirty = true;
        }
      } else {
        const ft = rt.dropElapsedSecRef.current - rt.dropFloatStartSecRef.current;
        rt.vxRef.current = Math.sin(ft * 3.1) * 68;
        rt.vyRef.current = -78;
        rt.yRef.current += rt.vyRef.current * dt;
        rt.xRef.current += rt.vxRef.current * dt;
      }
    } else if (dropAction === 'save_drone') {
      rt.vxRef.current *= Math.max(0, 1 - 1.2 * dt);
      rt.vyRef.current = -84 + Math.sin(rt.dropElapsedSecRef.current * 6.5) * 16;
      rt.yRef.current += rt.vyRef.current * dt;
      rt.xRef.current += rt.vxRef.current * dt;
    } else if (dropAction === 'save_leaf_float') {
      rt.vxRef.current = Math.cos(rt.dropElapsedSecRef.current * 4.8) * 118;
      rt.vyRef.current = -76;
      rt.yRef.current += rt.vyRef.current * dt;
      rt.xRef.current += rt.vxRef.current * dt;
      if (Math.abs(rt.vxRef.current) > 25) {
        const nextFacing: 1 | -1 = rt.vxRef.current >= 0 ? 1 : -1;
        if (rt.facingRef.current !== nextFacing) {
          rt.facingRef.current = nextFacing;
          dirty = true;
        }
      }
    } else {
      rt.vyRef.current -= 1250 * dt;
      rt.yRef.current += rt.vyRef.current * dt;
      rt.xRef.current += rt.vxRef.current * dt;
      if (rt.activeDropPhaseRef.current === 'arc' && rt.dropElapsedSecRef.current >= 0.24) {
        rt.activeDropPhaseRef.current = 'float';
        dirty = true;
      }
    }
    rt.xRef.current = clampPetX(rt.xRef.current, w);

    if (rt.yRef.current <= 0) {
      rt.yRef.current = 0;
      rt.vyRef.current = 0;
      rt.dropPeakYRef.current = 0;
      const completedAction = rt.activeDropActionRef.current;
      rt.activeDropActionRef.current = null;
      rt.activeDropPhaseRef.current = null;
      rt.fallStageRef.current = null;
      const palette = PET_THEMES[rt.prefsRef.current.theme];
      const { vx, vy } = rt.toViewportPoint(rt.xRef.current, 0);
      rt.vfxRef.current.onLandingRing(vx, vy + 18, palette.bodyTop);
      playLandSound(rt.prefsRef.current.muted);
      rt.triggerAnim('land');
      if (completedAction === 'save_superhero_land') {
        rt.vfxRef.current.onBurstSpark(vx, vy - 8, palette.sparkColors);
        rt.vfxRef.current.onFloatText(
          vx,
          vy - 34,
          rt.langRef.current === 'zh' ? '稳稳落地!' : 'Nailed it!',
          palette.stroke
        );
      }
      if (rt.activeTaskRef.current) {
        rt.queueRef.current.unshift(rt.activeTaskRef.current);
        rt.activeTaskRef.current = null;
      }
      rt.clickHaulOriginTsRef.current = 0;
      rt.prevStateBeforeInterruptRef.current = 'IDLE';
      const sign: 1 | -1 = rt.facingRef.current;
      rt.vxRef.current = sign * 82;
      rt.stateRef.current = 'DASH_COAST';
      rt.dustCooldownMsRef.current = 0;
      dirty = true;
    }
  } else {
    rt.vyRef.current -= 1620 * dt;
    rt.yRef.current += rt.vyRef.current * dt;
    rt.xRef.current += rt.vxRef.current * dt;
    if (rt.xRef.current <= leftDockX || rt.xRef.current >= rightDockX) {
      rt.xRef.current = rt.xRef.current <= leftDockX ? leftDockX : rightDockX;
      rt.vxRef.current = -rt.vxRef.current * 0.45;
      if (dropAction === 'wall_slam_fall' && !rt.dropWallHitRef.current) {
        rt.dropWallHitRef.current = true;
        rt.fallStageRef.current = 'dizzy';
        const palette = PET_THEMES[rt.prefsRef.current.theme];
        const { vx, vy } = rt.toViewportPoint(rt.xRef.current, rt.yRef.current);
        rt.vfxRef.current.onBurstSpark(vx, vy, palette.sparkColors);
        rt.vfxRef.current.onLandingRing(vx, vy + 8, palette.bodyTop);
        playLandSound(rt.prefsRef.current.muted);
        rt.vfxRef.current.onFloatText(
          rt.xRef.current <= leftDockX ? vx + 18 : vx - 18,
          vy - 30,
          rt.langRef.current === 'zh' ? '咚!好晕!' : 'Bonk! Dizzy!',
          '#c2410c'
        );
        dirty = true;
      }
    }

    if (rt.yRef.current <= 0) {
      rt.yRef.current = 0;
      const impact = Math.abs(rt.vyRef.current);
      const palette = PET_THEMES[rt.prefsRef.current.theme];
      const { vx, vy } = rt.toViewportPoint(rt.xRef.current, 0);
      rt.vfxRef.current.onLandingRing(vx, vy + 18, palette.bodyTop);
      playLandSound(rt.prefsRef.current.muted);
      rt.triggerAnim('land');
      rt.fallStageRef.current = 'dizzy';
      dirty = true;

      if (rt.bounceCountRef.current < 2 && impact > 240) {
        rt.vyRef.current = impact * 0.48;
        rt.vxRef.current *= 0.6;
        rt.bounceCountRef.current += 1;
      } else {
        rt.vyRef.current = 0;
        rt.vxRef.current = 0;
        const plan = computeFallStagePlan(rt.dropPeakYRef.current, dropAction);
        rt.dropPeakYRef.current = 0;
        if (plan.dizzySec > 0) {
          rt.fallPlanRef.current = plan;
          rt.stateRef.current = 'CRYING';
          rt.fallStageRef.current = 'dizzy';
          rt.stateTimerRef.current = plan.dizzySec;
          rt.vfxRef.current.onFloatText(
            vx,
            vy - 36,
            rt.langRef.current === 'zh' ? '好痛...转圈圈' : 'Oof... dizzy!',
            '#c2410c'
          );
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
        }
      }
    }
  }

  return { moved, dirty };
}
