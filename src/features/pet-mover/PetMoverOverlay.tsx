import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Inbox, Package } from 'lucide-react';
import type { Lang } from '../../types/radar';
import { PetContextMenu, type PetChannelActionId } from './PetContextMenu';
import { PetSprite } from './PetSprite';
import { triggerPetCelebrate, triggerPetStunt, triggerPetTask } from './petBus';
import {
  DEFAULT_PET_PREFS,
  isValidPetAccessory,
  isValidPetTheme,
  loadPetPrefs,
  savePetPrefs,
  type PetAccessoryId,
  type PetPrefs,
  type PetStuntKind,
  type PetThemeId,
} from './types';
import { LADDER_WIDTH, usePetPhysics } from './usePetPhysics';
import { usePetVfxCanvas } from './usePetVfxCanvas';

const STUNT_CYCLE: readonly PetStuntKind[] = ['backflip', 'jelly', 'roll'];

interface PetMoverOverlayProps {
  lang: Lang;
  enabledTabs?: readonly string[];
  unreadNotifCount?: number;
  onDisable?: () => void;
  onRefreshCurrent?: () => void;
  onOpenNotifications?: () => void;
  onChannelAction?: (action: PetChannelActionId, targetTab?: string) => void;
  onNoticeClick?: (notice: { targetTab?: string; notifIds?: string[] }) => void;
}

