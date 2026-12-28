import {
  AmmoDef,
  AmmoTypeId,
  AttachmentDef,
  AttachmentId,
  AttachmentSlot,
  EquipmentDef,
  EquipmentId,
  PerkDef,
  PerkId,
  SpeciesConfig,
  SpeciesId,
  ToolbarItemId,
  WeaponAttachmentLoadout,
  WeaponAttachmentsState,
  WeaponDef,
  WeaponId,
} from './types';

export const WORLD_SIZE = 1840;
export const PLAYABLE_LIMIT = 860;
export const RENDER_FAR_DISTANCE = 1900;
export const ANIMAL_VISIBLE_DISTANCE = 1012;
export const FLORA_VISIBLE_DISTANCE = 380;

export const OUTPOST_POS = { x: -35, z: 45 };

export const SPECIES_CONFIGS: Record<SpeciesId, SpeciesConfig> = {
  voidhare: {
    id: 'voidhare',
    name: 'Bioluminescent Void-Hare',
    scientificName: 'Lepus Lumina',
    role: 'prey',
    trophyBaseWeight: 32,
    baseHealth: 75,
    bodyClass: 1,
    hideResistance: 0.25,
    boneResistance: 0.35,
    tissueResistance: 0.42,
    walkSpeed: 3.6,
    runSpeed: 14.8,
    sightRange: 135,
    visionConeDeg: 110,
    hearingRange: 165,
    smellRange: 125,
    fleeDistance: 170,
    primaryColor: 0x121916,
    secondaryColor: 0x070b09,
    glowColor: 0x5eff7a,
    scale: 0.88,
    baseCredits: 310,
    schedule: [
      { startHour: 0, endHour: 4.5, activity: 'sleep' },
      { startHour: 4.5, endHour: 8.5, activity: 'drink' },
      { startHour: 8.5, endHour: 13, activity: 'eat' },
      { startHour: 13, endHour: 16.5, activity: 'rest' },
      { startHour: 16.5, endHour: 20.5, activity: 'eat' },
      { startHour: 20.5, endHour: 24, activity: 'drink' },
    ],
    description:
      'Obsidian-furred alien hare with emerald-veined radar ears and luminous flank markings. Extremely sensitive hearing.',
  },
  gloomboar: {
    id: 'gloomboar',
    name: 'Tusked Gloom-Boar',
    scientificName: 'Sus Tenebris',
    role: 'prey',
    trophyBaseWeight: 135,
    baseHealth: 130,
    bodyClass: 4,
    hideResistance: 0.92,
    boneResistance: 1.15,
    tissueResistance: 0.88,
    walkSpeed: 2.9,
    runSpeed: 11.4,
    sightRange: 95,
    visionConeDeg: 88,
    hearingRange: 110,
    smellRange: 160,
    fleeDistance: 140,
    primaryColor: 0x46484d,
    secondaryColor: 0x201d26,
    glowColor: 0xb07cff,
    scale: 1.0,
    baseCredits: 380,
    schedule: [
      { startHour: 0, endHour: 5.5, activity: 'eat' },
      { startHour: 5.5, endHour: 9, activity: 'drink' },
      { startHour: 9, endHour: 14.5, activity: 'sleep' },
      { startHour: 14.5, endHour: 18, activity: 'rest' },
      { startHour: 18, endHour: 21.5, activity: 'drink' },
      { startHour: 21.5, endHour: 24, activity: 'eat' },
    ],
    description:
      'Armored fungal-foraging boar with magenta dorsal plates. Weak eyesight, acute nose.',
  },
  sporewalker: {
    id: 'sporewalker',
    name: 'Canopy Spore-Walker',
    scientificName: 'Alces Astra',
    role: 'prey',
    trophyBaseWeight: 340,
    baseHealth: 195,
    bodyClass: 5,
    hideResistance: 1.15,
    boneResistance: 1.45,
    tissueResistance: 1.05,
    walkSpeed: 3.1,
    runSpeed: 12.2,
    sightRange: 165,
    visionConeDeg: 142,
    hearingRange: 115,
    smellRange: 115,
    fleeDistance: 190,
    primaryColor: 0x16241f,
    secondaryColor: 0x0c1411,
    glowColor: 0x5eff8c,
    scale: 1.48,
    baseCredits: 580,
    schedule: [
      { startHour: 0, endHour: 5, activity: 'rest' },
      { startHour: 5, endHour: 9.5, activity: 'eat' },
      { startHour: 9.5, endHour: 13.5, activity: 'drink' },
      { startHour: 13.5, endHour: 17.5, activity: 'sleep' },
      { startHour: 17.5, endHour: 21, activity: 'drink' },
      { startHour: 21, endHour: 24, activity: 'eat' },
    ],
    description:
      'Towering alien elk crowned with luminous frond-antlers. Spots careless hunters from afar.',
  },
  rimeprowler: {
    id: 'rimeprowler',
    name: 'Rime-Prowler',
    scientificName: 'Panthera Nebulae',
    role: 'predator',
    trophyBaseWeight: 115,
    baseHealth: 125,
    bodyClass: 3,
    hideResistance: 0.68,
    boneResistance: 0.88,
    tissueResistance: 0.72,
    walkSpeed: 3.9,
    runSpeed: 15.2,
    sightRange: 160,
    visionConeDeg: 142,
    hearingRange: 145,
    smellRange: 125,
    fleeDistance: 185,
    primaryColor: 0x161a2e,
    secondaryColor: 0x0b0e1a,
    glowColor: 0xa66eff,
    scale: 1.08,
    baseCredits: 690,
    preyTargets: ['voidhare', 'sporewalker'],
    schedule: [
      { startHour: 0, endHour: 4, activity: 'eat' },
      { startHour: 4, endHour: 7.5, activity: 'drink' },
      { startHour: 7.5, endHour: 15, activity: 'sleep' },
      { startHour: 15, endHour: 18, activity: 'rest' },
      { startHour: 18, endHour: 21.5, activity: 'drink' },
      { startHour: 21.5, endHour: 24, activity: 'eat' },
    ],
    description:
      'Apex stealth feline that stalks Void-Hares and Spore-Walkers near feeding clearings.',
  },
  miredrake: {
    id: 'miredrake',
    name: 'Crested Mire-Drake',
    scientificName: 'Varanus Ignis',
    role: 'predator',
    trophyBaseWeight: 150,
    baseHealth: 145,
    bodyClass: 4,
    hideResistance: 1.12,
    boneResistance: 1.25,
    tissueResistance: 0.92,
    walkSpeed: 3.6,
    runSpeed: 14.0,
    sightRange: 135,
    visionConeDeg: 110,
    hearingRange: 135,
    smellRange: 155,
    fleeDistance: 165,
    primaryColor: 0x2c303e,
    secondaryColor: 0x5c3a8e,
    glowColor: 0x52f2ff,
    scale: 1.18,
    baseCredits: 620,
    preyTargets: ['gloomboar', 'voidhare'],
    schedule: [
      { startHour: 0, endHour: 5.5, activity: 'sleep' },
      { startHour: 5.5, endHour: 9, activity: 'eat' },
      { startHour: 9, endHour: 12.5, activity: 'drink' },
      { startHour: 12.5, endHour: 16.5, activity: 'eat' },
      { startHour: 16.5, endHour: 20, activity: 'rest' },
      { startHour: 20, endHour: 24, activity: 'drink' },
    ],
    description:
      'Pack-prowling reptilian predator with amber throat vents. Hunts Gloom-Boars and stragglers.',
  },
};

