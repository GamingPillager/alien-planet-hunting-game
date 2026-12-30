import * as THREE from 'three';
import { AMMO_DEFS, SPECIES_CONFIGS, WEAPON_DEFS } from './config';
import { getTerrainHeight } from './terrain';
import {
  AmmoTypeId,
  AttachmentId,
  SpeciesId,
  VitalOrgan,
  WeaponAttachmentsState,
  WeaponId,
} from './types';

export interface ActiveProjectile {
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  initialSpeed: number;
  gravityScale: number;
  windDriftScale: number;
  dragRate?: number;
  isTracker?: boolean;
  beaconMesh?: THREE.Mesh;
  damage: number;
  bleed: number;
  penetration: number; // initial effective penetration power
  remainingPen: number; // remaining penetration budget after passing through targets
  caliberClass: number;
  isArrow: boolean;
  ammoId: AmmoTypeId;
  retrievable?: boolean;
  weaponName: string;
  ammoName: string;
  origin: THREE.Vector3;
  age: number;
  hitAnimalIds: Set<string>;
  hitBushIndices: Set<number>;
}

export type ImpactSurface = 'ground' | 'rock' | 'flora';

export interface WorldImpactObstacle {
  x: number;
  z: number;
  radius: number;
  kind?: 'rock' | 'flora';
  height?: number;
}

export interface WorldBushCluster {
  x: number;
  y: number;
  z: number;
  radius: number;
}

export interface ProjectileHitResult {
  animalId: string;
  organ: VitalOrgan;
  organsHit: VitalOrgan[];
  damage: number;
  bleed: number;
  penetration: number;
  remainingPen: number;
  caliberClass: number;
  overPenetrated: boolean;
  stoppedShallow: boolean;
  deflectedByArmor: boolean;
  weaponName: string;
  ammoName: string;
  distance: number;
  entryPoint: THREE.Vector3;
  incomingDir: THREE.Vector3;
}

const ORGAN_PEN_COST: Record<VitalOrgan, number> = {
  flesh: 0.08,
  stomach: 0.16,
  intestines: 0.16,
  single_lung: 0.22,
  double_lung: 0.28,
  heart: 0.3,
  neck: 0.26,
  limb_bone: 0.44,
  spine: 0.58,
  skull: 0.64,
  brain: 0.18,
};

const ORGAN_PRIORITY: Record<VitalOrgan, number> = {
  brain: 10,
  heart: 9,
  skull: 8,
  spine: 7,
  double_lung: 7,
  neck: 6,
  single_lung: 5,
  limb_bone: 4,
  stomach: 3,
  intestines: 2,
  flesh: 1,
};

/**
 * Creates DRG-styled faceted first-person weapon viewmodels attached to camera.
 */
