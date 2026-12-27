import * as THREE from 'three';
import { TrackType, ZoneType } from './types';

function makeCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function configureRetroTexture(tex: THREE.CanvasTexture, repeat = 1): THREE.CanvasTexture {
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  // Crisp PS2/PS3 aesthetic filtering
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function hash01(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

/**
 * Shared seamless 512x512 cracked basalt earth + pebble + spiky cyan/violet alien grass renderer.
 * When `emissiveOnly` is true, renders only the glowing cyan & violet spore-moss clouds/specks.
 */
function paintAlienGroundCanvas(
  ctx: CanvasRenderingContext2D,
  size: number,
  emissiveOnly: boolean
): void {
  const drawTiled = (x: number, y: number, fn: (ox: number, oy: number) => void) => {
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        fn(x + dx * size, y + dy * size);
      }
    }
  };

  if (emissiveOnly) {
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, size, size);
  } else {
    // 1. Dark cracked volcanic basalt earth base
    ctx.fillStyle = '#262830';
    ctx.fillRect(0, 0, size, size);

    for (let i = 0; i < 240; i++) {
      const x = hash01(i * 3.1 + 1) * size;
      const y = hash01(i * 5.7 + 2) * size;
      const r = 10 + hash01(i * 7.3) * 28;
      ctx.fillStyle =
        i % 4 === 0
          ? 'rgba(54, 52, 60, 0.34)'
          : i % 3 === 0
            ? 'rgba(30, 32, 40, 0.4)'
            : 'rgba(20, 21, 26, 0.36)';
      drawTiled(x, y, (ox, oy) => {
        ctx.beginPath();
        ctx.arc(ox, oy, r, 0, Math.PI * 2);
        ctx.fill();
      });
    }

    // 2. Seamless dried-earth polygon fissures (jittered toroidal cell network)
    const cells = 11;
    const step = size / cells;
    const pts: { x: number; y: number }[][] = [];
    for (let gx = 0; gx < cells; gx++) {
      pts[gx] = [];
      for (let gy = 0; gy < cells; gy++) {
        const s = gx * 31 + gy * 17 + 9;
        pts[gx][gy] = {
          x: (gx + 0.18 + hash01(s) * 0.64) * step,
          y: (gy + 0.18 + hash01(s + 100) * 0.64) * step,
        };
      }
    }
    ctx.strokeStyle = 'rgba(11, 12, 16, 0.78)';
    ctx.lineCap = 'round';
    for (let gx = 0; gx < cells; gx++) {
      for (let gy = 0; gy < cells; gy++) {
        const p = pts[gx][gy];
        const neighbors: [number, number][] = [
          [(gx + 1) % cells, gy],
          [gx, (gy + 1) % cells],
          [(gx + 1) % cells, (gy + 1) % cells],
        ];
        for (const [nx, ny] of neighbors) {
          if (hash01(gx * 43 + gy * 19 + nx * 7 + ny) < 0.28) continue;
          const np = pts[nx][ny];
          let dx = np.x - p.x;
          let dy = np.y - p.y;
          if (dx < -size * 0.5) dx += size;
          if (dy < -size * 0.5) dy += size;
          ctx.lineWidth = 1.2 + hash01(gx * 13 + gy * 29) * 1.4;
          drawTiled(p.x, p.y, (ox, oy) => {
            ctx.beginPath();
            ctx.moveTo(ox, oy);
            ctx.lineTo(
              ox + dx * 0.5 + (hash01(gx + ny) - 0.5) * 7,
              oy + dy * 0.5 + (hash01(gy + nx) - 0.5) * 7
            );
            ctx.lineTo(ox + dx, oy + dy);
            ctx.stroke();
          });
        }
      }
    }

    // 3. Dry alien roots/twigs weaving across cracked dirt
    ctx.strokeStyle = 'rgba(72, 58, 52, 0.62)';
    for (let i = 0; i < 18; i++) {
      const rx = hash01(i * 11.7 + 4) * size;
      const ry = hash01(i * 17.3 + 8) * size;
      const ang = hash01(i * 23.1) * Math.PI * 2;
      const len = 26 + hash01(i * 19.9) * 38;
      ctx.lineWidth = 1.4 + hash01(i * 3.3) * 1.3;
      drawTiled(rx, ry, (ox, oy) => {
        ctx.beginPath();
        ctx.moveTo(ox, oy);
        ctx.quadraticCurveTo(
          ox + Math.cos(ang + 0.45) * len * 0.5,
          oy + Math.sin(ang + 0.45) * len * 0.5,
          ox + Math.cos(ang) * len,
          oy + Math.sin(ang) * len
        );
        ctx.stroke();
      });
    }

    // 4. Angular dark basalt stones & loose rocky pebbles
    for (let i = 0; i < 240; i++) {
      const px = hash01(i * 13.7 + 5) * size;
      const py = hash01(i * 21.3 + 9) * size;
      const big = i % 9 === 0;
      const rad = big ? 7 + hash01(i * 2.9) * 9 : 1.5 + hash01(i * 4.1) * 3.6;
      const ang = hash01(i * 8.3) * Math.PI * 2;
      drawTiled(px, py, (ox, oy) => {
        ctx.save();
        ctx.translate(ox, oy);
        ctx.rotate(ang);
        ctx.fillStyle = big
          ? i % 2 === 0
            ? '#3b3f4c'
            : '#2d313c'
          : i % 3 === 0
            ? '#474c5a'
            : '#23262f';
        ctx.beginPath();
        const sides = big ? 6 : 5;
        for (let s = 0; s < sides; s++) {
          const a = (s / sides) * Math.PI * 2;
          const rr = rad * (0.76 + hash01(i * 17 + s) * 0.36);
          if (s === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
          else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
        }
        ctx.closePath();
        ctx.fill();
        // Top bevel highlight
        if (big) {
          ctx.fillStyle = 'rgba(130, 142, 165, 0.22)';
          ctx.fillRect(-rad * 0.45, -rad * 0.45, rad * 0.7, rad * 0.45);
        }
        ctx.restore();
      });
    }
  }

  // 5. Bioluminescent cyan & electric-violet spore-moss clusters (shared on diffuse & emissive!)
  const sporePatchCount = 34;
  for (let i = 0; i < sporePatchCount; i++) {
    const cx = hash01(i * 41.3 + 12) * size;
    const cy = hash01(i * 53.7 + 19) * size;
    const isCyan = i % 2 === 0;
    const patchR = 14 + hash01(i * 19.7) * 16;

    drawTiled(cx, cy, (ox, oy) => {
      const grad = ctx.createRadialGradient(ox, oy, 1, ox, oy, patchR);
      if (isCyan) {
        grad.addColorStop(
          0,
          emissiveOnly ? 'rgba(62, 235, 255, 0.75)' : 'rgba(72, 235, 255, 0.58)'
        );
        grad.addColorStop(0.55, 'rgba(32, 145, 195, 0.26)');
        grad.addColorStop(1, 'rgba(16, 65, 95, 0)');
      } else {
        grad.addColorStop(
          0,
          emissiveOnly ? 'rgba(165, 95, 255, 0.68)' : 'rgba(168, 92, 255, 0.52)'
        );
        grad.addColorStop(0.55, 'rgba(98, 45, 175, 0.24)');
        grad.addColorStop(1, 'rgba(45, 20, 88, 0)');
      }
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(ox, oy, patchR, 0, Math.PI * 2);
      ctx.fill();

      // Powdery micro-spore dots inside each patch
      for (let d = 0; d < 22; d++) {
        const da = hash01(i * 100 + d * 3.1) * Math.PI * 2;
        const dr = Math.pow(hash01(i * 100 + d * 7.7), 0.7) * patchR * 0.88;
        ctx.fillStyle = isCyan
          ? 'rgba(145, 250, 255, 0.82)'
          : 'rgba(205, 142, 255, 0.78)';
        ctx.fillRect(ox + Math.cos(da) * dr, oy + Math.sin(da) * dr, 1.6, 1.6);
      }
    });

    // 6. Clustered spiky cyan-blue & purple alien grass rosettes over spore moss
    if (!emissiveOnly) {
      const bladeCount = 12 + (i % 7);
      drawTiled(cx, cy, (ox, oy) => {
        for (let b = 0; b < bladeCount; b++) {
          const ang = (b / bladeCount) * Math.PI * 2 + hash01(i * 13 + b) * 0.4;
          const blen = 9 + hash01(i * 29 + b) * 14;
          ctx.strokeStyle = isCyan
            ? b % 3 === 0
              ? '#70e8ff'
              : '#368ab8'
            : b % 3 === 0
              ? '#9a68f0'
              : '#5b3794';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(ox, oy);
          ctx.lineTo(ox + Math.cos(ang) * blen, oy + Math.sin(ang) * blen);
          ctx.stroke();
        }
      });
    }
  }

  // Scattered tiny crystal glints across cracked basalt
  for (let i = 0; i < 48; i++) {
    const gx = hash01(i * 79.1 + 3) * size;
    const gy = hash01(i * 37.3 + 7) * size;
    ctx.fillStyle =
      i % 2 === 0
        ? emissiveOnly
          ? '#6ef5ff'
          : '#8bf7ff'
        : emissiveOnly
          ? '#b87cff'
          : '#c28bff';
    drawTiled(gx, gy, (ox, oy) => {
      ctx.fillRect(ox, oy, 2.2, 2.2);
    });
  }
}

