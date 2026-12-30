import type { GamepadBindings } from './gamepad';

export type Stance = 'standing' | 'crouching' | 'prone';

export type ResolutionPreset = 'retro' | 'balanced' | 'native' | 'high';

export type MeasurementSystem = 'metric' | 'imperial';

export type KeybindAction =
  | 'moveForward'
  | 'moveBack'
  | 'moveLeft'
  | 'moveRight'
  | 'sprint'
  | 'crouch'
  | 'prone'
  | 'jump'
  | 'interact'
  | 'pinTrack'
  | 'packStand'
  | 'reload'
  | 'swapAmmo'
  | 'prevSlot'
  | 'nextSlot'
  | 'holster'
  | 'binoculars'
  | 'inventory'
  | 'map'
  | 'rest'
  | 'shop'
  | 'perks'
  | 'settings'
  | 'digitizer'
  | 'digitizerGrab'
  | 'digitizerRotateLeft'
  | 'digitizerRotateRight'
  | 'digitizerStore'
  | 'digitizerInventory'
  | 'bikeMapZoomIn'
  | 'bikeMapZoomOut'
  | 'recallBike';

export type Keybindings = Record<KeybindAction, string>;

export const DEFAULT_KEYBINDINGS: Keybindings = {
  moveForward: 'KeyW',
  moveBack: 'KeyS',
  moveLeft: 'KeyA',
  moveRight: 'KeyD',
  sprint: 'ShiftLeft',
  crouch: 'KeyC',
  prone: 'KeyZ',
  jump: 'Space',
  interact: 'KeyE',
  pinTrack: 'KeyF',
  packStand: 'KeyG',
  reload: 'KeyT',
  swapAmmo: 'KeyQ',
  prevSlot: '',
  nextSlot: '',
  holster: 'KeyH',
  binoculars: 'KeyV',
  inventory: 'Tab',
  map: 'KeyM',
  rest: 'KeyR',
  shop: 'KeyB',
  perks: 'KeyP',
  settings: 'KeyO',
  digitizer: 'KeyJ',
  digitizerGrab: 'KeyF',
  digitizerRotateLeft: 'KeyQ',
  digitizerRotateRight: 'KeyE',
  digitizerStore: 'KeyR',
  digitizerInventory: 'KeyU',
  bikeMapZoomIn: 'Equal',
  bikeMapZoomOut: 'Minus',
  recallBike: 'KeyK',
};

export const KEYBIND_CATEGORIES: {
  id: 'movement' | 'hunting' | 'tools' | 'menus';
  title: string;
  accent: string;
  actions: { id: KeybindAction; label: string }[];
}[] = [
  {
    id: 'movement',
    title: 'Movement, Swimming & Stealth',
    accent: 'text-cyan-300',
    actions: [
      { id: 'moveForward', label: 'Move Forward' },
      { id: 'moveBack', label: 'Move Backward' },
      { id: 'moveLeft', label: 'Strafe Left' },
      { id: 'moveRight', label: 'Strafe Right' },
      { id: 'sprint', label: 'Sprint' },
      { id: 'crouch', label: 'Toggle Crouch' },
      { id: 'prone', label: 'Toggle Prone' },
      { id: 'jump', label: 'Jump / Swim Up / Climb Down' },
    ],
  },
  {
    id: 'hunting',
    title: 'Hunting, Stands & Tracking',
    accent: 'text-amber-300',
    actions: [
      { id: 'interact', label: 'Interact / Harvest / Stand / Bike / Camp' },
      { id: 'pinTrack', label: 'Pin Focused Trail' },
      { id: 'packStand', label: 'Pack Nearby Tree Stand' },
      { id: 'reload', label: 'Reload Weapon' },
      { id: 'swapAmmo', label: 'Swap Ammo Type' },
      { id: 'prevSlot', label: 'Previous Weapon / Gear' },
      { id: 'nextSlot', label: 'Next Weapon / Gear' },
      { id: 'holster', label: 'Holster Weapon' },
      { id: 'binoculars', label: 'Quick Binoculars' },
    ],
  },
  {
    id: 'tools',
    title: 'Hover Bike & Digitizer Tool',
    accent: 'text-sky-300',
    actions: [
      { id: 'bikeMapZoomIn', label: 'Hover Bike: Map Zoom In' },
      { id: 'bikeMapZoomOut', label: 'Hover Bike: Map Zoom Out' },
      { id: 'recallBike', label: 'Hover Bike: Recall & Place' },
      { id: 'digitizer', label: 'Equip / Holster Digitizer' },
      { id: 'digitizerGrab', label: 'Digitizer: Grab / Place (or LMB)' },
      { id: 'digitizerRotateLeft', label: 'Digitizer: Rotate Prop Left' },
      { id: 'digitizerRotateRight', label: 'Digitizer: Rotate Prop Right' },
      { id: 'digitizerStore', label: 'Digitizer: Store in Inventory' },
      { id: 'digitizerInventory', label: 'Digitizer: Digital Inventory' },
    ],
  },
  {
    id: 'menus',
    title: 'Menus & Camp Panels',
    accent: 'text-emerald-300',
    actions: [
      { id: 'inventory', label: 'Inventory & Map Panel' },
      { id: 'map', label: 'Reserve Map' },
      { id: 'rest', label: 'Camp Rest / Reload' },
      { id: 'shop', label: 'Shop Catalog' },
      { id: 'perks', label: 'Perks (At Camp)' },
      { id: 'settings', label: 'Settings' },
    ],
  },
];

