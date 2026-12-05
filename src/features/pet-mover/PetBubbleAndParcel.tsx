import React from 'react';
import { motion } from 'motion/react';
import type {
  DropAction,
  FallStage,
  JumpPhase,
  JumpStyle,
  PetAccessoryId,
  PetAnimKind,
  PetFileType,
  PetIdleAction,
  PetState,
  PetThemeId,
} from './types';

export interface PetSpriteProps {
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

export const FILE_BADGE_COLORS: Record<PetFileType, { bg: string; fg: string; tag: string }> = {
  md: { bg: '#ecfdf5', fg: '#047857', tag: 'MD' },
  html: { bg: '#eff6ff', fg: '#1d4ed8', tag: 'HTML' },
  img: { bg: '#fdf2f8', fg: '#be185d', tag: 'IMG' },
  json: { bg: '#fefce8', fg: '#a16207', tag: 'JSON' },
  msg: { bg: '#fff7ed', fg: '#c2410c', tag: 'MSG' },
  default: { bg: '#f3f4f6', fg: '#374151', tag: 'DOC' },
};

export function resolvePetAnimClass(opts: {
  state: PetState;
  idleAction: PetIdleAction | null;
  boosted: boolean;
  jumpStyle: JumpStyle | null;
  jumpPhase: JumpPhase | null;
  dropAction: DropAction | null;
  dropPhase: 'arc' | 'float' | null;
  fallStage: FallStage | null;
}): string {
  const { state, idleAction, boosted, jumpStyle, jumpPhase, dropAction, dropPhase, fallStage } = opts;
  const isClimbing = state === 'CLIMB_UP' || state === 'CLIMB_DOWN';
  const isResting = state === 'RESTING';
  const isJumping = state === 'JUMP_OFF';
  const isFalling = state === 'FALLING';
  const isCoasting = state === 'DASH_COAST';
  const isMoving = state === 'PATROL' || state === 'WALK_TO_INBOX' || isCoasting;
  const isDragged = state === 'DRAGGED';
  const isCrying = state === 'CRYING';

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

  return isDragged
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
}

interface PetParcelBadgeProps {
  carriedFile: { label: string; fileType: PetFileType } | null;
  facing: 1 | -1;
  isStartled: boolean;
  isMoving: boolean;
}

export const PetParcelBadge: React.FC<PetParcelBadgeProps> = ({
  carriedFile,
  facing,
  isStartled,
  isMoving,
}) => {
  const fileBadge = carriedFile
    ? FILE_BADGE_COLORS[carriedFile.fileType] ?? FILE_BADGE_COLORS.default
    : null;
  if (!carriedFile || !fileBadge) return null;

  return (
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
          ? { x: '-50%', y: [-4, -26, -4], rotate: [0, -24, 340, 360] }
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
  );
};