/**
 * Custom tiled cracked volcanic basalt, pebble & bioluminescent cyan/violet alien ground texture
 */
export function createAlienGroundTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512);
  paintAlienGroundCanvas(ctx, 512, false);
  return configureRetroTexture(new THREE.CanvasTexture(canvas), 64);
}

/**
 * Matching emissive map so only cyan/violet bioluminescent spore-moss patches glow softly
 */
export function createAlienGroundEmissiveTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512);
  paintAlienGroundCanvas(ctx, 512, true);
  return configureRetroTexture(new THREE.CanvasTexture(canvas), 64);
}

/**
 * Custom procedural ground textures for Animal Need Zones (Feed, Drink, Sleep)
 * so the player visually recognizes where animals eat, drink, and sleep.
 */
export function createZoneTexture(type: ZoneType): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256);
  ctx.clearRect(0, 0, 256, 256);

  const cx = 128;
  const cy = 128;

  if (type === 'feed') {
    // Grazed cyan/lime alien lichen ring with chewed spore stems & root scrapes
    const grad = ctx.createRadialGradient(cx, cy, 18, cx, cy, 124);
    grad.addColorStop(0, 'rgba(72, 235, 145, 0.42)');
    grad.addColorStop(0.65, 'rgba(35, 130, 95, 0.32)');
    grad.addColorStop(1, 'rgba(20, 60, 48, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);

    // Grazed patches and glowing spore nibbles
    for (let i = 0; i < 42; i++) {
      const ang = i * 2.39996;
      const rad = 14 + Math.sqrt(i / 42) * 95;
      const px = cx + Math.cos(ang) * rad;
      const py = cy + Math.sin(ang) * rad;
      ctx.fillStyle = i % 3 === 0 ? '#7affb8' : '#2e7d5f';
      ctx.beginPath();
      ctx.ellipse(px, py, 7, 3.5, ang, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (type === 'drink') {
    // Wet mineral silt ring & shimmering shoreline trampling marks
    const grad = ctx.createRadialGradient(cx, cy, 12, cx, cy, 124);
    grad.addColorStop(0, 'rgba(52, 210, 255, 0.48)');
    grad.addColorStop(0.55, 'rgba(28, 95, 130, 0.38)');
    grad.addColorStop(1, 'rgba(15, 38, 52, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);

    // Mineral ripple rings + muddy hoof impressions
    ctx.strokeStyle = 'rgba(120, 240, 255, 0.45)';
    ctx.lineWidth = 3;
    for (let r = 34; r <= 104; r += 24) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    for (let i = 0; i < 24; i++) {
      const ang = (i / 24) * Math.PI * 2;
      const rad = 45 + (i % 4) * 16;
      ctx.fillStyle = 'rgba(12, 28, 42, 0.65)';
      ctx.beginPath();
      ctx.arc(cx + Math.cos(ang) * rad, cy + Math.sin(ang) * rad, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // Sleep: flattened violet-indigo moss nest with warm bioluminescent pollen bedding
    const grad = ctx.createRadialGradient(cx, cy, 10, cx, cy, 122);
    grad.addColorStop(0, 'rgba(195, 110, 255, 0.48)');
    grad.addColorStop(0.55, 'rgba(98, 48, 145, 0.36)');
    grad.addColorStop(1, 'rgba(38, 18, 58, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);

    // Woven nest depression arcs
    ctx.strokeStyle = 'rgba(220, 165, 255, 0.45)';
    ctx.lineWidth = 4;
    for (let i = 0; i < 18; i++) {
      const a0 = i * 0.6;
      const r = 24 + (i % 5) * 16;
      ctx.beginPath();
      ctx.arc(cx, cy, r, a0, a0 + 1.1);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Custom track marker decal texture by clue type
 */
export function createTrackTexture(type: TrackType): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128);
  ctx.clearRect(0, 0, 128, 128);

  if (type === 'footprint') {
    ctx.fillStyle = '#ffffff';
    // Alien cloven / three-toed footprint silhouette
    ctx.beginPath();
    ctx.ellipse(48, 56, 13, 28, -0.18, 0, Math.PI * 2);
    ctx.ellipse(80, 56, 13, 28, 0.18, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(64, 96, 10, 0, Math.PI * 2);
    ctx.fill();
  } else if (type === 'blood') {
    ctx.fillStyle = '#ff2b4a';
    ctx.beginPath();
    ctx.arc(64, 64, 24, 0, Math.PI * 2);
    ctx.arc(42, 46, 10, 0, Math.PI * 2);
    ctx.arc(88, 76, 9, 0, Math.PI * 2);
    ctx.arc(54, 94, 7, 0, Math.PI * 2);
    ctx.fill();
  } else if (type === 'scat') {
    ctx.fillStyle = '#d9b57e';
    ctx.beginPath();
    ctx.arc(52, 62, 15, 0, Math.PI * 2);
    ctx.arc(74, 58, 14, 0, Math.PI * 2);
    ctx.arc(64, 78, 16, 0, Math.PI * 2);
    ctx.fill();
  } else if (type === 'feed') {
    ctx.strokeStyle = '#7affb8';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(64, 64, 34, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#7affb8';
    ctx.fillRect(58, 36, 12, 56);
    ctx.fillRect(36, 58, 56, 12);
  } else {
    // bed
    ctx.strokeStyle = '#d69cff';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.ellipse(64, 64, 42, 28, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates an alien space skybox equirectangular texture with:
 * - Deep cosmic nebula gradient
 * - Swirling Pandora-style aurora bands
 * - Ringed gas giant + twin alien moons
 * - Dense twinkling starfield & cosmic dust
 */
/**
 * Seamless 360 cosmic gradient + nebula haze backdrop (no baked 2D planets/stars
 * that distort under equirectangular projection; celestial bodies are rendered in 3D).
 */
export function createAlienSpaceSkyTexture(): THREE.CanvasTexture {
  const width = 1024;
  const height = 512;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const skyGrad = ctx.createLinearGradient(0, 0, 0, height);
  skyGrad.addColorStop(0.0, '#040814');
  skyGrad.addColorStop(0.28, '#0b162e');
  skyGrad.addColorStop(0.47, '#122642');
  skyGrad.addColorStop(0.56, '#153247');
  skyGrad.addColorStop(1.0, '#07111d');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, width, height);

  // Seamless wrapping horizontal nebula wisps near mid-sky (avoid polar pinching)
  const puffs: [number, number, number, number, string][] = [
    [0.18, 0.37, 170, 55, 'rgba(42, 215, 205, 0.16)'],
    [0.34, 0.33, 190, 62, 'rgba(165, 95, 235, 0.17)'],
    [0.54, 0.36, 210, 65, 'rgba(65, 190, 255, 0.15)'],
    [0.74, 0.38, 185, 58, 'rgba(225, 115, 185, 0.15)'],
    [0.88, 0.34, 160, 52, 'rgba(56, 225, 195, 0.15)'],
  ];
  for (const [ux, uy, rx, ry, col] of puffs) {
    for (const wrapOffset of [-1, 0, 1]) {
      const cx = (ux + wrapOffset) * width;
      const cy = uy * height;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(1, ry / rx);
      const g = ctx.createRadialGradient(0, 0, 6, 0, 0, rx);
      g.addColorStop(0, col);
      g.addColorStop(1, 'rgba(10, 20, 40, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Equirectangular Jupiter/Polyphemus cloud-band texture for the 3D Gas Giant sphere.
 */
export function createGasGiantTexture(): THREE.CanvasTexture {
  const width = 512;
  const height = 256;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const base = ctx.createLinearGradient(0, 0, 0, height);
  base.addColorStop(0.0, '#3f5a7a');
  base.addColorStop(0.18, '#8ab4d4');
  base.addColorStop(0.32, '#e3ccb0');
  base.addColorStop(0.46, '#b07a4e');
  base.addColorStop(0.56, '#ebd7bd');
  base.addColorStop(0.68, '#a66d46');
  base.addColorStop(0.82, '#7d9db8');
  base.addColorStop(1.0, '#374c66');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, width, height);

  // Turbulent horizontal cloud streaks
  for (let i = 0; i < 65; i++) {
    const y = (i / 65) * height;
    const h = 2 + (i % 6);
    ctx.fillStyle =
      i % 4 === 0
        ? 'rgba(255, 244, 224, 0.24)'
        : i % 3 === 0
          ? 'rgba(130, 82, 48, 0.26)'
          : 'rgba(110, 165, 210, 0.2)';
    ctx.fillRect(0, y, width, h);
  }

  // Great Storm Eye
  const sx = width * 0.56;
  const sy = height * 0.61;
  const sg = ctx.createRadialGradient(sx, sy, 3, sx, sy, 28);
  sg.addColorStop(0, 'rgba(218, 118, 58, 0.95)');
  sg.addColorStop(0.6, 'rgba(178, 96, 56, 0.78)');
  sg.addColorStop(1, 'rgba(235, 205, 175, 0)');
  ctx.fillStyle = sg;
  ctx.beginPath();
  ctx.ellipse(sx, sy, 32, 16, 0, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Concentric icy/dust planetary ring texture matching Three.js RingGeometry planar UVs.
 */
export function createPlanetaryRingTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512);
  const cx = 256;
  const cy = 256;
  // RingGeometry maps innerRadius..outerRadius onto UV radius ~0.27..0.5
  const grad = ctx.createRadialGradient(cx, cy, 128, cx, cy, 255);
  grad.addColorStop(0.0, 'rgba(180, 210, 235, 0.0)');
  grad.addColorStop(0.08, 'rgba(175, 208, 232, 0.35)');
  grad.addColorStop(0.24, 'rgba(225, 238, 250, 0.68)');
  grad.addColorStop(0.36, 'rgba(155, 185, 212, 0.25)');
  grad.addColorStop(0.46, 'rgba(215, 232, 248, 0.72)');
  grad.addColorStop(0.64, 'rgba(185, 212, 235, 0.58)');
  grad.addColorStop(0.72, 'rgba(100, 130, 165, 0.12)'); // Cassini-like division
  grad.addColorStop(0.84, 'rgba(205, 228, 246, 0.52)');
  grad.addColorStop(1.0, 'rgba(165, 195, 220, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Cratered alien moon surface texture.
 */
export function createMoonTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256);
  ctx.fillStyle = '#9aa8ba';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 45; i++) {
    const x = (Math.sin(i * 71.3) * 0.5 + 0.5) * 256;
    const y = (Math.cos(i * 39.7) * 0.5 + 0.5) * 256;
    const r = 4 + (i % 14);
    ctx.fillStyle = i % 2 === 0 ? 'rgba(62, 74, 94, 0.45)' : 'rgba(195, 210, 228, 0.32)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Thin, wispy vertical curtain aurora filament texture with organic folds.
 */
export function createAuroraTexture(): THREE.CanvasTexture {
  const width = 512;
  const height = 256;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, width, height);

  // Draw individual undulating curtain rays across U so the ribbon looks wispy, not a solid band
  const slices = 160;
  const sliceW = width / slices;
  for (let i = 0; i < slices; i++) {
    const u = i / slices;
    const endFade = Math.sin(u * Math.PI);
    const foldIntensity =
      0.35 +
      0.65 *
        Math.pow(
          0.5 + 0.5 * Math.sin(u * Math.PI * 11.0 + Math.cos(u * 19.0) * 1.4),
          1.6
        );
    const alpha = endFade * foldIntensity;
    if (alpha < 0.04) continue;

    const rayShift = Math.sin(u * Math.PI * 6.0) * 18;
    const g = ctx.createLinearGradient(0, 20 + rayShift, 0, height - 12);
    g.addColorStop(0.0, 'rgba(145, 70, 255, 0)');
    g.addColorStop(0.32, `rgba(168, 85, 255, ${(0.28 * alpha).toFixed(3)})`);
    g.addColorStop(0.68, `rgba(60, 240, 200, ${(0.55 * alpha).toFixed(3)})`);
    g.addColorStop(0.84, `rgba(90, 255, 195, ${(0.88 * alpha).toFixed(3)})`);
    g.addColorStop(0.95, `rgba(72, 235, 255, ${(0.25 * alpha).toFixed(3)})`);
    g.addColorStop(1.0, 'rgba(50, 220, 200, 0)');

    ctx.fillStyle = g;
    ctx.fillRect(i * sliceW, 0, sliceW + 1.5, height);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Bioluminescent alien mushroom cap texture variants:
 * Staying strictly in blue / dark-blue spectrums with distinct surface patterns:
 * - variant 0: Deep midnight-navy speckled dome with ice-blue rim
 * - variant 1: Royal sapphire radial-ribbed / filigree-veined canopy
 * - variant 2: Dark Prussian-blue ringed & bioluminescent blotched canopy
 */
export function createMushroomCapTexture(variant: 0 | 1 | 2 = 0): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256);

  // Top (v=1 -> y=0) is cap apex; Bottom (v=0 -> y=256) is cap rim
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  if (variant === 0) {
    grad.addColorStop(0.0, '#101d4f');
    grad.addColorStop(0.45, '#1e4296');
    grad.addColorStop(0.78, '#3684dc');
    grad.addColorStop(0.94, '#6de2ff');
    grad.addColorStop(1.0, '#baf4ff');
  } else if (variant === 1) {
    grad.addColorStop(0.0, '#142a6b');
    grad.addColorStop(0.48, '#2358b8');
    grad.addColorStop(0.8, '#469be8');
    grad.addColorStop(0.95, '#8ce8ff');
    grad.addColorStop(1.0, '#d2f8ff');
  } else {
    grad.addColorStop(0.0, '#0c1a3a');
    grad.addColorStop(0.45, '#153b6b');
    grad.addColorStop(0.78, '#2772ad');
    grad.addColorStop(0.94, '#54c8ef');
    grad.addColorStop(1.0, '#9aeaff');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  if (variant === 0) {
    // Organic dark navy mottling + glowing ice-blue stardust freckles
    for (let i = 0; i < 95; i++) {
      const x = (Math.sin(i * 61.3) * 0.5 + 0.5) * 256;
      const y = (Math.cos(i * 37.9) * 0.5 + 0.5) * 220;
      const r = 8 + (i % 18);
      ctx.fillStyle =
        i % 2 === 0 ? 'rgba(14, 28, 72, 0.34)' : 'rgba(92, 198, 255, 0.22)';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 210; i++) {
      const x = (Math.sin(i * 93.7 + 1.2) * 0.5 + 0.5) * 256;
      const y = 10 + (Math.cos(i * 47.1 + 0.8) * 0.5 + 0.5) * 230;
      const rad = i % 11 === 0 ? 3.8 : i % 4 === 0 ? 2.2 : 1.3;
      const glow = ctx.createRadialGradient(x, y, 0, x, y, rad * 2.2);
      const col =
        i % 2 === 0 ? 'rgba(140, 245, 255, 0.95)' : 'rgba(215, 245, 255, 0.92)';
      glow.addColorStop(0, col);
      glow.addColorStop(1, 'rgba(80, 175, 255, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(x, y, rad * 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (variant === 1) {
    // Radial ribbed striations + bright cerulean vein lines running apex -> rim
    const ribCount = 28;
    for (let i = 0; i < ribCount; i++) {
      const x = (i / ribCount) * 256;
      ctx.fillStyle =
        i % 2 === 0 ? 'rgba(10, 22, 58, 0.34)' : 'rgba(128, 220, 255, 0.24)';
      ctx.fillRect(x, 0, 4.2, 256);
    }
    for (let i = 0; i < 64; i++) {
      const x = (Math.sin(i * 31.7) * 0.5 + 0.5) * 256;
      const y = 120 + (Math.cos(i * 19.3) * 0.5 + 0.5) * 124;
      ctx.fillStyle = 'rgba(175, 242, 255, 0.72)';
      ctx.beginPath();
      ctx.arc(x, y, 1.5 + (i % 3) * 0.7, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // Concentric dark-blue growth bands + glowing sapphire ring-spots
    for (let band = 18; band < 238; band += 26) {
      ctx.fillStyle = 'rgba(8, 22, 54, 0.32)';
      ctx.fillRect(0, band, 256, 8);
    }
    for (let i = 0; i < 55; i++) {
      const x = (Math.sin(i * 43.9 + 2) * 0.5 + 0.5) * 256;
      const y = 18 + (Math.cos(i * 67.1) * 0.5 + 0.5) * 212;
      const r = 4.5 + (i % 7) * 1.4;
      ctx.strokeStyle = 'rgba(115, 228, 255, 0.62)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(30, 118, 200, 0.45)';
      ctx.fill();
    }
  }

  return configureRetroTexture(new THREE.CanvasTexture(canvas), 1);
}

/**
 * Radial bioluminescent underside gill texture for mushroom canopies (blue / deep cobalt palette).
 */
export function createMushroomGillTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256);

  const grad = ctx.createLinearGradient(0, 256, 0, 0);
  grad.addColorStop(0.0, '#c2f7ff'); // inner stalk throat (v=0)
  grad.addColorStop(0.45, '#68c8ff');
  grad.addColorStop(0.85, '#3b7ce8');
  grad.addColorStop(1.0, '#7de4ff'); // outer cap rim (v=1)
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Radial gill ribs along U
  const gillCount = 36;
  const step = 256 / gillCount;
  for (let i = 0; i < gillCount; i++) {
    const x = i * step;
    ctx.fillStyle = 'rgba(16, 30, 74, 0.5)';
    ctx.fillRect(x, 0, 2.2, 256);
    ctx.fillStyle = 'rgba(195, 245, 255, 0.45)';
    ctx.fillRect(x + 2.2, 0, 1.8, 256);
  }

  return configureRetroTexture(new THREE.CanvasTexture(canvas), 1);
}

/**
 * Fibrous translucent alien mushroom stalk texture variants staying in blue / dark-blue tones.
 */
export function createMushroomStalkTexture(variant: 0 | 1 | 2 = 0): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256);

  const grad = ctx.createLinearGradient(0, 256, 0, 0);
  if (variant === 0) {
    grad.addColorStop(0.0, '#202c58');
    grad.addColorStop(0.45, '#395594');
    grad.addColorStop(0.82, '#5a82c9');
    grad.addColorStop(1.0, '#96e4ff');
  } else if (variant === 1) {
    grad.addColorStop(0.0, '#18254a');
    grad.addColorStop(0.5, '#2d4c8a');
    grad.addColorStop(0.85, '#4b7ec4');
    grad.addColorStop(1.0, '#8ad8ff');
  } else {
    grad.addColorStop(0.0, '#13203d');
    grad.addColorStop(0.48, '#234470');
    grad.addColorStop(0.84, '#3e73ab');
    grad.addColorStop(1.0, '#78d2f5');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  if (variant === 0) {
    for (let i = 0; i < 42; i++) {
      const x = (i / 42) * 256;
      ctx.fillStyle =
        i % 3 === 0 ? 'rgba(120, 232, 255, 0.28)' : 'rgba(14, 24, 58, 0.34)';
      ctx.fillRect(x, 0, 2.5, 256);
    }
  } else if (variant === 1) {
    // Banded horizontal fibrous rings along stalk
    for (let y = 16; y < 244; y += 24) {
      ctx.fillStyle = 'rgba(16, 30, 72, 0.34)';
      ctx.fillRect(0, y, 256, 5);
      ctx.fillStyle = 'rgba(135, 224, 255, 0.22)';
      ctx.fillRect(0, y + 6, 256, 2);
    }
  } else {
    // Mottled bioluminescent pore speckles on dark slate-blue stalk
    for (let i = 0; i < 90; i++) {
      const x = (Math.sin(i * 41.3) * 0.5 + 0.5) * 256;
      const y = (Math.cos(i * 73.7) * 0.5 + 0.5) * 256;
      ctx.fillStyle =
        i % 3 === 0 ? 'rgba(105, 220, 255, 0.42)' : 'rgba(12, 22, 52, 0.42)';
      ctx.beginPath();
      ctx.arc(x, y, 2.5 + (i % 4), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  return configureRetroTexture(new THREE.CanvasTexture(canvas), 1);
}

/**
 * Craggy medium-grey basalt stone texture with vesicular pits, fractured slabs,
 * and subtle metallic gold/pyrite dust seams.
 */
export function createBasaltRockTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256);

  // Clean medium stone-grey base
  ctx.fillStyle = '#6c727a';
  ctx.fillRect(0, 0, 256, 256);

  // Angular stone tonal slabs & fractured strata
  for (let i = 0; i < 160; i++) {
    const x = (Math.sin(i * 47.3) * 0.5 + 0.5) * 256;
    const y = (Math.cos(i * 83.1) * 0.5 + 0.5) * 256;
    const w = 10 + (i % 26);
    const h = 6 + ((i * 3) % 18);
    ctx.fillStyle =
      i % 3 === 0
        ? 'rgba(142, 148, 158, 0.38)'
        : i % 2 === 0
          ? 'rgba(58, 62, 68, 0.42)'
          : 'rgba(116, 122, 132, 0.32)';
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate((i % 7) * 0.45);
    ctx.fillRect(-w * 0.5, -h * 0.5, w, h);
    ctx.restore();
  }

  // Volcanic basalt pits / vesicles
  for (let i = 0; i < 190; i++) {
    const x = (Math.sin(i * 113.7 + 1.4) * 0.5 + 0.5) * 256;
    const y = (Math.cos(i * 59.9 + 2.1) * 0.5 + 0.5) * 256;
    const r = 1.1 + (i % 4) * 0.75;
    ctx.fillStyle = 'rgba(32, 35, 40, 0.65)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle gold/brass pyrite mineral dust & hairline cyan-silver fracture veins
  for (let i = 0; i < 140; i++) {
    const x = (Math.sin(i * 29.7 + 0.5) * 0.5 + 0.5) * 256;
    const y = (Math.cos(i * 71.3 + 1.9) * 0.5 + 0.5) * 256;
    ctx.fillStyle =
      i % 4 === 0
        ? 'rgba(218, 184, 92, 0.58)'
        : 'rgba(130, 165, 195, 0.28)';
    ctx.fillRect(x, y, 1.8, 1.8);
  }

  return configureRetroTexture(new THREE.CanvasTexture(canvas), 2);
}

/**
 * Stepped iridescent bismuth hopper-crystal texture (teal -> gold -> bronze -> violet).
 */
export function createBismuthCrystalTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128);

  const grad = ctx.createLinearGradient(0, 0, 128, 128);
  grad.addColorStop(0.0, '#2ea8a0');
  grad.addColorStop(0.28, '#c8b458');
  grad.addColorStop(0.54, '#a66278');
  grad.addColorStop(0.78, '#4e96b4');
  grad.addColorStop(1.0, '#d8be66');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);

  // Concentric hopper-crystal square terraces
  for (let step = 8; step < 62; step += 9) {
    ctx.strokeStyle =
      step % 18 === 8
        ? 'rgba(18, 22, 28, 0.65)'
        : 'rgba(235, 248, 255, 0.45)';
    ctx.lineWidth = 2;
    ctx.strokeRect(step, step, 128 - step * 2, 128 - step * 2);
  }

  return configureRetroTexture(new THREE.CanvasTexture(canvas), 1);
}

/**
 * Bioluminescent mushroom / dandelion seed spore sprite (Pandora woodsprite style)
 * with soft glowing halo, luminous nucleus, umbrella pappus tendrils, and tail filament.
 */
export function createDandelionSporeTexture(): THREE.CanvasTexture {
  const size = 128;
  const [canvas, ctx] = makeCanvas(size);
  const cx = size * 0.5;
  const cy = size * 0.46;

  ctx.clearRect(0, 0, size, size);

  // Outer radial bioluminescent halo
  const halo = ctx.createRadialGradient(cx, cy, 2, cx, cy, 56);
  halo.addColorStop(0.0, 'rgba(255, 255, 255, 0.95)');
  halo.addColorStop(0.16, 'rgba(175, 248, 255, 0.62)');
  halo.addColorStop(0.45, 'rgba(90, 220, 255, 0.22)');
  halo.addColorStop(1.0, 'rgba(40, 140, 220, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(cx, cy, 56, 0, Math.PI * 2);
  ctx.fill();

  // Delicate upper dandelion umbrella / mushroom filament rays
  const rayCount = 11;
  ctx.lineCap = 'round';
  for (let i = 0; i < rayCount; i++) {
    const spread = -Math.PI * 0.88 + (i / (rayCount - 1)) * Math.PI * 0.76;
    const len = 30 + (i % 3) * 7;
    const endX = cx + Math.cos(spread) * len;
    const endY = cy + Math.sin(spread) * len;

    const rayGrad = ctx.createLinearGradient(cx, cy, endX, endY);
    rayGrad.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
    rayGrad.addColorStop(0.65, 'rgba(180, 250, 255, 0.65)');
    rayGrad.addColorStop(1, 'rgba(130, 235, 255, 0.05)');
    ctx.strokeStyle = rayGrad;
    ctx.lineWidth = i % 2 === 0 ? 1.8 : 1.3;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.quadraticCurveTo(
      cx + Math.cos(spread) * len * 0.45,
      cy + Math.sin(spread) * len * 0.62 - 3,
      endX,
      endY
    );
    ctx.stroke();

    // Soft spore tip dot
    ctx.fillStyle = 'rgba(220, 255, 255, 0.7)';
    ctx.beginPath();
    ctx.arc(endX, endY, 1.4, 0, Math.PI * 2);
    ctx.fill();
  }

  // Lower delicate trailing seed stem filament
  const stemGrad = ctx.createLinearGradient(cx, cy, cx + 2, cy + 42);
  stemGrad.addColorStop(0, 'rgba(255, 255, 255, 0.9)');
  stemGrad.addColorStop(0.6, 'rgba(155, 240, 255, 0.45)');
  stemGrad.addColorStop(1, 'rgba(100, 210, 255, 0)');
  ctx.strokeStyle = stemGrad;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.quadraticCurveTo(cx - 4, cy + 20, cx + 2, cy + 42);
  ctx.stroke();

  // Bright central seed bulb / glowing mushroom cap nucleus
  const core = ctx.createRadialGradient(cx, cy, 0, cx, cy, 9);
  core.addColorStop(0, 'rgba(255, 255, 255, 1)');
  core.addColorStop(0.55, 'rgba(215, 255, 255, 0.92)');
  core.addColorStop(1, 'rgba(120, 235, 255, 0)');
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(cx, cy, 9, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Dense overlapping dark mossy-grey/green & deep plum hedge-shrub foliage texture
 * with crisp individual leaf silhouettes, midribs, and woody shadow crevices.
 */
export function createHedgeFoliageTexture(): THREE.CanvasTexture {
  const size = 256;
  const [canvas, ctx] = makeCanvas(size);

  // Deep interior hedge shadow pockets
  ctx.fillStyle = '#1b2220';
  ctx.fillRect(0, 0, size, size);

  // Subtle woody twig crisscross underneath leaves
  ctx.strokeStyle = 'rgba(72, 58, 52, 0.55)';
  ctx.lineWidth = 2.4;
  for (let t = 0; t < 28; t++) {
    const x1 = hash01(t * 17.3 + 1) * size;
    const y1 = hash01(t * 29.7 + 2) * size;
    const ang = hash01(t * 41.1) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x1 + Math.cos(ang) * 44, y1 + Math.sin(ang) * 44);
    ctx.stroke();
  }

  // 260 overlapping pointed hedge shrub leaves across tile edges
  const leafPalette = ['#374741', '#45574e', '#2d3b37', '#53655b', '#47435c', '#5e7066'];
  for (let i = 0; i < 260; i++) {
    const lx = hash01(i * 19.7 + 3) * size;
    const ly = hash01(i * 31.3 + 7) * size;
    const ang = hash01(i * 47.9) * Math.PI * 2;
    const len = 13 + hash01(i * 11.3) * 14;
    const wid = len * 0.42;
    const fill = leafPalette[i % leafPalette.length];

    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const ox = lx + dx * size;
        const oy = ly + dy * size;
        if (ox < -25 || ox > size + 25 || oy < -25 || oy > size + 25) continue;

        ctx.save();
        ctx.translate(ox, oy);
        ctx.rotate(ang);

        // Dark leaf outline shadow for crisp separation
        ctx.fillStyle = 'rgba(14, 19, 18, 0.72)';
        ctx.beginPath();
        ctx.ellipse(0, 0, len * 0.54, wid * 0.56, 0, 0, Math.PI * 2);
        ctx.fill();

        // Pointed almond leaf body
        ctx.fillStyle = fill;
        ctx.beginPath();
        ctx.moveTo(-len * 0.5, 0);
        ctx.quadraticCurveTo(0, -wid * 0.72, len * 0.5, 0);
        ctx.quadraticCurveTo(0, wid * 0.72, -len * 0.5, 0);
        ctx.closePath();
        ctx.fill();

        // Fine pale leaf midrib highlight
        ctx.strokeStyle =
          i % 4 === 0 ? 'rgba(155, 185, 172, 0.48)' : 'rgba(128, 152, 140, 0.32)';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(-len * 0.42, 0);
        ctx.lineTo(len * 0.44, 0);
        ctx.stroke();

        ctx.restore();
      }
    }
  }

  return configureRetroTexture(new THREE.CanvasTexture(canvas), 2);
}

/**
 * Digital front LED panel for the camp outpost cryogenic field cooler (-18°C readout + keypad).
 */
export function createCoolerDisplayTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128);

  // Dark brushed panel bezel filling full texture bounds
  ctx.fillStyle = '#151920';
  ctx.fillRect(0, 0, 128, 128);

  // Left glowing cyan OLED screen
  ctx.fillStyle = '#0c2b3b';
  ctx.fillRect(8, 26, 76, 76);
  ctx.strokeStyle = '#38d8ff';
  ctx.lineWidth = 3;
  ctx.strokeRect(8, 26, 76, 76);

  // "-18°C" crisp readout
  ctx.fillStyle = '#9cf5ff';
  ctx.font = 'bold 23px monospace';
  ctx.textBaseline = 'middle';
  ctx.fillText('-18°C', 13, 66);

  // Right tactile keypad buttons
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 2; col++) {
      ctx.fillStyle = row === 0 && col === 0 ? '#3fdcff' : '#3a4454';
      ctx.fillRect(92 + col * 14, 28 + row * 26, 10, 16);
    }
  }

  return configureRetroTexture(new THREE.CanvasTexture(canvas), 1);
}

/**
 * Biometric security & cyan keypad lock screen texture for camp military supply crates.
 */
export function createMilitaryCratePanelTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128);

  // Dark recessed metal bezel
  ctx.fillStyle = '#181c24';
  ctx.fillRect(0, 0, 128, 128);

  // Left diagnostic telemetry & lock icon screen
  ctx.fillStyle = '#0d2635';
  ctx.fillRect(8, 14, 42, 100);
  ctx.strokeStyle = '#38d8ff';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(8, 14, 42, 100);
  ctx.strokeStyle = '#6fe8ff';
  ctx.beginPath();
  ctx.arc(29, 48, 11, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#4ad8ff';
  ctx.fillRect(15, 76, 28, 8);
  ctx.fillRect(15, 92, 18, 6);

  // Center 3x4 backlit cyan keypad grid
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 3; col++) {
      ctx.fillStyle = (row + col) % 3 === 0 ? '#76f2ff' : '#3b9cc4';
      ctx.fillRect(56 + col * 13, 18 + row * 24, 9, 17);
    }
  }

  // Right amber-accented biometric thumbprint pad
  ctx.fillStyle = '#241c14';
  ctx.fillRect(98, 22, 22, 84);
  ctx.strokeStyle = '#d49234';
  ctx.lineWidth = 2;
  ctx.strokeRect(98, 22, 22, 84);
  ctx.strokeStyle = '#ffae42';
  for (let r = 4; r <= 12; r += 4) {
    ctx.beginPath();
    ctx.arc(109, 64, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  return configureRetroTexture(new THREE.CanvasTexture(canvas), 1);
}

/**
 * Weathered yellow-ochre military diagonal hazard warning stripe decal texture.
 */
export function createHazardStripeTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(64);
  ctx.fillStyle = '#242830';
  ctx.fillRect(0, 0, 64, 64);

  ctx.fillStyle = 'rgba(198, 146, 42, 0.85)';
  for (let x = -64; x < 128; x += 18) {
    ctx.beginPath();
    ctx.moveTo(x, 64);
    ctx.lineTo(x + 9, 64);
    ctx.lineTo(x + 41, 0);
    ctx.lineTo(x + 32, 0);
    ctx.closePath();
    ctx.fill();
  }

  // Slight weathered grunge specks
  for (let i = 0; i < 40; i++) {
    ctx.fillStyle = 'rgba(20, 22, 26, 0.45)';
    ctx.fillRect(hash01(i * 13.7) * 64, hash01(i * 29.1) * 64, 3, 3);
  }

  return configureRetroTexture(new THREE.CanvasTexture(canvas), 1);
}

/**
 * Hexagonal honeycomb holographic energy barrier texture with central force-field ripple
 * and horizontal plasma arc discharges between perimeter emitter pylons.
 */
export function createHexFenceBarrierTexture(): THREE.CanvasTexture {
  const w = 256;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Translucent cyan base glow gradient (brighter near edges/top/bottom rails)
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0.0, 'rgba(95, 240, 255, 0.55)');
  bg.addColorStop(0.14, 'rgba(38, 155, 200, 0.24)');
  bg.addColorStop(0.5, 'rgba(28, 128, 175, 0.16)');
  bg.addColorStop(0.86, 'rgba(38, 155, 200, 0.24)');
  bg.addColorStop(1.0, 'rgba(95, 240, 255, 0.55)');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Concentric central force-field ripple ring
  const pulse = ctx.createRadialGradient(w * 0.5, h * 0.5, 8, w * 0.5, h * 0.5, 58);
  pulse.addColorStop(0, 'rgba(95, 235, 255, 0)');
  pulse.addColorStop(0.65, 'rgba(130, 245, 255, 0.28)');
  pulse.addColorStop(0.84, 'rgba(180, 250, 255, 0.36)');
  pulse.addColorStop(1, 'rgba(80, 220, 255, 0)');
  ctx.fillStyle = pulse;
  ctx.fillRect(0, 0, w, h);

  // Honeycomb hexagonal wireframe grid across barrier
  const r = 10;
  const hexH = Math.sqrt(3) * r;
  const colStep = r * 1.5;
  ctx.strokeStyle = 'rgba(148, 244, 255, 0.58)';
  ctx.lineWidth = 1.25;
  for (let col = -1; col <= Math.ceil(w / colStep) + 1; col++) {
    const cx = col * colStep;
    for (let row = -1; row <= Math.ceil(h / hexH) + 1; row++) {
      const cy = row * hexH + (col % 2 === 0 ? 0 : hexH * 0.5);
      ctx.beginPath();
      for (let s = 0; s < 6; s++) {
        const a = (s / 6) * Math.PI * 2;
        const vx = cx + Math.cos(a) * r;
        const vy = cy + Math.sin(a) * r;
        if (s === 0) ctx.moveTo(vx, vy);
        else ctx.lineTo(vx, vy);
      }
      ctx.closePath();
      ctx.stroke();
    }
  }

  // Plasma lightning discharge arcs from left & right emitter pylons
  ctx.lineCap = 'round';
  for (const startX of [0, w]) {
    const dir = startX === 0 ? 1 : -1;
    for (const yRow of [26, 64, 102]) {
      ctx.strokeStyle = 'rgba(195, 252, 255, 0.86)';
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.moveTo(startX, yRow);
      let x = startX;
      let y = yRow;
      for (let seg = 1; seg <= 6; seg++) {
        x = startX + dir * seg * 12;
        y = yRow + (hash01(startX + yRow * 3 + seg * 17) - 0.5) * 14;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  }

  // Crisp glowing top & bottom rail edge seams
  ctx.fillStyle = 'rgba(190, 252, 255, 0.9)';
  ctx.fillRect(0, 0, w, 3);
  ctx.fillRect(0, h - 3, w, 3);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Heavy woven khaki/taupe expedition tent canvas fabric with stitched panel seams,
 * fine ripstop thread weave, and subtle weather mottling.
 */
export function createTentCanvasTexture(repeat = 6): THREE.CanvasTexture {
  const size = 256;
  const [canvas, ctx] = makeCanvas(size);

  // Warm expedition khaki-taupe tarp base
  ctx.fillStyle = '#9e947f';
  ctx.fillRect(0, 0, size, size);

  // Subtle weathered canvas shading patches
  for (let i = 0; i < 65; i++) {
    const x = hash01(i * 19.3 + 1) * size;
    const y = hash01(i * 37.1 + 4) * size;
    const r = 12 + hash01(i * 7.9) * 28;
    ctx.fillStyle =
      i % 2 === 0 ? 'rgba(122, 112, 92, 0.16)' : 'rgba(182, 172, 148, 0.14)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Fine woven canvas cross-threads (warp & weft)
  for (let p = 0; p < size; p += 4) {
    ctx.fillStyle = p % 8 === 0 ? 'rgba(65, 58, 46, 0.14)' : 'rgba(218, 208, 185, 0.1)';
    ctx.fillRect(p, 0, 1.5, size);
    ctx.fillRect(0, p, size, 1.5);
  }

  // Stitched reinforced panel seam tape & double-stitch borders
  ctx.fillStyle = 'rgba(72, 65, 54, 0.36)';
  ctx.fillRect(0, 0, size, 10);
  ctx.fillRect(0, 124, size, 9);
  ctx.fillRect(124, 0, 9, size);

  ctx.strokeStyle = 'rgba(225, 214, 190, 0.42)';
  ctx.lineWidth = 1.2;
  ctx.setLineDash([4, 3]);
  ctx.strokeRect(12, 12, 108, 108);
  ctx.strokeRect(136, 12, 108, 108);
  ctx.strokeRect(12, 136, 108, 108);
  ctx.strokeRect(136, 136, 108, 108);
  ctx.setLineDash([]);

  return configureRetroTexture(new THREE.CanvasTexture(canvas), repeat);
}

/**
 * Perforated hexagonal steel honeycomb grate texture for the circular hunting tree stand deck.
 */
export function createHoneycombGrateTexture(repeat = 6): THREE.CanvasTexture {
  const size = 128;
  const [canvas, ctx] = makeCanvas(size);

  // Brushed gunmetal steel grate surface
  ctx.fillStyle = '#6e7a8a';
  ctx.fillRect(0, 0, size, size);

  // Subtle brushed metal grain & bevel specular bands
  for (let y = 0; y < size; y += 3) {
    ctx.fillStyle = y % 6 === 0 ? 'rgba(220,235,250,0.14)' : 'rgba(15,20,28,0.14)';
    ctx.fillRect(0, y, size, 1.5);
  }

  // Punch crisp hexagonal perforations while keeping sturdy steel ribs clearly readable
  ctx.globalCompositeOperation = 'destination-out';
  const r = 6.8;
  const hexH = Math.sqrt(3) * r;
  const colStep = r * 1.55;
  for (let col = -1; col <= Math.ceil(size / colStep) + 1; col++) {
    const cx = col * colStep;
    for (let row = -1; row <= Math.ceil(size / hexH) + 1; row++) {
      const cy = row * hexH + (col % 2 === 0 ? 0 : hexH * 0.5);
      ctx.beginPath();
      for (let s = 0; s < 6; s++) {
        const a = (s / 6) * Math.PI * 2;
        const vx = cx + Math.cos(a) * (r * 0.62);
        const vy = cy + Math.sin(a) * (r * 0.62);
        if (s === 0) ctx.moveTo(vx, vy);
        else ctx.lineTo(vx, vy);
      }
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.globalCompositeOperation = 'source-over';

  return configureRetroTexture(new THREE.CanvasTexture(canvas), repeat);
}

/**
 * Procedural mammal fur pattern texture (neutral high-value base multiplied by species coat color).
 * Generates distinct fur directionality and natural coat markings for each mammal species.
 */
export function createMammalFurTexture(
  species: 'voidhare' | 'gloomboar' | 'sporewalker' | 'rimeprowler'
): THREE.CanvasTexture {
  const size = 256;
  const [canvas, ctx] = makeCanvas(size);

  // Neutral bright base so Three.js material color multiplies cleanly to each species' exact palette
  ctx.fillStyle = species === 'gloomboar' ? '#c8ccd4' : '#d8dde6';
  ctx.fillRect(0, 0, size, size);

  // 1. Subtle tonal mottling patches beneath fur strands
  for (let i = 0; i < 65; i++) {
    const px = hash01(i * 11.3 + species.length) * size;
    const py = hash01(i * 17.7 + species.length * 3) * size;
    const r = 14 + hash01(i * 5.9) * 26;
    ctx.fillStyle =
      i % 2 === 0 ? 'rgba(255,255,255,0.12)' : 'rgba(20,24,34,0.12)';
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // 2. Species-specific mammalian coat markings
  if (species === 'voidhare') {
    // Soft dappled rabbit patches & pale speckled flank flecks
    for (let i = 0; i < 42; i++) {
      const x = hash01(i * 23.1 + 7) * size;
      const y = hash01(i * 31.7 + 11) * size;
      const rx = 5 + hash01(i * 9.3) * 11;
      const ry = 3 + hash01(i * 13.1) * 7;
      ctx.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.34)' : 'rgba(40,46,64,0.22)';
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, hash01(i * 3.7) * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (species === 'gloomboar') {
    // Bold bristle flank bands + darker dorsal saddle stripe
    ctx.fillStyle = 'rgba(28,32,42,0.36)';
    ctx.fillRect(0, size * 0.41, size, size * 0.18);
    for (let i = 0; i < 8; i++) {
      const bandY = (i / 8) * size;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(25,28,36,0.22)' : 'rgba(235,240,250,0.16)';
      ctx.beginPath();
      ctx.moveTo(0, bandY);
      ctx.quadraticCurveTo(size * 0.5, bandY + 12, size, bandY);
      ctx.lineTo(size, bandY + 10);
      ctx.quadraticCurveTo(size * 0.5, bandY + 22, 0, bandY + 10);
      ctx.closePath();
      ctx.fill();
    }
  } else if (species === 'sporewalker') {
    // Subtle fawn/stag dappled spots scattered along coat + soft dorsal shadow band
    ctx.fillStyle = 'rgba(30,36,48,0.22)';
    ctx.fillRect(0, size * 0.44, size, size * 0.12);
    for (let i = 0; i < 36; i++) {
      const x = hash01(i * 19.3 + 4) * size;
      const y = hash01(i * 29.1 + 9) * size;
      const rx = 3.5 + hash01(i * 7.1) * 4.5;
      const ry = 2.6 + hash01(i * 4.7) * 3.2;
      ctx.fillStyle = i % 4 === 0 ? 'rgba(255,255,255,0.42)' : 'rgba(230,240,255,0.32)';
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, (hash01(i) - 0.5) * 0.5, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (species === 'rimeprowler') {
    // Feline panther/lynx-like dark rosettes and sleek shoulder/flank tiger stripes
    for (let i = 0; i < 24; i++) {
      const x = hash01(i * 37.3 + 2) * size;
      const y = hash01(i * 43.9 + 5) * size;
      const r = 6 + hash01(i * 11.7) * 7;
      ctx.strokeStyle = 'rgba(18,22,34,0.46)';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(120,132,155,0.18)';
      ctx.beginPath();
      ctx.arc(x, y, r * 0.55, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(18,22,34,0.38)';
    for (let s = 0; s < 10; s++) {
      const sx = (s / 10) * size + 6;
      ctx.lineWidth = 3.5 + (s % 2);
      ctx.beginPath();
      ctx.moveTo(sx, 0);
      ctx.quadraticCurveTo(sx + (s % 2 === 0 ? 12 : -12), size * 0.25, sx, size * 0.45);
      ctx.stroke();
    }
  }

  // 3. Directional layered fur hair strokes (matte tactile coat grain)
  const strokeCount = species === 'gloomboar' ? 1150 : 1450;
  ctx.lineCap = 'round';
  for (let i = 0; i < strokeCount; i++) {
    const x = hash01(i * 12.7 + 3) * size;
    const y = hash01(i * 21.9 + 8) * size;
    const len = species === 'gloomboar' ? 9 + hash01(i * 3.3) * 11 : 6 + hash01(i * 4.1) * 9;
    const angle = (hash01(i * 7.7) - 0.5) * (species === 'gloomboar' ? 0.35 : 0.24);
    const bright = hash01(i * 9.1) > 0.48;
    ctx.strokeStyle = bright
      ? `rgba(255, 255, 255, ${species === 'voidhare' ? 0.22 : 0.16})`
      : `rgba(18, 22, 32, ${species === 'gloomboar' ? 0.28 : 0.2})`;
    ctx.lineWidth = species === 'gloomboar' ? 1.4 : 1.05;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(angle) * len, y + Math.sin(angle) * len);
    ctx.stroke();
  }

  return configureRetroTexture(new THREE.CanvasTexture(canvas), 2);
}

/**
 * Procedural charcoal-violet overlapping reptilian alligator osteoderm scale texture
 * with subtle cyan bioluminescent skin cracks for the Crested Mire-Drake.
 */
export function createReptileScaleTexture(): THREE.CanvasTexture {
  const size = 256;
  const [canvas, ctx] = makeCanvas(size);

  // Deep charcoal crevice base
  ctx.fillStyle = '#383d4d';
  ctx.fillRect(0, 0, size, size);

  // Faint bioluminescent cyan sub-dermal fissure veins between armored scutes
  ctx.strokeStyle = 'rgba(82, 242, 255, 0.22)';
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 14; i++) {
    let x = hash01(i * 19.7 + 3) * size;
    let y = hash01(i * 27.3 + 5) * size;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let s = 0; s < 5; s++) {
      x += (hash01(i * 11 + s * 7.3) - 0.5) * 44;
      y += (hash01(i * 13 + s * 5.1) - 0.5) * 44;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  // Overlapping staggered armored diamond/rounded-hex alligator scales
  const cols = 12;
  const rows = 14;
  const cw = size / cols;
  const rh = size / rows;
  for (let r = -1; r <= rows + 1; r++) {
    for (let c = -1; c <= cols + 1; c++) {
      const cx = (c + (r % 2 === 0 ? 0 : 0.5)) * cw;
      const cy = r * rh;
      const jitter = (hash01(r * 31 + c * 17) - 0.5) * 2.0;
      const shade = Math.round(145 + hash01(r * 13 + c * 29) * 58);
      const violetTint = hash01(r * 7 + c * 41) > 0.65 ? 16 : 0;

      ctx.fillStyle = `rgb(${shade - 10 + violetTint}, ${shade - 6}, ${shade + 12 + violetTint})`;
      ctx.strokeStyle = 'rgba(14, 16, 24, 0.85)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(cx - cw * 0.44 + jitter * 0.4, cy - rh * 0.42, cw * 0.88, rh * 0.84, 5);
      ctx.fill();
      ctx.stroke();

      // Raised dorsal osteoderm keel highlight along center of each scute
      ctx.fillStyle = 'rgba(220, 235, 255, 0.14)';
      ctx.fillRect(cx - 1.5, cy - rh * 0.3, 3, rh * 0.56);
    }
  }

  return configureRetroTexture(new THREE.CanvasTexture(canvas), 2);
}
