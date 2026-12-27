'use client';

import React, { useEffect, useRef, useState } from 'react';
import { HuntingGameEngine } from '@/lib/game/engine';
import {
  AmmoTypeId,
  EquipmentId,
  GameSettings,
  HarvestReport,
  HUDState,
  PerkId,
  WeaponId,
} from '@/lib/game/types';
import {
  HarvestModal,
  InventoryModal,
  PerksModal,
  RestModal,
  SettingsModal,
  ShopModal,
} from './GameModals';
import { HUD } from './HUD';

type MenuTab = 'maps' | 'shop' | 'perks' | 'inventory' | 'settings' | 'exit';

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
  const [exitedGame, setExitedGame] = useState(false);
  const [restOpen, setRestOpen] = useState(false);
  const [harvestReport, setHarvestReport] = useState<HarvestReport | null>(null);
  const [settings, setSettings] = useState<GameSettings>({
    resolutionPreset: 'native',
    cameraSensitivity: 1.0,
  });
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    if (exitedGame) return;
    const el = containerRef.current;
    if (!el) return;

    const engine = new HuntingGameEngine(el, {
      onHudUpdate: (nextHud) => setHud(nextHud),
      onHarvestOpened: (report) => setHarvestReport(report),
      onOpenMenu: (menu) => {
        if (!menu) return;
        if (menu === 'rest') {
          setRestOpen(true);
        } else {
          setRestOpen(false);
          setActiveTab(menu);
        }
      },
    });
    engineRef.current = engine;
    setSettings(engine.getSettings());

    const onFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);

    return () => {
      document.removeEventListener('fullscreenchange', onFullscreenChange);
      engine.dispose();
      engineRef.current = null;
    };
  }, [exitedGame]);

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

  const enterOrResumeMap = () => {
    setRestOpen(false);
    setInReserve(true);
    setActiveTab('maps');
    engineRef.current?.requestPointerLock();
  };

  const handleReturnToMainMenu = () => {
    engineRef.current?.releasePointerLock();
    setRestOpen(false);
    setInReserve(false);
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
    setInReserve(false);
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
            XENO-RESERVE CLOSED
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

  const showMenu = (!hud || !hud.isLocked) && !restOpen && !harvestReport;
  const tabs: { id: MenuTab; label: string; badge?: string }[] = [
    { id: 'maps', label: 'Maps' },
    { id: 'shop', label: 'Shop', badge: hud ? `${hud.credits}₡` : undefined },
    {
      id: 'perks',
      label: 'Perks',
      badge: hud && hud.perkPoints > 0 ? `${hud.perkPoints}` : undefined,
    },
    { id: 'inventory', label: 'Inventory' },
    { id: 'settings', label: 'Settings' },
    { id: 'exit', label: 'Exit Game' },
  ];

  const selectedMap =
    RESERVE_MAPS.find((m) => m.id === selectedMapId) ?? RESERVE_MAPS[0];

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-slate-950">
      {/* 3D WebGL Viewport */}
      <div ref={containerRef} className="h-full w-full" />

      {/* Live Hunting HUD */}
      {hud && hud.isLocked && <HUD hud={hud} />}

      {/* Clean Tabbed Main Menu & Pause Hub */}
      {showMenu && (
        <div className="fixed inset-0 z-20 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm">
          <div className="relative flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-cyan-400/35 bg-[#091521]/92 text-slate-100 shadow-[0_0_65px_rgba(34,211,238,0.2)]">
            {/* Glowing Sci-Fi Corner Brackets */}
            <span className="pointer-events-none absolute left-0 top-0 h-5 w-5 rounded-tl-2xl border-l-2 border-t-2 border-cyan-300/90" />
            <span className="pointer-events-none absolute right-0 top-0 h-5 w-5 rounded-tr-2xl border-r-2 border-t-2 border-cyan-300/90" />
            <span className="pointer-events-none absolute bottom-0 left-0 h-5 w-5 rounded-bl-2xl border-b-2 border-l-2 border-cyan-300/90" />
            <span className="pointer-events-none absolute bottom-0 right-0 h-5 w-5 rounded-br-2xl border-b-2 border-r-2 border-cyan-300/90" />

            {/* Top Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-cyan-500/20 bg-slate-950/45 px-7 py-4">
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-[0.22em] text-cyan-200/75">
                  Pandora-Inspired Exobiology Hunting Sim
                </div>
                <h1 className="mt-0.5 text-2xl font-extrabold tracking-wide text-cyan-200 drop-shadow-[0_0_14px_rgba(34,211,238,0.35)]">
                  XENO-RESERVE: CALL OF THE CANOPY
                </h1>
              </div>

              <div className="flex items-center gap-2.5">
                {hud && (
                  <>
                    <span className="rounded-lg border border-amber-400/50 bg-amber-950/40 px-3.5 py-1.5 text-xs font-bold text-amber-300 shadow-[0_0_12px_rgba(251,191,36,0.12)]">
                      {hud.credits} ₡
                    </span>
                    <span className="rounded-lg border border-slate-600/80 bg-slate-900/80 px-3.5 py-1.5 text-xs font-semibold text-slate-200">
                      {hud.perkPoints} Perk Pts
                    </span>
                  </>
                )}
                <button
                  onClick={enterOrResumeMap}
                  className="rounded-lg border border-cyan-300/80 bg-cyan-500/20 px-4 py-1.5 text-xs font-extrabold text-cyan-100 shadow-[0_0_18px_rgba(34,211,238,0.35)] transition hover:bg-cyan-400 hover:text-slate-950"
                >
                  {inReserve ? 'Resume Hunt' : 'Enter Reserve'}
                </button>
              </div>
            </div>

            {/* Navigation Tabs with Glowing Bracket Active Pill */}
            <div className="flex flex-wrap items-center gap-2 border-b border-cyan-500/20 bg-slate-950/30 px-7 py-3">
              {tabs.map((tab) => {
                const isActive = activeTab === tab.id;
                const isExit = tab.id === 'exit';
                return (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    className={`relative flex items-center gap-2 rounded-lg px-4 py-1.5 text-xs font-bold transition ${
                      isActive
                        ? isExit
                          ? 'border border-rose-400/80 bg-rose-950/60 text-rose-200 shadow-[0_0_16px_rgba(244,63,94,0.28)]'
                          : 'border border-cyan-300/85 bg-cyan-500/20 text-cyan-100 shadow-[0_0_18px_rgba(34,211,238,0.3)]'
                        : isExit
                          ? 'border border-transparent text-rose-400 hover:bg-rose-950/40 hover:text-rose-200'
                          : 'border border-transparent text-slate-300 hover:bg-slate-800/60 hover:text-white'
                    }`}
                  >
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
              {activeTab === 'maps' && (
                <div className="space-y-5">
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    {RESERVE_MAPS.map((map) => {
                      const isSelected = selectedMapId === map.id;
                      return (
                        <button
                          key={map.id}
                          disabled={!map.available}
                          onClick={() => setSelectedMapId(map.id)}
                          className={`rounded-xl border p-4 text-left transition ${
                            !map.available
                              ? 'cursor-not-allowed border-slate-800 bg-slate-950/35 opacity-55'
                              : isSelected
                                ? 'border-cyan-400 bg-cyan-950/40 shadow-[0_0_24px_rgba(34,211,238,0.12)]'
                                : 'border-slate-700 bg-slate-950/60 hover:border-slate-500'
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-base font-extrabold text-white">
                              {map.name}
                            </span>
                            <span
                              className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                                map.available
                                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                                  : 'bg-slate-800 text-slate-400'
                              }`}
                            >
                              {map.available ? 'Available' : 'Locked'}
                            </span>
                          </div>
                          <div className="mt-0.5 text-xs text-cyan-300">
                            {map.subtitle}
                          </div>
                          <p className="mt-2 text-xs text-slate-300">
                            {map.description}
                          </p>
                        </button>
                      );
                    })}
                  </div>

                  {/* Selected Map Details + Deploy CTA */}
                  <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4">
                    <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
                      <div className="space-y-1 text-xs">
                        <div className="font-bold text-cyan-300">
                          Selected Reserve: {selectedMap.name}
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
                        className="shrink-0 rounded-xl bg-cyan-400 px-7 py-3 text-sm font-extrabold text-slate-950 shadow-lg transition hover:bg-cyan-300"
                      >
                        {inReserve
                          ? 'Resume Expedition'
                          : 'Enter Luminous Canopy Valley'}
                      </button>
                    </div>
                  </div>

                  {/* Concise Controls Reference */}
                  <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-800/80 bg-slate-950/50 p-4 text-xs">
                    <div>
                      <div className="font-bold text-cyan-300">
                        Movement, Swimming & Stealth
                      </div>
                      <ul className="mt-1 space-y-0.5 text-slate-300">
                        <li>
                          <span className="font-mono text-white">WASD</span> Move / Swim •{' '}
                          <span className="font-mono text-white">Shift</span> Sprint
                        </li>
                        <li>
                          <span className="font-mono text-white">C</span> Crouch •{' '}
                          <span className="font-mono text-white">Z/X</span> Prone •{' '}
                          <span className="font-mono text-white">Space</span> Jump
                        </li>
                      </ul>
                    </div>
                    <div>
                      <div className="font-bold text-amber-300">
                        Hunting, Stands & Tracking
                      </div>
                      <ul className="mt-1 space-y-0.5 text-slate-300">
                        <li>
                          <span className="font-mono text-white">LMB / RMB</span> Fire / Scope •{' '}
                          <span className="font-mono text-white">E</span> Inspect / Harvest / Stand
                        </li>
                        <li>
                          <span className="font-mono text-white">F</span> Pin Trail •{' '}
                          <span className="font-mono text-white">G</span> Pack Stand •{' '}
                          <span className="font-mono text-white">R</span> Camp Rest
                        </li>
                      </ul>
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'shop' && hud && (
                <ShopModal
                  hud={hud}
                  embedded
                  onClose={enterOrResumeMap}
                  onBuyWeapon={(id: WeaponId) => engineRef.current?.buyWeapon(id)}
                  onSelectWeapon={(id: WeaponId | null) =>
                    engineRef.current?.selectWeapon(id)
                  }
                  onBuyAmmo={(id: AmmoTypeId) => engineRef.current?.buyAmmo(id)}
                  onBuyEquipment={(id: EquipmentId) =>
                    engineRef.current?.buyEquipment(id)
                  }
                  onOpenInventory={() => setActiveTab('inventory')}
                />
              )}

              {activeTab === 'perks' && hud && (
                <PerksModal
                  hud={hud}
                  embedded
                  onClose={enterOrResumeMap}
                  onUpgradePerk={(id: PerkId) =>
                    engineRef.current?.upgradePerk(id)
                  }
                />
              )}

              {activeTab === 'inventory' && hud && (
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
                />
              )}

              {activeTab === 'settings' && (
                <SettingsModal
                  settings={settings}
                  isFullscreen={isFullscreen}
                  embedded
                  onUpdateSettings={handleUpdateSettings}
                  onToggleFullscreen={() => void handleToggleFullscreen()}
                  onClose={enterOrResumeMap}
                />
              )}

              {activeTab === 'exit' && (
                <div className="mx-auto max-w-lg space-y-4 rounded-xl border border-rose-500/35 bg-slate-950/70 p-6 text-center">
                  <h2 className="text-xl font-bold text-white">
                    Exit Expedition
                  </h2>
                  <p className="text-xs text-slate-400">
                    {inReserve
                      ? 'Return to the reserve selection menu or close your current hunting session.'
                      : 'End your current session and close Xeno-Reserve.'}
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
            setActiveTab('shop');
          }}
        />
      )}

      {/* Trophy Harvest Modal */}
      {harvestReport && (
        <HarvestModal
          report={harvestReport}
          onCollect={() => {
            engineRef.current?.collectHarvest(harvestReport);
            setHarvestReport(null);
            engineRef.current?.requestPointerLock();
          }}
        />
      )}
    </div>
  );
}
