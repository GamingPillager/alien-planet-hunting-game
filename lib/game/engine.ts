import * as THREE from 'three';
import { AnimalEntity, FaunaManager } from './animals';
import { SoundSynth } from './audio';
import {
  AMMO_DEFS,
  EQUIPMENT_DEFS,
  OUTPOST_POS,
  PERK_DEFS,
  PLAYABLE_LIMIT,
  RENDER_FAR_DISTANCE,
  WEAPON_DEFS,
} from './config';
import { createDitherPostMaterial } from './shaders';
import { createNeedZones, getTerrainHeight, WATER_LEVEL } from './terrain';
import { TrackManager } from './tracking';
import {
  AmmoTypeId,
  EquipmentId,
  GameSettings,
  HarvestReport,
  HUDState,
  NeedZone,
  PerkId,
  ResolutionPreset,
  Stance,
  TreeStandPrompt,
  TrophyMedal,
  VitalOrgan,
  WeaponId,
  WeatherType,
} from './types';
import { BallisticsSystem, buildWeaponViewModels } from './weapons';
import {
  AlienWorld,
  buildAlienWorld,
  createTreeStandMesh,
  TallTree,
} from './world';

const RESOLUTION_SCALES: Record<ResolutionPreset, number> = {
  retro: 0.65,
  balanced: 0.85,
  native: 1.0,
  high: 1.35,
};

const SETTINGS_STORAGE_KEY = 'xeno_reserve_settings_v1';

export interface EngineCallbacks {
  onHudUpdate: (hud: HUDState) => void;
  onHarvestOpened: (report: HarvestReport) => void;
  onOpenMenu: (
    menu: 'shop' | 'perks' | 'rest' | 'inventory' | 'settings' | null
  ) => void;
}