export function formatKeyCode(code: string): string {
  if (!code) return 'Unbound';
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code.startsWith('Numpad')) return `Num ${code.slice(6)}`;
  switch (code) {
    case 'ShiftLeft':
      return 'L-Shift';
    case 'ShiftRight':
      return 'R-Shift';
    case 'ControlLeft':
      return 'L-Ctrl';
    case 'ControlRight':
      return 'R-Ctrl';
    case 'AltLeft':
      return 'L-Alt';
    case 'AltRight':
      return 'R-Alt';
    case 'ArrowUp':
      return '↑';
    case 'ArrowDown':
      return '↓';
    case 'ArrowLeft':
      return '←';
    case 'ArrowRight':
      return '→';
    case 'Space':
      return 'Space';
    case 'Tab':
      return 'Tab';
    case 'Backquote':
      return '`';
    case 'Minus':
      return '-';
    case 'Equal':
      return '=';
    case 'BracketLeft':
      return '[';
    case 'BracketRight':
      return ']';
    case 'WheelUp':
      return 'Wheel ↑';
    case 'WheelDown':
      return 'Wheel ↓';
    case 'Backslash':
      return '\\';
    case 'Semicolon':
      return ';';
    case 'Quote':
      return "'";
    case 'Comma':
      return ',';
    case 'Period':
      return '.';
    case 'Slash':
      return '/';
    case 'CapsLock':
      return 'Caps';
    case 'Enter':
      return 'Enter';
    case 'Backspace':
      return 'Backspace';
    default:
      return code;
  }
}

export type CrosshairStyle =
  | 'retro_cross'
  | 'dot'
  | 'ring_dot'
  | 'crosshair'
  | 'chevron'
  | 't_post'
  | 'brackets'
  | 'diamond';

export type ScopeReticleStyle =
  | 'ballistic_grid'
  | 'mil_dot'
  | 'duplex'
  | 'bionic_ring';

export const CROSSHAIR_OPTIONS: { id: CrosshairStyle; label: string }[] = [
  { id: 'retro_cross', label: 'Retro Cross' },
  { id: 'dot', label: 'Precision Dot' },
  { id: 'ring_dot', label: 'Circle Dot' },
  { id: 'crosshair', label: 'Classic Plus' },
  { id: 'chevron', label: 'Apex Chevron' },
  { id: 't_post', label: 'T-Post' },
  { id: 'brackets', label: 'Sci-Fi Brackets' },
  { id: 'diamond', label: 'Bio-Diamond' },
];

export const SCOPE_RETICLE_OPTIONS: { id: ScopeReticleStyle; label: string }[] = [
  { id: 'ballistic_grid', label: 'Ballistic Stadia' },
  { id: 'mil_dot', label: 'Mil-Dot Range' },
  { id: 'duplex', label: 'Heavy Duplex' },
  { id: 'bionic_ring', label: 'Cyber Ring' },
];

export interface AudioSettings {
  master: number; // 0..1 (capped to prevent cheating)
  sfx: number; // 0..1 (weapons, hit markers, UI)
  ambient: number; // 0..1 (rain, atmosphere)
  wildlife: number; // 0..1 (calls, grunts, mating calls, eating)
  footsteps: number; // 0..1 (player & animal steps)
}

