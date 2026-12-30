import * as THREE from 'three';
import { mergeStaticSubtreeByMaterial } from './meshMerge';
import { getTerrainHeight, WATER_LEVEL } from './terrain';

export interface HoverBikeCampPin {
  x: number;
  z: number;
  discovered: boolean;
  name?: string;
}

class HelixCurve extends THREE.Curve<THREE.Vector3> {
  constructor(
    private radius: number,
    private height: number,
    private turns: number
  ) {
    super();
  }
  getPoint(t: number, target = new THREE.Vector3()): THREE.Vector3 {
    const angle = t * Math.PI * 2 * this.turns;
    return target.set(
      Math.cos(angle) * this.radius,
      (t - 0.5) * this.height,
      Math.sin(angle) * this.radius
    );
  }
}

function createCamoTexture(seedOffset = 0, darker = false): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = darker ? '#2e3824' : '#4a573b';
  ctx.fillRect(0, 0, size, size);

  let s = 1337 + seedOffset * 97;
  const rand = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };

  const tones = darker
    ? ['#222a1b', '#38442c', '#2a3322', '#414b34']
    : ['#36412b', '#5a6646', '#2c3424', '#66704e'];

  // Splinter camo patches
  for (let i = 0; i < 36; i++) {
    ctx.fillStyle = tones[i % tones.length];
    ctx.beginPath();
    const cx = rand() * size;
    const cy = rand() * size;
    const pts = 4 + Math.floor(rand() * 3);
    for (let p = 0; p < pts; p++) {
      const a = (p / pts) * Math.PI * 2 + (rand() - 0.5) * 0.6;
      const r = 18 + rand() * 34;
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r * 0.72;
      if (p === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  }

  // Subtle grime speckles & edge weathering
  for (let i = 0; i < 420; i++) {
    const x = rand() * size;
    const y = rand() * size;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(18,22,14,0.18)' : 'rgba(170,180,150,0.08)';
    ctx.fillRect(x, y, 1 + rand() * 3, 1 + rand() * 2);
  }

  // Crisp armored panel seams & corner rivets
  ctx.strokeStyle = 'rgba(14, 18, 12, 0.36)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(10, 10, size - 20, size - 20);
  ctx.beginPath();
  ctx.moveTo(10, size * 0.5);
  ctx.lineTo(size - 10, size * 0.5);
  ctx.moveTo(size * 0.5, 10);
  ctx.lineTo(size * 0.5, size - 10);
  ctx.stroke();

  ctx.fillStyle = 'rgba(190, 200, 175, 0.32)';
  const rivetPos = [18, size * 0.5 - 8, size * 0.5 + 8, size - 18];
  for (const rx of rivetPos) {
    for (const ry of rivetPos) {
      ctx.beginPath();
      ctx.arc(rx, ry, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

function createBrushedMetalTexture(baseHex: string): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  let s = 4242;
  const rand = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
  for (let y = 0; y < size; y++) {
    const shade = Math.round((rand() - 0.5) * 18);
    ctx.fillStyle = shade > 0 ? `rgba(255,255,255,${shade / 260})` : `rgba(0,0,0,${-shade / 220})`;
    ctx.fillRect(0, y, size, 1);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

function createSeatTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#231e1a';
  ctx.fillRect(0, 0, size, size);

  // Transverse stitched leather pleats
  for (let y = 8; y < size; y += 16) {
    const grad = ctx.createLinearGradient(0, y - 6, 0, y + 6);
    grad.addColorStop(0, 'rgba(12,9,7,0.75)');
    grad.addColorStop(0.45, 'rgba(62,52,44,0.35)');
    grad.addColorStop(1, 'rgba(10,8,6,0.65)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, y - 6, size, 12);
    ctx.fillStyle = 'rgba(140,122,102,0.22)';
    for (let x = 4; x < size; x += 6) {
      ctx.fillRect(x, y - 6, 2, 1);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Builds the high-detail Tactical All-Terrain Hover Bike inspired by the user's concept art:
 * - Procedural olive splinter camo, brushed gunmetal, and stitched leather textures
 * - Full tubular trellis frame, ribbed finned engine block, intake pipes & twin rear exhausts
 * - Beveled ExtrudeGeometry nose fairing, louvered cheek air-intakes, front corner marker LEDs
 * - Heavy multi-segment bull-bar bumper, wound-cable winch drum, fairlead rollers & tow hook
 * - 8-diode heatsinked LED light bar
 * - Swept handlebars, handguards, grips, levers, control pods
 * - Live high-detail holographic handlebar MAP screen (512x256 CanvasTexture) + projector bar
 * - Beveled digital SPEEDOMETER console/dash with status LEDs
 * - Sculpted fuel tank shroud with knee pads & machined filler cap
 * - Ribbed stitched saddle seat with lumbar bolster & buckled strap
 * - Rear tubular rack with ribbed Pelican-style top case, twin panniers, taillight & rear fuel cell
 * - Empty right-side gun rack bracket/clamps with U-cradles (NO sniper rifle attached)
 * - 4 tilting double-wishbone hover thruster pods with coilover springs, LatheGeometry annular
 *   turbine ducts, stator vanes, radial bolts, beveled winglets & layered cyan wash cones
 */
export function buildHoverBikeMesh(): {
  root: THREE.Group;
  thrusterCones: THREE.Mesh[];
  updateDash: (
    x: number,
    z: number,
    yaw: number,
    speedMs: number,
    camps: HoverBikeCampPin[],
    viewRange?: number
  ) => void;
} {
  const root = new THREE.Group();
  const thrusterCones: THREE.Mesh[] = [];

  const camoTex = createCamoTexture(1, false);
  const camoDarkTex = createCamoTexture(3, true);
  const metalTex = createBrushedMetalTexture('#535c66');
  const armorTex = createBrushedMetalTexture('#282e35');
  const seatTex = createSeatTexture();

  const oliveMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: camoTex,
    roughness: 0.68,
    metalness: 0.22,
    flatShading: true,
  });
  const oliveDarkMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: camoDarkTex,
    roughness: 0.74,
    metalness: 0.24,
    flatShading: true,
  });
  const armorMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: armorTex,
    roughness: 0.44,
    metalness: 0.68,
    flatShading: true,
  });
  const metalMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: metalTex,
    roughness: 0.3,
    metalness: 0.86,
    flatShading: true,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0x9aa6b2,
    roughness: 0.18,
    metalness: 0.94,
  });
  const exhaustMat = new THREE.MeshStandardMaterial({
    color: 0x5c534a,
    roughness: 0.42,
    metalness: 0.78,
  });
  const seatMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: seatTex,
    roughness: 0.88,
    metalness: 0.05,
  });
  const rubberMat = new THREE.MeshStandardMaterial({
    color: 0x16181a,
    roughness: 0.94,
    metalness: 0.04,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xb08d47,
    roughness: 0.32,
    metalness: 0.85,
  });
  const hazardMat = new THREE.MeshStandardMaterial({
    color: 0xc28a2e,
    roughness: 0.52,
    metalness: 0.3,
  });

  const ledMat = new THREE.MeshBasicMaterial({ color: 0xe6f9ff });
  const amberLedMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });
  const tailLedMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
  const greenLedMat = new THREE.MeshBasicMaterial({ color: 0x34d399 });
  const holoBorderMat = new THREE.MeshBasicMaterial({
    color: 0x7dd3fc,
    transparent: true,
    opacity: 0.88,
    blending: THREE.AdditiveBlending,
  });
  const thrusterGlowMat = new THREE.MeshBasicMaterial({
    color: 0x8beeff,
  });
  const thrusterRingGlowMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
  });
  const thrusterConeMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uColor: { value: new THREE.Color(0x67e8f9) },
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
      varying vec2 vUv;
      void main() {
        float fade = pow(smoothstep(0.0, 1.0, vUv.y), 1.7);
        gl_FragColor = vec4(uColor, 0.38 * fade);
      }
    `,
  });
  const thrusterCoreConeMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uColor: { value: new THREE.Color(0xe0faff) },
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
      varying vec2 vUv;
      void main() {
        float fade = pow(smoothstep(0.0, 1.0, vUv.y), 2.2);
        gl_FragColor = vec4(uColor, 0.45 * fade);
      }
    `,
  });

  // Helper: add tiny hex bolt cluster
  const boltGeo = new THREE.CylinderGeometry(0.011, 0.011, 0.014, 6);
  const addBolt = (parent: THREE.Object3D, x: number, y: number, z: number, rx = 0, rz = 0) => {
    const b = new THREE.Mesh(boltGeo, chromeMat);
    b.position.set(x, y, z);
    b.rotation.set(rx, 0, rz);
    parent.add(b);
  };

  // Helper: beveled extruded side profile centered along X
  const extrudeCentered = (
    shape: THREE.Shape,
    depth: number,
    bevelSize = 0.018,
    bevelThickness = 0.018,
    mat: THREE.Material
  ) => {
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: true,
      bevelSegments: 2,
      steps: 1,
      bevelSize,
      bevelThickness,
    });
    geo.translate(0, 0, -depth * 0.5);
    return new THREE.Mesh(geo, mat);
  };

  // Helper: tubular segment connecting two 3D points
  const addTube = (
    parent: THREE.Object3D,
    p1: [number, number, number],
    p2: [number, number, number],
    radius: number,
    mat: THREE.Material,
    radialSegs = 10
  ) => {
    const a = new THREE.Vector3(...p1);
    const b = new THREE.Vector3(...p2);
    const dir = new THREE.Vector3().subVectors(b, a);
    const len = dir.length();
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, len, radialSegs), mat);
    cyl.position.addVectors(a, b).multiplyScalar(0.5);
    cyl.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    parent.add(cyl);
    return cyl;
  };

  // Helper: coilover shock absorber (chrome rod + outer body + helical spring)
  const makeCoilover = (length = 0.34, radius = 0.042, turns = 6) => {
    const grp = new THREE.Group();
    const damper = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.38, radius * 0.38, length, 10),
      chromeMat
    );
    grp.add(damper);
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.62, radius * 0.62, length * 0.48, 12),
      armorMat
    );
    body.position.y = length * 0.24;
    grp.add(body);
    const collarTop = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 1.12, radius * 1.12, 0.022, 12),
      brassMat
    );
    collarTop.position.y = length * 0.34;
    grp.add(collarTop);
    const collarBot = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 1.08, radius * 1.08, 0.022, 12),
      metalMat
    );
    collarBot.position.y = -length * 0.34;
    grp.add(collarBot);
    const springGeo = new THREE.TubeGeometry(
      new HelixCurve(radius, length * 0.66, turns),
      44,
      0.0085,
      6,
      false
    );
    const spring = new THREE.Mesh(springGeo, oliveDarkMat);
    grp.add(spring);
    return grp;
  };

  // Helper: detailed jerrycan fuel cell
  const makeJerrycan = (w = 0.14, h = 0.3, d = 0.25) => {
    const grp = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), oliveDarkMat);
    body.castShadow = true;
    grp.add(body);
    // Corner chamfer strips & recessed X-ribs on both outer faces
    for (const s of [-1, 1]) {
      const ribA = new THREE.Mesh(new THREE.BoxGeometry(0.012, h * 0.72, 0.018), oliveMat);
      ribA.position.set(s * (w * 0.5 + 0.003), -0.01, 0);
      ribA.rotation.x = 0.68;
      grp.add(ribA);
      const ribB = new THREE.Mesh(new THREE.BoxGeometry(0.012, h * 0.72, 0.018), oliveMat);
      ribB.position.set(s * (w * 0.5 + 0.003), -0.01, 0);
      ribB.rotation.x = -0.68;
      grp.add(ribB);
    }
    // Dual retaining straps
    for (const sy of [-0.07, 0.07]) {
      const strap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.016, 0.02, d + 0.016), rubberMat);
      strap.position.y = sy;
      grp.add(strap);
      const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.028, 0.03), chromeMat);
      buckle.position.set(w * 0.5 + 0.01, sy, 0);
      grp.add(buckle);
    }
    // Carry handle loop
    const hLeft = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.055, 8), armorMat);
    hLeft.position.set(0, h * 0.5 + 0.025, -0.05);
    grp.add(hLeft);
    const hRight = hLeft.clone();
    hRight.position.z = 0.05;
    grp.add(hRight);
    const hBar = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.12, 8), armorMat);
    hBar.rotation.x = Math.PI / 2;
    hBar.position.set(0, h * 0.5 + 0.05, 0);
    grp.add(hBar);
    // Knurled filler cap
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.032, 0.042, 12), brassMat);
    cap.position.set(0, h * 0.5 + 0.02, -d * 0.25);
    grp.add(cap);
    return grp;
  };

  // Note: bike faces forward along -Z (matching player camera forward convention)

  // ---------------------------------------------------------------------------
  // 1. Core Mechanical Chassis, Ribbed Engine Block, Trellis Frame & Exhausts
  // ---------------------------------------------------------------------------
  const engineBlock = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.36, 1.32), armorMat);
  engineBlock.position.set(0, 0.32, 0.02);
  engineBlock.castShadow = true;
  root.add(engineBlock);

  // Underbody ribbed aluminum skid plate
  const skidPlate = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.035, 1.24), metalMat);
  skidPlate.position.set(0, 0.125, -0.04);
  root.add(skidPlate);
  for (let z = -0.5; z <= 0.44; z += 0.18) {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.022, 0.04), armorMat);
    rib.position.set(0, 0.105, z);
    root.add(rib);
  }
  const frontSkidAng = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.035, 0.42), metalMat);
  frontSkidAng.position.set(0, 0.2, -0.82);
  frontSkidAng.rotation.x = 0.42;
  root.add(frontSkidAng);

  // Cooling fins & cylindrical valve covers on both sides of engine block
  for (let i = 0; i < 6; i++) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.014, 0.56), metalMat);
    fin.position.set(0, 0.24 + i * 0.034, 0.06);
    root.add(fin);
  }
  for (const side of [-1, 1]) {
    // Crankcase round cover + radial bolts
    const crank = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.13, 0.065, 14), metalMat);
    crank.rotation.z = Math.PI / 2;
    crank.position.set(side * 0.24, 0.29, 0.16);
    root.add(crank);
    const crankCenter = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.075, 10), armorMat);
    crankCenter.rotation.z = Math.PI / 2;
    crankCenter.position.set(side * 0.245, 0.29, 0.16);
    root.add(crankCenter);
    for (let bi = 0; bi < 6; bi++) {
      const a = (bi / 6) * Math.PI * 2;
      addBolt(root, side * 0.275, 0.29 + Math.sin(a) * 0.095, 0.16 + Math.cos(a) * 0.095, 0, Math.PI / 2);
    }

    // Full tubular trellis side frame (upper rail, lower cradle, diagonal trusses)
    addTube(root, [side * 0.28, 0.48, -0.88], [side * 0.28, 0.48, 0.96], 0.026, metalMat, 10);
    addTube(root, [side * 0.26, 0.22, -0.78], [side * 0.26, 0.22, 0.84], 0.022, armorMat, 10);
    addTube(root, [side * 0.28, 0.48, -0.58], [side * 0.26, 0.22, -0.22], 0.018, metalMat, 8);
    addTube(root, [side * 0.26, 0.22, -0.22], [side * 0.28, 0.48, 0.18], 0.018, metalMat, 8);
    addTube(root, [side * 0.28, 0.48, 0.18], [side * 0.26, 0.22, 0.56], 0.018, metalMat, 8);
    addTube(root, [side * 0.26, 0.22, 0.56], [side * 0.28, 0.48, 0.86], 0.018, metalMat, 8);

    // Braided coolant/hydraulic conduit hose along lower frame
    const hoseCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.24, 0.42, -0.55),
      new THREE.Vector3(side * 0.31, 0.38, -0.32),
      new THREE.Vector3(side * 0.29, 0.33, 0.05),
      new THREE.Vector3(side * 0.26, 0.36, 0.38),
    ]);
    const hose = new THREE.Mesh(new THREE.TubeGeometry(hoseCurve, 18, 0.014, 8, false), rubberMat);
    root.add(hose);

    // Swept exhaust header pipe leading to rear twin muffler silencer
    const exCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.18, 0.36, -0.34),
      new THREE.Vector3(side * 0.25, 0.28, -0.18),
      new THREE.Vector3(side * 0.29, 0.29, 0.35),
      new THREE.Vector3(side * 0.31, 0.44, 0.72),
    ]);
    const header = new THREE.Mesh(new THREE.TubeGeometry(exCurve, 22, 0.028, 10, false), exhaustMat);
    root.add(header);

    const muffler = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.052, 0.46, 14), armorMat);
    muffler.rotation.x = Math.PI / 2 - 0.1;
    muffler.position.set(side * 0.31, 0.48, 0.94);
    muffler.castShadow = true;
    root.add(muffler);
    const mufflerCap = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.055, 0.045, 14), metalMat);
    mufflerCap.rotation.x = Math.PI / 2 - 0.1;
    mufflerCap.position.set(side * 0.31, 0.502, 1.17);
    root.add(mufflerCap);
    const mufflerBore = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.02, 12), rubberMat);
    mufflerBore.rotation.x = Math.PI / 2 - 0.1;
    mufflerBore.position.set(side * 0.31, 0.505, 1.188);
    root.add(mufflerBore);

    // Exhaust heat shield plate
    const shield = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.085, 0.3), metalMat);
    shield.position.set(side * 0.365, 0.48, 0.92);
    shield.rotation.x = -0.1;
    root.add(shield);

    // Rider footpeg + heel guard
    const pegBracket = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.09, 0.09), armorMat);
    pegBracket.position.set(side * 0.29, 0.23, 0.24);
    root.add(pegBracket);
    const peg = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.16, 10), rubberMat);
    peg.rotation.z = Math.PI / 2;
    peg.position.set(side * 0.38, 0.21, 0.24);
    root.add(peg);
  }

  // ---------------------------------------------------------------------------
  // 2. Sculpted Tactical Olive Nose Fairing / Hood & Louvered Side Intakes
  // ---------------------------------------------------------------------------
  const noseShape = new THREE.Shape();
  noseShape.moveTo(-0.32, 0.0);
  noseShape.lineTo(-0.28, 0.26);
  noseShape.lineTo(-0.14, 0.38);
  noseShape.lineTo(0.14, 0.38);
  noseShape.lineTo(0.28, 0.26);
  noseShape.lineTo(0.32, 0.0);
  noseShape.lineTo(0.24, -0.06);
  noseShape.lineTo(-0.24, -0.06);
  noseShape.closePath();
  const noseMain = extrudeCentered(noseShape, 0.86, 0.03, 0.04, oliveMat);
  noseMain.position.set(0, 0.48, -0.68);
  noseMain.rotation.x = 0.2;
  noseMain.castShadow = true;
  root.add(noseMain);

  // Raised armored center hood cowl / intake scoop
  const cowlShape = new THREE.Shape();
  cowlShape.moveTo(-0.19, 0.0);
  cowlShape.lineTo(-0.13, 0.13);
  cowlShape.lineTo(0.13, 0.13);
  cowlShape.lineTo(0.19, 0.0);
  cowlShape.closePath();
  const hoodCap = extrudeCentered(cowlShape, 0.56, 0.018, 0.024, armorMat);
  hoodCap.position.set(0, 0.81, -0.58);
  hoodCap.rotation.x = 0.28;
  root.add(hoodCap);

  // Front radiator grille slats recessed inside nose opening
  const grilleFrame = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.17, 0.05), armorMat);
  grilleFrame.position.set(0, 0.64, -1.11);
  grilleFrame.rotation.x = 0.2;
  root.add(grilleFrame);
  for (let i = 0; i < 4; i++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.014, 0.03), metalMat);
    slat.position.set(0, 0.59 + i * 0.034, -1.135);
    slat.rotation.x = 0.4;
    root.add(slat);
  }

  // Side cheek armor fairings with louvered intake vents & amber corner markers
  for (const side of [-1, 1]) {
    const cheekShape = new THREE.Shape();
    cheekShape.moveTo(-0.34, -0.1);
    cheekShape.lineTo(0.28, -0.14);
    cheekShape.lineTo(0.36, 0.06);
    cheekShape.lineTo(0.18, 0.16);
    cheekShape.lineTo(-0.26, 0.14);
    cheekShape.closePath();
    const cheek = extrudeCentered(cheekShape, 0.09, 0.02, 0.02, oliveDarkMat);
    cheek.rotation.y = Math.PI / 2 + side * -0.14;
    cheek.position.set(side * 0.37, 0.58, -0.62);
    cheek.castShadow = true;
    root.add(cheek);

    // Louvered intake cavity + 4 angled slats
    const ventBox = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.13, 0.22), rubberMat);
    ventBox.position.set(side * 0.42, 0.6, -0.74);
    ventBox.rotation.y = side * -0.14;
    root.add(ventBox);
    for (let li = 0; li < 4; li++) {
      const louver = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.012, 0.2), metalMat);
      louver.position.set(side * 0.424, 0.555 + li * 0.028, -0.74);
      louver.rotation.y = side * -0.14;
      louver.rotation.z = side * 0.3;
      root.add(louver);
    }

    // Amber corner marker LED strip
    const marker = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.025, 0.02), amberLedMat);
    marker.position.set(side * 0.32, 0.72, -1.04);
    marker.rotation.y = side * -0.22;
    root.add(marker);

    // Bolt accents on cheek armor
    addBolt(root, side * 0.435, 0.67, -0.45, 0, Math.PI / 2);
    addBolt(root, side * 0.435, 0.51, -0.45, 0, Math.PI / 2);

    // Side-mounted tactical olive jerrycan fuel cells
    const can = makeJerrycan(0.14, 0.29, 0.25);
    can.position.set(side * 0.34, 0.42, -0.12);
    can.rotation.z = side * 0.1;
    root.add(can);
  }

  // ---------------------------------------------------------------------------
  // 3. Heavy Multi-Segment Bull-Bar Bumper + Winch + 8-Diode LED Light Bar
  // ---------------------------------------------------------------------------
  const bumperBase = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.095, 0.22), armorMat);
  bumperBase.position.set(0, 0.3, -1.16);
  bumperBase.castShadow = true;
  root.add(bumperBase);
  const bumperLip = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.04, 0.06), hazardMat);
  bumperLip.position.set(0, 0.29, -1.275);
  root.add(bumperLip);

  for (const side of [-1, 1]) {
    // Main angled outer uprights + inner cross braces
    addTube(root, [side * 0.38, 0.28, -1.22], [side * 0.35, 0.63, -1.15], 0.028, metalMat, 10);
    addTube(root, [side * 0.43, 0.3, -1.13], [side * 0.35, 0.63, -1.15], 0.02, armorMat, 8);
    addTube(root, [side * 0.35, 0.63, -1.15], [side * 0.28, 0.66, -0.92], 0.022, metalMat, 8);
    // Bumper end-cap bumper guard
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 0.16), rubberMat);
    cap.position.set(side * 0.45, 0.31, -1.14);
    root.add(cap);
  }
  addTube(root, [-0.35, 0.63, -1.15], [0.35, 0.63, -1.15], 0.028, metalMat, 10);
  addTube(root, [-0.37, 0.47, -1.19], [0.37, 0.47, -1.19], 0.02, armorMat, 10);

  // Detailed winch drum with wound steel cable rings + fairlead rollers + hook
  const winch = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.078, 0.32, 16), armorMat);
  winch.rotation.z = Math.PI / 2;
  winch.position.set(0, 0.38, -1.14);
  root.add(winch);
  for (let wx = -0.12; wx <= 0.12; wx += 0.026) {
    const cable = new THREE.Mesh(new THREE.TorusGeometry(0.079, 0.008, 6, 18), metalMat);
    cable.rotation.y = Math.PI / 2;
    cable.position.set(wx, 0.38, -1.14);
    root.add(cable);
  }
  for (const fx of [-0.08, 0.08]) {
    const roller = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.085, 10), chromeMat);
    roller.position.set(fx, 0.37, -1.26);
    root.add(roller);
  }
  const hook = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.009, 8, 14, Math.PI * 1.45), hazardMat);
  hook.position.set(0, 0.34, -1.285);
  hook.rotation.z = 0.7;
  root.add(hook);

  // Multi-diode heatsinked LED headlight bar (8 distinct glowing lens segments)
  const lightHousing = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.092, 0.1), armorMat);
  lightHousing.position.set(0, 0.545, -1.13);
  root.add(lightHousing);
  for (let i = 0; i < 6; i++) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.008, 0.085), metalMat);
    fin.position.set(0, 0.595 + (i % 2) * 0.006, -1.12);
    root.add(fin);
  }
  for (let i = 0; i < 8; i++) {
    const diode = new THREE.Mesh(new THREE.PlaneGeometry(0.044, 0.054), ledMat);
    diode.rotation.y = Math.PI;
    diode.position.set(-0.189 + i * 0.054, 0.545, -1.182);
    root.add(diode);
  }

  // ---------------------------------------------------------------------------
  // 4. Swept Handlebars, Grips, Handguards, Levers, Holo-Map & Digital Dash
  // ---------------------------------------------------------------------------
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.054, 0.32, 14), metalMat);
  stem.position.set(0, 0.86, -0.34);
  stem.rotation.x = 0.25;
  root.add(stem);

  // Triple-clamp riser plate + 4 hex cap bolts
  const clampPlate = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.042, 0.11), armorMat);
  clampPlate.position.set(0, 0.96, -0.32);
  clampPlate.rotation.x = 0.18;
  root.add(clampPlate);
  for (const bx of [-0.08, 0.08]) {
    for (const bz of [-0.03, 0.03]) {
      addBolt(root, bx, 0.985, -0.32 + bz);
    }
  }

  // Swept tapered handlebar tube
  const barCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.44, 1.0, -0.22),
    new THREE.Vector3(-0.24, 0.99, -0.31),
    new THREE.Vector3(0, 0.98, -0.32),
    new THREE.Vector3(0.24, 0.99, -0.31),
    new THREE.Vector3(0.44, 1.0, -0.22),
  ]);
  const bar = new THREE.Mesh(new THREE.TubeGeometry(barCurve, 26, 0.02, 10, false), armorMat);
  root.add(bar);

  for (const side of [-1, 1]) {
    // Ribbed rubber grip
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.145, 12), rubberMat);
    grip.rotation.z = Math.PI / 2;
    grip.rotation.y = side * -0.36;
    grip.position.set(side * 0.37, 0.998, -0.255);
    root.add(grip);

    // Control switch pod with tiny glowing LED
    const pod = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.062, 0.065), armorMat);
    pod.position.set(side * 0.27, 0.998, -0.295);
    root.add(pod);
    const podLed = new THREE.Mesh(
      new THREE.BoxGeometry(0.012, 0.012, 0.01),
      side < 0 ? amberLedMat : greenLedMat
    );
    podLed.position.set(side * 0.265, 1.012, -0.26);
    root.add(podLed);

    // Aluminum brake / clutch lever
    const lever = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.014, 0.018), chromeMat);
    lever.position.set(side * 0.34, 0.985, -0.32);
    lever.rotation.y = side * -0.32;
    root.add(lever);

    // Armored faceted handguard deflector shield
    const guardShape = new THREE.Shape();
    guardShape.moveTo(-0.08, -0.04);
    guardShape.lineTo(0.08, -0.05);
    guardShape.lineTo(0.09, 0.04);
    guardShape.lineTo(-0.06, 0.05);
    guardShape.closePath();
    const guard = extrudeCentered(guardShape, 0.032, 0.008, 0.01, oliveMat);
    guard.position.set(side * 0.37, 1.0, -0.345);
    guard.rotation.y = side * -0.26;
    root.add(guard);
    addTube(root, [side * 0.44, 0.998, -0.22], [side * 0.43, 1.0, -0.34], 0.011, metalMat, 8);
  }

  // Live High-Detail Holographic Handlebar MAP Display (512x256 CanvasTexture matching WorldMap.tsx)
  const mapCanvas = document.createElement('canvas');
  mapCanvas.width = 512;
  mapCanvas.height = 256;
  const mapCtx = mapCanvas.getContext('2d')!;
  const mapTex = new THREE.CanvasTexture(mapCanvas);
  mapTex.anisotropy = 4;
  const holoMapMat = new THREE.MeshBasicMaterial({
    map: mapTex,
    transparent: true,
    opacity: 0.92,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const holoPanel = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.21), holoMapMat);
  holoPanel.position.set(0, 1.18, -0.44);
  holoPanel.rotation.x = -0.22;
  root.add(holoPanel);

  // Holographic projector frame rails & emitter pods
  const holoFrameTop = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.012, 0.01), holoBorderMat);
  holoFrameTop.position.set(0, 1.285, -0.465);
  root.add(holoFrameTop);
  const holoFrameBot = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.012, 0.01), holoBorderMat);
  holoFrameBot.position.set(0, 1.075, -0.415);
  root.add(holoFrameBot);
  for (const side of [-1, 1]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.215, 0.01), holoBorderMat);
    rail.position.set(side * 0.215, 1.18, -0.44);
    rail.rotation.x = -0.22;
    root.add(rail);
    const emitter = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.018, 0.04, 10), armorMat);
    emitter.position.set(side * 0.14, 1.05, -0.405);
    emitter.rotation.x = -0.22;
    root.add(emitter);
  }

  // Compact Digital Speedometer Console / Dash right below the holo-map
  const spdCanvas = document.createElement('canvas');
  spdCanvas.width = 160;
  spdCanvas.height = 72;
  const spdCtx = spdCanvas.getContext('2d')!;
  const spdTex = new THREE.CanvasTexture(spdCanvas);

  const dashHousing = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.1, 0.045), armorMat);
  dashHousing.position.set(0, 1.01, -0.375);
  dashHousing.rotation.x = -0.42;
  root.add(dashHousing);

  const dashScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.195, 0.075),
    new THREE.MeshBasicMaterial({ map: spdTex, side: THREE.DoubleSide })
  );
  dashScreen.position.set(0, 1.016, -0.351);
  dashScreen.rotation.x = -0.42;
  root.add(dashScreen);

  // Dash bezel status LEDs
  const dLedL = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.012, 0.01), greenLedMat);
  dLedL.position.set(-0.106, 1.032, -0.354);
  dLedL.rotation.x = -0.42;
  root.add(dLedL);
  const dLedR = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.012, 0.01), amberLedMat);
  dLedR.position.set(0.106, 1.032, -0.354);
  dLedR.rotation.x = -0.42;
  root.add(dLedR);

  // ---------------------------------------------------------------------------
  // 5. Sculpted Fuel Tank Shroud & Stitched Ribbed Saddle Seat
  // ---------------------------------------------------------------------------
  const tankShape = new THREE.Shape();
  tankShape.moveTo(-0.24, 0.0);
  tankShape.lineTo(-0.22, 0.18);
  tankShape.lineTo(-0.11, 0.28);
  tankShape.lineTo(0.11, 0.28);
  tankShape.lineTo(0.22, 0.18);
  tankShape.lineTo(0.24, 0.0);
  tankShape.closePath();
  const tank = extrudeCentered(tankShape, 0.52, 0.025, 0.03, oliveMat);
  tank.position.set(0, 0.62, -0.1);
  tank.rotation.x = -0.16;
  tank.castShadow = true;
  root.add(tank);

  // Flush aluminum fuel cap with bolt ring
  const fuelCapRing = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.06, 0.022, 14), armorMat);
  fuelCapRing.position.set(0, 0.915, -0.14);
  fuelCapRing.rotation.x = -0.16;
  root.add(fuelCapRing);
  const fuelCap = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.028, 12), chromeMat);
  fuelCap.position.set(0, 0.922, -0.14);
  fuelCap.rotation.x = -0.16;
  root.add(fuelCap);

  // Side rubber knee-grip pads on fuel tank
  for (const side of [-1, 1]) {
    const pad = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.14, 0.28), rubberMat);
    pad.position.set(side * 0.245, 0.74, -0.02);
    pad.rotation.x = -0.16;
    root.add(pad);
  }

  // Contoured saddle seat with raised lumbar bolster & retaining strap
  const seatShape = new THREE.Shape();
  seatShape.moveTo(-0.19, 0.0);
  seatShape.lineTo(-0.21, 0.1);
  seatShape.lineTo(-0.12, 0.14);
  seatShape.lineTo(0.12, 0.14);
  seatShape.lineTo(0.21, 0.1);
  seatShape.lineTo(0.19, 0.0);
  seatShape.closePath();
  const seat = extrudeCentered(seatShape, 0.64, 0.022, 0.028, seatMat);
  seat.position.set(0, 0.65, 0.36);
  seat.castShadow = true;
  root.add(seat);

  const lumbar = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.075, 0.14), seatMat);
  lumbar.position.set(0, 0.785, 0.6);
  lumbar.rotation.x = 0.28;
  root.add(lumbar);

  const seatStrap = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.024, 0.045), rubberMat);
  seatStrap.position.set(0, 0.79, 0.38);
  root.add(seatStrap);
  for (const side of [-1, 1]) {
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.032, 0.052), metalMat);
    buckle.position.set(side * 0.225, 0.75, 0.38);
    root.add(buckle);
  }

  // ---------------------------------------------------------------------------
  // 6. Rear Tubular Cargo Rack, Pelican-Style Cases & Taillight Bar
  // ---------------------------------------------------------------------------
  // Rear luggage rack frame
  addTube(root, [-0.28, 0.76, 0.62], [-0.28, 0.76, 1.12], 0.018, metalMat, 8);
  addTube(root, [0.28, 0.76, 0.62], [0.28, 0.76, 1.12], 0.018, metalMat, 8);
  addTube(root, [-0.28, 0.76, 1.12], [0.28, 0.76, 1.12], 0.018, metalMat, 8);

  // Top hard case with structural ribs, corner bumpers, handle & latches
  const topCase = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.34, 0.44), oliveDarkMat);
  topCase.position.set(0, 0.96, 0.88);
  topCase.castShadow = true;
  root.add(topCase);
  for (let rx = -0.2; rx <= 0.2; rx += 0.1) {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.018, 0.42), oliveMat);
    rib.position.set(rx, 1.135, 0.88);
    root.add(rib);
    const backRib = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.28, 0.018), oliveMat);
    backRib.position.set(rx, 0.96, 1.105);
    root.add(backRib);
  }
  for (const cx of [-0.285, 0.285]) {
    for (const cy of [0.80, 1.12]) {
      const bumper = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.06), rubberMat);
      bumper.position.set(cx, cy, 1.09);
      root.add(bumper);
    }
    const latch = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.07, 0.025), metalMat);
    latch.position.set(cx * 0.65, 0.98, 1.11);
    root.add(latch);
  }
  // Top-case handle
  const tcHandle = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.022, 0.04), armorMat);
  tcHandle.position.set(0, 1.158, 0.88);
  root.add(tcHandle);

  // Rear red LED taillight bar + amber indicators
  const tailHousing = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.052, 0.04), armorMat);
  tailHousing.position.set(0, 0.72, 1.13);
  root.add(tailHousing);
  const tailStrip = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.026), tailLedMat);
  tailStrip.position.set(0, 0.72, 1.152);
  root.add(tailStrip);
  for (const side of [-1, 1]) {
    const turn = new THREE.Mesh(new THREE.PlaneGeometry(0.042, 0.024), amberLedMat);
    turn.position.set(side * 0.16, 0.72, 1.152);
    root.add(turn);
  }

  // Twin ribbed side panniers with latches & hazard stripe trim
  for (const side of [-1, 1]) {
    const pannier = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.36, 0.46), oliveDarkMat);
    pannier.position.set(side * 0.42, 0.56, 0.86);
    pannier.castShadow = true;
    root.add(pannier);
    for (let rz = -0.15; rz <= 0.15; rz += 0.1) {
      const pRib = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.3, 0.026), oliveMat);
      pRib.position.set(side * 0.545, 0.56, 0.86 + rz);
      root.add(pRib);
    }
    const lidSeam = new THREE.Mesh(new THREE.BoxGeometry(0.252, 0.018, 0.472), armorMat);
    lidSeam.position.set(side * 0.42, 0.67, 0.86);
    root.add(lidSeam);
    for (const lz of [0.74, 0.98]) {
      const pLatch = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.068, 0.045), chromeMat);
      pLatch.position.set(side * 0.548, 0.67, lz);
      root.add(pLatch);
    }
    const reflect = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.024, 0.012), tailLedMat);
    reflect.position.set(side * 0.42, 0.48, 1.094);
    root.add(reflect);
  }

  // Small rear-left auxiliary fuel bottle mounted beside top case
  const auxCan = makeJerrycan(0.09, 0.22, 0.18);
  auxCan.position.set(-0.35, 0.94, 0.9);
  root.add(auxCan);

  // ---------------------------------------------------------------------------
  // 7. Empty Side Gun Rack Bracket & Clamps (RIGHT side, NO sniper rifle!)
  // ---------------------------------------------------------------------------
  const rackRail = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.065, 0.94), metalMat);
  rackRail.position.set(0.39, 0.84, 0.72);
  root.add(rackRail);
  for (let bz = 0.34; bz <= 1.1; bz += 0.24) {
    addBolt(root, 0.418, 0.84, bz, 0, Math.PI / 2);
  }
  for (const cz of [0.46, 0.94]) {
    const clampBack = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.15, 0.052), armorMat);
    clampBack.position.set(0.44, 0.86, cz);
    root.add(clampBack);
    const foam = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.026, 0.056), rubberMat);
    foam.position.set(0.455, 0.805, cz);
    root.add(foam);
    const clampLip = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.095, 0.052), metalMat);
    clampLip.position.set(0.49, 0.84, cz);
    root.add(clampLip);
    const latchTab = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.022, 0.036), hazardMat);
    latchTab.position.set(0.48, 0.925, cz);
    root.add(latchTab);
  }

  // ---------------------------------------------------------------------------
  // 8. Four High-Detail Tilting Hover Thruster Pods + Annular Turbine Nozzles
  // ---------------------------------------------------------------------------
  // Reusable LatheGeometry double-walled annular turbine shroud
  const nozzleProfile = [
    new THREE.Vector2(0.11, 0.12),
    new THREE.Vector2(0.175, 0.125),
    new THREE.Vector2(0.19, 0.04),
    new THREE.Vector2(0.205, -0.05),
    new THREE.Vector2(0.21, -0.12),
    new THREE.Vector2(0.162, -0.12),
    new THREE.Vector2(0.145, -0.02),
    new THREE.Vector2(0.125, 0.09),
  ];
  const nozzleGeo = new THREE.LatheGeometry(nozzleProfile, 20);

  const wingShape = new THREE.Shape();
  wingShape.moveTo(0, -0.18);
  wingShape.lineTo(0.29, -0.08);
  wingShape.lineTo(0.24, 0.15);
  wingShape.lineTo(0, 0.2);
  wingShape.closePath();

  const podCoords: [number, number, number][] = [
    [-0.56, 0.12, -0.78], // Front Left
    [0.56, 0.12, -0.78],  // Front Right
    [-0.56, 0.12, 0.74],  // Rear Left
    [0.56, 0.12, 0.74],   // Rear Right
  ];
  for (const [px, py, pz] of podCoords) {
    const side = px < 0 ? -1 : 1;
    const isFront = pz < 0;
    const podGroup = new THREE.Group();
    podGroup.position.set(px, py, pz);

    // Dual-wishbone articulated suspension arms + pivot knuckles
    addTube(root, [side * 0.27, 0.31, pz - 0.1], [px - side * 0.14, py + 0.11, pz], 0.026, armorMat, 10);
    addTube(root, [side * 0.27, 0.31, pz + 0.1], [px - side * 0.14, py + 0.11, pz], 0.026, armorMat, 10);
    addTube(root, [side * 0.26, 0.2, pz], [px - side * 0.15, py + 0.02, pz], 0.024, metalMat, 10);

    const knuckle = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.15, 12), metalMat);
    knuckle.rotation.x = Math.PI / 2;
    knuckle.position.set(-side * 0.16, 0.06, 0);
    podGroup.add(knuckle);

    // Coilover suspension shock connecting frame to pod top
    const shock = makeCoilover(0.32, 0.036, 6);
    shock.position.set(-side * 0.22, 0.28, isFront ? 0.05 : -0.05);
    shock.rotation.z = side * -0.46;
    podGroup.add(shock);

    // Double-walled LatheGeometry turbine shroud housing
    const housing = new THREE.Mesh(nozzleGeo, armorMat);
    housing.castShadow = true;
    podGroup.add(housing);

    // Outer metallic cooling band + 10 radial bolts
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.194, 0.013, 8, 22), metalMat);
    band.rotation.x = Math.PI / 2;
    band.position.y = 0.01;
    podGroup.add(band);
    for (let bi = 0; bi < 10; bi++) {
      const a = (bi / 10) * Math.PI * 2;
      addBolt(
        podGroup,
        Math.cos(a) * 0.155,
        0.128,
        Math.sin(a) * 0.155
      );
    }

    // 8 inner turbine stator vanes
    for (let vi = 0; vi < 8; vi++) {
      const a = (vi / 8) * Math.PI * 2;
      const vane = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.018, 0.028), metalMat);
      vane.position.set(Math.cos(a) * 0.078, -0.04, Math.sin(a) * 0.078);
      vane.rotation.y = -a;
      vane.rotation.x = 0.35;
      podGroup.add(vane);
    }

    // Glowing multi-ring plasma nozzle core
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.028, 0.06, 12), armorMat);
    hub.position.y = -0.05;
    podGroup.add(hub);
    const glowDisk = new THREE.Mesh(new THREE.CircleGeometry(0.155, 20), thrusterGlowMat);
    glowDisk.rotation.x = Math.PI / 2;
    glowDisk.position.y = -0.118;
    podGroup.add(glowDisk);
    const glowRing = new THREE.Mesh(new THREE.TorusGeometry(0.158, 0.012, 8, 22), thrusterRingGlowMat);
    glowRing.rotation.x = Math.PI / 2;
    glowRing.position.y = -0.118;
    podGroup.add(glowRing);

    // Swept beveled stabilizer winglet + leading-edge trim + tip marker light
    const wing = extrudeCentered(wingShape, 0.028, 0.008, 0.01, oliveMat);
    wing.rotation.x = Math.PI / 2;
    wing.rotation.y = side * -0.44;
    if (side < 0) wing.scale.x = -1;
    wing.position.set(side * 0.14, 0.065, 0.0);
    wing.castShadow = true;
    podGroup.add(wing);

    const wingTipLed = new THREE.Mesh(
      new THREE.BoxGeometry(0.02, 0.016, 0.05),
      isFront ? amberLedMat : tailLedMat
    );
    wingTipLed.position.set(side * 0.39, -0.04, 0.02);
    podGroup.add(wingTipLed);

    // Layered additive downward thruster wash cone (inner core nested inside outer plume)
    const outerCone = new THREE.Mesh(
      new THREE.ConeGeometry(0.32, 0.72, 16, 1, true),
      thrusterConeMat
    );
    outerCone.position.y = -0.48;
    const innerCore = new THREE.Mesh(
      new THREE.ConeGeometry(0.16, 0.44, 14, 1, true),
      thrusterCoreConeMat
    );
    innerCore.position.y = 0.12;
    outerCone.add(innerCore);
    podGroup.add(outerCone);
    thrusterCones.push(outerCone);

    root.add(podGroup);
  }

  const updateDash = (
    bx: number,
    bz: number,
    byaw: number,
    speedMs: number,
    camps: HoverBikeCampPin[],
    viewRange = 180
  ) => {
    // 1. Render high-detail top-down terrain & camp radar map matching WorldMap.tsx palette
    const mw = mapCanvas.width;
    const mh = mapCanvas.height;
    const img = mapCtx.createImageData(mw, mh);
    const data = img.data;

    const cell = 4; // 128x64 real terrain samples (16x denser than old 32x16)
    const cosY = Math.cos(byaw);
    const sinY = Math.sin(byaw);
    for (let py = 0; py < mh; py += cell) {
      for (let px = 0; px < mw; px += cell) {
        const lx = ((px + cell * 0.5) / mw - 0.5) * viewRange * 2;
        const lz = ((py + cell * 0.5) / mh - 0.5) * viewRange;
        // Map-up = bike forward (-Z local)
        const wx = bx + lx * cosY + lz * sinY;
        const wz = bz - lx * sinY + lz * cosY;
        const h = getTerrainHeight(wx, wz);

        let r = 0;
        let g = 0;
        let b = 0;
        if (h < WATER_LEVEL) {
          const depth = Math.min(1, (WATER_LEVEL - h) / 6.5);
          r = Math.round(18 + (1 - depth) * 26);
          g = Math.round(92 + (1 - depth) * 78);
          b = Math.round(138 + (1 - depth) * 72);
        } else if (h < WATER_LEVEL + 1.0) {
          r = 46;
          g = 158;
          b = 176;
        } else {
          const hx = getTerrainHeight(wx + 5, wz);
          const hz = getTerrainHeight(wx, wz + 5);
          const shade = THREE.MathUtils.clamp(1.0 + (hx - h) * -0.055 + (hz - h) * -0.04, 0.58, 1.42);
          if (h > 42) {
            r = Math.min(255, Math.round(118 * shade));
            g = Math.min(255, Math.round(152 * shade));
            b = Math.min(255, Math.round(188 * shade));
          } else if (h > 22) {
            r = Math.min(255, Math.round(74 * shade));
            g = Math.min(255, Math.round(96 * shade));
            b = Math.min(255, Math.round(138 * shade));
          } else if (h > 8) {
            r = Math.min(255, Math.round(44 * shade));
            g = Math.min(255, Math.round(82 * shade));
            b = Math.min(255, Math.round(108 * shade));
          } else {
            r = Math.min(255, Math.round(28 * shade));
            g = Math.min(255, Math.round(64 * shade));
            b = Math.min(255, Math.round(82 * shade));
          }
          if (Math.abs((h % 10) - 5) > 4.45) {
            r = Math.min(255, r + 14);
            g = Math.min(255, g + 20);
            b = Math.min(255, b + 24);
          }
        }

        for (let oy = 0; oy < cell && py + oy < mh; oy++) {
          for (let ox = 0; ox < cell && px + ox < mw; ox++) {
            const idx = ((py + oy) * mw + (px + ox)) * 4;
            data[idx] = r;
            data[idx + 1] = g;
            data[idx + 2] = b;
            data[idx + 3] = 238;
          }
        }
      }
    }
    mapCtx.putImageData(img, 0, 0);

    // Subtle tactical radar crosshair & range ring
    mapCtx.strokeStyle = 'rgba(103, 232, 249, 0.24)';
    mapCtx.lineWidth = 1.5;
    mapCtx.beginPath();
    mapCtx.moveTo(mw * 0.5, 0);
    mapCtx.lineTo(mw * 0.5, mh);
    mapCtx.moveTo(0, mh * 0.5);
    mapCtx.lineTo(mw, mh * 0.5);
    mapCtx.stroke();
    mapCtx.beginPath();
    mapCtx.arc(mw * 0.5, mh * 0.5, mh * 0.36, 0, Math.PI * 2);
    mapCtx.stroke();

    // Camp tent pins on holo-map
    for (const c of camps) {
      const dx = c.x - bx;
      const dz = c.z - bz;
      const lx = dx * cosY - dz * sinY;
      const lz = dx * sinY + dz * cosY;
      const sx = (lx / (viewRange * 2) + 0.5) * mw;
      const sy = (lz / viewRange + 0.5) * mh;
      if (sx < 10 || sx > mw - 10 || sy < 10 || sy > mh - 10) continue;
      mapCtx.fillStyle = c.discovered ? '#fb923c' : '#94a3b8';
      mapCtx.strokeStyle = c.discovered ? '#fff7ed' : '#334155';
      mapCtx.lineWidth = 1.5;
      mapCtx.beginPath();
      mapCtx.moveTo(sx, sy - 9);
      mapCtx.lineTo(sx - 9, sy + 7);
      mapCtx.lineTo(sx + 9, sy + 7);
      mapCtx.closePath();
      mapCtx.fill();
      mapCtx.stroke();
      if (c.name) {
        mapCtx.font = 'bold 11px monospace';
        mapCtx.textAlign = 'center';
        mapCtx.textBaseline = 'bottom';
        mapCtx.strokeStyle = '#040d18';
        mapCtx.lineWidth = 3;
        mapCtx.strokeText(c.name, sx, sy - 11);
        mapCtx.fillStyle = c.discovered ? '#fde68a' : '#cbd5e1';
        mapCtx.fillText(c.name, sx, sy - 11);
        mapCtx.textBaseline = 'alphabetic';
      }
    }

    // Player hover bike chevron dead-center pointing forward
    mapCtx.fillStyle = '#67e8f9';
    mapCtx.strokeStyle = '#040d18';
    mapCtx.lineWidth = 2;
    mapCtx.beginPath();
    mapCtx.moveTo(mw * 0.5, mh * 0.5 - 12);
    mapCtx.lineTo(mw * 0.5 - 9, mh * 0.5 + 9);
    mapCtx.lineTo(mw * 0.5, mh * 0.5 + 4);
    mapCtx.lineTo(mw * 0.5 + 9, mh * 0.5 + 9);
    mapCtx.closePath();
    mapCtx.fill();
    mapCtx.stroke();

    // Live North compass indicator orbiting edge of map
    const northLx = -(-1) * sinY;
    const northLz = -cosY;
    const nAng = Math.atan2(northLx, -northLz);
    const nX = mw * 0.5 + Math.sin(nAng) * (mw * 0.44);
    const nY = mh * 0.5 - Math.cos(nAng) * (mh * 0.41);
    mapCtx.fillStyle = 'rgba(4, 15, 28, 0.9)';
    mapCtx.beginPath();
    mapCtx.arc(nX, nY, 13, 0, Math.PI * 2);
    mapCtx.fill();
    mapCtx.fillStyle = '#fbbf24';
    mapCtx.font = 'bold 16px monospace';
    mapCtx.textAlign = 'center';
    mapCtx.textBaseline = 'middle';
    mapCtx.fillText('N', nX, nY + 1);
    mapCtx.textBaseline = 'alphabetic';

    // Crisp outer border + zoom label
    mapCtx.strokeStyle = 'rgba(103, 232, 249, 0.88)';
    mapCtx.lineWidth = 4;
    mapCtx.strokeRect(2, 2, mw - 4, mh - 4);
    mapCtx.fillStyle = 'rgba(4, 15, 28, 0.82)';
    mapCtx.fillRect(8, 8, 152, 26);
    mapCtx.fillStyle = 'rgba(165, 243, 252, 0.95)';
    mapCtx.font = 'bold 17px monospace';
    mapCtx.textAlign = 'left';
    mapCtx.fillText(`NAV-MAP ${Math.round(viewRange)}M`, 14, 27);
    mapTex.needsUpdate = true;

    // 2. Render compact digital SPEEDOMETER console below map
    const sw = spdCanvas.width;
    const sh = spdCanvas.height;
    spdCtx.fillStyle = '#030d19';
    spdCtx.fillRect(0, 0, sw, sh);
    spdCtx.strokeStyle = '#38bdf8';
    spdCtx.lineWidth = 2;
    spdCtx.strokeRect(1, 1, sw - 2, sh - 2);

    const kmh = Math.round(Math.abs(speedMs) * 3.6);
    spdCtx.fillStyle = '#67e8f9';
    spdCtx.font = 'bold 34px monospace';
    spdCtx.textAlign = 'center';
    spdCtx.fillText(String(kmh).padStart(2, '0'), sw * 0.42, 42);

    spdCtx.fillStyle = '#94a3b8';
    spdCtx.font = 'bold 11px monospace';
    spdCtx.textAlign = 'left';
    spdCtx.fillText('KM/H', sw * 0.65, 40);

    // Mini digital throttle bar
    const ratio = Math.min(1, Math.abs(speedMs) / 23.0);
    spdCtx.fillStyle = '#0f2940';
    spdCtx.fillRect(12, 52, sw - 24, 9);
    spdCtx.fillStyle = ratio > 0.8 ? '#34d399' : '#38bdf8';
    spdCtx.fillRect(12, 52, (sw - 24) * ratio, 9);
    spdTex.needsUpdate = true;
  };

  // Collapse ~400 static frame/armor/strut/rivet/tube meshes down to minimal material batches (keeps thrusters & dash live!)
  mergeStaticSubtreeByMaterial(root, new Set<THREE.Object3D>(thrusterCones));

  return { root, thrusterCones, updateDash };
}
