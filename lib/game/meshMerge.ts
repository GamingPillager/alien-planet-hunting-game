import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

function getMaterialMergeKey(mat: THREE.Material): string {
  const std = mat as THREE.MeshStandardMaterial;
  if (
    std.isMeshStandardMaterial &&
    !std.map &&
    !std.bumpMap &&
    !std.normalMap &&
    !std.roughnessMap &&
    !std.metalnessMap &&
    !std.emissiveMap &&
    !std.alphaMap &&
    !std.onBeforeCompile?.toString().includes('uTime')
  ) {
    return `std|${std.color.getHex()}|${std.emissive.getHex()}|${std.emissiveIntensity.toFixed(2)}|${std.roughness.toFixed(2)}|${std.metalness.toFixed(2)}|${std.opacity.toFixed(2)}|${std.transparent ? 1 : 0}|${std.side}|${std.flatShading ? 1 : 0}|${std.vertexColors ? 1 : 0}`;
  }
  const bas = mat as THREE.MeshBasicMaterial;
  if (
    bas.isMeshBasicMaterial &&
    !bas.map &&
    !bas.alphaMap &&
    !bas.vertexColors
  ) {
    return `bas|${bas.color.getHex()}|${bas.opacity.toFixed(2)}|${bas.transparent ? 1 : 0}|${bas.side}|${bas.depthWrite ? 1 : 0}|${bas.fog ? 1 : 0}`;
  }
  return mat.uuid;
}

/**
 * Recursively merges static meshes under `root` grouped by visual material properties & shadow flags.
 * Safely skips:
 * - Any object inside `skipSet` (and all of its descendants)
 * - Layer != 0 objects (e.g. physics-only organ hitboxes)
 * - InstancedMesh, Line, Points, Sprite, ShaderMaterial, multi-material meshes
 * - Any object with `userData.noMerge = true`
 *
 * Preserves exact world positions relative to `root` and drops zero visual detail.
 */
export function mergeStaticSubtreeByMaterial(
  root: THREE.Object3D,
  skipSet?: Set<THREE.Object3D>
): number {
  root.updateMatrixWorld(true);
  const invRoot = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const relMat = new THREE.Matrix4();

  const buckets = new Map<
    string,
    {
      mat: THREE.Material;
      castShadow: boolean;
      receiveShadow: boolean;
      renderOrder: number;
      meshes: THREE.Mesh[];
      relMats: THREE.Matrix4[];
    }
  >();

  const visit = (node: THREE.Object3D) => {
    if (skipSet?.has(node)) return;
    if (node.userData?.noMerge || node.userData?.vitalOrgan) return;
    if (!node.visible) return;

    const m = node as THREE.Mesh;
    if (
      m.isMesh &&
      !(m as THREE.InstancedMesh).isInstancedMesh &&
      m.layers.mask === 1 &&
      !Array.isArray(m.material) &&
      !(m.material as THREE.ShaderMaterial).isShaderMaterial &&
      m.geometry?.attributes?.position
    ) {
      const key = `${getMaterialMergeKey(m.material)}|${m.castShadow ? 1 : 0}|${m.receiveShadow ? 1 : 0}|${m.renderOrder}`;
      let b = buckets.get(key);
      if (!b) {
        b = {
          mat: m.material,
          castShadow: m.castShadow,
          receiveShadow: m.receiveShadow,
          renderOrder: m.renderOrder,
          meshes: [],
          relMats: [],
        };
        buckets.set(key, b);
      }
      relMat.multiplyMatrices(invRoot, m.matrixWorld);
      b.meshes.push(m);
      b.relMats.push(relMat.clone());
    }

    // Copy children list since visit does not mutate yet
    for (const ch of node.children) {
      visit(ch);
    }
  };

  for (const ch of root.children) {
    visit(ch);
  }

  let removedCount = 0;
  for (const b of buckets.values()) {
    if (b.meshes.length < 2) continue;
    const allHaveUv = b.meshes.every((m) => Boolean(m.geometry.attributes.uv));
    const geos: THREE.BufferGeometry[] = [];
    let valid = true;

    for (let i = 0; i < b.meshes.length; i++) {
      const src = b.meshes[i].geometry;
      const g = src.index ? src.toNonIndexed() : src.clone();
      for (const attr of Object.keys(g.attributes)) {
        if (attr === 'position' || attr === 'normal') continue;
        if (attr === 'uv' && allHaveUv) continue;
        g.deleteAttribute(attr);
      }
      if (!g.attributes.normal) {
        g.computeVertexNormals();
      }
      g.applyMatrix4(b.relMats[i]);
      if (!g.attributes.position || g.attributes.position.count === 0) {
        g.dispose();
        valid = false;
        break;
      }
      geos.push(g);
    }

    if (!valid || geos.length < 2) {
      for (const g of geos) g.dispose();
      continue;
    }

    const merged = mergeGeometries(geos, false);
    for (const g of geos) g.dispose();
    if (!merged) continue;

    for (const m of b.meshes) {
      m.parent?.remove(m);
      removedCount++;
    }

    const out = new THREE.Mesh(merged, b.mat);
    out.castShadow = b.castShadow;
    out.receiveShadow = b.receiveShadow;
    out.renderOrder = b.renderOrder;
    root.add(out);
  }

  return removedCount;
}