export const WEAPON_DEFS: Record<WeaponId, WeaponDef> = {
  viper7: {
    id: 'viper7',
    name: 'Viper-7 Bolt Rifle',
    category: 'rifle',
    price: 0,
    ownedByDefault: true,
    magSize: 5,
    reloadTime: 2.1,
    fireRate: 0.95,
    muzzleVelocity: 864,
    gravityScale: 0.35,
    windDriftScale: 0.08,
    baseDamage: 58,
    baseBleed: 6.5,
    penetration: 1.35,
    caliberClass: 4,
    caliberLabel: '.308 Kinetic',
    soundRadius: 185,
    adsFov: 24,
    hasScopeOverlay: true,
    defaultAmmo: 'soft_point',
    allowedAmmo: ['soft_point', 'polymer_ap'],
    description:
      'Precision 6x scoped kinetic rifle. High muzzle velocity for long-range vital shots.',
  },
  solstice_bow: {
    id: 'solstice_bow',
    name: 'Solstice Compound Bow',
    category: 'bow',
    price: 650,
    ownedByDefault: false,
    magSize: 1,
    reloadTime: 0.85,
    fireRate: 0.85,
    muzzleVelocity: 120,
    gravityScale: 1.0,
    windDriftScale: 0.45,
    baseDamage: 66,
    baseBleed: 12.5,
    penetration: 1.45,
    caliberClass: 4,
    caliberLabel: 'Heavy Carbon Arrow',
    soundRadius: 20,
    adsFov: 44,
    hasScopeOverlay: false,
    defaultAmmo: 'standard_arrow',
    allowedAmmo: ['standard_arrow', 'heavy_broadhead'],
    description:
      'Whisper-quiet alien composite bow. Massive hemorrhage on vitals without spooking nearby herds.',
  },
  thumper_carbine: {
    id: 'thumper_carbine',
    name: 'Krell-45 Lever Carbine',
    category: 'carbine',
    price: 900,
    ownedByDefault: false,
    magSize: 6,
    reloadTime: 1.85,
    fireRate: 0.55,
    muzzleVelocity: 562,
    gravityScale: 0.55,
    windDriftScale: 0.14,
    baseDamage: 68,
    baseBleed: 8.5,
    penetration: 1.5,
    caliberClass: 5,
    caliberLabel: '.45-70 Brush',
    soundRadius: 155,
    adsFov: 40,
    hasScopeOverlay: false,
    defaultAmmo: 'soft_point',
    allowedAmmo: ['soft_point', 'polymer_ap'],
    description:
      'Fast-handling brush carbine ideal for dense glowing ferns and aggressive predators.',
  },
  obsidian_magnum: {
    id: 'obsidian_magnum',
    name: 'Obsidian .440 Sidearm',
    category: 'sidearm',
    price: 520,
    ownedByDefault: false,
    magSize: 6,
    reloadTime: 1.75,
    fireRate: 0.38,
    muzzleVelocity: 389,
    gravityScale: 0.65,
    windDriftScale: 0.16,
    baseDamage: 60,
    baseBleed: 7.5,
    penetration: 1.2,
    caliberClass: 3,
    caliberLabel: '.440 Magnum',
    soundRadius: 130,
    adsFov: 48,
    hasScopeOverlay: false,
    defaultAmmo: 'heavy_slug',
    allowedAmmo: ['heavy_slug'],
    description:
      'Heavy-frame revolver engineered to stop charging Gloom-Boars and Mire-Drakes.',
  },
  binoculars: {
    id: 'binoculars',
    name: 'Optic Recon Binoculars',
    category: 'optic',
    price: 0,
    ownedByDefault: true,
    magSize: 0,
    reloadTime: 0,
    fireRate: 0.5,
    muzzleVelocity: 0,
    gravityScale: 0,
    windDriftScale: 0,
    baseDamage: 0,
    baseBleed: 0,
    penetration: 0,
    caliberClass: 0,
    caliberLabel: 'Optic',
    soundRadius: 0,
    adsFov: 15,
    hasScopeOverlay: true,
    defaultAmmo: 'soft_point',
    allowedAmmo: [],
    description:
      '8x long-range reconnaissance optics. Spot herds, read species behavior, and plan stalks.',
  },
};

