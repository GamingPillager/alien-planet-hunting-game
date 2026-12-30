import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { applyFloraWindAndCameraFade, FloraShaderUniforms } from './shaders';

export type BambooVariant = 'cyan' | 'dual' | 'violet';

function createBambooTexture(variant: BambooVariant): {
  map: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
} {
  const w = 256;
  const h = 512;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  const ec = document.createElement('canvas');
  ec.width = w;
  ec.height = h;
  const ectx = ec.getContext('2d')!;

  // Base weathered alien bark/stalk gradient
  const segments = 6;
  const segH = h / segments;
  for (let s = 0; s < segments; s++) {
    const y0 = s * segH;
    const isViolet =
      variant === 'violet'
        ? true
        : variant === 'cyan'
          ? false
          : s % 2 === 1;

    const grad = ctx.createLinearGradient(0, y0, 0, y0 + segH);
    if (isViolet) {
      grad.addColorStop(0, '#5a4e6b');
      grad.addColorStop(0.2, '#2d234a');
      grad.addColorStop(0.5, '#3b2459');
      grad.addColorStop(0.8, '#261e40');
      grad.addColorStop(1, '#68597a');
    } else {
      grad.addColorStop(0, '#57706d');
      grad.addColorStop(0.2, '#1c3e4d');
      grad.addColorStop(0.5, '#195466');
      grad.addColorStop(0.8, '#163542');
      grad.addColorStop(1, '#647e7a');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, y0, w, segH);

    // Subtle vertical fibrous striations
    for (let x = 0; x < w; x += 6) {
      ctx.fillStyle =
        x % 12 === 0 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.08)';
      ctx.fillRect(x, y0, 2, segH);
    }

    // Soft internal bioluminescent segment glow on emissive map
    const eGrad = ectx.createLinearGradient(0, y0, 0, y0 + segH);
    if (isViolet) {
      eGrad.addColorStop(0, '#120820');
      eGrad.addColorStop(0.5, '#7e22ce');
      eGrad.addColorStop(1, '#120820');
    } else {
      eGrad.addColorStop(0, '#041820');
      eGrad.addColorStop(0.5, '#0891b2');
      eGrad.addColorStop(1, '#041820');
    }
    ectx.fillStyle = eGrad;
    ectx.fillRect(0, y0, w, segH);

    // Raised pale sage node border band
    ctx.fillStyle = isViolet ? '#8b7d9c' : '#7b9993';
    ctx.fillRect(0, y0, w, 6);
    ctx.fillRect(0, y0 + segH - 5, w, 5);
  }

  // Branching glowing cyan/magenta lightning veins up each stalk
  const drawVeins = (target: CanvasRenderingContext2D, glowOnly: boolean) => {
    for (let v = 0; v < 9; v++) {
      let x = (v + 0.5) * (w / 9);
      let y = 0;
      const veinColor =
        variant === 'cyan'
          ? glowOnly
            ? '#67e8f9'
            : '#a5f3fc'
          : variant === 'violet'
            ? glowOnly
              ? v % 2 === 0
                ? '#67e8f9'
                : '#e879f9'
              : '#c4b5fd'
            : v % 2 === 0
              ? '#67e8f9'
              : '#f0abfc';
      target.strokeStyle = veinColor;
      target.lineWidth = glowOnly ? 3.2 : 2.1;
      target.beginPath();
      target.moveTo(x, y);
      for (let step = 0; step < 18; step++) {
        x += (Math.sin(v * 3.1 + step * 1.4) * 14);
        y += h / 18;
        target.lineTo(x, y);
      }
      target.stroke();

      // Secondary delicate side branch vein
      target.lineWidth = glowOnly ? 1.8 : 1.1;
      target.beginPath();
      target.moveTo((v + 0.3) * (w / 9), (v % 4) * 110 + 40);
      target.lineTo(
        (v + 0.3) * (w / 9) + (v % 2 === 0 ? 22 : -22),
        (v % 4) * 110 + 95
      );
      target.stroke();
    }
  };
  drawVeins(ctx, false);
  drawVeins(ectx, true);

  const map = new THREE.CanvasTexture(c);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  const emissiveMap = new THREE.CanvasTexture(ec);
  emissiveMap.wrapS = THREE.RepeatWrapping;
  emissiveMap.wrapT = THREE.RepeatWrapping;
  return { map, emissiveMap };
}

