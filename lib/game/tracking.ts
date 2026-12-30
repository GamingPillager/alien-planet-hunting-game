import * as THREE from 'three';
import { SPECIES_CONFIGS } from './config';
import { getTerrainHeight } from './terrain';
import { createTrackTexture } from './textures';
import {
  AnimalActivity,
  FocusedTrackPrompt,
  MinimapTrackPoint,
  SpeciesId,
  TrackNode,
  TrackType,
  WoundLethality,
} from './types';

interface VisualTrack {
  node: TrackNode;
  group: THREE.Group;
  decal: THREE.Mesh;
  dome: THREE.Mesh;
  glow: THREE.Mesh;
  chevron: THREE.Mesh;
  baseScale: number;
  domeScale: number;
}

const MAX_TRACKS = 380;

// Real footprint decal scale matched to each species' body/foot size
const SPECIES_FOOTPRINT_SCALE: Record<SpeciesId, number> = {
  veilwing: 0.24,
  voidhare: 0.3,
  gloomboar: 0.52,
  rimeprowler: 0.58,
  miredrake: 0.78,
  sporewalker: 0.88,
};

function createSoftGlowTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 0.95)');
  grad.addColorStop(0.32, 'rgba(255, 255, 255, 0.52)');
  grad.addColorStop(0.7, 'rgba(255, 255, 255, 0.14)');
  grad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

export class TrackManager {
  private scene: THREE.Scene;
  private tracks: VisualTrack[] = [];
  private idCounter = 1;
  private strideToggle = new Map<string, number>();
  private focusedAnimalId: string | null = null;
  private highlightedAnimalIds = new Set<string>();
  private textures: Record<TrackType, THREE.CanvasTexture>;
  private glowTex: THREE.CanvasTexture;
  private decalGeo = new THREE.PlaneGeometry(1.0, 1.0);
  // Sleek low-profile glowing hemisphere dome (inspired by theHunter: COTW ground beads)
  private domeGeo = new THREE.SphereGeometry(
    0.16,
    12,
    6,
    0,
    Math.PI * 2,
    0,
    Math.PI * 0.5
  );
  private glowGeo = new THREE.PlaneGeometry(0.68, 0.68);
  private chevGeo = new THREE.ConeGeometry(0.075, 0.2, 4);

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.decalGeo.rotateX(-Math.PI / 2);
    this.domeGeo.scale(1.0, 0.34, 1.0);
    this.glowGeo.rotateX(-Math.PI / 2);
    this.chevGeo.rotateX(Math.PI / 2);
    this.glowTex = createSoftGlowTexture();

