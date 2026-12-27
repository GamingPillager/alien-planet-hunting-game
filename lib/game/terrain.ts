import * as THREE from 'three';
import { OUTPOST_POS, PLAYABLE_LIMIT, WORLD_SIZE } from './config';
import { NeedZone } from './types';

export const TERRAIN_SEGMENTS = 180;
export const WATER_LEVEL = -1.35;

const HALF = WORLD_SIZE / 2;
const CELL_SIZE = WORLD_SIZE / TERRAIN_SEGMENTS;
const STRIDE = TERRAIN_SEGMENTS + 1;

function hash2D(x: number, z: number): number {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function valueNoise(x: number, z: number): number {
  const xi = Math.floor(x);
  const zi = Math.floor(z);
  const xf = x - xi;
  const zf = z - zi;
  const u = xf * xf * (3 - 2 * xf);
  const v = zf * zf * (3 - 2 * zf);

  const a = hash2D(xi, zi);
  const b = hash2D(xi + 1, zi);
  const c = hash2D(xi, zi + 1);
  const d = hash2D(xi + 1, zi + 1);

  return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
}

function fbm(x: number, z: number): number {
  let value = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < 4; i++) {
    value += amp * (valueNoise(x * freq, z * freq) * 2 - 1);
    freq *= 2.04;
    amp *= 0.48;
  }
  return value;
}

/**
 * Analytical base heightmap for the Pandora-inspired alien valley:
 * - Winding central bioluminescent river/basin
 * - Rolling valleys, mesas, and gentle ridges
 * - Flattened pad around the Outpost Rest Camp
 */
export function computeAnalyticalHeight(x: number, z: number): number {
  // Winding river channel running roughly SW to NE
  const riverCenterX = Math.sin(z * 0.0085) * 95 + Math.cos(z * 0.004) * 35;
  const distToRiver = Math.abs(x - riverCenterX);
  const riverCarve = Math.exp(-(distToRiver * distToRiver) / (46 * 46)) * 6.8;

  // Secondary western lagoon basin for drinking zones
  const dxLagoon = x + 150;
  const dzLagoon = z + 95;
  const lagoonDistSq = dxLagoon * dxLagoon + dzLagoon * dzLagoon;
  const lagoonCarve = Math.exp(-lagoonDistSq / (58 * 58)) * 5.6;

  // Macro rolling terrain + finer ridges
  const macro = fbm(x * 0.0045 + 3.1, z * 0.0045 - 1.7) * 22.0;
  const detail = fbm(x * 0.017 - 4.2, z * 0.017 + 2.8) * 3.8;

  // Outer perimeter amphitheater rim so valley feels vast and natural
  const radial = Math.hypot(x, z);
  const rim = Math.max(0, (radial - 340) * 0.22);

  let h = 3.2 + macro + detail + rim - riverCarve - lagoonCarve;

  // Smooth plateau around the Outpost Camp
  const dxCamp = x - OUTPOST_POS.x;
  const dzCamp = z - OUTPOST_POS.z;
  const campDist = Math.hypot(dxCamp, dzCamp);
  if (campDist < 28) {
    const t = Math.max(0, Math.min(1, (campDist - 10) / 18));
    const smoothT = t * t * (3 - 2 * t);
    const campFlatHeight = 2.6;
    h = campFlatHeight * (1 - smoothT) + h * smoothT;
  }

  return h;
}

// Precomputed height grid matching the exact vertices of Terrain PlaneGeometry
export const TERRAIN_HEIGHT_GRID = new Float32Array(STRIDE * STRIDE);

for (let iz = 0; iz <= TERRAIN_SEGMENTS; iz++) {
  const z = -HALF + iz * CELL_SIZE;
  for (let ix = 0; ix <= TERRAIN_SEGMENTS; ix++) {
    const x = -HALF + ix * CELL_SIZE;
    TERRAIN_HEIGHT_GRID[iz * STRIDE + ix] = computeAnalyticalHeight(x, z);
  }
}

/**
 * Computes exact barycentric height on the rendered terrain triangles.
 * Guarantees player feet, animals, flora, and tracks never float or sink.
 */