export function buildWeaponViewModels(): Record<WeaponId, THREE.Group> {
  const metalDark = new THREE.MeshStandardMaterial({
    color: 0x1c212b,
    metalness: 0.58,
    roughness: 0.42,
    flatShading: true,
  });
  const alloyLight = new THREE.MeshStandardMaterial({
    color: 0x5c6d85,
    metalness: 0.55,
    roughness: 0.4,
    flatShading: true,
  });
  const barrelSteel = new THREE.MeshStandardMaterial({
    color: 0x252b36,
    metalness: 0.72,
    roughness: 0.34,
  });
  const chromeBolt = new THREE.MeshStandardMaterial({
    color: 0xc2cddb,
    metalness: 0.9,
    roughness: 0.18,
  });
  const rubberMat = new THREE.MeshStandardMaterial({
    color: 0x11141a,
    roughness: 0.88,
    metalness: 0.1,
  });
  const woodStock = new THREE.MeshStandardMaterial({
    color: 0x3e2c22,
    roughness: 0.76,
    metalness: 0.06,
  });
  const nexusCyan = new THREE.MeshBasicMaterial({ color: 0x4ecbff });
  const glowCyan = new THREE.MeshBasicMaterial({ color: 0x52f2ff });
  const glowAmber = new THREE.MeshBasicMaterial({ color: 0xffb84d });

  // Helper to extrude a 2D (z, y) side-profile centered on X = 0 (forward = -Z)
  const extrudeSideProfile = (
    pts: [number, number][],
    width: number,
    bevel = 0.004
  ): THREE.BufferGeometry => {
    const shape = new THREE.Shape();
    shape.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) {
      shape.lineTo(pts[i][0], pts[i][1]);
    }
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: width,
      bevelEnabled: bevel > 0,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: 2,
    });
    // Shape X -> world -Z, Shape Y -> world +Y, Extrude Z -> world X centered
    geo.translate(0, 0, -width / 2);
    geo.rotateY(Math.PI / 2);
    return geo;
  };

  // 1. Viper-7 Bolt Rifle (Nexus X-7 Field Series silhouette)
  const viper7 = new THREE.Group();

  // Main chassis + swept buttstock + pistol grip + angled forend
  // Coordinates in Shape (x_shape = -world_z, y_shape = world_y)
  const chassisPts: [number, number][] = [
    [-0.34, -0.095], // bottom of buttpad
    [-0.35, 0.025], // top of buttpad
    [-0.14, 0.028], // raised cheek rest front
    [-0.08, 0.005], // stock wrist top
    [-0.02, 0.018], // receiver rear
    [0.18, 0.022], // receiver front
    [0.44, 0.002], // angled forend top tip
    [0.41, -0.036], // forend underside tip
    [0.16, -0.044], // ahead of magwell
    [0.05, -0.044], // behind magwell
    [0.01, -0.068], // grip front top
    [-0.015, -0.135], // pistol grip front toe
    [-0.068, -0.14], // pistol grip rear heel
    [-0.085, -0.065], // grip neck rear
    [-0.15, -0.048], // stock lower arch
    [-0.25, -0.092], // buttstock bottom bevel
  ];
  const chassisMesh = new THREE.Mesh(
    extrudeSideProfile(chassisPts, 0.042, 0.005),
    metalDark
  );
  viper7.add(chassisMesh);

  // Dark walnut wood inlay panels on buttstock & forend (both sides)
  const stockWoodPts: [number, number][] = [
    [-0.26, -0.078],
    [-0.27, -0.016],
    [-0.12, -0.012],
    [-0.145, -0.042],
  ];
  const stockWood = new THREE.Mesh(
    extrudeSideProfile(stockWoodPts, 0.048, 0.002),
    woodStock
  );
  viper7.add(stockWood);

  const forendWoodPts: [number, number][] = [
    [0.02, -0.034],
    [0.03, 0.008],
    [0.37, -0.004],
    [0.35, -0.032],
  ];
  const forendWood = new THREE.Mesh(
    extrudeSideProfile(forendWoodPts, 0.046, 0.002),
    woodStock
  );
  viper7.add(forendWood);

  // Ribbed rubber recoil buttpad
  const buttpad = new THREE.Mesh(
    new THREE.BoxGeometry(0.048, 0.124, 0.024),
    rubberMat
  );
  buttpad.position.set(0, -0.035, 0.352);
  viper7.add(buttpad);

  // Glowing cyan-blue trim strips & buttpad status dot (Nexus X-7 accents)
  const stockGlowStrip = new THREE.Mesh(
    new THREE.BoxGeometry(0.055, 0.005, 0.14),
    nexusCyan
  );
  stockGlowStrip.position.set(0, -0.006, 0.21);
  viper7.add(stockGlowStrip);

  const stockDiagStrip = new THREE.Mesh(
    new THREE.BoxGeometry(0.055, 0.004, 0.07),
    nexusCyan
  );
  stockDiagStrip.position.set(0, -0.042, 0.245);
  stockDiagStrip.rotation.x = 0.68;
  viper7.add(stockDiagStrip);

  const forendGlowStrip = new THREE.Mesh(
    new THREE.BoxGeometry(0.054, 0.004, 0.17),
    nexusCyan
  );
  forendGlowStrip.position.set(0, -0.036, -0.14);
  viper7.add(forendGlowStrip);

  const rearDot = new THREE.Mesh(
    new THREE.SphereGeometry(0.004, 6, 6),
    nexusCyan
  );
  rearDot.position.set(0.026, -0.042, 0.335);
  viper7.add(rearDot);

  // Detachable angled box magazine (stock) & modular mag attachments
  const mag = new THREE.Mesh(
    new THREE.BoxGeometry(0.03, 0.055, 0.095),
    rubberMat
  );
  mag.position.set(0, -0.062, -0.115);
  mag.rotation.x = -0.12;
  viper7.add(mag);

  const viperExtMag = new THREE.Group();
  const viperExtBody = new THREE.Mesh(
    new THREE.BoxGeometry(0.032, 0.115, 0.098),
    rubberMat
  );
  viperExtBody.position.set(0, -0.092, -0.118);
  viperExtBody.rotation.x = -0.12;
  viperExtMag.add(viperExtBody);
  const viperExtBase = new THREE.Mesh(
    new THREE.BoxGeometry(0.035, 0.012, 0.102),
    nexusCyan
  );
  viperExtBase.position.set(0, -0.148, -0.124);
  viperExtBase.rotation.x = -0.12;
  viperExtMag.add(viperExtBase);
  viperExtMag.visible = false;
  viper7.add(viperExtMag);

  const viperFastMag = new THREE.Group();
  const viperFastBody = new THREE.Mesh(
    new THREE.BoxGeometry(0.031, 0.062, 0.094),
    metalDark
  );
  viperFastBody.position.set(0, -0.066, -0.115);
  viperFastBody.rotation.x = -0.12;
  viperFastMag.add(viperFastBody);
  const viperFastLoop = new THREE.Mesh(
    new THREE.TorusGeometry(0.016, 0.004, 6, 10),
    nexusCyan
  );
  viperFastLoop.rotation.y = Math.PI / 2;
  viperFastLoop.position.set(0, -0.104, -0.12);
  viperFastMag.add(viperFastLoop);
  viperFastMag.visible = false;
  viper7.add(viperFastMag);

  const trigGuard = new THREE.Mesh(
    new THREE.TorusGeometry(0.022, 0.004, 6, 12),
    metalDark
  );
  trigGuard.rotation.y = Math.PI / 2;
  trigGuard.position.set(0, -0.064, -0.022);
  viper7.add(trigGuard);

  // Cylindrical Bolt-Action Receiver + Chrome Bolt + Swept Bolt Handle
  const receiver = new THREE.Mesh(
    new THREE.CylinderGeometry(0.024, 0.024, 0.22, 12),
    metalDark
  );
  receiver.rotation.x = Math.PI / 2;
  receiver.position.set(0, 0.028, -0.075);
  viper7.add(receiver);

  const viperBoltGroup = new THREE.Group();
  const boltCore = new THREE.Mesh(
    new THREE.CylinderGeometry(0.013, 0.013, 0.12, 10),
    chromeBolt
  );
  boltCore.rotation.x = Math.PI / 2;
  boltCore.position.set(0.01, 0.03, -0.07);
  viperBoltGroup.add(boltCore);

  const boltStem = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0045, 0.0055, 0.045, 8),
    barrelSteel
  );
  boltStem.position.set(0.032, 0.016, -0.018);
  boltStem.rotation.z = -0.95;
  boltStem.rotation.x = 0.25;
  viperBoltGroup.add(boltStem);

  const boltKnob = new THREE.Mesh(
    new THREE.SphereGeometry(0.012, 10, 8),
    rubberMat
  );
  boltKnob.position.set(0.048, 0.001, -0.012);
  viperBoltGroup.add(boltKnob);
  viper7.add(viperBoltGroup);

  // Free-Floating Barrel + Compact Muzzle Suppressor/Compensator
  const rBarrel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.011, 0.015, 0.62, 12),
    barrelSteel
  );
  rBarrel.rotation.x = Math.PI / 2;
  rBarrel.position.set(0, 0.027, -0.49);
  viper7.add(rBarrel);

  const viperSuppressorGroup = new THREE.Group();
  const suppressor = new THREE.Mesh(
    new THREE.CylinderGeometry(0.019, 0.019, 0.12, 12),
    barrelSteel
  );
  suppressor.rotation.x = Math.PI / 2;
  suppressor.position.set(0, 0.027, -0.84);
  viperSuppressorGroup.add(suppressor);

  const suppBand = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0196, 0.0196, 0.008, 12),
    nexusCyan
  );
  suppBand.rotation.x = Math.PI / 2;
  suppBand.position.set(0, 0.027, -0.795);
  viperSuppressorGroup.add(suppBand);
  viper7.add(viperSuppressorGroup);

  const viperFlutedBarrelGroup = new THREE.Group();
  const fluteSleeve = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0185, 0.02, 0.44, 10),
    alloyLight
  );
  fluteSleeve.rotation.x = Math.PI / 2;
  fluteSleeve.position.set(0, 0.027, -0.58);
  viperFlutedBarrelGroup.add(fluteSleeve);
  const fluteGlow = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0192, 0.0192, 0.014, 10),
    nexusCyan
  );
  fluteGlow.rotation.x = Math.PI / 2;
  fluteGlow.position.set(0, 0.027, -0.78);
  viperFlutedBarrelGroup.add(fluteGlow);
  viperFlutedBarrelGroup.visible = false;
  viper7.add(viperFlutedBarrelGroup);

  // Picatinny Rail
  const rail = new THREE.Mesh(
    new THREE.BoxGeometry(0.024, 0.012, 0.19),
    metalDark
  );
  rail.position.set(0, 0.052, -0.075);
  viper7.add(rail);

  // Modular 6x Scope Group
  const viperScopeGroup = new THREE.Group();
  for (const rz of [-0.125, -0.025]) {
    const ring = new THREE.Mesh(
      new THREE.CylinderGeometry(0.021, 0.021, 0.018, 10),
      metalDark
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.set(0, 0.078, rz);
    viperScopeGroup.add(ring);
  }

  // Flared Smart Optic Scope (Eyepiece + 30mm Tube + Turrets + Wide Objective Bell)
  const scopeEyepiece = new THREE.Mesh(
    new THREE.CylinderGeometry(0.021, 0.026, 0.075, 12),
    metalDark
  );
  scopeEyepiece.rotation.x = Math.PI / 2;
  scopeEyepiece.position.set(0, 0.078, 0.045);
  viperScopeGroup.add(scopeEyepiece);

  const scopeTube = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0175, 0.0175, 0.15, 12),
    barrelSteel
  );
  scopeTube.rotation.x = Math.PI / 2;
  scopeTube.position.set(0, 0.078, -0.065);
  viperScopeGroup.add(scopeTube);

  const scopeObjective = new THREE.Mesh(
    new THREE.CylinderGeometry(0.032, 0.0185, 0.11, 14),
    metalDark
  );
  scopeObjective.rotation.x = Math.PI / 2;
  scopeObjective.position.set(0, 0.078, -0.19);
  viperScopeGroup.add(scopeObjective);

  const turretHousing = new THREE.Mesh(
    new THREE.BoxGeometry(0.038, 0.038, 0.036),
    metalDark
  );
  turretHousing.position.set(0, 0.078, -0.075);
  viperScopeGroup.add(turretHousing);

  const topTurret = new THREE.Mesh(
    new THREE.CylinderGeometry(0.013, 0.013, 0.018, 10),
    barrelSteel
  );
  topTurret.position.set(0, 0.104, -0.075);
  viperScopeGroup.add(topTurret);

  const sideTurret = new THREE.Mesh(
    new THREE.CylinderGeometry(0.013, 0.013, 0.016, 10),
    barrelSteel
  );
  sideTurret.rotation.z = Math.PI / 2;
  sideTurret.position.set(-0.025, 0.078, -0.075);
  viperScopeGroup.add(sideTurret);

  const turretGlowRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.013, 0.002, 6, 12),
    nexusCyan
  );
  turretGlowRing.rotation.y = Math.PI / 2;
  turretGlowRing.position.set(-0.021, 0.078, -0.075);
  viperScopeGroup.add(turretGlowRing);

  const rLens = new THREE.Mesh(
    new THREE.CylinderGeometry(0.022, 0.022, 0.008, 12),
    nexusCyan
  );
  rLens.rotation.x = Math.PI / 2;
  rLens.position.set(0, 0.078, 0.083);
  viperScopeGroup.add(rLens);
  viper7.add(viperScopeGroup);

  // Helper to build a sleek Holo-Cyan Reflex Sight group for any weapon rail
  const createHoloSight = (y: number, z: number): THREE.Group => {
    const g = new THREE.Group();
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.012, 0.048), metalDark);
    base.position.set(0, y, z);
    g.add(base);
    const frame = new THREE.Mesh(new THREE.TorusGeometry(0.015, 0.003, 6, 4), barrelSteel);
    frame.rotation.z = Math.PI / 4;
    frame.position.set(0, y + 0.018, z);
    g.add(frame);
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.0026, 6, 6), glowCyan);
    dot.position.set(0, y + 0.018, z);
    g.add(dot);
    g.visible = false;
    return g;
  };
  const viperReflex = createHoloSight(0.062, -0.07);
  viper7.add(viperReflex);

  // Compact iron sights shown only when optic is removed
  const viperIronSight = new THREE.Group();
  const vRear = new THREE.Mesh(new THREE.TorusGeometry(0.008, 0.002, 6, 10), metalDark);
  vRear.position.set(0, 0.068, -0.01);
  viperIronSight.add(vRear);
  const vFront = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.018, 0.012), metalDark);
  vFront.position.set(0, 0.046, -0.74);
  viperIronSight.add(vFront);
  const vFrontDot = new THREE.Mesh(new THREE.SphereGeometry(0.0028, 6, 6), glowCyan);
  vFrontDot.position.set(0, 0.056, -0.74);
  viperIronSight.add(vFrontDot);
  viperIronSight.visible = false;
  viper7.add(viperIronSight);

  viper7.userData.attachmentNodes = {
    scope_6x: viperScopeGroup,
    scope_12x16x: viperScopeGroup,
    reflex_holo: viperReflex,
    suppressor_ti: viperSuppressorGroup,
    fluted_barrel: viperFlutedBarrelGroup,
    ext_mag: viperExtMag,
    fast_mag: viperFastMag,
  };
  viper7.userData.ironSightNode = viperIronSight;
  viper7.userData.stockMagNode = mag;
  viper7.userData.reloadRig = {
    boltGroup: viperBoltGroup,
    mags: [mag, viperExtMag, viperFastMag],
  };

  // 2. Solstice Compound Bow (Nexus X-07 Carbon Matrix silhouette)
  const solstice_bow = new THREE.Group();

  // Skeletonized riser with machined cutouts (Shape in x_shape = -world_z, y_shape = world_y)
  const riserShape = new THREE.Shape();
  riserShape.moveTo(0.14, -0.24);
  riserShape.lineTo(0.19, -0.21);
  riserShape.lineTo(0.16, -0.06);
  riserShape.lineTo(0.19, 0.06);
  riserShape.lineTo(0.16, 0.21);
  riserShape.lineTo(0.12, 0.25);
  riserShape.lineTo(0.08, 0.2);
  riserShape.lineTo(0.13, 0.07);
  riserShape.lineTo(0.11, -0.02); // grip throat
  riserShape.lineTo(0.13, -0.1);
  riserShape.lineTo(0.09, -0.21);
  riserShape.closePath();

  // Upper & lower skeletonized truss cutouts
  const upperCut = new THREE.Path();
  upperCut.moveTo(0.14, 0.09);
  upperCut.lineTo(0.17, 0.12);
  upperCut.lineTo(0.145, 0.19);
  upperCut.lineTo(0.115, 0.17);
  upperCut.closePath();
  riserShape.holes.push(upperCut);

  const lowerCut = new THREE.Path();
  lowerCut.moveTo(0.13, -0.11);
  lowerCut.lineTo(0.165, -0.12);
  lowerCut.lineTo(0.15, -0.19);
  lowerCut.lineTo(0.115, -0.175);
  lowerCut.closePath();
  riserShape.holes.push(lowerCut);

  const riserGeo = new THREE.ExtrudeGeometry(riserShape, {
    depth: 0.026,
    bevelEnabled: true,
    bevelThickness: 0.003,
    bevelSize: 0.003,
    bevelSegments: 2,
  });
  riserGeo.translate(0, 0, -0.013);
  riserGeo.rotateY(Math.PI / 2);
  solstice_bow.add(new THREE.Mesh(riserGeo, metalDark));

  // Ergonomic textured bow grip & Nexus cyan triangle badge
  const bowGrip = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.018, 0.075, 6, 8),
    rubberMat
  );
  bowGrip.position.set(0, -0.02, -0.125);
  bowGrip.rotation.x = 0.18;
  solstice_bow.add(bowGrip);

  const riserBadge = new THREE.Mesh(
    new THREE.ConeGeometry(0.013, 0.016, 3),
    nexusCyan
  );
  riserBadge.rotation.z = Math.PI / 2;
  riserBadge.position.set(-0.016, 0.06, -0.16);
  solstice_bow.add(riserBadge);

  // Split Curved Carbon Limbs (top & bottom pairs) + glowing cyan limb inlays
  for (const dirY of [1, -1]) {
    for (const sideX of [-0.013, 0.013]) {
      const limbCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sideX, dirY * 0.22, -0.15),
        new THREE.Vector3(sideX, dirY * 0.34, -0.08),
        new THREE.Vector3(sideX, dirY * 0.41, 0.02),
      ]);
      const limbGeo = new THREE.TubeGeometry(limbCurve, 10, 0.0095, 6, false);
      solstice_bow.add(new THREE.Mesh(limbGeo, barrelSteel));
    }

    // Glowing cyan strip along outer curve of limb
    const limbGlow = new THREE.Mesh(
      new THREE.BoxGeometry(0.032, 0.005, 0.075),
      nexusCyan
    );
    limbGlow.position.set(0, dirY * 0.33, -0.09);
    limbGlow.rotation.x = dirY * 0.68;
    solstice_bow.add(limbGlow);

    // Adaptive Machined Cam Wheel with glowing cyan arc ring
    const camGroup = new THREE.Group();
    camGroup.position.set(0, dirY * 0.41, 0.025);

    const camOuter = new THREE.Mesh(
      new THREE.TorusGeometry(0.056, 0.0065, 6, 16),
      metalDark
    );
    camOuter.rotation.y = Math.PI / 2;
    camGroup.add(camOuter);

    const camGlowArc = new THREE.Mesh(
      new THREE.TorusGeometry(0.044, 0.0035, 6, 14, Math.PI * 1.15),
      nexusCyan
    );
    camGlowArc.rotation.y = Math.PI / 2;
    camGlowArc.rotation.x = dirY > 0 ? 1.8 : -0.8;
    camGroup.add(camGlowArc);

    for (let s = 0; s < 3; s++) {
      const spoke = new THREE.Mesh(
        new THREE.BoxGeometry(0.006, 0.1, 0.007),
        barrelSteel
      );
      spoke.rotation.x = (s / 3) * Math.PI;
      camGroup.add(spoke);
    }

    const axle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.011, 0.011, 0.038, 10),
      chromeBolt
    );
    axle.rotation.z = Math.PI / 2;
    camGroup.add(axle);

    solstice_bow.add(camGroup);
  }

  // Forward Carbon Stabilizer Rod + Weighted Cap + Glowing Cyan Tip Ring (modular attachment)
  const bowStabilizerGroup = new THREE.Group();
  const stabShaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.007, 0.009, 0.28, 8),
    barrelSteel
  );
  stabShaft.rotation.x = Math.PI / 2 + 0.24;
  stabShaft.position.set(0, -0.145, -0.31);
  bowStabilizerGroup.add(stabShaft);

  const stabWeight = new THREE.Mesh(
    new THREE.CylinderGeometry(0.016, 0.015, 0.058, 10),
    rubberMat
  );
  stabWeight.rotation.x = Math.PI / 2 + 0.24;
  stabWeight.position.set(0, -0.18, -0.45);
  bowStabilizerGroup.add(stabWeight);

  const stabGlowRing = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0165, 0.0165, 0.006, 10),
    nexusCyan
  );
  stabGlowRing.rotation.x = Math.PI / 2 + 0.24;
  stabGlowRing.position.set(0, -0.186, -0.476);
  bowStabilizerGroup.add(stabGlowRing);
  solstice_bow.add(bowStabilizerGroup);

  // Built-in Basic Compound Bow Sight (bracket extends left from riser so sight sits at x=-0.088, y=0.08;
  // during ADS weaponMount sits at x=+0.088, y=-0.08 so the bow frame stays off to the right and the center POV is clear)
  const basicSightGroup = new THREE.Group();
  const basicArmZ = new THREE.Mesh(
    new THREE.BoxGeometry(0.01, 0.012, 0.1),
    metalDark
  );
  basicArmZ.position.set(-0.014, 0.08, -0.21);
  basicSightGroup.add(basicArmZ);

  const basicArmX = new THREE.Mesh(
    new THREE.BoxGeometry(0.056, 0.006, 0.008),
    metalDark
  );
  basicArmX.position.set(-0.04, 0.08, -0.26);
  basicSightGroup.add(basicArmX);

  const basicRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.024, 0.0022, 6, 22),
    barrelSteel
  );
  basicRing.position.set(-0.088, 0.08, -0.26);
  basicSightGroup.add(basicRing);

  // Subtle horizontal bubble level at bottom of sight housing
  const levelBar = new THREE.Mesh(
    new THREE.BoxGeometry(0.022, 0.003, 0.003),
    metalDark
  );
  levelBar.position.set(-0.088, 0.056, -0.26);
  basicSightGroup.add(levelBar);

  const bubbleGlow = new THREE.Mesh(
    new THREE.BoxGeometry(0.007, 0.0022, 0.0035),
    new THREE.MeshBasicMaterial({ color: 0x4ade80 })
  );
  bubbleGlow.position.set(-0.088, 0.056, -0.26);
  basicSightGroup.add(bubbleGlow);

  // Vertical pin guard + 3 stacked fiber-optic pins (25m green at exact center, 50m amber, 75m cyan)
  const pinStem = new THREE.Mesh(
    new THREE.BoxGeometry(0.001, 0.026, 0.0015),
    metalDark
  );
  pinStem.position.set(-0.088, 0.068, -0.26);
  basicSightGroup.add(pinStem);

  const pinDefs: { y: number; color: number; r: number }[] = [
    { y: 0.08, color: 0x4ade80, r: 0.002 }, // Primary 25m pin — dead level with eye center
    { y: 0.072, color: 0xfbbf24, r: 0.0017 }, // 50m drop pin
    { y: 0.064, color: 0x38bdf8, r: 0.0015 }, // 75m drop pin
  ];
  for (const pd of pinDefs) {
    const pinDot = new THREE.Mesh(
      new THREE.SphereGeometry(pd.r, 8, 8),
      new THREE.MeshBasicMaterial({ color: pd.color })
    );
    pinDot.position.set(-0.088, pd.y, -0.26);
    basicSightGroup.add(pinDot);
  }
  solstice_bow.add(basicSightGroup);

  // Upgraded Modular Sight Ring (Tri-Fiber Bow Range Sight attachment — aligned on exact same offset centerline)
  const bowPinSightGroup = new THREE.Group();
  const sightArmZ = new THREE.Mesh(
    new THREE.BoxGeometry(0.012, 0.014, 0.1),
    metalDark
  );
  sightArmZ.position.set(-0.016, 0.08, -0.21);
  bowPinSightGroup.add(sightArmZ);

  const sightArmX = new THREE.Mesh(
    new THREE.BoxGeometry(0.056, 0.007, 0.01),
    barrelSteel
  );
  sightArmX.position.set(-0.04, 0.08, -0.26);
  bowPinSightGroup.add(sightArmX);

  const sightRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.026, 0.0024, 6, 22),
    glowCyan
  );
  sightRing.position.set(-0.088, 0.08, -0.26);
  bowPinSightGroup.add(sightRing);

  const sightHood = new THREE.Mesh(
    new THREE.CylinderGeometry(0.027, 0.027, 0.018, 18, 1, true),
    metalDark
  );
  sightHood.rotation.x = Math.PI / 2;
  sightHood.position.set(-0.088, 0.08, -0.26);
  bowPinSightGroup.add(sightHood);
  solstice_bow.add(bowPinSightGroup);

  const bowReflex = createHoloSight(0.058, -0.24);
  bowReflex.position.x = -0.088;
  solstice_bow.add(bowReflex);

  // Optional Side-Mount Rapid Carbon Quiver
  const bowQuiverGroup = new THREE.Group();
  const qBracket = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.16, 0.045), metalDark);
  qBracket.position.set(0.048, -0.02, -0.16);
  bowQuiverGroup.add(qBracket);
  for (let qi = 0; qi < 3; qi++) {
    const spareArrow = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0035, 0.0035, 0.34, 6),
      barrelSteel
    );
    spareArrow.rotation.x = 0.08;
    spareArrow.position.set(0.058, 0.02, -0.14 - qi * 0.018);
    bowQuiverGroup.add(spareArrow);
    const spareTip = new THREE.Mesh(
      new THREE.ConeGeometry(0.006, 0.02, 4),
      nexusCyan
    );
    spareTip.position.set(0.058, 0.19, -0.125 - qi * 0.018);
    bowQuiverGroup.add(spareTip);
  }
  bowQuiverGroup.visible = false;
  solstice_bow.add(bowQuiverGroup);

  solstice_bow.userData.attachmentNodes = {
    bow_pin_sight: bowPinSightGroup,
    bow_sight_pro: bowPinSightGroup,
    bow_sight_3x: bowPinSightGroup,
    bow_sight_4x: bowPinSightGroup,
    bow_sight_5x: bowPinSightGroup,
    reflex_holo: bowReflex,
    gyro_stabilizer: bowStabilizerGroup,
    carbon_quiver: bowQuiverGroup,
  };

  // Articulated Upper/Lower Bowstring Segments for real V-shaped pullback animation!
  const bowStringTop = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0022, 0.0022, 1.0, 6),
    chromeBolt
  );
  const bowStringBot = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0022, 0.0022, 1.0, 6),
    chromeBolt
  );
  solstice_bow.add(bowStringTop);
  solstice_bow.add(bowStringBot);

  const bussCable = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0018, 0.0018, 0.8, 5),
    barrelSteel
  );
  bussCable.position.set(0.014, 0, 0.025);
  solstice_bow.add(bussCable);

  const nockGlow = new THREE.Mesh(
    new THREE.CylinderGeometry(0.004, 0.004, 0.022, 6),
    nexusCyan
  );
  nockGlow.rotation.x = Math.PI / 2;
  solstice_bow.add(nockGlow);

  // Nocked Carbon Arrow Group (translates back cleanly with string draw!)
  const nockedArrowGroup = new THREE.Group();
  const arrowShaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0045, 0.0045, 0.54, 6),
    barrelSteel
  );
  arrowShaft.rotation.x = Math.PI / 2;
  arrowShaft.position.set(0, 0.02, -0.19);
  nockedArrowGroup.add(arrowShaft);

  const broadhead = new THREE.Mesh(
    new THREE.ConeGeometry(0.012, 0.045, 3),
    chromeBolt
  );
  broadhead.rotation.x = -Math.PI / 2;
  broadhead.position.set(0, 0.02, -0.475);
  nockedArrowGroup.add(broadhead);

  const fletch = new THREE.Mesh(
    new THREE.BoxGeometry(0.018, 0.018, 0.055),
    nexusCyan
  );
  fletch.position.set(0, 0.02, 0.03);
  nockedArrowGroup.add(fletch);
  solstice_bow.add(nockedArrowGroup);

  solstice_bow.userData.bowRig = {
    stringTop: bowStringTop,
    stringBot: bowStringBot,
    nockGlow,
    arrowGroup: nockedArrowGroup,
  };
  updateBowDrawAnimation(solstice_bow, 0, true);

  // 3. Krell-45 Lever Carbine (Tactical Titanium & Carbon Lever-Action silhouette)
  const thumper_carbine = new THREE.Group();
  const titaniumMat = new THREE.MeshStandardMaterial({
    color: 0x6b7482,
    metalness: 0.72,
    roughness: 0.32,
  });

  // Carbon-black swept stock with semi-pistol grip & raised cheekpiece
  const carbineStockPts: [number, number][] = [
    [-0.33, -0.095], // buttpad bottom
    [-0.34, 0.008], // buttpad top
    [-0.14, 0.012], // cheekpiece front
    [-0.08, -0.004], // wrist dip
    [-0.01, 0.015], // receiver tang
    [-0.01, -0.032], // lower wrist
    [-0.055, -0.058], // pistol grip swell
    [-0.095, -0.072], // grip heel
    [-0.17, -0.055], // stock lower arch
  ];
  thumper_carbine.add(
    new THREE.Mesh(extrudeSideProfile(carbineStockPts, 0.036, 0.004), metalDark)
  );

  // Raised cheekpiece pad & ribbed buttpad
  const cheekPad = new THREE.Mesh(
    new THREE.BoxGeometry(0.04, 0.02, 0.17),
    rubberMat
  );
  cheekPad.position.set(0, 0.015, 0.23);
  thumper_carbine.add(cheekPad);

  const cButtpad = new THREE.Mesh(
    new THREE.BoxGeometry(0.042, 0.108, 0.02),
    rubberMat
  );
  cButtpad.position.set(0, -0.044, 0.342);
  thumper_carbine.add(cButtpad);

  const stockQdBracket = new THREE.Mesh(
    new THREE.BoxGeometry(0.042, 0.052, 0.035),
    titaniumMat
  );
  stockQdBracket.position.set(0, -0.045, 0.305);
  thumper_carbine.add(stockQdBracket);

  // Brushed Titanium Receiver with ejection port & exposed hammer spur
  const cReceiver = new THREE.Mesh(
    new THREE.BoxGeometry(0.04, 0.068, 0.21),
    titaniumMat
  );
  cReceiver.position.set(0, 0.008, -0.09);
  thumper_carbine.add(cReceiver);

  const ejectionBolt = new THREE.Mesh(
    new THREE.CylinderGeometry(0.011, 0.011, 0.09, 8),
    barrelSteel
  );
  ejectionBolt.rotation.x = Math.PI / 2;
  ejectionBolt.position.set(0.015, 0.024, -0.09);
  thumper_carbine.add(ejectionBolt);

  const hammerSpur = new THREE.Mesh(
    new THREE.BoxGeometry(0.008, 0.028, 0.014),
    titaniumMat
  );
  hammerSpur.position.set(0, 0.042, 0.015);
  hammerSpur.rotation.x = -0.58;
  thumper_carbine.add(hammerSpur);

  // Oversized Tactical Lever-Action Loop (with finger cutout)
  const leverShape = new THREE.Shape();
  leverShape.moveTo(0.08, -0.024);
  leverShape.lineTo(0.01, -0.024);
  leverShape.lineTo(-0.075, -0.066);
  leverShape.lineTo(-0.092, -0.088);
  leverShape.lineTo(-0.055, -0.108);
  leverShape.lineTo(0.025, -0.082);
  leverShape.lineTo(0.08, -0.055);
  leverShape.closePath();

  const leverCut = new THREE.Path();
  leverCut.moveTo(0.058, -0.036);
  leverCut.lineTo(0.012, -0.036);
  leverCut.lineTo(-0.06, -0.074);
  leverCut.lineTo(-0.05, -0.092);
  leverCut.lineTo(0.02, -0.068);
  leverCut.lineTo(0.058, -0.05);
  leverCut.closePath();
  leverShape.holes.push(leverCut);

  const leverGeo = new THREE.ExtrudeGeometry(leverShape, {
    depth: 0.012,
    bevelEnabled: true,
    bevelThickness: 0.002,
    bevelSize: 0.002,
    bevelSegments: 1,
  });
  leverGeo.translate(0, 0, -0.006);
  leverGeo.rotateY(Math.PI / 2);
  // Hinge lever loop around forward pivot so reload cycles it cleanly downward & back up
  const carbineLeverPivot = new THREE.Group();
  carbineLeverPivot.position.set(0, -0.025, -0.075);
  const leverMesh = new THREE.Mesh(leverGeo, barrelSteel);
  leverMesh.position.set(0, 0.025, 0.075);
  carbineLeverPivot.add(leverMesh);
  thumper_carbine.add(carbineLeverPivot);
  thumper_carbine.userData.reloadRig = { leverPivot: carbineLeverPivot };

  // Trigger blade
  const cTrigger = new THREE.Mesh(
    new THREE.BoxGeometry(0.005, 0.022, 0.007),
    metalDark
  );
  cTrigger.position.set(0, -0.042, -0.045);
  cTrigger.rotation.x = 0.25;
  thumper_carbine.add(cTrigger);

  // Sculpted Polymer Forend with Cyan Accent Slits
  const cForend = new THREE.Mesh(
    new THREE.BoxGeometry(0.042, 0.046, 0.27),
    metalDark
  );
  cForend.position.set(0, -0.008, -0.33);
  thumper_carbine.add(cForend);

  const forendCyanSlit = new THREE.Mesh(
    new THREE.BoxGeometry(0.045, 0.004, 0.045),
    nexusCyan
  );
  forendCyanSlit.position.set(0, -0.002, -0.32);
  thumper_carbine.add(forendCyanSlit);

  const forendVertSlit = new THREE.Mesh(
    new THREE.BoxGeometry(0.045, 0.016, 0.004),
    nexusCyan
  );
  forendVertSlit.position.set(0, 0.002, -0.215);
  thumper_carbine.add(forendVertSlit);

  // Ported Heavy Barrel & Shroud + Under-Barrel Magazine Tube
  const cBarrel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.015, 0.017, 0.52, 12),
    barrelSteel
  );
  cBarrel.rotation.x = Math.PI / 2;
  cBarrel.position.set(0, 0.026, -0.455);
  thumper_carbine.add(cBarrel);

  // Diagonal cooling vents along barrel shroud near muzzle
  for (let v = 0; v < 4; v++) {
    const vent = new THREE.Mesh(
      new THREE.BoxGeometry(0.036, 0.012, 0.007),
      rubberMat
    );
    vent.position.set(0, 0.026, -0.54 - v * 0.026);
    vent.rotation.x = 0.55;
    thumper_carbine.add(vent);
  }

  const magTube = new THREE.Mesh(
    new THREE.CylinderGeometry(0.013, 0.013, 0.49, 10),
    barrelSteel
  );
  magTube.rotation.x = Math.PI / 2;
  magTube.position.set(0, -0.005, -0.435);
  thumper_carbine.add(magTube);

  const magCap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.015, 0.015, 0.028, 10),
    metalDark
  );
  magCap.rotation.x = Math.PI / 2;
  magCap.position.set(0, -0.005, -0.685);
  thumper_carbine.add(magCap);

  const tubeGlow1 = new THREE.Mesh(
    new THREE.BoxGeometry(0.028, 0.003, 0.024),
    nexusCyan
  );
  tubeGlow1.position.set(0, -0.005, -0.62);
  thumper_carbine.add(tubeGlow1);

  const tubeGlow2 = new THREE.Mesh(
    new THREE.BoxGeometry(0.028, 0.003, 0.024),
    nexusCyan
  );
  tubeGlow2.position.set(0, -0.005, -0.49);
  thumper_carbine.add(tubeGlow2);

  // Top Picatinny Rail + Ghost-Ring Rear Sight + Tall Front Post with Cyan Dot
  const cRail = new THREE.Mesh(
    new THREE.BoxGeometry(0.022, 0.01, 0.29),
    metalDark
  );
  cRail.position.set(0, 0.047, -0.14);
  thumper_carbine.add(cRail);

  const carbineIronSight = new THREE.Group();
  const rearSightBase = new THREE.Mesh(
    new THREE.BoxGeometry(0.026, 0.022, 0.032),
    titaniumMat
  );
  rearSightBase.position.set(0, 0.062, -0.02);
  carbineIronSight.add(rearSightBase);

  const ghostRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.0085, 0.0022, 6, 12),
    metalDark
  );
  ghostRing.position.set(0, 0.068, -0.02);
  carbineIronSight.add(ghostRing);
  thumper_carbine.add(carbineIronSight);

  // Modular Attachments for Krell-45 Lever Carbine
  const cScope = new THREE.Group();
  const cScopeTube = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.019, 0.24, 12), barrelSteel);
  cScopeTube.rotation.x = Math.PI / 2;
  cScopeTube.position.set(0, 0.075, -0.13);
  cScope.add(cScopeTube);
  const cScopeLens = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.017, 0.06, 12), metalDark);
  cScopeLens.rotation.x = Math.PI / 2;
  cScopeLens.position.set(0, 0.075, -0.25);
  cScope.add(cScopeLens);
  const cScopeGlow = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.006, 10), nexusCyan);
  cScopeGlow.rotation.x = Math.PI / 2;
  cScopeGlow.position.set(0, 0.075, -0.01);
  cScope.add(cScopeGlow);
  cScope.visible = false;
  thumper_carbine.add(cScope);

  const cReflex = createHoloSight(0.058, -0.11);
  thumper_carbine.add(cReflex);

  const cSuppressor = new THREE.Group();
  const cSuppBody = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.021, 0.14, 12), barrelSteel);
  cSuppBody.rotation.x = Math.PI / 2;
  cSuppBody.position.set(0, 0.026, -0.78);
  cSuppressor.add(cSuppBody);
  const cSuppRing = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.01, 12), nexusCyan);
  cSuppRing.rotation.x = Math.PI / 2;
  cSuppRing.position.set(0, 0.026, -0.725);
  cSuppressor.add(cSuppRing);
  cSuppressor.visible = false;
  thumper_carbine.add(cSuppressor);

  const cFlutedBarrel = new THREE.Group();
  const cFlute = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.023, 0.36, 10), alloyLight);
  cFlute.rotation.x = Math.PI / 2;
  cFlute.position.set(0, 0.026, -0.52);
  cFlutedBarrel.add(cFlute);
  cFlutedBarrel.visible = false;
  thumper_carbine.add(cFlutedBarrel);

  const cExtMag = new THREE.Group();
  const cTubeExt = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.14, 10), barrelSteel);
  cTubeExt.rotation.x = Math.PI / 2;
  cTubeExt.position.set(0, -0.005, -0.75);
  cExtMag.add(cTubeExt);
  const cTubeCap = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.016, 10), nexusCyan);
  cTubeCap.rotation.x = Math.PI / 2;
  cTubeCap.position.set(0, -0.005, -0.82);
  cExtMag.add(cTubeCap);
  cExtMag.visible = false;
  thumper_carbine.add(cExtMag);

  const cFastMag = new THREE.Group();
  const cSaddle = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.044, 0.11), metalDark);
  cSaddle.position.set(-0.024, 0.012, -0.06);
  cFastMag.add(cSaddle);
  for (let si = 0; si < 3; si++) {
    const shell = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.036, 6), glowAmber);
    shell.position.set(-0.031, 0.012, -0.095 + si * 0.035);
    cFastMag.add(shell);
  }
  cFastMag.visible = false;
  thumper_carbine.add(cFastMag);

  thumper_carbine.userData.attachmentNodes = {
    scope_6x: cScope,
    scope_12x16x: cScope,
    reflex_holo: cReflex,
    suppressor_ti: cSuppressor,
    fluted_barrel: cFlutedBarrel,
    ext_mag: cExtMag,
    fast_mag: cFastMag,
  };
  thumper_carbine.userData.ironSightNode = carbineIronSight;

  const frontSightHood = new THREE.Mesh(
    new THREE.BoxGeometry(0.02, 0.032, 0.026),
    metalDark
  );
  frontSightHood.position.set(0, 0.056, -0.65);
  thumper_carbine.add(frontSightHood);

  const cSight = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.0045, 0),
    nexusCyan
  );
  cSight.position.set(0, 0.068, -0.65);
  thumper_carbine.add(cSight);

  // 4. Obsidian .440 Field Revolver (Tactical Titanium & Cyan-Core Vented Shroud)
  const obsidian_magnum = new THREE.Group();

  // Contoured ergonomic grip (Shape in x_shape = -world_z, y_shape = world_y)
  const gripPts: [number, number][] = [
    [-0.088, -0.105], // butt heel
    [-0.04, -0.11], // butt toe
    [-0.015, -0.055], // finger groove upper
    [-0.005, -0.012], // tang front
    [-0.032, 0.032], // backstrap top
    [-0.058, 0.01], // beaver tail
  ];
  obsidian_magnum.add(
    new THREE.Mesh(extrudeSideProfile(gripPts, 0.026, 0.004), rubberMat)
  );

  // Titanium backstrap spine & butt cap
  const gripSpine = new THREE.Mesh(
    new THREE.BoxGeometry(0.028, 0.115, 0.012),
    titaniumMat
  );
  gripSpine.position.set(0, -0.045, 0.058);
  gripSpine.rotation.x = -0.34;
  obsidian_magnum.add(gripSpine);

  const gripGlow = new THREE.Mesh(
    new THREE.BoxGeometry(0.036, 0.004, 0.036),
    nexusCyan
  );
  gripGlow.position.set(0, -0.055, 0.044);
  gripGlow.rotation.x = 0.72;
  obsidian_magnum.add(gripGlow);

  // Titanium Frame Bridge, Trigger Guard & Hammer Spur
  const frameRear = new THREE.Mesh(
    new THREE.BoxGeometry(0.026, 0.056, 0.068),
    titaniumMat
  );
  frameRear.position.set(0, 0.022, -0.006);
  obsidian_magnum.add(frameRear);

  const frameTopStrap = new THREE.Mesh(
    new THREE.BoxGeometry(0.024, 0.014, 0.105),
    titaniumMat
  );
  frameTopStrap.position.set(0, 0.056, -0.072);
  obsidian_magnum.add(frameTopStrap);

  const frameLower = new THREE.Mesh(
    new THREE.BoxGeometry(0.024, 0.02, 0.11),
    titaniumMat
  );
  frameLower.position.set(0, -0.015, -0.074);
  obsidian_magnum.add(frameLower);

  const revGuard = new THREE.Mesh(
    new THREE.TorusGeometry(0.019, 0.0045, 6, 12),
    titaniumMat
  );
  revGuard.rotation.y = Math.PI / 2;
  revGuard.position.set(0, -0.03, -0.038);
  obsidian_magnum.add(revGuard);

  const revTrigger = new THREE.Mesh(
    new THREE.BoxGeometry(0.005, 0.02, 0.007),
    barrelSteel
  );
  revTrigger.position.set(0, -0.028, -0.038);
  revTrigger.rotation.x = 0.3;
  obsidian_magnum.add(revTrigger);

  const revHammer = new THREE.Mesh(
    new THREE.BoxGeometry(0.008, 0.026, 0.014),
    titaniumMat
  );
  revHammer.position.set(0, 0.054, 0.022);
  revHammer.rotation.x = -0.62;
  obsidian_magnum.add(revHammer);

  // 4-Bar Glowing Cyan Charge Indicator behind cylinder (both sides)
  for (let b = 0; b < 4; b++) {
    const bar = new THREE.Mesh(
      new THREE.BoxGeometry(0.03, 0.003, 0.012),
      nexusCyan
    );
    bar.position.set(0, 0.027 + b * 0.0055, -0.018);
    obsidian_magnum.add(bar);
  }

  // 6-Shot Fluted Titanium Cylinder (grouped around center for swing-out spin reload!)
  const revolverCylGroup = new THREE.Group();
  revolverCylGroup.position.set(0, 0.025, -0.076);
  const cyl = new THREE.Mesh(
    new THREE.CylinderGeometry(0.028, 0.028, 0.074, 14),
    titaniumMat
  );
  cyl.rotation.x = Math.PI / 2;
  revolverCylGroup.add(cyl);

  for (let f = 0; f < 6; f++) {
    const ang = (f / 6) * Math.PI * 2;
    const flute = new THREE.Mesh(
      new THREE.CylinderGeometry(0.006, 0.006, 0.052, 6),
      barrelSteel
    );
    flute.rotation.x = Math.PI / 2;
    flute.position.set(
      Math.cos(ang) * 0.0255,
      Math.sin(ang) * 0.0255,
      0
    );
    revolverCylGroup.add(flute);
  }
  obsidian_magnum.add(revolverCylGroup);

  // Heavy Vented Full-Underlug Titanium Shroud + Glowing Cyan Barrel Core
  const shroudTop = new THREE.Mesh(
    new THREE.BoxGeometry(0.028, 0.044, 0.195),
    titaniumMat
  );
  shroudTop.position.set(0, 0.034, -0.215);
  obsidian_magnum.add(shroudTop);

  // Inner glowing cyan barrel visible through dual side cooling vents
  const cyanBarrelCore = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0085, 0.0085, 0.15, 10),
    nexusCyan
  );
  cyanBarrelCore.rotation.x = Math.PI / 2;
  cyanBarrelCore.position.set(0, 0.034, -0.22);
  obsidian_magnum.add(cyanBarrelCore);

  // Cutout window accents revealing the glowing core on shroud sides
  for (let w = 0; w < 3; w++) {
    const ventWin = new THREE.Mesh(
      new THREE.BoxGeometry(0.031, 0.008, 0.036),
      nexusCyan
    );
    ventWin.position.set(0, 0.036, -0.175 - w * 0.048);
    obsidian_magnum.add(ventWin);
  }

  // Muzzle bore crown & lower full-underlug carbon rail block
  const muzzleCrown = new THREE.Mesh(
    new THREE.CylinderGeometry(0.012, 0.012, 0.022, 10),
    rubberMat
  );
  muzzleCrown.rotation.x = Math.PI / 2;
  muzzleCrown.position.set(0, 0.034, -0.306);
  obsidian_magnum.add(muzzleCrown);

  const underlugBlock = new THREE.Mesh(
    new THREE.BoxGeometry(0.026, 0.024, 0.175),
    metalDark
  );
  underlugBlock.position.set(0, 0.002, -0.212);
  obsidian_magnum.add(underlugBlock);

  const ejectorRod = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0055, 0.0055, 0.12, 8),
    barrelSteel
  );
  ejectorRod.rotation.x = Math.PI / 2;
  ejectorRod.position.set(0, 0.012, -0.18);
  obsidian_magnum.add(ejectorRod);

  // Top Picatinny Rail Ribs + Glowing Rear Sight & Front Cyan Blade Sight
  for (let r = 0; r < 8; r++) {
    const rib = new THREE.Mesh(
      new THREE.BoxGeometry(0.022, 0.005, 0.012),
      metalDark
    );
    rib.position.set(0, 0.059, -0.132 - r * 0.022);
    obsidian_magnum.add(rib);
  }

  const revIronSight = new THREE.Group();
  const revRearSight = new THREE.Mesh(
    new THREE.BoxGeometry(0.02, 0.012, 0.018),
    metalDark
  );
  revRearSight.position.set(0, 0.066, -0.02);
  revIronSight.add(revRearSight);

  for (const sx of [-0.006, 0.006]) {
    const rearDot = new THREE.Mesh(
      new THREE.SphereGeometry(0.0025, 6, 6),
      nexusCyan
    );
    rearDot.position.set(sx, 0.068, -0.011);
    revIronSight.add(rearDot);
  }
  obsidian_magnum.add(revIronSight);

  // Modular Attachments for Obsidian .440 Sidearm
  const revReflex = createHoloSight(0.066, -0.06);
  obsidian_magnum.add(revReflex);

  const revSuppressor = new THREE.Group();
  const revSuppBody = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.14, 12), barrelSteel);
  revSuppBody.rotation.x = Math.PI / 2;
  revSuppBody.position.set(0, 0.034, -0.38);
  revSuppressor.add(revSuppBody);
  const revSuppBand = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.009, 12), nexusCyan);
  revSuppBand.rotation.x = Math.PI / 2;
  revSuppBand.position.set(0, 0.034, -0.32);
  revSuppressor.add(revSuppBand);
  revSuppressor.visible = false;
  obsidian_magnum.add(revSuppressor);

  const revFluted = new THREE.Group();
  const revComp = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.048, 0.075), alloyLight);
  revComp.position.set(0, 0.032, -0.34);
  revFluted.add(revComp);
  revFluted.visible = false;
  obsidian_magnum.add(revFluted);

  const revExtMag = new THREE.Group();
  const revDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.074, 14), titaniumMat);
  revDrum.rotation.x = Math.PI / 2;
  revDrum.position.set(0, 0.03, -0.088);
  revExtMag.add(revDrum);
  revExtMag.visible = false;
  obsidian_magnum.add(revExtMag);

  const revFastMag = new THREE.Group();
  const revLoaderRing = new THREE.Mesh(new THREE.TorusGeometry(0.031, 0.004, 6, 12), nexusCyan);
  revLoaderRing.position.set(0, 0.03, -0.05);
  revFastMag.add(revLoaderRing);
  revFastMag.visible = false;
  obsidian_magnum.add(revFastMag);

  obsidian_magnum.userData.attachmentNodes = {
    pistol_scope_4x: revReflex,
    reflex_holo: revReflex,
    suppressor_ti: revSuppressor,
    fluted_barrel: revFluted,
    ext_mag: revExtMag,
    fast_mag: revFastMag,
  };
  obsidian_magnum.userData.ironSightNode = revIronSight;
  obsidian_magnum.userData.reloadRig = { cylGroup: revolverCylGroup, drum: revDrum };

  const revFrontBlade = new THREE.Mesh(
    new THREE.BoxGeometry(0.006, 0.014, 0.022),
    metalDark
  );
  revFrontBlade.position.set(0, 0.064, -0.292);
  obsidian_magnum.add(revFrontBlade);

  const frontBladeGlow = new THREE.Mesh(
    new THREE.BoxGeometry(0.007, 0.004, 0.018),
    nexusCyan
  );
  frontBladeGlow.position.set(0, 0.072, -0.292);
  obsidian_magnum.add(frontBladeGlow);

  // 5. Tactical Sci-Fi Recon Binoculars (Olive-titanium armored chassis, octagonal bezels, telemetry bridge & etched HUD optics)
  const binoculars = new THREE.Group();

  const binoArmorOlive = new THREE.MeshStandardMaterial({
    color: 0x5c6458,
    metalness: 0.48,
    roughness: 0.46,
    flatShading: true,
  });
  const binoBezelDark = new THREE.MeshStandardMaterial({
    color: 0x22272f,
    metalness: 0.62,
    roughness: 0.38,
    flatShading: true,
  });
  const binoGripMat = new THREE.MeshStandardMaterial({
    color: 0x161a20,
    metalness: 0.14,
    roughness: 0.88,
    flatShading: true,
  });

  // Procedural Cyan HUD Reticle Glass Texture for objective & ocular lenses
  const lensCanvas = document.createElement('canvas');
  lensCanvas.width = 128;
  lensCanvas.height = 128;
  const lCtx = lensCanvas.getContext('2d')!;
  const lGrad = lCtx.createRadialGradient(64, 64, 6, 64, 64, 60);
  lGrad.addColorStop(0, '#0b2f3d');
  lGrad.addColorStop(0.55, '#071b27');
  lGrad.addColorStop(1, '#040a10');
  lCtx.fillStyle = lGrad;
  lCtx.fillRect(0, 0, 128, 128);
  // Subtle glass reflection diagonal glint
  lCtx.fillStyle = 'rgba(130, 235, 255, 0.16)';
  lCtx.beginPath();
  lCtx.ellipse(46, 44, 24, 11, -0.55, 0, Math.PI * 2);
  lCtx.fill();
  // Cyan concentric HUD reticle arcs & cardinal crosshair ticks
  lCtx.strokeStyle = 'rgba(82, 242, 255, 0.88)';
  lCtx.lineWidth = 2.2;
  for (let q = 0; q < 4; q++) {
    const a0 = q * Math.PI * 0.5 + 0.16;
    const a1 = (q + 1) * Math.PI * 0.5 - 0.16;
    lCtx.beginPath();
    lCtx.arc(64, 64, 38, a0, a1);
    lCtx.stroke();
  }
  lCtx.lineWidth = 1.6;
  lCtx.beginPath();
  lCtx.arc(64, 64, 24, 0.25, Math.PI * 1.25);
  lCtx.stroke();
  lCtx.beginPath();
  lCtx.moveTo(64, 14); lCtx.lineTo(64, 32);
  lCtx.moveTo(64, 96); lCtx.lineTo(64, 114);
  lCtx.moveTo(14, 64); lCtx.lineTo(32, 64);
  lCtx.moveTo(96, 64); lCtx.lineTo(114, 64);
  lCtx.stroke();
  const lensTex = new THREE.CanvasTexture(lensCanvas);
  lensTex.colorSpace = THREE.SRGBColorSpace;
  const binoLensMat = new THREE.MeshStandardMaterial({
    map: lensTex,
    emissive: 0x38d8f5,
    emissiveMap: lensTex,
    emissiveIntensity: 0.78,
    roughness: 0.12,
    metalness: 0.25,
  });

  // Procedural Top Bridge Telemetry LCD Display Texture
  const lcdCanvas = document.createElement('canvas');
  lcdCanvas.width = 96;
  lcdCanvas.height = 64;
  const dCtx = lcdCanvas.getContext('2d')!;
  dCtx.fillStyle = '#071b24';
  dCtx.fillRect(0, 0, 96, 64);
  dCtx.strokeStyle = '#52f2ff';
  dCtx.lineWidth = 2;
  dCtx.strokeRect(3, 3, 90, 58);
  dCtx.beginPath();
  dCtx.arc(34, 32, 16, 0, Math.PI * 2);
  dCtx.stroke();
  dCtx.beginPath();
  dCtx.arc(34, 32, 7, 0, Math.PI * 2);
  dCtx.stroke();
  dCtx.fillStyle = '#52f2ff';
  dCtx.fillRect(60, 14, 24, 5);
  dCtx.fillRect(60, 26, 18, 4);
  dCtx.fillRect(60, 36, 22, 4);
  dCtx.fillRect(60, 46, 14, 4);
  const lcdTex = new THREE.CanvasTexture(lcdCanvas);
  lcdTex.colorSpace = THREE.SRGBColorSpace;
  const binoLcdMat = new THREE.MeshBasicMaterial({ map: lcdTex });

  // Slightly angle binoculars inward toward center view when carried in FPS
  const binoBody = new THREE.Group();
  binoBody.rotation.set(0.06, 0.26, -0.05);
  binoculars.add(binoBody);

  // Twin armored barrels, octagonal front shrouds, etched HUD glass, laser pods, grips & rear eyecups
  for (const s of [-0.054, 0.054]) {
    const barrelGroup = new THREE.Group();
    barrelGroup.position.set(s, 0, 0);
    binoBody.add(barrelGroup);

    // Main armored olive housing block
    const housing = new THREE.Mesh(
      new THREE.BoxGeometry(0.072, 0.07, 0.155),
      binoArmorOlive
    );
    housing.position.set(0, 0, -0.045);
    barrelGroup.add(housing);

    // Textured dark rubberized grip pad wrapping outer side flank
    const outerSide = Math.sign(s);
    const gripPad = new THREE.Mesh(
      new THREE.BoxGeometry(0.008, 0.048, 0.115),
      binoGripMat
    );
    gripPad.position.set(outerSide * 0.036, 0.002, -0.042);
    barrelGroup.add(gripPad);

    // Armored cooling/grip ribs + side strap loops
    for (let r = 0; r < 5; r++) {
      const rib = new THREE.Mesh(
        new THREE.BoxGeometry(0.006, 0.014, 0.009),
        binoBezelDark
      );
      rib.position.set(outerSide * 0.038, -0.016, -0.088 + r * 0.02);
      barrelGroup.add(rib);
    }
    const strapLoop = new THREE.Mesh(
      new THREE.BoxGeometry(0.01, 0.012, 0.034),
      binoGripMat
    );
    strapLoop.position.set(outerSide * 0.041, -0.004, -0.05);
    barrelGroup.add(strapLoop);

    // Chamfered 8-sided (octagonal) dark front objective shroud
    const octShroud = new THREE.Mesh(
      new THREE.CylinderGeometry(0.042, 0.042, 0.042, 8),
      binoBezelDark
    );
    octShroud.rotation.x = Math.PI / 2;
    octShroud.rotation.y = Math.PI / 8;
    octShroud.position.set(0, 0, -0.138);
    barrelGroup.add(octShroud);

    // Recessed inner lens collar & glowing cyan HUD reticle glass
    const lensGlass = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.032, 0.008, 16),
      binoLensMat
    );
    lensGlass.rotation.x = Math.PI / 2;
    lensGlass.position.set(0, 0, -0.156);
    barrelGroup.add(lensGlass);

    // Underslung mini laser/IR emitter lens pod + cyan indicator LED
    const subPod = new THREE.Mesh(
      new THREE.CylinderGeometry(0.014, 0.015, 0.024, 8),
      binoBezelDark
    );
    subPod.rotation.x = Math.PI / 2;
    subPod.position.set(-outerSide * 0.012, -0.042, -0.132);
    barrelGroup.add(subPod);

    const subLens = new THREE.Mesh(
      new THREE.CylinderGeometry(0.01, 0.01, 0.006, 12),
      binoLensMat
    );
    subLens.rotation.x = Math.PI / 2;
    subLens.position.set(-outerSide * 0.012, -0.042, -0.143);
    barrelGroup.add(subLens);

    const subLed = new THREE.Mesh(
      new THREE.BoxGeometry(0.004, 0.004, 0.004),
      glowCyan
    );
    subLed.position.set(-outerSide * 0.026, -0.043, -0.138);
    barrelGroup.add(subLed);

    // Rear ocular housing collar + stepped rubber eyecup facing player (+Z)
    const ocularRing = new THREE.Mesh(
      new THREE.CylinderGeometry(0.026, 0.029, 0.024, 12),
      binoBezelDark
    );
    ocularRing.rotation.x = Math.PI / 2;
    ocularRing.position.set(0, 0.002, 0.044);
    barrelGroup.add(ocularRing);

    const eyecup = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.022, 0.028, 12),
      binoGripMat
    );
    eyecup.rotation.x = Math.PI / 2;
    eyecup.position.set(0, 0.002, 0.068);
    barrelGroup.add(eyecup);

    const rearGlass = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.018, 0.005, 12),
      binoLensMat
    );
    rearGlass.rotation.x = Math.PI / 2;
    rearGlass.position.set(0, 0.002, 0.08);
    barrelGroup.add(rearGlass);
  }

  // Center armored bridge deck connecting both barrels
  const bridgeMain = new THREE.Mesh(
    new THREE.BoxGeometry(0.056, 0.036, 0.138),
    binoArmorOlive
  );
  bridgeMain.position.set(0, 0.012, -0.042);
  binoBody.add(bridgeMain);

  // Rotary knurled focus dial on top bridge
  const focusDial = new THREE.Mesh(
    new THREE.CylinderGeometry(0.017, 0.018, 0.01, 14),
    binoBezelDark
  );
  focusDial.position.set(0, 0.033, -0.022);
  binoBody.add(focusDial);

  const dialRing = new THREE.Mesh(
    new THREE.CylinderGeometry(0.012, 0.012, 0.011, 12),
    nexusCyan
  );
  dialRing.position.set(0, 0.0335, -0.022);
  binoBody.add(dialRing);

  // Top bridge telemetry LCD screen facing up-back toward player
  const lcdBezel = new THREE.Mesh(
    new THREE.BoxGeometry(0.038, 0.008, 0.03),
    binoBezelDark
  );
  lcdBezel.position.set(0, 0.032, 0.012);
  binoBody.add(lcdBezel);

  const lcdScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.032, 0.022),
    binoLcdMat
  );
  lcdScreen.rotation.x = -Math.PI / 2;
  lcdScreen.position.set(0, 0.037, 0.012);
  binoBody.add(lcdScreen);

  // Twin armored conduit cables along left & right top grooves
  for (const cx of [-0.024, 0.024]) {
    const cable = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0032, 0.0032, 0.115, 6),
      binoGripMat
    );
    cable.rotation.x = Math.PI / 2;
    cable.position.set(cx, 0.031, -0.045);
    binoBody.add(cable);
  }

  // Front center laser-rangefinder micro-pod + tiny cyan digital screen
  const rangePod = new THREE.Mesh(
    new THREE.BoxGeometry(0.04, 0.022, 0.026),
    binoBezelDark
  );
  rangePod.position.set(0, 0.016, -0.12);
  binoBody.add(rangePod);

  const rangeLens = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0075, 0.0075, 0.008, 10),
    binoLensMat
  );
  rangeLens.rotation.x = Math.PI / 2;
  rangeLens.position.set(-0.009, 0.016, -0.132);
  binoBody.add(rangeLens);

  const rangeScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.014, 0.01),
    binoLcdMat
  );
  rangeScreen.rotation.y = Math.PI;
  rangeScreen.position.set(0.008, 0.016, -0.134);
  binoBody.add(rangeScreen);

  // Helper: beveled extruded weapon side profile (shape X = -Z forward, shape Y = +Y up, centered along X width)
  const makeBeveledMesh = (
    shape: THREE.Shape,
    width: number,
    mat: THREE.Material,
    bevel = 0.0045
  ): THREE.Mesh => {
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: width,
      bevelEnabled: true,
      bevelSegments: 2,
      steps: 1,
      bevelSize: bevel,
      bevelThickness: bevel,
    });
    geo.translate(0, 0, -width * 0.5);
    geo.rotateY(Math.PI / 2); // Maps shape +X -> world -Z (forward along barrel!)
    return new THREE.Mesh(geo, mat);
  };

  // --- 5. PHANTOM-X TACTICAL CROSSBOW (sculpted beveled skeletonized stock, curved carbon limbs, cyan rail slits, cams & broadhead bolt) ---
  const phantom_crossbow = new THREE.Group();
  const xbCarbon = new THREE.MeshStandardMaterial({ color: 0x1d2229, roughness: 0.56, metalness: 0.36 });
  const xbTitan = new THREE.MeshStandardMaterial({ color: 0x737d8b, roughness: 0.3, metalness: 0.84 });
  const xbDark = new THREE.MeshStandardMaterial({ color: 0x13171c, roughness: 0.82, metalness: 0.14 });
  const xbCyan = new THREE.MeshBasicMaterial({ color: 0x67e8f9 });
  const xbStringMat = new THREE.MeshBasicMaterial({ color: 0xc8d4e0 });

  // Skeletonized carbon/titanium buttstock + cheek riser + recoil pad
  const xbButt = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.132, 0.036), xbDark);
  xbButt.position.set(0, -0.024, 0.44);
  phantom_crossbow.add(xbButt);
  const xbButtFrame = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.118, 0.024), xbTitan);
  xbButtFrame.position.set(0, -0.024, 0.415);
  phantom_crossbow.add(xbButtFrame);
  const xbStockTop = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.026, 0.28), xbCarbon);
  xbStockTop.position.set(0, 0.022, 0.28);
  phantom_crossbow.add(xbStockTop);
  const xbCheek = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.024, 0.15), xbCarbon);
  xbCheek.position.set(0, 0.046, 0.31);
  phantom_crossbow.add(xbCheek);
  const xbStockBot = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.022, 0.26), xbCarbon);
  xbStockBot.position.set(0, -0.072, 0.29);
  xbStockBot.rotation.x = -0.22;
  phantom_crossbow.add(xbStockBot);
  const xbStockDiag = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.022, 0.16), xbCarbon);
  xbStockDiag.position.set(0, -0.095, 0.18);
  xbStockDiag.rotation.x = 0.7;
  phantom_crossbow.add(xbStockDiag);

  // Sculpted beveled skeletonized pistol grip & ergonomic contoured backstrap
  const xbGripShape = new THREE.Shape();
  xbGripShape.moveTo(-0.145, -0.02);
  xbGripShape.lineTo(-0.088, -0.02);
  xbGripShape.quadraticCurveTo(-0.095, -0.08, -0.11, -0.145);
  xbGripShape.lineTo(-0.165, -0.15);
  xbGripShape.quadraticCurveTo(-0.155, -0.08, -0.145, -0.02);
  xbGripShape.closePath();
  phantom_crossbow.add(makeBeveledMesh(xbGripShape, 0.036, xbCarbon, 0.005));

  const xbGuard = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.04, 0.075), xbTitan);
  xbGuard.position.set(0, -0.056, 0.05);
  phantom_crossbow.add(xbGuard);
  const xbForegrip = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.064, 0.092), xbCarbon);
  xbForegrip.position.set(0, -0.038, -0.14);
  xbForegrip.rotation.x = 0.42;
  phantom_crossbow.add(xbForegrip);

  // Machined titanium/carbon rail receiver with 6 glowing cyan segmented LED vents on both flanks
  const xbBody = new THREE.Mesh(new THREE.BoxGeometry(0.054, 0.056, 0.54), xbCarbon);
  xbBody.position.set(0, 0.012, -0.13);
  phantom_crossbow.add(xbBody);
  const xbRail = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.016, 0.58), xbTitan);
  xbRail.position.set(0, 0.044, -0.14);
  phantom_crossbow.add(xbRail);
  for (const side of [-1, 1]) {
    for (let vi = 0; vi < 6; vi++) {
      const vent = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.009, 0.044), xbCyan);
      vent.position.set(side * 0.029, 0.02, 0.04 - vi * 0.068);
      phantom_crossbow.add(vent);
    }
  }

  // Bare slotted Picatinny scope rail above trigger latch (swappable optic mount!)
  const xbScopeRail = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.014, 0.2), xbTitan);
  xbScopeRail.position.set(0, 0.068, 0.02);
  phantom_crossbow.add(xbScopeRail);
  for (let ri = 0; ri < 6; ri++) {
    const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.006, 0.012), xbDark);
    tooth.position.set(0, 0.076, 0.095 - ri * 0.03);
    phantom_crossbow.add(tooth);
  }

  // Crisp default iron sights (auto-hidden when red dot / holo optic is equipped)
  const xbIron = new THREE.Group();
  for (const sx of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.026, 0.014), xbTitan);
    ear.position.set(sx * 0.016, 0.088, 0.09);
    xbIron.add(ear);
  }
  const xbFrontPost = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.024, 0.01), xbDark);
  xbFrontPost.position.set(0, 0.084, -0.4);
  xbIron.add(xbFrontPost);
  const xbFrontDot = new THREE.Mesh(new THREE.SphereGeometry(0.004, 6, 6), xbCyan);
  xbFrontDot.position.set(0, 0.096, -0.396);
  xbIron.add(xbFrontDot);
  phantom_crossbow.add(xbIron);
  phantom_crossbow.userData.ironSightNode = xbIron;

  // Heavy split-limb front prod housing with curved twin carbon limbs, titanium clamps, glowing cyan strips & dual string-stops
  const xbProd = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.062, 0.088), xbTitan);
  xbProd.position.set(0, 0.022, -0.4);
  phantom_crossbow.add(xbProd);
  for (const side of [-1, 1]) {
    // Upper & lower CURVED split carbon bow limbs sweeping smoothly back to cam pulley
    for (const ly of [-0.018, 0.028]) {
      const lCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.06, ly, -0.4),
        new THREE.Vector3(side * 0.21, ly, -0.37),
        new THREE.Vector3(side * 0.32, ly * 0.3 + 0.004, -0.23),
      ]);
      const limb = new THREE.Mesh(new THREE.TubeGeometry(lCurve, 14, 0.012, 8, false), xbCarbon);
      phantom_crossbow.add(limb);
      const lLedCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.08, ly + 0.009, -0.395),
        new THREE.Vector3(side * 0.2, ly + 0.008, -0.368),
        new THREE.Vector3(side * 0.29, ly * 0.4 + 0.009, -0.27),
      ]);
      phantom_crossbow.add(new THREE.Mesh(new THREE.TubeGeometry(lLedCurve, 10, 0.0038, 6, false), xbCyan));
    }
    // Titanium limb clamp collar
    const clamp = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.072, 0.048), xbTitan);
    clamp.position.set(side * 0.12, 0.005, -0.36);
    clamp.rotation.y = side * -0.32;
    phantom_crossbow.add(clamp);

    // String-stop suppressor rod with glowing cyan ring
    const stop = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.011, 0.13, 8), xbDark);
    stop.rotation.x = Math.PI / 2;
    stop.position.set(side * 0.056, 0.028, -0.32);
    phantom_crossbow.add(stop);
    const stopRing = new THREE.Mesh(new THREE.TorusGeometry(0.011, 0.003, 6, 12), xbCyan);
    stopRing.position.set(side * 0.056, 0.028, -0.29);
    phantom_crossbow.add(stopRing);

    // Large skeletonized cam pulley
    const cam = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.046, 0.024, 16), xbTitan);
    cam.position.set(side * 0.32, 0.006, -0.23);
    phantom_crossbow.add(cam);
    const camInner = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.028, 12), xbDark);
    camInner.position.set(side * 0.32, 0.006, -0.23);
    phantom_crossbow.add(camInner);
    const camGlow = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.004, 6, 16), xbCyan);
    camGlow.rotation.x = Math.PI / 2;
    camGlow.position.set(side * 0.32, 0.02, -0.23);
    phantom_crossbow.add(camGlow);

    // Drawn bowstring half sweeping back to trigger latch
    const str = new THREE.Mesh(new THREE.CylinderGeometry(0.0028, 0.0028, 0.42, 6), xbStringMat);
    str.rotation.z = Math.PI / 2;
    str.rotation.y = side * 0.62;
    str.position.set(side * 0.16, 0.05, -0.1);
    phantom_crossbow.add(str);
    if (side < 0) phantom_crossbow.userData.xbStringLeft = str;
    else phantom_crossbow.userData.xbStringRight = str;
  }

  // Wide faceted front foot stirrup loop
  const stL = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.014, 0.12), xbTitan);
  stL.position.set(-0.068, 0.018, -0.49);
  phantom_crossbow.add(stL);
  const stR = stL.clone();
  stR.position.x = 0.068;
  phantom_crossbow.add(stR);
  const stFront = new THREE.Mesh(new THREE.BoxGeometry(0.148, 0.014, 0.016), xbTitan);
  stFront.position.set(0, 0.018, -0.55);
  phantom_crossbow.add(stFront);

  // Loaded carbon bolt grouped for multi-stage reload drop-in animation
  const xbBoltGroup = new THREE.Group();
  const boltShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.56, 8), xbDark);
  boltShaft.rotation.x = Math.PI / 2;
  boltShaft.position.set(0, 0.055, -0.21);
  xbBoltGroup.add(boltShaft);
  const boltTip = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.068, 3), xbCyan);
  boltTip.rotation.x = -Math.PI / 2;
  boltTip.position.set(0, 0.055, -0.5);
  xbBoltGroup.add(boltTip);
  for (let fi = 0; fi < 3; fi++) {
    const fletch = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.02, 0.06), xbCyan);
    fletch.position.set(0, 0.055, 0.01);
    fletch.rotation.z = (fi / 3) * Math.PI * 2;
    xbBoltGroup.add(fletch);
  }
  phantom_crossbow.add(xbBoltGroup);
  phantom_crossbow.userData.xbBoltGroup = xbBoltGroup;

  phantom_crossbow.position.set(0, 0, 0);

  // --- 6. DUSTWIND .357 MAGNUM (tactical gunmetal/carbon shroud, ported barrel, dual Picatinny rails, cyan accents, 6-chamber cylinder) ---
  const dustwind_revolver = new THREE.Group();
  const revTitan = new THREE.MeshStandardMaterial({ color: 0x5c6674, roughness: 0.34, metalness: 0.82 });
  const revDark = new THREE.MeshStandardMaterial({ color: 0x262c34, roughness: 0.44, metalness: 0.72 });
  const revCarbon = new THREE.MeshStandardMaterial({ color: 0x1a1e24, roughness: 0.62, metalness: 0.32 });
  const revBrass = new THREE.MeshStandardMaterial({ color: 0xc59a47, roughness: 0.3, metalness: 0.85 });
  const revCyan = new THREE.MeshBasicMaterial({ color: 0x67e8f9 });

  // Sculpted beveled ergonomic revolver grip with finger grooves & curved backstrap
  const rGripShape = new THREE.Shape();
  rGripShape.moveTo(-0.1, 0.015);
  rGripShape.lineTo(-0.048, -0.025);
  rGripShape.quadraticCurveTo(-0.068, -0.055, -0.065, -0.08);
  rGripShape.quadraticCurveTo(-0.08, -0.105, -0.075, -0.13);
  rGripShape.quadraticCurveTo(-0.092, -0.15, -0.098, -0.165);
  rGripShape.lineTo(-0.162, -0.158);
  rGripShape.quadraticCurveTo(-0.145, -0.08, -0.118, 0.015);
  rGripShape.closePath();
  dustwind_revolver.add(makeBeveledMesh(rGripShape, 0.036, revCarbon, 0.006));
  const revButt = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.014, 0.068), revTitan);
  revButt.position.set(0, -0.164, 0.13);
  revButt.rotation.x = 0.22;
  dustwind_revolver.add(revButt);

  // Heavy machined tactical frame, crane yoke & twin cyan charge slits
  const revFrameBot = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.032, 0.165), revTitan);
  revFrameBot.position.set(0, -0.025, -0.01);
  dustwind_revolver.add(revFrameBot);
  const revFrameTop = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.024, 0.18), revTitan);
  revFrameTop.position.set(0, 0.056, -0.005);
  dustwind_revolver.add(revFrameTop);
  const revFrameRear = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.09, 0.044), revTitan);
  revFrameRear.position.set(0, 0.016, 0.068);
  dustwind_revolver.add(revFrameRear);
  for (const sx of [-1, 1]) {
    for (const yz of [0.008, 0.024]) {
      const yLed = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.009, 0.007), revCyan);
      yLed.position.set(sx * 0.026, yz, -0.068);
      dustwind_revolver.add(yLed);
    }
  }

  // Fluted 6-chamber revolving cylinder with recessed brass rims & subtle cyan timing ticks
  const dwCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.084, 14), revDark);
  dwCyl.rotation.x = Math.PI / 2;
  dwCyl.position.set(0, 0.016, -0.005);
  dustwind_revolver.add(dwCyl);
  dustwind_revolver.userData.cylNode = dwCyl;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.0085, 0.0085, 0.087, 8), revBrass);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(Math.sin(a) * 0.02, 0.016 + Math.cos(a) * 0.02, -0.005);
    dustwind_revolver.add(rim);
  }

  // Enclosed steel trigger guard, curved trigger & checkered exposed hammer spur
  const dwGuard = new THREE.Mesh(new THREE.TorusGeometry(0.025, 0.0055, 8, 16), revTitan);
  dwGuard.rotation.y = Math.PI / 2;
  dwGuard.position.set(0, -0.052, 0.042);
  dustwind_revolver.add(dwGuard);
  const revTrig = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.028, 0.01), revDark);
  revTrig.position.set(0, -0.048, 0.044);
  revTrig.rotation.x = 0.25;
  dustwind_revolver.add(revTrig);
  const hammer = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.022, 0.022), revTitan);
  hammer.position.set(0, 0.052, 0.092);
  hammer.rotation.x = -0.92;
  dustwind_revolver.add(hammer);

  // Sculpted beveled compact SNUB-NOSE ported barrel shroud
  const rShroudShape = new THREE.Shape();
  rShroudShape.moveTo(0.075, 0.004);
  rShroudShape.lineTo(0.22, 0.006);
  rShroudShape.lineTo(0.232, 0.022);
  rShroudShape.lineTo(0.228, 0.058);
  rShroudShape.lineTo(0.205, 0.068);
  rShroudShape.lineTo(0.075, 0.068);
  rShroudShape.closePath();
  dustwind_revolver.add(makeBeveledMesh(rShroudShape, 0.038, revTitan, 0.0045));
  for (const sx of [-1, 1]) {
    const sLed = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.006, 0.026), revCyan);
    sLed.position.set(sx * 0.024, 0.038, -0.105);
    dustwind_revolver.add(sLed);
    // Micro glowing cyan charge bar strip above trigger guard
    const cStrip = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.005, 0.038), revCyan);
    cStrip.position.set(sx * 0.025, -0.022, 0.048);
    dustwind_revolver.add(cStrip);
    // 3 compact angled muzzle vent ports near snub tip
    for (let pi = 0; pi < 3; pi++) {
      const port = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.018, 0.009), revCarbon);
      port.position.set(sx * 0.024, 0.035, -0.175 - pi * 0.016);
      port.rotation.x = 0.38;
      dustwind_revolver.add(port);
    }
  }
  // Inner snub bore muzzle
  const revBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.16, 10), revDark);
  revBarrel.rotation.x = Math.PI / 2;
  revBarrel.position.set(0, 0.04, -0.155);
  dustwind_revolver.add(revBarrel);

  // Compact 3-tooth under-barrel rail
  const botRail = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.008, 0.09), revDark);
  botRail.position.set(0, -0.001, -0.175);
  dustwind_revolver.add(botRail);
  for (let ri = 0; ri < 3; ri++) {
    const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.005, 0.01), revTitan);
    tooth.position.set(0, -0.006, -0.145 - ri * 0.026);
    dustwind_revolver.add(tooth);
  }

  // Snub front blade sight removed from body (lives cleanly inside ironSightNode below!)

  dustwind_revolver.position.set(0, 0, 0);

  // --- 7. IRONCLAD 12G TACTICAL PUMP SHOTGUN (skeletonized stock, vented heat shroud, ribbed carbon pump, cyan LED accents, ported muzzle brake) ---
  const ironclad_12g = new THREE.Group();
  const sgTitan = new THREE.MeshStandardMaterial({ color: 0x626c7a, roughness: 0.34, metalness: 0.82 });
  const sgDark = new THREE.MeshStandardMaterial({ color: 0x222830, roughness: 0.46, metalness: 0.7 });
  const sgCarbon = new THREE.MeshStandardMaterial({ color: 0x171b21, roughness: 0.64, metalness: 0.32 });
  const sgCyan = new THREE.MeshBasicMaterial({ color: 0x67e8f9 });

  // Skeletonized tactical buttstock + buffer tube + carbon cheek riser + recoil pad
  const sgTubeStock = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.14, 10), sgDark);
  sgTubeStock.rotation.x = Math.PI / 2;
  sgTubeStock.position.set(0, 0.015, 0.21);
  ironclad_12g.add(sgTubeStock);
  const sgPad = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.132, 0.032), sgCarbon);
  sgPad.position.set(0, -0.018, 0.45);
  ironclad_12g.add(sgPad);
  const sgButtFrame = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.12, 0.022), sgTitan);
  sgButtFrame.position.set(0, -0.018, 0.428);
  ironclad_12g.add(sgButtFrame);
  const sgStockTop = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.024, 0.22), sgTitan);
  sgStockTop.position.set(0, 0.022, 0.32);
  ironclad_12g.add(sgStockTop);
  const sgCheek = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.022, 0.13), sgCarbon);
  sgCheek.position.set(0, 0.042, 0.35);
  ironclad_12g.add(sgCheek);
  const sgStockBot = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.02, 0.21), sgTitan);
  sgStockBot.position.set(0, -0.055, 0.33);
  sgStockBot.rotation.x = -0.34;
  ironclad_12g.add(sgStockBot);

  // Sculpted beveled ergonomic shotgun pistol grip & curved angular receiver
  const sgGripShape = new THREE.Shape();
  sgGripShape.moveTo(-0.14, -0.02);
  sgGripShape.lineTo(-0.082, -0.02);
  sgGripShape.quadraticCurveTo(-0.092, -0.085, -0.106, -0.148);
  sgGripShape.lineTo(-0.16, -0.154);
  sgGripShape.quadraticCurveTo(-0.152, -0.08, -0.14, -0.02);
  sgGripShape.closePath();
  ironclad_12g.add(makeBeveledMesh(sgGripShape, 0.036, sgCarbon, 0.005));
  const sgTrigGuard = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.038, 0.072), sgTitan);
  sgTrigGuard.position.set(0, -0.048, 0.045);
  ironclad_12g.add(sgTrigGuard);

  // Beveled angular machined receiver + ejection port + glowing cyan slits + bare slotted Picatinny rail
  const sgRecvShape = new THREE.Shape();
  sgRecvShape.moveTo(-0.145, -0.03);
  sgRecvShape.lineTo(0.135, -0.03);
  sgRecvShape.lineTo(0.145, 0.015);
  sgRecvShape.lineTo(0.135, 0.062);
  sgRecvShape.lineTo(-0.12, 0.062);
  sgRecvShape.lineTo(-0.152, 0.03);
  sgRecvShape.closePath();
  ironclad_12g.add(makeBeveledMesh(sgRecvShape, 0.054, sgTitan, 0.005));
  const sgPort = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.028, 0.105), sgCarbon);
  sgPort.position.set(0.032, 0.032, -0.02);
  ironclad_12g.add(sgPort);
  for (const sx of [-1, 1]) {
    const portLed = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.007, 0.095), sgCyan);
    portLed.position.set(sx * 0.033, 0.016, -0.025);
    ironclad_12g.add(portLed);
    const loadLed = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.006, 0.055), sgCyan);
    loadLed.position.set(sx * 0.033, -0.025, 0.03);
    ironclad_12g.add(loadLed);
  }
  const sgRailBase = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.01, 0.24), sgDark);
  sgRailBase.position.set(0, 0.066, 0.0);
  ironclad_12g.add(sgRailBase);
  for (let ri = 0; ri < 7; ri++) {
    const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.006, 0.014), sgTitan);
    tooth.position.set(0, 0.072, 0.095 - ri * 0.031);
    ironclad_12g.add(tooth);
  }

  // Long ventilated barrel heat shroud (slots on both sides) + inner heavy steel barrel + ported choke brake
  const sgShroud = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.052, 0.52), sgDark);
  sgShroud.position.set(0, 0.04, -0.4);
  ironclad_12g.add(sgShroud);
  for (const sx of [-1, 1]) {
    for (let si = 0; si < 5; si++) {
      const slot = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.012, 0.062), sgCarbon);
      slot.position.set(sx * 0.025, 0.046, -0.22 - si * 0.088);
      ironclad_12g.add(slot);
    }
    const barLed = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.016, 0.008), sgCyan);
    barLed.position.set(sx * 0.026, 0.038, -0.15);
    ironclad_12g.add(barLed);
  }
  const sgBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.023, 0.58, 12), sgTitan);
  sgBarrel.rotation.x = Math.PI / 2;
  sgBarrel.position.set(0, 0.042, -0.43);
  ironclad_12g.add(sgBarrel);
  const sgBrake = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.024, 0.095, 12), sgDark);
  sgBrake.rotation.x = Math.PI / 2;
  sgBrake.position.set(0, 0.042, -0.74);
  ironclad_12g.add(sgBrake);
  for (let pi = 0; pi < 2; pi++) {
    const port = new THREE.Mesh(new THREE.BoxGeometry(0.053, 0.016, 0.02), sgCarbon);
    port.position.set(0, 0.042, -0.725 - pi * 0.032);
    ironclad_12g.add(port);
  }

  // Under-barrel tubular magazine with knurled end cap
  const sgTube = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.52, 12), sgDark);
  sgTube.rotation.x = Math.PI / 2;
  sgTube.position.set(0, -0.006, -0.39);
  ironclad_12g.add(sgTube);
  const sgTubeCap = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.038, 12), sgTitan);
  sgTubeCap.rotation.x = Math.PI / 2;
  sgTubeCap.position.set(0, -0.006, -0.66);
  ironclad_12g.add(sgTubeCap);

  // Chunky ribbed carbon-fiber pump forend with glowing cyan LED side bar
  const sgPump = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.072, 0.24), sgCarbon);
  sgPump.position.set(0, -0.012, -0.39);
  ironclad_12g.add(sgPump);
  ironclad_12g.userData.pumpNode = sgPump;
  for (let ri = -4; ri <= 4; ri++) {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.056, 0.011), sgDark);
    rib.position.set(0, -0.016, -0.39 + ri * 0.024);
    ironclad_12g.add(rib);
  }
  for (const sx of [-1, 1]) {
    const pLed = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.007, 0.12), sgCyan);
    pLed.position.set(sx * 0.036, 0.016, -0.39);
    ironclad_12g.add(pLed);
  }

  // Front raised tactical blade sight with cyan horizontal fiber tip
  const sgFrontPost = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.024, 0.038), sgDark);
  sgFrontPost.position.set(0, 0.074, -0.635);
  ironclad_12g.add(sgFrontPost);
  const sgFrontBar = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.005, 0.032), sgCyan);
  sgFrontBar.position.set(0, 0.088, -0.635);
  ironclad_12g.add(sgFrontBar);

  ironclad_12g.position.set(0, 0, 0);

  // --- 8. TITAN-99 .338 MAG BOLT RIFLE (skeletonized folding chassis, cheek riser, monopod, spiral-fluted barrel, 3-port brake — IRON SIGHTS DEFAULT, NO SCOPE!) ---
  const titan_338 = new THREE.Group();
  const t338Carbon = new THREE.MeshStandardMaterial({ color: 0x20252b, roughness: 0.56, metalness: 0.36 });
  const t338Titan = new THREE.MeshStandardMaterial({ color: 0x767f8d, roughness: 0.3, metalness: 0.84 });
  const t338Dark = new THREE.MeshStandardMaterial({ color: 0x161a20, roughness: 0.82, metalness: 0.16 });
  const t338Steel = new THREE.MeshStandardMaterial({ color: 0x3b424c, roughness: 0.38, metalness: 0.78 });
  const t338Cyan = new THREE.MeshBasicMaterial({ color: 0x67e8f9 });

  // Skeletonized carbon/titanium folding chassis stock with dual-rod cheek riser & rear monopod
  const tPad = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.135, 0.036), t338Dark);
  tPad.position.set(0, -0.028, 0.49);
  titan_338.add(tPad);
  const tButtPlate = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.12, 0.024), t338Titan);
  tButtPlate.position.set(0, -0.028, 0.462);
  titan_338.add(tButtPlate);
  // Skeletonized upper & lower struts + diagonal truss
  const tStockTop = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.024, 0.28), t338Carbon);
  tStockTop.position.set(0, 0.015, 0.33);
  titan_338.add(tStockTop);
  const tStockBot = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.02, 0.22), t338Carbon);
  tStockBot.position.set(0, -0.088, 0.34);
  tStockBot.rotation.x = -0.18;
  titan_338.add(tStockBot);
  const tStockDiag = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.022, 0.16), t338Carbon);
  tStockDiag.position.set(0, -0.09, 0.21);
  tStockDiag.rotation.x = 0.65;
  titan_338.add(tStockDiag);
  const tFoldHinge = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.058, 10), t338Titan);
  tFoldHinge.position.set(0, 0.012, 0.19);
  titan_338.add(tFoldHinge);
  // Adjustable cheek riser resting on dual vertical threaded rods
  const tRiser = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.024, 0.15), t338Carbon);
  tRiser.position.set(0, 0.052, 0.34);
  titan_338.add(tRiser);
  for (const rz of [0.295, 0.385]) {
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.085, 8), t338Titan);
    rod.position.set(0, 0.012, rz);
    titan_338.add(rod);
  }
  // Rear monopod screw leg beneath buttstock
  const tMono = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.07, 8), t338Steel);
  tMono.position.set(0, -0.125, 0.41);
  titan_338.add(tMono);
  const tMonoFoot = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.012, 10), t338Dark);
  tMonoFoot.position.set(0, -0.16, 0.41);
  titan_338.add(tMonoFoot);

  // Sculpted beveled angular .338 receiver + pistol grip silhouette
  const tRecvShape = new THREE.Shape();
  tRecvShape.moveTo(-0.165, -0.03);
  tRecvShape.lineTo(0.115, -0.03);
  tRecvShape.lineTo(0.13, 0.018);
  tRecvShape.lineTo(0.115, 0.06);
  tRecvShape.lineTo(-0.155, 0.06);
  tRecvShape.lineTo(-0.175, 0.022);
  tRecvShape.closePath();
  titan_338.add(makeBeveledMesh(tRecvShape, 0.056, t338Titan, 0.005));
  const tGripShape = new THREE.Shape();
  tGripShape.moveTo(-0.16, -0.025);
  tGripShape.lineTo(-0.105, -0.025);
  tGripShape.quadraticCurveTo(-0.115, -0.09, -0.13, -0.152);
  tGripShape.lineTo(-0.184, -0.158);
  tGripShape.quadraticCurveTo(-0.174, -0.088, -0.16, -0.025);
  tGripShape.closePath();
  titan_338.add(makeBeveledMesh(tGripShape, 0.036, t338Carbon, 0.005));
  const tRecvCore = new THREE.Mesh(new THREE.BoxGeometry(0.066, 0.042, 0.19), t338Carbon);
  tRecvCore.position.set(0, 0.024, 0.02);
  titan_338.add(tRecvCore);
  for (const sx of [-1, 1]) {
    const portLed = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.008, 0.11), t338Cyan);
    portLed.position.set(sx * 0.035, 0.022, 0.01);
    titan_338.add(portLed);
  }
  const tRail = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.012, 0.34), t338Titan);
  tRail.position.set(0, 0.062, -0.02);
  titan_338.add(tRail);
  // Crisp slotted Picatinny scope rail cross-teeth along receiver top
  for (let ri = 0; ri < 11; ri++) {
    const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.007, 0.014), t338Dark);
    tooth.position.set(0, 0.07, 0.13 - ri * 0.03);
    titan_338.add(tooth);
  }
  // Bolt handle sweeping down-right
  const tBoltArm = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.075, 8), t338Steel);
  tBoltArm.position.set(0.045, -0.002, 0.09);
  tBoltArm.rotation.z = 0.72;
  tBoltArm.rotation.x = 0.25;
  titan_338.add(tBoltArm);
  const tBoltKnob = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.032, 10), t338Dark);
  tBoltKnob.position.set(0.072, -0.025, 0.1);
  tBoltKnob.rotation.z = 0.72;
  titan_338.add(tBoltKnob);
  // Angled pistol grip & trigger guard
  const tGrip = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.138, 0.058), t338Carbon);
  tGrip.position.set(0, -0.1, 0.14);
  tGrip.rotation.x = 0.28;
  titan_338.add(tGrip);
  const tGuardTr = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.042, 0.075), t338Steel);
  tGuardTr.position.set(0, -0.058, 0.075);
  titan_338.add(tGuardTr);
  // Heavy detachable .338 box magazine
  const tMag = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.115, 0.11), t338Dark);
  tMag.position.set(0, -0.078, -0.03);
  titan_338.add(tMag);
  titan_338.userData.magNode = tMag;
  titan_338.userData.boltArmNode = tBoltArm;
  titan_338.userData.boltKnobNode = tBoltKnob;

  // Slotted carbon-wrapped M-LOK handguard with folded spring-loaded bipod underneath
  const tGuard = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.064, 0.42), t338Carbon);
  tGuard.position.set(0, 0.014, -0.32);
  titan_338.add(tGuard);
  for (const sx of [-1, 1]) {
    for (let si = 0; si < 3; si++) {
      const slot = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.014, 0.07), t338Dark);
      slot.position.set(sx * 0.029, 0.016, -0.21 - si * 0.1);
      titan_338.add(slot);
    }
    const gLed = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.007, 0.035), t338Cyan);
    gLed.position.set(sx * 0.029, 0.036, -0.135);
    titan_338.add(gLed);
  }
  // Folded bipod legs + twin spring tubes under handguard
  const bipodMount = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.028, 0.055), t338Titan);
  bipodMount.position.set(0, -0.028, -0.4);
  titan_338.add(bipodMount);
  for (const sx of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.0085, 0.0085, 0.22, 8), t338Steel);
    leg.rotation.x = Math.PI / 2;
    leg.position.set(sx * 0.034, -0.04, -0.48);
    titan_338.add(leg);
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.017, 0.018, 10), t338Dark);
    foot.rotation.x = Math.PI / 2;
    foot.position.set(sx * 0.034, -0.04, -0.59);
    titan_338.add(foot);
  }

  // Heavy spiral-fluted barrel (with twisted helical rib rings) + massive 3-port muzzle brake
  const tBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.022, 0.62, 14), t338Steel);
  tBarrel.rotation.x = Math.PI / 2;
  tBarrel.position.set(0, 0.025, -0.62);
  titan_338.add(tBarrel);
  for (let fi = 0; fi < 7; fi++) {
    const flute = new THREE.Mesh(new THREE.TorusGeometry(0.02, 0.0032, 6, 12), t338Dark);
    flute.position.set(0, 0.025, -0.34 - fi * 0.075);
    flute.rotation.x = 0.35;
    flute.rotation.y = fi * 0.55;
    titan_338.add(flute);
  }
  const tBrake = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.038, 0.11), t338Titan);
  tBrake.position.set(0, 0.025, -0.96);
  titan_338.add(tBrake);
  for (let bi = 0; bi < 3; bi++) {
    const port = new THREE.Mesh(new THREE.BoxGeometry(0.049, 0.022, 0.018), t338Dark);
    port.position.set(0, 0.025, -0.925 - bi * 0.032);
    port.rotation.y = 0.12;
    titan_338.add(port);
  }

  titan_338.position.set(0, 0, 0);

  // =========================================================================
  // UNIQUE FUNCTIONAL IRON SIGHTS PER FIREARM (auto-hidden when optic equipped!)
  // =========================================================================
  const iDark = new THREE.MeshStandardMaterial({ color: 0x1a2028, roughness: 0.48, metalness: 0.72 });
  const iSteel = new THREE.MeshStandardMaterial({ color: 0x727e8d, roughness: 0.3, metalness: 0.85 });
  const iBrass = new THREE.MeshStandardMaterial({ color: 0xd9a84c, roughness: 0.28, metalness: 0.88 });
  const iCyan = new THREE.MeshBasicMaterial({ color: 0x67e8f9 });
  const iGreen = new THREE.MeshBasicMaterial({ color: 0x34d399 });
  const iAmber = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });

  // 1. Viper-7 Bolt Rifle — Hooded Ghost-Ring Peep Sight + Protected Front Blade
  if (!viper7.userData.ironSightNode) {
    const vIron = new THREE.Group();
    const peep = new THREE.Mesh(new THREE.TorusGeometry(0.017, 0.004, 8, 18), iDark);
    peep.position.set(0, 0.072, -0.02);
    vIron.add(peep);
    for (const sx of [-1, 1]) {
      const tick = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.003, 0.004), iCyan);
      tick.position.set(sx * 0.023, 0.072, -0.017);
      vIron.add(tick);
    }
    const hood = new THREE.Mesh(new THREE.TorusGeometry(0.018, 0.0035, 6, 14, Math.PI), iSteel);
    hood.position.set(0, 0.068, -0.68);
    vIron.add(hood);
    const fPost = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.022, 0.008), iDark);
    fPost.position.set(0, 0.062, -0.68);
    vIron.add(fPost);
    const fDot = new THREE.Mesh(new THREE.SphereGeometry(0.0036, 6, 6), iCyan);
    fDot.position.set(0, 0.072, -0.676);
    vIron.add(fDot);
    viper7.add(vIron);
    viper7.userData.ironSightNode = vIron;
  }

  // 2. Titan-99 .338 Mag Rifle — Heavy Tactical Flip-Up Square Aperture + Tri-Bar Front Post
  {
    const tIron = new THREE.Group();
    // Rear square flip-up wings + aperture center ring
    for (const sx of [-1, 1]) {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.036, 0.014), iDark);
      wing.position.set(sx * 0.022, 0.076, -0.02);
      tIron.add(wing);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.012, 0.004), iCyan);
      bar.position.set(sx * 0.014, 0.078, -0.013);
      tIron.add(bar);
    }
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.01, 0.026), iSteel);
    base.position.set(0, 0.058, -0.02);
    tIron.add(base);
    // Guarded front tactical post with bright green-cyan fiber tip
    for (const sx of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.032, 0.012), iSteel);
      ear.position.set(sx * 0.016, 0.072, -0.78);
      tIron.add(ear);
    }
    const fPost = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.028, 0.008), iDark);
    fPost.position.set(0, 0.068, -0.78);
    tIron.add(fPost);
    const fTip = new THREE.Mesh(new THREE.SphereGeometry(0.0042, 6, 6), iGreen);
    fTip.position.set(0, 0.08, -0.775);
    tIron.add(fTip);
    titan_338.add(tIron);
    titan_338.userData.ironSightNode = tIron;

    // Attach unique swappable 3D optic & barrel attachment models to weapons
    const buildOpticMesh = (attId: AttachmentId, zPos: number, yBase: number): THREE.Group => {
      const og = new THREE.Group();
      og.position.set(0, yBase, zPos);
      if (attId === 'scope_6x') {
        // Nex-6x Variable Hunting Scope: sleek matte tube, twin rings, low turrets, cyan objective ring
        const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.022, 0.24, 14), iDark);
        tube.rotation.x = Math.PI / 2;
        og.add(tube);
        const obj = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.021, 0.07, 14), iDark);
        obj.rotation.x = Math.PI / 2;
        obj.position.z = -0.13;
        og.add(obj);
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.027, 0.0032, 6, 18), iCyan);
        ring.position.z = -0.163;
        og.add(ring);
        for (const rz of [-0.06, 0.05]) {
          const m = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.034, 0.022), iSteel);
          m.position.set(0, -0.018, rz);
          og.add(m);
        }
      } else if (attId === 'scope_12x16x') {
        // Hyperion 12x-16x Sniper Scope: massive bell, tall tactical turrets & piggyback rangefinder pod
        const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 0.3, 16), iDark);
        tube.rotation.x = Math.PI / 2;
        og.add(tube);
        const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.023, 0.1, 16), iDark);
        bell.rotation.x = Math.PI / 2;
        bell.position.z = -0.175;
        og.add(bell);
        const cRing = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.0038, 8, 20), iCyan);
        cRing.position.z = -0.223;
        og.add(cRing);
        const turretTop = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.028, 12), iSteel);
        turretTop.position.set(0, 0.032, -0.01);
        og.add(turretTop);
        const turretSide = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.026, 12), iSteel);
        turretSide.rotation.z = Math.PI / 2;
        turretSide.position.set(0.03, 0, -0.01);
        og.add(turretSide);
        // Piggyback digital rangefinder pod on top right (matches user's .338 concept!)
        const rfPod = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.024, 0.056), iSteel);
        rfPod.position.set(0.018, 0.044, -0.068);
        og.add(rfPod);
        const rfScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.02, 0.014), iCyan);
        rfScreen.position.set(0.018, 0.044, -0.039);
        og.add(rfScreen);
        for (const rz of [-0.08, 0.06]) {
          const m = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.038, 0.026), iSteel);
          m.position.set(0, -0.02, rz);
          og.add(m);
        }
      } else if (attId === 'pistol_scope_4x') {
        const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, 0.16, 12), iDark);
        tube.rotation.x = Math.PI / 2;
        og.add(tube);
        const cRing = new THREE.Mesh(new THREE.TorusGeometry(0.018, 0.0028, 6, 14), iCyan);
        cRing.position.z = -0.08;
        og.add(cRing);
      } else if (attId === 'red_dot_sight') {
        // Apex Micro Red-Dot Sight: compact open frame + bright red floating dot
        const base = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.014, 0.056), iSteel);
        base.position.y = -0.014;
        og.add(base);
        const frame = new THREE.Mesh(new THREE.TorusGeometry(0.017, 0.0038, 6, 16), iDark);
        frame.position.set(0, 0.01, -0.005);
        og.add(frame);
        const rDot = new THREE.Mesh(
          new THREE.SphereGeometry(0.0035, 6, 6),
          new THREE.MeshBasicMaterial({ color: 0xf43f5e })
        );
        rDot.position.set(0, 0.01, -0.005);
        og.add(rDot);
      } else if (attId === 'holo_sight_pro') {
        // Vanguard Holographic Sight: wide boxy armored window + glowing cyan holo ring
        const hood = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.038, 0.068), iDark);
        hood.position.y = 0.005;
        og.add(hood);
        const glass = new THREE.Mesh(
          new THREE.PlaneGeometry(0.034, 0.026),
          new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.18, side: THREE.DoubleSide })
        );
        glass.position.set(0, 0.008, -0.005);
        og.add(glass);
        const hRing = new THREE.Mesh(new THREE.TorusGeometry(0.009, 0.0014, 6, 16), iCyan);
        hRing.position.set(0, 0.008, -0.004);
        og.add(hRing);
      }
      og.visible = false;
      return og;
    };

    const buildBarrelMesh = (attId: AttachmentId, zPos: number, yPos: number): THREE.Group => {
      const bg = new THREE.Group();
      bg.position.set(0, yPos, zPos);
      if (attId === 'suppressor_ti') {
        const can = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.22, 16), iSteel);
        can.rotation.x = Math.PI / 2;
        bg.add(can);
        const band = new THREE.Mesh(new THREE.TorusGeometry(0.025, 0.003, 6, 16), iCyan);
        band.position.z = 0.08;
        bg.add(band);
      } else if (attId === 'fluted_barrel') {
        const brk = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.044, 0.12), iDark);
        bg.add(brk);
        for (const bx of [-0.028, 0.028]) {
          const trim = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.01, 0.09), iCyan);
          trim.position.x = bx;
          bg.add(trim);
        }
      } else if (attId.startsWith('choke_')) {
        const len = attId === 'choke_full' ? 0.095 : attId === 'choke_modified' ? 0.07 : 0.045;
        const col = attId === 'choke_full' ? iCyan : attId === 'choke_modified' ? iAmber : iBrass;
        const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.025, len, 14), iSteel);
        tube.rotation.x = Math.PI / 2;
        bg.add(tube);
        const stripe = new THREE.Mesh(new THREE.TorusGeometry(0.025, 0.0032, 6, 16), col);
        stripe.position.z = -len * 0.35;
        bg.add(stripe);
      }
      bg.visible = false;
      return bg;
    };

    // Wire unique 3D optics & barrel attachments to Titan-99 .338 Mag Rifle
    const tNodes: Partial<Record<AttachmentId, THREE.Object3D>> = {};
    for (const oId of ['scope_6x', 'scope_12x16x', 'red_dot_sight', 'holo_sight_pro'] as AttachmentId[]) {
      const m = buildOpticMesh(oId, -0.02, 0.098);
      titan_338.add(m);
      tNodes[oId] = m;
    }
    for (const bId of ['suppressor_ti', 'fluted_barrel'] as AttachmentId[]) {
      const m = buildBarrelMesh(bId, -1.04, 0.025);
      titan_338.add(m);
      tNodes[bId] = m;
    }
    titan_338.userData.attachmentNodes = {
      ...(titan_338.userData.attachmentNodes || {}),
      ...tNodes,
    };

    // Wire Red-Dot, Holo & Choke visual attachments to other compatible firearms too
    const extraOpticTargets: [THREE.Group, number, number][] = [
      [viper7, -0.02, 0.092],
      [thumper_carbine, -0.04, 0.088],
      [obsidian_magnum, -0.02, 0.088],
      [dustwind_revolver, -0.02, 0.088],
      [phantom_crossbow, 0.02, 0.092],
    ];
    for (const [grp, zp, yp] of extraOpticTargets) {
      const nodes: Partial<Record<AttachmentId, THREE.Object3D>> = {
        ...(grp.userData.attachmentNodes || {}),
      };
      for (const oId of ['red_dot_sight', 'holo_sight_pro'] as AttachmentId[]) {
        if (!nodes[oId]) {
          const m = buildOpticMesh(oId, zp, yp);
          grp.add(m);
          nodes[oId] = m;
        }
      }
      if (grp === dustwind_revolver || grp === obsidian_magnum) {
        if (!nodes.pistol_scope_4x) {
          const ps = buildOpticMesh('pistol_scope_4x', zp - 0.04, yp + 0.008);
          grp.add(ps);
          nodes.pistol_scope_4x = ps;
        }
      }
      grp.userData.attachmentNodes = nodes;
    }

    // Wire unique visual Barrel Choke tubes onto Ironclad 12G Pump Shotgun
    const sgNodes: Partial<Record<AttachmentId, THREE.Object3D>> = {
      ...(ironclad_12g.userData.attachmentNodes || {}),
    };
    for (const cId of ['choke_improved', 'choke_modified', 'choke_full'] as AttachmentId[]) {
      const m = buildBarrelMesh(cId, -0.75, 0.042);
      ironclad_12g.add(m);
      sgNodes[cId] = m;
    }
    ironclad_12g.userData.attachmentNodes = sgNodes;
  }

  // 3. Krell-45 Lever Carbine — Classic Buckhorn V-Notch + Gleaming Brass Bead
  if (!thumper_carbine.userData.ironSightNode) {
    const kIron = new THREE.Group();
    for (const sx of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.024, 0.01), iDark);
      ear.position.set(sx * 0.014, 0.072, -0.14);
      ear.rotation.z = sx * -0.42;
      kIron.add(ear);
    }
    const fPost = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.022, 0.01), iDark);
    fPost.position.set(0, 0.066, -0.58);
    kIron.add(fPost);
    const brassBead = new THREE.Mesh(new THREE.SphereGeometry(0.0052, 8, 8), iBrass);
    brassBead.position.set(0, 0.076, -0.58);
    kIron.add(brassBead);
    thumper_carbine.add(kIron);
    thumper_carbine.userData.ironSightNode = kIron;
  }

  // 4. Obsidian .440 Sidearm — Square Tactical 3-Dot Combat Sights
  if (!obsidian_magnum.userData.ironSightNode) {
    const oIron = new THREE.Group();
    for (const sx of [-1, 1]) {
      const block = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.022, 0.016), iDark);
      block.position.set(sx * 0.016, 0.074, -0.02);
      oIron.add(block);
      const rDot = new THREE.Mesh(new THREE.SphereGeometry(0.0032, 6, 6), iCyan);
      rDot.position.set(sx * 0.016, 0.076, -0.011);
      oIron.add(rDot);
    }
    const fPost = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.022, 0.014), iDark);
    fPost.position.set(0, 0.072, -0.36);
    oIron.add(fPost);
    const fDot = new THREE.Mesh(new THREE.SphereGeometry(0.0038, 6, 6), iGreen);
    fDot.position.set(0, 0.078, -0.352);
    oIron.add(fDot);
    obsidian_magnum.add(oIron);
    obsidian_magnum.userData.ironSightNode = oIron;
  }

  // 5. Dustwind .357 Snub — Wide Unobstructed Tactical 3-Dot Notch Sight Picture ([•]  ▲  [•])
  {
    const dIron = new THREE.Group();
    for (const sx of [-1, 1]) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(0.009, 0.018, 0.016), iSteel);
      wall.position.set(sx * 0.018, 0.076, 0.052);
      dIron.add(wall);
      const rDot = new THREE.Mesh(new THREE.SphereGeometry(0.0028, 8, 8), iCyan);
      rDot.position.set(sx * 0.018, 0.078, 0.06);
      dIron.add(rDot);
    }
    const fBlade = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.02, 0.014), iDark);
    fBlade.position.set(0, 0.072, -0.21);
    dIron.add(fBlade);
    const fDot = new THREE.Mesh(new THREE.SphereGeometry(0.0034, 8, 8), iGreen);
    fDot.position.set(0, 0.08, -0.203);
    dIron.add(fDot);
    dustwind_revolver.add(dIron);
    dustwind_revolver.userData.ironSightNode = dIron;
  }

  // 6. Ironclad 12G Pump Shotgun — Vented Rib Channel + Bright Glowing Front Shotgun Bead
  {
    const sIron = new THREE.Group();
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.008, 0.62), iDark);
    rib.position.set(0, 0.064, -0.4);
    sIron.add(rib);
    for (const sx of [-1, 1]) {
      const rBump = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.014, 0.018), iSteel);
      rBump.position.set(sx * 0.013, 0.074, -0.06);
      sIron.add(rBump);
      const rDot = new THREE.Mesh(new THREE.SphereGeometry(0.003, 6, 6), iCyan);
      rDot.position.set(sx * 0.013, 0.076, -0.05);
      sIron.add(rDot);
    }
    const fBeadBase = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.008, 0.014, 8), iBrass);
    fBeadBase.position.set(0, 0.07, -0.71);
    sIron.add(fBeadBase);
    const fBead = new THREE.Mesh(new THREE.SphereGeometry(0.0075, 10, 10), iGreen);
    fBead.position.set(0, 0.08, -0.71);
    sIron.add(fBead);
    ironclad_12g.add(sIron);
    ironclad_12g.userData.ironSightNode = sIron;
  }

  return {
    viper7,
    titan_338,
    solstice_bow,
    phantom_crossbow,
    thumper_carbine,
    obsidian_magnum,
    dustwind_revolver,
    ironclad_12g,
    binoculars,
  };
}