export const AMMO_DEFS: Record<AmmoTypeId, AmmoDef> = {
  soft_point: {
    id: 'soft_point',
    name: 'Soft-Point Kinetic',
    weaponIds: ['viper7', 'thumper_carbine'],
    cost: 60,
    packSize: 10,
    penetration: 0.9,
    bleedBonus: 1.2,
    velocityMul: 1.0,
    description: 'High expansion & bleeding on soft-tissue and lung hits.',
  },
  polymer_ap: {
    id: 'polymer_ap',
    name: 'Polymer-Tip Penetrator',
    weaponIds: ['viper7', 'thumper_carbine'],
    cost: 120,
    packSize: 10,
    penetration: 1.55,
    bleedBonus: 1.05,
    velocityMul: 1.1,
    description: 'Punches through dense carapace to reach heart & spine vitals.',
  },
  standard_arrow: {
    id: 'standard_arrow',
    name: 'Carbon Carbon-Shaft Arrow',
    weaponIds: ['solstice_bow'],
    cost: 45,
    packSize: 8,
    penetration: 1.1,
    bleedBonus: 1.25,
    velocityMul: 1.0,
    description: 'Balanced silent arrow with reliable trajectory.',
  },
  heavy_broadhead: {
    id: 'heavy_broadhead',
    name: 'Helix Broadhead Arrow',
    weaponIds: ['solstice_bow'],
    cost: 95,
    packSize: 6,
    penetration: 1.65,
    bleedBonus: 1.6,
    velocityMul: 0.92,
    description: 'Massive hemorrhage multiplier for rapid ethical takedowns.',
  },
  heavy_slug: {
    id: 'heavy_slug',
    name: '.440 Hardcast Slug',
    weaponIds: ['obsidian_magnum'],
    cost: 80,
    packSize: 12,
    penetration: 1.35,
    bleedBonus: 1.15,
    velocityMul: 1.0,
    description: 'Deep-penetrating revolver cartridge for close encounters.',
  },
};

