import { describe, expect, it, vi } from 'vitest';
import {
  CRASH_DROP_ACTIONS,
  DEFAULT_PET_PREFS,
  DROP_ACTIONS,
  isValidPetAccessory,
  isValidPetTheme,
  JUMP_STYLES,
  loadPetPrefs,
  PET_ACCESSORIES,
  PET_ACCESSORY_META,
  PET_PREFS_STORAGE_KEY,
  savePetPrefs,
} from '../src/features/pet-mover/types';
import {
  changePetAccessory,
  feedPet,
  petBus,
  pokePet,
  triggerPetCelebrate,
  triggerPetNotify,
  triggerPetStunt,
  triggerPetTask,
} from '../src/features/pet-mover/petBus';
import {
  playBackflipSound,
  playFeedSound,
} from '../src/features/pet-mover/petSound';
import {
  BACKFLIP_ANIM_DURATION_SEC,
  BACKFLIP_GRAVITY,
  BACKFLIP_HOP_VY,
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
  FRESH_CLICK_HAUL_MS,
  IDLE_MICRO_ACTIONS,
  isCrashDropAction,
  isFreshClickHaul,
  isGroundComboEligible,
  LADDER_WIDTH,
  MAX_PET_TASK_QUEUE,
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
} from '../src/features/pet-mover/usePetPhysics';
import { storageRemove, storageSet } from '../src/lib/cache';

