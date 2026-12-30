import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { buildAlienBambooSampleCluster } from './bamboo';
import { mergeStaticSubtreeByMaterial } from './meshMerge';
import {
  EXTRA_CAMP_SPECS,
  OUTPOST_POS,
  RENDER_FAR_DISTANCE,
  WORLD_SIZE,
} from './config';
import {
  applyFloraWindAndCameraFade,
  createAlienWaterMaterial,
  FloraShaderUniforms,
  WaterShaderUniforms,
} from './shaders';
import {
  getTerrainHeight,
  getTerrainNormal,
  TERRAIN_HEIGHT_GRID,
  TERRAIN_SEGMENTS,
  WATER_LEVEL,
} from './terrain';
import {
  createAlienGroundEmissiveTexture,
  createAlienGroundTexture,
  createAlienSpaceSkyTexture,
  createAuroraTexture,
  createBasaltRockTexture,
  createBismuthCrystalTexture,
  createCoolerDisplayTexture,
  createDandelionSporeTexture,
  createGasGiantTexture,
  createHazardStripeTexture,
  createHedgeFoliageTexture,
  createHexFenceBarrierTexture,
  createHoneycombGrateTexture,
  createMilitaryCratePanelTexture,
  createMoonTexture,
  createMushroomCapTexture,
  createMushroomGillTexture,
  createMushroomStalkTexture,
  createPlanetaryRingTexture,
  createTentCanvasTexture,
  createZoneTexture,
} from './textures';
import { NeedZone, WeatherType } from './types';

export interface BushCluster {
  x: number;
  y: number;
  z: number;
  radius: number;
}

export interface TallTree {
  id: string;
  x: number;
  y: number;
  z: number;
  rotX: number;
  rotY: number;
  rotZ: number;
  scale: number;
  heightScale: number;
  trunkRadius: number;
  standHeight: number;
  maxStalkHeight: number;
  totalHeight: number;
}

export interface ShootingStar {
  line: THREE.Line;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
}

export interface CampBoxCollider {
  x: number;
  z: number;
  halfW: number;
  halfD: number;
  yaw: number;
  isChair?: boolean;
}

export interface CampSegmentCollider {
  ax: number;
  az: number;
  bx: number;
  bz: number;
}

export interface CampChairState {
  x: number;
  z: number;
  yaw: number;
  standX: number;
  standZ: number;
}

export interface CampInstance {
  id: string;
  name: string;
  x: number;
  z: number;
  y: number;
  chair: CampChairState;
  tentPos: { x: number; z: number };
  tentDoorPos: { x: number; z: number };
  tentDoorLeftPost?: { x: number; z: number; radius: number };
  tentDoorRightPost?: { x: number; z: number; radius: number };
  setTentFlapsOpen: (open: boolean) => void;
  isTentFlapsOpen: () => boolean;
}

export interface DigitizableProp {
  id: string;
  label: string;
  object: THREE.Object3D;
  colliderType: 'box' | 'circle';
  boxCollider?: CampBoxCollider;
  circleCollider?: { x: number; z: number; radius: number };
  baseY: number;
  isChair?: boolean;
  storeable?: boolean;
  maxRadius?: number;
  isTent?: boolean;
  doorHalfW?: number;
  doorZ?: number;
  campId?: string;
  campOrigin?: { x: number; z: number };
  isHoloDesk?: boolean;
}

export interface AlienWorld {
  skyScene: THREE.Scene;
  skyMesh: THREE.Mesh;
  sunLight: THREE.DirectionalLight;
  moonLight: THREE.DirectionalLight;
  hemiLight: THREE.HemisphereLight;
  ambientLight: THREE.AmbientLight;
  terrainMesh: THREE.Mesh;
  waterMesh: THREE.Mesh;
  floraUniforms: FloraShaderUniforms;
  bushes: BushCluster[];
  solidObstacles: { x: number; z: number; radius: number; kind?: 'rock' | 'flora'; height?: number }[];
  campBoxColliders: CampBoxCollider[];
  campCircleColliders: { x: number; z: number; radius: number }[];
  campFenceSegments: CampSegmentCollider[];
  campChair: CampChairState;
  camps: CampInstance[];
  digitizableProps: DigitizableProp[];
  extraCamps: { id: string; name: string; x: number; z: number }[];
  trees: TallTree[];
  treePlacementMeshes: THREE.Object3D[];
  stalkInstanceToTree: TallTree[][];
  rainSystem: THREE.LineSegments;
  rainPositions: Float32Array;
  spores: THREE.Points;
  shootingStars: ShootingStar[];
  campBeacon: THREE.PointLight;
  tentDoorPos: { x: number; z: number };
  setTentFlapsOpen: (open: boolean) => void;
  isTentFlapsOpen: () => boolean;
  syncNeedZoneVisibility: (zones: NeedZone[]) => void;
  updateEnvironment: (
    dt: number,
    elapsed: number,
    timeOfDayHours: number,
    weather: WeatherType,
    windAngle: number,
    windSpeed: number,
    playerPos: THREE.Vector3,
    cameraPos: THREE.Vector3,
    scene: THREE.Scene
  ) => number; // returns nightLift 0..1
}

const STALK_PROFILE_POINTS: [number, number][] = [
  [0.0, 1.42],
  [1.4, 1.08],
  [4.2, 0.76],
  [8.8, 0.64],
  [12.6, 0.74],
  [14.4, 1.18],
  [15.25, 1.95],
];

const _stalkAxisVec = new THREE.Vector3();
const _stalkEuler = new THREE.Euler();

export const TREE_STAND_DECK_WIDTH = 0.99;

/**
 * Computes exact tilted stalk centerline offset (relative to tree.x, tree.z) and stalk radius at localY.
 */
export function getTreeStalkPlacement(
  tree: TallTree,
  localY: number
): { offsetX: number; offsetZ: number; radius: number } {
  _stalkEuler.set(tree.rotX || 0, tree.rotY || 0, tree.rotZ || 0);
  _stalkAxisVec.set(0, 1, 0).applyEuler(_stalkEuler).normalize();
  const s = (localY + 0.35) / Math.max(0.5, _stalkAxisVec.y);
  const offsetX = s * _stalkAxisVec.x;
  const offsetZ = s * _stalkAxisVec.z;
  const py = s / Math.max(0.1, tree.heightScale);

  let radius = STALK_PROFILE_POINTS[STALK_PROFILE_POINTS.length - 1][1] * tree.scale;
  for (let i = 0; i < STALK_PROFILE_POINTS.length - 1; i++) {
    const [y0, r0] = STALK_PROFILE_POINTS[i];
    const [y1, r1] = STALK_PROFILE_POINTS[i + 1];
    if (py <= y1) {
      const t = THREE.MathUtils.clamp((py - y0) / Math.max(0.001, y1 - y0), 0, 1);
      radius = THREE.MathUtils.lerp(r0, r1, t) * tree.scale;
      break;
    }
  }
  return { offsetX, offsetZ, radius };
}

/**
 * Computes exact stalk/trunk radius at a given local Y height above ground.
 */
export function getTreeStalkRadius(tree: TallTree, localY: number): number {
  return getTreeStalkPlacement(tree, localY).radius;
}

/**
 * Computes world-aligned ring geometry metrics for a stand mounted at `localY`.
 */
export function getTreeStandMetrics(
  tree: TallTree,
  localY: number,
  overrideRadius?: number
): {
  centerX: number;
  centerZ: number;
  offsetX: number;
  offsetZ: number;
  clampR: number;
  innerR: number;
  outerR: number;
} {
  const { offsetX, offsetZ, radius } = getTreeStalkPlacement(tree, localY);
  const clampR = overrideRadius && overrideRadius > 0.1 ? overrideRadius : radius;
  const innerR = Math.max(0.32, clampR + 0.02);
  const outerR = innerR + TREE_STAND_DECK_WIDTH;
  return {
    centerX: tree.x + offsetX,
    centerZ: tree.z + offsetZ,
    offsetX,
    offsetZ,
    clampR,
    innerR,
    outerR,
  };
}

let cachedGrateTex: THREE.CanvasTexture | null = null;
function getHoneycombGrateTexture(): THREE.CanvasTexture {
  if (!cachedGrateTex) {
    cachedGrateTex = createHoneycombGrateTexture(6);
  }
  return cachedGrateTex;
}

/**
 * Builds the 360° Honeycomb-Mesh Circular Hunting Tree Stand (minus the chair),
 * tightly fitted & centered onto the stalk's exact tilted centerline at height `h`,
 * with mechanical inner trunk-clamp jaws, truss frame, double-bar railing, and optional red holographic preview mode.
 */
export function createTreeStandMesh(
  tree: TallTree,
  options?: {
    height?: number;
    trunkRadiusAtHeight?: number;
    holographic?: boolean;
    holoValid?: boolean;
  }
): THREE.Group {
  const group = new THREE.Group();
  group.position.set(tree.x, tree.y, tree.z);

  const isHolo = Boolean(options?.holographic);
  const holoValid = options?.holoValid ?? true;
  const h = options?.height ?? tree.standHeight;
  const metrics = getTreeStandMetrics(tree, h, options?.trunkRadiusAtHeight);
  const { offsetX, offsetZ, clampR, innerR, outerR } = metrics;

  // Sub-group positioned directly at the stalk's exact tilted (offsetX, h, offsetZ) centerline
  const deckGroup = new THREE.Group();
  deckGroup.position.set(offsetX, h, offsetZ);
  group.add(deckGroup);

  const grateTex = getHoneycombGrateTexture();

  const deckMat = isHolo
    ? new THREE.MeshBasicMaterial({
        map: grateTex,
        color: holoValid ? 0x22ff99 : 0xff2b45,
        transparent: true,
        opacity: 0.6,
        alphaTest: 0.22,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    : new THREE.MeshStandardMaterial({
        map: grateTex,
        color: 0xdbe3ee,
        metalness: 0.34,
        roughness: 0.44,
        alphaTest: 0.3,
        side: THREE.DoubleSide,
      });

  const darkAlloyMat = isHolo
    ? new THREE.MeshBasicMaterial({
        color: holoValid ? 0x10b981 : 0xff2440,
        transparent: true,
        opacity: 0.45,
        depthWrite: false,
      })
    : new THREE.MeshStandardMaterial({
        color: 0x353f4d,
        metalness: 0.38,
        roughness: 0.46,
        flatShading: true,
      });

  const steelMat = isHolo
    ? new THREE.MeshBasicMaterial({
        color: holoValid ? 0x6ee7b7 : 0xff5268,
        transparent: true,
        opacity: 0.56,
        depthWrite: false,
      })
    : new THREE.MeshStandardMaterial({
        color: 0x738192,
        metalness: 0.44,
        roughness: 0.36,
        flatShading: true,
      });

  const accentLedMat = new THREE.MeshBasicMaterial({
    color: isHolo ? 0xff7085 : 0x4eeeff,
    transparent: isHolo,
    opacity: isHolo ? 0.78 : 1.0,
  });

  // 1. Perforated Honeycomb Mesh Annular Ring Floor Deck (snug 360° walkable collar)
  const ringDeckGeo = new THREE.RingGeometry(innerR, outerR, 28, 2);
  ringDeckGeo.rotateX(-Math.PI / 2);
  const deck = new THREE.Mesh(ringDeckGeo, deckMat);
  deck.castShadow = !isHolo;
  deck.receiveShadow = !isHolo;
  deckGroup.add(deck);

  // Concentric structural collar & outer perimeter steel rim rings
  for (const [rPos, tubeR, mat] of [
    [innerR + 0.02, 0.042, darkAlloyMat],
    [innerR + 0.2, 0.022, steelMat],
    [(outerR + innerR) * 0.5 + 0.06, 0.02, steelMat],
    [outerR - 0.025, 0.042, steelMat],
  ] as const) {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(rPos, tubeR, 6, 28),
      mat
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = -0.012;
    deckGroup.add(ring);
  }

  // Underside truss ring & 10 radial support girders
  const lowerTrussRing = new THREE.Mesh(
    new THREE.TorusGeometry(outerR - 0.07, 0.028, 6, 24),
    darkAlloyMat
  );
  lowerTrussRing.rotation.x = Math.PI / 2;
  lowerTrussRing.position.y = -0.18;
  deckGroup.add(lowerTrussRing);

  const clampCount = 10;
  for (let i = 0; i < clampCount; i++) {
    const ang = (i / clampCount) * Math.PI * 2;
    const cosA = Math.cos(ang);
    const sinA = Math.sin(ang);

    // Radial deck girder truss underneath floor
    const radialLen = outerR - innerR;
    const girder = new THREE.Mesh(
      new THREE.BoxGeometry(radialLen, 0.12, 0.042),
      darkAlloyMat
    );
    girder.position.set(
      cosA * (innerR + radialLen * 0.5),
      -0.085,
      sinA * (innerR + radialLen * 0.5)
    );
    girder.rotation.y = -ang;
    deckGroup.add(girder);

    // Articulated mechanical clamp jaw gripping snugly into mushroom stalk / tree trunk
    const jaw = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.22, 0.11),
      steelMat
    );
    jaw.position.set(
      cosA * (clampR * 0.94),
      -0.04,
      sinA * (clampR * 0.94)
    );
    jaw.rotation.y = -ang;
    deckGroup.add(jaw);

    // Subtle cyan (or red in hologram) inner collar lock LEDs between clamps
    if (i % 2 === 0) {
      const led = new THREE.Mesh(
        new THREE.BoxGeometry(0.032, 0.022, 0.13),
        accentLedMat
      );
      const midAng = ang + Math.PI / clampCount;
      led.position.set(
        Math.cos(midAng) * (innerR + 0.035),
        0.015,
        Math.sin(midAng) * (innerR + 0.035)
      );
      led.rotation.y = -midAng;
      deckGroup.add(led);
    }

    // Perimeter tubular railing stanchions (10 upright posts around outer ring)
    const stanchion = new THREE.Mesh(
      new THREE.CylinderGeometry(0.026, 0.03, 0.96, 6),
      darkAlloyMat
    );
    stanchion.position.set(
      cosA * (outerR - 0.035),
      0.48,
      sinA * (outerR - 0.035)
    );
    deckGroup.add(stanchion);
  }

  // Twin curved perimeter tubular safety rails (mid rail + top carbon/steel rail)
  for (const ry of [0.52, 0.96]) {
    const rail = new THREE.Mesh(
      new THREE.TorusGeometry(outerR - 0.035, 0.026, 6, 28),
      ry > 0.7 ? darkAlloyMat : steelMat
    );
    rail.rotation.x = Math.PI / 2;
    rail.position.y = ry;
    deckGroup.add(rail);
  }

  // Compact rail-mounted left gear tray & right optical beacon sensor
  const tray = new THREE.Mesh(
    new THREE.BoxGeometry(0.36, 0.032, 0.13),
    darkAlloyMat
  );
  tray.position.set(-(outerR - 0.06), 0.88, 0);
  tray.rotation.y = Math.PI * 0.5;
  deckGroup.add(tray);

  const sensorBox = new THREE.Mesh(
    new THREE.BoxGeometry(0.13, 0.085, 0.14),
    steelMat
  );
  sensorBox.position.set(outerR - 0.04, 1.0, 0);
  deckGroup.add(sensorBox);

  const beacon = new THREE.Mesh(
    new THREE.BoxGeometry(0.055, 0.045, 0.055),
    accentLedMat
  );
  beacon.position.set(outerR + 0.02, 1.0, 0);
  deckGroup.add(beacon);

  // Access ladder angling cleanly from base stalk flank up to the tilted stand inner deck
  if (!isHolo) {
    const baseR = getTreeStalkRadius(tree, 0.25);
    const botVec = new THREE.Vector3(0, 0, baseR + 0.12);
    const topVec = new THREE.Vector3(offsetX, h - 0.04, offsetZ + innerR + 0.14);
    const ladderDir = new THREE.Vector3().subVectors(topVec, botVec);
    const ladderLen = ladderDir.length();
    const ladderGroup = new THREE.Group();
    ladderGroup.position.copy(botVec);
    ladderGroup.quaternion.setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      ladderDir.clone().normalize()
    );
    group.add(ladderGroup);

    for (const side of [-0.19, 0.19]) {
      const lRail = new THREE.Mesh(
        new THREE.CylinderGeometry(0.02, 0.02, ladderLen, 6),
        darkAlloyMat
      );
      lRail.position.set(side, ladderLen * 0.5, 0);
      ladderGroup.add(lRail);
    }
    const rungCount = Math.max(5, Math.floor(ladderLen / 0.52));
    const rungGeo = new THREE.CylinderGeometry(0.016, 0.016, 0.38, 6);
    rungGeo.rotateZ(Math.PI / 2);
    for (let r = 1; r <= rungCount; r++) {
      const rung = new THREE.Mesh(rungGeo, steelMat);
      rung.position.set(0, r * (ladderLen / (rungCount + 0.4)), 0);
      ladderGroup.add(rung);
    }
  }

  return group;
}

