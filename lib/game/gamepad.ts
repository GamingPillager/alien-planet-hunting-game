/**
 * Standard Xbox One / Xbox Series / Xbox 360 Controller mapping via browser Gamepad API.
 * Supports both USB and Bluetooth connections automatically.
 */

export type GamepadAction =
  | 'fire'
  | 'aim'
  | 'jump'
  | 'sprint'
  | 'crouch'
  | 'prone'
  | 'interact'
  | 'reload'
  | 'swapAmmo'
  | 'holster'
  | 'binoculars'
  | 'pinTrack'
  | 'packStand'
  | 'prevSlot'
  | 'nextSlot'
  | 'inventory'
  | 'map'
  | 'rest'
  | 'pause'
  | 'digitizer'
  | 'bikeMapZoomIn'
  | 'bikeMapZoomOut';

export type GamepadBindings = Record<GamepadAction, number>;

export const DEFAULT_GAMEPAD_BINDINGS: GamepadBindings = {
  fire: 7, // RT
  aim: 6, // LT
  jump: 0, // A
  crouch: 1, // B
  interact: 2, // X
  swapAmmo: 3, // Y
  binoculars: 4, // LB
  pinTrack: 5, // RB
  sprint: 10, // LS Click
  prone: 11, // RS Click
  packStand: 12, // D-Pad Up
  rest: 13, // D-Pad Down
  prevSlot: -1, // Freed so D-Pad Left toggles Digitizer by default
  nextSlot: 15, // D-Pad Right
  inventory: 8, // View / Back
  pause: 9, // Menu / Start
  map: 8, // Shares View (can be remapped separately)
  reload: 2, // X (press while not interacting, or remap)
  holster: 3, // Y (remap as desired)
  digitizer: 14, // D-Pad Left
  bikeMapZoomIn: 4, // LB while riding bike
  bikeMapZoomOut: 5, // RB while riding bike
};

// Clean non-conflicting default bindings for gameplay out of the box
export const CLEAN_DEFAULT_GAMEPAD_BINDINGS: GamepadBindings = {
  fire: 7, // RT
  aim: 6, // LT
  jump: 0, // A
  crouch: 1, // B
  interact: 2, // X
  reload: 3, // Y
  binoculars: 4, // LB
  pinTrack: 5, // RB
  sprint: 10, // LS Click
  prone: 11, // RS Click
  swapAmmo: 12, // D-Pad Up
  packStand: 13, // D-Pad Down
  prevSlot: -1, // Freed so D-Pad Left toggles Digitizer by default
  nextSlot: 15, // D-Pad Right
  inventory: 8, // View / Back
  pause: 9, // Menu / Start
  map: -1, // Unbound by default (accessible via [View] Inventory & Map tab, or remap)
  holster: -1, // Unbound by default (remap as desired)
  rest: -1, // Unbound by default (remap as desired)
  digitizer: 14, // D-Pad Left
  bikeMapZoomIn: 4, // LB while riding bike
  bikeMapZoomOut: 5, // RB while riding bike
};

export const XBOX_BUTTON_LABELS: Record<number, string> = {
  0: 'A',
  1: 'B',
  2: 'X',
  3: 'Y',
  4: 'LB',
  5: 'RB',
  6: 'LT',
  7: 'RT',
  8: 'View / Back',
  9: 'Menu / Start',
  10: 'LS Click',
  11: 'RS Click',
  12: 'D-Pad ↑',
  13: 'D-Pad ↓',
  14: 'D-Pad ←',
  15: 'D-Pad →',
  16: 'Xbox',
};

export function formatXboxButton(index: number): string {
  if (index < 0) return 'Unbound';
  return XBOX_BUTTON_LABELS[index] ?? `Btn ${index}`;
}

export const GAMEPAD_ACTION_CATEGORIES: {
  id: 'combat' | 'movement' | 'tools' | 'menus';
  title: string;
  accent: string;
  actions: { id: GamepadAction; label: string }[];
}[] = [
  {
    id: 'combat',
    title: 'Combat & Optics',
    accent: 'text-amber-300',
    actions: [
      { id: 'fire', label: 'Fire / Draw Bow' },
      { id: 'aim', label: 'Aim / Scope' },
      { id: 'reload', label: 'Reload Weapon' },
      { id: 'swapAmmo', label: 'Swap Ammo Type' },
      { id: 'binoculars', label: 'Quick Binoculars' },
      { id: 'holster', label: 'Holster Weapon' },
      { id: 'prevSlot', label: 'Previous Slot' },
      { id: 'nextSlot', label: 'Weapon Wheel (Hold D-Pad →)' },
    ],
  },
  {
    id: 'movement',
    title: 'Movement & Interaction',
    accent: 'text-cyan-300',
    actions: [
      { id: 'jump', label: 'Jump / Swim Up / Climb Down' },
      { id: 'sprint', label: 'Sprint' },
      { id: 'crouch', label: 'Toggle Crouch' },
      { id: 'prone', label: 'Toggle Prone' },
      { id: 'interact', label: 'Interact / Harvest / Stand / Bike' },
      { id: 'pinTrack', label: 'Pin Focused Trail' },
      { id: 'packStand', label: 'Pack Nearby Stand' },
    ],
  },
  {
    id: 'tools',
    title: 'Hover Bike & Digitizer',
    accent: 'text-sky-300',
    actions: [
      { id: 'bikeMapZoomIn', label: 'Hover Bike: Map Zoom In (LB)' },
      { id: 'bikeMapZoomOut', label: 'Hover Bike: Map Zoom Out (RB)' },
      { id: 'digitizer', label: 'Equip / Holster Digitizer (D-Pad ←)' },
    ],
  },
  {
    id: 'menus',
    title: 'Menus & Camp',
    accent: 'text-emerald-300',
    actions: [
      { id: 'inventory', label: 'Inventory & Map Panel' },
      { id: 'map', label: 'Reserve Map Direct' },
      { id: 'rest', label: 'Camp Rest' },
      { id: 'pause', label: 'Pause / Unpause' },
    ],
  },
];

export function applyDeadzone(value: number, deadzone = 0.16): number {
  const abs = Math.abs(value);
  if (abs < deadzone) return 0;
  const scaled = (abs - deadzone) / (1 - deadzone);
  return Math.sign(value) * Math.min(1, scaled);
}

export function getFirstConnectedGamepad(): Gamepad | null {
  if (typeof navigator === 'undefined' || !navigator.getGamepads) return null;
  const pads = navigator.getGamepads();
  for (let i = 0; i < pads.length; i++) {
    const p = pads[i];
    if (p && p.connected) return p;
  }
  return null;
}

export function isGamepadButtonDown(pad: Gamepad, buttonIndex: number): boolean {
  if (buttonIndex < 0 || buttonIndex >= pad.buttons.length) return false;
  const b = pad.buttons[buttonIndex];
  return Boolean(b && (b.pressed || b.value > 0.35));
}
