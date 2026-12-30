'use client';

import React, { useState } from 'react';
import { SPECIES_CONFIGS, WEAPON_DEFS } from '@/lib/game/config';
import { formatDistance, formatDistancePrecise, formatMuzzleVelocity } from '@/lib/game/units';
import {
  HunterStats,
  MeasurementSystem,
  ORGAN_DISPLAY_NAMES,
  SpeciesId,
  VitalOrgan,
  WeaponId,
} from '@/lib/game/types';
import { HarvestXray3D } from './HarvestXray3D';

const ALL_SPECIES: SpeciesId[] = [
  'voidhare',
  'veilwing',
  'gloomboar',
  'sporewalker',
  'rimeprowler',
  'miredrake',
];

const BODY_CLASS_LABELS: Record<number, string> = {
  1: 'Class 1 • Small Game',
  2: 'Class 2 • Light Game',
  3: 'Class 3 • Medium Game',
  4: 'Class 4 • Tough / Armored',
  5: 'Class 5 • Large / Heavy Game',
};

/**
 * Reusable X-ray skeleton & vital organ anatomical SVG diagram.
 * Used in both the Animal Glossary and the Trophy Harvest report (highlighting the hit organ!).
 */
export function AnatomyDiagramSvg({
  speciesId,
  highlightOrgan,
  compact = false,
}: {
  speciesId: SpeciesId;
  highlightOrgan?: VitalOrgan;
  compact?: boolean;
}) {
  const isAlligator = speciesId === 'miredrake';
  const isHare = speciesId === 'voidhare';
  const isElk = speciesId === 'sporewalker';

  const hit = (organs: VitalOrgan[]) =>
    highlightOrgan ? organs.includes(highlightOrgan) : false;

  const organColor = (organs: VitalOrgan[], base: string, active: string) =>
    hit(organs) ? active : base;

  const organOpacity = (organs: VitalOrgan[], base = 0.72) =>
    !highlightOrgan ? base : hit(organs) ? 1.0 : 0.25;

  return (
    <svg
      viewBox="0 0 360 190"
      className={compact ? 'h-36 w-full' : 'h-56 w-full'}
      fill="none"
      aria-label={`${SPECIES_CONFIGS[speciesId].name} X-ray anatomy`}
    >
      {/* Subtle X-ray grid */}
      <defs>
        <pattern id={`xray-grid-${speciesId}`} width="20" height="20" patternUnits="userSpaceOnUse">
          <path d="M 20 0 L 0 0 0 20" fill="none" stroke="rgba(34,211,238,0.08)" strokeWidth="0.8" />
        </pattern>
      </defs>
      <rect width="360" height="190" rx="10" fill="#030a14" />
      <rect width="360" height="190" rx="10" fill={`url(#xray-grid-${speciesId})`} />

      {/* Body Silhouette */}
      {isAlligator ? (
        <path
          d="M 28 112 Q 70 100 115 96 L 240 94 Q 278 96 322 108 Q 332 114 320 120 Q 275 124 235 124 L 118 126 Q 74 126 32 118 Z"
          fill="rgba(30,58,95,0.28)"
          stroke="rgba(103,232,249,0.4)"
          strokeWidth="1.4"
        />
      ) : isHare ? (
        <path
          d="M 96 116 Q 112 78 158 76 Q 204 74 226 92 Q 252 62 256 36 Q 262 34 260 66 Q 268 78 272 94 Q 272 116 250 124 L 242 156 L 222 156 L 224 134 L 146 138 L 136 160 L 106 160 Q 94 140 96 116 Z"
          fill="rgba(30,58,95,0.28)"
          stroke="rgba(103,232,249,0.4)"
          strokeWidth="1.4"
        />
      ) : (
        <path
          d={
            isElk
              ? 'M 72 98 Q 92 68 148 70 L 218 68 Q 240 50 258 34 Q 268 24 286 30 Q 296 38 294 48 Q 280 56 266 56 L 252 84 Q 254 114 234 122 L 236 168 L 222 168 L 216 124 L 144 126 L 134 168 L 116 168 L 118 122 Q 86 124 72 98 Z'
              : 'M 68 104 Q 90 70 148 72 L 222 72 Q 256 62 284 70 Q 302 80 296 96 Q 278 104 256 106 L 248 126 L 244 164 L 228 164 L 222 128 L 146 130 L 136 164 L 120 164 L 118 126 Q 82 126 68 104 Z'
          }
          fill="rgba(30,58,95,0.28)"
          stroke="rgba(103,232,249,0.4)"
          strokeWidth="1.4"
        />
      )}

      {/* Tail */}
      {isAlligator ? (
        <path d="M 32 114 L 8 106 L 28 118" stroke="rgba(103,232,249,0.4)" strokeWidth="1.4" />
      ) : (
        <path
          d={
            speciesId === 'rimeprowler'
              ? 'M 72 104 Q 40 120 26 92 Q 20 76 34 72'
              : 'M 74 96 Q 58 92 52 106'
          }
          stroke="rgba(103,232,249,0.45)"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
      )}

      {/* Skeletal Limb Bones */}
      <g
        stroke={organColor(['limb_bone'], '#94a3b8', '#fde047')}
        strokeWidth={hit(['limb_bone']) ? 4.5 : 3}
        strokeLinecap="round"
        opacity={organOpacity(['limb_bone'], 0.65)}
      >
        {isAlligator ? (
          <>
            <line x1="128" y1="122" x2="118" y2="152" />
            <line x1="186" y1="122" x2="180" y2="152" />
            <line x1="234" y1="120" x2="246" y2="150" />
          </>
        ) : (
          <>
            <line x1="132" y1="118" x2="124" y2="160" />
            <line x1="226" y1="116" x2="232" y2="160" />
          </>
        )}
      </g>

      {/* Spine & Neck Skeleton */}
      <path
        d={
          isAlligator
            ? 'M 88 104 Q 170 98 258 102'
            : isElk
              ? 'M 102 82 Q 168 74 228 76 Q 248 56 266 42'
              : 'M 104 86 Q 168 78 232 80 Q 252 76 268 78'
        }
        stroke={organColor(['spine', 'neck'], '#cbd5e1', '#fb7185')}
        strokeWidth={hit(['spine', 'neck']) ? 5.5 : 4}
        strokeDasharray="6 3"
        strokeLinecap="round"
        opacity={organOpacity(['spine', 'neck'], 0.8)}
      />

      {/* Ribcage */}
      <g stroke="rgba(203,213,225,0.42)" strokeWidth="1.6">
        {[0, 1, 2, 3, 4].map((i) => {
          const rx = (isAlligator ? 186 : 182) + i * 11;
          const ry = isAlligator ? 98 : 80;
          return (
            <path
              key={i}
              d={`M ${rx} ${ry} Q ${rx - 4} ${ry + 18} ${rx + 2} ${ry + (isAlligator ? 20 : 32)}`}
            />
          );
        })}
      </g>

      {/* Stomach & Intestines */}
      <ellipse
        cx={isAlligator ? 148 : 146}
        cy={isAlligator ? 112 : 106}
        rx={isAlligator ? 22 : 24}
        ry={isAlligator ? 9 : 13}
        fill={organColor(['stomach', 'intestines'], 'rgba(234,179,8,0.42)', '#facc15')}
        stroke={organColor(['stomach', 'intestines'], '#eab308', '#fef08a')}
        strokeWidth="1.3"
        opacity={organOpacity(['stomach', 'intestines'], 0.72)}
      />

      {/* Lungs (Single / Double Lung zone) */}
      <ellipse
        cx={isAlligator ? 204 : 204}
        cy={isAlligator ? 108 : 96}
        rx={isAlligator ? 24 : 26}
        ry={isAlligator ? 8 : 14}
        fill={organColor(['single_lung', 'double_lung'], 'rgba(56,189,248,0.4)', '#38bdf8')}
        stroke={organColor(['single_lung', 'double_lung'], '#38bdf8', '#e0f2fe')}
        strokeWidth={hit(['single_lung', 'double_lung']) ? 2.4 : 1.4}
        opacity={organOpacity(['single_lung', 'double_lung'], 0.78)}
      />

      {/* Heart (Very Lethal Instant) */}
      <circle
        cx={isAlligator ? 220 : 216}
        cy={isAlligator ? 113 : 112}
        r={isAlligator ? 6.5 : 8.5}
        fill={organColor(['heart'], '#e11d48', '#ff2e63')}
        stroke="#fecdd3"
        strokeWidth={hit(['heart']) ? 2.5 : 1.3}
        opacity={organOpacity(['heart'], 0.92)}
      />

      {/* Skull & Brain (Very Lethal Instant) */}
      <circle
        cx={isAlligator ? 286 : isElk ? 276 : isHare ? 256 : 272}
        cy={isAlligator ? 108 : isElk ? 38 : isHare ? 84 : 78}
        r={isAlligator ? 10 : 12}
        fill={organColor(['skull', 'brain'], 'rgba(244,63,94,0.38)', '#fb7185')}
        stroke={organColor(['skull', 'brain'], '#fda4af', '#fff1f2')}
        strokeWidth={hit(['skull', 'brain']) ? 2.4 : 1.3}
        opacity={organOpacity(['skull', 'brain'], 0.85)}
      />

      {/* Callout Dot when Highlighting Hit Organ */}
      {highlightOrgan && (
        <text
          x="14"
          y="22"
          fontSize="11"
          fontFamily="monospace"
          fontWeight="bold"
          fill="#fda4af"
        >
          IMPACT: {ORGAN_DISPLAY_NAMES[highlightOrgan].toUpperCase()}
        </text>
      )}

      {/* Subtle Vital Legend inside bottom-left */}
      <g fontFamily="monospace" fontSize="8.5" fill="#cbd5e1">
        <circle cx="16" cy="176" r="3" fill="#e11d48" />
        <text x="23" y="179">Brain/Heart (Instant)</text>
        <circle cx="132" cy="176" r="3" fill="#38bdf8" />
        <text x="139" y="179">Lungs (35s / Double Instant)</text>
        <circle cx="282" cy="176" r="3" fill="#eab308" />
        <text x="289" y="179">Gut/Bone (2m)</text>
      </g>
    </svg>
  );
}

