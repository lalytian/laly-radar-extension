import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const hookState = {
  cursor: 0,
  slots: [] as unknown[],
  effects: [] as Array<() => unknown>,
  cleanups: [] as Array<() => void>,
};

function resetHooks() {
  for (const c of hookState.cleanups) {
    try {
      c();
    } catch {
      // ignore
    }
  }
  hookState.cursor = 0;
  hookState.slots = [];
  hookState.effects = [];
  hookState.cleanups = [];
}

function beginRender() {
  hookState.cursor = 0;
  hookState.effects = [];
}

function flushEffects() {
  const list = [...hookState.effects];
  hookState.effects = [];
  for (const fn of list) {
    const res = fn();
    if (typeof res === 'function') {
      hookState.cleanups.push(res as () => void);
    }
  }
}

vi.mock('react', async () => {
  const actual = await vi.importActual<typeof import('react')>('react');
  const mocked = {
    ...actual,
    useState: (init: unknown) => {
      const idx = hookState.cursor++;
      if (!(idx in hookState.slots)) {
        hookState.slots[idx] = typeof init === 'function' ? (init as () => unknown)() : init;
      }
      const setState = (next: unknown) => {
        hookState.slots[idx] =
          typeof next === 'function' ? (next as (prev: unknown) => unknown)(hookState.slots[idx]) : next;
      };
      return [hookState.slots[idx], setState];
    },
    useRef: (init: unknown) => {
      const idx = hookState.cursor++;
      if (!(idx in hookState.slots)) {
        hookState.slots[idx] = { current: init };
      }
      return hookState.slots[idx];
    },
    useMemo: (fn: () => unknown) => {
      hookState.cursor++;
      return fn();
    },
    useCallback: (fn: unknown) => {
      hookState.cursor++;
      return fn;
    },
    useEffect: (fn: () => unknown) => {
      hookState.cursor++;
      hookState.effects.push(fn);
    },
    useLayoutEffect: (fn: () => unknown) => {
      hookState.cursor++;
      hookState.effects.push(fn);
    },
    useId: () => `id-${hookState.cursor++}`,
    useSyncExternalStore: <T>(_subscribe: unknown, getSnapshot: () => T) => {
      hookState.cursor++;
      return getSnapshot();
    },
    useDebugValue: () => {},
  };
  return { ...mocked, default: mocked };
});

vi.mock('@floating-ui/react', () => ({
  useFloating: () => ({
    refs: {
      setReference: vi.fn(),
      setFloating: vi.fn(),
      floating: { current: null },
      reference: { current: null },
    },
    floatingStyles: {},
    context: {},
  }),
  autoUpdate: vi.fn(),
  offset: () => ({ name: 'offset' }),
  flip: () => ({ name: 'flip' }),
  shift: () => ({ name: 'shift' }),
}));

import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { GAME_MALL_COPY } from '../../src/features/mini-games/GameMallItems';
import { FORGE_COPY } from '../../src/features/mini-games/forgeCopy';
import { GOLD_MINES_COPY } from '../../src/features/mini-games/goldMinesCopy';
import { FREEZER_COPY } from '../../src/features/tab-freezer/freezerCopy';
import { STASH_COPY } from '../../src/features/tab-stash/stashCopy';
import { BOOKMARKS_COPY } from '../../src/features/browser-bookmarks/bookmarksCopy';
import {
  BookmarkDeleteConfirmModal,
  BookmarkFormModal,
  BookmarkPermissionCard,
} from '../../src/features/browser-bookmarks/BookmarkModals';
import { BookmarkSavePopover } from '../../src/features/browser-bookmarks/BookmarkSavePopover';
import { BookmarkToolbar } from '../../src/features/browser-bookmarks/BookmarkToolbar';
import { BookmarkTreeNode } from '../../src/features/browser-bookmarks/BookmarkTreeNode';
import { BookmarksView } from '../../src/features/browser-bookmarks/BookmarksView';
import { useBookmarksController } from '../../src/features/browser-bookmarks/useBookmarksController';
import type { BookmarkNode, NormalizedBookmarksTree } from '../../src/features/browser-bookmarks/types';
import { StashExportPreview, StashImportModal } from '../../src/features/tab-stash/StashExportModal';
import { StashGroupCard } from '../../src/features/tab-stash/StashGroupCard';
import { useTabStashController } from '../../src/features/tab-stash/useTabStashController';
import type { StashGroup } from '../../src/features/tab-stash/types';
import { PetAerialPropsSvg, PetAccessorySvg } from '../../src/features/pet-mover/PetAccessoryAndPropsSvg';
import { PetParcelBadge, resolvePetAnimClass } from '../../src/features/pet-mover/PetBubbleAndParcel';
import { PetContextMenu } from '../../src/features/pet-mover/PetContextMenu';
import { PetFaceExpressionSvg } from '../../src/features/pet-mover/PetFaceExpressionSvg';
import { PetMoverOverlay } from '../../src/features/pet-mover/PetMoverOverlay';
import { PetSprite } from '../../src/features/pet-mover/PetSprite';
import { PetSpriteSvg } from '../../src/features/pet-mover/PetSpriteSvg';
import {
  enqueuePetTask,
  handlePetDoubleClick,
  handlePetFeedSnack,
  handlePetLeftClick,
  handlePetRightClick,
  triggerPetBackflip,
} from '../../src/features/pet-mover/petActionPlanner';
import {
  beginPetAirRelease,
  endPetDrag,
  movePetDrag,
  startPetDrag,
  stepFallingPhysics,
} from '../../src/features/pet-mover/petDragHaul';
import {
  stepCryingAndStartled,
  stepEyeTracking,
  stepIdleAndPatrol,
} from '../../src/features/pet-mover/petIdleAndStunts';
import {
  stepJumpOffAndCoast,
  stepLadderClimbAndRest,
} from '../../src/features/pet-mover/petJumpAndClimb';
import {
  advancePetPhysicsFrame,
  buildNextPetSnapshot,
  startPetAnimationLoop,
  subscribePetBusEvents,
} from '../../src/features/pet-mover/petPhysicsRunner';
import type { PetVisualSnapshot } from '../../src/features/pet-mover/petPhysicsMath';
import type { PetPhysicsRuntime } from '../../src/features/pet-mover/petPhysicsTypes';
import { DEFAULT_PET_PREFS, PET_THEMES, type DropAction, type JumpStyle } from '../../src/features/pet-mover/types';
import { petBus } from '../../src/features/pet-mover/petBus';
import type { Lang } from '../../src/types/radar';

