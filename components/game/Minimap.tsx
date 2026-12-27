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
  tracks: MinimapTrackPoint[];
  zones: MinimapZonePoint[];
  stands: MinimapStandPoint[];
  focusedSpeciesName: string | null;
}

const MAP_RADIUS_METERS = 210;
const SIZE = 156;
const CENTER = SIZE / 2;

export function Minimap({
  playerX,
  playerZ,
  yaw,
  windAngle,
  outpostPos,
  tracks,
  zones,
  stands,
  focusedSpeciesName,
}: MinimapProps) {
  const toMap = (wx: number, wz: number) => {
    const dx = wx - playerX;
    const dz = wz - playerZ;
    const scale = (SIZE * 0.46) / MAP_RADIUS_METERS;
    return {
      mx: CENTER + dx * scale,
      my: CENTER + dz * scale,
      inBounds: Math.hypot(dx, dz) <= MAP_RADIUS_METERS * 1.05,
    };
  };

  // Player forward in world is (-sin(yaw), -cos(yaw)) -> on map (+x right, +z down)
  const headingDeg = (-yaw * 180) / Math.PI;
  const windX = Math.cos(windAngle) * 16;
  const windY = Math.sin(windAngle) * 16;

  const camp = toMap(outpostPos.x, outpostPos.z);

  return (
    <div className="flex flex-col items-end gap-1.5 select-none pointer-events-none">
      <div className="relative rounded-full border border-cyan-400/40 bg-slate-950/80 shadow-[0_0_24px_rgba(34,211,238,0.18)] backdrop-blur-sm p-1">
        <svg width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`}>
          <defs>
            <clipPath id="minimap-clip">
              <circle cx={CENTER} cy={CENTER} r={CENTER - 2} />
            </clipPath>
          </defs>

          <g clipPath="url(#minimap-clip)">
            {/* Subtle radar rings */}
            <circle
              cx={CENTER}
              cy={CENTER}
              r={CENTER * 0.34}
              fill="none"
              stroke="rgba(56,189,248,0.16)"
              strokeDasharray="3 3"
            />
            <circle
              cx={CENTER}
              cy={CENTER}
              r={CENTER * 0.68}
              fill="none"
              stroke="rgba(56,189,248,0.16)"
              strokeDasharray="3 3"
            />
            <line
              x1={CENTER}
              y1={4}
              x2={CENTER}
              y2={SIZE - 4}
              stroke="rgba(56,189,248,0.1)"
            />
            <line
              x1={4}
              y1={CENTER}
              x2={SIZE - 4}
              y2={CENTER}
              stroke="rgba(56,189,248,0.1)"
            />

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
                  r={4.2}
                  fill={fill}
                  fillOpacity={0.35}
                  stroke={fill}
                  strokeWidth={1.2}
                />
              );
            })}

            {/* Outpost Camp */}
            {camp.inBounds && (
              <g transform={`translate(${camp.mx}, ${camp.my})`}>
                <polygon
                  points="0,-5 5,4 -5,4"
                  fill="#fb923c"
                  stroke="#fff7ed"
                  strokeWidth={0.9}
                />
              </g>
            )}

            {/* Deployed Tree Hunting Stands */}
            {stands.map((s, i) => {
              const p = toMap(s.x, s.z);
              if (!p.inBounds) return null;
              return (
                <rect
                  key={`st-${i}`}
                  x={p.mx - 3}
                  y={p.my - 3}
                  width={6}
                  height={6}
                  rx={1}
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
                  <g key={`t-${i}`}>
                    <circle
                      cx={p.mx}
                      cy={p.my}
                      r={t.type === 'blood' ? 3.5 : 3.0}
                      fill={t.type === 'blood' ? '#fb7185' : '#facc15'}
                      stroke="#fef08a"
                      strokeWidth={1}
                    />
                  </g>
                );
              }
              return (
                <circle
                  key={`t-${i}`}
                  cx={p.mx}
                  cy={p.my}
                  r={2.1}
                  fill={t.type === 'blood' ? '#f43f5e' : '#38bdf8'}
                  fillOpacity={0.75}
                />
              );
            })}

            {/* Player View Cone & Position */}
            <g transform={`translate(${CENTER}, ${CENTER}) rotate(${headingDeg})`}>
              <path
                d="M 0 0 L -14 -34 A 36 36 0 0 1 14 -34 Z"
                fill="rgba(56, 189, 248, 0.18)"
              />
              <polygon points="0,-6 4.5,5 0,2.5 -4.5,5" fill="#e0f2fe" />
            </g>

            {/* Wind Drift Arrow inside edge */}
            <g transform={`translate(${CENTER}, ${CENTER})`}>
              <line
                x1={0}
                y1={0}
                x2={windX}
                y2={windY}
                stroke="rgba(167, 243, 208, 0.7)"
                strokeWidth={1.5}
                strokeDasharray="2 2"
              />
            </g>
          </g>

          <text
            x={CENTER}
            y={12}
            textAnchor="middle"
            fontSize="9"
            fontWeight="bold"
            fill="#94a3b8"
          >
            N
          </text>
        </svg>
      </div>

      {focusedSpeciesName ? (
        <div className="rounded-md border border-amber-400/50 bg-amber-950/80 px-2.5 py-1 text-[11px] font-medium text-amber-200 shadow">
          PINNED TRAIL: {focusedSpeciesName}
        </div>
      ) : (
        <div className="rounded-md border border-slate-700/70 bg-slate-950/70 px-2 py-0.5 text-[10px] text-slate-400">
          Look at track & press [F] to Pin
        </div>
      )}
    </div>
  );
}
