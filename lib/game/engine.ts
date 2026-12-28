import * as THREE from 'three';
import { AnimalEntity, FaunaManager } from './animals';
import { SoundSynth } from './audio';
import {
  AMMO_DEFS,
  ATTACHMENT_DEFS,
  createDefaultWeaponAttachments,
  DEFAULT_OWNED_ATTACHMENTS,
  EQUIPMENT_DEFS,
  getEffectiveWeaponStats,
  isValidToolbarItemId,
  OUTPOST_POS,
  PERK_DEFS,
  PLAYABLE_LIMIT,
  RENDER_FAR_DISTANCE,
  STOCK_WEAPON_ATTACHMENTS,
  TOOLBAR_ITEM_META,
  WEAPON_DEFS,
} from './config';
import {
  applyDeadzone,
  CLEAN_DEFAULT_GAMEPAD_BINDINGS,
  GamepadAction,
  GamepadBindings,
  getFirstConnectedGamepad,
  isGamepadButtonDown,
} from './gamepad';
import { createDitherPostMaterial } from './shaders';
import { createNeedZones, getTerrainHeight, WATER_LEVEL } from './terrain';
import { TrackManager } from './tracking';
import {
  AmmoTypeId,
  AttachmentId,
  AttachmentSlot,
  AudioSettings,
  CROSSHAIR_OPTIONS,
  CrosshairStyle,
  DEFAULT_AUDIO_SETTINGS,
  DEFAULT_KEYBINDINGS,
  DEFAULT_TOOLBAR_SLOTS,
  EquipmentId,
  GameSettings,
  HarvestReport,
  HUDState,
  KeybindAction,
  Keybindings,
  LETHALITY_DISPLAY_NAMES,
  NeedZone,
  ORGAN_DISPLAY_NAMES,
  PerkId,
  ResolutionPreset,
  SaveGameData,
  SaveSummary,
  SCOPE_RETICLE_OPTIONS,
  ScopeReticleStyle,
  SpeciesId,
  Stance,
  TOOLBAR_SLOT_COUNT,
  ToolbarItemId,
  TreeStandPrompt,
  TrophyMedal,
  VitalOrgan,
  WeaponAttachmentsState,
  WeaponId,
  WeatherType,
  WoundLethality,
} from './types';
import {
  BallisticsSystem,
  buildWeaponViewModels,
  syncWeaponAttachmentVisuals,
  updateBowDrawAnimation,
  updateWeaponReloadAnimation,
} from './weapons';
import {
  AlienWorld,
  buildAlienWorld,
  createTreeStandMesh,
  getTreeStalkRadius,
  getTreeStandMetrics,
  TallTree,
} from './world';

const RESOLUTION_SCALES: Record<ResolutionPreset, number> = {
  retro: 0.65,
  balanced: 0.85,
  native: 1.0,
  high: 1.35,
};

const SETTINGS_STORAGE_KEY = 'xeno_reserve_settings_v1';
const SAVE_STORAGE_KEY = 'xeno_reserve_save_v1';

export interface EngineCallbacks {
  onHudUpdate: (hud: HUDState) => void;
  onHarvestOpened: (report: HarvestReport) => void;
  onOpenMenu: (
    menu:
      | 'maps'
      | 'shop'
      | 'perks'
      | 'rest'
      | 'inventory'
      | 'settings'
      | 'pause'
      | 'field_inventory'
      | 'field_map'
      | null
  ) => void;
  onSaveChanged?: (summary: SaveSummary | null) => void;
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
  private muzzleFlashGroup = new THREE.Group();
  private muzzleFlashLight = new THREE.PointLight(0xffb454, 0, 14, 2);
  private muzzleFlashTimer = 0;

  // Player state (spawn near the campfire inside the fenced Outpost Camp)
  private playerX = OUTPOST_POS.x + 1.85;
  private playerY = 0;
  private playerZ = OUTPOST_POS.z + 5.25;
  private verticalVel = 0;
  private isGrounded = true;
  private yaw = -0.5;
  private pitch = 0;
  private stance: Stance = 'standing';
  private eyeHeight = 1.72;
  private stamina = 100;
  private health = 100;
  private footstepTimer = 0;
  private isSwimming = false;
  private waterDepth = 0;
  private activeTreeStandId: string | null = null;
  private isSeatedInChair = false;

  // Input state
  private keys = new Set<string>();
  private isLocked = false;
  private isAiming = false;
  private isHoldingBreath = false;
  private scopeZoomHigh = false; // false = 6x (24° FOV), true = 10x (14° FOV)
  private fireCooldown = 0;
  private isReloading = false;
  private reloadTimer = 0;
  private reloadDuration = 1.0;
  private recoilKick = 0;
  private recoilPitch = 0;
  private recoilYaw = 0;
  private recoilRotX = 0;

  // World simulation
  private simTime = 0;
  private timeOfDayHours = 6.2; // Start at luminous alien dawn!
  private dayCount = 1;
  private weather: WeatherType = 'clear';
  private weatherTimer = 95;
  private thunderTimer = 14;
  private windAngle = 0.65;
  private windSpeed = 3.2;
  private shadowFrameCounter = 0;