export const PetMoverOverlay: React.FC<PetMoverOverlayProps> = React.memo(
  ({
    lang,
    enabledTabs = [],
    unreadNotifCount = 0,
    onDisable,
    onRefreshCurrent,
    onOpenNotifications,
    onChannelAction,
    onNoticeClick,
  }) => {
  const renderCountRef = useRef<number>(0);
  renderCountRef.current += 1;
  const [prefs, setPrefs] = useState<PetPrefs>(() => ({ ...DEFAULT_PET_PREFS, enabled: true }));
  const [prefsReady, setPrefsReady] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const stuntIdxRef = useRef(0);

  const hitboxRef = useRef<HTMLDivElement | null>(null);
  const dragSessionRef = useRef<{
    pointerId: number;
    startClientX: number;
    startClientY: number;
    startPetX: number;
    startPetY: number;
    lifted: boolean;
    holdTimer: number | null;
  } | null>(null);

  useEffect(() => {
    let alive = true;
    void loadPetPrefs().then((loaded) => {
      if (!alive) return;
      setPrefs({ ...loaded, enabled: true });
      setPrefsReady(true);
    });
    return () => {
      alive = false;
    };
  }, []);

  const updatePrefs = useCallback(
    (partial: Partial<PetPrefs>) => {
      setPrefs((prev) => {
        const sanitized: Partial<PetPrefs> = { ...partial };
        if ('accessory' in partial && !isValidPetAccessory(partial.accessory)) {
          delete sanitized.accessory;
        }
        if ('theme' in partial && !isValidPetTheme(partial.theme)) {
          delete sanitized.theme;
        }
        const next = { ...prev, ...sanitized, enabled: true };
        void savePetPrefs(next);
        return next;
      });
    },
    []
  );

  const { canvasRef, burstSpark, puffDust, landingRing, floatText, shedTears } =
    usePetVfxCanvas(prefsReady && prefs.enabled);

  const {
    snapshot,
    bindHitboxEl,
    bindPupilEl,
    getPosition,
    dismissNotice,
    handleLeftClick,
    handleDoubleClick,
    handleRightClick,
    handleFeedSnack,
    startDrag,
    moveDrag,
    endDrag,
  } = usePetPhysics({
    lang,
    prefs: prefsReady ? prefs : { ...DEFAULT_PET_PREFS, enabled: false },
    onBurstSpark: (x, y, colors, shapes) => burstSpark(x, y, { count: 10, colors, shapes }),
    onPuffDust: puffDust,
    onLandingRing: landingRing,
    onFloatText: floatText,
    onShedTears: shedTears,
    onAccessoryChange: (accessory: PetAccessoryId) => updatePrefs({ accessory }),
  });

  const setHitboxNode = useCallback(
    (el: HTMLDivElement | null) => {
      hitboxRef.current = el;
      bindHitboxEl(el);
    },
    [bindHitboxEl]
  );

  const ladderRungs = useMemo(() => {
    const count = Math.max(4, Math.floor(snapshot.ladderTopY / 22));
    const ys: number[] = [];
    for (let idx = 0; idx < count; idx += 1) {
      const ry = 10 + idx * 22;
      if (ry <= snapshot.ladderTopY + 8) {
        ys.push(ry);
      }
    }
    return ys;
  }, [snapshot.ladderTopY]);

  const handleScanCurrent = useCallback(() => {
    onRefreshCurrent?.();
    triggerPetTask({
      trips: 1,
      jumpStyle: 'leap_right',
      label: lang === 'zh' ? '巡检刷新' : 'Feed Scan',
      fileType: 'msg',
    });
  }, [lang, onRefreshCurrent]);

  const handlePlayStunt = useCallback(() => {
    const kind = STUNT_CYCLE[stuntIdxRef.current % STUNT_CYCLE.length];
    stuntIdxRef.current += 1;
    triggerPetStunt(kind);
    triggerPetCelebrate(
      lang === 'zh'
        ? kind === 'backflip'
          ? '后空翻!'
          : kind === 'jelly'
            ? 'QQ 弹!'
            : '打个滚!'
        : kind === 'backflip'
          ? 'Flip!'
          : kind === 'jelly'
            ? 'Boing!'
            : 'Roll!'
    );
  }, [lang]);

  const clearDragSession = useCallback(() => {
    const sess = dragSessionRef.current;
    if (sess?.holdTimer !== null && sess?.holdTimer !== undefined) {
      window.clearTimeout(sess.holdTimer);
    }
    dragSessionRef.current = null;
  }, []);

  useEffect(() => clearDragSession, [clearDragSession]);

  const onHitboxPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || !prefs.enabled) return;
    e.stopPropagation();
    const el = e.currentTarget;
    el.setPointerCapture?.(e.pointerId);

    clearDragSession();
    const startClientX = e.clientX;
    const startClientY = e.clientY;
    const { x: startPetX, y: startPetY } = getPosition();

    const holdTimer = window.setTimeout(() => {
      if (dragSessionRef.current && !dragSessionRef.current.lifted) {
        dragSessionRef.current.lifted = true;
        startDrag();
      }
    }, 180);

    dragSessionRef.current = {
      pointerId: e.pointerId,
      startClientX,
      startClientY,
      startPetX,
      startPetY,
      lifted: false,
      holdTimer,
    };
  };

  const onHitboxPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const sess = dragSessionRef.current;
    if (!sess || sess.pointerId !== e.pointerId) return;
    const dx = e.clientX - sess.startClientX;
    const dy = e.clientY - sess.startClientY;
    if (!sess.lifted && Math.hypot(dx, dy) >= 6) {
      if (sess.holdTimer !== null) {
        window.clearTimeout(sess.holdTimer);
        sess.holdTimer = null;
      }
      sess.lifted = true;
      startDrag();
    }
    if (sess.lifted) {
      moveDrag(sess.startPetX + dx, sess.startPetY - dy);
    }
  };

  const finishPointerDrag = (e: React.PointerEvent<HTMLDivElement>, cancelled = false) => {
    const sess = dragSessionRef.current;
    if (!sess || sess.pointerId !== e.pointerId) return;
    const wasLifted = sess.lifted;
    clearDragSession();
    try {
      e.currentTarget.releasePointerCapture?.(e.pointerId);
    } catch {
      // Ignore if pointer capture already released
    }
    if (wasLifted) {
      endDrag();
    } else if (!cancelled && e.button === 0) {
      handleLeftClick();
    }
  };

  const onHitboxContextMenu = (e: React.MouseEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    handleRightClick();
    setMenuOpen(true);
  };

  if (!prefsReady) return null;

  return (
    <div
      data-testid="pet-mover-overlay"
      data-pet-renders={renderCountRef.current}
      className="fixed inset-0 overflow-hidden"
      style={{ pointerEvents: 'none', zIndex: 9990 }}
    >
      {/* Dedicated lightweight 2D Canvas VFX layer (100% click-through) */}
      <canvas
        ref={canvasRef}
        className="pointer-events-none fixed inset-0 h-full w-full"
        style={{ zIndex: 9990 }}
      />

      {/* Left Vertical Ladder Track + Docks (visible only while actively hauling, transparent gutter) */}
          <AnimatePresence>
            {snapshot.isHauling && (
              <>
                <motion.svg
                  key="pet-ladder"
                  data-testid="pet-ladder"
                  width={LADDER_WIDTH}
                  height={snapshot.ladderTopY + 18}
                  viewBox={`0 0 ${LADDER_WIDTH} ${snapshot.ladderTopY + 18}`}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 0.72 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.22 }}
                  className="pointer-events-none fixed"
                  style={{
                    left: `${snapshot.ladderCenterX - LADDER_WIDTH / 2}px`,
                    bottom: '22px',
                    background: 'transparent',
                    zIndex: 9990,
                  }}
                  aria-hidden="true"
                >
                  <line
                    x1="3"
                    y1="2"
                    x2="3"
                    y2={snapshot.ladderTopY + 16}
                    stroke="var(--line)"
                    strokeOpacity="0.7"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                  />
                  <line
                    x1="11"
                    y1="2"
                    x2="11"
                    y2={snapshot.ladderTopY + 16}
                    stroke="var(--line)"
                    strokeOpacity="0.7"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                  />
                  {ladderRungs.map((ry, idx) => (
                    <line
                      key={idx}
                      x1="3"
                      y1={ry}
                      x2="11"
                      y2={ry}
                      stroke="var(--accent)"
                      strokeOpacity="0.55"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                    />
                  ))}
                </motion.svg>

                {/* Bottom-Left Inbox Dock */}
                <motion.div
                  key="pet-dock-inbox"
                  data-testid="pet-dock-inbox"
                  initial={{ opacity: 0, scale: 0.85 }}
                  animate={{ opacity: 0.85, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.85 }}
                  transition={{ duration: 0.2 }}
                  className="pointer-events-none fixed bottom-2 flex w-5 items-center justify-center gap-0.5 py-0.5"
                  style={{
                    left: `${snapshot.ladderCenterX - 10}px`,
                    background: 'transparent',
                    color: 'var(--muted)',
                    zIndex: 9991,
                  }}
                >
                  <Inbox className="h-3.5 w-3.5 drop-shadow-sm" />
                  {snapshot.inboxCount > 0 && (
                    <span className="text-[9.5px] font-bold tabular-nums" style={{ color: 'var(--accent)' }}>
                      {snapshot.inboxCount}
                    </span>
                  )}
                </motion.div>

                {/* Top-Left Archive Dock (at top of message queue) */}
                <motion.div
                  key="pet-dock-archive"
                  data-testid="pet-dock-archive"
                  initial={{ opacity: 0, scale: 0.85 }}
                  animate={{ opacity: 0.9, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.85 }}
                  transition={{ duration: 0.2 }}
                  className="pointer-events-none fixed flex w-5 items-center justify-center gap-0.5 py-0.5"
                  style={{
                    left: `${snapshot.ladderCenterX - 10}px`,
                    bottom: `${snapshot.ladderTopY + 38}px`,
                    background: 'transparent',
                    color: 'var(--accent)',
                    zIndex: 9991,
                  }}
                >
                  <motion.span
                    key={snapshot.archivePopTick}
                    animate={snapshot.archivePopTick > 0 ? { scale: [1, 1.24, 1] } : undefined}
                    transition={{ duration: 0.28 }}
                    className="inline-flex items-center gap-0.5"
                  >
                    <Package className="h-3.5 w-3.5 drop-shadow-sm" />
                    {snapshot.deliveredCount > 0 && (
                      <span className="text-[9.5px] font-bold tabular-nums">
                        {snapshot.deliveredCount}
                      </span>
                    )}
                  </motion.span>
                </motion.div>
              </>
            )}
          </AnimatePresence>

          {/* Optional notification speech bubble positioned above the Slime */}
          {snapshot.activeNotice && (
            <motion.button
              type="button"
              data-testid="pet-notify-bubble"
              onClick={() => {
                const targetTab = snapshot.activeNotice?.targetTab;
                const notifIds = snapshot.activeNotice?.notifIds;
                dismissNotice();
                if (targetTab || (notifIds && notifIds.length > 0)) {
                  onNoticeClick?.({ targetTab, notifIds });
                }
              }}
              initial={{ opacity: 0, y: 6, scale: 0.92 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              className="pointer-events-auto fixed max-w-[200px] rounded-xl border px-2.5 py-1.5 text-left shadow-md cursor-pointer"
              style={{
                left: `${Math.max(12, Math.min(window.innerWidth - 212, snapshot.activeNotice.x - 100))}px`,
                bottom: `${Math.min(Math.max(80, window.innerHeight - 64), 68 + snapshot.activeNotice.y)}px`,
                background: 'var(--paper)',
                borderColor: 'var(--accent)',
                color: 'var(--ink)',
                zIndex: 9993,
              }}
            >
              <div className="truncate text-[11px] font-semibold" style={{ color: 'var(--accent)' }}>
                {snapshot.activeNotice.title}
              </div>
              {snapshot.activeNotice.body && (
                <div className="truncate text-[10px]" style={{ color: 'var(--muted)' }}>
                  {snapshot.activeNotice.body}
                </div>
              )}
            </motion.button>
          )}

          {/* Interactive Slime Hitbox (ONLY interactive surface while active) */}
          <div
            ref={setHitboxNode}
            data-testid="pet-hitbox"
            data-pet-state={snapshot.state}
            data-pet-idle-action={snapshot.idleAction ?? ''}
            data-pet-accessory={prefs.accessory}
            data-pet-jump-style={snapshot.jumpStyle ?? ''}
            data-pet-drop-action={snapshot.dropAction ?? ''}
            data-pet-fall-stage={snapshot.fallStage ?? ''}
            data-pet-theme={prefs.theme}
            role="button"
            tabIndex={0}
            aria-label={
              lang === 'zh'
                ? '史莱姆数字形象（左键点击加速/互动，拖动拎起，右键打开菜单）'
                : 'Slime avatar (left-click to interact, drag to lift, right-click for menu)'
            }
            onPointerDown={onHitboxPointerDown}
            onPointerMove={onHitboxPointerMove}
            onPointerUp={(e) => finishPointerDrag(e, false)}
            onPointerCancel={(e) => finishPointerDrag(e, true)}
            onDoubleClick={(e) => {
              if (e.button !== 0 || !prefs.enabled) return;
              e.stopPropagation();
              handleDoubleClick();
            }}
            onContextMenu={onHitboxContextMenu}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                handleLeftClick();
              }
            }}
            className="pointer-events-auto fixed bottom-2 left-0 flex h-14 w-14 touch-none select-none items-center justify-center cursor-pointer focus:outline-none"
            style={{
              willChange: 'transform',
              zIndex: 9992,
            }}
          >
            <PetSprite
              state={snapshot.state}
              idleAction={snapshot.idleAction}
              facing={snapshot.facing}
              theme={prefs.theme}
              accessory={prefs.accessory}
              boosted={snapshot.boosted}
              carriedFile={snapshot.carriedFile}
              jumpStyle={snapshot.jumpStyle}
              jumpPhase={snapshot.jumpPhase}
              dropAction={snapshot.dropAction}
              dropPhase={snapshot.dropPhase}
              fallStage={snapshot.fallStage}
              animSeq={snapshot.animSeq}
              animKind={snapshot.animKind}
              pupilRef={bindPupilEl}
            />
          </div>

          {menuOpen && hitboxRef.current && (
            <PetContextMenu
              open={menuOpen}
              anchorEl={hitboxRef.current}
              lang={lang}
              prefs={prefs}
              deliveredCount={snapshot.deliveredCount}
              enabledTabs={enabledTabs}
              unreadNotifCount={unreadNotifCount}
              onClose={() => setMenuOpen(false)}
              onTestHaul={handleScanCurrent}
              onPlayStunt={handlePlayStunt}
              onOpenNotifications={onOpenNotifications}
              onChannelAction={onChannelAction}
              onFeedSnack={() => handleFeedSnack()}
              onTogglePause={() => updatePrefs({ paused: !prefs.paused })}
              onToggleMute={() => updatePrefs({ muted: !prefs.muted })}
              onSelectTheme={(theme: PetThemeId) => updatePrefs({ theme })}
              onSelectAccessory={(accessory: PetAccessoryId) => updatePrefs({ accessory })}
              onHidePet={() => onDisable?.()}
            />
          )}
    </div>
  );
});
