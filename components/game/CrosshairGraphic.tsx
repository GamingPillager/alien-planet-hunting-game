'use client';

import React from 'react';
import { CrosshairStyle, ScopeReticleStyle } from '@/lib/game/types';

export function CrosshairSvg({
  styleId,
  size = 36,
  className = '',
}: {
  styleId: CrosshairStyle;
  size?: number;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      {styleId === 'retro_cross' && (
        <>
          <circle cx="18" cy="18" r="1.8" fill="#a5f3fc" />
          <line x1="18" y1="7" x2="18" y2="12" stroke="#67e8f9" strokeWidth="1.5" />
          <line x1="18" y1="24" x2="18" y2="29" stroke="#67e8f9" strokeWidth="1.5" />
          <line x1="7" y1="18" x2="12" y2="18" stroke="#67e8f9" strokeWidth="1.5" />
          <line x1="24" y1="18" x2="29" y2="18" stroke="#67e8f9" strokeWidth="1.5" />
        </>
      )}

      {styleId === 'dot' && (
        <>
          <circle cx="18" cy="18" r="3.4" fill="rgba(34,211,238,0.22)" />
          <circle cx="18" cy="18" r="2.1" fill="#a5f3fc" />
        </>
      )}

      {styleId === 'ring_dot' && (
        <>
          <circle cx="18" cy="18" r="9.5" stroke="#67e8f9" strokeWidth="1.3" strokeOpacity="0.85" />
          <circle cx="18" cy="18" r="1.8" fill="#a5f3fc" />
        </>
      )}

      {styleId === 'crosshair' && (
        <>
          <line x1="18" y1="3" x2="18" y2="13.5" stroke="#67e8f9" strokeWidth="1.3" />
          <line x1="18" y1="22.5" x2="18" y2="33" stroke="#67e8f9" strokeWidth="1.3" />
          <line x1="3" y1="18" x2="13.5" y2="18" stroke="#67e8f9" strokeWidth="1.3" />
          <line x1="22.5" y1="18" x2="33" y2="18" stroke="#67e8f9" strokeWidth="1.3" />
          <circle cx="18" cy="18" r="1.1" fill="#e0f2fe" />
        </>
      )}

      {styleId === 'chevron' && (
        <>
          <polyline
            points="11,22 18,14 25,22"
            stroke="#67e8f9"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="18" cy="18" r="1.1" fill="#fb7185" />
        </>
      )}

      {styleId === 't_post' && (
        <>
          <line x1="6" y1="18" x2="13.5" y2="18" stroke="#67e8f9" strokeWidth="1.6" />
          <line x1="22.5" y1="18" x2="30" y2="18" stroke="#67e8f9" strokeWidth="1.6" />
          <line x1="18" y1="22.5" x2="18" y2="31" stroke="#67e8f9" strokeWidth="1.9" />
          <circle cx="18" cy="18" r="1.5" fill="#fb7185" />
        </>
      )}

      {styleId === 'brackets' && (
        <>
          <polyline points="11,10 7,10 7,26 11,26" stroke="#67e8f9" strokeWidth="1.5" />
          <polyline points="25,10 29,10 29,26 25,26" stroke="#67e8f9" strokeWidth="1.5" />
          <circle cx="18" cy="18" r="1.7" fill="#a5f3fc" />
        </>
      )}

      {styleId === 'diamond' && (
        <>
          <polygon
            points="18,7 29,18 18,29 7,18"
            stroke="#67e8f9"
            strokeWidth="1.35"
            strokeOpacity="0.9"
          />
          <circle cx="18" cy="18" r="1.7" fill="#a5f3fc" />
        </>
      )}
    </svg>
  );
}