export function getTerrainHeight(x: number, z: number): number {
  const gx = THREE.MathUtils.clamp((x + HALF) / CELL_SIZE, 0, TERRAIN_SEGMENTS - 0.0001);
  const gz = THREE.MathUtils.clamp((z + HALF) / CELL_SIZE, 0, TERRAIN_SEGMENTS - 0.0001);

  const ix = Math.floor(gx);
  const iz = Math.floor(gz);
  const fx = gx - ix;
  const fz = gz - iz;

  const hA = TERRAIN_HEIGHT_GRID[iz * STRIDE + ix]; // (0, 0)
  const hB = TERRAIN_HEIGHT_GRID[(iz + 1) * STRIDE + ix]; // (0, 1)
  const hC = TERRAIN_HEIGHT_GRID[(iz + 1) * STRIDE + (ix + 1)]; // (1, 1)
  const hD = TERRAIN_HEIGHT_GRID[iz * STRIDE + (ix + 1)]; // (1, 0)

  // PlaneGeometry after rotateX(-PI/2) splits quad along diagonal (0,1) <-> (1,0)
  if (fx + fz <= 1) {
    // Triangle (A, B, D)
    return hA + fx * (hD - hA) + fz * (hB - hA);
  } else {
    // Triangle (B, C, D)
    return hC + (1 - fx) * (hB - hC) + (1 - fz) * (hD - hC);
  }
}

export function getTerrainNormal(x: number, z: number, out = new THREE.Vector3()): THREE.Vector3 {
  const eps = 0.6;
  const hL = getTerrainHeight(x - eps, z);
  const hR = getTerrainHeight(x + eps, z);
  const hD = getTerrainHeight(x, z - eps);
  const hU = getTerrainHeight(x, z + eps);
  return out.set(hL - hR, 2 * eps, hD - hU).normalize();
}

export function isUnderwater(x: number, z: number): boolean {
  return getTerrainHeight(x, z) < WATER_LEVEL - 0.15;
}

/**
 * Finds the nearest dry land point above WATER_LEVEL + minClearance via expanding radial search.
 */
export function findNearestDryLand(
  x: number,
  z: number,
  minClearance = 0.45,
  maxRadius = 130
): { x: number; z: number } {
  const targetH = WATER_LEVEL + minClearance;
  if (getTerrainHeight(x, z) >= targetH) {
    return {
      x: THREE.MathUtils.clamp(x, -PLAYABLE_LIMIT, PLAYABLE_LIMIT),
      z: THREE.MathUtils.clamp(z, -PLAYABLE_LIMIT, PLAYABLE_LIMIT),
    };
  }

  let bestX = x;
  let bestZ = z;
  let bestH = getTerrainHeight(x, z);

  for (let r = 4; r <= maxRadius; r += 5) {
    const steps = r < 24 ? 8 : 12;
    for (let i = 0; i < steps; i++) {
      const ang = (i / steps) * Math.PI * 2;
      const cx = THREE.MathUtils.clamp(
        x + Math.cos(ang) * r,
        -PLAYABLE_LIMIT,
        PLAYABLE_LIMIT
      );
      const cz = THREE.MathUtils.clamp(
        z + Math.sin(ang) * r,
        -PLAYABLE_LIMIT,
        PLAYABLE_LIMIT
      );
      const h = getTerrainHeight(cx, cz);
      if (h >= targetH) {
        return { x: cx, z: cz };
      }
      if (h > bestH) {
        bestH = h;
        bestX = cx;
        bestZ = cz;
      }
    }
  }
  return { x: bestX, z: bestZ };
}

/**
 * Generates ecological Need Zones (Feeding clearings, Drinking shorelines, Sleeping nests)
 * placed at valid terrain heights matching their ecological purpose.
 */