function triggerElementHandlers(node: unknown, depth = 0): void {
  if (!node || depth > 16) return;
  if (Array.isArray(node)) {
    for (const item of node) triggerElementHandlers(item, depth);
    return;
  }
  if (typeof node !== 'object') return;
  const el = node as { type?: unknown; props?: Record<string, unknown> };
  const props = el.props;
  if (!props) return;

  const syntheticEvent = {
    preventDefault: () => {},
    stopPropagation: () => {},
    currentTarget: {
      value: 'test',
      checked: true,
      contains: () => false,
      focus: () => {},
      blur: () => {},
      closest: () => null,
      parentElement: { querySelector: () => null },
      getBoundingClientRect: () => ({ top: 0, bottom: 30, height: 30 }),
    },
    target: { value: 'test', checked: true, files: [] },
    key: 'Enter',
    clientX: 100,
    clientY: 10,
    dataTransfer: {
      setData: () => {},
      getData: () => 'bm-1',
      effectAllowed: 'move',
      dropEffect: 'move',
      files: [],
      types: [],
    },
  };

  if (typeof el.type === 'string') {
    for (const [k, v] of Object.entries(props)) {
      if (k.startsWith('on') && typeof v === 'function') {
        const res = (v as (e: unknown) => unknown)(syntheticEvent);
        if (res && typeof (res as Promise<unknown>).catch === 'function') {
          void (res as Promise<unknown>).catch(() => {});
        }
      }
    }
  }

  if (typeof el.type === 'function' && (el.type as { name?: string }).name !== 'AnimatePresence') {
    const isClass = Boolean((el.type as { prototype?: { isReactComponent?: unknown } }).prototype?.isReactComponent);
    const rendered = isClass
      ? new (el.type as unknown as new (p: Record<string, unknown>) => { render(): unknown })(props).render()
      : (el.type as (p: Record<string, unknown>) => unknown)(props);
    triggerElementHandlers(rendered, depth + 1);
  }
  if (props.children) {
    triggerElementHandlers(props.children, depth + 1);
  }
}

function createMockPetRuntime(): PetPhysicsRuntime {
  let snap: PetVisualSnapshot = {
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
    ladderCenterX: 22,
    ladderTopY: 320,
    carriedFile: null,
    archivePopTick: 0,
    inboxCount: 0,
    deliveredCount: 0,
    activeNotice: null,
    animSeq: 0,
    animKind: 'bounce',
  };
  const rt: PetPhysicsRuntime = {
    stateRef: { current: 'IDLE' },
    prevStateBeforeInterruptRef: { current: 'IDLE' },
    idleActionRef: { current: null },
    idleElapsedSecRef: { current: 0 },
    idleActionTimerRef: { current: 0 },
    nextMicroActionAtSecRef: { current: 5 },
    lastMicroActionRef: { current: null },
    sleepBubbleCooldownMsRef: { current: 0 },
    rollDirRef: { current: 1 },
    peekTargetXRef: { current: 200 },
    chewMidHeartSentRef: { current: false },
    lastGroundClickTsRef: { current: 0 },
    comboCountRef: { current: 0 },
    clickHaulOriginTsRef: { current: 0 },
    lastBackflipTsRef: { current: 0 },
    backflipActiveRef: { current: false },
    hitboxElRef: { current: null },
    pupilElRef: { current: null },
    pointerPosRef: { current: { x: 180, y: 500, active: true } },
    eyeCurrentRef: { current: { x: 0, y: 0, lastWrittenLocalX: 0, lastWrittenY: 0 } },
    xRef: { current: 220 },
    yRef: { current: 0 },
    vxRef: { current: 0 },
    vyRef: { current: 0 },
    ladderTopYRef: { current: 320 },
    dropPeakYRef: { current: 0 },
    bounceCountRef: { current: 0 },
    tearCooldownMsRef: { current: 0 },
    facingRef: { current: 1 },
    patrolTargetRef: { current: 260 },
    stateTimerRef: { current: 2 },
    boostRemainingMsRef: { current: 0 },
    boostClicksThisTripRef: { current: 0 },
    climbDownSpeedRef: { current: 120 },
    restBreathCooldownMsRef: { current: 0 },
    dustCooldownMsRef: { current: 0 },
    plannedJumpStyleRef: { current: null },
    lastJumpStyleRef: { current: null },
    activeJumpStyleRef: { current: null },
    activeJumpPhaseRef: { current: null },
    jumpGravityRef: { current: 700 },
    jumpElapsedSecRef: { current: 0 },
    jumpFloatStartSecRef: { current: 0 },
    wallBounceCountRef: { current: 0 },
    superBouncedRef: { current: false },
    jumpDriftBiasRef: { current: 0 },
    jumpDistScaleRef: { current: 1 },
    activeDropActionRef: { current: null },
    activeDropPhaseRef: { current: null },
    lastDropActionRef: { current: null },
    fallStageRef: { current: null },
    fallPlanRef: { current: { dizzySec: 0.4, tearySec: 0.4, bawlingSec: 0.4 } },
    dropElapsedSecRef: { current: 0 },
    dropFloatStartSecRef: { current: 0 },
    dropWallHitRef: { current: false },
    dragVelXRef: { current: 0 },
    dragVelYRef: { current: 0 },
    lastDragTsRef: { current: 0 },
    queueRef: { current: [] },
    activeTaskRef: { current: null },
    deliveredRef: { current: 0 },
    archivePopRef: { current: 0 },
    animSeqRef: { current: 0 },
    animKindRef: { current: 'bounce' },
    demoCycleIdxRef: { current: 0 },
    wakeLoopRef: { current: vi.fn() },
    prefsRef: { current: { ...DEFAULT_PET_PREFS, enabled: true, muted: true, paused: false } },
    langRef: { current: 'zh' },
    vfxRef: {
      current: {
        onBurstSpark: vi.fn(),
        onPuffDust: vi.fn(),
        onLandingRing: vi.fn(),
        onFloatText: vi.fn(),
        onShedTears: vi.fn(),
      },
    },
    syncPositionDom: vi.fn(),
    toViewportPoint: (px, py) => ({ vx: px, vy: 580 - py }),
    emitSnap: (noticeOverride) => {
      snap = buildNextPetSnapshot(rt, snap, noticeOverride);
    },
    syncLadderTopY: vi.fn(() => true),
    triggerAnim: (kind) => {
      rt.animKindRef.current = kind;
      rt.animSeqRef.current += 1;
    },
    clearIdleAction: vi.fn(() => {
      const had = rt.idleActionRef.current !== null;
      rt.idleActionRef.current = null;
      return had;
    }),
    enqueueTask: (p) => enqueuePetTask(rt, p),
    triggerBackflip: (combo) => triggerPetBackflip(rt, combo),
    beginAirRelease: (forced) => beginPetAirRelease(rt, forced),
  };
  return rt;
}