export const DEFAULT_AUDIO_SETTINGS: AudioSettings = {
  master: 0.8,
  sfx: 0.85,
  ambient: 0.75,
  wildlife: 0.85,
  footsteps: 0.8,
};

export interface GameSettings {
  resolutionPreset: ResolutionPreset;
  /** Fine-grained render resolution scale (0.4..1.0 relative to 1080p target cap) */
  renderScale: number;
  cameraSensitivity: number;
  cameraFov?: number;
  gamepadSensitivity: number;
  crosshairStyle: CrosshairStyle;
  scopeReticleStyle: ScopeReticleStyle;
  measurementSystem?: MeasurementSystem;
  showFps?: boolean;
  inputDeviceMode?: 'auto' | 'kbm' | 'gamepad' | 'touch';
  touchControlsMode?: 'auto' | 'on' | 'off';
  audio: AudioSettings;
  keybindings: Keybindings;
  gamepadBindings: GamepadBindings;
}

export type WeatherType = 'clear' | 'mist' | 'rain' | 'heavy_rain';

export type AnimalActivity =
  | 'sleep'
  | 'drink'
  | 'eat'
  | 'rest'
  | 'breed'
  | 'travel'
  | 'alert'
  | 'flee'
  | 'stalk'
  | 'dead';

export type SpeciesId =
  | 'voidhare'
  | 'gloomboar'
  | 'sporewalker'
  | 'rimeprowler'
  | 'miredrake'
  | 'veilwing';

export type VitalOrgan =
  | 'brain'
  | 'skull'
  | 'heart'
  | 'double_lung'
  | 'single_lung'
  | 'neck'
  | 'spine'
  | 'limb_bone'
  | 'stomach'
  | 'intestines'
  | 'flesh';

export type WoundLethality = 'non_lethal' | 'low' | 'medium' | 'very_lethal';

export const ORGAN_DISPLAY_NAMES: Record<VitalOrgan, string> = {
  brain: 'Brain',
  skull: 'Skull Cranium',
  heart: 'Heart',
  double_lung: 'Double Lung',
  single_lung: 'Single Lung',
  neck: 'Neck / Cervical Spine',
  spine: 'Thoracic Spine',
  limb_bone: 'Limb Bone Fracture',
  stomach: 'Stomach',
  intestines: 'Intestines',
  flesh: 'Skin Graze / Flesh',
};

export const LETHALITY_DISPLAY_NAMES: Record<WoundLethality, string> = {
  very_lethal: 'Very Lethal',
  medium: 'Medium Lethal (~35s)',
  low: 'Low Lethal (~2m)',
  non_lethal: 'Non-Lethal',
};

export type TrackType = 'footprint' | 'scat' | 'feed' | 'bed' | 'blood';

export type ZoneType = 'feed' | 'drink' | 'sleep';

export type WeaponId =
  | 'viper7'
  | 'titan_338'
  | 'solstice_bow'
  | 'phantom_crossbow'
  | 'thumper_carbine'
  | 'obsidian_magnum'
  | 'dustwind_revolver'
  | 'ironclad_12g'
  | 'binoculars';

export type ToolbarItemId = WeaponId | EquipmentId | AmmoTypeId;

export const TOOLBAR_SLOT_COUNT = 9;

export const DEFAULT_TOOLBAR_SLOTS: (ToolbarItemId | null)[] = [
  'viper7',
  'binoculars',
  null,
  null,
  null,
  null,
  null,
  null,
  null,
];

export type EquipmentId = 'tree_stand' | 'ghillie_cloak';

export type AttachmentSlot = 'optic' | 'barrel' | 'magazine';

export type AttachmentId =
  | 'scope_6x'
  | 'scope_12x16x'
  | 'pistol_scope_4x'
  | 'reflex_holo'
  | 'bow_pin_sight'
  | 'bow_sight_pro'
  | 'bow_sight_3x'
  | 'bow_sight_4x'
  | 'bow_sight_5x'
  | 'suppressor_ti'
  | 'fluted_barrel'
  | 'gyro_stabilizer'
  | 'ext_mag'
  | 'fast_mag'
  | 'carbon_quiver'
  | 'choke_improved'
  | 'choke_modified'
  | 'choke_full'
  | 'red_dot_sight'
  | 'holo_sight_pro';