    this.textures = {
      footprint: createTrackTexture('footprint'),
      scat: createTrackTexture('scat'),
      feed: createTrackTexture('feed'),
      bed: createTrackTexture('bed'),
      blood: createTrackTexture('blood'),
    };
  }

  public getFocusedAnimalId(): string | null {
    return this.focusedAnimalId;
  }

  public getFocusedSpeciesName(): string | null {
    if (!this.focusedAnimalId) return null;
    const found = this.tracks.find((t) => t.node.animalId === this.focusedAnimalId);
    return found ? SPECIES_CONFIGS[found.node.speciesId].name : null;
  }

  public spawnBloodSplatter(
    animalId: string,
    speciesId: SpeciesId,
    x: number,
    z: number,
    dirX: number,
    dirZ: number,
    activity: AnimalActivity,
    lethality: WoundLethality,
    bleedRate: number,
    simTime: number
  ): void {
    const footBase = SPECIES_FOOTPRINT_SCALE[speciesId] ?? 0.52;
    const multByLethality: Record<WoundLethality, number> = {
      very_lethal: 2.1,
      medium: 1.5,
      low: 1.05,
      non_lethal: 0.65,
    };
    this.spawnTrack(
      animalId,
      speciesId,
      'blood',
      x,
      z,
      dirX,
      dirZ,
      activity,
      simTime,
      bleedRate,
      footBase * multByLethality[lethality],
      lethality
    );
  }

  public spawnTrack(
    animalId: string,
    speciesId: SpeciesId,
    type: TrackType,
    x: number,
    z: number,
    dirX: number,
    dirZ: number,
    activity: AnimalActivity,
    simTime: number,
    bleedRate?: number,
    baseScale?: number,
    lethality?: WoundLethality
  ): void {
    // Enforce cap only on oldest unhighlighted ambient tracks;
    // focused/inspected trails AND Low/Medium/Very Lethal blood stains persist until trophy harvest!
    if (this.tracks.length >= MAX_TRACKS) {
      const idx = this.tracks.findIndex(
        (t) =>
          !t.node.focused &&
          !t.node.inspected &&
          !this.isPersistentBlood(t.node)
      );
      if (idx !== -1) {
        this.removeAt(idx);
      }
    }

    // Match decal & bead size directly to the animal's real footprint size
    const footScale = SPECIES_FOOTPRINT_SCALE[speciesId] ?? 0.52;
    let resolvedScale = baseScale ?? footScale;
    if (baseScale === undefined || (type === 'blood' && baseScale === 1.0)) {
      if (type === 'footprint') {
        resolvedScale = footScale;
      } else if (type === 'blood') {
        const dropMult =
          lethality === 'very_lethal'
            ? 1.18
            : lethality === 'medium'
              ? 0.88
              : 0.62;
        resolvedScale = footScale * dropMult;
      } else if (type === 'scat') {
        resolvedScale = footScale * 0.8;
      } else if (type === 'bed') {
        resolvedScale = footScale * 1.65;
      } else {
        resolvedScale = footScale * 1.0;
      }
    }

    // Slight alternating left/right stride offset on footprints so trails look natural in grass
    let px = x;
    let pz = z;
    if (type === 'footprint') {
      const side = this.strideToggle.get(animalId) ?? 1;
      this.strideToggle.set(animalId, -side);
      const len = Math.hypot(dirX, dirZ) || 1;
      const rightX = -dirZ / len;
      const rightZ = dirX / len;
      const offset = side * Math.min(0.24, Math.max(0.08, footScale * 0.28));
      px += rightX * offset;
      pz += rightZ * offset;
    }

    const domeScale = THREE.MathUtils.clamp(
      type === 'blood' ? resolvedScale * 1.08 : footScale * 1.25,
      0.55,
      1.35
    );

    const y = getTerrainHeight(px, pz) + 0.04;
    const isFocused = this.focusedAnimalId === animalId;
    const isHighlighted = isFocused || this.highlightedAnimalIds.has(animalId);
    const node: TrackNode = {
      id: `trk-${this.idCounter++}`,
      animalId,
      speciesId,
      type,
      x: px,
      y,
      z: pz,
      dirX,
      dirZ,
      createdAt: simTime,
      // Tracks are permanent until trophy collection
      expiresAt: Number.MAX_SAFE_INTEGER,
      activity,
      bleedRate,
      lethality,
      inspected: isHighlighted,
      focused: isFocused,
    };

    const group = new THREE.Group();
    group.position.set(px, y, pz);
    const yaw = Math.atan2(dirX, dirZ);
    group.rotation.y = yaw;

    // Ground-hugging footprint / blood / sign decal matched to animal's actual footprint size
    const decalMat = new THREE.MeshBasicMaterial({
      map: this.textures[type],
      color: 0xffffff,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
    });
    const decal = new THREE.Mesh(this.decalGeo, decalMat);
    decal.scale.setScalar(resolvedScale);
    group.add(decal);

    // Subtle soft radial halo underneath the dome so markers read crisply in dark grass
    const glowMat = new THREE.MeshBasicMaterial({
      map: this.glowTex,
      color: 0xffffff,
      transparent: true,
      opacity: 0.35,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const glow = new THREE.Mesh(this.glowGeo, glowMat);
    glow.position.y = 0.045;
    glow.scale.setScalar(domeScale);
    group.add(glow);

    // Crisp luminous ground-dome bead (white unexamined, cyan/teal examined, crimson blood, gold pinned)
    const domeMat = new THREE.MeshBasicMaterial({
      color: 0xeef6ff,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    const dome = new THREE.Mesh(this.domeGeo, domeMat);
    dome.position.y = 0.055;
    dome.scale.setScalar(domeScale);
    group.add(dome);

    // Minimal low-profile directional wedge (visible only once examined or focused)
    const chevMat = new THREE.MeshBasicMaterial({
      color: 0x28f2df,
      transparent: true,
      opacity: 0.0,
    });
    const chevron = new THREE.Mesh(this.chevGeo, chevMat);
    chevron.position.set(0, 0.08, 0.28 * domeScale);
    group.add(chevron);

    const vt: VisualTrack = {
      node,
      group,
      decal,
      dome,
      glow,
      chevron,
      baseScale: resolvedScale,
      domeScale,
    };
    this.refreshTrackVisual(vt);
    this.scene.add(group);
    this.tracks.push(vt);
  }

  private isPersistentBlood(node: TrackNode): boolean {
    return (
      node.type === 'blood' &&
      (node.lethality === 'low' ||
        node.lethality === 'medium' ||
        node.lethality === 'very_lethal')
    );
  }

  private getDullTrackColor(type: TrackType): number {
    if (type === 'blood') return 0x991f32;
    if (type === 'feed') return 0x6da88a;
    if (type === 'bed') return 0x9882b0;
    if (type === 'scat') return 0x8a7558;
    return 0xdce6f2;
  }

  private getDomeColor(type: TrackType, highlighted: boolean, focused: boolean): number {
    if (focused) return 0xffd24c;
    if (type === 'blood') return highlighted ? 0xff3254 : 0xe02846;
    if (!highlighted) return 0xf2f7ff; // Crisp subtle white dome (unexamined)
    if (type === 'feed') return 0x4dffb2;
    if (type === 'bed') return 0xd29bff;
    if (type === 'scat') return 0xe8be78;
    return 0x26f0dc; // Signature bright cyan/teal bead (examined trail)
  }

  private getGlowingTrackColor(type: TrackType, focused: boolean): number {
    if (focused) return 0xffd24c;
    if (type === 'blood') return 0xff3658;
    if (type === 'feed') return 0x6affad;
    if (type === 'bed') return 0xcf8cff;
    if (type === 'scat') return 0xe3b874;
    return 0x26f0dc;
  }

  private refreshTrackVisual(vt: VisualTrack): void {
    const highlighted = vt.node.inspected || vt.node.focused;
    const isBlood = vt.node.type === 'blood';
    const decalMat = vt.decal.material as THREE.MeshBasicMaterial;
    const domeMat = vt.dome.material as THREE.MeshBasicMaterial;
    const glowMat = vt.glow.material as THREE.MeshBasicMaterial;
    const chevMat = vt.chevron.material as THREE.MeshBasicMaterial;

    const domeCol = this.getDomeColor(vt.node.type, highlighted, vt.node.focused);
    domeMat.color.setHex(domeCol);
    glowMat.color.setHex(domeCol);

    if (!highlighted) {
      // Sleek subtle glowing ground bead (white for prints/signs, ruby for blood)
      decalMat.color.setHex(this.getDullTrackColor(vt.node.type));
      decalMat.opacity = isBlood ? 0.72 : 0.42;
      domeMat.opacity = isBlood ? 0.88 : 0.72;
      glowMat.opacity = isBlood ? 0.42 : 0.28;
      vt.dome.scale.setScalar(vt.domeScale * (isBlood ? 0.92 : 0.78));
      vt.glow.scale.setScalar(vt.domeScale * (isBlood ? 0.96 : 0.78));
      vt.chevron.visible = false;
      return;
    }

    const glowCol = this.getGlowingTrackColor(vt.node.type, vt.node.focused);
    decalMat.color.setHex(glowCol);
    decalMat.opacity = isBlood ? 0.94 : 0.78;
    domeMat.opacity = 0.96;
    glowMat.opacity = vt.node.focused ? 0.62 : 0.5;
    vt.dome.scale.setScalar(vt.domeScale * (vt.node.focused ? 1.1 : 1.0));
    vt.glow.scale.setScalar(vt.domeScale * (vt.node.focused ? 1.25 : 1.08));

    chevMat.color.setHex(domeCol);
    chevMat.opacity = vt.node.focused ? 0.92 : 0.72;
    vt.chevron.visible = true;
  }

  private removeAt(index: number): void {
    const vt = this.tracks[index];
    this.scene.remove(vt.group);
    (vt.decal.material as THREE.Material).dispose();
    (vt.dome.material as THREE.Material).dispose();
    (vt.glow.material as THREE.Material).dispose();
    (vt.chevron.material as THREE.Material).dispose();
    this.tracks.splice(index, 1);
  }

  /**
   * Finds the track the player is standing near or looking directly at within inspect range.
   */
  public findLookedAtTrack(
    cameraPos: THREE.Vector3,
    cameraDir: THREE.Vector3,
    maxRange: number
  ): VisualTrack | null {
    let best: VisualTrack | null = null;
    let bestScore = Infinity;

    const toTrack = new THREE.Vector3();
    for (const vt of this.tracks) {
      toTrack.set(
        vt.node.x - cameraPos.x,
        vt.node.y - cameraPos.y,
        vt.node.z - cameraPos.z
      );
      const dist = toTrack.length();
      if (dist > maxRange || dist < 0.25) continue;
      toTrack.divideScalar(dist);
      const dot = toTrack.dot(cameraDir);
      // Generous close-up cone when running right up to tracks/blood splatters
      const minDot = dist < 3.6 ? 0.72 : 0.92;
      if (dot < minDot) continue;
      const score = dist * (1.04 - dot);
      if (score < bestScore) {
        bestScore = score;
        best = vt;
      }
    }
    return best;
  }

  /**
   * Highlights the interacted track and reveals its glowing direction & matching trail!
   */
  public inspectTrack(trackId: string): TrackNode | null {
    const target = this.tracks.find((t) => t.node.id === trackId);
    if (!target) return null;
    const animalId = target.node.animalId;
    this.highlightedAnimalIds.add(animalId);
    for (const vt of this.tracks) {
      if (vt.node.animalId === animalId) {
        vt.node.inspected = true;
        this.refreshTrackVisual(vt);
      }
    }
    return target.node;
  }

  /**
   * Focus/Pin all tracks of this animal so they stay highlighted gold
   * and appear on the Mini-map until the trophy is collected!
   */
  public focusAnimalTracksByTrackId(trackId: string): {
    focused: boolean;
    speciesName: string;
    animalId: string;
  } | null {
    const target = this.tracks.find((t) => t.node.id === trackId);
    if (!target) return null;

    const animalId = target.node.animalId;
    const toggleOff = this.focusedAnimalId === animalId;
    this.focusedAnimalId = toggleOff ? null : animalId;
    if (!toggleOff) {
      this.highlightedAnimalIds.add(animalId);
    }

    for (const vt of this.tracks) {
      if (vt.node.animalId === animalId) {
        vt.node.focused = !toggleOff;
        if (!toggleOff) vt.node.inspected = true;
        this.refreshTrackVisual(vt);
      } else if (vt.node.focused) {
        vt.node.focused = false;
        this.refreshTrackVisual(vt);
      }
    }

    return {
      focused: !toggleOff,
      speciesName: SPECIES_CONFIGS[target.node.speciesId].name,
      animalId,
    };
  }

  /**
   * Called when the player harvests a downed animal trophy:
   * Removes all tracks belonging to that animal and clears focus/highlight if it was tracked.
   */
  public clearTracksForAnimal(animalId: string): void {
    this.highlightedAnimalIds.delete(animalId);
    this.strideToggle.delete(animalId);
    if (this.focusedAnimalId === animalId) {
      this.focusedAnimalId = null;
    }
    for (let i = this.tracks.length - 1; i >= 0; i--) {
      if (this.tracks[i].node.animalId === animalId) {
        this.removeAt(i);
      }
    }
  }

  public clearAllTracks(): void {
    this.highlightedAnimalIds.clear();
    this.strideToggle.clear();
    this.focusedAnimalId = null;
    for (let i = this.tracks.length - 1; i >= 0; i--) {
      this.removeAt(i);
    }
  }

  public update(_simTime: number, elapsed: number): void {
    for (const vt of this.tracks) {
      if (vt.node.inspected || vt.node.focused) {
        const baseScale = vt.domeScale * (vt.node.focused ? 1.25 : 1.08);
        const pulse = baseScale * (1 + Math.sin(elapsed * 4.2) * 0.1);
        vt.glow.scale.setScalar(pulse);
        vt.chevron.position.z =
          0.28 * vt.domeScale + Math.sin(elapsed * 5.0) * 0.04;
      }
    }
  }

  public buildPrompt(
    vt: VisualTrack | null,
    simTime: number
  ): FocusedTrackPrompt | null {
    if (!vt) return null;
    const age = simTime - vt.node.createdAt;
    const freshnessLabel =
      age < 25 ? 'Very Fresh' : age < 75 ? 'Fresh' : age < 140 ? 'Old' : 'Fading';

    return {
      trackId: vt.node.id,
      animalId: vt.node.animalId,
      speciesName: SPECIES_CONFIGS[vt.node.speciesId].name,
      type: vt.node.type,
      activity: vt.node.activity,
      inspected: vt.node.inspected,
      focused: vt.node.focused,
      bleedRate: vt.node.bleedRate,
      freshnessLabel,
    };
  }

  public getMinimapTracks(
    playerX: number,
    playerZ: number,
    maxRadius = 190
  ): MinimapTrackPoint[] {
    const out: MinimapTrackPoint[] = [];
    for (const vt of this.tracks) {
      const d = Math.hypot(vt.node.x - playerX, vt.node.z - playerZ);
      if (vt.node.focused || (vt.node.inspected && d < maxRadius)) {
        out.push({
          x: vt.node.x,
          z: vt.node.z,
          type: vt.node.type,
          focused: vt.node.focused,
        });
      }
    }
    return out;
  }
}
