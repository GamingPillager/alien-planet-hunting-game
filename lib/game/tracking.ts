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
} from './types';

interface VisualTrack {
  node: TrackNode;
  group: THREE.Group;
  decal: THREE.Mesh;
  ring: THREE.Mesh;
  chevron: THREE.Mesh;
}

const MAX_TRACKS = 260;

export class TrackManager {
  private scene: THREE.Scene;
  private tracks: VisualTrack[] = [];
  private idCounter = 1;
  private focusedAnimalId: string | null = null;
  private textures: Record<TrackType, THREE.CanvasTexture>;
  private decalGeo = new THREE.PlaneGeometry(1.15, 1.15);
  private ringGeo = new THREE.RingGeometry(0.45, 0.62, 12);
  private chevGeo = new THREE.ConeGeometry(0.18, 0.42, 4);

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
    bleedRate?: number
  ): void {
    // Enforce cap by pruning oldest unfocused tracks first
    if (this.tracks.length >= MAX_TRACKS) {
      const idx = this.tracks.findIndex((t) => !t.node.focused);
      if (idx !== -1) {
        this.removeAt(idx);
      } else {
        this.removeAt(0);
      }
    }

    const y = getTerrainHeight(x, z) + 0.06;
    const isFocused = this.focusedAnimalId === animalId;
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
      // Normal tracks last 210s unless focused; focused tracks persist until trophy collected!
      expiresAt: simTime + (type === 'blood' ? 300 : 210),
      activity,
      bleedRate,
      inspected: isFocused,
      focused: isFocused,
    };

    const group = new THREE.Group();
    group.position.set(x, y, z);
    const yaw = Math.atan2(dirX, dirZ);
    group.rotation.y = yaw;

    const baseColor = this.getTrackColor(type, isFocused);
    const decalMat = new THREE.MeshBasicMaterial({
      map: this.textures[type],
      color: baseColor,
      transparent: true,
      opacity: isFocused ? 0.96 : 0.72,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
    });
    const decal = new THREE.Mesh(this.decalGeo, decalMat);
    group.add(decal);

    const ringMat = new THREE.MeshBasicMaterial({
      color: isFocused ? 0xffd24c : type === 'blood' ? 0xff3b5c : 0x52f2ff,
      transparent: true,
      opacity: isFocused ? 0.92 : 0.35,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(this.ringGeo, ringMat);
    ring.position.y = 0.03;
    group.add(ring);

    const chevMat = new THREE.MeshBasicMaterial({
      color: isFocused ? 0xffd24c : 0x62f5ff,
      transparent: true,
      opacity: isFocused ? 0.92 : 0.3,
    });
    const chevron = new THREE.Mesh(this.chevGeo, chevMat);
    chevron.position.set(0, 0.14, 0.72);
    group.add(chevron);

    this.scene.add(group);
    this.tracks.push({ node, group, decal, ring, chevron });
  }

  private getTrackColor(type: TrackType, focused: boolean): number {
    if (focused) return 0xffd24c;
    if (type === 'blood') return 0xff3658;
    if (type === 'feed') return 0x6affad;
    if (type === 'bed') return 0xcf8cff;
    if (type === 'scat') return 0xe3b874;
    return 0x64f0ff;
  }

  private refreshTrackVisual(vt: VisualTrack): void {
    const col = this.getTrackColor(vt.node.type, vt.node.focused);
    (vt.decal.material as THREE.MeshBasicMaterial).color.setHex(col);
    (vt.decal.material as THREE.MeshBasicMaterial).opacity = vt.node.focused
      ? 0.98
      : 0.76;

    const ringCol = vt.node.focused
      ? 0xffd24c
      : vt.node.type === 'blood'
        ? 0xff3b5c
        : 0x52f2ff;
    (vt.ring.material as THREE.MeshBasicMaterial).color.setHex(ringCol);
    (vt.ring.material as THREE.MeshBasicMaterial).opacity = vt.node.focused
      ? 0.95
      : vt.node.inspected
        ? 0.72
        : 0.32;

    (vt.chevron.material as THREE.MeshBasicMaterial).color.setHex(ringCol);
    (vt.chevron.material as THREE.MeshBasicMaterial).opacity = vt.node.focused
      ? 0.95
      : 0.32;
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
   * Finds the track the player is currently looking at within inspect range.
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
      if (dist > maxRange || dist < 0.4) continue;
      toTrack.divideScalar(dist);
      const dot = toTrack.dot(cameraDir);
      if (dot < 0.94) continue; // within ~20 deg cone of crosshair
      const score = dist * (1.02 - dot);
      if (score < bestScore) {
        bestScore = score;
        best = vt;
      }
    }
    return best;
  }

  public inspectTrack(trackId: string): TrackNode | null {
    const vt = this.tracks.find((t) => t.node.id === trackId);
    if (!vt) return null;
    vt.node.inspected = true;
    this.refreshTrackVisual(vt);
    return vt.node;
  }

  /**
   * Focus/Pin all tracks of this animal so they stay visible indefinitely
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

    for (const vt of this.tracks) {
      const shouldFocus = !toggleOff && vt.node.animalId === animalId;
      vt.node.focused = shouldFocus;
      if (shouldFocus) vt.node.inspected = true;
      this.refreshTrackVisual(vt);
    }

    return {
      focused: !toggleOff,
      speciesName: SPECIES_CONFIGS[target.node.speciesId].name,
      animalId,
    };
  }

  /**
   * Called when the player harvests a downed animal trophy:
   * Removes all tracks belonging to that animal and clears focus if it was pinned.
   */
  public clearTracksForAnimal(animalId: string): void {
    if (this.focusedAnimalId === animalId) {
      this.focusedAnimalId = null;
    }
    for (let i = this.tracks.length - 1; i >= 0; i--) {
      if (this.tracks[i].node.animalId === animalId) {
        this.removeAt(i);
      }
    }
  }

  public update(simTime: number, elapsed: number): void {
    for (let i = this.tracks.length - 1; i >= 0; i--) {
      const vt = this.tracks[i];
      // Focused tracks NEVER disappear until trophy is collected!
      if (!vt.node.focused && simTime >= vt.node.expiresAt) {
        this.removeAt(i);
        continue;
      }

      if (vt.node.focused) {
        const pulse = 1 + Math.sin(elapsed * 4.5) * 0.14;
        vt.ring.scale.setScalar(pulse);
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
      // Show all focused tracks on the minimap + nearby inspected tracks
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