export const PERK_DEFS: Record<PerkId, PerkDef> = {
  scent_suppressor: {
    id: 'scent_suppressor',
    name: 'Scent Suppressor',
    maxRank: 3,
    effectPerRank: '-25% smell detection range',
    description:
      'Masks biological pheromones so downwind alien fauna struggle to catch your scent.',
  },
  brush_ghost: {
    id: 'brush_ghost',
    name: 'Brush Ghost',
    maxRank: 3,
    effectPerRank: '-25% visibility inside brush',
    description:
      'Blend naturally into Pandora fern clusters and luminescent undergrowth.',
  },
  soft_step: {
    id: 'soft_step',
    name: 'Soft Step',
    maxRank: 3,
    effectPerRank: '-22% movement noise radius',
    description:
      'Reduces footfall acoustics when stalking across moss, gravel, and shallow streams.',
  },
  vital_eye: {
    id: 'vital_eye',
    name: 'Vital Eye',
    maxRank: 2,
    effectPerRank: '+45% track inspect range & vital organ highlight',
    description:
      'Reveals heart/lung silhouettes while aiming and widens track scanning reach.',
  },
  steady_breath: {
    id: 'steady_breath',
    name: 'Steady Breath',
    maxRank: 2,
    effectPerRank: '-45% optic & bow sway',
    description:
      'Stabilizes your rifle scope and bow draw during long-distance precision shots.',
  },
  optic_telemetry: {
    id: 'optic_telemetry',
    name: 'Optic Telemetry',
    maxRank: 2,
    effectPerRank: 'Lv.1: Species, Distance & State • Lv.2: Target Health %',
    description:
      'Unlocks live animal stats when spotting fauna through Binoculars or a Scope.',
  },
  endurance_reserve: {
    id: 'endurance_reserve',
    name: 'Endurance Reserve',
    maxRank: 5,
    effectPerRank: '+10 Max Stamina per tier (up to 150)',
    description:
      'Expands lung capacity for longer sprints across mountain ridges and steadier bow holds.',
  },
  bow_mastery: {
    id: 'bow_mastery',
    name: 'Bow Mastery',
    maxRank: 2,
    effectPerRank: '+15% bow & arrow efficiency per tier',
    description:
      'Increases draw speed, arrow velocity, penetration power, and reduces full-draw stamina drain.',
  },
};