export function AnimalGlossary({
  discoveredSpecies,
  hunterStats,
  measurementSystem = 'metric',
}: {
  discoveredSpecies: SpeciesId[];
  hunterStats?: HunterStats;
  measurementSystem?: MeasurementSystem;
}) {
  const discoveredSet = new Set(discoveredSpecies);
  const firstUnlocked = ALL_SPECIES.find((id) => discoveredSet.has(id)) ?? ALL_SPECIES[0];
  const [selectedId, setSelectedId] = useState<SpeciesId>(firstUnlocked);
  const [glossaryTab, setGlossaryTab] = useState<'codex' | 'stats'>('codex');

  const isUnlocked = discoveredSet.has(selectedId);
  const cfg = SPECIES_CONFIGS[selectedId];

  const distM = hunterStats?.distanceTraveled ?? 0;
  const distDisplay = formatDistance(distM, measurementSystem);
  const weaponIds = (Object.keys(WEAPON_DEFS) as WeaponId[]).filter(
    (w) => w !== 'binoculars'
  );

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 border-b border-cyan-400/20 pb-3">
        <button
          type="button"
          onClick={() => setGlossaryTab('codex')}
          className={`rounded-lg border px-4 py-1.5 text-xs font-extrabold uppercase tracking-wider transition ${
            glossaryTab === 'codex'
              ? 'border-cyan-300 bg-cyan-500/25 text-white shadow-[0_0_12px_rgba(34,211,238,0.25)]'
              : 'border-slate-700 bg-slate-900/60 text-slate-400 hover:border-slate-500 hover:text-slate-200'
          }`}
        >
          Field Codex ({discoveredSpecies.length}/{ALL_SPECIES.length})
        </button>
        <button
          type="button"
          onClick={() => setGlossaryTab('stats')}
          className={`rounded-lg border px-4 py-1.5 text-xs font-extrabold uppercase tracking-wider transition ${
            glossaryTab === 'stats'
              ? 'border-amber-300 bg-amber-500/25 text-amber-100 shadow-[0_0_12px_rgba(251,191,36,0.22)]'
              : 'border-slate-700 bg-slate-900/60 text-slate-400 hover:border-slate-500 hover:text-slate-200'
          }`}
        >
          Hunter Records &amp; Stats
        </button>
      </div>

      {glossaryTab === 'stats' ? (
        <div className="space-y-4">
          {/* Distance Traveled Hero Card */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-cyan-400/40 bg-slate-950/75 p-4">
              <div className="text-[10px] font-bold uppercase tracking-widest text-cyan-300">
                Distance Traveled
              </div>
              <div className="mt-1 font-mono text-2xl font-black text-white">
                {distDisplay}
              </div>
              <div className="mt-0.5 text-[10px] text-slate-400">
                On foot, swimming &amp; hover bike
              </div>
            </div>
            <div className="rounded-xl border border-amber-400/40 bg-slate-950/75 p-4">
              <div className="text-[10px] font-bold uppercase tracking-widest text-amber-300">
                Total Harvests
              </div>
              <div className="mt-1 font-mono text-2xl font-black text-white">
                {ALL_SPECIES.reduce((acc, sid) => {
                  const c = hunterStats?.harvestsBySpecies[sid];
                  return acc + (c ? c.bronze + c.silver + c.gold : 0);
                }, 0)}
              </div>
              <div className="mt-0.5 text-[10px] text-slate-400">
                Across all 5 native species
              </div>
            </div>
            <div className="rounded-xl border border-emerald-400/40 bg-slate-950/75 p-4">
              <div className="text-[10px] font-bold uppercase tracking-widest text-emerald-300">
                Furthest Confirmed Hit
              </div>
              <div className="mt-1 font-mono text-2xl font-black text-white">
                {(() => {
                  const best = Math.max(
                    0,
                    ...weaponIds.map((w) => hunterStats?.furthestHitByWeapon[w] ?? 0)
                  );
                  return best > 0 ? formatDistance(best, measurementSystem) : '—';
                })()}
              </div>
              <div className="mt-0.5 text-[10px] text-slate-400">
                Best single-shot animal hit
              </div>
            </div>
          </div>

          {/* Per-Species Trophy Breakdown */}
          <div className="rounded-xl border border-slate-700/80 bg-slate-950/75 p-4">
            <h3 className="mb-3 font-mono text-xs font-extrabold uppercase tracking-wider text-cyan-300">
              Harvests by Species &amp; Trophy Medal
            </h3>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {ALL_SPECIES.map((sid) => {
                const s = SPECIES_CONFIGS[sid];
                const counts = hunterStats?.harvestsBySpecies[sid] ?? {
                  bronze: 0,
                  silver: 0,
                  gold: 0,
                };
                const total = counts.bronze + counts.silver + counts.gold;
                return (
                  <div
                    key={sid}
                    className="rounded-lg border border-slate-700/70 bg-slate-900/70 p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-white">{s.name}</span>
                      <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] font-bold text-cyan-200">
                        {total} Total
                      </span>
                    </div>
                    <div className="mt-2.5 grid grid-cols-3 gap-1.5 text-center font-mono text-[10px]">
                      <div className="rounded border border-amber-700/60 bg-amber-950/40 py-1 text-amber-400">
                        <div className="text-[8.5px] uppercase opacity-80">Bronze</div>
                        <div className="text-xs font-black">{counts.bronze}</div>
                      </div>
                      <div className="rounded border border-slate-400/50 bg-slate-800/60 py-1 text-slate-200">
                        <div className="text-[8.5px] uppercase opacity-80">Silver</div>
                        <div className="text-xs font-black">{counts.silver}</div>
                      </div>
                      <div className="rounded border border-yellow-400/60 bg-yellow-950/40 py-1 text-yellow-300">
                        <div className="text-[8.5px] uppercase opacity-80">Gold</div>
                        <div className="text-xs font-black">{counts.gold}</div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Furthest Confirmed Hit Per Weapon */}
          <div className="rounded-xl border border-slate-700/80 bg-slate-950/75 p-4">
            <h3 className="mb-3 font-mono text-xs font-extrabold uppercase tracking-wider text-amber-300">
              Furthest Confirmed Animal Hit by Weapon
            </h3>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {weaponIds.map((wid) => {
                const w = WEAPON_DEFS[wid];
                const best = hunterStats?.furthestHitByWeapon[wid] ?? 0;
                return (
                  <div
                    key={wid}
                    className="flex items-center justify-between rounded-lg border border-slate-700/70 bg-slate-900/70 px-3.5 py-2.5"
                  >
                    <div>
                      <div className="text-xs font-bold text-white">{w.name}</div>
                      <div className="text-[10px] uppercase text-slate-400">
                        {w.category} • {formatMuzzleVelocity(w.muzzleVelocity, measurementSystem)}
                      </div>
                    </div>
                    <div className={`font-mono text-sm font-black ${best > 0 ? 'text-emerald-300' : 'text-slate-500'}`}>
                      {best > 0 ? formatDistancePrecise(best, measurementSystem) : 'No Hits'}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
      {/* Species List */}
      <div className="space-y-2">
        <div className="mb-2 flex items-center justify-between text-xs">
          <span className="font-mono font-bold uppercase tracking-wider text-cyan-300">
            Field Codex
          </span>
          <span className="font-mono text-slate-400">
            {discoveredSpecies.length} / {ALL_SPECIES.length} Discovered
          </span>
        </div>

        {ALL_SPECIES.map((id) => {
          const unlocked = discoveredSet.has(id);
          const s = SPECIES_CONFIGS[id];
          const active = selectedId === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setSelectedId(id)}
              className={`w-full rounded-xl border p-3 text-left transition ${
                active
                  ? 'border-cyan-400 bg-cyan-950/55 shadow-[0_0_16px_rgba(34,211,238,0.2)]'
                  : 'border-slate-700/80 bg-slate-900/65 hover:border-slate-500'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className={`text-sm font-bold ${unlocked ? 'text-white' : 'text-slate-500'}`}>
                  {unlocked ? s.name : 'Classified Specimen'}
                </span>
                <span
                  className={`rounded px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase ${
                    unlocked
                      ? s.role === 'predator'
                        ? 'bg-rose-950/70 text-rose-300 border border-rose-500/40'
                        : 'bg-emerald-950/70 text-emerald-300 border border-emerald-500/40'
                      : 'bg-slate-800 text-slate-500'
                  }`}
                >
                  {unlocked ? s.role : 'Locked'}
                </span>
              </div>
              <div className="mt-0.5 font-mono text-[10px] text-slate-400">
                {unlocked ? `${s.scientificName} • Class ${s.bodyClass}` : 'Harvest once to unlock anatomy'}
              </div>
            </button>
          );
        })}
      </div>

      {/* Selected Species Detail & X-Ray Anatomy */}
      <div className="rounded-xl border border-slate-700/80 bg-slate-950/70 p-4 lg:col-span-2">
        {!isUnlocked ? (
          <div className="flex h-full min-h-[280px] flex-col items-center justify-center gap-2 text-center">
            <div className="font-mono text-xs font-bold uppercase tracking-[0.2em] text-slate-500">
              // ENTRY CLASSIFIED //
            </div>
            <div className="text-lg font-extrabold text-slate-300">
              Undiscovered Species
            </div>
            <p className="max-w-sm text-xs text-slate-400">
              Track, hunt, and harvest this creature in the reserve to permanently unlock its full stats, organ layout, and skeletal weak-spot diagram.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
              <div>
                <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-cyan-300">
                  {BODY_CLASS_LABELS[cfg.bodyClass] ?? `Class ${cfg.bodyClass}`}
                </div>
                <h2 className="text-xl font-extrabold text-white">{cfg.name}</h2>
                <div className="text-xs italic text-slate-400">{cfg.scientificName}</div>
              </div>

              {/* Color-Coded Organ Legend matching exact 3D X-ray colors */}
              <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 rounded-lg border border-slate-800/80 bg-slate-900/60 px-3 py-1.5 font-mono text-[10px]">
                <span className="flex items-center gap-1.5 font-semibold text-fuchsia-400">
                  <span className="h-2 w-2 rounded-full bg-fuchsia-500" />
                  Brain
                </span>
                <span className="flex items-center gap-1.5 font-semibold text-rose-400">
                  <span className="h-2 w-2 rounded-full bg-rose-500" />
                  Heart
                </span>
                <span className="flex items-center gap-1.5 font-semibold text-sky-400">
                  <span className="h-2 w-2 rounded-full bg-sky-400" />
                  Lungs / Neck
                </span>
                <span className="flex items-center gap-1.5 font-semibold text-sky-200">
                  <span className="h-2 w-2 rounded-full bg-sky-200" />
                  Bones (Skull / Spine / Limbs)
                </span>
                <span className="flex items-center gap-1.5 font-semibold text-yellow-400">
                  <span className="h-2 w-2 rounded-full bg-yellow-400" />
                  Stomach / Intestines
                </span>
              </div>

              <div className="rounded-lg border border-amber-400/40 bg-amber-950/30 px-3 py-1.5 text-right font-mono text-xs">
                <div className="text-[9px] uppercase text-amber-200/70">Base Trophy</div>
                <div className="font-bold text-amber-300">{cfg.baseCredits} ₡</div>
              </div>
            </div>

            {/* Interactive 3D Organ & Skeleton X-Ray Viewer (no bullet trajectory) */}
            <div>
              <div className="mb-1.5 flex items-center justify-between font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-cyan-300">
                <span>Interactive 3D Organs &amp; Skeleton</span>
                <span className="text-[9px] font-normal text-slate-400">
                  Drag to Rotate • Scroll to Zoom
                </span>
              </div>
              <div className="overflow-hidden rounded-xl border border-cyan-500/30 bg-[#030a14]">
                <HarvestXray3D speciesId={selectedId} hideShot />
              </div>
            </div>

            <p className="text-xs text-slate-300">{cfg.description}</p>

            {/* Full Stats Grid */}
            <div className="grid grid-cols-2 gap-2 font-mono text-[11px] sm:grid-cols-4">
              <div className="rounded-lg bg-slate-900/75 p-2">
                <div className="text-[9px] uppercase text-slate-400">Health</div>
                <div className="font-bold text-white">{cfg.baseHealth} HP</div>
              </div>
              <div className="rounded-lg bg-slate-900/75 p-2">
                <div className="text-[9px] uppercase text-slate-400">Avg Weight</div>
                <div className="font-bold text-white">{cfg.trophyBaseWeight} kg</div>
              </div>
              <div className="rounded-lg bg-slate-900/75 p-2">
                <div className="text-[9px] uppercase text-slate-400">Walk / Run</div>
                <div className="font-bold text-cyan-200">
                  {cfg.walkSpeed} / {cfg.runSpeed} m/s
                </div>
              </div>
              <div className="rounded-lg bg-slate-900/75 p-2">
                <div className="text-[9px] uppercase text-slate-400">Hide Armor</div>
                <div className="font-bold text-amber-300">
                  {(cfg.hideResistance * 100).toFixed(0)}%
                </div>
              </div>
              <div className="rounded-lg bg-slate-900/75 p-2">
                <div className="text-[9px] uppercase text-slate-400">Sight Range</div>
                <div className="font-bold text-white">{cfg.sightRange} m</div>
              </div>
              <div className="rounded-lg bg-slate-900/75 p-2">
                <div className="text-[9px] uppercase text-slate-400">Hearing</div>
                <div className="font-bold text-white">{cfg.hearingRange} m</div>
              </div>
              <div className="rounded-lg bg-slate-900/75 p-2">
                <div className="text-[9px] uppercase text-slate-400">Smell Range</div>
                <div className="font-bold text-white">{cfg.smellRange} m</div>
              </div>
              <div className="rounded-lg bg-slate-900/75 p-2">
                <div className="text-[9px] uppercase text-slate-400">Bone Resist</div>
                <div className="font-bold text-rose-300">
                  {(cfg.boneResistance * 100).toFixed(0)}%
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
        </div>
      )}
    </div>
  );
}
