import * as THREE from 'three';
import { mergeAnimalBoneByVertexColor, mergeStaticSubtreeByMaterial } from './meshMerge';
import {
  ANIMAL_VISIBLE_DISTANCE,
  OUTPOST_POS,
  PLAYABLE_LIMIT,
  SPECIES_CONFIGS,
} from './config';
import {
  findNearestDryLand,
  getTerrainHeight,
  getTerrainNormal,
  WATER_LEVEL,
} from './terrain';
import { createMammalFurTexture, createReptileScaleTexture } from './textures';
import {
  AnimalActivity,
  NeedZone,
  PerkId,
  SpeciesConfig,
  SpeciesId,
  TrackType,
  VitalOrgan,
  WeatherType,
  WoundLethality,
  WoundRecord,
} from './types';

export function getWoundLethality(organ: VitalOrgan): WoundLethality {
  switch (organ) {
    case 'brain':
    case 'skull':
    case 'heart':
    case 'spine':
    case 'neck':
    case 'double_lung':
      return 'very_lethal';
    case 'single_lung':
      return 'medium';
    case 'limb_bone':
    case 'stomach':
    case 'intestines':
      return 'low';
    case 'flesh':
    default:
      return 'non_lethal';
  }
}

export interface AnimalEntity {
  id: string;
  speciesId: SpeciesId;
  config: SpeciesConfig;
  isMale: boolean;
  trophyScore: number;
  weightKg: number;
  root: THREE.Group;
  bodyGroup: THREE.Group;
  headGroup: THREE.Group;
  legs: THREE.Group[];
  tailGroup: THREE.Group | null;
  vitalMeshes: { mesh: THREE.Mesh; organ: VitalOrgan }[];
  x: number;
  y: number;
  z: number;
  yaw: number;
  health: number;
  maxHealth: number;
  bleedRate: number;
  woundLethality: WoundLethality;
  bleedTimeRemaining: number;
  maxBleedDuration: number;
  bleedLethal: boolean;
  bleedStartHealth: number;
  stumbleTimer: number;
  limpFactor: number;
  lastHitOrgan: VitalOrgan;
  lastHitWeapon: string;
  lastHitAmmo: string;
  lastHitDistance: number;
  wounds: WoundRecord[];
  killedByPredator: boolean;
  harvested: boolean;
  activity: AnimalActivity;
  targetX: number;
  targetZ: number;
  stateTimer: number;
  trackTimer: number;
  bloodTimer: number;
  alertness: number; // 0..1
  stalkTargetId: string | null;
  animPhase: number;
  callCooldown: number;
  isSwimming: boolean;
  waterPanicTimer: number;
  lastBehaviorPhase: 'sleep' | 'drink' | 'eat' | 'rest' | 'breed' | null;
  plannedPhase: 'sleep' | 'drink' | 'eat' | 'rest' | 'breed' | null;
  /** Internal physiological needs (0 = depleted/urgent, 100 = full/rested) */
  thirst: number; // drains fastest
  hunger: number; // drains medium
  stamina: number; // tiredness — drains slowest
  breedNeed: number; // invisible mating urge meter (0 = ready to seek mate, 100 = satisfied)
  breedCooldown: number; // seconds before seeking another mate
  breedPartnerId: string | null;
  breedTimer: number; // counts up during active mating (0..BREED_DURATION)
  heartSpawnTimer: number;
  isBaby: boolean;
  growthProgress: number; // 0 = newborn (0.48x), 1 = full adult (1.0x)
  motherId: string | null;
  adultWeightKg: number;
  adultTrophyScore: number;
  vocalTimer: number;
  stepAudioTimer: number;
  // Smooth terrain-aligned death animation state
  deathAnimProgress: number;
  deathDuration: number;
  deathSide: 1 | -1;
  deathStartRoll: number;
  deathStartBodyY: number;
  deathStartBodyX: number;
  deathStartHeadX: number;
  deathStartHeadZ: number;
  deathStartLegRots: number[];
  deathStartQuat: THREE.Quaternion;
  deathTargetQuat: THREE.Quaternion;
  deathNormal: THREE.Vector3;
  deathSettled: boolean;
  lodAccum: number;
  shadowEnabled: boolean;
}

export interface TrackSpawnRequest {
  animalId: string;
  speciesId: SpeciesId;
  type: TrackType;
  x: number;
  z: number;
  dirX: number;
  dirZ: number;
  activity: AnimalActivity;
  bleedRate?: number;
  lethality?: WoundLethality;
}

const _mammalFurCache = new Map<string, THREE.CanvasTexture>();
let _reptileScaleTex: THREE.CanvasTexture | null = null;
function getOrganicTexture(speciesId: SpeciesId): THREE.CanvasTexture {
  if (speciesId === 'miredrake') {
    if (!_reptileScaleTex) {
      _reptileScaleTex = createReptileScaleTexture();
    }
    return _reptileScaleTex;
  }
  let tex = _mammalFurCache.get(speciesId);
  if (!tex) {
    tex = createMammalFurTexture(speciesId === 'veilwing' ? 'voidhare' : speciesId);
    _mammalFurCache.set(speciesId, tex);
  }
  return tex;
}

const organicMatCache = new Map<string, THREE.MeshStandardMaterial>();
function makeOrganicMat(
  color: number,
  emissive = 0x000000,
  emissiveIntensity = 0,
  roughness = 0.64,
  surfaceMap: THREE.CanvasTexture | null = null,
  bumpScale = 0.018
): THREE.MeshStandardMaterial {
  const isGlowing = emissive !== 0 && emissiveIntensity > 0;
  const key = `${color}|${isGlowing ? emissive : color}|${isGlowing ? emissiveIntensity.toFixed(2) : '0.10'}|${surfaceMap ? Math.max(roughness, 0.58).toFixed(2) : roughness.toFixed(2)}|${surfaceMap ? surfaceMap.uuid : 'none'}|${surfaceMap ? bumpScale.toFixed(3) : '0'}`;
  const cached = organicMatCache.get(key);
  if (cached) return cached;
  const params: THREE.MeshStandardMaterialParameters = {
    color,
    emissive: isGlowing ? emissive : color,
    emissiveIntensity: isGlowing ? emissiveIntensity : 0.1,
    roughness: surfaceMap ? Math.max(roughness, 0.58) : roughness,
    metalness: surfaceMap ? 0.08 : 0.06,
    flatShading: false,
    side: THREE.DoubleSide,
  };
  if (surfaceMap) {
    params.map = surfaceMap;
    params.bumpMap = surfaceMap;
    params.bumpScale = bumpScale;
  }
  const mat = new THREE.MeshStandardMaterial(params);
  organicMatCache.set(key, mat);
  return mat;
}

/**
 * Collapses static sub-meshes inside rigid bone/limb groups using the shared recursive merger.
 */
function mergeDirectStaticMeshes(group: THREE.Object3D, skipSet?: Set<THREE.Object3D>): void {
  mergeStaticSubtreeByMaterial(group, skipSet);
  mergeAnimalBoneByVertexColor(group, skipSet);
}

function makeHitboxMat(organ: VitalOrgan): THREE.MeshBasicMaterial {
  const color =
    organ === 'heart'
      ? 0xff294d
      : organ === 'brain'
        ? 0xffd24c
        : organ === 'skull'
          ? 0xfef08a
          : organ === 'double_lung' || organ === 'single_lung'
            ? 0xff6e7a
            : organ === 'spine' || organ === 'neck'
              ? 0x70f5ff
              : organ === 'stomach' || organ === 'intestines'
                ? 0xe09f3e
                : organ === 'limb_bone'
                  ? 0xe2e8f0
                  : 0xffffff;
  return new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
  });
}

/**
 * Creates a smooth contoured quadruped torso from a [zNorm (-1..1), radius] profile
 * with lateral compression and subtle spinal arch so animals never look boxy.
 */
function buildSculptedTorsoGeo(
  profile: [number, number][],
  length: number,
  widthScale: number,
  heightScale: number,
  radialSegments = 16
): THREE.BufferGeometry {
  // Close both rear (-Z) and front (+Z) poles so torso is always a watertight solid shell
  const rearZ = profile[0][0] * (length * 0.5);
  const frontZ = profile[profile.length - 1][0] * (length * 0.5);
  const lathePts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, rearZ - 0.02),
    ...profile.map(
      ([zNorm, r]) => new THREE.Vector2(Math.max(0.01, r), zNorm * (length * 0.5))
    ),
    new THREE.Vector2(0.0, frontZ + 0.02),
  ];
  const geo = new THREE.LatheGeometry(lathePts, radialSegments);
  // Rotate so Y axis of lathe maps along +Z (rear -Z to chest +Z)
  geo.rotateX(Math.PI / 2);

  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const t = THREE.MathUtils.clamp((z / (length * 0.5) + 1) * 0.5, 0, 1);
    // Gentle spinal arch + tucked belly silhouette
    const spineArch = Math.sin(t * Math.PI) * 0.07;
    const bellyLift = y < 0 ? 0.86 : 1.05;
    pos.setXYZ(
      i,
      x * widthScale,
      y * heightScale * bellyLift + spineArch,
      z
    );
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a smoothly tapered organic curve (for curved horns, tusks, antlers, and sinuous tails).
 */
