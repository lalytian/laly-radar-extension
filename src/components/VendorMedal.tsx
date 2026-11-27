import React, { useEffect, useState } from 'react';
import { formatVendorInitial } from '../lib/format';
import {
  buildFaviconFallbackUrl,
  getDeterministicBrandColor,
  matchBuiltinVendor,
  type SvgShape,
} from '../lib/vendorIcons';

export interface VendorMedalProps {
  vendor?: string;
  title?: string;
  url?: string;
  navIconByHost?: Map<string, string>;
  variant?: 'permanent' | 'stamp' | 'plain';
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_SPEC = {
  xs: { outer: 16, inner: 12, font: 7 },
  sm: { outer: 22, inner: 17, font: 9 },
  md: { outer: 28, inner: 22, font: 11 },
  lg: { outer: 38, inner: 30, font: 14 },
} as const;

function renderShape(shape: SvgShape, idx: number): React.ReactNode {
  switch (shape.tag) {
    case 'path':
      return (
        <path
          key={idx}
          d={shape.d}
          fill={shape.fill}
          stroke={shape.stroke}
          strokeWidth={shape.strokeWidth}
          strokeLinecap={shape.strokeLinecap}
          strokeLinejoin={shape.strokeLinejoin}
          opacity={shape.opacity}
        />
      );
    case 'circle':
      return (
        <circle
          key={idx}
          cx={shape.cx}
          cy={shape.cy}
          r={shape.r}
          fill={shape.fill}
          stroke={shape.stroke}
          strokeWidth={shape.strokeWidth}
          opacity={shape.opacity}
        />
      );
    case 'rect':
      return (
        <rect
          key={idx}
          x={shape.x}
          y={shape.y}
          width={shape.width}
          height={shape.height}
          rx={shape.rx}
          fill={shape.fill}
          stroke={shape.stroke}
          strokeWidth={shape.strokeWidth}
          opacity={shape.opacity}
        />
      );
    case 'polygon':
      return (
        <polygon
          key={idx}
          points={shape.points}
          fill={shape.fill}
          stroke={shape.stroke}
          strokeWidth={shape.strokeWidth}
          opacity={shape.opacity}
        />
      );
  }
}

export const VendorMedal: React.FC<VendorMedalProps> = ({
  vendor,
  title,
  url,
  navIconByHost,
  variant = 'plain',
  size = 'sm',
  className = '',
}) => {
  const builtin = matchBuiltinVendor(vendor, title, url);
  const faviconUrl = builtin ? null : buildFaviconFallbackUrl(url, navIconByHost);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [faviconUrl]);

  const spec = SIZE_SPEC[size];
  const label = vendor || title || 'L';
  const palette = getDeterministicBrandColor(label);
  const initial = formatVendorInitial(label);

  const outerStyle: React.CSSProperties =
    variant === 'permanent'
      ? {
          width: spec.outer,
          height: spec.outer,
          background: 'linear-gradient(135deg, #fef08a 0%, #f59e0b 52%, #b45309 100%)',
          boxShadow: '0 1px 3px rgba(180, 83, 9, 0.35)',
        }
      : variant === 'stamp'
        ? {
            width: spec.outer,
            height: spec.outer,
            background: '#ecfdf5',
            border: '1.5px solid #16a34a',
          }
        : {
            width: spec.outer,
            height: spec.outer,
            background: '#ffffff',
            border: '1px solid var(--line)',
          };

  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center rounded-full ${className}`}
      style={outerStyle}
      title={builtin?.label || label}
    >
      <span
        className="inline-flex items-center justify-center overflow-hidden rounded-full"
        style={{
          width: spec.inner,
          height: spec.inner,
          background: builtin ? '#ffffff' : faviconUrl && !imgFailed ? '#ffffff' : palette.bg,
          color: palette.fg,
          border:
            variant === 'permanent'
              ? '1px solid rgba(255, 255, 255, 0.85)'
              : 'none',
        }}
      >
        {builtin ? (
          <svg
            viewBox="0 0 24 24"
            width={Math.round(spec.inner * 0.84)}
            height={Math.round(spec.inner * 0.84)}
            aria-hidden="true"
          >
            {builtin.shapes.map((s, idx) => renderShape(s, idx))}
          </svg>
        ) : faviconUrl && !imgFailed ? (
          <img
            src={faviconUrl}
            alt=""
            loading="lazy"
            onError={() => setImgFailed(true)}
            className="h-[78%] w-[78%] object-contain"
          />
        ) : (
          <span
            className="font-bold leading-none select-none"
            style={{ fontSize: spec.font }}
          >
            {initial}
          </span>
        )}
      </span>

      {variant === 'permanent' && (size === 'md' || size === 'lg') && (
        <span
          className="absolute -bottom-0.5 -right-0.5 inline-flex items-center justify-center rounded-full border border-white font-bold leading-none"
          style={{
            width: size === 'lg' ? 13 : 10,
            height: size === 'lg' ? 13 : 10,
            fontSize: size === 'lg' ? 8 : 6.5,
            background: '#d97706',
            color: '#fffefa',
          }}
        >
          ★
        </span>
      )}
    </span>
  );
};
