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
  ring: THREE.Mesh;
  chevron: THREE.Mesh;
  baseScale: number;
}

const MAX_TRACKS = 380;

export class TrackManager {
  private scene: THREE.Scene;
  private tracks: VisualTrack[] = [];
  private idCounter = 1;
  private focusedAnimalId: string | null = null;
  private highlightedAnimalIds = new Set<string>();
  private textures: Record<TrackType, THREE.CanvasTexture>;
  private decalGeo = new THREE.PlaneGeometry(1.15, 1.15);
  private ringGeo = new THREE.RingGeometry(0.45, 0.62, 12);
  private chevGeo = new THREE.ConeGeometry(0.2, 0.52, 4);

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.decalGeo.rotateX(-Math.PI / 2);
    this.ringGeo.rotateX(-Math.PI / 2);
    this.chevGeo.rotateX(Math.PI / 2);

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
    const scaleByLethality: Record<WoundLethality, number> = {
      very_lethal: 2.85,
      medium: 1.95,
      low: 1.35,
      non_lethal: 0.82,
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
      scaleByLethality[lethality]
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
    baseScale = 1.0
  ): void {
    // Enforce cap only on oldest unhighlighted tracks; highlighted/focused trails stay permanent
    if (this.tracks.length >= MAX_TRACKS) {
      const idx = this.tracks.findIndex((t) => !t.node.focused && !t.node.inspected);
      if (idx !== -1) {
        this.removeAt(idx);
      }
    }

    const y = getTerrainHeight(x, z) + 0.06;
    const isFocused = this.focusedAnimalId === animalId;
    const isHighlighted = isFocused || this.highlightedAnimalIds.has(animalId);
    const node: TrackNode = {
      id: `trk-${this.idCounter++}`,
      animalId,
      speciesId,
      type,
      x,
      y,
      z,
      dirX,
      dirZ,
      createdAt: simTime,
      // Tracks are permanent until trophy collection
      expiresAt: Number.MAX_SAFE_INTEGER,
      activity,
      bleedRate,
      inspected: isHighlighted,
      focused: isFocused,
    };

    const group = new THREE.Group();
    group.position.set(x, y, z);
    const yaw = Math.atan2(dirX, dirZ);
    group.rotation.y = yaw;

    const decalMat = new THREE.MeshBasicMaterial({
      map: this.textures[type],
      color: 0xffffff,
      transparent: true,
      opacity: 0.26,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
    });
    const decal = new THREE.Mesh(this.decalGeo, decalMat);
    decal.scale.setScalar(baseScale);
    group.add(decal);

    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x52f2ff,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(this.ringGeo, ringMat);
    ring.position.y = 0.03;
    ring.scale.setScalar(Math.min(1.85, baseScale));
    group.add(ring);

    const chevMat = new THREE.MeshBasicMaterial({
      color: 0x62f5ff,
      transparent: true,
      opacity: 0.0,
    });
    const chevron = new THREE.Mesh(this.chevGeo, chevMat);
    chevron.position.set(0, 0.16, 0.65 * Math.min(1.5, baseScale));
    group.add(chevron);

    const vt: VisualTrack = { node, group, decal, ring, chevron, baseScale };
    this.refreshTrackVisual(vt);
    this.scene.add(group);
    this.tracks.push(vt);
  }

  private getDullTrackColor(type: TrackType): number {
    if (type === 'blood') return 0x5e1c24;
    if (type === 'feed') return 0x355240;
    if (type === 'bed') return 0x453854;
    if (type === 'scat') return 0x4b4030;
    return 0x3f4754;
  }

  private getGlowingTrackColor(type: TrackType, focused: boolean): number {
    if (focused) return 0xffd24c;
    if (type === 'blood') return 0xff3658;
    if (type === 'feed') return 0x6affad;
    if (type === 'bed') return 0xcf8cff;
    if (type === 'scat') return 0xe3b874;
    return 0x64f0ff;
  }

  private refreshTrackVisual(vt: VisualTrack): void {
    const highlighted = vt.node.inspected || vt.node.focused;
    const decalMat = vt.decal.material as THREE.MeshBasicMaterial;
    const ringMat = vt.ring.material as THREE.MeshBasicMaterial;
    const chevMat = vt.chevron.material as THREE.MeshBasicMaterial;

    if (!highlighted) {
      // Very dull and subtle until interacted with ([E])
      decalMat.color.setHex(this.getDullTrackColor(vt.node.type));
      decalMat.opacity = vt.node.type === 'blood' ? 0.36 : 0.24;
      vt.ring.visible = false;
      vt.chevron.visible = false;
      return;
    }

    const glowCol = this.getGlowingTrackColor(vt.node.type, vt.node.focused);
    decalMat.color.setHex(glowCol);
    decalMat.opacity = 0.96;

    const guideCol = vt.node.focused
      ? 0xffd24c
      : vt.node.type === 'blood'
        ? 0xff4060
        : 0x58f4ff;
    ringMat.color.setHex(guideCol);
    ringMat.opacity = vt.node.focused ? 0.94 : 0.82;
    chevMat.color.setHex(guideCol);
    chevMat.opacity = vt.node.focused ? 0.96 : 0.88;
    vt.ring.visible = true;
    vt.chevron.visible = true;
  }

  private removeAt(index: number): void {
    const vt = this.tracks[index];
    this.scene.remove(vt.group);
    (vt.decal.material as THREE.Material).dispose();
    (vt.ring.material as THREE.Material).dispose();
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
    this.focusedAnimalId = null;
    for (let i = this.tracks.length - 1; i >= 0; i--) {
      this.removeAt(i);
    }
  }

  public update(_simTime: number, elapsed: number): void {
    for (const vt of this.tracks) {
      if (vt.node.inspected || vt.node.focused) {
        const ringBase = Math.min(1.85, vt.baseScale);
        const pulse = ringBase * (1 + Math.sin(elapsed * 4.2) * 0.12);
        vt.ring.scale.setScalar(pulse);
        vt.chevron.position.z =
          0.65 * Math.min(1.5, vt.baseScale) + Math.sin(elapsed * 5.0) * 0.08;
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