export const EQUIPMENT_DEFS: Record<EquipmentId, EquipmentDef> = {
  tree_stand: {
    id: 'tree_stand',
    name: 'Canopy Tree Hunting Stand',
    price: 350,
    maxOwned: 3,
    category: 'stand',
    description:
      'Deployable elevated platform for tall alien canopy trees. Gives a clear 360° vantage point and -45% animal detection while perched.',
  },
  ghillie_cloak: {
    id: 'ghillie_cloak',
    name: 'Bio-Weave Ghillie Cloak',
    price: 280,
    maxOwned: 1,
    category: 'stealth',
    description:
      'Adaptive bioluminescent camouflage weave that cuts visual signature by 28% (and even more inside bushes).',
  },
};

export const TOOLBAR_ITEM_META: Record<
  ToolbarItemId,
  { kind: 'weapon' | 'equipment' | 'ammo'; shortLabel: string; name: string }
> = {
  viper7: { kind: 'weapon', shortLabel: 'Vpr7', name: WEAPON_DEFS.viper7.name },
  solstice_bow: { kind: 'weapon', shortLabel: 'Bow', name: WEAPON_DEFS.solstice_bow.name },
  thumper_carbine: { kind: 'weapon', shortLabel: 'Krell', name: WEAPON_DEFS.thumper_carbine.name },
  obsidian_magnum: { kind: 'weapon', shortLabel: 'Mag', name: WEAPON_DEFS.obsidian_magnum.name },
  binoculars: { kind: 'weapon', shortLabel: 'Bin', name: WEAPON_DEFS.binoculars.name },
  tree_stand: { kind: 'equipment', shortLabel: 'Stnd', name: EQUIPMENT_DEFS.tree_stand.name },
  ghillie_cloak: { kind: 'equipment', shortLabel: 'Cloak', name: EQUIPMENT_DEFS.ghillie_cloak.name },
  soft_point: { kind: 'ammo', shortLabel: 'SP', name: AMMO_DEFS.soft_point.name },
  polymer_ap: { kind: 'ammo', shortLabel: 'AP', name: AMMO_DEFS.polymer_ap.name },
  standard_arrow: { kind: 'ammo', shortLabel: 'Arr', name: AMMO_DEFS.standard_arrow.name },
  heavy_broadhead: { kind: 'ammo', shortLabel: 'Brd', name: AMMO_DEFS.heavy_broadhead.name },
  heavy_slug: { kind: 'ammo', shortLabel: 'Slug', name: AMMO_DEFS.heavy_slug.name },
};

export function isValidToolbarItemId(id: unknown): id is ToolbarItemId {
  return typeof id === 'string' && id in TOOLBAR_ITEM_META;
}

