'use client';

import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { buildAnimalMesh } from '@/lib/game/animals';

export default function VeilWingPreviewPage() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = ref.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x06111e);

    const camera = new THREE.PerspectiveCamera(42, container.clientWidth / container.clientHeight, 0.05, 50);
    camera.position.set(1.65, 0.95, 1.95);
    camera.lookAt(0, 0.35, 0);

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.appendChild(renderer.domElement);

    // Three-point alien rim lighting
    scene.add(new THREE.AmbientLight(0x88b4d8, 0.9));
    const key = new THREE.DirectionalLight(0xc8f0ff, 2.2);
    key.position.set(3, 5, 4);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0xa78bfa, 1.6);
    rim.position.set(-4, 2, -3);
    scene.add(rim);

    // Subtle ground grid ring for scale
    const grid = new THREE.GridHelper(4, 12, 0x22d3ee, 0x16314a);
    scene.add(grid);

    const pack = buildAnimalMesh('preview-vw', 'veilwing', true);
    pack.root.position.set(0, 0.15, 0);
    pack.root.rotation.y = Math.PI * 0.25;
    scene.add(pack.root);

    // Slightly spread wings for crisp silhouette viewing
    const wl = pack.bodyGroup.userData.wingLeft as THREE.Group | undefined;
    const wr = pack.bodyGroup.userData.wingRight as THREE.Group | undefined;
    if (wl && wr) {
      wl.rotation.z = 0.22;
      wr.rotation.z = -0.22;
    }

    renderer.render(scene, camera);

    let raf = 0;
    let t = 0;
    const animate = () => {
      raf = requestAnimationFrame(animate);
      t += 0.015;
      pack.root.rotation.y = Math.PI * 0.25 + Math.sin(t * 0.6) * 0.25;
      if (wl && wr) {
        const flap = Math.sin(t * 2.2) * 0.24;
        wl.rotation.z = flap;
        wr.rotation.z = -flap;
      }
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(raf);
      renderer.dispose();
      container.innerHTML = '';
    };
  }, []);

  return (
    <div className="flex h-screen w-screen flex-col items-center justify-center bg-[#06111e] text-white">
      <div className="mb-2 text-sm font-bold tracking-widest text-cyan-300 uppercase">
        Veil-Wing Canopy Glider — 3D Model Preview
      </div>
      <div ref={ref} className="h-[80vh] w-[90vw] rounded-xl border border-cyan-400/40" />
    </div>
  );
}
