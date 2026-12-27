'use client';

import React, { useEffect, useRef, useState } from 'react';
import { PLAYABLE_LIMIT, WORLD_SIZE } from '@/lib/game/config';
import { getTerrainHeight, WATER_LEVEL } from '@/lib/game/terrain';
import { HUDState } from '@/lib/game/types';

interface WorldMapProps {
  hud: HUDState;
}

const MAP_RES = 260;

export function WorldMap({ hud }: WorldMapProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [cursorCoords, setCursorCoords] = useState<{ x: number; z: number } | null>(null);

  // Render real terrain contours + river/lagoon bathymetry once onto offscreen map canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const img = ctx.createImageData(MAP_RES, MAP_RES);
    const data = img.data;
    const half = WORLD_SIZE * 0.5;

    for (let py = 0; py < MAP_RES; py++) {
      const wz = -half + (py / (MAP_RES - 1)) * WORLD_SIZE;
      for (let px = 0; px < MAP_RES; px++) {
        const wx = -half + (px / (MAP_RES - 1)) * WORLD_SIZE;
        const h = getTerrainHeight(wx, wz);
        const idx = (py * MAP_RES + px) * 4;

        let r = 18;
        let g = 34;
        let b = 46;

        if (h < WATER_LEVEL) {
          // Deep to shallow water gradient
          const depth = Math.min(1, (WATER_LEVEL - h) / 4.5);
          r = Math.round(28 - depth * 18);
          g = Math.round(122 - depth * 68);
          b = Math.round(156 - depth * 54);
          // Crisp shoreline highlight rim
          if (WATER_LEVEL - h < 0.25) {
            r = 88;
            g = 212;
            b = 232;
          }
        } else {
          // Dry terrain elevation bands (mossy lowlands -> violet ridges)
          const t = Math.min(1, (h - WATER_LEVEL) / 18);
          r = Math.round(22 + t * 44);
          g = Math.round(42 + t * 28 - Math.max(0, t - 0.5) * 20);
          b = Math.round(52 + t * 58);

          // Subtle topographic contour rings every 2.5 units
          const band = Math.abs(((h - WATER_LEVEL) % 2.5) - 1.25);
          if (band > 1.15) {
            r = Math.min(255, r + 14);
            g = Math.min(255, g + 18);
            b = Math.min(255, b + 20);
          }
        }

        data[idx] = r;
        data[idx + 1] = g;
        data[idx + 2] = b;
        data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  }, []);

  const worldToPct = (wx: number, wz: number) => ({
    left: ((wx + WORLD_SIZE * 0.5) / WORLD_SIZE) * 100,
    top: ((wz + WORLD_SIZE * 0.5) / WORLD_SIZE) * 100,
  });

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width;
    const ny = (e.clientY - rect.top) / rect.height;
    setCursorCoords({
      x: Math.round((nx - 0.5) * WORLD_SIZE),
      z: Math.round((ny - 0.5) * WORLD_SIZE),
    });
  };

  const playerPct = worldToPct(hud.playerX, hud.playerZ);
  const outpostPct = worldToPct(hud.outpostPos.x, hud.outpostPos.z);
  const yawDeg = (-hud.yaw * 180) / Math.PI;
  const windDeg = Math.round(((hud.windAngle * 180) / Math.PI + 360) % 360);

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      {/* Main Top-Down Reserve Map */}
      <div className="lg:col-span-9">
        <div
          onMouseMove={handleMouseMove}
          onMouseLeave={() => setCursorCoords(null)}
          className="relative mx-auto aspect-square w-full max-w-[540px] overflow-hidden rounded-xl border border-cyan-400/50 bg-[#06131f] shadow-[0_0_28px_rgba(34,211,238,0.16)]"
        >
          <canvas
            ref={canvasRef}
            width={MAP_RES}
            height={MAP_RES}
            className="h-full w-full object-cover"
          />

          {/* Subtle Grid Overlay + Playable Reserve Border */}
          <div className="pointer-events-none absolute inset-0 border border-cyan-500/20">
            <div className="absolute inset-x-0 top-1/2 h-px bg-cyan-300/15" />
            <div className="absolute inset-y-0 left-1/2 w-px bg-cyan-300/15" />
            <div
              className="absolute border border-dashed border-cyan-400/35"
              style={{
                left: `${((WORLD_SIZE * 0.5 - PLAYABLE_LIMIT) / WORLD_SIZE) * 100}%`,
                top: `${((WORLD_SIZE * 0.5 - PLAYABLE_LIMIT) / WORLD_SIZE) * 100}%`,
                right: `${((WORLD_SIZE * 0.5 - PLAYABLE_LIMIT) / WORLD_SIZE) * 100}%`,
                bottom: `${((WORLD_SIZE * 0.5 - PLAYABLE_LIMIT) / WORLD_SIZE) * 100}%`,
              }}
            />
          </div>

          {/* Highlighted / Discovered Need Zones */}
          {hud.minimapZones.map((z, idx) => {
            if (!z.discovered) return null;
            const pos = worldToPct(z.x, z.z);
            const colorClass =
              z.type === 'feed'
                ? 'border-emerald-300 bg-emerald-400/35 text-emerald-100'
                : z.type === 'drink'
                  ? 'border-cyan-300 bg-cyan-400/35 text-cyan-100'
                  : 'border-violet-300 bg-violet-400/35 text-violet-100';
            return (
              <div
                key={`z-${idx}`}
                style={{ left: `${pos.left}%`, top: `${pos.top}%` }}
                title={z.label}
                className={`absolute h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 shadow ${colorClass}`}
              />
            );
          })}

          {/* Highlighted / Pinned Animal Tracks */}
          {hud.minimapTracks.map((t, idx) => {
            const pos = worldToPct(t.x, t.z);
            return (
              <div
                key={`t-${idx}`}
                style={{ left: `${pos.left}%`, top: `${pos.top}%` }}
                className={`pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full ${
                  t.type === 'blood'
                    ? 'h-2 w-2 bg-rose-400 shadow-[0_0_6px_#fb7185]'
                    : t.focused
                      ? 'h-2 w-2 bg-amber-300 shadow-[0_0_6px_#fcd34d]'
                      : 'h-1.5 w-1.5 bg-cyan-300/80'
                }`}
              />
            );
          })}

          {/* Deployed Hunting Tree Stands */}
          {hud.minimapStands.map((s, idx) => {
            const pos = worldToPct(s.x, s.z);
            return (
              <div
                key={`s-${idx}`}
                style={{ left: `${pos.left}%`, top: `${pos.top}%` }}
                title="Deployed Hunting Stand"
                className="pointer-events-none absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rotate-45 border border-rose-200 bg-rose-500 shadow-[0_0_8px_#f43f5e]"
              />
            );
          })}

          {/* Outpost Camp Marker */}
          <div
            style={{ left: `${outpostPct.left}%`, top: `${outpostPct.top}%` }}
            title="Outpost Camp"
            className="absolute flex h-5 w-5 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded border border-amber-200 bg-amber-500 text-[10px] font-black text-slate-950 shadow-[0_0_12px_#fbbf24]"
          >
            ⌂
          </div>

          {/* Live Player Position & Heading Arrow */}
          <div
            style={{
              left: `${playerPct.left}%`,
              top: `${playerPct.top}%`,
              transform: `translate(-50%, -50%) rotate(${yawDeg}deg)`,
            }}
            title={`Player (${Math.round(hud.playerX)}, ${Math.round(hud.playerZ)})`}
            className="pointer-events-none absolute"
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5 drop-shadow-[0_0_8px_rgba(34,211,238,0.9)]">
              <polygon points="12,2 20,20 12,15 4,20" fill="#22d3ee" stroke="#ffffff" strokeWidth="1.4" />
            </svg>
          </div>

          {/* Compass Cardinal Labels */}
          <span className="pointer-events-none absolute left-1/2 top-1.5 -translate-x-1/2 rounded bg-slate-950/70 px-1.5 py-0.5 font-mono text-[10px] font-bold text-cyan-200">
            N
          </span>
          <span className="pointer-events-none absolute bottom-1.5 left-1/2 -translate-x-1/2 rounded bg-slate-950/70 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-300">
            S
          </span>
          <span className="pointer-events-none absolute left-1.5 top-1/2 -translate-y-1/2 rounded bg-slate-950/70 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-300">
            W
          </span>
          <span className="pointer-events-none absolute right-1.5 top-1/2 -translate-y-1/2 rounded bg-slate-950/70 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-300">
            E
          </span>

          {/* Cursor World Coordinate Readout */}
          {cursorCoords && (
            <div className="pointer-events-none absolute bottom-2 right-2 rounded border border-cyan-500/40 bg-slate-950/85 px-2 py-0.5 font-mono text-[10px] text-cyan-200">
              X: {cursorCoords.x}m • Z: {cursorCoords.z}m
            </div>
          )}
        </div>
      </div>

      {/* Right Side Legend & Reserve Telemetry */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-700/80 bg-slate-950/70 p-4 text-xs lg:col-span-3">
        <div>
          <div className="text-[10px] font-bold uppercase tracking-wider text-cyan-300">
            Reserve Sector Map
          </div>
          <div className="mt-0.5 text-sm font-extrabold text-white">
            Luminous Canopy Valley
          </div>
          <div className="mt-1 font-mono text-[11px] text-slate-300">
            You: ({Math.round(hud.playerX)}, {Math.round(hud.playerZ)})
          </div>
          <div className="text-[11px] text-sky-300">
            Wind: {hud.windSpeed.toFixed(1)} m/s ({windDeg}°)
          </div>
        </div>

        <div className="space-y-2 border-t border-slate-800 pt-3">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Map Legend
          </div>
          <div className="flex items-center gap-2 text-slate-200">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-cyan-400" />
            <span>Your Position &amp; Facing</span>
          </div>
          <div className="flex items-center gap-2 text-slate-200">
            <span className="inline-flex h-4 w-4 items-center justify-center rounded bg-amber-500 text-[9px] font-bold text-slate-950">⌂</span>
            <span>Outpost Camp</span>
          </div>
          <div className="flex items-center gap-2 text-slate-200">
            <span className="inline-block h-3 w-3 rounded-full border border-emerald-300 bg-emerald-400/50" />
            <span>Feed Zone (Highlighted)</span>
          </div>
          <div className="flex items-center gap-2 text-slate-200">
            <span className="inline-block h-3 w-3 rounded-full border border-cyan-300 bg-cyan-400/50" />
            <span>Water Zone (Highlighted)</span>
          </div>
          <div className="flex items-center gap-2 text-slate-200">
            <span className="inline-block h-3 w-3 rounded-full border border-violet-300 bg-violet-400/50" />
            <span>Rest / Sleep Zone</span>
          </div>
          <div className="flex items-center gap-2 text-slate-200">
            <span className="inline-block h-2.5 w-2.5 rotate-45 bg-rose-500" />
            <span>Tree Hunting Stand</span>
          </div>
          <div className="flex items-center gap-2 text-slate-200">
            <span className="inline-block h-2 w-2 rounded-full bg-amber-300" />
            <span>Pinned / Highlighted Tracks</span>
          </div>
        </div>

        <div className="mt-auto rounded-lg border border-slate-800 bg-slate-900/60 p-2.5 text-[10px] leading-relaxed text-slate-400">
          Need Zones remain hidden on the map until you walk up and highlight them with <span className="font-mono font-bold text-white">[E]</span> (or inspect a track inside them).
        </div>
      </div>
    </div>
  );
}
