'use client';

import React, { useEffect, useRef, useState } from 'react';
import { PLAYABLE_LIMIT, WORLD_SIZE } from '@/lib/game/config';
import { getTerrainHeight, WATER_LEVEL } from '@/lib/game/terrain';
import { formatXboxButton, GamepadBindings } from '@/lib/game/gamepad';
import { HUDState } from '@/lib/game/types';

interface WorldMapProps {
  hud: HUDState;
  onFastTravelCamp?: (campId?: string) => void;
  gamepadBindings?: GamepadBindings;
}

const MAP_RES = 400;
const MIN_ZOOM = 1;
const MAX_ZOOM = 8;

// Exact 1:1 world positions of the 6 Pandora Floating Rock Islands & Waterfalls (matching lib/game/world.ts)
const FLOATING_ISLAND_WATERFALLS: { x: number; z: number; label: string }[] = [
  { x: -248, z: -158, label: 'Floating Falls NW' },
  { x: -340, z: -265, label: 'High Spire Falls' },
  { x: 320, z: 185, label: 'Canyon Cascade E' },
  { x: 455, z: 295, label: 'Twin Peak Falls' },
  { x: 115, z: -310, label: 'Ridge Falls N' },
  { x: -165, z: 360, label: 'Basin Falls S' },
];

