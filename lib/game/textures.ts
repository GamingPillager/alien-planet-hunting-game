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

/**
 * Custom tiled Pandora moss & alien slate terrain texture
 */
export function createAlienGroundTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256);
  ctx.fillStyle = '#182b34';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle organic patches
  for (let i = 0; i < 420; i++) {
    const x = (Math.sin(i * 73.1) * 0.5 + 0.5) * 256;
    const y = (Math.cos(i * 41.7) * 0.5 + 0.5) * 256;
    const r = 4 + (i % 14);
    ctx.fillStyle =
      i % 5 === 0
        ? 'rgba(42, 118, 128, 0.22)'
        : i % 3 === 0
          ? 'rgba(30, 56, 78, 0.35)'
          : 'rgba(15, 32, 38, 0.35)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Tiny bioluminescent lichen specks
  for (let i = 0; i < 110; i++) {
    const x = (Math.sin(i * 19.3 + 4) * 0.5 + 0.5) * 256;
    const y = (Math.cos(i * 57.9 + 1) * 0.5 + 0.5) * 256;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(85, 240, 220, 0.35)' : 'rgba(165, 115, 255, 0.3)';
    ctx.fillRect(x, y, 2, 2);
  }

  return configureRetroTexture(new THREE.CanvasTexture(canvas), 42);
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
export function createAlienSpaceSkyTexture(): THREE.CanvasTexture {
  const width = 1024;
  const height = 512;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // Cosmic zenith-to-horizon base
  const skyGrad = ctx.createLinearGradient(0, 0, 0, height);
  skyGrad.addColorStop(0.0, '#070b1e');
  skyGrad.addColorStop(0.35, '#111d3f');
  skyGrad.addColorStop(0.55, '#1a2f52');
  skyGrad.addColorStop(1.0, '#0d192b');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, width, height);

  // Diagonal Milky-Way / Alien Nebula band
  ctx.save();
  ctx.translate(width * 0.5, height * 0.35);
  ctx.rotate(-0.28);
  const nebGrad = ctx.createLinearGradient(-500, -90, 500, 90);
  nebGrad.addColorStop(0, 'rgba(65, 220, 255, 0)');
  nebGrad.addColorStop(0.28, 'rgba(72, 195, 255, 0.22)');
  nebGrad.addColorStop(0.55, 'rgba(182, 85, 255, 0.28)');
  nebGrad.addColorStop(0.8, 'rgba(65, 240, 190, 0.18)');
  nebGrad.addColorStop(1, 'rgba(65, 220, 255, 0)');
  ctx.fillStyle = nebGrad;
  ctx.fillRect(-600, -75, 1200, 150);
  ctx.restore();

  // Stars
  for (let i = 0; i < 950; i++) {
    const sx = ((Math.sin(i * 91.7) * 0.5 + 0.5) * width) % width;
    const sy = (Math.cos(i * 43.3) * 0.5 + 0.5) * (height * 0.72);
    const size = i % 17 === 0 ? 2.4 : i % 5 === 0 ? 1.6 : 1.0;
    const alpha = 0.45 + (i % 7) * 0.08;
    ctx.fillStyle =
      i % 9 === 0
        ? `rgba(130, 245, 255, ${alpha})`
        : i % 11 === 0
          ? `rgba(255, 195, 245, ${alpha})`
          : `rgba(235, 244, 255, ${alpha})`;
    ctx.fillRect(sx, sy, size, size);
  }

  // Ringed Gas Giant (Pandora Polyphemus homage!)
  const gx = width * 0.32;
  const gy = height * 0.22;
  const gr = 56;
  const planetGrad = ctx.createRadialGradient(gx - 18, gy - 16, 8, gx, gy, gr);
  planetGrad.addColorStop(0, '#88d8ff');
  planetGrad.addColorStop(0.45, '#3b6ca8');
  planetGrad.addColorStop(0.85, '#1e2c59');
  planetGrad.addColorStop(1, '#0c1229');
  ctx.fillStyle = planetGrad;
  ctx.beginPath();
  ctx.arc(gx, gy, gr, 0, Math.PI * 2);
  ctx.fill();

  // Gas giant planetary bands
  ctx.save();
  ctx.beginPath();
  ctx.arc(gx, gy, gr, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = 'rgba(170, 240, 255, 0.14)';
  ctx.fillRect(gx - gr, gy - 18, gr * 2, 10);
  ctx.fillStyle = 'rgba(200, 120, 255, 0.12)';
  ctx.fillRect(gx - gr, gy + 6, gr * 2, 14);
  ctx.restore();

  // Planetary rings
  ctx.save();
  ctx.translate(gx, gy);
  ctx.rotate(-0.32);
  ctx.strokeStyle = 'rgba(155, 230, 255, 0.45)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.ellipse(0, 0, 106, 22, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(225, 165, 255, 0.28)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(0, 0, 122, 26, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Second smaller emerald moon
  const mx = width * 0.72;
  const my = height * 0.27;
  const moonGrad = ctx.createRadialGradient(mx - 6, my - 6, 3, mx, my, 22);
  moonGrad.addColorStop(0, '#b5ffd9');
  moonGrad.addColorStop(0.6, '#399e82');
  moonGrad.addColorStop(1, '#10292b');
  ctx.fillStyle = moonGrad;
  ctx.beginPath();
  ctx.arc(mx, my, 22, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Bioluminescent alien mushroom cap texture:
 * Rich violet/indigo/magenta dome fading into a glowing cyan-ice rim with stardust speckles.
 */
export function createMushroomCapTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256);

  // Top (v=1 -> y=0) is cap apex; Bottom (v=0 -> y=256) is cap rim
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, '#6a48b8');
  grad.addColorStop(0.45, '#5358c9');
  grad.addColorStop(0.78, '#4e9be8');
  grad.addColorStop(0.94, '#7bf2ff');
  grad.addColorStop(1.0, '#c8fbff');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Organic mottled translucent patches
  for (let i = 0; i < 95; i++) {
    const x = (Math.sin(i * 61.3) * 0.5 + 0.5) * 256;
    const y = (Math.cos(i * 37.9) * 0.5 + 0.5) * 220;
    const r = 8 + (i % 18);
    ctx.fillStyle =
      i % 2 === 0 ? 'rgba(218, 128, 255, 0.2)' : 'rgba(90, 230, 255, 0.22)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Bioluminescent stardust speckles across dome
  for (let i = 0; i < 210; i++) {
    const x = (Math.sin(i * 93.7 + 1.2) * 0.5 + 0.5) * 256;
    const y = 10 + (Math.cos(i * 47.1 + 0.8) * 0.5 + 0.5) * 230;
    const rad = i % 11 === 0 ? 3.8 : i % 4 === 0 ? 2.2 : 1.3;
    const glow = ctx.createRadialGradient(x, y, 0, x, y, rad * 2.2);
    const col =
      i % 3 === 0
        ? 'rgba(140, 255, 255, 0.95)'
        : i % 3 === 1
          ? 'rgba(235, 175, 255, 0.92)'
          : 'rgba(255, 255, 255, 0.95)';
    glow.addColorStop(0, col);
    glow.addColorStop(1, 'rgba(120, 220, 255, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, rad * 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  return configureRetroTexture(new THREE.CanvasTexture(canvas), 1);
}

/**
 * Radial bioluminescent underside gill texture for mushroom canopies.
 */
export function createMushroomGillTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256);

  const grad = ctx.createLinearGradient(0, 256, 0, 0);
  grad.addColorStop(0.0, '#c2f7ff'); // inner stalk throat (v=0)
  grad.addColorStop(0.45, '#7ad8ff');
  grad.addColorStop(0.85, '#b68aff');
  grad.addColorStop(1.0, '#85ecff'); // outer cap rim (v=1)
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Radial gill ribs along U
  const gillCount = 36;
  const step = 256 / gillCount;
  for (let i = 0; i < gillCount; i++) {
    const x = i * step;
    ctx.fillStyle = 'rgba(34, 24, 78, 0.48)';
    ctx.fillRect(x, 0, 2.2, 256);
    ctx.fillStyle = 'rgba(205, 250, 255, 0.45)';
    ctx.fillRect(x + 2.2, 0, 1.8, 256);
  }

  return configureRetroTexture(new THREE.CanvasTexture(canvas), 1);
}

/**
 * Fibrous translucent alien mushroom stalk texture with vertical bioluminescent veins.
 */
export function createMushroomStalkTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256);

  const grad = ctx.createLinearGradient(0, 256, 0, 0);
  grad.addColorStop(0.0, '#363b6e'); // rooted base
  grad.addColorStop(0.45, '#59639c');
  grad.addColorStop(0.82, '#7d92cf');
  grad.addColorStop(1.0, '#a6ecff'); // glowing upper gill collar
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 42; i++) {
    const x = (i / 42) * 256;
    ctx.fillStyle =
      i % 3 === 0 ? 'rgba(130, 245, 255, 0.25)' : 'rgba(25, 20, 56, 0.28)';
    ctx.fillRect(x, 0, 2.5, 256);
  }

  return configureRetroTexture(new THREE.CanvasTexture(canvas), 1);
}
