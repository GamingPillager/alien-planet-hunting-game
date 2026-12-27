export type Stance = 'standing' | 'crouching' | 'prone';

export type ResolutionPreset = 'retro' | 'balanced' | 'native' | 'high';

export interface GameSettings {
  resolutionPreset: ResolutionPreset;
  cameraSensitivity: number;
}

export type WeatherType = 'clear' | 'mist' | 'rain';

export type AnimalActivity =
  | 'sleep'
  | 'drink'
  | 'eat'
  | 'rest'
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
  | 'miredrake';

export type VitalOrgan = 'heart' | 'lungs' | 'brain' | 'spine' | 'flesh';

export type TrackType = 'footprint' | 'scat' | 'feed' | 'bed' | 'blood';

export type ZoneType = 'feed' | 'drink' | 'sleep';

export type WeaponId =
  | 'viper7'
  | 'solstice_bow'
  | 'thumper_carbine'
  | 'obsidian_magnum'
  | 'binoculars';

export type EquipmentId = 'tree_stand' | 'ghillie_cloak';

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
  | 'heavy_broadhead'
  | 'heavy_slug';

export interface AmmoDef {
  id: AmmoTypeId;
  name: string;
  weaponIds: WeaponId[];
  cost: number;
  packSize: number;
  penetration: number; // multiplier for reaching deep vitals
  bleedBonus: number;
  velocityMul: number;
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
  | 'steady_breath';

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
  activity: 'sleep' | 'drink' | 'eat' | 'rest';
}

export interface SpeciesConfig {
  id: SpeciesId;
  name: string;
  scientificName: string;
  role: 'prey' | 'predator';
  trophyBaseWeight: number;
  baseHealth: number;
  walkSpeed: number;
  runSpeed: number;
  sightRange: number;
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
  inspected: boolean;
  focused: boolean;
}

export type TrophyMedal = 'Bronze' | 'Silver' | 'Gold' | 'Diamond';

export interface HarvestReport {
  animalId: string;
  speciesId: SpeciesId;
  speciesName: string;
  isMale: boolean;
  trophyScore: number;
  medal: TrophyMedal;
  weightKg: number;
  hitOrgan: VitalOrgan;
  weaponName: string;
  ammoName: string;
  shotDistance: number;
  quickKillBonus: number;
  creditsEarned: number;
  xpEarned: number;
  killedByPredator: boolean;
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
  action: 'mount' | 'climb' | 'dismount';
  treeId: string;
  canPack: boolean;
  standHeight: number;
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
  stamina: number; // 0..1
  health: number; // 0..100
  timeOfDayHours: number; // 0..24
  dayCount: number;
  weather: WeatherType;
  windAngle: number; // radians
  windSpeed: number; // m/s
  activeWeaponId: WeaponId | null;
  activeAmmoId: AmmoTypeId;
  ammoInMag: number;
  magSize: number;
  ammoReserve: Record<AmmoTypeId, number>;
  ownedWeapons: WeaponId[];
  activeAmmoByWeapon: Record<WeaponId, AmmoTypeId>;
  ownedEquipment: Record<EquipmentId, number>;
  equippedEquipment: Record<EquipmentId, boolean>;
  deployedStandCount: number;
  isAiming: boolean;
  isReloading: boolean;
  spotTarget: {
    speciesName: string;
    activity: AnimalActivity;
    distance: number;
    healthPct: number;
    vitalHint: boolean;
  } | null;
  trackPrompt: FocusedTrackPrompt | null;
  treePrompt: TreeStandPrompt | null;
  harvestPrompt: {
    animalId: string;
    speciesName: string;
  } | null;
  nearOutpost: boolean;
  outpostPos: { x: number; z: number };
  focusedAnimalId: string | null;
  focusedSpeciesName: string | null;
  minimapTracks: MinimapTrackPoint[];
  minimapZones: MinimapZonePoint[];
  minimapStands: MinimapStandPoint[];
  credits: number;
  xp: number;
  perkPoints: number;
  perks: Record<PerkId, number>;
  harvestCount: number;
  recentBanner: string | null;
  hitMarker: { organ: VitalOrgan; time: number } | null;
}