export function createNeedZones(): NeedZone[] {
  const candidates: Omit<NeedZone, 'discovered'>[] = [
    // Drinking zones near the central river and western lagoon
    {
      id: 'drink-river-north',
      type: 'drink',
      speciesHint: 'voidhare',
      x: 34,
      z: -130,
      radius: 15,
      label: 'Luminous Riverbank (Drink)',
    },
    {
      id: 'drink-lagoon-west',
      type: 'drink',
      speciesHint: 'sporewalker',
      x: -112,
      z: -82,
      radius: 16,
      label: 'Azure Lagoon Shore (Drink)',
    },
    {
      id: 'drink-river-south',
      type: 'drink',
      speciesHint: 'gloomboar',
      x: -12,
      z: 165,
      radius: 14,
      label: 'Mineral Shallows (Drink)',
    },
    {
      id: 'drink-predator-cove',
      type: 'drink',
      speciesHint: 'rimeprowler',
      x: 82,
      z: -48,
      radius: 13,
      label: 'Shadowed Spring (Drink)',
    },

    // Feeding zones (grazing lichen & spore meadows)
    {
      id: 'feed-meadow-east',
      type: 'feed',
      speciesHint: 'voidhare',
      x: 135,
      z: 35,
      radius: 17,
      label: 'Cyan Lichen Glade (Feed)',
    },
    {
      id: 'feed-fungal-sw',
      type: 'feed',
      speciesHint: 'gloomboar',
      x: -165,
      z: 135,
      radius: 16,
      label: 'Spore-Root Hollow (Feed)',
    },
    {
      id: 'feed-canopy-nw',
      type: 'feed',
      speciesHint: 'sporewalker',
      x: -175,
      z: -210,
      radius: 18,
      label: 'Canopy Frond Clearing (Feed)',
    },
    {
      id: 'feed-drake-ridge',
      type: 'feed',
      speciesHint: 'miredrake',
      x: 175,
      z: -155,
      radius: 15,
      label: 'Amber Bone-Flats (Feed)',
    },

    // Sleeping / Resting zones (sheltered mossy ridges)
    {
      id: 'sleep-ridge-ne',
      type: 'sleep',
      speciesHint: 'voidhare',
      x: 215,
      z: -35,
      radius: 15,
      label: 'Velvet Moss Nest (Sleep)',
    },
    {
      id: 'sleep-hollow-se',
      type: 'sleep',
      speciesHint: 'gloomboar',
      x: 155,
      z: 185,
      radius: 15,
      label: 'Fungal Burrow Bed (Sleep)',
    },
    {
      id: 'sleep-grove-west',
      type: 'sleep',
      speciesHint: 'sporewalker',
      x: -245,
      z: 18,
      radius: 17,
      label: 'Whispering Grove Bed (Sleep)',
    },
    {
      id: 'sleep-den-north',
      type: 'sleep',
      speciesHint: 'rimeprowler',
      x: -35,
      z: -255,
      radius: 14,
      label: 'Nebula Crag Den (Sleep)',
    },
    {
      id: 'sleep-drake-south',
      type: 'sleep',
      speciesHint: 'miredrake',
      x: 65,
      z: 245,
      radius: 15,
      label: 'Basalt Thermal Bed (Sleep)',
    },
  ];

  return candidates.map((zone) => {
    // Nudge out of deep water if needed
    let zx = zone.x;
    let zz = zone.z;
    if (zone.type === 'drink') {
      // Find nearby shoreline point just above water level
      for (let r = 0; r < 55; r += 3) {
        const h = getTerrainHeight(zx, zz);
        if (h >= WATER_LEVEL + 0.3 && h <= WATER_LEVEL + 2.4) break;
        const dir = h < WATER_LEVEL + 0.3 ? 1 : -1;
        zx += dir * 2.5;
      }
      if (getTerrainHeight(zx, zz) < WATER_LEVEL + 0.25) {
        const dry = findNearestDryLand(zx, zz, 0.35);
        zx = dry.x;
        zz = dry.z;
      }
    } else {
      if (getTerrainHeight(zx, zz) < WATER_LEVEL + 0.8) {
        const dry = findNearestDryLand(zx, zz, 0.9);
        zx = dry.x;
        zz = dry.z;
      }
    }

    return {
      ...zone,
      x: zx,
      z: zz,
      discovered: false,
    };
  });
}
