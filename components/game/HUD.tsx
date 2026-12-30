'use client';

import React, { useEffect, useState } from 'react';
import { AMMO_DEFS, TOOLBAR_ITEM_META, WEAPON_DEFS } from '@/lib/game/config';
import {
  AmmoTypeId,
  CrosshairStyle,
  HUDState,
  LETHALITY_DISPLAY_NAMES,
  ORGAN_DISPLAY_NAMES,
  ScopeReticleStyle,
  WeaponId,
} from '@/lib/game/types';
import { CrosshairSvg, ScopeReticleSvg } from './CrosshairGraphic';
import { Minimap } from './Minimap';

interface HUDProps {
  hud: HUDState;
  crosshairStyle?: CrosshairStyle;
  scopeReticleStyle?: ScopeReticleStyle;
  showFps?: boolean;
  onOpenInventory?: () => void;
  onDeployDigitizerItem?: (id: string) => void;
  onCloseDigitizerMenu?: () => void;
}

function formatClock(hours: number): { clock: string; phase: string } {
  const norm = ((hours % 24) + 24) % 24;
  const h = Math.floor(norm) % 24;
  const m = Math.floor((norm - Math.floor(norm)) * 60);
  const clock = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  const phase =
    norm >= 4.5 && norm < 6.0
      ? 'DAWN'
      : norm >= 6.0 && norm < 20.4
        ? 'DAY'
        : norm >= 20.4 && norm < 22.0
          ? 'DUSK'
          : 'NIGHT';
  return { clock, phase };
}

function cardinalLabel(yaw: number): { dir: string; deg: string } {
  const deg = (((-yaw * 180) / Math.PI) % 360 + 360) % 360;
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return {
    dir: dirs[Math.round(deg / 45) % 8],
    deg: String(Math.round(deg)).padStart(3, '0'),
  };
}

/** Crisp L-shaped retro sci-fi corner ticks */
function CornerBrackets({
  color = 'border-cyan-300/75',
  size = 'h-2 w-2',
}: {
  color?: string;
  size?: string;
}) {
  return (
    <>
      <span className={`pointer-events-none absolute -top-px -left-px ${size} border-t-2 border-l-2 ${color}`} />
      <span className={`pointer-events-none absolute -top-px -right-px ${size} border-t-2 border-r-2 ${color}`} />
      <span className={`pointer-events-none absolute -bottom-px -left-px ${size} border-b-2 border-l-2 ${color}`} />
      <span className={`pointer-events-none absolute -bottom-px -right-px ${size} border-b-2 border-r-2 ${color}`} />
    </>
  );
}

/** Segmented LED telemetry bar */
function SegmentedBar({
  label,
  value,
  fillClass,
}: {
  label: string;
  value: number;
  fillClass: string;
}) {
  const pct = Math.max(0, Math.min(100, Math.round(value * 100)));
  return (
    <div>
      <div className="mb-0 flex items-center justify-between font-mono text-[8px] uppercase tracking-[0.1em] text-cyan-100/75 md:mb-0.5 md:text-[9.5px] md:tracking-[0.14em]">
        <span className="truncate">{label}</span>
        <span className="tabular-nums text-white">{pct}%</span>
      </div>
      <div className="relative h-1.5 w-full overflow-hidden border border-cyan-400/20 bg-slate-950/90 md:h-2">
        <div
          className={`h-full transition-all duration-100 ${fillClass}`}
          style={{ width: `${pct}%` }}
        />
        {/* Crisp retro segment dividers */}
        <div
          className="pointer-events-none absolute inset-0 opacity-65"
          style={{
            backgroundImage:
              'repeating-linear-gradient(90deg, transparent 0px, transparent 10px, rgba(4,13,24,0.9) 10px, rgba(4,13,24,0.9) 12px)',
          }}
        />
      </div>
    </div>
  );
}

const SCANLINE_STYLE: React.CSSProperties = {
  backgroundImage:
    'repeating-linear-gradient(0deg, rgba(165,243,252,0.03) 0px, rgba(165,243,252,0.03) 1px, transparent 1px, transparent 3px)',
};