export const ATTACHMENT_DEFS: Record<AttachmentId, AttachmentDef> = {
  scope_6x: {
    id: 'scope_6x',
    name: 'Nex-6x Variable Hunting Scope',
    slot: 'optic',
    price: 260,
    compatibleWeapons: ['viper7', 'thumper_carbine'],
    adsFovOverride: 22,
    adsFovHighOverride: 14,
    zoomLabelLow: '6X',
    zoomLabelHigh: '10X',
    grantsScopeOverlay: true,
    swayMul: 0.78,
    statSummary: '6x–10x Variable Zoom • -22% Sway',
    description:
      'Long-range variable optic with illuminated ballistic reticle for vital precision shots.',
  },
  scope_12x16x: {
    id: 'scope_12x16x',
    name: 'Apex-12x–16x Long-Range Scope',
    slot: 'optic',
    price: 540,
    compatibleWeapons: ['viper7', 'thumper_carbine'],
    adsFovOverride: 12,
    adsFovHighOverride: 9,
    zoomLabelLow: '12X',
    zoomLabelHigh: '16X',
    grantsScopeOverlay: true,
    swayMul: 0.72,
    statSummary: '12x–16x Variable Zoom • -28% Sway',
    description:
      'Ultra-high magnification sniper optic designed for extreme-distance trophy shots across open basins.',
  },
  pistol_scope_4x: {
    id: 'pistol_scope_4x',
    name: 'Valkyrie-4x Sidearm Scope',
    slot: 'optic',
    price: 220,
    compatibleWeapons: ['obsidian_magnum'],
    adsFovOverride: 28,
    zoomLabelLow: '4X',
    grantsScopeOverlay: true,
    swayMul: 0.8,
    statSummary: '4x Sidearm Scope • -20% Sway',
    description:
      'Compact eye-relief 4x optic calibrated for the Obsidian Magnum revolver.',
  },
  bow_sight_pro: {
    id: 'bow_sight_pro',
    name: 'Apex Pro Clean Pin Sight',
    slot: 'optic',
    price: 110,
    compatibleWeapons: ['solstice_bow'],
    adsFovOverride: 42,
    grantsScopeOverlay: false,
    swayMul: 0.74,
    statSummary: 'Sharp 1x Fiber Pins • -26% Sway',
    description:
      'Refined ultra-crisp micro-fiber bow sight with minimal housing for a clean, sharp unobstructed view.',
  },
  bow_sight_3x: {
    id: 'bow_sight_3x',
    name: 'Canopy-3x Bow Optic',
    slot: 'optic',
    price: 190,
    compatibleWeapons: ['solstice_bow'],
    adsFovOverride: 33,
    zoomLabelLow: '3X',
    grantsScopeOverlay: true,
    swayMul: 0.78,
    statSummary: '3x Bow Scope • -22% Sway',
    description:
      'Lightweight magnified compound bow optic for mid-range silent hunting.',
  },
  bow_sight_4x: {
    id: 'bow_sight_4x',
    name: 'Canopy-4x Bow Optic',
    slot: 'optic',
    price: 260,
    compatibleWeapons: ['solstice_bow'],
    adsFovOverride: 28,
    zoomLabelLow: '4X',
    grantsScopeOverlay: true,
    swayMul: 0.75,
    statSummary: '4x Bow Scope • -25% Sway',
    description:
      'Balanced 4x magnified bow scope delivering crisp drop estimation on distant targets.',
  },
  bow_sight_5x: {
    id: 'bow_sight_5x',
    name: 'Canopy-5x Bow Optic',
    slot: 'optic',
    price: 340,
    compatibleWeapons: ['solstice_bow'],
    adsFovOverride: 24,
    zoomLabelLow: '5X',
    grantsScopeOverlay: true,
    swayMul: 0.72,
    statSummary: '5x Bow Scope • -28% Sway',
    description:
      'Maximum-magnification compound bow sight built for precision archery across open clearings.',
  },
  reflex_holo: {
    id: 'reflex_holo',
    name: 'Holo-Cyan Reflex Sight',
    slot: 'optic',
    price: 180,
    compatibleWeapons: ['viper7', 'thumper_carbine', 'obsidian_magnum', 'solstice_bow'],
    adsFovOverride: 38,
    grantsScopeOverlay: false,
    swayMul: 0.86,
    statSummary: 'Open Holo Sight • -14% Sway',
    description:
      'Crisp wide-field cyan holographic sight for rapid target acquisition without scope tunnel.',
  },
  bow_pin_sight: {
    id: 'bow_pin_sight',
    name: 'Tri-Fiber Bow Range Sight',
    slot: 'optic',
    price: 140,
    compatibleWeapons: ['solstice_bow'],
    adsFovOverride: 42,
    grantsScopeOverlay: false,
    swayMul: 0.82,
    statSummary: 'Range Pins • -18% Sway',
    description:
      'Luminous multi-pin fiber sight mounted to the bow riser for tight arrow placement.',
  },
  suppressor_ti: {
    id: 'suppressor_ti',
    name: 'Titanium Pulse Suppressor',
    slot: 'barrel',
    price: 290,
    compatibleWeapons: ['viper7', 'thumper_carbine', 'obsidian_magnum'],
    soundMul: 0.58,
    velocityMul: 1.04,
    penetrationMul: 1.03,
    statSummary: '-42% Noise • +4% Velocity • +3% Pen',
    description:
      'Baffled alien-alloy muzzle suppressor that dramatically shrinks acoustic spook radius.',
  },
  fluted_barrel: {
    id: 'fluted_barrel',
    name: 'Cryo-Fluted Match Barrel',
    slot: 'barrel',
    price: 340,
    compatibleWeapons: ['viper7', 'thumper_carbine', 'obsidian_magnum'],
    velocityMul: 1.18,
    damageMul: 1.12,
    penetrationMul: 1.18,
    windDriftMul: 0.85,
    soundMul: 1.05,
    statSummary: '+18% Vel • +12% DMG • +18% Pen • -15% Drift',
    description:
      'Heavy precision-rifled barrel shroud that flattens trajectory and boosts kinetic penetration.',
  },
  gyro_stabilizer: {
    id: 'gyro_stabilizer',
    name: 'Carbon Gyro Stabilizer',
    slot: 'barrel',
    price: 160,
    compatibleWeapons: ['solstice_bow'],
    swayMul: 0.64,
    velocityMul: 1.12,
    statSummary: '-36% Draw Sway • +12% Speed',
    description:
      'Weighted forward carbon rod that anchors full-draw bow aim and boosts arrow release speed.',
  },
  ext_mag: {
    id: 'ext_mag',
    name: 'Extended Capacity Magazine',
    slot: 'magazine',
    price: 220,
    compatibleWeapons: ['viper7', 'thumper_carbine', 'obsidian_magnum'],
    magBonus: 3,
    reloadMul: 1.08,
    statSummary: '+3 Capacity',
    description:
      'High-capacity box, under-barrel tube, or reinforced cylinder giving 3 extra rounds before reloading.',
  },
  fast_mag: {
    id: 'fast_mag',
    name: 'Quick-Eject Carbon Mag / Loader',
    slot: 'magazine',
    price: 240,
    compatibleWeapons: ['viper7', 'thumper_carbine', 'obsidian_magnum'],
    reloadMul: 0.68,
    statSummary: '-32% Reload Time',
    description:
      'Skeletonized speed-feed assembly engineered for rapid follow-up reloads.',
  },
  carbon_quiver: {
    id: 'carbon_quiver',
    name: 'Side-Mount Rapid Quiver',
    slot: 'magazine',
    price: 175,
    compatibleWeapons: ['solstice_bow'],
    reloadMul: 0.7,
    bleedMul: 1.12,
    statSummary: '-30% Nock Time • +12% Bleed',
    description:
      'Riser-mounted tactical arrow quiver for rapid follow-up nocking with broadhead alignment clips.',
  },
};