function buildTaperedCurveGeo(
  points: THREE.Vector3[],
  radStart: number,
  radEnd: number,
  tubularSegments = 14,
  radialSegments = 8
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points);
  const geo = new THREE.TubeGeometry(curve, tubularSegments, radStart, radialSegments, false);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const ringVerts = radialSegments + 1;

  for (let s = 0; s <= tubularSegments; s++) {
    const u = s / tubularSegments;
    const center = curve.getPointAt(u);
    const scale = THREE.MathUtils.lerp(1.0, radEnd / Math.max(0.001, radStart), u);
    for (let r = 0; r < ringVerts; r++) {
      const idx = s * ringVerts + r;
      if (idx >= pos.count) continue;
      const vx = pos.getX(idx) - center.x;
      const vy = pos.getY(idx) - center.y;
      const vz = pos.getZ(idx) - center.z;
      pos.setXYZ(
        idx,
        center.x + vx * scale,
        center.y + vy * scale,
        center.z + vz * scale
      );
    }
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds sculpted, higher-polygon organic alien wildlife with distinct species silhouettes
 * and anatomical vital hitboxes (brain, heart, lungs, spine, flesh).
 */
export function buildAnimalMesh(
  id: string,
  speciesId: SpeciesId,
  isMale: boolean
): {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  headGroup: THREE.Group;
  legs: THREE.Group[];
  tailGroup: THREE.Group | null;
  vitalMeshes: { mesh: THREE.Mesh; organ: VitalOrgan }[];
} {
  const cfg = SPECIES_CONFIGS[speciesId];
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const surfaceTex = getOrganicTexture(speciesId);
  const bumpAmt = speciesId === 'miredrake' ? 0.036 : 0.018;
  const roughAmt = speciesId === 'miredrake' ? 0.56 : 0.84;
  const primaryMat = makeOrganicMat(
    cfg.primaryColor,
    0x000000,
    0,
    roughAmt,
    surfaceTex,
    bumpAmt
  );
  const secondaryMat = makeOrganicMat(
    cfg.secondaryColor,
    0x000000,
    0,
    speciesId === 'miredrake' ? 0.52 : 0.84,
    surfaceTex,
    bumpAmt
  );
  const underbellyMat = makeOrganicMat(
    new THREE.Color(cfg.primaryColor).lerp(new THREE.Color(0xcde8f5), 0.25).getHex(),
    0x000000,
    0,
    roughAmt,
    surfaceTex,
    bumpAmt
  );
  const glowMat = makeOrganicMat(cfg.glowColor, cfg.glowColor, 0.9, 0.32);
  const eyeMat = new THREE.MeshBasicMaterial({ color: cfg.glowColor });
  const pupilMat = new THREE.MeshBasicMaterial({ color: 0x070a12 });

  const vitalMeshes: { mesh: THREE.Mesh; organ: VitalOrgan }[] = [];
  const addHitbox = (
    parent: THREE.Object3D,
    geo: THREE.BufferGeometry,
    organ: VitalOrgan,
    pos: [number, number, number],
    extraData?: Record<string, string>
  ): THREE.Mesh => {
    const m = new THREE.Mesh(geo, makeHitboxMat(organ));
    m.position.set(pos[0], pos[1], pos[2]);
    m.layers.set(1); // Physics-only layer: skipped by camera rendering (~700+ wasted draw calls/frame), raycasted by BallisticsSystem
    m.userData = { animalId: id, vitalOrgan: organ, ...(extraData ?? {}) };
    parent.add(m);
    vitalMeshes.push({ mesh: m, organ });
    return m;
  };

  // Species-tailored torso proportions & profiles
  let torsoProfile: [number, number][];
  let torsoLen = 1.65;
  let torsoW = 0.85;
  let torsoH = 0.95;
  let torsoY = 1.02;

  if (speciesId === 'voidhare') {
    // Compact rounded bunny torso with thick muscular hind haunches
    torsoProfile = [
      [-1.0, 0.08],
      [-0.78, 0.44],
      [-0.38, 0.56],
      [0.05, 0.5],
      [0.45, 0.44],
      [0.82, 0.36],
      [1.0, 0.14],
    ];
    torsoLen = 1.24;
    torsoW = 0.86;
    torsoH = 0.94;
    torsoY = 0.68;
  } else if (speciesId === 'gloomboar') {
    torsoProfile = [
      [-1.0, 0.08],
      [-0.78, 0.38],
      [-0.35, 0.48],
      [0.15, 0.56],
      [0.65, 0.58],
      [0.92, 0.44],
      [1.0, 0.18],
    ];
    torsoLen = 1.56;
    torsoW = 1.02;
    torsoH = 1.05;
    torsoY = 0.86;
  } else if (speciesId === 'sporewalker') {
    torsoProfile = [
      [-1.0, 0.08],
      [-0.8, 0.42],
      [-0.3, 0.5],
      [0.25, 0.56],
      [0.65, 0.62],
      [0.9, 0.48],
      [1.0, 0.18],
    ];
    torsoLen = 1.95;
    torsoW = 0.88;
    torsoH = 1.08;
    torsoY = 1.24;
  } else if (speciesId === 'rimeprowler') {
    torsoProfile = [
      [-1.0, 0.06],
      [-0.78, 0.33],
      [-0.35, 0.36],
      [0.08, 0.32],
      [0.52, 0.42],
      [0.85, 0.38],
      [1.0, 0.14],
    ];
    torsoLen = 1.78;
    torsoW = 0.78;
    torsoH = 0.86;
    torsoY = 0.92;
  } else {
    // miredrake: heavy low-slung 6-legged crocodilian predator torso
    torsoProfile = [
      [-1.0, 0.14],
      [-0.78, 0.34],
      [-0.3, 0.48],
      [0.2, 0.52],
      [0.68, 0.48],
      [0.92, 0.38],
      [1.0, 0.16],
    ];
    torsoLen = 2.02;
    torsoW = 1.12;
    torsoH = 0.72;
    torsoY = 0.64;
  }

  const torsoGeo = buildSculptedTorsoGeo(torsoProfile, torsoLen, torsoW, torsoH, 16);
  const torsoMesh = new THREE.Mesh(torsoGeo, primaryMat);
  torsoMesh.position.set(0, torsoY, 0.02);
  torsoMesh.castShadow = true;
  torsoMesh.receiveShadow = true;
  bodyGroup.add(torsoMesh);

  // Sculpted rib/belly underside contour
  const bellyGeo = new THREE.SphereGeometry(0.42, 14, 10);
  bellyGeo.scale(torsoW * 0.72, torsoH * 0.55, torsoLen * 0.82);
  const belly = new THREE.Mesh(bellyGeo, underbellyMat);
  belly.position.set(0, torsoY - 0.14, 0.05);
  bodyGroup.add(belly);

  // Solid brisket / chest core bridging torso front and neck base (prevents any hollow chest cavity)
  const chestGeo = new THREE.SphereGeometry(0.44, 14, 10);
  chestGeo.scale(torsoW * 0.82, torsoH * 0.84, 0.88);
  const chestMesh = new THREE.Mesh(chestGeo, primaryMat);
  chestMesh.position.set(0, torsoY + 0.06, torsoLen * 0.34);
  chestMesh.castShadow = true;
  chestMesh.receiveShadow = true;
  bodyGroup.add(chestMesh);

  // Species-specific dorsal crests / flank bioluminescence
  if (speciesId === 'gloomboar') {
    // Rugged ash-charcoal armored dorsal plates + sweeping spiked bristle mane + glowing violet flank nodes
    const bristleMat = new THREE.MeshStandardMaterial({
      color: 0x16141a,
      roughness: 0.9,
      metalness: 0.05,
      flatShading: true,
    });
    const armorMat = new THREE.MeshStandardMaterial({
      color: 0x28272e,
      roughness: 0.78,
      metalness: 0.14,
      flatShading: true,
    });

    // Armored dorsal ridge plates along the back
    for (let i = 0; i < 6; i++) {
      const zPos = 0.56 - i * 0.24;
      const plateGeo = new THREE.BoxGeometry(0.46 - i * 0.03, 0.09, 0.28);
      const plate = new THREE.Mesh(plateGeo, armorMat);
      plate.position.set(0, torsoY + 0.43 - i * 0.025, zPos);
      plate.rotation.x = -0.18 - i * 0.02;
      plate.castShadow = true;
      bodyGroup.add(plate);
    }

    // Swept-back spiked dorsal bristle crest / quills (tallest over hunched shoulders)
    for (let i = 0; i < 16; i++) {
      const t = i / 15;
      const zPos = 0.72 - t * 1.48;
      const arch = Math.sin(t * Math.PI);
      const spikeH = 0.16 + arch * 0.24 + (i < 5 ? 0.07 : 0);
      for (const sideOff of [-0.07, 0, 0.07]) {
        const spike = new THREE.Mesh(
          new THREE.ConeGeometry(0.024, spikeH * (sideOff === 0 ? 1.0 : 0.76), 5),
          bristleMat
        );
        spike.position.set(
          sideOff,
          torsoY + 0.46 + spikeH * 0.34 - t * 0.09,
          zPos
        );
        spike.rotation.x = -0.58 - t * 0.14;
        spike.rotation.z = sideOff * -1.8;
        spike.castShadow = true;
        bodyGroup.add(spike);
      }
    }

    // Soft glowing violet bioluminescent nodes along shoulders & upper flanks
    const nodePositions: [number, number, number, number][] = [
      [0.36, 0.12, 0.42, 0.042],
      [0.39, 0.22, 0.14, 0.034],
      [0.35, 0.16, -0.22, 0.036],
      [0.29, 0.24, -0.54, 0.028],
    ];
    for (const side of [-1, 1]) {
      for (const [nx, ny, nz, nr] of nodePositions) {
        const socket = new THREE.Mesh(
          new THREE.SphereGeometry(nr * 1.25, 7, 6),
          armorMat
        );
        socket.position.set(side * nx, torsoY + ny, nz);
        bodyGroup.add(socket);

        const node = new THREE.Mesh(
          new THREE.SphereGeometry(nr * 0.78, 7, 6),
          glowMat
        );
        node.position.set(side * (nx + 0.015), torsoY + ny, nz);
        bodyGroup.add(node);
      }
    }
  } else if (speciesId === 'rimeprowler') {
    // Sleek cosmic jaguar/panther: glowing violet bioluminescent rosette rings + cyan star pinpoints
    const rosetteMat = new THREE.MeshBasicMaterial({ color: 0xa66eff });
    const cyanPinMat = new THREE.MeshBasicMaterial({ color: 0x67e8f9 });
    const rosetteDefs: [number, number, number, number, boolean][] = [
      [0.32, 0.14, 0.44, 0.072, true], // prominent shoulder rosette
      [0.33, 0.24, 0.14, 0.056, false],
      [0.34, 0.04, 0.18, 0.048, true],
      [0.33, 0.18, -0.18, 0.062, false],
      [0.31, 0.06, -0.44, 0.05, true],
      [0.27, 0.22, -0.58, 0.046, false],
      [0.22, 0.36, 0.28, 0.042, false],
      [0.2, 0.34, -0.32, 0.042, false],
    ];
    for (const side of [-1, 1]) {
      for (const [rx, ry, rz, rad, hasCyan] of rosetteDefs) {
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(rad, rad * 0.22, 6, 14),
          rosetteMat
        );
        ring.position.set(side * rx, torsoY + ry, rz);
        ring.rotation.y = Math.PI / 2;
        bodyGroup.add(ring);

        const core = new THREE.Mesh(
          new THREE.SphereGeometry(rad * 0.26, 6, 6),
          hasCyan ? cyanPinMat : rosetteMat
        );
        core.position.set(side * (rx + 0.008), torsoY + ry, rz);
        bodyGroup.add(core);
      }
      // Subtle glowing flank spine spots
      for (let s = 0; s < 4; s++) {
        const sp = new THREE.Mesh(
          new THREE.SphereGeometry(0.024, 6, 6),
          s % 2 === 0 ? rosetteMat : cyanPinMat
        );
        sp.position.set(side * 0.12, torsoY + 0.39 - s * 0.015, 0.56 - s * 0.36);
        bodyGroup.add(sp);
      }
    }
  } else if (speciesId === 'miredrake') {
    // Cluster of jagged amethyst-violet crystal dorsal ridges & cyan fissure bases
    const drakeCrystalMat = new THREE.MeshStandardMaterial({
      color: cfg.secondaryColor,
      emissive: 0x341b66,
      emissiveIntensity: 0.45,
      roughness: 0.28,
      metalness: 0.22,
      flatShading: true,
    });
    for (let i = 0; i < 8; i++) {
      const zPos = 0.68 - i * 0.21;
      const midBoost = 1.15 - Math.abs(i - 3.2) * 0.12;
      // Central tall crystal spire
      const cGeo = new THREE.ConeGeometry(0.14 * midBoost, 0.44 * midBoost, 5);
      const cMesh = new THREE.Mesh(cGeo, drakeCrystalMat);
      cMesh.position.set((i % 2 === 0 ? 1 : -1) * 0.04, torsoY + torsoH * 0.42, zPos);
      cMesh.rotation.set(-0.32, i * 0.7, (i % 2 === 0 ? -1 : 1) * 0.12);
      cMesh.castShadow = true;
      bodyGroup.add(cMesh);

      // Flanking angled amethyst shoulder/back crystals + glowing cyan seam beads
      for (const side of [-1, 1]) {
        const sGeo = new THREE.ConeGeometry(0.105 * midBoost, 0.31 * midBoost, 5);
        const sMesh = new THREE.Mesh(sGeo, drakeCrystalMat);
        sMesh.position.set(
          side * (0.22 + (i % 2) * 0.06),
          torsoY + torsoH * 0.34,
          zPos + 0.04
        );
        sMesh.rotation.set(-0.28, side * 0.4, -side * 0.46);
        bodyGroup.add(sMesh);

        if (i % 2 === 0) {
          const gemNode = new THREE.Mesh(
            new THREE.OctahedronGeometry(0.042, 0),
            glowMat
          );
          gemNode.position.set(
            side * 0.34,
            torsoY + 0.06 + (i % 3) * 0.04,
            zPos
          );
          bodyGroup.add(gemNode);
        }
      }
    }
  } else if (speciesId === 'sporewalker') {
    // Glowing emerald spore clusters across flanks, ribs & haunches + mini mushrooms along spine & shoulder
    const capStemGeo = new THREE.CylinderGeometry(0.012, 0.02, 0.13, 7);
    const capDomeGeo = new THREE.SphereGeometry(0.068, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.58);
    const addMiniMush = (
      px: number,
      py: number,
      pz: number,
      sc: number,
      rx = 0,
      rz = 0
    ) => {
      const mGrp = new THREE.Group();
      mGrp.position.set(px, py, pz);
      mGrp.rotation.set(rx, 0, rz);
      mGrp.scale.setScalar(sc);
      const stem = new THREE.Mesh(capStemGeo, glowMat);
      stem.position.y = 0.06;
      mGrp.add(stem);
      const dome = new THREE.Mesh(capDomeGeo, glowMat);
      dome.position.y = 0.115;
      mGrp.add(dome);
      bodyGroup.add(mGrp);
    };

    // Spine & shoulder mushroom colony
    const spineMush: [number, number, number, number, number, number][] = [
      [0.02, torsoY + 0.5, 0.45, 1.35, 0.1, -0.08],
      [-0.06, torsoY + 0.46, 0.24, 0.9, 0.05, 0.2],
      [0.04, torsoY + 0.47, 0.02, 1.15, -0.05, -0.15],
      [-0.03, torsoY + 0.44, -0.22, 0.85, -0.1, 0.12],
      [0.01, torsoY + 0.41, -0.44, 1.05, -0.15, -0.05],
      [0.07, torsoY + 0.36, -0.64, 0.75, -0.2, -0.22],
      [0.24, torsoY + 0.12, 0.62, 1.1, 0.35, -0.7],
      [-0.22, torsoY + 0.05, 0.56, 0.85, 0.28, 0.75],
    ];
    for (const [mx, my, mz, sc, rx, rz] of spineMush) {
      addMiniMush(mx, my, mz, sc, rx, rz);
    }

    // Glowing emerald spore rings & freckles along ribs, flanks, and haunches
    const sporeGeo = new THREE.SphereGeometry(0.048, 8, 6);
    const flankCoords: [number, number, number][] = [
      [0.39, torsoY + 0.16, 0.35],
      [0.42, torsoY + 0.04, 0.12],
      [0.38, torsoY + 0.18, -0.14],
      [0.35, torsoY - 0.02, -0.35],
      [0.32, torsoY + 0.14, -0.56],
      [0.36, torsoY + 0.24, 0.54],
    ];
    for (const [fx, fy, fz] of flankCoords) {
      for (const side of [-1, 1]) {
        const orb = new THREE.Mesh(sporeGeo, glowMat);
        orb.scale.set(0.45, 0.9, 1.15);
        orb.position.set(side * fx, fy, fz);
        bodyGroup.add(orb);
      }
    }
  } else if (speciesId === 'voidhare') {
    // Glowing emerald bioluminescent chest & flank spots matching alien rabbit reference
    const spotGeo = new THREE.SphereGeometry(0.052, 8, 6);
    const chestCoords: [number, number, number, number][] = [
      [0, torsoY - 0.06, 0.56, 1.3],
      [0.11, torsoY + 0.02, 0.52, 0.95],
      [-0.11, torsoY + 0.02, 0.52, 0.95],
      [0, torsoY - 0.22, 0.48, 1.05],
    ];
    for (const [cx, cy, cz, sc] of chestCoords) {
      const orb = new THREE.Mesh(spotGeo, glowMat);
      orb.scale.set(0.9 * sc, 1.1 * sc, 0.65 * sc);
      orb.position.set(cx, cy, cz);
      bodyGroup.add(orb);
    }

    const flankSpots: [number, number, number, number][] = [
      [0.37, torsoY + 0.12, 0.12, 1.25],
      [0.4, torsoY - 0.02, -0.06, 1.0],
      [0.41, torsoY + 0.18, -0.22, 1.35],
      [0.38, torsoY + 0.02, -0.36, 0.95],
      [0.33, torsoY + 0.16, -0.48, 0.85],
    ];
    for (const [fx, fy, fz, sc] of flankSpots) {
      for (const side of [-1, 1]) {
        const s = new THREE.Mesh(spotGeo, glowMat);
        s.scale.set(0.45 * sc, 0.9 * sc, 1.15 * sc);
        s.position.set(side * fx, fy, fz);
        bodyGroup.add(s);
      }
    }
  } else {
    // Bioluminescent flank spots & dorsal ridge orbs
    const nodeGeo = new THREE.SphereGeometry(0.055, 8, 6);
    for (let i = 0; i < 5; i++) {
      const dors = new THREE.Mesh(nodeGeo, glowMat);
      dors.scale.set(0.7, 0.6, 1.6);
      dors.position.set(0, torsoY + torsoH * 0.46 - i * 0.02, 0.5 - i * 0.28);
      bodyGroup.add(dors);

      for (const side of [-1, 1]) {
        const spot = new THREE.Mesh(nodeGeo, glowMat);
        spot.scale.set(0.4, 0.7, 1.2);
        spot.position.set(
          side * torsoW * 0.42,
          torsoY + 0.08 + (i % 2) * 0.06,
          0.42 - i * 0.25
        );
        bodyGroup.add(spot);
      }
    }
  }

  // Curved Neck & Sculpted Head Assembly
  const headGroup = new THREE.Group();
  headGroup.position.set(0, torsoY + 0.22, torsoLen * 0.44);
  bodyGroup.add(headGroup);

  const neckLen =
    speciesId === 'sporewalker'
      ? 0.96
      : speciesId === 'voidhare'
        ? 0.22
        : speciesId === 'gloomboar'
          ? 0.26
          : speciesId === 'miredrake'
            ? 0.56
            : 0.42;

  const neckCurvePts =
    speciesId === 'gloomboar'
      ? [new THREE.Vector3(0, -0.05, 0), new THREE.Vector3(0, 0.02, 0.14), new THREE.Vector3(0, 0.06, 0.28)]
      : speciesId === 'miredrake'
        ? [new THREE.Vector3(0, -0.02, 0), new THREE.Vector3(0, 0.12, 0.26), new THREE.Vector3(0, 0.24, 0.48)]
        : [
            new THREE.Vector3(0, -0.04, 0),
            new THREE.Vector3(0, neckLen * 0.42, 0.14),
            new THREE.Vector3(0, neckLen * 0.78, 0.26),
          ];

  const neckRadBase =
    speciesId === 'gloomboar' ? 0.34 : speciesId === 'sporewalker' ? 0.28 : 0.23;
  const neckRadTop =
    speciesId === 'gloomboar' ? 0.27 : speciesId === 'sporewalker' ? 0.17 : 0.16;

  const neckGeo = buildTaperedCurveGeo(neckCurvePts, neckRadBase, neckRadTop, 10, 12);
  const neckMesh = new THREE.Mesh(neckGeo, primaryMat);
  neckMesh.castShadow = true;
  headGroup.add(neckMesh);

  // Solid sphere cap sealing the bottom of the curved TubeGeometry neck into the chest
  const neckBaseCap = new THREE.Mesh(
    new THREE.SphereGeometry(neckRadBase * 1.05, 10, 8),
    primaryMat
  );
  neckBaseCap.position.set(0, -0.04, 0);
  headGroup.add(neckBaseCap);

  const headTip = neckCurvePts[neckCurvePts.length - 1];
  const skullY = headTip.y + 0.04;
  const skullZ = headTip.z + 0.08;

  // Rounded cranium + sculpted brow + tapered muzzle + lower jaw
  const skullGeo = new THREE.SphereGeometry(
    speciesId === 'gloomboar' ? 0.3 : speciesId === 'miredrake' ? 0.3 : 0.24,
    14,
    12
  );
  if (speciesId === 'miredrake') {
    // Broad, flattened crocodilian skull with heavy brow shelf
    skullGeo.scale(1.18, 0.56, 1.18);
  } else {
    skullGeo.scale(0.88, 0.84, 1.22);
  }
  const skull = new THREE.Mesh(skullGeo, primaryMat);
  skull.position.set(0, skullY, skullZ);
  skull.castShadow = true;
  headGroup.add(skull);

  const muzzleLen =
    speciesId === 'miredrake'
      ? 0.72
      : speciesId === 'sporewalker'
        ? 0.46
        : speciesId === 'voidhare'
          ? 0.21
          : speciesId === 'rimeprowler'
            ? 0.26
            : 0.38;

  if (speciesId === 'miredrake') {
    // Sculpted broad, flattened armored alligator upper snout (charcoal scales, wide rounded tip)
    const upperSnoutShape = new THREE.Shape();
    upperSnoutShape.moveTo(-0.27, 0);
    upperSnoutShape.quadraticCurveTo(-0.24, muzzleLen * 0.48, -0.175, muzzleLen * 0.82);
    upperSnoutShape.quadraticCurveTo(-0.15, muzzleLen, 0, muzzleLen * 1.03);
    upperSnoutShape.quadraticCurveTo(0.15, muzzleLen, 0.175, muzzleLen * 0.82);
    upperSnoutShape.quadraticCurveTo(0.24, muzzleLen * 0.48, 0.27, 0);
    upperSnoutShape.closePath();

    const upperSnoutGeo = new THREE.ExtrudeGeometry(upperSnoutShape, {
      depth: 0.11,
      bevelEnabled: true,
      bevelThickness: 0.032,
      bevelSize: 0.025,
      bevelSegments: 2,
    });
    upperSnoutGeo.rotateX(Math.PI / 2);
    const upperSnout = new THREE.Mesh(upperSnoutGeo, primaryMat);
    upperSnout.position.set(0, skullY + 0.055, skullZ + 0.1);
    upperSnout.castShadow = true;
    headGroup.add(upperSnout);

    // Armored dorsal snout osteoderm ridges + twin raised alligator nostrils
    for (let s = 0; s < 3; s++) {
      for (const side of [-1, 1]) {
        const scute = new THREE.Mesh(
          new THREE.ConeGeometry(0.036, 0.055, 5),
          primaryMat
        );
        scute.position.set(side * (0.095 - s * 0.014), skullY + 0.085, skullZ + 0.28 + s * 0.14);
        scute.rotation.x = -0.35;
        headGroup.add(scute);
      }
    }
    const nostrilPitMat = new THREE.MeshBasicMaterial({ color: 0x090b10 });
    for (const side of [-1, 1]) {
      const nBump = new THREE.Mesh(
        new THREE.SphereGeometry(0.052, 8, 6),
        primaryMat
      );
      nBump.scale.set(1.05, 0.65, 1.15);
      nBump.position.set(side * 0.075, skullY + 0.075, skullZ + muzzleLen * 0.94);
      headGroup.add(nBump);
      const nPit = new THREE.Mesh(new THREE.SphereGeometry(0.02, 6, 6), nostrilPitMat);
      nPit.position.set(side * 0.075, skullY + 0.086, skullZ + muzzleLen * 0.98);
      headGroup.add(nPit);
    }

    // Tapered, sculpted lower alligator jaw (no boxy rectangle!) angled down in open snarl
    const lowerJawShape = new THREE.Shape();
    lowerJawShape.moveTo(-0.23, 0);
    lowerJawShape.quadraticCurveTo(-0.2, muzzleLen * 0.5, -0.145, muzzleLen * 0.8);
    lowerJawShape.quadraticCurveTo(-0.11, muzzleLen * 0.94, 0, muzzleLen * 0.96);
    lowerJawShape.quadraticCurveTo(0.11, muzzleLen * 0.94, 0.145, muzzleLen * 0.8);
    lowerJawShape.quadraticCurveTo(0.2, muzzleLen * 0.5, 0.23, 0);
    lowerJawShape.closePath();

    const lowerJawGeo = new THREE.ExtrudeGeometry(lowerJawShape, {
      depth: 0.068,
      bevelEnabled: true,
      bevelThickness: 0.022,
      bevelSize: 0.018,
      bevelSegments: 2,
    });
    lowerJawGeo.rotateX(Math.PI / 2);
    const lowerJaw = new THREE.Mesh(lowerJawGeo, primaryMat);
    lowerJaw.position.set(0, skullY - 0.065, skullZ + 0.06);
    lowerJaw.rotation.x = 0.28;
    lowerJaw.castShadow = true;
    headGroup.add(lowerJaw);

    // Glowing electric cyan inner mouth cavern & forked alien tongue
    const throatCore = new THREE.Mesh(
      new THREE.SphereGeometry(0.15, 10, 8),
      glowMat
    );
    throatCore.scale.set(0.95, 0.42, 1.45);
    throatCore.position.set(0, skullY - 0.09, skullZ + 0.26);
    headGroup.add(throatCore);

    const tongueMat = new THREE.MeshStandardMaterial({
      color: 0x3b2a5e,
      emissive: 0x2fd8ff,
      emissiveIntensity: 0.55,
      roughness: 0.35,
    });
    const tongue = new THREE.Mesh(
      new THREE.BoxGeometry(0.13, 0.022, 0.34),
      tongueMat
    );
    tongue.position.set(0, skullY - 0.125, skullZ + 0.4);
    tongue.rotation.x = 0.28;
    headGroup.add(tongue);

    // Sharp interlocking ivory alligator fangs along both tapered jawlines
    const fangMat = new THREE.MeshStandardMaterial({
      color: 0xf1ebd8,
      roughness: 0.38,
      flatShading: true,
    });
    for (let f = 0; f < 6; f++) {
      const t = f / 5;
      const fz = skullZ + 0.22 + t * (muzzleLen * 0.68);
      const halfW = THREE.MathUtils.lerp(0.22, 0.12, t);
      const fScale = f === 1 || f === 3 ? 1.38 : 1.0;
      const fangGeo = new THREE.ConeGeometry(0.017 * fScale, 0.072 * fScale, 5);
      for (const side of [-1, 1]) {
        const upFang = new THREE.Mesh(fangGeo, fangMat);
        upFang.rotation.x = Math.PI;
        upFang.position.set(side * halfW, skullY - 0.07, fz);
        headGroup.add(upFang);

        const lowFang = new THREE.Mesh(fangGeo, fangMat);
        lowFang.rotation.x = 0.28;
        lowFang.position.set(
          side * (halfW * 0.88),
          skullY - 0.09 - Math.sin(0.28) * (fz - (skullZ + 0.06)),
          fz - 0.02
        );
        headGroup.add(lowFang);
      }
    }

    // Heavy armored supraorbital brow ridges shielding the recessed eye clusters
    for (const side of [-1, 1]) {
      const brow = new THREE.Mesh(
        new THREE.BoxGeometry(0.11, 0.055, 0.24),
        primaryMat
      );
      brow.position.set(side * 0.21, skullY + 0.135, skullZ + 0.1);
      brow.rotation.set(0.08, side * -0.14, side * -0.18);
      headGroup.add(brow);
    }
  } else {
    const muzzleGeo = new THREE.CylinderGeometry(
      speciesId === 'gloomboar' ? 0.13 : 0.085,
      0.19,
      muzzleLen,
      12
    );
    muzzleGeo.rotateX(Math.PI / 2);
    const muzzle = new THREE.Mesh(muzzleGeo, secondaryMat);
    muzzle.position.set(0, skullY - 0.04, skullZ + 0.18 + muzzleLen * 0.4);
    muzzle.rotation.x = 0.12;
    muzzle.castShadow = true;
    headGroup.add(muzzle);

    // Nose tip / boar snout disc
    const noseGeo =
      speciesId === 'gloomboar'
        ? new THREE.CylinderGeometry(0.14, 0.14, 0.06, 12)
        : new THREE.SphereGeometry(0.08, 10, 8);
    if (speciesId === 'gloomboar') noseGeo.rotateX(Math.PI / 2);
    const nose = new THREE.Mesh(
      noseGeo,
      speciesId === 'gloomboar' ? underbellyMat : secondaryMat
    );
    nose.position.set(0, skullY - 0.06, skullZ + 0.2 + muzzleLen * 0.84);
    headGroup.add(nose);

    // Lower jaw contour
    const jawGeo = new THREE.CapsuleGeometry(0.065, muzzleLen * 0.55, 6, 10);
    jawGeo.rotateX(Math.PI / 2);
    const jaw = new THREE.Mesh(jawGeo, underbellyMat);
    jaw.position.set(0, skullY - 0.12, skullZ + 0.16 + muzzleLen * 0.32);
    headGroup.add(jaw);
  }

  // Sculpted Ears
  if (speciesId === 'voidhare') {
    // Giant upright alien rabbit ears with glowing emerald inner membranes
    const earOuterGeo = new THREE.CapsuleGeometry(0.085, 0.54, 6, 10);
    earOuterGeo.scale(1.15, 1.0, 0.48);
    const earInnerGeo = new THREE.CapsuleGeometry(0.056, 0.44, 6, 10);
    earInnerGeo.scale(1.05, 1.0, 0.25);
    const earHeightScale = isMale ? 1.08 : 0.98;

    for (const side of [-1, 1]) {
      const earGrp = new THREE.Group();
      earGrp.position.set(side * 0.13, skullY + 0.18, skullZ - 0.06);
      earGrp.rotation.set(-0.18, side * 0.18, -side * 0.22);
      earGrp.scale.set(1, earHeightScale, 1);

      const outer = new THREE.Mesh(earOuterGeo, secondaryMat);
      outer.position.y = 0.32;
      outer.castShadow = true;
      earGrp.add(outer);

      const inner = new THREE.Mesh(earInnerGeo, glowMat);
      inner.position.set(0, 0.32, 0.028);
      earGrp.add(inner);

      headGroup.add(earGrp);
    }

    // Glowing emerald brow lines sweeping up from nose bridge
    for (const side of [-1, 1]) {
      const brow = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.015, 0.16, 4, 6),
        glowMat
      );
      brow.position.set(side * 0.09, skullY + 0.1, skullZ + 0.14);
      brow.rotation.set(0.75, 0, -side * 0.22);
      headGroup.add(brow);
    }
  } else if (speciesId !== 'miredrake') {
    const earGeo = new THREE.ConeGeometry(
      speciesId === 'rimeprowler' ? 0.075 : 0.07,
      speciesId === 'rimeprowler' ? 0.2 : 0.26,
      8
    );
    earGeo.scale(0.55, 1, 1.15);
    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(earGeo, primaryMat);
      ear.position.set(side * 0.17, skullY + 0.17, skullZ - 0.1);
      ear.rotation.set(-0.35, side * 0.2, -side * 0.45);
      headGroup.add(ear);
    }
  }

  // Glowing alien eyes with dark pupils (recessed 3-eye cluster under brow ridges on Mire-Drake!)
  const eyeScale = speciesId === 'voidhare' ? 1.48 : speciesId === 'miredrake' ? 0.92 : 1.0;
  const eyeGeo = new THREE.SphereGeometry(0.044 * eyeScale, 10, 8);
  const pupilGeo = new THREE.SphereGeometry(0.022 * eyeScale, 8, 6);
  for (const side of [-1, 1]) {
    const eyeX = speciesId === 'miredrake' ? side * 0.215 : side * 0.18;
    const eyeY = speciesId === 'miredrake' ? skullY + 0.09 : skullY + 0.05;
    const eyeZ = speciesId === 'miredrake' ? skullZ + 0.12 : skullZ + 0.15;
    const e1 = new THREE.Mesh(eyeGeo, eyeMat);
    e1.position.set(eyeX, eyeY, eyeZ);
    headGroup.add(e1);

    const p1 = new THREE.Mesh(pupilGeo, pupilMat);
    if (speciesId === 'voidhare' || speciesId === 'miredrake') {
      p1.scale.set(0.55, 1.35, 0.85);
    }
    p1.position.set(
      eyeX + side * (0.022 * eyeScale),
      eyeY,
      eyeZ + 0.022 * eyeScale
    );
    headGroup.add(p1);

    if (speciesId === 'rimeprowler') {
      // Remove extra secondary eyes — use single intense glowing pale-lavender eyes matching concept art
      const innerEye = new THREE.Mesh(
        new THREE.SphereGeometry(0.032, 8, 6),
        new THREE.MeshBasicMaterial({ color: 0xe9d5ff })
      );
      innerEye.position.set(
        eyeX + side * 0.024,
        eyeY + 0.002,
        eyeZ + 0.025
      );
      headGroup.add(innerEye);

      // Glowing violet brow/forehead rosettes + cheek spots
      const foreheadDot = new THREE.Mesh(
        new THREE.SphereGeometry(0.018, 6, 6),
        glowMat
      );
      foreheadDot.position.set(side * 0.08, skullY + 0.16, skullZ + 0.14);
      headGroup.add(foreheadDot);

      const cheekRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.036, 0.009, 6, 12),
        glowMat
      );
      cheekRing.position.set(side * 0.19, skullY - 0.03, skullZ + 0.12);
      cheekRing.rotation.y = side * 1.25;
      headGroup.add(cheekRing);

      // Fine luminous white whiskers sweeping back from muzzle
      const whiskerMat = new THREE.MeshBasicMaterial({
        color: 0xdbeafe,
        transparent: true,
        opacity: 0.72,
      });
      for (let wi = 0; wi < 3; wi++) {
        const wPts = [
          new THREE.Vector3(side * 0.1, skullY - 0.065 - wi * 0.018, skullZ + 0.34),
          new THREE.Vector3(side * 0.25, skullY - 0.075 - wi * 0.022, skullZ + 0.3),
          new THREE.Vector3(side * 0.36, skullY - 0.1 - wi * 0.028, skullZ + 0.2),
        ];
        const wGeo = new THREE.BufferGeometry().setFromPoints(wPts);
        headGroup.add(new THREE.Line(wGeo, whiskerMat));
      }
    } else if (speciesId === 'miredrake') {
      // Twin smaller glowing cyan satellite eyes tucked along the armored temple
      for (const [ey, ez, sc] of [
        [0.09, -0.01, 0.56],
        [0.025, 0.0, 0.48],
      ] as const) {
        const satEye = new THREE.Mesh(eyeGeo, eyeMat);
        satEye.scale.setScalar(sc);
        satEye.position.set(side * 0.235, skullY + ey, skullZ + ez);
        headGroup.add(satEye);
      }
    }
  }

  // Curved multi-polygon horns, antlers, tusks, and crests
  const trophySize = isMale ? 1.24 : 0.72;
  if (speciesId === 'sporewalker') {
    // Sweeping branched elk/stag antlers with living bioluminescent mushrooms sprouting on beams
    const antlerCapStem = new THREE.CylinderGeometry(0.012, 0.02, 0.12, 7);
    const antlerCapDome = new THREE.SphereGeometry(0.068, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.58);
    const addAntlerMush = (
      ax: number,
      ay: number,
      az: number,
      sc: number,
      rz = 0
    ) => {
      const m = new THREE.Group();
      m.position.set(ax, ay, az);
      m.rotation.z = rz;
      m.scale.setScalar(sc);
      const st = new THREE.Mesh(antlerCapStem, glowMat);
      st.position.y = 0.055;
      m.add(st);
      const dm = new THREE.Mesh(antlerCapDome, glowMat);
      dm.position.y = 0.105;
      m.add(dm);
      headGroup.add(m);
    };

    // Also add 2 small glowing mushrooms on neck base matching concept art
    addAntlerMush(0.14, skullY - 0.36, skullZ - 0.12, 0.9, -0.55);
    addAntlerMush(-0.12, skullY - 0.24, skullZ - 0.18, 0.75, 0.5);

    for (const side of [-1, 1]) {
      // Main sweeping antler beam
      const beamPts = [
        new THREE.Vector3(side * 0.1, skullY + 0.14, skullZ - 0.02),
        new THREE.Vector3(side * 0.3 * trophySize, skullY + 0.38 * trophySize, skullZ - 0.16),
        new THREE.Vector3(side * 0.54 * trophySize, skullY + 0.7 * trophySize, skullZ - 0.22),
        new THREE.Vector3(side * 0.5 * trophySize, skullY + 1.06 * trophySize, skullZ - 0.08),
      ];
      headGroup.add(
        new THREE.Mesh(
          buildTaperedCurveGeo(beamPts, 0.052, 0.015, 16, 8),
          secondaryMat
        )
      );

      // Forward brow tine
      const browPts = [
        new THREE.Vector3(side * 0.18 * trophySize, skullY + 0.24 * trophySize, skullZ - 0.08),
        new THREE.Vector3(side * 0.28 * trophySize, skullY + 0.34 * trophySize, skullZ + 0.14),
        new THREE.Vector3(side * 0.24 * trophySize, skullY + 0.54 * trophySize, skullZ + 0.26),
      ];
      headGroup.add(
        new THREE.Mesh(
          buildTaperedCurveGeo(browPts, 0.032, 0.01, 10, 7),
          secondaryMat
        )
      );

      // Mid trez tine
      const midPts = [
        new THREE.Vector3(side * 0.42 * trophySize, skullY + 0.54 * trophySize, skullZ - 0.2),
        new THREE.Vector3(side * 0.46 * trophySize, skullY + 0.72 * trophySize, skullZ + 0.06),
        new THREE.Vector3(side * 0.38 * trophySize, skullY + 0.92 * trophySize, skullZ + 0.16),
      ];
      headGroup.add(
        new THREE.Mesh(
          buildTaperedCurveGeo(midPts, 0.03, 0.01, 10, 7),
          secondaryMat
        )
      );

      // Upper crown fork tine
      const crownPts = [
        new THREE.Vector3(side * 0.52 * trophySize, skullY + 0.8 * trophySize, skullZ - 0.16),
        new THREE.Vector3(side * 0.66 * trophySize, skullY + 0.98 * trophySize, skullZ - 0.24),
        new THREE.Vector3(side * 0.62 * trophySize, skullY + 1.15 * trophySize, skullZ - 0.14),
      ];
      headGroup.add(
        new THREE.Mesh(
          buildTaperedCurveGeo(crownPts, 0.026, 0.008, 10, 7),
          glowMat
        )
      );

      // Glowing emerald mushrooms sprouting directly along the antler beams
      addAntlerMush(
        side * 0.28 * trophySize,
        skullY + 0.38 * trophySize,
        skullZ + 0.02,
        1.15 * trophySize,
        -side * 0.12
      );
      addAntlerMush(
        side * 0.46 * trophySize,
        skullY + 0.64 * trophySize,
        skullZ - 0.18,
        1.35 * trophySize,
        -side * 0.18
      );
      addAntlerMush(
        side * 0.43 * trophySize,
        skullY + 0.76 * trophySize,
        skullZ + 0.06,
        0.95 * trophySize,
        -side * 0.08
      );
      addAntlerMush(
        side * 0.54 * trophySize,
        skullY + 0.9 * trophySize,
        skullZ - 0.14,
        1.05 * trophySize,
        -side * 0.2
      );
    }
  } else if (speciesId === 'gloomboar') {
    // Bone-grey warpaint cheek shields, fleshy pink snout disc, secondary violet cheek eyes, ivory tusks & lower teeth
    const boneMat = new THREE.MeshStandardMaterial({
      color: 0xb8b2a6,
      roughness: 0.85,
      metalness: 0.04,
      flatShading: true,
    });
    const ivoryMat = new THREE.MeshStandardMaterial({
      color: 0xd9d2bd,
      roughness: 0.42,
      metalness: 0.06,
      flatShading: true,
    });
    const snoutPinkMat = new THREE.MeshStandardMaterial({
      color: 0x8f6b70,
      roughness: 0.72,
      metalness: 0.02,
      flatShading: true,
    });
    const darkHoleMat = new THREE.MeshBasicMaterial({ color: 0x160f12 });
    const beardMat = new THREE.MeshStandardMaterial({
      color: 0x18151c,
      roughness: 0.92,
      flatShading: true,
    });

    // Fleshy pinkish-grey snout disc & dark nostrils
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.12, 0.04, 10), snoutPinkMat);
    disc.rotation.x = Math.PI / 2;
    disc.position.set(0, skullY - 0.06, skullZ + 0.46);
    headGroup.add(disc);
    for (const side of [-1, 1]) {
      const nostril = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 6), darkHoleMat);
      nostril.position.set(side * 0.042, skullY - 0.055, skullZ + 0.48);
      headGroup.add(nostril);
    }

    // Pale bone-grey cheek armor / jaw warpaint & secondary glowing violet eye-nodes
    for (const side of [-1, 1]) {
      const cheekPlate = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.22, 0.22), boneMat);
      cheekPlate.position.set(side * 0.22, skullY - 0.09, skullZ + 0.05);
      cheekPlate.rotation.y = side * 0.22;
      cheekPlate.rotation.z = side * -0.18;
      headGroup.add(cheekPlate);

      const secEyeSocket = new THREE.Mesh(new THREE.SphereGeometry(0.042, 7, 6), secondaryMat);
      secEyeSocket.position.set(side * 0.24, skullY - 0.02, skullZ + 0.04);
      headGroup.add(secEyeSocket);

      const secEyeGlow = new THREE.Mesh(new THREE.SphereGeometry(0.026, 7, 6), glowMat);
      secEyeGlow.position.set(side * 0.255, skullY - 0.02, skullZ + 0.045);
      headGroup.add(secEyeGlow);

      // Massive curved ivory main tusks sweeping outward & upward
      const tuskPts = [
        new THREE.Vector3(side * 0.125, skullY - 0.12, skullZ + 0.3),
        new THREE.Vector3(side * 0.235 * trophySize, skullY - 0.06, skullZ + 0.45),
        new THREE.Vector3(side * 0.275 * trophySize, skullY + 0.2 * trophySize, skullZ + 0.48),
      ];
      const tusk = new THREE.Mesh(
        buildTaperedCurveGeo(tuskPts, 0.048, 0.01, 12, 8),
        ivoryMat
      );
      tusk.castShadow = true;
      headGroup.add(tusk);

      // Smaller secondary upper tusk behind main tusk
      const smallTuskPts = [
        new THREE.Vector3(side * 0.11, skullY - 0.13, skullZ + 0.38),
        new THREE.Vector3(side * 0.17, skullY - 0.09, skullZ + 0.48),
        new THREE.Vector3(side * 0.18, skullY + 0.02, skullZ + 0.5),
      ];
      headGroup.add(
        new THREE.Mesh(buildTaperedCurveGeo(smallTuskPts, 0.024, 0.007, 8, 6), ivoryMat)
      );
    }

    // Jagged lower row of ivory teeth
    for (let ti = -2; ti <= 2; ti++) {
      const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.055, 5), ivoryMat);
      tooth.position.set(ti * 0.036, skullY - 0.15, skullZ + 0.41 - Math.abs(ti) * 0.015);
      tooth.rotation.x = 0.2;
      headGroup.add(tooth);
    }

    // Coarse chin beard bristles
    for (let bi = -2; bi <= 2; bi++) {
      const beard = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.11, 5), beardMat);
      beard.position.set(bi * 0.055, skullY - 0.25, skullZ + 0.28 - Math.abs(bi) * 0.04);
      beard.rotation.x = Math.PI + 0.22;
      headGroup.add(beard);
    }

    // Crown mane spikes along top of skull
    for (let ci = 0; ci < 5; ci++) {
      const spike = new THREE.Mesh(
        new THREE.ConeGeometry(0.022, 0.14 + ci * 0.025, 5),
        beardMat
      );
      spike.position.set(0, skullY + 0.22, skullZ + 0.14 - ci * 0.09);
      spike.rotation.x = -0.45;
      headGroup.add(spike);
    }
  } else if (speciesId === 'miredrake') {
    // Sweeping glowing-tipped sensory crown antennae & cheek feeler barbels
    const feelerBulbGeo = new THREE.SphereGeometry(0.026, 8, 6);
    for (const side of [-1, 1]) {
      const crownPts = [
        new THREE.Vector3(side * 0.09, skullY + 0.14, skullZ - 0.02),
        new THREE.Vector3(side * 0.19, skullY + 0.34, skullZ - 0.16),
        new THREE.Vector3(side * 0.28, skullY + 0.42, skullZ - 0.38),
      ];
      headGroup.add(
        new THREE.Mesh(
          buildTaperedCurveGeo(crownPts, 0.022, 0.008, 10, 6),
          primaryMat
        )
      );
      const crownBulb = new THREE.Mesh(feelerBulbGeo, glowMat);
      crownBulb.position.copy(crownPts[crownPts.length - 1]);
      headGroup.add(crownBulb);

      const cheekPts = [
        new THREE.Vector3(side * 0.21, skullY - 0.06, skullZ - 0.04),
        new THREE.Vector3(side * 0.38, skullY - 0.08, skullZ - 0.18),
        new THREE.Vector3(side * 0.48, skullY - 0.04, skullZ - 0.38),
      ];
      headGroup.add(
        new THREE.Mesh(
          buildTaperedCurveGeo(cheekPts, 0.018, 0.007, 10, 6),
          primaryMat
        )
      );
      const cheekBulb = new THREE.Mesh(feelerBulbGeo, glowMat);
      cheekBulb.position.copy(cheekPts[cheekPts.length - 1]);
      headGroup.add(cheekBulb);
    }
  }

  // Multi-Jointed Articulated Limbs (6 muscular legs for Mire-Drake, 4 for other species)
  const legs: THREE.Group[] = [];
  const legPairs =
    speciesId === 'voidhare'
      ? [
          [0.22, 0.4],
          [0.28, -0.34],
        ]
      : speciesId === 'miredrake'
        ? [
            [0.42, 0.62],
            [0.46, 0.02],
            [0.4, -0.58],
          ]
        : [
            [0.29, 0.5],
            [0.28, -0.5],
          ];

  const legLen =
    speciesId === 'voidhare'
      ? 0.48
      : speciesId === 'gloomboar'
        ? 0.64
        : speciesId === 'miredrake'
          ? 0.52
          : speciesId === 'sporewalker'
            ? 1.08
            : 0.92;

  const upperR = speciesId === 'gloomboar' || speciesId === 'miredrake' ? 0.125 : 0.105;
  const midR = upperR * 0.7;
  const lowR = upperR * 0.52;

  const haunchGeo = new THREE.SphereGeometry(upperR * 1.35, 10, 8);
  const upperGeo = new THREE.CapsuleGeometry(midR, legLen * 0.36, 6, 10);
  const kneeGeo = new THREE.SphereGeometry(midR * 0.95, 8, 8);
  const lowerGeo = new THREE.CapsuleGeometry(lowR, legLen * 0.36, 6, 10);
  const footGeo =
    speciesId === 'rimeprowler' || speciesId === 'miredrake'
      ? new THREE.SphereGeometry(lowR * 1.45, 10, 8)
      : new THREE.CylinderGeometry(lowR * 0.95, lowR * 1.25, 0.12, 10);

  if (speciesId === 'rimeprowler' || speciesId === 'miredrake') {
    footGeo.scale(1.1, 0.55, 1.45);
  }

  for (const [lx, lz] of legPairs) {
    for (const side of [-1, 1]) {
      const legPivot = new THREE.Group();
      legPivot.position.set(side * lx, legLen, lz);

      const haunch = new THREE.Mesh(haunchGeo, primaryMat);
      haunch.scale.set(0.85, 1.15, 1.2);
      haunch.castShadow = true;
      legPivot.add(haunch);

      const upper = new THREE.Mesh(upperGeo, primaryMat);
      upper.position.set(0, -legLen * 0.25, 0.02);
      upper.rotation.x = -0.14;
      upper.castShadow = true;
      legPivot.add(upper);

      const knee = new THREE.Mesh(kneeGeo, secondaryMat);
      knee.position.set(0, -legLen * 0.48, 0.04);
      legPivot.add(knee);

      const lower = new THREE.Mesh(lowerGeo, secondaryMat);
      lower.position.set(0, -legLen * 0.72, 0.0);
      lower.rotation.x = 0.08;
      lower.castShadow = true;
      legPivot.add(lower);

      const foot = new THREE.Mesh(
        footGeo,
        speciesId === 'rimeprowler' || speciesId === 'miredrake' ? primaryMat : glowMat
      );
      foot.position.set(0, -legLen * 0.98, 0.03);
      legPivot.add(foot);

      // Forward-pointing clawed reptile toes on Mire-Drake
      if (speciesId === 'miredrake') {
        const clawGeo = new THREE.ConeGeometry(0.018, 0.095, 5);
        clawGeo.rotateX(Math.PI * 0.42);
        for (const cx of [-0.055, 0, 0.055]) {
          const claw = new THREE.Mesh(clawGeo, underbellyMat);
          claw.position.set(cx, -legLen * 0.99, 0.13);
          legPivot.add(claw);
        }
      }

      // Skeletal limb bone hitbox (causes fall-over animation + Low-Lethal 2m bleed)
      addHitbox(
        legPivot,
        new THREE.CapsuleGeometry(midR * 0.9, legLen * 0.72, 4, 6),
        'limb_bone',
        [0, -legLen * 0.48, 0.01]
      );

      bodyGroup.add(legPivot);
      legs.push(legPivot);
    }
  }

  // Sculpted Curved Tail (Forked Twin Stinger Tails for Mire-Drake, Cotton Tail for Hare)
  const tailGroup = new THREE.Group();
  tailGroup.position.set(0, torsoY + 0.08, -torsoLen * 0.47);
  if (speciesId === 'voidhare') {
    const cottonTail = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 10, 8),
      secondaryMat
    );
    cottonTail.position.set(0, 0.04, -0.08);
    tailGroup.add(cottonTail);
    const cottonGlow = new THREE.Mesh(
      new THREE.SphereGeometry(0.065, 8, 6),
      glowMat
    );
    cottonGlow.position.set(0, 0.06, -0.17);
    tailGroup.add(cottonGlow);
    bodyGroup.add(tailGroup);
  } else if (speciesId === 'miredrake') {
    // Twin sweeping forked crocodile tails with dorsal barbs & glowing cyan blade stinger tips
    const bladeGeo = new THREE.ConeGeometry(0.055, 0.34, 4);
    bladeGeo.scale(0.35, 1.0, 1.2);
    for (const side of [-1, 1]) {
      const twinPts = [
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(side * 0.08, -0.14, -0.38),
        new THREE.Vector3(side * 0.18, 0.06, -0.82),
        new THREE.Vector3(side * 0.22, 0.56, -1.04),
      ];
      const twinGeo = buildTaperedCurveGeo(twinPts, 0.11, 0.025, 14, 8);
      const twinMesh = new THREE.Mesh(twinGeo, primaryMat);
      twinMesh.castShadow = true;
      tailGroup.add(twinMesh);

      for (let b = 1; b <= 3; b++) {
        const idx = b * 0.24;
        const p = new THREE.CatmullRomCurve3(twinPts).getPointAt(idx);
        const barb = new THREE.Mesh(
          new THREE.ConeGeometry(0.04, 0.12, 4),
          secondaryMat
        );
        barb.position.set(p.x, p.y + 0.06, p.z);
        barb.rotation.x = -0.5;
        tailGroup.add(barb);
      }

      const tipPos = twinPts[twinPts.length - 1];
      const blade = new THREE.Mesh(bladeGeo, glowMat);
      blade.position.set(tipPos.x, tipPos.y + 0.12, tipPos.z - 0.04);
      blade.rotation.x = -0.45;
      blade.rotation.z = -side * 0.25;
      tailGroup.add(blade);
    }
    bodyGroup.add(tailGroup);
  } else {
    const longTail = speciesId === 'rimeprowler';
    const tailPts = longTail
      ? [
          new THREE.Vector3(0, 0, 0),
          new THREE.Vector3(0, -0.16, -0.38),
          new THREE.Vector3(0, -0.22, -0.78),
          new THREE.Vector3(0, 0.04, -1.08),
          new THREE.Vector3(0, 0.28, -1.16),
        ]
      : [
          new THREE.Vector3(0, 0, 0),
          new THREE.Vector3(0, -0.08, -0.2),
          new THREE.Vector3(0, -0.18, -0.35),
        ];
    const tailGeo = buildTaperedCurveGeo(
      tailPts,
      longTail ? 0.095 : 0.065,
      longTail ? 0.048 : 0.022,
      14,
      8
    );
    const tailMesh = new THREE.Mesh(tailGeo, secondaryMat);
    tailMesh.castShadow = true;
    tailGroup.add(tailMesh);

    if (longTail) {
      // Glowing violet banded rings along the curled cosmic panther tail
      const tailCurve = new THREE.CatmullRomCurve3(tailPts);
      for (let bi = 1; bi <= 6; bi++) {
        const u = bi / 7;
        const p = tailCurve.getPoint(u);
        const tangent = tailCurve.getTangent(u);
        const band = new THREE.Mesh(
          new THREE.TorusGeometry(0.088 - u * 0.032, 0.015, 6, 12),
          glowMat
        );
        band.position.copy(p);
        band.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), tangent);
        tailGroup.add(band);
      }
    }

    const tipPos = tailPts[tailPts.length - 1];
    const tailTip = new THREE.Mesh(
      new THREE.SphereGeometry(longTail ? 0.072 : 0.065, 10, 8),
      glowMat
    );
    tailTip.position.copy(tipPos);
    tailGroup.add(tailTip);
    bodyGroup.add(tailGroup);
  }

  // Anatomical Organ & Skeletal Hitboxes derived directly from each species' real visible skull geometry
  // so shots passing between ears or outside the head silhouette cleanly miss!
  const skullVisR = speciesId === 'gloomboar' ? 0.3 : speciesId === 'miredrake' ? 0.3 : 0.24;
  const skullScaleX = speciesId === 'miredrake' ? 1.18 : 0.88;
  const skullScaleY = speciesId === 'miredrake' ? 0.56 : 0.84;
  const skullScaleZ = speciesId === 'miredrake' ? 1.18 : 1.22;

  const brainHitGeo = new THREE.SphereGeometry(skullVisR * 0.56, 8, 6);
  brainHitGeo.scale(skullScaleX, skullScaleY * 0.92, skullScaleZ * 0.92);
  addHitbox(
    headGroup,
    brainHitGeo,
    'brain',
    [0, skullY + 0.01 * skullVisR, skullZ]
  );

  // Outer bony cranium plate hugging strictly inside the visible skull silhouette (0.96x)
  const skullHitGeo = new THREE.SphereGeometry(skullVisR * 0.96, 10, 8);
  skullHitGeo.scale(skullScaleX, skullScaleY, skullScaleZ);
  addHitbox(
    headGroup,
    skullHitGeo,
    'skull',
    [0, skullY, skullZ]
  );

  // Cervical spine / major neck vessels strictly along the upper neck (never dipping into the chest/heart!)
  const neckMid = new THREE.Vector3(
    0,
    headTip.y * 0.56,
    headTip.z * 0.56
  );
  const neckSegLen = Math.max(0.16, headTip.length() * 0.56);
  const neckBoneMesh = addHitbox(
    headGroup,
    new THREE.CapsuleGeometry(0.062, neckSegLen, 4, 6),
    'neck',
    [neckMid.x, neckMid.y, neckMid.z]
  );
  neckBoneMesh.quaternion.setFromUnitVectors(
    new THREE.Vector3(0, 1, 0),
    headTip.clone().normalize()
  );

  // Anatomical Organ Placement (100% consistent with live hit detection & 1:1 3D X-ray viewer):
  // - Lungs: strictly between the shoulder blades / forelegs
  // - Heart: small, nestled between the lungs (front half for hare/elk/drake; back half for boar/prowler)
  // - Stomach: center mass behind the lungs
  // - Intestines: directly behind the stomach
  const frontShoulderZ =
    speciesId === 'voidhare'
      ? 0.22
      : speciesId === 'miredrake'
        ? 0.62
        : 0.5;
  const lungCenterZ = frontShoulderZ - 0.04;
  const heartFrontHalf =
    speciesId === 'voidhare' || speciesId === 'sporewalker' || speciesId === 'miredrake';
  const heartZ =
    speciesId === 'voidhare'
      ? lungCenterZ + 0.03
      : heartFrontHalf
        ? lungCenterZ + 0.1
        : lungCenterZ - 0.1;

  // Separate Left & Right Lungs between shoulder blades / forelegs
  for (const side of [-1, 1] as const) {
    const lungGeo = new THREE.SphereGeometry(speciesId === 'voidhare' ? 0.14 : 0.19, 8, 6);
    lungGeo.scale(0.82, 0.96, 1.38);
    addHitbox(
      bodyGroup,
      lungGeo,
      'single_lung',
      [side * 0.145 * torsoW, torsoY + 0.04, lungCenterZ],
      { lungSide: side < 0 ? 'left' : 'right' }
    );
  }

  // Veil-Wing custom sculpted avian/manta visual model matching user's concept art 1:1
  // (hides generic quadruped meshes while preserving all anatomical vital hitboxes for X-Ray & ballistics!)
  if (speciesId === 'veilwing') {
    bodyGroup.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh && !obj.userData.hitbox && !obj.userData.organ) {
        obj.visible = false;
      }
    });

    // Procedural speckled indigo-to-cyan feathered crown/back texture
    const crownCanvas = document.createElement('canvas');
    crownCanvas.width = 256;
    crownCanvas.height = 256;
    const cCtx = crownCanvas.getContext('2d')!;
    const cGrad = cCtx.createLinearGradient(0, 0, 0, 256);
    cGrad.addColorStop(0, '#1d2d6b');
    cGrad.addColorStop(0.55, '#263a82');
    cGrad.addColorStop(1, '#31549c');
    cCtx.fillStyle = cGrad;
    cCtx.fillRect(0, 0, 256, 256);
    let cs = 91;
    const cr = () => {
      cs = (cs * 16807) % 2147483647;
      return (cs - 1) / 2147483646;
    };
    for (let i = 0; i < 140; i++) {
      cCtx.fillStyle = i % 3 === 0 ? '#7bf4ff' : i % 3 === 1 ? '#c084fc' : '#e0faff';
      cCtx.globalAlpha = 0.55 + cr() * 0.4;
      cCtx.beginPath();
      cCtx.arc(cr() * 256, cr() * 256, 1.8 + cr() * 3.2, 0, Math.PI * 2);
      cCtx.fill();
    }
    cCtx.globalAlpha = 1;
    const crownTex = new THREE.CanvasTexture(crownCanvas);

    // Procedural translucent teal-to-violet scalloped membrane wing texture with bioluminescent spots
    const wCanvas = document.createElement('canvas');
    wCanvas.width = 256;
    wCanvas.height = 256;
    const wCtx = wCanvas.getContext('2d')!;
    const wGrad = wCtx.createLinearGradient(0, 256, 256, 0);
    wGrad.addColorStop(0, '#186a8c');
    wGrad.addColorStop(0.45, '#22b3d8');
    wGrad.addColorStop(0.78, '#6a4dc9');
    wGrad.addColorStop(1, '#b85ee6');
    wCtx.fillStyle = wGrad;
    wCtx.fillRect(0, 0, 256, 256);
    // Delicate radial membrane veins
    wCtx.strokeStyle = 'rgba(130, 240, 255, 0.35)';
    wCtx.lineWidth = 3;
    for (let v = 0; v < 6; v++) {
      wCtx.beginPath();
      wCtx.moveTo(0, 230);
      wCtx.quadraticCurveTo(95, 190 - v * 28, 250, 210 - v * 36);
      wCtx.stroke();
    }
    // Luminous leading-edge cyan dot trail
    for (let d = 0; d < 12; d++) {
      const t = d / 11;
      wCtx.fillStyle = d % 2 === 0 ? '#9ef8ff' : '#e879f9';
      wCtx.beginPath();
      wCtx.arc(28 + t * 204, 195 - t * 145, 5.5 - t * 1.5, 0, Math.PI * 2);
      wCtx.fill();
    }
    // Scattered soft magenta & cyan glowing spots across outer wingtip
    for (let s = 0; s < 38; s++) {
      wCtx.fillStyle = s % 2 === 0 ? '#e879f9' : '#67e8f9';
      wCtx.globalAlpha = 0.72;
      wCtx.beginPath();
      wCtx.arc(40 + cr() * 205, 18 + cr() * 200, 3 + cr() * 5.2, 0, Math.PI * 2);
      wCtx.fill();
    }
    wCtx.globalAlpha = 1;
    const wingTex = new THREE.CanvasTexture(wCanvas);

    const vwVisual = new THREE.Group();
    const bellyMat = new THREE.MeshStandardMaterial({
      color: 0xdff5ff,
      emissive: 0x265b73,
      emissiveIntensity: 0.22,
      roughness: 0.85,
    });
    const backMat = new THREE.MeshStandardMaterial({
      map: crownTex,
      emissive: 0x1e2c6b,
      emissiveIntensity: 0.32,
      roughness: 0.72,
    });
    const wingMat = new THREE.MeshStandardMaterial({
      map: wingTex,
      emissive: 0x246b9e,
      emissiveIntensity: 0.55,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      roughness: 0.35,
    });
    const cyanGlowMat = new THREE.MeshBasicMaterial({ color: 0x7ef7ff });
    const violetGlowMat = new THREE.MeshBasicMaterial({ color: 0xc084fc });
    const beakMat = new THREE.MeshStandardMaterial({ color: 0x1c222e, roughness: 0.42, metalness: 0.35 });
    const eyeIrisMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
    const eyePupilMat = new THREE.MeshBasicMaterial({ color: 0x0b0e14 });
    const eyeGlintMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

    const cy = torsoY - 0.08;

    // 1. Plump rounded snowy-white/pale-cyan fluffy bird torso
    const bellyGeo = new THREE.SphereGeometry(0.46, 16, 14);
    bellyGeo.scale(0.86, 0.92, 1.15);
    const belly = new THREE.Mesh(bellyGeo, bellyMat);
    belly.position.set(0, cy, 0.05);
    belly.castShadow = true;
    vwVisual.add(belly);

    // Deep sapphire-indigo feathered back mantle & tail base
    const backGeo = new THREE.SphereGeometry(0.44, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55);
    backGeo.scale(0.88, 0.85, 1.18);
    const back = new THREE.Mesh(backGeo, backMat);
    back.position.set(0, cy + 0.07, 0.0);
    back.rotation.x = -0.22;
    vwVisual.add(back);

    // 3 glowing cyan curved gill-slit markings on each side of the chest
    for (const side of [-1, 1]) {
      for (let gi = 0; gi < 3; gi++) {
        const gill = new THREE.Mesh(
          new THREE.BoxGeometry(0.018, 0.12 - gi * 0.016, 0.018),
          cyanGlowMat
        );
        gill.position.set(side * (0.37 - gi * 0.02), cy - 0.02, 0.19 - gi * 0.095);
        gill.rotation.set(0.32, 0, side * -0.28);
        vwVisual.add(gill);
      }
    }

    // 2. Cute rounded head, golden-amber eyes, cyan brows, hooked beak & swept cyan antennae
    const headBaseY = cy + 0.28;
    const headBaseZ = 0.4;
    const headGeo = new THREE.SphereGeometry(0.34, 16, 14);
    headGeo.scale(1.06, 0.92, 0.98);
    const vwHead = new THREE.Mesh(headGeo, bellyMat);
    vwHead.position.set(0, headBaseY, headBaseZ);
    vwVisual.add(vwHead);

    // Speckled sapphire-indigo crown cap sweeping back from forehead
    const crownCapGeo = new THREE.SphereGeometry(0.352, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56);
    crownCapGeo.scale(1.06, 0.92, 1.0);
    const crownCap = new THREE.Mesh(crownCapGeo, backMat);
    crownCap.position.set(0, headBaseY + 0.02, headBaseZ - 0.01);
    crownCap.rotation.x = 0.28;
    vwVisual.add(crownCap);

    // Cute dark short hooked beak
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.072, 0.145, 8), beakMat);
    beak.rotation.x = Math.PI * 0.58;
    beak.position.set(0, headBaseY - 0.04, headBaseZ + 0.34);
    vwVisual.add(beak);

    // Big expressive golden-amber eyes + pupils + bright specular glints + pale cyan brow arches
    for (const side of [-1, 1]) {
      const eyeOuter = new THREE.Mesh(new THREE.SphereGeometry(0.092, 12, 10), eyeIrisMat);
      eyeOuter.position.set(side * 0.185, headBaseY + 0.045, headBaseZ + 0.24);
      vwVisual.add(eyeOuter);

      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 8), eyePupilMat);
      pupil.position.set(side * 0.195, headBaseY + 0.048, headBaseZ + 0.275);
      vwVisual.add(pupil);

      const glint = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 6), eyeGlintMat);
      glint.position.set(side * 0.175, headBaseY + 0.08, headBaseZ + 0.325);
      vwVisual.add(glint);

      const brow = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.022, 0.2, 4, 8),
        cyanGlowMat
      );
      brow.position.set(side * 0.2, headBaseY + 0.155, headBaseZ + 0.2);
      brow.rotation.set(0.18, side * -0.42, side * 1.15);
      vwVisual.add(brow);

      // Sweeping glowing cyan forehead antenna filament with bulbous tip
      const antCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.08, headBaseY + 0.26, headBaseZ + 0.16),
        new THREE.Vector3(side * 0.16, headBaseY + 0.44, headBaseZ - 0.08),
        new THREE.Vector3(side * 0.28, headBaseY + 0.48, headBaseZ - 0.36),
      ]);
      const ant = new THREE.Mesh(new THREE.TubeGeometry(antCurve, 12, 0.014, 6, false), cyanGlowMat);
      vwVisual.add(ant);
      const antTip = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 8), cyanGlowMat);
      antTip.position.set(side * 0.28, headBaseY + 0.48, headBaseZ - 0.36);
      vwVisual.add(antTip);
    }

    // 3. Delicate dark 3-toed clutching talons beneath the plump belly
    for (const side of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.018, 0.22, 6), beakMat);
      leg.position.set(side * 0.16, cy - 0.44, 0.12);
      vwVisual.add(leg);
      for (const ta of [-0.4, 0, 0.4]) {
        const toe = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.022, 0.14), beakMat);
        toe.position.set(side * 0.16 + Math.sin(ta) * 0.04, cy - 0.54, 0.16 + Math.cos(ta) * 0.04);
        toe.rotation.y = ta;
        toe.rotation.x = 0.25;
        vwVisual.add(toe);
      }
    }

    // 4. Wide scalloped translucent teal-to-violet butterfly/manta wings
    const makeWing = (side: -1 | 1) => {
      const wg = new THREE.Group();
      wg.position.set(side * 0.26, cy + 0.18, 0.06);

      const wShape = new THREE.Shape();
      wShape.moveTo(0, 0.26);
      wShape.quadraticCurveTo(side * 0.65, 0.58, side * 1.48, 0.42);
      wShape.quadraticCurveTo(side * 1.25, -0.02, side * 0.92, -0.22);
      wShape.quadraticCurveTo(side * 0.62, -0.44, side * 0.34, -0.34);
      wShape.quadraticCurveTo(side * 0.14, -0.46, 0, -0.32);
      wShape.closePath();

      const memGeo = new THREE.ShapeGeometry(wShape, 10);
      // Normalize UVs smoothly onto [0..1] for our dotted teal-to-violet wing texture
      const uv = memGeo.attributes.uv as THREE.BufferAttribute;
      for (let i = 0; i < uv.count; i++) {
        const ux = Math.abs(uv.getX(i)) / 1.48;
        const uy = (uv.getY(i) + 0.46) / 1.04;
        uv.setXY(i, ux, uy);
      }
      const mem = new THREE.Mesh(memGeo, wingMat);
      mem.rotation.x = Math.PI / 2 - 0.18;
      wg.add(mem);

      return wg;
    };

    const wingLeft = makeWing(-1);
    const wingRight = makeWing(1);
    vwVisual.add(wingLeft);
    vwVisual.add(wingRight);
    bodyGroup.userData.wingLeft = wingLeft;
    bodyGroup.userData.wingRight = wingRight;

    // 5. Scalloped violet/cyan tail fan + twin long gracefully sweeping ribbon streamers
    for (let ti = -2; ti <= 2; ti++) {
      const fan = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.018, 0.42), ti % 2 === 0 ? violetGlowMat : wingMat);
      fan.position.set(ti * 0.09, cy - 0.16, -0.48);
      fan.rotation.y = ti * 0.18;
      fan.rotation.x = 0.25;
      vwVisual.add(fan);
    }
    for (const side of [-1, 1]) {
      const sCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.07, cy - 0.14, -0.46),
        new THREE.Vector3(side * 0.18, cy - 0.32, -0.95),
        new THREE.Vector3(side * 0.28, cy - 0.56, -1.52),
      ]);
      const stream = new THREE.Mesh(
        new THREE.TubeGeometry(sCurve, 14, 0.02, 6, false),
        side < 0 ? cyanGlowMat : violetGlowMat
      );
      vwVisual.add(stream);
      const tipFeather = new THREE.Mesh(
        new THREE.ConeGeometry(0.055, 0.18, 6),
        cyanGlowMat
      );
      tipFeather.rotation.x = -Math.PI * 0.62;
      tipFeather.position.set(side * 0.28, cy - 0.56, -1.54);
      vwVisual.add(tipFeather);
    }

    vwVisual.userData.noMerge = true; // Preserve animated wing flapping & tail streamer pivots
    bodyGroup.add(vwVisual);
  }

  // Small Heart nestled cleanly between the lungs (front half or back half depending on species)
  addHitbox(
    bodyGroup,
    new THREE.SphereGeometry(0.115, 8, 6),
    'heart',
    [0, torsoY - 0.04, heartZ]
  );

  // Thoracic & Lumbar Spine (Very-Lethal)
  const spineMesh = addHitbox(
    bodyGroup,
    new THREE.CylinderGeometry(0.12, 0.12, torsoLen * 0.74, 6),
    'spine',
    [0, torsoY + torsoH * 0.32, 0.02]
  );
  spineMesh.rotation.x = Math.PI / 2;

  // Abdominal Digestive Organs: Stomach (center mass) & Intestines (right behind stomach)
  const stomachGeo = new THREE.SphereGeometry(0.24, 8, 6);
  stomachGeo.scale(0.92, 0.86, 0.98);
  addHitbox(bodyGroup, stomachGeo, 'stomach', [0, torsoY - 0.03, 0.0]);

  const intestineGeo = new THREE.SphereGeometry(0.25, 8, 6);
  intestineGeo.scale(0.9, 0.82, 1.18);
  addHitbox(bodyGroup, intestineGeo, 'intestines', [0, torsoY - 0.05, -0.35]);

  // Outer flesh / skin-graze shell covering exterior silhouette outside internal organs & bones
  const torsoSkinGeo = new THREE.SphereGeometry(0.56, 10, 8);
  torsoSkinGeo.scale(torsoW * 0.96, torsoH * 0.96, torsoLen * 1.02);
  addHitbox(bodyGroup, torsoSkinGeo, 'flesh', [0, torsoY, 0.0]);

  addHitbox(
    headGroup,
    new THREE.SphereGeometry(0.2, 8, 6),
    'flesh',
    [0, skullY - 0.05, skullZ + 0.28]
  );

  root.scale.setScalar(cfg.scale);
  root.name = 'Animal';

  // Collapse static decorative sub-meshes recursively per rigid limb/body group (huge draw-call reduction!)
  const bodySkip = new Set<THREE.Object3D>([headGroup, tailGroup, ...legs]);
  mergeDirectStaticMeshes(bodyGroup, bodySkip);
  mergeDirectStaticMeshes(headGroup);
  mergeDirectStaticMeshes(tailGroup);
  for (const leg of legs) mergeDirectStaticMeshes(leg);

  return { root, bodyGroup, headGroup, legs, tailGroup, vitalMeshes };
}

