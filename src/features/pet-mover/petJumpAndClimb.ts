import { playBounceSound, playDropOffSound, playLandSound } from './petSound';
import { PET_THEMES } from './types';
import {
  clampPetX,
  computeJumpOffParams,
  computeRestDurationSec,
  pickJumpStyle,
} from './petPhysicsMath';
import type { PetPhysicsRuntime } from './petPhysicsTypes';

export function stepLadderClimbAndRest(
  rt: PetPhysicsRuntime,
  curState: 'WALK_TO_INBOX' | 'PICK_UP' | 'CLIMB_UP' | 'DROP_OFF' | 'RESTING' | 'CLIMB_DOWN',
  dt: number,
  leftDockX: number,
  ladderTopY: number
): { moved: boolean; dirty: boolean } {
  let moved = false;
  let dirty = false;

  if (curState === 'WALK_TO_INBOX') {
    const speed = rt.boostRemainingMsRef.current > 0 ? 145 : 85;
    const stepPx = speed * dt;
    if (rt.facingRef.current !== -1) {
      rt.facingRef.current = -1;
      dirty = true;
    }
    moved = true;
    if (rt.xRef.current - stepPx <= leftDockX) {
      rt.xRef.current = leftDockX;
      rt.stateRef.current = 'PICK_UP';
      rt.stateTimerRef.current = 0.28;
      rt.triggerAnim('pickup');
      dirty = true;
    } else {
      rt.xRef.current -= stepPx;
    }
  } else if (curState === 'PICK_UP') {
    rt.stateTimerRef.current -= dt;
    if (rt.stateTimerRef.current <= 0) {
      rt.facingRef.current = 1;
      rt.stateRef.current = 'CLIMB_UP';
      dirty = true;
    }
  } else if (curState === 'CLIMB_UP') {
    const boosted = rt.boostRemainingMsRef.current > 0;
    const speed = boosted
      ? Math.min(300, 210 + Math.max(0, rt.boostClicksThisTripRef.current - 1) * 20)
      : 115;
    const stepPx = speed * dt;
    rt.xRef.current = leftDockX;
    if (rt.facingRef.current !== 1) {
      rt.facingRef.current = 1;
      dirty = true;
    }
    moved = true;
    if (boosted) {
      rt.dustCooldownMsRef.current -= dt * 1000;
      if (rt.dustCooldownMsRef.current <= 0) {
        rt.dustCooldownMsRef.current = 120;
        const { vx, vy } = rt.toViewportPoint(rt.xRef.current, rt.yRef.current);
        rt.vfxRef.current.onPuffDust(vx, vy + 18, 0, 3);
      }
    }
    if (rt.yRef.current + stepPx >= ladderTopY) {
      rt.yRef.current = ladderTopY;
      rt.stateRef.current = 'DROP_OFF';
      rt.stateTimerRef.current = 0.3;
      rt.archivePopRef.current += 1;
      rt.deliveredRef.current += 1;
      rt.triggerAnim('drop');
      const palette = PET_THEMES[rt.prefsRef.current.theme];
      const { vx, vy } = rt.toViewportPoint(leftDockX, ladderTopY);
      playDropOffSound(rt.prefsRef.current.muted);
      rt.vfxRef.current.onBurstSpark(vx, vy - 14, palette.sparkColors);
      rt.vfxRef.current.onFloatText(vx + 16, vy - 30, '+1', palette.stroke);
      dirty = true;
    } else {
      rt.yRef.current += stepPx;
    }
  } else if (curState === 'DROP_OFF') {
    rt.stateTimerRef.current -= dt;
    if (rt.stateTimerRef.current <= 0) {
      const restSec = computeRestDurationSec(rt.boostClicksThisTripRef.current);
      if (restSec > 0) {
        rt.stateRef.current = 'RESTING';
        rt.stateTimerRef.current = restSec;
        rt.boostRemainingMsRef.current = 0;
        rt.restBreathCooldownMsRef.current = 700;
        const palette = PET_THEMES[rt.prefsRef.current.theme];
        const { vx, vy } = rt.toViewportPoint(leftDockX, ladderTopY);
        rt.vfxRef.current.onFloatText(
          vx + 10,
          vy - 34,
          rt.boostClicksThisTripRef.current >= 2
            ? rt.langRef.current === 'zh'
              ? '累趴啦...呼哧'
              : 'So tired...'
            : rt.langRef.current === 'zh'
              ? '呼哧~歇会儿'
              : 'Phew~',
          palette.stroke
        );
      } else {
        rt.plannedJumpStyleRef.current = null;
        rt.stateRef.current = 'CLIMB_DOWN';
        rt.climbDownSpeedRef.current = rt.boostRemainingMsRef.current > 0 ? 280 : 155;
      }
      dirty = true;
    }
  } else if (curState === 'RESTING') {
    rt.xRef.current = leftDockX;
    rt.yRef.current = ladderTopY;
    rt.stateTimerRef.current -= dt;
    rt.restBreathCooldownMsRef.current -= dt * 1000;
    if (rt.restBreathCooldownMsRef.current <= 0 && rt.stateTimerRef.current > 0.35) {
      rt.restBreathCooldownMsRef.current = 750;
      const palette = PET_THEMES[rt.prefsRef.current.theme];
      const { vx, vy } = rt.toViewportPoint(leftDockX, ladderTopY);
      rt.vfxRef.current.onFloatText(
        vx + 6,
        vy - 26,
        rt.langRef.current === 'zh' ? '呼~' : 'phew',
        palette.stroke
      );
    }
    if (rt.stateTimerRef.current <= 0) {
      rt.boostClicksThisTripRef.current = 0;
      rt.plannedJumpStyleRef.current = null;
      rt.stateRef.current = 'CLIMB_DOWN';
      rt.climbDownSpeedRef.current = 155;
      dirty = true;
    }
  } else if (curState === 'CLIMB_DOWN') {
    const hasMoreTrips = Boolean(
      (rt.activeTaskRef.current && rt.activeTaskRef.current.remainingTrips > 1) ||
        rt.queueRef.current.length > 0
    );
    const boosted = rt.boostRemainingMsRef.current > 0;
    const accel = boosted ? 220 : 65;
    const maxSpd = boosted ? 420 : 215;
    rt.climbDownSpeedRef.current = Math.min(maxSpd, rt.climbDownSpeedRef.current + accel * dt);
    const stepPx = rt.climbDownSpeedRef.current * dt;
    rt.xRef.current = leftDockX;
    rt.yRef.current -= stepPx;
    moved = true;

    if (!hasMoreTrips) {
      if (!rt.plannedJumpStyleRef.current) {
        rt.plannedJumpStyleRef.current =
          rt.activeTaskRef.current?.jumpStyle ??
          pickJumpStyle(rt.climbDownSpeedRef.current, Math.random(), rt.lastJumpStyleRef.current);
        rt.jumpDistScaleRef.current = 0.85 + Math.random() * 0.4;
      }
      const style = rt.plannedJumpStyleRef.current;
      const jump = computeJumpOffParams(
        rt.climbDownSpeedRef.current,
        ladderTopY,
        style,
        rt.jumpDistScaleRef.current
      );
      if (rt.yRef.current <= jump.jumpTriggerY) {
        rt.yRef.current = Math.max(4, rt.yRef.current);
        rt.activeTaskRef.current = null;
        rt.plannedJumpStyleRef.current = null;
        rt.activeJumpStyleRef.current = style;
        rt.lastJumpStyleRef.current = style;
        rt.activeJumpPhaseRef.current = jump.initialPhase;
        rt.jumpGravityRef.current = jump.gravity;
        rt.jumpElapsedSecRef.current = 0;
        rt.jumpFloatStartSecRef.current = 0;
        rt.wallBounceCountRef.current = 0;
        rt.superBouncedRef.current = false;
        rt.jumpDriftBiasRef.current = (Math.random() - 0.3) * 32;
        rt.stateRef.current = 'JUMP_OFF';
        rt.vxRef.current = jump.vx;
        rt.vyRef.current = jump.vy;
        rt.facingRef.current = jump.vx >= 0 ? 1 : -1;
        const palette = PET_THEMES[rt.prefsRef.current.theme];
        const { vx, vy } = rt.toViewportPoint(rt.xRef.current, rt.yRef.current);
        rt.vfxRef.current.onPuffDust(vx, vy + 14, -rt.facingRef.current, boosted ? 6 : 4);
        playBounceSound(boosted, rt.prefsRef.current.muted);
        if (style === 'drone_head') {
          rt.vfxRef.current.onFloatText(
            vx + 16,
            vy - 34,
            rt.langRef.current === 'zh' ? '嗡嗡~起飞!' : 'Bzz~ Drone!',
            palette.stroke
          );
        } else if (style === 'pinball_bounce') {
          rt.vfxRef.current.onFloatText(
            vx + 16,
            vy - 32,
            rt.langRef.current === 'zh' ? '弹球模式!' : 'Pinball!',
            palette.stroke
          );
        } else if (jump.vx >= 220) {
          rt.vfxRef.current.onFloatText(
            vx + 12,
            vy - 28,
            rt.langRef.current === 'zh' ? '咻!' : 'Whee!',
            palette.stroke
          );
        }
        dirty = true;
      }
    } else if (rt.yRef.current <= 0) {
      rt.yRef.current = 0;
      rt.boostClicksThisTripRef.current = 0;
      rt.plannedJumpStyleRef.current = null;
      const active = rt.activeTaskRef.current;
      if (active && active.remainingTrips > 1) {
        active.remainingTrips -= 1;
        rt.stateRef.current = 'PICK_UP';
        rt.stateTimerRef.current = 0.28;
        rt.triggerAnim('pickup');
      } else if (rt.queueRef.current.length > 0) {
        rt.activeTaskRef.current = rt.queueRef.current.shift() ?? null;
        rt.stateRef.current = 'PICK_UP';
        rt.stateTimerRef.current = 0.28;
        rt.triggerAnim('pickup');
      }
      dirty = true;
    }
  }

  return { moved, dirty };
}