/**
 * Updates 3D weapon viewmodel attachment meshes to match the player's equipped attachment loadout.
 */
export function syncWeaponAttachmentVisuals(
  viewModels: Record<WeaponId, THREE.Group>,
  weaponAttachments: WeaponAttachmentsState
): void {
  for (const wId of Object.keys(viewModels) as WeaponId[]) {
    const vm = viewModels[wId];
    const loadout = weaponAttachments[wId] ?? {};
    const equippedIds = new Set(Object.values(loadout).filter(Boolean));
    const nodes = vm.userData.attachmentNodes as
      | Partial<Record<AttachmentId, THREE.Object3D>>
      | undefined;
    if (nodes) {
      const visibility = new Map<THREE.Object3D, boolean>();
      for (const [attId, obj] of Object.entries(nodes)) {
        if (!obj) continue;
        const active = equippedIds.has(attId as AttachmentId);
        visibility.set(obj, Boolean(visibility.get(obj) || active));
      }
      for (const [obj, vis] of visibility.entries()) {
        obj.visible = vis;
      }
    }
    const ironNode = vm.userData.ironSightNode as THREE.Object3D | undefined;
    if (ironNode) {
      ironNode.visible = !loadout.optic;
    }
    const stockMagNode = vm.userData.stockMagNode as THREE.Object3D | undefined;
    if (stockMagNode) {
      stockMagNode.visible = !loadout.magazine;
    }
  }
}