/**
 * Checks if any bush circle lies along the 2D sightline between animal and player.
 */
function isSightOccludedByBush(
  ax: number,
  az: number,
  px: number,
  pz: number,
  bushes: { x: number; z: number; radius: number }[]
): boolean {
  const dx = px - ax;
  const dz = pz - az;
  const lenSq = dx * dx + dz * dz;
  if (lenSq < 2.25) return false;
  const len = Math.sqrt(lenSq);
  const ux = dx / len;
  const uz = dz / len;

  for (const b of bushes) {
    const bx = b.x - ax;
    const bz = b.z - az;
    const proj = bx * ux + bz * uz;
    if (proj <= 0.45 || proj >= len - 0.25) continue;
    const perpSq = bx * bx + bz * bz - proj * proj;
    if (perpSq < b.radius * b.radius) {
      return true;
    }
  }
  return false;
}

export type BehaviorPhase = 'sleep' | 'drink' | 'eat' | 'rest' | 'breed';

const ALL_BEHAVIOR_PHASES: BehaviorPhase[] = [
  'rest',
  'drink',
  'eat',
  'breed',
  'sleep',
];

/**
 * Distinct wander/dwell timings and preferred next-phase transitions per species.
 * Ensures Spore-Walkers cycle calmly Rest -> Water -> Feed -> Breed, Void-Hares dash rapidly,
 * Mire-Drakes linger slowly near water/basking zones, etc.
 */
