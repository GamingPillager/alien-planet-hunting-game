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
  damage: number;
  bleed: number;
  penetration: number; // initial effective penetration power
  remainingPen: number; // remaining penetration budget after passing through targets
  caliberClass: number;
  isArrow: boolean;
  weaponName: string;
  ammoName: string;
  origin: THREE.Vector3;
  age: number;
  hitAnimalIds: Set<string>;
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

  return {
    viper7,
    solstice_bow,
    thumper_carbine,
    obsidian_magnum,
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
  private impacts: {
    group: THREE.Group;
    age: number;
    maxAge: number;
    kind: 'puff' | 'stuck_arrow';
    baseRot?: THREE.Euler;
    specks?: { mesh: THREE.Mesh; vel: THREE.Vector3 }[];
    ring?: THREE.Mesh;
  }[] = [];
  private raycaster = new THREE.Raycaster();
  private bulletGeo = createBulletGeometry();
  private speckGeo = new THREE.DodecahedronGeometry(0.055, 0);
  private ringGeo = new THREE.RingGeometry(0.08, 0.22, 16);

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.ringGeo.rotateX(-Math.PI / 2);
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
    }
  ): void {
    const w = WEAPON_DEFS[weaponId];
    const a = AMMO_DEFS[ammoId];
    const isArrow = weaponId === 'solstice_bow';

    let geo: THREE.BufferGeometry;
    if (isArrow) {
      geo = new THREE.CylinderGeometry(0.015, 0.015, 0.55, 5);
      geo.rotateX(Math.PI / 2);
    } else {
      geo = this.bulletGeo.clone();
    }

    const mat = new THREE.MeshBasicMaterial({
      color: isArrow ? 0x52f2ff : 0xffd269,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(origin);
    mesh.lookAt(origin.clone().add(direction));
    this.scene.add(mesh);

    const speed = (statOverride?.muzzleVelocity ?? w.muzzleVelocity) * a.velocityMul;
    const basePen = (statOverride?.penetration ?? w.penetration) * a.penetration;
    this.projectiles.push({
      mesh,
      pos: origin.clone(),
      vel: direction.clone().normalize().multiplyScalar(speed),
      initialSpeed: Math.max(1, speed),
      gravityScale: w.gravityScale,
      windDriftScale: statOverride?.windDriftScale ?? w.windDriftScale,
      damage: statOverride?.baseDamage ?? w.baseDamage,
      bleed: (statOverride?.baseBleed ?? w.baseBleed) * a.bleedBonus,
      penetration: basePen,
      remainingPen: basePen,
      caliberClass: w.caliberClass,
      isArrow,
      weaponName: w.name,
      ammoName: a.name,
      origin: origin.clone(),
      age: 0,
      hitAnimalIds: new Set<string>(),
    });
  }

  public update(
    dt: number,
    windAngle: number,
    windSpeed: number,
    targets: THREE.Object3D[],
    onHit: (hit: ProjectileHitResult) => void,
    getSpeciesId?: (animalId: string) => SpeciesId | undefined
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

      // Apply gravity, slight aerodynamic drag over distance, & wind drift
      p.vel.y -= 9.81 * p.gravityScale * dt;
      p.vel.x += windX * p.windDriftScale * dt;
      p.vel.z += windZ * p.windDriftScale * dt;
      const drag = Math.max(0.86, 1 - 0.08 * dt);
      p.vel.multiplyScalar(drag);

      nextPos.copy(p.pos).addScaledVector(p.vel, dt);
      segDir.copy(nextPos).sub(p.pos);
      const segLen = segDir.length();
      // Sample terrain along the segment so fast rifle rounds don't pass through hill crests
      let terrainHitDist = Infinity;
      const steps = segLen > 6 ? 3 : 1;
      for (let s = 1; s <= steps; s++) {
        const t = s / steps;
        const sx = p.pos.x + (nextPos.x - p.pos.x) * t;
        const sy = p.pos.y + (nextPos.y - p.pos.y) * t;
        const sz = p.pos.z + (nextPos.z - p.pos.z) * t;
        if (sy <= getTerrainHeight(sx, sz)) {
          terrainHitDist = segLen * t;
          break;
        }
      }

      let stopped = false;

      if (segLen > 0.0001) {
        segDir.divideScalar(segLen);
        this.raycaster.set(p.pos, segDir);
        this.raycaster.far = Math.min(segLen, terrainHitDist);

        const intersects = this.raycaster.intersectObjects(targets, false);
        if (intersects.length > 0 && intersects[0].distance <= terrainHitDist) {
          // Group all raycast intersections along this segment by animal, preserving front-to-back order
          const animalOrder: string[] = [];
          const hitsByAnimal = new Map<string, THREE.Intersection[]>();
          for (const hit of intersects) {
            if (hit.distance > terrainHitDist) break;
            const animalId = hit.object.userData?.animalId as string | undefined;
            if (!animalId || p.hitAnimalIds.has(animalId)) continue;
            if (!hitsByAnimal.has(animalId)) {
              animalOrder.push(animalId);
              hitsByAnimal.set(animalId, []);
            }
            hitsByAnimal.get(animalId)!.push(hit);
          }

          for (const targetAnimalId of animalOrder) {
            const animalHits = hitsByAnimal.get(targetAnimalId)!;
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
            const rangeFalloff = Math.max(0.55, 1 - Math.max(0, distFromOrigin - 85) / 420);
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

      if (terrainHitDist < Infinity && !stopped) {
        const tHit = segLen > 0.0001 ? Math.min(1, terrainHitDist / segLen) : 0;
        const hx = p.pos.x + (nextPos.x - p.pos.x) * tHit;
        const hz = p.pos.z + (nextPos.z - p.pos.z) * tHit;
        const hy = getTerrainHeight(hx, hz);
        this.spawnGroundImpact(
          new THREE.Vector3(hx, hy, hz),
          p.vel.clone().normalize(),
          p.isArrow
        );
      }

      if (stopped || terrainHitDist < Infinity) {
        this.removeProjectile(i);
        continue;
      }

      p.pos.copy(nextPos);
      p.mesh.position.copy(p.pos);
      p.mesh.lookAt(p.pos.clone().add(p.vel));
    }

    this.updateImpacts(dt);
  }

  private spawnGroundImpact(point: THREE.Vector3, dir: THREE.Vector3, isArrow: boolean): void {
    // Cap active impacts so long sessions stay lightweight
    if (this.impacts.length > 26) {
      this.disposeImpact(0);
    }

    // 1. Expanding dust/spark puff + 5 flying specks
    const puffGroup = new THREE.Group();
    puffGroup.position.copy(point);

    const ringMat = new THREE.MeshBasicMaterial({
      color: isArrow ? 0x67e8f9 : 0xfde68a,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(this.ringGeo, ringMat);
    ring.position.y = 0.06;
    puffGroup.add(ring);

    const specks: { mesh: THREE.Mesh; vel: THREE.Vector3 }[] = [];
    const speckColor = isArrow ? 0x7dd3fc : 0xd6d3d1;
    for (let s = 0; s < 5; s++) {
      const sm = new THREE.Mesh(
        this.speckGeo,
        new THREE.MeshBasicMaterial({
          color: s === 0 && !isArrow ? 0xfbbf24 : speckColor,
          transparent: true,
          opacity: 0.85,
        })
      );
      sm.position.set(0, 0.06, 0);
      const ang = (s / 5) * Math.PI * 2 + Math.random() * 0.6;
      const spd = isArrow ? 1.1 + Math.random() * 1.1 : 1.8 + Math.random() * 1.8;
      puffGroup.add(sm);
      specks.push({
        mesh: sm,
        vel: new THREE.Vector3(Math.cos(ang) * spd, 2.1 + Math.random() * 1.8, Math.sin(ang) * spd),
      });
    }
    this.scene.add(puffGroup);
    this.impacts.push({ group: puffGroup, age: 0, maxAge: 0.68, kind: 'puff', specks, ring });

    // 2. For arrows, leave the shaft visibly stuck angled into the ground for 12s
    if (isArrow) {
      const stuckGroup = new THREE.Group();
      stuckGroup.position.set(point.x, point.y + 0.02, point.z);
      const shaft = new THREE.Mesh(
        new THREE.CylinderGeometry(0.015, 0.015, 0.58, 5),
        new THREE.MeshBasicMaterial({ color: 0x52f2ff, transparent: true, opacity: 0.92 })
      );
      shaft.rotation.x = Math.PI / 2;
      shaft.position.z = -0.18;
      stuckGroup.add(shaft);
      stuckGroup.lookAt(point.clone().add(dir));
      this.scene.add(stuckGroup);
      this.impacts.push({
        group: stuckGroup,
        age: 0,
        maxAge: 12.0,
        kind: 'stuck_arrow',
        baseRot: stuckGroup.rotation.clone(),
      });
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
      if (imp.kind === 'puff') {
        if (imp.ring) {
          const sc = 0.6 + t * 3.8;
          imp.ring.scale.set(sc, 1, sc);
          (imp.ring.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.72 * (1 - t));
        }
        if (imp.specks) {
          for (const sp of imp.specks) {
            sp.vel.y -= 9.5 * dt;
            sp.mesh.position.addScaledVector(sp.vel, dt);
            if (sp.mesh.position.y < 0.02) sp.mesh.position.y = 0.02;
            (sp.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.85 * (1 - t));
          }
        }
      } else if (imp.kind === 'stuck_arrow' && imp.baseRot) {
        // Subtle twang vibration right after hitting the dirt
        if (imp.age < 0.35) {
          const vib = Math.sin(imp.age * 52) * 0.07 * (1 - imp.age / 0.35);
          imp.group.rotation.x = imp.baseRot.x + vib;
        }
        if (t > 0.82) {
          const fade = Math.max(0, (1 - t) / 0.18);
          imp.group.traverse((c) => {
            if ((c as THREE.Mesh).isMesh) {
              ((c as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 0.92 * fade;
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
        if (m.geometry !== this.speckGeo && m.geometry !== this.ringGeo) {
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