const _bowAnchorTop = new THREE.Vector3(0, 0.41, 0.065);
const _bowAnchorBot = new THREE.Vector3(0, -0.41, 0.065);
const _bowNock = new THREE.Vector3();
const _bowSegDir = new THREE.Vector3();
const _bowUp = new THREE.Vector3(0, 1, 0);

/**
 * Animates weapon-specific reload mechanics matching each model:
 * - Viper-7: tilt rifle, drop & insert detachable box mag, cycle bolt handle
 * - Krell-45 Lever Carbine: tilt loading gate, rhythmic tube-feed pulse, lever-action flick
 * - Obsidian .440 Sidearm: roll left, swing cylinder out & spin, snap back closed
 */
export function updateWeaponReloadAnimation(
  weaponId: WeaponId,
  vm: THREE.Group,
  reloadProgress: number
): void {
  const p = THREE.MathUtils.clamp(reloadProgress, 0, 1);

  // Dedicated 4-stage heavy reload animation for Phantom-X Tactical Crossbow:
  // 0.00..0.22 Dip down & tilt • 0.22..0.58 Draw heavy string back with tension tremor • 0.58..0.84 Drop & slide bolt in • 0.84..1.00 Level & lock
  if (weaponId === 'phantom_crossbow') {
    const xbBolt = vm.userData.xbBoltGroup as THREE.Group | undefined;
    const strL = vm.userData.xbStringLeft as THREE.Mesh | undefined;
    const strR = vm.userData.xbStringRight as THREE.Mesh | undefined;
    const setStrDraw = (t: number) => {
      // t = 0 (released forward near prod) -> t = 1 (drawn back to latch)
      const z = THREE.MathUtils.lerp(-0.22, -0.1, t);
      const ang = THREE.MathUtils.lerp(0.04, 0.62, t);
      const scaleX = THREE.MathUtils.lerp(0.84, 1.0, t);
      if (strL) {
        strL.position.z = z;
        strL.rotation.y = -ang;
        strL.scale.y = scaleX;
      }
      if (strR) {
        strR.position.z = z;
        strR.rotation.y = ang;
        strR.scale.y = scaleX;
      }
    };
    if (p <= 0 || p >= 1) {
      vm.rotation.set(0, 0, 0);
      if (xbBolt) {
        xbBolt.visible = true;
        xbBolt.position.set(0, 0, 0);
        xbBolt.rotation.set(0, 0, 0);
      }
      setStrDraw(1);
      return;
    }

    if (p < 0.22) {
      // Stage 1: Dip crossbow downward & angle slightly left as if planting stirrup
      const k = p / 0.22;
      const ease = k * k * (3 - 2 * k);
      vm.rotation.set(-0.46 * ease, 0.14 * ease, 0.22 * ease);
      if (xbBolt) xbBolt.visible = false;
      setStrDraw(0);
    } else if (p < 0.58) {
      // Stage 2: Heavy slow string pull back to trigger latch with subtle tension tremor
      const k = (p - 0.22) / 0.36;
      const ease = 1 - Math.pow(1 - k, 2.2);
      const tremor = Math.sin(k * 38) * 0.012 * Math.sin(k * Math.PI);
      vm.rotation.set(-0.46 + 0.16 * ease + tremor, 0.14, 0.22 - 0.06 * ease);
      if (xbBolt) xbBolt.visible = false;
      setStrDraw(ease);
    } else if (p < 0.84) {
      // Stage 3: Drop glowing broadhead bolt in from above-rear and slide forward onto rail groove
      const k = (p - 0.58) / 0.26;
      const ease = 1 - Math.pow(1 - k, 3);
      vm.rotation.set(-0.3 + 0.1 * ease, 0.14 - 0.08 * ease, 0.16 - 0.08 * ease);
      setStrDraw(1);
      if (xbBolt) {
        xbBolt.visible = true;
        xbBolt.position.set(0, (1 - ease) * 0.14, (1 - ease) * 0.18);
        xbBolt.rotation.set((1 - ease) * -0.22, 0, 0);
      }
    } else {
      // Stage 4: Snap smoothly back to ready shoulder position
      const k = (p - 0.84) / 0.16;
      const ease = k * k * (3 - 2 * k);
      vm.rotation.set(-0.2 * (1 - ease), 0.06 * (1 - ease), 0.08 * (1 - ease));
      setStrDraw(1);
      if (xbBolt) {
        xbBolt.visible = true;
        xbBolt.position.set(0, 0, 0);
        xbBolt.rotation.set(0, 0, 0);
      }
    }
    return;
  }

  // Dedicated reload animation for Titan-99 .338 Mag Bolt Rifle (cant -> drop mag -> insert -> cycle bolt)
  if (weaponId === 'titan_338') {
    const mag = vm.userData.magNode as THREE.Mesh | undefined;
    const bArm = vm.userData.boltArmNode as THREE.Mesh | undefined;
    const bKnob = vm.userData.boltKnobNode as THREE.Mesh | undefined;
    if (p <= 0 || p >= 1) {
      vm.rotation.set(0, 0, 0);
      if (mag) mag.position.set(0, -0.078, -0.03);
      if (bArm) { bArm.position.set(0.045, -0.002, 0.09); bArm.rotation.z = 0.72; }
      if (bKnob) bKnob.position.set(0.072, -0.025, 0.1);
      return;
    }
    if (p < 0.25) {
      const k = p / 0.25;
      vm.rotation.set(-0.22 * k, 0.16 * k, 0.34 * k);
      if (mag) mag.position.set(0, -0.078 - k * 0.22, -0.03);
    } else if (p < 0.56) {
      const k = (p - 0.25) / 0.31;
      const ease = 1 - Math.pow(1 - k, 2.6);
      vm.rotation.set(-0.22, 0.16, 0.34);
      if (mag) mag.position.set(0, -0.3 + ease * 0.222, -0.03);
    } else if (p < 0.86) {
      // Pull bolt handle back & push forward to chamber .338 round
      const k = (p - 0.56) / 0.3;
      const cycle = Math.sin(k * Math.PI);
      vm.rotation.set(-0.18 + 0.08 * cycle, 0.1, 0.2 - 0.12 * cycle);
      if (mag) mag.position.set(0, -0.078, -0.03);
      if (bArm) { bArm.position.set(0.045, -0.002 + cycle * 0.02, 0.09 + cycle * 0.08); bArm.rotation.z = 0.72 - cycle * 0.45; }
      if (bKnob) bKnob.position.set(0.072, -0.025 + cycle * 0.02, 0.1 + cycle * 0.08);
    } else {
      const k = (p - 0.86) / 0.14;
      vm.rotation.set(-0.18 * (1 - k), 0.1 * (1 - k), 0.08 * (1 - k));
      if (bArm) { bArm.position.set(0.045, -0.002, 0.09); bArm.rotation.z = 0.72; }
      if (bKnob) bKnob.position.set(0.072, -0.025, 0.1);
    }
    return;
  }

  // Dedicated reload animation for Dustwind .357 Snub (tilt -> swing cylinder out & spin -> slap shut)
  if (weaponId === 'dustwind_revolver') {
    const cyl = vm.userData.cylNode as THREE.Mesh | undefined;
    if (p <= 0 || p >= 1) {
      vm.rotation.set(0, 0, 0);
      if (cyl) { cyl.position.set(0, 0.016, -0.005); cyl.rotation.z = 0; }
      return;
    }
    if (p < 0.24) {
      const k = p / 0.24;
      vm.rotation.set(-0.28 * k, -0.2 * k, -0.58 * k);
      if (cyl) cyl.position.x = -k * 0.044;
    } else if (p < 0.72) {
      const k = (p - 0.24) / 0.48;
      vm.rotation.set(-0.28 + Math.sin(k * Math.PI) * 0.12, -0.2, -0.58);
      if (cyl) { cyl.position.x = -0.044; cyl.rotation.z = k * Math.PI * 3; }
    } else {
      const k = (p - 0.72) / 0.28;
      const ease = 1 - Math.pow(1 - k, 2.5);
      vm.rotation.set(-0.28 * (1 - ease), -0.2 * (1 - ease), -0.58 * (1 - ease));
      if (cyl) { cyl.position.x = -0.044 * (1 - ease); cyl.rotation.z = 0; }
    }
    return;
  }

  // Dedicated reload animation for Ironclad 12G Pump Shotgun (tilt loading port -> feed shells -> rack pump!)
  if (weaponId === 'ironclad_12g') {
    const pump = vm.userData.pumpNode as THREE.Mesh | undefined;
    if (p <= 0 || p >= 1) {
      vm.rotation.set(0, 0, 0);
      if (pump) pump.position.z = -0.39;
      return;
    }
    if (p < 0.68) {
      // Rhythmic shell feeding pulses into bottom loading port
      const k = p / 0.68;
      const dip = Math.sin(k * Math.PI * 3) * 0.06;
      vm.rotation.set(0.32 + dip, -0.18, -0.35);
      if (pump) pump.position.z = -0.39;
    } else if (p < 0.9) {
      // Sharp pump-action rack back and slam forward
      const k = (p - 0.68) / 0.22;
      const rack = Math.sin(k * Math.PI);
      vm.rotation.set(0.18 - rack * 0.1, -0.08 * (1 - k), -0.15 * (1 - k));
      if (pump) pump.position.z = -0.39 + rack * 0.115;
    } else {
      const k = (p - 0.9) / 0.1;
      vm.rotation.set(0.08 * (1 - k), 0, 0);
      if (pump) pump.position.z = -0.39;
    }
    return;
  }

  if (p <= 0 || p >= 1) {
    vm.rotation.set(0, 0, 0);
    const rig = vm.userData.reloadRig as
      | {
          boltGroup?: THREE.Group;
          mags?: THREE.Object3D[];
          leverPivot?: THREE.Group;
          cylGroup?: THREE.Group;
          drum?: THREE.Object3D;
        }
      | undefined;
    if (rig?.boltGroup) {
      rig.boltGroup.position.set(0, 0, 0);
      rig.boltGroup.rotation.set(0, 0, 0);
    }
    if (rig?.mags) {
      for (const m of rig.mags) m.position.y = m.userData.baseY ?? m.position.y;
    }
    if (rig?.leverPivot) {
      rig.leverPivot.rotation.x = 0;
    }
    if (rig?.cylGroup) {
      rig.cylGroup.position.set(0, 0.025, -0.076);
      rig.cylGroup.rotation.z = 0;
    }
    if (rig?.drum) {
      rig.drum.position.set(0, 0.03, -0.088);
      rig.drum.rotation.z = 0;
    }
    return;
  }

  const rig = vm.userData.reloadRig as
    | {
        boltGroup?: THREE.Group;
        mags?: THREE.Object3D[];
        leverPivot?: THREE.Group;
        cylGroup?: THREE.Group;
        drum?: THREE.Object3D;
      }
    | undefined;

  if (weaponId === 'viper7' && rig) {
    // Tilt rifle inward slightly while dropping mag & working the bolt
    const tilt = Math.sin(p * Math.PI);
    vm.rotation.set(tilt * 0.14, 0, tilt * 0.24);

    // 1) Drop mag out (0..0.28), hold out (0.28..0.44), slam new mag in (0.44..0.68)
    let magDrop = 0;
    if (p < 0.28) {
      magDrop = (p / 0.28) * -0.18;
    } else if (p < 0.44) {
      magDrop = -0.18;
    } else if (p < 0.68) {
      magDrop = (1 - (p - 0.44) / 0.24) * -0.18;
    }
    if (rig.mags) {
      for (const m of rig.mags) {
        if (m.userData.baseY === undefined) m.userData.baseY = m.position.y;
        m.position.y = (m.userData.baseY as number) + magDrop;
      }
    }

    // 2) Cycle bolt handle back & forward (0.68..0.96)
    if (rig.boltGroup) {
      if (p > 0.68 && p < 0.96) {
        const bp = (p - 0.68) / 0.28;
        const pull = Math.sin(bp * Math.PI);
        rig.boltGroup.position.set(0, pull * 0.012, pull * 0.068);
        rig.boltGroup.rotation.z = pull * 0.35;
      } else {
        rig.boltGroup.position.set(0, 0, 0);
        rig.boltGroup.rotation.z = 0;
      }
    }
  } else if (weaponId === 'thumper_carbine' && rig) {
    // Tilt to expose loading gate (0..0.72), pulse cartridges, then cycle lever loop (0.72..0.96)
    const gateTilt = p < 0.72 ? Math.sin((p / 0.72) * Math.PI) : 0;
    const feedBob = p > 0.14 && p < 0.68 ? Math.sin((p - 0.14) * 34) * 0.035 : 0;
    vm.rotation.set(gateTilt * 0.18 + feedBob, -gateTilt * 0.14, gateTilt * 0.28);

    if (rig.leverPivot) {
      if (p > 0.72 && p < 0.96) {
        const lp = (p - 0.72) / 0.24;
        rig.leverPivot.rotation.x = Math.sin(lp * Math.PI) * -0.95;
      } else {
        rig.leverPivot.rotation.x = 0;
      }
    }
  } else if (weaponId === 'obsidian_magnum' && rig) {
    // Roll revolver left, swing cylinder out left & spin, then snap shut
    let out = 0;
    if (p < 0.2) out = p / 0.2;
    else if (p < 0.68) out = 1;
    else if (p < 0.86) out = 1 - (p - 0.68) / 0.18;

    vm.rotation.set(out * 0.2, 0, out * 0.56);
    const spin = p > 0.18 && p < 0.68 ? ((p - 0.18) / 0.5) * Math.PI * 4 : 0;
    if (rig.cylGroup) {
      rig.cylGroup.position.set(-out * 0.048, 0.025, -0.076);
      rig.cylGroup.rotation.z = spin;
    }
    if (rig.drum) {
      rig.drum.position.set(-out * 0.048, 0.03, -0.088);
      rig.drum.rotation.z = spin;
    }
  }
}