const SPECIES_CYCLE_TIMING: Record<
  SpeciesId,
  {
    travelMin: number;
    travelMax: number;
    dwellMin: number;
    dwellMax: number;
    preferredNext: Partial<Record<BehaviorPhase, BehaviorPhase[]>>;
  }
> = {
  sporewalker: {
    travelMin: 16,
    travelMax: 24,
    dwellMin: 18,
    dwellMax: 28,
    preferredNext: {
      rest: ['drink', 'eat'],
      sleep: ['drink', 'eat'],
      drink: ['eat', 'breed'],
      eat: ['breed', 'rest', 'drink'],
      breed: ['rest', 'sleep', 'eat'],
    },
  },
  veilwing: {
    travelMin: 12,
    travelMax: 22,
    dwellMin: 14,
    dwellMax: 24,
    preferredNext: {
      rest: ['eat', 'drink'],
      sleep: ['drink', 'eat'],
      drink: ['eat', 'rest'],
      eat: ['sleep', 'rest', 'drink'],
      breed: ['eat', 'sleep'],
    },
  },
  voidhare: {
    travelMin: 8,
    travelMax: 13,
    dwellMin: 9,
    dwellMax: 15,
    preferredNext: {
      rest: ['eat', 'breed'],
      sleep: ['eat', 'drink'],
      eat: ['breed', 'drink', 'rest'],
      drink: ['eat', 'rest'],
      breed: ['eat', 'rest'],
    },
  },
  gloomboar: {
    travelMin: 12,
    travelMax: 18,
    dwellMin: 14,
    dwellMax: 22,
    preferredNext: {
      rest: ['eat', 'drink'],
      sleep: ['eat', 'drink'],
      eat: ['drink', 'breed', 'rest'],
      drink: ['eat', 'breed'],
      breed: ['rest', 'eat'],
    },
  },
  rimeprowler: {
    travelMin: 13,
    travelMax: 20,
    dwellMin: 15,
    dwellMax: 25,
    preferredNext: {
      rest: ['drink', 'eat'],
      sleep: ['eat', 'drink'],
      drink: ['rest', 'breed', 'eat'],
      eat: ['rest', 'sleep', 'breed'],
      breed: ['rest', 'drink'],
    },
  },
  miredrake: {
    travelMin: 14,
    travelMax: 22,
    dwellMin: 20,
    dwellMax: 32,
    preferredNext: {
      rest: ['drink', 'eat'],
      sleep: ['drink', 'eat'],
      drink: ['eat', 'rest', 'breed'],
      eat: ['sleep', 'rest', 'drink'],
      breed: ['drink', 'rest'],
    },
  },
};

export function getScheduledActivity(
  cfg: SpeciesConfig,
  hour: number
): BehaviorPhase {
  const h = ((hour % 24) + 24) % 24;
  for (const slot of cfg.schedule) {
    if (h >= slot.startHour && h < slot.endHour) {
      return slot.activity;
    }
  }
  return 'rest';
}

