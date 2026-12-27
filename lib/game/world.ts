import * as THREE from 'three';
import {
  OUTPOST_POS,
  RENDER_FAR_DISTANCE,
  WORLD_SIZE,
} from './config';
import { applyFloraWindAndCameraFade, FloraShaderUniforms } from './shaders';
import {
  getTerrainHeight,
  getTerrainNormal,
  TERRAIN_HEIGHT_GRID,
  TERRAIN_SEGMENTS,
  WATER_LEVEL,
} from './terrain';
import {
  createAlienGroundTexture,
  createAlienSpaceSkyTexture,
  createMushroomCapTexture,
  createMushroomGillTexture,
  createMushroomStalkTexture,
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
  trunkRadius: number;
  standHeight: number;
  totalHeight: number;
}

export interface ShootingStar {
  line: THREE.Line;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
}

export interface AlienWorld {
  skyMesh: THREE.Mesh;
  sunLight: THREE.DirectionalLight;
  moonLight: THREE.DirectionalLight;
  hemiLight: THREE.HemisphereLight;
  ambientLight: THREE.AmbientLight;
  waterMesh: THREE.Mesh;
  floraUniforms: FloraShaderUniforms;
  bushes: BushCluster[];
  trees: TallTree[];
  rainSystem: THREE.LineSegments;
  rainPositions: Float32Array;
  spores: THREE.Points;
  shootingStars: ShootingStar[];
  campBeacon: THREE.PointLight;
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

/**
 * Builds a 3D deployable Canopy Tree Hunting Stand mounted onto a TallTree.
 */
export function createTreeStandMesh(tree: TallTree): THREE.Group {
  const group = new THREE.Group();
  group.position.set(tree.x, tree.y, tree.z);

  const deckMat = new THREE.MeshStandardMaterial({
    color: 0x5c4332,
    roughness: 0.8,
    flatShading: true,
  });
  const metalMat = new THREE.MeshStandardMaterial({
    color: 0x374151,
    metalness: 0.65,
    roughness: 0.35,
    flatShading: true,
  });
  const railMat = new THREE.MeshStandardMaterial({
    color: 0x22d3ee,
    emissive: 0x0891b2,
    emissiveIntensity: 0.6,
    roughness: 0.4,
  });

  const h = tree.standHeight;
  const platRadius = Math.max(1.85, tree.trunkRadius + 1.25);

  // Hexagonal platform deck + angled support struts
  const deck = new THREE.Mesh(
    new THREE.CylinderGeometry(platRadius, platRadius * 0.92, 0.2, 6),
    deckMat
  );
  deck.position.y = h;
  deck.castShadow = true;
  deck.receiveShadow = true;
  group.add(deck);

  for (let i = 0; i < 4; i++) {
    const ang = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const strut = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.08, 1.9, 6),
      metalMat
    );
    strut.position.set(
      Math.cos(ang) * (platRadius * 0.48),
      h - 0.65,
      Math.sin(ang) * (platRadius * 0.48)
    );
    strut.rotation.z = Math.cos(ang) * 0.65;
    strut.rotation.x = -Math.sin(ang) * 0.65;
    group.add(strut);
  }

  // Waist-high safety railing & corner posts
  const railRing = new THREE.Mesh(
    new THREE.TorusGeometry(platRadius * 0.94, 0.045, 6, 12),
    railMat
  );
  railRing.rotation.x = Math.PI / 2;
  railRing.position.y = h + 0.95;
  group.add(railRing);

  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2;
    const post = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.04, 0.95, 6),
      metalMat
    );
    post.position.set(
      Math.cos(ang) * platRadius * 0.94,
      h + 0.48,
      Math.sin(ang) * platRadius * 0.94
    );
    group.add(post);
  }

  // Climbing ladder rails & rungs along +Z side of trunk
  const ladderZ = tree.trunkRadius + 0.25;
  for (const side of [-0.24, 0.24]) {
    const rail = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.03, h, 6),
      metalMat
    );
    rail.position.set(side, h * 0.5, ladderZ);
    group.add(rail);
  }
  const rungCount = Math.max(6, Math.floor(h / 0.55));
  const rungGeo = new THREE.CylinderGeometry(0.025, 0.025, 0.5, 6);
  rungGeo.rotateZ(Math.PI / 2);
  for (let r = 1; r <= rungCount; r++) {
    const rung = new THREE.Mesh(rungGeo, metalMat);
    rung.position.set(0, r * (h / (rungCount + 0.4)), ladderZ);
    group.add(rung);
  }

  // Subtle glowing beacon on railing so player can find deployed stand
  const beacon = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.14, 0),
    new THREE.MeshBasicMaterial({ color: 0x52f2ff })
  );
  beacon.position.set(0, h + 1.15, platRadius * 0.94);
  group.add(beacon);

  return group;
}

