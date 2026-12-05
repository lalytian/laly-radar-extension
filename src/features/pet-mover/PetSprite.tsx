import React, { useEffect, useRef } from 'react';
import { motion, useAnimate } from 'motion/react';
import { PET_THEMES } from './types';
import { PetParcelBadge, resolvePetAnimClass, type PetSpriteProps } from './PetBubbleAndParcel';
import { PetSpriteSvg } from './PetSpriteSvg';
import './petAnimations.css';

export const PetSprite: React.FC<PetSpriteProps> = React.memo(({
  state,
  idleAction = null,
  facing,
  theme,
  accessory = 'none',
  boosted,
  carriedFile,
  jumpStyle = null,
  jumpPhase = null,
  dropAction = null,
  dropPhase = null,
  fallStage = null,
  animSeq,
  animKind,
  pupilRef,
  customSpriteUrl,
}) => {
  const palette = PET_THEMES[theme];
  const [scope, animate] = useAnimate();
  const facingRef = useRef(facing);
  facingRef.current = facing;
  const isClimbing = state === 'CLIMB_UP' || state === 'CLIMB_DOWN';
  const isResting = state === 'RESTING';
  const isJumping = state === 'JUMP_OFF';
  const isFalling = state === 'FALLING';
  const isFloatingDrop =
    isFalling &&
    (dropAction === 'save_drone' ||
      dropAction === 'save_leaf_float' ||
      (dropAction === 'save_parachute' && dropPhase === 'float'));
  const isFloatingStunt =
    (isJumping &&
      ((jumpStyle === 'hover_drop' && jumpPhase === 'float') ||
        (jumpStyle === 'leaf_sway' && jumpPhase === 'float') ||
        jumpStyle === 'drone_head' ||
        (jumpStyle === 'parachute' && jumpPhase === 'float'))) ||
    isFloatingDrop;
  const isSuperheroDrop = isFalling && dropAction === 'save_superhero_land';
  const showDroneProp =
    (isJumping && jumpStyle === 'drone_head') || (isFalling && dropAction === 'save_drone');
  const showParachuteProp =
    (isJumping && jumpStyle === 'parachute' && jumpPhase === 'float') ||
    (isFalling && dropAction === 'save_parachute' && dropPhase === 'float');
  const isCoasting = state === 'DASH_COAST';
  const isMoving = state === 'PATROL' || state === 'WALK_TO_INBOX' || isCoasting;
  const isStartled = state === 'STARTLED';
  const isDragged = state === 'DRAGGED';
  const isCrying = state === 'CRYING';
  const gradId = `slime-grad-${theme}`;

  useEffect(() => {
    if (animSeq === 0 || !scope.current) return;
    if (animKind === 'bounce') {
      void animate(
        scope.current,
        { scaleX: [1, 1.24, 0.92, 1], scaleY: [1, 0.76, 1.08, 1], y: [0, -10, 0] },
        { duration: 0.28, ease: 'easeOut' }
      );
    } else if (animKind === 'land') {
      void animate(
        scope.current,
        { scaleX: [1, 1.3, 0.94, 1], scaleY: [1, 0.7, 1.06, 1], y: [0, 2, 0] },
        { duration: 0.24, ease: 'easeOut' }
      );
    } else if (animKind === 'pickup') {
      void animate(
        scope.current,
        { scaleX: [1, 1.18, 1], scaleY: [1, 0.82, 1], y: [0, 3, -3, 0] },
        { duration: 0.24 }
      );
    } else if (animKind === 'drop') {
      void animate(
        scope.current,
        { scaleX: [1, 0.9, 1.12, 1], scaleY: [1, 1.14, 0.9, 1], y: [0, -7, 0] },
        { duration: 0.26 }
      );
    } else if (animKind === 'startle') {
      void animate(
        scope.current,
        { scaleX: [1, 0.84, 1.14, 1], scaleY: [1, 1.2, 0.88, 1], y: [0, -12, 0] },
        { duration: 0.34 }
      );
    } else if (animKind === 'backflip') {
      const dir = facingRef.current;
      void animate(
        scope.current,
        {
          y: [0, -44, -48, -18, 0],
          rotate: [0, -140 * dir, -360 * dir],
          scaleX: [1, 0.9, 1.16, 1],
          scaleY: [1, 1.12, 0.84, 1],
        },
        { duration: 0.46, ease: 'easeInOut' }
      );
    }
  }, [animSeq, animKind, animate, scope]);

  const animClass = resolvePetAnimClass({
    state,
    idleAction,
    boosted,
    jumpStyle,
    jumpPhase,
    dropAction,
    dropPhase,
    fallStage,
  });

  return (
    <div className="relative h-14 w-14 select-none">
      {/* Ground shadow (pure CSS transitions, zero Motion overhead) */}
      <div
        className="absolute bottom-0.5 left-1/2 -translate-x-1/2 rounded-full bg-black/15 transition-all duration-150"
        style={{
          width: isDragged || isClimbing || isResting || isJumping || isFalling ? 22 : isMoving ? 34 : 38,
          height: isDragged || isClimbing || isResting || isJumping || isFalling ? 4 : 6,
          opacity: isClimbing || isResting || isJumping || isFalling ? 0.2 : isDragged ? 0.35 : 0.75,
        }}
      />

      <PetParcelBadge
        carriedFile={carriedFile}
        facing={facing}
        isStartled={isStartled}
        isMoving={isMoving}
      />

      {customSpriteUrl ? (
        <motion.img
          ref={scope as React.RefObject<HTMLImageElement>}
          src={customSpriteUrl}
          alt="Pet avatar"
          draggable={false}
          className="h-12 w-12 object-contain mx-auto mt-1"
          style={{ transform: `scaleX(${facing})` }}
        />
      ) : (
        <motion.div ref={scope} className="mx-auto mt-1 h-12 w-12 origin-bottom">
          <div
            className={`h-full w-full ${state === 'IDLE' && idleAction === 'roll' ? 'origin-center' : 'origin-bottom'} ${animClass}`}
            style={
              {
                '--pet-lean': `${facing === 1 ? 10 : -10}deg`,
                '--pet-peek-dir': String(facing),
              } as React.CSSProperties
            }
          >
            <PetSpriteSvg
              gradId={gradId}
              facing={facing}
              state={state}
              idleAction={idleAction}
              fallStage={fallStage}
              accessory={accessory}
              palette={palette}
              showDroneProp={showDroneProp}
              showParachuteProp={showParachuteProp}
              isStartled={isStartled}
              isCrying={isCrying}
              isResting={isResting}
              isFloatingStunt={isFloatingStunt}
              isBoostedExcited={boosted || isJumping || isCoasting || isSuperheroDrop}
              isDragged={isDragged}
              isClimbing={isClimbing}
              isMoving={isMoving}
              pupilRef={pupilRef}
            />
          </div>
        </motion.div>
      )}
    </div>
  );
});