const RESPAWN_MIN_PLAYER_DIST = 220;
const BREED_DURATION_SEC = 8.0;
const BABY_GROWTH_SEC = 180.0; // 3 real minutes from newborn -> full adult
const BABY_MIN_SCALE = 0.48;

function createHeartSpriteTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);
  ctx.save();
  ctx.translate(32, 34);
  ctx.beginPath();
  ctx.moveTo(0, 18);
  ctx.bezierCurveTo(-24, 2, -26, -18, -12, -20);
  ctx.bezierCurveTo(-4, -21, 0, -14, 0, -10);
  ctx.bezierCurveTo(0, -14, 4, -21, 12, -20);
  ctx.bezierCurveTo(26, -18, 24, 2, 0, 18);
  ctx.closePath();
  ctx.fillStyle = '#ff5c9c';
  ctx.shadowColor = '#ff2b7a';
  ctx.shadowBlur = 10;
  ctx.fill();
  ctx.restore();
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

export interface SpawnAnimalOptions {
  avoidPos?: { x: number; z: number };
  minDistance?: number;
  randomizeAnywhere?: boolean;
  exactPos?: { x: number; z: number };
  isBaby?: boolean;
  motherId?: string | null;
}

export class FaunaManager {
  public animals: AnimalEntity[] = [];
  private scene: THREE.Scene;
  private needZones: NeedZone[];
  private idCounter = 1;
  private animalSpawners: { x: number; z: number; species: SpeciesId }[] = [];
  private maxActiveAnimals = 120; // breeding/ecosystem ceiling
  private extinctionFloorTotal = 52; // allow random rescue spawns if heavy hunting drops total below this
  private extinctionFloorPerSpecies = 4; // guarantee no species ever goes extinct
  private minSpawnDistFromPlayer = 155;
  private spawnerCheckTimer = 7.5;
  private heartTex: THREE.CanvasTexture;
  private heartParticles: {
    sprite: THREE.Sprite;
    age: number;
    maxAge: number;
    vx: number;
    vy: number;
    vz: number;
  }[] = [];

  constructor(scene: THREE.Scene, needZones: NeedZone[]) {
    this.scene = scene;
    this.needZones = needZones;
    this.heartTex = createHeartSpriteTexture();
    this.initSpawnerNetwork();
    this.spawnInitialPopulations();
  }

