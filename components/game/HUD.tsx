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
      {/* Optic / Binoculars Scope Overlay */}
      {showScopeOverlay && weapon && (
        <div className="pointer-events-none fixed inset-0 flex items-center justify-center">
          <div className="relative h-[78vmin] w-[78vmin] rounded-full border-2 border-cyan-300/65 shadow-[0_0_0_9999px_rgba(2,6,14,0.9),inset_0_0_48px_rgba(34,211,238,0.16)]">
            <div className="absolute inset-4 rounded-full border border-cyan-400/25" />
            {weapon.id === 'binoculars' && (
              <>
                <div className="absolute inset-10 rounded-full border border-dashed border-cyan-400/40" />
                <div className="absolute inset-24 rounded-full border border-cyan-300/20" />
              </>
            )}
            <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-full">
              <ScopeReticleSvg styleId={scopeReticleStyle} />
            </div>
            <div className="absolute top-5 left-1/2 -translate-x-1/2 border border-cyan-400/40 bg-[#040d18]/85 px-3 py-0.5 font-mono text-[10px] tracking-[0.2em] text-cyan-200">
              {weapon.id === 'binoculars'
                ? '8X RECON RANGEFINDER'
                : `${hud.scopeZoomLabel ?? `${hud.scopeZoomHigh ? '10X' : '6X'} BALLISTIC • [SCROLL]`} // ${weapon.caliberLabel.toUpperCase()}`}
            </div>
          </div>
        </div>
      )}

      {/* Top Row: Unified Telemetry Strip | Compass | Tactical Radar */}
      <div className="flex items-start justify-between gap-2">
        {/* Top-Left: Unified Sci-Fi Chrono & Atmosphere Strip */}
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

        {!hud.isAiming && hud.tentPrompt && (
          <div className="relative border border-cyan-400/60 bg-[#04111c]/90 px-4 py-1.5 font-mono text-[11px] font-bold uppercase tracking-[0.08em] text-cyan-100 shadow-lg">
            <CornerBrackets color="border-cyan-300" size="h-1.5 w-1.5" />
            {hud.tentPrompt === 'open' ? '[E] Open Tent Flap' : '[E] Close Tent Flap'}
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

        {!hud.isAiming && hud.nearOutpost && (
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

          {/* Ultra-minimal mobile weapon + ammo + credits pill (no keyboard belt or hint strip) */}
          <div className="flex items-center gap-2 border border-cyan-400/30 bg-[#040d18]/78 px-2 py-1 font-mono backdrop-blur-sm">
            <span className="max-w-[96px] truncate text-[9px] font-bold uppercase text-white">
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
            <span className="text-[9px] font-bold tabular-nums text-amber-300">
              {hud.credits}₡
            </span>
          </div>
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
    </div>
  );
}
