import * as THREE from 'three';
import { EXTRA_CAMP_SPECS, OUTPOST_POS, PLAYABLE_LIMIT, WORLD_SIZE } from './config';
import { NeedZone } from './types';

export const TERRAIN_SEGMENTS = 220;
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

/** Ridged multifractal noise for sharp mountain ridges, crags, and soaring alpine peaks */
function ridgedFbm(x: number, z: number): number {
  let sum = 0;
  let amp = 0.52;
  let freq = 1;
  let weight = 1;
  for (let i = 0; i < 4; i++) {
    let n = 1 - Math.abs(valueNoise(x * freq, z * freq) * 2 - 1);
    n = n * n * weight;
    weight = Math.min(1, Math.max(0.25, n * 1.4));
    sum += n * amp;
    freq *= 2.12;
    amp *= 0.48;
  }
  return sum;
}

/**
 * Analytical heightmap for the dramatic alien mountainous reserve (1840×1840):
 * - Soaring ridged mountain ranges, steep rock cliffs, and terraced alpine benches
 * - Winding main river canyon + NW highland tributary + two alpine drinking lagoons
 * - Smooth flat scenic plateau around Outpost Camp
 */
export function computeBaseAnalyticalHeight(x: number, z: number): number {
  // Primary winding river canyon sweeping across the entire 1840×1840 reserve
  const riverCenterX = Math.sin(z * 0.0046) * 185 + Math.cos(z * 0.0022) * 85;
  const distToRiver = Math.abs(x - riverCenterX);

  // Secondary highland tributary curving from NW mountains into main river
  const tribCenterZ = -180 + Math.sin(x * 0.0055) * 120;
  const distToTrib = Math.abs(z - tribCenterZ);
  const tribMask = x < riverCenterX + 40 ? 1.0 : Math.max(0, 1 - (x - riverCenterX - 40) / 140);

  // Two deep alpine lagoon basins (West & East drinking hollows)
  const dxWest = x + 310;
  const dzWest = z + 190;
  const westDist = Math.hypot(dxWest, dzWest);

  const dxEast = x - 390;
  const dzEast = z - 240;
  const eastDist = Math.hypot(dxEast, dzEast);

  // Dramatic interior mountains, soaring ridges & steep rock cliffs
  const rolling = fbm(x * 0.0024 + 2.7, z * 0.0024 - 1.4) * 34.0;
  const ridges = ridgedFbm(x * 0.0031 - 1.2, z * 0.0031 + 3.6) * 58.0;
  const detail = fbm(x * 0.014 - 4.2, z * 0.014 + 2.8) * 6.2;

  // Light rock-shelf terracing for natural cliff benches & vertical contrast
  const rawElevated = Math.max(0, ridges + rolling * 0.55);
  const terraceStep = 14.0;
  const terraced =
    Math.floor(rawElevated / terraceStep) * terraceStep +
    THREE.MathUtils.smoothstep(
      (rawElevated % terraceStep) / terraceStep,
      0.18,
      0.82
    ) *
      terraceStep;
  const mountainMass = THREE.MathUtils.lerp(rawElevated, terraced, 0.34);

  // Outer perimeter alpine peak wall properly scaled for the doubled 1840×1840 world
  const radial = Math.hypot(x, z);
  const rim = Math.max(0, (radial - 690) * 0.32);

  let h = 2.8 + mountainMass + detail + rim;

  // Guaranteed deep water blend so BOTH winding rivers & lagoons ALWAYS slice cleanly below WATER_LEVEL!
  const riverBed = WATER_LEVEL - 4.8;
  const mainRiverBlend = 1 - THREE.MathUtils.smoothstep(distToRiver, 22, 74);
  h = THREE.MathUtils.lerp(h, riverBed, mainRiverBlend);

  const tribRiverBlend = (1 - THREE.MathUtils.smoothstep(distToTrib, 16, 56)) * tribMask;
  h = THREE.MathUtils.lerp(h, riverBed + 0.6, tribRiverBlend);

  const westLagoonBlend = 1 - THREE.MathUtils.smoothstep(westDist, 36, 98);
  h = THREE.MathUtils.lerp(h, WATER_LEVEL - 5.5, westLagoonBlend);

  const eastLagoonBlend = 1 - THREE.MathUtils.smoothstep(eastDist, 40, 106);
  h = THREE.MathUtils.lerp(h, WATER_LEVEL - 5.8, eastLagoonBlend);

  return h;
}

// Compute each extra camp's flat scenic plateau height once (never underwater!)
const EXTRA_CAMP_PLATEAUS = EXTRA_CAMP_SPECS.map((spec) => {
  const baseH = computeBaseAnalyticalHeight(spec.x, spec.z);
  return {
    x: spec.x,
    z: spec.z,
    height: Math.max(baseH, WATER_LEVEL + 3.2),
  };
});

function computeAnalyticalHeight(x: number, z: number): number {
  let h = computeBaseAnalyticalHeight(x, z);

  // Smooth flat scenic plateau around the Outpost Camp (elevated slightly overlooking the canyon)
  const dxCamp = x - OUTPOST_POS.x;
  const dzCamp = z - OUTPOST_POS.z;
  const campDist = Math.hypot(dxCamp, dzCamp);
  if (campDist < 36) {
    const t = Math.max(0, Math.min(1, (campDist - 12) / 24));
    const smoothT = t * t * (3 - 2 * t);
    const campFlatHeight = 4.2;
    h = campFlatHeight * (1 - smoothT) + h * smoothT;
  }

  // Smooth flat plateaus under all 6 discoverable extra camps so nothing ever floats
  for (let i = 0; i < EXTRA_CAMP_PLATEAUS.length; i++) {
    const p = EXTRA_CAMP_PLATEAUS[i];
    const dx = x - p.x;
    const dz = z - p.z;
    const distSq = dx * dx + dz * dz;
    if (distSq < 34 * 34) {
      const dist = Math.sqrt(distSq);
      const t = Math.max(0, Math.min(1, (dist - 13) / 21));
      const smoothT = t * t * (3 - 2 * t);
      h = p.height * (1 - smoothT) + h * smoothT;
    }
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
      // Snap strictly onto the nearest shoreline of the winding main river or lagoons
      const riverX = Math.sin(zz * 0.0046) * 185 + Math.cos(zz * 0.0022) * 85;
      const westD = Math.hypot(zx + 310, zz + 190);
      const eastD = Math.hypot(zx - 390, zz - 240);
      const riverD = Math.abs(zx - riverX);
      if (riverD <= westD && riverD <= eastD) {
        const side = zx >= riverX ? 1 : -1;
        zx = riverX + side * 24;
        for (let step = 0; step < 36; step++) {
          const h = getTerrainHeight(zx, zz);
          if (h >= WATER_LEVEL + 0.25 && h <= WATER_LEVEL + 1.8) break;
          zx += side * 2.5;
        }
      }
      if (getTerrainHeight(zx, zz) < WATER_LEVEL + 0.2) {
        const dry = findNearestDryLand(zx, zz, 0.3);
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
