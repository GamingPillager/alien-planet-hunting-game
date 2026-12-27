import * as THREE from 'three';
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
import {
  AnimalActivity,
  NeedZone,
  PerkId,
  SpeciesConfig,
  SpeciesId,
  TrackType,
  VitalOrgan,
  WeatherType,
} from './types';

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
  lastHitOrgan: VitalOrgan;
  lastHitWeapon: string;
  lastHitAmmo: string;
  lastHitDistance: number;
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
}

function makeOrganicMat(
  color: number,
  emissive = 0x000000,
  emissiveIntensity = 0,
  roughness = 0.64
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    emissive,
    emissiveIntensity,
    roughness,
    metalness: 0.06,
    flatShading: false,
  });
}

function makeHitboxMat(organ: VitalOrgan): THREE.MeshBasicMaterial {
  const color =
    organ === 'heart'
      ? 0xff294d
      : organ === 'brain'
        ? 0xffd24c
        : organ === 'lungs'
          ? 0xff6e7a
          : organ === 'spine'
            ? 0x70f5ff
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
  const lathePts = profile.map(
    ([zNorm, r]) => new THREE.Vector2(Math.max(0.01, r), zNorm * (length * 0.5))
  );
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
function buildAnimalMesh(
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

  const primaryMat = makeOrganicMat(cfg.primaryColor, 0x000000, 0, 0.62);
  const secondaryMat = makeOrganicMat(cfg.secondaryColor, 0x000000, 0, 0.68);
  const underbellyMat = makeOrganicMat(
    new THREE.Color(cfg.primaryColor).lerp(new THREE.Color(0xcde8f5), 0.25).getHex(),
    0x000000,
    0,
    0.7
  );
  const glowMat = makeOrganicMat(cfg.glowColor, cfg.glowColor, 0.9, 0.32);
  const eyeMat = new THREE.MeshBasicMaterial({ color: cfg.glowColor });
  const pupilMat = new THREE.MeshBasicMaterial({ color: 0x070a12 });

  const vitalMeshes: { mesh: THREE.Mesh; organ: VitalOrgan }[] = [];
  const addHitbox = (
    parent: THREE.Object3D,
    geo: THREE.BufferGeometry,
    organ: VitalOrgan,
    pos: [number, number, number]
  ) => {
    const m = new THREE.Mesh(geo, makeHitboxMat(organ));
    m.position.set(pos[0], pos[1], pos[2]);
    m.userData = { animalId: id, vitalOrgan: organ };
    parent.add(m);
    vitalMeshes.push({ mesh: m, organ });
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
    // miredrake: sleek muscular drake torso
    torsoProfile = [
      [-1.0, 0.12],
      [-0.75, 0.32],
      [-0.25, 0.44],
      [0.25, 0.48],
      [0.72, 0.44],
      [0.94, 0.32],
      [1.0, 0.14],
    ];
    torsoLen = 1.85;
    torsoW = 0.96;
    torsoH = 0.76;
    torsoY = 0.74;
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

  // Species-specific dorsal crests / flank bioluminescence
  if (speciesId === 'gloomboar') {
    // Sculpted overlapping curved dorsal carapace plates
    for (let i = 0; i < 5; i++) {
      const plateGeo = new THREE.SphereGeometry(0.24 - i * 0.015, 10, 8);
      plateGeo.scale(1.15, 0.45, 1.35);
      const plate = new THREE.Mesh(plateGeo, secondaryMat);
      plate.position.set(0, torsoY + 0.46 - i * 0.03, 0.48 - i * 0.28);
      plate.rotation.x = -0.25;
      plate.castShadow = true;
      bodyGroup.add(plate);

      const seam = new THREE.Mesh(
        new THREE.TorusGeometry(0.14 - i * 0.01, 0.022, 6, 12, Math.PI),
        glowMat
      );
      seam.position.set(0, torsoY + 0.47 - i * 0.03, 0.48 - i * 0.28);
      seam.rotation.y = Math.PI / 2;
      bodyGroup.add(seam);
    }
  } else if (speciesId === 'miredrake') {
    // Swept dorsal spine fins along drake back
    for (let i = 0; i < 7; i++) {
      const finH = 0.34 - Math.abs(i - 2.5) * 0.04;
      const finGeo = new THREE.ConeGeometry(0.08, finH, 8);
      finGeo.scale(0.5, 1, 1.8);
      const fin = new THREE.Mesh(finGeo, i % 2 === 0 ? glowMat : secondaryMat);
      fin.position.set(0, torsoY + 0.34, 0.62 - i * 0.24);
      fin.rotation.x = -0.45;
      bodyGroup.add(fin);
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

  const headTip = neckCurvePts[neckCurvePts.length - 1];
  const skullY = headTip.y + 0.04;
  const skullZ = headTip.z + 0.08;

  // Rounded cranium + sculpted brow + tapered muzzle + lower jaw
  const skullGeo = new THREE.SphereGeometry(
    speciesId === 'gloomboar' ? 0.3 : 0.24,
    14,
    12
  );
  skullGeo.scale(0.88, 0.84, 1.22);
  const skull = new THREE.Mesh(skullGeo, primaryMat);
  skull.position.set(0, skullY, skullZ);
  skull.castShadow = true;
  headGroup.add(skull);

  const muzzleLen =
    speciesId === 'miredrake'
      ? 0.56
      : speciesId === 'sporewalker'
        ? 0.46
        : speciesId === 'voidhare'
          ? 0.21
          : speciesId === 'rimeprowler'
            ? 0.26
            : 0.38;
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
  const nose = new THREE.Mesh(noseGeo, speciesId === 'gloomboar' ? underbellyMat : secondaryMat);
  nose.position.set(0, skullY - 0.06, skullZ + 0.2 + muzzleLen * 0.84);
  headGroup.add(nose);

  // Lower jaw contour
  const jawGeo = new THREE.CapsuleGeometry(0.065, muzzleLen * 0.55, 6, 10);
  jawGeo.rotateX(Math.PI / 2);
  const jaw = new THREE.Mesh(jawGeo, underbellyMat);
  jaw.position.set(0, skullY - 0.12, skullZ + 0.16 + muzzleLen * 0.32);
  headGroup.add(jaw);

  // Drake throat sac
  if (speciesId === 'miredrake') {
    const sacGeo = new THREE.SphereGeometry(0.18, 12, 10);
    sacGeo.scale(0.85, 0.72, 1.35);
    const sac = new THREE.Mesh(sacGeo, glowMat);
    sac.position.set(0, skullY - 0.18, skullZ + 0.08);
    headGroup.add(sac);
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

  // Glowing alien eyes with dark pupils
  const eyeScale = speciesId === 'voidhare' ? 1.48 : 1.0;
  const eyeGeo = new THREE.SphereGeometry(0.044 * eyeScale, 10, 8);
  const pupilGeo = new THREE.SphereGeometry(0.022 * eyeScale, 8, 6);
  for (const side of [-1, 1]) {
    const e1 = new THREE.Mesh(eyeGeo, eyeMat);
    e1.position.set(side * 0.18, skullY + 0.05, skullZ + 0.15);
    headGroup.add(e1);

    const p1 = new THREE.Mesh(pupilGeo, pupilMat);
    if (speciesId === 'voidhare') p1.scale.set(0.55, 1.35, 0.85);
    p1.position.set(side * (0.18 + 0.025 * eyeScale), skullY + 0.05, skullZ + 0.15 + 0.025 * eyeScale);
    headGroup.add(p1);

    if (speciesId === 'rimeprowler') {
      const e2 = new THREE.Mesh(eyeGeo, eyeMat);
      e2.scale.setScalar(0.68);
      e2.position.set(side * 0.2, skullY - 0.01, skullZ + 0.07);
      headGroup.add(e2);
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
    for (const side of [-1, 1]) {
      const tuskPts = [
        new THREE.Vector3(side * 0.12, skullY - 0.1, skullZ + 0.28),
        new THREE.Vector3(side * 0.22 * trophySize, skullY - 0.04, skullZ + 0.44),
        new THREE.Vector3(side * 0.25 * trophySize, skullY + 0.18 * trophySize, skullZ + 0.46),
      ];
      const tusk = new THREE.Mesh(
        buildTaperedCurveGeo(tuskPts, 0.048, 0.01, 12, 8),
        glowMat
      );
      headGroup.add(tusk);
    }
  } else if (speciesId === 'miredrake') {
    for (const side of [-1, 0, 1]) {
      const hornPts = [
        new THREE.Vector3(side * 0.1, skullY + 0.14, skullZ - 0.02),
        new THREE.Vector3(side * 0.18, skullY + 0.26, skullZ - 0.24),
        new THREE.Vector3(side * 0.22, skullY + 0.34, skullZ - 0.44),
      ];
      const horn = new THREE.Mesh(
        buildTaperedCurveGeo(hornPts, 0.055, 0.012, 10, 8),
        side === 0 ? glowMat : secondaryMat
      );
      headGroup.add(horn);
    }
  }

  // Multi-Jointed Articulated Limbs (Shoulders/Haunches, Upper Limb, Knee, Lower Limb, Hoof/Paw)
  const legs: THREE.Group[] = [];
  const legPairs =
    speciesId === 'voidhare'
      ? [
          [0.22, 0.4],
          [0.28, -0.34],
        ]
      : speciesId === 'miredrake'
        ? [
            [0.36, 0.54],
            [0.36, -0.48],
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
          ? 0.58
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
        speciesId === 'rimeprowler' ? secondaryMat : glowMat
      );
      foot.position.set(0, -legLen * 0.94, 0.03);
      legPivot.add(foot);

      bodyGroup.add(legPivot);
      legs.push(legPivot);
    }
  }

  // Sculpted Curved Tail (or Fluffy Rabbit Cotton Tail)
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
  } else {
    const longTail = speciesId === 'rimeprowler' || speciesId === 'miredrake';
    const tailPts = longTail
      ? [
          new THREE.Vector3(0, 0, 0),
          new THREE.Vector3(0, -0.18, -0.4),
          new THREE.Vector3(0, -0.1, -0.82),
          new THREE.Vector3(0, 0.14, -1.12),
        ]
      : [
          new THREE.Vector3(0, 0, 0),
          new THREE.Vector3(0, -0.08, -0.2),
          new THREE.Vector3(0, -0.18, -0.35),
        ];
    const tailGeo = buildTaperedCurveGeo(
      tailPts,
      longTail ? 0.095 : 0.065,
      0.022,
      12,
      8
    );
    const tailMesh = new THREE.Mesh(tailGeo, secondaryMat);
    tailMesh.castShadow = true;
    tailGroup.add(tailMesh);

    const tipPos = tailPts[tailPts.length - 1];
    const tailTip = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), glowMat);
    tailTip.position.copy(tipPos);
    tailGroup.add(tailTip);
    bodyGroup.add(tailGroup);
  }

  // Anatomical Vital Hitboxes (Heart, Lungs, Brain, Spine, Flesh)
  addHitbox(
    headGroup,
    new THREE.SphereGeometry(0.26, 8, 6),
    'brain',
    [0, skullY, skullZ + 0.05]
  );
  addHitbox(
    bodyGroup,
    new THREE.SphereGeometry(0.24, 8, 6),
    'heart',
    [0, torsoY - 0.1, 0.42]
  );
  addHitbox(
    bodyGroup,
    new THREE.SphereGeometry(0.42, 8, 6),
    'lungs',
    [0, torsoY + 0.05, 0.32]
  );
  addHitbox(
    bodyGroup,
    new THREE.CylinderGeometry(0.14, 0.14, torsoLen * 0.72, 6),
    'spine',
    [0, torsoY + torsoH * 0.32, 0.04]
  );
  vitalMeshes[vitalMeshes.length - 1].mesh.rotation.x = Math.PI / 2;

  addHitbox(
    bodyGroup,
    new THREE.SphereGeometry(0.68, 8, 6),
    'flesh',
    [0, torsoY, -0.18]
  );

  root.scale.setScalar(cfg.scale);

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
  if (lenSq < 9) return false;
  const len = Math.sqrt(lenSq);
  const ux = dx / len;
  const uz = dz / len;

  for (const b of bushes) {
    const bx = b.x - ax;
    const bz = b.z - az;
    const proj = bx * ux + bz * uz;
    if (proj <= 1.2 || proj >= len - 0.5) continue;
    const perpSq = bx * bx + bz * bz - proj * proj;
    if (perpSq < b.radius * b.radius) {
      return true;
    }
  }
  return false;
}

export function getScheduledActivity(
  cfg: SpeciesConfig,
  hour: number
): 'sleep' | 'drink' | 'eat' | 'rest' {
  const h = ((hour % 24) + 24) % 24;
  for (const slot of cfg.schedule) {
    if (h >= slot.startHour && h < slot.endHour) {
      return slot.activity;
    }
  }
  return 'rest';
}

const RESPAWN_MIN_PLAYER_DIST = 220;

export interface SpawnAnimalOptions {
  avoidPos?: { x: number; z: number };
  minDistance?: number;
  randomizeAnywhere?: boolean;
}

export class FaunaManager {
  public animals: AnimalEntity[] = [];
  private scene: THREE.Scene;
  private needZones: NeedZone[];
  private idCounter = 1;

  constructor(scene: THREE.Scene, needZones: NeedZone[]) {
    this.scene = scene;
    this.needZones = needZones;
    this.spawnInitialPopulations();
  }

  private spawnInitialPopulations(): void {
    const plan: { species: SpeciesId; count: number }[] = [
      { species: 'voidhare', count: 8 },
      { species: 'gloomboar', count: 6 },
      { species: 'sporewalker', count: 5 },
      { species: 'rimeprowler', count: 3 },
      { species: 'miredrake', count: 4 },
    ];

    for (const item of plan) {
      for (let i = 0; i < item.count; i++) {
        this.spawnAnimal(item.species, i, {
          avoidPos: OUTPOST_POS,
          minDistance: 65,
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

    const dry = this.pickSpawnCoordinates(speciesId, seedIndex, options);
    const sx = dry.x;
    const sz = dry.z;
    const sy = getTerrainHeight(sx, sz);

    const meshPack = buildAnimalMesh(id, speciesId, isMale);
    meshPack.root.position.set(sx, sy, sz);
    this.scene.add(meshPack.root);

    const trophyMult = (isMale ? 1.15 : 0.78) * (0.85 + Math.random() * 0.45);
    const entity: AnimalEntity = {
      id,
      speciesId,
      config: cfg,
      isMale,
      trophyScore: Math.round(100 * trophyMult),
      weightKg: Math.round(cfg.trophyBaseWeight * trophyMult),
      ...meshPack,
      x: sx,
      y: sy,
      z: sz,
      yaw: Math.random() * Math.PI * 2,
      health: cfg.baseHealth,
      maxHealth: cfg.baseHealth,
      bleedRate: 0,
      lastHitOrgan: 'flesh',
      lastHitWeapon: 'None',
      lastHitAmmo: 'None',
      lastHitDistance: 0,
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
    distance: number
  ): { diedNow: boolean; organ: VitalOrgan } {
    const a = this.getById(animalId);
    if (!a || a.activity === 'dead') {
      return { diedNow: false, organ };
    }

    let dmgMult = 1.0;
    let bleedMult = 1.0;
    if (organ === 'brain') {
      dmgMult = 3.2;
      bleedMult = 2.5;
    } else if (organ === 'heart') {
      dmgMult = 2.4 * Math.min(1.35, penetration);
      bleedMult = 3.6;
    } else if (organ === 'lungs') {
      dmgMult = 1.65 * Math.min(1.25, penetration);
      bleedMult = 2.45;
    } else if (organ === 'spine') {
      dmgMult = 2.1 * Math.min(1.3, penetration);
      bleedMult = 1.6;
    } else {
      dmgMult = 0.65;
      bleedMult = 0.45;
    }

    const totalDmg = baseDamage * dmgMult;
    a.health = Math.max(0, a.health - totalDmg);
    a.bleedRate = Math.max(a.bleedRate, baseBleed * bleedMult);
    a.lastHitOrgan = organ;
    a.lastHitWeapon = weaponName;
    a.lastHitAmmo = ammoName;
    a.lastHitDistance = Math.round(distance);
    a.alertness = 1;

    if (a.health <= 0) {
      this.killAnimal(a, false);
      return { diedNow: true, organ };
    } else {
      a.activity = 'flee';
      a.stateTimer = 10 + Math.random() * 6;
      return { diedNow: false, organ };
    }
  }

  private killAnimal(a: AnimalEntity, byPredator: boolean): void {
    a.activity = 'dead';
    a.health = 0;
    a.bleedRate = 0;
    a.killedByPredator = byPredator;
    a.bodyGroup.rotation.z = Math.PI / 2;
    a.bodyGroup.position.y = 0.35;
    a.headGroup.rotation.x = 0.2;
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
    dt: number,
    timeOfDayHours: number,
    weather: WeatherType,
    windAngle: number,
    playerPos: THREE.Vector3,
    playerVisibility: number,
    playerNoise: number,
    playerInBush: boolean,
    playerInTreeStand: boolean,
    bushes: { x: number; z: number; radius: number }[],
    perks: Record<PerkId, number>,
    showVitalHighlight: boolean,
    onSpawnTrack: (req: TrackSpawnRequest) => void,
    onPredatorKillBanner: (msg: string) => void
  ): void {
    const windDirX = Math.cos(windAngle);
    const windDirZ = Math.sin(windAngle);

    const rainSightMod = weather === 'rain' ? 0.72 : weather === 'mist' ? 0.82 : 1.0;
    const rainSoundMod = weather === 'rain' ? 0.62 : 1.0;
    const rainSmellMod = weather === 'rain' ? 0.78 : 1.0;
    const scentPerkMod = Math.max(0.25, 1 - (perks.scent_suppressor || 0) * 0.25);

    const nTemp = new THREE.Vector3();

    for (const a of this.animals) {
      if (a.harvested) continue;

      const distToPlayer = Math.hypot(a.x - playerPos.x, a.z - playerPos.z);
      a.root.visible = distToPlayer <= ANIMAL_VISIBLE_DISTANCE;

      for (const v of a.vitalMeshes) {
        const mat = v.mesh.material as THREE.MeshBasicMaterial;
        if (
          showVitalHighlight &&
          a.activity !== 'dead' &&
          (v.organ === 'heart' || v.organ === 'lungs' || v.organ === 'brain')
        ) {
          mat.opacity = 0.34;
        } else {
          mat.opacity = 0.0;
        }
      }

      if (a.activity === 'dead') continue;

      // Bleed damage over time
      if (a.bleedRate > 0) {
        a.health -= a.bleedRate * dt;
        a.bloodTimer -= dt;
        if (a.bloodTimer <= 0) {
          a.bloodTimer = a.bleedRate > 12 ? 0.8 : 1.6;
          if (getTerrainHeight(a.x, a.z) >= WATER_LEVEL - 0.1) {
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
            });
          }
        }
        if (a.health <= 0) {
          this.killAnimal(a, false);
          continue;
        }
      }

      // 1. Sensory Checks vs Player (Sight with Bush Occlusion, Sound, Smell)
      if (distToPlayer < 210) {
        const toPlayerX = (playerPos.x - a.x) / Math.max(0.1, distToPlayer);
        const toPlayerZ = (playerPos.z - a.z) / Math.max(0.1, distToPlayer);
        const fwdX = Math.sin(a.yaw);
        const fwdZ = Math.cos(a.yaw);
        const facingDot = fwdX * toPlayerX + fwdZ * toPlayerZ;

        // Strong bush concealment & line-of-sight foliage check
        const bushCoverSightMul = playerInBush
          ? 0.36
          : isSightOccludedByBush(a.x, a.z, playerPos.x, playerPos.z, bushes)
            ? 0.52
            : 1.0;
        const treeStandSightMul = playerInTreeStand ? 0.72 : 1.0;

        const sightCone =
          a.activity === 'sleep' ? 0.25 : facingDot > 0.1 ? 1.0 : 0.32;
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

      // 3. Scheduled Life Cycle (Sleep / Drink / Eat / Rest)
      const currentGroundH = getTerrainHeight(a.x, a.z);
      const inWater = currentGroundH < WATER_LEVEL - 0.15;
      a.isSwimming = currentGroundH < WATER_LEVEL - 0.35;

      // Water exit goal: animals must never stay permanently in water!
      if (inWater) {
        a.waterPanicTimer += dt;
        const shore = findNearestDryLand(a.x, a.z, 0.65);
        a.targetX = shore.x;
        a.targetZ = shore.z;
        if (a.activity === 'sleep' || a.activity === 'rest' || a.activity === 'eat') {
          a.activity = 'travel';
        }
      } else {
        a.waterPanicTimer = 0;
        a.stateTimer -= dt;
        if (a.stateTimer <= 0) {
          const desired = getScheduledActivity(a.config, timeOfDayHours);
          const zoneType =
            desired === 'eat'
              ? 'feed'
              : desired === 'drink'
                ? 'drink'
                : desired === 'sleep'
                  ? 'sleep'
                  : null;

          if (zoneType) {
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
              if (dZone > chosen.radius * 0.9) {
                a.activity = 'travel';
                const dryTarget = findNearestDryLand(
                  chosen.x + (Math.random() - 0.5) * chosen.radius,
                  chosen.z + (Math.random() - 0.5) * chosen.radius,
                  0.25
                );
                a.targetX = dryTarget.x;
                a.targetZ = dryTarget.z;
                a.stateTimer = 14 + Math.random() * 8;
              } else {
                a.activity = desired;
                const dryTarget = findNearestDryLand(
                  chosen.x + (Math.random() - 0.5) * chosen.radius * 0.7,
                  chosen.z + (Math.random() - 0.5) * chosen.radius * 0.7,
                  0.2
                );
                a.targetX = dryTarget.x;
                a.targetZ = dryTarget.z;
                a.stateTimer = 14 + Math.random() * 12;

                const signType: TrackType =
                  desired === 'eat'
                    ? Math.random() > 0.45
                      ? 'feed'
                      : 'scat'
                    : desired === 'sleep'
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
            }
          } else {
            a.activity = 'rest';
            const dryTarget = findNearestDryLand(
              THREE.MathUtils.clamp(a.x + (Math.random() - 0.5) * 45, -PLAYABLE_LIMIT, PLAYABLE_LIMIT),
              THREE.MathUtils.clamp(a.z + (Math.random() - 0.5) * 45, -PLAYABLE_LIMIT, PLAYABLE_LIMIT),
              0.35
            );
            a.targetX = dryTarget.x;
            a.targetZ = dryTarget.z;
            a.stateTimer = 10 + Math.random() * 8;
          }
        }
      }

      // 4. Locomotion, Swimming & Shore Seeking
      const dx = a.targetX - a.x;
      const dz = a.targetZ - a.z;
      const distToTarget = Math.hypot(dx, dz);

      let moveSpeed = 0;
      if (a.isSwimming) {
        moveSpeed = Math.max(a.config.walkSpeed * 1.15, a.config.runSpeed * 0.45);
      } else if (inWater) {
        moveSpeed = a.config.walkSpeed * 1.1;
      } else if (a.activity === 'flee') {
        moveSpeed = a.config.runSpeed;
      } else if (a.activity === 'stalk') {
        moveSpeed = distToTarget < 28 ? a.config.runSpeed * 1.05 : a.config.walkSpeed * 0.72;
      } else if (a.activity === 'travel') {
        moveSpeed = a.config.walkSpeed;
      } else if (
        (a.activity === 'eat' || a.activity === 'drink' || a.activity === 'rest') &&
        distToTarget > 2.2
      ) {
        moveSpeed = a.config.walkSpeed * 0.58;
      }

      if (moveSpeed > 0.05 && distToTarget > 0.6) {
        const desiredYaw = Math.atan2(dx, dz);
        let diff = desiredYaw - a.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        a.yaw += diff * Math.min(1, dt * 4.5);

        const stepDist = moveSpeed * dt;
        const nextX = THREE.MathUtils.clamp(
          a.x + (dx / distToTarget) * stepDist,
          -PLAYABLE_LIMIT,
          PLAYABLE_LIMIT
        );
        const nextZ = THREE.MathUtils.clamp(
          a.z + (dz / distToTarget) * stepDist,
          -PLAYABLE_LIMIT,
          PLAYABLE_LIMIT
        );
        const nextH = getTerrainHeight(nextX, nextZ);

        if (inWater) {
          // While in water, always allow moving toward shallower water or dry shore
          a.x = nextX;
          a.z = nextZ;
        } else if (nextH >= WATER_LEVEL - 0.15) {
          a.x = nextX;
          a.z = nextZ;
        } else if (a.activity === 'flee' && nextH >= WATER_LEVEL - 0.95) {
          // Fleeing animals may briefly splash through shallows, but not deep basins
          a.x = nextX;
          a.z = nextZ;
        } else {
          // Steer along dry shoreline instead of walking into deep water
          let steered = false;
          for (const offset of [0.65, -0.65, 1.25, -1.25, 2.0, -2.0]) {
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
            if (getTerrainHeight(tx, tz) >= WATER_LEVEL + 0.05) {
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
              0.4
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

      // Ground height or buoyant surface swimming height
      const groundAfter = getTerrainHeight(a.x, a.z);
      const swimSurfaceY = WATER_LEVEL - 0.58 * a.config.scale;
      if (groundAfter < WATER_LEVEL - 0.35) {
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
        a.bodyGroup.rotation.x = -pitchSlope * 0.55;
      }

      // 5. Procedural Stride, Swim, Sleep, Eat, Drink, Stalk Animations
      if (a.activity === 'sleep' && !a.isSwimming) {
        a.bodyGroup.position.y = THREE.MathUtils.lerp(a.bodyGroup.position.y, -0.52, dt * 4);
        a.headGroup.rotation.x = THREE.MathUtils.lerp(a.headGroup.rotation.x, 0.55, dt * 3);
        for (const leg of a.legs) {
          leg.rotation.x = THREE.MathUtils.lerp(leg.rotation.x, 1.1, dt * 4);
        }
      } else {
        const targetBodyY = a.activity === 'stalk' && !a.isSwimming ? -0.22 : 0;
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
          if (!a.isSwimming) {
            a.bodyGroup.position.y +=
              Math.abs(Math.sin(a.animPhase)) * (isHopping ? 0.28 : 0.06);
          }
          a.headGroup.rotation.x = a.isSwimming
            ? -0.24
            : a.activity === 'stalk'
              ? 0.18
              : -0.05;
        } else {
          for (const leg of a.legs) {
            leg.rotation.x = THREE.MathUtils.lerp(leg.rotation.x, 0, dt * 6);
          }
          a.animPhase += dt * 1.8;
          if (a.activity === 'eat' || a.activity === 'drink') {
            a.headGroup.rotation.x = 0.72 + Math.sin(a.animPhase * 1.4) * 0.18;
          } else if (a.activity === 'alert') {
            a.headGroup.rotation.x = -0.28;
          } else {
            a.headGroup.rotation.x = Math.sin(a.animPhase * 0.6) * 0.08;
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
    }
  }
}