export const WEAPON_ATTACHMENT_SLOTS: Record<WeaponId, AttachmentSlot[]> = {
  viper7: ['optic', 'barrel', 'magazine'],
  solstice_bow: ['optic', 'barrel', 'magazine'],
  thumper_carbine: ['optic', 'barrel', 'magazine'],
  obsidian_magnum: ['optic', 'barrel', 'magazine'],
  binoculars: [],
};

export const DEFAULT_OWNED_ATTACHMENTS: AttachmentId[] = [
  'scope_6x',
  'suppressor_ti',
];

export function createDefaultWeaponAttachments(): WeaponAttachmentsState {
  return {
    viper7: { optic: 'scope_6x', barrel: 'suppressor_ti', magazine: null },
    solstice_bow: { optic: null, barrel: null, magazine: null },
    thumper_carbine: { optic: null, barrel: null, magazine: null },
    obsidian_magnum: { optic: null, barrel: null, magazine: null },
    binoculars: {},
  };
}

export const STOCK_WEAPON_ATTACHMENTS: Partial<Record<WeaponId, WeaponAttachmentLoadout>> = {
  viper7: { optic: 'scope_6x', barrel: 'suppressor_ti', magazine: null },
  solstice_bow: { optic: 'bow_pin_sight', barrel: 'gyro_stabilizer', magazine: null },
  thumper_carbine: { optic: null, barrel: null, magazine: null },
  obsidian_magnum: { optic: null, barrel: null, magazine: null },
};

