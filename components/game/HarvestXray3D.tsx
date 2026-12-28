'use client';

import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { buildAnimalMesh } from '@/lib/game/animals';
import { SpeciesId, VitalOrgan, WoundRecord } from '@/lib/game/types';

interface HarvestXray3DProps {
  speciesId: SpeciesId;
  isMale?: boolean;
  hitOrgan?: VitalOrgan;
  wounds?: WoundRecord[];
  activeWoundIndex?: number;
  killedByPredator?: boolean;
  hideShot?: boolean;
}

const EMPTY_WOUNDS: WoundRecord[] = [];

/**
 * Interactive 1:1 3D holographic X-ray viewer using the exact live game animal model
 * (`buildAnimalMesh`) and exact real `vitalMeshes` hitboxes.
 * Renders EVERY recorded wound with its TRUE 3D entry point and incoming bullet angle!
 */
export function HarvestXray3D({
  speciesId,
  isMale = true,
  hitOrgan,
  wounds = EMPTY_WOUNDS,
  activeWoundIndex = 0,
  killedByPredator = false,
  hideShot = false,
}: HarvestXray3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const orbitRef = useRef<{
    yaw: number;
    pitch: number;
    distance: number | null;
    userMoved: boolean;
  }>({ yaw: 0.96, pitch: 0.22, distance: null, userMoved: false });
  const woundsRef = useRef<WoundRecord[]>(wounds);
  woundsRef.current = wounds;

  const woundsKey =
    wounds.length === 0
      ? ''
      : `${wounds.length}:${wounds
          .map(
            (w) =>
              `${w.organ}:${w.localEntry.x.toFixed(2)},${w.localEntry.y.toFixed(2)},${w.localEntry.z.toFixed(2)}:${w.overPenetrated ? 1 : 0}`
          )
          .join('|')}`;

  useEffect(() => {
    orbitRef.current = { yaw: 0.96, pitch: 0.22, distance: null, userMoved: false };
  }, [speciesId, isMale]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const w = Math.max(260, container.clientWidth);
    const h = Math.max(260, container.clientHeight);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, w / h, 0.05, 60);

    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    renderer.setSize(w, h);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x000000, 0);
    container.appendChild(renderer.domElement);

    scene.add(new THREE.AmbientLight(0x7dd3fc, 1.1));
    const rim = new THREE.DirectionalLight(0xbae6fd, 1.0);
    rim.position.set(4, 6, 5);
    scene.add(rim);

    // Exact 1:1 live game animal mesh & real anatomical hitboxes!
    const built = buildAnimalMesh('xray-preview', speciesId, isMale);
    const animal = built.root;
    scene.add(animal);

    const vitalMeshSet = new Set<THREE.Mesh>(built.vitalMeshes.map((v) => v.mesh));

    // Shared holographic X-ray materials
    const shellXrayMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const wireOverlayMat = new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.24,
      wireframe: true,
      depthWrite: false,
    });
    const boneMat = new THREE.MeshBasicMaterial({
      color: 0xbae6fd,
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
    });
    const organIdleMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
    });
    const brainIdleMat = new THREE.MeshBasicMaterial({
      color: 0xd946ef,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    });
    const heartIdleMat = new THREE.MeshBasicMaterial({
      color: 0xf43f5e,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    const gutIdleMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    });
    const hitOrganMat = new THREE.MeshBasicMaterial({
      color: 0xff2e63,
      transparent: true,
      opacity: 0.96,
    });
    const secondaryHitMat = new THREE.MeshBasicMaterial({
      color: 0xfb7185,
      transparent: true,
      opacity: 0.65,
    });

    // 1. Collect outer meshes FIRST (never mutate scene graph during traverse()!)
    const outerMeshes: THREE.Mesh[] = [];
    const outerLines: THREE.Line[] = [];
    animal.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        if (!vitalMeshSet.has(mesh)) outerMeshes.push(mesh);
      } else if ((obj as THREE.Line).isLine) {
        outerLines.push(obj as THREE.Line);
      }
    });

    for (const mesh of outerMeshes) {
      mesh.material = shellXrayMat;
      mesh.visible = true;
      mesh.renderOrder = 1;
      const wire = new THREE.Mesh(mesh.geometry, wireOverlayMat);
      wire.renderOrder = 2;
      mesh.add(wire);
    }
    const lineMat = new THREE.LineBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.45,
    });
    for (const line of outerLines) {
      line.material = lineMat;
    }

    // Collect every organ struck across ALL wounds, plus active selected wound organs
    const woundList = woundsRef.current;
    const allStruckOrgans = new Set<VitalOrgan>();
    const activeWoundOrgans = new Set<VitalOrgan>();
    if (!hideShot && !killedByPredator) {
      if (woundList.length > 0) {
        woundList.forEach((wd, idx) => {
          const list = wd.organsHit?.length ? wd.organsHit : [wd.organ];
          for (const org of list) {
            allStruckOrgans.add(org);
            if (org === 'double_lung') allStruckOrgans.add('single_lung');
            if (idx === activeWoundIndex) {
              activeWoundOrgans.add(org);
              if (org === 'double_lung') activeWoundOrgans.add('single_lung');
            }
          }
        });
      } else if (hitOrgan !== undefined) {
        allStruckOrgans.add(hitOrgan);
        activeWoundOrgans.add(hitOrgan);
        if (hitOrgan === 'double_lung') {
          allStruckOrgans.add('single_lung');
          activeWoundOrgans.add('single_lung');
        }
      }
    }

    // 2. Make real anatomical `vitalMeshes` visible inside the 1:1 animal!
    animal.updateMatrixWorld(true);
    let fallbackHitMesh: THREE.Mesh | null = null;
    for (const vm of built.vitalMeshes) {
      const m = vm.mesh;
      if (vm.organ === 'flesh') {
        m.visible = false;
        continue;
      }
      const isBone =
        vm.organ === 'skull' || vm.organ === 'spine' || vm.organ === 'limb_bone';
      const isGut = vm.organ === 'stomach' || vm.organ === 'intestines';
      const isActiveStruck = activeWoundOrgans.has(vm.organ);
      const isAnyStruck = allStruckOrgans.has(vm.organ);

      m.visible = true;
      m.renderOrder = isActiveStruck ? 5 : isAnyStruck || vm.organ === 'heart' || vm.organ === 'brain' ? 4 : 3;
      m.material = isActiveStruck
        ? hitOrganMat
        : isAnyStruck
          ? secondaryHitMat
          : vm.organ === 'brain'
            ? brainIdleMat
            : vm.organ === 'heart'
              ? heartIdleMat
              : isBone
                ? boneMat
                : isGut
                  ? gutIdleMat
                  : organIdleMat;

      if (isActiveStruck && !fallbackHitMesh) {
        fallbackHitMesh = m;
      }
    }

    // 3. Measure exact 1:1 bounding box so every species frames perfectly
    const box = new THREE.Box3().setFromObject(animal);
    const center = new THREE.Vector3();
    const size = new THREE.Vector3();
    box.getCenter(center);
    box.getSize(size);
    const maxDim = Math.max(size.x, size.y, size.z, 1.0);

    // 4. Draw EVERY real recorded shot trajectory at its EXACT localEntry & incoming localDir!
    if (!hideShot && !killedByPredator) {
      const drawBeam = (
        entryPoint: THREE.Vector3,
        incomingDir: THREE.Vector3,
        isSelected: boolean,
        overPenetrated: boolean
      ) => {
        const dir = incomingDir.clone().normalize();
        const behindLen = maxDim * (isSelected ? 0.78 : 0.62);
        const insideLen = overPenetrated ? maxDim * 0.58 : maxDim * 0.22;
        const start = entryPoint.clone().addScaledVector(dir, -behindLen);
        const end = entryPoint.clone().addScaledVector(dir, insideLen);
        const seg = end.clone().sub(start);
        const len = seg.length();

        const beam = new THREE.Mesh(
          new THREE.CylinderGeometry(
            maxDim * (isSelected ? 0.013 : 0.008),
            maxDim * (isSelected ? 0.006 : 0.004),
            len,
            8
          ),
          new THREE.MeshBasicMaterial({
            color: isSelected ? 0xffffff : 0x7dd3fc,
            transparent: true,
            opacity: isSelected ? 0.94 : 0.45,
          })
        );
        beam.position.copy(start).addScaledVector(seg, 0.5);
        beam.quaternion.setFromUnitVectors(
          new THREE.Vector3(0, 1, 0),
          seg.clone().normalize()
        );
        beam.renderOrder = isSelected ? 7 : 6;
        scene.add(beam);

        // Exact glowing entry-point dot on the animal surface
        const dot = new THREE.Mesh(
          new THREE.SphereGeometry(maxDim * (isSelected ? 0.032 : 0.022), 10, 8),
          new THREE.MeshBasicMaterial({
            color: isSelected ? 0xffd269 : 0x38bdf8,
          })
        );
        dot.position.copy(entryPoint);
        dot.renderOrder = 8;
        scene.add(dot);
      };

      if (woundList.length > 0) {
        woundList.forEach((wd, idx) => {
          drawBeam(
            new THREE.Vector3(wd.localEntry.x, wd.localEntry.y, wd.localEntry.z),
            new THREE.Vector3(wd.localDir.x, wd.localDir.y, wd.localDir.z),
            idx === activeWoundIndex,
            wd.overPenetrated
          );
        });
      } else if (fallbackHitMesh) {
        const hitWorld = new THREE.Vector3();
        new THREE.Box3().setFromObject(fallbackHitMesh).getCenter(hitWorld);
        drawBeam(hitWorld, new THREE.Vector3(-0.55, -0.45, -0.22), true, false);
      }
    }

    // Orbit controls state (preserved across hit selection & parent re-renders)
    const minDist = maxDim * 0.72;
    const maxDist = maxDim * 2.8;
    const orbit = orbitRef.current;
    if (orbit.distance === null) orbit.distance = maxDim * 1.48;
    let dragging = false;
    let lastX = 0;
    let lastY = 0;

    const onDown = (e: PointerEvent) => {
      dragging = true;
      orbit.userMoved = true;
      lastX = e.clientX;
      lastY = e.clientY;
      dom.style.cursor = 'grabbing';
      try {
        renderer.domElement.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if pointer capture is unavailable
      }
    };
    const onMove = (e: PointerEvent) => {
      if (!dragging) return;
      orbit.yaw -= (e.clientX - lastX) * 0.011;
      orbit.pitch = Math.max(-0.6, Math.min(1.1, orbit.pitch + (e.clientY - lastY) * 0.008));
      lastX = e.clientX;
      lastY = e.clientY;
    };
    const onUp = () => {
      dragging = false;
      dom.style.cursor = 'grab';
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      orbit.distance = Math.max(
        minDist,
        Math.min(maxDist, (orbit.distance ?? maxDim * 1.48) + e.deltaY * 0.004 * maxDim * 0.4)
      );
    };

    const dom = renderer.domElement;
    dom.style.cursor = 'grab';
    dom.style.touchAction = 'none';
    dom.addEventListener('pointerdown', onDown);
    dom.addEventListener('pointermove', onMove);
    dom.addEventListener('pointerup', onUp);
    dom.addEventListener('pointercancel', onUp);
    dom.addEventListener('wheel', onWheel, { passive: false });

    let raf = 0;
    const renderLoop = () => {
      if (!orbit.userMoved) orbit.yaw += 0.0045;
      const dist = orbit.distance ?? maxDim * 1.48;
      const cx = center.x + Math.sin(orbit.yaw) * Math.cos(orbit.pitch) * dist;
      const cy = center.y + Math.sin(orbit.pitch) * dist;
      const cz = center.z + Math.cos(orbit.yaw) * Math.cos(orbit.pitch) * dist;
      camera.position.set(cx, cy, cz);
      camera.lookAt(center);
      renderer.render(scene, camera);
      raf = requestAnimationFrame(renderLoop);
    };
    raf = requestAnimationFrame(renderLoop);

    return () => {
      cancelAnimationFrame(raf);
      dom.removeEventListener('pointerdown', onDown);
      dom.removeEventListener('pointermove', onMove);
      dom.removeEventListener('pointerup', onUp);
      dom.removeEventListener('pointercancel', onUp);
      dom.removeEventListener('wheel', onWheel);
      renderer.dispose();
      if (dom.parentNode === container) container.removeChild(dom);
    };
  }, [speciesId, isMale, hitOrgan, woundsKey, activeWoundIndex, killedByPredator, hideShot]);

  return (
    <div
      ref={mountRef}
      className={hideShot ? 'h-[260px] w-full sm:h-[300px]' : 'h-[340px] w-full sm:h-[400px]'}
    />
  );
}