  private spawnHeartParticle(x: number, y: number, z: number): void {
    if (this.heartParticles.length >= 24) return;
    const mat = new THREE.SpriteMaterial({
      map: this.heartTex,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.position.set(
      x + (Math.random() - 0.5) * 0.9,
      y,
      z + (Math.random() - 0.5) * 0.9
    );
    const sc = 0.34 + Math.random() * 0.16;
    sprite.scale.set(sc, sc, 1);
    this.scene.add(sprite);
    this.heartParticles.push({
      sprite,
      age: 0,
      maxAge: 1.8 + Math.random() * 0.5,
      vx: (Math.random() - 0.5) * 0.28,
      vy: 0.85 + Math.random() * 0.35,
      vz: (Math.random() - 0.5) * 0.28,
    });
  }

  private updateHeartParticles(dt: number): void {
    for (let i = this.heartParticles.length - 1; i >= 0; i--) {
      const hp = this.heartParticles[i];
      hp.age += dt;
      if (hp.age >= hp.maxAge) {
        this.scene.remove(hp.sprite);
        (hp.sprite.material as THREE.SpriteMaterial).dispose();
        this.heartParticles.splice(i, 1);
        continue;
      }
      hp.sprite.position.x += hp.vx * dt;
      hp.sprite.position.y += hp.vy * dt;
      hp.sprite.position.z += hp.vz * dt;
      const t = hp.age / hp.maxAge;
      const mat = hp.sprite.material as THREE.SpriteMaterial;
      mat.opacity = Math.max(0, 0.95 * (1 - t * t));
    }
  }

  /**
   * Generates a vast network of 40 distributed spawner nodes across the full doubled map.
   * Not every spawner activates immediately — spawns are capped by maxActiveAnimals and
   * never trigger inside player proximity.
   */
  private initSpawnerNetwork(): void {
    const speciesOrder: SpeciesId[] = [
      'voidhare',
      'veilwing',
      'gloomboar',
      'sporewalker',
      'rimeprowler',
      'miredrake',
    ];
    const margin = 55;
    const span = (PLAYABLE_LIMIT - margin) * 2;
    this.animalSpawners = [];

    for (let i = 0; i < 40; i++) {
      // Stratified jittered scatter so spawners cover every quadrant evenly
      const row = Math.floor(i / 8);
      const col = i % 8;
      const cellW = span / 8;
      const cellH = span / 5;
      const rawX = -PLAYABLE_LIMIT + margin + (col + 0.15 + Math.random() * 0.7) * cellW;
      const rawZ = -PLAYABLE_LIMIT + margin + (row + 0.15 + Math.random() * 0.7) * cellH;
      const dry = findNearestDryLand(rawX, rawZ, 0.5);
      const species = speciesOrder[Math.floor(Math.random() * speciesOrder.length)];
      this.animalSpawners.push({ x: dry.x, z: dry.z, species });
    }
  }

  private getLivingCount(): number {
    let n = 0;
    for (const a of this.animals) {
      if (a.activity !== 'dead' && !a.harvested) n++;
    }
    return n;
  }

  private getLivingCountBySpecies(): Record<SpeciesId, number> {
    const counts: Record<SpeciesId, number> = {
      voidhare: 0,
      veilwing: 0,
      gloomboar: 0,
      sporewalker: 0,
      rimeprowler: 0,
      miredrake: 0,
    };
    for (const a of this.animals) {
      if (a.activity !== 'dead' && !a.harvested) counts[a.speciesId]++;
    }
    return counts;
  }

  private tryDynamicSpawnerTick(dt: number, playerPos: THREE.Vector3): void {
    this.spawnerCheckTimer -= dt;
    if (this.spawnerCheckTimer > 0) return;

    const living = this.getLivingCount();
    this.spawnerCheckTimer = 10 + Math.random() * 8;
    if (living >= this.maxActiveAnimals || this.animalSpawners.length === 0) return;

    // Prioritize extinction prevention: rescue any species below its minimum floor
    const counts = this.getLivingCountBySpecies();
    const endangered = (Object.keys(counts) as SpeciesId[]).filter(
      (sid) => counts[sid] < this.extinctionFloorPerSpecies
    );

    // Above total floor with every species healthy -> let organic breeding grow the population to 120!
    if (endangered.length === 0 && living >= this.extinctionFloorTotal) return;

    // Only consider spawners strictly OUTSIDE player proximity
    const eligible = this.animalSpawners.filter(
      (s) => Math.hypot(s.x - playerPos.x, s.z - playerPos.z) >= this.minSpawnDistFromPlayer
    );
    if (eligible.length === 0) return;

    const chosen = eligible[Math.floor(Math.random() * eligible.length)];
    const speciesToSpawn =
      endangered.length > 0
        ? endangered[Math.floor(Math.random() * endangered.length)]
        : chosen.species;
    const spawned = this.spawnAnimal(speciesToSpawn, Math.floor(Math.random() * 100), {
      avoidPos: { x: playerPos.x, z: playerPos.z },
      minDistance: this.minSpawnDistFromPlayer,
      randomizeAnywhere: true,
    });
    // Place near the chosen far spawner (with light jitter) if still safely away from player
    const jx = chosen.x + (Math.random() - 0.5) * 32;
    const jz = chosen.z + (Math.random() - 0.5) * 32;
    const dry = findNearestDryLand(
      THREE.MathUtils.clamp(jx, -PLAYABLE_LIMIT + 35, PLAYABLE_LIMIT - 35),
      THREE.MathUtils.clamp(jz, -PLAYABLE_LIMIT + 35, PLAYABLE_LIMIT - 35),
      0.55
    );
    if (Math.hypot(dry.x - playerPos.x, dry.z - playerPos.z) >= this.minSpawnDistFromPlayer) {
      spawned.x = dry.x;
      spawned.z = dry.z;
      spawned.y = getTerrainHeight(dry.x, dry.z);
      spawned.root.position.set(dry.x, spawned.y, dry.z);
    }
  }

  private spawnInitialPopulations(): void {
    // Start with 65 balanced animals across all 6 species; breeding grows naturally up to 120
    const plan: { species: SpeciesId; count: number }[] = [
      { species: 'voidhare', count: 16 },
      { species: 'veilwing', count: 13 },
      { species: 'gloomboar', count: 12 },
      { species: 'sporewalker', count: 10 },
      { species: 'miredrake', count: 8 },
      { species: 'rimeprowler', count: 6 },
    ];

    for (const item of plan) {
      for (let i = 0; i < item.count; i++) {
        this.spawnAnimal(item.species, i, {
          avoidPos: OUTPOST_POS,
          minDistance: 110,
          randomizeAnywhere: true,
        });
      }
    }
  }

  private pickSpawnCoordinates(
    speciesId: SpeciesId,
    seedIndex: number,
    options?: SpawnAnimalOptions
  ): { x: number; z: number } {
    const avoidPos = options?.avoidPos;
    const minDistance = options?.minDistance ?? 0;
    const randomizeAnywhere = options?.randomizeAnywhere ?? false;
    const margin = 30;
    const span = (PLAYABLE_LIMIT - margin) * 2;

    const matchingZones = this.needZones.filter((z) => z.speciesHint === speciesId);
    const zonePool = matchingZones.length > 0 ? matchingZones : this.needZones;

    let bestCandidate: { x: number; z: number } | null = null;
    let bestDist = -1;

    const attempts = randomizeAnywhere ? 48 : 24;
    for (let attempt = 0; attempt < attempts; attempt++) {
      let rawX: number;
      let rawZ: number;

      if (randomizeAnywhere || attempt >= 12) {
        // Fully randomized coordinates across the reserve
        rawX = (Math.random() - 0.5) * span;
        rawZ = (Math.random() - 0.5) * span;
      } else {
        const baseZone =
          zonePool[(seedIndex + attempt) % zonePool.length];
        rawX = baseZone.x + (Math.random() - 0.5) * 64;
        rawZ = baseZone.z + (Math.random() - 0.5) * 64;
      }

      const dry = findNearestDryLand(
        THREE.MathUtils.clamp(rawX, -PLAYABLE_LIMIT + margin, PLAYABLE_LIMIT - margin),
        THREE.MathUtils.clamp(rawZ, -PLAYABLE_LIMIT + margin, PLAYABLE_LIMIT - margin),
        0.55
      );

      if (!avoidPos || minDistance <= 0) {
        return dry;
      }

      const dist = Math.hypot(dry.x - avoidPos.x, dry.z - avoidPos.z);
      if (dist >= minDistance) {
        return dry;
      }
      if (dist > bestDist) {
        bestDist = dist;
        bestCandidate = dry;
      }
    }

    // Fallback: sample opposite quadrant from avoidPos so respawn is guaranteed far
    if (avoidPos) {
      const oppX = -Math.sign(avoidPos.x || 1) * (PLAYABLE_LIMIT * 0.65) + (Math.random() - 0.5) * 90;
      const oppZ = -Math.sign(avoidPos.z || 1) * (PLAYABLE_LIMIT * 0.65) + (Math.random() - 0.5) * 90;
      const oppDry = findNearestDryLand(
        THREE.MathUtils.clamp(oppX, -PLAYABLE_LIMIT + margin, PLAYABLE_LIMIT - margin),
        THREE.MathUtils.clamp(oppZ, -PLAYABLE_LIMIT + margin, PLAYABLE_LIMIT - margin),
        0.55
      );
      const oppDist = Math.hypot(oppDry.x - avoidPos.x, oppDry.z - avoidPos.z);
      if (oppDist > bestDist) {
        return oppDry;
      }
    }

    return bestCandidate ?? findNearestDryLand(0, 0, 0.55);
  }

  public spawnAnimal(
    speciesId: SpeciesId,
    seedIndex = 0,
    options?: SpawnAnimalOptions
  ): AnimalEntity {
    const cfg = SPECIES_CONFIGS[speciesId];
    const id = `${speciesId}-${this.idCounter++}`;
    const isMale = Math.random() > 0.42;

    const dry = options?.exactPos
      ? findNearestDryLand(options.exactPos.x, options.exactPos.z, 0.2)
      : this.pickSpawnCoordinates(speciesId, seedIndex, options);
    const sx = dry.x;
    const sz = dry.z;
    const sy = getTerrainHeight(sx, sz);

    const meshPack = buildAnimalMesh(id, speciesId, isMale);
    const isBaby = Boolean(options?.isBaby);
    const growthProgress = isBaby ? 0 : 1;
    if (isBaby) {
      meshPack.root.scale.setScalar(cfg.scale * BABY_MIN_SCALE);
    }
    meshPack.root.position.set(sx, sy, sz);
    this.scene.add(meshPack.root);

    const trophyMult = (isMale ? 1.15 : 0.78) * (0.85 + Math.random() * 0.45);
    const adultTrophyScore = Math.round(100 * trophyMult);
    const adultWeightKg = Math.round(cfg.trophyBaseWeight * trophyMult);
    const sizeFactor = isBaby ? BABY_MIN_SCALE : 1.0;
    const entity: AnimalEntity = {
      id,
      speciesId,
      config: cfg,
      isMale,
      trophyScore: Math.round(adultTrophyScore * sizeFactor),
      weightKg: Math.max(2, Math.round(adultWeightKg * sizeFactor)),
      adultWeightKg,
      adultTrophyScore,
      ...meshPack,
      x: sx,
      y: sy,
      z: sz,
      yaw: Math.random() * Math.PI * 2,
      health: cfg.baseHealth * sizeFactor,
      maxHealth: cfg.baseHealth * sizeFactor,
      bleedRate: 0,
      woundLethality: 'non_lethal',
      bleedTimeRemaining: 0,
      maxBleedDuration: 0,
      bleedLethal: false,
      bleedStartHealth: cfg.baseHealth,
      stumbleTimer: 0,
      limpFactor: 0,
      lastHitOrgan: 'flesh',
      lastHitWeapon: 'None',
      lastHitAmmo: 'None',
      lastHitDistance: 0,
      wounds: [],
      killedByPredator: false,
      harvested: false,
      activity: 'eat',
      targetX: sx,
      targetZ: sz,
      stateTimer: 2 + Math.random() * 6,
      trackTimer: 2 + Math.random() * 3,
      bloodTimer: 0.6,
      alertness: 0,
      stalkTargetId: null,
      animPhase: Math.random() * Math.PI * 2,
      callCooldown: 6 + Math.random() * 12,
      isSwimming: false,
      waterPanicTimer: 0,
      lastBehaviorPhase: null,
      plannedPhase: null,
      thirst: 40 + Math.random() * 55,
      hunger: 45 + Math.random() * 50,
      stamina: 50 + Math.random() * 50,
      breedNeed: isBaby ? 100 : 50 + Math.random() * 50,
      breedCooldown: isBaby ? 60 : Math.random() * 25,
      breedPartnerId: null,
      breedTimer: 0,
      heartSpawnTimer: 0,
      isBaby,
      growthProgress,
      motherId: options?.motherId ?? null,
      vocalTimer: 8 + Math.random() * 18,
      stepAudioTimer: 0.5 + Math.random() * 0.5,
      deathAnimProgress: 0,
      deathDuration: 1.6,
      deathSide: 1,
      deathStartRoll: 0,
      deathStartBodyY: 0,
      deathStartBodyX: 0,
      deathStartHeadX: 0,
      deathStartHeadZ: 0,
      deathStartLegRots: [],
      deathStartQuat: new THREE.Quaternion(),
      deathTargetQuat: new THREE.Quaternion(),
      deathNormal: new THREE.Vector3(0, 1, 0),
      deathSettled: false,
      lodAccum: Math.random() * 0.075,
      shadowEnabled: true,
    };

    this.animals.push(entity);
    return entity;
  }

  public getRaycastTargets(): THREE.Object3D[] {
    const list: THREE.Object3D[] = [];
    for (const a of this.animals) {
      if (a.harvested) continue;
      for (const v of a.vitalMeshes) {
        list.push(v.mesh);
      }
    }
    return list;
  }

  public getById(id: string): AnimalEntity | undefined {
    return this.animals.find((a) => a.id === id);
  }

  public applyDamage(
    animalId: string,
    organ: VitalOrgan,
    baseDamage: number,
    baseBleed: number,
    penetration: number,
    weaponName: string,
    ammoName: string,
    distance: number,
    caliberClass = 4,
    shooterPos?: { x: number; z: number },
    woundMeta?: {
      organsHit?: VitalOrgan[];
      localEntry?: { x: number; y: number; z: number };
      localDir?: { x: number; y: number; z: number };
      overPenetrated?: boolean;
    }
  ): { diedNow: boolean; organ: VitalOrgan; lethality: WoundLethality } {
    const a = this.getById(animalId);
    if (!a || a.activity === 'dead') {
      return { diedNow: false, organ, lethality: getWoundLethality(organ) };
    }

    const cfg = SPECIES_CONFIGS[a.speciesId];
    const classDeficit = Math.max(0, cfg.bodyClass - caliberClass);
    const caliberDamageMul =
      classDeficit >= 3 ? 0.28 : classDeficit === 2 ? 0.52 : classDeficit === 1 ? 0.82 : 1.0;
    const effDamage = baseDamage * caliberDamageMul;
    const effBleed = baseBleed * Math.max(0.4, caliberDamageMul);

    const incomingLethality = getWoundLethality(organ);
    // Record every wound sustained up until death with exact local-space entry & direction
    a.wounds.push({
      organ,
      organsHit:
        woundMeta?.organsHit && woundMeta.organsHit.length > 0
          ? [...woundMeta.organsHit]
          : [organ],
      lethality: incomingLethality,
      weaponName,
      ammoName,
      distance: Math.round(distance),
      localEntry: woundMeta?.localEntry ? { ...woundMeta.localEntry } : { x: 0, y: 0.9, z: 0 },
      localDir: woundMeta?.localDir ? { ...woundMeta.localDir } : { x: 0, y: 0, z: -1 },
      overPenetrated: Boolean(woundMeta?.overPenetrated),
    });
    const lethalityRank: Record<WoundLethality, number> = {
      non_lethal: 1,
      low: 2,
      medium: 3,
      very_lethal: 4,
    };

    let initialDamage = effDamage;
    let bleedDuration = 0;
    let bleedRateDisplay = effBleed;
    let lethalBleed = false;

    if (incomingLethality === 'very_lethal') {
      lethalBleed = true;
      if (
        organ === 'brain' ||
        organ === 'skull' ||
        organ === 'heart' ||
        organ === 'double_lung'
      ) {
        // Instant Drop Dead on Brain, Skull, Heart, or Double Lung shots
        initialDamage = a.maxHealth + 100;
        bleedDuration = 0;
        bleedRateDisplay = effBleed * 4.0;
      } else if (organ === 'spine') {
        initialDamage = Math.max(a.maxHealth, effDamage * 3.4);
        bleedDuration = 1.5;
        bleedRateDisplay = effBleed * 3.2;
      } else {
        // neck
        initialDamage = effDamage * 2.6 * Math.min(1.35, Math.max(0.5, penetration));
        bleedDuration = 3.2;
        bleedRateDisplay = effBleed * 3.4;
      }
    } else if (incomingLethality === 'medium') {
      // Single lung: ~35 seconds to bleed out while running away
      lethalBleed = true;
      initialDamage = Math.min(a.health * 0.42, effDamage * 0.95);
      bleedDuration = 35;
      bleedRateDisplay = Math.max(14, effBleed * 1.85);
    } else if (incomingLethality === 'low') {
      // Limb bone fracture (with fall-over) or Stomach / Intestines: slow ~2 minute (120s) bleed-out
      lethalBleed = true;
      initialDamage = Math.min(a.health * 0.25, effDamage * 0.55);
      bleedDuration = 120;
      bleedRateDisplay = Math.max(6, effBleed * 0.85);
      if (organ === 'limb_bone') {
        a.stumbleTimer = 1.65;
        a.limpFactor = Math.max(a.limpFactor, 0.36);
      }
    } else {
      // Non-lethal skin graze / outer meat: never fatal, leaves no blood trail
      lethalBleed = false;
      initialDamage = Math.min(a.health * 0.14, effDamage * 0.28);
      bleedDuration = 0;
      bleedRateDisplay = 0;
    }

    if (lethalBleed) {
      a.health = Math.max(0, a.health - initialDamage);
    } else if (!a.bleedLethal) {
      // Keep non-lethal hits strictly above fatal threshold
      a.health = Math.max(a.maxHealth * 0.3, a.health - initialDamage);
    } else {
      // Already fatally wounded: small shock chip without curing existing fatal bleed
      a.health = Math.max(1, a.health - initialDamage * 0.35);
    }

    // Preserve most severe active wound & fastest fatal bleed timer
    if (
      lethalityRank[incomingLethality] >= lethalityRank[a.woundLethality] ||
      a.bleedTimeRemaining <= 0
    ) {
      a.woundLethality = incomingLethality;
      a.lastHitOrgan = organ;
      a.lastHitWeapon = weaponName;
      a.lastHitAmmo = ammoName;
      a.lastHitDistance = Math.round(distance);
      a.bleedLethal = a.bleedLethal || lethalBleed;
      a.bleedRate = Math.max(a.bleedRate, bleedRateDisplay);
      a.bleedStartHealth = Math.max(1, a.health);
      a.bleedTimeRemaining =
        a.bleedTimeRemaining > 0 && a.bleedLethal && lethalBleed
          ? Math.min(a.bleedTimeRemaining, bleedDuration)
          : bleedDuration;
      a.maxBleedDuration = a.bleedTimeRemaining;
    }

    a.alertness = 1;

    if (a.health <= 0 && a.bleedLethal) {
      this.killAnimal(a, false);
      return { diedNow: true, organ, lethality: incomingLethality };
    } else {
      a.activity = 'flee';
      a.plannedPhase = null;
      a.stateTimer = Math.max(18, Math.min(45, bleedDuration * 0.8));

      // Immediately set a distant panic flee target away from the shooter so it sprints right away!
      let awayAngle = a.yaw;
      if (shooterPos) {
        const dx = a.x - shooterPos.x;
        const dz = a.z - shooterPos.z;
        awayAngle =
          Math.hypot(dx, dz) > 0.1
            ? Math.atan2(dx, dz) + (Math.random() - 0.5) * 0.45
            : Math.random() * Math.PI * 2;
      } else {
        awayAngle = Math.random() * Math.PI * 2;
      }
      const fleeDist = Math.max(150, a.config.fleeDistance || 165);
      const tx = THREE.MathUtils.clamp(
        a.x + Math.sin(awayAngle) * fleeDist,
        -PLAYABLE_LIMIT + 30,
        PLAYABLE_LIMIT - 30
      );
      const tz = THREE.MathUtils.clamp(
        a.z + Math.cos(awayAngle) * fleeDist,
        -PLAYABLE_LIMIT + 30,
        PLAYABLE_LIMIT - 30
      );
      const dryTarget = findNearestDryLand(tx, tz, 0.5);
      a.targetX = dryTarget.x;
      a.targetZ = dryTarget.z;
      a.yaw = awayAngle;

      // Also spook nearby herd members within 16m (even on silent bow hits)
      for (const other of this.animals) {
        if (other.id === a.id || other.activity === 'dead' || other.harvested) continue;
        if (Math.hypot(other.x - a.x, other.z - a.z) < 16) {
          other.alertness = 1.0;
          other.activity = 'flee';
          other.plannedPhase = null;
          other.stateTimer = 14 + Math.random() * 10;
          const oAng = awayAngle + (Math.random() - 0.5) * 0.8;
          const oDry = findNearestDryLand(
            THREE.MathUtils.clamp(other.x + Math.sin(oAng) * 125, -PLAYABLE_LIMIT + 30, PLAYABLE_LIMIT - 30),
            THREE.MathUtils.clamp(other.z + Math.cos(oAng) * 125, -PLAYABLE_LIMIT + 30, PLAYABLE_LIMIT - 30),
            0.5
          );
          other.targetX = oDry.x;
          other.targetZ = oDry.z;
        }
      }

      return { diedNow: false, organ, lethality: incomingLethality };
    }
  }

  private killAnimal(a: AnimalEntity, byPredator: boolean): void {
    a.activity = 'dead';
    a.health = 0;
    a.bleedRate = 0;
    a.killedByPredator = byPredator;

    // Initialize smooth slow roll-over death animation aligned to the terrain slope
    const groundY = getTerrainHeight(a.x, a.z);
    const n = new THREE.Vector3();
    getTerrainNormal(a.x, a.z, n).normalize();
    a.deathNormal.copy(n);

    // Choose roll side slightly favoring downhill on slopes for realism
    const rightVec = new THREE.Vector3(Math.cos(a.yaw), 0, -Math.sin(a.yaw));
    const slopeRight = rightVec.dot(n);
    if (Math.abs(slopeRight) > 0.08) {
      a.deathSide = slopeRight < 0 ? 1 : -1;
    } else {
      a.deathSide = Math.random() < 0.5 ? 1 : -1;
    }

    a.deathDuration =
      a.speciesId === 'voidhare'
        ? 1.05
        : a.speciesId === 'gloomboar'
          ? 1.45
          : a.speciesId === 'rimeprowler'
            ? 1.55
            : a.speciesId === 'miredrake'
              ? 1.7
              : 2.0; // sporewalker (heavy elk)

    a.deathAnimProgress = 0;
    a.deathSettled = false;
    a.deathStartRoll = a.bodyGroup.rotation.z;
    a.deathStartBodyY = a.bodyGroup.position.y;
    a.deathStartBodyX = a.bodyGroup.rotation.x;
    a.deathStartHeadX = a.headGroup.rotation.x;
    a.deathStartHeadZ = a.headGroup.rotation.z;
    a.deathStartLegRots = a.legs.map((l) => l.rotation.x);

    a.root.position.set(a.x, groundY, a.z);
    a.deathStartQuat.copy(a.root.quaternion);

    const up = new THREE.Vector3(0, 1, 0);
    const qYaw = new THREE.Quaternion().setFromAxisAngle(up, a.yaw);
    const qSlope = new THREE.Quaternion().setFromUnitVectors(up, n);
    a.deathTargetQuat.copy(qSlope).multiply(qYaw);
  }

  public notifyGunshot(
    originX: number,
    originZ: number,
    soundRadius: number
  ): void {
    for (const a of this.animals) {
      if (a.activity === 'dead' || a.harvested) continue;
      const dist = Math.hypot(a.x - originX, a.z - originZ);
      const effectiveRadius = soundRadius * (a.config.hearingRange / 120);
      if (dist < effectiveRadius) {
        a.alertness = 1.0;
        a.activity = 'flee';
        a.stateTimer = 12 + Math.random() * 6;
        const dx = a.x - originX;
        const dz = a.z - originZ;
        const len = Math.max(0.1, Math.hypot(dx, dz));
        const rawTx = THREE.MathUtils.clamp(
          a.x + (dx / len) * 145,
          -PLAYABLE_LIMIT,
          PLAYABLE_LIMIT
        );
        const rawTz = THREE.MathUtils.clamp(
          a.z + (dz / len) * 145,
          -PLAYABLE_LIMIT,
          PLAYABLE_LIMIT
        );
        const dry = findNearestDryLand(rawTx, rawTz, 0.35);
        a.targetX = dry.x;
        a.targetZ = dry.z;
      }
    }
  }

  public harvestAnimal(
    animalId: string,
    playerPos?: { x: number; z: number }
  ): void {
    const a = this.getById(animalId);
    if (!a) return;
    a.harvested = true;
    this.scene.remove(a.root);
    const sp = a.speciesId;
    this.animals = this.animals.filter((x) => x.id !== animalId);
    this.spawnAnimal(sp, Math.floor(Math.random() * 10), {
      avoidPos: playerPos,
      minDistance: RESPAWN_MIN_PLAYER_DIST,
      randomizeAnywhere: true,
    });
  }

  public update(
    frameDt: number,
    timeOfDayHours: number,
    weather: WeatherType,
    windAngle: number,
    playerPos: THREE.Vector3,
    playerVisibility: number,
    playerNoise: number,
    playerInBush: boolean,
    playerInTreeStand: boolean,
    bushes: { x: number; z: number; radius: number }[],
    solidObstacles: { x: number; z: number; radius: number }[],
    perks: Record<PerkId, number>,
    showVitalHighlight: boolean,
    onSpawnTrack: (req: TrackSpawnRequest) => void,
    onPredatorKillBanner: (msg: string) => void,
    onAnimalSound?: (ev: {
      speciesId: SpeciesId;
      isMale: boolean;
      kind: 'call' | 'mating' | 'grunt' | 'eat' | 'alert' | 'step';
      x: number;
      z: number;
    }) => void
  ): void {
    const windDirX = Math.cos(windAngle);
    const windDirZ = Math.sin(windAngle);

    // Dynamically replenish reserve from far-away spawners based on current population cap
    this.tryDynamicSpawnerTick(frameDt, playerPos);
    this.updateHeartParticles(frameDt);

    const rainSightMod =
      weather === 'heavy_rain' ? 0.58 : weather === 'rain' ? 0.72 : weather === 'mist' ? 0.82 : 1.0;
    const weatherConeMod =
      weather === 'heavy_rain' ? 0.62 : weather === 'rain' ? 0.76 : weather === 'mist' ? 0.88 : 1.0;
    const rainSoundMod =
      weather === 'heavy_rain' ? 0.42 : weather === 'rain' ? 0.65 : 1.0;
    const rainSmellMod =
      weather === 'heavy_rain' ? 0.62 : weather === 'rain' ? 0.78 : 1.0;
    const scentPerkMod = Math.max(0.25, 1 - (perks.scent_suppressor || 0) * 0.25);

    const nTemp = new THREE.Vector3();

    for (const a of this.animals) {
      if (a.harvested) continue;

      let dt = frameDt;
      const distToPlayer = Math.hypot(a.x - playerPos.x, a.z - playerPos.z);
      a.root.visible = distToPlayer <= ANIMAL_VISIBLE_DISTANCE;

      // Distance-gate animal shadow casting (cached flag: zero traversal cost except when crossing 85m)
      const wantShadow = a.root.visible && distToPlayer <= 85;
      if (wantShadow !== a.shadowEnabled) {
        a.shadowEnabled = wantShadow;
        a.root.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh && (obj.layers.mask & 1) !== 0) {
            obj.castShadow = wantShadow;
          }
        });
      }

      for (const v of a.vitalMeshes) {
        const mat = v.mesh.material as THREE.MeshBasicMaterial;
        if (
          showVitalHighlight &&
          a.activity !== 'dead' &&
          v.organ !== 'flesh'
        ) {
          mat.opacity = v.organ === 'limb_bone' ? 0.2 : 0.34;
        } else {
          mat.opacity = 0.0;
        }
      }

      if (a.activity === 'dead') {
        if (!a.deathSettled) {
          a.deathAnimProgress = Math.min(
            1,
            a.deathAnimProgress + dt / Math.max(0.4, a.deathDuration)
          );
          const t = a.deathAnimProgress;

          // Phase 1: knee buckle / drop (0.0 -> 0.40)
          const collapseRaw = Math.min(1, t / 0.4);
          const collapseEase = 1 - Math.pow(1 - collapseRaw, 2.2);

          // Phase 2: heavy roll-over onto side (0.12 -> 0.90) with subtle settle bounce (0.82 -> 1.0)
          const rollRaw = THREE.MathUtils.clamp((t - 0.12) / 0.78, 0, 1);
          const rollEase =
            rollRaw < 0.5
              ? 4 * rollRaw * rollRaw * rollRaw
              : 1 - Math.pow(-2 * rollRaw + 2, 3) / 2;
          const settleWobble =
            t > 0.82
              ? Math.sin(((t - 0.82) / 0.18) * Math.PI) * 0.048 * a.deathSide
              : 0;

          // Smoothly rotate carcass onto its side and flatten pitch
          a.bodyGroup.rotation.z =
            THREE.MathUtils.lerp(
              a.deathStartRoll,
              a.deathSide * (Math.PI / 2),
              rollEase
            ) + settleWobble;
          a.bodyGroup.rotation.x = THREE.MathUtils.lerp(
            a.deathStartBodyX,
            0,
            rollEase
          );
          a.bodyGroup.position.y = THREE.MathUtils.lerp(
            a.deathStartBodyY,
            0,
            collapseEase
          );

          // Head drops and relaxes slightly with gravity
          a.headGroup.rotation.x = THREE.MathUtils.lerp(
            a.deathStartHeadX,
            0.24,
            collapseEase
          );
          a.headGroup.rotation.z = THREE.MathUtils.lerp(
            a.deathStartHeadZ,
            a.deathSide * 0.18,
            rollEase
          );

          // Legs buckle & relax instead of freezing rigidly mid-stride
          for (let li = 0; li < a.legs.length; li++) {
            const startRot = a.deathStartLegRots[li] ?? 0;
            const isFront = li < 2;
            const targetRot = isFront
              ? (li % 2 === 0 ? 0.32 : -0.18)
              : (li % 2 === 0 ? -0.34 : 0.22);
            a.legs[li].rotation.x = THREE.MathUtils.lerp(
              startRot,
              targetRot,
              collapseEase
            );
          }

          // Tail relaxes flat
          if (a.tailGroup) {
            a.tailGroup.rotation.x = THREE.MathUtils.lerp(
              a.tailGroup.rotation.x,
              -0.18,
              dt * 4
            );
            a.tailGroup.rotation.y = THREE.MathUtils.lerp(
              a.tailGroup.rotation.y,
              a.deathSide * 0.28,
              dt * 4
            );
          }

          // Smoothly align carcass plane to the exact terrain slope normal
          const alignEase = 1 - Math.pow(1 - Math.min(1, t / 0.88), 2);
          a.root.quaternion.slerpQuaternions(
            a.deathStartQuat,
            a.deathTargetQuat,
            alignEase
          );

          // Seat the carcass flush along the terrain surface normal so it neither floats nor sinks on hills
          const groundY = getTerrainHeight(a.x, a.z);
          const groundCenter = new THREE.Vector3(a.x, groundY, a.z);
          a.root.position.set(a.x, groundY, a.z);
          a.root.updateMatrixWorld(true);

          const carcassBox = new THREE.Box3().setFromObject(a.bodyGroup);
          if (Number.isFinite(carcassBox.min.y)) {
            const corners = [
              new THREE.Vector3(carcassBox.min.x, carcassBox.min.y, carcassBox.min.z),
              new THREE.Vector3(carcassBox.max.x, carcassBox.min.y, carcassBox.min.z),
              new THREE.Vector3(carcassBox.min.x, carcassBox.min.y, carcassBox.max.z),
              new THREE.Vector3(carcassBox.max.x, carcassBox.min.y, carcassBox.max.z),
              new THREE.Vector3(carcassBox.min.x, carcassBox.max.y, carcassBox.min.z),
              new THREE.Vector3(carcassBox.max.x, carcassBox.max.y, carcassBox.min.z),
              new THREE.Vector3(carcassBox.min.x, carcassBox.max.y, carcassBox.max.z),
              new THREE.Vector3(carcassBox.max.x, carcassBox.max.y, carcassBox.max.z),
            ];
            let minNormalDist = Infinity;
            for (const c of corners) {
              const d = c.sub(groundCenter).dot(a.deathNormal);
              if (d < minNormalDist) minNormalDist = d;
            }
            if (Number.isFinite(minNormalDist)) {
              // Tuck very slightly (0.04m) into terrain so curved edges visually rest on the ground
              a.root.position.addScaledVector(a.deathNormal, -minNormalDist - 0.04);
            }
            a.y = a.root.position.y;
          }

          if (t >= 1) {
            a.deathSettled = true;
          }
        }
        continue;
      }

      // Distance-based simulation & animation LOD:
      // Nearby / fleeing / wounded animals update at full 60Hz; distant healthy animals step at ~13Hz (staggered).
      if (
        distToPlayer > 120 &&
        a.activity !== 'flee' &&
        a.bleedTimeRemaining <= 0
      ) {
        a.lodAccum += frameDt;
        if (a.lodAccum < 0.075) continue;
        dt = Math.min(0.14, a.lodAccum);
        a.lodAccum = 0;
      } else if (a.lodAccum > 0) {
        dt = Math.min(0.14, frameDt + a.lodAccum);
        a.lodAccum = 0;
      }

      // Wound bleed timer & tracking blood drops
      if (a.bleedTimeRemaining > 0) {
        a.bleedTimeRemaining = Math.max(0, a.bleedTimeRemaining - dt);
        a.bloodTimer -= dt;
        if (a.bloodTimer <= 0) {
          a.bloodTimer =
            a.woundLethality === 'very_lethal'
              ? 0.45
              : a.woundLethality === 'medium'
                ? 0.95
                : a.woundLethality === 'low'
                  ? 1.55
                  : 2.15;
          if (
            a.woundLethality !== 'non_lethal' &&
            getTerrainHeight(a.x, a.z) >= WATER_LEVEL - 0.1
          ) {
            onSpawnTrack({
              animalId: a.id,
              speciesId: a.speciesId,
              type: 'blood',
              x: a.x,
              z: a.z,
              dirX: Math.sin(a.yaw),
              dirZ: Math.cos(a.yaw),
              activity: a.activity,
              bleedRate: a.bleedRate,
              lethality: a.woundLethality,
            });
          }
        }

        if (a.bleedLethal && a.maxBleedDuration > 0) {
          const frac = a.bleedTimeRemaining / a.maxBleedDuration;
          a.health = Math.max(0, a.bleedStartHealth * frac);
          // Keep fatal bleeding animals fleeing / staggering until they drop
          if (a.activity !== 'flee' && a.stumbleTimer <= 0) {
            a.activity = 'flee';
          }
          if (a.bleedTimeRemaining <= 0) {
            this.killAnimal(a, false);
            continue;
          }
        } else if (!a.bleedLethal && a.bleedTimeRemaining <= 0) {
          // Non-lethal skin graze clots cleanly without killing the animal
          a.bleedRate = 0;
        }
      }

      // 1. Sensory Checks vs Player (Sight with Bush Occlusion, Sound, Smell)
      if (distToPlayer < 210) {
        const toPlayerX = (playerPos.x - a.x) / Math.max(0.1, distToPlayer);
        const toPlayerZ = (playerPos.z - a.z) / Math.max(0.1, distToPlayer);
        const fwdX = Math.sin(a.yaw);
        const fwdZ = Math.cos(a.yaw);
        const facingDot = fwdX * toPlayerX + fwdZ * toPlayerZ;

        // Solid bramble bushes & giant mushroom tree trunks completely block animal line-of-sight
        const fullyBlockedByCover =
          !playerInTreeStand &&
          isSightOccludedByBush(a.x, a.z, playerPos.x, playerPos.z, solidObstacles);

        // Walk-through tendril bush concealment & soft foliage check
        const bushCoverSightMul = fullyBlockedByCover
          ? 0.0
          : playerInBush
            ? 0.36
            : isSightOccludedByBush(a.x, a.z, playerPos.x, playerPos.z, bushes)
              ? 0.52
              : 1.0;
        const treeStandSightMul = playerInTreeStand ? 0.72 : 1.0;

        const effectiveHalfConeRad =
          ((a.config.visionConeDeg * weatherConeMod) / 2) * (Math.PI / 180);
        const inFrontCone = facingDot > Math.cos(effectiveHalfConeRad);
        const sightCone =
          a.activity === 'sleep' ? 0.25 : inFrontCone ? 1.0 : 0.32;
        const effectiveSight =
          a.config.sightRange *
          rainSightMod *
          playerVisibility *
          sightCone *
          bushCoverSightMul *
          treeStandSightMul;

        // Hearing (low idle floor so stationary crouched/bush hunters stay hidden)
        const effectiveHearing =
          a.config.hearingRange * rainSoundMod * (0.03 + playerNoise * 1.05);

        // Smell (wind blows from player toward animal -> dot(windDir, animal-player) > 0)
        const windToAnimalDot = windDirX * -toPlayerX + windDirZ * -toPlayerZ;
        const downwindFactor = Math.max(0.05, (windToAnimalDot + 0.18) * 1.05);
        const standScentMul = playerInTreeStand ? 0.62 : 1.0;
        const effectiveSmell =
          a.config.smellRange *
          rainSmellMod *
          scentPerkMod *
          downwindFactor *
          standScentMul;

        const detected =
          distToPlayer < effectiveSight ||
          distToPlayer < effectiveHearing ||
          distToPlayer < effectiveSmell;

        if (detected && a.activity !== 'flee') {
          const alertGain = playerInBush ? 0.45 : 0.9;
          a.alertness = Math.min(1, a.alertness + dt * alertGain);
          const closeFlushDist = playerInBush ? 9 : 20;
          if (a.alertness > 0.85 || distToPlayer < closeFlushDist) {
            if (
              a.config.role === 'predator' &&
              distToPlayer < 34 &&
              a.health > a.maxHealth * 0.7 &&
              !playerInTreeStand
            ) {
              a.activity = 'alert';
              a.stateTimer = 3.0;
              a.targetX = playerPos.x;
              a.targetZ = playerPos.z;
            } else {
              a.activity = 'flee';
              a.stateTimer = 10 + Math.random() * 6;
              const rawTx = THREE.MathUtils.clamp(
                a.x - toPlayerX * a.config.fleeDistance,
                -PLAYABLE_LIMIT,
                PLAYABLE_LIMIT
              );
              const rawTz = THREE.MathUtils.clamp(
                a.z - toPlayerZ * a.config.fleeDistance,
                -PLAYABLE_LIMIT,
                PLAYABLE_LIMIT
              );
              const dry = findNearestDryLand(rawTx, rawTz, 0.4);
              a.targetX = dry.x;
              a.targetZ = dry.z;
            }
          } else if (a.activity !== 'alert') {
            a.activity = 'alert';
            a.stateTimer = 3.5;
            a.targetX = playerPos.x;
            a.targetZ = playerPos.z;
          }
        } else {
          a.alertness = Math.max(0, a.alertness - dt * 0.28);
        }
      }

      // 2. Predator / Prey Ecosystem Interaction
      if (a.config.role === 'predator' && a.activity !== 'flee') {
        const preyList = a.config.preyTargets ?? [];
        if (a.activity === 'stalk' && a.stalkTargetId) {
          const prey = this.getById(a.stalkTargetId);
          if (!prey || prey.activity === 'dead' || prey.harvested || prey.isSwimming) {
            a.stalkTargetId = null;
            a.activity = 'travel';
          } else {
            a.targetX = prey.x;
            a.targetZ = prey.z;
            const dPrey = Math.hypot(prey.x - a.x, prey.z - a.z);
            if (dPrey < 2.8) {
              this.killAnimal(prey, true);
              onSpawnTrack({
                animalId: prey.id,
                speciesId: prey.speciesId,
                type: 'blood',
                x: prey.x,
                z: prey.z,
                dirX: 1,
                dirZ: 0,
                activity: 'dead',
                bleedRate: 20,
                lethality: 'very_lethal',
              });
              a.stalkTargetId = null;
              a.activity = 'eat';
              a.stateTimer = 18;
              onPredatorKillBanner(
                `Ecosystem Event: ${a.config.name} downed a ${prey.config.name}`
              );
            } else if (dPrey > 140) {
              a.stalkTargetId = null;
              a.activity = 'travel';
            }
          }
        } else if (a.activity !== 'sleep' && a.stateTimer < 4) {
          for (const other of this.animals) {
            if (
              other.activity === 'dead' ||
              other.harvested ||
              other.isSwimming ||
              !preyList.includes(other.speciesId)
            ) {
              continue;
            }
            const d = Math.hypot(other.x - a.x, other.z - a.z);
            if (d < 95) {
              a.activity = 'stalk';
              a.stalkTargetId = other.id;
              a.targetX = other.x;
              a.targetZ = other.z;
              a.stateTimer = 14;
              break;
            }
          }
        }
      } else if (a.config.role === 'prey' && a.activity !== 'flee') {
        for (const pred of this.animals) {
          if (pred.config.role !== 'predator' || pred.activity === 'dead') continue;
          const d = Math.hypot(pred.x - a.x, pred.z - a.z);
          if (d < 42) {
            a.activity = 'flee';
            a.stateTimer = 9;
            const dx = a.x - pred.x;
            const dz = a.z - pred.z;
            const len = Math.max(0.1, Math.hypot(dx, dz));
            const dry = findNearestDryLand(
              THREE.MathUtils.clamp(a.x + (dx / len) * 120, -PLAYABLE_LIMIT, PLAYABLE_LIMIT),
              THREE.MathUtils.clamp(a.z + (dz / len) * 120, -PLAYABLE_LIMIT, PLAYABLE_LIMIT),
              0.4
            );
            a.targetX = dry.x;
            a.targetZ = dry.z;
            break;
          }
        }
      }

      // 2.5 Internal Needs Update (Thirst > Hunger > Stamina > Breeding Urge)
      const exertion =
        a.activity === 'flee' || a.activity === 'stalk'
          ? { thirst: 1.4, hunger: 1.25, stamina: 2.1 }
          : a.activity === 'travel'
            ? { thirst: 1.15, hunger: 1.08, stamina: 1.25 }
            : { thirst: 1.0, hunger: 1.0, stamina: 1.0 };

      if (a.activity === 'drink') {
        a.thirst = Math.min(100, a.thirst + dt * 6.5);
      } else {
        a.thirst = Math.max(0, a.thirst - dt * 1.65 * exertion.thirst);
      }

      if (a.activity === 'eat') {
        a.hunger = Math.min(100, a.hunger + dt * 5.0);
      } else {
        a.hunger = Math.max(0, a.hunger - dt * 0.95 * exertion.hunger);
      }

      if (a.activity === 'sleep') {
        a.stamina = Math.min(100, a.stamina + dt * 5.8);
      } else if (a.activity === 'rest') {
        a.stamina = Math.min(100, a.stamina + dt * 3.2);
      } else {
        a.stamina = Math.max(0, a.stamina - dt * 0.5 * exertion.stamina);
      }

      // Baby growth: smoothly scales from newborn (0.48x) to full adult (1.0x)
      if (a.isBaby) {
        a.growthProgress = Math.min(1, a.growthProgress + dt / BABY_GROWTH_SEC);
        const curScale = THREE.MathUtils.lerp(BABY_MIN_SCALE, 1.0, a.growthProgress);
        a.root.scale.setScalar(a.config.scale * curScale);
        const prevMax = a.maxHealth;
        a.maxHealth = a.config.baseHealth * curScale;
        if (a.maxHealth > prevMax && a.bleedTimeRemaining <= 0) {
          a.health = Math.min(a.maxHealth, a.health + (a.maxHealth - prevMax));
        }
        a.weightKg = Math.max(2, Math.round(a.adultWeightKg * curScale));
        a.trophyScore = Math.round(a.adultTrophyScore * curScale);
        if (a.growthProgress >= 1) {
          a.isBaby = false;
          a.motherId = null;
          a.breedNeed = 85;
          a.breedCooldown = 30;
          if (distToPlayer < 120) {
            onPredatorKillBanner(`Ecosystem Event: A young ${a.config.name} is now full grown!`);
          }
        }
      } else {
        // Adult breeding urge meter slowly ticks down like hunger/thirst
        if (a.breedCooldown > 0) a.breedCooldown = Math.max(0, a.breedCooldown - dt);
        if (a.breedCooldown <= 0 && a.activity !== 'breed') {
          a.breedNeed = Math.max(0, a.breedNeed - dt * 0.28);
        }
      }

      // Active mating timer & floating heart particles for female paired with male
      if (a.breedPartnerId) {
        const partner = this.getById(a.breedPartnerId);
        const stillValid =
          partner &&
          partner.activity !== 'dead' &&
          !partner.harvested &&
          !partner.isBaby &&
          a.activity === 'breed' &&
          partner.activity === 'breed' &&
          Math.hypot(partner.x - a.x, partner.z - a.z) < 8.5;
        if (!stillValid) {
          a.breedPartnerId = null;
          a.breedTimer = 0;
        } else {
          // Gently face each other while mating
          a.yaw = Math.atan2(partner.x - a.x, partner.z - a.z);
          if (!a.isMale) {
            a.breedTimer += dt;
            a.heartSpawnTimer -= dt;
            if (a.heartSpawnTimer <= 0 && distToPlayer < 160) {
              a.heartSpawnTimer = 0.65;
              const mx = (a.x + partner.x) * 0.5;
              const mz = (a.z + partner.z) * 0.5;
              const my = Math.max(a.y, partner.y) + a.config.scale * 1.45;
              this.spawnHeartParticle(mx, my, mz);
            }
            if (a.breedTimer >= BREED_DURATION_SEC) {
              // Spawn newborn baby right beside mom (if under global animal cap!)
              if (this.getLivingCount() < this.maxActiveAnimals) {
                const ang = Math.random() * Math.PI * 2;
                const bx = THREE.MathUtils.clamp(
                  a.x + Math.cos(ang) * 1.8,
                  -PLAYABLE_LIMIT + 30,
                  PLAYABLE_LIMIT - 30
                );
                const bz = THREE.MathUtils.clamp(
                  a.z + Math.sin(ang) * 1.8,
                  -PLAYABLE_LIMIT + 30,
                  PLAYABLE_LIMIT - 30
                );
                this.spawnAnimal(a.speciesId, Math.floor(Math.random() * 100), {
                  exactPos: { x: bx, z: bz },
                  isBaby: true,
                  motherId: a.id,
                });
                if (distToPlayer < 150) {
                  onPredatorKillBanner(`Ecosystem Event: A newborn ${a.config.name} was born!`);
                }
              }
              a.breedNeed = 100;
              a.breedCooldown = 120;
              a.breedTimer = 0;
              a.breedPartnerId = null;
              a.lastBehaviorPhase = 'breed';
              a.plannedPhase = null;
              a.stateTimer = 2.0;

              partner.breedNeed = 100;
              partner.breedCooldown = 120;
              partner.breedTimer = 0;
              partner.breedPartnerId = null;
              partner.lastBehaviorPhase = 'breed';
              partner.plannedPhase = null;
              partner.stateTimer = 2.0;
            }
          }
        }
      }

      // 3. Time-Cycle & Species-Specific Non-Repeating Zone Wander (Rest -> Water -> Feed -> Breed -> Sleep)
      const currentGroundH = getTerrainHeight(a.x, a.z);
      const inWater = currentGroundH < WATER_LEVEL - 0.15;
      a.isSwimming = currentGroundH < WATER_LEVEL - 0.35;

      // Water exit goal: animals must never stay permanently in water!
      if (inWater) {
        a.waterPanicTimer += dt;
        const shore = findNearestDryLand(a.x, a.z, 0.65);
        a.targetX = shore.x;
        a.targetZ = shore.z;
        if (
          a.activity === 'sleep' ||
          a.activity === 'rest' ||
          a.activity === 'eat' ||
          a.activity === 'breed'
        ) {
          a.activity = 'travel';
        }
      } else if (a.isBaby && a.motherId && a.activity !== 'flee') {
        // Baby clings closely to mom until full grown (runs with her if she flees!)
        const mom = this.getById(a.motherId);
        if (!mom || mom.activity === 'dead' || mom.harvested) {
          a.motherId = null;
        } else {
          const dMom = Math.hypot(mom.x - a.x, mom.z - a.z);
          if (mom.activity === 'flee' && dMom > 2.2) {
            a.activity = 'flee';
            a.targetX = mom.x - Math.sin(mom.yaw) * 2.1;
            a.targetZ = mom.z - Math.cos(mom.yaw) * 2.1;
            a.stateTimer = 0.6;
          } else if (dMom > 3.6) {
            a.activity = 'travel';
            a.targetX = mom.x - Math.sin(mom.yaw) * 2.2;
            a.targetZ = mom.z - Math.cos(mom.yaw) * 2.2;
            a.stateTimer = 0.8;
          } else if (a.stateTimer <= 0) {
            a.activity = mom.activity === 'sleep' ? 'sleep' : mom.activity === 'eat' ? 'eat' : 'rest';
            a.stateTimer = 2.0 + Math.random() * 2.0;
          }
        }
      } else {
        a.waterPanicTimer = 0;
        a.stateTimer -= dt;
        if (a.stateTimer <= 0) {
          const timing = SPECIES_CYCLE_TIMING[a.speciesId];
          const scheduled = getScheduledActivity(a.config, timeOfDayHours);

          // Decide whether we just finished dwelling in a phase and should pick a NEW non-repeating phase
          const finishedDwell =
            a.activity === 'sleep' ||
            a.activity === 'drink' ||
            a.activity === 'eat' ||
            a.activity === 'rest' ||
            a.activity === 'breed';

          if (finishedDwell && a.plannedPhase) {
            a.lastBehaviorPhase = a.plannedPhase;
            a.plannedPhase = null;
          }

          if (!a.plannedPhase) {
            // Females with low breedNeed actively prioritize seeking an adult male counterpart!
            if (
              !a.isBaby &&
              !a.isMale &&
              a.breedCooldown <= 0 &&
              a.breedNeed <= 25 &&
              a.thirst > 22 &&
              a.hunger > 22
            ) {
              a.plannedPhase = 'breed';
            } else {
              // Strictly exclude the previous behavior phase so never Water->Water, Feed->Feed, etc.
              const nonRepeat = ALL_BEHAVIOR_PHASES.filter(
                (p) => p !== a.lastBehaviorPhase && !(p === 'breed' && (a.isBaby || a.breedCooldown > 0))
              );
              const preferredList =
                a.lastBehaviorPhase
                  ? (timing.preferredNext[a.lastBehaviorPhase] ?? []).filter(
                      (p) => p !== a.lastBehaviorPhase && !(p === 'breed' && (a.isBaby || a.breedCooldown > 0))
                    )
                  : [];

              // Drive next zone choice using internal needs (Thirst > Hunger > Stamina > Breed)
              const needCandidates = (
                [
                  { phase: 'drink', value: a.thirst },
                  { phase: 'eat', value: a.hunger },
                  { phase: 'sleep', value: a.stamina },
                  ...(!a.isBaby && a.breedCooldown <= 0
                    ? [{ phase: 'breed' as BehaviorPhase, value: a.breedNeed }]
                    : []),
                ] as { phase: BehaviorPhase; value: number }[]
              )
                .filter((c) => c.phase !== a.lastBehaviorPhase)
                .sort((c1, c2) => c1.value - c2.value);

              let picked: BehaviorPhase;
              if (needCandidates.length > 0 && needCandidates[0].value < 52) {
                picked = needCandidates[0].phase;
              } else if (scheduled !== a.lastBehaviorPhase && !(scheduled === 'breed' && (a.isBaby || a.breedCooldown > 0)) && Math.random() < 0.35) {
                picked = scheduled;
              } else if (preferredList.length > 0 && Math.random() < 0.65) {
                picked =
                  preferredList[Math.floor(Math.random() * preferredList.length)];
              } else {
                picked = nonRepeat[Math.floor(Math.random() * nonRepeat.length)] ?? 'eat';
              }
              a.plannedPhase = picked;
            }
          }

          const desired = a.plannedPhase;
          const dwellDur =
            timing.dwellMin + Math.random() * (timing.dwellMax - timing.dwellMin);
          const travelDur =
            timing.travelMin + Math.random() * (timing.travelMax - timing.travelMin);

          if (desired === 'breed') {
            // Adults seek an opposite-sex adult counterpart of the SAME species
            const mates = this.animals.filter(
              (o) =>
                o.id !== a.id &&
                o.speciesId === a.speciesId &&
                !o.isBaby &&
                o.breedCooldown <= 0 &&
                o.activity !== 'dead' &&
                o.activity !== 'flee' &&
                !o.harvested &&
                !o.isSwimming
            );
            const oppositeSex = mates.filter((m) => m.isMale !== a.isMale);
            const packPool = oppositeSex.length > 0 ? oppositeSex : mates;
            packPool.sort(
              (m1, m2) =>
                Math.hypot(m1.x - a.x, m1.z - a.z) -
                Math.hypot(m2.x - a.x, m2.z - a.z)
            );
            const targetMate = packPool[0];

            if (targetMate && targetMate.isMale !== a.isMale && !a.isBaby) {
              const dMate = Math.hypot(targetMate.x - a.x, targetMate.z - a.z);
              if (dMate > 5.8) {
                a.activity = 'travel';
                const dryMeet = findNearestDryLand(
                  targetMate.x + (Math.random() - 0.5) * 3.2,
                  targetMate.z + (Math.random() - 0.5) * 3.2,
                  0.25
                );
                a.targetX = dryMeet.x;
                a.targetZ = dryMeet.z;
                a.stateTimer = Math.min(travelDur, 8);
              } else {
                // Close enough — initiate synchronized breed mode with floating hearts!
                a.activity = 'breed';
                a.targetX = a.x;
                a.targetZ = a.z;
                a.stateTimer = BREED_DURATION_SEC + 2.5;
                a.breedPartnerId = targetMate.id;
                if (!a.isMale) {
                  a.breedTimer = 0;
                  a.heartSpawnTimer = 0.25;
                }
                if (!targetMate.breedPartnerId) {
                  targetMate.activity = 'breed';
                  targetMate.targetX = targetMate.x;
                  targetMate.targetZ = targetMate.z;
                  targetMate.stateTimer = BREED_DURATION_SEC + 2.5;
                  targetMate.breedPartnerId = a.id;
                }
                onSpawnTrack({
                  animalId: a.id,
                  speciesId: a.speciesId,
                  type: 'scat',
                  x: a.x,
                  z: a.z,
                  dirX: Math.sin(a.yaw),
                  dirZ: Math.cos(a.yaw),
                  activity: 'breed',
                });
              }
            } else if (targetMate) {
              const dMate = Math.hypot(targetMate.x - a.x, targetMate.z - a.z);
              if (dMate > 9.5) {
                a.activity = 'travel';
                a.targetX = targetMate.x;
                a.targetZ = targetMate.z;
                a.stateTimer = travelDur;
              } else {
                a.activity = 'breed';
                a.stateTimer = dwellDur * 0.6;
              }
            } else {
              // No adult mate available — linger briefly then advance to next behavior
              a.activity = 'rest';
              a.stateTimer = dwellDur * 0.5;
              a.plannedPhase = null;
            }
          } else {
            const zoneType =
              desired === 'eat'
                ? 'feed'
                : desired === 'drink'
                  ? 'drink'
                  : 'sleep'; // both 'sleep' and 'rest' map to sleep/rest hollows
            const preferred = this.needZones.filter(
              (z) => z.type === zoneType && z.speciesHint === a.speciesId
            );
            const pool =
              preferred.length > 0
                ? preferred
                : this.needZones.filter((z) => z.type === zoneType);
            const chosen = pool[Math.floor(Math.random() * pool.length)];

            if (chosen) {
              const dZone = Math.hypot(chosen.x - a.x, chosen.z - a.z);
              if (dZone > chosen.radius * 0.95) {
                a.activity = 'travel';
                const dryTarget = findNearestDryLand(
                  chosen.x + (Math.random() - 0.5) * chosen.radius,
                  chosen.z + (Math.random() - 0.5) * chosen.radius,
                  0.25
                );
                a.targetX = dryTarget.x;
                a.targetZ = dryTarget.z;
                a.stateTimer = travelDur;
              } else {
                a.activity = desired;
                const dryTarget = findNearestDryLand(
                  chosen.x + (Math.random() - 0.5) * chosen.radius * 0.7,
                  chosen.z + (Math.random() - 0.5) * chosen.radius * 0.7,
                  0.2
                );
                a.targetX = dryTarget.x;
                a.targetZ = dryTarget.z;
                a.stateTimer = dwellDur;

                const signType: TrackType =
                  desired === 'eat'
                    ? Math.random() > 0.45
                      ? 'feed'
                      : 'scat'
                    : desired === 'sleep' || desired === 'rest'
                      ? 'bed'
                      : 'scat';
                onSpawnTrack({
                  animalId: a.id,
                  speciesId: a.speciesId,
                  type: signType,
                  x: a.x,
                  z: a.z,
                  dirX: Math.sin(a.yaw),
                  dirZ: Math.cos(a.yaw),
                  activity: desired,
                });
              }
            } else {
              a.activity = desired;
              const dryTarget = findNearestDryLand(
                THREE.MathUtils.clamp(a.x + (Math.random() - 0.5) * 45, -PLAYABLE_LIMIT, PLAYABLE_LIMIT),
                THREE.MathUtils.clamp(a.z + (Math.random() - 0.5) * 45, -PLAYABLE_LIMIT, PLAYABLE_LIMIT),
                0.35
              );
              a.targetX = dryTarget.x;
              a.targetZ = dryTarget.z;
              a.stateTimer = dwellDur;
            }
          }
        }
      }

      // 4. Locomotion, Swimming & Shore Seeking
      const dx = a.targetX - a.x;
      const dz = a.targetZ - a.z;
      const distToTarget = Math.hypot(dx, dz);

      let moveSpeed = 0;
      if (a.stumbleTimer > 0) {
        a.stumbleTimer = Math.max(0, a.stumbleTimer - dt);
        moveSpeed = 0;
      } else if (a.isSwimming) {
        moveSpeed = Math.max(a.config.walkSpeed * 1.15, a.config.runSpeed * 0.45);
      } else if (inWater) {
        moveSpeed = a.config.walkSpeed * 1.1;
      } else if (a.activity === 'flee') {
        moveSpeed = a.config.runSpeed * (1 - a.limpFactor * 0.3);
      } else if (a.activity === 'stalk') {
        moveSpeed = distToTarget < 28 ? a.config.runSpeed * 1.05 : a.config.walkSpeed * 0.72;
      } else if (a.activity === 'travel') {
        moveSpeed = a.config.walkSpeed * (1 - a.limpFactor * 0.25);
      } else if (
        a.activity === 'eat' ||
        a.activity === 'drink' ||
        a.activity === 'sleep' ||
        a.activity === 'rest' ||
        a.activity === 'breed'
      ) {
        // Animals stop walking while actively feeding, drinking, sleeping, resting, or breeding in a zone
        moveSpeed = 0;
      }

      if (moveSpeed > 0.05 && distToTarget > 0.6) {
        // Proactive animal-to-animal steering avoidance so herds path smoothly around each other
        const myRad =
          a.speciesId === 'voidhare'
            ? 0.6
            : a.speciesId === 'gloomboar'
              ? 1.15
              : a.speciesId === 'rimeprowler'
                ? 1.2
                : a.speciesId === 'miredrake'
                  ? 1.45
                  : 1.65;
        let steerX = dx / distToTarget;
        let steerZ = dz / distToTarget;
        for (const other of this.animals) {
          if (other.id === a.id || other.activity === 'dead' || other.harvested) continue;
          const oRad =
            other.speciesId === 'voidhare'
              ? 0.6
              : other.speciesId === 'gloomboar'
                ? 1.15
                : other.speciesId === 'rimeprowler'
                  ? 1.2
                  : other.speciesId === 'miredrake'
                    ? 1.45
                    : 1.65;
          const avoidDist = myRad + oRad + 2.6;
          const ox = a.x - other.x;
          const oz = a.z - other.z;
          const od = Math.hypot(ox, oz);
          if (od > 0.01 && od < avoidDist) {
            const push = (1 - od / avoidDist) * 1.45;
            // Blend gentle lateral sidestep + radial separation so they detour rather than stall
            const nx = ox / od;
            const nz = oz / od;
            steerX += (nx - nz * 0.35) * push;
            steerZ += (nz + nx * 0.35) * push;
          }
        }
        const sLen = Math.hypot(steerX, steerZ) || 1;
        const dirX = steerX / sLen;
        const dirZ = steerZ / sLen;

        const desiredYaw = Math.atan2(dirX, dirZ);
        let diff = desiredYaw - a.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        a.yaw += diff * Math.min(1, dt * 4.5);

        const stepDist = moveSpeed * dt;
        const nextX = THREE.MathUtils.clamp(
          a.x + dirX * stepDist,
          -PLAYABLE_LIMIT,
          PLAYABLE_LIMIT
        );
        const nextZ = THREE.MathUtils.clamp(
          a.z + dirZ * stepDist,
          -PLAYABLE_LIMIT,
          PLAYABLE_LIMIT
        );
        const nextH = getTerrainHeight(nextX, nextZ);

        const isMammal = a.speciesId !== 'miredrake';
        const panickedByPlayer = a.activity === 'flee' && a.alertness >= 0.85;
        const lookDist = isMammal ? Math.max(stepDist, 2.8) : stepDist;
        const lookX = THREE.MathUtils.clamp(
          a.x + (dx / distToTarget) * lookDist,
          -PLAYABLE_LIMIT,
          PLAYABLE_LIMIT
        );
        const lookZ = THREE.MathUtils.clamp(
          a.z + (dz / distToTarget) * lookDist,
          -PLAYABLE_LIMIT,
          PLAYABLE_LIMIT
        );
        const lookH = getTerrainHeight(lookX, lookZ);
        const dryThreshold = isMammal ? WATER_LEVEL + 0.35 : WATER_LEVEL - 0.15;

        if (inWater) {
          // While in water, always allow moving toward shallower water or dry shore
          a.x = nextX;
          a.z = nextZ;
        } else if (panickedByPlayer) {
          // Scared for its life by the player: even mammals may flee across water!
          a.x = nextX;
          a.z = nextZ;
        } else if (nextH >= dryThreshold && (!isMammal || lookH >= WATER_LEVEL + 0.12)) {
          a.x = nextX;
          a.z = nextZ;
        } else if (!isMammal && a.activity === 'flee' && nextH >= WATER_LEVEL - 0.95) {
          // Reptilian Mire-Drake may splash through shallows while fleeing
          a.x = nextX;
          a.z = nextZ;
        } else {
          // Steer cleanly along dry shoreline (wider look-ahead for mammals)
          let steered = false;
          const steerMinH = isMammal ? WATER_LEVEL + 0.35 : WATER_LEVEL + 0.05;
          for (const offset of [0.55, -0.55, 1.05, -1.05, 1.65, -1.65, 2.25, -2.25]) {
            const testYaw = desiredYaw + offset;
            const tx = THREE.MathUtils.clamp(
              a.x + Math.sin(testYaw) * stepDist,
              -PLAYABLE_LIMIT,
              PLAYABLE_LIMIT
            );
            const tz = THREE.MathUtils.clamp(
              a.z + Math.cos(testYaw) * stepDist,
              -PLAYABLE_LIMIT,
              PLAYABLE_LIMIT
            );
            const tLookX = THREE.MathUtils.clamp(
              a.x + Math.sin(testYaw) * lookDist,
              -PLAYABLE_LIMIT,
              PLAYABLE_LIMIT
            );
            const tLookZ = THREE.MathUtils.clamp(
              a.z + Math.cos(testYaw) * lookDist,
              -PLAYABLE_LIMIT,
              PLAYABLE_LIMIT
            );
            if (
              getTerrainHeight(tx, tz) >= steerMinH &&
              (!isMammal || getTerrainHeight(tLookX, tLookZ) >= WATER_LEVEL + 0.15)
            ) {
              a.x = tx;
              a.z = tz;
              a.yaw = testYaw;
              a.targetX = a.x + Math.sin(testYaw) * 24;
              a.targetZ = a.z + Math.cos(testYaw) * 24;
              steered = true;
              break;
            }
          }
          if (!steered) {
            a.yaw += Math.PI * 0.75;
            const dry = findNearestDryLand(
              a.x + Math.sin(a.yaw) * 24,
              a.z + Math.cos(a.yaw) * 24,
              isMammal ? 0.65 : 0.4
            );
            a.targetX = dry.x;
            a.targetZ = dry.z;
          }
        }
      } else if (a.activity === 'alert') {
        const desiredYaw = Math.atan2(dx, dz);
        let diff = desiredYaw - a.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        a.yaw += diff * Math.min(1, dt * 6);
      }

      // Hard separation pass so animals never overlap or clip through each other
      const sepMyRad =
        a.speciesId === 'voidhare'
          ? 0.58
          : a.speciesId === 'gloomboar'
            ? 1.1
            : a.speciesId === 'rimeprowler'
              ? 1.15
              : a.speciesId === 'miredrake'
                ? 1.4
                : 1.6;
      for (const other of this.animals) {
        if (other.id === a.id || other.activity === 'dead' || other.harvested) continue;
        const sepOtherRad =
          other.speciesId === 'voidhare'
            ? 0.58
            : other.speciesId === 'gloomboar'
              ? 1.1
              : other.speciesId === 'rimeprowler'
                ? 1.15
                : other.speciesId === 'miredrake'
                  ? 1.4
                  : 1.6;
        const minSep = sepMyRad + sepOtherRad;
        const sx = a.x - other.x;
        const sz = a.z - other.z;
        const sd = Math.hypot(sx, sz);
        if (sd < minSep) {
          const pushAngle = sd > 0.001 ? Math.atan2(sz, sx) : Math.random() * Math.PI * 2;
          const overlap = minSep - sd;
          // If this animal is stationary (eating/sleeping/drinking), push only gently
          const share = moveSpeed > 0.1 ? 0.68 : 0.32;
          a.x = THREE.MathUtils.clamp(
            a.x + Math.cos(pushAngle) * overlap * share,
            -PLAYABLE_LIMIT,
            PLAYABLE_LIMIT
          );
          a.z = THREE.MathUtils.clamp(
            a.z + Math.sin(pushAngle) * overlap * share,
            -PLAYABLE_LIMIT,
            PLAYABLE_LIMIT
          );
        }
      }

      // Ground height, buoyant swimming height, or Veil-Wing flight/perch altitude
      const groundAfter = getTerrainHeight(a.x, a.z);
      const swimSurfaceY = WATER_LEVEL - 0.58 * a.config.scale;
      if (a.speciesId === 'veilwing') {
        const isDown = a.health <= 0;
        const curAlt = Math.max(0, (a.bodyGroup.userData.flightAlt as number | undefined) ?? 12);
        const targetAlt =
          isDown
            ? 0
            : a.activity === 'sleep' || a.activity === 'rest'
              ? 5.6 // Perched horizontally on giant mushroom stalk side branches
              : a.activity === 'eat' || a.activity === 'drink'
                ? 0.05 // Landed on ground/shoreline to feed or drink
                : a.activity === 'flee'
                  ? 16.5 // Rapid escape climb into canopy
                  : 12.5 + Math.sin(a.animPhase * 0.35 + a.x * 0.05) * 3.2; // Graceful patrol soar
        const rate = isDown ? 14 : a.activity === 'flee' ? 6.5 : 2.6;
        const nextAlt = isDown
          ? Math.max(0, curAlt - rate * dt)
          : THREE.MathUtils.lerp(curAlt, targetAlt, Math.min(1, dt * rate));
        a.bodyGroup.userData.flightAlt = nextAlt;
        a.y = Math.max(groundAfter, groundAfter + nextAlt);

        // Animate articulated left/right wings (flap in flight, fold neatly when landed/perched!)
        const wl = a.bodyGroup.userData.wingLeft as THREE.Group | undefined;
        const wr = a.bodyGroup.userData.wingRight as THREE.Group | undefined;
        if (wl && wr) {
          if (isDown) {
            wl.rotation.z = THREE.MathUtils.lerp(wl.rotation.z, 0.9, dt * 6);
            wr.rotation.z = THREE.MathUtils.lerp(wr.rotation.z, -0.9, dt * 6);
          } else if (nextAlt < 0.45 || a.activity === 'sleep' || a.activity === 'rest') {
            // Wings folded tightly against flanks while grounded or perched on a branch
            wl.rotation.z = THREE.MathUtils.lerp(wl.rotation.z, 1.18, dt * 5);
            wr.rotation.z = THREE.MathUtils.lerp(wr.rotation.z, -1.18, dt * 5);
          } else {
            const flapSpeed = a.activity === 'flee' ? 14.0 : 5.6;
            const flapAmp = a.activity === 'flee' ? 0.85 : 0.48;
            const flap = Math.sin(a.animPhase * flapSpeed * 0.28) * flapAmp;
            wl.rotation.z = flap;
            wr.rotation.z = -flap;
          }
        }
      } else if (groundAfter < WATER_LEVEL - 0.35) {
        a.y = Math.max(groundAfter, swimSurfaceY + Math.sin(a.animPhase * 0.7) * 0.04);
      } else {
        a.y = groundAfter;
      }

      a.root.position.set(a.x, a.y, a.z);
      a.root.rotation.y = a.yaw;

      if (a.isSwimming) {
        a.bodyGroup.rotation.x = THREE.MathUtils.lerp(a.bodyGroup.rotation.x, -0.08, dt * 4);
      } else {
        getTerrainNormal(a.x, a.z, nTemp);
        const pitchSlope = Math.asin(
          THREE.MathUtils.clamp(
            nTemp.x * Math.sin(a.yaw) + nTemp.z * Math.cos(a.yaw),
            -0.45,
            0.45
          )
        );
        a.bodyGroup.rotation.x = -pitchSlope * 0.85;
      }

      // 5. Procedural Stride, Limb Fall-Over Stumble, Swim, Sleep, Eat, Drink, Stalk Animations
      if (a.stumbleTimer > 0 && !a.isSwimming) {
        // Dramatic fall-over collapse on limb bone hit (drops sideways 0..1.05s, scrambles up 1.05..1.65s)
        const fallIntensity =
          a.stumbleTimer > 0.55
            ? Math.min(1, (1.65 - a.stumbleTimer) / 0.35)
            : a.stumbleTimer / 0.55;
        a.bodyGroup.rotation.z = THREE.MathUtils.lerp(
          a.bodyGroup.rotation.z,
          1.34 * fallIntensity,
          dt * 10
        );
        a.bodyGroup.position.y = THREE.MathUtils.lerp(
          a.bodyGroup.position.y,
          -0.46 * fallIntensity,
          dt * 10
        );
        a.headGroup.rotation.x = THREE.MathUtils.lerp(
          a.headGroup.rotation.x,
          0.42 * fallIntensity,
          dt * 8
        );
        a.legs.forEach((leg, idx) => {
          const kick = Math.sin((1.65 - a.stumbleTimer) * 14 + idx * 1.5) * 0.35 * fallIntensity;
          leg.rotation.x = THREE.MathUtils.lerp(leg.rotation.x, 0.75 * fallIntensity + kick, dt * 10);
        });
      } else if (a.activity === 'sleep' && !a.isSwimming) {
        // Lying down resting on belly with tucked legs, slow breathing, and dozing head
        a.animPhase += dt * 1.15;
        const breath = Math.sin(a.animPhase);
        a.bodyGroup.rotation.z = THREE.MathUtils.lerp(a.bodyGroup.rotation.z, 0.06, dt * 4);
        a.bodyGroup.rotation.x = THREE.MathUtils.lerp(a.bodyGroup.rotation.x, 0.03, dt * 4);
        a.bodyGroup.position.y = THREE.MathUtils.lerp(a.bodyGroup.position.y, -0.54, dt * 3.5);
        a.bodyGroup.scale.set(1 + breath * 0.018, 1 + breath * 0.032, 1);
        a.headGroup.rotation.x = THREE.MathUtils.lerp(
          a.headGroup.rotation.x,
          0.56 + Math.sin(a.animPhase * 0.6) * 0.04,
          dt * 3
        );
        a.headGroup.rotation.y = THREE.MathUtils.lerp(a.headGroup.rotation.y, 0.18, dt * 2.5);
        a.legs.forEach((leg, idx) => {
          const isFront = idx < 2;
          leg.rotation.x = THREE.MathUtils.lerp(leg.rotation.x, isFront ? -1.08 : 1.12, dt * 3.5);
        });
      } else {
        a.bodyGroup.scale.x = THREE.MathUtils.lerp(a.bodyGroup.scale.x, 1, dt * 5);
        a.bodyGroup.scale.y = THREE.MathUtils.lerp(a.bodyGroup.scale.y, 1, dt * 5);
        a.bodyGroup.rotation.z = THREE.MathUtils.lerp(
          a.bodyGroup.rotation.z,
          a.limpFactor > 0 && moveSpeed > 0.2 ? Math.sin(a.animPhase) * 0.14 * a.limpFactor : 0,
          dt * 8
        );
        const slopeDrop = a.isSwimming ? 0 : -Math.abs(a.bodyGroup.rotation.x) * 0.16;
        const drinkCrouch = a.activity === 'drink' && !a.isSwimming ? -0.14 : 0;
        const eatDip = a.activity === 'eat' && !a.isSwimming ? -0.07 : 0;
        const targetBodyY =
          (a.activity === 'stalk' && !a.isSwimming ? -0.22 : 0) +
          slopeDrop +
          drinkCrouch +
          eatDip;
        a.bodyGroup.position.y = THREE.MathUtils.lerp(
          a.bodyGroup.position.y,
          targetBodyY,
          dt * 6
        );

        if (moveSpeed > 0.2) {
          a.animPhase += dt * moveSpeed * (a.isSwimming ? 2.1 : 1.45);
          const isHopping = a.speciesId === 'voidhare' && !a.isSwimming;
          a.legs.forEach((leg, idx) => {
            if (isHopping) {
              // Front pair vs hind pair bound together in rabbit hops
              const isFront = idx < 2;
              leg.rotation.x = Math.sin(a.animPhase + (isFront ? 0.5 : Math.PI)) * 0.72;
            } else {
              const sign = idx % 2 === 0 ? 1 : -1;
              const pairOffset = Math.floor(idx / 2) * 0.8;
              const amp = a.isSwimming ? 0.72 : 0.55;
              leg.rotation.x = Math.sin(a.animPhase + pairOffset) * amp * sign;
            }
          });
          a.headGroup.rotation.x = THREE.MathUtils.lerp(
            a.headGroup.rotation.x,
            a.isSwimming ? -0.24 : a.activity === 'stalk' ? 0.18 : -0.05,
            dt * 8
          );
          a.headGroup.rotation.y = THREE.MathUtils.lerp(a.headGroup.rotation.y, 0, dt * 6);
        } else {
          a.animPhase += dt * 1.9;
          if (a.activity === 'drink') {
            // Dip low to lap water rhythmically, then briefly lift head to swallow
            const cycle = (a.animPhase * 0.42) % (Math.PI * 2);
            const isSwallowing = cycle > Math.PI * 1.55;
            const targetPitch = isSwallowing
              ? -0.08
              : 0.96 + Math.sin(a.animPhase * 4.8) * 0.07;
            a.bodyGroup.rotation.x = THREE.MathUtils.lerp(
              a.bodyGroup.rotation.x,
              isSwallowing ? 0.0 : 0.14,
              dt * 4
            );
            a.headGroup.rotation.x = THREE.MathUtils.lerp(
              a.headGroup.rotation.x,
              targetPitch,
              dt * 5.5
            );
            a.headGroup.rotation.y = THREE.MathUtils.lerp(a.headGroup.rotation.y, 0, dt * 4);
            // Brace front legs slightly forward while drinking
            a.legs.forEach((leg, idx) => {
              const isFront = idx < 2;
              leg.rotation.x = THREE.MathUtils.lerp(
                leg.rotation.x,
                isFront ? -0.22 : 0.08,
                dt * 4
              );
            });
          } else if (a.activity === 'eat') {
            // Grazing/foraging cycle: head dips with chewing nods & side-to-side sweep, brief pause to chew
            const cycle = (a.animPhase * 0.36) % (Math.PI * 2);
            const isChewingUp = cycle > Math.PI * 1.58;
            const targetPitch = isChewingUp
              ? 0.12 + Math.sin(a.animPhase * 5.5) * 0.05
              : 0.78 + Math.sin(a.animPhase * 3.8) * 0.14;
            const targetYaw = isChewingUp
              ? Math.sin(a.animPhase * 0.9) * 0.12
              : Math.sin(a.animPhase * 0.75) * 0.24;
            a.bodyGroup.rotation.x = THREE.MathUtils.lerp(
              a.bodyGroup.rotation.x,
              isChewingUp ? 0.0 : 0.07,
              dt * 4
            );
            a.headGroup.rotation.x = THREE.MathUtils.lerp(
              a.headGroup.rotation.x,
              targetPitch,
              dt * 5.5
            );
            a.headGroup.rotation.y = THREE.MathUtils.lerp(
              a.headGroup.rotation.y,
              targetYaw,
              dt * 4
            );
            for (const leg of a.legs) {
              leg.rotation.x = THREE.MathUtils.lerp(leg.rotation.x, 0, dt * 5);
            }
          } else {
            for (const leg of a.legs) {
              leg.rotation.x = THREE.MathUtils.lerp(leg.rotation.x, 0, dt * 6);
            }
            a.bodyGroup.rotation.x = THREE.MathUtils.lerp(a.bodyGroup.rotation.x, 0, dt * 4);
            if (a.activity === 'breed') {
              // Subtle courtship head nod when mingling with same-species pack
              a.headGroup.rotation.x = THREE.MathUtils.lerp(
                a.headGroup.rotation.x,
                0.18 + Math.sin(a.animPhase * 2.1) * 0.24,
                dt * 6
              );
              a.headGroup.rotation.y = THREE.MathUtils.lerp(
                a.headGroup.rotation.y,
                Math.sin(a.animPhase * 0.8) * 0.18,
                dt * 4
              );
            } else if (a.activity === 'alert') {
              a.headGroup.rotation.x = THREE.MathUtils.lerp(a.headGroup.rotation.x, -0.28, dt * 8);
              a.headGroup.rotation.y = THREE.MathUtils.lerp(a.headGroup.rotation.y, 0, dt * 6);
            } else {
              // Calm rest/idle look-around
              a.headGroup.rotation.x = THREE.MathUtils.lerp(
                a.headGroup.rotation.x,
                Math.sin(a.animPhase * 0.6) * 0.08,
                dt * 4
              );
              a.headGroup.rotation.y = THREE.MathUtils.lerp(
                a.headGroup.rotation.y,
                Math.sin(a.animPhase * 0.42) * 0.2,
                dt * 3
              );
            }
          }
        }
      }

      if (a.tailGroup) {
        a.tailGroup.rotation.y = Math.sin(a.animPhase * 0.9) * 0.25;
      }

      // 6. Footprint Track Spawning while moving on dry land
      if (moveSpeed > 0.8 && !a.isSwimming && groundAfter >= WATER_LEVEL - 0.1) {
        a.trackTimer -= dt * (moveSpeed / 3.5);
        if (a.trackTimer <= 0) {
          a.trackTimer = 2.6;
          onSpawnTrack({
            animalId: a.id,
            speciesId: a.speciesId,
            type: 'footprint',
            x: a.x,
            z: a.z,
            dirX: Math.sin(a.yaw),
            dirZ: Math.cos(a.yaw),
            activity: a.activity,
          });
        }
      }

      // 7. Wildlife Audio: footsteps (mostly while walking/running), eating, grunts, & mating calls
      if (onAnimalSound) {
        if (moveSpeed > 0.45 && !a.isSwimming) {
          a.stepAudioTimer -= dt * (moveSpeed / 2.8);
          if (a.stepAudioTimer <= 0) {
            a.stepAudioTimer = 0.48 + Math.random() * 0.22;
            onAnimalSound({
              speciesId: a.speciesId,
              isMale: a.isMale,
              kind: 'step',
              x: a.x,
              z: a.z,
            });
          }
        }

        a.vocalTimer -= dt;
        if (a.vocalTimer <= 0) {
          const wantsToCallForMate =
            !a.isBaby &&
            a.breedCooldown <= 0 &&
            !a.breedPartnerId &&
            (a.activity === 'breed' || a.plannedPhase === 'breed' || a.breedNeed <= 45) &&
            a.activity !== 'flee' &&
            a.activity !== 'alert' &&
            a.activity !== 'sleep';

          if (wantsToCallForMate) {
            // Two-way breeding call: males & ready females broadcast out to acoustic carry range (240-300m)
            const callRange = a.speciesId === 'sporewalker' ? 300 : 240;
            a.vocalTimer = a.isMale ? 10 + Math.random() * 8 : 14 + Math.random() * 8;
            onAnimalSound({
              speciesId: a.speciesId,
              isMale: a.isMale,
              kind: 'mating',
              x: a.x,
              z: a.z,
            });
            // Any ready opposite-sex adult within earshot hears the call, steers toward it, and answers back!
            for (const other of this.animals) {
              if (
                other.id === a.id ||
                other.speciesId !== a.speciesId ||
                other.isMale === a.isMale ||
                other.isBaby ||
                other.breedCooldown > 0 ||
                other.breedPartnerId ||
                other.activity === 'dead' ||
                other.activity === 'flee' ||
                other.activity === 'alert' ||
                other.activity === 'sleep' ||
                other.isSwimming ||
                other.harvested
              ) {
                continue;
              }
              if (other.breedNeed > 65 && other.plannedPhase !== 'breed') continue;
              const dm = Math.hypot(other.x - a.x, other.z - a.z);
              if (dm > 6 && dm <= callRange) {
                other.plannedPhase = 'breed';
                other.activity = 'travel';
                const dryCall = findNearestDryLand(
                  a.x + (Math.random() - 0.5) * 4,
                  a.z + (Math.random() - 0.5) * 4,
                  0.25
                );
                other.targetX = dryCall.x;
                other.targetZ = dryCall.z;
                other.stateTimer = Math.min(20, 6 + dm / Math.max(2, other.config.walkSpeed));
                // Queue a short answer call so both animals (and the hunter!) hear the pair locating each other
                other.vocalTimer = Math.min(other.vocalTimer, 1.4 + Math.random() * 1.6);
              }
            }
          } else if (a.activity === 'eat') {
            a.vocalTimer = 9.5 + Math.random() * 9.0;
            onAnimalSound({
              speciesId: a.speciesId,
              isMale: a.isMale,
              kind: 'eat',
              x: a.x,
              z: a.z,
            });
          } else if (a.activity === 'alert' || a.activity === 'flee') {
            a.vocalTimer = 8.5 + Math.random() * 6.5;
            onAnimalSound({
              speciesId: a.speciesId,
              isMale: a.isMale,
              kind: 'alert',
              x: a.x,
              z: a.z,
            });
          } else if (a.activity !== 'sleep') {
            a.vocalTimer = 14 + Math.random() * 14;
            onAnimalSound({
              speciesId: a.speciesId,
              isMale: a.isMale,
              kind: a.speciesId === 'gloomboar' ? 'grunt' : 'call',
              x: a.x,
              z: a.z,
            });
          } else {
            a.vocalTimer = 24 + Math.random() * 18;
          }
        }
      }
    }
  }
}