function mergeSimpleGeos(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  let totalVerts = 0;
  let totalIdx = 0;
  for (const g of geos) {
    totalVerts += g.attributes.position.count;
    totalIdx += g.index ? g.index.count : g.attributes.position.count;
  }

  const pos = new Float32Array(totalVerts * 3);
  const norm = new Float32Array(totalVerts * 3);
  const idx = new Uint32Array(totalIdx);

  let vOffset = 0;
  let iOffset = 0;
  for (const g of geos) {
    const p = g.attributes.position;
    const n = g.attributes.normal;
    for (let i = 0; i < p.count; i++) {
      pos[(vOffset + i) * 3] = p.getX(i);
      pos[(vOffset + i) * 3 + 1] = p.getY(i);
      pos[(vOffset + i) * 3 + 2] = p.getZ(i);
      if (n) {
        norm[(vOffset + i) * 3] = n.getX(i);
        norm[(vOffset + i) * 3 + 1] = n.getY(i);
        norm[(vOffset + i) * 3 + 2] = n.getZ(i);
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

  // 1. Space Skybox Dome
  const skyTex = createAlienSpaceSkyTexture();
  const skyGeo = new THREE.SphereGeometry(RENDER_FAR_DISTANCE * 0.9, 32, 20);
  const skyMat = new THREE.MeshBasicMaterial({
    map: skyTex,
    side: THREE.BackSide,
    fog: false,
    depthWrite: false,
    color: 0xffffff,
  });
  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  scene.add(skyMesh);

  // Shooting stars / orbital meteors
  const shootingStars: ShootingStar[] = [];
  for (let i = 0; i < 4; i++) {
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
    scene.add(line);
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
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.camera.near = 10;
  sunLight.shadow.camera.far = 480;
  const shadowSpan = 160;
  sunLight.shadow.camera.left = -shadowSpan;
  sunLight.shadow.camera.right = shadowSpan;
  sunLight.shadow.camera.top = shadowSpan;
  sunLight.shadow.camera.bottom = -shadowSpan;
  sunLight.shadow.bias = -0.0007;
  scene.add(sunLight);
  scene.add(sunLight.target);

  const moonLight = new THREE.DirectionalLight(0x74c7ff, 0.55);
  scene.add(moonLight);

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
  const cShore = new THREE.Color(0x215c63);
  const cLowMoss = new THREE.Color(0x1f4b4a);
  const cMidTeal = new THREE.Color(0x26415c);
  const cHighViolet = new THREE.Color(0x3a325c);
  const cTemp = new THREE.Color();
  const nTemp = new THREE.Vector3();

  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    const y = TERRAIN_HEIGHT_GRID[i];
    posAttr.setY(i, y);

    getTerrainNormal(x, z, nTemp);
    const slope = 1 - nTemp.y;

    if (y < WATER_LEVEL + 1.2) {
      cTemp.copy(cShore);
    } else if (y < 7) {
      cTemp.copy(cLowMoss).lerp(cMidTeal, (y - WATER_LEVEL) / 8.5);
    } else {
      cTemp.copy(cMidTeal).lerp(cHighViolet, Math.min(1, (y - 7) / 18));
    }

    // Steep rocky facets get slate-indigo mineral tint
    if (slope > 0.16) {
      cTemp.lerp(new THREE.Color(0x2e334a), Math.min(0.75, slope * 2.1));
    }

    // Brighten landscape albedo by 15%
    cTemp.multiplyScalar(1.15);

    colors[i * 3] = Math.min(1, cTemp.r);
    colors[i * 3 + 1] = Math.min(1, cTemp.g);
    colors[i * 3 + 2] = Math.min(1, cTemp.b);
  }

  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();

  const groundTex = createAlienGroundTexture();
  const terrainMat = new THREE.MeshStandardMaterial({
    map: groundTex,
    vertexColors: true,
    roughness: 0.9,
    metalness: 0.05,
    flatShading: true,
  });
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  scene.add(terrainMesh);

  // 4. Bioluminescent Alien Water Plane
  const waterGeo = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, 32, 32);
  waterGeo.rotateX(-Math.PI / 2);
  const waterMat = new THREE.MeshStandardMaterial({
    color: 0x168ea6,
    emissive: 0x0e4f63,
    emissiveIntensity: 0.45,
    roughness: 0.22,
    metalness: 0.35,
    transparent: true,
    opacity: 0.84,
    flatShading: true,
  });
  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.position.y = WATER_LEVEL;
  scene.add(waterMesh);

  // 5. Need Zone Custom Ground Textures + Glowing Markers
  const zoneTextures = {
    feed: createZoneTexture('feed'),
    drink: createZoneTexture('drink'),
    sleep: createZoneTexture('sleep'),
  };

  for (const zone of needZones) {
    const zy = getTerrainHeight(zone.x, zone.z);
    const patchGeo = new THREE.PlaneGeometry(zone.radius * 1.9, zone.radius * 1.9, 6, 6);
    patchGeo.rotateX(-Math.PI / 2);
    const pAttr = patchGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pAttr.count; i++) {
      const wx = zone.x + pAttr.getX(i);
      const wz = zone.z + pAttr.getZ(i);
      pAttr.setY(i, getTerrainHeight(wx, wz) - zy + 0.08);
    }
    patchGeo.computeVertexNormals();

    const patchMat = new THREE.MeshBasicMaterial({
      map: zoneTextures[zone.type],
      transparent: true,
      depthWrite: false,
      opacity: 0.92,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    const patch = new THREE.Mesh(patchGeo, patchMat);
    patch.position.set(zone.x, zy, zone.z);
    scene.add(patch);

    // Subtle ecological props matching zone type (grazed stalks / moss cushion / mineral crystals)
    if (zone.type === 'feed') {
      const stalkGeo = new THREE.ConeGeometry(0.28, 1.35, 5);
      const stalkMat = new THREE.MeshStandardMaterial({
        color: 0x3bd98e,
        emissive: 0x1d7a4e,
        emissiveIntensity: 0.65,
        flatShading: true,
      });
      for (let k = 0; k < 7; k++) {
        const ang = (k / 7) * Math.PI * 2 + rand() * 0.4;
        const r = 3 + rand() * (zone.radius * 0.55);
        const sx = zone.x + Math.cos(ang) * r;
        const sz = zone.z + Math.sin(ang) * r;
        const sy = getTerrainHeight(sx, sz);
        const m = new THREE.Mesh(stalkGeo, stalkMat);
        m.position.set(sx, sy + 0.5, sz);
        m.rotation.set((rand() - 0.5) * 0.25, rand() * Math.PI, (rand() - 0.5) * 0.25);
        scene.add(m);
      }
    } else if (zone.type === 'sleep') {
      const nestGeo = new THREE.DodecahedronGeometry(1.1, 0);
      nestGeo.scale(1.6, 0.32, 1.3);
      const nestMat = new THREE.MeshStandardMaterial({
        color: 0x623b8f,
        emissive: 0x3b1e63,
        emissiveIntensity: 0.5,
        flatShading: true,
      });
      for (let k = 0; k < 3; k++) {
        const ang = (k / 3) * Math.PI * 2;
        const sx = zone.x + Math.cos(ang) * 4.2;
        const sz = zone.z + Math.sin(ang) * 4.2;
        const sy = getTerrainHeight(sx, sz);
        const m = new THREE.Mesh(nestGeo, nestMat);
        m.position.set(sx, sy + 0.12, sz);
        m.rotation.y = rand() * Math.PI;
        scene.add(m);
      }
    } else {
      // drink: glowing shoreline mineral crystals
      const cryGeo = new THREE.OctahedronGeometry(0.55, 0);
      cryGeo.scale(0.65, 1.8, 0.65);
      const cryMat = new THREE.MeshStandardMaterial({
        color: 0x52e8ff,
        emissive: 0x1ba3c7,
        emissiveIntensity: 0.75,
        flatShading: true,
      });
      for (let k = 0; k < 4; k++) {
        const ang = (k / 4) * Math.PI * 2;
        const sx = zone.x + Math.cos(ang) * 5.0;
        const sz = zone.z + Math.sin(ang) * 5.0;
        const sy = getTerrainHeight(sx, sz);
        const m = new THREE.Mesh(cryGeo, cryMat);
        m.position.set(sx, sy + 0.35, sz);
        m.rotation.set((rand() - 0.5) * 0.3, rand() * Math.PI, (rand() - 0.5) * 0.3);
        scene.add(m);
      }
    }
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
  const canvasMat = new THREE.MeshStandardMaterial({
    color: 0xa49b89,
    emissive: 0x5c4223,
    emissiveIntensity: 0.35,
    roughness: 0.85,
    flatShading: true,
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

  // A) Geodesic Dome Tent + Dark Metal Exo-Frame Struts + Entrance Awnings
  const domeGeo = new THREE.SphereGeometry(3.85, 8, 5, 0, Math.PI * 2, 0, Math.PI * 0.52);
  const domeMesh = new THREE.Mesh(domeGeo, canvasMat);
  domeMesh.position.y = -0.05;
  domeMesh.castShadow = true;
  domeMesh.receiveShadow = true;
  campGroup.add(domeMesh);

  const exoFrameGeo = new THREE.SphereGeometry(3.9, 8, 5, 0, Math.PI * 2, 0, Math.PI * 0.52);
  const exoWire = new THREE.Mesh(
    exoFrameGeo,
    new THREE.MeshBasicMaterial({ color: 0x182029, wireframe: true })
  );
  exoWire.position.y = -0.05;
  campGroup.add(exoWire);

  // Two angled entrance awnings with glowing warm doorway interiors
  for (const [ax, az, rotY] of [
    [-2.05, 3.35, -0.48],
    [2.05, 3.35, 0.48],
  ]) {
    const awning = new THREE.Mesh(
      new THREE.BoxGeometry(1.75, 0.08, 1.55),
      canvasMat
    );
    awning.position.set(ax, 2.05, az);
    awning.rotation.set(0.24, rotY, 0);
    awning.castShadow = true;
    campGroup.add(awning);

    const doorGlow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.3, 1.75),
      new THREE.MeshBasicMaterial({
        color: 0xffb863,
        transparent: true,
        opacity: 0.48,
        side: THREE.DoubleSide,
      })
    );
    doorGlow.position.set(ax * 0.85, 0.9, az * 0.85);
    doorGlow.rotation.y = rotY;
    campGroup.add(doorGlow);
  }

  // B) Cyan Holographic Perimeter Barrier Fence (open front gateway facing player spawn)
  const fencePosts = 10;
  const fenceRadius = 9.1;
  const postPositions: THREE.Vector3[] = [];
  for (let i = 0; i < fencePosts; i++) {
    const ang = (i / fencePosts) * Math.PI * 2 + 0.52;
    const px = Math.cos(ang) * fenceRadius;
    const pz = Math.sin(ang) * fenceRadius;
    postPositions.push(new THREE.Vector3(px, 0, pz));

    const post = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 1.18, 0.18),
      frameDarkMat
    );
    post.position.set(px, 0.59, pz);
    post.castShadow = true;
    campGroup.add(post);

    const postLed = new THREE.Mesh(
      new THREE.BoxGeometry(0.2, 0.72, 0.07),
      holoBrightMat
    );
    postLed.position.set(px, 0.62, pz);
    postLed.rotation.y = -ang;
    campGroup.add(postLed);
  }

  for (let i = 0; i < fencePosts; i++) {
    // Leave front SE gateway open (between posts 0 and 1 facing player spawn)
    if (i === 0) continue;
    const pA = postPositions[i];
    const pB = postPositions[(i + 1) % fencePosts];
    const mid = pA.clone().add(pB).multiplyScalar(0.5);
    const segLen = pA.distanceTo(pB);
    const segYaw = Math.atan2(pB.x - pA.x, pB.z - pA.z);

    const panel = new THREE.Mesh(
      new THREE.PlaneGeometry(segLen, 0.78),
      holoCyanMat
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
  }

  // C) Holographic Terrain Map Table (front-left)
  const mapTableGroup = new THREE.Group();
  mapTableGroup.position.set(-4.3, 0, 4.4);
  mapTableGroup.rotation.y = 0.45;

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

  // D) Weapon Rack (Rifle + Compound Bow silhouettes) & Military Supply Crates (front-right)
  const rackGroup = new THREE.Group();
  rackGroup.position.set(4.5, 0, 3.9);
  rackGroup.rotation.y = -0.55;

  const rackBase = new THREE.Mesh(
    new THREE.BoxGeometry(1.85, 0.14, 0.65),
    frameDarkMat
  );
  rackBase.position.y = 0.07;
  rackGroup.add(rackBase);

  for (const rx of [-0.78, 0.78]) {
    const upright = new THREE.Mesh(
      new THREE.BoxGeometry(0.1, 1.35, 0.12),
      frameDarkMat
    );
    upright.position.set(rx, 0.74, -0.15);
    rackGroup.add(upright);
  }
  const rackBar = new THREE.Mesh(
    new THREE.BoxGeometry(1.7, 0.1, 0.1),
    frameDarkMat
  );
  rackBar.position.set(0, 1.05, -0.15);
  rackGroup.add(rackBar);

  // Racked Rifle & Racked Compound Bow
  const rackedRifle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.035, 0.045, 1.25, 6),
    oliveCrateMat
  );
  rackedRifle.position.set(-0.38, 0.78, 0.02);
  rackedRifle.rotation.x = -0.16;
  rackGroup.add(rackedRifle);

  const rackedBow = new THREE.Mesh(
    new THREE.TorusGeometry(0.42, 0.025, 6, 12, Math.PI * 1.15),
    frameDarkMat
  );
  rackedBow.position.set(0.32, 0.75, 0.02);
  rackedBow.rotation.z = -Math.PI * 0.55;
  rackGroup.add(rackedBow);
  campGroup.add(rackGroup);

  // Stacked Military Pelican Supply Crates around tent & table
  const crateSpecs: [number, number, number, number, number, number, number][] = [
    [-0.1, 0.35, 3.85, 1.35, 0.7, 0.78, 0.05],
    [-0.05, 0.92, 3.85, 0.95, 0.45, 0.58, -0.08],
    [-3.1, 0.32, 5.5, 1.1, 0.64, 0.68, 0.32],
    [3.35, 0.32, 4.9, 1.15, 0.64, 0.72, -0.45],
    [-6.2, 0.42, 1.6, 1.4, 0.84, 0.85, 0.2],
  ];
  for (const [cx, cy, cz, sx, sy, sz, ry] of crateSpecs) {
    const c = new THREE.Mesh(
      new THREE.BoxGeometry(sx, sy, sz),
      oliveCrateMat
    );
    c.position.set(cx, cy, cz);
    c.rotation.y = ry;
    c.castShadow = true;
    c.receiveShadow = true;
    campGroup.add(c);
  }

  // E) Field Campfire Stove Burner & Flickering Flame (front-right)
  const stoveBase = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.34, 0.42, 10),
    frameDarkMat
  );
  stoveBase.position.set(2.35, 0.21, 5.25);
  campGroup.add(stoveBase);

  const stoveFlame = new THREE.Mesh(
    new THREE.ConeGeometry(0.18, 0.46, 7),
    new THREE.MeshBasicMaterial({ color: 0xff8a2b })
  );
  stoveFlame.position.set(2.35, 0.58, 5.25);
  campGroup.add(stoveFlame);

  // F) Satellite Comms Relay Dish (left side)
  const dishMast = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05, 0.07, 1.95, 6),
    frameDarkMat
  );
  dishMast.position.set(-6.5, 1.35, 1.4);
  campGroup.add(dishMast);
  const dishBowl = new THREE.Mesh(
    new THREE.SphereGeometry(0.45, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.4),
    frameDarkMat
  );
  dishBowl.position.set(-6.1, 1.55, 1.7);
  dishBowl.rotation.set(0.85, 0.4, 0);
  campGroup.add(dishBowl);

  // G) Twin Tripod Floodlight Towers flanking the dome
  for (const [fx, fz] of [
    [-4.35, 1.95],
    [4.15, 2.05],
  ]) {
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.06, 2.75, 6),
      frameDarkMat
    );
    pole.position.set(fx, 1.38, fz);
    campGroup.add(pole);

    const lampHead = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.22, 0.14),
      warmLampMat
    );
    lampHead.position.set(fx, 2.78, fz);
    campGroup.add(lampHead);
  }

  const campBeacon = new THREE.PointLight(0xffbe66, 2.5, 32, 1.3);
  campBeacon.position.set(OUTPOST_POS.x, campY + 3.2, OUTPOST_POS.z + 2.2);
  scene.add(campBeacon);
  scene.add(campGroup);

  // 7. Pandora-Style Wind-Swaying Flora & Concealment Bushes
  const floraUniforms: FloraShaderUniforms = {
    uTime: { value: 0 },
    uWindDir: { value: new THREE.Vector2(1, 0) },
    uWindStrength: { value: 1.0 },
    uCameraPos: { value: new THREE.Vector3() },
  };

  // A) Tall Bioluminescent Mushroom Trees & Clustered Groves
  const treeCount = 210;
  const trees: TallTree[] = [];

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
  const capGeo = new THREE.LatheGeometry(capProfile, 18);

  // Glowing radial gill underside connecting stalk flare to cap rim
  const gillProfile = [
    new THREE.Vector2(1.65, 14.75),
    new THREE.Vector2(3.4, 15.15),
    new THREE.Vector2(5.2, 15.05),
    new THREE.Vector2(6.48, 14.65),
  ];
  const gillGeo = new THREE.LatheGeometry(gillProfile, 18);

  const stalkTex = createMushroomStalkTexture();
  const capTex = createMushroomCapTexture();
  const gillTex = createMushroomGillTexture();

  const trunkMat = new THREE.MeshStandardMaterial({
    map: stalkTex,
    emissive: 0x2f5f96,
    emissiveMap: stalkTex,
    emissiveIntensity: 0.42,
    roughness: 0.72,
    flatShading: false,
  });

  const capMat = new THREE.MeshStandardMaterial({
    map: capTex,
    emissive: 0x5c7eff,
    emissiveMap: capTex,
    emissiveIntensity: 0.78,
    roughness: 0.42,
    metalness: 0.08,
    side: THREE.DoubleSide,
  });
  applyFloraWindAndCameraFade(capMat, floraUniforms, {
    swayAmount: 0.042,
    fadeNearCamera: false,
  });

  const gillMat = new THREE.MeshStandardMaterial({
    map: gillTex,
    emissive: 0x7beeff,
    emissiveMap: gillTex,
    emissiveIntensity: 1.05,
    roughness: 0.4,
    side: THREE.DoubleSide,
  });
  applyFloraWindAndCameraFade(gillMat, floraUniforms, {
    swayAmount: 0.042,
    fadeNearCamera: false,
  });

  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
  const capInst = new THREE.InstancedMesh(capGeo, capMat, treeCount);
  const gillInst = new THREE.InstancedMesh(gillGeo, gillMat, treeCount);
  trunkInst.castShadow = true;
  trunkInst.receiveShadow = true;
  capInst.castShadow = true;

  // Companion medium/small mushrooms clustered around tree bases
  const companionMax = treeCount * 3;
  const compStalkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, companionMax);
  const compCapInst = new THREE.InstancedMesh(capGeo, capMat, companionMax);
  const compGillInst = new THREE.InstancedMesh(gillGeo, gillMat, companionMax);
  compStalkInst.castShadow = true;
  compCapInst.castShadow = true;

  const dummy = new THREE.Object3D();
  const compDummy = new THREE.Object3D();
  const capColor = new THREE.Color();
  const gillColor = new THREE.Color();
  const palette = [
    { cap: 0x8ae8ff, gill: 0xaef6ff }, // Electric Ice Cyan
    { cap: 0xc292ff, gill: 0x8de2ff }, // Amethyst Violet + Cyan Gills
    { cap: 0xf28dff, gill: 0xc7a3ff }, // Bioluminescent Magenta-Lavender
  ];
  let tPlaced = 0;
  let cPlaced = 0;

  const tryPlaceTree = (x: number, z: number, scMin: number, scMax: number): boolean => {
    if (tPlaced >= treeCount) return false;
    if (Math.hypot(x - OUTPOST_POS.x, z - OUTPOST_POS.z) < 18) return false;
    const y = getTerrainHeight(x, z);
    if (y < WATER_LEVEL + 0.85) return false;
    // Avoid spawning right on top of another tree
    for (const existing of trees) {
      if (Math.hypot(existing.x - x, existing.z - z) < 9.5) return false;
    }

    const sc = scMin + rand() * (scMax - scMin);
    const heightScale = sc * (0.92 + rand() * 0.28);
    dummy.position.set(x, y - 0.35, z);
    dummy.rotation.set(
      (rand() - 0.5) * 0.06,
      rand() * Math.PI * 2,
      (rand() - 0.5) * 0.06
    );
    dummy.scale.set(sc, heightScale, sc);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(tPlaced, dummy.matrix);
    capInst.setMatrixAt(tPlaced, dummy.matrix);
    gillInst.setMatrixAt(tPlaced, dummy.matrix);

    const pal = palette[tPlaced % palette.length];
    capColor.setHex(pal.cap);
    gillColor.setHex(pal.gill);
    capInst.setColorAt(tPlaced, capColor);
    gillInst.setColorAt(tPlaced, gillColor);

    // Spawn 2-3 companion mushrooms sprouting around the giant stalk base
    const clusterCount = 2 + (tPlaced % 2);
    for (let k = 0; k < clusterCount && cPlaced < companionMax; k++) {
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
      compStalkInst.setMatrixAt(cPlaced, compDummy.matrix);
      compCapInst.setMatrixAt(cPlaced, compDummy.matrix);
      compGillInst.setMatrixAt(cPlaced, compDummy.matrix);

      const cPal = palette[(tPlaced + k + 1) % palette.length];
      capColor.setHex(cPal.cap);
      gillColor.setHex(cPal.gill);
      compCapInst.setColorAt(cPlaced, capColor);
      compGillInst.setColorAt(cPlaced, gillColor);
      cPlaced++;
    }

    const totalHeight = 19.0 * heightScale;
    const standHeight = THREE.MathUtils.clamp(6.8 * heightScale, 5.4, 9.2);
    trees.push({
      id: `tree-${tPlaced}`,
      x,
      y,
      z,
      trunkRadius: 0.74 * sc,
      standHeight,
      totalHeight,
    });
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

  for (let attempt = 0; attempt < 1100 && tPlaced < treeCount; attempt++) {
    const x = (rand() - 0.5) * 780;
    const z = (rand() - 0.5) * 780;
    tryPlaceTree(x, z, 0.9, 1.45);
  }
  trunkInst.count = tPlaced;
  capInst.count = tPlaced;
  gillInst.count = tPlaced;
  trunkInst.instanceMatrix.needsUpdate = true;
  capInst.instanceMatrix.needsUpdate = true;
  gillInst.instanceMatrix.needsUpdate = true;
  if (capInst.instanceColor) capInst.instanceColor.needsUpdate = true;
  if (gillInst.instanceColor) gillInst.instanceColor.needsUpdate = true;
  scene.add(trunkInst);
  scene.add(capInst);
  scene.add(gillInst);

  compStalkInst.count = cPlaced;
  compCapInst.count = cPlaced;
  compGillInst.count = cPlaced;
  compStalkInst.instanceMatrix.needsUpdate = true;
  compCapInst.instanceMatrix.needsUpdate = true;
  compGillInst.instanceMatrix.needsUpdate = true;
  if (compCapInst.instanceColor) compCapInst.instanceColor.needsUpdate = true;
  if (compGillInst.instanceColor) compGillInst.instanceColor.needsUpdate = true;
  scene.add(compStalkInst);
  scene.add(compCapInst);
  scene.add(compGillInst);

  // B) Concealment Brush / Alien Fern Bushes (sway + fade transparent near camera!)
  const bushCount = 460;
  const bushes: BushCluster[] = [];

  const bushGeo = new THREE.IcosahedronGeometry(1.45, 1);
  const bPos = bushGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < bPos.count; i++) {
    const vx = bPos.getX(i);
    const vy = bPos.getY(i);
    const vz = bPos.getZ(i);
    const flare = 1 + Math.max(0, vy) * 0.25;
    bPos.setXYZ(i, vx * flare * 1.15, (vy + 1.1) * 0.65, vz * flare * 1.15);
  }
  bushGeo.computeVertexNormals();

  const bushMat = new THREE.MeshStandardMaterial({
    color: 0x1d6b66,
    emissive: 0x0c3d42,
    emissiveIntensity: 0.45,
    roughness: 0.8,
    flatShading: true,
  });
  applyFloraWindAndCameraFade(bushMat, floraUniforms, {
    swayAmount: 0.14,
    fadeNearCamera: true,
  });

  const bushInst = new THREE.InstancedMesh(bushGeo, bushMat, bushCount);
  bushInst.receiveShadow = true;
  const bushTint = new THREE.Color();
  let bPlaced = 0;

  const tryPlaceBush = (x: number, z: number): boolean => {
    if (bPlaced >= bushCount) return false;
    if (Math.hypot(x - OUTPOST_POS.x, z - OUTPOST_POS.z) < 11) return false;
    const y = getTerrainHeight(x, z);
    if (y < WATER_LEVEL + 0.4) return false;

    const sc = 0.9 + rand() * 0.7;
    dummy.position.set(x, y - 0.12, z);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    dummy.scale.set(sc, sc * (0.85 + rand() * 0.4), sc);
    dummy.updateMatrix();
    bushInst.setMatrixAt(bPlaced, dummy.matrix);

    bushTint.setHex(
      bPlaced % 4 === 0 ? 0x2e8b7d : bPlaced % 4 === 1 ? 0x266380 : 0x45408c
    );
    bushInst.setColorAt(bPlaced, bushTint);

    bushes.push({ x, y, z, radius: 2.25 * sc });
    bPlaced++;
    return true;
  };

  // Seed some brush clusters near the outpost clearing edge for immediate stealth play
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2 + 0.2;
    tryPlaceBush(
      OUTPOST_POS.x + Math.cos(ang) * (15 + rand() * 12),
      OUTPOST_POS.z + Math.sin(ang) * (15 + rand() * 12)
    );
  }

  for (let attempt = 0; attempt < 1800 && bPlaced < bushCount; attempt++) {
    const x = (rand() - 0.5) * 760;
    const z = (rand() - 0.5) * 760;
    tryPlaceBush(x, z);
  }
  bushInst.count = bPlaced;
  bushInst.instanceMatrix.needsUpdate = true;
  if (bushInst.instanceColor) bushInst.instanceColor.needsUpdate = true;
  scene.add(bushInst);

  // C) Bulbous Lavender-Violet Tendril Bushes (walk-through concealment flora)
  const sporePodCount = 280;
  const tendrilStalkGeos: THREE.BufferGeometry[] = [];
  const tendrilBulbGeos: THREE.BufferGeometry[] = [];

  // Teardrop / pitcher-bulb profile
  const bulbProfile = [
    new THREE.Vector2(0.06, 0.0),
    new THREE.Vector2(0.16, 0.14),
    new THREE.Vector2(0.28, 0.34),
    new THREE.Vector2(0.25, 0.54),
    new THREE.Vector2(0.12, 0.68),
    new THREE.Vector2(0.0, 0.72),
  ];
  const baseBulbGeo = new THREE.LatheGeometry(bulbProfile, 10);

  // Build 10 curving tendrils radiating upward & outward from a central root clump
  const tendrilSpecs = [
    { ang: 0.0, rad: 1.05, h: 1.75, sc: 0.95 },
    { ang: 0.7, rad: 1.25, h: 1.45, sc: 0.9 },
    { ang: 1.4, rad: 0.75, h: 2.15, sc: 1.05 },
    { ang: 2.1, rad: 1.32, h: 1.25, sc: 0.88 },
    { ang: 2.8, rad: 0.9, h: 1.95, sc: 1.0 },
    { ang: 3.5, rad: 1.18, h: 1.55, sc: 0.92 },
    { ang: 4.2, rad: 0.65, h: 2.25, sc: 1.08 },
    { ang: 4.9, rad: 1.35, h: 1.15, sc: 0.85 },
    { ang: 5.6, rad: 0.95, h: 1.85, sc: 0.96 },
    { ang: 0.35, rad: 0.35, h: 2.35, sc: 1.1 },
  ];

  for (const sp of tendrilSpecs) {
    const dx = Math.cos(sp.ang);
    const dz = Math.sin(sp.ang);
    const p0 = new THREE.Vector3(dx * 0.14, 0.0, dz * 0.14);
    const p1 = new THREE.Vector3(dx * sp.rad * 0.48, sp.h * 0.5, dz * sp.rad * 0.48);
    const p2 = new THREE.Vector3(dx * sp.rad, sp.h, dz * sp.rad);
    const curve = new THREE.CatmullRomCurve3([p0, p1, p2]);
    const tube = new THREE.TubeGeometry(curve, 8, 0.075 * sp.sc, 6, false);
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

  for (let attempt = 0; attempt < 1100 && pPlaced < sporePodCount; attempt++) {
    const x = (rand() - 0.5) * 760;
    const z = (rand() - 0.5) * 760;
    tryPlaceBulbBush(x, z);
  }
  podStalkInst.count = pPlaced;
  podBulbInst.count = pPlaced;
  podStalkInst.instanceMatrix.needsUpdate = true;
  podBulbInst.instanceMatrix.needsUpdate = true;
  if (podBulbInst.instanceColor) podBulbInst.instanceColor.needsUpdate = true;
  scene.add(podStalkInst);
  scene.add(podBulbInst);

  // D) DRG-style Faceted Mineral & Basalt Outcrops
  const rockCount = 135;
  const rockGeo = new THREE.DodecahedronGeometry(2.1, 0);
  const rockMat = new THREE.MeshStandardMaterial({
    color: 0x353c54,
    roughness: 0.85,
    metalness: 0.15,
    flatShading: true,
  });
  const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
  rockInst.castShadow = true;
  rockInst.receiveShadow = true;
  let rPlaced = 0;
  for (let attempt = 0; attempt < 600 && rPlaced < rockCount; attempt++) {
    const x = (rand() - 0.5) * 780;
    const z = (rand() - 0.5) * 780;
    if (Math.hypot(x - OUTPOST_POS.x, z - OUTPOST_POS.z) < 16) continue;
    const y = getTerrainHeight(x, z);
    if (y < WATER_LEVEL + 0.2) continue;
    const sx = 0.7 + rand() * 1.6;
    const sy = 0.5 + rand() * 1.4;
    const sz = 0.7 + rand() * 1.6;
    dummy.position.set(x, y + sy * 0.4, z);
    dummy.rotation.set(rand() * 2, rand() * 3, rand() * 2);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    rockInst.setMatrixAt(rPlaced, dummy.matrix);
    rPlaced++;
  }
  rockInst.count = rPlaced;
  rockInst.instanceMatrix.needsUpdate = true;
  scene.add(rockInst);

  // 8. Drifting Bioluminescent Spores (Pandora atmosphere)
  const sporeCount = 320;
  const sporePositions = new Float32Array(sporeCount * 3);
  for (let i = 0; i < sporeCount; i++) {
    const sx = (rand() - 0.5) * 260;
    const sz = (rand() - 0.5) * 260;
    const sy = getTerrainHeight(sx, sz) + 0.8 + rand() * 12;
    sporePositions[i * 3] = sx;
    sporePositions[i * 3 + 1] = sy;
    sporePositions[i * 3 + 2] = sz;
  }
  const sporeGeo = new THREE.BufferGeometry();
  sporeGeo.setAttribute('position', new THREE.BufferAttribute(sporePositions, 3));
  const sporeMat = new THREE.PointsMaterial({
    color: 0x7df9ff,
    size: 0.42,
    transparent: true,
    opacity: 0.72,
  });
  const spores = new THREE.Points(sporeGeo, sporeMat);
  scene.add(spores);

  // 9. Light Rain Weather Streak System
  const rainDrops = 550;
  const rainPositions = new Float32Array(rainDrops * 6);
  for (let i = 0; i < rainDrops; i++) {
    const rx = (rand() - 0.5) * 75;
    const ry = rand() * 34;
    const rz = (rand() - 0.5) * 75;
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
    opacity: 0.36,
  });
  const rainSystem = new THREE.LineSegments(rainGeo, rainMat);
  rainSystem.visible = false;
  scene.add(rainSystem);

  // Fog setup (50%+ longer render/view distance!)
  scene.fog = new THREE.FogExp2(0x162b40, 0.00145);

  const fogColorDay = new THREE.Color(0x214a61);
  const fogColorDusk = new THREE.Color(0x3a2d54);
  const fogColorNight = new THREE.Color(0x13223b);
  const fogColorRain = new THREE.Color(0x182b3a);
  const activeFogColor = new THREE.Color();

  let starTimer = 3.0;

  return {
    skyMesh,
    sunLight,
    moonLight,
    hemiLight,
    ambientLight,
    waterMesh,
    floraUniforms,
    bushes,
    trees,
    rainSystem,
    rainPositions,
    spores,
    shootingStars,
    campBeacon,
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
      floraUniforms.uWindDir.value.set(Math.cos(windAngle), Math.sin(windAngle));
      const weatherWindBoost = weather === 'rain' ? 1.65 : weather === 'mist' ? 1.15 : 1.0;
      floraUniforms.uWindStrength.value = (0.75 + windSpeed * 0.14) * weatherWindBoost;
      floraUniforms.uCameraPos.value.copy(cameraPos);

      // Keep sky dome centered on player
      skyMesh.position.copy(playerPos);
      skyMesh.rotation.y = elapsed * 0.003;

      // Day-Night Cycle (0..24h): Sun arc from 5:30 to 19:30
      const sunAngle = ((timeOfDayHours - 6) / 24) * Math.PI * 2;
      const sunY = Math.sin(sunAngle);
      const sunX = Math.cos(sunAngle);
      const daylight = THREE.MathUtils.clamp((sunY + 0.22) / 0.9, 0, 1);
      const twilight = THREE.MathUtils.clamp(1 - Math.abs(sunY) * 3.2, 0, 1);

      sunLight.position.set(
        playerPos.x + sunX * 160,
        Math.max(18, sunY * 180),
        playerPos.z + 65
      );
      sunLight.target.position.copy(playerPos);
      sunLight.target.updateMatrixWorld();

      // Sun tint & intensity
      if (twilight > 0.25) {
        sunLight.color.setHex(0xffa978);
      } else {
        sunLight.color.setHex(0xfff0db);
      }
      const weatherDim = weather === 'rain' ? 0.68 : weather === 'mist' ? 0.82 : 1.0;
      sunLight.intensity = (0.18 + daylight * 1.45) * weatherDim;

      // Moon / Nebula Rim Light (fills in night cleanly so you always see!)
      moonLight.position.set(
        playerPos.x - sunX * 130,
        115,
        playerPos.z - 80
      );
      moonLight.intensity = (0.35 + (1 - daylight) * 0.72) * weatherDim;

      // Never-too-dark Night Floor on Hemisphere + Ambient
      hemiLight.intensity = (0.58 + daylight * 0.45) * (weather === 'rain' ? 0.88 : 1.0);
      ambientLight.intensity = 0.46 + (1 - daylight) * 0.22;

      // Sky brightness shifts day -> dusk -> luminous cosmic night
      const skyBrightness = 0.48 + daylight * 0.52;
      (skyMesh.material as THREE.MeshBasicMaterial).color.setRGB(
        skyBrightness * 0.92,
        skyBrightness * 0.98,
        Math.min(1, skyBrightness * 1.08)
      );

      // Fog transitions (extended render distance!)
      activeFogColor.copy(fogColorNight).lerp(fogColorDay, daylight);
      if (twilight > 0.1) activeFogColor.lerp(fogColorDusk, twilight * 0.55);
      if (weather === 'rain') activeFogColor.lerp(fogColorRain, 0.55);

      const fog = sc.fog as THREE.FogExp2;
      fog.color.copy(activeFogColor);
      fog.density = weather === 'rain' ? 0.0024 : weather === 'mist' ? 0.0019 : 0.00125;

      // Bioluminescent water shimmer
      waterMat.emissiveIntensity = 0.35 + (1 - daylight) * 0.45 + Math.sin(elapsed * 1.5) * 0.05;

      // Outpost beacon brighter at night + flickering stove flame & subtle holo-pulse
      campBeacon.intensity = 1.4 + (1 - daylight) * 2.2 + Math.sin(elapsed * 14) * 0.12;
      stoveFlame.scale.set(
        1 + Math.sin(elapsed * 19) * 0.14,
        1 + Math.cos(elapsed * 23) * 0.2,
        1 + Math.sin(elapsed * 17) * 0.14
      );
      holoCyanMat.opacity = 0.22 + Math.sin(elapsed * 2.4) * 0.04;

      // Drifting spores follow local region around player
      const sAttr = spores.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < sporeCount; i++) {
        let sx = sAttr.getX(i) + Math.cos(windAngle) * windSpeed * 0.12 * dt;
        let sz = sAttr.getZ(i) + Math.sin(windAngle) * windSpeed * 0.12 * dt;
        let sy = sAttr.getY(i) + Math.sin(elapsed * 1.2 + i) * 0.25 * dt;
        if (sx - playerPos.x > 130) sx -= 260;
        if (sx - playerPos.x < -130) sx += 260;
        if (sz - playerPos.z > 130) sz -= 260;
        if (sz - playerPos.z < -130) sz += 260;
        sAttr.setXYZ(i, sx, sy, sz);
      }
      sAttr.needsUpdate = true;

      // Weather: Light Rain
      rainSystem.visible = weather === 'rain';
      if (weather === 'rain') {
        rainSystem.position.set(playerPos.x, playerPos.y, playerPos.z);
        const rAttr = rainSystem.geometry.attributes.position as THREE.BufferAttribute;
        const wx = Math.cos(windAngle) * windSpeed * 0.65;
        const wz = Math.sin(windAngle) * windSpeed * 0.65;
        for (let i = 0; i < rainDrops; i++) {
          let x = rAttr.getX(i * 2) + wx * dt;
          let y = rAttr.getY(i * 2) - 29 * dt;
          let z = rAttr.getZ(i * 2) + wz * dt;
          if (y < -4) {
            y = 30;
            x = (Math.random() - 0.5) * 75;
            z = (Math.random() - 0.5) * 75;
          }
          rAttr.setXYZ(i * 2, x, y, z);
          rAttr.setXYZ(i * 2 + 1, x - wx * 0.04, y - 1.15, z - wz * 0.04);
        }
        rAttr.needsUpdate = true;
      }

      // Occasional Shooting Stars across cosmic skybox
      starTimer -= dt;
      if (starTimer <= 0) {
        starTimer = 4 + Math.random() * 8;
        const idle = shootingStars.find((s) => !s.line.visible);
        if (idle) {
          const ang = Math.random() * Math.PI * 2;
          const dist = 420;
          idle.line.position.set(
            playerPos.x + Math.cos(ang) * dist,
            190 + Math.random() * 140,
            playerPos.z + Math.sin(ang) * dist
          );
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
        if (s.life >= s.maxLife) {
          s.line.visible = false;
        }
      }

      return 1 - daylight;
    },
  };
}
