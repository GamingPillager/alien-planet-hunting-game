'use client';

import React from 'react';
import { AMMO_DEFS, WEAPON_DEFS } from '@/lib/game/config';
import { HUDState } from '@/lib/game/types';
import { Minimap } from './Minimap';

interface HUDProps {
  hud: HUDState;
}

function formatClock(hours: number): { clock: string; phase: string } {
  const h = Math.floor(hours) % 24;
  const m = Math.floor((hours - Math.floor(hours)) * 60);
  const clock = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  const phase =
    h >= 5 && h < 8
      ? 'Dawn'
      : h >= 8 && h < 17
        ? 'Day'
        : h >= 17 && h < 20
          ? 'Dusk'
          : 'Bioluminescent Night';
  return { clock, phase };
}

function cardinalLabel(yaw: number): string {
  // Forward is (-sin(yaw), -cos(yaw)); yaw=0 -> North (-Z)
  const deg = (((-yaw * 180) / Math.PI) % 360 + 360) % 360;
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return `${dirs[Math.round(deg / 45) % 8]} ${Math.round(deg)}°`;
}

export function HUD({ hud }: HUDProps) {
  const { clock, phase } = formatClock(hud.timeOfDayHours);
  const weapon = hud.activeWeaponId ? WEAPON_DEFS[hud.activeWeaponId] : null;
  const ammo = AMMO_DEFS[hud.activeAmmoId];
  const showScopeOverlay = hud.isAiming && !!weapon?.hasScopeOverlay;

  const windDeg = Math.round(((hud.windAngle * 180) / Math.PI + 360) % 360);

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-4 text-slate-100 select-none">
      {/* Optic / Binoculars Scope Vignette */}
      {showScopeOverlay && weapon && (
        <div className="pointer-events-none fixed inset-0 flex items-center justify-center">
          <div className="relative h-[78vmin] w-[78vmin] rounded-full border-4 border-cyan-300/60 shadow-[0_0_0_9999px_rgba(4,9,18,0.88)]">
            <div className="absolute inset-x-0 top-1/2 h-px bg-cyan-300/50" />
            <div className="absolute inset-y-0 left-1/2 w-px bg-cyan-300/50" />
            <div className="absolute left-1/2 top-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-rose-400 shadow-[0_0_8px_#fb7185]" />
            <div className="absolute top-5 left-1/2 -translate-x-1/2 rounded bg-slate-950/75 px-2.5 py-0.5 text-[11px] font-mono text-cyan-200">
              {weapon.id === 'binoculars' ? '8x RECON OPTIC' : '6x BALLISTIC OPTIC'}
            </div>
          </div>
        </div>
      )}

      {/* Top Bar: Compass + Time/Weather + Mini-map */}
      <div className="flex items-start justify-between gap-4">
        {/* Left status badges */}
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center gap-2.5 rounded-lg border border-cyan-500/30 bg-slate-950/75 px-3 py-1.5 text-xs backdrop-blur-sm">
            <span className="font-semibold text-cyan-300">
              DAY {hud.dayCount}
            </span>
            <span className="text-slate-400">•</span>
            <span className="font-mono text-sm text-white">{clock}</span>
            <span className="rounded bg-indigo-900/70 px-1.5 py-0.5 text-[11px] text-indigo-200">
              {phase}
            </span>
          </div>

          <div className="flex items-center gap-2.5 rounded-lg border border-slate-700/70 bg-slate-950/70 px-3 py-1 text-xs">
            <span className="capitalize text-emerald-300">
              Weather: {hud.weather}
            </span>
            <span className="text-slate-500">|</span>
            <span className="text-sky-200">
              Wind: {hud.windSpeed.toFixed(1)} m/s ({windDeg}°)
            </span>
          </div>
        </div>

        {/* Top Center: Compass & Banner */}
        <div className="flex flex-col items-center gap-2">
          <div className="rounded-full border border-cyan-400/30 bg-slate-950/80 px-5 py-1 text-xs font-mono tracking-wider text-cyan-200 backdrop-blur-sm">
            {cardinalLabel(hud.yaw)}
          </div>
          {hud.recentBanner && (
            <div className="rounded-lg border border-cyan-400/40 bg-slate-950/85 px-4 py-1.5 text-xs font-medium text-cyan-100 shadow-lg">
              {hud.recentBanner}
            </div>
          )}
        </div>

        {/* Top Right: Tactical Mini-map with Focused Tracks */}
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

      {/* Center Crosshair (never obstructed) */}
      {!showScopeOverlay && (
        <div className="pointer-events-none fixed inset-0 flex items-center justify-center">
          <div className="relative flex items-center justify-center">
            <div className="h-1.5 w-1.5 rounded-full bg-cyan-300 shadow-[0_0_6px_#22d3ee]" />
            {hud.hitMarker && (
              <div className="absolute -top-7 rounded bg-rose-600/90 px-2 py-0.5 text-[11px] font-bold tracking-wide text-white shadow">
                HIT: {hud.hitMarker.organ.toUpperCase()}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Hit Marker when Scoped (placed cleanly above/below center dot without blocking sight) */}
      {showScopeOverlay && hud.hitMarker && (
        <div className="pointer-events-none fixed left-1/2 top-16 z-20 -translate-x-1/2 rounded bg-rose-600/90 px-2.5 py-0.5 text-[11px] font-bold tracking-wide text-white shadow">
          HIT: {hud.hitMarker.organ.toUpperCase()}
        </div>
      )}

      {/* Lower-Center Fauna Spot Info & Contextual Prompts (kept below scope & crosshair) */}
      <div className="pointer-events-none fixed bottom-3 left-1/2 z-20 flex -translate-x-1/2 flex-col items-center gap-2">
        {hud.spotTarget && (
          <div className="rounded-lg border border-emerald-400/50 bg-slate-950/90 px-4 py-1.5 text-center text-xs shadow-lg backdrop-blur-sm">
            <div className="font-semibold text-emerald-300">
              {hud.spotTarget.speciesName} • {hud.spotTarget.distance}m
            </div>
            <div className="text-slate-300 capitalize">
              State: {hud.spotTarget.activity} | Health: {hud.spotTarget.healthPct}%
            </div>
            {hud.spotTarget.vitalHint && (
              <div className="mt-0.5 text-[10px] text-rose-300">
                Vital Eye Active: Heart/Lung/Brain silhouettes highlighted
              </div>
            )}
          </div>
        )}

        {!hud.isAiming && hud.harvestPrompt && (
          <div className="rounded-lg border border-amber-400/60 bg-amber-950/90 px-4 py-2 text-xs font-semibold text-amber-100 shadow-lg">
            [E] Collect Trophy — {hud.harvestPrompt.speciesName}
          </div>
        )}

        {!hud.isAiming && !hud.harvestPrompt && hud.trackPrompt && (
          <div className="rounded-lg border border-cyan-400/50 bg-slate-950/90 px-4 py-2 text-center text-xs shadow-lg">
            <div className="font-semibold text-cyan-200">
              {hud.trackPrompt.inspected
                ? `${hud.trackPrompt.speciesName} (${hud.trackPrompt.type.toUpperCase()})`
                : `Uninspected ${hud.trackPrompt.type.toUpperCase()} Track`}
            </div>
            <div className="text-[11px] text-slate-300">
              {hud.trackPrompt.freshnessLabel} • Activity:{' '}
              <span className="capitalize text-emerald-300">
                {hud.trackPrompt.activity}
              </span>
              {hud.trackPrompt.bleedRate
                ? ` • Bleed: ${hud.trackPrompt.bleedRate.toFixed(1)}/s`
                : ''}
            </div>
            <div className="mt-1 flex justify-center gap-3 text-[11px] font-semibold text-amber-300">
              {!hud.trackPrompt.inspected && <span>[E] Inspect</span>}
              <span>
                [F] {hud.trackPrompt.focused ? 'Unpin Track' : 'Pin Track to Mini-map'}
              </span>
            </div>
          </div>
        )}

        {!hud.isAiming && hud.treePrompt && (
          <div className="rounded-lg border border-emerald-400/55 bg-emerald-950/90 px-4 py-2 text-xs font-semibold text-emerald-100 shadow-lg">
            {hud.treePrompt.action === 'mount' &&
              `[E] Mount Hunting Stand on Tall Tree (${hud.treePrompt.standHeight.toFixed(1)}m)`}
            {hud.treePrompt.action === 'climb' &&
              `[E] Climb Into Tree Stand (${hud.treePrompt.standHeight.toFixed(1)}m)${hud.treePrompt.canPack ? ' • [G] Pack Stand' : ''}`}
            {hud.treePrompt.action === 'dismount' &&
              `Perched in Tree Stand (${hud.treePrompt.standHeight.toFixed(1)}m) — [E] or [Space] Climb Down`}
          </div>
        )}

        {!hud.isAiming && hud.nearOutpost && (
          <div className="rounded-lg border border-orange-400/60 bg-orange-950/85 px-4 py-1.5 text-xs font-medium text-orange-100">
            At Outpost Camp — Press [R] to Rest / Change Time of Day or [B] Shop
          </div>
        )}
      </div>

      {/* Bottom Row: Stealth Physics (Left) & Weapons/Economy (Right) */}
      <div className="flex items-end justify-between gap-4">
        {/* Stealth & Stance Panel */}
        <div className="w-64 rounded-xl border border-slate-700/70 bg-slate-950/80 p-3 text-xs backdrop-blur-sm">
          <div className="mb-2 flex items-center justify-between gap-1">
            <span className="font-bold uppercase tracking-wider text-cyan-300">
              {hud.isSwimming
                ? 'SWIMMING'
                : hud.inTreeStand
                  ? `STAND ${hud.treeStandHeight.toFixed(1)}m`
                  : `Stance: ${hud.stance}`}
            </span>
            {hud.isSwimming ? (
              <span className="rounded border border-sky-400/40 bg-sky-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-sky-200">
                [SPACE] SWIM UP
              </span>
            ) : hud.inTreeStand ? (
              <span className="rounded border border-emerald-400/40 bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                ELEVATED COVER
              </span>
            ) : hud.inBush ? (
              <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300 border border-emerald-400/40">
                HIDDEN IN BRUSH
              </span>
            ) : (
              <span className="text-[10px] text-slate-400">
                [C] Crouch • [Z] Prone
              </span>
            )}
          </div>

          {/* Visibility Bar */}
          <div className="mb-1.5">
            <div className="flex justify-between text-[10px] text-slate-300">
              <span>Visibility</span>
              <span>{Math.round(hud.visibilityLevel * 100)}%</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded bg-slate-800">
              <div
                className="h-full bg-amber-400 transition-all"
                style={{ width: `${Math.round(hud.visibilityLevel * 100)}%` }}
              />
            </div>
          </div>

          {/* Noise Bar */}
          <div className="mb-1.5">
            <div className="flex justify-between text-[10px] text-slate-300">
              <span>Noise</span>
              <span>{Math.round(hud.noiseLevel * 100)}%</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded bg-slate-800">
              <div
                className="h-full bg-rose-400 transition-all"
                style={{ width: `${Math.round(hud.noiseLevel * 100)}%` }}
              />
            </div>
          </div>

          {/* Stamina Bar */}
          <div>
            <div className="flex justify-between text-[10px] text-slate-300">
              <span>Stamina</span>
              <span>{Math.round(hud.stamina * 100)}%</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded bg-slate-800">
              <div
                className="h-full bg-cyan-400 transition-all"
                style={{ width: `${Math.round(hud.stamina * 100)}%` }}
              />
            </div>
          </div>
        </div>

        {/* Weapons & Economy Panel */}
        <div className="flex flex-col items-end gap-2">
          <div className="flex flex-wrap justify-end gap-2 text-xs">
            <div className="rounded-lg border border-amber-400/40 bg-slate-950/80 px-3 py-1 font-semibold text-amber-300">
              {hud.credits} ₡
            </div>
            <div className="rounded-lg border border-emerald-400/35 bg-slate-950/80 px-3 py-1 font-semibold text-emerald-200">
              Inventory [I]
            </div>
            <div className="rounded-lg border border-purple-400/40 bg-slate-950/80 px-3 py-1 font-semibold text-purple-200">
              Perks [P]: {hud.perkPoints} pts
            </div>
            <div className="rounded-lg border border-cyan-400/30 bg-slate-950/80 px-3 py-1 text-cyan-200">
              Shop [B]
            </div>
            <div className="rounded-lg border border-slate-500/40 bg-slate-950/80 px-3 py-1 text-slate-200">
              Settings [O]
            </div>
          </div>

          <div className="w-76 rounded-xl border border-slate-700/70 bg-slate-950/80 p-3 text-xs backdrop-blur-sm">
            <div className="flex items-center justify-between">
              <span className="font-bold text-white">
                {weapon ? weapon.name : 'Hands Free (Holstered)'}
              </span>
              {weapon ? (
                weapon.magSize > 0 ? (
                  <span className="font-mono text-base font-bold text-cyan-300">
                    {hud.isReloading
                      ? 'RELOADING...'
                      : `${hud.ammoInMag} / ${hud.ammoReserve[hud.activeAmmoId]}`}
                  </span>
                ) : (
                  <span className="text-cyan-300">OPTIC</span>
                )
              ) : (
                <span className="text-[11px] text-slate-400">[1-5] Equip</span>
              )}
            </div>
            {weapon && weapon.magSize > 0 && (
              <div className="mt-1 flex items-center justify-between text-[11px] text-slate-300">
                <span>Ammo: {ammo.name}</span>
                <span className="text-slate-400">[Q] Swap • [T] Reload • [H] Holster</span>
              </div>
            )}
            {(hud.equippedEquipment.tree_stand || hud.equippedEquipment.ghillie_cloak) && (
              <div className="mt-1.5 flex flex-wrap gap-1.5 text-[10px]">
                {hud.equippedEquipment.tree_stand && hud.ownedEquipment.tree_stand > 0 && (
                  <span className="rounded border border-cyan-400/35 bg-cyan-950/60 px-1.5 py-0.5 text-cyan-200">
                    Tree Stand x{hud.ownedEquipment.tree_stand} ([E] on Tall Tree)
                  </span>
                )}
                {hud.equippedEquipment.ghillie_cloak && (
                  <span className="rounded border border-emerald-400/35 bg-emerald-950/60 px-1.5 py-0.5 text-emerald-200">
                    Ghillie Cloak Active
                  </span>
                )}
              </div>
            )}
            <div className="mt-2 flex gap-1 text-[10px]">
              {(['viper7', 'solstice_bow', 'thumper_carbine', 'obsidian_magnum', 'binoculars'] as const).map(
                (wId, idx) => {
                  const owned = hud.ownedWeapons.includes(wId);
                  const active = hud.activeWeaponId === wId;
                  return (
                    <span
                      key={wId}
                      className={`rounded px-1.5 py-0.5 ${
                        active
                          ? 'bg-cyan-500 text-slate-950 font-bold'
                          : owned
                            ? 'bg-slate-800 text-slate-300'
                            : 'bg-slate-900/50 text-slate-600'
                      }`}
                    >
                      {idx + 1}
                    </span>
                  );
                }
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