export interface AttachmentDef {
  id: AttachmentId;
  name: string;
  slot: AttachmentSlot;
  price: number;
  compatibleWeapons: WeaponId[];
  magBonus?: number;
  reloadMul?: number;
  velocityMul?: number;
  damageMul?: number;
  bleedMul?: number;
  penetrationMul?: number;
  soundMul?: number;
  windDriftMul?: number;
  swayMul?: number;
  spreadMul?: number;
  adsFovOverride?: number;
  adsFovHighOverride?: number;
  zoomLabelLow?: string;
  zoomLabelHigh?: string;
  grantsScopeOverlay?: boolean;
  statSummary: string;
  description: string;
}

export type WeaponAttachmentLoadout = Partial<Record<AttachmentSlot, AttachmentId | null>>;
export type WeaponAttachmentsState = Record<WeaponId, WeaponAttachmentLoadout>;

export interface EquipmentDef {
  id: EquipmentId;
  name: string;
  price: number;
  maxOwned: number;
  category: 'stand' | 'stealth';
  description: string;
}

export type AmmoTypeId =
  | 'soft_point'
  | 'polymer_ap'
  | 'standard_arrow'
  | 'mid_arrow'
  | 'heavy_broadhead'
  | 'tracker_arrow'
  | 'standard_bolt'
  | 'mid_bolt'
  | 'heavy_bolt'
  | 'tracker_bolt'
  | 'heavy_slug'
  | 'buckshot_12g'
  | 'rifled_slug_12g';

export interface AmmoDef {
  id: AmmoTypeId;
  name: string;
  weaponIds: WeaponId[];
  cost: number;
  packSize: number;
  penetration: number; // multiplier for reaching deep vitals
  damageMul?: number; // multiplier for single-projectile damage (e.g. 12G slug vs per-pellet buckshot base)
  bleedBonus: number;
  velocityMul: number;
  grain?: number; // Arrow/bolt grain weight (higher grain = slower launch, lower drag, better wind resistance, shorter flat travel)
  dragRate?: number; // Air drag deceleration per second
  windDriftMul?: number; // Wind drift multiplier (lower = resists wind better)
  isTracker?: boolean; // Blinks a bright tracking beacon at the fletching end
  description: string;
}

export interface WeaponDef {
  id: WeaponId;
  name: string;
  category: 'rifle' | 'bow' | 'carbine' | 'sidearm' | 'optic';
  price: number;
  ownedByDefault: boolean;
  magSize: number;
  reloadTime: number;
  fireRate: number; // seconds between shots
  muzzleVelocity: number;
  gravityScale: number;
  windDriftScale: number;
  baseDamage: number;
  baseBleed: number;
  penetration: number;
  caliberClass: number; // 1 (small game / .22) to 5 (large game / moose-sized)
  caliberLabel: string;
  soundRadius: number;
  adsFov: number;
  hasScopeOverlay: boolean;
  defaultAmmo: AmmoTypeId;
  allowedAmmo: AmmoTypeId[];
  description: string;
}

export type PerkId =
  | 'scent_suppressor'
  | 'brush_ghost'
  | 'soft_step'
  | 'vital_eye'
  | 'steady_breath'
  | 'optic_telemetry'
  | 'endurance_reserve'
  | 'bow_mastery'
  | 'arrow_retrieval';

export interface PerkDef {
  id: PerkId;
  name: string;
  maxRank: number;
  effectPerRank: string;
  description: string;
}

export interface ScheduleSlot {
  startHour: number;
  endHour: number;
  activity: 'sleep' | 'drink' | 'eat' | 'rest' | 'breed';
}

export interface SpeciesConfig {
  id: SpeciesId;
  name: string;
  scientificName: string;
  role: 'prey' | 'predator';
  trophyBaseWeight: number;
  baseHealth: number;
  bodyClass: number; // 1 (small game) to 5 (moose-sized / apex heavy)
  hideResistance: number; // penetration cost to break outer hide/scales
  boneResistance: number; // multiplier on bone penetration cost (spine, skull, limb_bone)
  tissueResistance: number; // penetration cost per meter inside soft tissue
  walkSpeed: number;
  runSpeed: number;
  sightRange: number;
  visionConeDeg: number; // full front field-of-view cone angle in degrees (clear weather)
  hearingRange: number;
  smellRange: number;
  fleeDistance: number;
  primaryColor: number;
  secondaryColor: number;
  glowColor: number;
  scale: number;
  baseCredits: number;
  schedule: ScheduleSlot[];
  preyTargets?: SpeciesId[];
  description: string;
}

