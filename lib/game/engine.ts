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
import { buildHoverBikeMesh } from './hoverbike';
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
  HunterStats,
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
  DigitizableProp,
  getTreeStalkRadius,
  CampInstance,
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

  // Tactical Hover Bike (parked outside Base Outpost; 2.5x player sprint speed = 23.0 m/s)
  private bikeGroup!: THREE.Group;
  private bikeThrusters: THREE.Mesh[] = [];
  private bikeUpdateDash: ((x: number, z: number, yaw: number, speedMs: number, camps: { x: number; z: number; discovered: boolean; name?: string }[], viewRange?: number) => void) | null = null;
  private bikeDashTimer = 0;
  private bikeMapZoomIndex = 2; // 0..6 => [60, 110, 180, 280, 420, 620, 900]m range
  private static readonly BIKE_MAP_RANGES = [60, 110, 180, 280, 420, 620, 900];
  private bikeX = OUTPOST_POS.x + 8.5;
  private bikeZ = OUTPOST_POS.z + 11.5;
  private bikeYaw = -0.35;
  private bikeSpeed = 0;
  private bikeBank = 0;
  private bikePitch = 0;
  private isRidingBike = false;
  private weaponBeforeBike: WeaponId | null = null;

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
  private seatedCampId: string | null = null;
  private campTentYaws = new Map<string, number>();
  private lastCampLodX = 1e9;
  private lastCampLodZ = 1e9;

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
  private readonly maxLevel = 50;
  private credits = 450;
  private xp = 0;
  private level = 1;
  private perkPoints = 1;
  private harvestCount = 0;
  private discoveredSpecies = new Set<SpeciesId>();
  private hunterStats: HunterStats = {
    distanceTraveled: 0,
    harvestsBySpecies: {},
    furthestHitByWeapon: {},
  };
  private lastTrackedX: number | null = null;
  private lastTrackedZ: number | null = null;
  private discoveredCampIds = new Set<string>(['main']);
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
    titan_338: 'polymer_ap',
    solstice_bow: 'standard_arrow',
    phantom_crossbow: 'standard_bolt',
    thumper_carbine: 'soft_point',
    obsidian_magnum: 'heavy_slug',
    dustwind_revolver: 'soft_point',
    ironclad_12g: 'buckshot_12g',
    binoculars: 'soft_point',
  };
  private magAmmo: Record<WeaponId, number> = {
    viper7: 5,
    titan_338: 4,
    solstice_bow: 1,
    phantom_crossbow: 1,
    thumper_carbine: 6,
    obsidian_magnum: 6,
    dustwind_revolver: 6,
    ironclad_12g: 5,
    binoculars: 0,
  };
  private ammoReserve: Record<AmmoTypeId, number> = {
    soft_point: 20,
    polymer_ap: 0,
    standard_arrow: 12,
    mid_arrow: 8,
    heavy_broadhead: 0,
    tracker_arrow: 8,
    standard_bolt: 12,
    mid_bolt: 8,
    heavy_bolt: 8,
    tracker_bolt: 8,
    heavy_slug: 12,
    buckshot_12g: 20,
    rifled_slug_12g: 16,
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
    arrow_retrieval: 0,
  };

  private bannerText: string | null = null;
  private bannerTimer = 0;
  private hitMarker: { organ: VitalOrgan; lethality: WoundLethality; time: number } | null = null;

  // Digitizer camp relocation & digital storage tool state
  private digitizerEquipped = false;
  private digitizerMenuOpen = false;
  private digitizerViewModel!: THREE.Group;
  private digitizerStoredIds = new Set<string>();
  private digitizerTargetProp: DigitizableProp | null = null;
  private digitizerHeldProp: DigitizableProp | null = null;
  private digitizerHeldYaw = 0;
  private digitizerHeldOrig: { x: number; y: number; z: number; yaw: number } | null = null;
  private digitizerHighlightBox!: THREE.LineSegments;
  private digitizerHighlightMat!: THREE.LineBasicMaterial;
  private digitizerPlacementValid = true;
  private bikeRecallActive = false;
  private bikeRecallOrig: { x: number; y: number; z: number; yaw: number } | null = null;
  private bikeRecallYaw = 0;
  private bikeRecallValid = true;
  private digitizerCoilRings: THREE.Mesh[] = [];
  private radialWheelOpen = false;
  private radialWheelSelectedSlot: number | null = null;
  private pendingHarvestAnimal: AnimalEntity | null = null;
  private settings: GameSettings = {
    resolutionPreset: 'native',
    renderScale: 1.0,
    cameraSensitivity: 1.0,
    cameraFov: 72,
    gamepadSensitivity: 1.0,
    crosshairStyle: 'retro_cross',
    scopeReticleStyle: 'ballistic_grid',
    audio: { ...DEFAULT_AUDIO_SETTINGS },
    keybindings: { ...DEFAULT_KEYBINDINGS },
    gamepadBindings: { ...CLEAN_DEFAULT_GAMEPAD_BINDINGS },
  };
  private gamepadMoveX = 0;
  private gamepadMoveY = 0;
  private touchMoveX = 0;
  private touchMoveY = 0;
  private touchSprintHeld = false;
  private touchControlsActive = false;
  private gamepadSprintHeld = false;
  private gamepadAimActive = false;
  private gamepadFireHeld = false;
  private prevGamepadButtons: boolean[] = [];
  private connectedPadName: string | null = null;

  private rafId = 0;
  private lastFrameMs = 0;
  private hudEmitAccum = 0;
  private fpsFrames = 0;
  private fpsAccum = 0;
  private currentFps = 0;
  private lastSceneCalls = 0;
  private lastSceneTris = 0;
  private lastSceneMs = 0;
  private gpuNameShort = '';
  private topPerfOffender = '';
  private gpuDiagLogged = false;
  private disposed = false;
  private inReserve = false;
  private menuOpen = true;
  private intentionalMenuUnlock = false;
  private lastBlurTime = 0;
  private autoSaveTimer = 25;

  private spotRaycaster = new THREE.Raycaster();
  private envRangeRaycaster = new THREE.Raycaster();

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
    this.renderer.toneMappingExposure = 1.12;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();

    // Bake lightweight procedural alien PMREM environment map so all metallic facets
    // (weapons, scopes, floodlights, radar, crates) catch rich cool-teal/amber reflections!
    {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      const envScene = new THREE.Scene();
      const envGeo = new THREE.SphereGeometry(20, 16, 12);
      const envMat = new THREE.ShaderMaterial({
        side: THREE.BackSide,
        vertexShader: /* glsl */ `
          varying vec3 vPos;
          void main() {
            vPos = normalize(position);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          varying vec3 vPos;
          void main() {
            float y = vPos.y;
            vec3 zenith = vec3(0.08, 0.22, 0.42);
            vec3 horizon = vec3(0.18, 0.48, 0.56);
            vec3 ground = vec3(0.10, 0.08, 0.14);
            vec3 warmRim = vec3(0.85, 0.52, 0.22) * pow(max(dot(vPos, normalize(vec3(0.7, 0.25, 0.5))), 0.0), 8.0);
            vec3 sky = mix(horizon, zenith, smoothstep(0.0, 0.65, y));
            vec3 col = y >= 0.0 ? sky : mix(horizon * 0.55, ground, smoothstep(0.0, -0.5, y));
            gl_FragColor = vec4(col + warmRim, 1.0);
          }
        `,
      });
      envScene.add(new THREE.Mesh(envGeo, envMat));
      const envRT = pmrem.fromScene(envScene, 0.04);
      this.scene.environment = envRT.texture;
      envGeo.dispose();
      envMat.dispose();
      pmrem.dispose();
    }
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

    // World, Fauna, Tracking, Ballistics (timed for startup profiling)
    const t0 = performance.now();
    this.needZones = createNeedZones();
    this.world = buildAlienWorld(this.scene, this.needZones);
    const tWorld = performance.now();

    // Build Tactical Hover Bike parked outside Base Outpost front perimeter
    const bike = buildHoverBikeMesh();
    const tBike = performance.now();
    this.bikeGroup = bike.root;
    this.bikeGroup.name = 'HoverBike';
    this.bikeThrusters = bike.thrusterCones;
    this.bikeUpdateDash = bike.updateDash;
    this.bikeGroup.position.set(
      this.bikeX,
      Math.max(getTerrainHeight(this.bikeX, this.bikeZ), WATER_LEVEL) + 0.52,
      this.bikeZ
    );
    this.bikeGroup.rotation.y = this.bikeYaw;
    this.bikeUpdateDash?.(this.bikeX, this.bikeZ, this.bikeYaw, 0, [
      { x: OUTPOST_POS.x, z: OUTPOST_POS.z, discovered: true, name: 'Base Outpost' },
    ]);
    this.scene.add(this.bikeGroup);

    // Enable crisp anisotropic texture filtering (up to 4x) across world materials
    const maxAniso = Math.min(4, this.renderer.capabilities.getMaxAnisotropy());
    const seenTex = new Set<THREE.Texture>();
    this.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        const sm = m as THREE.MeshStandardMaterial;
        for (const t of [sm.map, sm.bumpMap, sm.normalMap, sm.roughnessMap, sm.emissiveMap]) {
          if (t && !seenTex.has(t)) {
            seenTex.add(t);
            t.anisotropy = maxAniso;
          }
        }
      }
    });
    this.fauna = new FaunaManager(this.scene, this.needZones);
    const tFauna = performance.now();
    this.tracks = new TrackManager(this.scene);
    this.ballistics = new BallisticsSystem(this.scene);

    // Weapon viewmodel mount
    this.viewModels = buildWeaponViewModels();
    console.info(
      `[Xeno Safari Init] world=${(tWorld - t0).toFixed(0)}ms bike=${(tBike - tWorld).toFixed(0)}ms fauna=${(tFauna - tBike).toFixed(0)}ms weapons=${(performance.now() - tFauna).toFixed(0)}ms`
    );
    syncWeaponAttachmentVisuals(this.viewModels, this.weaponAttachments);
    this.camera.add(this.weaponMount);
    for (const key of Object.keys(this.viewModels) as WeaponId[]) {
      this.viewModels[key].visible = key === this.activeWeaponId;
      this.weaponMount.add(this.viewModels[key]);
    }

    // High-detail Handheld Sci-Fi Digitizer viewmodel (4-prong claw emitter, plasma coils, holo-screen & knuckle-guard grip)
    this.digitizerViewModel = new THREE.Group();
    const dCarbon = new THREE.MeshStandardMaterial({ color: 0x20252c, roughness: 0.52, metalness: 0.42 });
    const dTitan = new THREE.MeshStandardMaterial({ color: 0x7e8794, roughness: 0.3, metalness: 0.82 });
    const dDarkMetal = new THREE.MeshStandardMaterial({ color: 0x3b424d, roughness: 0.42, metalness: 0.7 });
    const dCyan = new THREE.MeshBasicMaterial({ color: 0x7ceaff });
    const dCyanSoft = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.58,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    // 1. Rear brushed-titanium receiver & carbon-fiber top cowl
    const dReceiver = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.088, 0.24), dTitan);
    dReceiver.position.set(0, 0.01, 0.08);
    this.digitizerViewModel.add(dReceiver);
    const dTopRail = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.022, 0.21), dCarbon);
    dTopRail.position.set(0, 0.06, 0.08);
    this.digitizerViewModel.add(dTopRail);

    // Side rotary dial, twin buttons & subtle cyan status dots on left/right receiver
    for (const sx of [-1, 1]) {
      const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.016, 12), dDarkMetal);
      dial.rotation.z = Math.PI / 2;
      dial.position.set(sx * 0.048, 0.022, 0.13);
      this.digitizerViewModel.add(dial);
      const btn = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.012, 0.018), dDarkMetal);
      btn.position.set(sx * 0.046, 0.012, 0.08);
      this.digitizerViewModel.add(btn);
      const sLed = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.006, 0.008), dCyan);
      sLed.position.set(sx * 0.046, 0.012, 0.055);
      this.digitizerViewModel.add(sLed);
    }

    // 2. Ergonomic angled grip + enclosed front knuckle-guard loop + 3 battery bars on heel
    const dGrip = new THREE.Mesh(new THREE.BoxGeometry(0.054, 0.165, 0.072), dCarbon);
    dGrip.position.set(0, -0.095, 0.145);
    dGrip.rotation.x = 0.28;
    this.digitizerViewModel.add(dGrip);
    const dGripBack = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.032, 0.086), dTitan);
    dGripBack.position.set(0, -0.17, 0.168);
    dGripBack.rotation.x = 0.28;
    this.digitizerViewModel.add(dGripBack);
    for (let bi = -1; bi <= 1; bi++) {
      const bat = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.016, 0.01), dCyan);
      bat.position.set(bi * 0.012, -0.168, 0.212);
      bat.rotation.x = 0.28;
      this.digitizerViewModel.add(bat);
    }
    // Lower knuckle-guard bar connecting bottom of grip forward to mid-chassis
    const dGuardBot = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.024, 0.16), dTitan);
    dGuardBot.position.set(0, -0.148, 0.07);
    this.digitizerViewModel.add(dGuardBot);
    const dGuardFront = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.14, 0.028), dCarbon);
    dGuardFront.position.set(0, -0.088, -0.01);
    dGuardFront.rotation.x = -0.34;
    this.digitizerViewModel.add(dGuardFront);
    // Trigger
    const dTrigger = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.042, 0.02), dDarkMetal);
    dTrigger.position.set(0, -0.052, 0.08);
    dTrigger.rotation.x = 0.22;
    this.digitizerViewModel.add(dTrigger);

    // 3. Recessed mid-barrel plasma capacitor drum + side titanium shrouds & cyan LED slits
    const dDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.15, 16), dCarbon);
    dDrum.rotation.x = Math.PI / 2;
    dDrum.position.set(0, 0.01, -0.095);
    this.digitizerViewModel.add(dDrum);
    const dMidTop = new THREE.Mesh(new THREE.BoxGeometry(0.076, 0.032, 0.16), dCarbon);
    dMidTop.position.set(0, 0.052, -0.095);
    this.digitizerViewModel.add(dMidTop);
    const dMidBot = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.028, 0.16), dTitan);
    dMidBot.position.set(0, -0.036, -0.095);
    this.digitizerViewModel.add(dMidBot);
    for (const sx of [-1, 1]) {
      const sideLed = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.008, 0.09), dCyan);
      sideLed.position.set(sx * 0.042, -0.028, -0.095);
      this.digitizerViewModel.add(sideLed);
      const topSideLed = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.007, 0.032), dCyan);
      topSideLed.position.set(sx * 0.044, 0.042, -0.15);
      this.digitizerViewModel.add(topSideLed);
    }

    // 4. Front emitter collar ring + 3 floating concentric cyan induction coils + glowing lens core
    const dMuzzleRing = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.014, 10, 22), dTitan);
    dMuzzleRing.position.set(0, 0.01, -0.185);
    this.digitizerViewModel.add(dMuzzleRing);
    const dInnerAperture = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.038, 0.04, 18), dDarkMetal);
    dInnerAperture.rotation.x = Math.PI / 2;
    dInnerAperture.position.set(0, 0.01, -0.195);
    this.digitizerViewModel.add(dInnerAperture);
    const dLensCore = new THREE.Mesh(new THREE.CircleGeometry(0.029, 18), dCyan);
    dLensCore.rotation.y = Math.PI;
    dLensCore.position.set(0, 0.01, -0.216);
    this.digitizerViewModel.add(dLensCore);

    this.digitizerCoilRings = [];
    for (let ci = 0; ci < 3; ci++) {
      const coil = new THREE.Mesh(
        new THREE.TorusGeometry(0.032 - ci * 0.003, 0.0045, 8, 22),
        ci === 0 ? dCyan : dCyanSoft
      );
      coil.position.set(0, 0.01, -0.22 - ci * 0.034);
      this.digitizerViewModel.add(coil);
      this.digitizerCoilRings.push(coil);
    }

    // 5. Iconic 4-prong articulated gravity claws surrounding emitter muzzle (with cyan tips!)
    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2;
      const claw = new THREE.Group();
      claw.position.set(0, 0.01, -0.185);
      claw.rotation.z = ang;

      const baseJoint = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.024, 0.028), dTitan);
      baseJoint.position.set(0, 0.056, -0.01);
      claw.add(baseJoint);

      const armOuter = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.018, 0.088), dTitan);
      armOuter.position.set(0, 0.078, -0.048);
      armOuter.rotation.x = -0.36;
      claw.add(armOuter);

      const armTip = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.016, 0.078), dDarkMetal);
      armTip.position.set(0, 0.068, -0.115);
      armTip.rotation.x = 0.24;
      claw.add(armTip);

      const tipLed = new THREE.Mesh(new THREE.BoxGeometry(0.011, 0.007, 0.036), dCyan);
      tipLed.position.set(0, 0.058, -0.132);
      tipLed.rotation.x = 0.24;
      claw.add(tipLed);

      this.digitizerViewModel.add(claw);
    }

    // 6. Flip-up translucent cyan holographic wireframe display + flush rear touchscreen
    const hCanvas = document.createElement('canvas');
    hCanvas.width = 256;
    hCanvas.height = 128;
    const hCtx = hCanvas.getContext('2d')!;
    hCtx.fillStyle = 'rgba(8, 36, 58, 0.55)';
    hCtx.fillRect(0, 0, 256, 128);
    hCtx.strokeStyle = 'rgba(125, 211, 252, 0.92)';
    hCtx.lineWidth = 4;
    hCtx.strokeRect(4, 4, 248, 120);
    hCtx.fillStyle = '#7dd3fc';
    hCtx.font = 'bold 18px monospace';
    hCtx.fillText('DIGITIZER', 14, 26);
    // Mini wireframe prop schematic
    hCtx.strokeStyle = 'rgba(103, 232, 249, 0.9)';
    hCtx.lineWidth = 2;
    hCtx.strokeRect(22, 46, 68, 52);
    hCtx.beginPath();
    hCtx.moveTo(22, 46); hCtx.lineTo(42, 34); hCtx.lineTo(110, 34); hCtx.lineTo(90, 46);
    hCtx.moveTo(110, 34); hCtx.lineTo(110, 86); hCtx.lineTo(90, 98);
    hCtx.stroke();
    // Telemetry readout bars
    for (let i = 0; i < 4; i++) {
      hCtx.fillStyle = i === 0 ? '#34d399' : '#38bdf8';
      hCtx.fillRect(132, 46 + i * 16, 98 - i * 14, 8);
    }
    const hTex = new THREE.CanvasTexture(hCanvas);

    const hinge = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.018, 0.024), dDarkMetal);
    hinge.position.set(0, 0.068, 0.005);
    this.digitizerViewModel.add(hinge);

    const holoScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.115, 0.058),
      new THREE.MeshBasicMaterial({
        map: hTex,
        transparent: true,
        opacity: 0.92,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    holoScreen.position.set(0, 0.1, 0.008);
    holoScreen.rotation.x = -0.18;
    this.digitizerViewModel.add(holoScreen);

    // Flush rear-top mini touchscreen right behind hinge
    const touchPad = new THREE.Mesh(new THREE.PlaneGeometry(0.054, 0.068), dCyanSoft);
    touchPad.rotation.x = -Math.PI / 2;
    touchPad.position.set(0, 0.072, 0.062);
    this.digitizerViewModel.add(touchPad);

    this.digitizerViewModel.position.set(0.28, -0.22, -0.44);
    this.digitizerViewModel.rotation.y = 0.08;
    this.digitizerViewModel.visible = false;
    this.weaponMount.add(this.digitizerViewModel);

    // Subtle cyan wireframe highlight box for targeted/held camp props (turns red if outside fence!)
    this.digitizerHighlightMat = new THREE.LineBasicMaterial({ color: 0x67e8f9, transparent: true, opacity: 0.85 });
    this.digitizerHighlightBox = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)),
      this.digitizerHighlightMat
    );
    this.digitizerHighlightBox.visible = false;
    this.scene.add(this.digitizerHighlightBox);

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
    this.spotRaycaster.layers.set(1); // Match animal physics-only hitbox layer
    this.envRangeRaycaster.layers.set(0); // Match rendered terrain/water surface layer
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
    this.audio.initHoverBikeLoop();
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

  public fastTravelToCamp(campId = 'main'): void {
    if (campId !== 'main' && !this.discoveredCampIds.has(campId)) {
      this.showBanner('Discover this camp first to unlock fast travel');
      return;
    }
    this.activeTreeStandId = null;
    this.isSeatedInChair = false;
    this.seatedCampId = null;
    if (this.isRidingBike) {
      this.isRidingBike = false;
      this.bikeSpeed = 0;
      this.activeWeaponId = this.weaponBeforeBike;
    }
    this.isSwimming = false;
    this.isAiming = false;
    this.isHoldingBreath = false;
    this.verticalVel = 0;

    const targetCamp = this.world.camps.find((c) => c.id === campId);
    if (!targetCamp) return;
    this.playerX = targetCamp.tentPos.x;
    this.playerZ = targetCamp.tentPos.z;
    this.playerY = getTerrainHeight(this.playerX, this.playerZ);
    const dx = targetCamp.tentDoorPos.x - targetCamp.tentPos.x;
    const dz = targetCamp.tentDoorPos.z - targetCamp.tentPos.z;
    this.yaw = Math.atan2(-dx, -dz);
    this.pitch = 0;
    targetCamp.setTentFlapsOpen(true);
    this.showBanner(`Fast Traveled to ${targetCamp.name}`, 2.4);
    this.isGrounded = true;
    this.audio.playChime(620);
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
      seatedCampId: this.seatedCampId,
      tentFlapsOpen: this.world.isTentFlapsOpen(),
      extraTentFlapsOpen: Object.fromEntries(
        this.world.camps
          .filter((c) => c.id !== 'main')
          .map((c) => [c.id, c.isTentFlapsOpen()])
      ),
      weather: this.weather,
      windAngle: this.windAngle,
      windSpeed: this.windSpeed,
      xp: this.xp,
      level: this.level,
      ownedWeapons: [...this.ownedWeapons],
      activeWeaponId: this.activeWeaponId,
      toolbarSlots: [...this.toolbarSlots],
      ownedAttachments: [...this.ownedAttachments],
      weaponAttachments: {
        viper7: { ...this.weaponAttachments.viper7 },
        titan_338: { ...this.weaponAttachments.titan_338 },
        solstice_bow: { ...this.weaponAttachments.solstice_bow },
        phantom_crossbow: { ...this.weaponAttachments.phantom_crossbow },
        thumper_carbine: { ...this.weaponAttachments.thumper_carbine },
        obsidian_magnum: { ...this.weaponAttachments.obsidian_magnum },
        dustwind_revolver: { ...this.weaponAttachments.dustwind_revolver },
        ironclad_12g: { ...this.weaponAttachments.ironclad_12g },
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
      discoveredCampIds: Array.from(this.discoveredCampIds),
      hunterStats: {
        distanceTraveled: this.hunterStats.distanceTraveled,
        harvestsBySpecies: { ...this.hunterStats.harvestsBySpecies },
        furthestHitByWeapon: { ...this.hunterStats.furthestHitByWeapon },
      },
      digitizerState: {
        storedIds: Array.from(this.digitizerStoredIds),
        placements: Object.fromEntries(
          this.world.digitizableProps.map((p) => [
            p.id,
            {
              x: p.object.position.x,
              y: p.object.position.y,
              z: p.object.position.z,
              yaw: p.object.rotation.y,
            },
          ])
        ),
      },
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

  public getSaveDataJson(): string | null {
    this.saveGame(true);
    try {
      return window.localStorage.getItem(SAVE_STORAGE_KEY);
    } catch {
      return null;
    }
  }

  public applySaveData(data: SaveGameData): boolean {
    if (!data || data.version !== 1) return false;
    try {
      window.localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(data));
      const ok = this.loadGame(false);
      if (ok) {
        this.callbacks.onSaveChanged?.(this.getSaveSummary());
        this.emitHud();
      }
      return ok;
    } catch {
      return false;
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
      this.seatedCampId = typeof d.seatedCampId === 'string' ? d.seatedCampId : (this.isSeatedInChair ? 'main' : null);
      this.world.setTentFlapsOpen(Boolean(d.tentFlapsOpen));
      if (d.extraTentFlapsOpen) {
        for (const c of this.world.camps) {
          if (c.id !== 'main' && typeof d.extraTentFlapsOpen[c.id] === 'boolean') {
            c.setTentFlapsOpen(d.extraTentFlapsOpen[c.id]);
          }
        }
      }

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
      if (typeof d.level === 'number') {
        this.level = Math.max(1, Math.min(this.maxLevel, Math.floor(d.level)));
      } else {
        this.level = 1;
      }
      if (typeof d.perkPoints === 'number') this.perkPoints = Math.max(0, d.perkPoints);
      if (typeof d.harvestCount === 'number') this.harvestCount = Math.max(0, d.harvestCount);
      this.discoveredSpecies.clear();
      if (Array.isArray(d.discoveredSpecies)) {
        for (const sp of d.discoveredSpecies) {
          this.discoveredSpecies.add(sp);
        }
      }
      this.discoveredCampIds.clear();
      this.discoveredCampIds.add('main');
      if (d.hunterStats) {
        this.hunterStats = {
          distanceTraveled:
            typeof d.hunterStats.distanceTraveled === 'number'
              ? Math.max(0, d.hunterStats.distanceTraveled)
              : 0,
          harvestsBySpecies: { ...(d.hunterStats.harvestsBySpecies || {}) },
          furthestHitByWeapon: { ...(d.hunterStats.furthestHitByWeapon || {}) },
        };
      }
      this.lastTrackedX = this.playerX;
      this.lastTrackedZ = this.playerZ;
      if (Array.isArray(d.discoveredCampIds)) {
        for (const cid of d.discoveredCampIds) {
          if (typeof cid === 'string') this.discoveredCampIds.add(cid);
        }
      }
      if (d.digitizerState) {
        this.digitizerStoredIds = new Set(d.digitizerState.storedIds || []);
        for (const p of this.world.digitizableProps) {
          const pl = d.digitizerState.placements?.[p.id];
          if (pl) {
            p.object.position.set(pl.x, pl.y, pl.z);
            p.object.rotation.y = pl.yaw;
          }
          if (this.digitizerStoredIds.has(p.id)) {
            p.object.visible = false;
            this.parkDigitizerCollider(p);
          } else {
            p.object.visible = true;
            this.syncDigitizerCollider(p, p.object.position.x, p.object.position.z, p.object.rotation.y);
          }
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
    this.seatedCampId = null;
    this.activeTreeStandId = null;
    for (const c of this.world.camps) {
      c.setTentFlapsOpen(false);
    }

    this.timeOfDayHours = 6.2;
    this.dayCount = 1;
    this.weather = 'clear';
    this.windAngle = 0.65;
    this.windSpeed = 3.2;

    this.credits = 450;
    this.xp = 0;
    this.level = 1;
    this.perkPoints = 1;
    this.harvestCount = 0;
    this.discoveredSpecies.clear();
    this.hunterStats = {
      distanceTraveled: 0,
      harvestsBySpecies: {},
      furthestHitByWeapon: {},
    };
    this.lastTrackedX = null;
    this.lastTrackedZ = null;
    this.discoveredCampIds.clear();
    this.discoveredCampIds.add('main');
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
    titan_338: 'polymer_ap',
      solstice_bow: 'standard_arrow',
    phantom_crossbow: 'standard_bolt',
      thumper_carbine: 'soft_point',
      obsidian_magnum: 'heavy_slug',
    dustwind_revolver: 'soft_point',
    ironclad_12g: 'buckshot_12g',
      binoculars: 'soft_point',
    };
    this.magAmmo = {
      viper7: 5,
    titan_338: 4,
      solstice_bow: 1,
    phantom_crossbow: 1,
      thumper_carbine: 6,
      obsidian_magnum: 6,
    dustwind_revolver: 6,
    ironclad_12g: 5,
      binoculars: 0,
    };
    this.ammoReserve = {
      soft_point: 20,
      polymer_ap: 0,
      standard_arrow: 12,
      mid_arrow: 8,
      heavy_broadhead: 0,
      tracker_arrow: 8,
      standard_bolt: 12,
      mid_bolt: 8,
    heavy_bolt: 8,
    tracker_bolt: 8,
      heavy_slug: 12,
    buckshot_12g: 20,
    rifled_slug_12g: 16,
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
      arrow_retrieval: 0,
    };
    for (const z of this.needZones) {
      z.discovered = false;
    }
    this.world.syncNeedZoneVisibility(this.needZones);
    this.tracks.clearAllTracks();
    this.ballistics.clearRetrievableArrows();
    this.callbacks.onSaveChanged?.(null);
    this.audio.playChime(460);
    this.showBanner('Started Fresh Expedition — Save Reset');
    this.emitHud();
  }

  private onCanvasClick = (): void => {
    if (this.touchControlsActive) return;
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
        typeof parsed.cameraFov === 'number' &&
        Number.isFinite(parsed.cameraFov)
      ) {
        this.settings.cameraFov = Math.round(THREE.MathUtils.clamp(parsed.cameraFov, 55, 110));
      }
      if (typeof parsed.showFps === 'boolean') {
        this.settings.showFps = parsed.showFps;
      }
      if (
        parsed.inputDeviceMode === 'auto' ||
        parsed.inputDeviceMode === 'kbm' ||
        parsed.inputDeviceMode === 'gamepad' ||
        parsed.inputDeviceMode === 'touch'
      ) {
        this.settings.inputDeviceMode = parsed.inputDeviceMode;
      }
      if (
        parsed.touchControlsMode === 'auto' ||
        parsed.touchControlsMode === 'on' ||
        parsed.touchControlsMode === 'off'
      ) {
        this.settings.touchControlsMode = parsed.touchControlsMode;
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
    if (typeof next.showFps === 'boolean') {
      this.settings.showFps = next.showFps;
    }
    if (typeof next.cameraFov === 'number' && Number.isFinite(next.cameraFov)) {
      const clampedFov = Math.round(THREE.MathUtils.clamp(next.cameraFov, 55, 110));
      this.settings.cameraFov = clampedFov;
      if (!this.isAiming) {
        this.camera.fov = clampedFov;
        this.camera.updateProjectionMatrix();
      }
    }
    if (
      next.inputDeviceMode === 'auto' ||
      next.inputDeviceMode === 'kbm' ||
      next.inputDeviceMode === 'gamepad' ||
      next.inputDeviceMode === 'touch'
    ) {
      this.settings.inputDeviceMode = next.inputDeviceMode;
    }
    if (
      next.touchControlsMode === 'auto' ||
      next.touchControlsMode === 'on' ||
      next.touchControlsMode === 'off'
    ) {
      this.settings.touchControlsMode = next.touchControlsMode;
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

  // Public mobile touch input controls (independent from pointer lock & gamepad)
  public setTouchControlsActive(active: boolean): void {
    this.touchControlsActive = active;
    if (active && this.isLocked) {
      this.releasePointerLock();
    }
  }

  public setTouchMove(x: number, y: number): void {
    this.touchMoveX = THREE.MathUtils.clamp(x, -1, 1);
    this.touchMoveY = THREE.MathUtils.clamp(y, -1, 1);
    // Auto-sprint smoothly when pushing the virtual stick firmly forward
    this.touchSprintHeld = y < -0.88 && Math.hypot(x, y) > 0.88;
  }

  public applyTouchLook(dx: number, dy: number): void {
    if (!this.inReserve || this.menuOpen) return;
    const baseSens = this.isAiming ? 0.0024 : 0.0046;
    const sens = baseSens * this.settings.cameraSensitivity;
    this.yaw -= dx * sens;
    this.pitch = THREE.MathUtils.clamp(
      this.pitch - dy * sens,
      -Math.PI * 0.47,
      Math.PI * 0.47
    );
  }

  public touchFireDown(): void {
    if (!this.inReserve || this.menuOpen) return;
    if (this.bikeRecallActive) {
      this.confirmBikeRecall();
      return;
    }
    if (this.digitizerEquipped) {
      this.digitizerGrabOrPlace();
      return;
    }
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

  public touchFireUp(): void {
    if (this.activeWeaponId === 'solstice_bow' && this.isDrawingBow) {
      this.isDrawingBow = false;
      if (this.bowDrawProgress >= 0.5) {
        this.tryFireWeapon(this.bowDrawProgress);
        this.bowDrawProgress = 0;
      } else {
        this.bowDrawProgress = 0;
        this.showBanner('Draw bow to at least 50% to fire');
      }
    }
  }

  public toggleTouchAim(): void {
    if (!this.inReserve || this.menuOpen) return;
    if (this.bikeRecallActive) {
      this.cancelBikeRecall();
      return;
    }
    if (this.digitizerEquipped) {
      this.digitizerCancelHold();
      return;
    }
    this.isAiming = !this.isAiming;
  }

  public touchReload(): void {
    if (!this.inReserve || this.menuOpen) return;
    this.startReload();
  }

  public touchJump(): void {
    if (!this.inReserve || this.menuOpen) return;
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

  public touchToggleCrouch(): void {
    if (!this.inReserve || this.menuOpen || this.isSwimming || this.isSeatedInChair) return;
    this.stance = this.stance === 'crouching' ? 'standing' : 'crouching';
  }

  public touchInteract(): void {
    if (!this.inReserve || this.menuOpen) return;
    this.handleInteract();
  }

  public touchCycleGear(dir: 1 | -1): void {
    if (!this.inReserve || this.menuOpen) return;
    this.cycleGear(dir);
  }

  public touchToggleScopeZoom(): void {
    if (!this.inReserve || this.menuOpen || !this.activeWeaponId) return;
    const eff = getEffectiveWeaponStats(
      this.activeWeaponId,
      this.weaponAttachments[this.activeWeaponId]
    );
    if (eff.hasScopeOverlay && eff.adsFovHigh !== null && eff.zoomLabelHigh) {
      this.scopeZoomHigh = !this.scopeZoomHigh;
      this.showBanner(
        `${this.activeWeaponId === 'binoculars' ? 'Binocular' : 'Scope'} Zoom: ${
          this.scopeZoomHigh ? eff.zoomLabelHigh : eff.zoomLabelLow
        }`,
        1.4
      );
    }
  }

  public touchBikeMapZoom(delta: 1 | -1): void {
    if (!this.inReserve || this.menuOpen || !this.isRidingBike) return;
    this.adjustBikeMapZoom(delta);
  }

  private onMouseDown = (e: MouseEvent): void => {
    if (this.touchControlsActive) return;
    const el = e.target as HTMLElement | null;
    if (el?.closest?.('[data-mobile-controls], [data-hud-interactive]')) return;
    if (!this.isLocked) return;
    if (this.bikeRecallActive) {
      if (e.button === 0) {
        this.confirmBikeRecall();
      } else if (e.button === 2) {
        this.cancelBikeRecall();
      }
      return;
    }
    if (this.digitizerEquipped) {
      if (e.button === 0) {
        this.digitizerGrabOrPlace();
      } else if (e.button === 2) {
        this.digitizerCancelHold();
      }
      return;
    }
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

    // Right stick: smooth camera look (paused while Weapon Radial Wheel is held open)
    const lookX = applyDeadzone(pad.axes[2] ?? 0, 0.16);
    const lookY = applyDeadzone(pad.axes[3] ?? 0, 0.16);
    if (!this.radialWheelOpen && (lookX !== 0 || lookY !== 0)) {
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
    if (justPressed(gb.digitizer ?? 14)) this.toggleDigitizerEquipped();
    if (this.isRidingBike) {
      // LB (4) / RB (5) zoom the handlebar holo-map in/out while riding
      if (justPressed(gb.bikeMapZoomIn ?? 4)) {
        this.adjustBikeMapZoom(1); // zoom out (larger range)
      }
      if (justPressed(gb.bikeMapZoomOut ?? 5)) {
        this.adjustBikeMapZoom(-1); // zoom in (tighter range)
      }
    } else {
      if (justPressed(gb.prevSlot)) this.cycleGear(-1);
      // Hold weapon swap button (default D-Pad Right) to open Weapon Radial Wheel
      const wheelHeld = isGamepadButtonDown(pad, gb.nextSlot);
      if (wheelHeld) {
        this.radialWheelOpen = true;
        // Use Right Stick (preferred) or Left Stick to select a slot around the wheel
        const rx = Math.hypot(lookX, lookY) > 0.35 ? lookX : this.gamepadMoveX;
        const ry = Math.hypot(lookX, lookY) > 0.35 ? lookY : this.gamepadMoveY;
        const mag = Math.hypot(rx, ry);
        if (mag > 0.35) {
          // Top (0, -1) = slot 0, clockwise around all 9 slots
          const ang = (Math.atan2(rx, -ry) + Math.PI * 2) % (Math.PI * 2);
          const idx = Math.round((ang / (Math.PI * 2)) * TOOLBAR_SLOT_COUNT) % TOOLBAR_SLOT_COUNT;
          this.radialWheelSelectedSlot = idx;
        }
      } else if (this.radialWheelOpen) {
        const chosen = this.radialWheelSelectedSlot;
        this.radialWheelOpen = false;
        this.radialWheelSelectedSlot = null;
        if (chosen !== null) {
          this.activateToolbarSlot(chosen);
        }
      }
    }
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
    // Variable scope / binoculars zoom when aiming through an optic with dual zoom
    if (this.isAiming && this.activeWeaponId) {
      const eff = getEffectiveWeaponStats(
        this.activeWeaponId,
        this.weaponAttachments[this.activeWeaponId]
      );
      if (eff.hasScopeOverlay && eff.adsFovHigh !== null && eff.zoomLabelHigh) {
        const wantHigh = e.deltaY < 0;
        if (wantHigh !== this.scopeZoomHigh) {
          this.scopeZoomHigh = wantHigh;
          this.showBanner(
            `${this.activeWeaponId === 'binoculars' ? 'Binocular' : 'Scope'} Zoom: ${
              this.scopeZoomHigh ? eff.zoomLabelHigh : eff.zoomLabelLow
            }`,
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
      } else if (code === (kb.digitizer || 'KeyJ')) {
        this.toggleDigitizerEquipped();
      } else if (code === (kb.digitizerInventory || 'KeyU') && this.digitizerEquipped) {
        this.toggleDigitizerMenu();
      }
      return;
    }

    this.keys.add(code);

    // Hover Bike recall hotkey (choose spawn spot using exact Digitizer placement controls!)
    if (code === (kb.recallBike || 'KeyK')) {
      this.toggleBikeRecall();
      return;
    }
    if (this.bikeRecallActive) {
      if (code === (kb.digitizerGrab || 'KeyF')) {
        this.confirmBikeRecall();
        return;
      }
      if (code === (kb.digitizerRotateLeft || 'KeyQ')) {
        this.bikeRecallYaw -= Math.PI / 12;
        return;
      }
      if (code === (kb.digitizerRotateRight || 'KeyE')) {
        this.bikeRecallYaw += Math.PI / 12;
        return;
      }
      if (code === 'Escape') {
        this.cancelBikeRecall();
        return;
      }
    }

    // Digitizer camp relocation & storage tool hotkey
    if (code === (kb.digitizer || 'KeyJ')) {
      this.toggleDigitizerEquipped();
      return;
    }
    if (this.digitizerEquipped) {
      if (code === (kb.digitizerGrab || 'KeyF')) {
        this.digitizerGrabOrPlace();
        return;
      }
      if (code === (kb.digitizerRotateLeft || 'KeyQ') && this.digitizerHeldProp) {
        this.digitizerHeldYaw -= Math.PI / 12;
        return;
      }
      if (code === (kb.digitizerRotateRight || 'KeyE') && this.digitizerHeldProp) {
        this.digitizerHeldYaw += Math.PI / 12;
        return;
      }
      if (code === (kb.digitizerStore || 'KeyR')) {
        this.digitizerStoreProp();
        return;
      }
      if (code === (kb.digitizerInventory || 'KeyU')) {
        this.toggleDigitizerMenu();
        return;
      }
      if (code.startsWith('Digit')) {
        const idx = parseInt(code.slice(5), 10) - 1;
        const storedArr = Array.from(this.digitizerStoredIds);
        if (idx >= 0 && idx < storedArr.length) {
          this.deployStoredProp(storedArr[idx]);
          return;
        }
      }
    }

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

    if (this.isRidingBike && (code === (kb.bikeMapZoomIn || 'Equal') || code === 'NumpadAdd')) {
      this.adjustBikeMapZoom(-1); // + zooms in
      return;
    }
    if (this.isRidingBike && (code === (kb.bikeMapZoomOut || 'Minus') || code === 'NumpadSubtract')) {
      this.adjustBikeMapZoom(1); // - zooms out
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
    if (itemId === 'ghillie_cloak') {
      this.showBanner('Clothing items like Ghillie Cloak are toggled in Inventory');
      return;
    }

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

    const ammoDef = AMMO_DEFS[ammoId];
    const dragRate = ammoDef?.dragRate ?? 0.08;
    const isTracker = Boolean(ammoDef?.isTracker);

    if (this.activeWeaponId === 'ironclad_12g' && ammoId === 'buckshot_12g') {
      // 8-pellet buckshot spread cone scaled by equipped barrel choke attachment
      const barrelId = this.weaponAttachments.ironclad_12g?.barrel;
      const spreadMul = barrelId ? (ATTACHMENT_DEFS[barrelId]?.spreadMul ?? 1.0) : 1.0;
      const baseSpreadRad = 0.044 * spreadMul;
      const right = new THREE.Vector3(1, 0, 0).applyQuaternion(this.camera.quaternion);
      const up = new THREE.Vector3(0, 1, 0).applyQuaternion(this.camera.quaternion);
      for (let pi = 0; pi < 8; pi++) {
        const ang = Math.random() * Math.PI * 2;
        const rad = Math.sqrt(Math.random()) * baseSpreadRad;
        const pelletDir = dir
          .clone()
          .addScaledVector(right, Math.cos(ang) * rad)
          .addScaledVector(up, Math.sin(ang) * rad)
          .normalize();
        this.ballistics.spawnProjectile(this.activeWeaponId, ammoId, origin, pelletDir, {
          muzzleVelocity: eff.muzzleVelocity * (0.94 + Math.random() * 0.12),
          windDriftScale: eff.windDriftScale,
          baseDamage: eff.baseDamage,
          baseBleed: eff.baseBleed,
          penetration: eff.penetration,
        });
      }
    } else {
      this.ballistics.spawnProjectile(this.activeWeaponId, ammoId, origin, dir, {
        muzzleVelocity: eff.muzzleVelocity * drawFactor * bowEffMul,
        windDriftScale: eff.windDriftScale,
        baseDamage: eff.baseDamage * (0.65 + 0.35 * drawFactor),
        baseBleed: eff.baseBleed,
        penetration: eff.penetration * drawFactor * bowEffMul,
        dragRate,
        isTracker,
        retrieveChance: Math.min(0.6, (this.perks.arrow_retrieval || 0) * 0.15),
      });
    }
    this.audio.playWeaponFire(this.activeWeaponId);
    if (this.activeWeaponId !== 'solstice_bow' && this.activeWeaponId !== 'phantom_crossbow') {
      const isShotgun = this.activeWeaponId === 'ironclad_12g';
      const isHeavy = this.activeWeaponId === 'thumper_carbine';
      const isHandgun = this.activeWeaponId === 'obsidian_magnum' || this.activeWeaponId === 'dustwind_revolver';
      const tipX = 0;
      const tipY = isHandgun ? 0.042 : isShotgun ? 0.04 : 0.027;
      const tipZ = isHandgun ? -0.42 : isShotgun ? -0.78 : isHeavy ? -0.64 : -0.82;
      const fScale = (isShotgun ? 1.65 : isHeavy ? 1.35 : isHandgun ? 0.92 : 1.05) * (0.88 + Math.random() * 0.28);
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

      const rawLocalY = hit.point.y - tree.y;
      const isOccupied = this.deployedStands.has(tree.id);
      const isTooHigh = rawLocalY > tree.maxStalkHeight;
      const isValid = !isOccupied && !isTooHigh;

      const placeH = THREE.MathUtils.clamp(rawLocalY, 1.5, tree.maxStalkHeight);
      const rAtH = getTreeStalkRadius(tree, placeH);
      const bucket = Math.round(placeH * 6);
      const key = `${tree.id}:${bucket}:${isValid ? 'ok' : 'bad'}`;

      if (isOccupied) {
        this.standPlacementIssue = 'occupied';
        this.standPreviewTarget = null;
      } else if (isTooHigh) {
        this.standPlacementIssue = 'cap';
        this.standPreviewTarget = null;
      } else {
        this.standPlacementIssue = null;
        this.standPreviewTarget = { tree, standHeight: placeH, trunkRadius: rAtH };
      }

      if (key !== this.standPreviewKey) {
        if (this.standPreviewGroup) {
          this.scene.remove(this.standPreviewGroup);
        }
        this.standPreviewGroup = createTreeStandMesh(tree, {
          height: placeH,
          trunkRadiusAtHeight: rAtH,
          holographic: true,
          holoValid: isValid,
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

  private adjustBikeMapZoom(deltaRangeIndex: 1 | -1): void {
    const maxIdx = HuntingGameEngine.BIKE_MAP_RANGES.length - 1;
    const next = THREE.MathUtils.clamp(this.bikeMapZoomIndex + deltaRangeIndex, 0, maxIdx);
    if (next === this.bikeMapZoomIndex) return;
    this.bikeMapZoomIndex = next;
    const range = HuntingGameEngine.BIKE_MAP_RANGES[next];
    this.bikeDashTimer = 0; // redraw immediately
    this.showBanner(`Bike Map Range: ${range}m`, 1.2);
  }

  private isLookingAtHoverBike(): boolean {
    if (this.isRidingBike || this.isSeatedInChair || this.activeTreeStandId) return false;
    const dist = Math.hypot(this.playerX - this.bikeX, this.playerZ - this.bikeZ);
    if (dist >= 4.0) return false;
    const bikeY = Math.max(getTerrainHeight(this.bikeX, this.bikeZ), WATER_LEVEL) + 0.9;
    const toBike = new THREE.Vector3(
      this.bikeX - this.camera.position.x,
      bikeY - this.camera.position.y,
      this.bikeZ - this.camera.position.z
    ).normalize();
    const camDir = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion);
    return camDir.dot(toBike) >= 0.62;
  }

  private isNearHoloDesk(): boolean {
    if (this.isRidingBike || this.isSeatedInChair || this.activeTreeStandId || this.isSwimming) {
      return false;
    }
    const tmp = new THREE.Vector3();
    for (const p of this.world.digitizableProps) {
      if (!p.isHoloDesk && p.id !== 'map_table') continue;
      if (this.digitizerStoredIds.has(p.id) || !p.object.visible) continue;
      p.object.getWorldPosition(tmp);
      if (Math.hypot(this.playerX - tmp.x, this.playerZ - tmp.z) < 3.4) {
        return true;
      }
    }
    return false;
  }

  private handleInteract(): void {
    // 0. If riding the Hover Bike, [E] dismounts cleanly beside the bike
    if (this.isRidingBike) {
      this.isRidingBike = false;
      this.bikeSpeed = 0;
      const sideX = Math.cos(this.bikeYaw) * 1.45;
      const sideZ = -Math.sin(this.bikeYaw) * 1.45;
      this.playerX = THREE.MathUtils.clamp(this.bikeX + sideX, -PLAYABLE_LIMIT, PLAYABLE_LIMIT);
      this.playerZ = THREE.MathUtils.clamp(this.bikeZ + sideZ, -PLAYABLE_LIMIT, PLAYABLE_LIMIT);
      this.playerY = getTerrainHeight(this.playerX, this.playerZ);
      this.activeWeaponId = this.weaponBeforeBike;
      for (const k of Object.keys(this.viewModels) as WeaponId[]) {
        this.viewModels[k].visible = k === this.activeWeaponId;
      }
      this.audio.playChime(440);
      this.showBanner('Dismounted Hover Bike');
      return;
    }

    // 0.25. If near & looking at the Hover Bike, mount it!
    if (this.isLookingAtHoverBike()) {
      this.isRidingBike = true;
      this.stance = 'standing';
      this.isAiming = false;
      this.isHoldingBreath = false;
      this.weaponBeforeBike = this.activeWeaponId;
      this.activeWeaponId = null;
      for (const k of Object.keys(this.viewModels) as WeaponId[]) {
        this.viewModels[k].visible = false;
      }
      this.yaw = this.bikeYaw;
      this.pitch = -0.06;
      this.audio.playChime(660);
      this.showBanner('Hover Bike Online — [W/S] Throttle • [A/D] Steer • [E] Dismount', 3.0);
      return;
    }

    // 0.5. If seated in the camp chair, [E] stands the player back up cleanly in front of chair
    if (this.isSeatedInChair) {
      const chair = this.getSeatedCamp().chair;
      this.isSeatedInChair = false;
      this.seatedCampId = null;
      this.playerX = chair.standX;
      this.playerZ = chair.standZ;
      this.playerY = getTerrainHeight(this.playerX, this.playerZ);
      this.audio.playChime(420);
      this.showBanner('Stood up from Camp Chair');
      return;
    }

    // 0.6. Hologram computer desk (Holo Map Table) opens the Shop directly!
    if (this.isNearHoloDesk()) {
      this.releasePointerLock();
      this.audio.playChime(680);
      this.callbacks.onOpenMenu('shop');
      return;
    }

    // 1. Check downed animal harvest first
    const harvestable = this.findNearbyDeadAnimal();
    if (harvestable) {
      this.openHarvestScreen(harvestable);
      return;
    }

    // 1.25. Retrieve intact stuck arrow or crossbow bolt from ground/rock/tree
    const nearArrow = this.ballistics.findNearbyRetrievableArrow(this.camera.position, 3.4);
    if (nearArrow) {
      const picked = this.ballistics.retrieveArrow(nearArrow.id);
      if (picked) {
        this.ammoReserve[picked.ammoId] = (this.ammoReserve[picked.ammoId] || 0) + 1;
        this.audio.playChime(740);
        this.showBanner(`Retrieved ${picked.label} (+1)`);
        this.emitHud();
        return;
      }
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

    // 4.5. Tent Flap toggle when standing near any camp geodesic tent doorway
    const nearTentCamp = this.findNearestCampTentDoor(2.65);
    if (nearTentCamp) {
      const nextOpen = !nearTentCamp.isTentFlapsOpen();
      nearTentCamp.setTentFlapsOpen(nextOpen);
      this.audio.playChime(nextOpen ? 520 : 390);
      this.showBanner(
        nextOpen
          ? 'Tent Flaps Unzipped Open — Step Inside Shelter'
          : 'Tent Flaps Zipped Closed'
      );
      return;
    }

    // 4.6. Camp Chair sit-down interaction (only when near tactical chair AND looking near it)
    const chairCamp = this.findLookedAtCampChair();
    if (chairCamp && !this.isSwimming) {
      this.isSeatedInChair = true;
      this.seatedCampId = chairCamp.id;
      this.stance = 'standing';
      this.playerX = chairCamp.chair.x;
      this.playerZ = chairCamp.chair.z;
      this.playerY = getTerrainHeight(this.playerX, this.playerZ);
      this.verticalVel = 0;
      this.isGrounded = true;
      // Face comfortably forward toward the fire pit while allowing 360° free mouse panning
      this.yaw = chairCamp.chair.yaw + Math.PI;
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
    const spCounts = this.hunterStats.harvestsBySpecies[report.speciesId] ?? {
      bronze: 0,
      silver: 0,
      gold: 0,
    };
    if (report.medal === 'Gold' || report.medal === 'Diamond') spCounts.gold++;
    else if (report.medal === 'Silver') spCounts.silver++;
    else if (report.medal === 'Bronze') spCounts.bronze++;
    this.hunterStats.harvestsBySpecies[report.speciesId] = spCounts;
    this.checkPerkLevelUp();

    // Recover intact arrows & crossbow bolts based on Arrow & Bolt Retrieval perk (15% / 30% / 45% / 60%)
    let recoveredArrows = 0;
    const retrieveChance = Math.min(0.6, (this.perks.arrow_retrieval || 0) * 0.15);
    if (retrieveChance > 0 && report.wounds && report.wounds.length > 0) {
      for (const w of report.wounds) {
        const entry = (Object.entries(AMMO_DEFS) as [AmmoTypeId, (typeof AMMO_DEFS)[AmmoTypeId]][]).find(
          ([, def]) =>
            def.name === w.ammoName &&
            (def.weaponIds.includes('solstice_bow') || def.weaponIds.includes('phantom_crossbow'))
        );
        if (entry && Math.random() < retrieveChance) {
          this.ammoReserve[entry[0]] = (this.ammoReserve[entry[0]] || 0) + 1;
          recoveredArrows++;
        }
      }
    }

    // Remove harvested carcass & clear all of its tracks (including focused ones!)
    this.fauna.harvestAnimal(report.animalId, {
      x: this.playerX,
      z: this.playerZ,
    });
    this.tracks.clearTracksForAnimal(report.animalId);
    this.pendingHarvestAnimal = null;
    this.audio.playChime(newlyUnlocked ? 1040 : 920);
    const recoverTag =
      recoveredArrows > 0
        ? ` • Recovered ${recoveredArrows} Arrow/Bolt${recoveredArrows > 1 ? 's' : ''}`
        : '';
    this.showBanner(
      newlyUnlocked
        ? `Trophy Collected (+${report.creditsEarned}₡) • New Glossary Entry: ${report.speciesName}!${recoverTag}`
        : `Trophy Collected (+${report.creditsEarned}₡) — Animal tracks cleared${recoverTag}`
    );
    this.saveGame(true);
    this.emitHud();
  }

  private getMaxStamina(): number {
    return 100 + (this.perks.endurance_reserve || 0) * 10;
  }

  private getXpForNextLevel(level: number): number {
    if (level >= this.maxLevel) return 0;
    return 250 + (level - 1) * 90;
  }

  private checkPerkLevelUp(): void {
    let leveledUp = false;
    while (this.level < this.maxLevel) {
      const required = this.getXpForNextLevel(this.level);
      if (this.xp < required) break;
      this.xp -= required;
      this.level++;
      this.perkPoints++;
      leveledUp = true;
    }
    if (this.level >= this.maxLevel) {
      this.level = this.maxLevel;
      this.xp = 0;
    }
    if (leveledUp) {
      this.showBanner(
        this.level >= this.maxLevel
          ? `MAX LEVEL ${this.maxLevel} REACHED! +1 Perk Point [P]`
          : `Level Up! Lv. ${this.level}/${this.maxLevel} — +1 Perk Point [P]`
      );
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
    if (def.category === 'stealth') {
      for (const otherId of Object.keys(EQUIPMENT_DEFS) as EquipmentId[]) {
        if (otherId !== id && EQUIPMENT_DEFS[otherId].category === 'stealth') {
          this.equippedEquipment[otherId] = false;
        }
      }
    }
    this.equippedEquipment[id] = true;
    this.audio.playChime(780);
    this.showBanner(`Purchased & Equipped ${def.name}`);
    this.saveGame(true);
    this.emitHud();
    return true;
  }

  public toggleEquipEquipment(id: EquipmentId): void {
    if (this.ownedEquipment[id] <= 0) return;
    const def = EQUIPMENT_DEFS[id];
    const nextActive = !this.equippedEquipment[id];
    if (nextActive && def.category === 'stealth') {
      // Only 1 clothing/stealth item (e.g., ghillie cloak) may be active at a time
      for (const otherId of Object.keys(EQUIPMENT_DEFS) as EquipmentId[]) {
        if (otherId !== id && EQUIPMENT_DEFS[otherId].category === 'stealth') {
          this.equippedEquipment[otherId] = false;
        }
      }
    }
    this.equippedEquipment[id] = nextActive;
    if (id === 'tree_stand') {
      if (this.equippedEquipment[id]) {
        this.selectTreeStandTool();
        this.saveGame(true);
        return;
      } else {
        this.treeStandInHand = false;
        this.clearStandPreview();
      }
    } else if (def.category === 'stealth') {
      this.showBanner(
        nextActive ? `Equipped ${def.name}` : `Removed ${def.name}`,
        1.8
      );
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

  private getSeatedCamp(): CampInstance {
    if (this.seatedCampId) {
      const found = this.world.camps.find((c) => c.id === this.seatedCampId);
      if (found) return found;
    }
    return this.world.camps[0];
  }

  private findNearestCampTentDoor(maxDist: number): CampInstance | null {
    let best: CampInstance | null = null;
    let bestD = maxDist;
    for (const c of this.world.camps) {
      const d = Math.hypot(
        this.playerX - c.tentDoorPos.x,
        this.playerZ - c.tentDoorPos.z
      );
      if (d < bestD) {
        bestD = d;
        best = c;
      }
    }
    return best;
  }

  private findLookedAtCampChair(): CampInstance | null {
    const camDir = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion);
    for (const c of this.world.camps) {
      const chair = c.chair;
      const dist = Math.hypot(this.playerX - chair.x, this.playerZ - chair.z);
      if (dist >= 2.4) continue;
      const chairY = getTerrainHeight(chair.x, chair.z) + 0.52;
      const toChair = new THREE.Vector3(
        chair.x - this.camera.position.x,
        chairY - this.camera.position.y,
        chair.z - this.camera.position.z
      ).normalize();
      if (camDir.dot(toChair) >= 0.72) return c;
    }
    return null;
  }

  private isLookingAtCampChair(): boolean {
    return this.findLookedAtCampChair() !== null;
  }

  private isNearOutpost(): boolean {
    if (Math.hypot(this.playerX - OUTPOST_POS.x, this.playerZ - OUTPOST_POS.z) < 11.5) {
      return true;
    }
    for (const ec of this.world.extraCamps) {
      if (
        this.discoveredCampIds.has(ec.id) &&
        Math.hypot(this.playerX - ec.x, this.playerZ - ec.z) < 12.5
      ) {
        return true;
      }
    }
    return false;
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

    const rawDt = Math.max(0.0001, (nowMs - this.lastFrameMs) / 1000);
    const dt = Math.min(0.05, Math.max(0.001, rawDt));
    this.lastFrameMs = nowMs;
    this.fpsFrames++;
    this.fpsAccum += rawDt;
    if (this.fpsAccum >= 0.25) {
      this.currentFps = Math.round(this.fpsFrames / this.fpsAccum);
      this.fpsFrames = 0;
      this.fpsAccum = 0;
    }

    const simulationActive = this.inReserve && !this.menuOpen;
    // Always poll gamepad (even on menus) so Menu/Start pause-unpause and Xbox Edge detection stay live!
    this.pollGamepad(dt, simulationActive);

    if (!simulationActive) {
      this.audio.updateHoverBikeHum(false, 0, 0, 0);
    }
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
      Math.abs(this.gamepadMoveX) > 0.05 ||
      Math.abs(this.gamepadMoveY) > 0.05 ||
      Math.abs(this.touchMoveX) > 0.05 ||
      Math.abs(this.touchMoveY) > 0.05;
    const isMoving =
      (this.isLocked &&
        (this.keys.has(kb.moveForward) ||
          this.keys.has(kb.moveBack) ||
          this.keys.has(kb.moveLeft) ||
          this.keys.has(kb.moveRight))) ||
      padMoving;
    const isSprinting =
      isMoving &&
      (this.keys.has(kb.sprint) || this.gamepadSprintHeld || this.touchSprintHeld) &&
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

    // Discover field outpost camps simply by getting within 32m
    for (const ec of this.world.extraCamps) {
      if (!this.discoveredCampIds.has(ec.id)) {
        if (Math.hypot(this.playerX - ec.x, this.playerZ - ec.z) <= 32) {
          this.discoveredCampIds.add(ec.id);
          this.audio.playChime(780);
          this.showBanner(`Camp Discovered: ${ec.name} — Fast Travel Unlocked!`, 4.0);
          this.saveGame(true);
        }
      }
    }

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
            req.bleedRate,
            undefined,
            req.lethality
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

          // Spawn impact blood splatter right below where the animal was shot (skip non-lethal skin grazes)
          if (hitAnimal && res.lethality !== 'non_lethal') {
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
          // Track furthest confirmed animal hit per weapon (excluding misses)
          const hitWeaponId = (Object.keys(WEAPON_DEFS) as WeaponId[]).find(
            (wid) => WEAPON_DEFS[wid].name === hit.weaponName
          );
          if (hitWeaponId && hitWeaponId !== 'binoculars') {
            const prevBest = this.hunterStats.furthestHitByWeapon[hitWeaponId] ?? 0;
            if (hit.distance > prevBest) {
              this.hunterStats.furthestHitByWeapon[hitWeaponId] = hit.distance;
            }
          }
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
                  ? `${organLabel} (${lethLabel}${penTag}) at ${Math.round(hit.distance)}m — No blood trail (will survive)`
                  : res.organ === 'limb_bone'
                    ? `Animal Staggered Down! (${organLabel} • ${lethLabel}${penTag} at ${Math.round(hit.distance)}m)`
                    : `Hit ${organLabel} (${lethLabel}${penTag}) at ${Math.round(hit.distance)}m — Track blood trail!`
          );
        },
        (animalId) => this.fauna.getById(animalId)?.speciesId,
        this.world.solidObstacles,
        this.world.bushes
      );
    }

    // Distance-LOD small/interior camp props beyond 155m (keeps tents, fences & cyan beacons visible across the map!)
    const lodDx = this.playerX - this.lastCampLodX;
    const lodDz = this.playerZ - this.lastCampLodZ;
    if (lodDx * lodDx + lodDz * lodDz > 64) {
      this.lastCampLodX = this.playerX;
      this.lastCampLodZ = this.playerZ;
      const farSq = 155 * 155;
      for (const p of this.world.digitizableProps) {
        if (p.isTent || p === this.digitizerHeldProp || this.digitizerStoredIds.has(p.id)) continue;
        const origin = p.campOrigin ?? OUTPOST_POS;
        const ddx = this.playerX - origin.x;
        const ddz = this.playerZ - origin.z;
        const shouldShow = ddx * ddx + ddz * ddz <= farSq;
        if (p.object.visible !== shouldShow) {
          p.object.visible = shouldShow;
        }
      }
    }

    // Throttle shadow map re-renders: skip when paused, update every 12th active frame (sun moves on a 2h cycle)
    if (simulationActive) {
      this.shadowFrameCounter++;
      if (this.shadowFrameCounter % 12 === 0) {
        this.renderer.shadowMap.needsUpdate = true;
      }
    }

    // Two-pass render: skyScene (stars, planets, moons, rings, auroras, sun/moon) -> clearDepth -> main 3D world -> dither quad
    // Guarantees space props are always at infinity and can NEVER clip into terrain, mountains, or flora!
    const tRenderStart = performance.now();
    this.renderer.setRenderTarget(this.renderTarget);
    const prevAutoClear = this.renderer.autoClear;
    this.renderer.autoClear = false;
    this.renderer.clear(true, true, true);
    this.renderer.render(this.world.skyScene, this.camera);
    this.renderer.clearDepth();
    this.renderer.render(this.scene, this.camera);
    this.lastSceneCalls = this.renderer.info.render.calls;
    this.lastSceneTris = this.renderer.info.render.triangles;
    this.renderer.autoClear = prevAutoClear;
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.postScene, this.postCamera);
    this.lastSceneMs = performance.now() - tRenderStart;

    // One-time GPU & render-cost diagnostic (helps pinpoint top triangle/draw-call culprits)
    if (!this.gpuDiagLogged && this.fpsFrames >= 1) {
      this.gpuDiagLogged = true;
      const gl = this.renderer.getContext();
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      const gpuName = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : 'unknown';
      this.gpuNameShort = gpuName
        .replace(/ANGLE\s*\(/i, '')
        .replace(/Direct3D11.*$/i, '')
        .replace(/vs_\d.*$/i, '')
        .replace(/\)\s*$/g, '')
        .replace(/Intel\(R\)\s*/i, 'Intel ')
        .replace(/NVIDIA\s*GeForce\s*/i, '')
        .trim()
        .slice(0, 34);

      // Count truly VISIBLE layer-0 objects (properly skipping children of invisible Groups!)
      let totalCalls = 0;
      const byRoot: { label: string; calls: number; tris: number }[] = [];
      let singleInstCalls = 0;
      let singleInstTris = 0;
      const countVisible = (node: THREE.Object3D, out: { c: number; tr: number }) => {
        if (!node.visible) return;
        const m = node as THREE.Mesh;
        if (
          (m.isMesh || (node as THREE.Line).isLine || (node as THREE.Points).isPoints) &&
          m.layers.test(this.camera.layers) &&
          m.geometry
        ) {
          const geo = m.geometry;
          const triBase = geo.index
            ? geo.index.count / 3
            : geo.attributes.position
              ? geo.attributes.position.count / 3
              : 0;
          const inst = m as THREE.InstancedMesh;
          out.c += 1;
          out.tr += Math.round(inst.isInstancedMesh ? triBase * inst.count : triBase);
        }
        for (const ch of node.children) countVisible(ch, out);
      };
      for (const top of this.scene.children) {
        if (!top.visible) continue;
        const out = { c: 0, tr: 0 };
        countVisible(top, out);
        totalCalls += out.c;
        if ((top as THREE.InstancedMesh).isInstancedMesh) {
          singleInstCalls += out.c;
          singleInstTris += out.tr;
        } else if (out.c >= 5) {
          byRoot.push({ label: `${top.name || top.type}`, calls: out.c, tris: out.tr });
        }
      }
      // Group identical top-level labels (e.g. Animal Groups)
      const grouped = new Map<string, { n: number; c: number; tr: number }>();
      for (const r of byRoot) {
        const g = grouped.get(r.label) ?? { n: 0, c: 0, tr: 0 };
        g.n++;
        g.c += r.calls;
        g.tr += r.tris;
        grouped.set(r.label, g);
      }
      const topRoots = Array.from(grouped.entries())
        .sort((a, b) => b[1].c - a[1].c)
        .slice(0, 3)
        .map(([k, v]) => `${v.n > 1 ? `${v.n}x` : ''}${k}:${v.c}c/${Math.round(v.tr / 1000)}k`)
        .join(' | ');
      this.topPerfOffender = `Vis=${totalCalls}c | Inst:${singleInstCalls}c/${Math.round(singleInstTris / 1000)}k | ${topRoots}`;
      const info = this.renderer.info.render;
      const rt = this.renderTarget;
      console.info(
        `[Xeno Safari Perf] GPU="${gpuName}" | Res=${rt.width}x${rt.height} | DrawCalls=${info.calls} | Tris=${info.triangles.toLocaleString()} | ${this.topPerfOffender}`
      );
    }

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
    if (this.touchMoveY !== 0) moveDir.addScaledVector(fwd, -this.touchMoveY);
    if (this.touchMoveX !== 0) moveDir.addScaledVector(right, this.touchMoveX);

    const moving = moveDir.lengthSq() > 0.001;
    if (moving && moveDir.lengthSq() > 1) moveDir.normalize();

    const holdingFullBowDraw =
      this.activeWeaponId === 'solstice_bow' &&
      this.isDrawingBow &&
      this.bowDrawProgress >= 1.0;
    const wantSprint =
      (this.keys.has(kb.sprint) || this.gamepadSprintHeld || this.touchSprintHeld) &&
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

    if (this.isRidingBike) {
      // Tactical Hover Bike driving physics: 2.5x player sprint speed (9.2 * 2.5 = 23.0 m/s)
      const kb = this.settings.keybindings;
      const throttleIn =
        (this.keys.has(kb.moveForward) ? 1 : 0) -
        (this.keys.has(kb.moveBack) ? 1 : 0) +
        (Math.abs(this.gamepadMoveY) > 0.1 ? this.gamepadMoveY : 0) -
        (Math.abs(this.touchMoveY) > 0.1 ? this.touchMoveY : 0);
      const steerIn =
        (this.keys.has(kb.moveLeft) ? 1 : 0) -
        (this.keys.has(kb.moveRight) ? 1 : 0) -
        (Math.abs(this.gamepadMoveX) > 0.1 ? this.gamepadMoveX : 0) -
        (Math.abs(this.touchMoveX) > 0.1 ? this.touchMoveX : 0);

      const maxFwd = 23.0;
      const maxRev = -9.0;
      const targetSpd =
        throttleIn > 0.05
          ? throttleIn * maxFwd
          : throttleIn < -0.05
            ? -throttleIn * maxRev
            : 0;
      const accel = Math.abs(targetSpd) > Math.abs(this.bikeSpeed) ? 20.0 : 12.0;
      this.bikeSpeed = THREE.MathUtils.lerp(
        this.bikeSpeed,
        THREE.MathUtils.clamp(targetSpd, maxRev, maxFwd),
        Math.min(1, dt * (accel / 10))
      );
      if (Math.abs(throttleIn) < 0.05 && Math.abs(this.bikeSpeed) < 0.25) {
        this.bikeSpeed = 0;
      }

      const steerRate = 1.65 * Math.sign(this.bikeSpeed >= -0.2 ? 1 : -1);
      const turnAmt = steerIn * steerRate * dt;
      this.bikeYaw += turnAmt;
      this.yaw += turnAmt;

      // Gently re-center camera behind handlebars when riding forward
      if (this.bikeSpeed > 1.2) {
        const yawDiff = Math.atan2(
          Math.sin(this.bikeYaw - this.yaw),
          Math.cos(this.bikeYaw - this.yaw)
        );
        const alignRate = Math.min(2.4, 0.75 + this.bikeSpeed / 20);
        this.yaw += yawDiff * Math.min(1, dt * alignRate);
        this.pitch = THREE.MathUtils.lerp(this.pitch, -0.06, Math.min(1, dt * 1.1));
      }

      let nextX = this.bikeX - Math.sin(this.bikeYaw) * this.bikeSpeed * dt;
      let nextZ = this.bikeZ - Math.cos(this.bikeYaw) * this.bikeSpeed * dt;
      nextX = THREE.MathUtils.clamp(nextX, -PLAYABLE_LIMIT, PLAYABLE_LIMIT);
      nextZ = THREE.MathUtils.clamp(nextZ, -PLAYABLE_LIMIT, PLAYABLE_LIMIT);

      // Collide cleanly against solid trees/rocks
      for (const obs of this.world.solidObstacles) {
        const dx = nextX - obs.x;
        const dz = nextZ - obs.z;
        const d = Math.hypot(dx, dz);
        const minD = obs.radius + 0.95;
        if (d < minD && d > 0.001) {
          nextX = obs.x + (dx / d) * minD;
          nextZ = obs.z + (dz / d) * minD;
          this.bikeSpeed *= 0.45;
        }
      }

      this.bikeX = nextX;
      this.bikeZ = nextZ;

      const hoverSurface = Math.max(getTerrainHeight(this.bikeX, this.bikeZ), WATER_LEVEL);
      const hoverBob = Math.sin(this.simTime * 3.8) * 0.045;
      const targetBank = THREE.MathUtils.clamp(steerIn * 0.16, -0.22, 0.22);
      const targetPitch = THREE.MathUtils.clamp(-throttleIn * 0.06, -0.08, 0.08);
      this.bikeBank = THREE.MathUtils.lerp(this.bikeBank, targetBank, Math.min(1, dt * 7));
      this.bikePitch = THREE.MathUtils.lerp(this.bikePitch, targetPitch, Math.min(1, dt * 6));

      this.bikeGroup.position.set(this.bikeX, hoverSurface + 0.56 + hoverBob, this.bikeZ);
      this.bikeGroup.rotation.set(this.bikePitch, this.bikeYaw, this.bikeBank, 'YXZ');

      // Rider camera sits right behind/above the glowing cyan handlebar holo-display
      this.playerX = this.bikeX;
      this.playerZ = this.bikeZ;
      this.playerY = hoverSurface + 0.42 + hoverBob;
      this.isSwimming = false;
      this.isGrounded = true;
      this.verticalVel = 0;

      // Subtle thruster cone pulse
      const thrustScale = 0.85 + Math.abs(this.bikeSpeed) / 38 + Math.sin(this.simTime * 22) * 0.08;
      for (const cone of this.bikeThrusters) {
        cone.scale.set(1, thrustScale, 1);
      }

      // Gently spook nearby wildlife when roaring past
      if (Math.abs(this.bikeSpeed) > 6) {
        this.fauna.notifyGunshot(this.bikeX, this.bikeZ, 36);
      }

      // Very light TRON-style hovering hum scaling smoothly with speed & cornering lean
      this.audio.updateHoverBikeHum(
        true,
        Math.min(1, Math.abs(this.bikeSpeed) / 23.0),
        1,
        Math.min(1, Math.abs(this.bikeBank) / 0.22)
      );

      // Update live holographic handlebar MAP & digital SPEEDOMETER console (~15Hz)
      this.bikeDashTimer -= dt;
      if (this.bikeDashTimer <= 0 && this.bikeUpdateDash) {
        this.bikeDashTimer = 0.065;
        this.bikeUpdateDash(
          this.bikeX,
          this.bikeZ,
          this.bikeYaw,
          this.bikeSpeed,
          [
            { x: OUTPOST_POS.x, z: OUTPOST_POS.z, discovered: true, name: 'Base Outpost' },
            ...this.world.extraCamps.map((ec) => ({
              x: ec.x,
              z: ec.z,
              discovered: this.discoveredCampIds.has(ec.id),
              name: ec.name,
            })),
          ],
          HuntingGameEngine.BIKE_MAP_RANGES[this.bikeMapZoomIndex]
        );
      }
    } else {
      // Keep parked Hover Bike gently bobbing in place above ground
      const parkedSurface = Math.max(getTerrainHeight(this.bikeX, this.bikeZ), WATER_LEVEL);
      const parkedBob = Math.sin(this.simTime * 2.4) * 0.03;
      this.bikeGroup.position.set(this.bikeX, parkedSurface + 0.52 + parkedBob, this.bikeZ);
      this.bikeGroup.rotation.set(0, this.bikeYaw, 0, 'YXZ');
      for (const cone of this.bikeThrusters) {
        cone.scale.set(0.85, 0.72 + Math.sin(this.simTime * 14) * 0.05, 0.85);
      }
      // Subtle ambient hover hum when standing near the parked bike (fades out by 16m)
      const bikeDist = Math.hypot(this.playerX - this.bikeX, this.playerZ - this.bikeZ);
      this.audio.updateHoverBikeHum(
        false,
        0,
        Math.max(0, 1 - bikeDist / 16),
        0
      );
    }

    if (this.isRidingBike) {
      // Skip walking/terrain collision when riding
    } else if (this.isSeatedInChair) {
      // Locked to camp chair seat position; mouse panning remains completely free
      const activeChair = this.getSeatedCamp().chair;
      this.playerX = activeChair.x;
      this.playerZ = activeChair.z;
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

      // Perimeter holographic barrier fence segments (solid when walking, vaultable when jumping over!)
      const playerClearance = this.playerY - getTerrainHeight(nextX, nextZ);
      if (playerClearance <= 0.52) {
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
      }

      // Enterable Camp Geodesic Tent wall & zippered flap ring collision across ALL camps
      for (const camp of this.world.camps) {
        const tx = camp.tentPos.x;
        const tz = camp.tentPos.z;
        const approxDx = nextX - tx;
        const approxDz = nextZ - tz;
        if (approxDx * approxDx + approxDz * approxDz > 100) continue;

        const prevTentDx = this.playerX - tx;
        const prevTentDz = this.playerZ - tz;
        const wasInsideTent = Math.hypot(prevTentDx, prevTentDz) < 3.68;

        const tentDist = Math.hypot(approxDx, approxDz);
        const tentWallR = 3.72;
        const tYaw = this.campTentYaws.get(camp.id) ?? 0;
        const cosT = Math.cos(tYaw);
        const sinT = Math.sin(tYaw);
        const localDx = approxDx * cosT - approxDz * sinT;
        const localDz = approxDx * sinT + approxDz * cosT;
        const inDoorCorridor =
          camp.isTentFlapsOpen() &&
          localDz > 2.2 &&
          Math.abs(localDx) < 0.72;

        if (!inDoorCorridor) {
          if (!wasInsideTent && tentDist < tentWallR + 0.38 && tentDist > 0.001) {
            // Keep outside player from clipping through closed flaps or exterior tent walls
            const pushR = tentWallR + 0.38;
            nextX = tx + (approxDx / tentDist) * pushR;
            nextZ = tz + (approxDz / tentDist) * pushR;
          } else if (wasInsideTent && tentDist > tentWallR - 0.45) {
            // Keep inside player within interior floor unless exiting through open doorway
            const maxR = tentWallR - 0.45;
            nextX = tx + (approxDx / tentDist) * maxR;
            nextZ = tz + (approxDz / tentDist) * maxR;
          }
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
    if (this.isRidingBike || this.isSeatedInChair) {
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

    // Update Digitizer target detection, held prop placement preview & cyan wireframe box
    this.updateDigitizer();

    // Track real player distance traveled (ignore teleport/fast-travel jumps > 25m per frame)
    if (this.lastTrackedX !== null && this.lastTrackedZ !== null) {
      const stepDist = Math.hypot(
        this.playerX - this.lastTrackedX,
        this.playerZ - this.lastTrackedZ
      );
      if (stepDist > 0.001 && stepDist < 25) {
        this.hunterStats.distanceTraveled += stepDist;
      }
    }
    this.lastTrackedX = this.playerX;
    this.lastTrackedZ = this.playerZ;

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
    for (const wId of [
      'viper7',
      'titan_338',
      'phantom_crossbow',
      'thumper_carbine',
      'obsidian_magnum',
      'dustwind_revolver',
      'ironclad_12g',
    ] as WeaponId[]) {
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
    const baseFov = THREE.MathUtils.clamp(this.settings.cameraFov ?? 72, 55, 110);
    const targetFov =
      this.isAiming && eff
        ? eff.hasScopeOverlay &&
          eff.adsFovHigh !== null &&
          this.scopeZoomHigh
          ? eff.adsFovHigh
          : eff.hasScopeOverlay
            ? eff.adsFov
            : Math.min(eff.adsFov, baseFov)
        : baseFov;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, Math.min(1, dt * 12));
      this.camera.updateProjectionMatrix();
    }

    const hideViewmodel =
      !this.activeWeaponId ||
      this.isRidingBike ||
      this.isSwimming ||
      (this.isAiming && !!eff?.hasScopeOverlay);
    this.weaponMount.visible = !hideViewmodel;

    const isBowAds = this.activeWeaponId === 'solstice_bow' && this.isAiming;
    // Per-weapon exact vertical eye-line offset so each gun's iron sights align 1:1 with the center crosshair (y = 0)
    const IRON_SIGHT_Y: Partial<Record<WeaponId, number>> = {
      viper7: -0.072,
      titan_338: -0.078,
      thumper_carbine: -0.076,
      obsidian_magnum: -0.076,
      dustwind_revolver: -0.074,
      ironclad_12g: -0.078,
      phantom_crossbow: -0.102,
    };
    const adsY =
      this.activeWeaponId && IRON_SIGHT_Y[this.activeWeaponId] !== undefined
        ? IRON_SIGHT_Y[this.activeWeaponId]!
        : -0.076;
    // Shift bow riser right (+0.088) so the frame stays clear of center POV while the offset sight (x=-0.088, y=0.08) aligns dead-center
    const targetX = isBowAds ? 0.088 : this.isAiming ? 0.0 : 0.23;
    const targetY = isBowAds ? -0.08 : this.isAiming ? adsY : -0.2;
    const adsZ =
      this.activeWeaponId === 'titan_338'
        ? -0.68
        : this.activeWeaponId === 'ironclad_12g'
          ? -0.64
          : this.activeWeaponId === 'phantom_crossbow'
            ? -0.62
            : this.activeWeaponId === 'dustwind_revolver' ||
            this.activeWeaponId === 'obsidian_magnum'
          ? -0.35
          : -0.24;
    const targetZ =
      (isBowAds ? -0.26 : this.isAiming ? adsZ : -0.34) +
      this.recoilKick -
      (this.activeWeaponId === 'solstice_bow' ? this.bowDrawProgress * 0.03 : 0);
    this.weaponMount.position.lerp(new THREE.Vector3(targetX, targetY, targetZ), Math.min(1, dt * 14));
    if (this.isAiming) {
      // Lock weapon & bow rotation straight down the bore line so sights stay 1:1 with the center crosshair
      this.weaponMount.rotation.x = THREE.MathUtils.lerp(this.weaponMount.rotation.x, this.recoilRotX, Math.min(1, dt * 18));
      this.weaponMount.rotation.y = THREE.MathUtils.lerp(this.weaponMount.rotation.y, 0, Math.min(1, dt * 18));
      this.weaponMount.rotation.z = THREE.MathUtils.lerp(this.weaponMount.rotation.z, 0, Math.min(1, dt * 18));
    }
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

  private measureBinocularRange(): number | null {
    if (!this.isAiming || this.activeWeaponId !== 'binoculars') return null;
    this.camera.updateMatrixWorld();
    const origin = this.camera.position;
    const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
    const maxRange = 2200;
    let bestDist = Infinity;

    // 1. Check animals on layer 1 (works even without optic_telemetry perk!)
    this.spotRaycaster.set(origin, dir);
    this.spotRaycaster.far = maxRange;
    const aHits = this.spotRaycaster.intersectObjects(this.fauna.getRaycastTargets(), false);
    if (aHits.length > 0 && aHits[0].distance < bestDist) {
      bestDist = aHits[0].distance;
    }

    // 2. Exact pixel-accurate raycast against rendered terrain & water meshes (layer 0)
    this.envRangeRaycaster.set(origin, dir);
    this.envRangeRaycaster.far = Math.min(maxRange, bestDist);
    const tHits = this.envRangeRaycaster.intersectObjects(
      [this.world.terrainMesh, this.world.waterMesh],
      false
    );
    if (tHits.length > 0 && tHits[0].distance < bestDist) {
      bestDist = tHits[0].distance;
    }

    // 3. Check solid rock / tree trunk / bush cylinders
    const lenSqXZ = dir.x * dir.x + dir.z * dir.z;
    if (lenSqXZ > 0.0001) {
      for (const obs of this.world.solidObstacles) {
        const fx = origin.x - obs.x;
        const fz = origin.z - obs.z;
        const b = 2 * (fx * dir.x + fz * dir.z);
        const c = fx * fx + fz * fz - obs.radius * obs.radius;
        const disc = b * b - 4 * lenSqXZ * c;
        if (disc < 0) continue;
        const t = (-b - Math.sqrt(disc)) / (2 * lenSqXZ);
        if (t <= 0.5 || t >= bestDist || t > maxRange) continue;
        const hy = origin.y + dir.y * t;
        const baseY = getTerrainHeight(obs.x, obs.z);
        const h = obs.height ?? (obs.kind === 'rock' ? 2.4 : 8.0);
        if (hy >= baseY - 0.5 && hy <= baseY + h) {
          bestDist = t;
        }
      }
    }

    return Number.isFinite(bestDist) ? Math.round(bestDist) : null;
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
        titan_338: { ...this.weaponAttachments.titan_338 },
        solstice_bow: { ...this.weaponAttachments.solstice_bow },
        phantom_crossbow: { ...this.weaponAttachments.phantom_crossbow },
        thumper_carbine: { ...this.weaponAttachments.thumper_carbine },
        obsidian_magnum: { ...this.weaponAttachments.obsidian_magnum },
        dustwind_revolver: { ...this.weaponAttachments.dustwind_revolver },
        ironclad_12g: { ...this.weaponAttachments.ironclad_12g },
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
      rangefinderDist: this.measureBinocularRange(),
      trackPrompt: this.tracks.buildPrompt(trk, this.simTime),
      zonePrompt: (() => {
        const nz = this.findNearbyUndiscoveredZone();
        return nz ? { id: nz.id, label: nz.label, type: nz.type } : null;
      })(),
      treePrompt: this.getTreeStandPrompt(),
      harvestPrompt: deadAnimal
        ? { animalId: deadAnimal.id, speciesName: deadAnimal.config.name }
        : null,
      arrowPrompt: (() => {
        if (deadAnimal || this.isRidingBike || this.isSeatedInChair) return null;
        const na = this.ballistics.findNearbyRetrievableArrow(this.camera.position, 3.4);
        return na ? { label: na.label } : null;
      })(),
      tentPrompt: (() => {
        if (this.isSeatedInChair) return null;
        const tc = this.findNearestCampTentDoor(2.65);
        return tc ? (tc.isTentFlapsOpen() ? 'close' : 'open') : null;
      })(),
      bikePrompt: this.isRidingBike
        ? 'dismount'
        : this.isLookingAtHoverBike()
          ? 'mount'
          : null,
      bikeRecalling: this.bikeRecallActive,
      bikeRecallValid: this.bikeRecallValid,
      shopPrompt: this.isNearHoloDesk(),
      isRidingBike: this.isRidingBike,
      gamepadConnected: this.connectedPadName !== null,
      chairPrompt: this.isSeatedInChair
        ? 'stand'
        : !this.isSwimming &&
            !this.activeTreeStandId &&
            this.isLookingAtCampChair()
          ? 'sit'
          : null,
      nearOutpost: this.isNearOutpost(),
      outpostPos: OUTPOST_POS,
      outpostCamps: [
        {
          id: 'main',
          name: 'Base Outpost',
          x: OUTPOST_POS.x,
          z: OUTPOST_POS.z,
          discovered: true,
        },
        ...this.world.extraCamps.map((ec) => ({
          id: ec.id,
          name: ec.name,
          x: ec.x,
          z: ec.z,
          discovered: this.discoveredCampIds.has(ec.id),
        })),
      ],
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
      level: this.level,
      xpToNextLevel: this.getXpForNextLevel(this.level),
      perkPoints: this.perkPoints,
      perks: { ...this.perks },
      harvestCount: this.harvestCount,
      discoveredSpecies: Array.from(this.discoveredSpecies),
      hunterStats: {
        distanceTraveled: this.hunterStats.distanceTraveled,
        harvestsBySpecies: { ...this.hunterStats.harvestsBySpecies },
        furthestHitByWeapon: { ...this.hunterStats.furthestHitByWeapon },
      },
      recentBanner: this.bannerText,
      hitMarker: this.hitMarker,
      fps: this.currentFps,
      perfInfo: {
        gpu: this.gpuNameShort || 'Detecting GPU...',
        drawCalls: this.lastSceneCalls,
        triangles: this.lastSceneTris,
        res: `${this.renderTarget.width}x${this.renderTarget.height} (${this.lastSceneMs.toFixed(1)}ms)`,
        topOffender: this.topPerfOffender,
      },
      radialWheel: {
        open: this.radialWheelOpen,
        selectedSlot: this.radialWheelSelectedSlot,
      },
      digitizer: {
        equipped: this.digitizerEquipped,
        targetLabel: this.digitizerTargetProp ? this.digitizerTargetProp.label : null,
        holdingLabel: this.digitizerHeldProp ? this.digitizerHeldProp.label : null,
        menuOpen: this.digitizerMenuOpen,
        storedItems: Array.from(this.digitizerStoredIds)
          .map((id) => {
            const p = this.world.digitizableProps.find((x) => x.id === id);
            return p ? { id: p.id, label: p.label } : null;
          })
          .filter((x): x is { id: string; label: string } => x !== null),
      },
    });
  }

  public toggleDigitizerEquipped(): void {
    if (this.isRidingBike || this.isSeatedInChair) {
      this.showBanner('Stand up / dismount to use the Digitizer');
      return;
    }
    this.digitizerEquipped = !this.digitizerEquipped;
    if (this.digitizerEquipped) {
      this.isAiming = false;
      this.isDrawingBow = false;
      this.digitizerViewModel.visible = true;
      for (const k of Object.keys(this.viewModels) as WeaponId[]) {
        this.viewModels[k].visible = false;
      }
      this.showBanner('Digitizer Equipped — [LMB/F] Grab/Place • [Q/E] Rotate • [R] Store • [U] Inventory');
    } else {
      this.digitizerCancelHold();
      this.digitizerMenuOpen = false;
      this.digitizerTargetProp = null;
      this.digitizerHighlightBox.visible = false;
      this.digitizerViewModel.visible = false;
      for (const k of Object.keys(this.viewModels) as WeaponId[]) {
        this.viewModels[k].visible = k === this.activeWeaponId;
      }
      this.showBanner('Digitizer Holstered');
    }
  }

  public toggleDigitizerMenu(): void {
    if (!this.digitizerEquipped) return;
    this.digitizerMenuOpen = !this.digitizerMenuOpen;
    if (this.digitizerMenuOpen) {
      this.releasePointerLock();
    } else if (this.inReserve && !this.menuOpen) {
      this.requestPointerLock();
    }
  }

  public closeDigitizerMenu(): void {
    if (!this.digitizerMenuOpen) return;
    this.digitizerMenuOpen = false;
    if (this.inReserve && !this.menuOpen) {
      this.requestPointerLock();
    }
  }

  public deployStoredProp(id: string): void {
    const prop = this.world.digitizableProps.find((p) => p.id === id);
    if (!prop || !this.digitizerStoredIds.has(id)) return;
    if (this.digitizerHeldProp) this.digitizerCancelHold();
    this.digitizerStoredIds.delete(id);
    prop.object.visible = true;
    this.digitizerHeldProp = prop;
    this.digitizerHeldYaw = prop.object.rotation.y;
    this.digitizerHeldOrig = null;
    this.parkDigitizerCollider(prop);
    this.digitizerMenuOpen = false;
    if (!this.isLocked && this.inReserve && !this.menuOpen) {
      this.requestPointerLock();
    }
    this.showBanner(`Deploying ${prop.label} — [LMB] Place • [Q/E] Rotate • [R] Return`);
  }

  private digitizerCancelHold(): void {
    const p = this.digitizerHeldProp;
    if (!p) return;
    if (this.digitizerHeldOrig) {
      p.object.position.set(
        this.digitizerHeldOrig.x,
        this.digitizerHeldOrig.y,
        this.digitizerHeldOrig.z
      );
      p.object.rotation.y = this.digitizerHeldOrig.yaw;
      this.syncDigitizerCollider(p, p.object.position.x, p.object.position.z, p.object.rotation.y);
      this.showBanner(`Cancelled moving ${p.label}`);
    } else {
      p.object.visible = false;
      this.digitizerStoredIds.add(p.id);
      this.parkDigitizerCollider(p);
      this.showBanner(`${p.label} returned to Digital Inventory`);
    }
    this.digitizerHeldProp = null;
    this.digitizerHeldOrig = null;
  }

  private digitizerGrabOrPlace(): void {
    if (this.digitizerHeldProp) {
      const p = this.digitizerHeldProp;
      const distFromCamp = Math.hypot(p.object.position.x, p.object.position.z);
      const maxR = p.maxRadius ?? 8.35;
      if (distFromCamp > maxR) {
        if (this.digitizerHeldOrig) {
          p.object.position.set(
            this.digitizerHeldOrig.x,
            this.digitizerHeldOrig.y,
            this.digitizerHeldOrig.z
          );
          p.object.rotation.y = this.digitizerHeldOrig.yaw;
          this.syncDigitizerCollider(p, p.object.position.x, p.object.position.z, p.object.rotation.y);
          this.showBanner(`Invalid spot — ${p.label} must stay inside the camp fence!`);
        } else {
          p.object.visible = false;
          this.digitizerStoredIds.add(p.id);
          this.parkDigitizerCollider(p);
          this.showBanner(`Invalid spot — ${p.label} returned to Digital Inventory`);
        }
        this.digitizerHeldProp = null;
        this.digitizerHeldOrig = null;
        return;
      }
      p.object.rotation.y = this.digitizerHeldYaw;
      this.syncDigitizerCollider(p, p.object.position.x, p.object.position.z, this.digitizerHeldYaw);
      this.showBanner(`Placed ${p.label}`);
      this.digitizerHeldProp = null;
      this.digitizerHeldOrig = null;
      return;
    }
    if (!this.digitizerTargetProp) {
      this.showBanner('Aim closer at a camp prop to grab or store');
      return;
    }
    const p = this.digitizerTargetProp;
    this.digitizerHeldProp = p;
    this.digitizerHeldYaw = p.object.rotation.y;
    this.digitizerHeldOrig = {
      x: p.object.position.x,
      y: p.object.position.y,
      z: p.object.position.z,
      yaw: p.object.rotation.y,
    };
    this.parkDigitizerCollider(p);
    this.showBanner(`Holding ${p.label} — [LMB/F] Place • [Q/E] Rotate • [R] Store`);
  }

  private digitizerStoreProp(): void {
    const p = this.digitizerHeldProp || this.digitizerTargetProp;
    if (!p) {
      this.showBanner('No camp prop targeted to store');
      return;
    }
    if (p.storeable === false) {
      this.showBanner(`${p.label} cannot be stored in Digital Inventory`);
      return;
    }
    p.object.visible = false;
    this.digitizerStoredIds.add(p.id);
    this.parkDigitizerCollider(p);
    if (this.digitizerHeldProp === p) {
      this.digitizerHeldProp = null;
      this.digitizerHeldOrig = null;
    }
    if (this.digitizerTargetProp === p) this.digitizerTargetProp = null;
    this.showBanner(`Digitized ${p.label} into Digital Inventory (${this.digitizerStoredIds.size})`);
  }

  private parkDigitizerCollider(prop: DigitizableProp): void {
    if (prop.colliderType === 'box' && prop.boxCollider) {
      prop.boxCollider.x = -99999;
      prop.boxCollider.z = -99999;
    } else if (prop.colliderType === 'circle' && prop.circleCollider) {
      prop.circleCollider.x = -99999;
      prop.circleCollider.z = -99999;
    }
  }

  private syncDigitizerCollider(
    prop: DigitizableProp,
    localX: number,
    localZ: number,
    yaw: number
  ): void {
    const origin = prop.campOrigin ?? OUTPOST_POS;
    const wx = origin.x + localX;
    const wz = origin.z + localZ;
    if (prop.colliderType === 'box' && prop.boxCollider) {
      prop.boxCollider.x = wx;
      prop.boxCollider.z = wz;
      prop.boxCollider.yaw = yaw;
    } else if (prop.colliderType === 'circle' && prop.circleCollider) {
      prop.circleCollider.x = wx;
      prop.circleCollider.z = wz;
    }
    const camp = this.world.camps.find((c) => c.id === (prop.campId ?? 'main'));
    if (prop.isChair && camp) {
      camp.chair.x = wx;
      camp.chair.z = wz;
      camp.chair.yaw = yaw;
      camp.chair.standX = wx + Math.sin(yaw) * 0.85;
      camp.chair.standZ = wz + Math.cos(yaw) * 0.85;
    }
    if (prop.isTent && prop.doorHalfW !== undefined && prop.doorZ !== undefined && camp) {
      const cosY = Math.cos(yaw);
      const sinY = Math.sin(yaw);
      camp.tentPos.x = wx;
      camp.tentPos.z = wz;
      camp.tentDoorPos.x = wx + prop.doorZ * sinY;
      camp.tentDoorPos.z = wz + prop.doorZ * cosY;
      this.campTentYaws.set(camp.id, yaw);
      // Update this camp's doorway arch support post circle colliders
      if (camp.tentDoorLeftPost) {
        camp.tentDoorLeftPost.x = wx - prop.doorHalfW * cosY + prop.doorZ * sinY;
        camp.tentDoorLeftPost.z = wz + prop.doorHalfW * sinY + prop.doorZ * cosY;
      }
      if (camp.tentDoorRightPost) {
        camp.tentDoorRightPost.x = wx + prop.doorHalfW * cosY + prop.doorZ * sinY;
        camp.tentDoorRightPost.z = wz - prop.doorHalfW * sinY + prop.doorZ * cosY;
      }
    }
  }

  private toggleBikeRecall(): void {
    if (this.bikeRecallActive) {
      this.cancelBikeRecall();
      return;
    }
    if (this.isRidingBike) {
      this.showBanner('Dismount the Hover Bike before recalling it');
      return;
    }
    if (this.isSeatedInChair || this.activeTreeStandId || this.isSwimming) {
      this.showBanner('Stand on dry ground to recall the Hover Bike');
      return;
    }
    if (this.digitizerEquipped) {
      this.toggleDigitizerEquipped();
    }
    this.isAiming = false;
    this.bikeRecallActive = true;
    this.bikeSpeed = 0;
    this.bikeRecallYaw = this.yaw;
    this.bikeRecallOrig = {
      x: this.bikeGroup.position.x,
      y: this.bikeGroup.position.y,
      z: this.bikeGroup.position.z,
      yaw: this.bikeYaw,
    };
    for (const k of Object.keys(this.viewModels) as WeaponId[]) {
      this.viewModels[k].visible = false;
    }
    this.digitizerViewModel.visible = true;
    this.audio.playChime(620);
    this.showBanner('Hover Bike Recall — [LMB/F] Place • [Q/E] Rotate • [RMB/K] Cancel', 3.5);
  }

  private confirmBikeRecall(): void {
    if (!this.bikeRecallActive) return;
    if (!this.bikeRecallValid) {
      this.audio.playChime(280);
      this.showBanner('Invalid spawn spot — aim at open dry ground');
      return;
    }
    this.bikeX = this.bikeGroup.position.x;
    this.bikeZ = this.bikeGroup.position.z;
    this.bikeYaw = this.bikeRecallYaw;
    this.bikeSpeed = 0;
    this.bikeRecallActive = false;
    this.bikeRecallOrig = null;
    this.digitizerHighlightBox.visible = false;
    this.digitizerViewModel.visible = false;
    for (const k of Object.keys(this.viewModels) as WeaponId[]) {
      this.viewModels[k].visible = k === this.activeWeaponId;
    }
    this.bikeUpdateDash?.(this.bikeX, this.bikeZ, this.bikeYaw, 0, [
      { x: OUTPOST_POS.x, z: OUTPOST_POS.z, discovered: true, name: 'Base Outpost' },
      ...this.world.extraCamps.map((ec) => ({
        x: ec.x,
        z: ec.z,
        discovered: this.discoveredCampIds.has(ec.id),
        name: ec.name,
      })),
    ]);
    this.audio.playChime(820);
    this.showBanner('Hover Bike Deployed!');
  }

  private cancelBikeRecall(): void {
    if (!this.bikeRecallActive) return;
    if (this.bikeRecallOrig) {
      this.bikeGroup.position.set(
        this.bikeRecallOrig.x,
        this.bikeRecallOrig.y,
        this.bikeRecallOrig.z
      );
      this.bikeGroup.rotation.y = this.bikeRecallOrig.yaw;
    }
    this.bikeRecallActive = false;
    this.bikeRecallOrig = null;
    this.digitizerHighlightBox.visible = false;
    this.digitizerViewModel.visible = false;
    for (const k of Object.keys(this.viewModels) as WeaponId[]) {
      this.viewModels[k].visible = k === this.activeWeaponId;
    }
    this.audio.playChime(400);
    this.showBanner('Hover Bike Recall Cancelled');
  }

  private updateDigitizer(): void {
    if (this.bikeRecallActive) {
      const fwd = new THREE.Vector3();
      this.camera.getWorldDirection(fwd);
      const flatLen = Math.hypot(fwd.x, fwd.z) || 1;
      const dist = 5.2;
      const wx = THREE.MathUtils.clamp(
        this.playerX + (fwd.x / flatLen) * dist,
        -PLAYABLE_LIMIT,
        PLAYABLE_LIMIT
      );
      const wz = THREE.MathUtils.clamp(
        this.playerZ + (fwd.z / flatLen) * dist,
        -PLAYABLE_LIMIT,
        PLAYABLE_LIMIT
      );
      const gy = getTerrainHeight(wx, wz);
      this.bikeGroup.position.set(wx, Math.max(gy, WATER_LEVEL) + 0.52, wz);
      this.bikeGroup.rotation.y = this.bikeRecallYaw;

      let blocked = gy < WATER_LEVEL + 0.1;
      if (!blocked) {
        for (const obs of this.world.solidObstacles) {
          if (Math.hypot(wx - obs.x, wz - obs.z) < obs.radius + 1.35) {
            blocked = true;
            break;
          }
        }
      }
      this.bikeRecallValid = !blocked;

      const box = new THREE.Box3().setFromObject(this.bikeGroup);
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(center);
      this.digitizerHighlightBox.position.copy(center);
      this.digitizerHighlightBox.scale.set(
        Math.max(0.5, size.x + 0.16),
        Math.max(0.5, size.y + 0.16),
        Math.max(0.5, size.z + 0.16)
      );
      this.digitizerHighlightMat.color.setHex(this.bikeRecallValid ? 0x34d399 : 0xfb7185);
      this.digitizerHighlightBox.visible = true;
      return;
    }

    if (!this.digitizerEquipped) {
      this.digitizerHighlightBox.visible = false;
      this.digitizerTargetProp = null;
      return;
    }

    // Subtle animated plasma induction coil pulse inside the Digitizer muzzle
    const coilSpeed = this.digitizerHeldProp ? 7.5 : 2.6;
    for (let i = 0; i < this.digitizerCoilRings.length; i++) {
      const r = this.digitizerCoilRings[i];
      const pulse = 1 + Math.sin(this.simTime * coilSpeed + i * 1.3) * (this.digitizerHeldProp ? 0.14 : 0.05);
      r.scale.set(pulse, pulse, 1);
    }

    const fwd = new THREE.Vector3();
    this.camera.getWorldDirection(fwd);

    if (this.digitizerHeldProp) {
      const p = this.digitizerHeldProp;
      const origin = p.campOrigin ?? OUTPOST_POS;
      const campGroundY = getTerrainHeight(origin.x, origin.z);
      const dist = p.isTent ? 5.2 : 3.8;
      const wx = this.playerX + fwd.x * dist;
      const wz = this.playerZ + fwd.z * dist;
      const groundY = getTerrainHeight(wx, wz);
      const lx = wx - origin.x;
      const lz = wz - origin.z;
      p.object.position.set(
        lx,
        groundY - campGroundY + p.baseY,
        lz
      );
      p.object.rotation.y = this.digitizerHeldYaw;
      this.digitizerPlacementValid = Math.hypot(lx, lz) <= (p.maxRadius ?? 8.35);
      this.digitizerTargetProp = p;
    } else {
      this.digitizerPlacementValid = true;
      let best: DigitizableProp | null = null;
      let bestScore = -1;
      const tmpPos = new THREE.Vector3();
      for (const p of this.world.digitizableProps) {
        if (this.digitizerStoredIds.has(p.id) || !p.object.visible) continue;
        p.object.getWorldPosition(tmpPos);
        tmpPos.y += 0.45;
        const toObj = tmpPos.sub(this.camera.position);
        const dist = toObj.length();
        if (dist > 11.5 || dist < 0.3) continue;
        toObj.divideScalar(dist);
        const dot = fwd.dot(toObj);
        if (dot > 0.91 && dot - dist * 0.008 > bestScore) {
          bestScore = dot - dist * 0.008;
          best = p;
        }
      }
      this.digitizerTargetProp = best;
    }

    if (this.digitizerTargetProp) {
      const box = new THREE.Box3().setFromObject(this.digitizerTargetProp.object);
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(center);
      this.digitizerHighlightBox.position.copy(center);
      this.digitizerHighlightBox.scale.set(
        Math.max(0.25, size.x + 0.08),
        Math.max(0.25, size.y + 0.08),
        Math.max(0.25, size.z + 0.08)
      );
      this.digitizerHighlightMat.color.setHex(
        this.digitizerHeldProp
          ? this.digitizerPlacementValid
            ? 0x34d399
            : 0xfb7185
          : 0x67e8f9
      );
      this.digitizerHighlightBox.visible = true;
    } else {
      this.digitizerHighlightBox.visible = false;
    }
  }
}
