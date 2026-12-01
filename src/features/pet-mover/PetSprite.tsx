import React, { useEffect, useRef } from 'react';
import { motion, useAnimate } from 'motion/react';
import {
  PET_THEMES,
  type DropAction,
  type FallStage,
  type JumpPhase,
  type JumpStyle,
  type PetAccessoryId,
  type PetAnimKind,
  type PetFileType,
  type PetIdleAction,
  type PetState,
  type PetThemeId,
} from './types';
import './petAnimations.css';

interface PetSpriteProps {
  state: PetState;
  idleAction?: PetIdleAction | null;
  facing: 1 | -1;
  theme: PetThemeId;
  accessory?: PetAccessoryId;
  boosted: boolean;
  carriedFile: { label: string; fileType: PetFileType } | null;
  jumpStyle?: JumpStyle | null;
  jumpPhase?: JumpPhase | null;
  dropAction?: DropAction | null;
  dropPhase?: 'arc' | 'float' | null;
  fallStage?: FallStage | null;
  animSeq: number;
  animKind: PetAnimKind;
  pupilRef?: React.Ref<SVGGElement>;
  customSpriteUrl?: string;
}

const FILE_BADGE_COLORS: Record<PetFileType, { bg: string; fg: string; tag: string }> = {
  md: { bg: '#ecfdf5', fg: '#047857', tag: 'MD' },
  html: { bg: '#eff6ff', fg: '#1d4ed8', tag: 'HTML' },
  img: { bg: '#fdf2f8', fg: '#be185d', tag: 'IMG' },
  json: { bg: '#fefce8', fg: '#a16207', tag: 'JSON' },
  msg: { bg: '#fff7ed', fg: '#c2410c', tag: 'MSG' },
  default: { bg: '#f3f4f6', fg: '#374151', tag: 'DOC' },
};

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
        {
          scaleX: [1, 1.24, 0.92, 1],
          scaleY: [1, 0.76, 1.08, 1],
          y: [0, -10, 0],
        },
        { duration: 0.28, ease: 'easeOut' }
      );
    } else if (animKind === 'land') {
      void animate(
        scope.current,
        {
          scaleX: [1, 1.3, 0.94, 1],
          scaleY: [1, 0.7, 1.06, 1],
          y: [0, 2, 0],
        },
        { duration: 0.24, ease: 'easeOut' }
      );
    } else if (animKind === 'pickup') {
      void animate(
        scope.current,
        {
          scaleX: [1, 1.18, 1],
          scaleY: [1, 0.82, 1],
          y: [0, 3, -3, 0],
        },
        { duration: 0.24 }
      );
    } else if (animKind === 'drop') {
      void animate(
        scope.current,
        {
          scaleX: [1, 0.9, 1.12, 1],
          scaleY: [1, 1.14, 0.9, 1],
          y: [0, -7, 0],
        },
        { duration: 0.26 }
      );
    } else if (animKind === 'startle') {
      void animate(
        scope.current,
        {
          scaleX: [1, 0.84, 1.14, 1],
          scaleY: [1, 1.2, 0.88, 1],
          y: [0, -12, 0],
        },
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

  const fileBadge = carriedFile
    ? FILE_BADGE_COLORS[carriedFile.fileType] ?? FILE_BADGE_COLORS.default
    : null;

  const jumpAnimClass =
    jumpStyle === 'pinball_bounce'
      ? 'pet-anim-spin'
      : jumpStyle === 'hover_drop' && jumpPhase === 'float'
        ? 'pet-anim-float-vertical'
        : jumpStyle === 'leaf_sway' && jumpPhase === 'float'
          ? 'pet-anim-sway-fall'
          : jumpStyle === 'drone_head'
            ? 'pet-anim-drone'
            : jumpStyle === 'parachute' && jumpPhase === 'float'
              ? 'pet-anim-parachute'
              : 'pet-anim-jump';

  const fallAnimClass =
    dropAction === 'save_drone'
      ? 'pet-anim-drone'
      : dropAction === 'save_parachute' && dropPhase === 'float'
        ? 'pet-anim-parachute'
        : dropAction === 'save_leaf_float'
          ? 'pet-anim-sway-fall'
          : dropAction === 'save_superhero_land'
            ? dropPhase === 'arc'
              ? 'pet-anim-spin'
              : 'pet-anim-jump'
            : dropAction === 'tumble_crash'
              ? 'pet-anim-tumble'
              : fallStage === 'dizzy'
                ? 'pet-anim-dizzy'
                : 'pet-anim-fall-panic';

  const cryAnimClass =
    fallStage === 'dizzy'
      ? 'pet-anim-dizzy'
      : fallStage === 'teary'
        ? 'pet-anim-teary'
        : 'pet-anim-cry';

  const idleAnimClass =
    idleAction === 'sleep'
      ? 'pet-anim-sleep'
      : idleAction === 'yawn'
        ? 'pet-anim-yawn'
        : idleAction === 'peek'
          ? 'pet-anim-peek'
          : idleAction === 'jelly'
            ? 'pet-anim-jelly'
            : idleAction === 'roll'
              ? 'pet-anim-roll'
              : idleAction === 'chew'
                ? 'pet-anim-chew'
                : 'pet-anim-idle';

  const animClass = isDragged
    ? 'pet-anim-drag'
    : isFalling
      ? fallAnimClass
      : isCrying
        ? cryAnimClass
        : isResting
          ? 'pet-anim-rest'
          : isJumping
            ? jumpAnimClass
            : isClimbing
              ? boosted
                ? 'pet-anim-climb-boost'
                : 'pet-anim-climb'
              : isCoasting
                ? 'pet-anim-coast'
                : isMoving
                  ? boosted
                    ? 'pet-anim-walk-boost'
                    : 'pet-anim-walk'
                  : idleAnimClass;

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

      {/* Carried file / notification parcel */}
      {carriedFile && fileBadge && (
        <motion.div
          className="pointer-events-none absolute left-1/2 z-10 flex items-center justify-center rounded border px-1 py-0.5 shadow-sm"
          style={{
            background: fileBadge.bg,
            borderColor: fileBadge.fg,
            color: fileBadge.fg,
            fontSize: '8px',
            fontWeight: 800,
            lineHeight: 1,
            top: '-2px',
          }}
          initial={false}
          animate={
            isStartled
              ? {
                  x: '-50%',
                  y: [-4, -26, -4],
                  rotate: [0, -24, 340, 360],
                }
              : {
                  x: facing === 1 ? '-28%' : '-72%',
                  y: isMoving ? [0, -2.5, 0] : 0,
                  rotate: facing === 1 ? 6 : -6,
                }
          }
          transition={
            isStartled
              ? { duration: 0.5, ease: 'easeOut' }
              : { duration: 0.32, repeat: isMoving ? Infinity : 0, repeatType: 'mirror' }
          }
        >
          {fileBadge.tag}
        </motion.div>
      )}

      {/* Optional custom sprite sheet override hook */}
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
        <motion.div
          ref={scope}
          className="mx-auto mt-1 h-12 w-12 origin-bottom"
        >
          <div
            className={`h-full w-full ${state === 'IDLE' && idleAction === 'roll' ? 'origin-center' : 'origin-bottom'} ${animClass}`}
            style={
              {
                '--pet-lean': `${facing === 1 ? 10 : -10}deg`,
                '--pet-peek-dir': String(facing),
              } as React.CSSProperties
            }
          >
            <svg
              viewBox="0 0 64 56"
              className="h-full w-full overflow-visible"
              style={{
                transform: `scaleX(${facing})`,
              }}
              aria-hidden="true"
            >
            <defs>
              <linearGradient id={gradId} x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor={palette.bodyTop} />
                <stop offset="100%" stopColor={palette.bodyBottom} />
              </linearGradient>
            </defs>

            {/* Aerial stunt props mounted on top of Slime's head */}
            {showDroneProp && (
              <g data-testid="pet-prop-drone">
                <line
                  x1="32"
                  y1="12"
                  x2="32"
                  y2="-3"
                  stroke={palette.stroke}
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
                <line
                  x1="14"
                  y1="-4"
                  x2="50"
                  y2="-4"
                  stroke={palette.stroke}
                  strokeWidth="2.4"
                  strokeLinecap="round"
                />
                <rect
                  x="27"
                  y="-7.5"
                  width="10"
                  height="6"
                  rx="2.5"
                  fill={palette.bodyBottom}
                  stroke={palette.stroke}
                  strokeWidth="1.5"
                />
                <circle cx="32" cy="-4.5" r="1.4" fill="#fde047" />
                <circle cx="14" cy="-4.5" r="2" fill={palette.stroke} />
                <ellipse
                  className="pet-drone-rotor"
                  cx="14"
                  cy="-8"
                  rx="9"
                  ry="1.8"
                  fill={palette.highlight}
                  stroke={palette.stroke}
                  strokeWidth="1.1"
                />
                <circle cx="50" cy="-4.5" r="2" fill={palette.stroke} />
                <ellipse
                  className="pet-drone-rotor"
                  cx="50"
                  cy="-8"
                  rx="9"
                  ry="1.8"
                  fill={palette.highlight}
                  stroke={palette.stroke}
                  strokeWidth="1.1"
                />
              </g>
            )}
            {showParachuteProp && (
              <g data-testid="pet-prop-parachute">
                <line
                  x1="10"
                  y1="-15"
                  x2="21"
                  y2="15"
                  stroke={palette.stroke}
                  strokeWidth="1.2"
                  strokeOpacity="0.8"
                />
                <line
                  x1="32"
                  y1="-16"
                  x2="32"
                  y2="12"
                  stroke={palette.stroke}
                  strokeWidth="1.2"
                  strokeOpacity="0.8"
                />
                <line
                  x1="54"
                  y1="-15"
                  x2="43"
                  y2="15"
                  stroke={palette.stroke}
                  strokeWidth="1.2"
                  strokeOpacity="0.8"
                />
                <path
                  d="M6 -15 C8 -32, 20 -37, 32 -37 C44 -37, 56 -32, 58 -15 Q51 -18 45 -14 Q38 -18 32 -14 Q26 -18 19 -14 Q13 -18 6 -15 Z"
                  fill={palette.bodyTop}
                  stroke={palette.stroke}
                  strokeWidth="1.9"
                  strokeLinejoin="round"
                />
                <path
                  d="M23 -15 C25 -29, 28 -36, 32 -37 C36 -36, 39 -29, 41 -15 Q36.5 -17.5 32 -14 Q27.5 -17.5 23 -15 Z"
                  fill={palette.highlight}
                  opacity="0.85"
                  stroke={palette.stroke}
                  strokeWidth="1.2"
                />
                <circle
                  cx="32"
                  cy="-38"
                  r="2"
                  fill={palette.bodyBottom}
                  stroke={palette.stroke}
                  strokeWidth="1.2"
                />
              </g>
            )}

            {/* Slime cute top droplet nub */}
            <path
              d="M32 4 C35 9, 38 11, 37 15 C34 15, 29 15, 27 14 C27 10, 30 8, 32 4 Z"
              fill={palette.bodyTop}
              stroke={palette.stroke}
              strokeWidth="2"
              strokeLinejoin="round"
            />

            {/* Main jelly dome body */}
            <path
              d="M8 38 C8 20, 18 12, 32 12 C46 12, 56 20, 56 38 C56 47, 46 50, 32 50 C18 50, 8 47, 8 38 Z"
              fill={`url(#${gradId})`}
              fillOpacity="0.88"
              stroke={palette.stroke}
              strokeWidth="2.3"
              strokeLinejoin="round"
            />

            {/* Glossy specular jelly highlights */}
            <ellipse
              cx="22"
              cy="22"
              rx="6.2"
              ry="3.1"
              transform="rotate(-24 22 22)"
              fill={palette.highlight}
              opacity="0.72"
            />
            <circle cx="15.5" cy="27.5" r="1.8" fill={palette.highlight} opacity="0.65" />

            {/* Soft rosy cheeks */}
            <ellipse cx="20" cy="36" rx="3.4" ry="2" fill={palette.cheek} opacity="0.7" />
            <ellipse cx="44" cy="36" rx="3.4" ry="2" fill={palette.cheek} opacity="0.7" />

            {/* Expressive eyes & mouth per state */}
            {isStartled ? (
              <>
                <circle cx="25" cy="31" r="3.6" fill="#fff" stroke={palette.stroke} strokeWidth="1.8" />
                <circle cx="25.5" cy="31" r="1.3" fill={palette.stroke} />
                <circle cx="39" cy="31" r="3.6" fill="#fff" stroke={palette.stroke} strokeWidth="1.8" />
                <circle cx="39.5" cy="31" r="1.3" fill={palette.stroke} />
                <circle cx="32" cy="38" r="2.2" fill={palette.stroke} />
                {/* Sweat drop */}
                <path
                  d="M50 18 C52 21, 53 23, 51 25 C49 26, 48 24, 49 22 Z"
                  fill="#93c5fd"
                  stroke="#2563eb"
                  strokeWidth="1"
                />
              </>
            ) : fallStage === 'panic' ? (
              <g data-testid="pet-fall-panic">
                <circle cx="24" cy="30" r="4.1" fill="#fff" stroke={palette.stroke} strokeWidth="1.8" />
                <circle cx="24" cy="31.5" r="1.35" fill={palette.stroke} />
                <circle cx="40" cy="30" r="4.1" fill="#fff" stroke={palette.stroke} strokeWidth="1.8" />
                <circle cx="40" cy="31.5" r="1.35" fill={palette.stroke} />
                <path
                  d="M27 39 Q29.5 36 32 39 Q34.5 42 37 39"
                  fill="none"
                  stroke={palette.stroke}
                  strokeWidth="2.1"
                  strokeLinecap="round"
                />
                <path
                  d="M11 22 L15 16 M53 22 L49 16"
                  stroke={palette.stroke}
                  strokeWidth="1.7"
                  strokeLinecap="round"
                />
              </g>
            ) : fallStage === 'dizzy' ? (
              <g data-testid="pet-fall-dizzy">
                <path
                  d="M21.5 31 C21.5 28, 27.5 28, 27.5 31 C27.5 33.5, 23 33.5, 24.5 31"
                  fill="none"
                  stroke={palette.stroke}
                  strokeWidth="2"
                  strokeLinecap="round"
                />
                <circle cx="24.5" cy="31" r="1" fill={palette.stroke} />
                <path
                  d="M36.5 31 C36.5 28, 42.5 28, 42.5 31 C42.5 33.5, 38 33.5, 39.5 31"
                  fill="none"
                  stroke={palette.stroke}
                  strokeWidth="2"
                  strokeLinecap="round"
                />
                <circle cx="39.5" cy="31" r="1" fill={palette.stroke} />
                <path
                  d="M27 38.5 Q29.5 36.8 32 38.5 Q34.5 40.2 37 38.5"
                  fill="none"
                  stroke={palette.stroke}
                  strokeWidth="2"
                  strokeLinecap="round"
                />
                <g className="pet-dizzy-stars">
                  <path d="M18 8 L19.5 4.5 L21 8 L24.5 9.5 L21 11 L19.5 14.5 L18 11 L14.5 9.5 Z" fill="#facc15" stroke="#ca8a04" strokeWidth="0.9" />
                  <path d="M44 6 L45.2 3.2 L46.4 6 L49.2 7.2 L46.4 8.4 L45.2 11.2 L44 8.4 L41.2 7.2 Z" fill="#fde047" stroke="#ca8a04" strokeWidth="0.9" />
                </g>
              </g>
            ) : fallStage === 'teary' ? (
              <g data-testid="pet-fall-teary">
                <path
                  d="M19.5 26.5 L27 24 M44.5 26.5 L37 24"
                  stroke={palette.stroke}
                  strokeWidth="1.9"
                  strokeLinecap="round"
                />
                <circle cx="24.5" cy="31.5" r="3.4" fill={palette.stroke} />
                <circle cx="23.5" cy="30.2" r="1.25" fill="#fff" />
                <circle cx="25.8" cy="32.7" r="0.65" fill="#fff" />
                <path
                  d="M21 33.2 Q24.5 36.2 28 33.2"
                  fill="none"
                  stroke="#93c5fd"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
                <circle cx="39.5" cy="31.5" r="3.4" fill={palette.stroke} />
                <circle cx="38.5" cy="30.2" r="1.25" fill="#fff" />
                <circle cx="40.8" cy="32.7" r="0.65" fill="#fff" />
                <path
                  d="M36 33.2 Q39.5 36.2 43 33.2"
                  fill="none"
                  stroke="#93c5fd"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
                <path
                  d="M28 39.5 Q32 36.5 36 39.5"
                  fill="none"
                  stroke={palette.stroke}
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              </g>
            ) : fallStage === 'bawling' || isCrying ? (
              <g data-testid="pet-cry-tears">
                <path
                  d="M21 29 L27 32 L21 35"
                  fill="none"
                  stroke={palette.stroke}
                  strokeWidth="2.3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d="M43 29 L37 32 L43 35"
                  fill="none"
                  stroke={palette.stroke}
                  strokeWidth="2.3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d="M27 39 Q32 35 37 39"
                  fill="none"
                  stroke={palette.stroke}
                  strokeWidth="2.1"
                  strokeLinecap="round"
                />
                <path
                  className="pet-tear-a"
                  d="M22 35 C20 39, 19 42, 21 44 C23 45, 24 41, 22 35 Z"
                  fill="#60a5fa"
                  stroke="#2563eb"
                  strokeWidth="1"
                />
                <path
                  className="pet-tear-b"
                  d="M42 35 C40 39, 39 42, 41 44 C43 45, 44 41, 42 35 Z"
                  fill="#60a5fa"
                  stroke="#2563eb"
                  strokeWidth="1"
                />
              </g>
            ) : isResting ? (
              <g data-testid="pet-rest-sweat">
                <path
                  d="M21 31 Q25 34.5 29 31"
                  fill="none"
                  stroke={palette.stroke}
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
                <path
                  d="M35 31 Q39 34.5 43 31"
                  fill="none"
                  stroke={palette.stroke}
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
                <ellipse
                  cx="32"
                  cy="38.5"
                  rx="2.3"
                  ry="1.8"
                  fill="none"
                  stroke={palette.stroke}
                  strokeWidth="1.9"
                />
                <path
                  className="pet-sweat-drop"
                  d="M50 18 C52 21, 53 23, 51 25 C49 26, 48 24, 49 22 Z"
                  fill="#93c5fd"
                  stroke="#2563eb"
                  strokeWidth="1"
                />
              </g>
            ) : isFloatingStunt ? (
              <>
                <path
                  d="M21 32 Q25 27 29 32"
                  fill="none"
                  stroke={palette.stroke}
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
                <path
                  d="M35 32 Q39 27 43 32"
                  fill="none"
                  stroke={palette.stroke}
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
                <path
                  d="M28 37 Q32 41.5 36 37"
                  fill="none"
                  stroke={palette.stroke}
                  strokeWidth="2.1"
                  strokeLinecap="round"
                />
              </>
            ) : boosted || isJumping || isCoasting || isSuperheroDrop ? (
              <>
                <path
                  d="M21 29 L27 32 L21 34"
                  fill="none"
                  stroke={palette.stroke}
                  strokeWidth="2.3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d="M43 29 L37 32 L43 34"
                  fill="none"
                  stroke={palette.stroke}
                  strokeWidth="2.3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d="M28 37 Q32 41 36 37"
                  fill="none"
                  stroke={palette.stroke}
                  strokeWidth="2.1"
                  strokeLinecap="round"
                />
              </>
            ) : isDragged ? (
              <>
                <path
                  d="M22 29 L26 33 M26 29 L22 33"
                  stroke={palette.stroke}
                  strokeWidth="2.1"
                  strokeLinecap="round"
                />
                <path
                  d="M38 29 L42 33 M42 29 L38 33"
                  stroke={palette.stroke}
                  strokeWidth="2.1"
                  strokeLinecap="round"
                />
                <path
                  d="M28 38 Q30 36 32 38 Q34 40 36 38"
                  fill="none"
                  stroke={palette.stroke}
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              </>
            ) : state === 'IDLE' && idleAction === 'sleep' ? (
              <g data-testid="pet-idle-sleep">
                <path
                  d="M21 32 Q25 35 29 32"
                  fill="none"
                  stroke={palette.stroke}
                  strokeWidth="2.1"
                  strokeLinecap="round"
                />
                <path
                  d="M35 32 Q39 35 43 32"
                  fill="none"
                  stroke={palette.stroke}
                  strokeWidth="2.1"
                  strokeLinecap="round"
                />
                <path
                  d="M30 37.5 Q32 38.5 34 37.5"
                  fill="none"
                  stroke={palette.stroke}
                  strokeWidth="1.8"
                  strokeLinecap="round"
                />
                <text
                  x="47"
                  y="14"
                  fontSize="9"
                  fontWeight="800"
                  fill={palette.stroke}
                  className="pet-zzz-a"
                >
                  z
                </text>
                <text
                  x="53"
                  y="6"
                  fontSize="11"
                  fontWeight="800"
                  fill={palette.stroke}
                  className="pet-zzz-b"
                >
                  Z
                </text>
              </g>
            ) : state === 'IDLE' && idleAction === 'yawn' ? (
              <g data-testid="pet-idle-yawn">
                <path
                  d="M21 31 Q25 28.5 29 31"
                  fill="none"
                  stroke={palette.stroke}
                  strokeWidth="2.1"
                  strokeLinecap="round"
                />
                <path
                  d="M35 31 Q39 28.5 43 31"
                  fill="none"
                  stroke={palette.stroke}
                  strokeWidth="2.1"
                  strokeLinecap="round"
                />
                <ellipse cx="32" cy="38" rx="3.2" ry="3.8" fill={palette.stroke} />
                <ellipse cx="32" cy="40" rx="1.8" ry="1.2" fill={palette.cheek} />
              </g>
            ) : state === 'IDLE' && idleAction === 'peek' ? (
              <g data-testid="pet-idle-peek">
                <circle cx="26.5" cy="30.5" r="2.9" fill={palette.stroke} />
                <circle cx="27.4" cy="29.5" r="0.95" fill="#fff" />
                <circle cx="40.5" cy="30.5" r="2.9" fill={palette.stroke} />
                <circle cx="41.4" cy="29.5" r="0.95" fill="#fff" />
                <circle
                  cx="33"
                  cy="37.5"
                  r="1.5"
                  fill="none"
                  stroke={palette.stroke}
                  strokeWidth="1.8"
                />
              </g>
            ) : state === 'IDLE' && idleAction === 'jelly' ? (
              <g data-testid="pet-idle-jelly">
                <path
                  d="M21 32 Q25 27 29 32"
                  fill="none"
                  stroke={palette.stroke}
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
                <path
                  d="M35 32 Q39 27 43 32"
                  fill="none"
                  stroke={palette.stroke}
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
                <path
                  d="M28 36.5 Q32 41 36 36.5"
                  fill="none"
                  stroke={palette.stroke}
                  strokeWidth="2.1"
                  strokeLinecap="round"
                />
              </g>
            ) : state === 'IDLE' && idleAction === 'chew' ? (
              <g data-testid="pet-idle-chew">
                <path
                  d="M21 32 Q25 27 29 32"
                  fill="none"
                  stroke={palette.stroke}
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
                <path
                  d="M35 32 Q39 27 43 32"
                  fill="none"
                  stroke={palette.stroke}
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
                <ellipse cx="19.5" cy="36" rx="4.2" ry="2.4" fill={palette.cheek} opacity="0.88" />
                <ellipse cx="44.5" cy="36" rx="4.2" ry="2.4" fill={palette.cheek} opacity="0.88" />
                <ellipse
                  cx="32"
                  cy="38"
                  rx="3"
                  ry="2.2"
                  fill={palette.stroke}
                  className="pet-chew-mouth"
                />
              </g>
            ) : (
              <>
                <g ref={pupilRef} data-testid="pet-eye-pupils" style={{ willChange: 'transform' }}>
                  <circle cx="25" cy="31" r="2.7" fill={palette.stroke} />
                  <circle cx="25.8" cy="30" r="0.9" fill="#fff" />
                  <circle cx="39" cy="31" r="2.7" fill={palette.stroke} />
                  <circle cx="39.8" cy="30" r="0.9" fill="#fff" />
                </g>
                <path
                  d="M29 36.5 Q32 39.5 35 36.5"
                  fill="none"
                  stroke={palette.stroke}
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              </>
            )}

            {/* Little jelly grip paws while climbing, or stub feet while walking */}
            {isClimbing ? (
              <>
                <circle
                  cx="12"
                  cy="31"
                  r="4"
                  fill={palette.bodyTop}
                  stroke={palette.stroke}
                  strokeWidth="1.8"
                />
                <circle
                  cx="52"
                  cy="27"
                  r="4"
                  fill={palette.bodyTop}
                  stroke={palette.stroke}
                  strokeWidth="1.8"
                />
              </>
            ) : (
              isMoving && (
                <>
                  <ellipse
                    cx="22"
                    cy="49"
                    rx="4.2"
                    ry="2.2"
                    fill={palette.bodyBottom}
                    stroke={palette.stroke}
                    strokeWidth="1.5"
                  />
                  <ellipse
                    cx="42"
                    cy="49"
                    rx="4.2"
                    ry="2.2"
                    fill={palette.bodyBottom}
                    stroke={palette.stroke}
                    strokeWidth="1.5"
                  />
                </>
              )
            )}

            {/* Accessory layer inside SVG so squash/stretch/facing/roll stay synced (zero drop-shadow) */}
            {accessory !== 'none' && (
              <g
                data-testid="pet-accessory"
                data-accessory-id={accessory}
                className={accessory !== 'sunglasses' ? 'pet-accessory-sway' : undefined}
              >
                {accessory === 'magic-hat' && (
                  <>
                    <ellipse
                      cx="32"
                      cy="13.5"
                      rx="18"
                      ry="4.2"
                      fill="#312e81"
                      stroke="#1e1b4b"
                      strokeWidth="1.8"
                    />
                    <path
                      d="M19 13 C22 2, 26 -7, 36 -11 C34 -4, 38 4, 44 13 Z"
                      fill="#4338ca"
                      stroke="#1e1b4b"
                      strokeWidth="1.8"
                      strokeLinejoin="round"
                    />
                    <path
                      d="M20.5 10.5 Q32 13.5 43.2 10.5 L42.2 7.8 Q32 10.5 21.5 7.8 Z"
                      fill="#facc15"
                      stroke="#ca8a04"
                      strokeWidth="0.9"
                    />
                    <path
                      d="M31 1 L32 -1.5 L33 1 L35.5 2 L33 3 L32 5.5 L31 3 L28.5 2 Z"
                      fill="#fde047"
                    />
                  </>
                )}
                {accessory === 'sunglasses' && (
                  <>
                    <rect
                      x="17.5"
                      y="26.5"
                      width="12.5"
                      height="8.5"
                      rx="3"
                      fill="#0f172a"
                      fillOpacity="0.9"
                      stroke="#1e293b"
                      strokeWidth="1.6"
                    />
                    <rect
                      x="34"
                      y="26.5"
                      width="12.5"
                      height="8.5"
                      rx="3"
                      fill="#0f172a"
                      fillOpacity="0.9"
                      stroke="#1e293b"
                      strokeWidth="1.6"
                    />
                    <path
                      d="M30 29.5 Q32 28 34 29.5"
                      fill="none"
                      stroke="#1e293b"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                    />
                    <line
                      x1="17.5"
                      y1="29"
                      x2="11"
                      y2="28"
                      stroke="#1e293b"
                      strokeWidth="1.6"
                      strokeLinecap="round"
                    />
                    <line
                      x1="46.5"
                      y1="29"
                      x2="53"
                      y2="28"
                      stroke="#1e293b"
                      strokeWidth="1.6"
                      strokeLinecap="round"
                    />
                    <line
                      x1="20"
                      y1="28.5"
                      x2="23.5"
                      y2="33"
                      stroke="#e2e8f0"
                      strokeWidth="1.3"
                      strokeLinecap="round"
                      opacity="0.75"
                    />
                    <line
                      x1="36.5"
                      y1="28.5"
                      x2="40"
                      y2="33"
                      stroke="#e2e8f0"
                      strokeWidth="1.3"
                      strokeLinecap="round"
                      opacity="0.75"
                    />
                  </>
                )}
                {accessory === 'bow' && (
                  <g transform="translate(42, 15) rotate(18)">
                    <path
                      d="M0 0 C-5 -5, -10 -4, -9 1 C-8 5, -4 4, 0 1 Z"
                      fill="#f43f5e"
                      stroke="#9f1239"
                      strokeWidth="1.5"
                      strokeLinejoin="round"
                    />
                    <path
                      d="M0 0 C5 -5, 10 -4, 9 1 C8 5, 4 4, 0 1 Z"
                      fill="#fb7185"
                      stroke="#9f1239"
                      strokeWidth="1.5"
                      strokeLinejoin="round"
                    />
                    <path
                      d="M-1 2 L-4.5 7.5 L-1 6.2 Z"
                      fill="#e11d48"
                      stroke="#9f1239"
                      strokeWidth="1.1"
                      strokeLinejoin="round"
                    />
                    <path
                      d="M1 2 L4.5 7.5 L1 6.2 Z"
                      fill="#e11d48"
                      stroke="#9f1239"
                      strokeWidth="1.1"
                      strokeLinejoin="round"
                    />
                    <circle
                      cx="0"
                      cy="0.5"
                      r="2.4"
                      fill="#fda4af"
                      stroke="#9f1239"
                      strokeWidth="1.4"
                    />
                  </g>
                )}
                {accessory === 'headphones' && (
                  <>
                    <path
                      d="M10.5 30 C10.5 10, 53.5 10, 53.5 30"
                      fill="none"
                      stroke="#334155"
                      strokeWidth="3.2"
                      strokeLinecap="round"
                    />
                    <path
                      d="M21 12.5 Q32 9.5 43 12.5"
                      fill="none"
                      stroke="#38bdf8"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                    />
                    <rect
                      x="6.5"
                      y="25.5"
                      width="6"
                      height="11"
                      rx="3"
                      fill="#475569"
                      stroke="#0f172a"
                      strokeWidth="1.5"
                    />
                    <rect x="10.5" y="27" width="2" height="8" rx="1" fill="#38bdf8" />
                    <rect
                      x="51.5"
                      y="25.5"
                      width="6"
                      height="11"
                      rx="3"
                      fill="#475569"
                      stroke="#0f172a"
                      strokeWidth="1.5"
                    />
                    <rect x="51.5" y="27" width="2" height="8" rx="1" fill="#38bdf8" />
                  </>
                )}
              </g>
            )}
          </svg>
          </div>
        </motion.div>
      )}
    </div>
  );
});