/**
 * Animates the compound bow's V-shaped bowstring pullback AND arrow-nocking slot animation.
 * - When `nockProgress` is in (0, 1), smoothly slides & tilts a fresh arrow into its groove/rest.
 */
export function updateBowDrawAnimation(
  bowGroup: THREE.Group,
  drawProgress: number,
  hasArrowLoaded: boolean,
  nockProgress = 0
): void {
  const rig = bowGroup.userData.bowRig as
    | {
        stringTop: THREE.Mesh;
        stringBot: THREE.Mesh;
        nockGlow: THREE.Mesh;
        arrowGroup: THREE.Group;
      }
    | undefined;
  if (!rig) return;

  const t = THREE.MathUtils.clamp(drawProgress, 0, 1);
  const eased = t * t * (3 - 2 * t);
  const nockZ = THREE.MathUtils.lerp(0.065, 0.31, eased);
  const nockY = THREE.MathUtils.lerp(0.02, 0.02, eased);
  _bowNock.set(0, nockY, nockZ);

  // Upper string segment (top cam -> nock)
  _bowSegDir.subVectors(_bowNock, _bowAnchorTop);
  const topLen = _bowSegDir.length();
  rig.stringTop.position.copy(_bowAnchorTop).addScaledVector(_bowSegDir, 0.5);
  rig.stringTop.scale.set(1, Math.max(0.01, topLen), 1);
  rig.stringTop.quaternion.setFromUnitVectors(_bowUp, _bowSegDir.normalize());

  // Lower string segment (bottom cam -> nock)
  _bowSegDir.subVectors(_bowNock, _bowAnchorBot);
  const botLen = _bowSegDir.length();
  rig.stringBot.position.copy(_bowAnchorBot).addScaledVector(_bowSegDir, 0.5);
  rig.stringBot.scale.set(1, Math.max(0.01, botLen), 1);
  rig.stringBot.quaternion.setFromUnitVectors(_bowUp, _bowSegDir.normalize());

  rig.nockGlow.position.copy(_bowNock);

  if (nockProgress > 0 && nockProgress < 1) {
    // Slide fresh arrow down from quiver/side, align horizontally, then seat into rest groove & string nock
    const np = THREE.MathUtils.clamp(nockProgress, 0, 1);
    const inv = 1 - np * np * (3 - 2 * np);
    rig.arrowGroup.visible = true;
    rig.arrowGroup.position.set(
      inv * 0.095,
      inv * 0.145,
      -inv * 0.16
    );
    rig.arrowGroup.rotation.set(inv * 0.32, -inv * 0.22, -inv * 0.18);
  } else {
    rig.arrowGroup.position.set(0, 0, nockZ - 0.065);
    rig.arrowGroup.rotation.set(0, 0, 0);
    rig.arrowGroup.visible = hasArrowLoaded;
  }
}

