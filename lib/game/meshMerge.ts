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