export function stepJumpOffAndCoast(
  rt: PetPhysicsRuntime,
  curState: 'JUMP_OFF' | 'DASH_COAST',
  dt: number,
  w: number,
  leftDockX: number,
  rightDockX: number
): { moved: boolean; dirty: boolean } {
  const moved = true;
  let dirty = false;

  if (curState === 'JUMP_OFF') {
    const style = rt.activeJumpStyleRef.current ?? 'leap_right';
    rt.jumpElapsedSecRef.current += dt;

    if (style === 'left_wall_super_bounce') {
      rt.vyRef.current -= rt.jumpGravityRef.current * dt;
      rt.yRef.current += rt.vyRef.current * dt;
      rt.xRef.current += rt.vxRef.current * dt;
      if (!rt.superBouncedRef.current && rt.xRef.current <= 8) {
        rt.superBouncedRef.current = true;
        rt.xRef.current = 10;
        rt.wallBounceCountRef.current = 1;
        rt.vxRef.current = Math.round(
          (310 + Math.min(140, rt.climbDownSpeedRef.current * 0.35)) * rt.jumpDistScaleRef.current
        );
        rt.vyRef.current = 165 + Math.min(70, rt.climbDownSpeedRef.current * 0.18);
        rt.facingRef.current = 1;
        const palette = PET_THEMES[rt.prefsRef.current.theme];
        const { vx, vy } = rt.toViewportPoint(rt.xRef.current, rt.yRef.current);
        rt.vfxRef.current.onBurstSpark(vx + 6, vy, palette.sparkColors);
        rt.vfxRef.current.onLandingRing(vx + 4, vy + 8, palette.bodyTop);
        playBounceSound(true, rt.prefsRef.current.muted);
        rt.triggerAnim('bounce');
        rt.vfxRef.current.onFloatText(
          vx + 22,
          vy - 30,
          rt.langRef.current === 'zh' ? '超级反弹!' : 'Super Bounce!',
          palette.stroke
        );
        dirty = true;
      } else if (rt.superBouncedRef.current) {
        if (rt.xRef.current >= rightDockX) {
          rt.xRef.current = rightDockX;
          rt.vxRef.current = -Math.abs(rt.vxRef.current) * 0.55;
          if (rt.facingRef.current !== -1) {
            rt.facingRef.current = -1;
            dirty = true;
          }
        } else if (rt.xRef.current <= leftDockX) {
          rt.xRef.current = leftDockX;
          rt.vxRef.current = Math.abs(rt.vxRef.current) * 0.55;
          if (rt.facingRef.current !== 1) {
            rt.facingRef.current = 1;
            dirty = true;
          }
        }
      }
    } else if (style === 'pinball_bounce') {
      rt.vyRef.current -= rt.jumpGravityRef.current * dt;
      rt.yRef.current += rt.vyRef.current * dt;
      rt.xRef.current += rt.vxRef.current * dt;
      const hitRight = rt.xRef.current >= rightDockX;
      const hitLeft = rt.xRef.current <= leftDockX;
      if (hitRight || hitLeft) {
        rt.xRef.current = hitRight ? rightDockX : leftDockX;
        const palette = PET_THEMES[rt.prefsRef.current.theme];
        const { vx, vy } = rt.toViewportPoint(rt.xRef.current, rt.yRef.current);
        if (rt.wallBounceCountRef.current < 3) {
          rt.wallBounceCountRef.current += 1;
          const bounceDir: 1 | -1 = hitRight ? -1 : 1;
          rt.vxRef.current = bounceDir * Math.max(280, Math.abs(rt.vxRef.current) * 0.96);
          rt.vyRef.current = Math.max(rt.vyRef.current, 115 + (3 - rt.wallBounceCountRef.current) * 35);
          rt.facingRef.current = bounceDir;
          rt.vfxRef.current.onBurstSpark(vx, vy, palette.sparkColors);
          rt.vfxRef.current.onPuffDust(vx, vy + 10, bounceDir, 4);
          playBounceSound(true, rt.prefsRef.current.muted);
          rt.vfxRef.current.onFloatText(
            hitRight ? vx - 14 : vx + 14,
            vy - 26,
            rt.langRef.current === 'zh' ? '咚!' : 'Boing!',
            palette.stroke
          );
          dirty = true;
        } else {
          const bounceDir: 1 | -1 = hitRight ? -1 : 1;
          rt.vxRef.current = bounceDir * Math.abs(rt.vxRef.current) * 0.5;
          if (rt.facingRef.current !== bounceDir) {
            rt.facingRef.current = bounceDir;
            dirty = true;
          }
        }
      }
    } else if (style === 'hover_drop') {
      if (rt.activeJumpPhaseRef.current === 'arc') {
        rt.vyRef.current -= rt.jumpGravityRef.current * dt;
        rt.yRef.current += rt.vyRef.current * dt;
        rt.xRef.current += rt.vxRef.current * dt;
        if (
          rt.jumpElapsedSecRef.current >= 0.42 ||
          (rt.vyRef.current <= 0 && rt.xRef.current > leftDockX + 65)
        ) {
          rt.activeJumpPhaseRef.current = 'float';
          const palette = PET_THEMES[rt.prefsRef.current.theme];
          const { vx, vy } = rt.toViewportPoint(rt.xRef.current, rt.yRef.current);
          rt.vfxRef.current.onFloatText(
            vx,
            vy - 30,
            rt.langRef.current === 'zh' ? '飘落~' : 'Float~',
            palette.stroke
          );
          dirty = true;
        }
      } else {
        rt.vxRef.current *= Math.max(0, 1 - 10 * dt);
        rt.vyRef.current += (-82 - rt.vyRef.current) * Math.min(1, 8 * dt);
        rt.yRef.current += rt.vyRef.current * dt;
        rt.xRef.current += rt.vxRef.current * dt;
      }
      if (rt.xRef.current >= rightDockX) {
        rt.xRef.current = rightDockX;
        rt.vxRef.current = -Math.abs(rt.vxRef.current) * 0.4;
      } else if (rt.xRef.current <= leftDockX) {
        rt.xRef.current = leftDockX;
        rt.vxRef.current = Math.abs(rt.vxRef.current) * 0.4;
      }
    } else if (style === 'leaf_sway') {
      if (rt.activeJumpPhaseRef.current === 'arc') {
        rt.vyRef.current -= rt.jumpGravityRef.current * dt;
        rt.yRef.current += rt.vyRef.current * dt;
        rt.xRef.current += rt.vxRef.current * dt;
        if (rt.jumpElapsedSecRef.current >= 0.28 || rt.vyRef.current <= 15) {
          rt.activeJumpPhaseRef.current = 'float';
          rt.jumpFloatStartSecRef.current = rt.jumpElapsedSecRef.current;
          dirty = true;
        }
      } else {
        const ft = rt.jumpElapsedSecRef.current - rt.jumpFloatStartSecRef.current;
        rt.vxRef.current = Math.cos(ft * 5.0) * 125;
        rt.vyRef.current = -78;
        rt.yRef.current += rt.vyRef.current * dt;
        rt.xRef.current += rt.vxRef.current * dt;
        if (Math.abs(rt.vxRef.current) > 25) {
          const nextFacing: 1 | -1 = rt.vxRef.current >= 0 ? 1 : -1;
          if (rt.facingRef.current !== nextFacing) {
            rt.facingRef.current = nextFacing;
            dirty = true;
          }
        }
      }
      rt.xRef.current = clampPetX(rt.xRef.current, w);
    } else if (style === 'drone_head') {
      rt.vxRef.current *= Math.max(0, 1 - 0.55 * dt);
      rt.vyRef.current = -82 + Math.sin(rt.jumpElapsedSecRef.current * 6.5) * 18;
      rt.yRef.current += rt.vyRef.current * dt;
      rt.xRef.current += rt.vxRef.current * dt;
      if (rt.xRef.current >= rightDockX) {
        rt.xRef.current = rightDockX;
        rt.vxRef.current = -Math.abs(rt.vxRef.current) * 0.6;
        if (rt.facingRef.current !== -1) {
          rt.facingRef.current = -1;
          dirty = true;
        }
      } else if (rt.xRef.current <= leftDockX) {
        rt.xRef.current = leftDockX;
        rt.vxRef.current = Math.abs(rt.vxRef.current) * 0.6;
        if (rt.facingRef.current !== 1) {
          rt.facingRef.current = 1;
          dirty = true;
        }
      }
    } else if (style === 'parachute') {
      if (rt.activeJumpPhaseRef.current === 'arc') {
        rt.vyRef.current -= rt.jumpGravityRef.current * dt;
        rt.yRef.current += rt.vyRef.current * dt;
        rt.xRef.current += rt.vxRef.current * dt;
        if (rt.jumpElapsedSecRef.current >= 0.24 || rt.vyRef.current <= 20) {
          rt.activeJumpPhaseRef.current = 'float';
          rt.jumpFloatStartSecRef.current = rt.jumpElapsedSecRef.current;
          rt.vyRef.current = Math.max(-40, rt.vyRef.current * 0.2);
          const palette = PET_THEMES[rt.prefsRef.current.theme];
          const { vx, vy } = rt.toViewportPoint(rt.xRef.current, rt.yRef.current);
          rt.vfxRef.current.onBurstSpark(vx, vy - 22, palette.sparkColors);
          playBounceSound(false, rt.prefsRef.current.muted);
          rt.vfxRef.current.onFloatText(
            vx,
            vy - 42,
            rt.langRef.current === 'zh' ? '降落伞!' : 'Chute!',
            palette.stroke
          );
          dirty = true;
        }
      } else {
        const ft = rt.jumpElapsedSecRef.current - rt.jumpFloatStartSecRef.current;
        rt.vxRef.current = Math.sin(ft * 3.0) * 72 + rt.jumpDriftBiasRef.current;
        rt.vyRef.current = -72;
        rt.yRef.current += rt.vyRef.current * dt;
        rt.xRef.current += rt.vxRef.current * dt;
        if (Math.abs(rt.vxRef.current) > 25) {
          const nextFacing: 1 | -1 = rt.vxRef.current >= 0 ? 1 : -1;
          if (rt.facingRef.current !== nextFacing) {
            rt.facingRef.current = nextFacing;
            dirty = true;
          }
        }
      }
      rt.xRef.current = clampPetX(rt.xRef.current, w);
    } else {
      rt.vyRef.current -= rt.jumpGravityRef.current * dt;
      rt.yRef.current += rt.vyRef.current * dt;
      rt.xRef.current += rt.vxRef.current * dt;
      if (rt.xRef.current >= rightDockX) {
        rt.xRef.current = rightDockX;
        rt.vxRef.current = -Math.abs(rt.vxRef.current) * 0.5;
        if (rt.facingRef.current !== -1) {
          rt.facingRef.current = -1;
          dirty = true;
        }
      } else if (rt.xRef.current <= leftDockX) {
        rt.xRef.current = leftDockX;
        rt.vxRef.current = Math.abs(rt.vxRef.current) * 0.5;
        if (rt.facingRef.current !== 1) {
          rt.facingRef.current = 1;
          dirty = true;
        }
      }
    }

    if (rt.yRef.current <= 0) {
      rt.yRef.current = 0;
      rt.vyRef.current = 0;
      const isFloatingStyle =
        style === 'hover_drop' ||
        style === 'leaf_sway' ||
        style === 'drone_head' ||
        style === 'parachute';
      rt.activeJumpStyleRef.current = null;
      rt.activeJumpPhaseRef.current = null;
      const palette = PET_THEMES[rt.prefsRef.current.theme];
      const { vx, vy } = rt.toViewportPoint(rt.xRef.current, 0);
      rt.vfxRef.current.onLandingRing(vx, vy + 18, palette.bodyTop);
      playLandSound(rt.prefsRef.current.muted);
      rt.triggerAnim('land');
      const sign: 1 | -1 =
        Math.abs(rt.vxRef.current) > 15 ? (rt.vxRef.current >= 0 ? 1 : -1) : rt.facingRef.current;
      const groundSpeed = isFloatingStyle
        ? Math.max(76, Math.min(120, Math.abs(rt.vxRef.current) * 0.8 + 76))
        : Math.max(120, Math.min(340, Math.abs(rt.vxRef.current) * 0.88));
      rt.vxRef.current = sign * groundSpeed;
      rt.facingRef.current = sign;
      rt.stateRef.current = 'DASH_COAST';
      rt.dustCooldownMsRef.current = 0;
      dirty = true;
    }
    return { moved, dirty };
  }

  // DASH_COAST
  rt.xRef.current += rt.vxRef.current * dt;
  if (rt.xRef.current >= rightDockX) {
    rt.xRef.current = rightDockX;
    rt.vxRef.current = -Math.abs(rt.vxRef.current) * 0.65;
    if (rt.facingRef.current !== -1) {
      rt.facingRef.current = -1;
      dirty = true;
    }
  } else if (rt.xRef.current <= leftDockX) {
    rt.xRef.current = leftDockX;
    rt.vxRef.current = Math.abs(rt.vxRef.current) * 0.65;
    if (rt.facingRef.current !== 1) {
      rt.facingRef.current = 1;
      dirty = true;
    }
  }
  if (Math.abs(rt.vxRef.current) > 85) {
    rt.dustCooldownMsRef.current -= dt * 1000;
    if (rt.dustCooldownMsRef.current <= 0) {
      rt.dustCooldownMsRef.current = 110;
      const { vx, vy } = rt.toViewportPoint(rt.xRef.current, 0);
      rt.vfxRef.current.onPuffDust(vx, vy + 18, rt.facingRef.current, 3);
    }
  }
  const nextAbs = Math.max(0, Math.abs(rt.vxRef.current) - 185 * dt);
  rt.vxRef.current = (rt.vxRef.current >= 0 ? 1 : -1) * nextAbs;
  if (nextAbs <= 44) {
    const dir: 1 | -1 = rt.vxRef.current >= 0 ? 1 : -1;
    const delta = 48 + Math.random() * 42;
    let target = rt.xRef.current + dir * delta;
    if (target > rightDockX - 8 || target < leftDockX + 8) {
      target = rt.xRef.current - dir * delta;
    }
    rt.patrolTargetRef.current = clampPetX(target, w);
    rt.facingRef.current = rt.patrolTargetRef.current >= rt.xRef.current ? 1 : -1;
    rt.vxRef.current = 0;
    rt.boostRemainingMsRef.current = 0;
    rt.stateRef.current = 'PATROL';
    dirty = true;
  }

  return { moved, dirty };
}