function mergeSimpleGeos(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  let totalVerts = 0;
  let totalIdx = 0;
  const hasUv = geos.every((g) => Boolean(g.attributes.uv));
  for (const g of geos) {
    totalVerts += g.attributes.position.count;
    totalIdx += g.index ? g.index.count : g.attributes.position.count;
  }

  const pos = new Float32Array(totalVerts * 3);
  const norm = new Float32Array(totalVerts * 3);
  const uv = hasUv ? new Float32Array(totalVerts * 2) : null;
  const idx = new Uint32Array(totalIdx);

  let vOffset = 0;
  let iOffset = 0;
  for (const g of geos) {
    const p = g.attributes.position;
    const n = g.attributes.normal;
    const u = g.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      pos[(vOffset + i) * 3] = p.getX(i);
      pos[(vOffset + i) * 3 + 1] = p.getY(i);
      pos[(vOffset + i) * 3 + 2] = p.getZ(i);
      if (n) {
        norm[(vOffset + i) * 3] = n.getX(i);
        norm[(vOffset + i) * 3 + 1] = n.getY(i);
        norm[(vOffset + i) * 3 + 2] = n.getZ(i);
      }
      if (uv && u) {
        uv[(vOffset + i) * 2] = u.getX(i);
        uv[(vOffset + i) * 2 + 1] = u.getY(i);
      }
    }
    if (g.index) {
      for (let i = 0; i < g.index.count; i++) {
        idx[iOffset + i] = g.index.getX(i) + vOffset;
      }
      iOffset += g.index.count;
    } else {
      for (let i = 0; i < p.count; i++) {
        idx[iOffset + i] = vOffset + i;
      }
      iOffset += p.count;
    }
    vOffset += p.count;
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
  if (uv) {
    merged.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  }
  merged.setIndex(new THREE.BufferAttribute(idx, 1));
  return merged;
}

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export function buildAlienWorld(
  scene: THREE.Scene,
  needZones: NeedZone[]
): AlienWorld {
  const rand = seededRand(42077);

  // 1. Distortion-Free 3D Cosmic Skybox in a dedicated skyScene rendered behind the world (guaranteed never to clip terrain!)
  const skyScene = new THREE.Scene();
  const skyTex = createAlienSpaceSkyTexture();
  const skyGeo = new THREE.SphereGeometry(RENDER_FAR_DISTANCE * 0.9, 48, 32);
  const skyMat = new THREE.MeshBasicMaterial({
    map: skyTex,
    side: THREE.BackSide,
    fog: false,
    depthWrite: false,
    color: 0xffffff,
  });
  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  skyMesh.renderOrder = -20;
  skyScene.add(skyMesh);

  const skyCelestialGroup = new THREE.Group();
  skyScene.add(skyCelestialGroup);

  // Full-sphere 3D Starfield so stars rise in the East and set in the West with planetary rotation
  const starCount = 3200;
  const starPositions = new Float32Array(starCount * 3);
  const starColors = new Float32Array(starCount * 3);
  const scTemp = new THREE.Color();
  for (let i = 0; i < starCount; i++) {
    const theta = rand() * Math.PI * 2;
    const phi = Math.acos(THREE.MathUtils.lerp(-1.0, 1.0, rand()));
    const r = 1120;
    starPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    starPositions[i * 3 + 1] = r * Math.cos(phi);
    starPositions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

    if (i % 9 === 0) scTemp.setHex(0x8ff5ff);
    else if (i % 13 === 0) scTemp.setHex(0xf2baff);
    else scTemp.setHex(0xeef6ff);
    const bright = 0.55 + rand() * 0.45;
    starColors[i * 3] = scTemp.r * bright;
    starColors[i * 3 + 1] = scTemp.g * bright;
    starColors[i * 3 + 2] = scTemp.b * bright;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
  starGeo.setAttribute('color', new THREE.BufferAttribute(starColors, 3));
  const starMat = new THREE.PointsMaterial({
    size: 2.0,
    sizeAttenuation: false,
    vertexColors: true,
    transparent: true,
    opacity: 1.0,
    fog: false,
    depthWrite: false,
  });
  const starPoints = new THREE.Points(starGeo, starMat);
  starPoints.renderOrder = -18;
  skyCelestialGroup.add(starPoints);

  // Thin, Wavy 3D Curtain Aurora Ribbons in the upper polar atmosphere
  const skyAuroraGroup = new THREE.Group();
  skyScene.add(skyAuroraGroup);
  const auroraTex = createAuroraTexture();
  const auroraMat = new THREE.MeshBasicMaterial({
    map: auroraTex,
    transparent: true,
    opacity: 0.8,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false,
    fog: false,
  });

  const buildWavyAuroraRibbon = (
    thetaStart: number,
    thetaLen: number,
    baseR: number,
    baseY: number,
    phase: number,
    ribbonHeight: number
  ): THREE.BufferGeometry => {
    const segs = 72;
    const positions = new Float32Array((segs + 1) * 2 * 3);
    const uvs = new Float32Array((segs + 1) * 2 * 2);
    const indices: number[] = [];

    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const th = thetaStart + thetaLen * t;
      const waveR =
        baseR +
        Math.sin(t * Math.PI * 3.4 + phase) * 95 +
        Math.cos(t * Math.PI * 6.8 + phase * 0.7) * 38;
      const yBot =
        baseY +
        Math.sin(t * Math.PI * 2.6 + phase * 1.3) * 58 +
        Math.cos(t * Math.PI * 5.0 + phase) * 24;
      const h =
        ribbonHeight *
        (0.45 + 0.55 * Math.sin(t * Math.PI)) *
        (0.85 + 0.25 * Math.sin(t * Math.PI * 4.2 + phase));

      const cosT = Math.cos(th);
      const sinT = Math.sin(th);
      const rTop = waveR * 0.945;

      // Top vertex (v=1 -> top of texture)
      positions[i * 6] = rTop * cosT;
      positions[i * 6 + 1] = yBot + h;
      positions[i * 6 + 2] = rTop * sinT;
      uvs[i * 4] = t;
      uvs[i * 4 + 1] = 1;

      // Bottom vertex (v=0 -> bright bottom edge of texture)
      positions[i * 6 + 3] = waveR * cosT;
      positions[i * 6 + 4] = yBot;
      positions[i * 6 + 5] = waveR * sinT;
      uvs[i * 4 + 2] = t;
      uvs[i * 4 + 3] = 0;

      if (i < segs) {
        const a = i * 2;
        const b = a + 1;
        const c = a + 2;
        const d = a + 3;
        indices.push(a, b, c, b, d, c);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    return geo;
  };

  for (const [thetaStart, thetaLen, baseR, baseY, phase, h] of [
    [-2.7, 2.0, 930, 255, 0.3, 115],
    [-0.4, 1.9, 960, 295, 2.1, 98],
    [1.7, 1.85, 910, 240, 4.0, 108],
    [-1.4, 1.6, 890, 345, 5.2, 85],
  ]) {
    const aMesh = new THREE.Mesh(
      buildWavyAuroraRibbon(thetaStart, thetaLen, baseR, baseY, phase, h),
      auroraMat
    );
    aMesh.renderOrder = -16;
    skyAuroraGroup.add(aMesh);
  }

  // Hero 3D Ringed Gas Giant positioned to rise at dusk and arc across the night sky with planetary rotation
  const gasGiantGroup = new THREE.Group();
  gasGiantGroup.position.set(-360, -180, -760);
  const planetMesh = new THREE.Mesh(
    new THREE.SphereGeometry(92, 36, 28),
    new THREE.MeshBasicMaterial({
      map: createGasGiantTexture(),
      fog: false,
      depthWrite: true,
    })
  );
  planetMesh.rotation.z = -0.2;
  planetMesh.renderOrder = -14;
  gasGiantGroup.add(planetMesh);

  const ringMesh = new THREE.Mesh(
    new THREE.RingGeometry(116, 215, 72),
    new THREE.MeshBasicMaterial({
      map: createPlanetaryRingTexture(),
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: false,
      fog: false,
    })
  );
  ringMesh.rotation.set(Math.PI * 0.42, 0.22, -0.24);
  ringMesh.renderOrder = -13;
  gasGiantGroup.add(ringMesh);
  skyCelestialGroup.add(gasGiantGroup);

  // Three 3D Cratered Alien Moons in the rotating celestial frame
  const moonTex = createMoonTexture();
  const moonSpecs: [number, number, number, number, number][] = [
    [-260, -490, -540, 28, 0xdce7f5],
    [-405, -240, -620, 14, 0xb6c8e0],
    [-290, 255, -760, 32, 0xcbe0f2],
  ];
  for (const [mx, my, mz, mr, tint] of moonSpecs) {
    const mMesh = new THREE.Mesh(
      new THREE.SphereGeometry(mr, 22, 16),
      new THREE.MeshBasicMaterial({
        map: moonTex,
        color: tint,
        fog: false,
        depthWrite: true,
      })
    );
    mMesh.position.set(mx, my, mz);
    mMesh.renderOrder = -14;
    skyCelestialGroup.add(mMesh);
  }

  // 10 Additional Cosmic Skybox Props (locked to planetary rotation & 2-hour cycle)
  const makeSpaceSprite = (inner: string, mid: string): THREE.CanvasTexture => {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const gctx = c.getContext('2d')!;
    const g = gctx.createRadialGradient(64, 64, 2, 64, 64, 62);
    g.addColorStop(0, inner);
    g.addColorStop(0.35, mid);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    gctx.fillStyle = g;
    gctx.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  };

  // 1. Distant Orbital Ring Station
  const orbitalStation = new THREE.Group();
  orbitalStation.position.set(340, 420, -680);
  orbitalStation.rotation.set(0.45, 0.3, 0.15);
  const stRing = new THREE.Mesh(
    new THREE.TorusGeometry(22, 1.3, 8, 28),
    new THREE.MeshBasicMaterial({ color: 0x94a3b8, fog: false })
  );
  orbitalStation.add(stRing);
  const stHub = new THREE.Mesh(
    new THREE.CylinderGeometry(3.2, 3.2, 18, 10),
    new THREE.MeshBasicMaterial({ color: 0x64748b, fog: false })
  );
  orbitalStation.add(stHub);
  for (let i = 0; i < 4; i++) {
    const ang = (i * Math.PI) / 2;
    const spoke = new THREE.Mesh(
      new THREE.BoxGeometry(22, 0.8, 0.8),
      new THREE.MeshBasicMaterial({ color: 0x64748b, fog: false })
    );
    spoke.position.set(Math.cos(ang) * 11, 0, Math.sin(ang) * 11);
    spoke.rotation.y = -ang;
    orbitalStation.add(spoke);
    const beacon = new THREE.Mesh(
      new THREE.SphereGeometry(1.1, 6, 6),
      new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0x38bdf8 : 0xfbbf24, fog: false })
    );
    beacon.position.set(Math.cos(ang) * 22, 0, Math.sin(ang) * 22);
    orbitalStation.add(beacon);
  }
  skyCelestialGroup.add(orbitalStation);

  // 2. Slow-Drifting Icy Comet with Glowing Tail
  const cometGroup = new THREE.Group();
  cometGroup.position.set(-480, 460, -520);
  cometGroup.rotation.z = -0.32;
  const cometCore = new THREE.Mesh(
    new THREE.SphereGeometry(4.2, 10, 8),
    new THREE.MeshBasicMaterial({ color: 0xe0f2fe, fog: false })
  );
  cometGroup.add(cometCore);
  const cometHalo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: makeSpaceSprite('rgba(224,242,254,0.95)', 'rgba(56,189,248,0.4)'),
      transparent: true,
      blending: THREE.AdditiveBlending,
      fog: false,
      depthWrite: false,
    })
  );
  cometHalo.scale.set(28, 28, 1);
  cometGroup.add(cometHalo);
  const cometTail = new THREE.Mesh(
    new THREE.ConeGeometry(8.5, 95, 10, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      fog: false,
      depthWrite: false,
    })
  );
  cometTail.rotation.z = Math.PI / 2;
  cometTail.position.x = -48;
  cometGroup.add(cometTail);
  skyCelestialGroup.add(cometGroup);

  // 3. Distant Binary Amber Dwarf Star Pair
  const binaryGroup = new THREE.Group();
  binaryGroup.position.set(-540, 310, 420);
  const starA = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: makeSpaceSprite('rgba(255,245,214,1)', 'rgba(251,146,60,0.45)'),
      transparent: true,
      blending: THREE.AdditiveBlending,
      fog: false,
      depthWrite: false,
    })
  );
  starA.scale.set(48, 48, 1);
  binaryGroup.add(starA);
  const starB = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: makeSpaceSprite('rgba(254,249,195,0.95)', 'rgba(125,211,252,0.4)'),
      transparent: true,
      blending: THREE.AdditiveBlending,
      fog: false,
      depthWrite: false,
    })
  );
  starB.scale.set(24, 24, 1);
  starB.position.set(26, 8, 0);
  binaryGroup.add(starB);
  skyCelestialGroup.add(binaryGroup);

  // 4. Ringed Ice Exoplanet
  const icePlanetGroup = new THREE.Group();
  icePlanetGroup.position.set(520, 260, 460);
  icePlanetGroup.rotation.set(0.28, 0, -0.4);
  const icePlanet = new THREE.Mesh(
    new THREE.SphereGeometry(42, 22, 16),
    new THREE.MeshBasicMaterial({
      map: moonTex,
      color: 0xa5f3fc,
      fog: false,
    })
  );
  icePlanetGroup.add(icePlanet);
  const iceRing = new THREE.Mesh(
    new THREE.RingGeometry(56, 82, 42),
    new THREE.MeshBasicMaterial({
      color: 0xbae6fd,
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
      fog: false,
      depthWrite: false,
    })
  );
  iceRing.rotation.x = Math.PI / 2 - 0.15;
  icePlanetGroup.add(iceRing);
  skyCelestialGroup.add(icePlanetGroup);

  // 5. Violet-Magenta Nebula Cloud
  const nebulaViolet = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: makeSpaceSprite('rgba(192,132,252,0.34)', 'rgba(126,34,206,0.16)'),
      transparent: true,
      blending: THREE.AdditiveBlending,
      fog: false,
      depthWrite: false,
    })
  );
  nebulaViolet.position.set(-220, 560, -760);
  nebulaViolet.scale.set(480, 260, 1);
  skyCelestialGroup.add(nebulaViolet);

  // 6. Teal-Cyan Deep-Space Nebula Cloud
  const nebulaCyan = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: makeSpaceSprite('rgba(45,212,191,0.28)', 'rgba(14,116,144,0.14)'),
      transparent: true,
      blending: THREE.AdditiveBlending,
      fog: false,
      depthWrite: false,
    })
  );
  nebulaCyan.position.set(460, 490, 280);
  nebulaCyan.scale.set(440, 220, 1);
  skyCelestialGroup.add(nebulaCyan);

  // 7. Tumbling Distant Asteroid Belt Arc (14 asteroids)
  const asteroidBeltGroup = new THREE.Group();
  const astGeo = new THREE.DodecahedronGeometry(1, 0);
  const astMat = new THREE.MeshBasicMaterial({ color: 0x64748b, fog: false });
  const beltAsteroids: { mesh: THREE.Mesh; spin: THREE.Vector3 }[] = [];
  for (let i = 0; i < 14; i++) {
    const ang = -0.7 + (i / 13) * 1.4;
    const rad = 760 + (rand() - 0.5) * 90;
    const am = new THREE.Mesh(astGeo, astMat);
    const sc = 3.2 + rand() * 5.8;
    am.scale.set(sc * (0.8 + rand() * 0.5), sc * (0.7 + rand() * 0.5), sc);
    am.position.set(
      Math.cos(ang) * rad,
      360 + (rand() - 0.5) * 75,
      Math.sin(ang) * rad
    );
    asteroidBeltGroup.add(am);
    beltAsteroids.push({
      mesh: am,
      spin: new THREE.Vector3(rand() * 0.4, rand() * 0.5, rand() * 0.3),
    });
  }
  skyCelestialGroup.add(asteroidBeltGroup);

  // 8. Derelict Relay Satellite Probe with Pulsing Beacon
  const relaySat = new THREE.Group();
  relaySat.position.set(-180, 390, 620);
  relaySat.add(
    new THREE.Mesh(
      new THREE.BoxGeometry(5, 5, 5),
      new THREE.MeshBasicMaterial({ color: 0xcbd5e1, fog: false })
    )
  );
  for (const s of [-1, 1]) {
    const panel = new THREE.Mesh(
      new THREE.BoxGeometry(16, 0.6, 5.5),
      new THREE.MeshBasicMaterial({ color: 0x1e40af, fog: false })
    );
    panel.position.x = s * 11;
    relaySat.add(panel);
  }
  const relayBeaconMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24, fog: false });
  const relayBeacon = new THREE.Mesh(new THREE.SphereGeometry(1.4, 6, 6), relayBeaconMat);
  relayBeacon.position.y = 4.5;
  relaySat.add(relayBeacon);
  skyCelestialGroup.add(relaySat);

  // 9. Distant Pulsing Pulsar Star
  const pulsarSprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: makeSpaceSprite('rgba(255,255,255,1)', 'rgba(34,211,238,0.6)'),
      transparent: true,
      blending: THREE.AdditiveBlending,
      fog: false,
      depthWrite: false,
    })
  );
  pulsarSprite.position.set(140, 620, -480);
  pulsarSprite.scale.set(22, 22, 1);
  skyCelestialGroup.add(pulsarSprite);

  // 10. Faint Shimmering Ice-Crystal Orbital Arc
  const arcPts: THREE.Vector3[] = [];
  for (let i = 0; i <= 40; i++) {
    const t = i / 40;
    const ang = -0.9 + t * 1.8;
    arcPts.push(new THREE.Vector3(Math.sin(ang) * 780, 290 + Math.cos(ang) * 180, Math.cos(ang) * -760));
  }
  const iceArcLine = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(arcPts),
    new THREE.LineBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.18,
      blending: THREE.AdditiveBlending,
      fog: false,
      depthWrite: false,
    })
  );
  skyCelestialGroup.add(iceArcLine);

  // Guarantee EVERY skybox prop renders cleanly inside skyScene (opaque props occlude rings/stars properly, never clip terrain)
  skyCelestialGroup.traverse((obj) => {
    const anyObj = obj as THREE.Mesh;
    if (anyObj.isMesh || (obj as THREE.Sprite).isSprite || (obj as THREE.Line).isLine) {
      const mats = Array.isArray(anyObj.material) ? anyObj.material : [anyObj.material];
      let hasTransparent = false;
      for (const m of mats) {
        if (!m) continue;
        m.depthTest = true;
        if (m.transparent) {
          m.depthWrite = false;
          hasTransparent = true;
        } else {
          m.depthWrite = true;
        }
      }
      if (obj.renderOrder === 0) {
        obj.renderOrder = hasTransparent ? -13 : -15;
      }
    }
  });

  // Live Orbiting Sun & Moon representing the 24h Day/Night Cycle
  const skyOrbitGroup = new THREE.Group();
  skyScene.add(skyOrbitGroup);

  const cloudTargetColor = new THREE.Color(0xa5d8ef);
  const cloudTargetEmissive = new THREE.Color(0x1e3554);
  let cloudOpacityCur = 0.62;
  let cloudScaleCur = 1.0;
  let cloudAltOffsetCur = 0;

  // Stylized Rounded Alien Cloud Deck (smooth billowing puffs matching mushroom caps + living wind-flow shader)
  const cloudGroup = new THREE.Group();
  cloudGroup.name = 'Clouds';
  const cloudPuffMat = new THREE.MeshStandardMaterial({
    color: 0xa5d8ef,
    emissive: 0x1e3554,
    emissiveIntensity: 0.55,
    roughness: 0.88,
    metalness: 0.0,
    flatShading: false,
    transparent: true,
    opacity: 0.62,
    depthWrite: false,
    fog: false,
  });
  const cloudPlayerPosUniform = { value: new THREE.Vector2(0, 0) };
  cloudPuffMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = floraUniforms.uTime;
    shader.uniforms.uWindDir = floraUniforms.uWindDir;
    shader.uniforms.uWindStrength = floraUniforms.uWindStrength;
    shader.uniforms.uPlayerPosXZ = cloudPlayerPosUniform;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime;
        uniform vec2 uWindDir;
        uniform float uWindStrength;
        uniform vec2 uPlayerPosXZ;
        varying float vCloudFade;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        // Exact mushroom-cap style flowing wave ripple across each rounded cloud puff (supports InstancedMesh!)
        #ifdef USE_INSTANCING
          vec4 cwPos = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
        #else
          vec4 cwPos = modelMatrix * vec4(transformed, 1.0);
        #endif
        float cWave = sin(cwPos.x * 0.025 + uTime * 0.72) * cos(cwPos.z * 0.025 + uTime * 0.58);
        float cFlutter = sin(transformed.x * 2.4 + transformed.z * 1.9 + uTime * 1.35);
        transformed.y += cWave * 0.065 + cFlutter * 0.025;
        transformed.xz += uWindDir * (0.015 + uWindStrength * 0.015) * cFlutter;
        // Smooth radial LOD fade so distant clouds dissolve gracefully instead of popping at the ±800 wrap edge
        float cloudDist = length(cwPos.xz - uPlayerPosXZ);
        vCloudFade = 1.0 - smoothstep(380.0, 760.0, cloudDist);`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying float vCloudFade;`
      )
      .replace(
        '#include <opaque_fragment>',
        `diffuseColor.a *= vCloudFade;
        #include <opaque_fragment>`
      );
  };
  const clouds: {
    group: THREE.Group;
    x: number;
    y: number;
    z: number;
    speedMul: number;
    breathPhase: number;
  }[] = [];
  const cloudRand = (seed: number) => {
    const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
    return s - Math.floor(s);
  };
  const puffGeo = new THREE.SphereGeometry(1, 10, 8);
  const cloudCount = 28;
  const maxCloudLobes = cloudCount * 5;
  const cloudInst = new THREE.InstancedMesh(puffGeo, cloudPuffMat, maxCloudLobes);
  cloudInst.renderOrder = -12;
  cloudInst.frustumCulled = false;
  cloudGroup.add(cloudInst);
  const cloudLobeLocalMats: THREE.Matrix4[][] = [];
  const _cloudTmpMat = new THREE.Matrix4();
  const _cloudGrpMat = new THREE.Matrix4();
  const _cloudPos = new THREE.Vector3();
  const _cloudQuat = new THREE.Quaternion();
  const _cloudScale = new THREE.Vector3();
  for (let ci = 0; ci < cloudCount; ci++) {
    const lobes = 3 + (ci % 3);
    const scaleBase = 24 + cloudRand(ci * 1.7) * 32;
    const localMats: THREE.Matrix4[] = [];
    for (let li = 0; li < lobes; li++) {
      const sx = scaleBase * (0.75 + cloudRand(ci * 3.1 + li) * 0.65);
      const sy = scaleBase * (0.28 + cloudRand(ci * 5.3 + li) * 0.22);
      const sz = scaleBase * (0.65 + cloudRand(ci * 7.7 + li) * 0.55);
      const lm = new THREE.Matrix4().compose(
        new THREE.Vector3(
          (li - (lobes - 1) * 0.5) * scaleBase * 0.68,
          (cloudRand(ci * 9.1 + li) - 0.5) * scaleBase * 0.16,
          (cloudRand(ci * 11.3 + li) - 0.5) * scaleBase * 0.42
        ),
        new THREE.Quaternion().setFromEuler(
          new THREE.Euler(
            cloudRand(ci + li) * 0.2,
            cloudRand(ci * 2 + li) * Math.PI,
            cloudRand(ci * 3 + li) * 0.2
          )
        ),
        new THREE.Vector3(sx, sy, sz)
      );
      localMats.push(lm);
    }
    cloudLobeLocalMats.push(localMats);
    const cx = (cloudRand(ci * 13.7) - 0.5) * 1600;
    const cy = 225 + cloudRand(ci * 17.3) * 95;
    const cz = (cloudRand(ci * 19.9) - 0.5) * 1600;
    clouds.push({
      group: cloudGroup,
      x: cx,
      y: cy,
      z: cz,
      speedMul: 0.75 + cloudRand(ci * 23.1) * 0.5,
      breathPhase: cloudRand(ci * 31.7) * Math.PI * 2,
    });
  }
  scene.add(cloudGroup);

  const makeGlowSprite = (innerColor: string, midColor: string): THREE.CanvasTexture => {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const gctx = c.getContext('2d')!;
    const g = gctx.createRadialGradient(64, 64, 4, 64, 64, 62);
    g.addColorStop(0.0, innerColor);
    g.addColorStop(0.35, midColor);
    g.addColorStop(1.0, 'rgba(0,0,0,0)');
    gctx.fillStyle = g;
    gctx.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  };

  // Live Alien Sun (dim star + warm solar corona halo)
  const skySunGroup = new THREE.Group();
  const sunCoreMat = new THREE.MeshBasicMaterial({
    color: 0xffdfad,
    fog: false,
    depthWrite: true,
  });
  const sunCoreMesh = new THREE.Mesh(
    new THREE.SphereGeometry(30, 24, 18),
    sunCoreMat
  );
  sunCoreMesh.renderOrder = -12;
  skySunGroup.add(sunCoreMesh);

  const sunCoronaMat = new THREE.SpriteMaterial({
    map: makeGlowSprite('rgba(255,220,160,0.9)', 'rgba(255,145,80,0.35)'),
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  });
  const sunCorona = new THREE.Sprite(sunCoronaMat);
  sunCorona.scale.set(175, 175, 1);
  sunCorona.renderOrder = -11;
  skySunGroup.add(sunCorona);
  skyOrbitGroup.add(skySunGroup);

  // Live Primary Orbital Moon (opposite the Sun, rises at dusk & peaks at midnight)
  const skyMoonGroup = new THREE.Group();
  const liveMoonMat = new THREE.MeshBasicMaterial({
    map: moonTex,
    color: 0xd6f4ff,
    fog: false,
    depthWrite: true,
  });
  const liveMoonMesh = new THREE.Mesh(
    new THREE.SphereGeometry(26, 24, 18),
    liveMoonMat
  );
  liveMoonMesh.renderOrder = -12;
  skyMoonGroup.add(liveMoonMesh);

  const moonHaloMat = new THREE.SpriteMaterial({
    map: makeGlowSprite('rgba(165,240,255,0.65)', 'rgba(90,190,255,0.22)'),
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  });
  const moonHalo = new THREE.Sprite(moonHaloMat);
  moonHalo.scale.set(125, 125, 1);
  moonHalo.renderOrder = -11;
  skyMoonGroup.add(moonHalo);
  skyOrbitGroup.add(skyMoonGroup);

  // Shooting stars / orbital meteors
  const shootingStars: ShootingStar[] = [];
  for (let i = 0; i < 8; i++) {
    const geom = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(18, 6, 0),
    ]);
    const mat = new THREE.LineBasicMaterial({
      color: i % 2 === 0 ? 0x9bf6ff : 0xf4b6ff,
      transparent: true,
      opacity: 0,
      fog: false,
    });
    const line = new THREE.Line(geom, mat);
    line.visible = false;
    skyScene.add(line);
    shootingStars.push({
      line,
      vel: new THREE.Vector3(),
      life: 0,
      maxLife: 1.5,
    });
  }

  // 2. Day-Night Lighting Rig (Tuned so night is rich & bioluminescent, never pitch black)
  const ambientLight = new THREE.AmbientLight(0x2c4469, 0.55);
  scene.add(ambientLight);

  const hemiLight = new THREE.HemisphereLight(0x7cb8ff, 0x1e4d54, 0.9);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(0xfff0d6, 1.5);
  sunLight.castShadow = true;
  const isCompactClient =
    typeof window !== 'undefined' &&
    (window.innerWidth < 900 || window.innerHeight <= 540);
  const shadowSize = isCompactClient ? 1024 : 2048;
  sunLight.shadow.mapSize.set(shadowSize, shadowSize);
  sunLight.shadow.camera.near = 10;
  sunLight.shadow.camera.far = 360;
  const shadowSpan = 95;
  sunLight.shadow.camera.left = -shadowSpan;
  sunLight.shadow.camera.right = shadowSpan;
  sunLight.shadow.camera.top = shadowSpan;
  sunLight.shadow.camera.bottom = -shadowSpan;
  sunLight.shadow.bias = -0.0005;
  sunLight.shadow.normalBias = 0.04;
  scene.add(sunLight);
  scene.add(sunLight.target);

  const moonLight = new THREE.DirectionalLight(0x74c7ff, 0.55);
  scene.add(moonLight);
  scene.add(moonLight.target);

  // 3. Terrain Mesh using exact TERRAIN_HEIGHT_GRID + DRG faceted shading
  const terrainGeo = new THREE.PlaneGeometry(
    WORLD_SIZE,
    WORLD_SIZE,
    TERRAIN_SEGMENTS,
    TERRAIN_SEGMENTS
  );
  terrainGeo.rotateX(-Math.PI / 2);

  const posAttr = terrainGeo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(posAttr.count * 3);
  const cShore = new THREE.Color(0x769aa0);
  const cLowMoss = new THREE.Color(0x8892a4);
  const cMidTeal = new THREE.Color(0x8e95ae);
  const cHighViolet = new THREE.Color(0x9b8eb8);
  const cTemp = new THREE.Color();
  const nTemp = new THREE.Vector3();

  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    const y = TERRAIN_HEIGHT_GRID[i];
    posAttr.setY(i, y);

    getTerrainNormal(x, z, nTemp);
    const slope = 1 - nTemp.y;

    if (y < WATER_LEVEL - 0.15) {
      // Deeply submerged riverbed: dark wet blue-slate silt (no bright dry-land boost)
      const subT = Math.min(1, (WATER_LEVEL - 0.15 - y) / 3.8);
      cTemp.setHex(0x325060).lerp(new THREE.Color(0x132634), subT);
    } else if (y < WATER_LEVEL + 1.0) {
      // Wet riverbank transition into dry alien shore
      const bankT = (y - (WATER_LEVEL - 0.15)) / 1.15;
      cTemp.setHex(0x3c5866).lerp(cShore, bankT);
      cTemp.multiplyScalar(1.0 + 0.15 * bankT);
    } else if (y < 7) {
      cTemp.copy(cLowMoss).lerp(cMidTeal, (y - WATER_LEVEL) / 8.5);
      cTemp.multiplyScalar(1.15);
    } else {
      cTemp.copy(cMidTeal).lerp(cHighViolet, Math.min(1, (y - 7) / 18));
      cTemp.multiplyScalar(1.15);
    }

    // Steep rocky slopes get darker basalt-slate tint
    if (slope > 0.16 && y >= WATER_LEVEL - 0.15) {
      cTemp.lerp(new THREE.Color(0x6d7485), Math.min(0.75, slope * 2.1));
    }

    colors[i * 3] = Math.min(1, cTemp.r);
    colors[i * 3 + 1] = Math.min(1, cTemp.g);
    colors[i * 3 + 2] = Math.min(1, cTemp.b);
  }

  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();

  const groundTex = createAlienGroundTexture();
  const groundEmissiveTex = createAlienGroundEmissiveTexture();
  const terrainMat = new THREE.MeshStandardMaterial({
    map: groundTex,
    emissiveMap: groundEmissiveTex,
    emissive: 0xffffff,
    emissiveIntensity: 0.44,
    vertexColors: true,
    roughness: 0.92,
    metalness: 0.06,
    flatShading: true,
  });
  terrainMat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying float vTerrainWorldY;
        `
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vTerrainWorldY = (modelMatrix * vec4(transformed, 1.0)).y;
        `
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying float vTerrainWorldY;
        `
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        float dryBankMask = smoothstep(${(WATER_LEVEL - 0.25).toFixed(2)}, ${(WATER_LEVEL + 0.85).toFixed(2)}, vTerrainWorldY);
        totalEmissiveRadiance *= dryBankMask;
        diffuseColor.rgb = mix(vec3(0.08, 0.17, 0.24), diffuseColor.rgb, mix(0.24, 1.0, dryBankMask));
        `
      );
  };
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  scene.add(terrainMesh);

  // 4. Animated Bioluminescent Alien Liquid Water Surface
  const waterGeo = new THREE.PlaneGeometry(
    WORLD_SIZE,
    WORLD_SIZE,
    TERRAIN_SEGMENTS,
    TERRAIN_SEGMENTS
  );
  waterGeo.rotateX(-Math.PI / 2);
  const wPos = waterGeo.attributes.position as THREE.BufferAttribute;
  const waterDepths = new Float32Array(wPos.count);
  for (let i = 0; i < wPos.count; i++) {
    waterDepths[i] = WATER_LEVEL - TERRAIN_HEIGHT_GRID[i];
  }
  waterGeo.setAttribute('aDepth', new THREE.BufferAttribute(waterDepths, 1));

  const waterUniforms: WaterShaderUniforms = {
    uTime: { value: 0 },
    uWindDir: { value: new THREE.Vector2(1, 0) },
    uWindStrength: { value: 1 },
    uCameraPos: { value: new THREE.Vector3() },
    uSunDir: { value: new THREE.Vector3(0.4, 0.6, -0.3).normalize() },
    uMoonDir: { value: new THREE.Vector3(-0.4, 0.6, 0.3).normalize() },
    uDaylight: { value: 0.5 },
    uFogColor: { value: new THREE.Color(0x0b1628) },
    uFogDensity: { value: 0.00125 },
  };
  const waterMat = createAlienWaterMaterial(waterUniforms);
  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.position.y = WATER_LEVEL;
  waterMesh.renderOrder = 1;
  scene.add(waterMesh);

  // 4b. Animated Cascading Mountain Waterfalls pouring off steep cliffs into river/lagoon basins
  const makeWaterfallTex = (): THREE.CanvasTexture => {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 128;
    const gctx = c.getContext('2d')!;
    const grad = gctx.createLinearGradient(0, 0, 64, 0);
    grad.addColorStop(0, 'rgba(125,211,252,0.0)');
    grad.addColorStop(0.2, 'rgba(125,211,252,0.55)');
    grad.addColorStop(0.5, 'rgba(224,242,254,0.92)');
    grad.addColorStop(0.8, 'rgba(125,211,252,0.55)');
    grad.addColorStop(1, 'rgba(125,211,252,0.0)');
    gctx.fillStyle = grad;
    gctx.fillRect(0, 0, 64, 128);
    gctx.fillStyle = 'rgba(255,255,255,0.45)';
    for (let i = 0; i < 18; i++) {
      gctx.fillRect(
        6 + Math.random() * 52,
        Math.random() * 128,
        1.5 + Math.random() * 2.5,
        18 + Math.random() * 34
      );
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    return tex;
  };
  const waterfallTex = makeWaterfallTex();
  const waterfallMat = new THREE.MeshBasicMaterial({
    map: waterfallTex,
    transparent: true,
    opacity: 0.78,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  // Soft feathered radial mist texture for lifelike waterfall spray & foam (zero hard polygon edges!)
  const makeSoftMistTex = (): THREE.CanvasTexture => {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const gctx = c.getContext('2d')!;
    const g = gctx.createRadialGradient(64, 64, 4, 64, 64, 62);
    g.addColorStop(0.0, 'rgba(224,242,254,0.68)');
    g.addColorStop(0.32, 'rgba(186,230,253,0.42)');
    g.addColorStop(0.62, 'rgba(125,211,252,0.16)');
    g.addColorStop(1.0, 'rgba(125,211,252,0.0)');
    gctx.fillStyle = g;
    gctx.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  };
  const softMistTex = makeSoftMistTex();
  const softFoamMat = new THREE.MeshBasicMaterial({
    map: softMistTex,
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const mistPuffs: { sprite: THREE.Sprite; baseX: number; baseY: number; baseZ: number; baseScale: number; phase: number }[] = [];
  const floatingIslands: { group: THREE.Group; baseY: number; phase: number }[] = [];
  const islandRockMat = new THREE.MeshStandardMaterial({
    color: 0x3b3d4a,
    roughness: 0.9,
    metalness: 0.08,
    flatShading: true,
  });
  const islandMossMat = new THREE.MeshStandardMaterial({
    color: 0x1c4f59,
    emissive: 0x0e333f,
    emissiveIntensity: 0.28,
    roughness: 0.8,
    flatShading: true,
  });
  const islandCrystalMat = new THREE.MeshStandardMaterial({
    color: 0x7dd3fc,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.55,
    roughness: 0.25,
    flatShading: true,
  });
  const islandCapMat = new THREE.MeshStandardMaterial({
    color: 0x5d4fa8,
    emissive: 0x6366f1,
    emissiveIntensity: 0.35,
    roughness: 0.5,
    side: THREE.DoubleSide,
    flatShading: true,
  });
  const springPoolMat = new THREE.MeshBasicMaterial({
    color: 0x67e8f9,
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
  });

  // High Pandora-style floating rock islands feeding tall cascading waterfalls down to the world below
  const waterfallSpots: { x: number; z: number; yaw: number; width: number; topHeight: number; islandR: number }[] = [
    { x: -248, z: -158, yaw: 0.6, width: 11, topHeight: 42, islandR: 16 },
    { x: -340, z: -265, yaw: 2.1, width: 13, topHeight: 50, islandR: 19 },
    { x: 320, z: 185, yaw: -2.4, width: 12, topHeight: 46, islandR: 17 },
    { x: 455, z: 295, yaw: -0.9, width: 15, topHeight: 54, islandR: 21 },
    { x: 115, z: -310, yaw: -1.4, width: 13, topHeight: 48, islandR: 18 },
    { x: -165, z: 360, yaw: 1.3, width: 14, topHeight: 44, islandR: 18 },
  ];

  for (let wi = 0; wi < waterfallSpots.length; wi++) {
    const wf = waterfallSpots[wi];
    const baseY = Math.max(WATER_LEVEL, getTerrainHeight(wf.x, wf.z));
    const islandY = baseY + wf.topHeight;
    const dropH = wf.topHeight;

    // 1. Tall cascading waterfall pouring straight off the floating island's lip down to baseY
    const sheet = new THREE.Mesh(
      new THREE.PlaneGeometry(wf.width, dropH),
      waterfallMat
    );
    sheet.position.set(wf.x, baseY + dropH * 0.5, wf.z);
    sheet.rotation.y = wf.yaw;
    scene.add(sheet);

    // 2. Soft feathered foam apron conformed tightly to exact terrain slope (never floats off sloped banks!)
    const apronSize = wf.width * 1.9;
    const apronGeo = new THREE.PlaneGeometry(apronSize, apronSize, 8, 8);
    apronGeo.rotateX(-Math.PI / 2);
    const apronPos = apronGeo.attributes.position as THREE.BufferAttribute;
    for (let vi = 0; vi < apronPos.count; vi++) {
      const lx = apronPos.getX(vi);
      const lz = apronPos.getZ(vi);
      const wy = Math.max(WATER_LEVEL + 0.1, getTerrainHeight(wf.x + lx, wf.z + lz) + 0.16);
      apronPos.setY(vi, wy - baseY);
    }
    apronGeo.computeVertexNormals();
    const splashApron = new THREE.Mesh(apronGeo, softFoamMat);
    splashApron.position.set(wf.x, baseY, wf.z);
    scene.add(splashApron);

    // 2b. Layered lifelike billowing mist sprites drifting softly outward & upward
    for (let p = 0; p < 5; p++) {
      const ang = (p / 5) * Math.PI * 2 + wi * 0.7;
      const dist = p === 0 ? 0 : wf.width * (0.28 + (p % 2) * 0.18);
      const spMat = new THREE.SpriteMaterial({
        map: softMistTex,
        transparent: true,
        opacity: p === 0 ? 0.42 : 0.28,
        depthWrite: false,
      });
      const sp = new THREE.Sprite(spMat);
      const bx = wf.x + Math.cos(ang) * dist;
      const bz = wf.z + Math.sin(ang) * dist;
      const by = baseY + 1.4 + (p % 3) * 0.85;
      const sc = wf.width * (p === 0 ? 1.25 : 0.95 + (p % 2) * 0.35);
      sp.position.set(bx, by, bz);
      sp.scale.set(sc, sc * 0.65, 1);
      scene.add(sp);
      mistPuffs.push({ sprite: sp, baseX: bx, baseY: by, baseZ: bz, baseScale: sc, phase: wi * 1.3 + p * 1.25 });
    }

    // 3. Pandora-style Floating Rock Island anchored behind the top edge of the waterfall
    const islGroup = new THREE.Group();
    const backDirX = -Math.sin(wf.yaw);
    const backDirZ = -Math.cos(wf.yaw);
    const r = wf.islandR;
    islGroup.position.set(wf.x + backDirX * (r * 0.65), islandY, wf.z + backDirZ * (r * 0.65));
    islGroup.rotation.y = wf.yaw;

    // Main inverted-cone craggy underside tapering down
    const coneUnder = new THREE.Mesh(
      new THREE.ConeGeometry(r, r * 1.55, 9),
      islandRockMat
    );
    coneUnder.rotation.x = Math.PI;
    coneUnder.position.y = -r * 0.78;
    coneUnder.castShadow = false;
    islGroup.add(coneUnder);

    // Irregular side crag chunks for silhouette breakup
    for (let c = 0; c < 4; c++) {
      const ca = (c / 4) * Math.PI * 2 + wi * 0.8;
      const chunk = new THREE.Mesh(
        new THREE.ConeGeometry(r * 0.42, r * 0.95, 6),
        islandRockMat
      );
      chunk.rotation.x = Math.PI;
      chunk.position.set(Math.cos(ca) * r * 0.56, -r * 0.42, Math.sin(ca) * r * 0.56);
      islGroup.add(chunk);
    }

    // Lush mossy flat top cap
    const topCap = new THREE.Mesh(
      new THREE.CylinderGeometry(r * 0.96, r * 1.04, 2.4, 9),
      islandMossMat
    );
    topCap.position.y = 0.2;
    islGroup.add(topCap);

    // Glowing spring lip feeding the waterfall edge
    const lipPool = new THREE.Mesh(new THREE.CircleGeometry(wf.width * 0.58, 12), springPoolMat);
    lipPool.rotation.x = -Math.PI / 2;
    lipPool.position.set(0, 1.48, r * 0.55);
    islGroup.add(lipPool);

    // Floating island top details: miniature mushroom trees & glowing crystal spires
    for (let m = 0; m < 4; m++) {
      const ma = (m / 4) * Math.PI * 2 + wi * 0.5;
      const md = r * (0.28 + (m % 2) * 0.24);
      const mx = Math.cos(ma) * md;
      const mz = Math.sin(ma) * md - r * 0.15;
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.48, 3.2, 6), islandRockMat);
      stem.position.set(mx, 2.8, mz);
      islGroup.add(stem);
      const cap = new THREE.Mesh(
        new THREE.SphereGeometry(2.1 + (m % 2) * 0.7, 9, 5, 0, Math.PI * 2, 0, Math.PI * 0.56),
        islandCapMat
      );
      cap.position.set(mx, 4.3, mz);
      cap.scale.set(1, 0.48, 1);
      islGroup.add(cap);
    }
    for (let cr = 0; cr < 3; cr++) {
      const ca = cr * 2.1 + wi;
      const spire = new THREE.Mesh(new THREE.ConeGeometry(0.75, 4.2 + cr * 1.1, 5), islandCrystalMat);
      spire.position.set(Math.cos(ca) * r * 0.42, 2.8, Math.sin(ca) * r * 0.35 - 2);
      spire.rotation.z = (cr - 1) * 0.18;
      islGroup.add(spire);
    }

    // Two tiny hovering satellite rock shards flanking the island
    for (const sSide of [-1, 1]) {
      const shard = new THREE.Mesh(new THREE.DodecahedronGeometry(2.2 + (sSide > 0 ? 0.6 : 0), 0), islandRockMat);
      shard.scale.set(1.0, 1.45, 0.9);
      shard.position.set(sSide * (r + 5.5), -3.5 + sSide * 2.5, -4);
      islGroup.add(shard);
    }

    mergeStaticSubtreeByMaterial(islGroup);
    scene.add(islGroup);
    floatingIslands.push({ group: islGroup, baseY: islandY, phase: wi * 1.1 });
  }

  // 4c. Living River System: Downstream Flow Ribbon + North Spring Source + South Underground Sinkhole
  const riverCenterXAt = (z: number) =>
    Math.sin(z * 0.0046) * 185 + Math.cos(z * 0.0022) * 85;

  const makeRiverFlowTex = (): THREE.CanvasTexture => {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 128;
    const gctx = c.getContext('2d')!;
    gctx.clearRect(0, 0, 64, 128);
    for (let i = 0; i < 24; i++) {
      const sx = 6 + Math.random() * 52;
      const sy = Math.random() * 128;
      const sw = 1.5 + Math.random() * 2.5;
      const sh = 14 + Math.random() * 26;
      const grad = gctx.createLinearGradient(0, sy, 0, sy + sh);
      grad.addColorStop(0, 'rgba(125,211,252,0)');
      grad.addColorStop(0.5, 'rgba(224,242,254,0.62)');
      grad.addColorStop(1, 'rgba(125,211,252,0)');
      gctx.fillStyle = grad;
      gctx.fillRect(sx, sy, sw, sh);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1, 28);
    return tex;
  };
  const riverFlowTex = makeRiverFlowTex();
  const riverFlowMat = new THREE.MeshBasicMaterial({
    map: riverFlowTex,
    transparent: true,
    opacity: 0.48,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  // Build continuous curved ribbon following riverCenterXAt(z) from North (-830) to South (+830)
  const flowSegs = 96;
  const flowHalfW = 24;
  const flowPositions = new Float32Array((flowSegs + 1) * 2 * 3);
  const flowUvs = new Float32Array((flowSegs + 1) * 2 * 2);
  const flowIndices: number[] = [];
  for (let i = 0; i <= flowSegs; i++) {
    const t = i / flowSegs;
    const z = -830 + t * 1660;
    const cx = riverCenterXAt(z);
    const vIdx = i * 2;
    flowPositions[vIdx * 3] = cx - flowHalfW;
    flowPositions[vIdx * 3 + 1] = WATER_LEVEL + 0.08;
    flowPositions[vIdx * 3 + 2] = z;
    flowPositions[(vIdx + 1) * 3] = cx + flowHalfW;
    flowPositions[(vIdx + 1) * 3 + 1] = WATER_LEVEL + 0.08;
    flowPositions[(vIdx + 1) * 3 + 2] = z;

    flowUvs[vIdx * 2] = 0;
    flowUvs[vIdx * 2 + 1] = t;
    flowUvs[(vIdx + 1) * 2] = 1;
    flowUvs[(vIdx + 1) * 2 + 1] = t;

    if (i < flowSegs) {
      flowIndices.push(vIdx, vIdx + 1, vIdx + 2);
      flowIndices.push(vIdx + 1, vIdx + 3, vIdx + 2);
    }
  }
  const flowGeo = new THREE.BufferGeometry();
  flowGeo.setAttribute('position', new THREE.BufferAttribute(flowPositions, 3));
  flowGeo.setAttribute('uv', new THREE.BufferAttribute(flowUvs, 2));
  flowGeo.setIndex(flowIndices);
  const riverFlowMesh = new THREE.Mesh(flowGeo, riverFlowMat);
  riverFlowMesh.renderOrder = 2;
  scene.add(riverFlowMesh);

  // North Highland River Source (z = -830): Cliff headwall + surging spring cascade feeding the river
  const srcZ = -830;
  const srcX = riverCenterXAt(srcZ);
  const srcGroup = new THREE.Group();
  srcGroup.position.set(srcX, WATER_LEVEL, srcZ);
  const srcCliff = new THREE.Mesh(
    new THREE.DodecahedronGeometry(30, 1),
    islandRockMat
  );
  srcCliff.scale.set(1.5, 0.95, 0.8);
  srcCliff.position.set(0, 14, -18);
  srcGroup.add(srcCliff);
  const srcCaveDark = new THREE.Mesh(
    new THREE.CircleGeometry(10, 12, 0, Math.PI),
    new THREE.MeshBasicMaterial({ color: 0x05131f })
  );
  srcCaveDark.position.set(0, 4, 2);
  srcGroup.add(srcCaveDark);
  const srcCascade = new THREE.Mesh(
    new THREE.PlaneGeometry(18, 22),
    waterfallMat
  );
  srcCascade.position.set(0, 10, 4);
  srcGroup.add(srcCascade);
  const srcMist = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: softMistTex, transparent: true, opacity: 0.45, depthWrite: false })
  );
  srcMist.position.set(0, 3.2, 8);
  srcMist.scale.set(28, 14, 1);
  srcGroup.add(srcMist);
  mergeStaticSubtreeByMaterial(srcGroup);
  scene.add(srcGroup);

  // South Underground Spring Sinkhole (z = +830): Dark basalt cave arch & swirling vortex swallowing the river
  const sinkZ = 830;
  const sinkX = riverCenterXAt(sinkZ);
  const sinkGroup = new THREE.Group();
  sinkGroup.position.set(sinkX, WATER_LEVEL, sinkZ);
  const sinkArch = new THREE.Mesh(
    new THREE.TorusGeometry(22, 9, 8, 16, Math.PI),
    islandRockMat
  );
  sinkArch.position.set(0, 2, 10);
  sinkGroup.add(sinkArch);
  const sinkCap = new THREE.Mesh(
    new THREE.DodecahedronGeometry(28, 1),
    islandRockMat
  );
  sinkCap.scale.set(1.6, 0.85, 0.85);
  sinkCap.position.set(0, 16, 22);
  sinkGroup.add(sinkCap);
  const sinkAbyss = new THREE.Mesh(
    new THREE.CircleGeometry(17, 14, 0, Math.PI),
    new THREE.MeshBasicMaterial({ color: 0x020810, side: THREE.DoubleSide })
  );
  sinkAbyss.position.set(0, 0.5, 12);
  sinkGroup.add(sinkAbyss);
  const sinkVortex = new THREE.Mesh(
    new THREE.RingGeometry(4, 18, 24),
    new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  sinkVortex.rotation.x = -Math.PI / 2;
  sinkVortex.position.set(0, 0.14, 2);
  sinkGroup.add(sinkVortex);
  const sinkMist = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: softMistTex, transparent: true, opacity: 0.42, depthWrite: false })
  );
  sinkMist.position.set(0, 2.8, 6);
  sinkMist.scale.set(26, 12, 1);
  sinkGroup.add(sinkMist);
  mergeStaticSubtreeByMaterial(sinkGroup, new Set<THREE.Object3D>([sinkVortex]));
  scene.add(sinkGroup);

  // 4d. Waterfall Runoff Streams: each floating island waterfall contacts ground and flows straight into the nearest water body
  for (let wi = 0; wi < waterfallSpots.length; wi++) {
    const wf = waterfallSpots[wi];
    // Find nearest point on main river, NW tributary, or either alpine lagoon
    const riverX = riverCenterXAt(wf.z);
    const targets: { x: number; z: number }[] = [
      { x: riverX, z: wf.z },
      { x: -310, z: -190 }, // West Lagoon
      { x: 390, z: 240 }, // East Lagoon
    ];
    if (wf.x < riverX + 40) {
      targets.push({ x: wf.x, z: -180 + Math.sin(wf.x * 0.0055) * 120 });
    }
    let best = targets[0];
    let bestD = Infinity;
    for (const t of targets) {
      const d = Math.hypot(t.x - wf.x, t.z - wf.z);
      if (d < bestD) {
        bestD = d;
        best = t;
      }
    }
    if (bestD < 4) continue;

    const runSegs = Math.max(10, Math.round(bestD / 9));
    const halfW = wf.width * 0.42;
    const dx = (best.x - wf.x) / bestD;
    const dz = (best.z - wf.z) / bestD;
    const perpX = -dz;
    const perpZ = dx;

    const rPos = new Float32Array((runSegs + 1) * 2 * 3);
    const rUv = new Float32Array((runSegs + 1) * 2 * 2);
    const rIdx: number[] = [];
    for (let s = 0; s <= runSegs; s++) {
      const u = s / runSegs;
      const sx = wf.x + (best.x - wf.x) * u;
      const sz = wf.z + (best.z - wf.z) * u;
      const sy = Math.max(WATER_LEVEL + 0.09, getTerrainHeight(sx, sz) + 0.14);
      const vi = s * 2;
      rPos[vi * 3] = sx - perpX * halfW;
      rPos[vi * 3 + 1] = sy;
      rPos[vi * 3 + 2] = sz - perpZ * halfW;
      rPos[(vi + 1) * 3] = sx + perpX * halfW;
      rPos[(vi + 1) * 3 + 1] = sy;
      rPos[(vi + 1) * 3 + 2] = sz + perpZ * halfW;

      rUv[vi * 2] = 0;
      rUv[vi * 2 + 1] = u * (bestD / 65);
      rUv[(vi + 1) * 2] = 1;
      rUv[(vi + 1) * 2 + 1] = u * (bestD / 65);

      if (s < runSegs) {
        rIdx.push(vi, vi + 1, vi + 2, vi + 1, vi + 3, vi + 2);
      }
    }
    const rGeo = new THREE.BufferGeometry();
    rGeo.setAttribute('position', new THREE.BufferAttribute(rPos, 3));
    rGeo.setAttribute('uv', new THREE.BufferAttribute(rUv, 2));
    rGeo.setIndex(rIdx);
    const runMesh = new THREE.Mesh(rGeo, riverFlowMat);
    runMesh.renderOrder = 2;
    scene.add(runMesh);
  }

  // 5. Natural Subtle Need Zone Props (NO glowing circles; props highlight softly when interacted with via [E]!)
  const needZoneHighlightMats = new Map<string, THREE.MeshStandardMaterial[]>();

  for (const zone of needZones) {
    const zGroup = new THREE.Group();
    zGroup.name = 'NeedZoneProps';
    // Natural food/bedding/shore props are always subtly present so players can spot them organically
    zGroup.visible = true;
    scene.add(zGroup);
    const zoneMats: THREE.MeshStandardMaterial[] = [];
    needZoneHighlightMats.set(zone.id, zoneMats);

    const makeZoneMat = (color: number, emissive: number): THREE.MeshStandardMaterial => {
      const m = new THREE.MeshStandardMaterial({
        color,
        emissive,
        emissiveIntensity: zone.discovered ? 0.92 : 0.08,
        roughness: 0.78,
        flatShading: true,
      });
      zoneMats.push(m);
      return m;
    };

    if (zone.type === 'feed') {
      if (zone.speciesHint === 'sporewalker') {
        // Slightly taller grazing grass clumps for Spore-Walkers (elk/deer)
        const tallGrassMat = makeZoneMat(0x2d6a4f, 0x34d399);
        const bladeGeo = new THREE.ConeGeometry(0.11, 1.55, 4);
        for (let k = 0; k < 14; k++) {
          const ang = (k / 14) * Math.PI * 2 + rand() * 0.45;
          const r = 1.5 + rand() * (zone.radius * 0.55);
          const sx = zone.x + Math.cos(ang) * r;
          const sz = zone.z + Math.sin(ang) * r;
          const sy = getTerrainHeight(sx, sz);
          const m = new THREE.Mesh(bladeGeo, tallGrassMat);
          m.position.set(sx, sy + 0.65, sz);
          m.rotation.set((rand() - 0.5) * 0.28, rand() * Math.PI, (rand() - 0.5) * 0.28);
          zGroup.add(m);
        }
      } else if (zone.speciesHint === 'gloomboar') {
        // Small ground foraging mushrooms for Gloom-Boars (pigs/boars)
        const stemMat = makeZoneMat(0x6b7280, 0xa855f7);
        const capMat = makeZoneMat(0x5b3b6e, 0xc084fc);
        for (let k = 0; k < 9; k++) {
          const ang = (k / 9) * Math.PI * 2 + rand() * 0.5;
          const r = 1.2 + rand() * (zone.radius * 0.5);
          const sx = zone.x + Math.cos(ang) * r;
          const sz = zone.z + Math.sin(ang) * r;
          const sy = getTerrainHeight(sx, sz);
          const sc = 0.7 + rand() * 0.5;
          const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.06 * sc, 0.09 * sc, 0.36 * sc, 6), stemMat);
          stem.position.set(sx, sy + 0.16 * sc, sz);
          zGroup.add(stem);
          const cap = new THREE.Mesh(
            new THREE.SphereGeometry(0.24 * sc, 7, 5, 0, Math.PI * 2, 0, Math.PI * 0.58),
            capMat
          );
          cap.position.set(sx, sy + 0.32 * sc, sz);
          cap.scale.set(1, 0.58, 1);
          zGroup.add(cap);
        }
      } else if (zone.speciesHint === 'voidhare') {
        // Fallen glowing berries & small forage fruit for Void-Hares (rabbits)
        const berryMat = makeZoneMat(0x7c3aed, 0x5eff7a);
        const berryGeo = new THREE.SphereGeometry(0.11, 6, 5);
        for (let k = 0; k < 14; k++) {
          const ang = rand() * Math.PI * 2;
          const r = 0.8 + rand() * (zone.radius * 0.48);
          const sx = zone.x + Math.cos(ang) * r;
          const sz = zone.z + Math.sin(ang) * r;
          const sy = getTerrainHeight(sx, sz);
          const m = new THREE.Mesh(berryGeo, berryMat);
          m.position.set(sx, sy + 0.09, sz);
          zGroup.add(m);
        }
      } else {
        // Subtle scattered bone scraps for predator feeding zones
        const boneMat = makeZoneMat(0x9ca3af, 0xfda4af);
        const boneGeo = new THREE.CylinderGeometry(0.045, 0.055, 0.65, 5);
        for (let k = 0; k < 5; k++) {
          const ang = rand() * Math.PI * 2;
          const r = 1.0 + rand() * (zone.radius * 0.42);
          const sx = zone.x + Math.cos(ang) * r;
          const sz = zone.z + Math.sin(ang) * r;
          const sy = getTerrainHeight(sx, sz);
          const m = new THREE.Mesh(boneGeo, boneMat);
          m.position.set(sx, sy + 0.05, sz);
          m.rotation.set(Math.PI / 2, rand() * Math.PI, 0);
          zGroup.add(m);
        }
      }
    } else if (zone.type === 'sleep') {
      // Subtle rustled, flattened grass bedding rings (outward-pressed blades; glow softly after [E])
      const flatBladeGeo = new THREE.ConeGeometry(0.09, 0.95, 4);
      const bedGrassMat = makeZoneMat(0x2f5e4e, 0xa855f7);
      for (let k = 0; k < 3; k++) {
        const bedAng = (k / 3) * Math.PI * 2 + rand() * 0.4;
        const bx = zone.x + Math.cos(bedAng) * 3.8;
        const bz = zone.z + Math.sin(bedAng) * 3.8;
        for (let b = 0; b < 12; b++) {
          const ba = (b / 12) * Math.PI * 2 + rand() * 0.25;
          const br = 0.65 + rand() * 0.65;
          const sx = bx + Math.cos(ba) * br;
          const sz = bz + Math.sin(ba) * br;
          const sy = getTerrainHeight(sx, sz);
          const blade = new THREE.Mesh(flatBladeGeo, bedGrassMat);
          blade.position.set(sx, sy + 0.14, sz);
          // Press blades nearly flat outward to look rustled & laid upon
          blade.rotation.set(Math.sin(ba) * 1.18, ba, -Math.cos(ba) * 1.18);
          zGroup.add(blade);
        }
      }
    } else {
      // drink: subtle shoreline water reeds / sedges (always near water)
      const reedGeo = new THREE.ConeGeometry(0.08, 1.25, 4);
      const reedMat = makeZoneMat(0x2d6d78, 0x38bdf8);
      for (let k = 0; k < 10; k++) {
        const ang = (k / 10) * Math.PI * 2 + rand() * 0.4;
        const r = 1.6 + rand() * 4.5;
        const sx = zone.x + Math.cos(ang) * r;
        const sz = zone.z + Math.sin(ang) * r;
        const sy = Math.max(WATER_LEVEL - 0.1, getTerrainHeight(sx, sz));
        const m = new THREE.Mesh(reedGeo, reedMat);
        m.position.set(sx, sy + 0.52, sz);
        m.rotation.set((rand() - 0.5) * 0.2, rand() * Math.PI, (rand() - 0.5) * 0.2);
        zGroup.add(m);
      }
    }
    // Collapse all static props inside this need zone down to 1-2 draw calls!
    mergeStaticSubtreeByMaterial(zGroup);
  }

  // 6. Outpost / Camp Rest Spot (Geodesic Dome, Holo-Fence, Map Table, Weapon Rack & Stove)
  const campY = getTerrainHeight(OUTPOST_POS.x, OUTPOST_POS.z);
  const campGroup = new THREE.Group();
  campGroup.position.set(OUTPOST_POS.x, campY, OUTPOST_POS.z);

  const frameDarkMat = new THREE.MeshStandardMaterial({
    color: 0x1b222c,
    metalness: 0.72,
    roughness: 0.35,
  });
  const tentCanvasTex = createTentCanvasTexture(5);
  const tentDoorCanvasTex = createTentCanvasTexture(1.5);
  const canvasMat = new THREE.MeshStandardMaterial({
    map: tentCanvasTex,
    color: 0xd8d0c0,
    emissive: 0x5c4223,
    emissiveMap: tentCanvasTex,
    emissiveIntensity: 0.38,
    roughness: 0.88,
    flatShading: false,
    side: THREE.DoubleSide,
  });
  const oliveCrateMat = new THREE.MeshStandardMaterial({
    color: 0x3b4439,
    roughness: 0.72,
    metalness: 0.25,
    flatShading: true,
  });
  const holoCyanMat = new THREE.MeshBasicMaterial({
    color: 0x4cebff,
    transparent: true,
    opacity: 0.24,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const holoBrightMat = new THREE.MeshBasicMaterial({
    color: 0x7df5ff,
  });
  const warmLampMat = new THREE.MeshBasicMaterial({ color: 0xffd584 });

  // A) Enterable Geodesic Dome Tent + Curved 2.0-Unit Doorway + Form-Fitting Roll-Up Canvas Door
  const tentDoorHalfPhi = 0.23;
  const domeRadius = 3.85;
  const doorH = 2.0; // 2.0 units tall doorway vs player 1.72 standing eye height
  const tentCenterY = -0.05;
  const tentDoorTheta = Math.acos((doorH - tentCenterY) / domeRadius); // exact y = 2.00 top edge
  const tentBottomTheta = Math.PI * 0.52;

  // Upper unbroken dome roof canopy
  const domeRoofGeo = new THREE.SphereGeometry(
    domeRadius,
    16,
    4,
    0,
    Math.PI * 2,
    0,
    tentDoorTheta
  );
  const domeRoofMesh = new THREE.Mesh(domeRoofGeo, canvasMat);
  domeRoofMesh.position.y = tentCenterY;
  domeRoofMesh.castShadow = true;
  domeRoofMesh.receiveShadow = true;
  campGroup.add(domeRoofMesh);

  // Lower dome walls leaving front (+Z) entrance doorway wide open
  const domeWallGeo = new THREE.SphereGeometry(
    domeRadius,
    16,
    3,
    Math.PI * 0.5 + tentDoorHalfPhi,
    Math.PI * 2 - tentDoorHalfPhi * 2,
    tentDoorTheta,
    tentBottomTheta - tentDoorTheta
  );
  const domeWallMesh = new THREE.Mesh(domeWallGeo, canvasMat);
  domeWallMesh.position.y = tentCenterY;
  domeWallMesh.castShadow = true;
  domeWallMesh.receiveShadow = true;
  campGroup.add(domeWallMesh);

  // Matching exterior exo-frame wire struts with doorway cutout
  const exoMat = new THREE.MeshBasicMaterial({ color: 0x182029, wireframe: true });
  const exoRoof = new THREE.Mesh(
    new THREE.SphereGeometry(3.9, 10, 3, 0, Math.PI * 2, 0, tentDoorTheta),
    exoMat
  );
  exoRoof.position.y = tentCenterY;
  campGroup.add(exoRoof);
  const exoWall = new THREE.Mesh(
    new THREE.SphereGeometry(
      3.9,
      10,
      3,
      Math.PI * 0.5 + tentDoorHalfPhi,
      Math.PI * 2 - tentDoorHalfPhi * 2,
      tentDoorTheta,
      tentBottomTheta - tentDoorTheta
    ),
    exoMat
  );
  exoWall.position.y = tentCenterY;
  campGroup.add(exoWall);

  // Dome-hugging curved helper (Three.js SphereGeometry convention: phi = PI/2 faces +Z)
  const spherePoint = (r: number, phi: number, theta: number) =>
    new THREE.Vector3(
      -r * Math.cos(phi) * Math.sin(theta),
      tentCenterY + r * Math.cos(theta),
      r * Math.sin(phi) * Math.sin(theta)
    );

  // Curved side doorway frame jambs & curved top lintel matching the exact dome shell
  const doorFrameR = domeRadius + 0.025;
  const doorHalfW = Math.sin(tentDoorHalfPhi) * domeRadius; // base half-width ~0.88m
  const doorZ = Math.cos(tentDoorHalfPhi) * domeRadius; // base doorway Z ~3.75m
  const doorTopZ = Math.sin(tentDoorTheta) * domeRadius; // top curved doorway Z ~3.26m

  for (const side of [-1, 1]) {
    const jambPhi = Math.PI * 0.5 + side * tentDoorHalfPhi;
    const pts: THREE.Vector3[] = [];
    for (let s = 0; s <= 8; s++) {
      const th = THREE.MathUtils.lerp(tentBottomTheta - 0.02, tentDoorTheta, s / 8);
      pts.push(spherePoint(doorFrameR, jambPhi, th));
    }
    const jambMesh = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 10, 0.046, 6, false),
      frameDarkMat
    );
    campGroup.add(jambMesh);
  }

  const lintelPts: THREE.Vector3[] = [];
  for (let s = 0; s <= 8; s++) {
    const ph = THREE.MathUtils.lerp(
      Math.PI * 0.5 - tentDoorHalfPhi - 0.025,
      Math.PI * 0.5 + tentDoorHalfPhi + 0.025,
      s / 8
    );
    lintelPts.push(spherePoint(doorFrameR + 0.01, ph, tentDoorTheta));
  }
  const lintelArc = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(lintelPts), 10, 0.048, 6, false),
    frameDarkMat
  );
  campGroup.add(lintelArc);

  const frontAwning = new THREE.Mesh(
    new THREE.BoxGeometry(2.1, 0.075, 1.32),
    canvasMat
  );
  frontAwning.position.set(0, doorH + 0.06, doorTopZ + 0.62);
  frontAwning.rotation.x = 0.24;
  frontAwning.castShadow = true;
  campGroup.add(frontAwning);

  // Form-Fitting Curved Woven Roll-Up Canvas Tent Door Curtain (exact SphereGeometry shell matching dome!)
  const flapMat = new THREE.MeshStandardMaterial({
    map: tentDoorCanvasTex,
    color: 0xd8cfbe,
    emissive: 0x4f381e,
    emissiveMap: tentDoorCanvasTex,
    emissiveIntensity: 0.34,
    roughness: 0.88,
    flatShading: false,
    side: THREE.DoubleSide,
  });

  const flapRadius = domeRadius + 0.018;
  const flapHalfPhi = tentDoorHalfPhi + 0.032; // slight overlap seals both side seams completely
  const flapTopTheta = tentDoorTheta - 0.025; // slight overlap seals top lintel seam completely
  const flapBotTheta = tentBottomTheta;

  const curtainGeo = new THREE.SphereGeometry(
    flapRadius,
    12,
    8,
    Math.PI * 0.5 - flapHalfPhi,
    flapHalfPhi * 2,
    flapTopTheta,
    flapBotTheta - flapTopTheta
  );
  // Precompute (phi, theta) for every vertex so rolling up follows the exact curved dome wall!
  const curPos = curtainGeo.attributes.position as THREE.BufferAttribute;
  const curtainVertCoords: { phi: number; theta: number; r: number }[] = [];
  for (let i = 0; i < curPos.count; i++) {
    const vx = curPos.getX(i);
    const vy = curPos.getY(i);
    const vz = curPos.getZ(i);
    const r = Math.hypot(vx, vy, vz);
    const theta = Math.acos(THREE.MathUtils.clamp(vy / Math.max(0.001, r), -1, 1));
    const phi = Math.atan2(vz, -vx);
    const ripple = Math.sin(phi * 28) * 0.009;
    curtainVertCoords.push({ phi, theta, r: r + ripple });
  }
  const curtainMesh = new THREE.Mesh(curtainGeo, flapMat);
  curtainMesh.position.y = tentCenterY;
  curtainMesh.castShadow = true;
  curtainMesh.receiveShadow = true;
  campGroup.add(curtainMesh);

  // Subtle curved center zipper track following the exact dome contour (hides cleanly as curtain rolls up)
  const zipPts: THREE.Vector3[] = [];
  for (let s = 0; s <= 8; s++) {
    const th = THREE.MathUtils.lerp(flapTopTheta + 0.02, flapBotTheta - 0.03, s / 8);
    zipPts.push(spherePoint(flapRadius + 0.015, Math.PI * 0.5, th));
  }
  const zipGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(zipPts), 10, 0.013, 5, false);
  const zipTrack = new THREE.Mesh(zipGeo, frameDarkMat);
  campGroup.add(zipTrack);

  // Cylindrical Rolled-Up Canvas Bundle riding smoothly up the curved dome face when opening
  const canvasRollHolder = new THREE.Group();
  const baseRollWidth = Math.sin(tentDoorHalfPhi + 0.015) * (domeRadius + 0.05) * 2;
  const rollMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.11, baseRollWidth, 12),
    flapMat
  );
  rollMesh.rotation.z = Math.PI * 0.5;
  rollMesh.castShadow = true;
  canvasRollHolder.add(rollMesh);
  campGroup.add(canvasRollHolder);

  // Compact glowing zipper pull mounted on the bottom edge of the roll/curtain
  const zipPull = new THREE.Mesh(
    new THREE.BoxGeometry(0.048, 0.075, 0.032),
    holoBrightMat
  );
  zipPull.position.set(0, 0, 0.095);
  canvasRollHolder.add(zipPull);

  // Twin dark webbing tie-up buckle straps along the curved top doorway lintel
  for (const side of [-1, 1]) {
    const sPos = spherePoint(doorFrameR + 0.03, Math.PI * 0.5 + side * 0.12, tentDoorTheta + 0.01);
    const strap = new THREE.Mesh(
      new THREE.TorusGeometry(0.115, 0.015, 5, 10, Math.PI * 1.3),
      frameDarkMat
    );
    strap.rotation.y = Math.PI * 0.5;
    strap.position.copy(sPos);
    campGroup.add(strap);
  }

  // Cozy Interior Shelter Floor, Cot, Lantern & Nightstand
  const tentFloor = new THREE.Mesh(
    new THREE.CylinderGeometry(3.62, 3.62, 0.05, 16),
    new THREE.MeshStandardMaterial({
      color: 0x222832,
      roughness: 0.9,
      flatShading: true,
    })
  );
  tentFloor.position.y = 0.025;
  tentFloor.receiveShadow = true;
  campGroup.add(tentFloor);

  // Camp tactical folding cot (sci-fi carbon-rail frame, cyan LED strips, quilted mattress & inclined headrest)
  const cotGroup = new THREE.Group();
  cotGroup.position.set(-1.55, 0, -0.85);
  cotGroup.rotation.y = 0.32;

  // Procedural carbon-fiber weave texture for rails & leg struts
  const cfCanvas = document.createElement('canvas');
  cfCanvas.width = 64;
  cfCanvas.height = 64;
  const cfCtx = cfCanvas.getContext('2d')!;
  cfCtx.fillStyle = '#1b1e23';
  cfCtx.fillRect(0, 0, 64, 64);
  for (let y = 0; y < 64; y += 8) {
    for (let x = 0; x < 64; x += 8) {
      cfCtx.fillStyle = ((x + y) / 8) % 2 === 0 ? '#2b3038' : '#16191d';
      cfCtx.fillRect(x, y, 6, 4);
      cfCtx.fillStyle = ((x + y) / 8) % 2 === 0 ? '#14171b' : '#252a32';
      cfCtx.fillRect(x, y + 4, 6, 4);
    }
  }
  const cfTex = new THREE.CanvasTexture(cfCanvas);
  cfTex.wrapS = THREE.RepeatWrapping;
  cfTex.wrapT = THREE.RepeatWrapping;
  cfTex.repeat.set(6, 1);

  // Procedural quilted tactical perforated mattress texture
  const matCanvas = document.createElement('canvas');
  matCanvas.width = 256;
  matCanvas.height = 256;
  const matCtx = matCanvas.getContext('2d')!;
  matCtx.fillStyle = '#25282e';
  matCtx.fillRect(0, 0, 256, 256);
  // Subtle micro-perforation dot grid in center panel
  matCtx.fillStyle = 'rgba(12, 14, 17, 0.55)';
  for (let y = 10; y < 246; y += 6) {
    for (let x = 44; x < 212; x += 6) {
      matCtx.fillRect(x + ((y / 6) % 2) * 3, y, 2, 2);
    }
  }
  // Raised edge bolster shading
  const lBol = matCtx.createLinearGradient(0, 0, 44, 0);
  lBol.addColorStop(0, '#1c1f24');
  lBol.addColorStop(0.5, '#353a42');
  lBol.addColorStop(1, '#181b1f');
  matCtx.fillStyle = lBol;
  matCtx.fillRect(0, 0, 44, 256);
  const rBol = matCtx.createLinearGradient(212, 0, 256, 0);
  rBol.addColorStop(0, '#181b1f');
  rBol.addColorStop(0.5, '#353a42');
  rBol.addColorStop(1, '#1c1f24');
  matCtx.fillStyle = rBol;
  matCtx.fillRect(212, 0, 44, 256);
  // Stitching seams along bolsters
  matCtx.strokeStyle = 'rgba(120, 128, 138, 0.35)';
  matCtx.lineWidth = 2;
  matCtx.beginPath();
  matCtx.moveTo(42, 0);
  matCtx.lineTo(42, 256);
  matCtx.moveTo(214, 0);
  matCtx.lineTo(214, 256);
  matCtx.stroke();
  const mattressTex = new THREE.CanvasTexture(matCanvas);
  mattressTex.anisotropy = 4;

  const carbonMat = new THREE.MeshStandardMaterial({
    map: cfTex,
    roughness: 0.42,
    metalness: 0.38,
  });
  const titaniumMat = new THREE.MeshStandardMaterial({
    color: 0x767d87,
    roughness: 0.34,
    metalness: 0.78,
  });
  const strapMat = new THREE.MeshStandardMaterial({
    color: 0x16181c,
    roughness: 0.88,
    metalness: 0.08,
  });
  const mattressMat = new THREE.MeshStandardMaterial({
    map: mattressTex,
    roughness: 0.82,
    metalness: 0.06,
  });
  const bolsterMat = new THREE.MeshStandardMaterial({
    color: 0x262a30,
    roughness: 0.84,
    metalness: 0.05,
  });
  const cotLedMat = new THREE.MeshBasicMaterial({ color: 0x7be9ff });

  const cotRailY = 0.38;
  const cotHalfW = 0.46;
  const cotLen = 2.04;

  // Main left & right carbon-fiber side rails
  for (const sx of [-cotHalfW, cotHalfW]) {
    const rail = new THREE.Mesh(
      new THREE.BoxGeometry(0.055, 0.055, cotLen),
      carbonMat
    );
    rail.position.set(sx, cotRailY, 0);
    rail.castShadow = true;
    cotGroup.add(rail);

    const outSign = sx < 0 ? -1 : 1;
    // Recessed glowing cyan LED light strips on outer rail faces (front & rear sections)
    for (const lz of [-0.36, 0.4]) {
      const strip = new THREE.Mesh(
        new THREE.BoxGeometry(0.012, 0.016, 0.44),
        cotLedMat
      );
      strip.position.set(sx + outSign * 0.026, cotRailY + 0.002, lz);
      cotGroup.add(strip);
    }

    // Center folding hinge clamp bracket
    const hinge = new THREE.Mesh(
      new THREE.BoxGeometry(0.072, 0.085, 0.14),
      titaniumMat
    );
    hinge.position.set(sx, cotRailY - 0.005, 0.02);
    cotGroup.add(hinge);
    const hingeSeam = new THREE.Mesh(
      new THREE.BoxGeometry(0.078, 0.07, 0.014),
      strapMat
    );
    hingeSeam.position.set(sx, cotRailY - 0.005, 0.02);
    cotGroup.add(hingeSeam);
  }

  // Front (foot) & rear (head) crossbars + brushed titanium corner elbow caps
  for (const ez of [-cotLen * 0.5, cotLen * 0.5]) {
    const cross = new THREE.Mesh(
      new THREE.BoxGeometry(cotHalfW * 2 - 0.06, 0.052, 0.055),
      carbonMat
    );
    cross.position.set(0, cotRailY, ez);
    cotGroup.add(cross);

    for (const sx of [-cotHalfW, cotHalfW]) {
      const corner = new THREE.Mesh(
        new THREE.BoxGeometry(0.085, 0.068, 0.085),
        titaniumMat
      );
      corner.position.set(sx, cotRailY, ez);
      cotGroup.add(corner);
      // Small cyan corner accent LED at foot corners
      if (ez > 0) {
        const cLed = new THREE.Mesh(
          new THREE.BoxGeometry(0.05, 0.012, 0.012),
          cotLedMat
        );
        cLed.position.set(sx, cotRailY, ez + 0.042);
        cotGroup.add(cLed);
      }
    }
  }

  // Helper: angled tube between two 3D points inside cotGroup
  const addCotBar = (
    p1: [number, number, number],
    p2: [number, number, number],
    w: number,
    mat: THREE.Material
  ) => {
    const a = new THREE.Vector3(...p1);
    const b = new THREE.Vector3(...p2);
    const dir = new THREE.Vector3().subVectors(b, a);
    const len = dir.length();
    const bar = new THREE.Mesh(new THREE.BoxGeometry(w, len, w * 0.85), mat);
    bar.position.addVectors(a, b).multiplyScalar(0.5);
    bar.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    bar.castShadow = true;
    cotGroup.add(bar);
  };

  // Three articulated U-shaped folding leg assemblies (head, center, foot)
  const legZPositions = [-0.74, 0.02, 0.78];
  for (const lz of legZPositions) {
    const footSpreadX = cotHalfW + 0.04;
    const kneeOutZ = lz === 0.02 ? 0.0 : lz > 0 ? 0.09 : -0.09;

    for (const side of [-1, 1]) {
      const sx = side * cotHalfW;
      // Brushed titanium upper leg bracket housing
      const bracket = new THREE.Mesh(
        new THREE.BoxGeometry(0.078, 0.13, 0.115),
        titaniumMat
      );
      bracket.position.set(sx + side * 0.008, cotRailY - 0.035, lz);
      cotGroup.add(bracket);

      // Tiny cyan status strip on outer leg bracket face
      const bLed = new THREE.Mesh(
        new THREE.BoxGeometry(0.012, 0.014, 0.052),
        cotLedMat
      );
      bLed.position.set(sx + side * 0.047, cotRailY - 0.075, lz + (lz > 0 ? 0.015 : -0.015));
      cotGroup.add(bLed);

      // Angled carbon-fiber leg strut from bracket down to foot corner
      addCotBar(
        [sx + side * 0.01, cotRailY - 0.08, lz],
        [side * footSpreadX, 0.032, lz + kneeOutZ],
        0.046,
        carbonMat
      );

      // Brushed metal lower foot elbow joint & flat foot pad resting on floor (y = 0)
      const elbow = new THREE.Mesh(
        new THREE.BoxGeometry(0.068, 0.064, 0.078),
        titaniumMat
      );
      elbow.position.set(side * footSpreadX, 0.032, lz + kneeOutZ);
      cotGroup.add(elbow);

      // Angled diagonal brace tying strut back toward rail
      if (lz !== 0.02) {
        addCotBar(
          [sx, cotRailY - 0.02, lz - (lz > 0 ? 0.2 : -0.2)],
          [sx + side * 0.022, cotRailY - 0.18, lz + kneeOutZ * 0.45],
          0.024,
          titaniumMat
        );
      }
    }

    // Dipped lower crossbar connecting left & right feet
    const cz = lz + kneeOutZ;
    addCotBar([-footSpreadX, 0.032, cz], [-0.26, 0.085, cz], 0.036, carbonMat);
    addCotBar([-0.26, 0.085, cz], [0.26, 0.085, cz], 0.036, carbonMat);
    addCotBar([0.26, 0.085, cz], [footSpreadX, 0.032, cz], 0.036, carbonMat);
  }

  // Main flat quilted tactical mattress deck (lower legs & torso, z from -0.44 to +0.96)
  const deckGroup = new THREE.Group();
  const deckBase = new THREE.Mesh(
    new THREE.BoxGeometry(0.84, 0.075, 1.44),
    mattressMat
  );
  deckBase.position.set(0, cotRailY + 0.032, 0.26);
  deckBase.castShadow = true;
  deckBase.receiveShadow = true;
  deckGroup.add(deckBase);

  // Raised padded side bolsters along the mattress edges
  for (const sx of [-0.38, 0.38]) {
    const bolster = new THREE.Mesh(
      new THREE.BoxGeometry(0.1, 0.095, 1.42),
      bolsterMat
    );
    bolster.position.set(sx, cotRailY + 0.044, 0.26);
    deckGroup.add(bolster);
  }

  // 5 horizontal quilted foam baffle ribs across the torso & leg panel
  for (let i = 0; i < 5; i++) {
    const rib = new THREE.Mesh(
      new THREE.BoxGeometry(0.68, 0.024, 0.21),
      bolsterMat
    );
    rib.position.set(0, cotRailY + 0.068, -0.26 + i * 0.25);
    deckGroup.add(rib);
  }
  cotGroup.add(deckGroup);

  // Inclined upper backrest / headrest section (hinged near z = -0.44, tilts upward toward -Z)
  const headGroup = new THREE.Group();
  headGroup.position.set(0, cotRailY + 0.01, -0.44);
  headGroup.rotation.x = 0.24; // Raises the -Z head end cleanly upward

  const headPad = new THREE.Mesh(
    new THREE.BoxGeometry(0.84, 0.072, 0.56),
    mattressMat
  );
  headPad.position.set(0, 0.022, -0.28);
  headPad.castShadow = true;
  headGroup.add(headPad);

  for (const sx of [-0.38, 0.38]) {
    const hBol = new THREE.Mesh(
      new THREE.BoxGeometry(0.1, 0.092, 0.54),
      bolsterMat
    );
    hBol.position.set(sx, 0.032, -0.28);
    headGroup.add(hBol);
    // Support side bar beneath headrest
    const hRail = new THREE.Mesh(
      new THREE.BoxGeometry(0.038, 0.032, 0.56),
      titaniumMat
    );
    hRail.position.set(sx * 1.15, -0.012, -0.28);
    headGroup.add(hRail);
  }

  // Curved top frame lip behind headrest
  const headTopBar = new THREE.Mesh(
    new THREE.BoxGeometry(0.88, 0.034, 0.04),
    titaniumMat
  );
  headTopBar.position.set(0, -0.008, -0.57);
  headGroup.add(headTopBar);

  // Integrated contoured ergonomic pillow cushion
  const pillowMain = new THREE.Mesh(
    new THREE.BoxGeometry(0.66, 0.068, 0.24),
    new THREE.MeshStandardMaterial({ color: 0x2c3037, roughness: 0.86, metalness: 0.04 })
  );
  pillowMain.position.set(0, 0.062, -0.4);
  headGroup.add(pillowMain);
  // Subtle status badge/tag on upper-right pillow corner
  const headTag = new THREE.Mesh(
    new THREE.PlaneGeometry(0.09, 0.045),
    new THREE.MeshBasicMaterial({ color: 0x8ea4b8 })
  );
  headTag.rotation.x = -Math.PI / 2;
  headTag.position.set(0.32, 0.066, -0.44);
  headGroup.add(headTag);

  cotGroup.add(headGroup);

  // Twin rear support struts propping the inclined headrest up from the rear rail
  for (const sx of [-0.41, 0.41]) {
    addCotBar([sx, cotRailY + 0.01, -0.96], [sx, cotRailY + 0.145, -0.95], 0.026, titaniumMat);
  }

  // 4 black nylon buckle straps clamping mattress to side rails (2 foot, 2 head)
  for (const sz of [-0.66, 0.68]) {
    for (const side of [-1, 1]) {
      const strap = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, 0.022, 0.042),
        strapMat
      );
      strap.position.set(side * 0.42, sz < 0 ? cotRailY + 0.112 : cotRailY + 0.088, sz);
      strap.rotation.z = side * -0.18;
      if (sz < 0) strap.rotation.x = 0.24;
      cotGroup.add(strap);

      const buckle = new THREE.Mesh(
        new THREE.BoxGeometry(0.044, 0.028, 0.05),
        titaniumMat
      );
      buckle.position.set(side * 0.37, sz < 0 ? cotRailY + 0.122 : cotRailY + 0.096, sz);
      if (sz < 0) buckle.rotation.x = 0.24;
      cotGroup.add(buckle);
    }
  }

  campGroup.add(cotGroup);

  // Interior tactical folding field desk (matching carbon-rail & cyan LED camp cot design)
  const deskGroup = new THREE.Group();
  deskGroup.position.set(1.42, 0, -1.25);
  deskGroup.rotation.y = -0.45;

  const deskW = 1.12;
  const deskD = 0.68;
  const deskH = 0.64;

  // Procedural segmented tabletop texture (grip pads, panel seams, center bay, cyan accents)
  const dtCanvas = document.createElement('canvas');
  dtCanvas.width = 512;
  dtCanvas.height = 256;
  const dtCtx = dtCanvas.getContext('2d')!;
  dtCtx.fillStyle = '#24282e';
  dtCtx.fillRect(0, 0, 512, 256);

  // Outer perimeter bevel trim
  dtCtx.strokeStyle = '#3c424c';
  dtCtx.lineWidth = 10;
  dtCtx.strokeRect(5, 5, 502, 246);

  // Left & right micro-perforated grip zones
  dtCtx.fillStyle = '#1e2126';
  dtCtx.fillRect(22, 28, 136, 200);
  dtCtx.fillRect(354, 28, 136, 200);
  dtCtx.fillStyle = 'rgba(8, 10, 13, 0.55)';
  for (let y = 34; y < 222; y += 6) {
    for (let x = 28; x < 154; x += 6) {
      dtCtx.fillRect(x + ((y / 6) % 2) * 2, y, 2, 2);
    }
    for (let x = 360; x < 486; x += 6) {
      dtCtx.fillRect(x + ((y / 6) % 2) * 2, y, 2, 2);
    }
  }

  // Smooth recessed center work bay
  dtCtx.fillStyle = '#2c3138';
  dtCtx.fillRect(172, 24, 168, 208);
  dtCtx.strokeStyle = '#121519';
  dtCtx.lineWidth = 4;
  dtCtx.strokeRect(172, 24, 168, 208);
  dtCtx.strokeRect(22, 28, 136, 200);
  dtCtx.strokeRect(354, 28, 136, 200);

  // Subtle glowing cyan seam accents flanking center bay
  dtCtx.fillStyle = '#67e8f9';
  dtCtx.fillRect(169, 98, 3, 60);
  dtCtx.fillRect(340, 98, 3, 60);

  // Corner rivet highlights
  dtCtx.fillStyle = '#6e7682';
  for (const rx of [16, 164, 348, 496]) {
    for (const ry of [16, 240]) {
      dtCtx.beginPath();
      dtCtx.arc(rx, ry, 2.5, 0, Math.PI * 2);
      dtCtx.fill();
    }
  }
  const deskTopTex = new THREE.CanvasTexture(dtCanvas);
  deskTopTex.anisotropy = 4;

  // Embedded corner telemetry screen texture
  const scrCanvas = document.createElement('canvas');
  scrCanvas.width = 160;
  scrCanvas.height = 80;
  const scrCtx = scrCanvas.getContext('2d')!;
  scrCtx.fillStyle = '#071824';
  scrCtx.fillRect(0, 0, 160, 80);
  scrCtx.strokeStyle = '#38bdf8';
  scrCtx.lineWidth = 2;
  scrCtx.strokeRect(2, 2, 156, 76);
  // Telemetry bars & waveform
  scrCtx.fillStyle = '#67e8f9';
  scrCtx.fillRect(12, 14, 52, 6);
  scrCtx.fillStyle = '#38bdf8';
  scrCtx.fillRect(12, 26, 36, 5);
  scrCtx.fillRect(12, 36, 60, 5);
  scrCtx.fillStyle = '#34d399';
  scrCtx.fillRect(12, 52, 42, 8);
  scrCtx.strokeStyle = '#67e8f9';
  scrCtx.lineWidth = 2;
  scrCtx.beginPath();
  for (let i = 0; i <= 12; i++) {
    const px = 86 + i * 5;
    const py = 42 + Math.sin(i * 1.1) * 16;
    if (i === 0) scrCtx.moveTo(px, py);
    else scrCtx.lineTo(px, py);
  }
  scrCtx.stroke();
  const deskScrTex = new THREE.CanvasTexture(scrCanvas);

  // Main carbon-fiber slab tabletop
  const deskSlab = new THREE.Mesh(
    new THREE.BoxGeometry(deskW, 0.048, deskD),
    [
      carbonMat,
      carbonMat,
      new THREE.MeshStandardMaterial({ map: deskTopTex, roughness: 0.62, metalness: 0.34 }),
      carbonMat,
      carbonMat,
      carbonMat,
    ]
  );
  deskSlab.position.y = deskH;
  deskSlab.castShadow = true;
  deskSlab.receiveShadow = true;
  deskGroup.add(deskSlab);

  // Recessed glowing cyan control screen flush in rear-right tabletop corner
  const scrBezel = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.008, 0.125),
    titaniumMat
  );
  scrBezel.position.set(0.37, deskH + 0.025, -0.2);
  deskGroup.add(scrBezel);
  const scrGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(0.215, 0.105),
    new THREE.MeshBasicMaterial({ map: deskScrTex })
  );
  scrGlow.rotation.x = -Math.PI / 2;
  scrGlow.position.set(0.37, deskH + 0.031, -0.2);
  deskGroup.add(scrGlow);

  // Brushed titanium corner elbow caps, front/rear cyan LED rail strips & center folding hinge clamps
  for (const ez of [-deskD * 0.5, deskD * 0.5]) {
    const outZ = ez < 0 ? -1 : 1;
    // Center folding hinge clamp
    const hinge = new THREE.Mesh(
      new THREE.BoxGeometry(0.11, 0.066, 0.056),
      titaniumMat
    );
    hinge.position.set(0, deskH - 0.004, ez + outZ * 0.008);
    deskGroup.add(hinge);
    const hSeam = new THREE.Mesh(
      new THREE.BoxGeometry(0.012, 0.058, 0.062),
      strapMat
    );
    hSeam.position.set(0, deskH - 0.004, ez + outZ * 0.008);
    deskGroup.add(hSeam);

    // Embedded cyan LED light strips flanking the center hinge
    for (const lx of [-0.26, 0.26]) {
      const strip = new THREE.Mesh(
        new THREE.BoxGeometry(0.26, 0.012, 0.012),
        cotLedMat
      );
      strip.position.set(lx, deskH + 0.002, ez + outZ * 0.024);
      deskGroup.add(strip);
    }

    // Corner caps + small cyan corner accent strips
    for (const sx of [-deskW * 0.5, deskW * 0.5]) {
      const cap = new THREE.Mesh(
        new THREE.BoxGeometry(0.085, 0.058, 0.085),
        titaniumMat
      );
      cap.position.set(sx, deskH, ez);
      deskGroup.add(cap);
      if (ez > 0) {
        const cLed = new THREE.Mesh(
          new THREE.BoxGeometry(0.05, 0.01, 0.01),
          cotLedMat
        );
        cLed.position.set(sx, deskH, ez + 0.042);
        deskGroup.add(cLed);
      }
    }
  }

  // Side recessed carry-handle rails on left & right short ends
  for (const sx of [-1, 1]) {
    const hBar = new THREE.Mesh(
      new THREE.BoxGeometry(0.036, 0.028, 0.26),
      strapMat
    );
    hBar.position.set(sx * (deskW * 0.5 + 0.018), deskH, 0);
    deskGroup.add(hBar);
    for (const hz of [-0.14, 0.14]) {
      const hMount = new THREE.Mesh(
        new THREE.BoxGeometry(0.048, 0.036, 0.032),
        titaniumMat
      );
      hMount.position.set(sx * (deskW * 0.5 + 0.012), deskH, hz);
      deskGroup.add(hMount);
    }
  }

  // Helper: bar inside deskGroup
  const addDeskBar = (
    p1: [number, number, number],
    p2: [number, number, number],
    w: number,
    mat: THREE.Material
  ) => {
    const a = new THREE.Vector3(...p1);
    const b = new THREE.Vector3(...p2);
    const dir = new THREE.Vector3().subVectors(b, a);
    const len = dir.length();
    const bar = new THREE.Mesh(new THREE.BoxGeometry(w, len, w * 0.85), mat);
    bar.position.addVectors(a, b).multiplyScalar(0.5);
    bar.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    bar.castShadow = true;
    deskGroup.add(bar);
  };

  // Twin articulated U-shaped folding leg assemblies (left & right ends)
  for (const side of [-1, 1]) {
    const topX = side * (deskW * 0.5 - 0.12);
    const footX = side * (deskW * 0.5 + 0.02);

    for (const fz of [-1, 1]) {
      const zTop = fz * (deskD * 0.5 - 0.02);
      const zFoot = fz * (deskD * 0.5 - 0.04);

      // Titanium upper leg bracket housing + tiny cyan LED indicator
      const br = new THREE.Mesh(
        new THREE.BoxGeometry(0.115, 0.13, 0.068),
        titaniumMat
      );
      br.position.set(topX, deskH - 0.055, zTop);
      deskGroup.add(br);

      const bLed = new THREE.Mesh(
        new THREE.BoxGeometry(0.046, 0.012, 0.012),
        cotLedMat
      );
      bLed.position.set(topX + side * 0.012, deskH - 0.095, zTop + fz * 0.036);
      deskGroup.add(bLed);

      // Angled carbon-fiber leg strut from bracket down to foot elbow
      addDeskBar(
        [topX + side * 0.01, deskH - 0.09, zTop],
        [footX, 0.045, zFoot],
        0.044,
        carbonMat
      );

      // Brushed titanium foot elbow & wide rubberized leveling pad flush at y = 0
      const elbow = new THREE.Mesh(
        new THREE.BoxGeometry(0.068, 0.058, 0.068),
        titaniumMat
      );
      elbow.position.set(footX, 0.042, zFoot);
      deskGroup.add(elbow);
      const footPad = new THREE.Mesh(
        new THREE.BoxGeometry(0.095, 0.022, 0.095),
        strapMat
      );
      footPad.position.set(footX, 0.011, zFoot);
      deskGroup.add(footPad);

      // Diagonal locking brace tying strut back toward underside of tabletop
      addDeskBar(
        [topX - side * 0.16, deskH - 0.03, zTop * 0.92],
        [topX + side * 0.045, deskH - 0.25, zTop * 0.95],
        0.022,
        titaniumMat
      );
    }

    // Dipped lower crossbar connecting front & rear feet
    const cz = deskD * 0.5 - 0.04;
    addDeskBar([footX, 0.045, -cz], [footX, 0.09, -0.14], 0.034, carbonMat);
    addDeskBar([footX, 0.09, -0.14], [footX, 0.09, 0.14], 0.034, carbonMat);
    addDeskBar([footX, 0.09, 0.14], [footX, 0.045, cz], 0.034, carbonMat);
  }

  const lavaLampTimeUniform = { value: 0 };

  campGroup.add(deskGroup);

  // Sci-Fi Desk Lava Lamp (hex carbon/titanium base, cage struts, rotary dimmer, raymarched metaball wax)
  const lampGroup = new THREE.Group();
  lampGroup.position.set(-0.34, deskH + 0.024, -0.14);

  // 1. Hexagonal tapered pedestal base with titanium vertical ribs, rubber feet & cyan LED slots
  const lampBase = new THREE.Mesh(
    new THREE.CylinderGeometry(0.068, 0.118, 0.11, 6),
    carbonMat
  );
  lampBase.position.y = 0.055;
  lampBase.castShadow = true;
  lampGroup.add(lampBase);

  const lampBaseRim = new THREE.Mesh(
    new THREE.CylinderGeometry(0.072, 0.072, 0.012, 6),
    titaniumMat
  );
  lampBaseRim.position.y = 0.11;
  lampGroup.add(lampBaseRim);

  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const rib = new THREE.Mesh(
      new THREE.BoxGeometry(0.016, 0.118, 0.02),
      titaniumMat
    );
    rib.position.set(Math.sin(a) * 0.09, 0.058, Math.cos(a) * 0.09);
    rib.rotation.y = a;
    rib.rotation.x = -0.39;
    lampGroup.add(rib);

    const foot = new THREE.Mesh(
      new THREE.BoxGeometry(0.024, 0.01, 0.028),
      strapMat
    );
    foot.position.set(Math.sin(a) * 0.106, 0.005, Math.cos(a) * 0.106);
    foot.rotation.y = a;
    lampGroup.add(foot);

    // Subtle cyan slot LED on every other face
    if (i % 2 === 0) {
      const sLed = new THREE.Mesh(
        new THREE.BoxGeometry(0.022, 0.005, 0.006),
        cotLedMat
      );
      sLed.position.set(Math.sin(a) * 0.088, 0.088, Math.cos(a) * 0.088);
      sLed.rotation.y = a;
      lampGroup.add(sLed);
    }
  }

  // 2. Waist cyan glow ring & carbon-fiber lower collar with rotary dimmer knob
  const waistGlow = new THREE.Mesh(
    new THREE.TorusGeometry(0.058, 0.006, 8, 22),
    cotLedMat
  );
  waistGlow.rotation.x = Math.PI / 2;
  waistGlow.position.y = 0.122;
  lampGroup.add(waistGlow);

  const lowerCollar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.068, 0.056, 0.048, 18),
    carbonMat
  );
  lowerCollar.position.y = 0.146;
  lampGroup.add(lowerCollar);

  const lowerBezel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.072, 0.07, 0.022, 18),
    titaniumMat
  );
  lowerBezel.position.y = 0.175;
  lampGroup.add(lowerBezel);

  // Rotary dimmer dial facing forward (+Z) with glowing cyan ring
  const dialRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.015, 0.003, 8, 18),
    cotLedMat
  );
  dialRing.position.set(0, 0.146, 0.065);
  lampGroup.add(dialRing);
  const dialKnob = new THREE.Mesh(
    new THREE.CylinderGeometry(0.012, 0.013, 0.016, 12),
    titaniumMat
  );
  dialKnob.rotation.x = Math.PI / 2;
  dialKnob.position.set(0, 0.146, 0.068);
  lampGroup.add(dialKnob);

  // Lower bezel cyan LED slits
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
    const slit = new THREE.Mesh(
      new THREE.BoxGeometry(0.024, 0.005, 0.006),
      cotLedMat
    );
    slit.position.set(Math.sin(a) * 0.072, 0.175, Math.cos(a) * 0.072);
    slit.rotation.y = a;
    lampGroup.add(slit);
  }

  // 3. Upper bezel ring & tapered domed carbon-fiber/titanium top cap
  const upperBezel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.07, 0.072, 0.024, 18),
    titaniumMat
  );
  upperBezel.position.y = 0.422;
  lampGroup.add(upperBezel);

  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
    const slit = new THREE.Mesh(
      new THREE.BoxGeometry(0.024, 0.005, 0.006),
      cotLedMat
    );
    slit.position.set(Math.sin(a) * 0.072, 0.422, Math.cos(a) * 0.072);
    slit.rotation.y = a;
    lampGroup.add(slit);
  }

  const topCap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.044, 0.068, 0.068, 6),
    carbonMat
  );
  topCap.position.y = 0.468;
  lampGroup.add(topCap);

  const topCrown = new THREE.Mesh(
    new THREE.CylinderGeometry(0.038, 0.048, 0.014, 12),
    titaniumMat
  );
  topCrown.position.y = 0.506;
  lampGroup.add(topCrown);

  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const capRib = new THREE.Mesh(
      new THREE.BoxGeometry(0.012, 0.072, 0.012),
      titaniumMat
    );
    capRib.position.set(Math.sin(a) * 0.056, 0.468, Math.cos(a) * 0.056);
    capRib.rotation.y = a;
    capRib.rotation.x = 0.34;
    lampGroup.add(capRib);
  }

  // 4. Four vertical titanium protective cage struts framing the glass cylinder
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
    const sx = Math.sin(a) * 0.072;
    const sz = Math.cos(a) * 0.072;
    const strut = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0055, 0.0055, 0.256, 8),
      titaniumMat
    );
    strut.position.set(sx, 0.298, sz);
    lampGroup.add(strut);

    for (const cy of [0.186, 0.41]) {
      const clamp = new THREE.Mesh(
        new THREE.BoxGeometry(0.016, 0.018, 0.016),
        titaniumMat
      );
      clamp.position.set(sx, cy, sz);
      clamp.rotation.y = a;
      lampGroup.add(clamp);
    }
  }

  // 5. Functional raymarched metaball lava wax chamber (smooth organic rising/falling blobs)
  const waxShaderMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: lavaLampTimeUniform,
    },
    vertexShader: `
      varying vec3 vLocalPos;
      varying vec3 vCamLocal;
      void main() {
        vLocalPos = position;
        // Compute camera position in mesh local space here (modelMatrix is built-in in vertex shader!)
        vec3 originW = modelMatrix[3].xyz;
        vec3 axisX = normalize(modelMatrix[0].xyz);
        vec3 axisY = normalize(modelMatrix[1].xyz);
        vec3 axisZ = normalize(modelMatrix[2].xyz);
        vec3 dCam = cameraPosition - originW;
        vCamLocal = vec3(dot(dCam, axisX), dot(dCam, axisY), dot(dCam, axisZ));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      varying vec3 vLocalPos;
      varying vec3 vCamLocal;

      float smin(float a, float b, float k) {
        float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
        return mix(b, a, h) - k * h * (1.0 - h);
      }

      float mapLava(vec3 p) {
        float t = uTime * 0.72;
        // Heated bottom wax reservoir & cooling top reservoir
        float basePool = length((p - vec3(0.0, -1.14 + sin(t * 0.9) * 0.1, 0.0)) * vec3(1.12, 0.72, 1.12)) - 0.7;
        float topPool = length((p - vec3(0.0, 1.2 + cos(t * 0.7) * 0.08, 0.0)) * vec3(1.1, 0.8, 1.1)) - 0.56;

        // 5 independent convection wax blobs rising, stretching, pinching, and falling
        float b1y = sin(t * 0.75) * 0.9;
        vec3 b1p = p - vec3(sin(t * 0.52) * 0.24, b1y, cos(t * 0.43) * 0.18);
        b1p.y *= 0.72;
        float b1 = length(b1p) - 0.3;

        float b2y = sin(t * 0.56 + 2.1) * 0.94;
        vec3 b2p = p - vec3(cos(t * 0.41 + 1.2) * 0.26, b2y, sin(t * 0.37) * 0.2);
        b2p.y *= 0.8;
        float b2 = length(b2p) - 0.26;

        float b3y = sin(t * 0.68 + 4.0) * 0.86;
        vec3 b3p = p - vec3(sin(t * 0.6 + 2.6) * 0.22, b3y, cos(t * 0.5 + 1.8) * 0.22);
        float b3 = length(b3p) - 0.22;

        float b4y = sin(t * 0.5 + 5.2) * 0.96;
        vec3 b4p = p - vec3(cos(t * 0.33 + 3.1) * 0.18, b4y, sin(t * 0.46 + 0.9) * 0.24);
        b4p.y *= 0.68;
        float b4 = length(b4p) - 0.24;

        float b5y = sin(t * 0.86 + 1.0) * 0.78;
        vec3 b5p = p - vec3(sin(t * 0.75 + 0.4) * 0.3, b5y, sin(t * 0.55 + 2.1) * 0.15);
        float b5 = length(b5p) - 0.16;

        float d = smin(basePool, topPool, 0.22);
        d = smin(d, b1, 0.36);
        d = smin(d, b2, 0.34);
        d = smin(d, b3, 0.3);
        d = smin(d, b4, 0.32);
        d = smin(d, b5, 0.28);
        return d;
      }

      vec3 calcNormal(vec3 p) {
        vec2 e = vec2(0.016, 0.0);
        return normalize(vec3(
          mapLava(p + e.xyy) - mapLava(p - e.xyy),
          mapLava(p + e.yxy) - mapLava(p - e.yxy),
          mapLava(p + e.yyx) - mapLava(p - e.yyx)
        ));
      }

      void main() {
        vec3 ro = vec3(vCamLocal.x / 0.06, vCamLocal.y / 0.118, vCamLocal.z / 0.06);
        vec3 hitOnShell = vec3(vLocalPos.x / 0.06, vLocalPos.y / 0.118, vLocalPos.z / 0.06);
        vec3 rd = normalize(hitOnShell - ro);

        // Raymarch inside cylinder for smooth organic metaball wax
        float tHit = 0.0;
        vec3 p = hitOnShell;
        bool hit = false;
        for (int i = 0; i < 32; i++) {
          float d = mapLava(p);
          if (d < 0.012) {
            hit = true;
            break;
          }
          tHit += d * 0.8;
          p = hitOnShell + rd * tHit;
          if (tHit > 2.4 || length(p.xz) > 1.08 || abs(p.y) > 1.08) break;
        }

        // Outer glass shell rim highlight
        vec3 shellN = normalize(vec3(vLocalPos.x, 0.0, vLocalPos.z));
        float shellFresnel = pow(1.0 - max(0.0, abs(dot(shellN, -rd))), 2.4);

        if (hit) {
          vec3 n = calcNormal(p);
          float fres = pow(1.0 - max(0.0, dot(n, -rd)), 1.6);
          float heat = clamp(1.0 - (p.y * 0.5 + 0.5), 0.0, 1.0);
          vec3 cyan = vec3(0.2, 0.94, 1.0);
          vec3 violet = vec3(0.74, 0.36, 1.0);
          vec3 col = mix(violet, cyan, clamp(heat * 0.55 + (1.0 - fres) * 0.65, 0.0, 1.0));
          col += cyan * pow(heat, 2.2) * 0.58;
          float spec = pow(max(0.0, dot(reflect(rd, n), normalize(vec3(0.3, 0.8, 0.4)))), 14.0);
          col += vec3(0.92, 0.98, 1.0) * spec * 0.48;
          gl_FragColor = vec4(col, 0.96);
        } else {
          // Luminous deep-indigo fluid with gentle vertical swirl & bottom heater glow
          float ny = vLocalPos.y / 0.118;
          float heatBg = clamp(1.0 - (ny * 0.5 + 0.5), 0.0, 1.0);
          float shimmer = 0.5 + 0.5 * sin(ny * 7.0 - uTime * 1.4 + vLocalPos.x * 18.0);
          vec3 liquid = mix(vec3(0.08, 0.11, 0.28), vec3(0.14, 0.52, 0.78), pow(heatBg, 1.8));
          liquid += vec3(0.14, 0.22, 0.38) * shimmer * 0.28;
          liquid += vec3(0.62, 0.88, 1.0) * shellFresnel * 0.52;
          gl_FragColor = vec4(liquid, 0.48 + shellFresnel * 0.28);
        }
      }
    `,
  });

  // Glowing bottom heater disc & subtle top cap internal glow disc
  const heaterDisc = new THREE.Mesh(
    new THREE.CircleGeometry(0.056, 20),
    new THREE.MeshBasicMaterial({ color: 0x67e8f9 })
  );
  heaterDisc.rotation.x = -Math.PI / 2;
  heaterDisc.position.y = 0.184;
  lampGroup.add(heaterDisc);

  const topGlowDisc = new THREE.Mesh(
    new THREE.CircleGeometry(0.054, 20),
    new THREE.MeshBasicMaterial({ color: 0x7c6cf0, transparent: true, opacity: 0.65 })
  );
  topGlowDisc.rotation.x = Math.PI / 2;
  topGlowDisc.position.y = 0.412;
  lampGroup.add(topGlowDisc);

  const waxChamber = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06, 0.06, 0.236, 24, 1, true),
    waxShaderMat
  );
  waxChamber.position.y = 0.298;
  lampGroup.add(waxChamber);

  // Subtle clear outer glass sleeve for realistic refraction sheen
  const glassSleeve = new THREE.Mesh(
    new THREE.CylinderGeometry(0.063, 0.063, 0.238, 22, 1, true),
    new THREE.MeshStandardMaterial({
      color: 0xbfe8ff,
      transparent: true,
      opacity: 0.14,
      roughness: 0.08,
      metalness: 0.2,
      depthWrite: false,
    })
  );
  glassSleeve.position.y = 0.298;
  lampGroup.add(glassSleeve);

  // Local soft cyan-violet glow lighting the desk surface inside the dim tent
  const lampLight = new THREE.PointLight(0x6bd4ff, 1.45, 3.2, 2);
  lampLight.position.set(0, 0.28, 0);
  lampGroup.add(lampLight);

  deskGroup.add(lampGroup);

  const lanternCord = new THREE.Mesh(
    new THREE.CylinderGeometry(0.014, 0.014, 0.95, 5),
    frameDarkMat
  );
  lanternCord.position.set(0, 3.28, 0);
  campGroup.add(lanternCord);
  const lanternBulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.11, 8, 6),
    warmLampMat
  );
  lanternBulb.position.set(0, 2.78, 0);
  campGroup.add(lanternBulb);

  const tentInteriorLight = new THREE.PointLight(0xffbe72, 1.5, 8.5, 1.6);
  tentInteriorLight.position.set(0, 2.65, 0);
  campGroup.add(tentInteriorLight);

  // Group all tent structure meshes together so the Digitizer can move the entire tent as one unit
  const tentGroup = new THREE.Group();
  for (const child of [...campGroup.children]) {
    if (child === cotGroup || child === deskGroup) continue;
    tentGroup.add(child);
  }
  campGroup.add(tentGroup);

  let tentFlapsOpen = false;
  let tentFlapAnim = 0; // 0 = closed, 1 = open

  // B) Cyan Hex-Grid Holographic Perimeter Barrier Fence (open front gateway facing player spawn)
  const fencePosts = 10;
  const fenceRadius = 9.1;
  const postPositions: THREE.Vector3[] = [];
  const pylonBodyMat = new THREE.MeshStandardMaterial({
    color: 0x3b434e,
    roughness: 0.62,
    metalness: 0.45,
    flatShading: true,
  });
  const pylonMetalMat = new THREE.MeshStandardMaterial({
    color: 0x6c7582,
    roughness: 0.34,
    metalness: 0.78,
    flatShading: true,
  });
  const fenceBarrierMat = new THREE.MeshBasicMaterial({
    map: createHexFenceBarrierTexture(),
    color: 0xb8f6ff,
    transparent: true,
    opacity: 0.78,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  for (let i = 0; i < fencePosts; i++) {
    const ang = (i / fencePosts) * Math.PI * 2 + 0.52;
    const px = Math.cos(ang) * fenceRadius;
    const pz = Math.sin(ang) * fenceRadius;
    postPositions.push(new THREE.Vector3(px, 0, pz));

    // Armored sci-fi emitter pylon kept at original 1.18m height
    const pylonGroup = new THREE.Group();
    pylonGroup.position.set(px, 0, pz);
    pylonGroup.rotation.y = -ang + Math.PI / 2;

    // Anchored base flange plate + 4 stabilizing ground buttress brackets
    const footPlate = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.29, 0.08, 6),
      pylonMetalMat
    );
    footPlate.position.y = 0.04;
    pylonGroup.add(footPlate);

    for (const bx of [-0.14, 0.14]) {
      for (const bz of [-0.14, 0.14]) {
        const bracket = new THREE.Mesh(
          new THREE.BoxGeometry(0.055, 0.22, 0.09),
          pylonMetalMat
        );
        bracket.position.set(bx, 0.14, bz);
        bracket.rotation.x = bz > 0 ? -0.35 : 0.35;
        pylonGroup.add(bracket);
      }
    }

    // Core armored pylon column + tapered top crown cap
    const column = new THREE.Mesh(
      new THREE.BoxGeometry(0.21, 1.04, 0.25),
      pylonBodyMat
    );
    column.position.y = 0.58;
    column.castShadow = true;
    column.receiveShadow = true;
    pylonGroup.add(column);

    const topCap = new THREE.Mesh(
      new THREE.BoxGeometry(0.17, 0.1, 0.2),
      pylonMetalMat
    );
    topCap.position.y = 1.13;
    pylonGroup.add(topCap);

    // Lower cyan telemetry keypad plate & side power grip bar
    const panelPlate = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, 0.18, 0.27),
      frameDarkMat
    );
    panelPlate.position.set(0, 0.24, 0);
    pylonGroup.add(panelPlate);

    // Vertical array of 6 circular cyan emitter lens nodes along pylon emitter faces
    for (let n = 0; n < 6; n++) {
      const ny = 0.4 + n * 0.115;
      const lens = new THREE.Mesh(
        new THREE.CylinderGeometry(0.028, 0.028, 0.245, 8),
        holoBrightMat
      );
      lens.rotation.z = Math.PI * 0.5;
      lens.position.set(0, ny, 0);
      pylonGroup.add(lens);
    }

    campGroup.add(pylonGroup);
  }

  for (let i = 0; i < fencePosts; i++) {
    // Leave front SE gateway open (between posts 0 and 1 facing player spawn)
    if (i === 0) continue;
    const pA = postPositions[i];
    const pB = postPositions[(i + 1) % fencePosts];
    const mid = pA.clone().add(pB).multiplyScalar(0.5);
    const segLen = pA.distanceTo(pB);
    const segYaw = Math.atan2(pB.x - pA.x, pB.z - pA.z);

    // Same 0.78m height & span hex-grid energy barrier panel
    const panel = new THREE.Mesh(
      new THREE.PlaneGeometry(segLen, 0.78),
      fenceBarrierMat
    );
    panel.position.set(mid.x, 0.62, mid.z);
    panel.rotation.y = segYaw + Math.PI / 2;
    campGroup.add(panel);

    const topRail = new THREE.Mesh(
      new THREE.BoxGeometry(0.03, 0.035, segLen),
      holoBrightMat
    );
    topRail.position.set(mid.x, 1.0, mid.z);
    topRail.rotation.y = segYaw;
    campGroup.add(topRail);

    const botRail = new THREE.Mesh(
      new THREE.BoxGeometry(0.028, 0.028, segLen),
      holoBrightMat
    );
    botRail.position.set(mid.x, 0.24, mid.z);
    botRail.rotation.y = segYaw;
    campGroup.add(botRail);
  }

  // C) Holographic Terrain Map Table (front-left)
  const mapTableGroup = new THREE.Group();
  mapTableGroup.position.set(-6.55, 0, 3.95);
  mapTableGroup.rotation.y = 1.05;

  const tableTop = new THREE.Mesh(
    new THREE.BoxGeometry(2.3, 0.14, 1.45),
    frameDarkMat
  );
  tableTop.position.y = 0.88;
  tableTop.castShadow = true;
  mapTableGroup.add(tableTop);

  for (const lx of [-0.95, 0.95]) {
    for (const lz of [-0.55, 0.55]) {
      const leg = new THREE.Mesh(
        new THREE.BoxGeometry(0.1, 0.88, 0.1),
        frameDarkMat
      );
      leg.position.set(lx, 0.44, lz);
      mapTableGroup.add(leg);
    }
  }

  const holoPad = new THREE.Mesh(
    new THREE.PlaneGeometry(1.95, 1.15),
    holoCyanMat
  );
  holoPad.rotation.x = -Math.PI / 2;
  holoPad.position.y = 0.96;
  mapTableGroup.add(holoPad);

  // 3D Holographic Mountain Relief Mesh on Table
  const holoReliefGeo = new THREE.ConeGeometry(0.45, 0.36, 7);
  const holoRelief = new THREE.Mesh(
    holoReliefGeo,
    new THREE.MeshBasicMaterial({
      color: 0x5df2ff,
      wireframe: true,
    })
  );
  holoRelief.position.set(-0.2, 1.14, 0.05);
  mapTableGroup.add(holoRelief);

  const holoRelief2 = new THREE.Mesh(
    new THREE.ConeGeometry(0.32, 0.28, 6),
    new THREE.MeshBasicMaterial({ color: 0x73f7ff, wireframe: true })
  );
  holoRelief2.position.set(0.38, 1.1, -0.15);
  mapTableGroup.add(holoRelief2);

  const holoBackScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(2.1, 0.58),
    holoCyanMat
  );
  holoBackScreen.position.set(0, 1.32, -0.62);
  mapTableGroup.add(holoBackScreen);
  campGroup.add(mapTableGroup);

  // D) High-Detail Tactical Armory Weapon Rack (Carbon/Titanium frame, 4 rifles, 3 pistols, drawers & cases)
  const rackGroup = new THREE.Group();
  rackGroup.position.set(6.85, 0, 2.65);
  rackGroup.rotation.y = -1.18;

  const gunMetalMat = new THREE.MeshStandardMaterial({
    color: 0x262a31,
    roughness: 0.44,
    metalness: 0.72,
    flatShading: true,
  });
  const gunAccentMat = new THREE.MeshStandardMaterial({
    color: 0x4b5360,
    roughness: 0.36,
    metalness: 0.8,
    flatShading: true,
  });

  const rackW = 1.84;
  const rackHalfW = rackW * 0.5;
  const rackColZ = -0.1;

  // 1. Flared Base Feet, Twin Side Columns, Vertical Cyan LED Strips & Overhead Handle Frame
  for (const side of [-1, 1]) {
    const sx = side * (rackHalfW - 0.08);

    // Wide lower foot pad resting flush on ground (y = 0)
    const footPad = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.04, 0.68),
      strapMat
    );
    footPad.position.set(sx, 0.02, 0.0);
    rackGroup.add(footPad);

    // Angled trapezoidal carbon/titanium lower gusset base
    const baseBlock = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, 0.42, 0.54),
      carbonMat
    );
    baseBlock.position.set(sx, 0.24, -0.02);
    baseBlock.castShadow = true;
    rackGroup.add(baseBlock);

    for (const fz of [-0.26, 0.22]) {
      const gusset = new THREE.Mesh(
        new THREE.BoxGeometry(0.085, 0.38, 0.14),
        titaniumMat
      );
      gusset.position.set(sx, 0.2, fz);
      gusset.rotation.x = fz > 0 ? -0.45 : 0.45;
      rackGroup.add(gusset);
    }

    // Main vertical column
    const colCore = new THREE.Mesh(
      new THREE.BoxGeometry(0.1, 1.32, 0.16),
      carbonMat
    );
    colCore.position.set(sx, 1.04, rackColZ);
    colCore.castShadow = true;
    rackGroup.add(colCore);

    // Outer & inner brushed titanium column flanges + center clamp collar
    const colOuter = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, 1.32, 0.04),
      titaniumMat
    );
    colOuter.position.set(sx, 1.04, rackColZ - 0.075);
    rackGroup.add(colOuter);

    const colClamp = new THREE.Mesh(
      new THREE.BoxGeometry(0.132, 0.12, 0.185),
      titaniumMat
    );
    colClamp.position.set(sx, 1.02, rackColZ);
    rackGroup.add(colClamp);

    // Vertical glowing cyan LED strip down inner front face of each column
    const vLed = new THREE.Mesh(
      new THREE.BoxGeometry(0.014, 0.96, 0.012),
      cotLedMat
    );
    vLed.position.set(sx - side * 0.048, 0.98, rackColZ + 0.082);
    rackGroup.add(vLed);

    // Top angled corner carry-handle cutout loop
    const topStrut = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, 0.1, 0.26),
      titaniumMat
    );
    topStrut.position.set(sx, 1.72, rackColZ + 0.04);
    rackGroup.add(topStrut);
    const handleBar = new THREE.Mesh(
      new THREE.BoxGeometry(0.04, 0.18, 0.04),
      titaniumMat
    );
    handleBar.position.set(sx, 1.62, rackColZ + 0.15);
    handleBar.rotation.x = 0.28;
    rackGroup.add(handleBar);
  }

  // Overhead horizontal crossbar with glowing cyan LED strip
  const rackTopBar = new THREE.Mesh(
    new THREE.BoxGeometry(rackW - 0.16, 0.085, 0.1),
    carbonMat
  );
  rackTopBar.position.set(0, 1.72, rackColZ);
  rackTopBar.castShadow = true;
  rackGroup.add(rackTopBar);
  const topTrim = new THREE.Mesh(
    new THREE.BoxGeometry(rackW - 0.42, 0.042, 0.108),
    titaniumMat
  );
  topTrim.position.set(0, 1.72, rackColZ);
  rackGroup.add(topTrim);
  const topLed = new THREE.Mesh(
    new THREE.BoxGeometry(rackW - 0.56, 0.014, 0.012),
    cotLedMat
  );
  topLed.position.set(0, 1.72, rackColZ + 0.056);
  rackGroup.add(topLed);

  // 2. Base Deck Tray (slotted rifle-butt rest + cyan edge strip) & Twin Pull-Out Storage Drawers
  const deckTray = new THREE.Mesh(
    new THREE.BoxGeometry(rackW - 0.14, 0.06, 0.54),
    carbonMat
  );
  deckTray.position.set(0, 0.36, 0.02);
  deckTray.castShadow = true;
  deckTray.receiveShadow = true;
  rackGroup.add(deckTray);

  const deckLipLed = new THREE.Mesh(
    new THREE.BoxGeometry(0.46, 0.012, 0.012),
    cotLedMat
  );
  deckLipLed.position.set(-0.02, 0.36, 0.292);
  rackGroup.add(deckLipLed);

  // Center vertical divider pillar between the twin drawers
  const drawerDiv = new THREE.Mesh(
    new THREE.BoxGeometry(0.05, 0.32, 0.48),
    titaniumMat
  );
  drawerDiv.position.set(0.14, 0.18, 0.02);
  rackGroup.add(drawerDiv);

  // Back wall closing drawer bay
  const backWall = new THREE.Mesh(
    new THREE.BoxGeometry(rackW - 0.18, 0.32, 0.04),
    carbonMat
  );
  backWall.position.set(0, 0.18, -0.22);
  rackGroup.add(backWall);

  // Slotted divider ribs for the 4 vertical rifle butts on left side of deck
  for (let i = 0; i < 5; i++) {
    const ribX = -0.68 + i * 0.21;
    const rib = new THREE.Mesh(
      new THREE.BoxGeometry(0.028, 0.055, 0.34),
      titaniumMat
    );
    rib.position.set(ribX, 0.415, 0.06);
    rackGroup.add(rib);
  }

  // Helper: small ribbed tactical hard-case ammo box
  const makeHardCase = (w: number, h: number, d: number) => {
    const c = new THREE.Group();
    const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), gunMetalMat);
    box.castShadow = true;
    c.add(box);
    const seam = new THREE.Mesh(new THREE.BoxGeometry(w + 0.008, 0.012, d + 0.008), gunAccentMat);
    seam.position.y = h * 0.12;
    c.add(seam);
    for (const lx of [-w * 0.28, w * 0.28]) {
      const latch = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.042, 0.014), titaniumMat);
      latch.position.set(lx, h * 0.12, d * 0.5 + 0.006);
      c.add(latch);
    }
    const handle = new THREE.Mesh(new THREE.BoxGeometry(w * 0.34, 0.016, 0.022), strapMat);
    handle.position.set(0, 0, d * 0.5 + 0.018);
    c.add(handle);
    return c;
  };

  // Left pull-out drawer (slightly extended, holding 2 ammo canisters + 3 standing rifle mags)
  const lDrawer = new THREE.Group();
  lDrawer.position.set(-0.34, 0.14, 0.14);
  const lFront = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.18, 0.04), titaniumMat);
  lFront.position.set(0, 0, 0.24);
  lDrawer.add(lFront);
  const lFrontInset = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.12, 0.046), carbonMat);
  lFrontInset.position.set(0, 0, 0.24);
  lDrawer.add(lFrontInset);
  const lLed = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.01, 0.01), cotLedMat);
  lLed.position.set(0, 0.03, 0.266);
  lDrawer.add(lLed);
  const lFloor = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.03, 0.48), strapMat);
  lFloor.position.y = -0.075;
  lDrawer.add(lFloor);
  for (const cx of [-0.26, -0.08]) {
    const can = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.13, 0.34), gunMetalMat);
    can.position.set(cx, 0.01, 0.02);
    lDrawer.add(can);
    const cLed = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.012, 0.01), cotLedMat);
    cLed.position.set(cx, 0.04, 0.194);
    lDrawer.add(cLed);
  }
  for (let mi = 0; mi < 3; mi++) {
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.18, 0.095), gunAccentMat);
    mag.position.set(0.1 + mi * 0.08, 0.03, 0.08);
    mag.rotation.x = 0.08;
    lDrawer.add(mag);
  }
  rackGroup.add(lDrawer);

  // Right pull-out drawer (slightly extended, holding tactical ammo case)
  const rDrawer = new THREE.Group();
  rDrawer.position.set(0.46, 0.14, 0.12);
  const rFront = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.18, 0.04), titaniumMat);
  rFront.position.set(0, 0, 0.24);
  rDrawer.add(rFront);
  const rFrontInset = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.12, 0.046), carbonMat);
  rFrontInset.position.set(0, 0, 0.24);
  rDrawer.add(rFrontInset);
  const rLed = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.01, 0.01), cotLedMat);
  rLed.position.set(0, 0.03, 0.266);
  rDrawer.add(rLed);
  const rFloor = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.03, 0.48), strapMat);
  rFloor.position.y = -0.075;
  rDrawer.add(rFloor);
  const dCase = makeHardCase(0.44, 0.16, 0.3);
  dCase.position.set(0, 0.03, 0.03);
  rDrawer.add(dCase);
  rackGroup.add(rDrawer);

  // Stacked hard-case boxes on right side of rifle-butt deck
  const stackBot = makeHardCase(0.46, 0.16, 0.32);
  stackBot.position.set(0.5, 0.47, 0.06);
  rackGroup.add(stackBot);
  const stackTop = makeHardCase(0.32, 0.09, 0.24);
  stackTop.position.set(0.48, 0.595, 0.05);
  rackGroup.add(stackTop);

  // 3. Horizontal Cross-Rails (Barrel Clamp Rail + Upper Pistol Plaque Rail)
  const clampRail = new THREE.Mesh(
    new THREE.BoxGeometry(rackW - 0.16, 0.08, 0.07),
    titaniumMat
  );
  clampRail.position.set(0, 1.02, rackColZ);
  rackGroup.add(clampRail);

  const upperRail = new THREE.Mesh(
    new THREE.BoxGeometry(rackW - 0.16, 0.075, 0.065),
    titaniumMat
  );
  upperRail.position.set(0, 1.38, rackColZ);
  rackGroup.add(upperRail);

  // 4. Four Vertical Tactical Rifles (staggered height: 2 compact carbines + 2 long rifles)
  const rifleSpecs = [
    { x: -0.575, scaleY: 0.84, glow: false },
    { x: -0.365, scaleY: 0.82, glow: false },
    { x: -0.155, scaleY: 1.02, glow: true },
    { x: 0.055, scaleY: 1.15, glow: true },
  ];
  for (const rs of rifleSpecs) {
    // Glowing cyan barrel clamp cradle on clampRail
    const clamp = new THREE.Mesh(
      new THREE.BoxGeometry(0.11, 0.092, 0.14),
      carbonMat
    );
    clamp.position.set(rs.x, 1.02, rackColZ + 0.06);
    rackGroup.add(clamp);
    const cLed = new THREE.Mesh(
      new THREE.BoxGeometry(0.055, 0.016, 0.01),
      cotLedMat
    );
    cLed.position.set(rs.x, 1.02, rackColZ + 0.134);
    rackGroup.add(cLed);

    const rifle = new THREE.Group();
    rifle.position.set(rs.x, 0.4, 0.05);
    rifle.scale.set(1, rs.scaleY, 1);

    // Buttstock + rubber pad
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.22, 0.11), gunMetalMat);
    stock.position.set(0, 0.11, 0);
    rifle.add(stock);
    const butt = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.03, 0.125), strapMat);
    butt.position.set(0, 0.015, 0);
    rifle.add(butt);

    // Receiver body & angled grip + curved magazine
    const recv = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.34, 0.09), gunAccentMat);
    recv.position.set(0, 0.39, 0.01);
    recv.castShadow = true;
    rifle.add(recv);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.13, 0.052), strapMat);
    grip.position.set(0, 0.26, 0.095);
    grip.rotation.x = 0.32;
    rifle.add(grip);
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.14, 0.075), gunMetalMat);
    mag.position.set(0, 0.4, 0.085);
    mag.rotation.x = -0.18;
    rifle.add(mag);

    // Slotted handguard shroud + barrel + muzzle brake
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.28, 0.068), gunMetalMat);
    guard.position.set(0, 0.69, 0.01);
    rifle.add(guard);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.24, 8), gunAccentMat);
    barrel.position.set(0, 0.94, 0.01);
    rifle.add(barrel);
    const brake = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.018, 0.045, 8), strapMat);
    brake.position.set(0, 1.07, 0.01);
    rifle.add(brake);

    // Compact top rail optic/scope on front face
    const optic = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.12, 0.058), gunMetalMat);
    optic.position.set(0, 0.42, -0.058);
    rifle.add(optic);

    if (rs.glow) {
      const rLed = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.06, 0.012), cotLedMat);
      rLed.position.set(0, 0.42, 0.058);
      rifle.add(rLed);
    }

    rackGroup.add(rifle);
  }

  // 5. Three Chamfered Hexagonal Pistol Display Plaques (top-left, top-right, mid-right)
  const makePistolPlaque = (px: number, py: number) => {
    const pq = new THREE.Group();
    pq.position.set(px, py, rackColZ + 0.045);

    const pShape = new THREE.Shape();
    pShape.moveTo(-0.18, -0.14);
    pShape.lineTo(0.18, -0.14);
    pShape.lineTo(0.22, -0.09);
    pShape.lineTo(0.22, 0.09);
    pShape.lineTo(0.18, 0.14);
    pShape.lineTo(-0.18, 0.14);
    pShape.lineTo(-0.22, 0.09);
    pShape.lineTo(-0.22, -0.09);
    pShape.closePath();

    const frame = new THREE.Mesh(
      new THREE.ExtrudeGeometry(pShape, { depth: 0.024, bevelEnabled: false }),
      titaniumMat
    );
    pq.add(frame);

    const inner = new THREE.Mesh(
      new THREE.BoxGeometry(0.37, 0.22, 0.028),
      carbonMat
    );
    inner.position.set(0, 0, 0.008);
    pq.add(inner);

    // Glowing L-shaped cyan magnetic pistol cradle
    const lVert = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.065, 0.028), cotLedMat);
    lVert.position.set(0.01, -0.032, 0.032);
    pq.add(lVert);
    const lHoriz = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.012, 0.028), cotLedMat);
    lHoriz.position.set(-0.015, -0.062, 0.032);
    pq.add(lHoriz);

    // Sleek tactical sidearm pistol resting sideways in cradle
    const slide = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.048, 0.038), gunAccentMat);
    slide.position.set(0.01, 0.035, 0.042);
    pq.add(slide);
    const barrelTip = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.026, 0.03), strapMat);
    barrelTip.position.set(0.14, 0.036, 0.042);
    pq.add(barrelTip);
    const lowerRail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.026, 0.032), gunMetalMat);
    lowerRail.position.set(0.06, 0.0, 0.042);
    pq.add(lowerRail);
    const pGrip = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.135, 0.034), strapMat);
    pGrip.position.set(-0.075, -0.038, 0.042);
    pGrip.rotation.z = -0.24;
    pq.add(pGrip);

    rackGroup.add(pq);
  };

  makePistolPlaque(-0.46, 1.38); // Top-left
  makePistolPlaque(0.46, 1.38);  // Top-right
  makePistolPlaque(0.46, 1.02);  // Mid-right

  campGroup.add(rackGroup);

  // Stacked Armored Tactical Military Supply Crates (charcoal shell, steel straps, biometric keypad & hazard decals)
  const crateBodyMat = new THREE.MeshStandardMaterial({
    color: 0x383e47,
    roughness: 0.72,
    metalness: 0.24,
    flatShading: true,
  });
  const crateStrapMat = new THREE.MeshStandardMaterial({
    color: 0x6c7582,
    roughness: 0.36,
    metalness: 0.78,
    flatShading: true,
  });
  const crateDarkGripMat = new THREE.MeshStandardMaterial({
    color: 0x1d2128,
    roughness: 0.88,
    metalness: 0.15,
    flatShading: true,
  });
  const crateKeypadMat = new THREE.MeshBasicMaterial({
    map: createMilitaryCratePanelTexture(),
  });
  const crateHazardMat = new THREE.MeshStandardMaterial({
    map: createHazardStripeTexture(),
    roughness: 0.78,
    metalness: 0.15,
  });

  const crateSpecs: [number, number, number, number, number, number, number][] = [
    [-4.85, 0.35, 6.25, 1.35, 0.7, 0.78, 0.65],
    [-4.82, 0.92, 6.23, 0.95, 0.45, 0.58, 0.52],
    [-2.65, 0.32, 7.45, 1.1, 0.64, 0.68, 0.35],
    [5.45, 0.32, 5.65, 1.15, 0.64, 0.72, -0.78],
  ];
  const crateGroups: THREE.Group[] = [];
  for (const [cx, cy, cz, sx, sy, sz, ry] of crateSpecs) {
    const cg = new THREE.Group();
    cg.position.set(cx, cy, cz);
    cg.rotation.y = ry;
    crateGroups.push(cg);

    // Main armored lower body & upper hinged lid separated by recessed seam
    const lowerH = sy * 0.72;
    const lidH = sy * 0.24;
    const lowerBox = new THREE.Mesh(
      new THREE.BoxGeometry(sx * 0.96, lowerH, sz * 0.95),
      crateBodyMat
    );
    lowerBox.position.y = -sy * 0.5 + lowerH * 0.5;
    lowerBox.castShadow = true;
    lowerBox.receiveShadow = true;
    cg.add(lowerBox);

    const lidBox = new THREE.Mesh(
      new THREE.BoxGeometry(sx, lidH, sz),
      crateBodyMat
    );
    lidBox.position.y = sy * 0.5 - lidH * 0.5;
    lidBox.castShadow = true;
    lidBox.receiveShadow = true;
    cg.add(lidBox);

    // Dark recessed seal gasket between lower hull and lid
    const sealBand = new THREE.Mesh(
      new THREE.BoxGeometry(sx * 0.98, sy * 0.06, sz * 0.97),
      crateDarkGripMat
    );
    sealBand.position.y = -sy * 0.5 + lowerH + sy * 0.025;
    cg.add(sealBand);

    // Raised armor center plate on lid top
    const topPlate = new THREE.Mesh(
      new THREE.BoxGeometry(sx * 0.56, sy * 0.04, sz * 0.76),
      crateBodyMat
    );
    topPlate.position.y = sy * 0.5 + sy * 0.015;
    cg.add(topPlate);

    // Armored corner bumpers (top & bottom)
    for (const bx of [-sx * 0.45, sx * 0.45]) {
      for (const bz of [-sz * 0.44, sz * 0.44]) {
        const topC = new THREE.Mesh(
          new THREE.BoxGeometry(sx * 0.12, sy * 0.26, sz * 0.14),
          crateDarkGripMat
        );
        topC.position.set(bx, sy * 0.5 - lidH * 0.48, bz);
        cg.add(topC);

        const botC = new THREE.Mesh(
          new THREE.BoxGeometry(sx * 0.12, sy * 0.22, sz * 0.14),
          crateDarkGripMat
        );
        botC.position.set(bx, -sy * 0.5 + sy * 0.11, bz);
        cg.add(botC);
      }
    }

    // Dual reinforced gunmetal rib straps wrapping front/top/back + latches
    for (const rx of [-sx * 0.27, sx * 0.27]) {
      const topStrap = new THREE.Mesh(
        new THREE.BoxGeometry(sx * 0.06, sy * 0.055, sz * 1.015),
        crateStrapMat
      );
      topStrap.position.set(rx, sy * 0.5 + sy * 0.01, 0);
      cg.add(topStrap);

      for (const fz of [sz * 0.49, -sz * 0.49]) {
        const latch = new THREE.Mesh(
          new THREE.BoxGeometry(sx * 0.075, sy * 0.26, 0.035),
          crateStrapMat
        );
        latch.position.set(rx, sy * 0.16, fz);
        cg.add(latch);
      }
    }

    // Heavy-duty side bail carry handles
    for (const side of [-1, 1]) {
      const rec = new THREE.Mesh(
        new THREE.BoxGeometry(0.03, sy * 0.26, sz * 0.34),
        crateDarkGripMat
      );
      rec.position.set(side * (sx * 0.48), -sy * 0.04, 0);
      cg.add(rec);

      const bar = new THREE.Mesh(
        new THREE.BoxGeometry(0.055, sy * 0.08, sz * 0.28),
        crateStrapMat
      );
      bar.position.set(side * (sx * 0.5), -sy * 0.04, 0);
      cg.add(bar);
    }

    // Front recessed angled biometric keypad console + cyan status LED strips
    const bezel = new THREE.Mesh(
      new THREE.BoxGeometry(sx * 0.26, sy * 0.26, 0.04),
      crateDarkGripMat
    );
    bezel.position.set(0, -sy * 0.05, sz * 0.48);
    bezel.rotation.x = -0.22;
    cg.add(bezel);

    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(sx * 0.22, sy * 0.21),
      crateKeypadMat
    );
    screen.position.set(0, -sy * 0.045, sz * 0.502);
    screen.rotation.x = -0.22;
    cg.add(screen);

    for (const lx of [-sx * 0.165, sx * 0.165]) {
      const vLed = new THREE.Mesh(
        new THREE.BoxGeometry(0.016, sy * 0.14, 0.02),
        holoBrightMat
      );
      vLed.position.set(lx, -sy * 0.05, sz * 0.485);
      cg.add(vLed);
    }
    for (const lx of [-sx * 0.22, sx * 0.22]) {
      const hLed = new THREE.Mesh(
        new THREE.BoxGeometry(sx * 0.06, 0.014, 0.02),
        holoBrightMat
      );
      hLed.position.set(lx, sy * 0.06, sz * 0.485);
      cg.add(hLed);
    }

    // Yellow-ochre diagonal hazard warning decals near lower front corners
    for (const hx of [-sx * 0.41, sx * 0.41]) {
      const haz = new THREE.Mesh(
        new THREE.PlaneGeometry(sx * 0.1, sy * 0.18),
        crateHazardMat
      );
      haz.position.set(hx, -sy * 0.24, sz * 0.478);
      cg.add(haz);
    }

    campGroup.add(cg);
  }

  // E) Alien Basalt-Ring Fire Pit, Mycelial Logs, Shelf Mushrooms & Tri-Color Flame
  const fireX = 3.4;
  const fireZ = 6.16;
  const firePitGroup = new THREE.Group();
  firePitGroup.position.set(fireX, 0, fireZ);

  const pitStoneMat = new THREE.MeshStandardMaterial({
    color: 0x5c636e,
    roughness: 0.9,
    metalness: 0.14,
    flatShading: true,
  });
  const charredLogMat = new THREE.MeshStandardMaterial({
    color: 0x382b24,
    roughness: 0.92,
    flatShading: true,
  });
  const ashBedMat = new THREE.MeshStandardMaterial({
    color: 0x1c1720,
    roughness: 0.96,
    flatShading: true,
  });
  const mycelialCyanMat = new THREE.MeshStandardMaterial({
    color: 0x62f4ff,
    emissive: 0x30d8ff,
    emissiveIntensity: 0.85,
    roughness: 0.3,
    flatShading: true,
  });
  const shelfShroomVioletMat = new THREE.MeshStandardMaterial({
    color: 0x9b76ff,
    emissive: 0x6c42e8,
    emissiveIntensity: 0.72,
    roughness: 0.35,
    flatShading: true,
  });
  const emberBedMat = new THREE.MeshBasicMaterial({ color: 0xb96cff });

  // Charred ash center bed & glowing coal embers
  const ashBed = new THREE.Mesh(
    new THREE.CylinderGeometry(0.56, 0.62, 0.05, 14),
    ashBedMat
  );
  ashBed.position.y = 0.025;
  ashBed.receiveShadow = true;
  firePitGroup.add(ashBed);

  for (let e = 0; e < 16; e++) {
    const a = (e / 16) * Math.PI * 2 + e * 0.41;
    const r = 0.08 + ((e * 7) % 10) * 0.038;
    const coal = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.036 + (e % 3) * 0.015, 0),
      e % 3 === 0 ? mycelialCyanMat : emberBedMat
    );
    coal.scale.set(1.2, 0.55, 1.0);
    coal.position.set(Math.cos(a) * r, 0.055, Math.sin(a) * r);
    firePitGroup.add(coal);
  }

  // Ring of 12 jagged basalt perimeter boulders (some with faint glowing mineral fissures)
  for (let i = 0; i < 12; i++) {
    const ang = (i / 12) * Math.PI * 2 + 0.14;
    const rad = 0.66 + ((i * 3) % 4) * 0.025;
    const sRad = 0.175 + (i % 3) * 0.032;
    const stone = new THREE.Mesh(
      new THREE.DodecahedronGeometry(sRad, 0),
      pitStoneMat
    );
    stone.scale.set(1.12, 0.82 + (i % 2) * 0.16, 1.04);
    stone.position.set(Math.cos(ang) * rad, sRad * 0.46, Math.sin(ang) * rad);
    stone.rotation.set(i * 0.7, ang + i * 0.4, i * 0.3);
    stone.castShadow = true;
    stone.receiveShadow = true;
    firePitGroup.add(stone);

    if (i % 3 === 0) {
      const fissure = new THREE.Mesh(
        new THREE.BoxGeometry(0.09, 0.014, 0.018),
        i % 2 === 0 ? mycelialCyanMat : emberBedMat
      );
      fissure.position.set(
        Math.cos(ang) * (rad + sRad * 0.62),
        sRad * 0.55,
        Math.sin(ang) * (rad + sRad * 0.62)
      );
      fissure.rotation.set(0.3, -ang, 0.5);
      firePitGroup.add(fissure);
    }
  }

  // Teepee stack of 5 charred alien logs with glowing mycelial veins & shelf mushrooms
  for (let l = 0; l < 5; l++) {
    const ang = (l / 5) * Math.PI * 2 + 0.32;
    const logGroup = new THREE.Group();
    logGroup.rotation.y = ang;

    const logBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.062, 0.086, 0.78, 7),
      charredLogMat
    );
    logBody.castShadow = true;
    logGroup.add(logBody);

    // Glowing cyan mycelial vein streaks near cooler base of log
    for (let v = 0; v < 2; v++) {
      const vein = new THREE.Mesh(
        new THREE.BoxGeometry(0.014, 0.32, 0.018),
        mycelialCyanMat
      );
      vein.position.set(v === 0 ? 0.065 : -0.055, -0.14, v === 0 ? 0.03 : -0.03);
      vein.rotation.z = v === 0 ? 0.18 : -0.22;
      logGroup.add(vein);
    }

    // Miniature shelf mushroom caps growing on outer lower wood
    for (let m = 0; m < 3; m++) {
      const capR = 0.032 + (m % 2) * 0.018;
      const cap = new THREE.Mesh(
        new THREE.CylinderGeometry(capR, capR * 0.45, 0.02, 7),
        (l + m) % 2 === 0 ? mycelialCyanMat : shelfShroomVioletMat
      );
      cap.position.set(
        (m - 1) * 0.045,
        -0.18 + m * 0.085,
        0.068
      );
      cap.rotation.x = 0.45;
      logGroup.add(cap);
    }

    // Tilt inward to form teepee pyramid over coal bed
    logGroup.position.set(Math.sin(ang) * 0.24, 0.24, Math.cos(ang) * 0.24);
    logGroup.rotation.x = -0.68;
    firePitGroup.add(logGroup);
  }

  // Tri-color layered flickering alien fire (cyan core -> amethyst-violet body -> amber flame tips)
  const stoveFlame = new THREE.Group();
  stoveFlame.position.set(0, 0.22, 0);

  const flameCyanMat = new THREE.MeshBasicMaterial({
    color: 0x62f6ff,
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const flameVioletMat = new THREE.MeshBasicMaterial({
    color: 0x9b5eff,
    transparent: true,
    opacity: 0.78,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const flamePeachMat = new THREE.MeshBasicMaterial({
    color: 0xff944d,
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const cyanCore = new THREE.Mesh(
    new THREE.ConeGeometry(0.16, 0.48, 7),
    flameCyanMat
  );
  cyanCore.position.y = 0.22;
  stoveFlame.add(cyanCore);

  for (let f = 0; f < 4; f++) {
    const fa = (f / 4) * Math.PI * 2;
    const violetTongue = new THREE.Mesh(
      new THREE.ConeGeometry(0.12, 0.68 + (f % 2) * 0.14, 6),
      flameVioletMat
    );
    violetTongue.position.set(Math.cos(fa) * 0.06, 0.36, Math.sin(fa) * 0.06);
    violetTongue.rotation.z = (f % 2 === 0 ? 1 : -1) * 0.1;
    stoveFlame.add(violetTongue);
  }

  for (let f = 0; f < 3; f++) {
    const fa = (f / 3) * Math.PI * 2 + 0.5;
    const tipTongue = new THREE.Mesh(
      new THREE.ConeGeometry(0.08, 0.52, 5),
      flamePeachMat
    );
    tipTongue.position.set(Math.cos(fa) * 0.09, 0.42, Math.sin(fa) * 0.09);
    tipTongue.rotation.x = 0.12;
    stoveFlame.add(tipTongue);
  }
  firePitGroup.add(stoveFlame);

  // Rising glowing campfire embers (cyan, violet & amber sparks)
  const fireEmberCount = 26;
  const fireEmberPos = new Float32Array(fireEmberCount * 3);
  const fireEmberCols = new Float32Array(fireEmberCount * 3);
  const emberPal = [
    new THREE.Color(0x66f8ff),
    new THREE.Color(0xb46cff),
    new THREE.Color(0xff9c52),
  ];
  for (let i = 0; i < fireEmberCount; i++) {
    fireEmberPos[i * 3] = (rand() - 0.5) * 0.38;
    fireEmberPos[i * 3 + 1] = 0.2 + rand() * 1.45;
    fireEmberPos[i * 3 + 2] = (rand() - 0.5) * 0.38;
    const ec = emberPal[i % emberPal.length];
    fireEmberCols[i * 3] = ec.r;
    fireEmberCols[i * 3 + 1] = ec.g;
    fireEmberCols[i * 3 + 2] = ec.b;
  }
  const fireEmberGeo = new THREE.BufferGeometry();
  fireEmberGeo.setAttribute('position', new THREE.BufferAttribute(fireEmberPos, 3));
  fireEmberGeo.setAttribute('color', new THREE.BufferAttribute(fireEmberCols, 3));
  const fireEmbers = new THREE.Points(
    fireEmberGeo,
    new THREE.PointsMaterial({
      size: 0.055,
      vertexColors: true,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  firePitGroup.add(fireEmbers);

  const firePitLight = new THREE.PointLight(0x9a8cff, 2.2, 16, 1.5);
  firePitLight.position.set(0, 0.72, 0);
  firePitGroup.add(firePitLight);

  campGroup.add(firePitGroup);

  // F) Sci-Fi Tactical Satellite Comms & Tracking Radar Relay Station (left side)
  const radarGroup = new THREE.Group();
  radarGroup.position.set(-7.35, 0, 0.25);
  radarGroup.rotation.y = 1.48;

  const radarChassisMat = new THREE.MeshStandardMaterial({
    color: 0x353f4b,
    roughness: 0.68,
    metalness: 0.42,
    flatShading: true,
  });
  const dishAlloyMat = new THREE.MeshStandardMaterial({
    color: 0x8d99a8,
    roughness: 0.32,
    metalness: 0.74,
    flatShading: true,
    side: THREE.DoubleSide,
  });
  const radarMetalMat = new THREE.MeshStandardMaterial({
    color: 0x5c6674,
    roughness: 0.38,
    metalness: 0.76,
    flatShading: true,
  });
  const radarBeaconMat = new THREE.MeshBasicMaterial({ color: 0xff4c5b });

  // Armored ground comms terminal chassis + cooling grilles + telemetry screen
  const relayBase = new THREE.Mesh(
    new THREE.BoxGeometry(1.08, 0.74, 0.78),
    radarChassisMat
  );
  relayBase.position.y = 0.37;
  relayBase.castShadow = true;
  relayBase.receiveShadow = true;
  radarGroup.add(relayBase);

  for (const bx of [-0.5, 0.5]) {
    for (const bz of [-0.35, 0.35]) {
      const bumper = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, 0.78, 0.14),
        radarMetalMat
      );
      bumper.position.set(bx, 0.39, bz);
      radarGroup.add(bumper);
    }
  }

  // Front cyan holographic telemetry monitor & power indicators
  const telemetryPanel = new THREE.Mesh(
    new THREE.BoxGeometry(0.48, 0.24, 0.04),
    frameDarkMat
  );
  telemetryPanel.position.set(-0.14, 0.48, 0.39);
  radarGroup.add(telemetryPanel);
  const telemetryScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.4, 0.17),
    holoBrightMat
  );
  telemetryScreen.position.set(-0.14, 0.48, 0.415);
  radarGroup.add(telemetryScreen);

  const ventBlock = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.32, 0.04),
    frameDarkMat
  );
  ventBlock.position.set(0.32, 0.38, 0.39);
  radarGroup.add(ventBlock);

  // Flanking tall secondary whip comms antenna mast with blinking warning beacon
  const whipMast = new THREE.Mesh(
    new THREE.CylinderGeometry(0.018, 0.036, 1.95, 6),
    radarMetalMat
  );
  whipMast.position.set(-0.42, 1.7, -0.26);
  radarGroup.add(whipMast);
  const whipBeacon = new THREE.Mesh(
    new THREE.SphereGeometry(0.048, 8, 6),
    radarBeaconMat
  );
  whipBeacon.position.set(-0.42, 2.7, -0.26);
  radarGroup.add(whipBeacon);

  // Tripod pedestal mount + motorized azimuth turret on top of console
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.35;
    const strut = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.035, 0.56, 6),
      radarMetalMat
    );
    strut.position.set(Math.cos(a) * 0.16, 0.96, Math.sin(a) * 0.16);
    strut.rotation.z = Math.cos(a) * 0.34;
    strut.rotation.x = -Math.sin(a) * 0.34;
    radarGroup.add(strut);
  }
  const azimuthTurret = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.18, 0.24, 10),
    radarChassisMat
  );
  azimuthTurret.position.set(0, 1.24, 0);
  radarGroup.add(azimuthTurret);

  // Motorized sweeping gimbal yoke & parabolic tracking dish head
  const dishSweepGroup = new THREE.Group();
  dishSweepGroup.position.set(0, 1.38, 0);

  const yokeBase = new THREE.Mesh(
    new THREE.BoxGeometry(0.56, 0.08, 0.14),
    radarMetalMat
  );
  dishSweepGroup.add(yokeBase);
  for (const yx of [-0.25, 0.25]) {
    const arm = new THREE.Mesh(
      new THREE.BoxGeometry(0.07, 0.42, 0.12),
      radarMetalMat
    );
    arm.position.set(yx, 0.21, 0);
    dishSweepGroup.add(arm);
  }

  // Tilted parabolic dish assembly (lathed dish + rim collar + 3 struts + LNB focal horn)
  const dishTiltGroup = new THREE.Group();
  dishTiltGroup.position.set(0, 0.38, 0.04);
  dishTiltGroup.rotation.x = -0.62; // pitched upward scanning the alien sky

  const dishProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.18, 0.03),
    new THREE.Vector2(0.42, 0.14),
    new THREE.Vector2(0.64, 0.31),
    new THREE.Vector2(0.76, 0.44),
  ];
  const dishGeo = new THREE.LatheGeometry(dishProfile, 16);
  // Rotate so concave dish opens toward +Z when tilted back
  dishGeo.rotateX(Math.PI * 0.5);
  const dishBowl = new THREE.Mesh(dishGeo, dishAlloyMat);
  dishBowl.castShadow = true;
  dishTiltGroup.add(dishBowl);

  // Outer segmented rim ring + subtle glowing cyan ring trim
  const dishRim = new THREE.Mesh(
    new THREE.TorusGeometry(0.76, 0.032, 6, 16),
    radarMetalMat
  );
  dishRim.position.z = 0.44;
  dishTiltGroup.add(dishRim);

  const dishGlowRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.32, 0.014, 6, 16),
    holoBrightMat
  );
  dishGlowRing.position.z = 0.11;
  dishTiltGroup.add(dishGlowRing);

  // Rear stabilizer housing & radiator fins
  const rearHousing = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.22, 0.24, 8),
    radarChassisMat
  );
  rearHousing.rotation.x = Math.PI * 0.5;
  rearHousing.position.z = -0.14;
  dishTiltGroup.add(rearHousing);

  // 3 feed-horn tripod struts converging on central LNB receiver pod
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + Math.PI * 0.5;
    const pStart = new THREE.Vector3(Math.cos(a) * 0.72, Math.sin(a) * 0.72, 0.43);
    const pEnd = new THREE.Vector3(0, 0, 0.74);
    const len = pStart.distanceTo(pEnd);
    const rod = new THREE.Mesh(
      new THREE.CylinderGeometry(0.014, 0.018, len, 5),
      radarMetalMat
    );
    rod.position.copy(pStart).add(pEnd).multiplyScalar(0.5);
    rod.quaternion.setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      pEnd.clone().sub(pStart).normalize()
    );
    dishTiltGroup.add(rod);
  }

  // Focal LNB transceiver head & glowing cyan beam node
  const lnbPod = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06, 0.085, 0.22, 8),
    radarChassisMat
  );
  lnbPod.rotation.x = Math.PI * 0.5;
  lnbPod.position.z = 0.74;
  dishTiltGroup.add(lnbPod);

  const lnbTip = new THREE.Mesh(
    new THREE.SphereGeometry(0.042, 8, 6),
    holoBrightMat
  );
  lnbTip.position.z = 0.61;
  dishTiltGroup.add(lnbTip);

  dishSweepGroup.add(dishTiltGroup);
  radarGroup.add(dishSweepGroup);
  campGroup.add(radarGroup);

  // G) Twin Industrial Quad-LED Tripod Floodlight Towers flanking the dome (with battery pack & soft volumetric beams)
  const floodMetalMat = new THREE.MeshStandardMaterial({
    color: 0x3b424c,
    metalness: 0.72,
    roughness: 0.38,
    flatShading: true,
  });
  const floodDarkMat = new THREE.MeshStandardMaterial({
    color: 0x22272f,
    metalness: 0.58,
    roughness: 0.5,
    flatShading: true,
  });
  const floodAmberMat = new THREE.MeshStandardMaterial({
    color: 0xd97706,
    emissive: 0x451a03,
    roughness: 0.55,
  });
  const floodLedMat = new THREE.MeshBasicMaterial({ color: 0xe6f7ff });
  const floodCyanLedMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
  const floodBeamMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uColor: { value: new THREE.Color(0xbbeaff) },
      uOpacity: { value: 0.06 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec2 vUv;
      void main() {
        // vUv.y = 1.0 at lens tip -> 0.0 near ground (smooth transparent fade!)
        float fade = pow(smoothstep(0.0, 1.0, vUv.y), 2.2);
        gl_FragColor = vec4(uColor, uOpacity * fade);
      }
    `,
  });

  const floodTowers: THREE.Group[] = [];
  for (const [fx, fz, yaw] of [
    [-6.65, -2.15, 1.15],
    [6.65, -2.05, -1.15],
  ] as [number, number, number][]) {
    const tower = new THREE.Group();
    tower.position.set(fx, 0, fz);
    tower.rotation.y = yaw;
    floodTowers.push(tower);

    // 1. Heavy Central Tripod Hub
    const hub = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.16, 0.32, 8),
      floodDarkMat
    );
    hub.position.y = 0.42;
    tower.add(hub);

    const baseCollar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.13, 0.14, 8),
      floodMetalMat
    );
    baseCollar.position.y = 0.12;
    tower.add(baseCollar);

    // 2. Three Splayed Armored Tripod Legs with Anchor Pads, Pistons & Amber Hazard Stripes
    for (let li = 0; li < 3; li++) {
      const ang = (li / 3) * Math.PI * 2 + 0.52;
      const legPivot = new THREE.Group();
      legPivot.rotation.y = ang;

      // Upper armored thigh strut
      const upperLeg = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, 0.12, 0.54),
        floodMetalMat
      );
      upperLeg.position.set(0, 0.34, 0.3);
      upperLeg.rotation.x = 0.52;
      upperLeg.castShadow = true;
      legPivot.add(upperLeg);

      // Amber caution stripe on upper leg
      const stripe = new THREE.Mesh(
        new THREE.BoxGeometry(0.145, 0.025, 0.09),
        floodAmberMat
      );
      stripe.position.set(0, 0.37, 0.31);
      stripe.rotation.x = 0.52;
      legPivot.add(stripe);

      // Lower telescoping piston shaft
      const piston = new THREE.Mesh(
        new THREE.CylinderGeometry(0.032, 0.038, 0.42, 7),
        pylonMetalMat
      );
      piston.position.set(0, 0.16, 0.58);
      piston.rotation.x = 0.92;
      legPivot.add(piston);

      // Heavy rectangular anchor footpad
      const pad = new THREE.Mesh(
        new THREE.BoxGeometry(0.24, 0.045, 0.28),
        floodDarkMat
      );
      pad.position.set(0, 0.022, 0.72);
      pad.receiveShadow = true;
      legPivot.add(pad);

      const ankle = new THREE.Mesh(
        new THREE.BoxGeometry(0.12, 0.08, 0.1),
        floodMetalMat
      );
      ankle.position.set(0, 0.07, 0.7);
      legPivot.add(ankle);

      // Upper hydraulic brace up to the mast collar
      const brace = new THREE.Mesh(
        new THREE.CylinderGeometry(0.02, 0.024, 0.62, 6),
        pylonMetalMat
      );
      brace.position.set(0, 0.76, 0.18);
      brace.rotation.x = 0.36;
      legPivot.add(brace);

      tower.add(legPivot);
    }

    // 3. Telescoping 3-Stage Steel Mast + Collars + Cyan Status LED
    const mast1 = new THREE.Mesh(
      new THREE.CylinderGeometry(0.068, 0.076, 0.95, 8),
      floodMetalMat
    );
    mast1.position.y = 0.92;
    mast1.castShadow = true;
    tower.add(mast1);

    const mast2 = new THREE.Mesh(
      new THREE.CylinderGeometry(0.052, 0.058, 0.92, 8),
      floodMetalMat
    );
    mast2.position.y = 1.72;
    mast2.castShadow = true;
    tower.add(mast2);

    const mast3 = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.044, 0.72, 8),
      pylonMetalMat
    );
    mast3.position.y = 2.4;
    mast3.castShadow = true;
    tower.add(mast3);

    for (const [cy, cr] of [
      [1.26, 0.095],
      [2.05, 0.08],
      [2.68, 0.068],
    ]) {
      const collar = new THREE.Mesh(
        new THREE.CylinderGeometry(cr, cr, 0.09, 8),
        floodDarkMat
      );
      collar.position.y = cy;
      tower.add(collar);
    }

    // Junction box on lower mast with glowing cyan power indicator
    const jBox = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.22, 0.12),
      floodDarkMat
    );
    jBox.position.set(0.08, 0.68, 0.1);
    tower.add(jBox);
    const jLed = new THREE.Mesh(
      new THREE.BoxGeometry(0.04, 0.018, 0.01),
      floodCyanLedMat
    );
    jLed.position.set(0.08, 0.74, 0.162);
    tower.add(jLed);

    const mastStatusLed = new THREE.Mesh(
      new THREE.BoxGeometry(0.035, 0.018, 0.012),
      floodCyanLedMat
    );
    mastStatusLed.position.set(0, 1.26, 0.096);
    tower.add(mastStatusLed);

    // Curved braided cable running up the side of the mast
    const mastCableCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.08, 0.79, 0.1),
      new THREE.Vector3(0.11, 1.28, 0.06),
      new THREE.Vector3(0.085, 1.95, 0.04),
      new THREE.Vector3(0.06, 2.55, 0.02),
    ]);
    tower.add(
      new THREE.Mesh(
        new THREE.TubeGeometry(mastCableCurve, 14, 0.013, 5, false),
        floodDarkMat
      )
    );

    // 4. Quad 2x2 Cool-White LED Floodlight Head Assembly (angled steeply downward toward camp ground)
    const headPivot = new THREE.Group();
    headPivot.position.set(0, 2.86, 0);
    headPivot.rotation.x = 1.05; // ~60° downward so housings & beams aim steeply at the ground

    const yokeBar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.045, 0.56, 8),
      floodDarkMat
    );
    yokeBar.rotation.z = Math.PI / 2;
    headPivot.add(yokeBar);

    const centerMount = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.18, 0.14),
      floodMetalMat
    );
    headPivot.add(centerMount);

    for (const [lx, ly, yawOff] of [
      [-0.26, 0.15, 0.14],
      [0.26, 0.15, -0.14],
      [-0.26, -0.13, 0.14],
      [0.26, -0.13, -0.14],
    ]) {
      const lamp = new THREE.Group();
      lamp.position.set(lx, ly, 0.08);
      lamp.rotation.y = yawOff;

      // Armored outer lamp housing
      const housing = new THREE.Mesh(
        new THREE.BoxGeometry(0.38, 0.21, 0.16),
        floodMetalMat
      );
      housing.castShadow = true;
      lamp.add(housing);

      // Rear cooling heatsink fins
      for (let fi = -2; fi <= 2; fi++) {
        const fin = new THREE.Mesh(
          new THREE.BoxGeometry(0.34, 0.016, 0.05),
          floodDarkMat
        );
        fin.position.set(0, fi * 0.036, -0.095);
        lamp.add(fin);
      }

      // Cool-white LED lens face
      const lens = new THREE.Mesh(
        new THREE.PlaneGeometry(0.32, 0.15),
        floodLedMat
      );
      lens.position.set(0, 0, 0.082);
      lamp.add(lens);

      // Soft gradient-faded volumetric light beam cone matching exact housing facing direction
      const beam = new THREE.Mesh(
        new THREE.ConeGeometry(0.62, 2.55, 14, 1, true),
        floodBeamMat
      );
      beam.rotation.x = -Math.PI / 2;
      beam.position.set(0, 0, 1.35);
      lamp.add(beam);

      headPivot.add(lamp);
    }
    tower.add(headPivot);

    // 5. Portable Battery / Generator Pack beside Tripod Base + Power Cable
    const genGroup = new THREE.Group();
    genGroup.position.set(0.46, 0, 0.42);
    genGroup.rotation.y = -0.35;

    const genBody = new THREE.Mesh(
      new THREE.BoxGeometry(0.44, 0.28, 0.26),
      floodDarkMat
    );
    genBody.position.y = 0.14;
    genBody.castShadow = true;
    genGroup.add(genBody);

    const genHandle = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.03, 0.045),
      floodMetalMat
    );
    genHandle.position.set(0, 0.32, 0);
    genGroup.add(genHandle);
    for (const sx of [-0.1, 0.1]) {
      const hPost = new THREE.Mesh(
        new THREE.BoxGeometry(0.03, 0.05, 0.045),
        floodMetalMat
      );
      hPost.position.set(sx, 0.295, 0);
      genGroup.add(hPost);
    }

    // Glowing cyan charge bars + amber accent stripe on generator front
    for (let bi = 0; bi < 4; bi++) {
      const bar = new THREE.Mesh(
        new THREE.BoxGeometry(0.022, 0.055, 0.01),
        floodCyanLedMat
      );
      bar.position.set(0.05 + bi * 0.032, 0.18, 0.132);
      genGroup.add(bar);
    }
    const genStripe = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.02, 0.01),
      floodAmberMat
    );
    genStripe.position.set(-0.1, 0.22, 0.132);
    genGroup.add(genStripe);

    tower.add(genGroup);

    // Curved power cord linking battery pack to lower mast junction box
    const genCable = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.32, 0.12, 0.44),
      new THREE.Vector3(0.18, 0.04, 0.36),
      new THREE.Vector3(0.12, 0.32, 0.22),
      new THREE.Vector3(0.08, 0.58, 0.11),
    ]);
    tower.add(
      new THREE.Mesh(
        new THREE.TubeGeometry(genCable, 12, 0.016, 5, false),
        floodDarkMat
      )
    );

    campGroup.add(tower);
  }

  // H) Tactical Carbon-Frame Camping Chair (next to stove fire)
  const slateFabricMat = new THREE.MeshStandardMaterial({
    color: 0x3a4350,
    roughness: 0.82,
    metalness: 0.12,
    flatShading: true,
  });
  const meshFabricMat = new THREE.MeshStandardMaterial({
    color: 0x252b34,
    roughness: 0.9,
    metalness: 0.08,
    flatShading: true,
  });
  const gunmetalMat = new THREE.MeshStandardMaterial({
    color: 0x6b7480,
    roughness: 0.34,
    metalness: 0.78,
    flatShading: true,
  });
  const carbonPoleMat = new THREE.MeshStandardMaterial({
    color: 0x1e232b,
    roughness: 0.45,
    metalness: 0.42,
    flatShading: true,
  });

  const chairGroup = new THREE.Group();
  chairGroup.position.set(0.18, 0, 7.95);
  chairGroup.rotation.y = Math.atan2(fireX - 0.18, fireZ - 7.95);

  // 4 stabilizing feet + angled corner legs + metal brackets
  const legCorners: [number, number][] = [
    [-0.29, 0.26],
    [0.29, 0.26],
    [-0.27, -0.25],
    [0.27, -0.25],
  ];
  for (const [lx, lz] of legCorners) {
    const foot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.052, 0.038, 8),
      carbonPoleMat
    );
    foot.position.set(lx * 1.08, 0.019, lz * 1.08);
    chairGroup.add(foot);

    const leg = new THREE.Mesh(
      new THREE.CylinderGeometry(0.016, 0.018, 0.48, 6),
      carbonPoleMat
    );
    leg.position.set(lx * 1.02, 0.25, lz * 1.02);
    leg.rotation.z = lx > 0 ? 0.08 : -0.08;
    chairGroup.add(leg);

    const joint = new THREE.Mesh(
      new THREE.BoxGeometry(0.048, 0.046, 0.048),
      gunmetalMat
    );
    joint.position.set(lx, 0.46, lz);
    chairGroup.add(joint);
  }

  // Front & side X-brace folding struts with central gunmetal pivot plates
  const makeXBrace = (
    p1: [number, number, number],
    p2: [number, number, number],
    center: [number, number, number]
  ) => {
    for (const [a, b] of [
      [p1, p2],
      [
        [p2[0], p1[1], p2[2]],
        [p1[0], p2[1], p1[2]],
      ],
    ]) {
      const va = new THREE.Vector3(...a);
      const vb = new THREE.Vector3(...b);
      const len = va.distanceTo(vb);
      const strut = new THREE.Mesh(
        new THREE.CylinderGeometry(0.012, 0.012, len, 6),
        carbonPoleMat
      );
      strut.position.copy(va).add(vb).multiplyScalar(0.5);
      strut.quaternion.setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        vb.clone().sub(va).normalize()
      );
      chairGroup.add(strut);
    }
    const hub = new THREE.Mesh(
      new THREE.BoxGeometry(0.055, 0.04, 0.055),
      gunmetalMat
    );
    hub.position.set(...center);
    chairGroup.add(hub);
  };
  makeXBrace([-0.28, 0.08, 0.27], [0.28, 0.44, 0.27], [0, 0.26, 0.27]);
  makeXBrace([-0.29, 0.08, -0.24], [-0.29, 0.44, 0.25], [-0.29, 0.26, 0]);
  makeXBrace([0.29, 0.08, -0.24], [0.29, 0.44, 0.25], [0.29, 0.26, 0]);

  // Seat cushion + breathable dark mesh center + cyan edge trim
  const seatBase = new THREE.Mesh(
    new THREE.BoxGeometry(0.58, 0.048, 0.52),
    slateFabricMat
  );
  seatBase.position.set(0, 0.47, 0.01);
  seatBase.rotation.x = -0.06;
  seatBase.castShadow = true;
  chairGroup.add(seatBase);

  const seatMeshPanel = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.054, 0.38),
    meshFabricMat
  );
  seatMeshPanel.position.set(0, 0.474, 0.03);
  seatMeshPanel.rotation.x = -0.06;
  chairGroup.add(seatMeshPanel);

  for (const sx of [-0.21, 0.21]) {
    const trim = new THREE.Mesh(
      new THREE.BoxGeometry(0.014, 0.012, 0.36),
      holoBrightMat
    );
    trim.position.set(sx, 0.498, 0.02);
    trim.rotation.x = -0.06;
    chairGroup.add(trim);
  }

  // Reclined padded tactical backrest + cyan piping strips
  const backGroup = new THREE.Group();
  backGroup.position.set(0, 0.48, -0.24);
  backGroup.rotation.x = -0.22;

  for (const bx of [-0.28, 0.28]) {
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.015, 0.016, 0.62, 6),
      carbonPoleMat
    );
    pole.position.set(bx, 0.31, -0.02);
    backGroup.add(pole);
  }
  const backFabric = new THREE.Mesh(
    new THREE.BoxGeometry(0.56, 0.6, 0.055),
    slateFabricMat
  );
  backFabric.position.set(0, 0.33, 0);
  backFabric.castShadow = true;
  backGroup.add(backFabric);

  const backMeshCenter = new THREE.Mesh(
    new THREE.BoxGeometry(0.38, 0.38, 0.062),
    meshFabricMat
  );
  backMeshCenter.position.set(0, 0.31, 0.004);
  backGroup.add(backMeshCenter);

  const headrest = new THREE.Mesh(
    new THREE.BoxGeometry(0.52, 0.14, 0.075),
    slateFabricMat
  );
  headrest.position.set(0, 0.56, 0.01);
  backGroup.add(headrest);

  for (const px of [-0.19, 0.19]) {
    const pipe = new THREE.Mesh(
      new THREE.BoxGeometry(0.012, 0.26, 0.066),
      holoBrightMat
    );
    pipe.position.set(px, 0.33, 0.005);
    backGroup.add(pipe);
  }
  chairGroup.add(backGroup);

  // Padded armrests, left side utility pocket & right cup-holder
  for (const ax of [-0.31, 0.31]) {
    const armSupport = new THREE.Mesh(
      new THREE.CylinderGeometry(0.014, 0.014, 0.22, 6),
      carbonPoleMat
    );
    armSupport.position.set(ax, 0.58, 0.21);
    chairGroup.add(armSupport);

    const armPad = new THREE.Mesh(
      new THREE.BoxGeometry(0.11, 0.04, 0.44),
      slateFabricMat
    );
    armPad.position.set(ax, 0.69, 0.03);
    armPad.castShadow = true;
    chairGroup.add(armPad);

    const hinge = new THREE.Mesh(
      new THREE.BoxGeometry(0.04, 0.05, 0.06),
      gunmetalMat
    );
    hinge.position.set(ax, 0.68, -0.2);
    chairGroup.add(hinge);
  }
  // Side pocket on left arm
  const armPocket = new THREE.Mesh(
    new THREE.BoxGeometry(0.05, 0.14, 0.17),
    meshFabricMat
  );
  armPocket.position.set(-0.34, 0.6, 0.06);
  chairGroup.add(armPocket);
  // Cup-holder on right arm front
  const cupHolder = new THREE.Mesh(
    new THREE.CylinderGeometry(0.052, 0.044, 0.11, 10),
    meshFabricMat
  );
  cupHolder.position.set(0.32, 0.64, 0.2);
  chairGroup.add(cupHolder);
  const cupRim = new THREE.Mesh(
    new THREE.TorusGeometry(0.05, 0.008, 6, 12),
    gunmetalMat
  );
  cupRim.rotation.x = Math.PI / 2;
  cupRim.position.set(0.32, 0.71, 0.2);
  chairGroup.add(cupRim);

  campGroup.add(chairGroup);

  // I) Cryogenic Field Cooler (-18°C Digital Display & Overhead Metal Bail Handle)
  const coolerGroup = new THREE.Group();
  coolerGroup.position.set(1.18, 0, 8.05);
  coolerGroup.rotation.y = 2.68;

  const coolerBody = new THREE.Mesh(
    new THREE.BoxGeometry(0.66, 0.44, 0.46),
    slateFabricMat
  );
  coolerBody.position.y = 0.24;
  coolerBody.castShadow = true;
  coolerBody.receiveShadow = true;
  coolerGroup.add(coolerBody);

  const coolerLid = new THREE.Mesh(
    new THREE.BoxGeometry(0.68, 0.09, 0.48),
    slateFabricMat
  );
  coolerLid.position.y = 0.48;
  coolerLid.castShadow = true;
  coolerGroup.add(coolerLid);

  // Gunmetal corner armor bumpers
  for (const bx of [-0.31, 0.31]) {
    for (const bz of [-0.21, 0.21]) {
      const topBumper = new THREE.Mesh(
        new THREE.BoxGeometry(0.085, 0.095, 0.085),
        gunmetalMat
      );
      topBumper.position.set(bx, 0.48, bz);
      coolerGroup.add(topBumper);

      const botBumper = new THREE.Mesh(
        new THREE.BoxGeometry(0.085, 0.075, 0.085),
        gunmetalMat
      );
      botBumper.position.set(bx, 0.04, bz);
      coolerGroup.add(botBumper);
    }
  }

  // Twin metal compression latches + cyan OLED -18°C front readout
  for (const lx of [-0.18, 0.18]) {
    const latch = new THREE.Mesh(
      new THREE.BoxGeometry(0.055, 0.13, 0.04),
      gunmetalMat
    );
    latch.position.set(lx, 0.42, 0.24);
    coolerGroup.add(latch);
  }
  const coolerScreenTex = createCoolerDisplayTexture();
  const coolerScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.24, 0.12),
    new THREE.MeshBasicMaterial({ map: coolerScreenTex })
  );
  coolerScreen.position.set(0, 0.34, 0.236);
  coolerGroup.add(coolerScreen);

  // Front mesh vent intakes & vertical cyan status LEDs
  for (const vx of [-0.17, 0.17]) {
    const vent = new THREE.Mesh(
      new THREE.BoxGeometry(0.11, 0.14, 0.02),
      meshFabricMat
    );
    vent.position.set(vx, 0.17, 0.232);
    coolerGroup.add(vent);
  }
  for (const cx of [-0.29, 0.29]) {
    const led = new THREE.Mesh(
      new THREE.BoxGeometry(0.015, 0.11, 0.025),
      holoBrightMat
    );
    led.position.set(cx, 0.21, 0.232);
    coolerGroup.add(led);
  }

  // Articulated overhead metal bail handle with textured grip
  for (const hx of [-0.345, 0.345]) {
    const arm = new THREE.Mesh(
      new THREE.BoxGeometry(0.036, 0.32, 0.055),
      gunmetalMat
    );
    arm.position.set(hx, 0.56, 0);
    coolerGroup.add(arm);
  }
  const topBar = new THREE.Mesh(
    new THREE.BoxGeometry(0.72, 0.042, 0.055),
    gunmetalMat
  );
  topBar.position.y = 0.71;
  coolerGroup.add(topBar);
  const gripPad = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.054, 0.068),
    carbonPoleMat
  );
  gripPad.position.y = 0.71;
  coolerGroup.add(gripPad);

  campGroup.add(coolerGroup);

  const campBeacon = new THREE.PointLight(0xffbe66, 2.5, 32, 1.3);
  campBeacon.position.set(OUTPOST_POS.x, campY + 3.2, OUTPOST_POS.z + 2.2);
  scene.add(campBeacon);
  campGroup.name = 'CampOutpost';
  scene.add(campGroup);

  // Track all 6 discoverable field outpost camps (exact coordinates match flattened plateaus in terrain.ts)
  const extraCamps: { id: string; name: string; x: number; z: number }[] = EXTRA_CAMP_SPECS.map(
    (spec) => ({ id: spec.id, name: spec.name, x: spec.x, z: spec.z })
  );
  const isNearAnyExtraCamp = (x: number, z: number, minDist: number): boolean => {
    const minSq = minDist * minDist;
    for (let i = 0; i < extraCamps.length; i++) {
      const ec = extraCamps[i];
      const dx = x - ec.x;
      const dz = z - ec.z;
      if (dx * dx + dz * dz < minSq) return true;
    }
    return false;
  };

  // Camp Outpost Prop Colliders (fence pylons, barrier walls, table, crates, weapon rack, radar, firepit, cooler, cot, desk, chair)
  const chairYaw = chairGroup.rotation.y;
  const chairWorldX = OUTPOST_POS.x + 0.18;
  const chairWorldZ = OUTPOST_POS.z + 7.95;
  const campChair = {
    x: chairWorldX,
    z: chairWorldZ,
    yaw: chairYaw,
    standX: chairWorldX + Math.sin(chairYaw) * 0.82,
    standZ: chairWorldZ + Math.cos(chairYaw) * 0.82,
  };

  const campBoxColliders: CampBoxCollider[] = [
    // Holographic terrain map table
    { x: OUTPOST_POS.x - 6.55, z: OUTPOST_POS.z + 3.95, halfW: 1.15, halfD: 0.72, yaw: 1.05 },
    // Weapon rack
    { x: OUTPOST_POS.x + 6.85, z: OUTPOST_POS.z + 2.65, halfW: 0.94, halfD: 0.34, yaw: -1.18 },
    // Stacked & perimeter armored military crates
    { x: OUTPOST_POS.x - 4.85, z: OUTPOST_POS.z + 6.25, halfW: 0.68, halfD: 0.4, yaw: 0.65 },
    { x: OUTPOST_POS.x - 2.65, z: OUTPOST_POS.z + 7.45, halfW: 0.56, halfD: 0.35, yaw: 0.35 },
    { x: OUTPOST_POS.x + 5.45, z: OUTPOST_POS.z + 5.65, halfW: 0.58, halfD: 0.37, yaw: -0.78 },
    // Satellite radar comms relay chassis
    { x: OUTPOST_POS.x - 7.35, z: OUTPOST_POS.z + 0.25, halfW: 0.56, halfD: 0.42, yaw: 1.48 },
    // Cryogenic -18°C field cooler
    { x: OUTPOST_POS.x + 1.18, z: OUTPOST_POS.z + 8.05, halfW: 0.35, halfD: 0.25, yaw: 2.68 },
    // Interior tent sleeping cot & desk crate
    { x: OUTPOST_POS.x - 1.55, z: OUTPOST_POS.z - 0.85, halfW: 0.49, halfD: 1.04, yaw: 0.32 },
    { x: OUTPOST_POS.x + 1.42, z: OUTPOST_POS.z - 1.25, halfW: 0.56, halfD: 0.35, yaw: -0.45 },
    // Tactical camp chair (bypassed only while player is sitting in it)
    { x: chairWorldX, z: chairWorldZ, halfW: 0.32, halfD: 0.3, yaw: chairYaw, isChair: true },
  ];

  const campCircleColliders: { x: number; z: number; radius: number }[] = [
    // Basalt stone-ring campfire pit
    { x: OUTPOST_POS.x + fireX, z: OUTPOST_POS.z + fireZ, radius: 0.84 },
    // Twin floodlight tripod poles
    { x: OUTPOST_POS.x - 6.65, z: OUTPOST_POS.z - 2.15, radius: 0.22 },
    { x: OUTPOST_POS.x + 6.65, z: OUTPOST_POS.z - 2.05, radius: 0.22 },
    // Tent doorway arch support posts
    { x: OUTPOST_POS.x - doorHalfW, z: OUTPOST_POS.z + doorZ, radius: 0.14 },
    { x: OUTPOST_POS.x + doorHalfW, z: OUTPOST_POS.z + doorZ, radius: 0.14 },
    // All 10 perimeter fence emitter pylons
    ...postPositions.map((p) => ({
      x: OUTPOST_POS.x + p.x,
      z: OUTPOST_POS.z + p.z,
      radius: 0.28,
    })),
  ];

  // Attach top stacked crate to bottom crate so both move together under the Digitizer
  if (crateGroups[0] && crateGroups[1]) {
    crateGroups[0].attach(crateGroups[1]);
  }

  // Movable camp props registered with the Digitizer relocation & digital storage tool
  const digitizableProps: DigitizableProp[] = [
    { id: 'map_table', label: 'Holo Map Table', object: mapTableGroup, colliderType: 'box', boxCollider: campBoxColliders[0], baseY: 0, campId: 'main', campOrigin: { x: OUTPOST_POS.x, z: OUTPOST_POS.z }, isHoloDesk: true },
    { id: 'weapon_rack', label: 'Weapon Rack', object: rackGroup, colliderType: 'box', boxCollider: campBoxColliders[1], baseY: 0, campId: 'main', campOrigin: { x: OUTPOST_POS.x, z: OUTPOST_POS.z } },
    { id: 'crate_stack', label: 'Crate Stack', object: crateGroups[0], colliderType: 'box', boxCollider: campBoxColliders[2], baseY: 0.35, campId: 'main', campOrigin: { x: OUTPOST_POS.x, z: OUTPOST_POS.z } },
    { id: 'crate_sw', label: 'Supply Crate (SW)', object: crateGroups[2], colliderType: 'box', boxCollider: campBoxColliders[3], baseY: 0.32, campId: 'main', campOrigin: { x: OUTPOST_POS.x, z: OUTPOST_POS.z } },
    { id: 'crate_se', label: 'Supply Crate (SE)', object: crateGroups[3], colliderType: 'box', boxCollider: campBoxColliders[4], baseY: 0.32, campId: 'main', campOrigin: { x: OUTPOST_POS.x, z: OUTPOST_POS.z } },
    { id: 'radar_relay', label: 'Radar Comms Relay', object: radarGroup, colliderType: 'box', boxCollider: campBoxColliders[5], baseY: 0, campId: 'main', campOrigin: { x: OUTPOST_POS.x, z: OUTPOST_POS.z } },
    { id: 'cooler', label: 'Cryogenic Cooler', object: coolerGroup, colliderType: 'box', boxCollider: campBoxColliders[6], baseY: 0, campId: 'main', campOrigin: { x: OUTPOST_POS.x, z: OUTPOST_POS.z } },
    { id: 'cot', label: 'Tactical Camp Cot', object: cotGroup, colliderType: 'box', boxCollider: campBoxColliders[7], baseY: 0, campId: 'main', campOrigin: { x: OUTPOST_POS.x, z: OUTPOST_POS.z } },
    { id: 'desk', label: 'Field Desk & Lamp', object: deskGroup, colliderType: 'box', boxCollider: campBoxColliders[8], baseY: 0, campId: 'main', campOrigin: { x: OUTPOST_POS.x, z: OUTPOST_POS.z } },
    { id: 'chair', label: 'Tactical Camp Chair', object: chairGroup, colliderType: 'box', boxCollider: campBoxColliders[9], baseY: 0, isChair: true, campId: 'main', campOrigin: { x: OUTPOST_POS.x, z: OUTPOST_POS.z } },
    { id: 'campfire', label: 'Campfire Pit', object: firePitGroup, colliderType: 'circle', circleCollider: campCircleColliders[0], baseY: 0, campId: 'main', campOrigin: { x: OUTPOST_POS.x, z: OUTPOST_POS.z } },
    { id: 'flood_left', label: 'Floodlight Tower L', object: floodTowers[0], colliderType: 'circle', circleCollider: campCircleColliders[1], baseY: 0, campId: 'main', campOrigin: { x: OUTPOST_POS.x, z: OUTPOST_POS.z } },
    { id: 'flood_right', label: 'Floodlight Tower R', object: floodTowers[1], colliderType: 'circle', circleCollider: campCircleColliders[2], baseY: 0, campId: 'main', campOrigin: { x: OUTPOST_POS.x, z: OUTPOST_POS.z } },
    { id: 'tent', label: 'Outpost Tent', object: tentGroup, colliderType: 'circle', baseY: 0, storeable: false, maxRadius: 5.15, isTent: true, doorHalfW, doorZ, campId: 'main', campOrigin: { x: OUTPOST_POS.x, z: OUTPOST_POS.z } },
  ];

  // Tag animated/digitizable nodes so cloned extra camps can wire identical interactivity & animation
  for (const dp of digitizableProps) {
    dp.object.userData.digitizerId = dp.id;
  }
  curtainMesh.userData.tentRole = 'curtain';
  zipTrack.userData.tentRole = 'zip';
  canvasRollHolder.userData.tentRole = 'rollHolder';
  rollMesh.userData.tentRole = 'roll';
  stoveFlame.userData.animRole = 'stoveFlame';
  dishSweepGroup.userData.animRole = 'dishSweep';
  whipBeacon.userData.animRole = 'whipBeacon';

  // Collapse ~943 tiny static camp meshes -> minimal batches per Digitizer prop + static camp perimeter!
  const campAnimSkip = new Set<THREE.Object3D>([
    curtainMesh,
    zipTrack,
    canvasRollHolder,
    dishSweepGroup,
    stoveFlame,
    whipBeacon,
  ]);
  for (const dp of digitizableProps) {
    mergeStaticSubtreeByMaterial(dp.object, campAnimSkip);
  }
  const campRootSkip = new Set<THREE.Object3D>(campAnimSkip);
  for (const dp of digitizableProps) {
    campRootSkip.add(dp.object);
  }
  mergeStaticSubtreeByMaterial(campGroup, campRootSkip);

  // Solid energy barrier fence spans for Base Outpost (skip i === 0 to keep front SE gateway open)
  const campFenceSegments: CampSegmentCollider[] = [];
  for (let i = 1; i < fencePosts; i++) {
    const pA = postPositions[i];
    const pB = postPositions[(i + 1) % fencePosts];
    campFenceSegments.push({
      ax: OUTPOST_POS.x + pA.x,
      az: OUTPOST_POS.z + pA.z,
      bx: OUTPOST_POS.x + pB.x,
      bz: OUTPOST_POS.z + pB.z,
    });
  }

  // Snapshot base camp templates before appending extra camps
  const baseBoxColliders = [...campBoxColliders];
  const baseCircleColliders = [...campCircleColliders];
  const baseFenceSegments = [...campFenceSegments];
  const baseDigitizableProps = [...digitizableProps];

  // Track independent tent door animation rigs & ambient animated sub-parts across all 7 camps
  interface CampTentRig {
    open: boolean;
    anim: number;
    initialized: boolean;
    curtainMesh: THREE.Mesh;
    curtainGeo: THREE.BufferGeometry;
    zipTrack: THREE.Mesh;
    canvasRollHolder: THREE.Group;
    rollMesh: THREE.Mesh;
  }
  const campTentRigs: CampTentRig[] = [
    {
      open: tentFlapsOpen,
      anim: tentFlapAnim,
      initialized: false,
      curtainMesh,
      curtainGeo,
      zipTrack,
      canvasRollHolder,
      rollMesh,
    },
  ];
  const campStoveFlames: THREE.Object3D[] = [stoveFlame];
  const campDishSweeps: THREE.Object3D[] = [dishSweepGroup];
  const campWhipBeacons: THREE.Object3D[] = [whipBeacon];

  const mainTentRig = campTentRigs[0];
  const camps: CampInstance[] = [
    {
      id: 'main',
      name: 'Base Outpost',
      x: OUTPOST_POS.x,
      z: OUTPOST_POS.z,
      y: campY,
      chair: campChair,
      tentPos: { x: OUTPOST_POS.x, z: OUTPOST_POS.z },
      tentDoorPos: { x: OUTPOST_POS.x, z: OUTPOST_POS.z + doorZ },
      tentDoorLeftPost: campCircleColliders[3],
      tentDoorRightPost: campCircleColliders[4],
      setTentFlapsOpen(open: boolean) {
        tentFlapsOpen = open;
        mainTentRig.open = open;
      },
      isTentFlapsOpen() {
        return mainTentRig.open;
      },
    },
  ];

  // Clone the fully detailed & merged Base Outpost onto each of the 6 flattened extra camp plateaus
  // with full collisions, interactive chair/tent/holo-desk, animations & per-camp Digitizer props!
  // (strips cloned PointLights so GPU/FPS stays fast, shares geometries & materials except rolling tent curtain!)
  const extraCampMastGeo = new THREE.CylinderGeometry(0.05, 0.08, 6.4, 6);
  const extraCampOrbGeo = new THREE.SphereGeometry(0.24, 10, 8);
  for (const ec of extraCamps) {
    const ecGroup = campGroup.clone(true);
    ecGroup.name = `ExtraCamp_${ec.id}`;
    const ecY = getTerrainHeight(ec.x, ec.z);
    ecGroup.position.set(ec.x, ecY, ec.z);

    // Collect tagged objects & strip cloned PointLights
    const lightsToRemove: THREE.Object3D[] = [];
    const clonedPropMap = new Map<string, THREE.Object3D>();
    let ecCurtain: THREE.Mesh | null = null;
    let ecZip: THREE.Mesh | null = null;
    let ecRollHolder: THREE.Group | null = null;
    let ecRoll: THREE.Mesh | null = null;

    ecGroup.traverse((obj) => {
      if ((obj as THREE.Light).isLight) {
        lightsToRemove.push(obj);
        return;
      }
      const ud = obj.userData;
      if (ud.digitizerId) clonedPropMap.set(ud.digitizerId as string, obj);
      if (ud.tentRole === 'curtain') ecCurtain = obj as THREE.Mesh;
      else if (ud.tentRole === 'zip') ecZip = obj as THREE.Mesh;
      else if (ud.tentRole === 'rollHolder') ecRollHolder = obj as THREE.Group;
      else if (ud.tentRole === 'roll') ecRoll = obj as THREE.Mesh;
      if (ud.animRole === 'stoveFlame') campStoveFlames.push(obj);
      else if (ud.animRole === 'dishSweep') campDishSweeps.push(obj);
      else if (ud.animRole === 'whipBeacon') campWhipBeacons.push(obj);
    });
    for (const lt of lightsToRemove) {
      lt.parent?.remove(lt);
    }

    // Independent rolling tent door rig (clone curtain geometry so vertex rolling is per-camp!)
    const ecRig: CampTentRig | null =
      ecCurtain && ecZip && ecRollHolder && ecRoll
        ? (() => {
            const cMesh = ecCurtain as THREE.Mesh;
            const clonedGeo = curtainGeo.clone();
            cMesh.geometry = clonedGeo;
            const rig: CampTentRig = {
              open: false,
              anim: 0,
              initialized: false,
              curtainMesh: cMesh,
              curtainGeo: clonedGeo,
              zipTrack: ecZip as THREE.Mesh,
              canvasRollHolder: ecRollHolder as THREE.Group,
              rollMesh: ecRoll as THREE.Mesh,
            };
            campTentRigs.push(rig);
            return rig;
          })()
        : null;

    // Shift all base camp colliders to this camp's world origin
    const dx = ec.x - OUTPOST_POS.x;
    const dz = ec.z - OUTPOST_POS.z;
    const ecBoxColliders = baseBoxColliders.map((b) => ({
      ...b,
      x: b.x + dx,
      z: b.z + dz,
    }));
    const ecCircleColliders = baseCircleColliders.map((c) => ({
      ...c,
      x: c.x + dx,
      z: c.z + dz,
    }));
    const ecFenceSegments = baseFenceSegments.map((s) => ({
      ax: s.ax + dx,
      az: s.az + dz,
      bx: s.bx + dx,
      bz: s.bz + dz,
    }));
    campBoxColliders.push(...ecBoxColliders);
    campCircleColliders.push(...ecCircleColliders);
    campFenceSegments.push(...ecFenceSegments);

    // Register per-camp Digitizer props linked to THIS camp's colliders & origin
    for (const bdp of baseDigitizableProps) {
      const clonedObj = clonedPropMap.get(bdp.id);
      if (!clonedObj) continue;
      const boxIdx = bdp.boxCollider ? baseBoxColliders.indexOf(bdp.boxCollider) : -1;
      const circIdx = bdp.circleCollider ? baseCircleColliders.indexOf(bdp.circleCollider) : -1;
      digitizableProps.push({
        id: `${ec.id}__${bdp.id}`,
        label: `${bdp.label} (${ec.name})`,
        object: clonedObj,
        colliderType: bdp.colliderType,
        boxCollider: boxIdx >= 0 ? ecBoxColliders[boxIdx] : undefined,
        circleCollider: circIdx >= 0 ? ecCircleColliders[circIdx] : undefined,
        baseY: bdp.baseY,
        isChair: bdp.isChair,
        storeable: bdp.storeable,
        maxRadius: bdp.maxRadius,
        isTent: bdp.isTent,
        doorHalfW: bdp.doorHalfW,
        doorZ: bdp.doorZ,
        campId: ec.id,
        campOrigin: { x: ec.x, z: ec.z },
        isHoloDesk: bdp.isHoloDesk,
      });
    }

    // Register full interactive CampInstance metadata
    const ecChair: CampChairState = {
      x: campChair.x + dx,
      z: campChair.z + dz,
      yaw: campChair.yaw,
      standX: campChair.standX + dx,
      standZ: campChair.standZ + dz,
    };
    camps.push({
      id: ec.id,
      name: ec.name,
      x: ec.x,
      z: ec.z,
      y: ecY,
      chair: ecChair,
      tentPos: { x: ec.x, z: ec.z },
      tentDoorPos: { x: ec.x, z: ec.z + doorZ },
      tentDoorLeftPost: ecCircleColliders[3],
      tentDoorRightPost: ecCircleColliders[4],
      setTentFlapsOpen(open: boolean) {
        if (ecRig) ecRig.open = open;
      },
      isTentFlapsOpen() {
        return ecRig ? ecRig.open : false;
      },
    });

    // Subtle cyan beacon mast so undiscovered camps are visible across the horizon
    const mast = new THREE.Mesh(extraCampMastGeo, frameDarkMat);
    mast.position.set(-7.2, 3.2, 4.2);
    ecGroup.add(mast);
    const orb = new THREE.Mesh(extraCampOrbGeo, holoBrightMat);
    orb.position.set(-7.2, 6.5, 4.2);
    ecGroup.add(orb);

    scene.add(ecGroup);
  }

  // 7. Pandora-Style Wind-Swaying Flora & Concealment Bushes
  const floraUniforms: FloraShaderUniforms = {
    uTime: { value: 0 },
    uWindDir: { value: new THREE.Vector2(1, 0) },
    uWindStrength: { value: 1.0 },
    uCameraPos: { value: new THREE.Vector3() },
  };

  // Spatial Chunking Helper (5x5 grid) for zero-quality-loss frustum culling & distance-gated shadows
  const FLORA_GRID = 3;
  const HALF_WORLD = WORLD_SIZE * 0.5;
  const CHUNK_SIZE = WORLD_SIZE / FLORA_GRID;
  const floraChunks: {
    cx: number;
    cz: number;
    radius: number;
    shadowObjects: THREE.Object3D[];
  }[] = [];
  for (let gz = 0; gz < FLORA_GRID; gz++) {
    for (let gx = 0; gx < FLORA_GRID; gx++) {
      floraChunks.push({
        cx: -HALF_WORLD + (gx + 0.5) * CHUNK_SIZE,
        cz: -HALF_WORLD + (gz + 0.5) * CHUNK_SIZE,
        radius: Math.hypot(CHUNK_SIZE * 0.5, CHUNK_SIZE * 0.5) + 18,
        shadowObjects: [],
      });
    }
  }
  const getFloraChunkIndex = (x: number, z: number): number => {
    const gx = THREE.MathUtils.clamp(
      Math.floor((x + HALF_WORLD) / CHUNK_SIZE),
      0,
      FLORA_GRID - 1
    );
    const gz = THREE.MathUtils.clamp(
      Math.floor((z + HALF_WORLD) / CHUNK_SIZE),
      0,
      FLORA_GRID - 1
    );
    return gz * FLORA_GRID + gx;
  };
  const _chunkMat = new THREE.Matrix4();
  const _chunkCol = new THREE.Color();
  const addChunkedInstancedMesh = (
    base: THREE.InstancedMesh,
    wantShadow: boolean
  ): void => {
    const total = base.count;
    if (total <= 0) return;
    const buckets: number[][] = Array.from({ length: FLORA_GRID * FLORA_GRID }, () => []);
    for (let i = 0; i < total; i++) {
      base.getMatrixAt(i, _chunkMat);
      const cell = getFloraChunkIndex(_chunkMat.elements[12], _chunkMat.elements[14]);
      buckets[cell].push(i);
    }
    const hasColor = Boolean(base.instanceColor);
    for (let c = 0; c < buckets.length; c++) {
      const indices = buckets[c];
      if (indices.length === 0) continue;
      const chunkMesh = new THREE.InstancedMesh(
        base.geometry,
        base.material,
        indices.length
      );
      chunkMesh.castShadow = wantShadow;
      chunkMesh.receiveShadow = base.receiveShadow;
      chunkMesh.frustumCulled = true;
      for (let j = 0; j < indices.length; j++) {
        const srcIdx = indices[j];
        base.getMatrixAt(srcIdx, _chunkMat);
        chunkMesh.setMatrixAt(j, _chunkMat);
        if (hasColor) {
          base.getColorAt(srcIdx, _chunkCol);
          chunkMesh.setColorAt(j, _chunkCol);
        }
      }
      chunkMesh.instanceMatrix.needsUpdate = true;
      if (chunkMesh.instanceColor) chunkMesh.instanceColor.needsUpdate = true;
      chunkMesh.computeBoundingSphere();
      scene.add(chunkMesh);
      if (wantShadow) {
        floraChunks[c].shadowObjects.push(chunkMesh);
      }
    }
  };
  let lastShadowGateX = 1e9;
  let lastShadowGateZ = 1e9;

  // A) Tall Bioluminescent Mushroom Trees & Clustered Groves
  const treeCount = 950;
  const trees: TallTree[] = [];
  const solidObstacles: { x: number; z: number; radius: number; kind?: 'rock' | 'flora'; height?: number }[] = [];

  // Flared fibrous stalk profile (rooted bulb -> slender waist -> wide gill flare)
  const stalkProfile = [
    new THREE.Vector2(1.42, 0.0),
    new THREE.Vector2(1.08, 1.4),
    new THREE.Vector2(0.76, 4.2),
    new THREE.Vector2(0.64, 8.8),
    new THREE.Vector2(0.74, 12.6),
    new THREE.Vector2(1.18, 14.4),
    new THREE.Vector2(1.95, 15.25),
  ];
  const trunkGeo = new THREE.LatheGeometry(stalkProfile, 12);

  // Curved domed umbrella cap (rim -> smooth dome -> rounded apex)
  const capProfile = [
    new THREE.Vector2(6.55, 14.65),
    new THREE.Vector2(6.35, 15.35),
    new THREE.Vector2(5.55, 16.45),
    new THREE.Vector2(4.2, 17.55),
    new THREE.Vector2(2.4, 18.45),
    new THREE.Vector2(0.85, 18.92),
    new THREE.Vector2(0.0, 19.05),
  ];
  const capGeo = new THREE.LatheGeometry(capProfile, 12);

  // Glowing radial gill underside connecting stalk flare to cap rim
  const gillProfile = [
    new THREE.Vector2(1.65, 14.75),
    new THREE.Vector2(3.4, 15.15),
    new THREE.Vector2(5.2, 15.05),
    new THREE.Vector2(6.48, 14.65),
  ];
  const gillGeo = new THREE.LatheGeometry(gillProfile, 12);

  // Leaner 7-segment geometry for smaller companion mushrooms (2,850 instances -> ~450k fewer tris!)
  const compTrunkGeo = new THREE.LatheGeometry(stalkProfile, 7);
  const compCapGeo = new THREE.LatheGeometry(capProfile, 7);
  const compGillGeo = new THREE.LatheGeometry(gillProfile, 7);

  const gillTex = createMushroomGillTexture();
  const variantVariants: readonly (0 | 1 | 2)[] = [0, 1, 2];

  const trunkMats = variantVariants.map((v) => {
    const sTex = createMushroomStalkTexture(v);
    return new THREE.MeshStandardMaterial({
      map: sTex,
      emissive: v === 0 ? 0x265496 : v === 1 ? 0x1c4688 : 0x183c6e,
      emissiveMap: sTex,
      emissiveIntensity: v === 1 ? 0.38 : 0.44,
      roughness: 0.72,
      flatShading: false,
    });
  });

  const capMats = variantVariants.map((v) => {
    const cTex = createMushroomCapTexture(v);
    const mat = new THREE.MeshStandardMaterial({
      map: cTex,
      emissive: v === 0 ? 0x2b62d8 : v === 1 ? 0x3b82e8 : 0x1e56a8,
      emissiveMap: cTex,
      emissiveIntensity: v === 0 ? 0.72 : v === 1 ? 0.78 : 0.64,
      roughness: 0.42,
      metalness: 0.08,
      side: THREE.DoubleSide,
    });
    applyFloraWindAndCameraFade(mat, floraUniforms, {
      swayAmount: 0.042,
      fadeNearCamera: false,
    });
    return mat;
  });

  const gillMat = new THREE.MeshStandardMaterial({
    map: gillTex,
    emissive: 0x5ccdff,
    emissiveMap: gillTex,
    emissiveIntensity: 0.96,
    roughness: 0.4,
    side: THREE.DoubleSide,
  });
  applyFloraWindAndCameraFade(gillMat, floraUniforms, {
    swayAmount: 0.042,
    fadeNearCamera: false,
  });

  const stalkInstanceToTree: TallTree[][] = [[], [], []];
  const perVariantTreeMax = Math.ceil(treeCount / 3) + 4;
  const trunkInsts = variantVariants.map((v) => {
    const inst = new THREE.InstancedMesh(trunkGeo, trunkMats[v], perVariantTreeMax);
    inst.castShadow = true;
    inst.receiveShadow = true;
    inst.userData = { isStalk: true, variantIdx: v };
    return inst;
  });
  const capInsts = variantVariants.map((v) => {
    const inst = new THREE.InstancedMesh(capGeo, capMats[v], perVariantTreeMax);
    inst.castShadow = true;
    inst.userData = { isCapOrCanopy: true };
    return inst;
  });
  const gillInst = new THREE.InstancedMesh(gillGeo, gillMat, treeCount);
  gillInst.userData = { isCapOrCanopy: true };

  // Companion medium/small mushrooms clustered around tree bases (grouped by texture variant, 7-seg LOD geometry)
  const companionMax = treeCount * 3;
  const perVariantCompMax = Math.ceil(companionMax / 3) + 8;
  const compStalkInsts = variantVariants.map((v) => {
    const inst = new THREE.InstancedMesh(compTrunkGeo, trunkMats[v], perVariantCompMax);
    inst.castShadow = false;
    inst.userData = { isCapOrCanopy: true };
    return inst;
  });
  const compCapInsts = variantVariants.map((v) => {
    const inst = new THREE.InstancedMesh(compCapGeo, capMats[v], perVariantCompMax);
    inst.castShadow = false;
    inst.userData = { isCapOrCanopy: true };
    return inst;
  });
  const compGillInst = new THREE.InstancedMesh(compGillGeo, gillMat, companionMax);
  compGillInst.userData = { isCapOrCanopy: true };

  const treePlacementMeshes: THREE.Object3D[] = [
    ...trunkInsts,
    ...capInsts,
    gillInst,
    ...compStalkInsts,
    ...compCapInsts,
    compGillInst,
  ];

  const dummy = new THREE.Object3D();
  const compDummy = new THREE.Object3D();
  const capColor = new THREE.Color();
  const gillColor = new THREE.Color();
  const stalkColor = new THREE.Color();
  // Strictly blue / dark-blue hue & tone spectrum across forest groves
  const bluePalette = [
    { cap: 0x62b4ff, gill: 0x8ae2ff, stalk: 0x7cb4eb }, // Bright Cerulean Blue
    { cap: 0x3b80ed, gill: 0x6ecaff, stalk: 0x6898d8 }, // Royal Cobalt Blue
    { cap: 0x2658bd, gill: 0x52aff2, stalk: 0x537ab8 }, // Deep Sapphire Blue
    { cap: 0x1d3f8f, gill: 0x4393db, stalk: 0x46639c }, // Abyssal Midnight Navy
    { cap: 0x489fe6, gill: 0x7ad6ff, stalk: 0x6ea6d6 }, // Cool Storm Blue
    { cap: 0x2a66cc, gill: 0x5fb8f5, stalk: 0x5a84c2 }, // Twilight Ocean Blue
    { cap: 0x173473, gill: 0x3882c9, stalk: 0x3f588c }, // Dark Prussian Blue
    { cap: 0x52a6eb, gill: 0x8be4ff, stalk: 0x74b2de }, // Glacial Ice-Blue
  ];
  let tPlaced = 0;
  let cPlaced = 0;
  const tVariantCounts = [0, 0, 0];
  const cVariantCounts = [0, 0, 0];

  const tryPlaceTree = (x: number, z: number, scMin: number, scMax: number): boolean => {
    if (tPlaced >= treeCount) return false;
    if (Math.hypot(x - OUTPOST_POS.x, z - OUTPOST_POS.z) < 18) return false;
    if (isNearAnyExtraCamp(x, z, 18)) return false;
    const y = getTerrainHeight(x, z);
    if (y < WATER_LEVEL + 0.85) return false;
    // Avoid spawning right on top of another tree
    for (const existing of trees) {
      if (Math.hypot(existing.x - x, existing.z - z) < 9.5) return false;
    }

    const vIdx = tPlaced % 3;
    const vSlot = tVariantCounts[vIdx];
    if (vSlot >= perVariantTreeMax) return false;

    const sc = scMin + rand() * (scMax - scMin);
    const heightScale = sc * (0.92 + rand() * 0.28);
    const rotX = (rand() - 0.5) * 0.06;
    const rotY = rand() * Math.PI * 2;
    const rotZ = (rand() - 0.5) * 0.06;
    dummy.position.set(x, y - 0.35, z);
    dummy.rotation.set(rotX, rotY, rotZ);
    dummy.scale.set(sc, heightScale, sc);
    dummy.updateMatrix();
    trunkInsts[vIdx].setMatrixAt(vSlot, dummy.matrix);
    capInsts[vIdx].setMatrixAt(vSlot, dummy.matrix);
    gillInst.setMatrixAt(tPlaced, dummy.matrix);

    const pal = bluePalette[Math.floor(rand() * bluePalette.length)];
    const toneScale = 0.82 + rand() * 0.34;
    capColor.setHex(pal.cap).multiplyScalar(toneScale);
    gillColor.setHex(pal.gill).multiplyScalar(0.86 + rand() * 0.26);
    stalkColor.setHex(pal.stalk).multiplyScalar(0.85 + rand() * 0.3);
    trunkInsts[vIdx].setColorAt(vSlot, stalkColor);
    capInsts[vIdx].setColorAt(vSlot, capColor);
    gillInst.setColorAt(tPlaced, gillColor);
    tVariantCounts[vIdx]++;

    // Spawn 2-3 companion mushrooms sprouting around the giant stalk base
    const clusterCount = 2 + (tPlaced % 2);
    for (let k = 0; k < clusterCount && cPlaced < companionMax; k++) {
      const cvIdx = (vIdx + k) % 3;
      const cvSlot = cVariantCounts[cvIdx];
      if (cvSlot >= perVariantCompMax) continue;

      const ang = rand() * Math.PI * 2;
      const offsetDist = (1.6 + rand() * 2.4) * sc;
      const cx = x + Math.cos(ang) * offsetDist;
      const cz = z + Math.sin(ang) * offsetDist;
      const cy = getTerrainHeight(cx, cz);
      const cSc = sc * (0.2 + rand() * 0.24);
      const cH = cSc * (0.75 + rand() * 0.55);

      compDummy.position.set(cx, cy - 0.15, cz);
      // Lean gracefully outward from main cluster center
      compDummy.rotation.set(
        Math.sin(ang) * (0.08 + rand() * 0.14),
        rand() * Math.PI * 2,
        -Math.cos(ang) * (0.08 + rand() * 0.14)
      );
      compDummy.scale.set(cSc, cH, cSc);
      compDummy.updateMatrix();
      compStalkInsts[cvIdx].setMatrixAt(cvSlot, compDummy.matrix);
      compCapInsts[cvIdx].setMatrixAt(cvSlot, compDummy.matrix);
      compGillInst.setMatrixAt(cPlaced, compDummy.matrix);

      const cPal = bluePalette[Math.floor(rand() * bluePalette.length)];
      const cTone = 0.78 + rand() * 0.36;
      capColor.setHex(cPal.cap).multiplyScalar(cTone);
      gillColor.setHex(cPal.gill).multiplyScalar(0.84 + rand() * 0.26);
      stalkColor.setHex(cPal.stalk).multiplyScalar(0.85 + rand() * 0.3);
      compStalkInsts[cvIdx].setColorAt(cvSlot, stalkColor);
      compCapInsts[cvIdx].setColorAt(cvSlot, capColor);
      compGillInst.setColorAt(cPlaced, gillColor);
      cVariantCounts[cvIdx]++;
      cPlaced++;
    }

    const totalHeight = 19.0 * heightScale;
    const standHeight = THREE.MathUtils.clamp(6.8 * heightScale, 5.4, 9.2);
    const maxStalkHeight = 12.4 * heightScale;
    const treeObj: TallTree = {
      id: `tree-${tPlaced}`,
      x,
      y,
      z,
      rotX,
      rotY,
      rotZ,
      scale: sc,
      heightScale,
      trunkRadius: 0.74 * sc,
      standHeight,
      maxStalkHeight,
      totalHeight,
    };
    stalkInstanceToTree[vIdx][vSlot] = treeObj;
    trees.push(treeObj);
    solidObstacles.push({ x, z, radius: 0.74 * sc, kind: 'flora', height: 15 * sc });
    tPlaced++;
    return true;
  };

  // Place a few landmark tall trees near the Outpost perimeter and need zones
  const landmarkAngles = [0.3, 1.8, 3.3, 4.9];
  for (const ang of landmarkAngles) {
    tryPlaceTree(
      OUTPOST_POS.x + Math.cos(ang) * 26,
      OUTPOST_POS.z + Math.sin(ang) * 26,
      0.98,
      1.25
    );
  }

  for (let attempt = 0; attempt < 4500 && tPlaced < treeCount; attempt++) {
    const x = (rand() - 0.5) * (WORLD_SIZE - 140);
    const z = (rand() - 0.5) * (WORLD_SIZE - 140);
    tryPlaceTree(x, z, 0.9, 1.45);
  }
  for (let v = 0; v < 3; v++) {
    trunkInsts[v].count = tVariantCounts[v];
    capInsts[v].count = tVariantCounts[v];
    trunkInsts[v].instanceMatrix.needsUpdate = true;
    capInsts[v].instanceMatrix.needsUpdate = true;
    if (trunkInsts[v].instanceColor) trunkInsts[v].instanceColor!.needsUpdate = true;
    if (capInsts[v].instanceColor) capInsts[v].instanceColor!.needsUpdate = true;
    addChunkedInstancedMesh(trunkInsts[v], true);
    addChunkedInstancedMesh(capInsts[v], true);

    compStalkInsts[v].castShadow = false;
    compCapInsts[v].castShadow = false;
    compStalkInsts[v].count = cVariantCounts[v];
    compCapInsts[v].count = cVariantCounts[v];
    compStalkInsts[v].instanceMatrix.needsUpdate = true;
    compCapInsts[v].instanceMatrix.needsUpdate = true;
    if (compStalkInsts[v].instanceColor) compStalkInsts[v].instanceColor!.needsUpdate = true;
    if (compCapInsts[v].instanceColor) compCapInsts[v].instanceColor!.needsUpdate = true;
    addChunkedInstancedMesh(compStalkInsts[v], false);
    addChunkedInstancedMesh(compCapInsts[v], false);
  }
  gillInst.count = tPlaced;
  gillInst.instanceMatrix.needsUpdate = true;
  if (gillInst.instanceColor) gillInst.instanceColor.needsUpdate = true;
  addChunkedInstancedMesh(gillInst, false);

  compGillInst.count = cPlaced;
  compGillInst.instanceMatrix.needsUpdate = true;
  if (compGillInst.instanceColor) compGillInst.instanceColor.needsUpdate = true;
  addChunkedInstancedMesh(compGillInst, false);

  // A2) Myco-Canopy Gnarled Trees (4 color/form variations, strictly spaced away from Giant Mushrooms)
  const canopyPalette: { bark: number; cap: number; leaf: number; vein: number }[] = [
    { bark: 0x3b3338, cap: 0x5d4fa8, leaf: 0x1d4d6b, vein: 0x38bdf8 }, // Violet-Indigo & Cyan
    { bark: 0x2f303b, cap: 0x3b6ea5, leaf: 0x2d245e, vein: 0xa855f7 }, // Cerulean-Violet
    { bark: 0x383232, cap: 0x6b3fa0, leaf: 0x1a5c5c, vein: 0x5eead4 }, // Amethyst-Teal
    { bark: 0x2c2934, cap: 0x28568f, leaf: 0x45225c, vein: 0x7dd3fc }, // Abyssal Blue-Plum
  ];

  const makeMycoTreeVariant = (variantIdx: number): THREE.Group => {
    const pal = canopyPalette[variantIdx % canopyPalette.length];
    const g = new THREE.Group();

    const barkMat = new THREE.MeshStandardMaterial({
      color: pal.bark,
      emissive: pal.bark,
      emissiveIntensity: 0.14,
      roughness: 0.9,
      metalness: 0.05,
      flatShading: true,
    });
    // Use identical swayAmount across trunk, foliage & caps so every part moves together without separating!
    applyFloraWindAndCameraFade(barkMat, floraUniforms, {
      swayAmount: 0.12,
      fadeNearCamera: false,
    });
    const veinMat = new THREE.MeshBasicMaterial({ color: pal.vein });
    const leafMat = new THREE.MeshStandardMaterial({
      color: pal.leaf,
      emissive: pal.leaf,
      emissiveIntensity: 0.38,
      roughness: 0.72,
      side: THREE.DoubleSide,
      flatShading: true,
    });
    applyFloraWindAndCameraFade(leafMat, floraUniforms, {
      swayAmount: 0.12,
      fadeNearCamera: false,
    });
    const capMat = new THREE.MeshStandardMaterial({
      color: pal.cap,
      emissive: pal.vein,
      emissiveIntensity: 0.42,
      roughness: 0.48,
      side: THREE.DoubleSide,
      flatShading: true,
    });
    applyFloraWindAndCameraFade(capMat, floraUniforms, {
      swayAmount: 0.12,
      fadeNearCamera: false,
    });
    const gillMat = new THREE.MeshStandardMaterial({
      color: pal.vein,
      emissive: pal.vein,
      emissiveIntensity: 0.72,
      roughness: 0.6,
      transparent: true,
      opacity: 0.62,
      side: THREE.DoubleSide,
    });
    applyFloraWindAndCameraFade(gillMat, floraUniforms, {
      swayAmount: 0.12,
      fadeNearCamera: false,
    });
    const tendrilMat = new THREE.MeshStandardMaterial({
      color: pal.vein,
      emissive: pal.vein,
      emissiveIntensity: 0.75,
      transparent: true,
      opacity: 0.72,
    });
    applyFloraWindAndCameraFade(tendrilMat, floraUniforms, {
      swayAmount: 0.12,
      fadeNearCamera: false,
    });

    // Flared buttress roots (5 gnarled sweeping roots)
    const rootCount = 5 + (variantIdx % 2);
    for (let r = 0; r < rootCount; r++) {
      const ang = (r / rootCount) * Math.PI * 2 + variantIdx * 0.4;
      const rootCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(Math.cos(ang) * 0.5, 2.2, Math.sin(ang) * 0.5),
        new THREE.Vector3(Math.cos(ang) * 1.65, 0.85, Math.sin(ang) * 1.65),
        new THREE.Vector3(Math.cos(ang) * 2.9, 0.05, Math.sin(ang) * 2.9),
      ]);
      const rMesh = new THREE.Mesh(
        new THREE.TubeGeometry(rootCurve, 7, 0.34, 6, false),
        barkMat
      );
      rMesh.castShadow = true;
      rMesh.receiveShadow = true;
      g.add(rMesh);
    }

    // Gnarled slightly twisted trunk
    const twistX = (variantIdx % 2 === 0 ? 1 : -1) * 0.48;
    const twistZ = (variantIdx < 2 ? -1 : 1) * 0.32;
    const trunkCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(twistX * 0.45, 2.6, twistZ * 0.3),
      new THREE.Vector3(-twistX * 0.25, 5.4, twistZ * 0.6),
      new THREE.Vector3(twistX * 0.2, 8.2, -twistZ * 0.25),
    ]);
    const trunkMesh = new THREE.Mesh(
      new THREE.TubeGeometry(trunkCurve, 10, 0.82, 8, false),
      barkMat
    );
    trunkMesh.castShadow = true;
    trunkMesh.receiveShadow = true;
    g.add(trunkMesh);

    // Spiral glowing cyan/violet bark vein fissures along trunk (using swaying tendrilMat so veins stay glued!)
    for (let v = 0; v < 2; v++) {
      const vPts: THREE.Vector3[] = [];
      for (let s = 0; s <= 10; s++) {
        const u = s / 10;
        const p = trunkCurve.getPoint(u);
        const a = u * 4.2 + v * Math.PI + variantIdx;
        vPts.push(new THREE.Vector3(p.x + Math.cos(a) * 0.86, p.y, p.z + Math.sin(a) * 0.86));
      }
      const veinCurve = new THREE.CatmullRomCurve3(vPts);
      g.add(new THREE.Mesh(new THREE.TubeGeometry(veinCurve, 10, 0.045, 4, false), tendrilMat));
    }

    // Small sprouting fungal shelf clusters on lower/mid trunk
    for (let m = 0; m < 4; m++) {
      const ma = m * 1.7 + variantIdx;
      const my = 1.6 + m * 1.15;
      const mp = trunkCurve.getPoint(my / 8.2);
      const smCap = new THREE.Mesh(
        new THREE.SphereGeometry(0.32 + (m % 2) * 0.12, 8, 5, 0, Math.PI * 2, 0, Math.PI * 0.55),
        capMat
      );
      smCap.position.set(mp.x + Math.cos(ma) * 0.92, my, mp.z + Math.sin(ma) * 0.92);
      smCap.scale.set(1.0, 0.55, 1.0);
      g.add(smCap);
    }

    // Horizontal gnarled perch branches for small Veil-Wing gliders to land & sleep on
    for (let pb = 0; pb < 2; pb++) {
      const pa = pb * Math.PI + variantIdx * 0.9 + 0.4;
      const py = 5.4 + pb * 1.35;
      const pBase = trunkCurve.getPoint(Math.min(0.95, py / 8.2));
      const pTip = new THREE.Vector3(
        pBase.x + Math.cos(pa) * 2.15,
        py + 0.18,
        pBase.z + Math.sin(pa) * 2.15
      );
      const pMid = new THREE.Vector3(
        pBase.x + Math.cos(pa) * 1.15,
        py - 0.08,
        pBase.z + Math.sin(pa) * 1.15
      );
      const perchGeo = new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(pBase.x, py, pBase.z),
          pMid,
          pTip,
        ]),
        4,
        0.13,
        4,
        false
      );
      g.add(new THREE.Mesh(perchGeo, barkMat));
    }

    // Spreading forked primary branches + lush canopy of mushroom caps, fronds & hanging tendrils
    const branchCount = 5 + (variantIdx % 2);
    const crownBase = trunkCurve.getPoint(1);
    for (let b = 0; b < branchCount; b++) {
      const ba = (b / branchCount) * Math.PI * 2 + variantIdx * 0.55;
      const reach = 4.2 + (b % 2) * 1.3;
      const tipY = 10.6 + (b % 3) * 1.15;
      const tip = new THREE.Vector3(
        crownBase.x + Math.cos(ba) * reach,
        tipY,
        crownBase.z + Math.sin(ba) * reach
      );
      const mid = new THREE.Vector3(
        crownBase.x + Math.cos(ba) * (reach * 0.52),
        9.1 + (b % 2) * 0.7,
        crownBase.z + Math.sin(ba) * (reach * 0.52)
      );
      const brCurve = new THREE.CatmullRomCurve3([crownBase, mid, tip]);
      const brMesh = new THREE.Mesh(
        new THREE.TubeGeometry(brCurve, 5, 0.28, 5, false),
        barkMat
      );
      brMesh.castShadow = true;
      g.add(brMesh);

      // Large glowing mushroom cap perched at branch tip
      const capR = 1.35 + (b % 2) * 0.45;
      const topCap = new THREE.Mesh(
        new THREE.SphereGeometry(capR, 6, 4, 0, Math.PI * 2, 0, Math.PI * 0.56),
        capMat
      );
      topCap.position.set(tip.x, tip.y + 0.12, tip.z);
      topCap.scale.set(1.0, 0.48, 1.0);
      topCap.castShadow = true;
      g.add(topCap);

      // Underside glow rim (uses swaying gillMat so it stays locked to the cap!)
      const gillDisc = new THREE.Mesh(
        new THREE.CircleGeometry(capR * 0.9, 6),
        gillMat
      );
      gillDisc.rotation.x = Math.PI / 2;
      gillDisc.position.set(tip.x, tip.y + 0.1, tip.z);
      g.add(gillDisc);

      // Burst of fern/frond foliage blades surrounding the branch tip
      for (let f = 0; f < 5; f++) {
        const fa = (f / 5) * Math.PI * 2 + b * 0.7;
        const frond = new THREE.Mesh(
          new THREE.ConeGeometry(0.65, 2.55, 4),
          leafMat
        );
        frond.scale.set(0.32, 1.0, 1.0);
        frond.position.set(
          tip.x + Math.cos(fa) * 1.15,
          tip.y - 0.15,
          tip.z + Math.sin(fa) * 1.15
        );
        frond.rotation.z = Math.cos(fa) * -1.05;
        frond.rotation.x = Math.sin(fa) * 1.05;
        g.add(frond);
      }

      // Hanging glowing tendrils dangling below branch tips (mesh tubes sway identically with the branch!)
      for (let td = 0; td < 2; td++) {
        const ta = ba + (td === 0 ? -0.45 : 0.45);
        const len = 2.0 + (b % 2) * 0.9;
        const tx = tip.x + Math.cos(ta) * 0.8;
        const tz = tip.z + Math.sin(ta) * 0.8;
        const tdCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(tx, tip.y - 0.05, tz),
          new THREE.Vector3(tx + Math.sin(ta) * 0.25, tip.y - len * 0.55, tz),
          new THREE.Vector3(tx, tip.y - len, tz),
        ]);
        g.add(new THREE.Mesh(new THREE.TubeGeometry(tdCurve, 3, 0.032, 3, false), tendrilMat));
      }
    }

    // Central apex leader trunk connecting crownBase directly up into the center canopy cap
    const apexCurve = new THREE.CatmullRomCurve3([
      crownBase.clone(),
      new THREE.Vector3(crownBase.x + twistX * 0.2, 10.4, crownBase.z - twistZ * 0.15),
      new THREE.Vector3(crownBase.x, 12.62, crownBase.z),
    ]);
    const apexTrunk = new THREE.Mesh(
      new THREE.TubeGeometry(apexCurve, 7, 0.36, 7, false),
      barkMat
    );
    apexTrunk.castShadow = true;
    g.add(apexTrunk);

    // Center high crown mushroom cap + matching glowing underside gill disc
    const apexCap = new THREE.Mesh(
      new THREE.SphereGeometry(1.75, 12, 7, 0, Math.PI * 2, 0, Math.PI * 0.56),
      capMat
    );
    apexCap.position.set(crownBase.x, 12.6, crownBase.z);
    apexCap.scale.set(1.0, 0.5, 1.0);
    apexCap.castShadow = true;
    g.add(apexCap);

    const apexGill = new THREE.Mesh(
      new THREE.CircleGeometry(1.56, 12),
      gillMat
    );
    apexGill.rotation.x = Math.PI / 2;
    apexGill.position.set(crownBase.x, 12.56, crownBase.z);
    g.add(apexGill);

    return g;
  };

  // Shared helper: collapse a template THREE.Group into InstancedMesh (by material) + baked LineSegments
  const batchGroupInstances = (
    template: THREE.Group,
    matrices: THREE.Matrix4[],
    shadowCastMaterials?: Set<THREE.Material>
  ): void => {
    if (matrices.length === 0) return;
    template.updateMatrixWorld(true);

    const meshBuckets = new Map<THREE.Material, THREE.BufferGeometry[]>();
    const lineBuckets = new Map<THREE.Material, number[]>();
    const vTmp = new THREE.Vector3();
    const vTmp2 = new THREE.Vector3();

    template.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        let g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
        // Keep only position + normal so mergeGeometries succeeds cleanly across mixed primitives
        for (const attrName of Object.keys(g.attributes)) {
          if (attrName !== 'position' && attrName !== 'normal') {
            g.deleteAttribute(attrName);
          }
        }
        if (!g.attributes.normal) {
          g.computeVertexNormals();
        }
        g.applyMatrix4(mesh.matrixWorld);
        const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
        const arr = meshBuckets.get(mat) ?? [];
        arr.push(g);
        meshBuckets.set(mat, arr);
      } else if ((child as THREE.Line).isLine) {
        const line = child as THREE.Line;
        const pos = line.geometry.attributes.position;
        if (!pos || pos.count < 2) return;
        const mat = Array.isArray(line.material) ? line.material[0] : line.material;
        const verts = lineBuckets.get(mat) ?? [];
        for (let i = 0; i < pos.count - 1; i++) {
          vTmp.fromBufferAttribute(pos, i).applyMatrix4(line.matrixWorld);
          vTmp2.fromBufferAttribute(pos, i + 1).applyMatrix4(line.matrixWorld);
          verts.push(vTmp.x, vTmp.y, vTmp.z, vTmp2.x, vTmp2.y, vTmp2.z);
        }
        lineBuckets.set(mat, verts);
      }
    });

    // Bucket matrices by spatial chunk so every gnarled tree & vein gets real frustum culling + shadow gating
    const matrixBuckets: THREE.Matrix4[][] = Array.from(
      { length: FLORA_GRID * FLORA_GRID },
      () => []
    );
    for (const m of matrices) {
      const cell = getFloraChunkIndex(m.elements[12], m.elements[14]);
      matrixBuckets[cell].push(m);
    }

    for (const [mat, geos] of meshBuckets.entries()) {
      const merged = mergeGeometries(geos, false);
      geos.forEach((g) => g.dispose());
      if (!merged) continue;
      const wantShadow = shadowCastMaterials ? shadowCastMaterials.has(mat) : false;
      for (let c = 0; c < matrixBuckets.length; c++) {
        const cellMats = matrixBuckets[c];
        if (cellMats.length === 0) continue;
        const inst = new THREE.InstancedMesh(merged, mat, cellMats.length);
        for (let i = 0; i < cellMats.length; i++) {
          inst.setMatrixAt(i, cellMats[i]);
        }
        inst.instanceMatrix.needsUpdate = true;
        inst.castShadow = wantShadow;
        inst.receiveShadow = true;
        inst.frustumCulled = true;
        inst.computeBoundingSphere();
        scene.add(inst);
        if (wantShadow) {
          floraChunks[c].shadowObjects.push(inst);
        }
      }
    }

    for (const [mat, segs] of lineBuckets.entries()) {
      if (segs.length === 0) continue;
      for (let c = 0; c < matrixBuckets.length; c++) {
        const cellMats = matrixBuckets[c];
        if (cellMats.length === 0) continue;
        const out = new Float32Array(segs.length * cellMats.length);
        let cursor = 0;
        for (const m of cellMats) {
          for (let i = 0; i < segs.length; i += 3) {
            vTmp.set(segs[i], segs[i + 1], segs[i + 2]).applyMatrix4(m);
            out[cursor++] = vTmp.x;
            out[cursor++] = vTmp.y;
            out[cursor++] = vTmp.z;
          }
        }
        const lineGeo = new THREE.BufferGeometry();
        lineGeo.setAttribute('position', new THREE.BufferAttribute(out, 3));
        lineGeo.computeBoundingSphere();
        const ls = new THREE.LineSegments(lineGeo, mat);
        ls.frustumCulled = true;
        scene.add(ls);
      }
    }
  };

  const mycoTemplates = [0, 1, 2, 3].map((v) => makeMycoTreeVariant(v));
  const mycoMatricesByVariant: THREE.Matrix4[][] = [[], [], [], []];
  const mycoShadowMats: Set<THREE.Material>[] = mycoTemplates.map((tpl) => {
    const s = new Set<THREE.Material>();
    tpl.traverse((child) => {
      if ((child as THREE.Mesh).isMesh && (child as THREE.Mesh).castShadow) {
        const m = (child as THREE.Mesh).material;
        s.add(Array.isArray(m) ? m[0] : m);
      }
    });
    return s;
  });
  const mycoTreePositions: { x: number; z: number }[] = [];
  const canopyTreeCount = 620;
  const maxMushroomClearance = 14;
  let mycoPlaced = 0;
  const _mTmp = new THREE.Matrix4();
  const _pTmp = new THREE.Vector3();
  const _qTmp = new THREE.Quaternion();
  const _eTmp = new THREE.Euler();
  const _sTmp = new THREE.Vector3();

  // Fast squared-distance checks (avoids tens of millions of slow Math.hypot calls at startup!)
  const maxMushroomClearSq = maxMushroomClearance * maxMushroomClearance;
  const mycoClearSq = 15 * 15;
  for (let attempt = 0; attempt < 9000 && mycoPlaced < canopyTreeCount; attempt++) {
    const x = (rand() - 0.5) * (WORLD_SIZE - 140);
    const z = (rand() - 0.5) * (WORLD_SIZE - 140);
    const odx = x - OUTPOST_POS.x;
    const odz = z - OUTPOST_POS.z;
    if (odx * odx + odz * odz < 34 * 34) continue;
    if (isNearAnyExtraCamp(x, z, 20)) continue;
    const y = getTerrainHeight(x, z);
    if (y < WATER_LEVEL + 0.65) continue;

    // Strictly do NOT place over or too close to any Giant Mushroom
    let tooClose = false;
    for (let ti = 0; ti < trees.length; ti++) {
      const m = trees[ti];
      const dx = x - m.x;
      const dz = z - m.z;
      if (dx * dx + dz * dz < maxMushroomClearSq) {
        tooClose = true;
        break;
      }
    }
    if (tooClose) continue;
    for (let oi = 0; oi < mycoTreePositions.length; oi++) {
      const o = mycoTreePositions[oi];
      const dx = x - o.x;
      const dz = z - o.z;
      if (dx * dx + dz * dz < mycoClearSq) {
        tooClose = true;
        break;
      }
    }
    if (tooClose) continue;

    const sc = 0.85 + rand() * 0.48;
    const ry = rand() * Math.PI * 2;
    const vIdx = mycoPlaced % mycoTemplates.length;
    _pTmp.set(x, y - 0.25, z);
    _eTmp.set(0, ry, 0);
    _qTmp.setFromEuler(_eTmp);
    _sTmp.setScalar(sc);
    _mTmp.compose(_pTmp, _qTmp, _sTmp);
    mycoMatricesByVariant[vIdx].push(_mTmp.clone());

    mycoTreePositions.push({ x, z });
    const trunkR = 0.85 * sc;
    solidObstacles.push({ x, z, radius: trunkR, kind: 'flora', height: 16 * sc });
    trees.push({
      id: `myco-tree-${mycoPlaced}`,
      x,
      y,
      z,
      rotX: 0,
      rotY: ry,
      rotZ: 0,
      scale: sc,
      heightScale: sc,
      trunkRadius: trunkR,
      standHeight: THREE.MathUtils.clamp(5.2 * sc, 4.0, 7.2),
      maxStalkHeight: 7.8 * sc, // stop strictly below branches/canopy
      totalHeight: 13.0 * sc,
    });
    mycoPlaced++;
  }

  for (let v = 0; v < mycoTemplates.length; v++) {
    batchGroupInstances(mycoTemplates[v], mycoMatricesByVariant[v], mycoShadowMats[v]);
  }

  // A3) Scattered Ancient Buttress Root Formations amongst the Giant Mushroom Groves
  const rootBarkMat = new THREE.MeshStandardMaterial({
    color: 0x332c33,
    roughness: 0.92,
    metalness: 0.04,
    flatShading: true,
  });
  const rootMossMat = new THREE.MeshStandardMaterial({
    color: 0x1d4d5a,
    emissive: 0x123a4a,
    emissiveIntensity: 0.18,
    roughness: 0.85,
    flatShading: true,
  });
  const rootVeinMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });

  const makeButtressCluster = (variant: number): THREE.Group => {
    const g = new THREE.Group();
    const arms = 3 + (variant % 3); // 3 to 5 sweeping root arches
    for (let r = 0; r < arms; r++) {
      const ang = (r / arms) * Math.PI * 2 + variant * 0.7;
      const archH = 1.6 + (r % 2) * 0.95;
      const reach = 2.6 + (r % 3) * 0.9;
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(Math.cos(ang) * 0.25, archH, Math.sin(ang) * 0.25),
        new THREE.Vector3(Math.cos(ang) * (reach * 0.55), archH * 0.52, Math.sin(ang) * (reach * 0.55)),
        new THREE.Vector3(Math.cos(ang) * reach, -0.15, Math.sin(ang) * reach),
      ]);
      const rm = new THREE.Mesh(
        new THREE.TubeGeometry(curve, 7, 0.28 + (r % 2) * 0.08, 6, false),
        rootBarkMat
      );
      rm.castShadow = true;
      rm.receiveShadow = true;
      g.add(rm);

      // Subtle glowing cyan vein trace along root ridge
      const vPts = [
        new THREE.Vector3(Math.cos(ang) * 0.3, archH + 0.18, Math.sin(ang) * 0.3),
        new THREE.Vector3(Math.cos(ang) * (reach * 0.55), archH * 0.52 + 0.24, Math.sin(ang) * (reach * 0.55)),
        new THREE.Vector3(Math.cos(ang) * (reach * 0.9), 0.18, Math.sin(ang) * (reach * 0.9)),
      ];
      g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(vPts), rootVeinMat));
    }
    // Weathered mossy stump core tying the roots together
    const core = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.92, 1.85 + (variant % 2) * 0.55, 7),
      variant % 2 === 0 ? rootBarkMat : rootMossMat
    );
    core.position.y = 0.78;
    core.castShadow = true;
    core.receiveShadow = true;
    g.add(core);
    return g;
  };

  const buttressTemplates = [0, 1, 2].map((v) => makeButtressCluster(v));
  const buttressMatricesByVariant: THREE.Matrix4[][] = [[], [], []];
  const buttressShadowMats = new Set<THREE.Material>([rootBarkMat]);
  const buttressPositions: { x: number; z: number }[] = [];
  const giantMushroomsOnly = trees.filter((t) => !t.id.startsWith('myco-tree-'));
  const buttressTarget = 260;
  let buttressPlaced = 0;

  for (let attempt = 0; attempt < 7000 && buttressPlaced < buttressTarget; attempt++) {
    // Pick near a random Giant Mushroom (between 9.5m and 18m away — nestled in groves, never colliding!)
    if (giantMushroomsOnly.length === 0) break;
    const anchor = giantMushroomsOnly[Math.floor(rand() * giantMushroomsOnly.length)];
    const ang = rand() * Math.PI * 2;
    const dist = 9.5 + rand() * 8.5;
    const x = anchor.x + Math.cos(ang) * dist;
    const z = anchor.z + Math.sin(ang) * dist;
    if (Math.abs(x) > WORLD_SIZE * 0.46 || Math.abs(z) > WORLD_SIZE * 0.46) continue;
    if (Math.hypot(x - OUTPOST_POS.x, z - OUTPOST_POS.z) < 32) continue;
    const y = getTerrainHeight(x, z);
    if (y < WATER_LEVEL + 0.45) continue;

    // Avoid colliding too close to any mushroom/tree or other buttress cluster
    let blocked = false;
    for (const t of trees) {
      if (Math.hypot(x - t.x, z - t.z) < 8.5) {
        blocked = true;
        break;
      }
    }
    if (blocked) continue;
    for (const bp of buttressPositions) {
      if (Math.hypot(x - bp.x, z - bp.z) < 12) {
        blocked = true;
        break;
      }
    }
    if (blocked) continue;

    const sc = 0.72 + rand() * 0.58;
    const vIdx = buttressPlaced % buttressTemplates.length;
    _pTmp.set(x, y - 0.15, z);
    _eTmp.set(0, rand() * Math.PI * 2, 0);
    _qTmp.setFromEuler(_eTmp);
    _sTmp.setScalar(sc);
    _mTmp.compose(_pTmp, _qTmp, _sTmp);
    buttressMatricesByVariant[vIdx].push(_mTmp.clone());

    buttressPositions.push({ x, z });
    solidObstacles.push({ x, z, radius: 1.15 * sc, kind: 'flora', height: 8 * sc });
    buttressPlaced++;
  }

  for (let v = 0; v < buttressTemplates.length; v++) {
    batchGroupInstances(buttressTemplates[v], buttressMatricesByVariant[v], buttressShadowMats);
  }

  // B) Solid Leafy Alien Hedge Bushes / Shrubs (impassable + fully block animal sightlines!)
  const bushCount = 2000;
  const bushes: BushCluster[] = [];

  const hedgeFoliageGeos: THREE.BufferGeometry[] = [];
  // 7 clustered shrub foliage lobes forming a wide, irregular hedgerow silhouette (no uniform sphere)
  const lobeSpecs: [number, number, number, number, number, number][] = [
    [0.0, 0.72, 0.0, 0.92, 0.86, 0.88],
    [-0.78, 0.52, 0.32, 0.74, 0.66, 0.72],
    [0.82, 0.56, -0.24, 0.76, 0.68, 0.74],
    [0.24, 0.48, 0.76, 0.72, 0.62, 0.68],
    [-0.28, 0.52, -0.78, 0.74, 0.64, 0.7],
    [-0.45, 1.08, -0.18, 0.62, 0.58, 0.62],
    [0.42, 1.12, 0.22, 0.58, 0.56, 0.58],
  ];
  for (let l = 0; l < lobeSpecs.length; l++) {
    const [lx, ly, lz, rx, ry, rz] = lobeSpecs[l];
    const lobe = new THREE.IcosahedronGeometry(0.95, 0);
    const lPos = lobe.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < lPos.count; i++) {
      const vx = lPos.getX(i);
      const vy = lPos.getY(i);
      const vz = lPos.getZ(i);
      const crinkle = 0.88 + 0.22 * Math.sin(vx * 5.2 + vz * 4.4 + l * 1.7);
      lPos.setXYZ(i, vx * rx * crinkle, vy * ry * crinkle, vz * rz * crinkle);
    }
    lobe.computeVertexNormals();
    lobe.translate(lx, ly, lz);
    hedgeFoliageGeos.push(lobe);
  }

  // 18 outward-splaying diamond leaf sprays all around the shrub for a crisp leafy hedge profile (4x fewer tris)
  for (let k = 0; k < 18; k++) {
    const tier = k % 4;
    const ang = (k / 18) * Math.PI * 2 + tier * 0.47;
    const rad =
      tier === 0 ? 1.48 : tier === 1 ? 1.32 : tier === 2 ? 1.04 : 0.62;
    const hY =
      tier === 0 ? 0.36 : tier === 1 ? 0.74 : tier === 2 ? 1.14 : 1.42;

    const leafLen = tier === 3 ? 0.58 : 0.74;
    const leafBlade = new THREE.ConeGeometry(0.24, leafLen, 4);
    leafBlade.scale(1.35, 1.0, 0.16);
    leafBlade.translate(0, leafLen * 0.42, 0);
    leafBlade.rotateX(tier === 3 ? 0.32 : 0.78 + (k % 3) * 0.16);
    leafBlade.rotateZ(((k % 3) - 1) * 0.28);
    leafBlade.rotateY(ang);
    leafBlade.translate(
      Math.sin(ang) * rad,
      hY + ((k * 3) % 5) * 0.04,
      Math.cos(ang) * rad
    );
    hedgeFoliageGeos.push(leafBlade);
  }
  const bushGeo = mergeSimpleGeos(hedgeFoliageGeos);

  // Exposed gnarled woody shrub stems at the base and poking cleanly through leaf gaps
  const woodStemGeos: THREE.BufferGeometry[] = [];
  for (let w = 0; w < 5; w++) {
    const ang = (w / 5) * Math.PI * 2 + 0.3;
    const stem = new THREE.CylinderGeometry(0.04, 0.09, 1.25, 5);
    stem.translate(0, 0.55, 0);
    stem.rotateX(0.32 + (w % 3) * 0.14);
    stem.rotateY(ang);
    stem.translate(Math.sin(ang) * 0.42, 0, Math.cos(ang) * 0.42);
    woodStemGeos.push(stem);
  }
  const bushWoodGeo = mergeSimpleGeos(woodStemGeos);

  const hedgeTex = createHedgeFoliageTexture();
  const bushMat = new THREE.MeshStandardMaterial({
    map: hedgeTex,
    color: 0xc2d0c8,
    emissive: 0x16221e,
    emissiveIntensity: 0.34,
    roughness: 0.76,
    flatShading: true,
    side: THREE.DoubleSide,
  });
  applyFloraWindAndCameraFade(bushMat, floraUniforms, {
    swayAmount: 0.055,
    fadeNearCamera: false,
  });
  const bushWoodMat = new THREE.MeshStandardMaterial({
    color: 0x5c4c48,
    roughness: 0.92,
    flatShading: true,
  });
  applyFloraWindAndCameraFade(bushWoodMat, floraUniforms, {
    swayAmount: 0.03,
    fadeNearCamera: false,
  });

  const bushInst = new THREE.InstancedMesh(bushGeo, bushMat, bushCount);
  const bushWoodInst = new THREE.InstancedMesh(
    bushWoodGeo,
    bushWoodMat,
    bushCount
  );
  bushInst.castShadow = true;
  bushInst.receiveShadow = true;
  const bushTint = new THREE.Color();
  let bPlaced = 0;

  const tryPlaceBush = (x: number, z: number): boolean => {
    if (bPlaced >= bushCount) return false;
    if (Math.hypot(x - OUTPOST_POS.x, z - OUTPOST_POS.z) < 12) return false;
    if (isNearAnyExtraCamp(x, z, 14)) return false;
    const y = getTerrainHeight(x, z);
    if (y < WATER_LEVEL + 0.4) return false;

    const sc = 0.88 + rand() * 0.62;
    dummy.position.set(x, y - 0.14, z);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    dummy.scale.set(sc, sc * (0.85 + rand() * 0.35), sc);
    dummy.updateMatrix();
    bushInst.setMatrixAt(bPlaced, dummy.matrix);
    bushWoodInst.setMatrixAt(bPlaced, dummy.matrix);

    bushTint.setHex(
      bPlaced % 3 === 0 ? 0xb8c8c0 : bPlaced % 3 === 1 ? 0xcad6cf : 0xaab4c0
    );
    bushInst.setColorAt(bPlaced, bushTint);

    // Solid impassable obstacle matched to actual shrub core lobes (prevents oversized invisible bullet/walk box)
    solidObstacles.push({ x, z, radius: 1.08 * sc, kind: 'flora', height: 1.45 * sc });
    bPlaced++;
    return true;
  };

  // Seed some hedge shrub cover clusters near the outpost clearing edge
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2 + 0.2;
    tryPlaceBush(
      OUTPOST_POS.x + Math.cos(ang) * (15 + rand() * 12),
      OUTPOST_POS.z + Math.sin(ang) * (15 + rand() * 12)
    );
  }

  for (let attempt = 0; attempt < 4500 && bPlaced < bushCount; attempt++) {
    const x = (rand() - 0.5) * (WORLD_SIZE - 140);
    const z = (rand() - 0.5) * (WORLD_SIZE - 140);
    tryPlaceBush(x, z);
  }
  bushInst.count = bPlaced;
  bushWoodInst.count = bPlaced;
  bushInst.instanceMatrix.needsUpdate = true;
  bushWoodInst.instanceMatrix.needsUpdate = true;
  if (bushInst.instanceColor) bushInst.instanceColor.needsUpdate = true;
  addChunkedInstancedMesh(bushInst, true);
  addChunkedInstancedMesh(bushWoodInst, false);

  // C) Bulbous Lavender-Violet Tendril Bushes (walk-through concealment flora)
  const sporePodCount = 1000;
  const tendrilStalkGeos: THREE.BufferGeometry[] = [];
  const tendrilBulbGeos: THREE.BufferGeometry[] = [];

  // Teardrop / pitcher-bulb profile (optimized 6-seg lathe -> cuts ~1.4M tris across 1,000 bushes!)
  const bulbProfile = [
    new THREE.Vector2(0.06, 0.0),
    new THREE.Vector2(0.22, 0.2),
    new THREE.Vector2(0.27, 0.46),
    new THREE.Vector2(0.12, 0.68),
    new THREE.Vector2(0.0, 0.72),
  ];
  const baseBulbGeo = new THREE.LatheGeometry(bulbProfile, 6);

  // Build 7 curving tendrils radiating upward & outward from a central root clump
  const tendrilSpecs = [
    { ang: 0.0, rad: 1.08, h: 1.78, sc: 0.98 },
    { ang: 0.9, rad: 1.28, h: 1.42, sc: 0.92 },
    { ang: 1.8, rad: 0.78, h: 2.15, sc: 1.06 },
    { ang: 2.7, rad: 1.32, h: 1.26, sc: 0.9 },
    { ang: 3.6, rad: 0.92, h: 1.92, sc: 1.0 },
    { ang: 4.5, rad: 1.18, h: 1.54, sc: 0.94 },
    { ang: 5.4, rad: 0.42, h: 2.34, sc: 1.1 },
  ];

  for (const sp of tendrilSpecs) {
    const dx = Math.cos(sp.ang);
    const dz = Math.sin(sp.ang);
    const p0 = new THREE.Vector3(dx * 0.14, 0.0, dz * 0.14);
    const p1 = new THREE.Vector3(dx * sp.rad * 0.48, sp.h * 0.5, dz * sp.rad * 0.48);
    const p2 = new THREE.Vector3(dx * sp.rad, sp.h, dz * sp.rad);
    const curve = new THREE.CatmullRomCurve3([p0, p1, p2]);
    const tube = new THREE.TubeGeometry(curve, 4, 0.078 * sp.sc, 4, false);
    tendrilStalkGeos.push(tube);

    const tipDir = p2.clone().sub(p1).normalize();
    const bulb = baseBulbGeo.clone();
    bulb.scale(sp.sc, sp.sc, sp.sc);
    const q = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      tipDir
    );
    bulb.applyQuaternion(q);
    bulb.translate(p2.x, p2.y, p2.z);
    tendrilBulbGeos.push(bulb);
  }

  const podStalkGeo = mergeSimpleGeos(tendrilStalkGeos);
  const podBulbGeo = mergeSimpleGeos(tendrilBulbGeos);

  const podStalkMat = new THREE.MeshStandardMaterial({
    color: 0x6b4b9c,
    emissive: 0x351e59,
    emissiveIntensity: 0.48,
    roughness: 0.62,
  });
  const podBulbMat = new THREE.MeshStandardMaterial({
    color: 0xd4bfff,
    emissive: 0x8ea6ff,
    emissiveIntensity: 0.72,
    roughness: 0.28,
    metalness: 0.1,
  });
  applyFloraWindAndCameraFade(podStalkMat, floraUniforms, {
    swayAmount: 0.16,
    fadeNearCamera: true,
  });
  applyFloraWindAndCameraFade(podBulbMat, floraUniforms, {
    swayAmount: 0.16,
    fadeNearCamera: true,
  });

  const podStalkInst = new THREE.InstancedMesh(podStalkGeo, podStalkMat, sporePodCount);
  const podBulbInst = new THREE.InstancedMesh(podBulbGeo, podBulbMat, sporePodCount);
  const bulbTint = new THREE.Color();
  let pPlaced = 0;

  const tryPlaceBulbBush = (x: number, z: number): boolean => {
    if (pPlaced >= sporePodCount) return false;
    if (Math.hypot(x - OUTPOST_POS.x, z - OUTPOST_POS.z) < 11) return false;
    if (isNearAnyExtraCamp(x, z, 13)) return false;
    const y = getTerrainHeight(x, z);
    if (y < WATER_LEVEL + 0.35) return false;

    const sc = 0.85 + rand() * 0.55;
    dummy.position.set(x, y - 0.08, z);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    dummy.scale.set(sc, sc * (0.9 + rand() * 0.25), sc);
    dummy.updateMatrix();
    podStalkInst.setMatrixAt(pPlaced, dummy.matrix);
    podBulbInst.setMatrixAt(pPlaced, dummy.matrix);

    bulbTint.setHex(
      pPlaced % 3 === 0 ? 0xd9c2ff : pPlaced % 3 === 1 ? 0xb5d8ff : 0xeabaff
    );
    podBulbInst.setColorAt(pPlaced, bulbTint);

    // Register in bushes array so player can walk inside and hide from Fauna!
    bushes.push({ x, y, z, radius: 2.15 * sc });
    pPlaced++;
    return true;
  };

  // Seed a few near outpost clearing so player can test hiding in them right away
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2 + 0.55;
    tryPlaceBulbBush(
      OUTPOST_POS.x + Math.cos(ang) * (17 + rand() * 10),
      OUTPOST_POS.z + Math.sin(ang) * (17 + rand() * 10)
    );
  }

  for (let attempt = 0; attempt < 2600 && pPlaced < sporePodCount; attempt++) {
    const x = (rand() - 0.5) * (WORLD_SIZE - 140);
    const z = (rand() - 0.5) * (WORLD_SIZE - 140);
    tryPlaceBulbBush(x, z);
  }
  podStalkInst.count = pPlaced;
  podBulbInst.count = pPlaced;
  podStalkInst.instanceMatrix.needsUpdate = true;
  podBulbInst.instanceMatrix.needsUpdate = true;
  if (podBulbInst.instanceColor) podBulbInst.instanceColor.needsUpdate = true;
  addChunkedInstancedMesh(podStalkInst, false);
  addChunkedInstancedMesh(podBulbInst, false);

  // D) DRG-style Jagged Basalt, Aquamarine/Amethyst Crystal & Stepped Bismuth Outcrops
  const rockCount = 620;

  // Craggy, fractured dark basalt core sculpted with ridge/pit displacement + stone slabs
  const basaltGeos: THREE.BufferGeometry[] = [];
  const mainRockCore = new THREE.IcosahedronGeometry(1.78, 1);
  const mrPos = mainRockCore.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < mrPos.count; i++) {
    const vx = mrPos.getX(i);
    const vy = mrPos.getY(i);
    const vz = mrPos.getZ(i);
    const ridge =
      0.86 +
      0.24 * Math.sin(vx * 2.4 + vy * 1.7) +
      0.16 * Math.cos(vz * 3.1 - vx * 2.2) -
      0.11 * Math.abs(Math.sin(vy * 3.8 + vz * 2.9));
    // Taper slightly toward top crest for a jagged boulder silhouette
    const crestTaper = vy > 0.25 ? 1.0 - (vy - 0.25) * 0.14 : 1.04;
    mrPos.setXYZ(
      i,
      vx * ridge * crestTaper * 1.06,
      vy * ridge * 1.24,
      vz * ridge * crestTaper * 0.96
    );
  }
  mainRockCore.computeVertexNormals();
  basaltGeos.push(mainRockCore);

  // Add jagged basalt shelf buttresses along flanks
  const buttressOffsets: [number, number, number, number, number, number][] = [
    [0.72, -0.42, 0.55, 0.85, 0.95, 0.78],
    [-0.76, -0.28, 0.42, 0.82, 0.88, 0.74],
    [0.12, -0.5, -0.78, 0.92, 0.78, 0.82],
    [-0.35, 0.65, -0.45, 0.72, 0.82, 0.68],
  ];
  for (const [bx, by, bz, sx, sy, sz] of buttressOffsets) {
    const slab = new THREE.IcosahedronGeometry(0.92, 0);
    slab.scale(sx, sy, sz);
    slab.rotateX(bx * 0.7);
    slab.rotateY(bz * 1.1);
    slab.translate(bx, by, bz);
    basaltGeos.push(slab);
  }
  const rockGeo = mergeSimpleGeos(basaltGeos);

  // Embedded glowing aquamarine-cyan faceted dodecahedral crystal clusters
  const cyanCrystalGeos: THREE.BufferGeometry[] = [];
  const cyanPlacements: [number, number, number, number][] = [
    [-0.12, 1.56, 0.48, 0.36],
    [0.72, 0.52, 1.18, 0.38],
    [-0.65, 0.12, 1.26, 0.32],
    [0.88, -0.82, 1.05, 0.42],
    [0.58, -0.98, 1.15, 0.25],
    [1.06, -0.68, 0.94, 0.22],
    [-0.48, 0.34, 1.32, 0.21],
    [-0.92, -0.14, 1.12, 0.22],
    [1.36, 0.28, -0.28, 0.34],
    [-1.24, 0.44, -0.62, 0.36],
    [-0.45, -0.78, -1.24, 0.38],
    [0.24, 0.95, -1.06, 0.31],
  ];
  for (let i = 0; i < cyanPlacements.length; i++) {
    const [cx, cy, cz, cr] = cyanPlacements[i];
    const gem = new THREE.OctahedronGeometry(cr * 1.05, 0);
    gem.rotateX(i * 0.9);
    gem.rotateY(i * 1.3);
    gem.translate(cx, cy, cz);
    cyanCrystalGeos.push(gem);
  }
  const rockCyanGeo = mergeSimpleGeos(cyanCrystalGeos);

  // Embedded deep amethyst-violet faceted crystals beside cyan nodes
  const amethystGeos: THREE.BufferGeometry[] = [];
  const amethystPlacements: [number, number, number, number][] = [
    [0.34, 1.28, 0.72, 0.31],
    [-0.95, 0.26, 1.06, 0.39],
    [-0.68, 0.48, 1.14, 0.24],
    [-0.36, -0.22, 1.34, 0.29],
    [1.06, 0.84, 0.62, 0.33],
    [1.15, -0.45, 0.82, 0.34],
    [-1.12, -0.58, 0.76, 0.32],
    [-0.82, 0.75, -0.94, 0.34],
    [0.64, -0.32, -1.16, 0.36],
    [0.12, 0.42, -1.28, 0.27],
    [0.42, 0.14, -1.24, 0.21],
  ];
  for (let i = 0; i < amethystPlacements.length; i++) {
    const [ax, ay, az, ar] = amethystPlacements[i];
    const gem = new THREE.OctahedronGeometry(ar * 1.05, 0);
    gem.rotateY(i * 1.1);
    gem.rotateZ(i * 0.7);
    gem.translate(ax, ay, az);
    amethystGeos.push(gem);
  }
  const rockAmethystGeo = mergeSimpleGeos(amethystGeos);

  // Stepped iridescent bismuth hopper-crystal seams running diagonally across rock faces
  const bismuthGeos: THREE.BufferGeometry[] = [];
  for (let s = 0; s < 14; s++) {
    const t = s / 13 - 0.5;
    const bx = t * 1.38 + (s % 2 === 0 ? 0.08 : -0.06);
    const by = t * 1.68 + 0.08;
    const bz = 1.22 - Math.abs(t) * 0.62;
    const plate = new THREE.BoxGeometry(
      0.26 + (s % 3) * 0.07,
      0.24 + ((s + 1) % 3) * 0.06,
      0.24
    );
    plate.rotateX(0.32);
    plate.rotateY((s % 2 === 0 ? 0.35 : -0.25) + t * 0.2);
    plate.rotateZ(0.68);
    plate.translate(bx, by, bz);
    bismuthGeos.push(plate);
  }
  // Opposite side diagonal bismuth vein
  for (let s = 0; s < 10; s++) {
    const t = s / 9 - 0.5;
    const bx = -t * 1.24;
    const by = t * 1.42;
    const bz = -1.16 + Math.abs(t) * 0.5;
    const plate = new THREE.BoxGeometry(0.24, 0.22, 0.22);
    plate.rotateX(-0.28);
    plate.rotateZ(-0.62);
    plate.translate(bx, by, bz);
    bismuthGeos.push(plate);
  }
  const rockBismuthGeo = mergeSimpleGeos(bismuthGeos);

  const basaltTex = createBasaltRockTexture();
  const bismuthTex = createBismuthCrystalTexture();

  const rockMat = new THREE.MeshStandardMaterial({
    map: basaltTex,
    color: 0xa6acb4,
    roughness: 0.85,
    metalness: 0.12,
    flatShading: true,
  });
  const rockCyanMat = new THREE.MeshStandardMaterial({
    color: 0x62f2ff,
    emissive: 0x1aa6c8,
    emissiveIntensity: 0.45,
    roughness: 0.16,
    metalness: 0.18,
    flatShading: true,
  });
  const rockAmethystMat = new THREE.MeshStandardMaterial({
    color: 0x8958f2,
    emissive: 0x4b239c,
    emissiveIntensity: 0.32,
    roughness: 0.22,
    metalness: 0.2,
    flatShading: true,
  });
  const rockBismuthMat = new THREE.MeshStandardMaterial({
    map: bismuthTex,
    color: 0xffffff,
    emissive: 0x2a3b36,
    emissiveIntensity: 0.26,
    roughness: 0.22,
    metalness: 0.84,
    flatShading: true,
  });

  const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
  const rockCyanInst = new THREE.InstancedMesh(
    rockCyanGeo,
    rockCyanMat,
    rockCount
  );
  const rockAmethystInst = new THREE.InstancedMesh(
    rockAmethystGeo,
    rockAmethystMat,
    rockCount
  );
  const rockBismuthInst = new THREE.InstancedMesh(
    rockBismuthGeo,
    rockBismuthMat,
    rockCount
  );
  rockInst.castShadow = true;
  rockInst.receiveShadow = true;
  // Solid basalt rock casts shadows; crystal inlay shards sit inside the boulder and don't need duplicate shadow passes
  rockCyanInst.castShadow = false;
  rockAmethystInst.castShadow = false;
  let rPlaced = 0;

  const tryPlaceRock = (x: number, z: number): boolean => {
    if (rPlaced >= rockCount) return false;
    if (Math.hypot(x - OUTPOST_POS.x, z - OUTPOST_POS.z) < 16) return false;
    if (isNearAnyExtraCamp(x, z, 16)) return false;
    const y = getTerrainHeight(x, z);
    if (y < WATER_LEVEL + 0.25) return false;
    const sx = 0.78 + rand() * 1.18;
    const sy = 0.72 + rand() * 1.15;
    const sz = 0.78 + rand() * 1.18;
    dummy.position.set(x, y + sy * 0.58, z);
    dummy.rotation.set(
      (rand() - 0.5) * 0.38,
      rand() * Math.PI * 2,
      (rand() - 0.5) * 0.38
    );
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    rockInst.setMatrixAt(rPlaced, dummy.matrix);
    rockCyanInst.setMatrixAt(rPlaced, dummy.matrix);
    rockAmethystInst.setMatrixAt(rPlaced, dummy.matrix);
    rockBismuthInst.setMatrixAt(rPlaced, dummy.matrix);

    // Solid boulder collision + blocks animal sightlines when crouched behind!
    solidObstacles.push({ x, z, radius: 1.72 * Math.max(sx, sz), kind: 'rock', height: 2.4 * sy });
    rPlaced++;
    return true;
  };

  // Place a few recognizable crystal-basalt boulders near the outpost perimeter
  for (let i = 0; i < 4; i++) {
    const ang = (i / 4) * Math.PI * 2 + 0.55;
    tryPlaceRock(
      OUTPOST_POS.x + Math.cos(ang) * (18 + rand() * 8),
      OUTPOST_POS.z + Math.sin(ang) * (18 + rand() * 8)
    );
  }

  for (let attempt = 0; attempt < 1800 && rPlaced < rockCount; attempt++) {
    const x = (rand() - 0.5) * (WORLD_SIZE - 140);
    const z = (rand() - 0.5) * (WORLD_SIZE - 140);
    tryPlaceRock(x, z);
  }
  rockInst.count = rPlaced;
  rockCyanInst.count = rPlaced;
  rockAmethystInst.count = rPlaced;
  rockBismuthInst.count = rPlaced;
  rockInst.instanceMatrix.needsUpdate = true;
  rockCyanInst.instanceMatrix.needsUpdate = true;
  rockAmethystInst.instanceMatrix.needsUpdate = true;
  rockBismuthInst.instanceMatrix.needsUpdate = true;
  addChunkedInstancedMesh(rockInst, true);
  addChunkedInstancedMesh(rockCyanInst, false);
  addChunkedInstancedMesh(rockAmethystInst, false);
  addChunkedInstancedMesh(rockBismuthInst, false);

  // E) Low Spiky Cyan/Violet Alien Grass Tufts & Loose Ground Gravel
  const tuftCount = 3200;
  const tuftBladeGeos: THREE.BufferGeometry[] = [];
  for (let b = 0; b < 9; b++) {
    const ang = (b / 9) * Math.PI * 2 + (b % 3) * 0.25;
    const h = 0.34 + (b % 3) * 0.12;
    const blade = new THREE.ConeGeometry(0.065, h, 3);
    blade.scale(1.1, 1.0, 0.28);
    blade.translate(0, h * 0.45, 0);
    blade.rotateX(0.32 + (b % 2) * 0.28);
    blade.rotateY(ang);
    blade.translate(Math.sin(ang) * 0.12, 0, Math.cos(ang) * 0.12);
    tuftBladeGeos.push(blade);
  }
  const tuftGeo = mergeSimpleGeos(tuftBladeGeos);
  const tuftMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0x1e3850,
    emissiveIntensity: 0.42,
    roughness: 0.6,
    flatShading: true,
  });
  applyFloraWindAndCameraFade(tuftMat, floraUniforms, {
    swayAmount: 0.085,
    fadeNearCamera: true,
  });
  const tuftInst = new THREE.InstancedMesh(tuftGeo, tuftMat, tuftCount);
  const tuftColor = new THREE.Color();
  let tuftPlaced = 0;
  for (let attempt = 0; attempt < 6000 && tuftPlaced < tuftCount; attempt++) {
    const x = (rand() - 0.5) * (WORLD_SIZE - 160);
    const z = (rand() - 0.5) * (WORLD_SIZE - 160);
    if (Math.hypot(x - OUTPOST_POS.x, z - OUTPOST_POS.z) < 9) continue;
    const y = getTerrainHeight(x, z);
    if (y < WATER_LEVEL + 0.35) continue;
    const sc = 0.72 + rand() * 1.15;
    dummy.position.set(x, y - 0.03, z);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    dummy.scale.set(sc, sc * (0.85 + rand() * 0.45), sc);
    dummy.updateMatrix();
    tuftInst.setMatrixAt(tuftPlaced, dummy.matrix);
    tuftColor.setHex(
      tuftPlaced % 3 === 0 ? 0x45c8ea : tuftPlaced % 3 === 1 ? 0x7c4de0 : 0x3b7fb8
    );
    tuftInst.setColorAt(tuftPlaced, tuftColor);
    tuftPlaced++;
  }
  tuftInst.count = tuftPlaced;
  tuftInst.instanceMatrix.needsUpdate = true;
  if (tuftInst.instanceColor) tuftInst.instanceColor.needsUpdate = true;
  addChunkedInstancedMesh(tuftInst, false);

  // Alien Bamboo Groves (tight 6-stalk bioluminescent clusters, instanced into minimal draw calls)
  const bambooSample = buildAlienBambooSampleCluster(floraUniforms);
  const bSampleX = OUTPOST_POS.x - 2.6;
  const bSampleZ = OUTPOST_POS.z + 12.8;
  bambooSample.position.set(0, 0, 0);
  bambooSample.rotation.set(0, 0, 0);
  bambooSample.scale.setScalar(1);
  bambooSample.updateMatrixWorld(true);

  const bambooClusterTransforms: THREE.Matrix4[] = [];
  const bambooPlacedPositions: { x: number; z: number }[] = [
    { x: bSampleX, z: bSampleZ },
  ];
  {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(bSampleX, getTerrainHeight(bSampleX, bSampleZ) - 0.1, bSampleZ),
      new THREE.Quaternion(),
      new THREE.Vector3(1, 1, 1)
    );
    bambooClusterTransforms.push(m);
  }
  solidObstacles.push({ x: bSampleX, z: bSampleZ, radius: 1.0, kind: 'flora', height: 6.5 });

  // Sprinkle 55 more bamboo clusters across dry terrain, avoiding camps & mushroom trunks
  const bambooTarget = 55;
  for (let attempt = 0; attempt < 900 && bambooPlacedPositions.length < bambooTarget + 1; attempt++) {
    const bx = (rand() - 0.5) * (WORLD_SIZE - 160);
    const bz = (rand() - 0.5) * (WORLD_SIZE - 160);
    if (Math.hypot(bx - OUTPOST_POS.x, bz - OUTPOST_POS.z) < 28) continue;
    let tooClose = false;
    for (const ec of extraCamps) {
      if (Math.hypot(bx - ec.x, bz - ec.z) < 20) {
        tooClose = true;
        break;
      }
    }
    if (tooClose) continue;
    const by = getTerrainHeight(bx, bz);
    if (by < WATER_LEVEL + 0.55) continue;
    for (const tr of trees) {
      if (Math.hypot(bx - tr.x, bz - tr.z) < 9.5) {
        tooClose = true;
        break;
      }
    }
    if (tooClose) continue;
    for (const bp of bambooPlacedPositions) {
      if (Math.hypot(bx - bp.x, bz - bp.z) < 22) {
        tooClose = true;
        break;
      }
    }
    if (tooClose) continue;

    const sc = 0.8 + rand() * 0.45;
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(bx, by - 0.12, bz),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rand() * Math.PI * 2, 0)),
      new THREE.Vector3(sc, sc, sc)
    );
    bambooClusterTransforms.push(m);
    bambooPlacedPositions.push({ x: bx, z: bz });
    solidObstacles.push({ x: bx, z: bz, radius: 1.0 * sc, kind: 'flora', height: 6.5 * sc });
  }

  // Collapse all 56 bamboo clusters (~1,008 meshes) into just 1 InstancedMesh per sample child (~18 draw calls total!)
  const tmpInstMat = new THREE.Matrix4();
  bambooSample.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    const inst = new THREE.InstancedMesh(
      mesh.geometry,
      mesh.material,
      bambooClusterTransforms.length
    );
    inst.castShadow = false;
    inst.receiveShadow = mesh.receiveShadow;
    inst.frustumCulled = false;
    for (let i = 0; i < bambooClusterTransforms.length; i++) {
      tmpInstMat.multiplyMatrices(bambooClusterTransforms[i], mesh.matrixWorld);
      inst.setMatrixAt(i, tmpInstMat);
    }
    inst.instanceMatrix.needsUpdate = true;
    scene.add(inst);
  });

  // 8. Drifting Bioluminescent Mushroom / Dandelion Seed Spores (Pandora atmosphere)
  const sporeCount = 620;
  const sporePositions = new Float32Array(sporeCount * 3);
  const sporeColors = new Float32Array(sporeCount * 3);
  const sporePalette = [
    new THREE.Color(0x7af5ff),
    new THREE.Color(0xa6fff0),
    new THREE.Color(0x63d8ff),
    new THREE.Color(0xd2a8ff),
  ];
  for (let i = 0; i < sporeCount; i++) {
    const sx = (rand() - 0.5) * 200;
    const sz = (rand() - 0.5) * 200;
    const sy = getTerrainHeight(sx, sz) + 0.9 + rand() * 11;
    sporePositions[i * 3] = sx;
    sporePositions[i * 3 + 1] = sy;
    sporePositions[i * 3 + 2] = sz;
    const c = sporePalette[i % sporePalette.length];
    sporeColors[i * 3] = c.r;
    sporeColors[i * 3 + 1] = c.g;
    sporeColors[i * 3 + 2] = c.b;
  }
  const sporeGeo = new THREE.BufferGeometry();
  sporeGeo.setAttribute('position', new THREE.BufferAttribute(sporePositions, 3));
  sporeGeo.setAttribute('color', new THREE.BufferAttribute(sporeColors, 3));
  const sporeTex = createDandelionSporeTexture();
  const sporeMat = new THREE.PointsMaterial({
    map: sporeTex,
    size: 0.78,
    vertexColors: true,
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
  });
  const spores = new THREE.Points(sporeGeo, sporeMat);
  scene.add(spores);

  // 9. Wind-Reactive Rain Weather Streak System (supports Light Rain & Heavy Storm)
  const rainDrops = 1400;
  const rainPositions = new Float32Array(rainDrops * 6);
  for (let i = 0; i < rainDrops; i++) {
    const rx = (rand() - 0.5) * 76;
    const ry = rand() * 34;
    const rz = (rand() - 0.5) * 76;
    rainPositions[i * 6] = rx;
    rainPositions[i * 6 + 1] = ry;
    rainPositions[i * 6 + 2] = rz;
    rainPositions[i * 6 + 3] = rx;
    rainPositions[i * 6 + 4] = ry - 1.15;
    rainPositions[i * 6 + 5] = rz;
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));
  const rainMat = new THREE.LineBasicMaterial({
    color: 0x9ce2ff,
    transparent: true,
    opacity: 0.42,
  });
  const rainSystem = new THREE.LineSegments(rainGeo, rainMat);
  rainSystem.visible = false;
  scene.add(rainSystem);

  // Fog setup (50%+ longer render/view distance!)
  scene.fog = new THREE.FogExp2(0x162b40, 0.00145);

  const fogColorDay = new THREE.Color(0x1b374d);
  const fogColorDusk = new THREE.Color(0x28264a);
  const fogColorNight = new THREE.Color(0x101e36);
  const fogColorRain = new THREE.Color(0x152736);
  const activeFogColor = new THREE.Color();

  let starTimer = 1.5;

  return {
    skyScene,
    skyMesh,
    sunLight,
    moonLight,
    hemiLight,
    ambientLight,
    terrainMesh,
    waterMesh,
    floraUniforms,
    bushes,
    solidObstacles,
    campBoxColliders,
    campCircleColliders,
    campFenceSegments,
    campChair,
    camps,
    digitizableProps,
    extraCamps,
    trees,
    treePlacementMeshes,
    stalkInstanceToTree,
    rainSystem,
    rainPositions,
    spores,
    shootingStars,
    campBeacon,
    tentDoorPos: camps[0].tentDoorPos,
    setTentFlapsOpen(open) {
      tentFlapsOpen = open;
      mainTentRig.open = open;
    },
    isTentFlapsOpen() {
      return mainTentRig.open;
    },
    syncNeedZoneVisibility(zones) {
      for (const z of zones) {
        const mats = needZoneHighlightMats.get(z.id);
        if (!mats) continue;
        for (const m of mats) {
          m.emissiveIntensity = z.discovered ? 0.92 : 0.08;
        }
      }
    },
    updateEnvironment(
      dt,
      elapsed,
      timeOfDayHours,
      weather,
      windAngle,
      windSpeed,
      playerPos,
      cameraPos,
      sc
    ) {
      // Update wind & flora uniforms
      floraUniforms.uTime.value = elapsed;
      lavaLampTimeUniform.value = elapsed;
      floraUniforms.uWindDir.value.set(Math.cos(windAngle), Math.sin(windAngle));
      const weatherWindBoost =
        weather === 'heavy_rain'
          ? 2.25
          : weather === 'rain'
            ? 1.65
            : weather === 'mist'
              ? 1.15
              : 1.0;
      floraUniforms.uWindStrength.value = (0.75 + windSpeed * 0.14) * weatherWindBoost;
      floraUniforms.uCameraPos.value.copy(cameraPos);

      // Distance-gate castShadow per spatial flora chunk (only chunks overlapping the 95m sun shadow frustum cast)
      if (Math.hypot(playerPos.x - lastShadowGateX, playerPos.z - lastShadowGateZ) >= 6) {
        lastShadowGateX = playerPos.x;
        lastShadowGateZ = playerPos.z;
        for (const ch of floraChunks) {
          const nearShadow =
            Math.hypot(playerPos.x - ch.cx, playerPos.z - ch.cz) <= ch.radius + 125;
          for (const obj of ch.shadowObjects) {
            obj.castShadow = nearShadow;
          }
        }
      }

      // Day-Night Cycle (2 real hours = 24h): Day spans 60% (06:00 -> 20:24, 14.4h); Night spans 40% (20:24 -> 06:00, 9.6h)
      const hNorm = ((timeOfDayHours % 24) + 24) % 24;
      let sunAngle: number;
      if (hNorm >= 6.0 && hNorm <= 20.4) {
        sunAngle = ((hNorm - 6.0) / 14.4) * Math.PI;
      } else {
        const nightElapsed = hNorm > 20.4 ? hNorm - 20.4 : hNorm + (24 - 20.4);
        sunAngle = Math.PI + (nightElapsed / 9.6) * Math.PI;
      }
      const sunY = Math.sin(sunAngle);
      const sunX = Math.cos(sunAngle);
      const daylight = THREE.MathUtils.clamp((sunY + 0.22) / 0.9, 0, 1);
      const twilight = THREE.MathUtils.clamp(1 - Math.abs(sunY) * 3.2, 0, 1);

      // Keep sky dome, celestial sphere & auroras centered on player;
      // rotate celestial sphere (stars, gas giant, moons) in exact planetary lockstep with Sun & Moon!
      skyMesh.position.copy(playerPos);
      skyCelestialGroup.position.copy(playerPos);
      skyCelestialGroup.rotation.z = sunAngle;
      skyAuroraGroup.position.copy(playerPos);
      skyAuroraGroup.rotation.y = Math.sin(elapsed * 0.04) * 0.05;
      skyOrbitGroup.position.copy(playerPos);
      planetMesh.rotation.y = elapsed * 0.004;

      // Update dynamic stylized alien clouds (smoothly morph size, altitude, density, color & opacity with weather)
      cloudGroup.position.set(playerPos.x, 0, playerPos.z);
      cloudPlayerPosUniform.value.set(playerPos.x, playerPos.z);
      const targetScale =
        weather === 'heavy_rain'
          ? 1.48
          : weather === 'rain'
            ? 1.24
            : weather === 'mist'
              ? 1.08
              : 0.85;
      const targetAltOff =
        weather === 'heavy_rain'
          ? -38
          : weather === 'rain'
            ? -18
            : weather === 'mist'
              ? -8
              : 18;
      const activeCloudCount =
        weather === 'heavy_rain'
          ? clouds.length
          : weather === 'rain'
            ? 24
            : weather === 'mist'
              ? 19
              : 13;
      const lerpAmt = Math.min(1, dt * 0.55);
      cloudScaleCur = THREE.MathUtils.lerp(cloudScaleCur, targetScale, lerpAmt);
      cloudAltOffsetCur = THREE.MathUtils.lerp(cloudAltOffsetCur, targetAltOff, lerpAmt);

      const cWindDx = Math.cos(windAngle) * windSpeed * (weather === 'heavy_rain' ? 2.4 : 1.6);
      const cWindDz = Math.sin(windAngle) * windSpeed * (weather === 'heavy_rain' ? 2.4 : 1.6);
      let cloudInstCursor = 0;
      for (let ci = 0; ci < clouds.length; ci++) {
        const cl = clouds[ci];
        cl.x += cWindDx * cl.speedMul * dt;
        cl.z += cWindDz * cl.speedMul * dt;
        if (cl.x > 800) cl.x -= 1600;
        else if (cl.x < -800) cl.x += 1600;
        if (cl.z > 800) cl.z -= 1600;
        else if (cl.z < -800) cl.z += 1600;
        if (ci >= activeCloudCount) continue;
        // Gentle living mushroom-cap breathing / billowing pulse per cloud
        const pulse = Math.sin(elapsed * 0.55 + cl.breathPhase);
        const breathXZ = 1 + pulse * 0.045;
        const breathY = 1 - pulse * 0.055;
        _cloudPos.set(cl.x, cl.y + cloudAltOffsetCur, cl.z);
        _cloudScale.set(
          cloudScaleCur * breathXZ,
          cloudScaleCur * breathY,
          cloudScaleCur * breathXZ
        );
        _cloudGrpMat.compose(_cloudPos, _cloudQuat, _cloudScale);
        const locals = cloudLobeLocalMats[ci];
        for (let li = 0; li < locals.length; li++) {
          _cloudTmpMat.multiplyMatrices(_cloudGrpMat, locals[li]);
          cloudInst.setMatrixAt(cloudInstCursor++, _cloudTmpMat);
        }
      }
      cloudInst.count = cloudInstCursor;
      cloudInst.instanceMatrix.needsUpdate = true;

      let targetOpacity = 0.54 + daylight * 0.1;
      if (weather === 'heavy_rain') {
        cloudTargetColor.setHex(0x364b5f);
        cloudTargetEmissive.setHex(0x0b1624);
        targetOpacity = 0.9;
      } else if (weather === 'rain') {
        cloudTargetColor.setHex(0x526e85);
        cloudTargetEmissive.setHex(0x132438);
        targetOpacity = 0.78;
      } else if (weather === 'mist') {
        cloudTargetColor.setHex(0x7aa4b8);
        cloudTargetEmissive.setHex(0x1e334a);
        targetOpacity = 0.68;
      } else {
        cloudTargetColor
          .setHex(0x2a3b63)
          .lerp(new THREE.Color(0xbce6f7), daylight);
        if (twilight > 0.1) {
          cloudTargetColor.lerp(new THREE.Color(0xd19ab8), twilight * 0.55);
        }
        cloudTargetEmissive
          .setHex(0x111c36)
          .lerp(new THREE.Color(0x284b6e), daylight);
      }

      // Smooth cross-fade between weather states (no abrupt popping!)
      cloudPuffMat.color.lerp(cloudTargetColor, lerpAmt);
      cloudPuffMat.emissive.lerp(cloudTargetEmissive, lerpAmt);
      cloudOpacityCur = THREE.MathUtils.lerp(cloudOpacityCur, targetOpacity, lerpAmt);
      cloudPuffMat.opacity = cloudOpacityCur;

      // Subtle living motion for the 10 cosmic skybox props (all riding the 2h planetary rotation)
      orbitalStation.rotation.y = elapsed * 0.035;
      orbitalStation.rotation.z = 0.15 + Math.sin(elapsed * 0.05) * 0.03;
      cometGroup.position.set(
        -560 + ((elapsed * 1.6) % 1120),
        520 - ((elapsed * 0.25) % 90),
        -880
      );
      binaryGroup.rotation.z = elapsed * 0.12;
      icePlanet.rotation.y = elapsed * 0.012;
      asteroidBeltGroup.rotation.y = elapsed * 0.004;
      for (const ast of beltAsteroids) {
        ast.mesh.rotation.x += ast.spin.x * dt;
        ast.mesh.rotation.y += ast.spin.y * dt;
        ast.mesh.rotation.z += ast.spin.z * dt;
      }
      relaySat.rotation.y = elapsed * 0.09;
      relayBeaconMat.color.setHex(Math.sin(elapsed * 3.5) > 0.35 ? 0x38bdf8 : 0x7c2d12);
      const pulsarPulse = 18 + Math.pow(0.5 + 0.5 * Math.sin(elapsed * 2.2), 3) * 20;
      pulsarSprite.scale.set(pulsarPulse, pulsarPulse, 1);

      // Position live 3D Sun & Moon along the exact same planetary rotation plane
      skySunGroup.position.set(sunX * 820, sunY * 820, -240);
      skySunGroup.visible = sunY > -0.14;
      sunCoreMat.color.setHex(twilight > 0.25 ? 0xff9f68 : 0xffdfad);
      const weatherSkyFade =
        weather === 'heavy_rain'
          ? 0.34
          : weather === 'rain'
            ? 0.5
            : weather === 'mist'
              ? 0.72
              : 1.0;
      sunCoronaMat.opacity = (0.7 + daylight * 0.3) * weatherSkyFade;

      const moonY = -sunY;
      const moonX = -sunX;
      skyMoonGroup.position.set(moonX * 800, moonY * 800, 220);
      skyMoonGroup.visible = moonY > -0.14;
      moonHaloMat.opacity = (0.65 + (1 - daylight) * 0.35) * weatherSkyFade;
      liveMoonMesh.rotation.y = elapsed * 0.01;

      // Subtle day/night shift on stars and auroras while preserving cosmic sky
      starMat.opacity = (0.48 + (1 - daylight) * 0.52) * weatherSkyFade;
      auroraMat.opacity = (0.36 + (1 - daylight) * 0.44) * weatherSkyFade;

      sunLight.position.set(
        playerPos.x + sunX * 160,
        Math.max(18, sunY * 180),
        playerPos.z - 50
      );
      sunLight.target.position.copy(playerPos);
      sunLight.target.updateMatrixWorld();

      // Sun tint & intensity
      if (twilight > 0.25) {
        sunLight.color.setHex(0xffa978);
      } else {
        sunLight.color.setHex(0xfff0db);
      }
      const weatherDim =
        weather === 'heavy_rain'
          ? 0.62
          : weather === 'rain'
            ? 0.74
            : weather === 'mist'
              ? 0.86
              : 1.0;
      // Dim alien sun: daytime illumination is ~30% brighter than night
      sunLight.intensity = (0.12 + daylight * 0.52) * weatherDim;

      // Moon / Nebula Rim Light tracks the live orbital Moon
      moonLight.position.set(
        playerPos.x + moonX * 150,
        Math.max(24, moonY * 170),
        playerPos.z + 50
      );
      moonLight.target.position.copy(playerPos);
      moonLight.target.updateMatrixWorld();
      moonLight.intensity = (0.68 - daylight * 0.14) * weatherDim;

      // Perpetual cosmic twilight floor; Day only ~30% brighter than Night
      hemiLight.intensity =
        (0.82 + daylight * 0.26) *
        (weather === 'heavy_rain' ? 0.8 : weather === 'rain' ? 0.9 : 1.0);
      ambientLight.intensity = 0.62 + daylight * 0.12;

      // Skybox stays vibrant & cosmic day and night (~30% brighter during day)
      const skyBrightness = 0.86 + daylight * 0.26;
      (skyMesh.material as THREE.MeshBasicMaterial).color.setRGB(
        skyBrightness * 0.94,
        skyBrightness * 0.98,
        Math.min(1.18, skyBrightness * 1.05)
      );

      // Fog transitions (extended render distance!)
      activeFogColor.copy(fogColorNight).lerp(fogColorDay, daylight);
      if (twilight > 0.1) activeFogColor.lerp(fogColorDusk, twilight * 0.55);
      if (weather === 'heavy_rain') activeFogColor.lerp(fogColorRain, 0.84);
      else if (weather === 'rain') activeFogColor.lerp(fogColorRain, 0.66);
      else if (weather === 'mist') activeFogColor.lerp(new THREE.Color(0x1e3c4f), 0.62);

      const fog = sc.fog as THREE.FogExp2;
      fog.color.copy(activeFogColor);
      fog.density =
        weather === 'heavy_rain'
          ? 0.00432
          : weather === 'rain'
            ? 0.00288
            : weather === 'mist'
              ? 0.0042
              : 0.00125;

      // Animated liquid water surface uniforms (waves, sky Fresnel, sun/moon glints, fog)
      waterUniforms.uTime.value = elapsed;
      waterfallTex.offset.y = (elapsed * 0.85) % 1;
      riverFlowTex.offset.y = -((elapsed * 0.42) % 1);
      sinkVortex.rotation.z = elapsed * 0.9;
      // Softly drift waterfall mist sprites gently upward & outward
      for (const mp of mistPuffs) {
        const t = ((elapsed * 0.18 + mp.phase) % 1);
        mp.sprite.position.set(
          mp.baseX + Math.sin(elapsed * 0.4 + mp.phase) * 0.85,
          mp.baseY + t * 2.2,
          mp.baseZ + Math.cos(elapsed * 0.35 + mp.phase) * 0.85
        );
        const s = mp.baseScale * (0.92 + t * 0.28);
        mp.sprite.scale.set(s, s * 0.65, 1);
        (mp.sprite.material as THREE.SpriteMaterial).opacity = 0.34 * Math.sin(t * Math.PI);
      }
      for (const fi of floatingIslands) {
        fi.group.position.y = fi.baseY + Math.sin(elapsed * 0.45 + fi.phase) * 0.55;
      }
      waterUniforms.uWindDir.value.copy(floraUniforms.uWindDir.value);
      waterUniforms.uWindStrength.value = floraUniforms.uWindStrength.value;
      waterUniforms.uCameraPos.value.copy(cameraPos);
      waterUniforms.uSunDir.value.set(sunX * 820, sunY * 820, -240).normalize();
      waterUniforms.uMoonDir.value.set(moonX * 800, moonY * 800, 220).normalize();
      waterUniforms.uDaylight.value = daylight;
      waterUniforms.uFogColor.value.copy(fog.color);
      waterUniforms.uFogDensity.value = fog.density;

      // Outpost beacon & alien firepit flicker + rising sparks & subtle holo-pulse across all 7 camps
      campBeacon.intensity = 1.4 + (1 - daylight) * 2.2 + Math.sin(elapsed * 14) * 0.12;
      const flameSx = 1 + Math.sin(elapsed * 19) * 0.14;
      const flameSy = 1 + Math.cos(elapsed * 23) * 0.22;
      const flameSz = 1 + Math.sin(elapsed * 17) * 0.14;
      const flameRotY = elapsed * 2.4;
      for (let i = 0; i < campStoveFlames.length; i++) {
        const f = campStoveFlames[i];
        f.scale.set(flameSx, flameSy, flameSz);
        f.rotation.y = flameRotY;
      }
      firePitLight.intensity = 1.8 + (1 - daylight) * 1.4 + Math.sin(elapsed * 18) * 0.28;

      const eAttr = fireEmbers.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < fireEmberCount; i++) {
        let ex = eAttr.getX(i) + Math.sin(elapsed * 3.2 + i * 1.9) * 0.18 * dt;
        let ey = eAttr.getY(i) + (0.65 + (i % 4) * 0.16) * dt;
        let ez = eAttr.getZ(i) + Math.cos(elapsed * 2.8 + i * 2.3) * 0.18 * dt;
        if (ey > 1.75) {
          ey = 0.22;
          ex = ((i % 7) - 3) * 0.055;
          ez = (((i * 3) % 7) - 3) * 0.055;
        }
        eAttr.setXYZ(i, ex, ey, ez);
      }
      eAttr.needsUpdate = true;
      holoCyanMat.opacity = 0.22 + Math.sin(elapsed * 2.4) * 0.04;
      fenceBarrierMat.opacity = 0.72 + Math.sin(elapsed * 3.1) * 0.08;
      const sweepY = Math.sin(elapsed * 0.45) * 0.62;
      for (let i = 0; i < campDishSweeps.length; i++) {
        campDishSweeps[i].rotation.y = sweepY;
      }
      const beaconOn = Math.sin(elapsed * 5.2) > 0;
      for (let i = 0; i < campWhipBeacons.length; i++) {
        campWhipBeacons[i].visible = beaconOn;
      }

      // Roll curved canvas tent door smoothly up the geodesic dome contour for every camp independently
      for (let ri = 0; ri < campTentRigs.length; ri++) {
        const rig = campTentRigs[ri];
        const flapTarget = rig.open ? 1 : 0;
        const moving = Math.abs(flapTarget - rig.anim) > 0.002;
        if (!moving && rig.initialized) continue;
        if (moving) {
          rig.anim += (flapTarget - rig.anim) * Math.min(1, dt * 6.5);
        } else {
          rig.anim = flapTarget;
        }
        rig.initialized = !moving;
        const curtainRemain = Math.max(0.001, 1 - rig.anim);
        const rollEdgeTheta = THREE.MathUtils.lerp(flapBotTheta, flapTopTheta + 0.01, rig.anim);

        // Clamp vertices cleanly up the curved sphere surface as curtain rolls upward
        const posAttr = rig.curtainGeo.attributes.position as THREE.BufferAttribute;
        if (rig.curtainMesh.visible || rig.anim < 0.985) {
          for (let i = 0; i < posAttr.count; i++) {
            const vc = curtainVertCoords[i];
            const th = Math.min(vc.theta, rollEdgeTheta);
            posAttr.setXYZ(
              i,
              -vc.r * Math.cos(vc.phi) * Math.sin(th),
              vc.r * Math.cos(th),
              vc.r * Math.sin(vc.phi) * Math.sin(th)
            );
          }
          posAttr.needsUpdate = true;
          rig.curtainGeo.computeVertexNormals();
        }
        rig.curtainMesh.visible = rig.anim < 0.985;
        rig.zipTrack.visible = rig.anim < 0.14;

        // Ride the rolled canvas bundle smoothly along the curved doorway arc & match horizontal chord width
        const rollR = flapRadius + 0.055;
        rig.canvasRollHolder.position.set(
          0,
          tentCenterY + rollR * Math.cos(rollEdgeTheta),
          rollR * Math.sin(rollEdgeTheta)
        );
        const rollWidthRatio = THREE.MathUtils.clamp(
          Math.sin(rollEdgeTheta) / Math.sin(flapBotTheta),
          0.78,
          1.05
        );
        const rollRadScale = 0.28 + (1 - curtainRemain) * 0.85;
        rig.rollMesh.scale.set(rollRadScale, rollWidthRatio, rollRadScale);
        // Keep cylinder aligned horizontally with zero Y-axis twist at the top!
        rig.rollMesh.rotation.set(0, 0, Math.PI * 0.5);
        rig.canvasRollHolder.rotation.x =
          rig.anim >= 0.995 ? 0 : -rig.anim * Math.PI * 2;
      }

      // Drifting mushroom/dandelion spores flutter gently in the wind around player
      const sAttr = spores.geometry.attributes.position as THREE.BufferAttribute;
      const windDx = Math.cos(windAngle) * windSpeed * 0.14;
      const windDz = Math.sin(windAngle) * windSpeed * 0.14;
      for (let i = 0; i < sporeCount; i++) {
        const flutterX = Math.sin(elapsed * 0.75 + i * 1.9) * 0.14;
        const flutterZ = Math.cos(elapsed * 0.65 + i * 2.3) * 0.14;
        let sx = sAttr.getX(i) + (windDx + flutterX) * dt;
        let sz = sAttr.getZ(i) + (windDz + flutterZ) * dt;
        let sy = sAttr.getY(i) + Math.sin(elapsed * 1.15 + i * 0.8) * 0.24 * dt;
        if (sx - playerPos.x > 100) sx -= 200;
        if (sx - playerPos.x < -100) sx += 200;
        if (sz - playerPos.z > 100) sz -= 200;
        if (sz - playerPos.z < -100) sz += 200;
        sAttr.setXYZ(i, sx, sy, sz);
      }
      sAttr.needsUpdate = true;

      // Weather: Wind-Reactive Light & Heavy Rain (streaks angled to exact wind direction & power)
      const isRaining = weather === 'rain' || weather === 'heavy_rain';
      const isHeavy = weather === 'heavy_rain';
      rainSystem.visible = isRaining;
      if (isRaining) {
        const activeDrops = isHeavy ? rainDrops : 850;
        rainGeo.setDrawRange(0, activeDrops * 2);
        rainMat.opacity = isHeavy ? 0.85 : 0.62;
        rainMat.color.setHex(isHeavy ? 0xbfefff : 0x9ce2ff);
        rainSystem.position.set(playerPos.x, playerPos.y, playerPos.z);

        const rAttr = rainSystem.geometry.attributes.position as THREE.BufferAttribute;
        // Scale horizontal velocity directly by windSpeed & windAngle so gusts visibly slant the rain
        const windFactor = isHeavy ? 1.8 : 1.45;
        const wx = Math.cos(windAngle) * windSpeed * windFactor;
        const wz = Math.sin(windAngle) * windSpeed * windFactor;
        const fallSpeed = isHeavy ? 38 : 28;
        // Longer, more obvious rain streaks along the exact 3D drop velocity vector
        const streakDt = isHeavy ? 0.022 : 0.034;
        const halfBox = 38;

        for (let i = 0; i < activeDrops; i++) {
          let x = rAttr.getX(i * 2) + wx * dt;
          let y = rAttr.getY(i * 2) - fallSpeed * dt;
          let z = rAttr.getZ(i * 2) + wz * dt;

          // Seamless horizontal wrap so strong winds never leave empty upwind gaps
          if (x > halfBox) x -= halfBox * 2;
          else if (x < -halfBox) x += halfBox * 2;
          if (z > halfBox) z -= halfBox * 2;
          else if (z < -halfBox) z += halfBox * 2;

          if (y < -4) {
            y = 30;
            x = (Math.random() - 0.5) * halfBox * 2;
            z = (Math.random() - 0.5) * halfBox * 2;
          }

          // Head of streak (lower) -> tail of streak (trailing strictly opposite velocity vector)
          rAttr.setXYZ(i * 2, x, y, z);
          rAttr.setXYZ(i * 2 + 1, x - wx * streakDt, y + fallSpeed * streakDt, z - wz * streakDt);
        }
        rAttr.needsUpdate = true;
      }

      // Shooting stars across cosmic skybox (doubled spawn rate)
      starTimer -= dt;
      if (starTimer <= 0) {
        starTimer = 2 + Math.random() * 4;
        const idle = shootingStars.find((s) => !s.line.visible);
        if (idle) {
          const ang = Math.random() * Math.PI * 2;
          const dist = 580;
          idle.line.position.set(
            playerPos.x + Math.cos(ang) * dist,
            240 + Math.random() * 140,
            playerPos.z + Math.sin(ang) * dist
          );
          idle.line.renderOrder = -12;
          (idle.line.material as THREE.LineBasicMaterial).depthWrite = false;
          idle.vel.set(
            (Math.random() - 0.5) * 140,
            -35 - Math.random() * 25,
            (Math.random() - 0.5) * 140
          );
          idle.life = 0;
          idle.maxLife = 1.2 + Math.random() * 0.7;
          idle.line.visible = true;
        }
      }
      for (const s of shootingStars) {
        if (!s.line.visible) continue;
        s.life += dt;
        s.line.position.addScaledVector(s.vel, dt);
        const alpha = Math.sin((s.life / s.maxLife) * Math.PI) * (0.45 + (1 - daylight) * 0.55);
        (s.line.material as THREE.LineBasicMaterial).opacity = Math.max(0, alpha);
        if (s.life >= s.maxLife || s.line.position.y < 140) {
          s.line.visible = false;
        }
      }

      return 1 - daylight;
    },
  };
}
