'use client';

import React from 'react';
import {
  MinimapStandPoint,
  MinimapTrackPoint,
  MinimapZonePoint,
} from '@/lib/game/types';

interface MinimapProps {
  playerX: number;
  playerZ: number;
  yaw: number;
  windAngle: number;
  outpostPos: { x: number; z: number };
  camps?: { id: string; name: string; x: number; z: number; discovered: boolean }[];
  tracks: MinimapTrackPoint[];
  zones: MinimapZonePoint[];
  stands: MinimapStandPoint[];
  focusedSpeciesName: string | null;
}

const MAP_RADIUS_METERS = 210;
const SIZE = 152;
const CENTER = SIZE / 2;

export function Minimap({
  playerX,
  playerZ,
  yaw,
  windAngle,
  outpostPos,
  camps,
  tracks,
  zones,
  stands,
  focusedSpeciesName,
}: MinimapProps) {
  const toMap = (wx: number, wz: number) => {
    const dx = wx - playerX;
    const dz = wz - playerZ;
    const scale = (SIZE * 0.45) / MAP_RADIUS_METERS;
    return {
      mx: CENTER + dx * scale,
      my: CENTER + dz * scale,
      inBounds: Math.hypot(dx, dz) <= MAP_RADIUS_METERS * 1.05,
    };
  };

  // Player forward in world is (-sin(yaw), -cos(yaw)) -> on map (+x right, +z down)
  const headingDeg = (-yaw * 180) / Math.PI;
  const windX = Math.cos(windAngle) * 18;
  const windY = Math.sin(windAngle) * 18;
  const campList = camps ?? [
    { id: 'main', name: 'Base Outpost', x: outpostPos.x, z: outpostPos.z, discovered: true },
  ];

  return (
    <div className="pointer-events-none flex flex-col items-end gap-1.5 select-none">
      {/* Radar Frame */}
      <div className="relative rounded-full border border-cyan-400/35 bg-[#040d18]/80 p-1 shadow-[0_0_24px_rgba(34,211,238,0.16),inset_0_0_16px_rgba(34,211,238,0.08)] backdrop-blur-sm">
        {/* Outer cardinal micro-ring */}
        <div className="pointer-events-none absolute -inset-1 rounded-full border border-cyan-400/15" />

        <svg width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`}>
          <defs>
            <clipPath id="minimap-clip">
              <circle cx={CENTER} cy={CENTER} r={CENTER - 2} />
            </clipPath>
            <radialGradient id="minimap-bg" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="rgba(14, 116, 144, 0.16)" />
              <stop offset="70%" stopColor="rgba(4, 13, 24, 0.08)" />
              <stop offset="100%" stopColor="rgba(34, 211, 238, 0.12)" />
            </radialGradient>
          </defs>

          <g clipPath="url(#minimap-clip)">
            <circle cx={CENTER} cy={CENTER} r={CENTER - 2} fill="url(#minimap-bg)" />

            {/* Subtle retro scanline bands */}
            <circle
              cx={CENTER}
              cy={CENTER}
              r={CENTER * 0.34}
              fill="none"
              stroke="rgba(34,211,238,0.16)"
              strokeDasharray="2 3"
            />
            <circle
              cx={CENTER}
              cy={CENTER}
              r={CENTER * 0.67}
              fill="none"
              stroke="rgba(34,211,238,0.16)"
              strokeDasharray="2 3"
            />
            <line
              x1={CENTER}
              y1={6}
              x2={CENTER}
              y2={SIZE - 6}
              stroke="rgba(34,211,238,0.1)"
            />
            <line
              x1={6}
              y1={CENTER}
              x2={SIZE - 6}
              y2={CENTER}
              stroke="rgba(34,211,238,0.1)"
            />

            {/* Outer degree tick marks */}
            {Array.from({ length: 12 }).map((_, i) => {
              const a = (i * Math.PI) / 6;
              const r1 = CENTER - (i % 3 === 0 ? 8 : 5);
              const r2 = CENTER - 2;
              return (
                <line
                  key={`tk-${i}`}
                  x1={CENTER + Math.cos(a) * r1}
                  y1={CENTER + Math.sin(a) * r1}
                  x2={CENTER + Math.cos(a) * r2}
                  y2={CENTER + Math.sin(a) * r2}
                  stroke={i % 3 === 0 ? 'rgba(103,232,249,0.5)' : 'rgba(103,232,249,0.22)'}
                  strokeWidth={i % 3 === 0 ? 1.2 : 0.8}
                />
              );
            })}

            {/* Discovered Need Zones */}
            {zones.map((z, i) => {
              if (!z.discovered) return null;
              const p = toMap(z.x, z.z);
              if (!p.inBounds) return null;
              const fill =
                z.type === 'feed'
                  ? '#4ade80'
                  : z.type === 'drink'
                    ? '#22d3ee'
                    : '#c084fc';
              return (
                <circle
                  key={`z-${i}`}
                  cx={p.mx}
                  cy={p.my}
                  r={4.1}
                  fill={fill}
                  fillOpacity={0.3}
                  stroke={fill}
                  strokeWidth={1.1}
                />
              );
            })}

            {/* Outpost Camps */}
            {campList.map((c) => {
              const p = toMap(c.x, c.z);
              if (!p.inBounds) return null;
              return (
                <g key={`c-${c.id}`} transform={`translate(${p.mx}, ${p.my})`}>
                  <text
                    x={0}
                    y={-7.5}
                    textAnchor="middle"
                    fontSize="5.4"
                    fontFamily="monospace"
                    fontWeight="bold"
                    fill={c.discovered ? '#fde68a' : '#cbd5e1'}
                    stroke="#040d18"
                    strokeWidth={1.6}
                    paintOrder="stroke fill"
                  >
                    {c.name}
                  </text>
                  <polygon
                    points="0,-5 4.8,3.8 -4.8,3.8"
                    fill={c.discovered ? '#fb923c' : '#475569'}
                    stroke={c.discovered ? '#fff7ed' : '#94a3b8'}
                    strokeWidth={0.9}
                    opacity={c.discovered ? 1 : 0.72}
                  />
                </g>
              );
            })}

            {/* Deployed Tree Hunting Stands */}
            {stands.map((s, i) => {
              const p = toMap(s.x, s.z);
              if (!p.inBounds) return null;
              return (
                <rect
                  key={`st-${i}`}
                  x={p.mx - 2.8}
                  y={p.my - 2.8}
                  width={5.6}
                  height={5.6}
                  rx={0.5}
                  fill="#22d3ee"
                  stroke="#ecfeff"
                  strokeWidth={0.8}
                />
              );
            })}

            {/* Inspected & Focused Tracks */}
            {tracks.map((t, i) => {
              const p = toMap(t.x, t.z);
              if (!p.inBounds) return null;
              if (t.focused) {
                return (
                  <circle
                    key={`t-${i}`}
                    cx={p.mx}
                    cy={p.my}
                    r={t.type === 'blood' ? 3.3 : 2.8}
                    fill={t.type === 'blood' ? '#fb7185' : '#facc15'}
                    stroke="#fef08a"
                    strokeWidth={0.9}
                  />
                );
              }
              return (
                <circle
                  key={`t-${i}`}
                  cx={p.mx}
                  cy={p.my}
                  r={2.0}
                  fill={t.type === 'blood' ? '#f43f5e' : '#38bdf8'}
                  fillOpacity={0.78}
                />
              );
            })}

            {/* Wind Vector */}
            <g transform={`translate(${CENTER}, ${CENTER})`}>
              <line
                x1={0}
                y1={0}
                x2={windX}
                y2={windY}
                stroke="rgba(110,231,183,0.75)"
                strokeWidth={1.3}
                strokeDasharray="2 2"
              />
            </g>

            {/* Player View Cone & Chevron */}
            <g transform={`translate(${CENTER}, ${CENTER}) rotate(${headingDeg})`}>
              <path
                d="M 0 0 L -15 -34 A 37 37 0 0 1 15 -34 Z"
                fill="rgba(34, 211, 238, 0.2)"
              />
              <polygon points="0,-6.2 4.5,4.8 0,2.2 -4.5,4.8" fill="#a5f3fc" />
            </g>
          </g>

          {/* Cardinals */}
          <text
            x={CENTER}
            y={14}
            textAnchor="middle"
            fontSize="8.5"
            fontFamily="monospace"
            fontWeight="bold"
            fill="#67e8f9"
          >
            N
          </text>
          <text
            x={SIZE - 10}
            y={CENTER + 3}
            textAnchor="middle"
            fontSize="7.5"
            fontFamily="monospace"
            fill="#64748b"
          >
            E
          </text>
          <text
            x={CENTER}
            y={SIZE - 7}
            textAnchor="middle"
            fontSize="7.5"
            fontFamily="monospace"
            fill="#64748b"
          >
            S
          </text>
          <text
            x={10}
            y={CENTER + 3}
            textAnchor="middle"
            fontSize="7.5"
            fontFamily="monospace"
            fill="#64748b"
          >
            W
          </text>
        </svg>
      </div>

      {/* Compact Pin Readout */}
      {focusedSpeciesName ? (
        <div className="border border-amber-400/45 bg-[#191103]/80 px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-amber-200 backdrop-blur-sm">
          TRK // {focusedSpeciesName}
        </div>
      ) : (
        <div className="border border-cyan-400/20 bg-[#040d18]/70 px-2 py-0.5 font-mono text-[9px] uppercase tracking-[0.12em] text-cyan-200/60 backdrop-blur-sm">
          [F] Pin Track
        </div>
      )}
    </div>
  );
}