export class HuntingGameEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private renderTarget: THREE.WebGLRenderTarget;
  private postScene: THREE.Scene;
  private postCamera: THREE.OrthographicCamera;
  private ditherMat: THREE.ShaderMaterial;

  private world: AlienWorld;
  private needZones: NeedZone[];
  private fauna: FaunaManager;
  private tracks: TrackManager;
  private ballistics: BallisticsSystem;
  private audio = new SoundSynth();

  private viewModels: Record<WeaponId, THREE.Group>;
  private weaponMount = new THREE.Group();

  // Player state
  private playerX = OUTPOST_POS.x + 8;
  private playerY = 0;
  private playerZ = OUTPOST_POS.z + 10;
  private verticalVel = 0;
  private isGrounded = true;
  private yaw = -0.5;
  private pitch = 0;
  private stance: Stance = 'standing';
  private eyeHeight = 1.72;
  private stamina = 1.0;
  private health = 100;
  private footstepTimer = 0;
  private isSwimming = false;
  private waterDepth = 0;
  private activeTreeStandId: string | null = null;

  // Input state
  private keys = new Set<string>();
  private isLocked = false;
  private isAiming = false;
  private fireCooldown = 0;
  private isReloading = false;
  private reloadTimer = 0;
  private recoilKick = 0;

  // World simulation
  private simTime = 0;
  private timeOfDayHours = 6.2; // Start at luminous alien dawn!
  private dayCount = 1;
  private weather: WeatherType = 'clear';
  private weatherTimer = 95;
  private windAngle = 0.65;
  private windSpeed = 3.2;

  // Progression & Inventory
  private credits = 450;
  private xp = 0;
  private perkPoints = 1;
  private harvestCount = 0;
  private ownedWeapons: WeaponId[] = ['viper7', 'binoculars'];
  private activeWeaponId: WeaponId | null = 'viper7';
  private ownedEquipment: Record<EquipmentId, number> = {
    tree_stand: 0,
    ghillie_cloak: 0,
  };
  private equippedEquipment: Record<EquipmentId, boolean> = {
    tree_stand: false,
    ghillie_cloak: false,
  };
  private deployedStands = new Map<string, { tree: TallTree; mesh: THREE.Group }>();
  private activeAmmoByWeapon: Record<WeaponId, AmmoTypeId> = {
    viper7: 'soft_point',
    solstice_bow: 'standard_arrow',
    thumper_carbine: 'soft_point',
    obsidian_magnum: 'heavy_slug',
    binoculars: 'soft_point',
  };
  private magAmmo: Record<WeaponId, number> = {
    viper7: 5,
    solstice_bow: 1,
    thumper_carbine: 6,
    obsidian_magnum: 6,
    binoculars: 0,
  };
  private ammoReserve: Record<AmmoTypeId, number> = {
    soft_point: 20,
    polymer_ap: 0,
    standard_arrow: 12,
    heavy_broadhead: 0,
    heavy_slug: 12,
  };
  private perks: Record<PerkId, number> = {
    scent_suppressor: 0,
    brush_ghost: 0,
    soft_step: 0,
    vital_eye: 0,
    steady_breath: 0,
  };

  private bannerText: string | null = null;
  private bannerTimer = 0;
  private hitMarker: { organ: VitalOrgan; time: number } | null = null;
  private pendingHarvestAnimal: AnimalEntity | null = null;
  private settings: GameSettings = {
    resolutionPreset: 'native',
    cameraSensitivity: 1.0,
  };

  private rafId = 0;
  private lastFrameMs = 0;
  private hudEmitAccum = 0;
  private disposed = false;

  private spotRaycaster = new THREE.Raycaster();

  constructor(container: HTMLElement, callbacks: EngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);

    this.loadSettings();

    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    this.renderer.setSize(w, h);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(72, w / h, 0.12, RENDER_FAR_DISTANCE);
    this.camera.rotation.order = 'YXZ';
    this.scene.add(this.camera);

    // Light dithering render target + post-process quad
    this.renderTarget = new THREE.WebGLRenderTarget(w, h, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
    });
    this.postScene = new THREE.Scene();
    this.postCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.ditherMat = createDitherPostMaterial(this.renderTarget.texture, w, h);
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.ditherMat);
    this.postScene.add(quad);

    this.applyResolution();

    // World, Fauna, Tracking, Ballistics
    this.needZones = createNeedZones();
    this.world = buildAlienWorld(this.scene, this.needZones);
    this.fauna = new FaunaManager(this.scene, this.needZones);
    this.tracks = new TrackManager(this.scene);
    this.ballistics = new BallisticsSystem(this.scene);

    // Weapon viewmodel mount
    this.viewModels = buildWeaponViewModels();
    this.camera.add(this.weaponMount);
    for (const key of Object.keys(this.viewModels) as WeaponId[]) {
      this.viewModels[key].visible = key === this.activeWeaponId;
      this.weaponMount.add(this.viewModels[key]);
    }

    // Snap player exactly to terrain at spawn
    this.playerY = getTerrainHeight(this.playerX, this.playerZ);

    this.bindEvents();
    this.showBanner('Welcome to Pandora Reserve — Inspect tracks [E] & Pin with [F]');
    this.emitHud();
    this.lastFrameMs = performance.now();
    this.loop(this.lastFrameMs);
  }

  private showBanner(msg: string, duration = 4.2): void {
    this.bannerText = msg;
    this.bannerTimer = duration;
  }

  public requestPointerLock(): void {
    this.audio.initRainLoop();
    this.renderer.domElement.requestPointerLock();
  }

  public releasePointerLock(): void {
    if (document.pointerLockElement) {
      document.exitPointerLock();
    }
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('wheel', this.onWheel, { passive: true });
    window.addEventListener('contextmenu', this.onContextMenu);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('wheel', this.onWheel);
    window.removeEventListener('contextmenu', this.onContextMenu);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    this.renderTarget.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }

  private onContextMenu = (e: MouseEvent): void => {
    if (this.isLocked) e.preventDefault();
  };

  private onPointerLockChange = (): void => {
    this.isLocked = document.pointerLockElement === this.renderer.domElement;
    if (!this.isLocked) {
      this.keys.clear();
      this.isAiming = false;
    }
    this.emitHud();
  };

  private loadSettings(): void {
    try {
      const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<GameSettings>;
      if (
        parsed.resolutionPreset &&
        parsed.resolutionPreset in RESOLUTION_SCALES
      ) {
        this.settings.resolutionPreset = parsed.resolutionPreset;
      }
      if (
        typeof parsed.cameraSensitivity === 'number' &&
        Number.isFinite(parsed.cameraSensitivity)
      ) {
        this.settings.cameraSensitivity = THREE.MathUtils.clamp(
          parsed.cameraSensitivity,
          0.25,
          2.5
        );
      }
    } catch {
      // Ignore storage errors
    }
  }

  public getSettings(): GameSettings {
    return { ...this.settings };
  }

  public updateSettings(next: Partial<GameSettings>): GameSettings {
    if (next.resolutionPreset && next.resolutionPreset in RESOLUTION_SCALES) {
      this.settings.resolutionPreset = next.resolutionPreset;
    }
    if (
      typeof next.cameraSensitivity === 'number' &&
      Number.isFinite(next.cameraSensitivity)
    ) {
      this.settings.cameraSensitivity = THREE.MathUtils.clamp(
        next.cameraSensitivity,
        0.25,
        2.5
      );
    }
    try {
      window.localStorage.setItem(
        SETTINGS_STORAGE_KEY,
        JSON.stringify(this.settings)
      );
    } catch {
      // Ignore storage errors
    }
    this.applyResolution();
    return this.getSettings();
  }

  private applyResolution(): void {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const scale = RESOLUTION_SCALES[this.settings.resolutionPreset];
    const effectiveRatio = dpr * scale;

    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(effectiveRatio);
    this.renderer.setSize(w, h);

    const rtW = Math.max(1, Math.round(w * effectiveRatio));
    const rtH = Math.max(1, Math.round(h * effectiveRatio));
    this.renderTarget.setSize(rtW, rtH);
    this.ditherMat.uniforms.uResolution.value.set(rtW, rtH);
  }

  private onResize = (): void => {
    this.applyResolution();
  };

  private onMouseMove = (e: MouseEvent): void => {
    if (!this.isLocked) return;
    const baseSens = this.isAiming ? 0.0011 : 0.0021;
    const sens = baseSens * this.settings.cameraSensitivity;
    this.yaw -= e.movementX * sens;
    this.pitch = THREE.MathUtils.clamp(
      this.pitch - e.movementY * sens,
      -Math.PI * 0.47,
      Math.PI * 0.47
    );
  };

  private onMouseDown = (e: MouseEvent): void => {
    if (!this.isLocked) return;
    if (e.button === 2) {
      this.isAiming = true;
    } else if (e.button === 0) {
      this.tryFireWeapon();
    }
  };

  private onMouseUp = (e: MouseEvent): void => {
    if (e.button === 2) {
      this.isAiming = false;
    }
  };

  private onWheel = (e: WheelEvent): void => {
    if (!this.isLocked || this.ownedWeapons.length === 0) return;
    if (!this.activeWeaponId) {
      this.selectWeapon(this.ownedWeapons[0]);
      return;
    }
    const idx = this.ownedWeapons.indexOf(this.activeWeaponId);
    const next =
      (idx + (e.deltaY > 0 ? 1 : -1) + this.ownedWeapons.length) %
      this.ownedWeapons.length;
    this.selectWeapon(this.ownedWeapons[next]);
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    if (!this.isLocked) return;
    const code = e.code;
    this.keys.add(code);

    if (code === 'KeyC') {
      if (!this.isSwimming) {
        this.stance = this.stance === 'crouching' ? 'standing' : 'crouching';
      }
    } else if (code === 'KeyZ' || code === 'KeyX') {
      if (!this.isSwimming && !this.activeTreeStandId) {
        this.stance = this.stance === 'prone' ? 'standing' : 'prone';
      }
    } else if (code === 'Space') {
      if (this.activeTreeStandId) {
        this.dismountTreeStand();
      } else if (this.isSwimming) {
        this.verticalVel = 3.8;
      } else if (this.isGrounded) {
        if (this.stance !== 'standing') {
          this.stance = 'standing';
        } else {
          this.verticalVel = 6.4;
          this.isGrounded = false;
        }
      }
    } else if (code === 'KeyE') {
      this.handleInteract();
    } else if (code === 'KeyG') {
      this.handlePackStand();
    } else if (code === 'KeyF') {
      this.handleFocusTrackHotkey();
    } else if (code === 'KeyR') {
      if (this.isNearOutpost()) {
        this.releasePointerLock();
        this.callbacks.onOpenMenu('rest');
      } else {
        this.startReload();
      }
    } else if (code === 'KeyT') {
      this.startReload();
    } else if (code === 'KeyQ') {
      this.cycleAmmoForActiveWeapon();
    } else if (code === 'KeyB') {
      this.releasePointerLock();
      this.callbacks.onOpenMenu('shop');
    } else if (code === 'KeyI') {
      this.releasePointerLock();
      this.callbacks.onOpenMenu('inventory');
    } else if (code === 'KeyP') {
      this.releasePointerLock();
      this.callbacks.onOpenMenu('perks');
    } else if (code === 'KeyO') {
      this.releasePointerLock();
      this.callbacks.onOpenMenu('settings');
    } else if (code === 'KeyH') {
      this.selectWeapon(null);
    } else if (code === 'Digit1') {
      this.selectWeaponByIndex(0);
    } else if (code === 'Digit2') {
      this.selectWeaponByIndex(1);
    } else if (code === 'Digit3') {
      this.selectWeaponByIndex(2);
    } else if (code === 'Digit4') {
      this.selectWeaponByIndex(3);
    } else if (code === 'Digit5' || code === 'KeyV') {
      this.selectWeapon('binoculars');
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private selectWeaponByIndex(idx: number): void {
    const order: WeaponId[] = [
      'viper7',
      'solstice_bow',
      'thumper_carbine',
      'obsidian_magnum',
      'binoculars',
    ];
    const target = order[idx];
    if (target && this.ownedWeapons.includes(target)) {
      this.selectWeapon(target);
    }
  }

  public selectWeapon(id: WeaponId | null): void {
    if (id !== null && !this.ownedWeapons.includes(id)) return;
    this.activeWeaponId = id;
    this.isReloading = false;
    this.isAiming = false;
    for (const key of Object.keys(this.viewModels) as WeaponId[]) {
      this.viewModels[key].visible = key === id;
    }
    this.emitHud();
  }

  public cycleAmmoForActiveWeapon(): void {
    if (!this.activeWeaponId) return;
    const def = WEAPON_DEFS[this.activeWeaponId];
    if (def.allowedAmmo.length <= 1) return;
    const cur = this.activeAmmoByWeapon[this.activeWeaponId];
    const nextIdx = (def.allowedAmmo.indexOf(cur) + 1) % def.allowedAmmo.length;
    const nextAmmo = def.allowedAmmo[nextIdx];
    if (this.ammoReserve[nextAmmo] > 0 || this.magAmmo[this.activeWeaponId] > 0) {
      // Return current mag rounds to reserve before swapping ammo
      this.ammoReserve[cur] += this.magAmmo[this.activeWeaponId];
      this.magAmmo[this.activeWeaponId] = 0;
      this.activeAmmoByWeapon[this.activeWeaponId] = nextAmmo;
      this.startReload();
      this.showBanner(`Switched to ${AMMO_DEFS[nextAmmo].name}`);
    } else {
      this.showBanner(`No ${AMMO_DEFS[nextAmmo].name} in reserve — Visit Shop [B]`);
    }
  }

  private startReload(): void {
    if (!this.activeWeaponId) return;
    const def = WEAPON_DEFS[this.activeWeaponId];
    if (def.magSize === 0 || this.isReloading) return;
    const ammoId = this.activeAmmoByWeapon[this.activeWeaponId];
    if (
      this.magAmmo[this.activeWeaponId] >= def.magSize ||
      this.ammoReserve[ammoId] <= 0
    ) {
      return;
    }
    this.isReloading = true;
    this.reloadTimer = def.reloadTime;
    this.audio.playChime(320);
  }

  private tryFireWeapon(): void {
    if (!this.activeWeaponId || this.activeWeaponId === 'binoculars') return;
    if (this.isSwimming) {
      this.showBanner('Cannot fire weapons while swimming');
      return;
    }
    if (this.fireCooldown > 0 || this.isReloading) return;
    const def = WEAPON_DEFS[this.activeWeaponId];
    if (this.magAmmo[this.activeWeaponId] <= 0) {
      this.startReload();
      return;
    }

    this.magAmmo[this.activeWeaponId]--;
    this.fireCooldown = def.fireRate;
    this.recoilKick = this.activeWeaponId === 'solstice_bow' ? 0.04 : 0.11;

    const ammoId = this.activeAmmoByWeapon[this.activeWeaponId];
    const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion);
    const origin = this.camera.position.clone().addScaledVector(dir, 0.55);

    this.ballistics.spawnProjectile(this.activeWeaponId, ammoId, origin, dir);
    this.audio.playWeaponFire(this.activeWeaponId);
    this.fauna.notifyGunshot(this.playerX, this.playerZ, def.soundRadius);

    if (this.magAmmo[this.activeWeaponId] === 0) {
      this.startReload();
    }
  }

  private findNearbyTallTree(): TallTree | null {
    let best: TallTree | null = null;
    let bestD = 5.8;
    for (const tree of this.world.trees) {
      const d = Math.hypot(tree.x - this.playerX, tree.z - this.playerZ);
      const maxReach = Math.max(4.5, tree.trunkRadius + 3.8);
      if (d < maxReach && d < bestD) {
        bestD = d;
        best = tree;
      }
    }
    return best;
  }

  private getTreeStandPrompt(): TreeStandPrompt | null {
    if (this.activeTreeStandId) {
      const deployed = this.deployedStands.get(this.activeTreeStandId);
      if (deployed) {
        return {
          action: 'dismount',
          treeId: deployed.tree.id,
          canPack: false,
          standHeight: deployed.tree.standHeight,
        };
      }
    }
    if (this.isSwimming) return null;

    const nearTree = this.findNearbyTallTree();
    if (!nearTree) return null;

    const hasStand = this.deployedStands.has(nearTree.id);
    if (hasStand) {
      return {
        action: 'climb',
        treeId: nearTree.id,
        canPack: true,
        standHeight: nearTree.standHeight,
      };
    }

    if (this.ownedEquipment.tree_stand > 0 && this.equippedEquipment.tree_stand) {
      return {
        action: 'mount',
        treeId: nearTree.id,
        canPack: false,
        standHeight: nearTree.standHeight,
      };
    }
    return null;
  }

  private mountTreeStand(tree: TallTree): void {
    if (this.deployedStands.has(tree.id)) return;
    if (this.ownedEquipment.tree_stand <= 0) return;

    this.ownedEquipment.tree_stand--;
    if (this.ownedEquipment.tree_stand === 0) {
      this.equippedEquipment.tree_stand = false;
    }

    const mesh = createTreeStandMesh(tree);
    this.scene.add(mesh);
    this.deployedStands.set(tree.id, { tree, mesh });
    this.audio.playChime(740);
    this.showBanner(
      `Mounted Hunting Stand (${tree.standHeight.toFixed(1)}m up) — Press [E] to Climb`
    );
    this.emitHud();
  }

  private climbTreeStand(tree: TallTree): void {
    this.activeTreeStandId = tree.id;
    this.stance = 'standing';
    this.isGrounded = true;
    this.verticalVel = 0;
    const perchR = tree.trunkRadius + 0.65;
    this.playerX = tree.x;
    this.playerZ = tree.z + perchR;
    this.playerY = tree.y + tree.standHeight + 0.1;
    this.audio.playChime(820);
    this.showBanner(
      `Perched in Tree Stand (${tree.standHeight.toFixed(1)}m) — Press [E] to Climb Down`
    );
    this.emitHud();
  }

  private dismountTreeStand(): void {
    if (!this.activeTreeStandId) return;
    const deployed = this.deployedStands.get(this.activeTreeStandId);
    this.activeTreeStandId = null;
    if (deployed) {
      const t = deployed.tree;
      this.playerX = t.x;
      this.playerZ = t.z + t.trunkRadius + 1.6;
      this.playerY = getTerrainHeight(this.playerX, this.playerZ);
    }
    this.isGrounded = true;
    this.verticalVel = 0;
    this.audio.playChime(480);
    this.showBanner('Climbed down from Tree Stand');
    this.emitHud();
  }

  private handlePackStand(): void {
    if (this.activeTreeStandId) {
      this.showBanner('Climb down [E] before packing up your Tree Stand');
      return;
    }
    const nearTree = this.findNearbyTallTree();
    if (!nearTree) return;
    const deployed = this.deployedStands.get(nearTree.id);
    if (!deployed) return;

    this.scene.remove(deployed.mesh);
    this.deployedStands.delete(nearTree.id);
    this.ownedEquipment.tree_stand++;
    this.equippedEquipment.tree_stand = true;
    this.audio.playChime(580);
    this.showBanner('Packed Tree Hunting Stand back into Inventory');
    this.emitHud();
  }

  private handleInteract(): void {
    // 1. Check downed animal harvest first
    const harvestable = this.findNearbyDeadAnimal();
    if (harvestable) {
      this.openHarvestScreen(harvestable);
      return;
    }

    // 2. If perched in tree stand, climb down
    if (this.activeTreeStandId) {
      this.dismountTreeStand();
      return;
    }

    // 3. Check looked-at track
    const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion);
    const inspectRange = 14 * (1 + this.perks.vital_eye * 0.45);
    const trk = this.tracks.findLookedAtTrack(
      this.camera.position,
      dir,
      inspectRange
    );
    if (trk) {
      const node = this.tracks.inspectTrack(trk.node.id);
      if (node) {
        this.audio.playChime(660);
        this.xp += 12;
        this.checkPerkLevelUp();
        this.showBanner(
          `Inspected ${node.type.toUpperCase()} — Press [F] to Pin Trail to Mini-map`
        );
      }
      return;
    }

    // 4. Nearby Tall Tree: Climb existing stand or Mount equipped stand
    const nearTree = this.findNearbyTallTree();
    if (nearTree && !this.isSwimming) {
      if (this.deployedStands.has(nearTree.id)) {
        this.climbTreeStand(nearTree);
        return;
      }
      if (this.ownedEquipment.tree_stand > 0) {
        if (this.equippedEquipment.tree_stand) {
          this.mountTreeStand(nearTree);
        } else {
          this.showBanner('Equip Tree Hunting Stand in Inventory [I] to mount on tree');
        }
        return;
      }
    }

    // 5. Outpost Rest/Shop shortcut
    if (this.isNearOutpost()) {
      this.releasePointerLock();
      this.callbacks.onOpenMenu('rest');
    }
  }

  private handleFocusTrackHotkey(): void {
    const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion);
    const inspectRange = 16 * (1 + this.perks.vital_eye * 0.45);
    const trk = this.tracks.findLookedAtTrack(
      this.camera.position,
      dir,
      inspectRange
    );
    if (!trk) return;

    const res = this.tracks.focusAnimalTracksByTrackId(trk.node.id);
    if (res) {
      this.audio.playChime(res.focused ? 840 : 480);
      this.showBanner(
        res.focused
          ? `Pinned ${res.speciesName} trail on Mini-map (persistent until trophy collected)`
          : `Unpinned ${res.speciesName} trail`
      );
    }
  }

  private findNearbyDeadAnimal(): AnimalEntity | null {
    let best: AnimalEntity | null = null;
    let bestD = 4.2;
    for (const a of this.fauna.animals) {
      if (a.activity !== 'dead' || a.harvested) continue;
      const d = Math.hypot(a.x - this.playerX, a.z - this.playerZ);
      if (d < bestD) {
        bestD = d;
        best = a;
      }
    }
    return best;
  }

  private openHarvestScreen(a: AnimalEntity): void {
    this.pendingHarvestAnimal = a;
    this.releasePointerLock();

    const vitalHit =
      a.lastHitOrgan === 'heart' ||
      a.lastHitOrgan === 'brain' ||
      a.lastHitOrgan === 'lungs' ||
      a.lastHitOrgan === 'spine';
    const quickKillBonus = a.killedByPredator ? 0 : vitalHit ? 140 : 40;
    const score = a.trophyScore + (vitalHit ? 15 : 0);
    const medal: TrophyMedal =
      score >= 135
        ? 'Diamond'
        : score >= 115
          ? 'Gold'
          : score >= 95
            ? 'Silver'
            : 'Bronze';

    const creditsEarned = a.killedByPredator
      ? Math.round(a.config.baseCredits * 0.35)
      : Math.round(a.config.baseCredits * (score / 100) + quickKillBonus);
    const xpEarned = a.killedByPredator ? 35 : 85 + (vitalHit ? 45 : 0);

    const report: HarvestReport = {
      animalId: a.id,
      speciesId: a.speciesId,
      speciesName: a.config.name,
      isMale: a.isMale,
      trophyScore: score,
      medal,
      weightKg: a.weightKg,
      hitOrgan: a.lastHitOrgan,
      weaponName: a.killedByPredator ? 'Predator Kill' : a.lastHitWeapon,
      ammoName: a.killedByPredator ? 'Natural Ecosystem' : a.lastHitAmmo,
      shotDistance: a.lastHitDistance,
      quickKillBonus,
      creditsEarned,
      xpEarned,
      killedByPredator: a.killedByPredator,
    };

    this.callbacks.onHarvestOpened(report);
  }

  public collectHarvest(report: HarvestReport): void {
    this.credits += report.creditsEarned;
    this.xp += report.xpEarned;
    this.harvestCount++;
    this.checkPerkLevelUp();

    // Remove harvested carcass & clear all of its tracks (including focused ones!)
    this.fauna.harvestAnimal(report.animalId, {
      x: this.playerX,
      z: this.playerZ,
    });
    this.tracks.clearTracksForAnimal(report.animalId);
    this.pendingHarvestAnimal = null;
    this.audio.playChime(920);
    this.showBanner(
      `Trophy Collected (+${report.creditsEarned}₡) — Animal tracks cleared`
    );
    this.emitHud();
  }

  private checkPerkLevelUp(): void {
    const required = (this.harvestCount + 1) * 90;
    if (this.xp >= required) {
      this.xp -= required;
      this.perkPoints++;
      this.showBanner('Level Up! +1 Hunting Perk Point available [P]');
    }
  }

  // Shop / Perk / Rest Actions
  public buyWeapon(id: WeaponId): boolean {
    const def = WEAPON_DEFS[id];
    if (this.ownedWeapons.includes(id) || this.credits < def.price) return false;
    this.credits -= def.price;
    this.ownedWeapons.push(id);
    this.selectWeapon(id);
    this.audio.playChime(760);
    this.emitHud();
    return true;
  }

  public buyAmmo(ammoId: AmmoTypeId): boolean {
    const def = AMMO_DEFS[ammoId];
    if (this.credits < def.cost) return false;
    this.credits -= def.cost;
    this.ammoReserve[ammoId] += def.packSize;
    this.audio.playChime(680);
    this.emitHud();
    return true;
  }

  public buyEquipment(id: EquipmentId): boolean {
    const def = EQUIPMENT_DEFS[id];
    const totalOwned =
      this.ownedEquipment[id] + (id === 'tree_stand' ? this.deployedStands.size : 0);
    if (totalOwned >= def.maxOwned || this.credits < def.price) return false;
    this.credits -= def.price;
    this.ownedEquipment[id]++;
    this.equippedEquipment[id] = true;
    this.audio.playChime(780);
    this.showBanner(`Purchased & Equipped ${def.name}`);
    this.emitHud();
    return true;
  }

  public toggleEquipEquipment(id: EquipmentId): void {
    if (this.ownedEquipment[id] <= 0) return;
    this.equippedEquipment[id] = !this.equippedEquipment[id];
    this.audio.playChime(this.equippedEquipment[id] ? 700 : 420);
    this.emitHud();
  }

  public equipAmmo(weaponId: WeaponId, ammoId: AmmoTypeId): void {
    if (!this.ownedWeapons.includes(weaponId)) return;
    const def = WEAPON_DEFS[weaponId];
    if (!def.allowedAmmo.includes(ammoId)) return;
    const cur = this.activeAmmoByWeapon[weaponId];
    if (cur === ammoId) return;
    if (this.ammoReserve[ammoId] <= 0 && this.magAmmo[weaponId] <= 0) return;

    this.ammoReserve[cur] += this.magAmmo[weaponId];
    this.magAmmo[weaponId] = 0;
    this.activeAmmoByWeapon[weaponId] = ammoId;
    const needed = def.magSize;
    const take = Math.min(needed, this.ammoReserve[ammoId]);
    this.magAmmo[weaponId] = take;
    this.ammoReserve[ammoId] -= take;
    this.audio.playChime(620);
    this.emitHud();
  }

  public recallAllStands(): void {
    if (this.deployedStands.size === 0) return;
    if (this.activeTreeStandId) {
      this.dismountTreeStand();
    }
    for (const [, entry] of this.deployedStands) {
      this.scene.remove(entry.mesh);
      this.ownedEquipment.tree_stand++;
    }
    this.deployedStands.clear();
    this.equippedEquipment.tree_stand = this.ownedEquipment.tree_stand > 0;
    this.audio.playChime(600);
    this.showBanner('Recalled all deployed Tree Stands into Inventory');
    this.emitHud();
  }

  public upgradePerk(perkId: PerkId): boolean {
    const def = PERK_DEFS[perkId];
    const cur = this.perks[perkId];
    if (this.perkPoints <= 0 || cur >= def.maxRank) return false;
    this.perkPoints--;
    this.perks[perkId] = cur + 1;
    this.audio.playChime(880);
    this.emitHud();
    return true;
  }

  public restToHour(targetHour: number): void {
    let diff = targetHour - this.timeOfDayHours;
    if (diff <= 0) {
      diff += 24;
      this.dayCount++;
    }
    this.timeOfDayHours = targetHour;
    this.health = 100;
    this.stamina = 1.0;
    // Shift weather slightly on rest
    const roll = Math.random();
    this.weather = roll < 0.25 ? 'rain' : roll < 0.5 ? 'mist' : 'clear';
    this.windAngle = (this.windAngle + (Math.random() - 0.5) * 1.4) % (Math.PI * 2);
    this.audio.playChime(540);
    this.showBanner(
      `Rested until ${String(Math.floor(targetHour)).padStart(2, '0')}:00 — Wildlife routines shifted`
    );
    this.emitHud();
  }

  private isNearOutpost(): boolean {
    return (
      Math.hypot(this.playerX - OUTPOST_POS.x, this.playerZ - OUTPOST_POS.z) < 11.5
    );
  }

  private computeBushConcealment(): boolean {
    for (const b of this.world.bushes) {
      const d = Math.hypot(this.playerX - b.x, this.playerZ - b.z);
      if (d < b.radius) return true;
    }
    return false;
  }

  private loop = (nowMs: number): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.loop);

    const dt = Math.min(0.05, Math.max(0.001, (nowMs - this.lastFrameMs) / 1000));
    this.lastFrameMs = nowMs;

    if (this.isLocked) {
      this.simTime += dt;
      // 24h cycle every ~14 minutes (1 hour = 35s)
      this.timeOfDayHours += dt / 35;
      if (this.timeOfDayHours >= 24) {
        this.timeOfDayHours -= 24;
        this.dayCount++;
      }

      // Weather transitions
      this.weatherTimer -= dt;
      if (this.weatherTimer <= 0) {
        this.weatherTimer = 75 + Math.random() * 65;
        const r = Math.random();
        this.weather = r < 0.28 ? 'rain' : r < 0.55 ? 'mist' : 'clear';
        this.windSpeed =
          this.weather === 'rain' ? 4.8 + Math.random() * 3 : 2.2 + Math.random() * 3;
      }
      this.windAngle += Math.sin(this.simTime * 0.05) * 0.02 * dt;
      this.audio.setRainVolume(this.weather === 'rain' ? 1.0 : 0.0);

      if (this.bannerTimer > 0) {
        this.bannerTimer -= dt;
        if (this.bannerTimer <= 0) this.bannerText = null;
      }
      if (this.hitMarker && this.simTime - this.hitMarker.time > 0.7) {
        this.hitMarker = null;
      }

      this.updatePlayer(dt);
      this.updateWeapons(dt);
    }

    // Stealth physics readout
    const inBush = !this.activeTreeStandId && !this.isSwimming && this.computeBushConcealment();
    const inTreeStand = this.activeTreeStandId !== null;
    const isMoving =
      this.isLocked &&
      (this.keys.has('KeyW') ||
        this.keys.has('KeyS') ||
        this.keys.has('KeyA') ||
        this.keys.has('KeyD'));
    const isSprinting =
      isMoving && this.keys.has('ShiftLeft') && this.stance !== 'prone' && this.stamina > 0.05;

    const stanceVis = this.isSwimming
      ? 0.56
      : this.stance === 'prone'
        ? 0.28
        : this.stance === 'crouching'
          ? 0.58
          : 1.0;
    const speedVis = isSprinting
      ? 1.25
      : isMoving
        ? inBush
          ? 0.88
          : 1.08
        : inBush
          ? 0.65
          : 0.85;
    const brushBonus = inBush
      ? Math.max(0.08, (this.stance === 'crouching' || this.stance === 'prone' ? 0.18 : 0.28) - this.perks.brush_ghost * 0.05)
      : 1.0;
    const cloakBonus = this.equippedEquipment.ghillie_cloak ? (inBush ? 0.6 : 0.72) : 1.0;
    const standBonus = inTreeStand ? 0.55 : 1.0;

    const concealment = inBush
      ? Math.min(0.96, 0.68 + this.perks.brush_ghost * 0.08 + (this.stance !== 'standing' ? 0.14 : 0))
      : inTreeStand
        ? 0.55
        : this.stance === 'prone'
          ? 0.35
          : 0;
    const visibilityLevel = THREE.MathUtils.clamp(
      stanceVis * speedVis * brushBonus * cloakBonus * standBonus,
      0.05,
      1.0
    );

    const softStepMod = Math.max(0.3, 1 - this.perks.soft_step * 0.22);
    const baseNoise = !isMoving
      ? 0.02
      : this.isSwimming
        ? isSprinting
          ? 0.62
          : 0.36
        : inTreeStand
          ? 0.08
          : this.stance === 'prone'
            ? 0.07
            : this.stance === 'crouching'
              ? isSprinting
                ? 0.38
                : 0.18
              : isSprinting
                ? 0.96
                : 0.46;
    const noiseLevel = THREE.MathUtils.clamp(baseNoise * softStepMod, 0.02, 1.0);

    // Update world, fauna, tracks, and ballistics
    const nightLift = this.world.updateEnvironment(
      dt,
      this.simTime,
      this.timeOfDayHours,
      this.weather,
      this.windAngle,
      this.windSpeed,
      new THREE.Vector3(this.playerX, this.playerY, this.playerZ),
      this.camera.position,
      this.scene
    );
    this.ditherMat.uniforms.uNightLift.value = nightLift;

    if (this.isLocked) {
      const showVitals = this.perks.vital_eye > 0 && this.isAiming;
      this.fauna.update(
        dt,
        this.timeOfDayHours,
        this.weather,
        this.windAngle,
        new THREE.Vector3(this.playerX, this.playerY, this.playerZ),
        visibilityLevel,
        noiseLevel,
        inBush,
        inTreeStand,
        this.world.bushes,
        this.perks,
        showVitals,
        (req) => {
          this.tracks.spawnTrack(
            req.animalId,
            req.speciesId,
            req.type,
            req.x,
            req.z,
            req.dirX,
            req.dirZ,
            req.activity,
            this.simTime,
            req.bleedRate
          );
        },
        (msg) => this.showBanner(msg, 5.0)
      );

      this.tracks.update(this.simTime, this.simTime);

      // Discover nearby Need Zones
      for (const z of this.needZones) {
        if (!z.discovered && Math.hypot(z.x - this.playerX, z.z - this.playerZ) < z.radius + 14) {
          z.discovered = true;
          this.xp += 20;
          this.checkPerkLevelUp();
          this.audio.playChime(720);
          this.showBanner(`Discovered Zone: ${z.label}`);
        }
      }

      // Ballistics collision
      this.ballistics.update(
        dt,
        this.windAngle,
        this.windSpeed,
        this.fauna.getRaycastTargets(),
        (hit) => {
          const res = this.fauna.applyDamage(
            hit.animalId,
            hit.organ,
            hit.damage,
            hit.bleed,
            hit.penetration,
            hit.weaponName,
            hit.ammoName,
            hit.distance
          );
          const isVital =
            hit.organ === 'heart' ||
            hit.organ === 'brain' ||
            hit.organ === 'lungs' ||
            hit.organ === 'spine';
          this.audio.playVitalHit(isVital);
          this.hitMarker = { organ: hit.organ, time: this.simTime };
          this.showBanner(
            res.diedNow
              ? `Clean Takedown! (${hit.organ.toUpperCase()} hit at ${Math.round(hit.distance)}m)`
              : `Hit ${hit.organ.toUpperCase()} at ${Math.round(hit.distance)}m — Track blood trail!`
          );
        }
      );
    }

    // Render 3D scene -> offscreen target -> PS2/PS3 Light Dithering quad -> Screen!
    this.renderer.setRenderTarget(this.renderTarget);
    this.renderer.render(this.scene, this.camera);
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.postScene, this.postCamera);

    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.08) {
      this.hudEmitAccum = 0;
      this.emitHud(inBush, concealment, visibilityLevel, noiseLevel, isSprinting, isMoving);
    }
  };

  private updatePlayer(dt: number): void {
    const fwd = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const moveDir = new THREE.Vector3();

    if (this.keys.has('KeyW')) moveDir.add(fwd);
    if (this.keys.has('KeyS')) moveDir.sub(fwd);
    if (this.keys.has('KeyD')) moveDir.add(right);
    if (this.keys.has('KeyA')) moveDir.sub(right);

    const moving = moveDir.lengthSq() > 0.001;
    if (moving) moveDir.normalize();

    const wantSprint = this.keys.has('ShiftLeft') && this.stance !== 'prone' && moving;
    if (wantSprint && this.stamina > 0.02) {
      this.stamina = Math.max(0, this.stamina - dt * 0.22);
    } else {
      this.stamina = Math.min(1, this.stamina + dt * 0.16);
    }
    const sprinting = wantSprint && this.stamina > 0.04;

    const currentGround = getTerrainHeight(this.playerX, this.playerZ);
    this.waterDepth = Math.max(0, WATER_LEVEL - currentGround);
    this.isSwimming = !this.activeTreeStandId && this.waterDepth > 0.78;
    if (this.isSwimming && this.stance === 'prone') {
      this.stance = 'standing';
    }

    if (this.activeTreeStandId) {
      const deployed = this.deployedStands.get(this.activeTreeStandId);
      if (deployed) {
        const tree = deployed.tree;
        const platRadius = Math.max(1.85, tree.trunkRadius + 1.25);
        if (moving) {
          const candX = this.playerX + moveDir.x * 2.2 * dt;
          const candZ = this.playerZ + moveDir.z * 2.2 * dt;
          const dx = candX - tree.x;
          const dz = candZ - tree.z;
          const d = Math.hypot(dx, dz);
          if (d >= tree.trunkRadius + 0.28 && d <= platRadius - 0.25) {
            this.playerX = candX;
            this.playerZ = candZ;
          }
        }
        this.playerY = tree.y + tree.standHeight + 0.1;
        this.isGrounded = true;
        this.verticalVel = 0;
      } else {
        this.activeTreeStandId = null;
      }
    } else {
      const wading = !this.isSwimming && this.waterDepth > 0.12;
      let speed = 0;
      if (moving) {
        if (this.isSwimming) {
          speed = sprinting ? 6.2 : 4.1;
        } else if (this.stance === 'prone') {
          speed = 1.65;
        } else if (this.stance === 'crouching') {
          speed = sprinting ? 4.9 : 3.0;
        } else {
          speed = sprinting ? 9.2 : 5.2;
        }
        if (wading) speed *= 0.82;
      }

      let nextX = THREE.MathUtils.clamp(
        this.playerX + moveDir.x * speed * dt,
        -PLAYABLE_LIMIT,
        PLAYABLE_LIMIT
      );
      let nextZ = THREE.MathUtils.clamp(
        this.playerZ + moveDir.z * speed * dt,
        -PLAYABLE_LIMIT,
        PLAYABLE_LIMIT
      );

      // Gentle trunk collision against tall trees on the ground
      for (const tree of this.world.trees) {
        const dx = nextX - tree.x;
        const dz = nextZ - tree.z;
        const minD = tree.trunkRadius + 0.42;
        const dSq = dx * dx + dz * dz;
        if (dSq < minD * minD && dSq > 0.0001) {
          const d = Math.sqrt(dSq);
          nextX = tree.x + (dx / d) * minD;
          nextZ = tree.z + (dz / d) * minD;
        }
      }

      this.playerX = nextX;
      this.playerZ = nextZ;

      const groundY = getTerrainHeight(this.playerX, this.playerZ);
      this.waterDepth = Math.max(0, WATER_LEVEL - groundY);
      this.isSwimming = this.waterDepth > 0.78;

      if (this.isSwimming) {
        // Buoyant water-surface swimming physics
        const swimSurfaceY = WATER_LEVEL - 1.16;
        const buoyancyAccel = (swimSurfaceY - this.playerY) * 14.0;
        this.verticalVel = (this.verticalVel + buoyancyAccel * dt) * Math.exp(-5.0 * dt);
        this.playerY += this.verticalVel * dt;
        if (this.playerY < groundY) {
          this.playerY = groundY;
          this.verticalVel = Math.max(0, this.verticalVel);
        }
        this.isGrounded = false;
      } else if (!this.isGrounded) {
        this.verticalVel -= 18.0 * dt;
        this.playerY += this.verticalVel * dt;
        if (this.playerY <= groundY) {
          this.playerY = groundY;
          this.verticalVel = 0;
          this.isGrounded = true;
        }
      } else {
        this.playerY = groundY;
      }
    }

    // Stance eye height transition
    const targetEye = this.isSwimming
      ? 1.56
      : this.stance === 'prone'
        ? 0.42
        : this.stance === 'crouching'
          ? 1.05
          : 1.72;
    this.eyeHeight = THREE.MathUtils.lerp(this.eyeHeight, targetEye, Math.min(1, dt * 11));

    // Footstep / swim stroke sound & subtle headbob
    let bobY = 0;
    if (this.isSwimming) {
      bobY = Math.sin(this.simTime * (moving ? 5.5 : 2.2)) * (moving ? 0.055 : 0.025);
      if (moving) {
        this.footstepTimer -= dt * 1.4;
        if (this.footstepTimer <= 0) {
          this.footstepTimer = 0.58;
          this.audio.playFootstep(0.05);
        }
      }
    } else if (moving && this.isGrounded && !this.activeTreeStandId) {
      const stepSpeed =
        this.stance === 'prone' ? 1.65 : this.stance === 'crouching' ? 3.5 : sprinting ? 9.2 : 5.2;
      this.footstepTimer -= dt * (stepSpeed / 3.4);
      bobY =
        Math.sin(this.simTime * (sprinting ? 14 : 9)) *
        (this.stance === 'prone' ? 0.015 : 0.035);
      if (this.footstepTimer <= 0) {
        this.footstepTimer = 0.65;
        this.audio.playFootstep(
          this.stance === 'prone' ? 0.02 : this.stance === 'crouching' ? 0.04 : 0.08
        );
      }
    }

    // Subtle optic sway reduced by Steady Breath perk
    const swayMod = Math.max(0.1, 1 - this.perks.steady_breath * 0.45);
    const swayAmt = this.isAiming ? 0.0018 * swayMod : 0;
    const swayX = Math.sin(this.simTime * 1.4) * swayAmt;
    const swayY = Math.cos(this.simTime * 2.1) * swayAmt;

    this.camera.position.set(
      this.playerX,
      this.playerY + this.eyeHeight + bobY,
      this.playerZ
    );
    this.camera.rotation.set(this.pitch + swayY, this.yaw + swayX, 0, 'YXZ');
  }

  private updateWeapons(dt: number): void {
    if (this.fireCooldown > 0) this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    if (this.isReloading && this.activeWeaponId) {
      this.reloadTimer -= dt;
      if (this.reloadTimer <= 0) {
        this.isReloading = false;
        const def = WEAPON_DEFS[this.activeWeaponId];
        const ammoId = this.activeAmmoByWeapon[this.activeWeaponId];
        const needed = def.magSize - this.magAmmo[this.activeWeaponId];
        const take = Math.min(needed, this.ammoReserve[ammoId]);
        this.magAmmo[this.activeWeaponId] += take;
        this.ammoReserve[ammoId] -= take;
      }
    }

    this.recoilKick = THREE.MathUtils.lerp(this.recoilKick, 0, Math.min(1, dt * 12));

    const def = this.activeWeaponId ? WEAPON_DEFS[this.activeWeaponId] : null;
    const targetFov = this.isAiming && def ? def.adsFov : 72;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, Math.min(1, dt * 12));
      this.camera.updateProjectionMatrix();
    }

    const hideViewmodel =
      !this.activeWeaponId ||
      this.isSwimming ||
      (this.isAiming && !!def?.hasScopeOverlay);
    this.weaponMount.visible = !hideViewmodel;

    const targetX = this.isAiming ? 0.0 : 0.23;
    const targetY = this.isAiming ? -0.11 : -0.2;
    const targetZ = (this.isAiming ? -0.24 : -0.34) + this.recoilKick;
    this.weaponMount.position.lerp(new THREE.Vector3(targetX, targetY, targetZ), Math.min(1, dt * 14));
  }

  private findSpottedAnimal(): HUDState['spotTarget'] {
    if (!this.isAiming) return null;
    const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion);
    this.spotRaycaster.set(this.camera.position, dir);
    this.spotRaycaster.far = 360;
    const hits = this.spotRaycaster.intersectObjects(
      this.fauna.getRaycastTargets(),
      false
    );
    if (hits.length === 0) return null;
    const id = hits[0].object.userData?.animalId as string | undefined;
    if (!id) return null;
    const a = this.fauna.getById(id);
    if (!a) return null;
    return {
      speciesName: a.config.name,
      activity: a.activity,
      distance: Math.round(hits[0].distance),
      healthPct: Math.round((a.health / a.maxHealth) * 100),
      vitalHint: this.perks.vital_eye > 0,
    };
  }

  private emitHud(
    inBush = false,
    concealment = 0,
    visibilityLevel = 0.7,
    noiseLevel = 0.02,
    isSprinting = false,
    isMoving = false
  ): void {
    const camDir = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion);
    const inspectRange = 14 * (1 + this.perks.vital_eye * 0.45);
    const trk = this.tracks.findLookedAtTrack(
      this.camera.position,
      camDir,
      inspectRange
    );
    const deadAnimal = this.findNearbyDeadAnimal();

    const activeDef = this.activeWeaponId ? WEAPON_DEFS[this.activeWeaponId] : null;
    const activeAmmo = this.activeWeaponId
      ? this.activeAmmoByWeapon[this.activeWeaponId]
      : 'soft_point';
    const deployedStand = this.activeTreeStandId
      ? this.deployedStands.get(this.activeTreeStandId)
      : undefined;

    this.callbacks.onHudUpdate({
      isLocked: this.isLocked,
      playerX: this.playerX,
      playerY: this.playerY,
      playerZ: this.playerZ,
      yaw: this.yaw,
      stance: this.stance,
      isSprinting,
      isMoving,
      isSwimming: this.isSwimming,
      waterDepth: this.waterDepth,
      inBush,
      inTreeStand: this.activeTreeStandId !== null,
      treeStandHeight: deployedStand ? deployedStand.tree.standHeight : 0,
      concealment,
      visibilityLevel,
      noiseLevel,
      stamina: this.stamina,
      health: this.health,
      timeOfDayHours: this.timeOfDayHours,
      dayCount: this.dayCount,
      weather: this.weather,
      windAngle: this.windAngle,
      windSpeed: this.windSpeed,
      activeWeaponId: this.activeWeaponId,
      activeAmmoId: activeAmmo,
      ammoInMag: this.activeWeaponId ? this.magAmmo[this.activeWeaponId] : 0,
      magSize: activeDef ? activeDef.magSize : 0,
      ammoReserve: { ...this.ammoReserve },
      ownedWeapons: [...this.ownedWeapons],
      activeAmmoByWeapon: { ...this.activeAmmoByWeapon },
      ownedEquipment: { ...this.ownedEquipment },
      equippedEquipment: { ...this.equippedEquipment },
      deployedStandCount: this.deployedStands.size,
      isAiming: this.isAiming,
      isReloading: this.isReloading,
      spotTarget: this.findSpottedAnimal(),
      trackPrompt: this.tracks.buildPrompt(trk, this.simTime),
      treePrompt: this.getTreeStandPrompt(),
      harvestPrompt: deadAnimal
        ? { animalId: deadAnimal.id, speciesName: deadAnimal.config.name }
        : null,
      nearOutpost: this.isNearOutpost(),
      outpostPos: OUTPOST_POS,
      focusedAnimalId: this.tracks.getFocusedAnimalId(),
      focusedSpeciesName: this.tracks.getFocusedSpeciesName(),
      minimapTracks: this.tracks.getMinimapTracks(this.playerX, this.playerZ),
      minimapZones: this.needZones.map((z) => ({
        x: z.x,
        z: z.z,
        type: z.type,
        label: z.label,
        discovered: z.discovered,
      })),
      minimapStands: Array.from(this.deployedStands.values()).map((s) => ({
        x: s.tree.x,
        z: s.tree.z,
      })),
      credits: this.credits,
      xp: this.xp,
      perkPoints: this.perkPoints,
      perks: { ...this.perks },
      harvestCount: this.harvestCount,
      recentBanner: this.bannerText,
      hitMarker: this.hitMarker,
    });
  }
}