  // Progression & Inventory
  private credits = 450;
  private xp = 0;
  private perkPoints = 1;
  private harvestCount = 0;
  private discoveredSpecies = new Set<SpeciesId>();
  private ownedWeapons: WeaponId[] = ['viper7', 'binoculars'];
  private activeWeaponId: WeaponId | null = 'viper7';
  private toolbarSlots: (ToolbarItemId | null)[] = [...DEFAULT_TOOLBAR_SLOTS];
  private ownedAttachments: AttachmentId[] = [...DEFAULT_OWNED_ATTACHMENTS];
  private weaponAttachments: WeaponAttachmentsState = createDefaultWeaponAttachments();
  private isDrawingBow = false;
  private bowDrawProgress = 0;
  private ownedEquipment: Record<EquipmentId, number> = {
    tree_stand: 0,
    ghillie_cloak: 0,
  };
  private equippedEquipment: Record<EquipmentId, boolean> = {
    tree_stand: false,
    ghillie_cloak: false,
  };
  private deployedStands = new Map<
    string,
    { tree: TallTree; standHeight: number; trunkRadius: number; mesh: THREE.Group }
  >();
  private treeStandInHand = false;
  private standPreviewGroup: THREE.Group | null = null;
  private standPreviewKey = '';
  private standPreviewTarget: {
    tree: TallTree;
    standHeight: number;
    trunkRadius: number;
  } | null = null;
  private standPlacementIssue: 'cap' | 'occupied' | null = null;
  private placementRaycaster = new THREE.Raycaster();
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
    optic_telemetry: 0,
    endurance_reserve: 0,
    bow_mastery: 0,
  };

  private bannerText: string | null = null;
  private bannerTimer = 0;
  private hitMarker: { organ: VitalOrgan; lethality: WoundLethality; time: number } | null = null;
  private pendingHarvestAnimal: AnimalEntity | null = null;
  private settings: GameSettings = {
    resolutionPreset: 'native',
    renderScale: 1.0,
    cameraSensitivity: 1.0,
    gamepadSensitivity: 1.0,
    crosshairStyle: 'retro_cross',
    scopeReticleStyle: 'ballistic_grid',
    audio: { ...DEFAULT_AUDIO_SETTINGS },
    keybindings: { ...DEFAULT_KEYBINDINGS },
    gamepadBindings: { ...CLEAN_DEFAULT_GAMEPAD_BINDINGS },
  };
  private gamepadMoveX = 0;
  private gamepadMoveY = 0;
  private gamepadSprintHeld = false;
  private gamepadAimActive = false;
  private gamepadFireHeld = false;
  private prevGamepadButtons: boolean[] = [];
  private connectedPadName: string | null = null;

  private rafId = 0;
  private lastFrameMs = 0;
  private hudEmitAccum = 0;
  private disposed = false;
  private inReserve = false;
  private menuOpen = true;
  private intentionalMenuUnlock = false;
  private lastBlurTime = 0;
  private autoSaveTimer = 25;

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
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;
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
    syncWeaponAttachmentVisuals(this.viewModels, this.weaponAttachments);
    this.camera.add(this.weaponMount);
    for (const key of Object.keys(this.viewModels) as WeaponId[]) {
      this.viewModels[key].visible = key === this.activeWeaponId;
      this.weaponMount.add(this.viewModels[key]);
    }

    // Dynamic 3D Muzzle Flash (incandescent core + crossed star flare + forward cone + transient light)
    const flashCoreMat = new THREE.MeshBasicMaterial({
      color: 0xfff7d6,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const flashFlareMat = new THREE.MeshBasicMaterial({
      color: 0xffa63a,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const flashCore = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), flashCoreMat);
    this.muzzleFlashGroup.add(flashCore);
    const flashCone = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.28, 7), flashFlareMat);
    flashCone.rotation.x = -Math.PI / 2;
    flashCone.position.z = -0.14;
    this.muzzleFlashGroup.add(flashCone);
    for (let i = 0; i < 3; i++) {
      const fin = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.065), flashFlareMat);
      fin.rotation.z = (i * Math.PI) / 3;
      this.muzzleFlashGroup.add(fin);
    }
    this.muzzleFlashGroup.visible = false;
    this.weaponMount.add(this.muzzleFlashGroup);
    this.muzzleFlashLight.position.set(0.06, -0.04, -0.95);
    this.camera.add(this.muzzleFlashLight);

    // Snap player exactly to terrain at spawn, or auto-load prior expedition save
    this.playerY = getTerrainHeight(this.playerX, this.playerZ);
    const loadedExisting = this.loadGame(true);

    this.bindEvents();
    this.showBanner(
      loadedExisting
        ? `Restored Saved Expedition — Day ${this.dayCount} (${this.credits}₡)`
        : 'Welcome to Pandora Reserve — Inspect tracks [E] & Pin with [F]'
    );
    this.emitHud();
    this.lastFrameMs = performance.now();
    this.loop(this.lastFrameMs);
  }

  private showBanner(msg: string, duration = 4.2): void {
    this.bannerText = msg;
    this.bannerTimer = duration;
  }

  public setReserveState(inReserve: boolean, menuOpen: boolean): void {
    const wasInReserve = this.inReserve;
    const wasMenuOpen = this.menuOpen;
    this.inReserve = inReserve;
    this.menuOpen = menuOpen;
    if (menuOpen) {
      this.keys.clear();
      this.isAiming = false;
      if (wasInReserve && !wasMenuOpen) {
        this.saveGame(true);
      }
    }
    if (wasInReserve && !inReserve) {
      this.saveGame(true);
    }
  }

  public requestPointerLock(): void {
    this.audio.initRainLoop();
    try {
      const maybePromise = this.renderer.domElement.requestPointerLock() as unknown;
      if (
        maybePromise &&
        typeof (maybePromise as Promise<void>).catch === 'function'
      ) {
        (maybePromise as Promise<void>).catch(() => {
          // Ignore browser pointer-lock cooldown rejections (click canvas resumes look)
        });
      }
    } catch {
      // Ignore browser pointer-lock errors
    }
  }

  public releasePointerLock(): void {
    this.intentionalMenuUnlock = true;
    if (document.pointerLockElement) {
      document.exitPointerLock();
    }
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.onResize);
    window.addEventListener('blur', this.onWindowBlur);
    window.addEventListener('beforeunload', this.onBeforeUnload);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('wheel', this.onWheel, { passive: true });
    window.addEventListener('contextmenu', this.onContextMenu);
    window.addEventListener('gamepadconnected', this.onGamepadConnected);
    window.addEventListener('gamepaddisconnected', this.onGamepadDisconnected);
    this.renderer.domElement.addEventListener('click', this.onCanvasClick);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
  }

  public dispose(): void {
    if (this.inReserve) {
      this.saveGame(true);
    }
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('blur', this.onWindowBlur);
    window.removeEventListener('beforeunload', this.onBeforeUnload);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('wheel', this.onWheel);
    window.removeEventListener('contextmenu', this.onContextMenu);
    window.removeEventListener('gamepadconnected', this.onGamepadConnected);
    window.removeEventListener('gamepaddisconnected', this.onGamepadDisconnected);
    this.renderer.domElement.removeEventListener('click', this.onCanvasClick);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    this.renderTarget.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }

  private onWindowBlur = (): void => {
    this.lastBlurTime = performance.now();
    this.keys.clear();
  };

  private onBeforeUnload = (): void => {
    if (this.inReserve || this.harvestCount > 0 || this.credits !== 450) {
      this.saveGame(true);
    }
  };

  public getSaveSummary(): SaveSummary | null {
    try {
      const raw = window.localStorage.getItem(SAVE_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as Partial<SaveGameData>;
      if (parsed.version !== 1 || typeof parsed.savedAt !== 'number') return null;
      return {
        savedAt: parsed.savedAt,
        dayCount: typeof parsed.dayCount === 'number' ? parsed.dayCount : 1,
        timeOfDayHours: typeof parsed.timeOfDayHours === 'number' ? parsed.timeOfDayHours : 6.2,
        credits: typeof parsed.credits === 'number' ? parsed.credits : 450,
        harvestCount: typeof parsed.harvestCount === 'number' ? parsed.harvestCount : 0,
        perkPoints: typeof parsed.perkPoints === 'number' ? parsed.perkPoints : 0,
        deployedStands: Array.isArray(parsed.deployedStandTreeIds)
          ? parsed.deployedStandTreeIds.length
          : 0,
        discoveredZones: Array.isArray(parsed.discoveredZoneIds)
          ? parsed.discoveredZoneIds.length
          : 0,
      };
    } catch {
      return null;
    }
  }

  public fastTravelToCamp(): void {
    this.activeTreeStandId = null;
    this.isSeatedInChair = false;
    this.isSwimming = false;
    this.isAiming = false;
    this.isHoldingBreath = false;
    this.verticalVel = 0;
    this.playerX = OUTPOST_POS.x;
    this.playerZ = OUTPOST_POS.z;
    this.playerY = getTerrainHeight(this.playerX, this.playerZ);
    // Face directly toward the tent doorway so the player looks straight out
    const dx = this.world.tentDoorPos.x - OUTPOST_POS.x;
    const dz = this.world.tentDoorPos.z - OUTPOST_POS.z;
    this.yaw = Math.atan2(-dx, -dz);
    this.pitch = 0;
    this.world.setTentFlapsOpen(true);
    this.isGrounded = true;
    this.audio.playChime(620);
    this.showBanner('Fast Traveled to Outpost Camp', 2.4);
    this.saveGame(true);
    this.emitHud();
  }

  public saveGame(silent = false): SaveSummary | null {
    const discoveredZoneIds = this.needZones
      .filter((z) => z.discovered)
      .map((z) => z.id);
    const deployedStandTreeIds = Array.from(this.deployedStands.keys());
    const data: SaveGameData = {
      version: 1,
      savedAt: Date.now(),
      dayCount: this.dayCount,
      timeOfDayHours: this.timeOfDayHours,
      credits: this.credits,
      harvestCount: this.harvestCount,
      perkPoints: this.perkPoints,
      deployedStands: deployedStandTreeIds.length,
      discoveredZones: discoveredZoneIds.length,
      playerX: this.playerX,
      playerY: this.playerY,
      playerZ: this.playerZ,
      yaw: this.yaw,
      pitch: this.pitch,
      stance: this.stance,
      health: this.health,
      stamina: this.stamina,
      isSeatedInChair: this.isSeatedInChair,
      tentFlapsOpen: this.world.isTentFlapsOpen(),
      weather: this.weather,
      windAngle: this.windAngle,
      windSpeed: this.windSpeed,
      xp: this.xp,
      ownedWeapons: [...this.ownedWeapons],
      activeWeaponId: this.activeWeaponId,
      toolbarSlots: [...this.toolbarSlots],
      ownedAttachments: [...this.ownedAttachments],
      weaponAttachments: {
        viper7: { ...this.weaponAttachments.viper7 },
        solstice_bow: { ...this.weaponAttachments.solstice_bow },
        thumper_carbine: { ...this.weaponAttachments.thumper_carbine },
        obsidian_magnum: { ...this.weaponAttachments.obsidian_magnum },
        binoculars: { ...this.weaponAttachments.binoculars },
      },
      ownedEquipment: { ...this.ownedEquipment },
      equippedEquipment: { ...this.equippedEquipment },
      deployedStandTreeIds,
      deployedStandsData: Array.from(this.deployedStands.values()).map((s) => ({
        treeId: s.tree.id,
        standHeight: s.standHeight,
        trunkRadius: s.trunkRadius,
      })),
      activeTreeStandId: this.activeTreeStandId,
      activeAmmoByWeapon: { ...this.activeAmmoByWeapon },
      magAmmo: { ...this.magAmmo },
      ammoReserve: { ...this.ammoReserve },
      perks: { ...this.perks },
      discoveredZoneIds,
      discoveredSpecies: Array.from(this.discoveredSpecies),
    };

    try {
      window.localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(data));
      const summary: SaveSummary = {
        savedAt: data.savedAt,
        dayCount: data.dayCount,
        timeOfDayHours: data.timeOfDayHours,
        credits: data.credits,
        harvestCount: data.harvestCount,
        perkPoints: data.perkPoints,
        deployedStands: data.deployedStands,
        discoveredZones: data.discoveredZones,
      };
      this.callbacks.onSaveChanged?.(summary);
      if (!silent) {
        this.audio.playChime(780);
        this.showBanner(`Expedition Saved (Day ${data.dayCount} • ${data.credits}₡)`);
      }
      return summary;
    } catch {
      return null;
    }
  }

  public loadGame(silent = false): boolean {
    try {
      const raw = window.localStorage.getItem(SAVE_STORAGE_KEY);
      if (!raw) return false;
      const d = JSON.parse(raw) as Partial<SaveGameData>;
      if (d.version !== 1) return false;

      if (typeof d.playerX === 'number' && typeof d.playerZ === 'number') {
        this.playerX = THREE.MathUtils.clamp(d.playerX, -PLAYABLE_LIMIT, PLAYABLE_LIMIT);
        this.playerZ = THREE.MathUtils.clamp(d.playerZ, -PLAYABLE_LIMIT, PLAYABLE_LIMIT);
      }
      this.playerY =
        typeof d.playerY === 'number'
          ? d.playerY
          : getTerrainHeight(this.playerX, this.playerZ);
      this.verticalVel = 0;
      this.isGrounded = true;
      if (typeof d.yaw === 'number') this.yaw = d.yaw;
      if (typeof d.pitch === 'number') this.pitch = THREE.MathUtils.clamp(d.pitch, -1.42, 1.42);
      if (d.stance === 'standing' || d.stance === 'crouching' || d.stance === 'prone') {
        this.stance = d.stance;
      }
      if (typeof d.health === 'number') this.health = THREE.MathUtils.clamp(d.health, 1, 100);
      if (typeof d.stamina === 'number') {
        // Auto-migrate legacy 0..1 saves to 0..100+ scale
        const rawStamina = d.stamina <= 1.0 ? d.stamina * 100 : d.stamina;
        this.stamina = THREE.MathUtils.clamp(rawStamina, 0, this.getMaxStamina());
      }
      this.isSeatedInChair = Boolean(d.isSeatedInChair);
      this.world.setTentFlapsOpen(Boolean(d.tentFlapsOpen));

      if (typeof d.timeOfDayHours === 'number') this.timeOfDayHours = d.timeOfDayHours;
      if (typeof d.dayCount === 'number') this.dayCount = Math.max(1, d.dayCount);
      if (
        d.weather === 'clear' ||
        d.weather === 'mist' ||
        d.weather === 'rain' ||
        d.weather === 'heavy_rain'
      ) {
        this.weather = d.weather;
      }
      if (typeof d.windAngle === 'number') this.windAngle = d.windAngle;
      if (typeof d.windSpeed === 'number') this.windSpeed = d.windSpeed;

      if (typeof d.credits === 'number') this.credits = Math.max(0, d.credits);
      if (typeof d.xp === 'number') this.xp = Math.max(0, d.xp);
      if (typeof d.perkPoints === 'number') this.perkPoints = Math.max(0, d.perkPoints);
      if (typeof d.harvestCount === 'number') this.harvestCount = Math.max(0, d.harvestCount);
      this.discoveredSpecies.clear();
      if (Array.isArray(d.discoveredSpecies)) {
        for (const sp of d.discoveredSpecies) {
          this.discoveredSpecies.add(sp);
        }
      }

      if (Array.isArray(d.ownedWeapons) && d.ownedWeapons.length > 0) {
        this.ownedWeapons = d.ownedWeapons.filter((w) => w in WEAPON_DEFS);
      }
      if (Array.isArray(d.ownedAttachments)) {
        this.ownedAttachments = d.ownedAttachments.filter((a) => a in ATTACHMENT_DEFS);
      }
      if (d.weaponAttachments) {
        const base = createDefaultWeaponAttachments();
        for (const wid of Object.keys(base) as WeaponId[]) {
          if (d.weaponAttachments[wid]) {
            base[wid] = { ...base[wid], ...d.weaponAttachments[wid] };
          }
        }
        this.weaponAttachments = base;
      }
      syncWeaponAttachmentVisuals(this.viewModels, this.weaponAttachments);
      if (d.ownedEquipment) {
        this.ownedEquipment = { ...this.ownedEquipment, ...d.ownedEquipment };
      }
      if (d.equippedEquipment) {
        this.equippedEquipment = { ...this.equippedEquipment, ...d.equippedEquipment };
      }
      if (d.activeAmmoByWeapon) {
        this.activeAmmoByWeapon = { ...this.activeAmmoByWeapon, ...d.activeAmmoByWeapon };
      }
      if (d.magAmmo) {
        this.magAmmo = { ...this.magAmmo, ...d.magAmmo };
      }
      if (d.ammoReserve) {
        this.ammoReserve = { ...this.ammoReserve, ...d.ammoReserve };
      }
      if (d.perks) {
        this.perks = { ...this.perks, ...d.perks };
      }

      // Restore deployed hunting stands cleanly onto world trees (preserving placed stalk heights)
      for (const [, entry] of this.deployedStands) {
        this.scene.remove(entry.mesh);
      }
      this.deployedStands.clear();
      const standRecords =
        Array.isArray(d.deployedStandsData) && d.deployedStandsData.length > 0
          ? d.deployedStandsData
          : Array.isArray(d.deployedStandTreeIds)
            ? d.deployedStandTreeIds.map((treeId) => ({ treeId, standHeight: -1, trunkRadius: -1 }))
            : [];
      for (const rec of standRecords) {
        const tree = this.world.trees.find((t) => t.id === rec.treeId);
        if (tree) {
          const standH =
            rec.standHeight >= 1.4 && rec.standHeight <= tree.maxStalkHeight
              ? rec.standHeight
              : tree.standHeight;
          const trunkR =
            rec.trunkRadius > 0.2 ? rec.trunkRadius : getTreeStalkRadius(tree, standH);
          const mesh = createTreeStandMesh(tree, {
            height: standH,
            trunkRadiusAtHeight: trunkR,
          });
          this.scene.add(mesh);
          this.deployedStands.set(tree.id, {
            tree,
            standHeight: standH,
            trunkRadius: trunkR,
            mesh,
          });
        }
      }
      this.activeTreeStandId =
        d.activeTreeStandId && this.deployedStands.has(d.activeTreeStandId)
          ? d.activeTreeStandId
          : null;

      // Restore discovered need zones & sync 3D visibility
      const discSet = new Set(Array.isArray(d.discoveredZoneIds) ? d.discoveredZoneIds : []);
      for (const z of this.needZones) {
        z.discovered = discSet.has(z.id);
      }
      this.world.syncNeedZoneVisibility(this.needZones);

      // Sync equipped viewmodel visibility
      this.activeWeaponId =
        d.activeWeaponId && this.ownedWeapons.includes(d.activeWeaponId)
          ? d.activeWeaponId
          : this.ownedWeapons[0] ?? null;
      for (const key of Object.keys(this.viewModels) as WeaponId[]) {
        this.viewModels[key].visible = key === this.activeWeaponId;
      }

      // Restore customized 9-slot toolbar (or migrate legacy saves cleanly)
      if (Array.isArray(d.toolbarSlots)) {
        const nextSlots: (ToolbarItemId | null)[] = Array(TOOLBAR_SLOT_COUNT).fill(null);
        const seen = new Set<ToolbarItemId>();
        for (let i = 0; i < TOOLBAR_SLOT_COUNT; i++) {
          const item = d.toolbarSlots[i];
          if (isValidToolbarItemId(item) && !seen.has(item)) {
            nextSlots[i] = item;
            seen.add(item);
          }
        }
        this.toolbarSlots = nextSlots;
      } else {
        const legacyItems: ToolbarItemId[] = [...this.ownedWeapons];
        if (this.ownedEquipment.tree_stand > 0 || this.deployedStands.size > 0) {
          legacyItems.push('tree_stand');
        }
        if (this.ownedEquipment.ghillie_cloak > 0) {
          legacyItems.push('ghillie_cloak');
        }
        this.toolbarSlots = Array.from(
          { length: TOOLBAR_SLOT_COUNT },
          (_, idx) => legacyItems[idx] ?? null
        );
      }

      if (!silent) {
        this.audio.playChime(740);
        this.showBanner(`Loaded Saved Expedition — Day ${this.dayCount} (${this.credits}₡)`);
      }
      this.callbacks.onSaveChanged?.(this.getSaveSummary());
      this.emitHud();
      return true;
    } catch {
      return false;
    }
  }

  public resetGameSave(): void {
    try {
      window.localStorage.removeItem(SAVE_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }

    this.playerX = OUTPOST_POS.x + 1.85;
    this.playerZ = OUTPOST_POS.z + 5.25;
    this.playerY = getTerrainHeight(this.playerX, this.playerZ);
    this.verticalVel = 0;
    this.isGrounded = true;
    // Face comfortably toward the campfire inside the fenced camp perimeter
    this.yaw = Math.atan2(-(3.4 - 1.85), -(6.16 - 5.25));
    this.pitch = -0.05;
    this.stance = 'standing';
    this.eyeHeight = 1.72;
    this.stamina = 100;
    this.health = 100;
    this.isSeatedInChair = false;
    this.activeTreeStandId = null;
    this.world.setTentFlapsOpen(false);

    this.timeOfDayHours = 6.2;
    this.dayCount = 1;
    this.weather = 'clear';
    this.windAngle = 0.65;
    this.windSpeed = 3.2;

    this.credits = 450;
    this.xp = 0;
    this.perkPoints = 1;
    this.harvestCount = 0;
    this.discoveredSpecies.clear();
    this.ownedWeapons = ['viper7', 'binoculars'];
    this.toolbarSlots = [...DEFAULT_TOOLBAR_SLOTS];
    this.ownedAttachments = [...DEFAULT_OWNED_ATTACHMENTS];
    this.weaponAttachments = createDefaultWeaponAttachments();
    syncWeaponAttachmentVisuals(this.viewModels, this.weaponAttachments);
    this.isDrawingBow = false;
    this.bowDrawProgress = 0;
    this.selectWeapon('viper7');
    this.ownedEquipment = { tree_stand: 0, ghillie_cloak: 0 };
    this.equippedEquipment = { tree_stand: false, ghillie_cloak: false };
    for (const [, entry] of this.deployedStands) {
      this.scene.remove(entry.mesh);
    }
    this.deployedStands.clear();
    this.activeAmmoByWeapon = {
      viper7: 'soft_point',
      solstice_bow: 'standard_arrow',
      thumper_carbine: 'soft_point',
      obsidian_magnum: 'heavy_slug',
      binoculars: 'soft_point',
    };
    this.magAmmo = {
      viper7: 5,
      solstice_bow: 1,
      thumper_carbine: 6,
      obsidian_magnum: 6,
      binoculars: 0,
    };
    this.ammoReserve = {
      soft_point: 20,
      polymer_ap: 0,
      standard_arrow: 12,
      heavy_broadhead: 0,
      heavy_slug: 12,
    };
    this.perks = {
      scent_suppressor: 0,
      brush_ghost: 0,
      soft_step: 0,
      vital_eye: 0,
      steady_breath: 0,
      optic_telemetry: 0,
      endurance_reserve: 0,
      bow_mastery: 0,
    };
    for (const z of this.needZones) {
      z.discovered = false;
    }
    this.world.syncNeedZoneVisibility(this.needZones);
    this.tracks.clearAllTracks();
    this.callbacks.onSaveChanged?.(null);
    this.audio.playChime(460);
    this.showBanner('Started Fresh Expedition — Save Reset');
    this.emitHud();
  }

  private onCanvasClick = (): void => {
    if (this.inReserve && !this.menuOpen && !this.isLocked) {
      this.requestPointerLock();
    }
  };

  private onContextMenu = (e: MouseEvent): void => {
    if (this.isLocked) e.preventDefault();
  };

  private onPointerLockChange = (): void => {
    this.isLocked = document.pointerLockElement === this.renderer.domElement;
    if (!this.isLocked) {
      this.keys.clear();
      // Preserve ADS / scope state if user Alt+Tabbed or opened Snipping Tool for a screenshot
      const wasIntentional = this.intentionalMenuUnlock;
      this.intentionalMenuUnlock = false;
      if (this.menuOpen || wasIntentional) {
        this.isAiming = false;
      } else if (this.inReserve) {
        window.setTimeout(() => {
          const recentlyBlurred = performance.now() - this.lastBlurTime < 300;
          if (
            !this.disposed &&
            !this.isLocked &&
            !this.menuOpen &&
            this.inReserve &&
            document.hasFocus() &&
            !recentlyBlurred
          ) {
            this.callbacks.onOpenMenu('pause');
          }
        }, 95);
      }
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
        typeof parsed.renderScale === 'number' &&
        Number.isFinite(parsed.renderScale)
      ) {
        this.settings.renderScale = THREE.MathUtils.clamp(parsed.renderScale, 0.4, 1.0);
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
      if (
        parsed.crosshairStyle &&
        CROSSHAIR_OPTIONS.some((o) => o.id === parsed.crosshairStyle)
      ) {
        this.settings.crosshairStyle = parsed.crosshairStyle as CrosshairStyle;
      }
      if (
        parsed.scopeReticleStyle &&
        SCOPE_RETICLE_OPTIONS.some((o) => o.id === parsed.scopeReticleStyle)
      ) {
        this.settings.scopeReticleStyle = parsed.scopeReticleStyle as ScopeReticleStyle;
      }
      if (
        typeof parsed.gamepadSensitivity === 'number' &&
        Number.isFinite(parsed.gamepadSensitivity)
      ) {
        this.settings.gamepadSensitivity = THREE.MathUtils.clamp(
          parsed.gamepadSensitivity,
          0.4,
          3.0
        );
      }
      if (parsed.gamepadBindings && typeof parsed.gamepadBindings === 'object') {
        const mergedPad: GamepadBindings = { ...CLEAN_DEFAULT_GAMEPAD_BINDINGS };
        for (const action of Object.keys(CLEAN_DEFAULT_GAMEPAD_BINDINGS) as GamepadAction[]) {
          const val = (parsed.gamepadBindings as Partial<GamepadBindings>)[action];
          if (typeof val === 'number' && Number.isInteger(val) && val >= -1 && val <= 16) {
            mergedPad[action] = val;
          }
        }
        this.settings.gamepadBindings = mergedPad;
      }
      if (parsed.audio && typeof parsed.audio === 'object') {
        const mergedAudio: AudioSettings = { ...DEFAULT_AUDIO_SETTINGS };
        for (const ch of Object.keys(DEFAULT_AUDIO_SETTINGS) as (keyof AudioSettings)[]) {
          const val = (parsed.audio as Partial<AudioSettings>)[ch];
          if (typeof val === 'number' && Number.isFinite(val)) {
            mergedAudio[ch] = THREE.MathUtils.clamp(val, 0, 1);
          }
        }
        this.settings.audio = mergedAudio;
        this.audio.setAudioSettings(this.settings.audio);
      }
      if (parsed.keybindings && typeof parsed.keybindings === 'object') {
        const merged: Keybindings = { ...DEFAULT_KEYBINDINGS };
        for (const action of Object.keys(DEFAULT_KEYBINDINGS) as KeybindAction[]) {
          const val = (parsed.keybindings as Partial<Keybindings>)[action];
          if (typeof val === 'string') {
            merged[action] = val;
          }
        }
        this.settings.keybindings = merged;
      }
    } catch {
      // Ignore storage errors
    }
  }

  public getSettings(): GameSettings {
    return {
      ...this.settings,
      audio: { ...this.settings.audio },
      keybindings: { ...this.settings.keybindings },
      gamepadBindings: { ...this.settings.gamepadBindings },
    };
  }

  public updateSettings(next: Partial<GameSettings>): GameSettings {
    if (next.resolutionPreset && next.resolutionPreset in RESOLUTION_SCALES) {
      this.settings.resolutionPreset = next.resolutionPreset;
    }
    if (typeof next.renderScale === 'number' && Number.isFinite(next.renderScale)) {
      this.settings.renderScale = THREE.MathUtils.clamp(next.renderScale, 0.4, 1.0);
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
    if (
      next.crosshairStyle &&
      CROSSHAIR_OPTIONS.some((o) => o.id === next.crosshairStyle)
    ) {
      this.settings.crosshairStyle = next.crosshairStyle;
    }
    if (
      next.scopeReticleStyle &&
      SCOPE_RETICLE_OPTIONS.some((o) => o.id === next.scopeReticleStyle)
    ) {
      this.settings.scopeReticleStyle = next.scopeReticleStyle;
    }
    if (
      typeof next.gamepadSensitivity === 'number' &&
      Number.isFinite(next.gamepadSensitivity)
    ) {
      this.settings.gamepadSensitivity = THREE.MathUtils.clamp(
        next.gamepadSensitivity,
        0.4,
        3.0
      );
    }
    if (next.gamepadBindings && typeof next.gamepadBindings === 'object') {
      const mergedPad: GamepadBindings = { ...this.settings.gamepadBindings };
      for (const action of Object.keys(CLEAN_DEFAULT_GAMEPAD_BINDINGS) as GamepadAction[]) {
        const val = next.gamepadBindings[action];
        if (typeof val === 'number' && Number.isInteger(val) && val >= -1 && val <= 16) {
          mergedPad[action] = val;
        }
      }
      this.settings.gamepadBindings = mergedPad;
    }
    if (next.audio && typeof next.audio === 'object') {
      const mergedAudio: AudioSettings = { ...this.settings.audio };
      for (const ch of Object.keys(DEFAULT_AUDIO_SETTINGS) as (keyof AudioSettings)[]) {
        const val = next.audio[ch];
        if (typeof val === 'number' && Number.isFinite(val)) {
          mergedAudio[ch] = THREE.MathUtils.clamp(val, 0, 1);
        }
      }
      this.settings.audio = mergedAudio;
      this.audio.setAudioSettings(this.settings.audio);
    }
    if (next.keybindings && typeof next.keybindings === 'object') {
      const merged: Keybindings = { ...this.settings.keybindings };
      for (const action of Object.keys(DEFAULT_KEYBINDINGS) as KeybindAction[]) {
        const val = next.keybindings[action];
        if (typeof val === 'string') {
          merged[action] = val;
        }
      }
      this.settings.keybindings = merged;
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
    const deviceDpr = window.devicePixelRatio || 1;
    const isMobile = w < 900 || h <= 540;
    const maxW = Math.max(w, h);
    const minH = Math.min(w, h);
    const cap1080Ratio = Math.min(1920 / maxW, 1080 / minH);

    // Mobile caps cleanly at crisp 1080p (lifting the old 1.5x limit); PC keeps full native resolution
    const baseRatio = isMobile
      ? Math.min(Math.max(deviceDpr, 1.0), cap1080Ratio)
      : this.settings.resolutionPreset === 'high'
        ? Math.min(deviceDpr * 1.15, 2.0)
        : Math.min(deviceDpr, 2.0);
    const scale = THREE.MathUtils.clamp(this.settings.renderScale ?? 1.0, 0.4, 1.0);
    const effectiveRatio = Math.max(0.4, baseRatio * scale);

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
      if (this.activeWeaponId === 'solstice_bow') {
        if (this.isSwimming) {
          this.showBanner('Cannot draw bow while swimming');
          return;
        }
        if (this.isReloading || this.fireCooldown > 0) return;
        if (this.magAmmo.solstice_bow <= 0) {
          this.startReload();
          return;
        }
        this.isDrawingBow = true;
      } else {
        this.tryFireWeapon();
      }
    }
  };

  private onMouseUp = (e: MouseEvent): void => {
    if (e.button === 2 && (this.isLocked || document.hasFocus())) {
      this.isAiming = false;
    } else if (e.button === 0 && this.activeWeaponId === 'solstice_bow' && this.isDrawingBow) {
      this.isDrawingBow = false;
      if (this.bowDrawProgress >= 0.5) {
        this.tryFireWeapon(this.bowDrawProgress);
        this.bowDrawProgress = 0;
      } else {
        this.showBanner('Draw bow to at least 50% to fire');
      }
    }
  };

  private onGamepadConnected = (e: GamepadEvent): void => {
    this.connectedPadName = e.gamepad.id;
    this.showBanner(`Controller Connected: ${e.gamepad.id}`);
  };

  private onGamepadDisconnected = (): void => {
    this.connectedPadName = null;
    this.gamepadMoveX = 0;
    this.gamepadMoveY = 0;
    this.gamepadSprintHeld = false;
    this.gamepadAimActive = false;
    this.gamepadFireHeld = false;
    this.prevGamepadButtons = [];
    this.showBanner('Controller Disconnected');
  };

  private cycleGear(delta: 1 | -1): void {
    const belt: (WeaponId | 'tree_stand')[] = [];
    for (const item of this.toolbarSlots) {
      if (!item) continue;
      if (item === 'tree_stand') {
        if (this.ownedEquipment.tree_stand > 0 && !belt.includes('tree_stand')) {
          belt.push('tree_stand');
        }
      } else if (item in WEAPON_DEFS) {
        const wId = item as WeaponId;
        if (this.ownedWeapons.includes(wId) && !belt.includes(wId)) {
          belt.push(wId);
        }
      }
    }
    if (belt.length === 0) {
      belt.push(...this.ownedWeapons);
      if (this.ownedEquipment.tree_stand > 0) belt.push('tree_stand');
    }
    if (belt.length === 0) return;

    const current: WeaponId | 'tree_stand' | null = this.treeStandInHand
      ? 'tree_stand'
      : this.activeWeaponId;
    const idx = current ? belt.indexOf(current) : -1;
    const nextIdx =
      idx < 0 ? 0 : (idx + delta + belt.length) % belt.length;
    const picked = belt[nextIdx];
    if (picked === 'tree_stand') {
      this.selectTreeStandTool();
    } else {
      this.selectWeapon(picked);
    }
  }

  private pollGamepad(dt: number, simulationActive: boolean): void {
    const pad = getFirstConnectedGamepad();
    if (!pad) {
      this.gamepadMoveX = 0;
      this.gamepadMoveY = 0;
      this.gamepadSprintHeld = false;
      if (this.gamepadAimActive) {
        this.gamepadAimActive = false;
        this.isAiming = false;
      }
      this.prevGamepadButtons = [];
      return;
    }
    this.connectedPadName = pad.id;
    const gb = this.settings.gamepadBindings;
    const btnCount = Math.max(pad.buttons.length, 17);
    const nowDown: boolean[] = [];
    for (let i = 0; i < btnCount; i++) {
      nowDown.push(isGamepadButtonDown(pad, i));
    }
    const justPressed = (idx: number) =>
      idx >= 0 && nowDown[idx] && !this.prevGamepadButtons[idx];
    const isDown = (idx: number) => idx >= 0 && nowDown[idx];

    // Pause / Unpause works even when menu is open
    if (this.inReserve && justPressed(gb.pause)) {
      this.callbacks.onOpenMenu('pause');
      this.prevGamepadButtons = nowDown;
      return;
    }

    if (!simulationActive) {
      this.gamepadMoveX = 0;
      this.gamepadMoveY = 0;
      this.gamepadSprintHeld = false;
      this.prevGamepadButtons = nowDown;
      return;
    }

    // Left stick: analog movement
    this.gamepadMoveX = applyDeadzone(pad.axes[0] ?? 0, 0.16);
    this.gamepadMoveY = applyDeadzone(pad.axes[1] ?? 0, 0.16);

    // Right stick: smooth camera look
    const lookX = applyDeadzone(pad.axes[2] ?? 0, 0.16);
    const lookY = applyDeadzone(pad.axes[3] ?? 0, 0.16);
    if (lookX !== 0 || lookY !== 0) {
      const sens =
        2.15 *
        this.settings.gamepadSensitivity *
        (this.isAiming ? 0.45 : 1.0);
      this.yaw -= lookX * sens * dt;
      this.pitch = THREE.MathUtils.clamp(
        this.pitch - lookY * sens * dt,
        -1.35,
        1.35
      );
    }

    // Sprint (LS click / hold)
    this.gamepadSprintHeld = isDown(gb.sprint);

    // Aim / Scope (hold LT)
    const wantAim = isDown(gb.aim);
    if (wantAim && !this.gamepadAimActive) {
      this.gamepadAimActive = true;
      this.isAiming = true;
    } else if (!wantAim && this.gamepadAimActive) {
      this.gamepadAimActive = false;
      this.isAiming = false;
    }

    // Fire / Bow Draw (RT)
    const fireDown = isDown(gb.fire);
    if (fireDown && !this.gamepadFireHeld) {
      if (this.activeWeaponId === 'solstice_bow') {
        if (!this.isSwimming && !this.isReloading && this.fireCooldown <= 0) {
          if (this.magAmmo.solstice_bow <= 0) {
            this.startReload();
          } else {
            this.isDrawingBow = true;
          }
        }
      } else {
        this.tryFireWeapon();
      }
    } else if (!fireDown && this.gamepadFireHeld && this.activeWeaponId === 'solstice_bow' && this.isDrawingBow) {
      const drawAmt = this.bowDrawProgress;
      this.isDrawingBow = false;
      if (drawAmt >= 0.5) {
        this.tryFireWeapon(drawAmt);
        this.bowDrawProgress = 0;
      } else {
        this.bowDrawProgress = 0;
        this.showBanner('Draw bow to at least 50% to fire');
      }
    }
    this.gamepadFireHeld = fireDown;

    // Edge-triggered actions
    if (justPressed(gb.jump)) {
      if (this.activeTreeStandId) {
        this.dismountTreeStand();
      } else if (this.isSwimming) {
        this.verticalVel = 3.8;
      } else if (!this.isSeatedInChair && this.isGrounded) {
        if (this.stance !== 'standing') {
          this.stance = 'standing';
        } else {
          this.verticalVel = 6.4;
          this.isGrounded = false;
        }
      }
    }
    if (justPressed(gb.crouch) && !this.isSwimming && !this.isSeatedInChair) {
      this.stance = this.stance === 'crouching' ? 'standing' : 'crouching';
    }
    if (justPressed(gb.prone) && !this.isSwimming && !this.activeTreeStandId && !this.isSeatedInChair) {
      this.stance = this.stance === 'prone' ? 'standing' : 'prone';
    }
    if (justPressed(gb.interact)) this.handleInteract();
    if (justPressed(gb.reload)) this.startReload();
    if (justPressed(gb.swapAmmo)) this.cycleAmmoForActiveWeapon();
    if (justPressed(gb.holster)) this.selectWeapon(null);
    if (justPressed(gb.binoculars)) this.selectWeapon('binoculars');
    if (justPressed(gb.pinTrack)) this.handleFocusTrackHotkey();
    if (justPressed(gb.packStand)) this.handlePackStand();
    if (justPressed(gb.prevSlot)) this.cycleGear(-1);
    if (justPressed(gb.nextSlot)) this.cycleGear(1);
    if (justPressed(gb.rest) && this.isNearOutpost()) {
      this.releasePointerLock();
      this.callbacks.onOpenMenu('rest');
    }
    if (justPressed(gb.inventory)) {
      this.releasePointerLock();
      this.callbacks.onOpenMenu('field_inventory');
    }
    if (justPressed(gb.map)) {
      this.releasePointerLock();
      this.callbacks.onOpenMenu('field_map');
    }

    this.prevGamepadButtons = nowDown;
  }

  private onWheel = (e: WheelEvent): void => {
    if (!this.isLocked) return;
    // Variable 6x / 10x scope zoom when aiming through a rifle/weapon scope
    if (this.isAiming && this.activeWeaponId && this.activeWeaponId !== 'binoculars') {
      const eff = getEffectiveWeaponStats(
        this.activeWeaponId,
        this.weaponAttachments[this.activeWeaponId]
      );
      if (eff.hasScopeOverlay && eff.adsFovHigh !== null && eff.zoomLabelHigh) {
        const wantHigh = e.deltaY < 0;
        if (wantHigh !== this.scopeZoomHigh) {
          this.scopeZoomHigh = wantHigh;
          this.showBanner(
            `Scope Zoom: ${this.scopeZoomHigh ? eff.zoomLabelHigh : eff.zoomLabelLow}`,
            1.4
          );
        }
        return;
      }
    }
    const wheelCode = e.deltaY < 0 ? 'WheelUp' : e.deltaY > 0 ? 'WheelDown' : '';
    if (!wheelCode) return;
    const kb = this.settings.keybindings;
    if (kb.nextSlot === wheelCode) {
      this.cycleGear(1);
    } else if (kb.prevSlot === wheelCode) {
      this.cycleGear(-1);
    }
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    const code = e.code;
    const kb = this.settings.keybindings;
    const isInventoryKey =
      code === kb.inventory || (kb.inventory === 'Tab' && code === 'KeyI');
    const isProneKey =
      code === kb.prone || (kb.prone === 'KeyZ' && code === 'KeyX');

    // Allow opening Pause / Shop / Perks / Inventory / Settings when unlocked inside the reserve
    if (!this.isLocked) {
      if (!this.inReserve || this.menuOpen) return;
      if (code === 'Escape') {
        this.callbacks.onOpenMenu('pause');
      } else if (isInventoryKey) {
        if (code === 'Tab') e.preventDefault();
        this.callbacks.onOpenMenu('field_inventory');
      } else if (code === kb.map) {
        this.callbacks.onOpenMenu('field_map');
      } else if (code === kb.shop) {
        this.callbacks.onOpenMenu('shop');
      } else if (code === kb.perks) {
        if (this.isNearOutpost()) {
          this.callbacks.onOpenMenu('perks');
        } else {
          this.showBanner('Perks can only be upgraded at the Outpost Camp');
        }
      } else if (code === kb.settings) {
        this.callbacks.onOpenMenu('settings');
      }
      return;
    }

    this.keys.add(code);

    if (isInventoryKey) {
      if (code === 'Tab') e.preventDefault();
      this.releasePointerLock();
      this.callbacks.onOpenMenu('field_inventory');
      return;
    }
    if (code === kb.map) {
      this.releasePointerLock();
      this.callbacks.onOpenMenu('field_map');
      return;
    }

    if (code === kb.crouch) {
      if (!this.isSwimming && !this.isSeatedInChair) {
        this.stance = this.stance === 'crouching' ? 'standing' : 'crouching';
      }
    } else if (isProneKey) {
      if (!this.isSwimming && !this.activeTreeStandId && !this.isSeatedInChair) {
        this.stance = this.stance === 'prone' ? 'standing' : 'prone';
      }
    } else if (code === kb.jump) {
      if (code === 'Space') e.preventDefault();
      if (this.activeTreeStandId) {
        this.dismountTreeStand();
      } else if (this.isSeatedInChair) {
        return;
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
    } else if (code === kb.interact) {
      this.handleInteract();
    } else if (code === kb.packStand) {
      this.handlePackStand();
    } else if (code === kb.pinTrack) {
      this.handleFocusTrackHotkey();
    } else if (code === kb.rest) {
      if (this.isNearOutpost()) {
        this.releasePointerLock();
        this.callbacks.onOpenMenu('rest');
      } else {
        this.startReload();
      }
    } else if (code === kb.reload) {
      this.startReload();
    } else if (code === kb.swapAmmo) {
      this.cycleAmmoForActiveWeapon();
    } else if (code && code === kb.prevSlot) {
      this.cycleGear(-1);
    } else if (code && code === kb.nextSlot) {
      this.cycleGear(1);
    } else if (code === kb.shop) {
      this.releasePointerLock();
      this.callbacks.onOpenMenu('shop');
    } else if (code === kb.perks) {
      if (this.isNearOutpost()) {
        this.releasePointerLock();
        this.callbacks.onOpenMenu('perks');
      } else {
        this.showBanner('Perks can only be upgraded at the Outpost Camp');
      }
    } else if (code === kb.settings) {
      this.releasePointerLock();
      this.callbacks.onOpenMenu('settings');
    } else if (code === kb.holster) {
      this.selectWeapon(null);
    } else if (code === kb.binoculars) {
      this.selectWeapon('binoculars');
    } else if (code >= 'Digit1' && code <= 'Digit9') {
      const slotIdx = Number(code.charAt(5)) - 1;
      this.activateToolbarSlot(slotIdx);
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private clearStandPreview(): void {
    if (this.standPreviewGroup) {
      this.scene.remove(this.standPreviewGroup);
      this.standPreviewGroup = null;
    }
    this.standPreviewKey = '';
    this.standPreviewTarget = null;
    this.standPlacementIssue = null;
  }

  public assignToolbarSlot(slotIndex: number, itemId: ToolbarItemId | null): void {
    if (slotIndex < 0 || slotIndex >= TOOLBAR_SLOT_COUNT) return;
    if (itemId !== null && !isValidToolbarItemId(itemId)) return;

    const existingAtTarget = this.toolbarSlots[slotIndex];
    if (itemId !== null) {
      const prevIdx = this.toolbarSlots.indexOf(itemId);
      if (prevIdx !== -1 && prevIdx !== slotIndex) {
        this.toolbarSlots[prevIdx] = existingAtTarget;
      }
    }
    this.toolbarSlots[slotIndex] = itemId;
    this.audio.playChime(itemId ? 700 : 480);
    this.saveGame(true);
    this.emitHud();
  }

  public moveOrSwapToolbarSlot(fromIndex: number, toIndex: number): void {
    if (
      fromIndex < 0 ||
      fromIndex >= TOOLBAR_SLOT_COUNT ||
      toIndex < 0 ||
      toIndex >= TOOLBAR_SLOT_COUNT ||
      fromIndex === toIndex
    ) {
      return;
    }
    const temp = this.toolbarSlots[fromIndex];
    this.toolbarSlots[fromIndex] = this.toolbarSlots[toIndex];
    this.toolbarSlots[toIndex] = temp;
    this.audio.playChime(680);
    this.saveGame(true);
    this.emitHud();
  }

  public activateToolbarSlot(slotIndex: number): void {
    if (slotIndex < 0 || slotIndex >= TOOLBAR_SLOT_COUNT) return;
    const itemId = this.toolbarSlots[slotIndex];
    if (!itemId) {
      this.showBanner(`Tool Belt Slot ${slotIndex + 1} is empty — Assign items in Inventory [I]`);
      return;
    }

    const meta = TOOLBAR_ITEM_META[itemId];
    if (meta.kind === 'weapon') {
      const wId = itemId as WeaponId;
      if (!this.ownedWeapons.includes(wId)) {
        this.showBanner(`${meta.name} is not in your Inventory`);
        return;
      }
      this.selectWeapon(wId);
      return;
    }

    if (itemId === 'tree_stand') {
      this.selectTreeStandTool();
      return;
    }

    if (itemId === 'ghillie_cloak') {
      if (this.ownedEquipment.ghillie_cloak <= 0) {
        this.showBanner('No Bio-Weave Ghillie Cloak in Inventory');
        return;
      }
      this.toggleEquipEquipment('ghillie_cloak');
      this.showBanner(
        this.equippedEquipment.ghillie_cloak
          ? 'Bio-Weave Ghillie Cloak Equipped'
          : 'Bio-Weave Ghillie Cloak Stowed'
      );
      return;
    }

    if (meta.kind === 'ammo') {
      const ammoId = itemId as AmmoTypeId;
      const ammoDef = AMMO_DEFS[ammoId];
      const compatibleOwned = ammoDef.weaponIds.filter((wid) =>
        this.ownedWeapons.includes(wid)
      );
      if (compatibleOwned.length === 0) {
        this.showBanner(`No compatible owned weapon for ${ammoDef.name}`);
        return;
      }
      const targetWeapon =
        this.activeWeaponId && compatibleOwned.includes(this.activeWeaponId)
          ? this.activeWeaponId
          : compatibleOwned[0];

      if (this.activeWeaponId !== targetWeapon) {
        this.selectWeapon(targetWeapon);
      }
      if (this.activeAmmoByWeapon[targetWeapon] === ammoId) {
        this.showBanner(`${ammoDef.name} already loaded in ${WEAPON_DEFS[targetWeapon].name}`);
        return;
      }
      if (this.ammoReserve[ammoId] <= 0 && this.magAmmo[targetWeapon] <= 0) {
        this.showBanner(`Out of ${ammoDef.name} — Buy more at Camp Shop [B]`);
        return;
      }
      this.equipAmmo(targetWeapon, ammoId);
      this.showBanner(`Loaded ${ammoDef.name} into ${WEAPON_DEFS[targetWeapon].name}`);
    }
  }

  public selectTreeStandTool(): void {
    if (this.ownedEquipment.tree_stand <= 0) {
      if (this.deployedStands.size > 0) {
        this.showBanner(
          'All Hunting Stands deployed — Pack nearby [G] or Recall in Inventory [I]'
        );
      } else {
        this.showBanner('No Hunting Tree Stand in bag — Buy one in Shop [B]');
      }
      return;
    }
    this.treeStandInHand = true;
    this.equippedEquipment.tree_stand = true;
    this.activeWeaponId = null;
    this.isReloading = false;
    this.isAiming = false;
    for (const key of Object.keys(this.viewModels) as WeaponId[]) {
      this.viewModels[key].visible = false;
    }
    this.audio.playChime(640);
    this.showBanner('Hunting Stand Equipped — Aim at Mushroom Stalk / Tree Trunk & Press [E]');
    this.emitHud();
  }

  public selectWeapon(id: WeaponId | null): void {
    if (id !== null && !this.ownedWeapons.includes(id)) return;
    this.treeStandInHand = false;
    this.clearStandPreview();
    this.activeWeaponId = id;
    this.isReloading = false;
    this.isAiming = false;
    this.isDrawingBow = false;
    this.bowDrawProgress = 0;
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
    const eff = getEffectiveWeaponStats(
      this.activeWeaponId,
      this.weaponAttachments[this.activeWeaponId]
    );
    if (eff.magSize === 0 || this.isReloading) return;
    const ammoId = this.activeAmmoByWeapon[this.activeWeaponId];
    if (
      this.magAmmo[this.activeWeaponId] >= eff.magSize ||
      this.ammoReserve[ammoId] <= 0
    ) {
      return;
    }
    this.isReloading = true;
    this.reloadTimer = eff.reloadTime;
    this.reloadDuration = Math.max(0.1, eff.reloadTime);
    this.audio.playChime(320);
  }

  private tryFireWeapon(bowDrawRatio = 1.0): void {
    if (!this.activeWeaponId || this.activeWeaponId === 'binoculars') return;
    if (this.isSwimming) {
      this.showBanner('Cannot fire weapons while swimming');
      return;
    }
    if (this.fireCooldown > 0 || this.isReloading) return;
    const def = WEAPON_DEFS[this.activeWeaponId];
    const eff = getEffectiveWeaponStats(
      this.activeWeaponId,
      this.weaponAttachments[this.activeWeaponId]
    );
    if (this.magAmmo[this.activeWeaponId] <= 0) {
      this.startReload();
      return;
    }

    // Compound bow: 5% less velocity/distance/penetration per 5% below 100% draw (minimum 50%)
    const drawFactor =
      this.activeWeaponId === 'solstice_bow'
        ? THREE.MathUtils.clamp(bowDrawRatio, 0.5, 1.0)
        : 1.0;
    const bowEffMul =
      this.activeWeaponId === 'solstice_bow'
        ? 1 + (this.perks.bow_mastery || 0) * 0.15
        : 1.0;

    this.magAmmo[this.activeWeaponId]--;
    this.fireCooldown = def.fireRate;

    // Caliber-scaled firearm recoil (camera + weapon kick), which springs smoothly back to original aim
    const stanceMul = this.stance === 'prone' ? 0.72 : this.stance === 'crouching' ? 0.86 : 1.0;
    const breathMul = this.isHoldingBreath ? 0.8 : 1.0;
    const stability = stanceMul * breathMul;
    if (this.activeWeaponId === 'solstice_bow') {
      this.recoilKick = 0.035 * drawFactor;
      this.recoilPitch += 0.008 * drawFactor * stability;
      this.recoilRotX += 0.025 * drawFactor;
    } else {
      const cal = def.caliberClass;
      const isHandgun = this.activeWeaponId === 'obsidian_magnum';
      const basePitch = cal >= 5 ? 0.088 : cal === 4 ? 0.062 : cal === 3 ? 0.052 : 0.032;
      const baseZ = cal >= 5 ? 0.16 : cal === 4 ? 0.125 : cal === 3 ? 0.105 : 0.07;
      const baseRotX = cal >= 5 ? 0.19 : cal === 4 ? 0.14 : cal === 3 ? 0.12 : 0.08;
      const sideKick = (Math.random() - 0.5) * 2 * (isHandgun ? 0.014 : cal >= 5 ? 0.012 : 0.008);

      this.recoilKick = Math.min(0.24, this.recoilKick + baseZ * (isHandgun ? 1.08 : 1.0));
      this.recoilPitch = Math.min(0.22, this.recoilPitch + basePitch * (isHandgun ? 1.32 : 1.0) * stability);
      this.recoilYaw = THREE.MathUtils.clamp(this.recoilYaw + sideKick * stability, -0.05, 0.05);
      this.recoilRotX = Math.min(0.36, this.recoilRotX + baseRotX * (isHandgun ? 1.6 : 1.0));
    }

    const ammoId = this.activeAmmoByWeapon[this.activeWeaponId];
    const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion);
    const origin = this.camera.position.clone().addScaledVector(dir, 0.55);

    this.ballistics.spawnProjectile(this.activeWeaponId, ammoId, origin, dir, {
      muzzleVelocity: eff.muzzleVelocity * drawFactor * bowEffMul,
      windDriftScale: eff.windDriftScale,
      baseDamage: eff.baseDamage * (0.65 + 0.35 * drawFactor),
      baseBleed: eff.baseBleed,
      penetration: eff.penetration * drawFactor * bowEffMul,
    });
    this.audio.playWeaponFire(this.activeWeaponId);
    if (this.activeWeaponId !== 'solstice_bow') {
      const isHeavy = this.activeWeaponId === 'thumper_carbine';
      const isHandgun = this.activeWeaponId === 'obsidian_magnum';
      const tipX = 0;
      const tipY = isHandgun ? 0.042 : 0.027;
      const tipZ = isHandgun ? -0.42 : isHeavy ? -0.64 : -0.82;
      const fScale = (isHeavy ? 1.35 : isHandgun ? 0.92 : 1.05) * (0.88 + Math.random() * 0.28);
      this.muzzleFlashGroup.position.set(tipX, tipY, tipZ);
      this.muzzleFlashGroup.rotation.z = Math.random() * Math.PI * 2;
      this.muzzleFlashGroup.scale.set(fScale, fScale, fScale * (0.9 + Math.random() * 0.35));
      this.muzzleFlashGroup.visible = true;
      this.muzzleFlashLight.intensity = isHeavy ? 6.5 : 5.0;
      this.muzzleFlashTimer = 0.065;
    }
    this.fauna.notifyGunshot(this.playerX, this.playerZ, eff.soundRadius);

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
    if (this.isSeatedInChair) return null;
    if (this.activeTreeStandId) {
      const deployed = this.deployedStands.get(this.activeTreeStandId);
      if (deployed) {
        return {
          action: 'dismount',
          treeId: deployed.tree.id,
          canPack: false,
          standHeight: deployed.standHeight,
        };
      }
    }
    if (this.isSwimming) return null;

    if (this.treeStandInHand && this.ownedEquipment.tree_stand > 0) {
      if (this.standPreviewTarget) {
        return {
          action: 'mount',
          treeId: this.standPreviewTarget.tree.id,
          canPack: false,
          standHeight: this.standPreviewTarget.standHeight,
        };
      }
      if (this.standPlacementIssue === 'cap') {
        return {
          action: 'invalid_cap',
          treeId: '',
          canPack: false,
          standHeight: 0,
        };
      }
      return {
        action: 'aim_stalk',
        treeId: '',
        canPack: false,
        standHeight: 0,
      };
    }

    const nearTree = this.findNearbyTallTree();
    if (!nearTree) return null;

    const deployed = this.deployedStands.get(nearTree.id);
    if (deployed) {
      return {
        action: 'climb',
        treeId: nearTree.id,
        canPack: true,
        standHeight: deployed.standHeight,
      };
    }
    return null;
  }

  private updateStandPlacementPreview(): void {
    const canAimPlace =
      this.inReserve &&
      !this.menuOpen &&
      this.treeStandInHand &&
      this.ownedEquipment.tree_stand > 0 &&
      !this.isSwimming &&
      !this.isSeatedInChair &&
      !this.activeTreeStandId;

    if (!canAimPlace) {
      this.clearStandPreview();
      return;
    }

    const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion);
    this.placementRaycaster.set(this.camera.position, dir);
    this.placementRaycaster.far = 16;

    const hits = this.placementRaycaster.intersectObjects(
      this.world.treePlacementMeshes,
      false
    );
    if (hits.length === 0) {
      this.clearStandPreview();
      return;
    }

    const hit = hits[0];
    if (hit.object.userData?.isCapOrCanopy) {
      this.clearStandPreview();
      this.standPlacementIssue = 'cap';
      return;
    }

    if (hit.object.userData?.isStalk && typeof hit.instanceId === 'number') {
      const vIdx = hit.object.userData.variantIdx as number;
      const tree = this.world.stalkInstanceToTree[vIdx]?.[hit.instanceId];
      if (!tree) {
        this.clearStandPreview();
        return;
      }

      if (this.deployedStands.has(tree.id)) {
        this.clearStandPreview();
        this.standPlacementIssue = 'occupied';
        return;
      }

      const rawLocalY = hit.point.y - tree.y;
      if (rawLocalY > tree.maxStalkHeight) {
        this.clearStandPreview();
        this.standPlacementIssue = 'cap';
        return;
      }

      const placeH = THREE.MathUtils.clamp(rawLocalY, 1.5, tree.maxStalkHeight);
      const rAtH = getTreeStalkRadius(tree, placeH);
      const bucket = Math.round(placeH * 6);
      const key = `${tree.id}:${bucket}`;

      this.standPlacementIssue = null;
      this.standPreviewTarget = { tree, standHeight: placeH, trunkRadius: rAtH };

      if (key !== this.standPreviewKey) {
        if (this.standPreviewGroup) {
          this.scene.remove(this.standPreviewGroup);
        }
        this.standPreviewGroup = createTreeStandMesh(tree, {
          height: placeH,
          trunkRadiusAtHeight: rAtH,
          holographic: true,
        });
        this.scene.add(this.standPreviewGroup);
        this.standPreviewKey = key;
      }
      return;
    }

    this.clearStandPreview();
  }

  private mountTreeStand(tree: TallTree, standHeight: number, trunkRadius: number): void {
    if (this.deployedStands.has(tree.id)) return;
    if (this.ownedEquipment.tree_stand <= 0) return;

    this.ownedEquipment.tree_stand--;
    if (this.ownedEquipment.tree_stand <= 0) {
      this.equippedEquipment.tree_stand = false;
      this.treeStandInHand = false;
      this.selectWeapon(this.ownedWeapons[0] ?? null);
    }
    this.clearStandPreview();

    const mesh = createTreeStandMesh(tree, {
      height: standHeight,
      trunkRadiusAtHeight: trunkRadius,
    });
    this.scene.add(mesh);
    this.deployedStands.set(tree.id, { tree, standHeight, trunkRadius, mesh });
    this.audio.playChime(740);
    this.showBanner(
      `Placed Hunting Stand at ${standHeight.toFixed(1)}m on Stalk — Press [E] to Climb`
    );
    this.saveGame(true);
    this.emitHud();
  }

  private climbTreeStand(deployed: {
    tree: TallTree;
    standHeight: number;
    trunkRadius: number;
  }): void {
    const { tree, standHeight, trunkRadius } = deployed;
    const { centerX, centerZ, innerR, outerR } = getTreeStandMetrics(
      tree,
      standHeight,
      trunkRadius
    );
    this.activeTreeStandId = tree.id;
    this.treeStandInHand = false;
    this.clearStandPreview();
    this.stance = 'standing';
    this.isGrounded = true;
    this.verticalVel = 0;
    const perchR = innerR + (outerR - innerR) * 0.52;
    this.playerX = centerX;
    this.playerZ = centerZ + perchR;
    this.playerY = tree.y + standHeight + 0.08;
    this.audio.playChime(820);
    this.showBanner(
      `Perched on Hunting Stand (${standHeight.toFixed(1)}m) — Press [E] to Climb Down`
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
    this.showBanner('Climbed down from Hunting Stand');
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
    const standSlot = this.toolbarSlots.indexOf('tree_stand');
    this.showBanner(
      standSlot >= 0
        ? `Packed Hunting Stand back into Hotkey Slot [${standSlot + 1}]`
        : 'Packed Hunting Stand back into Inventory [I]'
    );
    this.saveGame(true);
    this.emitHud();
  }

  private handleInteract(): void {
    // 0. If seated in the camp chair, [E] stands the player back up cleanly in front of chair
    if (this.isSeatedInChair) {
      this.isSeatedInChair = false;
      this.playerX = this.world.campChair.standX;
      this.playerZ = this.world.campChair.standZ;
      this.playerY = getTerrainHeight(this.playerX, this.playerZ);
      this.audio.playChime(420);
      this.showBanner('Stood up from Camp Chair');
      return;
    }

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

    // 3. Check looked-at track (run up within ~6.5m & press [E] to highlight track + direction)
    const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion);
    const inspectRange = 6.5 * (1 + this.perks.vital_eye * 0.3);
    const trk = this.tracks.findLookedAtTrack(
      this.camera.position,
      dir,
      inspectRange
    );
    if (trk) {
      const node = this.tracks.inspectTrack(trk.node.id);
      if (node) {
        let revealedZoneLabel: string | null = null;
        for (const z of this.needZones) {
          if (!z.discovered && Math.hypot(z.x - node.x, z.z - node.z) < z.radius + 4) {
            z.discovered = true;
            revealedZoneLabel = z.label;
          }
        }
        if (revealedZoneLabel) {
          this.world.syncNeedZoneVisibility(this.needZones);
          this.saveGame(true);
        }
        this.audio.playChime(660);
        this.xp += revealedZoneLabel ? 32 : 12;
        this.checkPerkLevelUp();
        this.showBanner(
          revealedZoneLabel
            ? `Highlighted ${node.type.toUpperCase()} Trail & Need Zone: ${revealedZoneLabel}!`
            : `Highlighted ${node.type.toUpperCase()} Trail — Glowing direction revealed! ([F] Pin to Mini-map)`
        );
      }
      return;
    }

    // 3.5. Highlight / discover an undiscovered Need Zone directly with [E]
    const nearZone = this.findNearbyUndiscoveredZone();
    if (nearZone) {
      nearZone.discovered = true;
      this.world.syncNeedZoneVisibility(this.needZones);
      this.xp += 20;
      this.checkPerkLevelUp();
      this.audio.playChime(720);
      this.showBanner(`Need Zone Highlighted: ${nearZone.label}`);
      this.saveGame(true);
      this.emitHud();
      return;
    }

    // 4. Hunting Stand: Place via red hologram on stalk OR Climb nearby deployed stand
    if (this.treeStandInHand && this.ownedEquipment.tree_stand > 0 && !this.isSwimming) {
      if (this.standPreviewTarget) {
        this.mountTreeStand(
          this.standPreviewTarget.tree,
          this.standPreviewTarget.standHeight,
          this.standPreviewTarget.trunkRadius
        );
        return;
      }
      if (this.standPlacementIssue === 'cap') {
        this.showBanner('Cannot place Hunting Stand on Mushroom Cap or Tree Canopy!');
        return;
      }
      if (this.standPlacementIssue === 'occupied') {
        this.showBanner('This tree already has a Hunting Stand mounted');
        return;
      }
    }

    const nearTree = this.findNearbyTallTree();
    if (nearTree && !this.isSwimming) {
      const deployed = this.deployedStands.get(nearTree.id);
      if (deployed) {
        this.climbTreeStand(deployed);
        return;
      }
    }

    // 4.5. Tent Flap toggle when standing near the geodesic tent doorway
    const tentDoorDist = Math.hypot(
      this.playerX - this.world.tentDoorPos.x,
      this.playerZ - this.world.tentDoorPos.z
    );
    if (tentDoorDist < 2.65) {
      const nextOpen = !this.world.isTentFlapsOpen();
      this.world.setTentFlapsOpen(nextOpen);
      this.audio.playChime(nextOpen ? 520 : 390);
      this.showBanner(
        nextOpen
          ? 'Tent Flaps Unzipped Open — Step Inside Shelter'
          : 'Tent Flaps Zipped Closed'
      );
      return;
    }

    // 4.6. Camp Chair sit-down interaction (only when near tactical chair AND looking near it)
    if (this.isLookingAtCampChair() && !this.isSwimming) {
      this.isSeatedInChair = true;
      this.stance = 'standing';
      this.playerX = this.world.campChair.x;
      this.playerZ = this.world.campChair.z;
      this.playerY = getTerrainHeight(this.playerX, this.playerZ);
      this.verticalVel = 0;
      this.isGrounded = true;
      // Face comfortably forward toward the fire pit while allowing 360° free mouse panning
      this.yaw = this.world.campChair.yaw + Math.PI;
      this.pitch = -0.06;
      this.audio.playChime(540);
      this.showBanner('Seated in Camp Chair — Move Mouse to Look Around • [E] Stand Up');
      return;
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

    // Medal strictly tied to shot lethality: Very Lethal = Gold, Medium = Silver, Low = Bronze
    const medal: TrophyMedal = a.killedByPredator
      ? 'Bronze'
      : a.woundLethality === 'very_lethal'
        ? 'Gold'
        : a.woundLethality === 'medium'
          ? 'Silver'
          : 'Bronze';

    // Previous Bronze cash formula now serves as the Silver tier baseline:
    // Bronze = -33%, Silver = baseline, Gold = +33%
    const score =
      a.trophyScore +
      (a.woundLethality === 'very_lethal'
        ? 15
        : a.woundLethality === 'medium'
          ? 8
          : 0);
    const silverCredits = a.killedByPredator
      ? Math.round(a.config.baseCredits * 0.35)
      : Math.round(a.config.baseCredits * (a.trophyScore / 100) + 40);
    const tierMul =
      medal === 'Gold' ? 1.33 : medal === 'Bronze' && !a.killedByPredator ? 0.67 : 1.0;
    const creditsEarned = Math.round(silverCredits * tierMul);
    const quickKillBonus = a.killedByPredator
      ? 0
      : Math.max(0, creditsEarned - Math.round(a.config.baseCredits * (a.trophyScore / 100)));

    // XP leveling gain directly mirrors trophy Cash earned
    const xpEarned = creditsEarned;

    const report: HarvestReport = {
      animalId: a.id,
      speciesId: a.speciesId,
      speciesName: a.config.name,
      isMale: a.isMale,
      trophyScore: score,
      medal,
      weightKg: a.weightKg,
      hitOrgan: a.lastHitOrgan,
      lethality: a.woundLethality,
      weaponName: a.killedByPredator ? 'Predator Kill' : a.lastHitWeapon,
      ammoName: a.killedByPredator ? 'Natural Ecosystem' : a.lastHitAmmo,
      shotDistance: a.lastHitDistance,
      quickKillBonus,
      creditsEarned,
      xpEarned,
      killedByPredator: a.killedByPredator,
      wounds: a.wounds.map((w) => ({ ...w, organsHit: [...w.organsHit] })),
    };

    this.callbacks.onHarvestOpened(report);
  }

  public collectHarvest(report: HarvestReport): void {
    this.credits += report.creditsEarned;
    this.xp += report.xpEarned;
    this.harvestCount++;
    const newlyUnlocked = !this.discoveredSpecies.has(report.speciesId);
    this.discoveredSpecies.add(report.speciesId);
    this.checkPerkLevelUp();

    // Remove harvested carcass & clear all of its tracks (including focused ones!)
    this.fauna.harvestAnimal(report.animalId, {
      x: this.playerX,
      z: this.playerZ,
    });
    this.tracks.clearTracksForAnimal(report.animalId);
    this.pendingHarvestAnimal = null;
    this.audio.playChime(newlyUnlocked ? 1040 : 920);
    this.showBanner(
      newlyUnlocked
        ? `Trophy Collected (+${report.creditsEarned}₡) • New Glossary Entry: ${report.speciesName}!`
        : `Trophy Collected (+${report.creditsEarned}₡) — Animal tracks cleared`
    );
    this.saveGame(true);
    this.emitHud();
  }

  private getMaxStamina(): number {
    return 100 + (this.perks.endurance_reserve || 0) * 10;
  }

  private checkPerkLevelUp(): void {
    let leveledUp = false;
    let required = Math.max(350, (this.harvestCount + 1) * 280);
    while (this.xp >= required) {
      this.xp -= required;
      this.perkPoints++;
      leveledUp = true;
      required = Math.max(350, (this.harvestCount + this.perkPoints + 1) * 280);
    }
    if (leveledUp) {
      this.showBanner('Level Up! +1 Hunting Perk Point available [P]');
    }
  }

  // Shop / Perk / Rest Actions
  public buyWeapon(id: WeaponId): boolean {
    if (!this.inReserve || !this.isNearOutpost()) {
      this.showBanner('Shop purchases are only allowed near Outpost Camp');
      return false;
    }
    const def = WEAPON_DEFS[id];
    if (this.ownedWeapons.includes(id) || this.credits < def.price) return false;
    this.credits -= def.price;
    this.ownedWeapons.push(id);
    // Grant and mount stock attachments shipped with the weapon (e.g., Bow sight & stabilizer)
    const stock = STOCK_WEAPON_ATTACHMENTS[id];
    if (stock) {
      for (const slot of ['optic', 'barrel', 'magazine'] as AttachmentSlot[]) {
        const attId = stock[slot];
        if (attId) {
          if (!this.ownedAttachments.includes(attId)) {
            this.ownedAttachments.push(attId);
          }
          this.weaponAttachments[id][slot] = attId;
        }
      }
      syncWeaponAttachmentVisuals(this.viewModels, this.weaponAttachments);
    }
    this.selectWeapon(id);
    this.audio.playChime(760);
    this.saveGame(true);
    this.emitHud();
    return true;
  }

  public buyAttachment(id: AttachmentId): boolean {
    if (!this.inReserve || !this.isNearOutpost()) {
      this.showBanner('Shop purchases are only allowed near Outpost Camp');
      return false;
    }
    const def = ATTACHMENT_DEFS[id];
    if (this.ownedAttachments.includes(id) || this.credits < def.price) return false;
    this.credits -= def.price;
    this.ownedAttachments.push(id);
    this.audio.playChime(790);
    this.showBanner(`Purchased ${def.name} — Mount in Inventory [I]`);
    this.saveGame(true);
    this.emitHud();
    return true;
  }

  public equipAttachment(weaponId: WeaponId, attachmentId: AttachmentId): boolean {
    if (!this.ownedWeapons.includes(weaponId)) return false;
    if (!this.ownedAttachments.includes(attachmentId)) return false;
    const def = ATTACHMENT_DEFS[attachmentId];
    if (!def.compatibleWeapons.includes(weaponId)) return false;

    this.weaponAttachments[weaponId] = {
      ...this.weaponAttachments[weaponId],
      [def.slot]: attachmentId,
    };
    const eff = getEffectiveWeaponStats(weaponId, this.weaponAttachments[weaponId]);
    if (this.magAmmo[weaponId] > eff.magSize) {
      const overflow = this.magAmmo[weaponId] - eff.magSize;
      this.magAmmo[weaponId] = eff.magSize;
      this.ammoReserve[this.activeAmmoByWeapon[weaponId]] += overflow;
    }
    syncWeaponAttachmentVisuals(this.viewModels, this.weaponAttachments);
    this.audio.playChime(660);
    this.saveGame(true);
    this.emitHud();
    return true;
  }

  public removeAttachment(weaponId: WeaponId, slot: AttachmentSlot): void {
    if (!this.ownedWeapons.includes(weaponId)) return;
    if (!this.weaponAttachments[weaponId]?.[slot]) return;
    this.weaponAttachments[weaponId] = {
      ...this.weaponAttachments[weaponId],
      [slot]: null,
    };
    const eff = getEffectiveWeaponStats(weaponId, this.weaponAttachments[weaponId]);
    if (this.magAmmo[weaponId] > eff.magSize) {
      const overflow = this.magAmmo[weaponId] - eff.magSize;
      this.magAmmo[weaponId] = eff.magSize;
      this.ammoReserve[this.activeAmmoByWeapon[weaponId]] += overflow;
    }
    syncWeaponAttachmentVisuals(this.viewModels, this.weaponAttachments);
    this.audio.playChime(440);
    this.saveGame(true);
    this.emitHud();
  }

  public buyAmmo(ammoId: AmmoTypeId): boolean {
    if (!this.inReserve || !this.isNearOutpost()) {
      this.showBanner('Shop purchases are only allowed near Outpost Camp');
      return false;
    }
    const def = AMMO_DEFS[ammoId];
    if (this.credits < def.cost) return false;
    this.credits -= def.cost;
    this.ammoReserve[ammoId] += def.packSize;
    this.audio.playChime(680);
    this.saveGame(true);
    this.emitHud();
    return true;
  }

  public buyEquipment(id: EquipmentId): boolean {
    if (!this.inReserve || !this.isNearOutpost()) {
      this.showBanner('Shop purchases are only allowed near Outpost Camp');
      return false;
    }
    const def = EQUIPMENT_DEFS[id];
    const totalOwned =
      this.ownedEquipment[id] + (id === 'tree_stand' ? this.deployedStands.size : 0);
    if (totalOwned >= def.maxOwned || this.credits < def.price) return false;
    this.credits -= def.price;
    this.ownedEquipment[id]++;
    this.equippedEquipment[id] = true;
    this.audio.playChime(780);
    this.showBanner(`Purchased & Equipped ${def.name}`);
    this.saveGame(true);
    this.emitHud();
    return true;
  }

  public toggleEquipEquipment(id: EquipmentId): void {
    if (this.ownedEquipment[id] <= 0) return;
    this.equippedEquipment[id] = !this.equippedEquipment[id];
    if (id === 'tree_stand') {
      if (this.equippedEquipment[id]) {
        this.selectTreeStandTool();
        this.saveGame(true);
        return;
      } else {
        this.treeStandInHand = false;
        this.clearStandPreview();
      }
    }
    this.audio.playChime(this.equippedEquipment[id] ? 700 : 420);
    this.saveGame(true);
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
    this.saveGame(true);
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
    this.saveGame(true);
    this.emitHud();
  }

  public upgradePerk(perkId: PerkId): boolean {
    const def = PERK_DEFS[perkId];
    const cur = this.perks[perkId];
    if (this.perkPoints <= 0 || cur >= def.maxRank) return false;
    this.perkPoints--;
    this.perks[perkId] = cur + 1;
    this.audio.playChime(880);
    this.saveGame(true);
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
    this.stamina = this.getMaxStamina();
    // Shift weather slightly on rest
    const roll = Math.random();
    this.weather =
      roll < 0.14
        ? 'heavy_rain'
        : roll < 0.34
          ? 'rain'
          : roll < 0.58
            ? 'mist'
            : 'clear';
    this.windSpeed =
      this.weather === 'heavy_rain'
        ? 7.5 + Math.random() * 5.5
        : this.weather === 'rain'
          ? 4.0 + Math.random() * 3.5
          : this.weather === 'mist'
            ? 2.2 + Math.random() * 3.0
            : 1.5 + Math.random() * 2.5;
    this.windAngle = (this.windAngle + (Math.random() - 0.5) * 1.4) % (Math.PI * 2);
    this.audio.playChime(540);
    this.showBanner(
      `Rested until ${String(Math.floor(targetHour)).padStart(2, '0')}:00 — Wildlife routines shifted`
    );
    this.saveGame(true);
    this.emitHud();
  }

  private isLookingAtCampChair(): boolean {
    const chair = this.world.campChair;
    const dist = Math.hypot(this.playerX - chair.x, this.playerZ - chair.z);
    if (dist >= 2.4) return false;
    const chairY = getTerrainHeight(chair.x, chair.z) + 0.52;
    const toChair = new THREE.Vector3(
      chair.x - this.camera.position.x,
      chairY - this.camera.position.y,
      chair.z - this.camera.position.z
    ).normalize();
    const camDir = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion);
    return camDir.dot(toChair) >= 0.72;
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

    const simulationActive = this.inReserve && !this.menuOpen;

    if (simulationActive) {
      this.simTime += dt;
      // 24h cycle every ~14 minutes (1 hour = 35s)
      // 2 real hours = 1 full 24h planetary cycle (300 real seconds per in-game hour)
      this.timeOfDayHours += dt / 300;
      if (this.timeOfDayHours >= 24) {
        this.timeOfDayHours -= 24;
        this.dayCount++;
      }

      // Weather transitions
      this.weatherTimer -= dt;
      if (this.weatherTimer <= 0) {
        // Paced naturally for the 2-hour day/night cycle (~3 to 5.5 minutes per shift)
        this.weatherTimer = 180 + Math.random() * 160;
        const r = Math.random();
        this.weather =
          r < 0.16
            ? 'heavy_rain'
            : r < 0.36
              ? 'rain'
              : r < 0.62
                ? 'mist'
                : 'clear';
        this.windSpeed =
          this.weather === 'heavy_rain'
            ? 7.5 + Math.random() * 6.0
            : this.weather === 'rain'
              ? 4.0 + Math.random() * 3.5
              : this.weather === 'mist'
                ? 2.4 + Math.random() * 3.0
                : 1.4 + Math.random() * 2.6;
      }
      this.windAngle += Math.sin(this.simTime * 0.05) * 0.02 * dt;
      this.audio.setRainVolume(
        this.weather === 'heavy_rain' ? 1.0 : this.weather === 'rain' ? 0.55 : 0.0,
        this.weather === 'heavy_rain'
      );
      this.audio.setWindSpeed(this.windSpeed);
      if (this.weather === 'heavy_rain') {
        this.thunderTimer -= dt;
        if (this.thunderTimer <= 0) {
          this.thunderTimer = 11 + Math.random() * 14;
          this.audio.playThunder();
        }
      }

      if (this.bannerTimer > 0) {
        this.bannerTimer -= dt;
        if (this.bannerTimer <= 0) this.bannerText = null;
      }
      if (this.hitMarker && this.simTime - this.hitMarker.time > 0.7) {
        this.hitMarker = null;
      }

      this.pollGamepad(dt, simulationActive);
      this.updatePlayer(dt);
      this.updateWeapons(dt);
      this.updateStandPlacementPreview();

      this.autoSaveTimer -= dt;
      if (this.autoSaveTimer <= 0) {
        this.autoSaveTimer = 25;
        this.saveGame(true);
      }
    }

    // Stealth physics readout
    const inBush = !this.activeTreeStandId && !this.isSwimming && this.computeBushConcealment();
    const inTreeStand = this.activeTreeStandId !== null;
    const kb = this.settings.keybindings;
    const padMoving =
      Math.abs(this.gamepadMoveX) > 0.05 || Math.abs(this.gamepadMoveY) > 0.05;
    const isMoving =
      (this.isLocked &&
        (this.keys.has(kb.moveForward) ||
          this.keys.has(kb.moveBack) ||
          this.keys.has(kb.moveLeft) ||
          this.keys.has(kb.moveRight))) ||
      padMoving;
    const isSprinting =
      isMoving &&
      (this.keys.has(kb.sprint) || this.gamepadSprintHeld) &&
      this.stance !== 'prone' &&
      this.stamina > 5;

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
    const weatherVisMod =
      this.weather === 'heavy_rain'
        ? 0.62
        : this.weather === 'rain'
          ? 0.78
          : this.weather === 'mist'
            ? 0.85
            : 1.0;
    const visibilityLevel = THREE.MathUtils.clamp(
      stanceVis * speedVis * brushBonus * cloakBonus * standBonus * weatherVisMod,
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
    const rainNoiseMask =
      this.weather === 'heavy_rain' ? 0.52 : this.weather === 'rain' ? 0.74 : 1.0;
    const noiseLevel = THREE.MathUtils.clamp(
      baseNoise * softStepMod * rainNoiseMask,
      0.02,
      1.0
    );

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

    if (simulationActive) {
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
        this.world.solidObstacles,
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
        (msg) => this.showBanner(msg, 5.0),
        (ev) => {
          const dx = ev.x - this.playerX;
          const dz = ev.z - this.playerZ;
          const dist = Math.hypot(dx, dz);
          // Player right vector is (cos(yaw), -sin(yaw))
          const rightDot = dx * Math.cos(this.yaw) + dz * -Math.sin(this.yaw);
          const pan = dist > 0.5 ? THREE.MathUtils.clamp(rightDot / dist, -1, 1) : 0;
          const rainAudioMask =
            this.weather === 'heavy_rain'
              ? ev.kind === 'step'
                ? 0.45
                : 0.72
              : this.weather === 'rain'
                ? ev.kind === 'step'
                  ? 0.68
                  : 0.86
                : 1.0;
          this.audio.playAnimalSound(
            ev.speciesId,
            ev.isMale,
            ev.kind,
            dist,
            pan,
            rainAudioMask
          );
        }
      );

      this.tracks.update(this.simTime, this.simTime);

      // Ballistics collision
      this.ballistics.update(
        dt,
        this.windAngle,
        this.windSpeed,
        this.fauna.getRaycastTargets(),
        (hit) => {
          const hitAnimal = this.fauna.getById(hit.animalId);
          const impactX = hitAnimal ? hitAnimal.x : this.playerX;
          const impactZ = hitAnimal ? hitAnimal.z : this.playerZ;
          const dirX = hitAnimal ? Math.sin(hitAnimal.yaw) : 0;
          const dirZ = hitAnimal ? Math.cos(hitAnimal.yaw) : 1;

          // Capture exact projectile entry point & incoming direction in the animal's local root space!
          let woundMeta:
            | {
                organsHit: VitalOrgan[];
                localEntry: { x: number; y: number; z: number };
                localDir: { x: number; y: number; z: number };
                overPenetrated: boolean;
              }
            | undefined;
          if (hitAnimal) {
            hitAnimal.root.updateMatrixWorld(true);
            const localEntryVec = hitAnimal.root.worldToLocal(hit.entryPoint.clone());
            const invRootQuat = new THREE.Quaternion();
            hitAnimal.root.getWorldQuaternion(invRootQuat).invert();
            const localDirVec = hit.incomingDir.clone().applyQuaternion(invRootQuat).normalize();
            woundMeta = {
              organsHit: hit.organsHit,
              localEntry: { x: localEntryVec.x, y: localEntryVec.y, z: localEntryVec.z },
              localDir: { x: localDirVec.x, y: localDirVec.y, z: localDirVec.z },
              overPenetrated: hit.overPenetrated,
            };
          }

          const res = this.fauna.applyDamage(
            hit.animalId,
            hit.organ,
            hit.damage,
            hit.bleed,
            hit.penetration,
            hit.weaponName,
            hit.ammoName,
            hit.distance,
            hit.caliberClass,
            { x: this.playerX, z: this.playerZ },
            woundMeta
          );

          // Spawn impact blood splatter right below where the animal was shot, sized by lethality
          if (hitAnimal) {
            this.tracks.spawnBloodSplatter(
              hitAnimal.id,
              hitAnimal.speciesId,
              impactX,
              impactZ,
              dirX,
              dirZ,
              hitAnimal.activity,
              res.lethality,
              hitAnimal.bleedRate,
              this.simTime
            );
          }

          const isVital = res.lethality === 'very_lethal' || res.lethality === 'medium';
          this.audio.playVitalHit(isVital);
          this.hitMarker = { organ: res.organ, lethality: res.lethality, time: this.simTime };
          const organLabel = ORGAN_DISPLAY_NAMES[res.organ];
          const lethLabel = LETHALITY_DISPLAY_NAMES[res.lethality];
          const penTag = hit.deflectedByArmor
            ? ' • Deflected by Hide'
            : hit.overPenetrated
              ? ' • Pass-Through!'
              : hit.stoppedShallow
                ? ' • Round Stopped'
                : '';
          this.showBanner(
            res.diedNow
              ? `Instant Takedown! (${organLabel} • ${lethLabel}${penTag} at ${Math.round(hit.distance)}m)`
              : hit.deflectedByArmor
                ? `Hide Deflection! (${organLabel}${penTag} at ${Math.round(hit.distance)}m)`
                : res.lethality === 'non_lethal'
                  ? `${organLabel} (${lethLabel}${penTag}) at ${Math.round(hit.distance)}m — Leaves blood trail (will survive)`
                  : res.organ === 'limb_bone'
                    ? `Animal Staggered Down! (${organLabel} • ${lethLabel}${penTag} at ${Math.round(hit.distance)}m)`
                    : `Hit ${organLabel} (${lethLabel}${penTag}) at ${Math.round(hit.distance)}m — Track blood trail!`
          );
        },
        (animalId) => this.fauna.getById(animalId)?.speciesId
      );
    }

    // Throttle shadow map re-renders to every 2nd frame (sun moves on a 2h cycle)
    this.shadowFrameCounter++;
    if ((this.shadowFrameCounter & 1) === 0) {
      this.renderer.shadowMap.needsUpdate = true;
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

    const kb = this.settings.keybindings;
    if (this.keys.has(kb.moveForward)) moveDir.add(fwd);
    if (this.keys.has(kb.moveBack)) moveDir.sub(fwd);
    if (this.keys.has(kb.moveRight)) moveDir.add(right);
    if (this.keys.has(kb.moveLeft)) moveDir.sub(right);
    if (this.gamepadMoveY !== 0) moveDir.addScaledVector(fwd, -this.gamepadMoveY);
    if (this.gamepadMoveX !== 0) moveDir.addScaledVector(right, this.gamepadMoveX);

    const moving = moveDir.lengthSq() > 0.001;
    if (moving && moveDir.lengthSq() > 1) moveDir.normalize();

    const holdingFullBowDraw =
      this.activeWeaponId === 'solstice_bow' &&
      this.isDrawingBow &&
      this.bowDrawProgress >= 1.0;
    const wantSprint =
      (this.keys.has(kb.sprint) || this.gamepadSprintHeld) &&
      this.stance !== 'prone' &&
      moving;
    if (wantSprint && this.stamina > 2) {
      this.stamina = Math.max(0, this.stamina - dt * (22 / 3));
    } else if (!holdingFullBowDraw && !this.isHoldingBreath) {
      this.stamina = Math.min(this.getMaxStamina(), this.stamina + dt * 16);
    }
    const sprinting = wantSprint && this.stamina > 4;

    const currentGround = getTerrainHeight(this.playerX, this.playerZ);
    this.waterDepth = Math.max(0, WATER_LEVEL - currentGround);
    this.isSwimming = !this.activeTreeStandId && this.waterDepth > 0.78;
    if (this.isSwimming && this.stance === 'prone') {
      this.stance = 'standing';
    }

    if (this.isSeatedInChair) {
      // Locked to camp chair seat position; mouse panning remains completely free
      this.playerX = this.world.campChair.x;
      this.playerZ = this.world.campChair.z;
      this.playerY = getTerrainHeight(this.playerX, this.playerZ);
      this.isGrounded = true;
      this.verticalVel = 0;
    } else if (this.activeTreeStandId) {
      const deployed = this.deployedStands.get(this.activeTreeStandId);
      if (deployed) {
        const { tree, standHeight, trunkRadius } = deployed;
        const { centerX, centerZ, innerR, outerR } = getTreeStandMetrics(
          tree,
          standHeight,
          trunkRadius
        );
        const minWalkR = innerR + 0.16;
        const maxWalkR = outerR - 0.16;
        if (moving) {
          const candX = this.playerX + moveDir.x * 2.2 * dt;
          const candZ = this.playerZ + moveDir.z * 2.2 * dt;
          const dx = candX - centerX;
          const dz = candZ - centerZ;
          const d = Math.hypot(dx, dz);
          if (d > 0.0001) {
            const clampedR = THREE.MathUtils.clamp(d, minWalkR, maxWalkR);
            this.playerX = centerX + (dx / d) * clampedR;
            this.playerZ = centerZ + (dz / d) * clampedR;
          }
        }
        this.playerY = tree.y + standHeight + 0.08;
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

      // Solid collision against tall mushroom tree trunks, thorny bramble bushes & basalt boulders
      for (const obs of this.world.solidObstacles) {
        const dx = nextX - obs.x;
        const dz = nextZ - obs.z;
        const minD = obs.radius + 0.42;
        const dSq = dx * dx + dz * dz;
        if (dSq < minD * minD && dSq > 0.0001) {
          const d = Math.sqrt(dSq);
          nextX = obs.x + (dx / d) * minD;
          nextZ = obs.z + (dz / d) * minD;
        }
      }

      // Solid collision against round camp props (fire pit, floodlight tripods, fence pylons, tent door posts)
      for (const obs of this.world.campCircleColliders) {
        const dx = nextX - obs.x;
        const dz = nextZ - obs.z;
        const minD = obs.radius + 0.36;
        const dSq = dx * dx + dz * dz;
        if (dSq < minD * minD && dSq > 0.0001) {
          const d = Math.sqrt(dSq);
          nextX = obs.x + (dx / d) * minD;
          nextZ = obs.z + (dz / d) * minD;
        }
      }

      // Oriented box collision against camp crates, map table, weapon rack, radar console, cooler, cot, desk & chair
      const playerR = 0.36;
      for (const box of this.world.campBoxColliders) {
        const dx = nextX - box.x;
        const dz = nextZ - box.z;
        const cosY = Math.cos(box.yaw);
        const sinY = Math.sin(box.yaw);
        let lx = dx * cosY - dz * sinY;
        let lz = dx * sinY + dz * cosY;
        const limX = box.halfW + playerR;
        const limZ = box.halfD + playerR;
        if (Math.abs(lx) < limX && Math.abs(lz) < limZ) {
          const penX = limX - Math.abs(lx);
          const penZ = limZ - Math.abs(lz);
          if (penX < penZ) {
            lx = lx >= 0 ? limX : -limX;
          } else {
            lz = lz >= 0 ? limZ : -limZ;
          }
          nextX = box.x + lx * cosY + lz * sinY;
          nextZ = box.z - lx * sinY + lz * cosY;
        }
      }

      // Solid perimeter holographic barrier fence segments (open only at front SE gateway)
      for (const seg of this.world.campFenceSegments) {
        const abx = seg.bx - seg.ax;
        const abz = seg.bz - seg.az;
        const lenSq = abx * abx + abz * abz;
        if (lenSq < 0.0001) continue;
        const t = THREE.MathUtils.clamp(
          ((nextX - seg.ax) * abx + (nextZ - seg.az) * abz) / lenSq,
          0,
          1
        );
        const cx = seg.ax + abx * t;
        const cz = seg.az + abz * t;
        const dx = nextX - cx;
        const dz = nextZ - cz;
        const dSq = dx * dx + dz * dz;
        const minFenceD = 0.42;
        if (dSq < minFenceD * minFenceD && dSq > 0.00001) {
          const d = Math.sqrt(dSq);
          nextX = cx + (dx / d) * minFenceD;
          nextZ = cz + (dz / d) * minFenceD;
        }
      }

      // Enterable Camp Geodesic Tent wall & zippered flap ring collision
      const prevTentDx = this.playerX - OUTPOST_POS.x;
      const prevTentDz = this.playerZ - OUTPOST_POS.z;
      const wasInsideTent = Math.hypot(prevTentDx, prevTentDz) < 3.68;

      const tentDx = nextX - OUTPOST_POS.x;
      const tentDz = nextZ - OUTPOST_POS.z;
      const tentDist = Math.hypot(tentDx, tentDz);
      const tentWallR = 3.72;
      const inDoorCorridor =
        this.world.isTentFlapsOpen() &&
        tentDz > 2.2 &&
        Math.abs(tentDx) < 0.72;

      if (!inDoorCorridor) {
        if (!wasInsideTent && tentDist < tentWallR + 0.38 && tentDist > 0.001) {
          // Keep outside player from clipping through closed flaps or exterior tent walls
          const pushR = tentWallR + 0.38;
          nextX = OUTPOST_POS.x + (tentDx / tentDist) * pushR;
          nextZ = OUTPOST_POS.z + (tentDz / tentDist) * pushR;
        } else if (wasInsideTent && tentDist > tentWallR - 0.45) {
          // Keep inside player within interior floor unless exiting through open doorway
          const maxR = tentWallR - 0.45;
          nextX = OUTPOST_POS.x + (tentDx / tentDist) * maxR;
          nextZ = OUTPOST_POS.z + (tentDz / tentDist) * maxR;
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
    const targetEye = this.isSeatedInChair
      ? 1.15
      : this.isSwimming
        ? 1.56
        : this.stance === 'prone'
          ? 0.42
          : this.stance === 'crouching'
            ? 1.05
            : 1.72;
    this.eyeHeight = THREE.MathUtils.lerp(this.eyeHeight, targetEye, Math.min(1, dt * 11));

    // Footstep / swim stroke sound & subtle headbob
    let bobY = 0;
    if (this.isSeatedInChair) {
      bobY = 0;
    } else if (this.isSwimming) {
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

    // Hold Breath mechanic while aiming or drawing bow (Shift / LS Click): -50% sway at stamina cost
    const wantHoldBreath =
      (this.isAiming || this.isDrawingBow) &&
      (this.keys.has(this.settings.keybindings.sprint) || this.gamepadSprintHeld);
    if (wantHoldBreath && this.stamina > 1) {
      this.isHoldingBreath = true;
      this.stamina = Math.max(0, this.stamina - dt * 12);
      if (this.stamina <= 0.5) {
        this.isHoldingBreath = false;
        this.showBanner('Out of breath — Stamina depleted');
      }
    } else {
      this.isHoldingBreath = false;
    }

    // Optic sway (doubled base 0.0144) reduced by stance, Hold Breath (-50%), Steady Breath perk & attachments
    const activeEffSway = this.activeWeaponId
      ? getEffectiveWeaponStats(
          this.activeWeaponId,
          this.weaponAttachments[this.activeWeaponId]
        ).swayScale
      : 1.0;
    const stanceSwayMul =
      this.stance === 'prone' ? 0.125 : this.stance === 'crouching' ? 0.25 : 1.0;
    const breathMod = this.isHoldingBreath ? 0.5 : 1.0;
    const swayMod = Math.max(0.1, (1 - this.perks.steady_breath * 0.45) * activeEffSway);
    const swayAmt =
      this.isAiming || this.isDrawingBow
        ? 0.0144 * stanceSwayMul * swayMod * breathMod
        : 0;
    const swayX = Math.sin(this.simTime * 1.4) * swayAmt;
    const swayY = Math.cos(this.simTime * 2.1) * swayAmt;

    this.camera.position.set(
      this.playerX,
      this.playerY + this.eyeHeight + bobY,
      this.playerZ
    );
    this.camera.rotation.set(
      this.pitch + swayY + this.recoilPitch,
      this.yaw + swayX + this.recoilYaw,
      0,
      'YXZ'
    );
  }

  private updateWeapons(dt: number): void {
    if (this.fireCooldown > 0) this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    if (this.isReloading && this.activeWeaponId) {
      this.reloadTimer -= dt;
      if (this.reloadTimer <= 0) {
        this.isReloading = false;
        const effReload = getEffectiveWeaponStats(
          this.activeWeaponId,
          this.weaponAttachments[this.activeWeaponId]
        );
        const ammoId = this.activeAmmoByWeapon[this.activeWeaponId];
        const needed = effReload.magSize - this.magAmmo[this.activeWeaponId];
        const take = Math.min(needed, this.ammoReserve[ammoId]);
        this.magAmmo[this.activeWeaponId] += take;
        this.ammoReserve[ammoId] -= take;
      }
    }

    // Slow compound bow draw pullback & full-draw stamina drain (0.5x sprint drain = 3.67/s out of 100)
    if (
      this.activeWeaponId !== 'solstice_bow' ||
      this.isSwimming ||
      this.isReloading ||
      this.magAmmo.solstice_bow <= 0
    ) {
      this.isDrawingBow = false;
      this.bowDrawProgress = Math.max(0, this.bowDrawProgress - dt * 3.5);
    } else if (this.isDrawingBow) {
      const bowRank = this.perks.bow_mastery || 0;
      const drawSpeedMul = 1 + bowRank * 0.15;
      const staminaDrainMul = Math.max(0.4, 1 - bowRank * 0.15);
      this.bowDrawProgress = Math.min(1, this.bowDrawProgress + (dt / 1.15) * drawSpeedMul);
      if (this.bowDrawProgress >= 1.0) {
        this.stamina = Math.max(0, this.stamina - dt * ((22 / 3) * 0.5) * staminaDrainMul);
        if (this.stamina <= 0.5) {
          this.isDrawingBow = false;
          this.showBanner('Stamina depleted — Bow draw released');
        }
      }
    } else {
      this.bowDrawProgress = Math.max(0, this.bowDrawProgress - dt * 2.4);
    }
    const reloadProgress =
      this.isReloading && this.reloadDuration > 0
        ? THREE.MathUtils.clamp(1 - this.reloadTimer / this.reloadDuration, 0, 1)
        : 0;
    updateBowDrawAnimation(
      this.viewModels.solstice_bow,
      this.bowDrawProgress,
      this.magAmmo.solstice_bow > 0 && !this.isReloading,
      this.activeWeaponId === 'solstice_bow' && this.isReloading ? reloadProgress : 0
    );
    for (const wId of ['viper7', 'thumper_carbine', 'obsidian_magnum'] as WeaponId[]) {
      updateWeaponReloadAnimation(
        wId,
        this.viewModels[wId],
        this.activeWeaponId === wId && this.isReloading ? reloadProgress : 0
      );
    }

    this.recoilKick = THREE.MathUtils.lerp(this.recoilKick, 0, Math.min(1, dt * 11));
    this.recoilPitch = THREE.MathUtils.lerp(this.recoilPitch, 0, Math.min(1, dt * 6.5));
    this.recoilYaw = THREE.MathUtils.lerp(this.recoilYaw, 0, Math.min(1, dt * 7.5));
    this.recoilRotX = THREE.MathUtils.lerp(this.recoilRotX, 0, Math.min(1, dt * 9.5));
    if (Math.abs(this.recoilPitch) < 0.0002) this.recoilPitch = 0;
    if (Math.abs(this.recoilYaw) < 0.0002) this.recoilYaw = 0;
    if (Math.abs(this.recoilRotX) < 0.0004) this.recoilRotX = 0;
    this.weaponMount.rotation.x = this.recoilRotX;

    if (this.muzzleFlashTimer > 0) {
      this.muzzleFlashTimer = Math.max(0, this.muzzleFlashTimer - dt);
      const frac = this.muzzleFlashTimer / 0.065;
      this.muzzleFlashLight.intensity = 5.5 * frac;
      this.muzzleFlashGroup.scale.multiplyScalar(0.94 + frac * 0.06);
      if (this.muzzleFlashTimer <= 0) {
        this.muzzleFlashGroup.visible = false;
        this.muzzleFlashLight.intensity = 0;
      }
    }

    const eff = this.activeWeaponId
      ? getEffectiveWeaponStats(
          this.activeWeaponId,
          this.weaponAttachments[this.activeWeaponId]
        )
      : null;
    const targetFov =
      this.isAiming && eff
        ? eff.hasScopeOverlay &&
          this.activeWeaponId !== 'binoculars' &&
          eff.adsFovHigh !== null &&
          this.scopeZoomHigh
          ? eff.adsFovHigh
          : eff.adsFov
        : 72;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, Math.min(1, dt * 12));
      this.camera.updateProjectionMatrix();
    }

    const hideViewmodel =
      !this.activeWeaponId ||
      this.isSwimming ||
      (this.isAiming && !!eff?.hasScopeOverlay);
    this.weaponMount.visible = !hideViewmodel;

    const isBowAds = this.activeWeaponId === 'solstice_bow' && this.isAiming;
    // Shift bow riser right (+0.088) so the frame stays clear of center POV while the offset sight (x=-0.088, y=0.08) aligns dead-center
    const targetX = isBowAds ? 0.088 : this.isAiming ? 0.0 : 0.23;
    const targetY = isBowAds ? -0.08 : this.isAiming ? -0.11 : -0.2;
    const targetZ =
      (isBowAds ? -0.26 : this.isAiming ? -0.24 : -0.34) +
      this.recoilKick -
      (this.activeWeaponId === 'solstice_bow' ? this.bowDrawProgress * 0.03 : 0);
    this.weaponMount.position.lerp(new THREE.Vector3(targetX, targetY, targetZ), Math.min(1, dt * 14));
  }

  private findSpottedAnimal(): HUDState['spotTarget'] {
    if (!this.isAiming || this.perks.optic_telemetry <= 0) return null;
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
      healthPct:
        this.perks.optic_telemetry >= 2
          ? Math.round((a.health / a.maxHealth) * 100)
          : null,
      vitalHint: this.perks.vital_eye > 0,
    };
  }

  private findNearbyUndiscoveredZone(): NeedZone | null {
    let best: NeedZone | null = null;
    let bestD = Infinity;
    for (const z of this.needZones) {
      if (z.discovered) continue;
      const d = Math.hypot(z.x - this.playerX, z.z - this.playerZ);
      if (d < z.radius + 3.5 && d < bestD) {
        best = z;
        bestD = d;
      }
    }
    return best;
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
    const inspectRange = 6.5 * (1 + this.perks.vital_eye * 0.3);
    const trk = this.tracks.findLookedAtTrack(
      this.camera.position,
      camDir,
      inspectRange
    );
    const deadAnimal = this.findNearbyDeadAnimal();

    const activeEff = this.activeWeaponId
      ? getEffectiveWeaponStats(
          this.activeWeaponId,
          this.weaponAttachments[this.activeWeaponId]
        )
      : null;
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
      treeStandHeight: deployedStand ? deployedStand.standHeight : 0,
      concealment,
      visibilityLevel,
      noiseLevel,
      stamina: this.stamina,
      maxStamina: this.getMaxStamina(),
      health: this.health,
      timeOfDayHours: this.timeOfDayHours,
      dayCount: this.dayCount,
      weather: this.weather,
      windAngle: this.windAngle,
      windSpeed: this.windSpeed,
      activeWeaponId: this.activeWeaponId,
      activeToolbarSlot: (() => {
        const idx = this.treeStandInHand
          ? this.toolbarSlots.indexOf('tree_stand')
          : this.activeWeaponId
            ? this.toolbarSlots.indexOf(this.activeWeaponId)
            : -1;
        return idx >= 0 ? idx + 1 : 0;
      })(),
      toolbarSlots: [...this.toolbarSlots],
      treeStandEquippedInHand: this.treeStandInHand,
      activeAmmoId: activeAmmo,
      ammoInMag: this.activeWeaponId ? this.magAmmo[this.activeWeaponId] : 0,
      magSize: activeEff ? activeEff.magSize : 0,
      ammoReserve: { ...this.ammoReserve },
      ownedWeapons: [...this.ownedWeapons],
      activeAmmoByWeapon: { ...this.activeAmmoByWeapon },
      ownedAttachments: [...this.ownedAttachments],
      weaponAttachments: {
        viper7: { ...this.weaponAttachments.viper7 },
        solstice_bow: { ...this.weaponAttachments.solstice_bow },
        thumper_carbine: { ...this.weaponAttachments.thumper_carbine },
        obsidian_magnum: { ...this.weaponAttachments.obsidian_magnum },
        binoculars: { ...this.weaponAttachments.binoculars },
      },
      ownedEquipment: { ...this.ownedEquipment },
      equippedEquipment: { ...this.equippedEquipment },
      deployedStandCount: this.deployedStands.size,
      isAiming: this.isAiming,
      isHoldingBreath: this.isHoldingBreath,
      scopeZoomHigh: this.scopeZoomHigh,
      scopeZoomLabel:
        activeEff && activeEff.hasScopeOverlay
          ? activeEff.adsFovHigh !== null && activeEff.zoomLabelHigh
            ? `${this.scopeZoomHigh ? activeEff.zoomLabelHigh : activeEff.zoomLabelLow} BALLISTIC • [SCROLL]`
            : `${activeEff.zoomLabelLow} BALLISTIC`
          : undefined,
      isReloading: this.isReloading,
      isDrawingBow: this.isDrawingBow,
      bowDrawProgress: this.bowDrawProgress,
      hasScopeOverlay: activeEff ? activeEff.hasScopeOverlay : false,
      spotTarget: this.findSpottedAnimal(),
      trackPrompt: this.tracks.buildPrompt(trk, this.simTime),
      zonePrompt: (() => {
        const nz = this.findNearbyUndiscoveredZone();
        return nz ? { id: nz.id, label: nz.label, type: nz.type } : null;
      })(),
      treePrompt: this.getTreeStandPrompt(),
      harvestPrompt: deadAnimal
        ? { animalId: deadAnimal.id, speciesName: deadAnimal.config.name }
        : null,
      tentPrompt:
        !this.isSeatedInChair &&
        Math.hypot(
          this.playerX - this.world.tentDoorPos.x,
          this.playerZ - this.world.tentDoorPos.z
        ) < 2.65
          ? this.world.isTentFlapsOpen()
            ? 'close'
            : 'open'
          : null,
      chairPrompt: this.isSeatedInChair
        ? 'stand'
        : !this.isSwimming &&
            !this.activeTreeStandId &&
            this.isLookingAtCampChair()
          ? 'sit'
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
      discoveredSpecies: Array.from(this.discoveredSpecies),
      recentBanner: this.bannerText,
      hitMarker: this.hitMarker,
    });
  }
}