export function HUD({
  hud,
  crosshairStyle = 'retro_cross',
  scopeReticleStyle = 'ballistic_grid',
  showFps = false,
  onOpenInventory,
  onDeployDigitizerItem,
  onCloseDigitizerMenu,
}: HUDProps) {
  const [isCompact, setIsCompact] = useState(false);

  useEffect(() => {
    const check = () => {
      setIsCompact(window.innerWidth < 900 || window.innerHeight <= 540);
    };
    check();
    window.addEventListener('resize', check);
    window.addEventListener('orientationchange', check);
    return () => {
      window.removeEventListener('resize', check);
      window.removeEventListener('orientationchange', check);
    };
  }, []);

  const { clock, phase } = formatClock(hud.timeOfDayHours);
  const compass = cardinalLabel(hud.yaw);
  const weapon = hud.activeWeaponId ? WEAPON_DEFS[hud.activeWeaponId] : null;
  const ammo = AMMO_DEFS[hud.activeAmmoId];
  const showScopeOverlay = hud.isAiming && hud.hasScopeOverlay;
  const windDeg = Math.round(((hud.windAngle * 180) / Math.PI + 360) % 360);

  return (
    <div className="hud-safe-area pointer-events-none fixed inset-0 z-10 flex flex-col justify-between text-slate-100 select-none">
      {/* Subtle Portrait Hint on narrow phones (Xbox controller + landscape recommended) */}
      <div className="hidden max-sm:portrait:flex fixed inset-x-3 top-14 z-30 items-center justify-center">
        <div className="border border-cyan-400/50 bg-[#040d18]/92 px-2.5 py-1 text-center font-mono text-[9px] uppercase tracking-[0.1em] text-cyan-200 backdrop-blur-sm">
          Rotate Landscape • Xbox Controller
        </div>
      </div>
      {/* Optic Scope / Sci-Fi Binocular Recon HUD Overlay */}
      {showScopeOverlay && weapon && weapon.id === 'binoculars' && (
        <div
          className="pointer-events-none fixed inset-0 flex items-center justify-center"
          style={{
            background:
              'radial-gradient(ellipse 68% 58% at 50% 50%, transparent 56%, rgba(2,8,18,0.86) 86%, rgba(2,6,14,0.96) 100%)',
          }}
        >
          {/* Wide Panoramic Sci-Fi Recon Frame (NO crosshair) */}
          <div className="relative h-[74vmin] w-[88vmin] max-w-[92vw]">
            {/* Scanlines inside visor */}
            <div
              className="absolute inset-0 rounded-[28px] opacity-25"
              style={SCANLINE_STYLE}
            />
            {/* Outer glowing corner brackets */}
            <CornerBrackets color="border-cyan-300/80" size="h-7 w-7" />

            {/* Subtle left & right curved range arcs */}
            <div className="absolute top-1/2 left-6 h-[56%] w-10 -translate-y-1/2 rounded-l-full border-l-2 border-cyan-400/45" />
            <div className="absolute top-1/2 right-6 h-[56%] w-10 -translate-y-1/2 rounded-r-full border-r-2 border-cyan-400/45" />

            {/* Left telemetry scale (Elevation / Opt Mode) */}
            <div className="absolute top-1/2 left-10 hidden -translate-y-1/2 flex-col gap-3 font-mono text-[9px] text-cyan-300/70 sm:flex">
              <span>+15</span>
              <span className="h-px w-3 bg-cyan-400/50" />
              <span>+05</span>
              <span className="h-px w-5 bg-cyan-300/80" />
              <span>00</span>
              <span className="h-px w-5 bg-cyan-300/80" />
              <span>-05</span>
              <span className="h-px w-3 bg-cyan-400/50" />
              <span>-15</span>
            </div>

            {/* Right telemetry scale (Signal / Weather) */}
            <div className="absolute top-1/2 right-10 hidden -translate-y-1/2 flex-col items-end gap-2 font-mono text-[9px] uppercase text-cyan-300/75 sm:flex">
              <span>OPTIC: SYNC</span>
              <span className="text-emerald-300">
                {hud.weather === 'heavy_rain'
                  ? 'HVY RAIN'
                  : hud.weather === 'rain'
                    ? 'RAIN'
                    : hud.weather}
              </span>
              <span className="text-sky-200">{hud.windSpeed.toFixed(1)} M/S</span>
              <span className="mt-1 text-amber-200">
                {hud.spotTarget ? 'LOCKED' : 'SCAN...'}
              </span>
            </div>

            {/* Center open target framing brackets (clean open middle, zero crosshair) */}
            <div className="absolute top-1/2 left-1/2 h-24 w-32 -translate-x-1/2 -translate-y-1/2">
              <span
                className={`absolute top-0 left-0 h-4 w-4 border-t-2 border-l-2 transition-colors ${
                  hud.spotTarget ? 'border-emerald-300' : 'border-cyan-300/50'
                }`}
              />
              <span
                className={`absolute top-0 right-0 h-4 w-4 border-t-2 border-r-2 transition-colors ${
                  hud.spotTarget ? 'border-emerald-300' : 'border-cyan-300/50'
                }`}
              />
              <span
                className={`absolute bottom-0 left-0 h-4 w-4 border-b-2 border-l-2 transition-colors ${
                  hud.spotTarget ? 'border-emerald-300' : 'border-cyan-300/50'
                }`}
              />
              <span
                className={`absolute bottom-0 right-0 h-4 w-4 border-b-2 border-r-2 transition-colors ${
                  hud.spotTarget ? 'border-emerald-300' : 'border-cyan-300/50'
                }`}
              />
              {/* Compact live laser distance readout right below center framing brackets */}
              <div className="absolute top-full left-1/2 mt-1.5 -translate-x-1/2 whitespace-nowrap rounded bg-[#040d18]/75 px-2 py-0.5 font-mono text-[11px] font-bold tracking-[0.14em] text-cyan-200">
                {hud.spotTarget
                  ? `${hud.spotTarget.distance}M`
                  : hud.rangefinderDist != null
                    ? `${hud.rangefinderDist}M`
                    : '---M'}
              </div>
            </div>

            {/* Top HUD Header */}
            <div className="absolute top-3 left-1/2 -translate-x-1/2 flex items-center gap-3 border border-cyan-400/45 bg-[#040d18]/85 px-4 py-1 font-mono text-[10px] tracking-[0.2em] text-cyan-200">
              <span>{compass.dir} {compass.deg}°</span>
              <span className="text-cyan-400/35">|</span>
              <span className="font-bold text-white">
                {hud.scopeZoomHigh ? '16X' : '8X'} RECON
              </span>
              <span className="text-cyan-400/35">|</span>
              <span className="text-cyan-300/75">[SCROLL]</span>
            </div>

            {/* Bottom Rangefinder Bar */}
            <div className="absolute bottom-4 left-1/2 -translate-x-1/2 border border-cyan-400/35 bg-[#040d18]/82 px-3.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.16em] text-cyan-200/90">
              {hud.spotTarget
                ? `RNG ${hud.spotTarget.distance}M // ${hud.spotTarget.speciesName}`
                : hud.rangefinderDist != null
                  ? `RNG ${hud.rangefinderDist}M // RANGEFINDER LOCK`
                  : 'RNG >2200M // NO RETURN'}
            </div>
          </div>
        </div>
      )}

      {showScopeOverlay && weapon && weapon.id !== 'binoculars' && (
        <div className="pointer-events-none fixed inset-0 flex items-center justify-center">
          <div className="relative h-[78vmin] w-[78vmin] rounded-full border-2 border-cyan-300/65 shadow-[0_0_0_9999px_rgba(2,6,14,0.9),inset_0_0_48px_rgba(34,211,238,0.16)]">
            <div className="absolute inset-4 rounded-full border border-cyan-400/25" />
            <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-full">
              <ScopeReticleSvg styleId={scopeReticleStyle} />
            </div>
            <div className="absolute top-5 left-1/2 -translate-x-1/2 border border-cyan-400/40 bg-[#040d18]/85 px-3 py-0.5 font-mono text-[10px] tracking-[0.2em] text-cyan-200">
              {`${hud.scopeZoomLabel ?? `${hud.scopeZoomHigh ? '10X' : '6X'} BALLISTIC • [SCROLL]`} // ${weapon.caliberLabel.toUpperCase()}`}
            </div>
          </div>
        </div>
      )}

      {/* Top Row: Unified Telemetry Strip | Compass | Tactical Radar */}
      <div className="flex items-start justify-between gap-2">
        {/* Top-Left: Unified Sci-Fi Chrono & Atmosphere Strip */}
        <div className="flex flex-col items-start gap-1">
          {isCompact ? (
            <div className="flex items-center gap-1.5 border border-cyan-400/30 bg-[#040d18]/78 px-2 py-0.5 font-mono text-[9px] uppercase tracking-[0.06em] backdrop-blur-sm">
              <span className="font-bold text-cyan-300">D{hud.dayCount}</span>
              <span className="tabular-nums text-white">{clock}</span>
              <span className="text-cyan-400/35">•</span>
              <span className="text-emerald-300">
                {hud.weather === 'heavy_rain'
                  ? 'HVY RAIN'
                  : hud.weather === 'rain'
                    ? 'RAIN'
                    : hud.weather}
              </span>
            </div>
          ) : (
            <div
              className="relative flex flex-col border border-cyan-400/30 bg-[#040d18]/78 px-3 py-1.5 shadow-[0_0_20px_rgba(34,211,238,0.1)] backdrop-blur-sm"
              style={SCANLINE_STYLE}
            >
              <CornerBrackets color="border-cyan-300/70" size="h-1.5 w-1.5" />
              <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.1em]">
                <span className="font-bold text-cyan-300">D{String(hud.dayCount).padStart(2, '0')}</span>
                <span className="text-cyan-400/35">|</span>
                <span className="text-xs font-bold tabular-nums text-white">{clock}</span>
                <span className="border border-indigo-400/40 bg-indigo-950/70 px-1.5 py-px text-[9px] tracking-[0.14em] text-indigo-200">
                  {phase}
                </span>
              </div>
              <div className="mt-1 flex items-center gap-2 border-t border-cyan-400/15 pt-1 font-mono text-[9.5px] uppercase tracking-[0.1em]">
                <span className="text-emerald-300">
                  {hud.weather === 'heavy_rain'
                    ? 'HEAVY RAIN'
                    : hud.weather === 'rain'
                      ? 'LIGHT RAIN'
                      : hud.weather}
                </span>
                <span className="text-cyan-400/30">//</span>
                <span className="tabular-nums text-sky-200/90">
                  WIND {hud.windSpeed.toFixed(1)} M/S • {windDeg}°
                </span>
              </div>
            </div>
          )}
          {showFps && (
            <div className="flex flex-col gap-0.5 border border-cyan-400/30 bg-[#040d18]/85 px-2.5 py-1 font-mono tabular-nums backdrop-blur-sm">
              <div
                className={`font-bold tracking-[0.12em] ${
                  isCompact ? 'text-[9px]' : 'text-[10.5px]'
                } ${
                  (hud.fps ?? 0) >= 50
                    ? 'text-emerald-300'
                    : (hud.fps ?? 0) >= 30
                      ? 'text-amber-300'
                      : 'text-rose-400'
                }`}
              >
                {hud.fps ?? 0} FPS
              </div>
              {hud.perfInfo && !isCompact && (
                <div className="flex flex-col gap-px text-[8.5px] leading-tight text-cyan-200/80">
                  <span>{hud.perfInfo.gpu}</span>
                  <span>
                    {hud.perfInfo.res} • {hud.perfInfo.drawCalls} calls •{' '}
                    {Math.round(hud.perfInfo.triangles / 1000)}k tris
                  </span>
                  {hud.perfInfo.topOffender && (
                    <span className="text-[7.5px] text-amber-200/80">
                      {hud.perfInfo.topOffender}
                    </span>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Top-Center: Minimal Heading Tape & Notification Banner */}
        <div className="flex flex-col items-center gap-1">
          <div
            className={`relative flex items-center border border-cyan-400/35 bg-[#040d18]/80 font-mono text-cyan-100 shadow-[0_0_16px_rgba(34,211,238,0.12)] backdrop-blur-sm ${
              isCompact
                ? 'gap-1 px-2 py-0.5 text-[9.5px] tracking-[0.1em]'
                : 'gap-2.5 px-5 py-1 text-xs tracking-[0.18em]'
            }`}
            style={SCANLINE_STYLE}
          >
            {!isCompact && <CornerBrackets color="border-cyan-300/75" size="h-1.5 w-1.5" />}
            {!isCompact && <span className="text-[9px] text-cyan-400/45">| |</span>}
            <span className="font-bold text-cyan-300">{compass.dir}</span>
            <span className="tabular-nums text-white">{compass.deg}°</span>
            {!isCompact && <span className="text-[9px] text-cyan-400/45">| |</span>}
          </div>

          {hud.recentBanner && (
            <div
              className={`relative border border-cyan-300/45 bg-[#04101d]/88 font-mono text-cyan-100 shadow-[0_0_18px_rgba(34,211,238,0.18)] backdrop-blur-sm ${
                isCompact
                  ? 'max-w-[56vw] truncate px-2 py-0.5 text-[8.5px]'
                  : 'px-4 py-1 text-[11px] tracking-[0.06em]'
              }`}
              style={SCANLINE_STYLE}
            >
              {!isCompact && <CornerBrackets color="border-cyan-300/80" size="h-1.5 w-1.5" />}
              {hud.recentBanner}
            </div>
          )}
        </div>

        {/* Top-Right: Tactical Minimap (truly compact on mobile portrait & landscape) */}
        <div
          className="origin-top-right"
          style={
            isCompact
              ? { transform: 'scale(0.48)', marginBottom: '-78px', marginLeft: '-78px' }
              : undefined
          }
        >
          <Minimap
            playerX={hud.playerX}
            playerZ={hud.playerZ}
            yaw={hud.yaw}
            windAngle={hud.windAngle}
            outpostPos={hud.outpostPos}
            camps={hud.outpostCamps}
            tracks={hud.minimapTracks}
            zones={hud.minimapZones}
            stands={hud.minimapStands}
            focusedSpeciesName={hud.focusedSpeciesName}
          />
        </div>
      </div>

      {/* Center Tactical Reticle (unobstructed) */}
      {!showScopeOverlay && (
        <div className="pointer-events-none fixed inset-0 flex items-center justify-center">
          <div className="relative flex items-center justify-center">
            {/* Customizable Sci-Fi Retro Crosshair (Hip-Fire only; hidden when ADS) */}
            {!hud.isAiming && (
              <CrosshairSvg
                styleId={crosshairStyle}
                size={36}
                className="drop-shadow-[0_0_5px_rgba(34,211,238,0.65)]"
              />
            )}

            {/* Compound Bow ADS Range-Drop Pins (aligned below player center line) */}
            {hud.activeWeaponId === 'solstice_bow' && hud.isAiming && (
              <div className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 flex flex-col items-center">
                {/* Zeroed 25m reference dot */}
                <div className="-mt-[3px] flex items-center gap-1.5">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_6px_#4ade80]" />
                  <span className="absolute left-5 font-mono text-[8px] font-bold text-emerald-300/90">
                    25M
                  </span>
                </div>
                {/* 50m drop pin */}
                <div className="mt-[22px] flex items-center">
                  <span className="h-px w-2 bg-amber-300/75" />
                  <span className="mx-0.5 h-1.5 w-1.5 rounded-full bg-amber-400 shadow-[0_0_6px_#fbbf24]" />
                  <span className="h-px w-2 bg-amber-300/75" />
                  <span className="absolute left-5 font-mono text-[8px] font-bold text-amber-300/90">
                    50M
                  </span>
                </div>
                {/* 75m drop pin */}
                <div className="mt-[34px] flex items-center">
                  <span className="h-px w-1.5 bg-sky-300/75" />
                  <span className="mx-0.5 h-1.5 w-1.5 rounded-full bg-sky-400 shadow-[0_0_6px_#38bdf8]" />
                  <span className="h-px w-1.5 bg-sky-300/75" />
                  <span className="absolute left-5 font-mono text-[8px] font-bold text-sky-300/90">
                    75M
                  </span>
                </div>
              </div>
            )}

            {hud.activeWeaponId === 'solstice_bow' && hud.bowDrawProgress > 0.01 && (
              <div className="absolute top-6 flex flex-col items-center gap-0.5">
                <div className="relative h-1.5 w-28 overflow-hidden border border-cyan-400/35 bg-[#040d18]/90">
                  <div
                    className={`h-full transition-[width] duration-75 ${
                      hud.bowDrawProgress >= 0.99
                        ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]'
                        : hud.bowDrawProgress >= 0.5
                          ? 'bg-cyan-400 shadow-[0_0_6px_#22d3ee]'
                          : 'bg-amber-400'
                    }`}
                    style={{ width: `${Math.round(hud.bowDrawProgress * 100)}%` }}
                  />
                  {/* 50% minimum release threshold tick */}
                  <span className="pointer-events-none absolute top-0 bottom-0 left-1/2 w-px bg-white/70" />
                </div>
                <span
                  className={`whitespace-nowrap border border-cyan-400/20 bg-[#040d18]/85 px-1.5 py-px font-mono text-[9px] font-bold uppercase tracking-[0.14em] ${
                    hud.bowDrawProgress >= 0.99
                      ? 'text-emerald-300'
                      : hud.bowDrawProgress >= 0.5
                        ? 'text-cyan-200'
                        : 'text-amber-300'
                  }`}
                >
                  {hud.bowDrawProgress >= 0.99
                    ? 'FULL DRAW • 100%'
                    : hud.bowDrawProgress >= 0.5
                      ? `READY • ${Math.round(hud.bowDrawProgress * 100)}% POWER`
                      : `DRAW ${Math.round(hud.bowDrawProgress * 100)}% (MIN 50%)`}
                </span>
              </div>
            )}

            {hud.hitMarker && (
              <div
                className={`absolute -top-9 whitespace-nowrap border px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-[0.1em] text-white shadow ${
                  hud.hitMarker.lethality === 'very_lethal'
                    ? 'border-rose-300/80 bg-rose-700/90'
                    : hud.hitMarker.lethality === 'medium'
                      ? 'border-amber-300/80 bg-amber-700/90'
                      : hud.hitMarker.lethality === 'low'
                        ? 'border-yellow-300/80 bg-yellow-700/90'
                        : 'border-cyan-300/80 bg-cyan-800/90'
                }`}
              >
                {ORGAN_DISPLAY_NAMES[hud.hitMarker.organ]} //{' '}
                {LETHALITY_DISPLAY_NAMES[hud.hitMarker.lethality]}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Hit Marker when Scoped (below scope center, unobstructed) */}
      {showScopeOverlay && hud.hitMarker && (
        <div
          className={`pointer-events-none fixed left-1/2 top-16 z-20 -translate-x-1/2 whitespace-nowrap border px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-[0.1em] text-white shadow ${
            hud.hitMarker.lethality === 'very_lethal'
              ? 'border-rose-300/80 bg-rose-700/90'
              : hud.hitMarker.lethality === 'medium'
                ? 'border-amber-300/80 bg-amber-700/90'
                : hud.hitMarker.lethality === 'low'
                  ? 'border-yellow-300/80 bg-yellow-700/90'
                  : 'border-cyan-300/80 bg-cyan-800/90'
          }`}
        >
          {ORGAN_DISPLAY_NAMES[hud.hitMarker.organ]} //{' '}
          {LETHALITY_DISPLAY_NAMES[hud.hitMarker.lethality]}
        </div>
      )}

      {/* Lower-Center Fauna Spot Telemetry & Context Prompts (always below scope & crosshair) */}
      <div className="pointer-events-none fixed bottom-2 left-1/2 z-20 flex max-w-[78vw] -translate-x-1/2 flex-col items-center gap-1 md:bottom-3 md:max-w-none md:gap-1.5">
        {hud.isAiming && (
          <div
            className={`border px-2.5 py-0.5 font-mono text-[9.5px] font-bold uppercase tracking-[0.14em] backdrop-blur-sm ${
              hud.isHoldingBreath
                ? 'border-cyan-300/80 bg-cyan-950/80 text-cyan-200 shadow-[0_0_12px_rgba(34,211,238,0.28)]'
                : 'border-cyan-400/25 bg-[#040d18]/70 text-cyan-200/70'
            }`}
          >
            {hud.isHoldingBreath
              ? '● BREATH HELD // -50% SWAY'
              : '[SHIFT / LS] HOLD BREATH'}
          </div>
        )}
        {hud.spotTarget && (
          <div
            className="relative border border-emerald-400/50 bg-[#040f14]/88 px-4 py-1.5 text-center font-mono text-[11px] shadow-[0_0_20px_rgba(52,211,153,0.16)] backdrop-blur-sm"
            style={SCANLINE_STYLE}
          >
            <CornerBrackets color="border-emerald-300/80" size="h-1.5 w-1.5" />
            <div className="font-bold uppercase tracking-[0.1em] text-emerald-300">
              {hud.spotTarget.speciesName} • {hud.spotTarget.distance}M
            </div>
            <div className="text-[10px] uppercase tracking-[0.08em] text-slate-200">
              STATE: {hud.spotTarget.activity}
              {hud.spotTarget.healthPct !== null
                ? ` // HP: ${hud.spotTarget.healthPct}%`
                : ''}
            </div>
            {hud.spotTarget.vitalHint && (
              <div className="mt-0.5 text-[9.5px] uppercase tracking-[0.1em] text-rose-300">
                VITAL EYE ACTIVE
              </div>
            )}
          </div>
        )}

        {!hud.isAiming && hud.harvestPrompt && (
          <div className="relative border border-amber-400/65 bg-[#1b1102]/90 px-4 py-1.5 font-mono text-[11px] font-bold uppercase tracking-[0.1em] text-amber-100 shadow-lg">
            <CornerBrackets color="border-amber-300" size="h-1.5 w-1.5" />
            [E] Collect Trophy — {hud.harvestPrompt.speciesName}
          </div>
        )}

        {!hud.isAiming && !hud.harvestPrompt && hud.arrowPrompt && (
          <div className="relative border border-emerald-400/70 bg-[#041712]/90 px-4 py-1.5 font-mono text-[11px] font-bold uppercase tracking-[0.1em] text-emerald-100 shadow-lg">
            <CornerBrackets color="border-emerald-300" size="h-1.5 w-1.5" />
            [E] Retrieve — {hud.arrowPrompt.label}
          </div>
        )}

        {!hud.isAiming && !hud.harvestPrompt && !hud.trackPrompt && hud.zonePrompt && (
          <div className="relative border border-emerald-400/55 bg-[#041410]/90 px-4 py-1.5 font-mono text-[11px] font-bold uppercase tracking-[0.1em] text-emerald-200 shadow-lg">
            <CornerBrackets color="border-emerald-300" size="h-1.5 w-1.5" />
            [E] Highlight Need Zone
          </div>
        )}

        {!hud.isAiming && !hud.harvestPrompt && hud.trackPrompt && (
          <div
            className="relative border border-cyan-400/50 bg-[#040d18]/90 px-4 py-1.5 text-center font-mono text-[11px] shadow-lg"
            style={SCANLINE_STYLE}
          >
            <CornerBrackets color="border-cyan-300" size="h-1.5 w-1.5" />
            <div className="font-bold uppercase tracking-[0.08em] text-cyan-200">
              {hud.trackPrompt.inspected
                ? `${hud.trackPrompt.speciesName} (${hud.trackPrompt.type})`
                : `Unhighlighted ${hud.trackPrompt.type} Track`}
            </div>
            <div className="text-[10px] text-slate-300">
              {hud.trackPrompt.freshnessLabel} •{' '}
              <span className="uppercase text-emerald-300">{hud.trackPrompt.activity}</span>
              {hud.trackPrompt.bleedRate
                ? ` • BLEED ${hud.trackPrompt.bleedRate.toFixed(1)}/S`
                : ''}
            </div>
            <div className="mt-1 flex justify-center gap-3 text-[10px] font-bold uppercase tracking-[0.08em] text-amber-300">
              {!hud.trackPrompt.inspected ? (
                <span>[E] Highlight</span>
              ) : (
                <span className="text-cyan-300">Highlighted</span>
              )}
              <span>[F] {hud.trackPrompt.focused ? 'Unpin' : 'Pin Trail'}</span>
            </div>
          </div>
        )}

        {!hud.isAiming && hud.treePrompt && (
          <div
            className={`relative border px-4 py-1.5 font-mono text-[11px] font-bold uppercase tracking-[0.08em] shadow-lg ${
              hud.treePrompt.action === 'invalid_cap'
                ? 'border-rose-400/75 bg-[#1c060c]/90 text-rose-100'
                : 'border-emerald-400/55 bg-[#041410]/90 text-emerald-100'
            }`}
          >
            <CornerBrackets
              color={hud.treePrompt.action === 'invalid_cap' ? 'border-rose-300' : 'border-emerald-300'}
              size="h-1.5 w-1.5"
            />
            {hud.treePrompt.action === 'mount' &&
              `[E] Place Stand (${hud.treePrompt.standHeight.toFixed(1)}m)`}
            {hud.treePrompt.action === 'invalid_cap' &&
              'Invalid Surface — Aim at Stalk / Trunk'}
            {hud.treePrompt.action === 'aim_stalk' &&
              'Aim at Stalk or Trunk to Preview Stand'}
            {hud.treePrompt.action === 'climb' &&
              `[E] Climb Stand (${hud.treePrompt.standHeight.toFixed(1)}m)${hud.treePrompt.canPack ? ' • [G] Pack' : ''}`}
            {hud.treePrompt.action === 'dismount' &&
              `Stand (${hud.treePrompt.standHeight.toFixed(1)}m) — [E] / [Space] Down`}
          </div>
        )}

        {!hud.isAiming && hud.shopPrompt && (
          <div className="relative border border-amber-300/70 bg-[#181003]/90 px-4 py-1.5 font-mono text-[11px] font-bold uppercase tracking-[0.08em] text-amber-100 shadow-lg">
            <CornerBrackets color="border-amber-300" size="h-1.5 w-1.5" />
            [E] Open Shop (Holo Desk)
          </div>
        )}

        {!hud.isAiming && hud.tentPrompt && (
          <div className="relative border border-cyan-400/60 bg-[#04111c]/90 px-4 py-1.5 font-mono text-[11px] font-bold uppercase tracking-[0.08em] text-cyan-100 shadow-lg">
            <CornerBrackets color="border-cyan-300" size="h-1.5 w-1.5" />
            {hud.tentPrompt === 'open' ? '[E] Open Tent Flap' : '[E] Close Tent Flap'}
          </div>
        )}

        {!hud.isAiming && hud.bikePrompt && (
          <div className="relative border border-emerald-400/65 bg-[#041410]/90 px-4 py-1.5 font-mono text-[11px] font-bold uppercase tracking-[0.08em] text-emerald-100 shadow-lg">
            <CornerBrackets color="border-emerald-300" size="h-1.5 w-1.5" />
            {hud.bikePrompt === 'mount'
              ? '[E] Ride Hover Bike'
              : 'Hover Bike — [E] Dismount'}
          </div>
        )}

        {!hud.isAiming && hud.chairPrompt && (
          <div className="relative border border-sky-400/60 bg-[#04101c]/90 px-4 py-1.5 font-mono text-[11px] font-bold uppercase tracking-[0.08em] text-sky-100 shadow-lg">
            <CornerBrackets color="border-sky-300" size="h-1.5 w-1.5" />
            {hud.chairPrompt === 'sit'
              ? '[E] Sit in Chair'
              : 'Seated — [E] Stand Up'}
          </div>
        )}

        {!isCompact && !hud.isAiming && hud.nearOutpost && (
          <div className="hidden border border-amber-400/45 bg-[#180d03]/85 px-3.5 py-1 font-mono text-[10px] uppercase tracking-[0.12em] text-amber-200 md:block">
            OUTPOST // [R] REST • [B] SHOP • [P] PERKS • [TAB] INV
          </div>
        )}
      </div>

      {/* Bottom Row: Bio-Stealth Module (Left) & Armory / Tool Belt Module (Right) */}
      {isCompact ? (
        <div className="flex items-end justify-between gap-2">
          {/* Ultra-minimal mobile Bio-Stealth bars */}
          <div className="w-[108px] border border-cyan-400/30 bg-[#040d18]/78 px-1.5 py-1 backdrop-blur-sm">
            <div className="mb-0.5 flex items-center justify-between font-mono text-[8px] font-bold uppercase text-cyan-300">
              <span>
                {hud.isSwimming
                  ? 'SWIM'
                  : hud.inTreeStand
                    ? `STND`
                    : hud.stance}
              </span>
              {hud.inBush && <span className="text-emerald-300">HID</span>}
            </div>
            <div className="space-y-0.5">
              {[
                { val: hud.visibilityLevel, cls: 'bg-amber-400' },
                { val: hud.noiseLevel, cls: 'bg-rose-400' },
                {
                  val: hud.maxStamina > 0 ? hud.stamina / hud.maxStamina : 0,
                  cls: 'bg-cyan-400',
                },
              ].map((b, i) => (
                <div key={i} className="h-1 w-full overflow-hidden bg-slate-950/90">
                  <div
                    className={`h-full ${b.cls}`}
                    style={{ width: `${Math.max(0, Math.min(100, Math.round(b.val * 100)))}%` }}
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Tappable mobile weapon + ammo + credits pill (opens Player Inventory) */}
          <button
            type="button"
            data-hud-interactive="true"
            onTouchStart={(e) => {
              e.stopPropagation();
              e.nativeEvent.stopPropagation();
            }}
            onClick={(e) => {
              e.stopPropagation();
              onOpenInventory?.();
            }}
            className="pointer-events-auto flex items-center gap-2 rounded-md border border-cyan-400/50 bg-[#040d18]/88 px-2.5 py-1.5 font-mono shadow-[0_0_12px_rgba(34,211,238,0.16)] backdrop-blur-sm transition active:scale-95 active:border-cyan-200 touch-none"
          >
            <span className="max-w-[92px] truncate text-[9px] font-bold uppercase text-white">
              {hud.treeStandEquippedInHand
                ? 'Stand'
                : weapon
                  ? weapon.name
                  : 'Empty'}
            </span>
            {hud.treeStandEquippedInHand ? (
              <span className="text-[10px] font-bold text-rose-300">
                x{hud.ownedEquipment.tree_stand}
              </span>
            ) : weapon && weapon.magSize > 0 ? (
              <span className="text-[10.5px] font-bold tabular-nums text-cyan-300">
                {hud.isReloading
                  ? 'RLD'
                  : `${hud.ammoInMag}/${hud.ammoReserve[hud.activeAmmoId]}`}
              </span>
            ) : null}
            <span className="text-[9.5px] font-bold tabular-nums text-amber-300">
              {hud.credits}₡
            </span>
          </button>
        </div>
      ) : (
      <div className="flex items-end justify-between gap-4">
        {/* Bottom-Left: Bio-Stealth & Stamina Module */}
        <div
          className="relative w-60 border border-cyan-400/30 bg-[#040d18]/80 p-3 shadow-[0_0_22px_rgba(34,211,238,0.1)] backdrop-blur-sm"
          style={SCANLINE_STYLE}
        >
          <CornerBrackets color="border-cyan-300/75" size="h-2 w-2" />
          <div className="mb-2 flex items-center justify-between gap-1 border-b border-cyan-400/15 pb-1.5">
            <span className="truncate font-mono text-[10.5px] font-bold uppercase tracking-[0.16em] text-cyan-300">
              {hud.isSwimming
                ? 'SWIMMING'
                : hud.inTreeStand
                  ? `STAND ${hud.treeStandHeight.toFixed(1)}M`
                  : hud.stance}
            </span>
            {hud.isSwimming ? (
              <span className="border border-sky-400/40 bg-sky-950/60 px-1.5 py-px font-mono text-[9px] font-bold tracking-[0.1em] text-sky-200">
                [SPACE] UP
              </span>
            ) : hud.inTreeStand ? (
              <span className="border border-emerald-400/40 bg-emerald-950/60 px-1.5 py-px font-mono text-[9px] font-bold tracking-[0.1em] text-emerald-300">
                ELEVATED
              </span>
            ) : hud.inBush ? (
              <span className="border border-emerald-400/45 bg-emerald-950/60 px-1.5 py-px font-mono text-[9px] font-bold tracking-[0.1em] text-emerald-300">
                CONCEALED
              </span>
            ) : (
              <span className="font-mono text-[9px] tracking-[0.1em] text-cyan-200/50">
                [C] [Z]
              </span>
            )}
          </div>

          <div className="space-y-1.5">
            <SegmentedBar
              label="Visibility"
              value={hud.visibilityLevel}
              fillClass="bg-amber-400"
            />
            <SegmentedBar
              label="Noise"
              value={hud.noiseLevel}
              fillClass="bg-rose-400"
            />
            <SegmentedBar
              label={`Stamina (${Math.round(hud.stamina)}/${hud.maxStamina})`}
              value={hud.maxStamina > 0 ? hud.stamina / hud.maxStamina : 0}
              fillClass="bg-cyan-400"
            />
          </div>
        </div>

        {/* Bottom-Right: Weapon Readout & 9-Slot Tool Belt */}
        <div className="flex flex-col items-end gap-1.5">
          {/* Minimalist Retro Key Hint Strip */}
          <div className="flex items-center gap-2.5 border border-cyan-400/20 bg-[#040d18]/72 px-2.5 py-0.5 font-mono text-[9.5px] uppercase tracking-[0.12em] text-cyan-200/75 backdrop-blur-sm">
            <span>[TAB] Inv/Map</span>
            <span className="text-cyan-400/30">•</span>
            <span>[B] Shop</span>
            {hud.nearOutpost && (
              <>
                <span className="text-cyan-400/30">•</span>
                <span className="text-purple-200">[P] Perks ({hud.perkPoints})</span>
              </>
            )}
            <span className="text-cyan-400/30">•</span>
            <span>[O] Cfg</span>
          </div>

          <div
            className="relative w-88 border border-cyan-400/30 bg-[#040d18]/80 p-3 shadow-[0_0_22px_rgba(34,211,238,0.1)] backdrop-blur-sm"
            style={SCANLINE_STYLE}
          >
            <CornerBrackets color="border-cyan-300/75" size="h-2 w-2" />

            {/* Header: Active Gear + Credits */}
            <div className="flex items-baseline justify-between gap-2 border-b border-cyan-400/15 pb-1.5">
              <div className="min-w-0 truncate">
                <div className="truncate font-mono text-xs font-bold uppercase tracking-[0.08em] text-white">
                  {hud.treeStandEquippedInHand
                    ? '360° Tree Stand'
                    : weapon
                      ? weapon.name
                      : 'Hands Free'}
                </div>
                <div className="truncate font-mono text-[9.5px] uppercase tracking-[0.12em] text-cyan-300/75">
                  {hud.treeStandEquippedInHand
                    ? `x${hud.ownedEquipment.tree_stand} • [E] Place`
                    : weapon
                      ? weapon.magSize > 0
                        ? `${weapon.caliberLabel} // ${ammo.name}`
                        : '8x Optic Rangefinder'
                      : 'Holstered • [1–9] Equip'}
                </div>
              </div>

              <div className="shrink-0 text-right">
                {hud.treeStandEquippedInHand ? (
                  <div className="font-mono text-sm font-bold text-rose-300">
                    x{hud.ownedEquipment.tree_stand}
                  </div>
                ) : weapon && weapon.magSize > 0 ? (
                  <div className="font-mono text-lg font-bold leading-none tabular-nums text-cyan-300">
                    {hud.isReloading
                      ? 'RLD'
                      : `${String(hud.ammoInMag).padStart(2, '0')}`}
                    {!hud.isReloading && (
                      <span className="text-xs text-cyan-200/55">
                        /{hud.ammoReserve[hud.activeAmmoId]}
                      </span>
                    )}
                  </div>
                ) : null}
                <div className="mt-0.5 font-mono text-[10px] font-bold tabular-nums text-amber-300">
                  {hud.credits} ₡
                </div>
              </div>
            </div>

            {hud.equippedEquipment.ghillie_cloak && (
              <div className="mt-1.5 font-mono text-[9px] uppercase tracking-[0.14em] text-emerald-300">
                ● Ghillie Cloak Active
              </div>
            )}

            {/* Compact 9-Slot Retro Tool Belt */}
            <div className="mt-2 grid grid-cols-9 gap-1 font-mono text-[9.5px]">
              {hud.toolbarSlots.map((itemId, idx) => {
                const slotNum = idx + 1;
                if (!itemId) {
                  return (
                    <div
                      key={slotNum}
                      className="flex flex-col items-center border border-cyan-400/12 bg-slate-950/55 py-0.5 leading-tight text-slate-600"
                    >
                      <span className="text-[8.5px]">{slotNum}</span>
                      <span className="text-[7.5px] opacity-60">·</span>
                    </div>
                  );
                }

                const meta = TOOLBAR_ITEM_META[itemId];
                const isStand = itemId === 'tree_stand';
                const isCloak = itemId === 'ghillie_cloak';
                const standCount = hud.ownedEquipment.tree_stand || 0;
                const available =
                  meta.kind === 'weapon'
                    ? hud.ownedWeapons.includes(itemId as WeaponId)
                    : isStand
                      ? standCount > 0
                      : isCloak
                        ? (hud.ownedEquipment.ghillie_cloak || 0) > 0
                        : (hud.ammoReserve[itemId as AmmoTypeId] || 0) > 0;

                const isActive =
                  meta.kind === 'weapon' || isStand
                    ? hud.activeToolbarSlot === slotNum
                    : isCloak
                      ? hud.equippedEquipment.ghillie_cloak
                      : hud.activeWeaponId !== null &&
                        hud.activeAmmoByWeapon[hud.activeWeaponId] === itemId;

                const subLabel = isStand
                  ? standCount > 0
                    ? `x${standCount}`
                    : 'Stnd'
                  : meta.shortLabel;

                const slotClass = isActive
                  ? isStand
                    ? 'border-rose-300 bg-rose-500/85 text-white shadow-[0_0_10px_rgba(244,63,94,0.45)]'
                    : isCloak
                      ? 'border-emerald-300 bg-emerald-500/85 text-slate-950 shadow-[0_0_10px_rgba(52,211,153,0.45)]'
                      : 'border-cyan-200 bg-cyan-400 text-slate-950 shadow-[0_0_10px_rgba(34,211,238,0.5)]'
                  : available
                    ? 'border-cyan-400/25 bg-slate-900/80 text-cyan-100/90'
                    : 'border-slate-800/60 bg-slate-950/55 text-slate-500';

                return (
                  <div
                    key={slotNum}
                    className={`flex flex-col items-center border py-0.5 leading-tight font-bold transition-colors ${slotClass}`}
                  >
                    <span className="text-[8.5px] opacity-80">{slotNum}</span>
                    <span className="truncate text-[7.5px] uppercase">{subLabel}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
      )}

      {/* Hover Bike Recall Placement Bar */}
      {hud.bikeRecalling && (
        <div
          className={`pointer-events-none fixed bottom-20 left-1/2 z-20 -translate-x-1/2 flex flex-wrap items-center justify-center gap-2 border px-4 py-1.5 font-mono text-[10px] font-bold uppercase tracking-wider backdrop-blur-sm ${
            hud.bikeRecallValid
              ? 'border-emerald-300/75 bg-[#041410]/90 text-emerald-100'
              : 'border-rose-400/80 bg-[#1a060a]/90 text-rose-200'
          }`}
        >
          <span>{hud.bikeRecallValid ? 'Bike Recall Ready' : 'Blocked / Water'}</span>
          <span className="opacity-40">|</span>
          <span>[LMB / F] Spawn</span>
          <span>[Q / E] Rotate</span>
          <span>[RMB / K] Cancel</span>
        </div>
      )}

      {/* Digitizer subtle hotkey badge when near camp & not equipped (desktop only) */}
      {!isCompact && hud.nearOutpost && !hud.digitizer?.equipped && !hud.isRidingBike && (
        <div className="pointer-events-none fixed right-4 bottom-24 z-20 flex items-center gap-1.5 border border-cyan-400/35 bg-slate-950/75 px-2.5 py-1 text-[10px] font-bold tracking-wider text-cyan-200 uppercase backdrop-blur-sm">
          <span className="border border-cyan-300/60 bg-cyan-500/20 px-1 py-0.5 text-[9px] text-cyan-100">J</span>
          <span>Digitizer</span>
        </div>
      )}

      {/* Active Digitizer Tool Bar */}
      {hud.digitizer?.equipped && (
        <div className="pointer-events-none fixed bottom-24 left-1/2 z-30 -translate-x-1/2">
          <div className="relative border border-cyan-300/65 bg-slate-950/88 px-4 py-2 text-center shadow-[0_0_24px_rgba(34,211,238,0.22)] backdrop-blur-md">
            <CornerBrackets color="border-cyan-300" />
            <div className="mb-1 flex items-center justify-center gap-2 text-[10px] font-black tracking-[0.18em] text-cyan-300 uppercase">
              <span>DIGITIZER</span>
              <span className="text-slate-500">•</span>
              <span className={hud.digitizer.holdingLabel ? 'text-amber-300' : hud.digitizer.targetLabel ? 'text-emerald-300' : 'text-slate-400'}>
                {hud.digitizer.holdingLabel
                  ? `HOLDING: ${hud.digitizer.holdingLabel}`
                  : hud.digitizer.targetLabel
                    ? `TARGET: ${hud.digitizer.targetLabel}`
                    : 'AIM AT CAMP PROP'}
              </span>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2 text-[9.5px] font-bold text-slate-200">
              <span><kbd className="border border-cyan-400/50 bg-slate-900 px-1 text-cyan-200">LMB/F</kbd> {hud.digitizer.holdingLabel ? 'PLACE' : 'GRAB'}</span>
              <span><kbd className="border border-cyan-400/50 bg-slate-900 px-1 text-cyan-200">Q/E</kbd> ROTATE</span>
              <span><kbd className="border border-cyan-400/50 bg-slate-900 px-1 text-cyan-200">R</kbd> STORE</span>
              <span><kbd className="border border-cyan-400/50 bg-slate-900 px-1 text-cyan-200">U</kbd> INVENTORY ({hud.digitizer.storedItems.length})</span>
              {hud.digitizer.holdingLabel && (
                <span><kbd className="border border-rose-400/50 bg-slate-900 px-1 text-rose-200">RMB</kbd> CANCEL</span>
              )}
              <span><kbd className="border border-slate-500/60 bg-slate-900 px-1 text-slate-300">J</kbd> HOLSTER</span>
            </div>
          </div>
        </div>
      )}

      {/* Digitizer Digital Inventory Popup */}
      {hud.digitizer?.equipped && hud.digitizer.menuOpen && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/45 backdrop-blur-[2px]">
          <div className="relative w-full max-w-md border border-cyan-300/60 bg-slate-950/95 p-4 text-slate-100 shadow-[0_0_40px_rgba(34,211,238,0.2)]">
            <CornerBrackets color="border-cyan-300" />
            <div className="mb-3 flex items-center justify-between border-b border-cyan-400/25 pb-2">
              <div>
                <h3 className="text-sm font-black tracking-[0.18em] text-cyan-300 uppercase">Digital Inventory</h3>
                <p className="text-[10px] text-slate-400">Select a stored camp prop to deploy (or press 1–9 while equipped)</p>
              </div>
              <button
                type="button"
                onClick={onCloseDigitizerMenu}
                className="cursor-pointer border border-slate-600/70 bg-slate-900 px-2.5 py-1 text-[10px] font-bold text-slate-200 hover:border-cyan-400 hover:text-cyan-200"
              >
                CLOSE [U]
              </button>
            </div>
            {hud.digitizer.storedItems.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400">
                No camp props digitized yet.<br />
                Aim at any camp prop and press <span className="font-bold text-cyan-300">[R]</span> to store it.
              </div>
            ) : (
              <div className="grid max-h-64 grid-cols-1 gap-2 overflow-y-auto pr-1">
                {hud.digitizer.storedItems.map((item, idx) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onDeployDigitizerItem?.(item.id)}
                    className="flex cursor-pointer items-center justify-between border border-cyan-400/30 bg-slate-900/80 px-3 py-2 text-left text-xs font-bold text-cyan-100 transition hover:border-cyan-300 hover:bg-cyan-950/60"
                  >
                    <span className="flex items-center gap-2">
                      <span className="border border-cyan-400/50 bg-cyan-500/15 px-1.5 py-0.5 text-[10px] text-cyan-300">{idx + 1}</span>
                      <span>{item.label}</span>
                    </span>
                    <span className="text-[10px] tracking-wider text-emerald-300 uppercase">Deploy →</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Controller Press-and-Hold Weapon Radial Wheel (D-Pad →) */}
      {hud.radialWheel?.open && (
        <div className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center bg-slate-950/35 backdrop-blur-[2px]">
          <div className="relative flex h-72 w-72 items-center justify-center rounded-full border border-cyan-400/50 bg-slate-950/80 shadow-[0_0_50px_rgba(34,211,238,0.28)]">
            <div className="flex h-20 w-20 flex-col items-center justify-center rounded-full border border-cyan-300/60 bg-slate-900/90 text-center">
              <span className="text-[9px] font-black tracking-[0.16em] text-cyan-300 uppercase">Wheel</span>
              <span className="mt-0.5 text-[8.5px] font-bold text-slate-300">
                {hud.radialWheel.selectedSlot !== null
                  ? (() => {
                      const it = hud.toolbarSlots[hud.radialWheel.selectedSlot];
                      return it ? TOOLBAR_ITEM_META[it].shortLabel : 'Empty';
                    })()
                  : 'Aim Stick'}
              </span>
            </div>
            {hud.toolbarSlots.map((itemId, idx) => {
              const total = hud.toolbarSlots.length;
              const ang = (idx / total) * Math.PI * 2 - Math.PI / 2;
              const radius = 104;
              const x = Math.cos(ang) * radius;
              const y = Math.sin(ang) * radius;
              const isSelected = hud.radialWheel?.selectedSlot === idx;
              const label = itemId ? TOOLBAR_ITEM_META[itemId].shortLabel : '—';
              const available =
                !itemId
                  ? false
                  : TOOLBAR_ITEM_META[itemId].kind === 'weapon'
                    ? hud.ownedWeapons.includes(itemId as WeaponId)
                    : itemId === 'tree_stand'
                      ? (hud.ownedEquipment.tree_stand || 0) > 0
                      : itemId === 'ghillie_cloak'
                        ? (hud.ownedEquipment.ghillie_cloak || 0) > 0
                        : (hud.ammoReserve[itemId as AmmoTypeId] || 0) > 0;

              return (
                <div
                  key={idx}
                  style={{ transform: `translate(${x}px, ${y}px)` }}
                  className={`absolute flex h-12 w-14 flex-col items-center justify-center rounded-lg border text-center leading-tight transition-transform ${
                    isSelected
                      ? 'scale-110 border-cyan-200 bg-cyan-400 text-slate-950 shadow-[0_0_18px_rgba(34,211,238,0.65)]'
                      : available
                        ? 'border-cyan-400/35 bg-slate-900/90 text-cyan-100'
                        : 'border-slate-700/60 bg-slate-950/75 text-slate-500'
                  }`}
                >
                  <span className="text-[8px] font-bold opacity-75">{idx + 1}</span>
                  <span className="truncate px-1 text-[9px] font-extrabold uppercase">{label}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
