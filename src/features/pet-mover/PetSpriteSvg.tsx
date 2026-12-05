import React from 'react';
import type { FallStage, PetAccessoryId, PetIdleAction, PetState, PetThemePalette } from './types';
import { PetAccessorySvg, PetAerialPropsSvg } from './PetAccessoryAndPropsSvg';
import { PetFaceExpressionSvg } from './PetFaceExpressionSvg';

interface PetSpriteSvgProps {
  gradId: string;
  facing: 1 | -1;
  state: PetState;
  idleAction: PetIdleAction | null;
  fallStage: FallStage | null;
  accessory: PetAccessoryId;
  palette: PetThemePalette;
  showDroneProp: boolean;
  showParachuteProp: boolean;
  isStartled: boolean;
  isCrying: boolean;
  isResting: boolean;
  isFloatingStunt: boolean;
  isBoostedExcited: boolean;
  isDragged: boolean;
  isClimbing: boolean;
  isMoving: boolean;
  pupilRef?: React.Ref<SVGGElement>;
}

export const PetSpriteSvg: React.FC<PetSpriteSvgProps> = ({
  gradId,
  facing,
  state,
  idleAction,
  fallStage,
  accessory,
  palette,
  showDroneProp,
  showParachuteProp,
  isStartled,
  isCrying,
  isResting,
  isFloatingStunt,
  isBoostedExcited,
  isDragged,
  isClimbing,
  isMoving,
  pupilRef,
}) => (
  <svg
    viewBox="0 0 64 56"
    className="h-full w-full overflow-visible"
    style={{ transform: `scaleX(${facing})` }}
    aria-hidden="true"
  >
    <defs>
      <linearGradient id={gradId} x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor={palette.bodyTop} />
        <stop offset="100%" stopColor={palette.bodyBottom} />
      </linearGradient>
    </defs>

    <PetAerialPropsSvg
      showDroneProp={showDroneProp}
      showParachuteProp={showParachuteProp}
      palette={palette}
    />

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

    <PetFaceExpressionSvg
      state={state}
      idleAction={idleAction}
      fallStage={fallStage}
      palette={palette}
      isStartled={isStartled}
      isCrying={isCrying}
      isResting={isResting}
      isFloatingStunt={isFloatingStunt}
      isBoostedExcited={isBoostedExcited}
      isDragged={isDragged}
      pupilRef={pupilRef}
    />

    {/* Little jelly grip paws while climbing, or stub feet while walking */}
    {isClimbing ? (
      <>
        <circle cx="12" cy="31" r="4" fill={palette.bodyTop} stroke={palette.stroke} strokeWidth="1.8" />
        <circle cx="52" cy="27" r="4" fill={palette.bodyTop} stroke={palette.stroke} strokeWidth="1.8" />
      </>
    ) : (
      isMoving && (
        <>
          <ellipse cx="22" cy="49" rx="4.2" ry="2.2" fill={palette.bodyBottom} stroke={palette.stroke} strokeWidth="1.5" />
          <ellipse cx="42" cy="49" rx="4.2" ry="2.2" fill={palette.bodyBottom} stroke={palette.stroke} strokeWidth="1.5" />
        </>
      )
    )}

    <PetAccessorySvg accessory={accessory} />
  </svg>
);