export interface NeedZone {
  id: string;
  type: ZoneType;
  speciesHint: SpeciesId;
  x: number;
  z: number;
  radius: number;
  discovered: boolean;
  label: string;
}

export interface TrackNode {
  id: string;
  animalId: string;
  speciesId: SpeciesId;
  type: TrackType;
  x: number;
  y: number;
  z: number;
  dirX: number;
  dirZ: number;
  createdAt: number; // simulation seconds
  expiresAt: number;
  activity: AnimalActivity;
  bleedRate?: number;
  lethality?: WoundLethality;
  inspected: boolean;
  focused: boolean;
}

export type TrophyMedal = 'Bronze' | 'Silver' | 'Gold' | 'Diamond';

export interface WoundRecord {
  organ: VitalOrgan;
  organsHit: VitalOrgan[];
  lethality: WoundLethality;
  weaponName: string;
  ammoName: string;
  distance: number;
  /** Exact projectile entry point in the animal's local root space */
  localEntry: { x: number; y: number; z: number };
  /** Exact normalized incoming projectile direction in the animal's local root space */
  localDir: { x: number; y: number; z: number };
  overPenetrated: boolean;
}

export interface HarvestReport {
  animalId: string;
  speciesId: SpeciesId;
  speciesName: string;
  isMale: boolean;
  trophyScore: number;
  medal: TrophyMedal;
  weightKg: number;
  hitOrgan: VitalOrgan;
  lethality: WoundLethality;
  weaponName: string;
  ammoName: string;
  shotDistance: number;
  quickKillBonus: number;
  creditsEarned: number;
  xpEarned: number;
  killedByPredator: boolean;
  wounds?: WoundRecord[];
}

export interface FocusedTrackPrompt {
  trackId: string;
  animalId: string;
  speciesName: string;
  type: TrackType;
  activity: AnimalActivity;
  inspected: boolean;
  focused: boolean;
  bleedRate?: number;
  freshnessLabel: string;
}

export interface MinimapTrackPoint {
  x: number;
  z: number;
  type: TrackType;
  focused: boolean;
}

export interface MinimapZonePoint {
  x: number;
  z: number;
  type: ZoneType;
  label: string;
  discovered: boolean;
}

export interface MinimapStandPoint {
  x: number;
  z: number;
}

export interface TreeStandPrompt {
  action: 'mount' | 'climb' | 'dismount' | 'invalid_cap' | 'aim_stalk';
  treeId: string;
  canPack: boolean;
  standHeight: number;
}

export interface OutpostCampInfo {
  id: string;
  name: string;
  x: number;
  z: number;
  discovered: boolean;
}