/**
 * Builds a tight 6-stalk Alien Bamboo grove cluster containing all 3 bioluminescent
 * variants (cyan-veined, dual cyan/violet, and amethyst-violet).
 *
 * All segment cylinders, horizontal node rings, and leaf sprigs are BAKED into
 * stalk-root local space (y = 0 at ground -> y = height at tip) and merged per material
 * so the flora wind-sway vertex shader moves every part in 100% lockstep —
 * ZERO separation between stalks, rings, or leaves!
 */
export function buildAlienBambooSampleCluster(
  floraUniforms: FloraShaderUniforms
): THREE.Group {
  const cluster = new THREE.Group();

  const variants: {
    id: BambooVariant;
    x: number;
    z: number;
    h: number;
    rScale: number;
    leanX: number;
    leanZ: number;
    rotY: number;
  }[] = [
    { id: 'cyan',   x: -0.62, z:  0.22, h: 9.2,  rScale: 1.0,  leanX: -0.055, leanZ:  0.03,  rotY: 0.2  },
    { id: 'dual',   x: -0.18, z: -0.32, h: 10.6, rScale: 1.12, leanX: -0.015, leanZ: -0.045, rotY: 1.4  },
    { id: 'violet', x:  0.34, z: -0.25, h: 9.8,  rScale: 1.04, leanX:  0.04,  leanZ: -0.03,  rotY: 2.3  },
    { id: 'cyan',   x:  0.74, z:  0.28, h: 8.4,  rScale: 0.92, leanX:  0.07,  leanZ:  0.04,  rotY: 3.1  },
    { id: 'dual',   x: -0.34, z:  0.58, h: 7.9,  rScale: 0.88, leanX: -0.035, leanZ:  0.055, rotY: 4.0  },
    { id: 'violet', x:  0.16, z:  0.48, h: 8.8,  rScale: 0.96, leanX:  0.025, leanZ:  0.05,  rotY: 5.1  },
  ];

  const leafMat = new THREE.MeshStandardMaterial({
    color: 0x3b8ea5,
    emissive: 0x164e63,
    emissiveIntensity: 0.47,
    roughness: 0.65,
    side: THREE.DoubleSide,
  });
  applyFloraWindAndCameraFade(leafMat, floraUniforms, { swayAmount: 0.045, fadeNearCamera: false });

  // Cache one texture pair per variant so all 6 stalks share GPU textures
  const texCache: Record<BambooVariant, { map: THREE.CanvasTexture; emissiveMap: THREE.CanvasTexture }> = {
    cyan: createBambooTexture('cyan'),
    dual: createBambooTexture('dual'),
    violet: createBambooTexture('violet'),
  };

  const stalkMats: Record<BambooVariant, THREE.MeshStandardMaterial> = {
    cyan: new THREE.MeshStandardMaterial({
      map: texCache.cyan.map,
      emissive: new THREE.Color(0xffffff),
      emissiveMap: texCache.cyan.emissiveMap,
      emissiveIntensity: 0.81,
      roughness: 0.42,
      metalness: 0.12,
      flatShading: true,
    }),
    dual: new THREE.MeshStandardMaterial({
      map: texCache.dual.map,
      emissive: new THREE.Color(0xffffff),
      emissiveMap: texCache.dual.emissiveMap,
      emissiveIntensity: 0.81,
      roughness: 0.42,
      metalness: 0.12,
      flatShading: true,
    }),
    violet: new THREE.MeshStandardMaterial({
      map: texCache.violet.map,
      emissive: new THREE.Color(0xffffff),
      emissiveMap: texCache.violet.emissiveMap,
      emissiveIntensity: 0.81,
      roughness: 0.42,
      metalness: 0.12,
      flatShading: true,
    }),
  };
  for (const id of ['cyan', 'dual', 'violet'] as BambooVariant[]) {
    applyFloraWindAndCameraFade(stalkMats[id], floraUniforms, {
      swayAmount: 0.045,
      fadeNearCamera: false,
    });
  }

  const nodeMat = new THREE.MeshStandardMaterial({
    color: 0x829998,
    roughness: 0.58,
    metalness: 0.08,
    flatShading: true,
  });
  applyFloraWindAndCameraFade(nodeMat, floraUniforms, {
    swayAmount: 0.045,
    fadeNearCamera: false,
  });

  const stripToPosNormUv = (raw: THREE.BufferGeometry): THREE.BufferGeometry => {
    const g = raw.index ? raw.toNonIndexed() : raw.clone();
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) {
      const count = g.attributes.position.count;
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    }
    return g;
  };

  for (const v of variants) {
    const stalkGroup = new THREE.Group();
    stalkGroup.position.set(v.x, 0, v.z);
    stalkGroup.rotation.set(v.leanZ, v.rotY, v.leanX);

    const segGeos: THREE.BufferGeometry[] = [];
    const nodeGeos: THREE.BufferGeometry[] = [];
    const leafGeos: THREE.BufferGeometry[] = [];

    const segCount = 6;
    const segH = v.h / segCount;
    for (let s = 0; s < segCount; s++) {
      const rBot = (0.21 - s * 0.014) * v.rScale;
      const rTop = (0.2 - s * 0.014) * v.rScale;

      // Bake cylinder directly to its real stalk Y height so wind sway stays locked together
      const segGeo = new THREE.CylinderGeometry(rTop, rBot, segH + 0.02, 6, 1);
      segGeo.translate(0, (s + 0.5) * segH, 0);
      segGeos.push(stripToPosNormUv(segGeo));
      segGeo.dispose();

      // Bake raised horizontal node ring directly to the exact joint height
      const ringGeo = new THREE.TorusGeometry(rTop + 0.014, 0.028 * v.rScale, 4, 6);
      ringGeo.rotateX(Math.PI / 2);
      ringGeo.translate(0, (s + 1) * segH, 0);
      nodeGeos.push(stripToPosNormUv(ringGeo));
      ringGeo.dispose();

      // Bake arching slender leaf sprigs directly into stalk-root space
      if (s >= segCount - 2) {
        const branchCount = s === segCount - 1 ? 2 : 1;
        for (let bi = 0; bi < branchCount; bi++) {
          const bAng = bi * Math.PI + (v.id === 'dual' ? 0.6 : -0.4);
          const sprigMat = new THREE.Matrix4().compose(
            new THREE.Vector3(
              Math.cos(bAng) * (rTop + 0.015),
              (s + 1) * segH - 0.04,
              Math.sin(bAng) * (rTop + 0.015)
            ),
            new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -bAng, 0)),
            new THREE.Vector3(1, 1, 1)
          );

          const twig = new THREE.CylinderGeometry(0.01, 0.018, 0.78, 5);
          twig.rotateZ(-0.95);
          twig.translate(0.3, 0.24, 0);
          twig.applyMatrix4(sprigMat);
          nodeGeos.push(stripToPosNormUv(twig));
          twig.dispose();

          for (let li = 0; li < 5; li++) {
            const blade = new THREE.ConeGeometry(0.046, 0.72 - li * 0.055, 4);
            blade.scale(1.0, 1.0, 0.22);
            blade.rotateZ(-1.28 + li * 0.2);
            blade.rotateY((li - 2) * 0.26);
            blade.translate(
              0.36 + li * 0.12,
              0.28 + (li % 2) * 0.08,
              (li - 2) * 0.055
            );
            blade.applyMatrix4(sprigMat);
            leafGeos.push(stripToPosNormUv(blade));
            blade.dispose();
          }
        }
      }
    }

    const mergedStalk = mergeGeometries(segGeos, false);
    segGeos.forEach((g) => g.dispose());
    if (mergedStalk) {
      const m = new THREE.Mesh(mergedStalk, stalkMats[v.id]);
      m.castShadow = true;
      m.receiveShadow = true;
      stalkGroup.add(m);
    }

    const mergedNodes = mergeGeometries(nodeGeos, false);
    nodeGeos.forEach((g) => g.dispose());
    if (mergedNodes) {
      const m = new THREE.Mesh(mergedNodes, nodeMat);
      stalkGroup.add(m);
    }

    const mergedLeaves = mergeGeometries(leafGeos, false);
    leafGeos.forEach((g) => g.dispose());
    if (mergedLeaves) {
      stalkGroup.add(new THREE.Mesh(mergedLeaves, leafMat));
    }

    cluster.add(stalkGroup);
  }

  return cluster;
}