function createBulletGeometry(): THREE.LatheGeometry {
  // Streamlined spitzer bullet profile along Y, rotated so nose points along +Z
  const profile = [
    new THREE.Vector2(0.0, -0.15),
    new THREE.Vector2(0.032, -0.14),
    new THREE.Vector2(0.04, -0.1),
    new THREE.Vector2(0.04, 0.03),
    new THREE.Vector2(0.034, 0.09),
    new THREE.Vector2(0.021, 0.14),
    new THREE.Vector2(0.008, 0.175),
    new THREE.Vector2(0.0, 0.195),
  ];
  const geo = new THREE.LatheGeometry(profile, 10);
  geo.rotateX(Math.PI / 2);
  return geo;
}

export class BallisticsSystem {
  private scene: THREE.Scene;
  private projectiles: ActiveProjectile[] = [];
  private arrowIdCounter = 1;
  private impacts: {
    group: THREE.Group;
    age: number;
    maxAge: number;
    kind: 'puff' | 'stuck_arrow';
    arrowId?: number;
    ammoId?: AmmoTypeId;
    ammoLabel?: string;
    retrievable?: boolean;
    surface?: ImpactSurface;
    baseRot?: THREE.Euler;
    scaleMul?: number;
    flash?: THREE.Mesh;
    puffs?: { mesh: THREE.Mesh; vel: THREE.Vector3; growRate: number }[];
    specks?: {
      mesh: THREE.Mesh;
      vel: THREE.Vector3;
      gravity: number;
      isSpark?: boolean;
      bounce?: boolean;
      baseOpacity: number;
    }[];
    ring?: THREE.Mesh;
  }[] = [];
  private raycaster = new THREE.Raycaster();
  private bulletGeo = createBulletGeometry();
  private speckGeo = new THREE.DodecahedronGeometry(0.055, 0);
  private sparkGeo = new THREE.CylinderGeometry(0.011, 0.004, 0.36, 4);
  private puffGeo = new THREE.SphereGeometry(0.18, 7, 6);
  private flashGeo = new THREE.SphereGeometry(0.16, 8, 6);
  private ringGeo = new THREE.RingGeometry(0.08, 0.24, 18);

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.raycaster.layers.set(1); // Match animal physics-only hitbox layer
    this.ringGeo.rotateX(-Math.PI / 2);
    this.sparkGeo.rotateX(Math.PI / 2);
  }

  public spawnProjectile(
    weaponId: WeaponId,
    ammoId: AmmoTypeId,
    origin: THREE.Vector3,
    direction: THREE.Vector3,
    statOverride?: {
      muzzleVelocity?: number;
      windDriftScale?: number;
      baseDamage?: number;
      baseBleed?: number;
      penetration?: number;
      dragRate?: number;
      isTracker?: boolean;
      retrieveChance?: number;
    }
  ): void {
    const w = WEAPON_DEFS[weaponId];
    const a = AMMO_DEFS[ammoId];
    const isArrow = weaponId === 'solstice_bow' || weaponId === 'phantom_crossbow';
    const isBolt = weaponId === 'phantom_crossbow';
    const isTracker = Boolean(statOverride?.isTracker ?? a.isTracker);
    const thickness = a.grain ? 0.78 + (a.grain - 350) / 360 : 1.0;

    let geo: THREE.BufferGeometry;
    if (isArrow) {
      geo = new THREE.CylinderGeometry(
        0.015 * thickness,
        0.015 * thickness,
        isBolt ? 0.4 : 0.55,
        6
      );
      geo.rotateX(Math.PI / 2);
    } else {
      geo = this.bulletGeo.clone();
    }

    const mat = new THREE.MeshBasicMaterial({
      color: isTracker ? 0x67e8f9 : isArrow ? 0x52f2ff : 0xffd269,
    });
    const mesh = new THREE.Mesh(geo, mat);
    let beaconMesh: THREE.Mesh | undefined;
    if (isTracker && isArrow) {
      beaconMesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.036, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0x38ffda })
      );
      beaconMesh.position.set(0, 0, isBolt ? -0.21 : -0.28);
      mesh.add(beaconMesh);
    }
    mesh.position.copy(origin);
    mesh.lookAt(origin.clone().add(direction));
    this.scene.add(mesh);

    const speed = (statOverride?.muzzleVelocity ?? w.muzzleVelocity) * a.velocityMul;
    const basePen = (statOverride?.penetration ?? w.penetration) * a.penetration;
    const retrieveChance = statOverride?.retrieveChance ?? 0;
    const retrievable = isArrow && retrieveChance > 0 && Math.random() < retrieveChance;
    this.projectiles.push({
      mesh,
      pos: origin.clone(),
      vel: direction.clone().normalize().multiplyScalar(speed),
      initialSpeed: Math.max(1, speed),
      gravityScale: w.gravityScale,
      windDriftScale: (statOverride?.windDriftScale ?? w.windDriftScale) * (a.windDriftMul ?? 1.0),
      dragRate: statOverride?.dragRate ?? a.dragRate ?? 0.08,
      isTracker,
      beaconMesh,
      damage: (statOverride?.baseDamage ?? w.baseDamage) * (a.damageMul ?? 1.0),
      bleed: (statOverride?.baseBleed ?? w.baseBleed) * a.bleedBonus,
      penetration: basePen,
      remainingPen: basePen,
      caliberClass: w.caliberClass,
      isArrow,
      ammoId,
      retrievable,
      weaponName: w.name,
      ammoName: a.name,
      origin: origin.clone(),
      age: 0,
      hitAnimalIds: new Set<string>(),
      hitBushIndices: new Set<number>(),
    });
  }

  public update(
    dt: number,
    windAngle: number,
    windSpeed: number,
    targets: THREE.Object3D[],
    onHit: (hit: ProjectileHitResult) => void,
    getSpeciesId?: (animalId: string) => SpeciesId | undefined,
    worldObstacles?: WorldImpactObstacle[],
    worldBushes?: WorldBushCluster[]
  ): void {
    const windX = Math.cos(windAngle) * windSpeed;
    const windZ = Math.sin(windAngle) * windSpeed;
    const nextPos = new THREE.Vector3();
    const segDir = new THREE.Vector3();

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.age += dt;
      if (p.age > 3.5 || p.remainingPen <= 0.05) {
        this.removeProjectile(i);
        continue;
      }

      // Apply gravity, real grain-based aerodynamic drag (heavier = slower deceleration!), & wind drift
      p.vel.y -= 9.81 * p.gravityScale * dt;
      p.vel.x += windX * p.windDriftScale * dt;
      p.vel.z += windZ * p.windDriftScale * dt;
      const drag = Math.exp(-(p.dragRate ?? 0.08) * dt);
      p.vel.multiplyScalar(drag);

      // Blink tracker arrow/bolt fletching beacon light
      if (p.beaconMesh) {
        const blinkOn = Math.sin(p.age * 16) > 0;
        const bMat = p.beaconMesh.material as THREE.MeshBasicMaterial;
        bMat.color.setHex(blinkOn ? 0x38ffda : 0xff9f2e);
        p.beaconMesh.scale.setScalar(blinkOn ? 1.35 : 0.72);
      }

      nextPos.copy(p.pos).addScaledVector(p.vel, dt);
      segDir.copy(nextPos).sub(p.pos);
      const segLen = segDir.length();
      // High-precision interpolated terrain check along projectile segment so fast .338 (1078 m/s) shots never falsely clip slopes
      let terrainHitDist = Infinity;
      const steps = Math.max(4, Math.ceil(segLen / 1.5));
      let prevAbove = p.pos.y - getTerrainHeight(p.pos.x, p.pos.z);
      for (let s = 1; s <= steps; s++) {
        const t = s / steps;
        const sx = p.pos.x + (nextPos.x - p.pos.x) * t;
        const sy = p.pos.y + (nextPos.y - p.pos.y) * t;
        const sz = p.pos.z + (nextPos.z - p.pos.z) * t;
        const curAbove = sy - (getTerrainHeight(sx, sz) - 0.02);
        if (curAbove <= 0) {
          const prevT = (s - 1) / steps;
          const frac = prevAbove > 0 ? prevAbove / (prevAbove - curAbove) : 0;
          terrainHitDist = segLen * (prevT + (t - prevT) * frac);
          break;
        }
        prevAbove = curAbove;
      }

      // Check solid rock & flora cylinder obstacles along the projectile segment
      let obstacleHitDist = Infinity;
      let obstacleHitSurface: ImpactSurface = 'rock';
      let obstacleHitPoint: THREE.Vector3 | null = null;
      let obstacleHitNormal: THREE.Vector3 | null = null;

      if (worldObstacles && worldObstacles.length > 0 && segLen > 0.0001) {
        const minX = Math.min(p.pos.x, nextPos.x);
        const maxX = Math.max(p.pos.x, nextPos.x);
        const minZ = Math.min(p.pos.z, nextPos.z);
        const maxZ = Math.max(p.pos.z, nextPos.z);
        const dx = nextPos.x - p.pos.x;
        const dz = nextPos.z - p.pos.z;
        const lenSqXZ = dx * dx + dz * dz;

        for (let oi = 0; oi < worldObstacles.length; oi++) {
          const obs = worldObstacles[oi];
          const r = obs.radius;
          if (
            obs.x + r < minX ||
            obs.x - r > maxX ||
            obs.z + r < minZ ||
            obs.z - r > maxZ
          ) {
            continue;
          }

          let hitT = -1;
          if (lenSqXZ > 0.00001) {
            const fx = p.pos.x - obs.x;
            const fz = p.pos.z - obs.z;
            const b = 2 * (fx * dx + fz * dz);
            const c = fx * fx + fz * fz - r * r;
            const disc = b * b - 4 * lenSqXZ * c;
            if (disc < 0) continue;
            const sqrtDisc = Math.sqrt(disc);
            const t0 = (-b - sqrtDisc) / (2 * lenSqXZ);
            const t1 = (-b + sqrtDisc) / (2 * lenSqXZ);
            if (t0 >= 0 && t0 <= 1) {
              hitT = t0;
            } else if (t0 < 0 && t1 >= 0) {
              // Inside cylinder already — only count if we started near the rim, skip if player is shooting out of a tree stand
              continue;
            } else {
              continue;
            }
          } else {
            continue;
          }

          const d = hitT * segLen;
          if (d >= obstacleHitDist || d >= terrainHitDist) continue;

          const hx = p.pos.x + dx * hitT;
          const hy = p.pos.y + (nextPos.y - p.pos.y) * hitT;
          const hz = p.pos.z + dz * hitT;
          const baseGroundY = getTerrainHeight(obs.x, obs.z);
          const obsHeight = obs.height ?? (obs.kind === 'rock' ? 2.4 : 8.0);
          if (hy < baseGroundY - 0.35 || hy > baseGroundY + obsHeight) continue;

          obstacleHitDist = d;
          obstacleHitSurface = obs.kind === 'flora' ? 'flora' : 'rock';
          obstacleHitPoint = new THREE.Vector3(hx, hy, hz);
          const nx = hx - obs.x;
          const nz = hz - obs.z;
          const nLen = Math.hypot(nx, nz) || 1;
          obstacleHitNormal = new THREE.Vector3(nx / nLen, obs.kind === 'rock' ? 0.25 : 0.08, nz / nLen).normalize();
        }
      }

      const envHitDist = Math.min(terrainHitDist, obstacleHitDist);
      let stopped = false;

      if (segLen > 0.0001) {
        segDir.divideScalar(segLen);
        this.raycaster.set(p.pos, segDir);
        this.raycaster.far = Math.min(segLen, envHitDist + 0.15);

        const intersects = this.raycaster.intersectObjects(targets, false);
        if (intersects.length > 0 && intersects[0].distance <= envHitDist) {
          // Group all raycast intersections along this segment by animal, preserving front-to-back order
          const animalOrder: string[] = [];
          const hitsByAnimal = new Map<string, THREE.Intersection[]>();
          for (const hit of intersects) {
            if (hit.distance > envHitDist) break;
            const animalId = hit.object.userData?.animalId as string | undefined;
            if (!animalId || p.hitAnimalIds.has(animalId)) continue;
            if (!hitsByAnimal.has(animalId)) {
              animalOrder.push(animalId);
              hitsByAnimal.set(animalId, []);
            }
            hitsByAnimal.get(animalId)!.push(hit);
          }

          for (const targetAnimalId of animalOrder) {
            // Re-trace strictly through this animal's full body depth (up to 6m past entry)
            // so hits near a frame boundary never cut off before checking Heart/Lungs/Stomach!
            const animalTargets = targets.filter(
              (t) => t.userData?.animalId === targetAnimalId
            );
            this.raycaster.set(p.pos, segDir);
            this.raycaster.far = Math.min(segLen + 6.0, envHitDist);
            const fullAnimalHits = this.raycaster.intersectObjects(
              animalTargets,
              false
            );
            const animalHits =
              fullAnimalHits.length > 0
                ? fullAnimalHits
                : hitsByAnimal.get(targetAnimalId)!;
            const firstHit = animalHits[0];
            p.hitAnimalIds.add(targetAnimalId);

            const speciesId = getSpeciesId?.(targetAnimalId);
            const species = speciesId ? SPECIES_CONFIGS[speciesId] : undefined;
            const bodyClass = species?.bodyClass ?? 3;
            const hideRes = species?.hideResistance ?? 0.7;
            const boneRes = species?.boneResistance ?? 1.0;
            const tissueRes = species?.tissueResistance ?? 0.75;

            // Distance/velocity retention reduces effective penetration at very long range
            const distFromOrigin = p.origin.distanceTo(firstHit.point);
            const speedRatio = Math.min(1.05, Math.max(0.45, p.vel.length() / p.initialSpeed));
            const rangeFalloff = Math.max(0.55, 1 - Math.max(0, distFromOrigin - 100) / 420);
            const effectiveStartPen = p.remainingPen * speedRatio * rangeFalloff;

            // Caliber mismatch penalty: small calibers (e.g. .22 / class 1) struggle badly on large animals (class 5)
            const classDeficit = Math.max(0, bodyClass - p.caliberClass);
            const caliberPenalty = classDeficit > 0 ? 1 + classDeficit * 0.65 : 1.0;
            const hideCost = hideRes * caliberPenalty;

            let penLeft = effectiveStartPen;
            let deflectedByArmor = false;
            let stoppedShallow = false;
            const organsHit: VitalOrgan[] = [];
            const lungSidesHit = new Set<string>();
            let bestOrgan: VitalOrgan = 'flesh';

            if (penLeft < hideCost * 0.55) {
              // Bullet lacked enough power to break hide/scales — surface graze only
              deflectedByArmor = true;
              stoppedShallow = true;
              penLeft = 0;
              organsHit.push('flesh');
              bestOrgan = 'flesh';
            } else {
              penLeft = Math.max(0, penLeft - hideCost * 0.72);
              let prevDist = firstHit.distance;

              for (const hit of animalHits) {
                const hitOrgan =
                  (hit.object.userData?.vitalOrgan as VitalOrgan) || 'flesh';
                const isBone =
                  hitOrgan === 'skull' || hitOrgan === 'spine' || hitOrgan === 'limb_bone';

                const depth = Math.max(0, hit.distance - prevDist);
                prevDist = hit.distance;
                const depthCost = depth * tissueRes * 0.65 * caliberPenalty;
                const organCost =
                  ORGAN_PEN_COST[hitOrgan] * (isBone ? boneRes : 1.0) * caliberPenalty;

                // Stop before reaching deep organ if projectile ran out of energy in tissue
                if (penLeft < depthCost) {
                  stoppedShallow = true;
                  penLeft = 0;
                  break;
                }
                penLeft -= depthCost;

                // Record this organ/bone contact
                if (!organsHit.includes(hitOrgan)) {
                  organsHit.push(hitOrgan);
                }
                const lungSide = hit.object.userData?.lungSide as string | undefined;
                if (lungSide) {
                  lungSidesHit.add(lungSide);
                }
                if (ORGAN_PRIORITY[hitOrgan] > ORGAN_PRIORITY[bestOrgan]) {
                  bestOrgan = hitOrgan;
                }

                // Deduct organ/bone resistance; if depleted here, the round lodges inside and stops
                if (penLeft < organCost) {
                  stoppedShallow = true;
                  penLeft = 0;
                  break;
                }
                penLeft -= organCost;
              }

              // Upgrade to double_lung only if the projectile actually punched through both lungs
              if (lungSidesHit.size >= 2) {
                if (ORGAN_PRIORITY.double_lung > ORGAN_PRIORITY[bestOrgan]) {
                  bestOrgan = 'double_lung';
                }
                if (!organsHit.includes('double_lung')) {
                  organsHit.push('double_lung');
                }
              }
            }

            // Over-penetration: projectile exits target with enough remaining energy to keep flying
            const overPenetrated = !deflectedByArmor && penLeft > 0.24;
            const prevRemaining = p.remainingPen;
            p.remainingPen = overPenetrated ? penLeft : 0;

            if (overPenetrated && prevRemaining > 0) {
              // Slow down projectile proportionally to energy spent inside the animal
              const retain = THREE.MathUtils.clamp(p.remainingPen / prevRemaining, 0.35, 0.88);
              p.vel.multiplyScalar(retain);
              p.damage *= Math.max(0.45, retain);
            }

            onHit({
              animalId: targetAnimalId,
              organ: bestOrgan,
              organsHit,
              damage: p.damage,
              bleed: p.bleed,
              penetration: effectiveStartPen,
              remainingPen: p.remainingPen,
              caliberClass: p.caliberClass,
              overPenetrated,
              stoppedShallow,
              deflectedByArmor,
              weaponName: p.weaponName,
              ammoName: p.ammoName,
              distance: distFromOrigin,
              entryPoint: firstHit.point.clone(),
              incomingDir: p.vel.clone().normalize(),
            });

            if (!overPenetrated) {
              stopped = true;
              break;
            }
          }
        }
      }

      // Pass-through flora puffs when bullets/arrows cut through hiding bushes
      if (worldBushes && worldBushes.length > 0 && !stopped && segLen > 0.0001) {
        const minX = Math.min(p.pos.x, nextPos.x);
        const maxX = Math.max(p.pos.x, nextPos.x);
        const minZ = Math.min(p.pos.z, nextPos.z);
        const maxZ = Math.max(p.pos.z, nextPos.z);
        const maxDist = Math.min(segLen, envHitDist);
        for (let bi = 0; bi < worldBushes.length; bi++) {
          if (p.hitBushIndices.has(bi)) continue;
          const bush = worldBushes[bi];
          const br = bush.radius * 0.62;
          if (
            bush.x + br < minX ||
            bush.x - br > maxX ||
            bush.z + br < minZ ||
            bush.z - br > maxZ
          ) {
            continue;
          }
          // Closest point on segment to bush center
          const bx = bush.x - p.pos.x;
          const by = bush.y + 0.85 - p.pos.y;
          const bz = bush.z - p.pos.z;
          const proj = THREE.MathUtils.clamp(bx * segDir.x + by * segDir.y + bz * segDir.z, 0, maxDist);
          const cx = p.pos.x + segDir.x * proj;
          const cy = p.pos.y + segDir.y * proj;
          const cz = p.pos.z + segDir.z * proj;
          const distSq = (cx - bush.x) ** 2 + (cy - (bush.y + 0.85)) ** 2 + (cz - bush.z) ** 2;
          if (distSq <= br * br) {
            p.hitBushIndices.add(bi);
            const bushNormal = new THREE.Vector3(cx - bush.x, 0.35, cz - bush.z).normalize();
            this.spawnSurfaceImpact(
              new THREE.Vector3(cx, cy, cz),
              bushNormal,
              p.vel.clone().normalize(),
              'flora',
              p.isArrow,
              p.origin.distanceTo(new THREE.Vector3(cx, cy, cz)),
              true
            );
          }
        }
      }

      if (envHitDist < Infinity && !stopped) {
        if (obstacleHitDist < terrainHitDist && obstacleHitPoint && obstacleHitNormal) {
          this.spawnSurfaceImpact(
            obstacleHitPoint,
            obstacleHitNormal,
            p.vel.clone().normalize(),
            obstacleHitSurface,
            p.isArrow,
            p.origin.distanceTo(obstacleHitPoint),
            false,
            p.ammoId,
            p.retrievable
          );
        } else {
          const tHit = segLen > 0.0001 ? Math.min(1, terrainHitDist / segLen) : 0;
          const hx = p.pos.x + (nextPos.x - p.pos.x) * tHit;
          const hz = p.pos.z + (nextPos.z - p.pos.z) * tHit;
          const hy = getTerrainHeight(hx, hz);
          const eps = 0.6;
          const hL = getTerrainHeight(hx - eps, hz);
          const hR = getTerrainHeight(hx + eps, hz);
          const hD = getTerrainHeight(hx, hz - eps);
          const hU = getTerrainHeight(hx, hz + eps);
          const groundNormal = new THREE.Vector3(hL - hR, 2 * eps, hD - hU).normalize();
          const hitPt = new THREE.Vector3(hx, hy, hz);
          this.spawnSurfaceImpact(
            hitPt,
            groundNormal,
            p.vel.clone().normalize(),
            'ground',
            p.isArrow,
            p.origin.distanceTo(hitPt),
            false,
            p.ammoId,
            p.retrievable
          );
        }
      }

      if (stopped || envHitDist < Infinity) {
        this.removeProjectile(i);
        continue;
      }

      p.pos.copy(nextPos);
      p.mesh.position.copy(p.pos);
      p.mesh.lookAt(p.pos.clone().add(p.vel));
    }

    this.updateImpacts(dt);
  }

  private spawnSurfaceImpact(
    point: THREE.Vector3,
    normal: THREE.Vector3,
    dir: THREE.Vector3,
    surface: ImpactSurface,
    isArrow: boolean,
    distFromOrigin: number,
    isPassThrough: boolean,
    ammoId?: AmmoTypeId,
    retrievable = false
  ): void {
    // Cap non-retrievable impacts only; retrievable arrows/bolts stay put until picked up!
    const tempCount = this.impacts.filter((im) => !im.retrievable).length;
    if (tempCount > 44) {
      const evictIdx = this.impacts.findIndex((im) => !im.retrievable);
      if (evictIdx !== -1) this.disposeImpact(evictIdx);
    }

    // Scale gently upward with distance so players can clearly see where long shots land
    const distScale = THREE.MathUtils.clamp(0.85 + distFromOrigin / 110, 0.85, 2.35) * (isPassThrough ? 0.72 : 1.0);
    const puffGroup = new THREE.Group();
    puffGroup.position.copy(point);

    // Orient a helper quaternion so +Y aligns with the surface normal
    const up = new THREE.Vector3(0, 1, 0);
    const normQuat = new THREE.Quaternion().setFromUnitVectors(up, normal.clone().normalize());

    // 1. Bright brief flash core for instant shot-placement readability
    const flashColor =
      isArrow
        ? 0x7dd3fc
        : surface === 'rock'
          ? 0xfff3c4
          : surface === 'flora'
            ? 0x5eead4
            : 0xfde68a;
    const flashMat = new THREE.MeshBasicMaterial({
      color: flashColor,
      transparent: true,
      opacity: isPassThrough ? 0.45 : 0.96,
      depthWrite: false,
    });
    const flash = new THREE.Mesh(this.flashGeo, flashMat);
    flash.position.copy(normal).multiplyScalar(0.08 * distScale);
    const flashBaseScale = (surface === 'rock' ? 1.5 : 1.25) * distScale;
    flash.scale.setScalar(flashBaseScale);
    puffGroup.add(flash);

    // 2. Expanding shockwave ring aligned to surface normal
    const ringColor =
      isArrow
        ? 0x67e8f9
        : surface === 'rock'
          ? 0xffcf70
          : surface === 'flora'
            ? 0x38ffda
            : 0xfde68a;
    const ringMat = new THREE.MeshBasicMaterial({
      color: ringColor,
      transparent: true,
      opacity: isPassThrough ? 0.45 : 0.82,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(this.ringGeo, ringMat);
    ring.quaternion.copy(normQuat);
    ring.position.copy(normal).multiplyScalar(0.06 * distScale);
    ring.scale.setScalar(0.65 * distScale);
    puffGroup.add(ring);

    // 3. Billowing dust / spore plume puffs
    const puffs: { mesh: THREE.Mesh; vel: THREE.Vector3; growRate: number }[] = [];
    const puffCount = surface === 'ground' ? 3 : surface === 'flora' ? 2 : 1;
    const puffColor =
      surface === 'flora'
        ? isPassThrough
          ? 0x4be3d2
          : 0x38bdf8
        : surface === 'rock'
          ? 0xcbd5e1
          : 0x94a3b8;
    for (let pi = 0; pi < puffCount; pi++) {
      const pMat = new THREE.MeshBasicMaterial({
        color: surface === 'ground' && pi === 0 ? 0xd6d3d1 : puffColor,
        transparent: true,
        opacity: surface === 'ground' ? 0.58 : 0.48,
        depthWrite: false,
      });
      const pm = new THREE.Mesh(this.puffGeo, pMat);
      pm.position.copy(normal).multiplyScalar(0.1 * distScale);
      const basePScale = (surface === 'ground' ? 0.85 : 0.65) * distScale;
      pm.scale.setScalar(basePScale);
      puffGroup.add(pm);
      const jitter = new THREE.Vector3(
        (Math.random() - 0.5) * 1.1,
        Math.random() * 0.6,
        (Math.random() - 0.5) * 1.1
      );
      const vel = normal
        .clone()
        .multiplyScalar((surface === 'ground' ? 2.4 : 1.6) + pi * 0.75)
        .add(jitter);
      vel.y += 1.2 + pi * 0.4;
      puffs.push({ mesh: pm, vel, growRate: (surface === 'ground' ? 2.8 : 2.1) * distScale });
    }

    // 4. Surface-specific debris / ricochet sparks / alien spores
    const specks: {
      mesh: THREE.Mesh;
      vel: THREE.Vector3;
      gravity: number;
      isSpark?: boolean;
      bounce?: boolean;
      baseOpacity: number;
    }[] = [];

    const refl = dir.clone().reflect(normal).normalize();
    if (surface === 'rock') {
      // Bright ricochet spark streaks shooting off the reflected normal + crystal stone chips
      const sparkCount = isArrow ? 5 : 9;
      for (let s = 0; s < sparkCount; s++) {
        const sparkColor = s % 3 === 0 ? 0xffffff : s % 3 === 1 ? 0xffd166 : 0xff9f1c;
        const sm = new THREE.Mesh(
          this.sparkGeo,
          new THREE.MeshBasicMaterial({
            color: sparkColor,
            transparent: true,
            opacity: 0.98,
            depthWrite: false,
          })
        );
        sm.position.copy(normal).multiplyScalar(0.08);
        const spread = new THREE.Vector3(
          (Math.random() - 0.5) * 1.25,
          (Math.random() - 0.35) * 1.15,
          (Math.random() - 0.5) * 1.25
        );
        const vel = refl
          .clone()
          .add(spread)
          .normalize()
          .multiplyScalar(5.5 + Math.random() * 7.5);
        sm.scale.setScalar(distScale * 0.9);
        sm.lookAt(sm.position.clone().add(vel));
        puffGroup.add(sm);
        specks.push({ mesh: sm, vel, gravity: 11.5, isSpark: true, baseOpacity: 0.98 });
      }
      // 5 angular stone / alien crystal chips
      for (let c = 0; c < 5; c++) {
        const chipColor = c === 0 ? 0x38bdf8 : c === 1 ? 0xc084fc : 0x94a3b8;
        const cm = new THREE.Mesh(
          this.speckGeo,
          new THREE.MeshBasicMaterial({
            color: chipColor,
            transparent: true,
            opacity: 0.9,
          })
        );
        cm.position.copy(normal).multiplyScalar(0.08);
        cm.scale.setScalar(0.85 * distScale);
        const vel = normal
          .clone()
          .multiplyScalar(2.6 + Math.random() * 2.5)
          .add(
            new THREE.Vector3(
              (Math.random() - 0.5) * 3.8,
              1.6 + Math.random() * 2.8,
              (Math.random() - 0.5) * 3.8
            )
          );
        puffGroup.add(cm);
        specks.push({ mesh: cm, vel, gravity: 12.5, bounce: true, baseOpacity: 0.9 });
      }
    } else if (surface === 'flora') {
      // Glowing bioluminescent spores + drifting bark/leaf flecks
      const sporeCount = isPassThrough ? 6 : 9;
      for (let s = 0; s < sporeCount; s++) {
        const col =
          s % 4 === 0
            ? 0x38ffda
            : s % 4 === 1
              ? 0x7dd3fc
              : s % 4 === 2
                ? 0xc084fc
                : 0x334155;
        const sm = new THREE.Mesh(
          this.speckGeo,
          new THREE.MeshBasicMaterial({
            color: col,
            transparent: true,
            opacity: 0.92,
          })
        );
        sm.position.copy(normal).multiplyScalar(0.06);
        const isSpore = s % 4 !== 3;
        sm.scale.setScalar((isSpore ? 0.72 : 1.05) * distScale);
        const vel = normal
          .clone()
          .multiplyScalar(1.2 + Math.random() * 2.8)
          .add(
            new THREE.Vector3(
              (Math.random() - 0.5) * 3.2,
              0.8 + Math.random() * 2.4,
              (Math.random() - 0.5) * 3.2
            )
          );
        puffGroup.add(sm);
        specks.push({
          mesh: sm,
          vel,
          gravity: isSpore ? 1.8 : 9.0,
          baseOpacity: 0.92,
        });
      }
    } else {
      // Ground: flying dirt clods + brief hot amber sparks for bullets
      const speckCount = isArrow ? 6 : 9;
      for (let s = 0; s < speckCount; s++) {
        const isHot = !isArrow && s < 2;
        const sm = new THREE.Mesh(
          isHot ? this.sparkGeo : this.speckGeo,
          new THREE.MeshBasicMaterial({
            color: isArrow ? 0x7dd3fc : isHot ? 0xffd166 : s % 2 === 0 ? 0xcbd5e1 : 0x64748b,
            transparent: true,
            opacity: isHot ? 0.96 : 0.88,
          })
        );
        sm.position.copy(normal).multiplyScalar(0.06);
        sm.scale.setScalar((isHot ? 0.85 : 0.95) * distScale);
        const ang = (s / speckCount) * Math.PI * 2 + Math.random() * 0.55;
        const spd = (isArrow ? 1.3 : 2.1) + Math.random() * (isHot ? 4.2 : 2.4);
        const vel = new THREE.Vector3(
          Math.cos(ang) * spd,
          (isHot ? 3.8 : 2.6) + Math.random() * 2.8,
          Math.sin(ang) * spd
        );
        if (isHot) sm.lookAt(sm.position.clone().add(vel));
        puffGroup.add(sm);
        specks.push({
          mesh: sm,
          vel,
          gravity: isHot ? 11.0 : 12.0,
          isSpark: isHot,
          bounce: !isHot,
          baseOpacity: isHot ? 0.96 : 0.88,
        });
      }
    }

    this.scene.add(puffGroup);
    this.impacts.push({
      group: puffGroup,
      age: 0,
      maxAge: surface === 'flora' ? 0.95 : surface === 'ground' ? 0.82 : 0.58,
      kind: 'puff',
      surface,
      scaleMul: distScale,
      flash,
      puffs,
      specks,
      ring,
    });

    // 5. For arrows & bolts hitting solid surfaces:
    //    - Retrievable arrows/bolts stay put indefinitely with a glowing fletching bead until collected via [E]
    //    - Non-retrievable ones fade out and despawn after 5.5s
    if (isArrow && !isPassThrough) {
      const stuckGroup = new THREE.Group();
      stuckGroup.position.copy(point).addScaledVector(normal, 0.02);
      const shaft = new THREE.Mesh(
        new THREE.CylinderGeometry(0.015, 0.015, 0.58, 5),
        new THREE.MeshBasicMaterial({
          color: retrievable ? 0x34d399 : 0x52f2ff,
          transparent: true,
          opacity: retrievable ? 0.96 : 0.85,
        })
      );
      shaft.rotation.x = Math.PI / 2;
      shaft.position.z = -0.18;
      stuckGroup.add(shaft);
      if (retrievable) {
        const tipGlow = new THREE.Mesh(
          new THREE.SphereGeometry(0.042, 8, 6),
          new THREE.MeshBasicMaterial({
            color: 0x6ee7b7,
            transparent: true,
            opacity: 0.95,
          })
        );
        tipGlow.position.z = -0.46;
        stuckGroup.add(tipGlow);
      }
      stuckGroup.lookAt(point.clone().add(dir));
      this.scene.add(stuckGroup);
      this.impacts.push({
        group: stuckGroup,
        age: 0,
        maxAge: retrievable ? Number.POSITIVE_INFINITY : 5.5,
        kind: 'stuck_arrow',
        arrowId: retrievable ? this.arrowIdCounter++ : undefined,
        ammoId: retrievable ? ammoId : undefined,
        ammoLabel: retrievable && ammoId ? AMMO_DEFS[ammoId].name : undefined,
        retrievable,
        baseRot: stuckGroup.rotation.clone(),
      });
    }
  }

  public findNearbyRetrievableArrow(
    playerPos: THREE.Vector3,
    maxRange = 3.2
  ): { id: number; ammoId: AmmoTypeId; label: string; dist: number } | null {
    let best: { id: number; ammoId: AmmoTypeId; label: string; dist: number } | null = null;
    for (const imp of this.impacts) {
      if (!imp.retrievable || imp.arrowId === undefined || !imp.ammoId) continue;
      const dist = Math.hypot(
        imp.group.position.x - playerPos.x,
        imp.group.position.z - playerPos.z
      );
      const dy = Math.abs(imp.group.position.y - playerPos.y);
      if (dist <= maxRange && dy <= 2.8 && (!best || dist < best.dist)) {
        best = {
          id: imp.arrowId,
          ammoId: imp.ammoId,
          label: imp.ammoLabel ?? AMMO_DEFS[imp.ammoId].name,
          dist,
        };
      }
    }
    return best;
  }

  public retrieveArrow(arrowId: number): { ammoId: AmmoTypeId; label: string } | null {
    const idx = this.impacts.findIndex((im) => im.retrievable && im.arrowId === arrowId);
    if (idx === -1) return null;
    const imp = this.impacts[idx];
    const ammoId = imp.ammoId;
    if (!ammoId) return null;
    const label = imp.ammoLabel ?? AMMO_DEFS[ammoId].name;
    this.disposeImpact(idx);
    return { ammoId, label };
  }

  public clearRetrievableArrows(): void {
    for (let i = this.impacts.length - 1; i >= 0; i--) {
      if (this.impacts[i].kind === 'stuck_arrow') {
        this.disposeImpact(i);
      }
    }
  }

  private updateImpacts(dt: number): void {
    for (let i = this.impacts.length - 1; i >= 0; i--) {
      const imp = this.impacts[i];
      imp.age += dt;
      if (imp.age >= imp.maxAge) {
        this.disposeImpact(i);
        continue;
      }
      const t = imp.age / imp.maxAge;
      const sm = imp.scaleMul ?? 1.0;
      if (imp.kind === 'puff') {
        if (imp.flash) {
          // Ultra-crisp flash fades out in first 22% of impact lifetime
          const ft = Math.min(1, imp.age / 0.14);
          const fScale = sm * (1.35 + ft * 1.15);
          imp.flash.scale.setScalar(fScale);
          (imp.flash.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.95 * (1 - ft));
          imp.flash.visible = ft < 1;
        }
        if (imp.ring) {
          const sc = sm * (0.65 + t * 5.2);
          imp.ring.scale.set(sc, sc, sc);
          (imp.ring.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.82 * (1 - t));
        }
        if (imp.puffs) {
          for (const pf of imp.puffs) {
            pf.mesh.position.addScaledVector(pf.vel, dt);
            pf.vel.multiplyScalar(Math.exp(-2.8 * dt));
            const s = pf.mesh.scale.x + pf.growRate * dt;
            pf.mesh.scale.setScalar(s);
            const fade = imp.surface === 'flora' ? 0.48 : 0.58;
            (pf.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, fade * (1 - t) ** 1.15);
          }
        }
        if (imp.specks) {
          for (const sp of imp.specks) {
            sp.vel.y -= sp.gravity * dt;
            if (imp.surface === 'flora' && sp.gravity < 3) {
              sp.vel.multiplyScalar(Math.exp(-1.9 * dt));
            }
            sp.mesh.position.addScaledVector(sp.vel, dt);
            if (sp.bounce && sp.mesh.position.y < 0.02 && imp.surface === 'ground') {
              sp.mesh.position.y = 0.02;
              sp.vel.y = Math.abs(sp.vel.y) * 0.28;
              sp.vel.x *= 0.6;
              sp.vel.z *= 0.6;
            }
            if (sp.isSpark) {
              sp.mesh.lookAt(sp.mesh.position.clone().add(sp.vel));
            }
            (sp.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(
              0,
              sp.baseOpacity * (1 - t) ** (sp.isSpark ? 0.9 : 1.1)
            );
          }
        }
      } else if (imp.kind === 'stuck_arrow' && imp.baseRot) {
        // Subtle twang vibration right after hitting the dirt/bark
        if (imp.age < 0.35) {
          const vib = Math.sin(imp.age * 52) * 0.07 * (1 - imp.age / 0.35);
          imp.group.rotation.x = imp.baseRot.x + vib;
        }
        if (imp.retrievable) {
          // Gentle pulse on the emerald fletching beacon so players can spot recoverable arrows in grass
          const tip = imp.group.children[1] as THREE.Mesh | undefined;
          if (tip) {
            const p = 0.85 + Math.sin(imp.age * 4.5) * 0.25;
            tip.scale.setScalar(p);
          }
        } else if (t > 0.72) {
          const fade = Math.max(0, (1 - t) / 0.28);
          imp.group.traverse((c) => {
            if ((c as THREE.Mesh).isMesh) {
              ((c as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 0.85 * fade;
            }
          });
        }
      }
    }
  }

  private disposeImpact(index: number): void {
    const imp = this.impacts[index];
    this.scene.remove(imp.group);
    imp.group.traverse((c) => {
      if ((c as THREE.Mesh).isMesh) {
        const m = c as THREE.Mesh;
        if (
          m.geometry !== this.speckGeo &&
          m.geometry !== this.sparkGeo &&
          m.geometry !== this.puffGeo &&
          m.geometry !== this.flashGeo &&
          m.geometry !== this.ringGeo
        ) {
          m.geometry.dispose();
        }
        (m.material as THREE.Material).dispose();
      }
    });
    this.impacts.splice(index, 1);
  }

  private removeProjectile(index: number): void {
    const p = this.projectiles[index];
    this.scene.remove(p.mesh);
    p.mesh.geometry.dispose();
    (p.mesh.material as THREE.Material).dispose();
    this.projectiles.splice(index, 1);
  }
}