export interface HUDState {
  isLocked: boolean;
  playerX: number;
  playerY: number;
  playerZ: number;
  yaw: number; // radians
  stance: Stance;
  isSprinting: boolean;
  isMoving: boolean;
  isSwimming: boolean;
  waterDepth: number;
  inBush: boolean;
  inTreeStand: boolean;
  treeStandHeight: number;
  concealment: number; // 0..1
  visibilityLevel: number; // 0..1 (higher = easier to spot)
  noiseLevel: number; // 0..1
  stamina: number; // 0..maxStamina
  maxStamina: number;
  health: number; // 0..100
  timeOfDayHours: number; // 0..24
  dayCount: number;
  weather: WeatherType;
  windAngle: number; // radians
  windSpeed: number; // m/s
  activeWeaponId: WeaponId | null;
  activeToolbarSlot: number; // 1-9, 0 = holstered
  toolbarSlots: (ToolbarItemId | null)[];
  treeStandEquippedInHand: boolean;
  activeAmmoId: AmmoTypeId;
  ammoInMag: number;
  magSize: number;
  ammoReserve: Record<AmmoTypeId, number>;
  ownedWeapons: WeaponId[];
  activeAmmoByWeapon: Record<WeaponId, AmmoTypeId>;
  ownedAttachments: AttachmentId[];
  weaponAttachments: WeaponAttachmentsState;
  ownedEquipment: Record<EquipmentId, number>;
  equippedEquipment: Record<EquipmentId, boolean>;
  deployedStandCount: number;
  isAiming: boolean;
  isHoldingBreath: boolean;
  scopeZoomHigh: boolean; // false = base zoom, true = high variable zoom
  scopeZoomLabel?: string;
  isReloading: boolean;
  isDrawingBow: boolean;
  bowDrawProgress: number; // 0..1
  hasScopeOverlay: boolean;
  spotTarget: {
    speciesName: string;
    activity: AnimalActivity;
    distance: number;
    healthPct: number | null;
    vitalHint: boolean;
  } | null;
  rangefinderDist?: number | null;
  trackPrompt: FocusedTrackPrompt | null;
  zonePrompt: { id: string; label: string; type: ZoneType } | null;
  treePrompt: TreeStandPrompt | null;
  harvestPrompt: {
    animalId: string;
    speciesName: string;
  } | null;
  arrowPrompt?: { label: string } | null;
  tentPrompt: 'open' | 'close' | null;
  chairPrompt: 'sit' | 'stand' | null;
  bikePrompt?: 'mount' | 'dismount' | null;
  bikeRecalling?: boolean;
  bikeRecallValid?: boolean;
  shopPrompt?: boolean;
  isRidingBike?: boolean;
  gamepadConnected?: boolean;
  nearOutpost: boolean;
  outpostPos: { x: number; z: number };
  outpostCamps?: OutpostCampInfo[];
  focusedAnimalId: string | null;
  focusedSpeciesName: string | null;
  minimapTracks: MinimapTrackPoint[];
  minimapZones: MinimapZonePoint[];
  minimapStands: MinimapStandPoint[];
  credits: number;
  xp: number;
  level?: number;
  xpToNextLevel?: number;
  perkPoints: number;
  perks: Record<PerkId, number>;
  harvestCount: number;
  discoveredSpecies: SpeciesId[];
  recentBanner: string | null;
  hitMarker: { organ: VitalOrgan; lethality: WoundLethality; time: number } | null;
  fps?: number;
  perfInfo?: {
    gpu: string;
    drawCalls: number;
    triangles: number;
    res: string;
    topOffender?: string;
  };
  digitizer?: DigitizerHUDState;
  hunterStats?: HunterStats;
  radialWheel?: {
    open: boolean;
    selectedSlot: number | null;
  };
}

export interface SpeciesTrophyCounts {
  bronze: number;
  silver: number;
  gold: number;
}

export interface HunterStats {
  distanceTraveled: number; // meters
  harvestsBySpecies: Partial<Record<SpeciesId, SpeciesTrophyCounts>>;
  furthestHitByWeapon: Partial<Record<WeaponId, number>>; // meters
}

export interface DigitizerHUDState {
  equipped: boolean;
  targetLabel: string | null;
  holdingLabel: string | null;
  menuOpen: boolean;
  storedItems: { id: string; label: string }[];
}

export interface SaveSummary {
  savedAt: number;
  dayCount: number;
  timeOfDayHours: number;
  credits: number;
  harvestCount: number;
  perkPoints: number;
  deployedStands: number;
  discoveredZones: number;
}

export interface SaveGameData extends SaveSummary {
  version: 1;
  playerX: number;
  playerY: number;
  playerZ: number;
  yaw: number;
  pitch: number;
  stance: Stance;
  health: number;
  stamina: number;
  isSeatedInChair: boolean;
  tentFlapsOpen: boolean;
  extraTentFlapsOpen?: Record<string, boolean>;
  seatedCampId?: string | null;
  weather: WeatherType;
  windAngle: number;
  windSpeed: number;
  xp: number;
  level?: number;
  ownedWeapons: WeaponId[];
  activeWeaponId: WeaponId | null;
  toolbarSlots?: (ToolbarItemId | null)[];
  ownedAttachments?: AttachmentId[];
  weaponAttachments?: WeaponAttachmentsState;
  ownedEquipment: Record<EquipmentId, number>;
  equippedEquipment: Record<EquipmentId, boolean>;
  deployedStandTreeIds: string[];
  deployedStandsData?: { treeId: string; standHeight: number; trunkRadius: number }[];
  activeTreeStandId: string | null;
  activeAmmoByWeapon: Record<WeaponId, AmmoTypeId>;
  magAmmo: Record<WeaponId, number>;
  ammoReserve: Record<AmmoTypeId, number>;
  perks: Record<PerkId, number>;
  discoveredZoneIds: string[];
  discoveredCampIds?: string[];
  discoveredSpecies?: SpeciesId[];
  hunterStats?: HunterStats;
  digitizerState?: {
    storedIds: string[];
    placements: Record<string, { x: number; y: number; z: number; yaw: number }>;
  };
}