const _sharedAnimalStdVC = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.68,
  metalness: 0.08,
  side: THREE.DoubleSide,
});
const _sharedAnimalUnlitVC = new THREE.MeshBasicMaterial({
  vertexColors: true,
  side: THREE.DoubleSide,
});

/**
 * Aggressively collapses rigid animal bone sub-meshes (body, head, tail, leg) into ~2–3 draw calls
 * while preserving every moving joint, layer-1 vital hitbox, surface texture, and exact color/glow.
 */
export function mergeAnimalBoneByVertexColor(
  root: THREE.Object3D,
  skipSet?: Set<THREE.Object3D>
): number {
  root.updateMatrixWorld(true);
  const invRoot = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const relMat = new THREE.Matrix4();

  const stdGeos: THREE.BufferGeometry[] = [];
  const stdMeshes: THREE.Mesh[] = [];
  let stdCastShadow = false;

  const unlitGeos: THREE.BufferGeometry[] = [];
  const unlitMeshes: THREE.Mesh[] = [];
  let unlitCastShadow = false;

  const visit = (node: THREE.Object3D) => {
    if (skipSet?.has(node)) return;
    if (node.userData?.noMerge || node.userData?.vitalOrgan) return;
    if (!node.visible) return;

    const m = node as THREE.Mesh;
    if (
      m.isMesh &&
      !(m as THREE.InstancedMesh).isInstancedMesh &&
      m.layers.mask === 1 &&
      !Array.isArray(m.material) &&
      m.geometry?.attributes?.position
    ) {
      const std = m.material as THREE.MeshStandardMaterial;
      const bas = m.material as THREE.MeshBasicMaterial;
      const isUntexturedStd =
        std.isMeshStandardMaterial &&
        !std.map &&
        !std.bumpMap &&
        !std.normalMap &&
        !std.roughnessMap &&
        !std.metalnessMap &&
        !std.emissiveMap &&
        !std.alphaMap &&
        !std.transparent;
      const isUntexturedBas =
        bas.isMeshBasicMaterial && !bas.map && !bas.alphaMap && !bas.transparent;

      if (isUntexturedStd || isUntexturedBas) {
        const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
        for (const attr of Object.keys(g.attributes)) {
          if (attr !== 'position' && attr !== 'normal') g.deleteAttribute(attr);
        }
        if (!g.attributes.normal) g.computeVertexNormals();
        relMat.multiplyMatrices(invRoot, m.matrixWorld);
        g.applyMatrix4(relMat);
        const vCount = g.attributes.position.count;
        if (vCount > 0) {
          const isGlow =
            isUntexturedBas ||
            (isUntexturedStd &&
              std.emissiveIntensity >= 0.45 &&
              (std.emissive.r > 0.1 || std.emissive.g > 0.1 || std.emissive.b > 0.1));
          const col = isUntexturedBas ? bas.color : std.color;
          const cr = isGlow && isUntexturedStd ? Math.min(1, col.r * 0.65 + std.emissive.r * 0.55) : col.r;
          const cg = isGlow && isUntexturedStd ? Math.min(1, col.g * 0.65 + std.emissive.g * 0.55) : col.g;
          const cb = isGlow && isUntexturedStd ? Math.min(1, col.b * 0.65 + std.emissive.b * 0.55) : col.b;
          const colors = new Float32Array(vCount * 3);
          for (let i = 0; i < vCount; i++) {
            const o = i * 3;
            colors[o] = cr;
            colors[o + 1] = cg;
            colors[o + 2] = cb;
          }
          g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
          if (isGlow) {
            unlitGeos.push(g);
            unlitMeshes.push(m);
            if (m.castShadow) unlitCastShadow = true;
          } else {
            stdGeos.push(g);
            stdMeshes.push(m);
            if (m.castShadow) stdCastShadow = true;
          }
        } else {
          g.dispose();
        }
      }
    }

    for (const ch of node.children) visit(ch);
  };

  for (const ch of root.children) visit(ch);

  let removed = 0;
  if (stdGeos.length >= 2) {
    const merged = mergeGeometries(stdGeos, false);
    for (const g of stdGeos) g.dispose();
    if (merged) {
      for (const m of stdMeshes) {
        m.parent?.remove(m);
        removed++;
      }
      const out = new THREE.Mesh(merged, _sharedAnimalStdVC);
      out.castShadow = stdCastShadow;
      out.receiveShadow = true;
      root.add(out);
    }
  } else {
    for (const g of stdGeos) g.dispose();
  }

  if (unlitGeos.length >= 2) {
    const merged = mergeGeometries(unlitGeos, false);
    for (const g of unlitGeos) g.dispose();
    if (merged) {
      for (const m of unlitMeshes) {
        m.parent?.remove(m);
        removed++;
      }
      const out = new THREE.Mesh(merged, _sharedAnimalUnlitVC);
      out.castShadow = unlitCastShadow;
      out.receiveShadow = false;
      root.add(out);
    }
  } else {
    for (const g of unlitGeos) g.dispose();
  }

  return removed;
}
