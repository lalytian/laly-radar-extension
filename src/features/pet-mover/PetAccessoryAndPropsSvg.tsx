import React from 'react';
import type { PetAccessoryId, PetThemePalette } from './types';

interface PetAerialPropsSvgProps {
  showDroneProp: boolean;
  showParachuteProp: boolean;
  palette: PetThemePalette;
}

export const PetAerialPropsSvg: React.FC<PetAerialPropsSvgProps> = ({
  showDroneProp,
  showParachuteProp,
  palette,
}) => (
  <>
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
  </>
);

interface PetAccessorySvgProps {
  accessory: PetAccessoryId;
}

export const PetAccessorySvg: React.FC<PetAccessorySvgProps> = ({ accessory }) => {
  if (accessory === 'none') return null;

  return (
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
          <path d="M31 1 L32 -1.5 L33 1 L35.5 2 L33 3 L32 5.5 L31 3 L28.5 2 Z" fill="#fde047" />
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
          <circle cx="0" cy="0.5" r="2.4" fill="#fda4af" stroke="#9f1239" strokeWidth="1.4" />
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
  );
};
