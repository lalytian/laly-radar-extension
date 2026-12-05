import React from 'react';
import type { FallStage, PetIdleAction, PetState, PetThemePalette } from './types';

interface PetFaceExpressionSvgProps {
  state: PetState;
  idleAction: PetIdleAction | null;
  fallStage: FallStage | null;
  palette: PetThemePalette;
  isStartled: boolean;
  isCrying: boolean;
  isResting: boolean;
  isFloatingStunt: boolean;
  isBoostedExcited: boolean;
  isDragged: boolean;
  pupilRef?: React.Ref<SVGGElement>;
}

export const PetFaceExpressionSvg: React.FC<PetFaceExpressionSvgProps> = ({
  state,
  idleAction,
  fallStage,
  palette,
  isStartled,
  isCrying,
  isResting,
  isFloatingStunt,
  isBoostedExcited,
  isDragged,
  pupilRef,
}) => {
  if (isStartled) {
    return (
      <>
        <circle cx="25" cy="31" r="3.6" fill="#fff" stroke={palette.stroke} strokeWidth="1.8" />
        <circle cx="25.5" cy="31" r="1.3" fill={palette.stroke} />
        <circle cx="39" cy="31" r="3.6" fill="#fff" stroke={palette.stroke} strokeWidth="1.8" />
        <circle cx="39.5" cy="31" r="1.3" fill={palette.stroke} />
        <circle cx="32" cy="38" r="2.2" fill={palette.stroke} />
        <path
          d="M50 18 C52 21, 53 23, 51 25 C49 26, 48 24, 49 22 Z"
          fill="#93c5fd"
          stroke="#2563eb"
          strokeWidth="1"
        />
      </>
    );
  }
  if (fallStage === 'panic') {
    return (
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
        <path d="M11 22 L15 16 M53 22 L49 16" stroke={palette.stroke} strokeWidth="1.7" strokeLinecap="round" />
      </g>
    );
  }
  if (fallStage === 'dizzy') {
    return (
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
    );
  }
  if (fallStage === 'teary') {
    return (
      <g data-testid="pet-fall-teary">
        <path d="M19.5 26.5 L27 24 M44.5 26.5 L37 24" stroke={palette.stroke} strokeWidth="1.9" strokeLinecap="round" />
        <circle cx="24.5" cy="31.5" r="3.4" fill={palette.stroke} />
        <circle cx="23.5" cy="30.2" r="1.25" fill="#fff" />
        <circle cx="25.8" cy="32.7" r="0.65" fill="#fff" />
        <path d="M21 33.2 Q24.5 36.2 28 33.2" fill="none" stroke="#93c5fd" strokeWidth="2" strokeLinecap="round" />
        <circle cx="39.5" cy="31.5" r="3.4" fill={palette.stroke} />
        <circle cx="38.5" cy="30.2" r="1.25" fill="#fff" />
        <circle cx="40.8" cy="32.7" r="0.65" fill="#fff" />
        <path d="M36 33.2 Q39.5 36.2 43 33.2" fill="none" stroke="#93c5fd" strokeWidth="2" strokeLinecap="round" />
        <path d="M28 39.5 Q32 36.5 36 39.5" fill="none" stroke={palette.stroke} strokeWidth="2" strokeLinecap="round" />
      </g>
    );
  }
  if (fallStage === 'bawling' || isCrying) {
    return (
      <g data-testid="pet-cry-tears">
        <path d="M21 29 L27 32 L21 35" fill="none" stroke={palette.stroke} strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M43 29 L37 32 L43 35" fill="none" stroke={palette.stroke} strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M27 39 Q32 35 37 39" fill="none" stroke={palette.stroke} strokeWidth="2.1" strokeLinecap="round" />
        <path className="pet-tear-a" d="M22 35 C20 39, 19 42, 21 44 C23 45, 24 41, 22 35 Z" fill="#60a5fa" stroke="#2563eb" strokeWidth="1" />
        <path className="pet-tear-b" d="M42 35 C40 39, 39 42, 41 44 C43 45, 44 41, 42 35 Z" fill="#60a5fa" stroke="#2563eb" strokeWidth="1" />
      </g>
    );
  }
  if (isResting) {
    return (
      <g data-testid="pet-rest-sweat">
        <path d="M21 31 Q25 34.5 29 31" fill="none" stroke={palette.stroke} strokeWidth="2.2" strokeLinecap="round" />
        <path d="M35 31 Q39 34.5 43 31" fill="none" stroke={palette.stroke} strokeWidth="2.2" strokeLinecap="round" />
        <ellipse cx="32" cy="38.5" rx="2.3" ry="1.8" fill="none" stroke={palette.stroke} strokeWidth="1.9" />
        <path className="pet-sweat-drop" d="M50 18 C52 21, 53 23, 51 25 C49 26, 48 24, 49 22 Z" fill="#93c5fd" stroke="#2563eb" strokeWidth="1" />
      </g>
    );
  }
  if (isFloatingStunt) {
    return (
      <>
        <path d="M21 32 Q25 27 29 32" fill="none" stroke={palette.stroke} strokeWidth="2.2" strokeLinecap="round" />
        <path d="M35 32 Q39 27 43 32" fill="none" stroke={palette.stroke} strokeWidth="2.2" strokeLinecap="round" />
        <path d="M28 37 Q32 41.5 36 37" fill="none" stroke={palette.stroke} strokeWidth="2.1" strokeLinecap="round" />
      </>
    );
  }
  if (isBoostedExcited) {
    return (
      <>
        <path d="M21 29 L27 32 L21 34" fill="none" stroke={palette.stroke} strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M43 29 L37 32 L43 34" fill="none" stroke={palette.stroke} strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M28 37 Q32 41 36 37" fill="none" stroke={palette.stroke} strokeWidth="2.1" strokeLinecap="round" />
      </>
    );
  }
  if (isDragged) {
    return (
      <>
        <path d="M22 29 L26 33 M26 29 L22 33" stroke={palette.stroke} strokeWidth="2.1" strokeLinecap="round" />
        <path d="M38 29 L42 33 M42 29 L38 33" stroke={palette.stroke} strokeWidth="2.1" strokeLinecap="round" />
        <path d="M28 38 Q30 36 32 38 Q34 40 36 38" fill="none" stroke={palette.stroke} strokeWidth="2" strokeLinecap="round" />
      </>
    );
  }
  if (state === 'IDLE' && idleAction === 'sleep') {
    return (
      <g data-testid="pet-idle-sleep">
        <path d="M21 32 Q25 35 29 32" fill="none" stroke={palette.stroke} strokeWidth="2.1" strokeLinecap="round" />
        <path d="M35 32 Q39 35 43 32" fill="none" stroke={palette.stroke} strokeWidth="2.1" strokeLinecap="round" />
        <path d="M30 37.5 Q32 38.5 34 37.5" fill="none" stroke={palette.stroke} strokeWidth="1.8" strokeLinecap="round" />
        <text x="47" y="14" fontSize="9" fontWeight="800" fill={palette.stroke} className="pet-zzz-a">z</text>
        <text x="53" y="6" fontSize="11" fontWeight="800" fill={palette.stroke} className="pet-zzz-b">Z</text>
      </g>
    );
  }
  if (state === 'IDLE' && idleAction === 'yawn') {
    return (
      <g data-testid="pet-idle-yawn">
        <path d="M21 31 Q25 28.5 29 31" fill="none" stroke={palette.stroke} strokeWidth="2.1" strokeLinecap="round" />
        <path d="M35 31 Q39 28.5 43 31" fill="none" stroke={palette.stroke} strokeWidth="2.1" strokeLinecap="round" />
        <ellipse cx="32" cy="38" rx="3.2" ry="3.8" fill={palette.stroke} />
        <ellipse cx="32" cy="40" rx="1.8" ry="1.2" fill={palette.cheek} />
      </g>
    );
  }
  if (state === 'IDLE' && idleAction === 'peek') {
    return (
      <g data-testid="pet-idle-peek">
        <circle cx="26.5" cy="30.5" r="2.9" fill={palette.stroke} />
        <circle cx="27.4" cy="29.5" r="0.95" fill="#fff" />
        <circle cx="40.5" cy="30.5" r="2.9" fill={palette.stroke} />
        <circle cx="41.4" cy="29.5" r="0.95" fill="#fff" />
        <circle cx="33" cy="37.5" r="1.5" fill="none" stroke={palette.stroke} strokeWidth="1.8" />
      </g>
    );
  }
  if (state === 'IDLE' && idleAction === 'jelly') {
    return (
      <g data-testid="pet-idle-jelly">
        <path d="M21 32 Q25 27 29 32" fill="none" stroke={palette.stroke} strokeWidth="2.2" strokeLinecap="round" />
        <path d="M35 32 Q39 27 43 32" fill="none" stroke={palette.stroke} strokeWidth="2.2" strokeLinecap="round" />
        <path d="M28 36.5 Q32 41 36 36.5" fill="none" stroke={palette.stroke} strokeWidth="2.1" strokeLinecap="round" />
      </g>
    );
  }
  if (state === 'IDLE' && idleAction === 'chew') {
    return (
      <g data-testid="pet-idle-chew">
        <path d="M21 32 Q25 27 29 32" fill="none" stroke={palette.stroke} strokeWidth="2.2" strokeLinecap="round" />
        <path d="M35 32 Q39 27 43 32" fill="none" stroke={palette.stroke} strokeWidth="2.2" strokeLinecap="round" />
        <ellipse cx="19.5" cy="36" rx="4.2" ry="2.4" fill={palette.cheek} opacity="0.88" />
        <ellipse cx="44.5" cy="36" rx="4.2" ry="2.4" fill={palette.cheek} opacity="0.88" />
        <ellipse cx="32" cy="38" rx="3" ry="2.2" fill={palette.stroke} className="pet-chew-mouth" />
      </g>
    );
  }
  return (
    <>
      <g ref={pupilRef} data-testid="pet-eye-pupils" style={{ willChange: 'transform' }}>
        <circle cx="25" cy="31" r="2.7" fill={palette.stroke} />
        <circle cx="25.8" cy="30" r="0.9" fill="#fff" />
        <circle cx="39" cy="31" r="2.7" fill={palette.stroke} />
        <circle cx="39.8" cy="30" r="0.9" fill="#fff" />
      </g>
      <path d="M29 36.5 Q32 39.5 35 36.5" fill="none" stroke={palette.stroke} strokeWidth="2" strokeLinecap="round" />
    </>
  );
};