describe('Slime Pet Mover (src/features/pet-mover)', () => {
  it('computes centered track bounds and clamps x across 300px, 390px, and 600px side panel widths', () => {
    expect(LADDER_WIDTH).toBe(14);
    expect(computeTrackBounds(300)).toEqual({ leftDockX: 22, rightDockX: 272 });
    expect(computeTrackBounds(390)).toEqual({ leftDockX: 22, rightDockX: 362 });
    expect(computeTrackBounds(600)).toEqual({ leftDockX: 22, rightDockX: 572 });
    expect(computeTrackBounds(120)).toEqual({ leftDockX: 22, rightDockX: 120 });

    const leftDockX = computeTrackBounds(390).leftDockX;
    expect(leftDockX - LADDER_WIDTH / 2 + LADDER_WIDTH / 2).toBe(leftDockX);

    expect(clampPetX(-50, 390)).toBe(22);
    expect(clampPetX(550, 600)).toBe(550);
    expect(clampPetX(550, 300)).toBe(272);

    expect(computeLadderTopY(844, 180)).toBe(600);
    expect(computeLadderTopY(500, 160)).toBe(276);
    expect(computeLadderTopY(300, 180)).toBe(160);
    expect(computeLadderTopY(NaN)).toBe(600);
  });

  it('scales rest duration with boost clicks and scales jump-off distance with descent speed', () => {
    expect(computeRestDurationSec(0)).toBe(0);
    expect(computeRestDurationSec(-2)).toBe(0);
    expect(computeRestDurationSec(NaN)).toBe(0);
    expect(computeRestDurationSec(1)).toBe(1.6);
    expect(computeRestDurationSec(2)).toBeGreaterThan(computeRestDurationSec(1));
    expect(computeRestDurationSec(4)).toBeGreaterThan(computeRestDurationSec(2));
    expect(computeRestDurationSec(20)).toBeLessThanOrEqual(5.0);

    const slowJump = computeJumpOffParams(160, 480);
    const fastJump = computeJumpOffParams(340, 480);
    expect(fastJump.jumpTriggerY).toBeGreaterThan(slowJump.jumpTriggerY);
    expect(fastJump.vx).toBeGreaterThan(slowJump.vx);
    expect(fastJump.vy).toBeGreaterThan(slowJump.vy);
  });

  it('picks all 7 jump styles without immediate repeats and computes distinct stunt params', () => {
    expect(JUMP_STYLES).toEqual([
      'leap_right',
      'left_wall_super_bounce',
      'pinball_bounce',
      'hover_drop',
      'leaf_sway',
      'drone_head',
      'parachute',
    ]);

    const seen = new Set(
      JUMP_STYLES.map((_, i) => pickJumpStyle(220, (i + 0.25) / JUMP_STYLES.length, null))
    );
    expect(seen.size).toBe(JUMP_STYLES.length);

    for (const style of JUMP_STYLES) {
      expect(
        pickJumpStyle(220, JUMP_STYLES.indexOf(style) / JUMP_STYLES.length, style)
      ).not.toBe(style);
    }

    const leftWall = computeJumpOffParams(200, 480, 'left_wall_super_bounce');
    expect(leftWall.vx).toBeLessThan(0);

    const pinball = computeJumpOffParams(260, 480, 'pinball_bounce');
    expect(pinball.vx).toBeGreaterThan(350);
    expect(pinball.gravity).toBeLessThan(800);

    const drone = computeJumpOffParams(200, 480, 'drone_head');
    expect(drone.initialPhase).toBe('float');
    expect(drone.jumpTriggerY).toBeGreaterThan(computeJumpOffParams(200, 480, 'leap_right').jumpTriggerY);

    const parachute = computeJumpOffParams(200, 480, 'parachute');
    expect(parachute.initialPhase).toBe('arc');
    expect(parachute.jumpTriggerY).toBeGreaterThan(computeJumpOffParams(200, 480, 'leap_right').jumpTriggerY);
  });

  it('partitions crash vs graceful air-save drop actions and plans progressive fall stages', () => {
    expect(DROP_ACTIONS).toHaveLength(7);
    for (const c of CRASH_DROP_ACTIONS) {
      expect(isCrashDropAction(c)).toBe(true);
    }
    for (const safe of ['save_parachute', 'save_drone', 'save_leaf_float', 'save_superhero_land'] as const) {
      expect(isCrashDropAction(safe)).toBe(false);
    }

    const seenDrops = new Set(
      DROP_ACTIONS.map((_, i) => pickDropAction(180, 0, (i + 0.25) / DROP_ACTIONS.length, null))
    );
    expect(seenDrops.size).toBe(DROP_ACTIONS.length);

    for (const a of DROP_ACTIONS) {
      expect(
        pickDropAction(180, 0, DROP_ACTIONS.indexOf(a) / DROP_ACTIONS.length, a)
      ).not.toBe(a);
    }

    // Hard downward fling always picks a crash action
    for (let i = 0; i < 6; i++) {
      expect(isCrashDropAction(pickDropAction(180, -350, i / 6, null))).toBe(true);
    }

    // Low ankle-height release avoids high-altitude chute/drone
    for (let i = 0; i < 4; i++) {
      const low = pickDropAction(25, 0, i / 4, null);
      expect(['heavy_plunge', 'save_superhero_land']).toContain(low);
    }

    // Graceful air-saves never schedule dizzy/teary/bawling crash stages
    expect(computeFallStagePlan(200, 'save_parachute')).toEqual({ dizzySec: 0, tearySec: 0, bawlingSec: 0 });
    expect(computeFallStagePlan(200, 'save_drone')).toEqual({ dizzySec: 0, tearySec: 0, bawlingSec: 0 });

    // Mild crash stops at dizzy -> teary (no bawling)
    const mild = computeFallStagePlan(70, 'heavy_plunge');
    expect(mild.dizzySec).toBeGreaterThan(0);
    expect(mild.tearySec).toBeGreaterThan(0);
    expect(mild.bawlingSec).toBe(0);

    // High crash schedules full dizzy -> teary -> bawling arc
    const severe = computeFallStagePlan(180, 'heavy_plunge');
    expect(severe.dizzySec).toBeGreaterThan(0);
    expect(severe.tearySec).toBeGreaterThan(0);
    expect(severe.bawlingSec).toBeGreaterThan(0);
  });

  it('clamps single-frame dt against background resume spikes', () => {
    expect(clampDt(-1)).toBe(0);
    expect(clampDt(NaN)).toBe(0);
    expect(clampDt(0.016)).toBe(0.016);
    expect(clampDt(12.5)).toBe(0.05);
  });

  it('delivers decoupled task, notification, celebrate, and poke events on petBus', () => {
    const taskFn = vi.fn();
    const notifyFn = vi.fn();
    const celebrateFn = vi.fn();
    const pokeFn = vi.fn();

    petBus.on('task:enqueue', taskFn);
    petBus.on('notify', notifyFn);
    petBus.on('task:celebrate', celebrateFn);
    petBus.on('poke', pokeFn);

    try {
      triggerPetTask({ label: 'seo-guide.md', fileType: 'md', trips: 2 });
      triggerPetNotify({ title: '新快讯', body: '已收到消息通知', fileType: 'msg' });
      triggerPetCelebrate('全部入库!');
      pokePet('unit-test');

      expect(taskFn).toHaveBeenCalledWith({
        label: 'seo-guide.md',
        fileType: 'md',
        trips: 2,
      });
      expect(notifyFn).toHaveBeenCalledWith({
        title: '新快讯',
        body: '已收到消息通知',
        fileType: 'msg',
      });
      expect(celebrateFn).toHaveBeenCalledWith({ text: '全部入库!' });
      expect(pokeFn).toHaveBeenCalledWith({ source: 'unit-test' });
    } finally {
      petBus.off('task:enqueue', taskFn);
      petBus.off('notify', notifyFn);
      petBus.off('task:celebrate', celebrateFn);
      petBus.off('poke', pokeFn);
    }
  });

  it('persists and sanitizes enabled/muted/paused/theme/accessory preferences via storage helpers', async () => {
    await storageRemove(PET_PREFS_STORAGE_KEY);
    expect(isValidPetTheme('moss')).toBe(true);
    expect(isValidPetTheme('soda')).toBe(true);
    expect(isValidPetTheme('unknown')).toBe(false);
    expect(PET_ACCESSORIES).toEqual(['none', 'magic-hat', 'sunglasses', 'bow', 'headphones']);
    for (const id of PET_ACCESSORIES) {
      expect(isValidPetAccessory(id)).toBe(true);
      expect(PET_ACCESSORY_META[id].id).toBe(id);
    }
    expect(isValidPetAccessory('crown')).toBe(false);

    const initial = await loadPetPrefs();
    expect(initial).toEqual(DEFAULT_PET_PREFS);
    expect(initial.enabled).toBe(false);
    expect(initial.accessory).toBe('none');

    // Backward-compatible load when legacy storage lacks accessory
    await storageSet(PET_PREFS_STORAGE_KEY, {
      enabled: true,
      muted: false,
      paused: false,
      theme: 'peach',
    });
    expect(await loadPetPrefs()).toEqual({
      enabled: true,
      muted: false,
      paused: false,
      theme: 'peach',
      accessory: 'none',
    });

    await savePetPrefs({
      enabled: true,
      muted: true,
      paused: true,
      theme: 'soda',
      accessory: 'magic-hat',
    });
    const reloaded = await loadPetPrefs();
    expect(reloaded).toEqual({
      enabled: true,
      muted: true,
      paused: true,
      theme: 'soda',
      accessory: 'magic-hat',
    });

    // Invalid accessory falls back to current accessory
    await savePetPrefs({ accessory: 'invalid-item' as unknown as 'none' });
    expect((await loadPetPrefs()).accessory).toBe('magic-hat');

    await storageRemove(PET_PREFS_STORAGE_KEY);
  });

  it('delivers feed, stunt, and accessory:change events on petBus', () => {
    const feedFn = vi.fn();
    const stuntFn = vi.fn();
    const accFn = vi.fn();

    petBus.on('feed', feedFn);
    petBus.on('stunt', stuntFn);
    petBus.on('accessory:change', accFn);

    try {
      feedPet('cookie');
      triggerPetStunt('backflip');
      changePetAccessory('headphones');

      expect(feedFn).toHaveBeenCalledWith({ snack: 'cookie' });
      expect(stuntFn).toHaveBeenCalledWith({ kind: 'backflip' });
      expect(accFn).toHaveBeenCalledWith({ accessory: 'headphones' });
    } finally {
      petBus.off('feed', feedFn);
      petBus.off('stunt', stuntFn);
      petBus.off('accessory:change', accFn);
    }
  });

  it('selects ecological idle micro-actions by elapsed time without immediate repeats', () => {
    expect(selectIdleAction(-1)).toBeNull();
    expect(selectIdleAction(NaN)).toBeNull();
    expect(selectIdleAction(0.5)).toBeNull();
    expect(selectIdleAction(3.99)).toBeNull();

    const seen = new Set(
      IDLE_MICRO_ACTIONS.map((_, i) =>
        selectIdleAction(6.0, (i + 0.25) / IDLE_MICRO_ACTIONS.length, null)
      )
    );
    expect(seen).toEqual(new Set(IDLE_MICRO_ACTIONS));

    for (const action of IDLE_MICRO_ACTIONS) {
      expect(
        selectIdleAction(6.0, IDLE_MICRO_ACTIONS.indexOf(action) / IDLE_MICRO_ACTIONS.length, action)
      ).not.toBe(action);
    }

    expect(selectIdleAction(14.0)).toBe('sleep');
    expect(selectIdleAction(25.0)).toBe('sleep');
  });

  it('computes ground click combo backflips and excludes mid-air / climbing states', () => {
    expect(isGroundComboEligible('IDLE', 0)).toBe(true);
    expect(isGroundComboEligible('PATROL', 0)).toBe(true);
    expect(isGroundComboEligible('DASH_COAST', 1.5)).toBe(true);
    expect(isGroundComboEligible('WALK_TO_INBOX', 0)).toBe(true);
    expect(isGroundComboEligible('PICK_UP', 0)).toBe(true);

    expect(isGroundComboEligible('IDLE', 10)).toBe(false);
    expect(isGroundComboEligible('IDLE', NaN)).toBe(false);
    expect(isGroundComboEligible('CLIMB_UP', 0)).toBe(false);
    expect(isGroundComboEligible('CLIMB_DOWN', 0)).toBe(false);
    expect(isGroundComboEligible('RESTING', 0)).toBe(false);
    expect(isGroundComboEligible('DRAGGED', 0)).toBe(false);
    expect(isGroundComboEligible('FALLING', 0)).toBe(false);
    expect(isGroundComboEligible('CRYING', 0)).toBe(false);
    expect(isGroundComboEligible('STARTLED', 0)).toBe(false);

    expect(computeGroundClickCombo(1000, 0, 1)).toEqual({ isCombo: false, comboCount: 1 });
    expect(computeGroundClickCombo(1250, 1000, 1, 320)).toEqual({ isCombo: true, comboCount: 2 });
    expect(computeGroundClickCombo(1500, 1250, 2, 320)).toEqual({ isCombo: true, comboCount: 3 });
    expect(computeGroundClickCombo(2000, 1500, 3, 320)).toEqual({ isCombo: false, comboCount: 1 });
  });

  it('computes bottom-zone eye tracking offsets with radial clamping and facing flip compensation', () => {
    // Above bottom zone -> inactive zero
    expect(computeEyeTargetOffset(200, 100, 195, 810, 844, 2.2, 240)).toEqual({
      x: 0,
      y: 0,
      active: false,
    });
    // Non-finite guard
    expect(computeEyeTargetOffset(NaN, 700, 195, 810, 844)).toEqual({
      x: 0,
      y: 0,
      active: false,
    });
    // Inside bottom zone -> active and clamped
    const rightUp = computeEyeTargetOffset(380, 650, 195, 810, 844, 2.2, 240);
    expect(rightUp.active).toBe(true);
    expect(rightUp.x).toBeGreaterThan(0);
    expect(rightUp.y).toBeLessThan(0);
    expect(Math.hypot(rightUp.x, rightUp.y)).toBeLessThanOrEqual(2.2001);

    // scaleX(facing) compensation
    expect(toLocalEyeOffset(1.8, -0.7, 1)).toEqual({ x: 1.8, y: -0.7 });
    expect(toLocalEyeOffset(1.8, -0.7, -1)).toEqual({ x: -1.8, y: -0.7 });
    expect(toLocalEyeOffset(0, 0, -1)).toEqual({ x: 0, y: 0 });
  });

  it('keeps new backflip and feed sound helpers safe when muted or outside browser', () => {
    expect(() => playBackflipSound(1, true)).not.toThrow();
    expect(() => playBackflipSound(4, false)).not.toThrow();
    expect(() => playFeedSound(true)).not.toThrow();
    expect(() => playFeedSound(false)).not.toThrow();
  });

  it('aligns backflip Euler hop landing to >= BACKFLIP_ANIM_DURATION_SEC at 60Hz and 30Hz', () => {
    expect(BACKFLIP_HOP_VY).toBe(240);
    expect(BACKFLIP_GRAVITY).toBe(1000);
    expect(BACKFLIP_ANIM_DURATION_SEC).toBe(0.46);

    for (const hz of [60, 30]) {
      const dt = 1 / hz;
      let y = 0;
      let vy = BACKFLIP_HOP_VY;
      let elapsed = 0;
      let apex = 0;
      let landed = false;

      for (let frame = 0; frame < 120; frame += 1) {
        elapsed += dt;
        vy -= BACKFLIP_GRAVITY * dt;
        y += vy * dt;
        if (y > apex) apex = y;
        if (y <= 0) {
          landed = true;
          break;
        }
      }

      expect(landed).toBe(true);
      expect(apex).toBeGreaterThan(20);
      expect(elapsed).toBeGreaterThanOrEqual(BACKFLIP_ANIM_DURATION_SEC);
      expect(elapsed).toBeLessThan(0.52);
    }
  });

  it('gates dblclick backflip on fresh click-hauls and rejects external or stale hauls', () => {
    expect(FRESH_CLICK_HAUL_MS).toBe(500);

    // External laly-pet:task haul (clickHaulOriginTsMs === 0) must never be hijacked by dblclick
    expect(isFreshClickHaul('WALK_TO_INBOX', 0, 1200)).toBe(false);
    expect(resolveDoubleClickEligibility('WALK_TO_INBOX', 0, false, 0, 1200)).toEqual({
      eligible: false,
      cancelActiveHaul: false,
    });
    expect(resolveDoubleClickEligibility('PICK_UP', 0, false, 0, 1200)).toEqual({
      eligible: false,
      cancelActiveHaul: false,
    });

    // Slow human double-click (380ms <= 500ms) from click-started haul cancels haul & backflips
    expect(isFreshClickHaul('WALK_TO_INBOX', 1000, 1380)).toBe(true);
    expect(resolveDoubleClickEligibility('WALK_TO_INBOX', 0, false, 1000, 1380)).toEqual({
      eligible: true,
      cancelActiveHaul: true,
    });
    expect(resolveDoubleClickEligibility('PICK_UP', 0, false, 1000, 1480)).toEqual({
      eligible: true,
      cancelActiveHaul: true,
    });

    // Stale haul (> 500ms) must not hijack ongoing haul
    expect(isFreshClickHaul('WALK_TO_INBOX', 1000, 1501)).toBe(false);
    expect(resolveDoubleClickEligibility('WALK_TO_INBOX', 0, false, 1000, 1600)).toEqual({
      eligible: false,
      cancelActiveHaul: false,
    });

    // Ground IDLE / PATROL / DASH_COAST and mid-air combo backflips remain eligible
    expect(resolveDoubleClickEligibility('IDLE', 0, false, 0, 1500)).toEqual({
      eligible: true,
      cancelActiveHaul: false,
    });
    expect(resolveDoubleClickEligibility('PATROL', 0, false, 0, 1500)).toEqual({
      eligible: true,
      cancelActiveHaul: false,
    });
    expect(resolveDoubleClickEligibility('DASH_COAST', 1, false, 0, 1500)).toEqual({
      eligible: true,
      cancelActiveHaul: false,
    });
    expect(resolveDoubleClickEligibility('IDLE', 18, true, 0, 1500)).toEqual({
      eligible: true,
      cancelActiveHaul: false,
    });

    // Climbing / falling / dragged / startled / crying are ineligible
    for (const s of [
      'CLIMB_UP',
      'DROP_OFF',
      'RESTING',
      'CLIMB_DOWN',
      'JUMP_OFF',
      'FALLING',
      'DRAGGED',
      'STARTLED',
      'CRYING',
    ] as const) {
      expect(resolveDoubleClickEligibility(s, 0, false, 1000, 1100)).toEqual({
        eligible: false,
        cancelActiveHaul: false,
      });
    }
  });

  it('enforces feed ground reset, stunt state guards, and interrupted task resume invariants', () => {
    // resolveFeedGroundReset blocks DRAGGED and cleanly resets/grounds all other states
    expect(resolveFeedGroundReset('DRAGGED', 120, true, false).allowed).toBe(false);
    expect(resolveFeedGroundReset('STARTLED', 110.5, true, false)).toEqual({
      allowed: true,
      nextState: 'IDLE',
      resetYToZero: true,
      clearActiveTask: true,
      clearBackflip: false,
    });
    expect(resolveFeedGroundReset('CRYING', 0, true, false)).toEqual({
      allowed: true,
      nextState: 'IDLE',
      resetYToZero: false,
      clearActiveTask: true,
      clearBackflip: false,
    });
    expect(resolveFeedGroundReset('CLIMB_UP', 80, true, false)).toEqual({
      allowed: true,
      nextState: 'IDLE',
      resetYToZero: true,
      clearActiveTask: true,
      clearBackflip: false,
    });
    expect(resolveFeedGroundReset('IDLE', 14, false, true)).toEqual({
      allowed: true,
      nextState: 'IDLE',
      resetYToZero: true,
      clearActiveTask: false,
      clearBackflip: true,
    });

    // canStartStuntInState guards ground states, blocks roll/jelly during backflip, rejects invalid kinds
    expect(canStartStuntInState('IDLE', 0, false, 'backflip')).toBe(true);
    expect(canStartStuntInState('PATROL', 0, false, 'roll')).toBe(true);
    expect(canStartStuntInState('DASH_COAST', 1, false, 'jelly')).toBe(true);
    expect(canStartStuntInState('IDLE', 16, true, 'backflip')).toBe(true);
    expect(canStartStuntInState('IDLE', 16, true, 'roll')).toBe(false);
    expect(canStartStuntInState('IDLE', 16, true, 'jelly')).toBe(false);
    expect(canStartStuntInState('IDLE', 16, false, 'backflip')).toBe(false);
    expect(canStartStuntInState('CLIMB_UP', 100, false, 'backflip')).toBe(false);
    expect(canStartStuntInState('FALLING', 60, false, 'roll')).toBe(false);
    expect(canStartStuntInState('STARTLED', 0, false, 'jelly')).toBe(false);
    expect(canStartStuntInState('IDLE', 0, false, 'spin' as unknown as 'backflip')).toBe(false);

    // resolveInterruptedTaskResumeState avoids leaking activeTaskRef into IDLE
    expect(resolveInterruptedTaskResumeState(true)).toBe('WALK_TO_INBOX');
    expect(resolveInterruptedTaskResumeState(false)).toBe('IDLE');

    // CRYING -> STARTLED / DRAGGED interrupt and STARTLED exit drop-visual cleanup helpers
    expect(resolveCryInterruptCleanup(false)).toEqual({
      nextResumeState: 'IDLE',
      clearDropVisuals: true,
    });
    expect(resolveCryInterruptCleanup(true)).toEqual({
      nextResumeState: 'WALK_TO_INBOX',
      clearDropVisuals: true,
    });
    expect(shouldClearDropVisualsOnStartledExit(0, false)).toBe(true);
    expect(shouldClearDropVisualsOnStartledExit(2, false)).toBe(true);
    expect(shouldClearDropVisualsOnStartledExit(120, true)).toBe(true);
    expect(shouldClearDropVisualsOnStartledExit(120, false)).toBe(false);
    expect(shouldClearDropVisualsOnStartledExit(NaN, false)).toBe(true);
  });

  it('persists all 5 PET_ACCESSORIES and sanitizes invalid values via chrome.storage.local mock', async () => {
    const store = new Map<string, unknown>();
    const prevChrome = (globalThis as { chrome?: unknown }).chrome;
    const getMock = vi.fn(async (keys?: string | string[] | Record<string, unknown> | null) => {
      if (Array.isArray(keys)) {
        const out: Record<string, unknown> = {};
        for (const k of keys) {
          if (store.has(k)) out[k] = store.get(k);
        }
        return out;
      }
      if (typeof keys === 'string') {
        return store.has(keys) ? { [keys]: store.get(keys) } : {};
      }
      return Object.fromEntries(store.entries());
    });
    const setMock = vi.fn(async (items: Record<string, unknown>) => {
      for (const [k, v] of Object.entries(items)) {
        store.set(k, v);
      }
    });
    const removeMock = vi.fn(async (keys: string | string[]) => {
      for (const k of Array.isArray(keys) ? keys : [keys]) {
        store.delete(k);
      }
    });

    (globalThis as { chrome?: unknown }).chrome = {
      storage: { local: { get: getMock, set: setMock, remove: removeMock } },
    };

    try {
      await savePetPrefs({
        enabled: true,
        muted: true,
        paused: false,
        theme: 'berry',
        accessory: 'none',
      });

      for (const accessory of PET_ACCESSORIES) {
        await savePetPrefs({ accessory });
        const loaded = await loadPetPrefs();
        expect(loaded).toEqual({
          enabled: true,
          muted: true,
          paused: false,
          theme: 'berry',
          accessory,
        });
      }

      // Corrupt / invalid accessory & theme stored directly in chrome.storage.local sanitize cleanly
      store.set(PET_PREFS_STORAGE_KEY, {
        enabled: true,
        muted: false,
        paused: true,
        theme: 'invalid-theme',
        accessory: 'invalid-hat',
      });
      expect(await loadPetPrefs()).toEqual({
        enabled: true,
        muted: false,
        paused: true,
        theme: DEFAULT_PET_PREFS.theme,
        accessory: 'none',
      });
      expect(setMock).toHaveBeenCalled();
      expect(getMock).toHaveBeenCalled();
    } finally {
      if (prevChrome === undefined) {
        delete (globalThis as { chrome?: unknown }).chrome;
      } else {
        (globalThis as { chrome?: unknown }).chrome = prevChrome;
      }
    }
  });

  it('serializes concurrent savePetPrefs updates without dropping earlier fields', async () => {
    const store = new Map<string, unknown>();
    const prevChrome = (globalThis as { chrome?: unknown }).chrome;
    const getMock = vi.fn(async (keys?: string | string[] | Record<string, unknown> | null) => {
      await new Promise((r) => setTimeout(r, 15));
      if (Array.isArray(keys)) {
        const out: Record<string, unknown> = {};
        for (const k of keys) {
          if (store.has(k)) out[k] = store.get(k);
        }
        return out;
      }
      if (typeof keys === 'string') {
        return store.has(keys) ? { [keys]: store.get(keys) } : {};
      }
      return Object.fromEntries(store.entries());
    });
    const setMock = vi.fn(async (items: Record<string, unknown>) => {
      await new Promise((r) => setTimeout(r, 10));
      for (const [k, v] of Object.entries(items)) {
        store.set(k, v);
      }
    });
    const removeMock = vi.fn(async (keys: string | string[]) => {
      for (const k of Array.isArray(keys) ? keys : [keys]) {
        store.delete(k);
      }
    });

    (globalThis as { chrome?: unknown }).chrome = {
      storage: { local: { get: getMock, set: setMock, remove: removeMock } },
    };

    try {
      await Promise.all([
        savePetPrefs({ enabled: true }),
        savePetPrefs({ theme: 'soda' }),
        savePetPrefs({ accessory: 'headphones' }),
      ]);
      expect(await loadPetPrefs()).toEqual({
        enabled: true,
        muted: false,
        paused: false,
        theme: 'soda',
        accessory: 'headphones',
      });
    } finally {
      if (prevChrome === undefined) {
        delete (globalThis as { chrome?: unknown }).chrome;
      } else {
        (globalThis as { chrome?: unknown }).chrome = prevChrome;
      }
    }
  });

  it('bounds queued pet tasks and prevents notify alerts from stacking endless haul trips', () => {
    expect(MAX_PET_TASK_QUEUE).toBe(2);
    expect(shouldEnqueueNotifyHaul(false, 0, true)).toBe(true);
    expect(shouldEnqueueNotifyHaul(false, 0, undefined)).toBe(true);
    expect(shouldEnqueueNotifyHaul(true, 0, true)).toBe(false);
    expect(shouldEnqueueNotifyHaul(false, 1, true)).toBe(false);
    expect(shouldEnqueueNotifyHaul(false, 0, false)).toBe(false);
  });

  it('filters pet context menu channel shortcuts strictly by enabledTabs', async () => {
    const { getVisiblePetChannelActions } = await import(
      '../src/features/pet-mover/PetContextMenu'
    );

    expect(getVisiblePetChannelActions([])).toEqual({
      actions: [],
      firstGameTab: undefined,
    });

    expect(
      getVisiblePetChannelActions(['deals', 'notes', 'weapon-forge', 'gold-mines'])
    ).toEqual({
      actions: ['deals-must-grab', 'notes', 'mini-game'],
      firstGameTab: 'weapon-forge',
    });

    expect(
      getVisiblePetChannelActions([
        'deals',
        'tab-stash',
        'tab-freezer',
        'notes',
        'bookmarks',
        'subscriptions',
        'wooden-fish',
      ])
    ).toEqual({
      actions: [
        'deals-must-grab',
        'tab-stash',
        'tab-freezer',
        'notes',
        'bookmarks',
        'subscriptions',
        'mini-game',
      ],
      firstGameTab: 'wooden-fish',
    });
  });
});
