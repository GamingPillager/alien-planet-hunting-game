'use client';

import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { applyFloraWindAndCameraFade, FloraShaderUniforms } from '@/lib/game/shaders';

export default function MushroomPreviewPage() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = ref.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x050e1a);

    const camera = new THREE.PerspectiveCamera(45, container.clientWidth / container.clientHeight, 0.1, 100);
    camera.position.set(10.5, 6.2, 13.5);
    camera.lookAt(0, 6.2, 0);

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.appendChild(renderer.domElement);

    scene.add(new THREE.AmbientLight(0x6ea8d4, 0.7));
    const key = new THREE.DirectionalLight(0xc2efff, 1.8);
    key.position.set(12, 18, 10);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0xa78bfa, 1.2);
    rim.position.set(-10, 8, -8);
    scene.add(rim);

    const floraUniforms: FloraShaderUniforms = {
      uTime: { value: 0 },
      uWindDir: { value: new THREE.Vector2(1, 0.35).normalize() },
      uWindStrength: { value: 1.15 },
      uCameraPos: { value: camera.position.clone() },
    };

    const g = new THREE.Group();

    const barkMat = new THREE.MeshStandardMaterial({
      color: 0x263552,
      emissive: 0x16223a,
      emissiveIntensity: 0.25,
      roughness: 0.88,
      flatShading: true,
    });
    applyFloraWindAndCameraFade(barkMat, floraUniforms, {
      swayAmount: 0.12,
      fadeNearCamera: false,
    });

    const capMat = new THREE.MeshStandardMaterial({
      color: 0x2e6dd4,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.55,
      roughness: 0.52,
      side: THREE.DoubleSide,
      flatShading: true,
    });
    applyFloraWindAndCameraFade(capMat, floraUniforms, {
      swayAmount: 0.12,
      fadeNearCamera: false,
    });

    const veinMat = new THREE.MeshBasicMaterial({ color: 0x67e8f9 });

    // Curved trunk stalk
    const trunkCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0.25, 3.2, 0.12),
      new THREE.Vector3(-0.18, 6.4, -0.1),
      new THREE.Vector3(0, 8.6, 0),
    ]);
    g.add(new THREE.Mesh(new THREE.TubeGeometry(trunkCurve, 18, 0.72, 10, false), barkMat));

    // Glowing swirling stalk veins
    for (let v = 0; v < 2; v++) {
      const pts: THREE.Vector3[] = [];
      for (let s = 0; s <= 10; s++) {
        const u = s / 10;
        const p = trunkCurve.getPoint(u);
        const a = u * 4.2 + v * Math.PI;
        pts.push(new THREE.Vector3(p.x + Math.cos(a) * 0.78, p.y, p.z + Math.sin(a) * 0.78));
      }
      g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.045, 5, false), veinMat));
    }

    // Horizontal Veil-Wing perch branches
    for (let pb = 0; pb < 2; pb++) {
      const pa = pb * Math.PI + 0.4;
      const py = 5.4 + pb * 1.35;
      const pBase = trunkCurve.getPoint(Math.min(0.95, py / 8.6));
      const pMid = new THREE.Vector3(pBase.x + Math.cos(pa) * 1.15, py - 0.08, pBase.z + Math.sin(pa) * 1.15);
      const pTip = new THREE.Vector3(pBase.x + Math.cos(pa) * 2.15, py + 0.18, pBase.z + Math.sin(pa) * 2.15);
      g.add(
        new THREE.Mesh(
          new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(pBase.x, py, pBase.z), pMid, pTip]), 8, 0.13, 6, false),
          barkMat
        )
      );
    }

    // Canopy mushroom caps with live flowing wind shader
    const crown = trunkCurve.getPoint(1);
    const capGeo = new THREE.SphereGeometry(3.8, 22, 12, 0, Math.PI * 2, 0, Math.PI * 0.56);
    const mainCap = new THREE.Mesh(capGeo, capMat);
    mainCap.position.set(crown.x, crown.y + 0.6, crown.z);
    mainCap.scale.set(1.0, 0.52, 1.0);
    g.add(mainCap);

    for (let b = 0; b < 4; b++) {
      const ba = (b / 4) * Math.PI * 2 + 0.3;
      const reach = 3.2;
      const sc = new THREE.Mesh(
        new THREE.SphereGeometry(1.75, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
        capMat
      );
      sc.position.set(crown.x + Math.cos(ba) * reach, crown.y - 0.3 + (b % 2) * 0.5, crown.z + Math.sin(ba) * reach);
      sc.scale.set(1.0, 0.5, 1.0);
      g.add(sc);
    }

    scene.add(g);
    scene.add(new THREE.GridHelper(16, 16, 0x22d3ee, 0x10283f));

    let raf = 0;
    const clock = new THREE.Clock();
    const animate = () => {
      raf = requestAnimationFrame(animate);
      const t = clock.getElapsedTime();
      floraUniforms.uTime.value = t;
      g.rotation.y = t * 0.18;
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
    <div className="flex h-screen w-screen flex-col items-center justify-center bg-[#050e1a] text-white">
      <div className="mb-2 text-sm font-bold tracking-widest text-cyan-300 uppercase">
        Mushroom Tree Flow &amp; Perch Branches — Live Preview
      </div>
      <div ref={ref} className="h-[80vh] w-[92vw] rounded-xl border border-cyan-400/40" />
    </div>
  );
}