export function ScopeReticleSvg({
  styleId,
  preview = false,
}: {
  styleId: ScopeReticleStyle;
  preview?: boolean;
}) {
  const stroke = preview ? '#67e8f9' : 'rgba(103, 232, 249, 0.72)';
  const strokeSoft = preview ? 'rgba(103,232,249,0.55)' : 'rgba(103, 232, 249, 0.45)';
  const dotColor = '#fb7185';

  return (
    <svg
      viewBox="0 0 200 200"
      className={preview ? 'h-16 w-16' : 'h-full w-full'}
      fill="none"
      aria-hidden="true"
    >
      {preview && (
        <circle cx="100" cy="100" r="94" stroke="rgba(34,211,238,0.4)" strokeWidth="2" />
      )}

      {styleId === 'ballistic_grid' && (
        <>
          <line x1="0" y1="100" x2="200" y2="100" stroke={strokeSoft} strokeWidth="0.9" />
          <line x1="100" y1="0" x2="100" y2="200" stroke={strokeSoft} strokeWidth="0.9" />
          {[-4, -3, -2, -1, 1, 2, 3, 4].map((n) => (
            <React.Fragment key={n}>
              <line
                x1={100 + n * 16}
                y1={n % 2 === 0 ? 94 : 96.5}
                x2={100 + n * 16}
                y2={n % 2 === 0 ? 106 : 103.5}
                stroke={stroke}
                strokeWidth="0.9"
              />
              <line
                x1={n % 2 === 0 ? 94 : 96.5}
                y1={100 + n * 16}
                x2={n % 2 === 0 ? 106 : 103.5}
                y2={100 + n * 16}
                stroke={stroke}
                strokeWidth="0.9"
              />
            </React.Fragment>
          ))}
          <circle cx="100" cy="100" r={preview ? 3.2 : 1.8} fill={dotColor} />
        </>
      )}

      {styleId === 'mil_dot' && (
        <>
          <line x1="0" y1="100" x2="200" y2="100" stroke={strokeSoft} strokeWidth="0.8" />
          <line x1="100" y1="0" x2="100" y2="200" stroke={strokeSoft} strokeWidth="0.8" />
          {[-3, -2, -1, 1, 2, 3].map((n) => (
            <React.Fragment key={n}>
              <circle cx={100 + n * 18} cy="100" r={preview ? 2.4 : 1.5} fill={stroke} />
              <circle cx="100" cy={100 + n * 18} r={preview ? 2.4 : 1.5} fill={stroke} />
            </React.Fragment>
          ))}
          {/* Extra windage drop dots */}
          {[-2, -1, 1, 2].map((n) => (
            <circle
              key={`d-${n}`}
              cx={100 + n * 12}
              cy="136"
              r={preview ? 1.8 : 1.1}
              fill={strokeSoft}
            />
          ))}
          <circle cx="100" cy="100" r={preview ? 3 : 1.6} fill={dotColor} />
        </>
      )}

      {styleId === 'duplex' && (
        <>
          {/* Thick outer duplex posts */}
          <line x1="0" y1="100" x2="58" y2="100" stroke={stroke} strokeWidth={preview ? 5 : 3.6} />
          <line x1="142" y1="100" x2="200" y2="100" stroke={stroke} strokeWidth={preview ? 5 : 3.6} />
          <line x1="100" y1="142" x2="100" y2="200" stroke={stroke} strokeWidth={preview ? 5 : 3.6} />
          <line x1="100" y1="0" x2="100" y2="58" stroke={stroke} strokeWidth={preview ? 4 : 2.8} />
          {/* Fine inner crosshairs */}
          <line x1="58" y1="100" x2="142" y2="100" stroke={strokeSoft} strokeWidth="0.9" />
          <line x1="100" y1="58" x2="100" y2="142" stroke={strokeSoft} strokeWidth="0.9" />
          <circle cx="100" cy="100" r={preview ? 2.6 : 1.4} fill={dotColor} />
        </>
      )}

      {styleId === 'bionic_ring' && (
        <>
          <circle cx="100" cy="100" r="24" stroke={stroke} strokeWidth="1.2" />
          <circle
            cx="100"
            cy="100"
            r="58"
            stroke={strokeSoft}
            strokeWidth="0.9"
            strokeDasharray="6 6"
          />
          <line x1="0" y1="100" x2="70" y2="100" stroke={stroke} strokeWidth="1.1" />
          <line x1="130" y1="100" x2="200" y2="100" stroke={stroke} strokeWidth="1.1" />
          <line x1="100" y1="130" x2="100" y2="200" stroke={stroke} strokeWidth="1.1" />
          <polyline
            points="92,108 100,100 108,108"
            stroke={dotColor}
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="100" cy="100" r={preview ? 2.2 : 1.3} fill={dotColor} />
        </>
      )}
    </svg>
  );
}
