import * as THREE from 'three';
import { AMMO_DEFS, WEAPON_DEFS } from './config';
import { getTerrainHeight } from './terrain';
import { AmmoTypeId, VitalOrgan, WeaponId } from './types';

export interface ActiveProjectile {
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  gravityScale: number;
  windDriftScale: number;
  damage: number;
  bleed: number;
  penetration: number;
  weaponName: string;
  ammoName: string;
  origin: THREE.Vector3;
  age: number;
}

export interface ProjectileHitResult {
  animalId: string;
  organ: VitalOrgan;
  damage: number;
  bleed: number;
  penetration: number;
  weaponName: string;
  ammoName: string;
  distance: number;
}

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

  // Detachable angled box magazine & trigger guard
  const mag = new THREE.Mesh(
    new THREE.BoxGeometry(0.03, 0.055, 0.095),
    rubberMat
  );
  mag.position.set(0, -0.062, -0.115);
  mag.rotation.x = -0.12;
  viper7.add(mag);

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

  const boltCore = new THREE.Mesh(
    new THREE.CylinderGeometry(0.013, 0.013, 0.12, 10),
    chromeBolt
  );
  boltCore.rotation.x = Math.PI / 2;
  boltCore.position.set(0.01, 0.03, -0.07);
  viper7.add(boltCore);

  const boltStem = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0045, 0.0055, 0.045, 8),
    barrelSteel
  );
  boltStem.position.set(0.032, 0.016, -0.018);
  boltStem.rotation.z = -0.95;
  boltStem.rotation.x = 0.25;
  viper7.add(boltStem);

  const boltKnob = new THREE.Mesh(
    new THREE.SphereGeometry(0.012, 10, 8),
    rubberMat
  );
  boltKnob.position.set(0.048, 0.001, -0.012);
  viper7.add(boltKnob);

  // Free-Floating Barrel + Compact Muzzle Suppressor/Compensator
  const rBarrel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.011, 0.015, 0.62, 12),
    barrelSteel
  );
  rBarrel.rotation.x = Math.PI / 2;
  rBarrel.position.set(0, 0.027, -0.49);
  viper7.add(rBarrel);

  const suppressor = new THREE.Mesh(
    new THREE.CylinderGeometry(0.019, 0.019, 0.12, 12),
    barrelSteel
  );
  suppressor.rotation.x = Math.PI / 2;
  suppressor.position.set(0, 0.027, -0.84);
  viper7.add(suppressor);

  const suppBand = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0196, 0.0196, 0.008, 12),
    nexusCyan
  );
  suppBand.rotation.x = Math.PI / 2;
  suppBand.position.set(0, 0.027, -0.795);
  viper7.add(suppBand);

  // Picatinny Rail & Scope Rings
  const rail = new THREE.Mesh(
    new THREE.BoxGeometry(0.024, 0.012, 0.19),
    metalDark
  );
  rail.position.set(0, 0.052, -0.075);
  viper7.add(rail);

  for (const rz of [-0.125, -0.025]) {
    const ring = new THREE.Mesh(
      new THREE.CylinderGeometry(0.021, 0.021, 0.018, 10),
      metalDark
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.set(0, 0.078, rz);
    viper7.add(ring);
  }

  // Flared Smart Optic Scope (Eyepiece + 30mm Tube + Turrets + Wide Objective Bell)
  const scopeEyepiece = new THREE.Mesh(
    new THREE.CylinderGeometry(0.021, 0.026, 0.075, 12),
    metalDark
  );
  scopeEyepiece.rotation.x = Math.PI / 2;
  scopeEyepiece.position.set(0, 0.078, 0.045);
  viper7.add(scopeEyepiece);

  const scopeTube = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0175, 0.0175, 0.15, 12),
    barrelSteel
  );
  scopeTube.rotation.x = Math.PI / 2;
  scopeTube.position.set(0, 0.078, -0.065);
  viper7.add(scopeTube);

  const scopeObjective = new THREE.Mesh(
    new THREE.CylinderGeometry(0.032, 0.0185, 0.11, 14),
    metalDark
  );
  scopeObjective.rotation.x = Math.PI / 2;
  scopeObjective.position.set(0, 0.078, -0.19);
  viper7.add(scopeObjective);

  const turretHousing = new THREE.Mesh(
    new THREE.BoxGeometry(0.038, 0.038, 0.036),
    metalDark
  );
  turretHousing.position.set(0, 0.078, -0.075);
  viper7.add(turretHousing);

  const topTurret = new THREE.Mesh(
    new THREE.CylinderGeometry(0.013, 0.013, 0.018, 10),
    barrelSteel
  );
  topTurret.position.set(0, 0.104, -0.075);
  viper7.add(topTurret);

  const sideTurret = new THREE.Mesh(
    new THREE.CylinderGeometry(0.013, 0.013, 0.016, 10),
    barrelSteel
  );
  sideTurret.rotation.z = Math.PI / 2;
  sideTurret.position.set(-0.025, 0.078, -0.075);
  viper7.add(sideTurret);

  const turretGlowRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.013, 0.002, 6, 12),
    nexusCyan
  );
  turretGlowRing.rotation.y = Math.PI / 2;
  turretGlowRing.position.set(-0.021, 0.078, -0.075);
  viper7.add(turretGlowRing);

  const rLens = new THREE.Mesh(
    new THREE.CylinderGeometry(0.022, 0.022, 0.008, 12),
    nexusCyan
  );
  rLens.rotation.x = Math.PI / 2;
  rLens.position.set(0, 0.078, 0.083);
  viper7.add(rLens);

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

  // Forward Carbon Stabilizer Rod + Weighted Cap + Glowing Cyan Tip Ring
  const stabShaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.007, 0.009, 0.28, 8),
    barrelSteel
  );
  stabShaft.rotation.x = Math.PI / 2 + 0.24;
  stabShaft.position.set(0, -0.145, -0.31);
  solstice_bow.add(stabShaft);

  const stabWeight = new THREE.Mesh(
    new THREE.CylinderGeometry(0.016, 0.015, 0.058, 10),
    rubberMat
  );
  stabWeight.rotation.x = Math.PI / 2 + 0.24;
  stabWeight.position.set(0, -0.18, -0.45);
  solstice_bow.add(stabWeight);

  const stabGlowRing = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0165, 0.0165, 0.006, 10),
    nexusCyan
  );
  stabGlowRing.rotation.x = Math.PI / 2 + 0.24;
  stabGlowRing.position.set(0, -0.186, -0.476);
  solstice_bow.add(stabGlowRing);

  // Sight Mount Bar + Circular Optic Sight Housing + Glowing Aim Pin
  const sightArm = new THREE.Mesh(
    new THREE.BoxGeometry(0.012, 0.016, 0.11),
    metalDark
  );
  sightArm.position.set(-0.02, 0.06, -0.22);
  solstice_bow.add(sightArm);

  const sightRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.022, 0.0035, 6, 14),
    barrelSteel
  );
  sightRing.position.set(-0.026, 0.06, -0.275);
  solstice_bow.add(sightRing);

  const sightPin = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.0045, 0),
    glowCyan
  );
  sightPin.position.set(-0.026, 0.06, -0.275);
  solstice_bow.add(sightPin);

  // Bowstring & Buss Cables + Glowing String Accents
  const bowString = new THREE.Mesh(
    new THREE.CylinderGeometry(0.002, 0.002, 0.82, 6),
    chromeBolt
  );
  bowString.position.set(0, 0, 0.065);
  solstice_bow.add(bowString);

  const bussCable = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0018, 0.0018, 0.8, 5),
    barrelSteel
  );
  bussCable.position.set(0.014, 0, 0.025);
  solstice_bow.add(bussCable);

  for (const sy of [-0.14, 0.14]) {
    const strGlow = new THREE.Mesh(
      new THREE.CylinderGeometry(0.003, 0.003, 0.04, 6),
      nexusCyan
    );
    strGlow.position.set(0, sy, 0.065);
    solstice_bow.add(strGlow);
  }

  // Nocked Carbon Arrow with Broadhead & Glowing Cyan Fletchings
  const arrowShaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0045, 0.0045, 0.54, 6),
    barrelSteel
  );
  arrowShaft.rotation.x = Math.PI / 2;
  arrowShaft.position.set(0, 0.02, -0.19);
  solstice_bow.add(arrowShaft);

  const broadhead = new THREE.Mesh(
    new THREE.ConeGeometry(0.012, 0.045, 3),
    chromeBolt
  );
  broadhead.rotation.x = -Math.PI / 2;
  broadhead.position.set(0, 0.02, -0.475);
  solstice_bow.add(broadhead);

  const fletch = new THREE.Mesh(
    new THREE.BoxGeometry(0.018, 0.018, 0.055),
    nexusCyan
  );
  fletch.position.set(0, 0.02, 0.03);
  solstice_bow.add(fletch);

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
  thumper_carbine.add(new THREE.Mesh(leverGeo, barrelSteel));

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

  const rearSightBase = new THREE.Mesh(
    new THREE.BoxGeometry(0.026, 0.022, 0.032),
    titaniumMat
  );
  rearSightBase.position.set(0, 0.062, -0.02);
  thumper_carbine.add(rearSightBase);

  const ghostRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.0085, 0.0022, 6, 12),
    metalDark
  );
  ghostRing.position.set(0, 0.068, -0.02);
  thumper_carbine.add(ghostRing);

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

  // 6-Shot Fluted Titanium Cylinder
  const cyl = new THREE.Mesh(
    new THREE.CylinderGeometry(0.028, 0.028, 0.074, 14),
    titaniumMat
  );
  cyl.rotation.x = Math.PI / 2;
  cyl.position.set(0, 0.025, -0.076);
  obsidian_magnum.add(cyl);

  for (let f = 0; f < 6; f++) {
    const ang = (f / 6) * Math.PI * 2;
    const flute = new THREE.Mesh(
      new THREE.CylinderGeometry(0.006, 0.006, 0.052, 6),
      barrelSteel
    );
    flute.rotation.x = Math.PI / 2;
    flute.position.set(
      Math.cos(ang) * 0.0255,
      0.025 + Math.sin(ang) * 0.0255,
      -0.076
    );
    obsidian_magnum.add(flute);
  }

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

  const revRearSight = new THREE.Mesh(
    new THREE.BoxGeometry(0.02, 0.012, 0.018),
    metalDark
  );
  revRearSight.position.set(0, 0.066, -0.02);
  obsidian_magnum.add(revRearSight);

  for (const sx of [-0.006, 0.006]) {
    const rearDot = new THREE.Mesh(
      new THREE.SphereGeometry(0.0025, 6, 6),
      nexusCyan
    );
    rearDot.position.set(sx, 0.068, -0.011);
    obsidian_magnum.add(rearDot);
  }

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

  // 5. Binoculars
  const binoculars = new THREE.Group();
  for (const s of [-0.045, 0.045]) {
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.032, 0.18, 6), metalDark);
    tube.rotation.x = Math.PI / 2;
    tube.position.set(s, 0, -0.08);
    binoculars.add(tube);
    const optic = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.01, 6), glowCyan);
    optic.rotation.x = Math.PI / 2;
    optic.position.set(s, 0, -0.17);
    binoculars.add(optic);
  }

  return {
    viper7,
    solstice_bow,
    thumper_carbine,
    obsidian_magnum,
    binoculars,
  };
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
  private raycaster = new THREE.Raycaster();
  private bulletGeo = createBulletGeometry();

  constructor(scene: THREE.Scene) {
    this.scene = scene;
  }

  public spawnProjectile(
    weaponId: WeaponId,
    ammoId: AmmoTypeId,
    origin: THREE.Vector3,
    direction: THREE.Vector3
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

    const speed = w.muzzleVelocity * a.velocityMul;
    this.projectiles.push({
      mesh,
      pos: origin.clone(),
      vel: direction.clone().normalize().multiplyScalar(speed),
      gravityScale: w.gravityScale,
      windDriftScale: w.windDriftScale,
      damage: w.baseDamage,
      bleed: w.baseBleed * a.bleedBonus,
      penetration: w.penetration * a.penetration,
      weaponName: w.name,
      ammoName: a.name,
      origin: origin.clone(),
      age: 0,
    });
  }

  public update(
    dt: number,
    windAngle: number,
    windSpeed: number,
    targets: THREE.Object3D[],
    onHit: (hit: ProjectileHitResult) => void
  ): void {
    const windX = Math.cos(windAngle) * windSpeed;
    const windZ = Math.sin(windAngle) * windSpeed;
    const nextPos = new THREE.Vector3();
    const segDir = new THREE.Vector3();

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.age += dt;
      if (p.age > 3.5) {
        this.removeProjectile(i);
        continue;
      }

      // Apply gravity & wind drift
      p.vel.y -= 9.81 * p.gravityScale * dt;
      p.vel.x += windX * p.windDriftScale * dt;
      p.vel.z += windZ * p.windDriftScale * dt;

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

      if (segLen > 0.0001) {
        segDir.divideScalar(segLen);
        this.raycaster.set(p.pos, segDir);
        this.raycaster.far = Math.min(segLen + 0.15, terrainHitDist);

        const intersects = this.raycaster.intersectObjects(targets, false);
        if (intersects.length > 0 && intersects[0].distance <= terrainHitDist) {
          // Prioritize vital organ hit if ray passes through body into heart/lungs/brain
          let chosen = intersects[0];
          const organPriority: Record<VitalOrgan, number> = {
            brain: 5,
            heart: 4,
            spine: 3,
            lungs: 2,
            flesh: 1,
          };
          for (const hit of intersects) {
            if (hit.distance - intersects[0].distance > 1.4) break;
            const o1 = (chosen.object.userData?.vitalOrgan as VitalOrgan) || 'flesh';
            const o2 = (hit.object.userData?.vitalOrgan as VitalOrgan) || 'flesh';
            if (organPriority[o2] > organPriority[o1]) {
              chosen = hit;
            }
          }

          const animalId = chosen.object.userData?.animalId as string | undefined;
          const organ =
            (chosen.object.userData?.vitalOrgan as VitalOrgan) || 'flesh';
          if (animalId) {
            onHit({
              animalId,
              organ,
              damage: p.damage,
              bleed: p.bleed,
              penetration: p.penetration,
              weaponName: p.weaponName,
              ammoName: p.ammoName,
              distance: p.origin.distanceTo(chosen.point),
            });
            this.removeProjectile(i);
            continue;
          }
        }
      }

      if (terrainHitDist < Infinity) {
        this.removeProjectile(i);
        continue;
      }

      p.pos.copy(nextPos);
      p.mesh.position.copy(p.pos);
      p.mesh.lookAt(p.pos.clone().add(p.vel));
    }
  }

  private removeProjectile(index: number): void {
    const p = this.projectiles[index];
    this.scene.remove(p.mesh);
    p.mesh.geometry.dispose();
    (p.mesh.material as THREE.Material).dispose();
    this.projectiles.splice(index, 1);
  }
}