describe('Feature views, copy helpers, and pet physics engines coverage', () => {
  beforeEach(() => {
    resetHooks();
  });

  afterEach(() => {
    resetHooks();
    vi.unstubAllGlobals();
  });

  it('invokes all localized copy helpers across mini-games, tab-freezer, tab-stash & bookmarks', () => {
    for (const lang of ['zh', 'en'] as Lang[]) {
      const gm = GAME_MALL_COPY[lang];
      const gmStrings = [
        gm.debtBanner(100, 500),
        gm.lockedPrevTag(2),
        gm.upgradeBtn(100),
        gm.perTap(5),
        gm.critInfo(15, 2),
        gm.critInfo(0, 1),
        gm.sellMinHint(4),
        gm.stockLabel(3),
        gm.buyBlankBtn(50),
        gm.buyTicketBtn(25),
        gm.msgConverted(10),
        gm.msgDeposited(20),
        gm.msgWithdrawn(30),
        gm.msgRepaid(40),
        gm.msgBlankBought('Iron'),
        gm.msgWeaponSold(60),
        gm.msgDailyClaimed(2),
        gm.msgTicketBought('Basic'),
      ];
      for (const s of gmStrings) expect(s.length).toBeGreaterThan(0);

      const fc = FORGE_COPY[lang];
      const fcStrings = [
        fc.enhanceBtn(5),
        fc.forgingBtn(5),
        fc.forgingCastLabel(5, 6),
        fc.fodderStreak(3),
        fc.ticketsCount(4),
        fc.outcomes.success(5, 6),
        fc.outcomes.downgrade(5, 4),
        fc.outcomes.protected(5, 5),
        fc.outcomes.shattered(5, 0),
        fc.greatOutcome(5, 7, true),
        fc.normalToast(6),
        fc.greatToast(7),
        fc.greatSubtitle(7, true),
        fc.fodderOutcome(true, 2),
        fc.fodderOutcome(false, 0),
      ];
      for (const s of fcStrings) expect(s.length).toBeGreaterThan(0);

      const gmc = GOLD_MINES_COPY[lang];
      const gmcStrings = [
        gmc.pinnedLevel(3),
        gmc.nextLevelHint(4, 500),
        gmc.widthCapHint(390, 5, 6, 8, 600),
        gmc.debtBarText(10, 50),
        gmc.cashoutBtn(200, 100),
        gmc.gridInfo(5, 2, 1),
        gmc.shieldBuff(2),
        gmc.mutateBuff(1),
        gmc.banners.playing(3, 5),
        gmc.banners.cashed(200, 100, 100, 2, 5),
        gmc.banners.cleared(300, 100, 200, 3, 10),
        gmc.banners.busted(100, -100, 25),
      ];
      for (const s of gmcStrings) expect(s.length).toBeGreaterThan(0);

      const fr = FREEZER_COPY[lang];
      const frStrings = [
        fr.freezeAllBtn,
        fr.totalLabel(10),
        fr.activeLabel(4),
        fr.frozenLabel(3),
        fr.protectedLabel(2),
        fr.freezeAllCountBtn(3),
        fr.freezeDoneNotice(2, 1),
        fr.wakeDoneNotice(2),
        fr.removeWhitelistTitle('example.com'),
        fr.movedToGroupNotice('Work'),
        fr.selectedSummary(2),
        fr.freezeSelectedBtn(2),
        fr.wakeSelectedBtn(2),
      ];
      for (const s of frStrings) expect(s.length).toBeGreaterThan(0);

      const st = STASH_COPY[lang];
      const stStrings = [
        st.restoreAllBtn,
        st.restoreAllCountBtn(5),
        st.stashDoneNotice(3, 2, 1, false),
        st.importDoneNotice(1, 3, 0, 0),
        st.restoreDoneNotice(2, false),
        st.restoreAllDoneNotice(4, true, 1),
        st.tabUnit(3),
        st.stashedGroupsHeader(2),
        st.groupSelectedSummary(2, 5),
        st.restoreSelectedBtn(2),
        st.stashSelectedBtn(2),
      ];
      for (const s of stStrings) expect(s.length).toBeGreaterThan(0);

      const bm = BOOKMARKS_COPY[lang];
      expect(bm.permTitle.length).toBeGreaterThan(0);
      expect(bm.statsSummary(12, 3)).toContain('12');
      expect(bm.confirmDeleteDesc('Work', 2, 5)).toContain('Work');
    }
    expect(GAME_MALL_COPY.zh.upgradeBtn(100)).toContain('100');
    expect(FORGE_COPY.en.enhanceBtn(5)).toContain('5');
    expect(GOLD_MINES_COPY.zh.pinnedLevel(3)).toContain('3');
  });

  it('exercises petActionPlanner, petIdleAndStunts, petDragHaul, petJumpAndClimb & petPhysicsRunner', () => {
    const rafCallbacks: FrameRequestCallback[] = [];
    vi.stubGlobal('window', {
      innerWidth: 390,
      innerHeight: 620,
      setTimeout: globalThis.setTimeout.bind(globalThis),
      clearTimeout: globalThis.clearTimeout.bind(globalThis),
      requestAnimationFrame: (cb: FrameRequestCallback) => {
        rafCallbacks.push(cb);
        return rafCallbacks.length;
      },
      cancelAnimationFrame: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    });
    vi.stubGlobal('document', {
      visibilityState: 'visible',
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    });
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      rafCallbacks.push(cb);
      return rafCallbacks.length;
    });
    vi.stubGlobal('cancelAnimationFrame', vi.fn());

    const rt = createMockPetRuntime();
    enqueuePetTask(rt, { id: 't1', label: 'note.md', fileType: 'md', trips: 2 });
    enqueuePetTask(rt, { id: 't2', label: 'feed.json', fileType: 'json', trips: 1 });

    // Ladder climb & rest transitions
    rt.xRef.current = 30;
    rt.stateRef.current = 'WALK_TO_INBOX';
    stepLadderClimbAndRest(rt, 'WALK_TO_INBOX', 0.2, 24, 300);
    expect(rt.xRef.current).toBeLessThanOrEqual(30);
    stepLadderClimbAndRest(rt, 'PICK_UP', 0.4, 24, 300);
    rt.boostRemainingMsRef.current = 1000;
    stepLadderClimbAndRest(rt, 'CLIMB_UP', 3.0, 24, 300);
    expect(rt.yRef.current).toBeGreaterThan(0);
    stepLadderClimbAndRest(rt, 'DROP_OFF', 0.5, 24, 300);
    expect(rt.deliveredRef.current).toBeGreaterThanOrEqual(1);
    rt.stateTimerRef.current = 0.05;
    stepLadderClimbAndRest(rt, 'RESTING', 0.1, 24, 300);
    rt.yRef.current = 100;
    stepLadderClimbAndRest(rt, 'CLIMB_DOWN', 1.0, 24, 300);
    expect(rt.yRef.current).toBeLessThan(100);

    // Jump styles & DASH_COAST
    const jumpStyles: JumpStyle[] = [
      'hover_drop',
      'leaf_sway',
      'drone_head',
      'parachute',
      'pinball_bounce',
      'leap_right',
      'left_wall_super_bounce',
    ];
    let anyJumpMoved = false;
    for (const style of jumpStyles) {
      rt.stateRef.current = 'JUMP_OFF';
      rt.activeJumpStyleRef.current = style;
      rt.activeJumpPhaseRef.current = 'arc';
      rt.xRef.current = 30;
      rt.yRef.current = 200;
      rt.vxRef.current = 140;
      rt.vyRef.current = 120;
      rt.jumpElapsedSecRef.current = 0;
      for (let i = 0; i < 6; i++) {
        stepJumpOffAndCoast(rt, 'JUMP_OFF', 0.25, 390, 24, 366);
      }
      if (rt.xRef.current !== 30 || rt.yRef.current !== 200) anyJumpMoved = true;
    }
    expect(anyJumpMoved).toBe(true);
    rt.stateRef.current = 'DASH_COAST';
    rt.vxRef.current = 200;
    const preDashX = rt.xRef.current;
    stepJumpOffAndCoast(rt, 'DASH_COAST', 0.2, 390, 24, 366);
    expect(rt.xRef.current).toBeGreaterThan(preDashX);

    // Drag & air drop actions
    const dropActions: DropAction[] = [
      'save_parachute',
      'save_drone',
      'save_leaf_float',
      'save_superhero_land',
      'heavy_plunge',
      'tumble_crash',
      'wall_slam_fall',
    ];
    let anyDropLanded = false;
    for (const action of dropActions) {
      startPetDrag(rt);
      expect(rt.stateRef.current).toBe('DRAGGED');
      movePetDrag(rt, 240, 250);
      expect(rt.xRef.current).toBeGreaterThan(0);
      beginPetAirRelease(rt, action);
      expect(rt.stateRef.current).toBe('FALLING');
      for (let i = 0; i < 6; i++) {
        stepFallingPhysics(rt, 0.25, 390, 24, 366);
      }
      if (rt.yRef.current <= 0 || (rt.stateRef.current as string) !== 'FALLING') anyDropLanded = true;
      endPetDrag(rt);
    }
    expect(anyDropLanded).toBe(true);
    expect(rt.vfxRef.current.onLandingRing).toHaveBeenCalled();

    // Idle, Patrol, Crying, Startled, Eye tracking
    rt.stateRef.current = 'CRYING';
    rt.fallStageRef.current = 'dizzy';
    rt.stateTimerRef.current = 0;
    stepCryingAndStartled(rt, 'CRYING', 0.1, 24);
    stepCryingAndStartled(rt, 'CRYING', 0.5, 24);
    expect(rt.fallStageRef.current).toBe('teary');
    rt.stateRef.current = 'STARTLED';
    rt.stateTimerRef.current = 0;
    stepCryingAndStartled(rt, 'STARTLED', 0.2, 24);
    expect(rt.stateTimerRef.current).toBeGreaterThan(0);

    rt.stateRef.current = 'IDLE';
    rt.idleElapsedSecRef.current = 10;
    rt.nextMicroActionAtSecRef.current = 1;
    stepIdleAndPatrol(rt, 'IDLE', 0.2, 390, 24, 366);
    rt.stateRef.current = 'PATROL';
    rt.patrolTargetRef.current = 300;
    rt.xRef.current = 150;
    rt.stateTimerRef.current = 0.05;
    stepIdleAndPatrol(rt, 'PATROL', 0.2, 390, 24, 366);
    expect(rt.xRef.current).not.toBe(150);

    rt.boostRemainingMsRef.current = 0;
    rt.idleActionRef.current = null;
    const pupilStyle = { transform: '' };
    rt.pupilElRef.current = { style: pupilStyle } as unknown as SVGGElement;
    rt.hitboxElRef.current = {
      getBoundingClientRect: () => ({ left: 100, top: 450, width: 40, height: 40 }),
    } as unknown as HTMLDivElement;
    rt.pointerPosRef.current = { x: 260, y: 400, active: true };
    stepEyeTracking(rt, 'IDLE', 0.1);
    expect(pupilStyle.transform).toContain('translate3d(');

    // Click, feed, backflip, double click, right click
    rt.stateRef.current = 'IDLE';
    rt.yRef.current = 0;
    handlePetLeftClick(rt);
    handlePetFeedSnack(rt, 'cookie');
    expect(rt.vfxRef.current.onFloatText).toHaveBeenCalled();
    triggerPetBackflip(rt, 2);
    expect(rt.animKindRef.current).toBe('backflip');
    handlePetDoubleClick(rt);
    handlePetRightClick(rt);

    // Runner & bus
    const showNoticeSpy = vi.fn();
    const unsubBus = subscribePetBusEvents(rt, {
      showNotice: showNoticeSpy,
      enqueueTask: (p) => enqueuePetTask(rt, p),
      handleLeftClick: () => handlePetLeftClick(rt),
      handleFeedSnack: (s) => handlePetFeedSnack(rt, s),
      onAccessoryChangeRef: { current: vi.fn() },
    });
    petBus.emit('task:enqueue', { id: 'bus-1', label: 'bus.md', fileType: 'md' });
    expect(rt.queueRef.current.some((t) => t.id === 'bus-1') || rt.activeTaskRef.current?.id === 'bus-1').toBe(true);
    petBus.emit('task:celebrate', { text: 'Yay!' });
    petBus.emit('notify', { id: 'n1', title: 'Alert', triggerHaul: true });
    expect(showNoticeSpy).toHaveBeenCalledWith(expect.objectContaining({ id: 'n1', title: 'Alert' }));
    petBus.emit('feed', { snack: 'fish' });
    petBus.emit('stunt', { kind: 'roll' });
    petBus.emit('stunt', { kind: 'jelly' });
    advancePetPhysicsFrame(rt, 0.016);
    const stopLoop = startPetAnimationLoop(rt);
    expect(rafCallbacks.length).toBeGreaterThan(0);
    rafCallbacks[0](performance.now() + 16);
    expect(rt.syncPositionDom).toHaveBeenCalled();
    stopLoop();
    unsubBus();
  });

  it('renders PetMover SVG & overlay components cleanly across states', async () => {
    vi.stubGlobal('window', {
      innerWidth: 390,
      innerHeight: 620,
      setTimeout: globalThis.setTimeout.bind(globalThis),
      clearTimeout: globalThis.clearTimeout.bind(globalThis),
      requestAnimationFrame: vi.fn(() => 1),
      cancelAnimationFrame: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    });
    vi.stubGlobal('document', {
      visibilityState: 'visible',
      querySelector: vi.fn(() => null),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    });
    vi.stubGlobal('chrome', {
      runtime: { getManifest: () => ({ version: '1.1.1' }) },
      storage: { local: { get: vi.fn(async () => ({})), set: vi.fn(async () => {}) } },
    });

    const palette = PET_THEMES.moss;
    expect(
      resolvePetAnimClass({
        state: 'CLIMB_UP',
        idleAction: null,
        boosted: true,
        jumpStyle: null,
        jumpPhase: null,
        dropAction: null,
        dropPhase: null,
        fallStage: null,
      })
    ).toBeTruthy();

    for (const acc of ['none', 'magic-hat', 'sunglasses', 'bow', 'headphones'] as const) {
      expect(
        renderToStaticMarkup(
          React.createElement(
            'svg',
            null,
            React.createElement(PetAccessorySvg, { accessory: acc }),
            React.createElement(PetAerialPropsSvg, { showDroneProp: true, showParachuteProp: true, palette }),
            React.createElement(PetFaceExpressionSvg, {
              state: 'CRYING',
              idleAction: null,
              fallStage: 'bawling',
              palette,
              isStartled: false,
              isCrying: true,
              isResting: false,
              isFloatingStunt: false,
              isBoostedExcited: false,
              isDragged: false,
            })
          )
        )
      ).toContain('<svg');
    }

    expect(
      renderToStaticMarkup(
        React.createElement(PetParcelBadge, {
          carriedFile: { label: 'deals.json', fileType: 'json' },
          facing: 1,
          isStartled: false,
          isMoving: true,
        })
      )
    ).toContain('JSON');

    expect(
      renderToStaticMarkup(
        React.createElement(PetSprite, {
          state: 'JUMP_OFF',
          idleAction: null,
          facing: 1,
          theme: 'soda',
          accessory: 'magic-hat',
          boosted: true,
          carriedFile: { label: 'a.md', fileType: 'md' },
          jumpStyle: 'parachute',
          jumpPhase: 'float',
          animSeq: 1,
          animKind: 'bounce',
        })
      )
    ).toContain('<svg');

    expect(
      renderToStaticMarkup(
        React.createElement(PetSpriteSvg, {
          gradId: 'g1',
          facing: -1,
          state: 'IDLE',
          idleAction: 'sleep',
          fallStage: null,
          accessory: 'bow',
          palette,
          showDroneProp: false,
          showParachuteProp: false,
          isStartled: false,
          isCrying: false,
          isResting: false,
          isFloatingStunt: false,
          isBoostedExcited: false,
          isDragged: false,
          isClimbing: false,
          isMoving: false,
        })
      )
    ).toContain('<svg');

    resetHooks();
    const menuSpies = {
      onClose: vi.fn(),
      onTestHaul: vi.fn(),
      onPlayStunt: vi.fn(),
      onOpenNotifications: vi.fn(),
      onChannelAction: vi.fn(),
      onFeedSnack: vi.fn(),
      onTogglePause: vi.fn(),
      onToggleMute: vi.fn(),
      onSelectTheme: vi.fn(),
      onSelectAccessory: vi.fn(),
      onHidePet: vi.fn(),
    };
    const menuEl = PetContextMenu({
      open: true,
      anchorEl: { getBoundingClientRect: () => ({ top: 100, left: 100, right: 150, bottom: 150, width: 50, height: 50 }) } as unknown as HTMLElement,
      lang: 'zh',
      prefs: DEFAULT_PET_PREFS,
      deliveredCount: 5,
      enabledTabs: ['deals', 'tab-stash', 'tab-freezer', 'notes', 'bookmarks', 'subscriptions', 'wooden-fish'],
      unreadNotifCount: 2,
      ...menuSpies,
    });
    triggerElementHandlers(menuEl);
    expect(menuSpies.onFeedSnack).toHaveBeenCalled();
    expect(menuSpies.onTogglePause).toHaveBeenCalledTimes(1);
    expect(renderToStaticMarkup(menuEl as React.ReactElement)).toContain('2');

    resetHooks();
    beginRender();
    const overlayProps = {
      lang: 'zh' as Lang,
      enabledTabs: ['deals', 'notes'] as import('../../src/types/radar').MainTabId[],
      unreadNotifCount: 1,
      onDisable: vi.fn(),
      onRefreshCurrent: vi.fn(),
      onOpenNotifications: vi.fn(),
      onChannelAction: vi.fn(),
      onNoticeClick: vi.fn(),
    };
    const overlayFn = (
      PetMoverOverlay as unknown as { type: (p: typeof overlayProps) => React.ReactNode }
    ).type;
    overlayFn(overlayProps);
    flushEffects();
    await new Promise((r) => setTimeout(r, 20));
    beginRender();
    const overlayEl = overlayFn(overlayProps);
    triggerElementHandlers(overlayEl);
    expect(overlayEl).toBeTruthy();
    expect(JSON.stringify(overlayEl)).toContain('pet-hitbox');
  });

  it('exercises browser-bookmarks & tab-stash controllers + interactive JSX trees', async () => {
    const bmListeners: Array<() => void> = [];
    const storageMap = new Map<string, unknown>();
    vi.stubGlobal('window', {
      innerWidth: 400,
      innerHeight: 600,
      setTimeout: globalThis.setTimeout.bind(globalThis),
      clearTimeout: globalThis.clearTimeout.bind(globalThis),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    });
    vi.stubGlobal('document', {
      visibilityState: 'visible',
      createElement: () => ({ href: '', download: '', click: vi.fn(), remove: vi.fn() }),
      body: { appendChild: vi.fn() },
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    });
    vi.stubGlobal('navigator', {
      clipboard: { writeText: vi.fn(async () => {}) },
    });
    vi.stubGlobal('chrome', {
      runtime: { getManifest: () => ({ version: '1.1.1' }) },
      permissions: {
        contains: vi.fn(async () => true),
        request: vi.fn(async () => true),
        onAdded: { addListener: vi.fn(), removeListener: vi.fn() },
        onRemoved: { addListener: vi.fn(), removeListener: vi.fn() },
      },
      storage: {
        local: {
          get: vi.fn(async (k: string | string[]) => {
            const out: Record<string, unknown> = {};
            for (const key of Array.isArray(k) ? k : [k]) {
              if (storageMap.has(key)) out[key] = storageMap.get(key);
            }
            return out;
          }),
          set: vi.fn(async (items: Record<string, unknown>) => {
            for (const [k, v] of Object.entries(items)) storageMap.set(k, v);
          }),
        },
        onChanged: { addListener: vi.fn(), removeListener: vi.fn() },
      },
      bookmarks: {
        getTree: vi.fn(async () => [
          {
            id: '0',
            title: '',
            children: [
              {
                id: '1',
                parentId: '0',
                title: 'Bookmarks Bar',
                children: [
                  { id: '10', parentId: '1', title: 'Laly', url: 'https://lalyvip.com' },
                ],
              },
            ],
          },
        ]),
        create: vi.fn(async (item: { parentId?: string; title?: string; url?: string }) => ({
          id: '99',
          parentId: item.parentId ?? '1',
          title: item.title ?? 'New',
          url: item.url,
        })),
        update: vi.fn(async () => ({})),
        move: vi.fn(async () => ({})),
        remove: vi.fn(async () => {}),
        removeTree: vi.fn(async () => {}),
        onCreated: { addListener: (fn: () => void) => bmListeners.push(fn), removeListener: vi.fn() },
        onRemoved: { addListener: vi.fn(), removeListener: vi.fn() },
        onChanged: { addListener: vi.fn(), removeListener: vi.fn() },
        onMoved: { addListener: vi.fn(), removeListener: vi.fn() },
      },
      tabs: {
        query: vi.fn(async () => [
          { id: 1, windowId: 1, index: 0, title: 'Tab 1', url: 'https://lalyvip.com', active: true, pinned: false, audible: false, discarded: false, groupId: -1 },
        ]),
        remove: vi.fn(async () => {}),
        create: vi.fn(async () => ({ id: 2 })),
      },
      tabGroups: {
        query: vi.fn(async () => []),
      },
    });

    beginRender();
    useBookmarksController('zh');
    flushEffects();
    await new Promise((r) => setTimeout(r, 20));
    beginRender();
    const bmCtrl = useBookmarksController('zh');
    flushEffects();
    await new Promise((r) => setTimeout(r, 20));
    await bmCtrl.handleGrantPermissions();
    bmCtrl.openCreateBookmark('1');
    bmCtrl.openCreateFolder('1');
    bmCtrl.handleToggleCollapse('1');
    bmCtrl.handleTogglePin('10');
    bmCtrl.handleSelectAllFolders();
    bmCtrl.handleToggleFolderFilter('1');
    expect(storageMap.size).toBeGreaterThan(0);
    expect((chrome as unknown as { bookmarks: { getTree: ReturnType<typeof vi.fn> } }).bookmarks.getTree).toHaveBeenCalled();

    const sampleLeaf: BookmarkNode = {
      id: '10',
      parentId: '1',
      title: 'Laly',
      url: 'https://lalyvip.com',
      isFolder: false,
      index: 0,
      children: [],
      unmodifiable: false,
      depth: 1,
      childCount: 0,
      bookmarkCount: 0,
    };
    const sampleFolderNode: BookmarkNode = {
      id: '1',
      parentId: '0',
      title: 'Bookmarks Bar',
      isFolder: true,
      index: 0,
      children: [sampleLeaf],
      unmodifiable: false,
      depth: 0,
      childCount: 1,
      bookmarkCount: 1,
    };
    const sampleFolderMeta = {
      id: '1',
      title: 'Bookmarks Bar',
      pathLabel: 'Bookmarks Bar',
      parentId: '0',
      depth: 0,
      childCount: 1,
      bookmarkCount: 1,
      modifiable: true,
    };
    const sampleTree: NormalizedBookmarksTree = {
      roots: [sampleFolderNode],
      byId: new Map([['1', sampleFolderNode], ['10', sampleLeaf]]),
      flatBookmarks: [sampleLeaf],
      flatFolders: [sampleFolderNode],
      folders: [sampleFolderMeta],
      totalBookmarks: 1,
      totalFolders: 1,
    };

    const bmCopy = BOOKMARKS_COPY.zh;
    const onGrant = vi.fn();
    const permCardEl = BookmarkPermissionCard({ copy: bmCopy, grantBusy: false, permError: 'Err', onGrant });
    triggerElementHandlers(permCardEl);
    expect(onGrant).toHaveBeenCalledTimes(1);

    const formSpies = { onChange: vi.fn(), onClose: vi.fn(), onSubmit: vi.fn() };
    const formModalEl = BookmarkFormModal({
      copy: bmCopy,
      formState: { mode: 'create-bookmark', title: 'Test', url: 'https://test.com', parentId: '1' },
      formBusy: false,
      formError: 'Err',
      creatableFolders: sampleTree.folders,
      ...formSpies,
    });
    triggerElementHandlers(formModalEl);
    expect(formSpies.onChange).toHaveBeenCalled();
    expect(formSpies.onSubmit).toHaveBeenCalledTimes(1);

    const delSpies = { onClose: vi.fn(), onConfirm: vi.fn() };
    const delModalEl = BookmarkDeleteConfirmModal({
      copy: bmCopy,
      deleteConfirm: { id: '1', title: 'Bookmarks Bar', childCount: 1, bookmarkCount: 1 },
      deleteBusy: false,
      ...delSpies,
    });
    triggerElementHandlers(delModalEl);
    expect(delSpies.onConfirm).toHaveBeenCalledTimes(1);
    expect(delSpies.onClose).toHaveBeenCalled();

    const toolbarSpies = {
      onSearchChange: vi.fn(),
      onTogglePin: vi.fn(),
      onOpenCreateBookmark: vi.fn(),
      onOpenCreateFolder: vi.fn(),
      onSelectAllFolders: vi.fn(),
      onToggleFolderFilter: vi.fn(),
    };
    const toolbarEl = BookmarkToolbar({
      copy: bmCopy,
      tree: sampleTree,
      pinnedItems: sampleFolderNode.children,
      hasFaviconPermission: true,
      selectedFolderIds: ['1'],
      searchQuery: 'laly',
      ...toolbarSpies,
    });
    triggerElementHandlers(toolbarEl);
    expect(toolbarSpies.onOpenCreateBookmark).toHaveBeenCalledTimes(1);
    expect(toolbarSpies.onSearchChange).toHaveBeenCalled();

    const treeSpies = {
      onToggleLalyFavorite: vi.fn(),
      onToggleCollapse: vi.fn(),
      onTogglePin: vi.fn(),
      onOpenCreateBookmark: vi.fn(),
      onOpenEditNode: vi.fn(),
      onRequestDelete: vi.fn(),
      onRowDragStart: vi.fn(),
      onRowDragOver: vi.fn(),
      onRowDragLeave: vi.fn(),
      onRowDragEnd: vi.fn(),
      onRowDrop: vi.fn(),
    };
    const treeNodeEl = BookmarkTreeNode({
      node: sampleFolderNode,
      depth: 0,
      copy: bmCopy,
      hasFaviconPermission: true,
      isSearching: false,
      searchExpandedSet: new Set(['1']),
      collapsedSet: new Set<string>(),
      pinnedSet: new Set(['10']),
      draggedId: null,
      dropTarget: { id: '1', position: 'inside' },
      favoritedUrlSet: new Set(['https://lalyvip.com']),
      ...treeSpies,
    });
    triggerElementHandlers(treeNodeEl);
    expect(treeSpies.onToggleCollapse).toHaveBeenCalledWith('1');
    expect(treeSpies.onToggleLalyFavorite).toHaveBeenCalled();

    const popoverHtml = renderToStaticMarkup(
      React.createElement(BookmarkSavePopover, {
        lang: 'zh',
        open: true,
        target: { title: 'Laly', url: 'https://lalyvip.com' },
        alreadyInLalyFavorites: true,
        onClose: vi.fn(),
        onSaveToLalyFavorite: vi.fn(),
        onSaved: vi.fn(),
      })
    );
    expect(popoverHtml).toContain('data-testid="bookmark-save-popover"');
    expect(popoverHtml).toContain('收藏到浏览器书签');

    resetHooks();
    beginRender();
    const bmViewHtml = renderToStaticMarkup(React.createElement(BookmarksView, { lang: 'zh' }));
    expect(bmViewHtml).toContain('div');

    // Tab stash controller + components
    resetHooks();
    beginRender();
    const stashGroup: StashGroup = {
      id: 'g1',
      name: 'Work Tabs',
      createdAt: Date.now(),
      locked: false,
      tabs: [{ id: 'it-1', title: 'Laly', url: 'https://lalyvip.com', favIconUrl: '', stashedAt: Date.now() }],
    };
    const stashCtrl = useTabStashController({
      lang: 'zh',
      isActive: true,
      initialPermState: { checked: true, tabs: true, tabGroups: true, granted: true, error: null },
      initialGroups: [stashGroup],
      initialOpenTabs: [
        { id: 1, title: 'Tab 1', url: 'https://lalyvip.com', active: true, favIconUrl: '' },
      ],
    });
    flushEffects();
    await stashCtrl.handleGrant();
    await stashCtrl.handleStash('all');
    await stashCtrl.stashSpecificTabIds([1]);
    await stashCtrl.handleTogglePref({ removeOnRestore: true });
    await stashCtrl.handleExport('text');
    await stashCtrl.handleSubmitImport('https://example.com | Example');
    stashCtrl.handleRestoreAll();
    stashCtrl.handleRestoreGroup('g1');
    stashCtrl.handleRestoreItem('g1', 'it-1');
    stashCtrl.handleToggleLock('g1');
    stashCtrl.handleCommitRename('g1', 'Renamed');
    stashCtrl.handleDeleteGroup('g1');
    stashCtrl.handleDeleteItem('g1', 'it-1');
    expect((chrome as unknown as { storage: { local: { set: ReturnType<typeof vi.fn> } } }).storage.local.set).toHaveBeenCalled();

    const stashCopy = STASH_COPY.zh;
    const exportSpies = { onDownload: vi.fn(), onClose: vi.fn() };
    const exportPrevEl = StashExportPreview({
      copy: stashCopy,
      exportPreview: { format: 'json', content: '[]' },
      ...exportSpies,
    });
    triggerElementHandlers(exportPrevEl);
    expect(exportSpies.onDownload).toHaveBeenCalledTimes(1);
    expect(exportSpies.onClose).toHaveBeenCalledTimes(1);

    const importSpies = { onClose: vi.fn(), onSubmitImport: vi.fn(async () => ({ ok: true })) };
    const importModEl = StashImportModal({
      lang: 'zh',
      copy: stashCopy,
      ...importSpies,
    });
    triggerElementHandlers(importModEl);
    expect(importSpies.onSubmitImport).toHaveBeenCalled();

    const groupCardSpies = {
      onToggleExpand: vi.fn(),
      onRestoreGroup: vi.fn(),
      onToggleLock: vi.fn(),
      onCommitRename: vi.fn(),
      onDeleteGroup: vi.fn(),
      onToggleItemSelect: vi.fn(),
      onSelectAllGroupItems: vi.fn(),
      onClearGroupSelection: vi.fn(),
      onRestoreSelectedItems: vi.fn(),
      onRestoreItem: vi.fn(),
      onBookmarkItem: vi.fn(),
      onDeleteItem: vi.fn(),
    };
    const groupCardEl = StashGroupCard({
      group: stashGroup,
      lang: 'zh',
      copy: stashCopy,
      isGroupExpanded: true,
      multiSelectMode: true,
      groupSelectedIds: ['it-1'],
      ...groupCardSpies,
    });
    triggerElementHandlers(groupCardEl);
    expect(groupCardSpies.onRestoreGroup).toHaveBeenCalledTimes(1);
    expect(groupCardSpies.onToggleLock).toHaveBeenCalledTimes(1);
    expect(renderToStaticMarkup(groupCardEl as React.ReactElement)).toContain('Work Tabs');
  });
});