export function WorldMap({ hud, onFastTravelCamp, gamepadBindings }: WorldMapProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const [cursorCoords, setCursorCoords] = useState<{ x: number; z: number } | null>(null);
  const [confirmCampTravel, setConfirmCampTravel] = useState<{
    id: string;
    name: string;
    x: number;
    z: number;
  } | null>(null);
  const [padFocus, setPadFocus] = useState<string | null>(null);
  const [padCursorActive, setPadCursorActive] = useState(false);
  const [zoom, setZoom] = useState(1);
  // Pan center in normalized world coords (-0.5..0.5)
  const [center, setCenter] = useState<{ nx: number; nz: number }>({ nx: 0, nz: 0 });
  const dragRef = useRef<{ active: boolean; startX: number; startY: number; origNx: number; origNz: number }>({
    active: false,
    startX: 0,
    startY: 0,
    origNx: 0,
    origNz: 0,
  });

  // Render exact 1:1 terrain heightfield, mountain ridges, rock cliffs, rivers & lagoons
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
          const depth = Math.min(1, (WATER_LEVEL - h) / 7.5);
          r = Math.round(28 - depth * 18);
          g = Math.round(132 - depth * 72);
          b = Math.round(168 - depth * 56);
          if (WATER_LEVEL - h < 0.35) {
            r = 96;
            g = 220;
            b = 240;
          }
        } else {
          // Elevation bands covering lowlands -> mountain cliffs -> high peaks
          const t = Math.min(1, (h - WATER_LEVEL) / 68);
          r = Math.round(20 + t * 62);
          g = Math.round(40 + t * 34 - Math.max(0, t - 0.55) * 26);
          b = Math.round(48 + t * 72);

          // Crisp topographic contour lines every 6m
          const band = Math.abs(((h - WATER_LEVEL) % 6) - 3);
          if (band > 2.75) {
            r = Math.min(255, r + 18);
            g = Math.min(255, g + 22);
            b = Math.min(255, b + 24);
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

  const clampCenter = (nx: number, nz: number, z: number) => {
    const maxPan = Math.max(0, 0.5 - 0.5 / z);
    return {
      nx: Math.max(-maxPan, Math.min(maxPan, nx)),
      nz: Math.max(-maxPan, Math.min(maxPan, nz)),
    };
  };

  const applyZoom = (nextZoom: number) => {
    const clamped = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Number(nextZoom.toFixed(2))));
    setZoom(clamped);
    setCenter((c) => clampCenter(c.nx, c.nz, clamped));
  };

  const centerOnPlayer = () => {
    const targetNx = hud.playerX / WORLD_SIZE;
    const targetNz = hud.playerZ / WORLD_SIZE;
    const nextZoom = Math.max(zoom, 2);
    setZoom(nextZoom);
    setCenter(clampCenter(targetNx, targetNz, nextZoom));
  };

  // Static 1:1 coordinate inside the zoomed inner layer (canvas & ALL icons share the exact same transform!)
  const layerPct = (wx: number, wz: number) => ({
    left: (wx / WORLD_SIZE + 0.5) * 100,
    top: (wz / WORLD_SIZE + 0.5) * 100,
  });

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.28 : 1 / 1.28;
    applyZoom(zoom * factor);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (zoom <= 1) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      origNx: center.nx,
      origNz: center.nz,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const mx = (e.clientX - rect.left) / rect.width - 0.5;
    const my = (e.clientY - rect.top) / rect.height - 0.5;
    const wx = (mx / zoom + center.nx) * WORLD_SIZE;
    const wz = (my / zoom + center.nz) * WORLD_SIZE;
    setCursorCoords({ x: Math.round(wx), z: Math.round(wz) });

    if (dragRef.current.active) {
      const dxNorm = (e.clientX - dragRef.current.startX) / (rect.width * zoom);
      const dzNorm = (e.clientY - dragRef.current.startY) / (rect.height * zoom);
      setCenter(clampCenter(dragRef.current.origNx - dxNorm, dragRef.current.origNz - dzNorm, zoom));
    }
  };

  const handlePointerUp = () => {
    dragRef.current.active = false;
  };

  const playerPct = layerPct(hud.playerX, hud.playerZ);
  const outpostPct = layerPct(hud.outpostPos.x, hud.outpostPos.z);
  const borderTL = layerPct(-PLAYABLE_LIMIT, -PLAYABLE_LIMIT);
  const borderBR = layerPct(PLAYABLE_LIMIT, PLAYABLE_LIMIT);
  const yawDeg = (-hud.yaw * 180) / Math.PI;
  const windDeg = Math.round(((hud.windAngle * 180) / Math.PI + 360) % 360);

  const allCamps = hud.outpostCamps ?? [
    {
      id: 'main',
      name: 'Base Outpost',
      x: hud.outpostPos.x,
      z: hud.outpostPos.z,
      discovered: true,
    },
  ];
  const discoveredCamps = allCamps.filter((c) => c.discovered);

  // Xbox Controller support inside Interactive Map:
  // D-pad cycles clickable controls (all discovered camps, zoom -, zoom +, Me), Interact activates them!
  const confirmRef = useRef(confirmCampTravel);
  confirmRef.current = confirmCampTravel;
  const focusRef = useRef(padFocus);
  focusRef.current = padFocus;
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  const hudRef = useRef(hud);
  hudRef.current = hud;
  const discoveredRef = useRef(discoveredCamps);
  discoveredRef.current = discoveredCamps;
  const fastTravelRef = useRef(onFastTravelCamp);
  fastTravelRef.current = onFastTravelCamp;

  useEffect(() => {
    const interactBtn = gamepadBindings?.interact ?? 0;
    let prevBtns: boolean[] = [];
    let raf = 0;

    const tick = () => {
      const pads = typeof navigator !== 'undefined' && navigator.getGamepads ? navigator.getGamepads() : [];
      const pad = pads.find((p): p is Gamepad => Boolean(p && p.connected));
      if (pad) {
        const nowBtns = pad.buttons.map((b) => Boolean(b?.pressed));
        const justPressed = (idx: number) => idx >= 0 && nowBtns[idx] && !prevBtns[idx];
        const camps = discoveredRef.current;
        const targets = [
          ...camps.map((c) => `camp:${c.id}`),
          'zoomOut',
          'zoomIn',
          'me',
        ];

        if (justPressed(12) || justPressed(14)) {
          setPadCursorActive(true);
          const cur = focusRef.current;
          const curIdx = cur ? targets.indexOf(cur) : -1;
          const nextIdx = curIdx >= 0 ? (curIdx - 1 + targets.length) % targets.length : 0;
          setPadFocus(targets[nextIdx]);
        } else if (justPressed(13) || justPressed(15)) {
          setPadCursorActive(true);
          const cur = focusRef.current;
          const curIdx = cur ? targets.indexOf(cur) : -1;
          const nextIdx = curIdx >= 0 ? (curIdx + 1) % targets.length : 0;
          setPadFocus(targets[nextIdx]);
        } else if (justPressed(1) && confirmRef.current) {
          setConfirmCampTravel(null);
        } else if (justPressed(interactBtn)) {
          setPadCursorActive(true);
          if (confirmRef.current) {
            const targetId = confirmRef.current.id;
            setConfirmCampTravel(null);
            fastTravelRef.current?.(targetId);
          } else {
            const active = focusRef.current ?? targets[0];
            setPadFocus(active);
            if (active.startsWith('camp:')) {
              const cid = active.slice(5);
              const camp = camps.find((c) => c.id === cid) ?? camps[0];
              if (camp) {
                setConfirmCampTravel({
                  id: camp.id,
                  name: camp.name,
                  x: camp.x,
                  z: camp.z,
                });
              }
            } else if (active === 'zoomOut') {
              const nz = Math.max(1, Math.min(MAX_ZOOM, zoomRef.current / 1.5));
              setZoom(nz);
              setCenter((prev) => clampCenter(prev.nx, prev.nz, nz));
            } else if (active === 'zoomIn') {
              const nz = Math.max(1, Math.min(MAX_ZOOM, zoomRef.current * 1.5));
              setZoom(nz);
              setCenter((prev) => clampCenter(prev.nx, prev.nz, nz));
            } else if (active === 'me') {
              const nz = Math.max(zoomRef.current, 2.5);
              setZoom(nz);
              setCenter(
                clampCenter(
                  hudRef.current.playerX / WORLD_SIZE,
                  hudRef.current.playerZ / WORLD_SIZE,
                  nz
                )
              );
            }
          }
        }
        prevBtns = nowBtns;
      } else {
        prevBtns = [];
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [gamepadBindings?.interact]);

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      {/* Main 1:1 Interactive Zoomable Reserve Map */}
      <div className="lg:col-span-9">
        <div
          ref={viewportRef}
          onWheel={handleWheel}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onMouseLeave={() => {
            setCursorCoords(null);
            dragRef.current.active = false;
          }}
          className={`relative mx-auto aspect-square w-full max-w-[540px] select-none overflow-hidden rounded-xl border border-cyan-400/50 bg-[#040d18] shadow-[0_0_28px_rgba(34,211,238,0.16)] ${
            zoom > 1 ? 'cursor-grab active:cursor-grabbing' : 'cursor-crosshair'
          }`}
        >
          {/* Single Unified Zoomed Layer: Canvas + Border + ALL Markers locked 1:1 */}
          <div
            className="pointer-events-none absolute"
            style={{
              width: `${zoom * 100}%`,
              height: `${zoom * 100}%`,
              left: `${(0.5 - (center.nx + 0.5) * zoom) * 100}%`,
              top: `${(0.5 - (center.nz + 0.5) * zoom) * 100}%`,
            }}
          >
            <canvas
              ref={canvasRef}
              width={MAP_RES}
              height={MAP_RES}
              className="h-full w-full"
            />

            {/* Exact 1:1 Playable Reserve Boundary */}
            <div
              className="pointer-events-none absolute border border-dashed border-cyan-300/45"
              style={{
                left: `${borderTL.left}%`,
                top: `${borderTL.top}%`,
                width: `${borderBR.left - borderTL.left}%`,
                height: `${borderBR.top - borderTL.top}%`,
              }}
            />

            {/* Discovered Need Zones */}
            {hud.minimapZones.map((z, i) => {
              if (!z.discovered) return null;
              const p = layerPct(z.x, z.z);
              const cls =
                z.type === 'feed'
                  ? 'border-emerald-300 bg-emerald-400/45'
                  : z.type === 'drink'
                    ? 'border-cyan-300 bg-cyan-400/45'
                    : 'border-purple-300 bg-purple-400/45';
              return (
                <div
                  key={`z-${i}`}
                  title={`${z.type.toUpperCase()} Zone`}
                  className={`pointer-events-none absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border ${cls}`}
                  style={{ left: `${p.left}%`, top: `${p.top}%` }}
                />
              );
            })}

            {/* Deployed Tree Stands */}
            {hud.minimapStands.map((s, i) => {
              const p = layerPct(s.x, s.z);
              return (
                <div
                  key={`st-${i}`}
                  title="Hunting Stand"
                  className="pointer-events-none absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-[2px] border border-cyan-100 bg-cyan-400 shadow-[0_0_6px_rgba(34,211,238,0.8)]"
                  style={{ left: `${p.left}%`, top: `${p.top}%` }}
                />
              );
            })}

            {/* Inspected / Focused Tracks */}
            {hud.minimapTracks.map((t, i) => {
              const p = layerPct(t.x, t.z);
              const color = t.focused
                ? t.type === 'blood'
                  ? 'bg-rose-400 ring-1 ring-amber-200'
                  : 'bg-amber-300 ring-1 ring-yellow-100'
                : t.type === 'blood'
                  ? 'bg-rose-500/80'
                  : 'bg-sky-300/75';
              return (
                <div
                  key={`t-${i}`}
                  className={`pointer-events-none absolute h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full ${color}`}
                  style={{ left: `${p.left}%`, top: `${p.top}%` }}
                />
              );
            })}

            {/* Pandora Floating Rock Islands & Waterfall Markers (exact 1:1 coordinates) */}
            {FLOATING_ISLAND_WATERFALLS.map((fi, i) => {
              const p = layerPct(fi.x, fi.z);
              return (
                <div
                  key={`fi-${i}`}
                  title={fi.label}
                  className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2"
                  style={{ left: `${p.left}%`, top: `${p.top}%` }}
                >
                  <div className="h-3 w-3 rounded-full border border-sky-200 bg-sky-400/35 shadow-[0_0_8px_rgba(125,211,252,0.75)]" />
                  <div className="absolute inset-0 m-auto h-1.5 w-1.5 rounded-full bg-white" />
                </div>
              );
            })}

            {/* Outpost Camp Tent Markers (Discovered = Clickable Fast Travel, Undiscovered = Dimmed) */}
            {allCamps.map((camp) => {
              const cp = layerPct(camp.x, camp.z);
              const isFocused = padCursorActive && padFocus === `camp:${camp.id}`;
              if (!camp.discovered) {
                return (
                  <div
                    key={`camp-${camp.id}`}
                    title={`${camp.name} — Undiscovered (Explore Nearby to Unlock)`}
                    className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 opacity-60"
                    style={{ left: `${cp.left}%`, top: `${cp.top}%` }}
                  >
                    <span className="pointer-events-none absolute bottom-full left-1/2 mb-0.5 -translate-x-1/2 whitespace-nowrap rounded bg-[#040d18]/80 px-1 py-px font-mono text-[8px] font-semibold tracking-wide text-slate-300 shadow">
                      {camp.name}
                    </span>
                    <svg width="16" height="16" viewBox="0 0 24 24">
                      <path
                        d="M12 4L3 19H21L12 4Z"
                        fill="#334155"
                        stroke="#94a3b8"
                        strokeWidth="1.6"
                        strokeDasharray="3 2"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </div>
                );
              }
              return (
                <button
                  key={`camp-${camp.id}`}
                  type="button"
                  title={`${camp.name} — Click to Fast Travel`}
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    setConfirmCampTravel({
                      id: camp.id,
                      name: camp.name,
                      x: camp.x,
                      z: camp.z,
                    });
                  }}
                  className={`pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 cursor-pointer rounded-md p-0.5 transition hover:scale-125 focus:outline-none focus:ring-2 focus:ring-amber-300 ${
                    isFocused ? 'scale-125 bg-amber-400/25 ring-2 ring-amber-300' : ''
                  }`}
                  style={{ left: `${cp.left}%`, top: `${cp.top}%` }}
                >
                  <span className="pointer-events-none absolute bottom-full left-1/2 mb-0.5 -translate-x-1/2 whitespace-nowrap rounded bg-[#040d18]/85 px-1 py-px font-mono text-[8.5px] font-semibold tracking-wide text-amber-200 shadow">
                    {camp.name}
                  </span>
                  <svg
                    width="20"
                    height="20"
                    viewBox="0 0 24 24"
                    className="drop-shadow-[0_0_8px_rgba(251,146,60,0.95)]"
                  >
                    <path
                      d="M12 4L3 19H21L12 4Z"
                      fill="#fb923c"
                      stroke="#fff7ed"
                      strokeWidth="1.6"
                      strokeLinejoin="round"
                    />
                    <path d="M12 11L9 19H15L12 11Z" fill="#1e1b2e" />
                    <line
                      x1="12"
                      y1="2"
                      x2="12"
                      y2="4.5"
                      stroke="#fff7ed"
                      strokeWidth="1.6"
                      strokeLinecap="round"
                    />
                  </svg>
                </button>
              );
            })}

            {/* Live Pulsing Player Blip + Heading Chevron */}
            <div
              className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2"
              style={{ left: `${playerPct.left}%`, top: `${playerPct.top}%` }}
            >
              <div className="absolute -inset-2.5 animate-ping rounded-full bg-cyan-400/35" />
              <div
                className="relative flex items-center justify-center"
                style={{ transform: `rotate(${yawDeg}deg)` }}
              >
                <svg width="24" height="24" viewBox="0 0 24 24">
                  <path
                    d="M12 12 L5 1 A12 12 0 0 1 19 1 Z"
                    fill="rgba(34,211,238,0.28)"
                  />
                  <polygon
                    points="12,5 17,18 12,15 7,18"
                    fill="#67e8f9"
                    stroke="#040d18"
                    strokeWidth="1.2"
                  />
                </svg>
              </div>
            </div>
          </div>

          {/* Zoom Controls Overlay (top-right inside map) */}
          <div className="absolute top-2.5 right-2.5 flex items-center gap-1 rounded-lg border border-cyan-400/40 bg-[#040d18]/85 p-1 backdrop-blur-sm">
            <button
              type="button"
              onClick={() => applyZoom(zoom / 1.5)}
              className={`h-6 w-6 rounded bg-slate-800 font-mono text-sm font-bold text-cyan-200 hover:bg-slate-700 ${
                padCursorActive && padFocus === 'zoomOut' ? 'ring-2 ring-cyan-300' : ''
              }`}
              title="Zoom Out"
            >
              −
            </button>
            <span className="min-w-[38px] text-center font-mono text-[10px] font-bold text-white">
              {zoom.toFixed(1)}×
            </span>
            <button
              type="button"
              onClick={() => applyZoom(zoom * 1.5)}
              className={`h-6 w-6 rounded bg-slate-800 font-mono text-sm font-bold text-cyan-200 hover:bg-slate-700 ${
                padCursorActive && padFocus === 'zoomIn' ? 'ring-2 ring-cyan-300' : ''
              }`}
              title="Zoom In"
            >
              +
            </button>
            <button
              type="button"
              onClick={centerOnPlayer}
              className={`ml-0.5 rounded bg-cyan-900/70 px-1.5 py-1 font-mono text-[9px] font-bold uppercase text-cyan-200 hover:bg-cyan-700 ${
                padCursorActive && padFocus === 'me' ? 'ring-2 ring-cyan-200' : ''
              }`}
              title="Center on Player"
            >
              Me
            </button>
            {zoom > 1 && (
              <button
                type="button"
                onClick={() => {
                  setZoom(1);
                  setCenter({ nx: 0, nz: 0 });
                }}
                className="rounded bg-slate-800 px-1.5 py-1 font-mono text-[9px] font-bold uppercase text-slate-300 hover:bg-slate-700"
                title="Reset Full Map"
              >
                1×
              </button>
            )}
          </div>

          {/* Live Cursor & Scale Badge */}
          <div className="pointer-events-none absolute bottom-2 left-2.5 rounded border border-cyan-400/30 bg-[#040d18]/85 px-2 py-0.5 font-mono text-[10px] text-cyan-200">
            {cursorCoords
              ? `X: ${cursorCoords.x}m  Z: ${cursorCoords.z}m`
              : `1:1 Reserve • ${WORLD_SIZE}×${WORLD_SIZE}m`}
          </div>
          <div className="pointer-events-none absolute top-2.5 left-1/2 -translate-x-1/2 font-mono text-[10px] font-bold tracking-[0.2em] text-cyan-200/80">
            N
          </div>
        </div>
      </div>

      {/* Side Telemetry & Map Legend */}
      <div className="space-y-3 lg:col-span-3">
        <div className="rounded-xl border border-cyan-500/30 bg-slate-950/70 p-3.5 text-xs">
          <div className="mb-2 font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-cyan-300">
            Live Position
          </div>
          <div className="space-y-1 font-mono text-[11px] text-slate-200">
            <div>
              X: <span className="text-white">{Math.round(hud.playerX)} m</span>
            </div>
            <div>
              Z: <span className="text-white">{Math.round(hud.playerZ)} m</span>
            </div>
            <div>
              Wind:{' '}
              <span className="text-sky-200">
                {hud.windSpeed.toFixed(1)} m/s ({windDeg}°)
              </span>
            </div>
          </div>
          <div className="mt-2.5 text-[10px] text-slate-400">
            Scroll to zoom (up to {MAX_ZOOM}×) • Drag to pan • Click tent or press{' '}
            <span className="font-mono text-cyan-200">
              {formatXboxButton(gamepadBindings?.interact ?? 0)}
            </span>{' '}
            (D-Pad to focus)
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3.5 text-xs">
          <div className="mb-2 font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-slate-300">
            Map Legend
          </div>
          <ul className="space-y-1.5 text-[11px] text-slate-300">
            <li className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-cyan-300 shadow-[0_0_6px_#67e8f9]" />
              You (Live Blip)
            </li>
            <li className="flex items-center gap-2">
              <svg width="13" height="13" viewBox="0 0 24 24" className="shrink-0">
                <path
                  d="M12 4L3 19H21L12 4Z"
                  fill="#fb923c"
                  stroke="#fff7ed"
                  strokeWidth="1.6"
                  strokeLinejoin="round"
                />
                <path d="M12 11L9 19H15L12 11Z" fill="#1e1b2e" />
              </svg>
              Outpost Camp (Fast Travel)
            </li>
            <li className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-[2px] bg-cyan-400" />
              Tree Stand ({hud.minimapStands.length})
            </li>
            <li className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full border border-emerald-300 bg-emerald-400/50" />
              Feed Zone
            </li>
            <li className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full border border-cyan-300 bg-cyan-400/50" />
              Drink Zone
            </li>
            <li className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full border border-purple-300 bg-purple-400/50" />
              Sleep Zone
            </li>
            <li className="flex items-center gap-2">
              <span className="relative flex h-2.5 w-2.5 items-center justify-center rounded-full border border-sky-200 bg-sky-400/40">
                <span className="h-1 w-1 rounded-full bg-white" />
              </span>
              Floating Falls ({FLOATING_ISLAND_WATERFALLS.length})
            </li>
          </ul>
        </div>
      </div>
      {/* Fast Travel Confirmation Prompt */}
      {confirmCampTravel && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#02070e]/70 p-4 backdrop-blur-[2px]"
          onClick={() => setConfirmCampTravel(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl border border-amber-400/55 bg-[#071320]/95 p-5 text-slate-100 shadow-[0_0_40px_rgba(251,146,60,0.25)]"
          >
            <div className="mb-1 flex items-center gap-2">
              <svg width="20" height="20" viewBox="0 0 24 24" className="shrink-0">
                <path
                  d="M12 4L3 19H21L12 4Z"
                  fill="#fb923c"
                  stroke="#fff7ed"
                  strokeWidth="1.6"
                  strokeLinejoin="round"
                />
                <path d="M12 11L9 19H15L12 11Z" fill="#1e1b2e" />
              </svg>
              <h3 className="font-mono text-sm font-bold uppercase tracking-[0.14em] text-amber-200">
                Fast Travel to Camp?
              </h3>
            </div>
            <p className="mb-4 text-xs text-slate-300">
              Return immediately to{' '}
              <span className="font-semibold text-white">{confirmCampTravel.name}</span> (
              {Math.round(
                Math.hypot(
                  hud.playerX - confirmCampTravel.x,
                  hud.playerZ - confirmCampTravel.z
                )
              )}{' '}
              m away)?
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmCampTravel(null)}
                className="rounded-lg border border-slate-700 bg-slate-800 px-3.5 py-1.5 font-mono text-[11px] font-bold uppercase text-slate-200 transition hover:bg-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const id = confirmCampTravel.id;
                  setConfirmCampTravel(null);
                  onFastTravelCamp?.(id);
                }}
                className="rounded-lg border border-amber-300/70 bg-amber-500 px-4 py-1.5 font-mono text-[11px] font-bold uppercase text-slate-950 transition hover:bg-amber-400"
              >
                Confirm Fast Travel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
