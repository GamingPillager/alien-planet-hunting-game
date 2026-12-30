'use client';

import React, { useEffect, useRef, useState } from 'react';
import { HuntingGameEngine } from '@/lib/game/engine';
import { CLEAN_DEFAULT_GAMEPAD_BINDINGS } from '@/lib/game/gamepad';
import {
  AmmoTypeId,
  AttachmentId,
  AttachmentSlot,
  DEFAULT_AUDIO_SETTINGS,
  DEFAULT_KEYBINDINGS,
  EquipmentId,
  formatKeyCode,
  GameSettings,
  HarvestReport,
  HUDState,
  PerkId,
  SaveSummary,
  ToolbarItemId,
  WeaponId,
} from '@/lib/game/types';
import { AnimalGlossary } from './AnimalGlossary';
import { MobileControls } from './MobileControls';
import { SaveCodeModal } from './SaveCodeModal';
import {
  HarvestModal,
  InventoryModal,
  PerksModal,
  RestModal,
  SettingsModal,
  ShopModal,
} from './GameModals';
import { HUD } from './HUD';
import { WorldMap } from './WorldMap';

type MenuTab = 'maps' | 'glossary' | 'shop' | 'perks' | 'inventory' | 'settings' | 'howto' | 'exit';

function MenuTabIcon({ id }: { id: MenuTab }) {
  if (id === 'glossary') {
    return (
      <svg viewBox="0 0 20 20" className="h-3.5 w-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.6">
        <path d="M4 3.5h9a2.5 2.5 0 0 1 2.5 2.5v10.5H6.5A2.5 2.5 0 0 0 4 19V3.5z" />
        <line x1="7.5" y1="7.5" x2="12.5" y2="7.5" />
        <line x1="7.5" y1="11" x2="12.5" y2="11" />
      </svg>
    );
  }
  if (id === 'maps') {
    return (
      <svg viewBox="0 0 20 20" className="h-3.5 w-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.6">
        <circle cx="10" cy="10" r="7.5" />
        <ellipse cx="10" cy="10" rx="3.2" ry="7.5" />
        <line x1="2.8" y1="10" x2="17.2" y2="10" />
      </svg>
    );
  }
  if (id === 'inventory') {
    return (
      <svg viewBox="0 0 20 20" className="h-3.5 w-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.6">
        <rect x="4" y="6" width="12" height="11" rx="2" />
        <path d="M7.5 6V4.5A2.5 2.5 0 0 1 12.5 4.5V6" />
        <line x1="7.5" y1="11" x2="12.5" y2="11" />
      </svg>
    );
  }
  if (id === 'shop') {
    return (
      <svg viewBox="0 0 20 20" className="h-3.5 w-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.6">
        <path d="M2.5 4h2.2l1.8 8.2h8.2l1.7-5.8H5.6" />
        <circle cx="7.8" cy="15.8" r="1.2" />
        <circle cx="13.8" cy="15.8" r="1.2" />
      </svg>
    );
  }
  if (id === 'perks') {
    return (
      <svg viewBox="0 0 20 20" className="h-3.5 w-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.6">
        <path d="M10 2.5l2.2 4.6 5 .7-3.6 3.5.9 5-4.5-2.4-4.5 2.4.9-5L2.8 7.8l5-.7L10 2.5z" />
      </svg>
    );
  }
  if (id === 'settings') {
    return (
      <svg viewBox="0 0 20 20" className="h-3.5 w-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.6">
        <circle cx="10" cy="10" r="2.7" />
        <path d="M10 2.5v2M10 15.5v2M2.5 10h2M15.5 10h2M4.7 4.7l1.4 1.4M13.9 13.9l1.4 1.4M15.3 4.7l-1.4 1.4M6.1 13.9l-1.4 1.4" />
      </svg>
    );
  }
  if (id === 'howto') {
    return (
      <svg viewBox="0 0 20 20" className="h-3.5 w-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.6">
        <circle cx="10" cy="10" r="7.2" />
        <path d="M7.8 7.6a2.3 2.3 0 0 1 4.4.8c0 1.4-2.2 1.8-2.2 3.2" />
        <circle cx="10" cy="14.2" r="0.7" fill="currentColor" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 20 20" className="h-3.5 w-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.6">
      <path d="M10 3L2.8 16h14.4L10 3z" />
      <line x1="10" y1="8" x2="10" y2="11.5" />
      <circle cx="10" cy="13.8" r="0.6" fill="currentColor" />
    </svg>
  );
}

function ReserveThumb({ mapId }: { mapId: string }) {
  if (mapId === 'luminous-canopy') {
    return (
      <svg viewBox="0 0 140 94" className="h-[82px] w-[124px] shrink-0 rounded-lg border border-cyan-400/50 bg-[#061422] shadow-inner">
        <defs>
          <linearGradient id="lcvSky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#0b243c" />
            <stop offset="55%" stopColor="#123a54" />
            <stop offset="100%" stopColor="#081a28" />
          </linearGradient>
          <radialGradient id="lcvGlow" cx="52%" cy="48%" r="48%">
            <stop offset="0%" stopColor="#52f2ff" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#52f2ff" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width="140" height="94" fill="url(#lcvSky)" />
        <rect width="140" height="94" fill="url(#lcvGlow)" />
        {/* Distant crystal spire */}
        <polygon points="82,58 92,16 101,58" fill="#1e5672" />
        <polygon points="92,16 96,58 101,58" fill="#6ee7f8" opacity="0.6" />
        {/* Winding bioluminescent river */}
        <path d="M55,94 Q68,72 58,60 Q50,50 74,48 Q84,52 76,66 Q68,78 90,94 Z" fill="#136a84" />
        <path d="M62,94 Q72,74 63,62" stroke="#7bf5ff" strokeWidth="1.4" opacity="0.65" fill="none" />
        {/* Giant glowing mushroom left */}
        <rect x="28" y="48" width="6" height="30" rx="2" fill="#2a466e" />
        <ellipse cx="31" cy="48" rx="18" ry="8" fill="#4b3a94" />
        <ellipse cx="31" cy="50" rx="14" ry="3.2" fill="#52f2ff" opacity="0.72" />
        {/* Medium mushroom right */}
        <rect x="108" y="56" width="4.5" height="22" rx="1.5" fill="#223b5e" />
        <ellipse cx="110" cy="56" rx="13" ry="6" fill="#2864b8" />
        <ellipse cx="110" cy="58" rx="9" ry="2.2" fill="#68ecff" opacity="0.7" />
        {/* Foreground canopy silhouettes & spores */}
        <path d="M0,70 Q28,60 52,94 L0,94 Z" fill="#07131e" />
        <path d="M140,68 Q112,60 88,94 L140,94 Z" fill="#07131e" />
        <circle cx="52" cy="30" r="1.4" fill="#7ff8ff" opacity="0.9" />
        <circle cx="70" cy="24" r="1.1" fill="#c084fc" opacity="0.85" />
        <circle cx="116" cy="28" r="1.3" fill="#7ff8ff" opacity="0.85" />
        <circle cx="18" cy="22" r="1" fill="#7ff8ff" opacity="0.7" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 140 94" className="h-[82px] w-[124px] shrink-0 rounded-lg border border-slate-600/60 bg-[#0d111a] shadow-inner">
      <defs>
        <linearGradient id="oshSky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#0a1220" />
          <stop offset="55%" stopColor="#1c2738" />
          <stop offset="100%" stopColor="#141821" />
        </linearGradient>
      </defs>
      <rect width="140" height="94" fill="url(#oshSky)" />
      {/* Subtle green/violet aurora */}
      <path d="M0,26 Q35,10 70,28 T140,18" stroke="#34d399" strokeWidth="6" opacity="0.22" fill="none" />
      <path d="M0,34 Q40,18 82,36 T140,26" stroke="#818cf8" strokeWidth="4" opacity="0.18" fill="none" />
      {/* Jagged obsidian peaks */}
      <polygon points="0,94 26,38 48,72 68,26 88,68 112,34 140,94" fill="#18202c" />
      <polygon points="68,26 78,60 88,68" fill="#334155" opacity="0.7" />
      <polygon points="10,94 34,62 56,94" fill="#0d1118" />
      <polygon points="88,94 114,58 140,94" fill="#0d1118" />
      <circle cx="42" cy="18" r="1" fill="#e2e8f0" opacity="0.6" />
      <circle cx="98" cy="16" r="1.2" fill="#e2e8f0" opacity="0.55" />
    </svg>
  );
}

const RESERVE_MAPS = [
  {
    id: 'luminous-canopy',
    name: 'Luminous Canopy Valley',
    subtitle: 'Reserve 01 • Bioluminescent Mushroom Basin',
    available: true,
    species: 'Void-Hare, Gloom-Boar, Spore-Walker, Rime-Prowler, Mire-Drake',
    climate: 'Dynamic Mist & Ion Rain • 24h Day/Night Cycle',
    description:
      'Explore glowing mushroom groves, winding alien rivers, and mossy sleeping hollows. Track herds across Feed, Drink, and Sleep routines.',
  },
  {
    id: 'obsidian-spire',
    name: 'Obsidian Spire Highlands',
    subtitle: 'Reserve 02 • Coming Soon',
    available: false,
    species: 'Undiscovered Alpine Xenofauna',
    climate: 'Cryo-Ash Storms • High-Altitude Ridges',
    description:
      'Future expansion reserve featuring sheer crystal cliffs and high-altitude apex predators.',
  },
];

export function HuntingGame() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<HuntingGameEngine | null>(null);

  const [hud, setHud] = useState<HUDState | null>(null);
  const [activeTab, setActiveTab] = useState<MenuTab>('maps');
  const [selectedMapId, setSelectedMapId] = useState<string>('luminous-canopy');
  const [inReserve, setInReserve] = useState(false);
  const [menuOpen, setMenuOpen] = useState(true);
  const [escPaused, setEscPaused] = useState(false);
  const [confirmQuitTarget, setConfirmQuitTarget] = useState<'menu' | 'desktop' | null>(null);
  const [fieldTab, setFieldTab] = useState<'inventory' | 'map' | 'perks' | null>(null);
  const [windowFocused, setWindowFocused] = useState(true);
  const [exitedGame, setExitedGame] = useState(false);
  const [restOpen, setRestOpen] = useState(false);
  const [harvestReport, setHarvestReport] = useState<HarvestReport | null>(null);
  const [settings, setSettings] = useState<GameSettings>({
    resolutionPreset: 'native',
    renderScale: 1.0,
    cameraSensitivity: 1.0,
    gamepadSensitivity: 1.0,
    crosshairStyle: 'retro_cross',
    scopeReticleStyle: 'ballistic_grid',
    measurementSystem: 'metric',
    audio: { ...DEFAULT_AUDIO_SETTINGS },
    keybindings: { ...DEFAULT_KEYBINDINGS },
    gamepadBindings: { ...CLEAN_DEFAULT_GAMEPAD_BINDINGS },
  });
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [saveSummary, setSaveSummary] = useState<SaveSummary | null>(null);
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);
  const [confirmResetSave, setConfirmResetSave] = useState(false);
  const [saveCodeModal, setSaveCodeModal] = useState<{ open: boolean; tab: 'export' | 'import' }>({
    open: false,
    tab: 'export',
  });
  const [activeInput, setActiveInput] = useState<'kbm' | 'gamepad' | 'touch'>('kbm');
  const [isXboxBrowser, setIsXboxBrowser] = useState(false);

  useEffect(() => {
    const isXbox = /\bXbox\b/i.test(navigator.userAgent);
    setIsXboxBrowser(isXbox);

    // Start in 'touch' ONLY on true mobile/tablet devices (coarse pointer + no hover, NOT touchscreen laptops!)
    const isTrueMobile =
      !isXbox &&
      window.matchMedia('(pointer: coarse) and (hover: none)').matches &&
      /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
    setActiveInput(isTrueMobile ? 'touch' : 'kbm');

    // Switch live based on actual user input method (KBM vs Touch vs Gamepad)
    let lastTouchMs = 0;
    const isCoarseTouchOnly =
      typeof window !== 'undefined' &&
      Boolean(window.matchMedia?.('(pointer: coarse) and (hover: none)').matches);
    const isSyntheticTouchMouse = (e: MouseEvent): boolean => {
      const cap = (e as MouseEvent & { sourceCapabilities?: { firesTouchEvents?: boolean } })
        .sourceCapabilities;
      if (cap?.firesTouchEvents) return true;
      return Date.now() - lastTouchMs < 2500;
    };
    const onTouch = () => {
      lastTouchMs = Date.now();
      setActiveInput((prev) => (prev === 'touch' ? prev : 'touch'));
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      setActiveInput((prev) => (prev === 'kbm' ? prev : 'kbm'));
    };
    const onMouseDown = (e: MouseEvent) => {
      // Ignore synthetic mouse events emitted by mobile browsers & stay touch on pure phones/tablets
      if (isCoarseTouchOnly || isSyntheticTouchMouse(e)) return;
      setActiveInput((prev) => (prev === 'kbm' ? prev : 'kbm'));
    };
    const onMouseMove = (e: MouseEvent) => {
      if (isCoarseTouchOnly || isSyntheticTouchMouse(e)) return;
      if (Math.abs(e.movementX) + Math.abs(e.movementY) < 4) return;
      setActiveInput((prev) => (prev === 'kbm' ? prev : 'kbm'));
    };

    // Light poll to auto-switch to 'gamepad' the instant a stick moves or button presses
    let padTimer = 0;
    const checkPad = () => {
      if (typeof navigator.getGamepads === 'function') {
        const pads = navigator.getGamepads();
        for (let i = 0; i < pads.length; i++) {
          const p = pads[i];
          if (!p || !p.connected) continue;
          const anyBtn = p.buttons.some((b) => b.pressed || b.value > 0.5);
          const anyAxis = p.axes.some((a) => Math.abs(a) > 0.3);
          if (anyBtn || anyAxis) {
            setActiveInput((prev) => (prev === 'gamepad' ? prev : 'gamepad'));
            break;
          }
        }
      }
      padTimer = window.setTimeout(checkPad, 120);
    };
    padTimer = window.setTimeout(checkPad, 120);

    // Use capture phase so MobileControls stopPropagation() still refreshes lastTouchMs!
    window.addEventListener('touchstart', onTouch, { capture: true, passive: true });
    window.addEventListener('touchmove', onTouch, { capture: true, passive: true });
    window.addEventListener('touchend', onTouch, { capture: true, passive: true });
    window.addEventListener('keydown', onKey, { passive: true });
    window.addEventListener('mousedown', onMouseDown, { passive: true });
    window.addEventListener('mousemove', onMouseMove, { passive: true });
    return () => {
      window.clearTimeout(padTimer);
      window.removeEventListener('touchstart', onTouch, { capture: true });
      window.removeEventListener('touchmove', onTouch, { capture: true });
      window.removeEventListener('touchend', onTouch, { capture: true });
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mousemove', onMouseMove);
    };
  }, []);

  const inputModeSetting = settings.inputDeviceMode ?? 'auto';
  const effectiveInput: 'kbm' | 'gamepad' | 'touch' =
    inputModeSetting === 'auto' ? activeInput : inputModeSetting;
  const touchControlsEnabled = effectiveInput === 'touch';

  useEffect(() => {
    engineRef.current?.setTouchControlsActive(touchControlsEnabled);
  }, [touchControlsEnabled]);

  useEffect(() => {
    if (exitedGame) return;
    const el = containerRef.current;
    if (!el) return;

    const engine = new HuntingGameEngine(el, {
      onHudUpdate: (nextHud) => setHud(nextHud),
      onHarvestOpened: (report) => setHarvestReport(report),
      onSaveChanged: (summary) => setSaveSummary(summary),
      onOpenMenu: (menu) => {
        if (!menu) return;
        if (menu === 'pause') {
          setFieldTab(null);
          setRestOpen(false);
          setMenuOpen(false);
          setEscPaused(true);
        } else if (menu === 'field_inventory') {
          setEscPaused(false);
          setRestOpen(false);
          setMenuOpen(false);
          setFieldTab('inventory');
        } else if (menu === 'field_map') {
          setEscPaused(false);
          setRestOpen(false);
          setMenuOpen(false);
          setFieldTab('map');
        } else if (menu === 'rest') {
          setFieldTab(null);
          setEscPaused(false);
          setMenuOpen(false);
          setRestOpen(true);
        } else {
          setFieldTab(null);
          setEscPaused(false);
          setRestOpen(false);
          setActiveTab(menu);
          setMenuOpen(true);
        }
      },
    });
    engineRef.current = engine;
    setSettings(engine.getSettings());
    setSaveSummary(engine.getSaveSummary());

    const onFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    const onFocus = () => setWindowFocused(true);
    const onBlur = () => setWindowFocused(false);
    document.addEventListener('fullscreenchange', onFullscreenChange);
    window.addEventListener('focus', onFocus);
    window.addEventListener('blur', onBlur);

    return () => {
      document.removeEventListener('fullscreenchange', onFullscreenChange);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('blur', onBlur);
      engine.dispose();
      engineRef.current = null;
    };
  }, [exitedGame]);

  useEffect(() => {
    engineRef.current?.setReserveState(
      inReserve,
      menuOpen || restOpen || escPaused || Boolean(fieldTab) || Boolean(harvestReport)
    );
  }, [inReserve, menuOpen, restOpen, escPaused, fieldTab, harvestReport]);

  useEffect(() => {
    if (
      !inReserve ||
      exitedGame ||
      harvestReport ||
      (!menuOpen && !restOpen && !escPaused && !fieldTab)
    ) {
      return;
    }
    const onOverlayKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      const kb = settings.keybindings;
      const isInvKey =
        e.code === kb.inventory || (kb.inventory === 'Tab' && e.code === 'KeyI');
      if (e.code === 'Escape') {
        e.preventDefault();
        enterOrResumeMap();
      } else if (fieldTab && (isInvKey || e.code === kb.map)) {
        e.preventDefault();
        enterOrResumeMap();
      }
    };
    window.addEventListener('keydown', onOverlayKey);
    return () => window.removeEventListener('keydown', onOverlayKey);
  }, [
    inReserve,
    exitedGame,
    harvestReport,
    menuOpen,
    restOpen,
    escPaused,
    fieldTab,
    settings.keybindings,
  ]);

  const handleUpdateSettings = (next: Partial<GameSettings>) => {
    if (!engineRef.current) return;
    setSettings(engineRef.current.updateSettings(next));
  };

  const handleToggleFullscreen = async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      // Ignore fullscreen API rejections
    }
  };

  const handleSaveGame = () => {
    const res = engineRef.current?.saveGame(false);
    if (res) {
      setSaveSummary(res);
      setSaveFeedback('Progress saved!');
      setConfirmResetSave(false);
      window.setTimeout(() => setSaveFeedback(null), 2600);
    }
  };

  const handleLoadGame = () => {
    const ok = engineRef.current?.loadGame(false);
    if (ok) {
      setConfirmResetSave(false);
      setSaveFeedback('Saved expedition loaded!');
      window.setTimeout(() => setSaveFeedback(null), 2600);
      enterOrResumeMap();
    }
  };

  const handleResetSave = () => {
    if (!confirmResetSave) {
      setConfirmResetSave(true);
      return;
    }
    engineRef.current?.resetGameSave();
    setSaveSummary(null);
    setConfirmResetSave(false);
    setSaveFeedback('Reset to fresh expedition');
    window.setTimeout(() => setSaveFeedback(null), 2600);
  };

  const enterOrResumeMap = () => {
    setFieldTab(null);
    setEscPaused(false);
    setRestOpen(false);
    setMenuOpen(false);
    setInReserve(true);
    setActiveTab('maps');
    engineRef.current?.requestPointerLock();
  };

  const handleReturnToMainMenu = () => {
    engineRef.current?.releasePointerLock();
    setFieldTab(null);
    setEscPaused(false);
    setRestOpen(false);
    setInReserve(false);
    setMenuOpen(true);
    setActiveTab('maps');
  };

  const handleExitGame = async () => {
    engineRef.current?.releasePointerLock();
    if (document.fullscreenElement) {
      try {
        await document.exitFullscreen();
      } catch {
        // Ignore
      }
    }
    setFieldTab(null);
    setEscPaused(false);
    setInReserve(false);
    setMenuOpen(true);
    setRestOpen(false);
    setExitedGame(true);
    try {
      window.close();
    } catch {
      // Browsers may block closing non-script-opened tabs; fallback screen is shown
    }
  };

  if (exitedGame) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-slate-950 p-6 text-slate-100">
        <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-8 text-center shadow-2xl">
          <div className="text-xs font-bold uppercase tracking-widest text-cyan-400">
            Session Ended
          </div>
          <h1 className="mt-2 text-2xl font-extrabold text-white">
            XENO SAFARI CLOSED
          </h1>
          <p className="mt-2 text-sm text-slate-400">
            Your expedition has ended. You may close this browser tab or relaunch the game below.
          </p>
          <button
            onClick={() => {
              setExitedGame(false);
              setActiveTab('maps');
            }}
            className="mt-6 w-full rounded-xl bg-cyan-400 py-3 text-sm font-extrabold text-slate-950 hover:bg-cyan-300"
          >
            Relaunch Main Menu
          </button>
        </div>
      </div>
    );
  }

  const showMenu = menuOpen && !restOpen && !escPaused && !fieldTab && !harvestReport;
  const showLiveHud =
    hud &&
    inReserve &&
    !menuOpen &&
    !restOpen &&
    !escPaused &&
    !fieldTab &&
    !harvestReport;
  const atCampInGame = Boolean(inReserve && hud?.nearOutpost);
  const currentTab: MenuTab =
    !atCampInGame && activeTab === 'perks' ? 'maps' : activeTab;
  const tabs: { id: MenuTab; label: string; badge?: string }[] = [
    { id: 'maps', label: 'Maps' },
    {
      id: 'glossary',
      label: 'Glossary',
      badge: hud ? `${hud.discoveredSpecies.length}/5` : undefined,
    },
    { id: 'inventory', label: 'Inventory' },
    {
      id: 'shop',
      label: 'Shop',
      badge: hud ? `${hud.credits}₡` : undefined,
    },
    ...(atCampInGame
      ? [
          {
            id: 'perks' as const,
            label: 'Perks',
            badge: hud && hud.perkPoints > 0 ? `${hud.perkPoints}` : undefined,
          },
        ]
      : []),
    { id: 'settings', label: 'Settings' },
    { id: 'howto', label: 'How to Play' },
    { id: 'exit', label: 'Exit Game' },
  ];

  const selectedMap =
    RESERVE_MAPS.find((m) => m.id === selectedMapId) ?? RESERVE_MAPS[0];

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-slate-950">
      {/* 3D WebGL Viewport */}
      <div ref={containerRef} className="h-full w-full" />

      {/* Live Hunting HUD (stays visible during Alt+Tab / screenshot!) */}
      {showLiveHud && (
        <HUD
          hud={hud}
          crosshairStyle={settings.crosshairStyle}
          scopeReticleStyle={settings.scopeReticleStyle}
          showFps={settings.showFps}
          onOpenInventory={() => {
            setEscPaused(false);
            setActiveTab('inventory');
            setMenuOpen(true);
          }}
          onDeployDigitizerItem={(id) => engineRef.current?.deployStoredProp(id)}
          onCloseDigitizerMenu={() => engineRef.current?.closeDigitizerMenu()}
        />
      )}

      {/* Mobile Touch Controls (auto-detected live when using touch, or forced in Settings) */}
      {showLiveHud &&
        !escPaused &&
        !restOpen &&
        !harvestReport &&
        !saveCodeModal.open &&
        touchControlsEnabled && (
          <MobileControls
            hud={hud}
            onMove={(x, y) => engineRef.current?.setTouchMove(x, y)}
            onLook={(dx, dy) => engineRef.current?.applyTouchLook(dx, dy)}
            onFireDown={() => engineRef.current?.touchFireDown()}
            onFireUp={() => engineRef.current?.touchFireUp()}
            onToggleAim={() => engineRef.current?.toggleTouchAim()}
            onReload={() => engineRef.current?.touchReload()}
            onJump={() => engineRef.current?.touchJump()}
            onToggleCrouch={() => engineRef.current?.touchToggleCrouch()}
            onInteract={() => engineRef.current?.touchInteract()}
            onCycleGear={(dir) => engineRef.current?.touchCycleGear(dir)}
            onToggleZoom={() => engineRef.current?.touchToggleScopeZoom()}
            onBikeMapZoom={(delta) => engineRef.current?.touchBikeMapZoom(delta)}
            onOpenMenu={() => setEscPaused(true)}
          />
        )}

      {/* Helpful Xbox Edge reminder when still in Browser/Cursor mode (no gamepad exposed yet) */}
      {showLiveHud &&
        isXboxBrowser &&
        !hud.gamepadConnected &&
        inputModeSetting !== 'kbm' &&
        inputModeSetting !== 'touch' && (
          <div className="pointer-events-none fixed top-14 left-1/2 z-20 -translate-x-1/2 rounded-full border border-emerald-400/55 bg-slate-950/90 px-4 py-1.5 text-[11px] font-semibold text-emerald-200 shadow-lg">
            Xbox Edge: Press Menu (≡) → &quot;Use game controls&quot; to enable your controller
          </div>
        )}

      {/* Subtle re-lock reminder only when actively using desktop mouse & keyboard */}
      {showLiveHud &&
        !hud.isLocked &&
        windowFocused &&
        !isXboxBrowser &&
        effectiveInput === 'kbm' && (
          <div className="pointer-events-none fixed top-14 left-1/2 z-20 -translate-x-1/2 rounded-full border border-cyan-400/40 bg-slate-950/80 px-4 py-1 text-[11px] font-medium text-cyan-200 shadow">
            Click game to resume mouse look • [M] / [Tab] Main Menu
          </div>
        )}

      {/* Lightweight Top-Left ESC Pause Tab (keeps background fully intact & visible for screenshots) */}
      {escPaused && inReserve && !harvestReport && (
        <div className="fixed left-4 top-4 z-30 flex flex-col gap-2 rounded-xl border border-cyan-400/55 bg-[#071522]/85 p-3.5 text-slate-100 shadow-[0_0_28px_rgba(34,211,238,0.22)] backdrop-blur-sm">
          <div className="flex items-center justify-between gap-4 border-b border-cyan-500/20 pb-2">
            <span className="text-xs font-extrabold uppercase tracking-[0.2em] text-cyan-200">
              Paused
            </span>
            <span className="rounded border border-slate-600/70 bg-slate-900/80 px-1.5 py-0.5 font-mono text-[10px] text-slate-300">
              ESC
            </span>
          </div>
          <div className="flex flex-col gap-1.5">
            <button
              onClick={enterOrResumeMap}
              className="rounded-lg border border-cyan-300/80 bg-cyan-500/25 px-4 py-1.5 text-left text-xs font-bold text-white transition hover:bg-cyan-400/40"
            >
              Resume Hunt
            </button>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                onClick={handleSaveGame}
                className="rounded-lg border border-emerald-400/70 bg-emerald-500/20 px-3 py-1.5 text-center text-[11px] font-bold text-emerald-100 transition hover:bg-emerald-500/35"
              >
                {saveFeedback === 'Progress saved!' ? 'Saved ✓' : 'Save Game'}
              </button>
              <button
                disabled={!saveSummary}
                onClick={handleLoadGame}
                className="rounded-lg border border-sky-400/55 bg-sky-950/55 px-3 py-1.5 text-center text-[11px] font-bold text-sky-100 transition hover:bg-sky-800/60 disabled:cursor-not-allowed disabled:border-slate-800 disabled:bg-slate-900/50 disabled:text-slate-500"
              >
                Load Save
              </button>
            </div>
            <button
              onClick={() => setSaveCodeModal({ open: true, tab: 'export' })}
              className="rounded-lg border border-cyan-400/55 bg-cyan-950/45 px-4 py-1.5 text-left text-xs font-semibold text-cyan-100 transition hover:bg-cyan-900/65"
            >
              Save Code (Sync / Transfer)
            </button>
            <button
              onClick={() => {
                setEscPaused(false);
                setConfirmQuitTarget(null);
                setActiveTab('settings');
                setMenuOpen(true);
              }}
              className="rounded-lg border border-cyan-500/45 bg-slate-900/75 px-4 py-1.5 text-left text-xs font-semibold text-cyan-100 transition hover:bg-cyan-950/75"
            >
              Settings
            </button>
            <button
              onClick={() => setConfirmQuitTarget('menu')}
              className="rounded-lg border border-slate-500/60 bg-slate-800/70 px-4 py-1.5 text-left text-xs font-semibold text-slate-100 transition hover:bg-slate-700/80"
            >
              Exit to Main Menu
            </button>
            <button
              onClick={() => setConfirmQuitTarget('desktop')}
              className="rounded-lg border border-rose-400/60 bg-rose-950/55 px-4 py-1.5 text-left text-xs font-semibold text-rose-200 transition hover:bg-rose-600/80 hover:text-white"
            >
              Exit to Desktop
            </button>

            {confirmQuitTarget && (
              <div className="mt-1.5 rounded-xl border border-amber-400/60 bg-[#050f1b]/95 p-3 shadow-[0_0_20px_rgba(251,191,36,0.18)]">
                <div className="mb-1 text-[11px] font-bold text-amber-200">
                  {confirmQuitTarget === 'menu'
                    ? 'Exit to Main Menu?'
                    : 'Exit to Desktop?'}
                </div>
                <p className="mb-2.5 text-[10px] leading-snug text-slate-300">
                  Any unsaved progress since your last manual save will be lost.
                </p>
                <div className="flex flex-col gap-1">
                  <button
                    onClick={() => {
                      const target = confirmQuitTarget;
                      handleSaveGame();
                      setConfirmQuitTarget(null);
                      if (target === 'menu') {
                        handleReturnToMainMenu();
                      } else {
                        void handleExitGame();
                      }
                    }}
                    className="rounded-md border border-emerald-400/75 bg-emerald-500/25 px-3 py-1 text-[11px] font-bold text-emerald-100 transition hover:bg-emerald-500/45"
                  >
                    Save &amp; {confirmQuitTarget === 'menu' ? 'Exit' : 'Quit'}
                  </button>
                  <button
                    onClick={() => {
                      const target = confirmQuitTarget;
                      setConfirmQuitTarget(null);
                      if (target === 'menu') {
                        handleReturnToMainMenu();
                      } else {
                        void handleExitGame();
                      }
                    }}
                    className="rounded-md border border-rose-400/60 bg-rose-950/60 px-3 py-1 text-[11px] font-semibold text-rose-200 transition hover:bg-rose-600/80 hover:text-white"
                  >
                    Exit Without Saving
                  </button>
                  <button
                    onClick={() => setConfirmQuitTarget(null)}
                    className="rounded-md border border-slate-700 bg-slate-800/80 px-3 py-1 text-[11px] font-semibold text-slate-200 transition hover:bg-slate-700"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Lightweight In-Game [Tab] Field Panel: Inventory & Current Level Map ONLY */}
      {fieldTab && hud && inReserve && !harvestReport && (
        <div className="fixed inset-0 z-25 flex items-center justify-center bg-[#030b14]/55 p-4 backdrop-blur-[3px]">
          <div className="relative flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-cyan-400/55 bg-gradient-to-b from-[#0b1f30]/90 via-[#081522]/92 to-[#06101b]/94 text-slate-100 shadow-[0_0_55px_rgba(34,211,238,0.22)] backdrop-blur-md">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-cyan-400/25 bg-slate-950/45 px-6 py-3">
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setFieldTab('inventory')}
                  className={`flex items-center gap-2 rounded-lg px-4 py-1.5 text-xs font-bold transition ${
                    fieldTab === 'inventory'
                      ? 'border border-cyan-300/90 bg-gradient-to-b from-cyan-400/30 to-cyan-800/40 text-white shadow-[0_0_16px_rgba(34,211,238,0.3)]'
                      : 'border border-transparent text-slate-300 hover:bg-slate-800/50 hover:text-white'
                  }`}
                >
                  <MenuTabIcon id="inventory" />
                  <span>Inventory</span>
                </button>
                <button
                  onClick={() => setFieldTab('map')}
                  className={`flex items-center gap-2 rounded-lg px-4 py-1.5 text-xs font-bold transition ${
                    fieldTab === 'map'
                      ? 'border border-cyan-300/90 bg-gradient-to-b from-cyan-400/30 to-cyan-800/40 text-white shadow-[0_0_16px_rgba(34,211,238,0.3)]'
                      : 'border border-transparent text-slate-300 hover:bg-slate-800/50 hover:text-white'
                  }`}
                >
                  <MenuTabIcon id="maps" />
                  <span>Map</span>
                </button>
                <button
                  onClick={() => setFieldTab('perks')}
                  className={`flex items-center gap-2 rounded-lg px-4 py-1.5 text-xs font-bold transition ${
                    fieldTab === 'perks'
                      ? 'border border-cyan-300/90 bg-gradient-to-b from-cyan-400/30 to-cyan-800/40 text-white shadow-[0_0_16px_rgba(34,211,238,0.3)]'
                      : 'border border-transparent text-slate-300 hover:bg-slate-800/50 hover:text-white'
                  }`}
                >
                  <MenuTabIcon id="perks" />
                  <span>Perks</span>
                  {hud.perkPoints > 0 && (
                    <span className="rounded-full bg-purple-500/80 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">
                      {hud.perkPoints}
                    </span>
                  )}
                </button>
              </div>
              <button
                onClick={enterOrResumeMap}
                className="rounded-lg border border-cyan-300/80 bg-cyan-500/20 px-4 py-1.5 text-xs font-bold text-white transition hover:bg-cyan-400 hover:text-slate-950"
              >
                Close [Tab / Esc]
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5">
              {fieldTab === 'inventory' ? (
                <InventoryModal
                  hud={hud}
                  embedded
                  onClose={enterOrResumeMap}
                  onSelectWeapon={(id: WeaponId | null) =>
                    engineRef.current?.selectWeapon(id)
                  }
                  onToggleEquipment={(id: EquipmentId) =>
                    engineRef.current?.toggleEquipEquipment(id)
                  }
                  onEquipAmmo={(wid: WeaponId, aid: AmmoTypeId) =>
                    engineRef.current?.equipAmmo(wid, aid)
                  }
                  onRecallStands={() => engineRef.current?.recallAllStands()}
                  onOpenShop={() => {
                    setFieldTab(null);
                    setActiveTab('shop');
                    setMenuOpen(true);
                  }}
                  onAssignSlot={(slotIndex: number, itemId: ToolbarItemId | null) =>
                    engineRef.current?.assignToolbarSlot(slotIndex, itemId)
                  }
                  onSwapSlots={(fromIndex: number, toIndex: number) =>
                    engineRef.current?.moveOrSwapToolbarSlot(fromIndex, toIndex)
                  }
                  onEquipAttachment={(wid: WeaponId, attId: AttachmentId) =>
                    engineRef.current?.equipAttachment(wid, attId)
                  }
                  onRemoveAttachment={(wid: WeaponId, slot: AttachmentSlot) =>
                    engineRef.current?.removeAttachment(wid, slot)
                  }
                />
              ) : fieldTab === 'perks' ? (
                <PerksModal
                  hud={hud}
                  embedded
                  onClose={enterOrResumeMap}
                  onUpgradePerk={(id: PerkId) =>
                    engineRef.current?.upgradePerk(id)
                  }
                />
              ) : (
                <WorldMap
                  hud={hud}
                  gamepadBindings={settings.gamepadBindings}
                  onFastTravelCamp={(campId?: string) => {
                    engineRef.current?.fastTravelToCamp(campId);
                    enterOrResumeMap();
                  }}
                />
              )}
            </div>
          </div>
        </div>
      )}

      {/* Clean Sci-Fi Glass Tabbed Main Menu & Pause Hub */}
      {showMenu && (
        <div className="fixed inset-0 z-20 flex items-center justify-center bg-[#030b14]/55 p-4 backdrop-blur-[3px]">
          <div className="relative flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-cyan-400/55 bg-gradient-to-b from-[#0b1f30]/86 via-[#081522]/88 to-[#06101b]/90 text-slate-100 shadow-[0_0_65px_rgba(34,211,238,0.22),inset_0_1px_0_rgba(165,243,252,0.22)] backdrop-blur-md">
            {/* Glowing Sci-Fi Corner Brackets */}
            <span className="pointer-events-none absolute left-0 top-0 h-7 w-7 rounded-tl-2xl border-l-[3px] border-t-[3px] border-cyan-300 shadow-[-2px_-2px_10px_rgba(34,211,238,0.45)]" />
            <span className="pointer-events-none absolute right-0 top-0 h-7 w-7 rounded-tr-2xl border-r-[3px] border-t-[3px] border-cyan-300 shadow-[2px_-2px_10px_rgba(34,211,238,0.45)]" />
            <span className="pointer-events-none absolute bottom-0 left-0 h-7 w-7 rounded-bl-2xl border-b-[3px] border-l-[3px] border-cyan-300 shadow-[-2px_2px_10px_rgba(34,211,238,0.45)]" />
            <span className="pointer-events-none absolute bottom-0 right-0 h-7 w-7 rounded-br-2xl border-b-[3px] border-r-[3px] border-cyan-300 shadow-[2px_2px_10px_rgba(34,211,238,0.45)]" />

            {/* Top Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-cyan-400/25 bg-gradient-to-r from-cyan-950/35 via-slate-950/30 to-cyan-950/30 px-7 py-4">
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-[0.24em] text-cyan-200/75">
                  Alien Hunt Sim
                </div>
                <h1 className="mt-0.5 text-2xl font-extrabold uppercase tracking-wide text-cyan-200 drop-shadow-[0_0_16px_rgba(34,211,238,0.4)]">
                  Xeno Safari
                </h1>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                {hud && (
                  <>
                    <span className="rounded-full border border-cyan-400/65 bg-cyan-950/40 px-4 py-1 text-xs font-bold text-cyan-200 shadow-[0_0_14px_rgba(34,211,238,0.16)]">
                      Lv. {hud.level ?? 1} / 50{(hud.level ?? 1) >= 50 ? ' MAX' : ''}
                    </span>
                    <span className="rounded-full border border-amber-400/75 bg-amber-950/35 px-4 py-1 text-xs font-bold text-amber-200 shadow-[0_0_14px_rgba(251,191,36,0.18)]">
                      {hud.credits} ₡
                    </span>
                    <span className="rounded-full border border-slate-500/70 bg-slate-900/65 px-4 py-1 text-xs font-semibold text-slate-100">
                      {hud.perkPoints} Perk Pts
                    </span>
                  </>
                )}
                {inReserve && (
                  <button
                    onClick={handleSaveGame}
                    className="rounded-xl border border-emerald-400/70 bg-emerald-600/25 px-3.5 py-1.5 text-xs font-bold text-emerald-100 shadow-[0_0_14px_rgba(16,185,129,0.2)] transition hover:bg-emerald-500/45"
                  >
                    {saveFeedback === 'Progress saved!' ? 'Saved ✓' : 'Save Game'}
                  </button>
                )}
                <button
                  onClick={enterOrResumeMap}
                  className="rounded-xl border border-cyan-300/90 bg-gradient-to-b from-cyan-400/35 to-cyan-700/45 px-5 py-1.5 text-xs font-extrabold text-white shadow-[0_0_20px_rgba(34,211,238,0.35)] transition hover:from-cyan-300/50 hover:to-cyan-600/55"
                >
                  {inReserve ? 'Resume Hunt' : 'Enter Reserve'}
                </button>
              </div>
            </div>

            {/* Navigation Tabs with Minimal Sci-Fi Icons */}
            <div className="flex flex-wrap items-center gap-2 border-b border-cyan-500/20 bg-slate-950/25 px-7 py-2.5">
              {tabs.map((tab) => {
                const isActive = currentTab === tab.id;
                const isExit = tab.id === 'exit';
                return (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    className={`relative flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${
                      isActive
                        ? isExit
                          ? 'border border-rose-400/85 bg-gradient-to-b from-rose-500/30 to-rose-900/50 text-rose-100 shadow-[0_0_16px_rgba(244,63,94,0.3)]'
                          : 'border border-cyan-300/90 bg-gradient-to-b from-cyan-400/30 to-cyan-800/40 text-white shadow-[0_0_18px_rgba(34,211,238,0.32)]'
                        : isExit
                          ? 'border border-transparent text-rose-300/90 hover:bg-rose-950/40 hover:text-rose-100'
                          : 'border border-transparent text-slate-300 hover:bg-slate-800/50 hover:text-white'
                    }`}
                  >
                    <MenuTabIcon id={tab.id} />
                    <span>
                      {tab.label}
                      {tab.badge ? ` (${tab.badge})` : ''}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Active Tab Body */}
            <div className="flex-1 overflow-y-auto p-6">
              {currentTab === 'maps' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    {RESERVE_MAPS.map((map) => {
                      const isSelected = selectedMapId === map.id;
                      return (
                        <button
                          key={map.id}
                          disabled={!map.available}
                          onClick={() => setSelectedMapId(map.id)}
                          className={`relative flex items-center gap-4 rounded-xl border p-4 text-left transition ${
                            !map.available
                              ? 'cursor-not-allowed border-slate-600/55 bg-gradient-to-r from-slate-900/65 to-rose-950/28 opacity-85'
                              : isSelected
                                ? 'border-cyan-300/90 bg-gradient-to-r from-cyan-950/55 via-[#0d2234]/75 to-slate-950/65 shadow-[0_0_28px_rgba(34,211,238,0.2),inset_0_0_18px_rgba(34,211,238,0.08)]'
                                : 'border-slate-700/80 bg-slate-950/60 hover:border-cyan-500/55'
                          }`}
                        >
                          {isSelected && map.available && (
                            <>
                              <span className="pointer-events-none absolute left-1 top-1 h-3 w-3 rounded-tl border-l-2 border-t-2 border-cyan-300/90" />
                              <span className="pointer-events-none absolute right-1 top-1 h-3 w-3 rounded-tr border-r-2 border-t-2 border-cyan-300/90" />
                              <span className="pointer-events-none absolute bottom-1 left-1 h-3 w-3 rounded-bl border-b-2 border-l-2 border-cyan-300/90" />
                              <span className="pointer-events-none absolute bottom-1 right-1 h-3 w-3 rounded-br border-b-2 border-r-2 border-cyan-300/90" />
                            </>
                          )}
                          <ReserveThumb mapId={map.id} />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-start justify-between gap-2">
                              <span className="text-base font-extrabold leading-tight text-white">
                                {map.name}
                              </span>
                              <span
                                className={`shrink-0 rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                                  map.available
                                    ? 'border border-emerald-400/60 bg-emerald-500/20 text-emerald-200'
                                    : 'border border-slate-600/60 bg-slate-800/75 text-slate-300'
                                }`}
                              >
                                {map.available ? 'Available' : '🔒 Locked'}
                              </span>
                            </div>
                            <div className="mt-0.5 text-xs font-medium text-cyan-200/85">
                              {map.subtitle}
                            </div>
                            <p className="mt-1.5 text-[11px] leading-relaxed text-slate-300/90">
                              {map.description}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Selected Map Details + Deploy CTA */}
                  <div className="rounded-xl border border-cyan-500/25 bg-slate-950/55 px-5 py-4">
                    <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
                      <div className="space-y-1 text-xs">
                        <div className="font-bold text-cyan-200">
                          Selected Reserve: <span className="text-white">{selectedMap.name}</span>
                        </div>
                        <div className="text-slate-300">
                          <span className="text-slate-400">Wildlife:</span>{' '}
                          {selectedMap.species}
                        </div>
                        <div className="text-slate-300">
                          <span className="text-slate-400">Environment:</span>{' '}
                          {selectedMap.climate}
                        </div>
                      </div>
                      <button
                        onClick={enterOrResumeMap}
                        className="shrink-0 rounded-xl border border-cyan-300/90 bg-gradient-to-b from-cyan-400/40 to-cyan-700/50 px-7 py-3 text-sm font-extrabold text-white shadow-[0_0_24px_rgba(34,211,238,0.35)] transition hover:from-cyan-300/55 hover:to-cyan-600/60"
                      >
                        {inReserve
                          ? 'Resume Expedition'
                          : 'Enter Luminous Canopy Valley'}
                      </button>
                    </div>
                  </div>

                  {/* Save / Load Campaign Expedition Panel */}
                  <div className="flex flex-col justify-between gap-3 rounded-xl border border-cyan-500/25 bg-slate-950/55 px-5 py-3.5 md:flex-row md:items-center">
                    <div className="space-y-0.5 text-xs">
                      <div className="flex items-center gap-2 font-bold text-emerald-300">
                        <span>Expedition Save Data (Auto-Save Enabled)</span>
                        {saveFeedback && (
                          <span className="rounded bg-emerald-500/20 px-2 py-0.5 text-[10px] text-emerald-200">
                            {saveFeedback}
                          </span>
                        )}
                      </div>
                      {saveSummary ? (
                        <div className="text-slate-300">
                          Last Saved:{' '}
                          <span className="font-medium text-white">
                            {new Date(saveSummary.savedAt).toLocaleTimeString()}
                          </span>{' '}
                          • Day {saveSummary.dayCount} (
                          {String(Math.floor(saveSummary.timeOfDayHours)).padStart(2, '0')}:
                          {String(
                            Math.floor((saveSummary.timeOfDayHours % 1) * 60)
                          ).padStart(2, '0')}
                          ) • {saveSummary.credits} ₡ • {saveSummary.harvestCount} Harvests •{' '}
                          {saveSummary.discoveredZones} Zones • {saveSummary.deployedStands} Stands
                        </div>
                      ) : (
                        <div className="text-slate-400">
                          No save slot found yet — progress auto-saves as you hunt, shop, or rest.
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        onClick={handleSaveGame}
                        className="rounded-lg border border-emerald-400/75 bg-emerald-500/25 px-3.5 py-2 text-xs font-bold text-emerald-100 shadow-[0_0_14px_rgba(16,185,129,0.22)] transition hover:bg-emerald-500/45"
                      >
                        Save Now
                      </button>
                      <button
                        disabled={!saveSummary}
                        onClick={handleLoadGame}
                        className="rounded-lg border border-slate-400/55 bg-slate-800/65 px-3.5 py-2 text-xs font-bold text-slate-100 transition hover:bg-slate-700/80 disabled:cursor-not-allowed disabled:border-slate-800 disabled:bg-slate-900/50 disabled:text-slate-500"
                      >
                        Load Save
                      </button>
                      <button
                        onClick={() => setSaveCodeModal({ open: true, tab: saveSummary ? 'export' : 'import' })}
                        className="rounded-lg border border-cyan-400/65 bg-cyan-950/50 px-3.5 py-2 text-xs font-bold text-cyan-100 transition hover:bg-cyan-800/60"
                      >
                        Save Code
                      </button>
                      <button
                        onClick={handleResetSave}
                        onMouseLeave={() => setConfirmResetSave(false)}
                        className={`rounded-lg border px-3.5 py-2 text-xs font-bold transition ${
                          confirmResetSave
                            ? 'border-rose-300 bg-rose-600/85 text-white'
                            : 'border-rose-400/65 bg-rose-950/45 text-rose-200 hover:bg-rose-900/60'
                        }`}
                      >
                        {confirmResetSave ? 'Confirm Fresh Start?' : 'New Expedition'}
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {currentTab === 'glossary' && (
                <AnimalGlossary
                  discoveredSpecies={hud?.discoveredSpecies ?? []}
                  hunterStats={hud?.hunterStats}
                  measurementSystem={settings.measurementSystem ?? 'metric'}
                />
              )}

              {currentTab === 'shop' && hud && (
                <ShopModal
                  hud={hud}
                  embedded
                  canPurchase={atCampInGame}
                  onClose={enterOrResumeMap}
                  onBuyWeapon={(id: WeaponId) => engineRef.current?.buyWeapon(id)}
                  onSelectWeapon={(id: WeaponId | null) =>
                    engineRef.current?.selectWeapon(id)
                  }
                  onBuyAmmo={(id: AmmoTypeId) => engineRef.current?.buyAmmo(id)}
                  onBuyEquipment={(id: EquipmentId) =>
                    engineRef.current?.buyEquipment(id)
                  }
                  onBuyAttachment={(id: AttachmentId) =>
                    engineRef.current?.buyAttachment(id)
                  }
                  onOpenInventory={() => setActiveTab('inventory')}
                />
              )}

              {currentTab === 'perks' && atCampInGame && hud && (
                <PerksModal
                  hud={hud}
                  embedded
                  onClose={enterOrResumeMap}
                  onUpgradePerk={(id: PerkId) =>
                    engineRef.current?.upgradePerk(id)
                  }
                />
              )}

              {currentTab === 'inventory' && hud && (
                <InventoryModal
                  hud={hud}
                  embedded
                  onClose={enterOrResumeMap}
                  onSelectWeapon={(id: WeaponId | null) =>
                    engineRef.current?.selectWeapon(id)
                  }
                  onToggleEquipment={(id: EquipmentId) =>
                    engineRef.current?.toggleEquipEquipment(id)
                  }
                  onEquipAmmo={(wid: WeaponId, aid: AmmoTypeId) =>
                    engineRef.current?.equipAmmo(wid, aid)
                  }
                  onRecallStands={() => engineRef.current?.recallAllStands()}
                  onOpenShop={() => setActiveTab('shop')}
                  onAssignSlot={(slotIndex: number, itemId: ToolbarItemId | null) =>
                    engineRef.current?.assignToolbarSlot(slotIndex, itemId)
                  }
                  onSwapSlots={(fromIndex: number, toIndex: number) =>
                    engineRef.current?.moveOrSwapToolbarSlot(fromIndex, toIndex)
                  }
                  onEquipAttachment={(wid: WeaponId, attId: AttachmentId) =>
                    engineRef.current?.equipAttachment(wid, attId)
                  }
                  onRemoveAttachment={(wid: WeaponId, slot: AttachmentSlot) =>
                    engineRef.current?.removeAttachment(wid, slot)
                  }
                />
              )}

              {currentTab === 'settings' && (
                <SettingsModal
                  settings={settings}
                  isFullscreen={isFullscreen}
                  embedded
                  onUpdateSettings={handleUpdateSettings}
                  onToggleFullscreen={() => void handleToggleFullscreen()}
                  onClose={enterOrResumeMap}
                />
              )}

              {currentTab === 'howto' && (
                <div className="space-y-5 text-slate-200">
                  <div className="rounded-xl border border-cyan-400/35 bg-gradient-to-r from-cyan-950/50 via-slate-950/70 to-indigo-950/40 p-5">
                    <h2 className="text-lg font-black uppercase tracking-wider text-cyan-200">
                      Field Guide — How to Play Xeno Safari
                    </h2>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                      Welcome to <strong className="text-white">Luminous Canopy Valley</strong>, a bioluminescent alien hunting reserve.
                      Explore the reserve, track 5 native species, land clean ethical shots on vital organs, discover all 6 hidden field camps,
                      customize your Base Outpost with the <strong className="text-cyan-300">Digitizer</strong>, and ride the <strong className="text-cyan-300">Hover Bike</strong> across the terrain.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    {/* Hunting, Weapons & Ballistics */}
                    <div className="rounded-xl border border-amber-400/30 bg-slate-950/70 p-4 space-y-2.5">
                      <h3 className="text-sm font-extrabold uppercase tracking-wider text-amber-300">
                        Weapons, Optics &amp; Ballistics
                      </h3>
                      <ul className="space-y-1.5 text-xs leading-relaxed text-slate-300">
                        <li><strong className="text-white">Firearms &amp; Bow:</strong> Viper-7 Bolt Rifle (864 m/s), Thumper Carbine (562 m/s), Obsidian Magnum (389 m/s), and Solstice Compound Bow (120 m/s). Every weapon has caliber-scaled recoil and realistic bullet drop.</li>
                        <li><strong className="text-white">Scopes &amp; Sights:</strong> Variable scopes zoom with the <kbd className="rounded bg-slate-800 px-1 text-cyan-200">Mouse Wheel</kbd> (6x–10x, 12x–16x rifles, 4x sidearm, and attachable 3x/4x/5x/Pro bow sights).</li>
                        <li><strong className="text-white">Recon Binoculars (V):</strong> Sci-Fi HUD visor with dual <strong>8X / 16X</strong> zoom for scouting fauna before engaging.</li>
                        <li><strong className="text-white">Ammo Equipping:</strong> Open Inventory (<kbd className="rounded bg-slate-800 px-1 text-cyan-200">Tab</kbd>) and drag ammo directly over an equipped weapon slot, or press <kbd className="rounded bg-slate-800 px-1 text-cyan-200">Q</kbd> to cycle ammo types.</li>
                        <li><strong className="text-white">3D X-Ray Harvest:</strong> Every wound and full-body penetration trajectory is shown in 3D on the Harvest screen (Brain, Heart, Lungs, Stomach, Intestines, Spine).</li>
                      </ul>
                    </div>

                    {/* Fauna, Tracking & Stealth */}
                    <div className="rounded-xl border border-emerald-400/30 bg-slate-950/70 p-4 space-y-2.5">
                      <h3 className="text-sm font-extrabold uppercase tracking-wider text-emerald-300">
                        Tracking, Stealth &amp; Need Zones
                      </h3>
                      <ul className="space-y-1.5 text-xs leading-relaxed text-slate-300">
                        <li><strong className="text-white">Alien Fauna:</strong> Up to 56 active animals across 5 species — Void-Hare, Gloom-Boar, Rime-Prowler, Mire-Drake, and Canopy Spore-Walker. Wounded or spooked animals sprint and flee.</li>
                        <li><strong className="text-white">Trails &amp; Zones:</strong> Follow footprints, scat, and blood trails. Press <kbd className="rounded bg-slate-800 px-1 text-cyan-200">F</kbd> to pin a trail and discover Feed, Drink, and Sleep Need Zones.</li>
                        <li><strong className="text-white">Stances &amp; Cover:</strong> Toggle Crouch (<kbd className="rounded bg-slate-800 px-1 text-cyan-200">C</kbd>) or Prone (<kbd className="rounded bg-slate-800 px-1 text-cyan-200">Z</kbd>) to cut noise and optic sway. Watch the wind indicator so animals don&apos;t catch your scent.</li>
                        <li><strong className="text-white">Ghillie Cloak (Clothing):</strong> Toggle stealth clothing on/off directly inside your Inventory (only 1 clothing item active at a time).</li>
                        <li><strong className="text-white">Portable Tree Stands:</strong> Buy in the Shop, attach to giant mushroom tree trunks, climb with <kbd className="rounded bg-slate-800 px-1 text-cyan-200">E</kbd>, drop down with <kbd className="rounded bg-slate-800 px-1 text-cyan-200">Space</kbd>, and pack with <kbd className="rounded bg-slate-800 px-1 text-cyan-200">G</kbd>.</li>
                      </ul>
                    </div>

                    {/* Hover Bike */}
                    <div className="rounded-xl border border-sky-400/30 bg-slate-950/70 p-4 space-y-2.5">
                      <h3 className="text-sm font-extrabold uppercase tracking-wider text-sky-300">
                        Tactical Hover Bike
                      </h3>
                      <ul className="space-y-1.5 text-xs leading-relaxed text-slate-300">
                        <li><strong className="text-white">Speed:</strong> Cruises at <strong>23 m/s</strong> (~2.5× sprint speed) to reach distant hunting grounds and discover new camps quickly.</li>
                        <li><strong className="text-white">Mount / Dismount:</strong> Look at the hover bike and press <kbd className="rounded bg-slate-800 px-1 text-cyan-200">E</kbd> (Xbox <kbd className="rounded bg-slate-800 px-1 text-cyan-200">X</kbd>).</li>
                        <li><strong className="text-white">Live Handlebar Radar Map:</strong> High-detail 512×256 top-down terrain map with contours, shoreline, tent pins, and North compass orbiting the rim.</li>
                        <li><strong className="text-white">Map Zoom:</strong> Press <kbd className="rounded bg-slate-800 px-1 text-cyan-200">+</kbd> / <kbd className="rounded bg-slate-800 px-1 text-cyan-200">-</kbd> (Xbox <kbd className="rounded bg-slate-800 px-1 text-cyan-200">LB</kbd> / <kbd className="rounded bg-slate-800 px-1 text-cyan-200">RB</kbd>) to zoom across 7 range levels from 60m to 900m.</li>
                        <li><strong className="text-white">Digital Dash:</strong> Live <strong className="text-cyan-200">KM/H</strong> speedometer and throttle bar sit right below the map screen.</li>
                      </ul>
                    </div>

                    {/* Digitizer Tool */}
                    <div className="rounded-xl border border-cyan-400/35 bg-slate-950/70 p-4 space-y-2.5">
                      <h3 className="text-sm font-extrabold uppercase tracking-wider text-cyan-300">
                        The Digitizer Tool (Camp Builder)
                      </h3>
                      <ul className="space-y-1.5 text-xs leading-relaxed text-slate-300">
                        <li><strong className="text-white">Equip / Holster:</strong> Press <kbd className="rounded bg-slate-800 px-1 text-cyan-200">J</kbd> (remappable in Settings). Aims a 4-prong cyan gravity emitter at camp props.</li>
                        <li><strong className="text-white">Grab &amp; Place:</strong> Aim at any camp object and press <kbd className="rounded bg-slate-800 px-1 text-cyan-200">LMB</kbd> or <kbd className="rounded bg-slate-800 px-1 text-cyan-200">F</kbd>. Press again to drop at terrain height.</li>
                        <li><strong className="text-white">Rotate:</strong> Press <kbd className="rounded bg-slate-800 px-1 text-cyan-200">Q</kbd> / <kbd className="rounded bg-slate-800 px-1 text-cyan-200">E</kbd> while holding a prop to rotate in 15° steps.</li>
                        <li><strong className="text-white">Digital Inventory:</strong> Press <kbd className="rounded bg-slate-800 px-1 text-cyan-200">R</kbd> to store a targeted/held prop inside the tool. Press <kbd className="rounded bg-slate-800 px-1 text-cyan-200">U</kbd> to open the Digital Inventory (or <kbd className="rounded bg-slate-800 px-1 text-cyan-200">1–9</kbd> to quick-deploy).</li>
                        <li><strong className="text-white">Fence &amp; Tent Rules:</strong> All props must be placed <strong>inside the perimeter fence</strong> (emerald outline = valid, coral red = invalid &amp; snaps back). The <strong>Outpost Tent</strong> can be moved but <strong>cannot be stored</strong>.</li>
                      </ul>
                    </div>
                  </div>

                  {/* Interactable Objects & Camps */}
                  <div className="rounded-xl border border-indigo-400/30 bg-slate-950/70 p-4">
                    <h3 className="mb-3 text-sm font-extrabold uppercase tracking-wider text-indigo-300">
                      Outpost Camps &amp; Interactable Objects
                    </h3>
                    <div className="grid grid-cols-1 gap-2.5 text-xs sm:grid-cols-2 lg:grid-cols-3">
                      <div className="rounded-lg border border-slate-700/70 bg-slate-900/60 p-3">
                        <div className="font-bold text-cyan-200">Outpost Tent &amp; Door Flap</div>
                        <p className="mt-1 text-slate-400">Open/close the roll-up doorway with <kbd className="rounded bg-slate-800 px-1 text-slate-200">E</kbd>. Movable with the Digitizer (non-storable).</p>
                      </div>
                      <div className="rounded-lg border border-slate-700/70 bg-slate-900/60 p-3">
                        <div className="font-bold text-cyan-200">Tactical Camp Cot</div>
                        <p className="mt-1 text-slate-400">Carbon-rail folding bed inside the tent. Movable &amp; storable via the Digitizer.</p>
                      </div>
                      <div className="rounded-lg border border-slate-700/70 bg-slate-900/60 p-3">
                        <div className="font-bold text-cyan-200">Field Desk &amp; Lava Lamp</div>
                        <p className="mt-1 text-slate-400">Folding desk with live telemetry screen and a functional animated cyan-violet metaball lava lamp.</p>
                      </div>
                      <div className="rounded-lg border border-slate-700/70 bg-slate-900/60 p-3">
                        <div className="font-bold text-cyan-200">Campfire &amp; Rest Menu</div>
                        <p className="mt-1 text-slate-400">Press <kbd className="rounded bg-slate-800 px-1 text-slate-200">R</kbd> near camp to advance time of day and restock.</p>
                      </div>
                      <div className="rounded-lg border border-slate-700/70 bg-slate-900/60 p-3">
                        <div className="font-bold text-cyan-200">Camp Chair &amp; Cooler</div>
                        <p className="mt-1 text-slate-400">Look at the tactical camp chair and press <kbd className="rounded bg-slate-800 px-1 text-slate-200">E</kbd> to sit down or stand back up.</p>
                      </div>
                      <div className="rounded-lg border border-slate-700/70 bg-slate-900/60 p-3">
                        <div className="font-bold text-cyan-200">Weapon Rack &amp; Supply Crates</div>
                        <p className="mt-1 text-slate-400">Armory display rack with rifles/pistols/cases and armored military crates. All rearrangeable with the Digitizer.</p>
                      </div>
                      <div className="rounded-lg border border-slate-700/70 bg-slate-900/60 p-3">
                        <div className="font-bold text-cyan-200">Map Table, Radar &amp; Floodlights</div>
                        <p className="mt-1 text-slate-400">Holographic terrain table, satellite comms relay, and twin quad-LED tripod floodlight towers.</p>
                      </div>
                      <div className="rounded-lg border border-slate-700/70 bg-slate-900/60 p-3">
                        <div className="font-bold text-cyan-200">Perimeter Energy Fence</div>
                        <p className="mt-1 text-slate-400">Vault right over the barrier by pressing <kbd className="rounded bg-slate-800 px-1 text-slate-200">Space</kbd>. Defines the valid Digitizer placement zone.</p>
                      </div>
                      <div className="rounded-lg border border-slate-700/70 bg-slate-900/60 p-3">
                        <div className="font-bold text-cyan-200">6 Discoverable Field Camps</div>
                        <p className="mt-1 text-slate-400">Walk within 32m of hidden outpost tents across the reserve to unlock them. Click any discovered tent icon on the Map (<kbd className="rounded bg-slate-800 px-1 text-slate-200">M</kbd>) to fast travel.</p>
                      </div>
                    </div>
                  </div>

                  {/* Quick Menus & Controls Footer */}
                  <div className="rounded-xl border border-slate-700/70 bg-slate-950/65 p-4 text-xs text-slate-300">
                    <h3 className="mb-2 text-xs font-extrabold uppercase tracking-wider text-slate-200">
                      Quick Menu &amp; Save Controls
                    </h3>
                    <div className="flex flex-wrap gap-x-5 gap-y-2">
                      <span><kbd className="rounded bg-slate-800 px-1.5 py-0.5 text-cyan-200">Tab / I</kbd> Inventory &amp; Map</span>
                      <span><kbd className="rounded bg-slate-800 px-1.5 py-0.5 text-cyan-200">M</kbd> World Map (Fast Travel)</span>
                      <span><kbd className="rounded bg-slate-800 px-1.5 py-0.5 text-cyan-200">B</kbd> Shop Catalog</span>
                      <span><kbd className="rounded bg-slate-800 px-1.5 py-0.5 text-cyan-200">P</kbd> Perks (at camp)</span>
                      <span><kbd className="rounded bg-slate-800 px-1.5 py-0.5 text-cyan-200">O</kbd> Settings &amp; Resolution Scale</span>
                      <span><kbd className="rounded bg-slate-800 px-1.5 py-0.5 text-cyan-200">ESC</kbd> Pause / Manual Save &amp; Load</span>
                    </div>
                  </div>
                </div>
              )}

              {currentTab === 'exit' && (
                <div className="mx-auto max-w-lg space-y-4 rounded-xl border border-rose-500/35 bg-slate-950/70 p-6 text-center">
                  <h2 className="text-xl font-bold text-white">
                    Exit Expedition
                  </h2>
                  <p className="text-xs text-slate-400">
                    {inReserve
                      ? 'Return to the reserve selection menu or close your current hunting session.'
                      : 'End your current session and close Xeno Safari.'}
                  </p>
                  <div className="flex flex-col gap-3 pt-2">
                    {inReserve && (
                      <button
                        onClick={handleReturnToMainMenu}
                        className="w-full rounded-xl border border-cyan-500/40 bg-slate-800 py-3 text-xs font-bold text-cyan-200 hover:bg-slate-700"
                      >
                        Leave Reserve (Return to Maps Tab)
                      </button>
                    )}
                    <button
                      onClick={() => void handleExitGame()}
                      className="w-full rounded-xl bg-rose-600 py-3 text-sm font-extrabold text-white hover:bg-rose-500"
                    >
                      Exit Game
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Outpost Rest Modal */}
      {hud && restOpen && (
        <RestModal
          hud={hud}
          onClose={enterOrResumeMap}
          onRestToHour={(hour: number) => engineRef.current?.restToHour(hour)}
          onOpenShop={() => {
            setRestOpen(false);
            setMenuOpen(true);
            setActiveTab('shop');
          }}
        />
      )}

      {/* Trophy Harvest Modal — dismissible via Interact key, Enter, Escape, or Click */}
      {harvestReport && (
        <HarvestModal
          report={harvestReport}
          interactKeyLabel={formatKeyCode(settings.keybindings.interact)}
          interactKeyCode={settings.keybindings.interact}
          onCollect={() => {
            engineRef.current?.collectHarvest(harvestReport);
            setHarvestReport(null);
            engineRef.current?.requestPointerLock();
          }}
        />
      )}

      {/* Cross-Device Short Save Code Modal (with Xbox / Console Pseudo-Keyboard) */}
      <SaveCodeModal
        open={saveCodeModal.open}
        initialTab={saveCodeModal.tab}
        onClose={() => setSaveCodeModal((prev) => ({ ...prev, open: false }))}
        onExportSaveJson={() => engineRef.current?.getSaveDataJson() ?? null}
        onImportSaveData={(data) => {
          const ok = engineRef.current?.applySaveData(data) ?? false;
          if (ok) {
            const summary = engineRef.current?.getSaveSummary() ?? null;
            setSaveSummary(summary);
          }
          return ok;
        }}
      />
    </div>
  );
}