export interface EffectiveWeaponStats {
  magSize: number;
  reloadTime: number;
  muzzleVelocity: number;
  baseDamage: number;
  baseBleed: number;
  penetration: number;
  soundRadius: number;
  windDriftScale: number;
  swayScale: number;
  adsFov: number;
  adsFovHigh: number | null;
  zoomLabelLow: string;
  zoomLabelHigh: string | null;
  hasScopeOverlay: boolean;
}

export function getEffectiveWeaponStats(
  weaponId: WeaponId,
  loadout?: WeaponAttachmentLoadout
): EffectiveWeaponStats {
  const def = WEAPON_DEFS[weaponId];
  let magSize = def.magSize;
  let reloadTime = def.reloadTime;
  let muzzleVelocity = def.muzzleVelocity;
  let baseDamage = def.baseDamage;
  let baseBleed = def.baseBleed;
  let penetration = def.penetration;
  let soundRadius = def.soundRadius;
  let windDriftScale = def.windDriftScale;
  let swayScale = 1.0;
  // Iron-sight fallback when optic is removed (e.g., Viper-7 without scope zooms less than 6x)
  let adsFov = weaponId === 'viper7' ? 44 : def.adsFov;
  let adsFovHigh: number | null = null;
  let zoomLabelLow = weaponId === 'binoculars' ? '8X' : '6X';
  let zoomLabelHigh: string | null = null;
  let hasScopeOverlay = weaponId === 'binoculars';

  if (loadout) {
    for (const slot of ['optic', 'barrel', 'magazine'] as AttachmentSlot[]) {
      const attId = loadout[slot];
      if (!attId) continue;
      const att = ATTACHMENT_DEFS[attId];
      if (!att || !att.compatibleWeapons.includes(weaponId)) continue;
      if (att.magBonus && def.magSize > 0) magSize += att.magBonus;
      if (att.reloadMul) reloadTime *= att.reloadMul;
      if (att.velocityMul) muzzleVelocity *= att.velocityMul;
      if (att.damageMul) baseDamage *= att.damageMul;
      if (att.bleedMul) baseBleed *= att.bleedMul;
      if (att.penetrationMul) penetration *= att.penetrationMul;
      if (att.soundMul) soundRadius *= att.soundMul;
      if (att.windDriftMul) windDriftScale *= att.windDriftMul;
      if (att.swayMul) swayScale *= att.swayMul;
      if (slot === 'optic') {
        if (att.adsFovOverride) adsFov = att.adsFovOverride;
        adsFovHigh = att.adsFovHighOverride ?? null;
        if (att.zoomLabelLow) zoomLabelLow = att.zoomLabelLow;
        zoomLabelHigh = att.zoomLabelHigh ?? null;
        hasScopeOverlay = Boolean(att.grantsScopeOverlay);
      }
    }
  }

  return {
    magSize: Math.max(def.magSize > 0 ? 1 : 0, Math.round(magSize)),
    reloadTime: Math.max(0.25, reloadTime),
    muzzleVelocity,
    baseDamage,
    baseBleed,
    penetration,
    soundRadius,
    windDriftScale,
    swayScale,
    adsFov,
    adsFovHigh,
    zoomLabelLow,
    zoomLabelHigh,
    hasScopeOverlay,
  };
}
