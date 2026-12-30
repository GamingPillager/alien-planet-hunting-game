'use client';

import React, { useEffect, useState } from 'react';
import {
  AMMO_DEFS,
  ATTACHMENT_DEFS,
  EQUIPMENT_DEFS,
  getEffectiveWeaponStats,
  PERK_DEFS,
  SPECIES_CONFIGS,
  TOOLBAR_ITEM_META,
  WEAPON_ATTACHMENT_SLOTS,
  WEAPON_DEFS,
} from '@/lib/game/config';
import { getScheduledActivity } from '@/lib/game/animals';
import {
  AmmoTypeId,
  AttachmentId,
  AttachmentSlot,
  AudioSettings,
  CROSSHAIR_OPTIONS,
  DEFAULT_AUDIO_SETTINGS,
  DEFAULT_KEYBINDINGS,
  EquipmentId,
  formatKeyCode,
  GameSettings,
  HarvestReport,
  HUDState,
  KEYBIND_CATEGORIES,
  KeybindAction,
  LETHALITY_DISPLAY_NAMES,
  ORGAN_DISPLAY_NAMES,
  PerkId,
  ResolutionPreset,
  SCOPE_RETICLE_OPTIONS,
  SpeciesId,
  ToolbarItemId,
  WeaponId,
} from '@/lib/game/types';
import {
  CLEAN_DEFAULT_GAMEPAD_BINDINGS,
  formatXboxButton,
  GAMEPAD_ACTION_CATEGORIES,
  GamepadAction,
  getFirstConnectedGamepad,
  isGamepadButtonDown,
} from '@/lib/game/gamepad';
import { CrosshairSvg, ScopeReticleSvg } from './CrosshairGraphic';
import { HarvestXray3D } from './HarvestXray3D';
import {
  AmmoIllustration,
  EquipmentIllustration,
  ToolbarItemIcon,
  WeaponIllustration,
} from './WeaponIcons';

interface ModalProps {
  hud: HUDState;
  onClose: () => void;
  embedded?: boolean;
}

export function ShopModal({
  hud,
  onClose,
  embedded = false,
  canPurchase = false,
  onBuyWeapon,
  onSelectWeapon,
  onBuyAmmo,
  onBuyEquipment,
  onBuyAttachment,
  onOpenInventory,
}: ModalProps & {
  canPurchase?: boolean;
  onBuyWeapon: (id: WeaponId) => void;
  onSelectWeapon: (id: WeaponId | null) => void;
  onBuyAmmo: (id: AmmoTypeId) => void;
  onBuyEquipment: (id: EquipmentId) => void;
  onBuyAttachment: (id: AttachmentId) => void;
  onOpenInventory: () => void;
}) {
  const weapons = Object.values(WEAPON_DEFS).filter((w) => w.category !== 'optic');
  const ammos = Object.values(AMMO_DEFS);
  const equipment = Object.values(EQUIPMENT_DEFS);
  const attachments = Object.values(ATTACHMENT_DEFS);
  const [shopTab, setShopTab] = useState<'weapons' | 'ammo' | 'equipment' | 'attachments'>('weapons');

  const body = (
    <>
      {!embedded && (
        <div className="mb-4 flex items-center justify-between border-b border-slate-700 pb-3">
          <div>
            <h2 className="text-xl font-bold text-cyan-300">
              Expedition Armory & Supply
            </h2>
            <p className="text-xs text-slate-400">
              Browse weapons, ammunition prices, and deployable tree stands. Purchases require visiting Outpost Camp.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <span className="rounded-lg border border-amber-400/50 bg-amber-950/60 px-3 py-1 text-sm font-bold text-amber-300">
              {hud.credits} ₡
            </span>
            <button
              onClick={onOpenInventory}
              className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-600"
            >
              Inventory [I]
            </button>
            <button
              onClick={onClose}
              className="rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-semibold hover:bg-slate-700"
            >
              Resume Hunt
            </button>
          </div>
        </div>
      )}

      {!canPurchase && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-400/40 bg-amber-950/35 px-4 py-2.5 text-xs text-amber-200">
          <span>
            <span className="font-bold uppercase tracking-wider text-amber-300">Catalog Preview:</span>{' '}
            You can inspect all equipment &amp; prices anywhere. Return near Outpost Camp to purchase items.
          </span>
          <span className="rounded bg-amber-500/20 px-2 py-0.5 font-mono text-[11px] font-bold text-amber-200">
            Credits: {hud.credits} ₡
          </span>
        </div>
      )}

      {/* Category Tabs */}
      <div className="mb-4 flex flex-wrap gap-2 border-b border-slate-700/70 pb-3">
        {[
          { id: 'weapons' as const, label: 'Weapons', count: weapons.length },
          { id: 'ammo' as const, label: 'Ammo & Arrows', count: ammos.length },
          { id: 'equipment' as const, label: 'Equipment', count: equipment.length },
          { id: 'attachments' as const, label: 'Scopes & Attachments', count: attachments.length },
        ].map((t) => {
          const active = shopTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setShopTab(t.id)}
              className={`flex items-center gap-2 rounded-lg border px-3.5 py-1.5 font-mono text-xs font-bold uppercase tracking-wider transition ${
                active
                  ? 'border-cyan-300 bg-cyan-500/25 text-white shadow-[0_0_14px_rgba(34,211,238,0.22)]'
                  : 'border-slate-700 bg-slate-900/65 text-slate-300 hover:border-slate-500 hover:text-white'
              }`}
            >
              <span>{t.label}</span>
              <span className="rounded bg-slate-950/70 px-1.5 py-px text-[10px] text-cyan-300">
                {t.count}
              </span>
            </button>
          );
        })}
      </div>

        {shopTab === 'weapons' && (
          <>
        <h3 className="mb-2.5 flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-cyan-200/80">
          <span className="h-1.5 w-1.5 rounded-full bg-cyan-400" />
          Weapons
        </h3>
        <div className="mb-6 grid grid-cols-1 gap-3.5 md:grid-cols-2">
          {weapons.map((w) => {
            const owned = hud.ownedWeapons.includes(w.id);
            const equipped = hud.activeWeaponId === w.id;
            const dmgPct = Math.min(100, Math.round((w.baseDamage / 80) * 100));
            const bleedPct = Math.min(100, Math.round((w.baseBleed / 14) * 100));
            const noisePct = Math.min(100, Math.round((w.soundRadius / 200) * 100));

            return (
              <div
                key={w.id}
                className={`flex flex-col justify-between rounded-xl border p-4 transition ${
                  equipped
                    ? 'border-cyan-400/80 bg-cyan-950/30 shadow-[0_0_24px_rgba(34,211,238,0.16)]'
                    : 'border-slate-700/80 bg-slate-950/65 hover:border-slate-500/80'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="text-base font-bold text-white">{w.name}</div>
                    <p className="mt-1 text-xs leading-relaxed text-slate-300/85">
                      {w.description}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-cyan-300/85">
                      {w.category}
                    </span>
                    <WeaponIllustration weaponId={w.id} className="mt-1 h-14 w-32" />
                  </div>
                </div>

                {/* Stat Bars matching concept */}
                <div className="my-3 grid grid-cols-3 gap-3 text-[11px]">
                  <div>
                    <div className="text-slate-300">
                      DMG: <span className="font-semibold text-white">{w.baseDamage}</span>
                    </div>
                    <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-slate-800">
                      <div className="h-full bg-cyan-400" style={{ width: `${dmgPct}%` }} />
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-300">
                      Bleed: <span className="font-semibold text-white">{w.baseBleed}/s</span>
                    </div>
                    <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-slate-800">
                      <div className="h-full bg-emerald-400" style={{ width: `${bleedPct}%` }} />
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-300">
                      Noise: <span className="font-semibold text-white">{w.soundRadius}m</span>
                    </div>
                    <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-slate-800">
                      <div className="h-full bg-amber-400" style={{ width: `${noisePct}%` }} />
                    </div>
                  </div>
                </div>

                <div>
                  {owned ? (
                    <button
                      onClick={() => onSelectWeapon(equipped ? null : w.id)}
                      className={`w-full rounded-lg py-2 text-xs font-bold transition ${
                        equipped
                          ? 'bg-cyan-400 text-slate-950 shadow-[0_0_16px_rgba(34,211,238,0.35)] hover:bg-cyan-300'
                          : 'border border-slate-600/80 bg-slate-800/85 text-cyan-200 hover:bg-slate-700'
                      }`}
                    >
                      {equipped ? 'Equipped (Click to Unequip)' : 'Equip Weapon'}
                    </button>
                  ) : (
                    <button
                      disabled={!canPurchase || hud.credits < w.price}
                      onClick={() => onBuyWeapon(w.id)}
                      className="w-full rounded-lg border border-amber-400/35 bg-amber-950/55 py-2 text-xs font-bold text-amber-200 transition hover:bg-amber-500 hover:text-slate-950 disabled:cursor-not-allowed disabled:border-slate-800 disabled:bg-slate-900/60 disabled:text-slate-500 disabled:hover:bg-slate-900/60 disabled:hover:text-slate-500"
                    >
                      {canPurchase ? `Buy for ${w.price} ₡` : `${w.price} ₡ (Camp Only)`}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
          </>
        )}

        {shopTab === 'ammo' && (
          <>
        <h3 className="mb-2.5 flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-cyan-200/80">
          <span className="h-1.5 w-1.5 rounded-full bg-cyan-400" />
          Ammunition & Arrows
        </h3>
        <div className="mb-6 grid grid-cols-1 gap-3 md:grid-cols-2">
          {ammos.map((a) => (
            <div
              key={a.id}
              className="flex items-center justify-between gap-3 rounded-xl border border-slate-700/80 bg-slate-950/65 p-3.5"
            >
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border border-slate-700/80 bg-slate-900/80">
                <AmmoIllustration ammoId={a.id} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-bold text-white">{a.name}</div>
                <div className="text-[11px] text-slate-400">{a.description}</div>
                <div className="mt-1 text-[11px] text-cyan-300">
                  In Reserve: {hud.ammoReserve[a.id]} | Pen: {a.penetration}x
                </div>
              </div>
              <button
                disabled={!canPurchase || hud.credits < a.cost}
                onClick={() => onBuyAmmo(a.id)}
                className="shrink-0 rounded-lg border border-emerald-400/50 bg-emerald-600/85 px-3.5 py-2 text-xs font-bold text-white shadow hover:bg-emerald-500 disabled:cursor-not-allowed disabled:border-slate-800 disabled:bg-slate-800 disabled:text-slate-500"
              >
                {canPurchase ? `+${a.packSize} (${a.cost}₡)` : `+${a.packSize} • ${a.cost}₡ (Camp)`}
              </button>
            </div>
          ))}
        </div>
          </>
        )}

        {shopTab === 'equipment' && (
          <>
        <h3 className="mb-2.5 flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-cyan-200/80">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
          Hunting Equipment & Stands
        </h3>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {equipment.map((eq) => {
            const inBag = hud.ownedEquipment[eq.id] || 0;
            const deployed = eq.id === 'tree_stand' ? hud.deployedStandCount : 0;
            const totalOwned = inBag + deployed;
            const maxed = totalOwned >= eq.maxOwned;
            const equipped = hud.equippedEquipment[eq.id];
            return (
              <div
                key={eq.id}
                className="flex flex-col justify-between rounded-xl border border-emerald-500/30 bg-slate-950/65 p-3.5"
              >
                <div className="flex items-start gap-3">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border border-slate-700/80 bg-slate-900/80">
                    <EquipmentIllustration eqId={eq.id} />
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-white">{eq.name}</span>
                      <span className="text-[11px] uppercase text-emerald-300">
                        {totalOwned} / {eq.maxOwned}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-400">{eq.description}</p>
                    {eq.id === 'tree_stand' && deployed > 0 && (
                      <div className="mt-1 text-[11px] text-cyan-300">
                        In Bag: {inBag} • Deployed: {deployed}
                      </div>
                    )}
                  </div>
                </div>
                <div className="mt-3">
                  {maxed ? (
                    <div className="w-full rounded-lg bg-slate-800 py-1.5 text-center text-xs font-semibold text-emerald-300">
                      {equipped ? 'Max Owned (Equipped in Inventory)' : 'Max Owned (Manage in Inventory)'}
                    </div>
                  ) : (
                    <button
                      disabled={!canPurchase || hud.credits < eq.price}
                      onClick={() => onBuyEquipment(eq.id)}
                      className="w-full rounded-lg border border-amber-400/35 bg-amber-950/55 py-1.5 text-xs font-bold text-amber-200 hover:bg-amber-500 hover:text-slate-950 disabled:cursor-not-allowed disabled:border-slate-800 disabled:bg-slate-900/60 disabled:text-slate-500 disabled:hover:bg-slate-900/60 disabled:hover:text-slate-500"
                    >
                      {canPurchase ? `Buy for ${eq.price} ₡` : `${eq.price} ₡ (Camp Only)`}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
          </>
        )}

        {shopTab === 'attachments' && (
          <>
        <h3 className="mb-2.5 flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-cyan-200/80">
          <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
          Weapon Attachments (Scopes, Barrels &amp; Magazines)
        </h3>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {attachments.map((att) => {
            const owned = hud.ownedAttachments.includes(att.id);
            const compatNames = att.compatibleWeapons
              .map((wid) => WEAPON_DEFS[wid].name.split(' ')[0])
              .join(', ');
            return (
              <div
                key={att.id}
                className={`flex flex-col justify-between rounded-xl border p-3.5 ${
                  owned
                    ? 'border-cyan-500/45 bg-cyan-950/20'
                    : 'border-slate-700/80 bg-slate-950/65'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-white">{att.name}</span>
                    <span className="rounded bg-slate-800 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-300">
                      {att.slot}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-400">{att.description}</p>
                  <div className="mt-1.5 text-[11px] text-cyan-300">
                    {att.statSummary}
                  </div>
                  <div className="mt-0.5 text-[10px] text-slate-400">
                    Fits: {compatNames}
                  </div>
                </div>
                <div className="mt-3">
                  {owned ? (
                    <div className="w-full rounded-lg bg-slate-800 py-1.5 text-center text-xs font-semibold text-emerald-300">
                      Owned (Equip/Remove in Inventory [I])
                    </div>
                  ) : (
                    <button
                      disabled={!canPurchase || hud.credits < att.price}
                      onClick={() => onBuyAttachment(att.id)}
                      className="w-full rounded-lg border border-amber-400/35 bg-amber-950/55 py-1.5 text-xs font-bold text-amber-200 hover:bg-amber-500 hover:text-slate-950 disabled:cursor-not-allowed disabled:border-slate-800 disabled:bg-slate-900/60 disabled:text-slate-500 disabled:hover:bg-slate-900/60 disabled:hover:text-slate-500"
                    >
                      {canPurchase ? `Buy for ${att.price} ₡` : `${att.price} ₡ (Camp Only)`}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
          </>
        )}
    </>
  );

  if (embedded) return body;
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-md">
      <div className="max-h-[88vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-cyan-500/40 bg-slate-900 p-6 text-slate-100 shadow-2xl">
        {body}
      </div>
    </div>
  );
}

function describeAnnularWedge(
  cx: number,
  cy: number,
  rIn: number,
  rOut: number,
  startAngle: number,
  endAngle: number
): string {
  const x1 = cx + Math.cos(startAngle) * rOut;
  const y1 = cy + Math.sin(startAngle) * rOut;
  const x2 = cx + Math.cos(endAngle) * rOut;
  const y2 = cy + Math.sin(endAngle) * rOut;
  const x3 = cx + Math.cos(endAngle) * rIn;
  const y3 = cy + Math.sin(endAngle) * rIn;
  const x4 = cx + Math.cos(startAngle) * rIn;
  const y4 = cy + Math.sin(startAngle) * rIn;
  return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${rOut} ${rOut} 0 0 1 ${x2.toFixed(2)} ${y2.toFixed(2)} L ${x3.toFixed(2)} ${y3.toFixed(2)} A ${rIn} ${rIn} 0 0 0 ${x4.toFixed(2)} ${y4.toFixed(2)} Z`;
}

export function InventoryModal({
  hud,
  onClose,
  embedded = false,
  onSelectWeapon,
  onToggleEquipment,
  onEquipAmmo,
  onRecallStands,
  onOpenShop,
  onAssignSlot,
  onSwapSlots,
  onEquipAttachment,
  onRemoveAttachment,
}: ModalProps & {
  onSelectWeapon: (id: WeaponId | null) => void;
  onToggleEquipment: (id: EquipmentId) => void;
  onEquipAmmo: (weaponId: WeaponId, ammoId: AmmoTypeId) => void;
  onRecallStands: () => void;
  onOpenShop: () => void;
  onAssignSlot: (slotIndex: number, itemId: ToolbarItemId | null) => void;
  onSwapSlots: (fromIndex: number, toIndex: number) => void;
  onEquipAttachment: (weaponId: WeaponId, attachmentId: AttachmentId) => void;
  onRemoveAttachment: (weaponId: WeaponId, slot: AttachmentSlot) => void;
}) {
  const [slotView, setSlotView] = useState<'wheel' | 'hotkeys'>('wheel');
  const [filterCat, setFilterCat] = useState<'all' | 'weapon' | 'attachment' | 'equipment' | 'ammo'>('all');
  const [hoveredSlot, setHoveredSlot] = useState<number | null>(null);
  const [selectedForSlot, setSelectedForSlot] = useState<ToolbarItemId | null>(null);
  const [dragPayload, setDragPayload] = useState<{
    itemId: ToolbarItemId;
    fromSlot?: number;
  } | null>(null);
  const [dragOverSlot, setDragOverSlot] = useState<number | null>(null);
  const [dragOverBackpack, setDragOverBackpack] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape' && selectedForSlot) {
        e.preventDefault();
        e.stopImmediatePropagation();
        setSelectedForSlot(null);
      } else if (e.code === 'KeyQ') {
        setSlotView('wheel');
      } else if (e.code === 'KeyE') {
        setSlotView('hotkeys');
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [selectedForSlot]);

  const ownedWeapons = hud.ownedWeapons.map((id) => WEAPON_DEFS[id]);
  const ownedEquipment = Object.values(EQUIPMENT_DEFS).filter(
    (eq) =>
      (hud.ownedEquipment[eq.id] || 0) > 0 ||
      (eq.id === 'tree_stand' && hud.deployedStandCount > 0)
  );
  const ownedAmmos = Object.values(AMMO_DEFS).filter(
    (a) =>
      hud.ammoReserve[a.id] > 0 ||
      a.weaponIds.some(
        (wid) =>
          hud.activeAmmoByWeapon[wid] === a.id && hud.ownedWeapons.includes(wid)
      )
  );

  const findAssignedSlot = (itemId: ToolbarItemId): number =>
    hud.toolbarSlots.indexOf(itemId);

  const parseDragData = (e: React.DragEvent<HTMLElement>) => {
    let payload = dragPayload;
    try {
      const raw = e.dataTransfer.getData('text/plain');
      if (raw) {
        const parsed = JSON.parse(raw) as { itemId?: ToolbarItemId; fromSlot?: number };
        if (parsed.itemId) {
          payload = { itemId: parsed.itemId, fromSlot: parsed.fromSlot };
        }
      }
    } catch {
      // Fallback relies on React dragPayload
    }
    return payload;
  };

  const startDragItem = (
    e: React.DragEvent<HTMLElement>,
    itemId: ToolbarItemId,
    fromSlot?: number
  ) => {
    const payload = { itemId, fromSlot };
    setDragPayload(payload);
    e.dataTransfer.effectAllowed = 'move';
    try {
      e.dataTransfer.setData('text/plain', JSON.stringify(payload));
    } catch {
      // Fallback relies on React dragPayload state
    }
  };

  const endDrag = () => {
    setDragPayload(null);
    setDragOverSlot(null);
    setDragOverBackpack(false);
  };

  const handleDropOnSlot = (e: React.DragEvent<HTMLElement | SVGElement>, targetSlot: number) => {
    e.preventDefault();
    e.stopPropagation();
    const payload = parseDragData(e as React.DragEvent<HTMLElement>);
    if (payload) {
      const targetItem = hud.toolbarSlots[targetSlot];
      const isAmmoDrop = payload.itemId in AMMO_DEFS;
      const targetIsWeapon = targetItem !== null && targetItem in WEAPON_DEFS;

      if (isAmmoDrop && targetIsWeapon) {
        const wId = targetItem as WeaponId;
        const aId = payload.itemId as AmmoTypeId;
        if (WEAPON_DEFS[wId].allowedAmmo.includes(aId)) {
          onEquipAmmo(wId, aId);
        }
      } else if (typeof payload.fromSlot === 'number') {
        onSwapSlots(payload.fromSlot, targetSlot);
      } else {
        onAssignSlot(targetSlot, payload.itemId);
      }
    }
    setHoveredSlot(targetSlot);
    endDrag();
    setSelectedForSlot(null);
  };

  const handleDropOnBackpack = (e: React.DragEvent<HTMLElement>) => {
    e.preventDefault();
    const payload = parseDragData(e);
    if (payload && typeof payload.fromSlot === 'number') {
      onAssignSlot(payload.fromSlot, null);
    }
    endDrag();
  };

  const handleCardDoubleClick = (
    e: React.MouseEvent<HTMLElement>,
    itemId: ToolbarItemId
  ) => {
    if ((e.target as HTMLElement).closest('button')) return;
    setSelectedForSlot((prev) => (prev === itemId ? null : itemId));
  };

  const getItemCategoryLabel = (itemId: ToolbarItemId): string => {
    const meta = TOOLBAR_ITEM_META[itemId];
    if (meta.kind === 'weapon') return WEAPON_DEFS[itemId as WeaponId].category.toUpperCase();
    if (meta.kind === 'equipment') return 'FIELD GEAR';
    return 'AMMUNITION';
  };

  const getItemStockLabel = (itemId: ToolbarItemId): string => {
    const meta = TOOLBAR_ITEM_META[itemId];
    if (meta.kind === 'weapon') {
      const w = WEAPON_DEFS[itemId as WeaponId];
      if (w.magSize <= 0) return '8x Optic';
      const loaded = AMMO_DEFS[hud.activeAmmoByWeapon[w.id]];
      return `${loaded.name} (${hud.ammoReserve[loaded.id]})`;
    }
    if (itemId === 'tree_stand') {
      return `Bag: ${hud.ownedEquipment.tree_stand} • Deployed: ${hud.deployedStandCount}`;
    }
    if (itemId === 'ghillie_cloak') {
      return hud.equippedEquipment.ghillie_cloak ? 'Cloak Active' : 'In Pack';
    }
    return `Reserve: ${hud.ammoReserve[itemId as AmmoTypeId]}`;
  };

  // Focus item in the radial center hub
  const fallbackSlotIdx =
    hud.activeToolbarSlot > 0
      ? hud.activeToolbarSlot - 1
      : hud.toolbarSlots.findIndex((s) => s !== null);
  const displaySlotIdx =
    hoveredSlot !== null ? hoveredSlot : Math.max(0, fallbackSlotIdx);
  const hubItemId = selectedForSlot ?? hud.toolbarSlots[displaySlotIdx] ?? null;

  const renderSlotBadge = (itemId: ToolbarItemId) => {
    const slotIdx = findAssignedSlot(itemId);
    if (selectedForSlot === itemId) {
      return (
        <span className="rounded border border-amber-300 bg-amber-500/25 px-1.5 py-0.5 text-[9px] font-bold uppercase text-amber-200 animate-pulse">
          Selected → Click Slot
        </span>
      );
    }
    if (slotIdx >= 0) {
      return (
        <span className="rounded border border-amber-400/50 bg-amber-500/15 px-1.5 py-0.5 text-[9px] font-bold uppercase text-amber-200">
          Slot [{slotIdx + 1}]
        </span>
      );
    }
    return (
      <span className="rounded bg-slate-900 px-1.5 py-0.5 text-[9px] font-medium uppercase text-slate-400">
        Backpack
      </span>
    );
  };

  const body = (
    <div className="space-y-3">
      {!embedded && (
        <div className="flex items-center justify-between border-b border-slate-700 pb-3">
          <div>
            <h2 className="text-xl font-bold text-emerald-300">
              Loadout Wheel &amp; Backpack Inventory
            </h2>
            <p className="text-xs text-slate-400">
              Drag owned items to &amp; from slots [1–9], or double-click an item and click a slot.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={onOpenShop}
              className="rounded-lg border border-cyan-500/40 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-cyan-200 hover:bg-slate-700"
            >
              View Shop Catalog
            </button>
            <button
              onClick={onClose}
              className="rounded-lg bg-cyan-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-cyan-400"
            >
              Resume Hunt
            </button>
          </div>
        </div>
      )}

      {/* Top instruction / selection strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-700/80 bg-slate-950/75 px-3.5 py-2 text-[11px]">
        {selectedForSlot ? (
          <div className="flex items-center gap-2 font-semibold text-amber-300">
            <span>
              Selected <span className="text-white">{TOOLBAR_ITEM_META[selectedForSlot].name}</span> — Single-click any slot [1–9] on the {slotView === 'wheel' ? 'Wheel' : 'Hotkey List'} to assign
            </span>
            <button
              onClick={() => setSelectedForSlot(null)}
              className="rounded border border-amber-400/50 bg-amber-950/70 px-2 py-0.5 text-[10px] font-bold text-amber-100 hover:bg-amber-800/70"
            >
              Cancel [Esc]
            </button>
          </div>
        ) : (
          <span className="text-slate-300">
            <span className="font-bold text-amber-300">Drag &amp; Drop</span> items between your Backpack and Wheel/Hotkeys (drag a slot onto Backpack or click × to remove), or <span className="font-bold text-cyan-300">Double-Click</span> an item then click a slot.
          </span>
        )}
        <span className="text-slate-400">Available Anywhere</span>
      </div>

      {/* Side-by-Side Split: Left = Wheel / Hotkeys [1-9], Right = Backpack Drop Zone */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* LEFT PANE: Radial Wheel / Hotkey List */}
        <div className="flex flex-col rounded-xl border border-slate-700/80 bg-slate-950/75 p-4 lg:col-span-6">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setSlotView('wheel')}
                className={`flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-extrabold uppercase tracking-wider transition ${
                  slotView === 'wheel'
                    ? 'border border-amber-400/75 bg-amber-500/20 text-amber-200'
                    : 'border border-slate-700 bg-slate-900/70 text-slate-400 hover:text-white'
                }`}
              >
                <span className="rounded bg-slate-800 px-1 font-mono text-[10px] text-slate-300">Q</span>
                Wheel
              </button>
              <button
                onClick={() => setSlotView('hotkeys')}
                className={`flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-extrabold uppercase tracking-wider transition ${
                  slotView === 'hotkeys'
                    ? 'border border-amber-400/75 bg-amber-500/20 text-amber-200'
                    : 'border border-slate-700 bg-slate-900/70 text-slate-400 hover:text-white'
                }`}
              >
                Hotkeys
                <span className="rounded bg-slate-800 px-1 font-mono text-[10px] text-slate-300">E</span>
              </button>
            </div>
            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Slots 1 – 9
            </span>
          </div>

          {slotView === 'wheel' ? (
            <div className="relative mx-auto my-auto aspect-square w-full max-w-[370px] select-none">
              <svg viewBox="0 0 380 380" className="h-full w-full">
                {hud.toolbarSlots.map((slotItemId, idx) => {
                  const step = (Math.PI * 2) / 9;
                  const gap = 0.026;
                  const startA = -Math.PI / 2 + (idx - 0.5) * step + gap;
                  const endA = -Math.PI / 2 + (idx + 0.5) * step - gap;
                  const pathD = describeAnnularWedge(190, 190, 66, 158, startA, endA);

                  const isActiveWedge =
                    hud.activeToolbarSlot === idx + 1 ||
                    hoveredSlot === idx;
                  const isDropTarget = dragOverSlot === idx;
                  const isClickTarget = selectedForSlot !== null;

                  const fill = isDropTarget
                    ? 'rgba(16, 185, 129, 0.34)'
                    : isActiveWedge
                      ? 'rgba(245, 158, 11, 0.22)'
                      : slotItemId
                        ? 'rgba(15, 23, 42, 0.88)'
                        : 'rgba(15, 23, 42, 0.62)';
                  const stroke = isDropTarget
                    ? '#34d399'
                    : isClickTarget
                      ? 'rgba(251, 191, 36, 0.78)'
                      : isActiveWedge
                        ? '#f59e0b'
                        : 'rgba(100, 116, 139, 0.45)';

                  return (
                    <path
                      key={idx}
                      d={pathD}
                      fill={fill}
                      stroke={stroke}
                      strokeWidth={isActiveWedge || isDropTarget ? 2.4 : 1.2}
                      className="cursor-pointer transition-colors"
                      onMouseEnter={() => setHoveredSlot(idx)}
                      onDragOver={(e) => {
                        e.preventDefault();
                        e.dataTransfer.dropEffect = 'move';
                        if (dragOverSlot !== idx) setDragOverSlot(idx);
                      }}
                      onDragLeave={() => {
                        if (dragOverSlot === idx) setDragOverSlot(null);
                      }}
                      onDrop={(e) => handleDropOnSlot(e, idx)}
                      onClick={() => {
                        if (selectedForSlot) {
                          onAssignSlot(idx, selectedForSlot);
                          setSelectedForSlot(null);
                        } else if (slotItemId) {
                          setHoveredSlot(idx);
                        }
                      }}
                      onContextMenu={(e) => {
                        if (slotItemId !== null) {
                          e.preventDefault();
                          onAssignSlot(idx, null);
                        }
                      }}
                    />
                  );
                })}
              </svg>

              {/* Outer Slot Number Badges [1]–[9] + Wedge Item Icons */}
              {hud.toolbarSlots.map((slotItemId, idx) => {
                const step = (Math.PI * 2) / 9;
                const midA = -Math.PI / 2 + idx * step;
                const badgeX = 190 + Math.cos(midA) * 172;
                const badgeY = 190 + Math.sin(midA) * 172;
                const itemX = 190 + Math.cos(midA) * 112;
                const itemY = 190 + Math.sin(midA) * 112;
                const isSelectedSlot =
                  hud.activeToolbarSlot === idx + 1 || hoveredSlot === idx;
                const meta = slotItemId ? TOOLBAR_ITEM_META[slotItemId] : null;

                return (
                  <React.Fragment key={idx}>
                    {/* Key pill 1-9 */}
                    <div
                      style={{
                        left: `${(badgeX / 380) * 100}%`,
                        top: `${(badgeY / 380) * 100}%`,
                      }}
                      className={`pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold leading-none ${
                        isSelectedSlot
                          ? 'border-amber-300 bg-amber-400 text-slate-950'
                          : 'border-slate-600 bg-slate-900/95 text-slate-200'
                      }`}
                    >
                      {idx + 1}
                    </div>

                    {/* Interactive draggable wedge icon */}
                    <div
                      draggable={slotItemId !== null}
                      onDragStart={(e) => {
                        if (slotItemId) startDragItem(e, slotItemId, idx);
                      }}
                      onDragEnd={endDrag}
                      onDragOver={(e) => {
                        e.preventDefault();
                        if (dragOverSlot !== idx) setDragOverSlot(idx);
                      }}
                      onDrop={(e) => handleDropOnSlot(e, idx)}
                      onMouseEnter={() => setHoveredSlot(idx)}
                      onClick={() => {
                        if (selectedForSlot) {
                          onAssignSlot(idx, selectedForSlot);
                          setSelectedForSlot(null);
                        } else if (slotItemId) {
                          setHoveredSlot(idx);
                        }
                      }}
                      onContextMenu={(e) => {
                        if (slotItemId !== null) {
                          e.preventDefault();
                          onAssignSlot(idx, null);
                        }
                      }}
                      style={{
                        left: `${(itemX / 380) * 100}%`,
                        top: `${(itemY / 380) * 100}%`,
                      }}
                      title={
                        slotItemId && meta
                          ? `[${idx + 1}] ${meta.name} — Drag to another slot or onto Backpack to remove`
                          : `Slot [${idx + 1}] Empty — Drop an item here`
                      }
                      className={`absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center ${
                        slotItemId ? 'cursor-grab active:cursor-grabbing' : 'pointer-events-none'
                      }`}
                    >
                      {slotItemId && meta ? (
                        <>
                          <ToolbarItemIcon itemId={slotItemId} compact />
                          <span className="mt-0.5 text-[9px] font-bold text-slate-200 drop-shadow">
                            {slotItemId === 'tree_stand'
                              ? `x${hud.ownedEquipment.tree_stand}`
                              : meta.kind === 'ammo'
                                ? hud.ammoReserve[slotItemId as AmmoTypeId]
                                : meta.shortLabel}
                          </span>
                        </>
                      ) : (
                        <span className="text-[10px] text-slate-600">—</span>
                      )}
                    </div>
                  </React.Fragment>
                );
              })}

              {/* Center Hub Readout */}
              <div className="absolute left-1/2 top-1/2 flex h-[126px] w-[126px] -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center rounded-full border border-slate-600/80 bg-slate-900/90 p-2 text-center shadow-inner">
                {hubItemId ? (
                  <>
                    <div className="text-[9px] font-bold uppercase tracking-wider text-amber-300">
                      {selectedForSlot
                        ? 'Click Wedge [1–9]'
                        : `Slot [${displaySlotIdx + 1}] • ${getItemCategoryLabel(hubItemId)}`}
                    </div>
                    <div className="mt-0.5 line-clamp-2 text-[11px] font-extrabold leading-tight text-white">
                      {TOOLBAR_ITEM_META[hubItemId].name}
                    </div>
                    <div className="mt-0.5 truncate max-w-[106px] text-[9px] text-cyan-300">
                      {getItemStockLabel(hubItemId)}
                    </div>
                    {!selectedForSlot && hud.toolbarSlots[displaySlotIdx] && (
                      <button
                        type="button"
                        onClick={() => onAssignSlot(displaySlotIdx, null)}
                        className="mt-1 rounded border border-rose-500/40 bg-rose-950/60 px-2 py-0.5 text-[9px] font-bold text-rose-200 hover:bg-rose-600 hover:text-white"
                      >
                        Unassign
                      </button>
                    )}
                  </>
                ) : (
                  <div className="text-[10px] text-slate-400">
                    Slot [{displaySlotIdx + 1}]
                    <div className="mt-0.5 text-[9px] text-slate-500">Drop item here</div>
                  </div>
                )}
              </div>
            </div>
          ) : (
            /* HOTKEYS [1-9] VERTICAL LIST MODE (theHunter style right panel) */
            <div className="flex flex-1 flex-col gap-1.5">
              {hud.toolbarSlots.map((slotItemId, idx) => {
                const slotNum = idx + 1;
                const isDropHover = dragOverSlot === idx;
                const isActive = hud.activeToolbarSlot === slotNum || hoveredSlot === idx;
                const isClickTarget = selectedForSlot !== null;
                const meta = slotItemId ? TOOLBAR_ITEM_META[slotItemId] : null;

                return (
                  <div
                    key={slotNum}
                    draggable={slotItemId !== null}
                    onDragStart={(e) => {
                      if (slotItemId) startDragItem(e, slotItemId, idx);
                    }}
                    onDragEnd={endDrag}
                    onDragOver={(e) => {
                      e.preventDefault();
                      e.dataTransfer.dropEffect = 'move';
                      if (dragOverSlot !== idx) setDragOverSlot(idx);
                    }}
                    onDragLeave={() => {
                      if (dragOverSlot === idx) setDragOverSlot(null);
                    }}
                    onDrop={(e) => handleDropOnSlot(e, idx)}
                    onMouseEnter={() => setHoveredSlot(idx)}
                    onClick={() => {
                      if (selectedForSlot) {
                        onAssignSlot(idx, selectedForSlot);
                        setSelectedForSlot(null);
                      }
                    }}
                    onContextMenu={(e) => {
                      if (slotItemId !== null) {
                        e.preventDefault();
                        onAssignSlot(idx, null);
                      }
                    }}
                    className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 transition select-none ${
                      isDropHover
                        ? 'border-emerald-300 bg-emerald-500/20'
                        : isClickTarget
                          ? 'cursor-pointer border-amber-400/75 bg-amber-950/25 hover:bg-amber-500/20'
                          : isActive && slotItemId
                            ? 'cursor-grab border-amber-400 bg-slate-900 active:cursor-grabbing'
                            : slotItemId
                              ? 'cursor-grab border-slate-700/80 bg-slate-900/75 hover:border-slate-500 active:cursor-grabbing'
                              : 'border-slate-800/70 bg-slate-950/40'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <div className="flex h-7 w-11 shrink-0 items-center justify-center rounded bg-slate-950/80">
                        {slotItemId ? (
                          <ToolbarItemIcon itemId={slotItemId} compact />
                        ) : (
                          <span className="font-mono text-[10px] text-slate-600">—</span>
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="truncate text-xs font-bold text-white">
                          <span className="mr-1 font-mono text-amber-300">[{slotNum}]</span>
                          {meta ? meta.name : 'Empty Slot'}
                        </div>
                        <div className="truncate text-[9px] font-semibold uppercase tracking-wider text-slate-400">
                          {slotItemId ? getItemCategoryLabel(slotItemId) : 'Drop item or click after double-clicking'}
                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      {slotItemId && (
                        <>
                          <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-cyan-300">
                            {meta?.kind === 'weapon'
                              ? WEAPON_DEFS[slotItemId as WeaponId].magSize > 0
                                ? hud.ammoReserve[hud.activeAmmoByWeapon[slotItemId as WeaponId]]
                                : 'OPTIC'
                              : slotItemId === 'tree_stand'
                                ? `x${hud.ownedEquipment.tree_stand}`
                                : meta?.kind === 'ammo'
                                  ? hud.ammoReserve[slotItemId as AmmoTypeId]
                                  : hud.equippedEquipment.ghillie_cloak
                                    ? 'ON'
                                    : 'OFF'}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onAssignSlot(idx, null);
                            }}
                            title={`Remove from Slot ${slotNum}`}
                            className="flex h-5 w-5 items-center justify-center rounded text-xs font-bold text-slate-400 hover:bg-rose-500/30 hover:text-rose-200"
                          >
                            ×
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* RIGHT PANE: Owned Backpack Storage (Drag Source + Drop Zone to Unassign) */}
        <div
          onDragOver={(e) => {
            if (dragPayload && typeof dragPayload.fromSlot === 'number') {
              e.preventDefault();
              e.dataTransfer.dropEffect = 'move';
              if (!dragOverBackpack) setDragOverBackpack(true);
            }
          }}
          onDragLeave={() => {
            if (dragOverBackpack) setDragOverBackpack(false);
          }}
          onDrop={handleDropOnBackpack}
          className={`flex max-h-[470px] flex-col rounded-xl border p-3.5 transition lg:col-span-6 ${
            dragOverBackpack
              ? 'border-rose-400 bg-rose-950/25 shadow-[0_0_20px_rgba(244,63,94,0.2)]'
              : 'border-slate-700/80 bg-slate-950/75'
          }`}
        >
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-300">
                Backpack Storage (Owned Items)
              </h3>
              <p className="text-[10px] text-slate-400">
                {dragPayload && typeof dragPayload.fromSlot === 'number'
                  ? `Drop here to remove from Slot [${dragPayload.fromSlot + 1}]`
                  : 'Drag to Wheel/Hotkeys or double-click item → click slot'}
              </p>
            </div>
            <div className="flex gap-1">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'weapon', label: 'Weapons' },
                  { id: 'attachment', label: 'Mods' },
                  { id: 'equipment', label: 'Gear' },
                  { id: 'ammo', label: 'Ammo' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  onClick={() => setFilterCat(f.id)}
                  className={`rounded px-2 py-0.5 text-[10px] font-bold transition ${
                    filterCat === f.id
                      ? 'bg-emerald-500 text-slate-950'
                      : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 space-y-2 overflow-y-auto pr-1">
            {/* Owned Weapons & Optics with Modular Attachment Slot Pills */}
            {(filterCat === 'all' || filterCat === 'weapon') &&
              ownedWeapons.map((w) => {
                const equipped = hud.activeWeaponId === w.id;
                const isSelected = selectedForSlot === w.id;
                const activeAmmo = AMMO_DEFS[hud.activeAmmoByWeapon[w.id]];
                const loadout = hud.weaponAttachments[w.id] ?? {};
                const eff = getEffectiveWeaponStats(w.id, loadout);
                const slots = WEAPON_ATTACHMENT_SLOTS[w.id];
                return (
                  <div
                    key={w.id}
                    draggable
                    onDragStart={(e) => startDragItem(e, w.id)}
                    onDragEnd={endDrag}
                    onDoubleClick={(e) => handleCardDoubleClick(e, w.id)}
                    className={`flex cursor-grab flex-col gap-2 rounded-lg border p-2.5 transition active:cursor-grabbing ${
                      isSelected
                        ? 'border-amber-300 bg-amber-950/35'
                        : equipped
                          ? 'border-cyan-400/75 bg-cyan-950/25'
                          : 'border-slate-700/80 bg-slate-900/75 hover:border-cyan-400/60'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2.5">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <div className="flex h-10 w-16 shrink-0 items-center justify-center rounded border border-slate-800 bg-slate-950/80 p-1">
                          <WeaponIllustration weaponId={w.id} className="h-8 w-14" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="truncate text-xs font-bold text-white">{w.name}</span>
                            {renderSlotBadge(w.id)}
                          </div>
                          <div className="truncate text-[10px] text-slate-400">
                            {w.magSize > 0
                              ? `${activeAmmo.name} (${hud.ammoReserve[activeAmmo.id]}) • DMG ${Math.round(eff.baseDamage)} • Mag ${eff.magSize}`
                              : '8x Long-Range Recon Optic'}
                          </div>
                        </div>
                      </div>
                      <button
                        onClick={() => onSelectWeapon(equipped ? null : w.id)}
                        className={`shrink-0 rounded-md px-2.5 py-1 text-[10px] font-bold ${
                          equipped
                            ? 'bg-cyan-400 text-slate-950 hover:bg-cyan-300'
                            : 'bg-slate-800 text-cyan-200 hover:bg-slate-700'
                        }`}
                      >
                        {equipped ? 'Holster' : 'Equip'}
                      </button>
                    </div>

                    {slots.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 border-t border-slate-800/80 pt-1.5">
                        {slots.map((slot) => {
                          const mountedId = loadout[slot];
                          const mountedDef = mountedId ? ATTACHMENT_DEFS[mountedId] : null;
                          return mountedDef ? (
                            <button
                              key={slot}
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onRemoveAttachment(w.id, slot);
                              }}
                              title={`Remove ${mountedDef.name}`}
                              className="flex items-center gap-1 rounded border border-cyan-500/40 bg-cyan-950/60 px-2 py-0.5 text-[9px] font-semibold text-cyan-200 hover:border-rose-400/70 hover:bg-rose-950/60 hover:text-rose-200"
                            >
                              <span className="uppercase text-slate-400">{slot}:</span>
                              <span>{mountedDef.name.split(' ')[0]}</span>
                              <span className="text-rose-300">×</span>
                            </button>
                          ) : (
                            <span
                              key={slot}
                              className="rounded border border-dashed border-slate-700/80 px-2 py-0.5 text-[9px] uppercase text-slate-500"
                            >
                              {slot}: None
                            </span>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}

            {/* Owned Weapon Attachments (Add / Remove onto compatible weapons) */}
            {(filterCat === 'all' || filterCat === 'attachment') &&
              hud.ownedAttachments.map((attId) => {
                const att = ATTACHMENT_DEFS[attId];
                const compatOwned = att.compatibleWeapons.filter((wid) =>
                  hud.ownedWeapons.includes(wid)
                );
                return (
                  <div
                    key={attId}
                    className="flex flex-col justify-between gap-2 rounded-lg border border-amber-500/35 bg-slate-900/75 p-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-bold text-white">{att.name}</span>
                          <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[9px] font-bold uppercase text-amber-200">
                            {att.slot}
                          </span>
                        </div>
                        <div className="text-[10px] text-cyan-300">{att.statSummary}</div>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {compatOwned.length > 0 ? (
                        compatOwned.map((wid) => {
                          const isMounted = hud.weaponAttachments[wid]?.[att.slot] === attId;
                          const shortName = WEAPON_DEFS[wid].name.split(' ')[0];
                          return (
                            <button
                              key={wid}
                              type="button"
                              onClick={() =>
                                isMounted
                                  ? onRemoveAttachment(wid, att.slot)
                                  : onEquipAttachment(wid, attId)
                              }
                              className={`rounded px-2 py-0.5 text-[10px] font-bold transition ${
                                isMounted
                                  ? 'border border-emerald-400/50 bg-emerald-600/35 text-emerald-200 hover:bg-rose-600/40 hover:text-rose-100'
                                  : 'bg-slate-800 text-cyan-200 hover:bg-slate-700'
                              }`}
                            >
                              {isMounted ? `Mounted: ${shortName} (×)` : `Attach → ${shortName}`}
                            </button>
                          );
                        })
                      ) : (
                        <span className="text-[10px] text-slate-500">
                          No compatible weapon owned yet
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}

            {/* Owned Equipment & Tree Stands */}
            {(filterCat === 'all' || filterCat === 'equipment') &&
              ownedEquipment.map((eq) => {
                const count = hud.ownedEquipment[eq.id] || 0;
                const deployed = eq.id === 'tree_stand' ? hud.deployedStandCount : 0;
                const equipped = hud.equippedEquipment[eq.id];
                const isSelected = selectedForSlot === eq.id;
                const isClothing = eq.category === 'stealth';
                return (
                  <div
                    key={eq.id}
                    draggable={!isClothing}
                    onDragStart={isClothing ? undefined : (e) => startDragItem(e, eq.id)}
                    onDragEnd={isClothing ? undefined : endDrag}
                    onClick={isClothing && count > 0 ? () => onToggleEquipment(eq.id) : undefined}
                    onDoubleClick={
                      isClothing ? undefined : (e) => handleCardDoubleClick(e, eq.id)
                    }
                    title={
                      isClothing
                        ? equipped
                          ? 'Click to toggle OFF (1 clothing item active at a time)'
                          : 'Click to toggle ON (1 clothing item active at a time)'
                        : undefined
                    }
                    className={`group flex items-center justify-between gap-2.5 rounded-lg border p-2.5 transition ${
                      isClothing
                        ? 'cursor-pointer'
                        : 'cursor-grab active:cursor-grabbing'
                    } ${
                      isSelected && !isClothing
                        ? 'border-amber-300 bg-amber-950/35'
                        : equipped
                          ? 'border-emerald-400/75 bg-emerald-950/25 hover:border-emerald-300'
                          : 'border-slate-700/80 bg-slate-900/75 hover:border-cyan-400/60'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <div className="relative flex h-10 w-16 shrink-0 items-center justify-center overflow-hidden rounded border border-slate-800 bg-slate-950/80">
                        <EquipmentIllustration eqId={eq.id} className="h-8 w-8" />
                        {isClothing && count > 0 && (
                          <div
                            className={`absolute inset-0 flex flex-col items-center justify-center opacity-0 backdrop-blur-[1px] transition-opacity duration-150 group-hover:opacity-100 ${
                              equipped
                                ? 'bg-rose-950/75 text-rose-200'
                                : 'bg-emerald-950/75 text-emerald-200'
                            }`}
                          >
                            <svg
                              width="16"
                              height="16"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2.5"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            >
                              <path d="M12 2v10" />
                              <path d="M18.4 6.6a9 9 0 1 1-12.77.04" />
                            </svg>
                            <span className="font-mono text-[8px] font-bold uppercase tracking-wider">
                              {equipped ? 'OFF' : 'ON'}
                            </span>
                          </div>
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="truncate text-xs font-bold text-white">{eq.name}</span>
                          {!isClothing && renderSlotBadge(eq.id)}
                          {isClothing && (
                            <span
                              className={`rounded px-1.5 py-px font-mono text-[9px] font-bold uppercase ${
                                equipped
                                  ? 'bg-emerald-500/25 text-emerald-300'
                                  : 'bg-slate-800 text-slate-400'
                              }`}
                            >
                              {equipped ? '● ON' : '○ OFF'}
                            </span>
                          )}
                        </div>
                        <div className="truncate text-[10px] text-slate-400">
                          {isClothing
                            ? 'Clothing Toggle (1 active max)'
                            : `In Bag: ${count}${eq.id === 'tree_stand' ? ` • Deployed on Stalks: ${deployed}` : ''}`}
                        </div>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {count > 0 && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleEquipment(eq.id);
                          }}
                          className={`rounded-md px-2.5 py-1 text-[10px] font-bold ${
                            equipped
                              ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                              : 'bg-slate-800 text-emerald-200 hover:bg-slate-700'
                          }`}
                        >
                          {isClothing
                            ? equipped
                              ? 'Turn Off'
                              : 'Turn On'
                            : equipped
                              ? 'Unequip'
                              : 'Equip'}
                        </button>
                      )}
                      {eq.id === 'tree_stand' && deployed > 0 && (
                        <button
                          onClick={onRecallStands}
                          className="rounded-md border border-cyan-500/40 bg-cyan-950/70 px-2 py-1 text-[10px] font-bold text-cyan-200 hover:bg-cyan-900"
                        >
                          Recall
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}

            {/* Owned Ammunition & Arrows */}
            {(filterCat === 'all' || filterCat === 'ammo') &&
              ownedAmmos.map((a) => {
                const compatibleOwned = a.weaponIds.filter((wid) =>
                  hud.ownedWeapons.includes(wid)
                );
                const isSelected = selectedForSlot === a.id;
                return (
                  <div
                    key={a.id}
                    draggable
                    onDragStart={(e) => startDragItem(e, a.id)}
                    onDragEnd={endDrag}
                    onDoubleClick={(e) => handleCardDoubleClick(e, a.id)}
                    className={`flex cursor-grab items-center justify-between gap-2.5 rounded-lg border p-2.5 transition active:cursor-grabbing ${
                      isSelected
                        ? 'border-amber-300 bg-amber-950/35'
                        : 'border-slate-700/80 bg-slate-900/75 hover:border-cyan-400/60'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <div className="flex h-10 w-16 shrink-0 items-center justify-center rounded border border-slate-800 bg-slate-950/80">
                        <AmmoIllustration ammoId={a.id} />
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="truncate text-xs font-bold text-white">{a.name}</span>
                          {renderSlotBadge(a.id)}
                        </div>
                        <div className="truncate text-[10px] text-cyan-300">
                          Reserve: {hud.ammoReserve[a.id]} • Penetration: {a.penetration}x
                        </div>
                      </div>
                    </div>
                    <div className="flex shrink-0 flex-col gap-1">
                      {compatibleOwned.map((wid) => {
                        const isLoaded = hud.activeAmmoByWeapon[wid] === a.id;
                        return (
                          <button
                            key={wid}
                            disabled={isLoaded || hud.ammoReserve[a.id] <= 0}
                            onClick={() => onEquipAmmo(wid, a.id)}
                            className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                              isLoaded
                                ? 'bg-emerald-600/40 text-emerald-200'
                                : 'bg-slate-800 text-cyan-200 hover:bg-slate-700 disabled:text-slate-500'
                            }`}
                          >
                            {isLoaded
                              ? `Loaded (${WEAPON_DEFS[wid].name.split(' ')[0]})`
                              : `Load ${WEAPON_DEFS[wid].name.split(' ')[0]}`}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}

            {filterCat === 'equipment' && ownedEquipment.length === 0 && (
              <div className="rounded-lg border border-dashed border-slate-800 p-6 text-center text-xs text-slate-500">
                No field gear or tree stands in your Backpack yet. Check prices in Shop [B] and purchase at Outpost Camp.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );

  if (embedded) return body;
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-md">
      <div className="max-h-[90vh] w-full max-w-5xl overflow-y-auto rounded-2xl border border-emerald-500/40 bg-slate-900 p-6 text-slate-100 shadow-2xl">
        {body}
      </div>
    </div>
  );
}

export function PerksModal({
  hud,
  onClose,
  embedded = false,
  onUpgradePerk,
}: ModalProps & {
  onUpgradePerk: (id: PerkId) => void;
}) {
  const perks = Object.values(PERK_DEFS);
  const body = (
    <>
      {!embedded && (
        <div className="mb-4 flex items-center justify-between border-b border-slate-700 pb-3">
          <div>
            <h2 className="text-xl font-bold text-purple-300">
              Hunter Stealth & Tracking Perks
            </h2>
            <p className="text-xs text-slate-400">
              Earn Perk Points by inspecting tracks and harvesting clean trophies.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <span className="rounded-lg border border-purple-400/50 bg-purple-950/60 px-3 py-1 text-sm font-bold text-purple-200">
              {hud.perkPoints} Perk Pts
            </span>
            <button
              onClick={onClose}
              className="rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-semibold hover:bg-slate-700"
            >
              Resume Hunt
            </button>
          </div>
        </div>
      )}

        <div className="flex flex-col gap-3">
          {perks.map((p) => {
            const rank = hud.perks[p.id];
            const maxed = rank >= p.maxRank;
            return (
              <div
                key={p.id}
                className="flex items-center justify-between rounded-xl border border-slate-700 bg-slate-950/60 p-3.5"
              >
                <div className="pr-4">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-white">{p.name}</span>
                    <span className="rounded bg-purple-900/70 px-1.5 py-0.5 text-[10px] font-semibold text-purple-200">
                      Rank {rank} / {p.maxRank}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-400">{p.description}</p>
                  <div className="mt-1 text-[11px] text-emerald-300">
                    Bonus: {p.effectPerRank}
                  </div>
                </div>
                <button
                  disabled={maxed || hud.perkPoints <= 0}
                  onClick={() => onUpgradePerk(p.id)}
                  className="shrink-0 rounded-lg bg-purple-500 px-3.5 py-2 text-xs font-bold text-slate-950 hover:bg-purple-400 disabled:bg-slate-800 disabled:text-slate-500"
                >
                  {maxed ? 'MAXED' : 'Unlock (1 Pt)'}
                </button>
              </div>
            );
          })}
        </div>
    </>
  );

  if (embedded) return body;
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-md">
      <div className="w-full max-w-2xl rounded-2xl border border-purple-500/40 bg-slate-900 p-6 text-slate-100 shadow-2xl">
        {body}
      </div>
    </div>
  );
}

export function RestModal({
  hud,
  onClose,
  onRestToHour,
  onOpenShop,
}: ModalProps & {
  onRestToHour: (hour: number) => void;
  onOpenShop: () => void;
}) {
  const presets = [
    { label: 'Alien Dawn', hour: 5.5, desc: 'Active drinking & morning grazing' },
    { label: 'Midday Sun', hour: 12.0, desc: 'Active grazing & midday rests' },
    { label: 'Nebula Dusk', hour: 18.5, desc: 'Predators prowl & herds drink' },
    { label: 'Bioluminescent Night', hour: 23.0, desc: 'Glowing flora & nocturnal feeders' },
  ];
  const speciesList = Object.keys(SPECIES_CONFIGS) as SpeciesId[];

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-md">
      <div className="max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-orange-400/40 bg-slate-900 p-6 text-slate-100 shadow-2xl">
        <div className="mb-4 flex items-center justify-between border-b border-slate-700 pb-3">
          <div>
            <h2 className="text-xl font-bold text-orange-300">
              Outpost Rest Shelter
            </h2>
            <p className="text-xs text-slate-400">
              Advance time of day to match target species Sleep, Eat, and Drink cycles.
            </p>
          </div>
          <div className="flex gap-2">
            <button
              onClick={onOpenShop}
              className="rounded-lg bg-cyan-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-cyan-500"
            >
              Open Shop
            </button>
            <button
              onClick={onClose}
              className="rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-semibold hover:bg-slate-700"
            >
              Close
            </button>
          </div>
        </div>

        <div className="mb-5 grid grid-cols-2 gap-3">
          {presets.map((p) => (
            <button
              key={p.label}
              onClick={() => {
                onRestToHour(p.hour);
                onClose();
              }}
              className="rounded-xl border border-orange-400/30 bg-slate-950/70 p-3 text-left transition hover:border-orange-300 hover:bg-slate-800"
            >
              <div className="font-bold text-orange-200">{p.label}</div>
              <div className="text-xs text-slate-400">{p.desc}</div>
            </button>
          ))}
        </div>

        <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">
          Current Time Fauna Activity ({Math.floor(hud.timeOfDayHours)}:00)
        </h3>
        <div className="grid grid-cols-1 gap-2 text-xs">
          {speciesList.map((sp) => {
            const cfg = SPECIES_CONFIGS[sp];
            const act = getScheduledActivity(cfg, hud.timeOfDayHours);
            return (
              <div
                key={sp}
                className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/50 px-3 py-2"
              >
                <div>
                  <span className="font-semibold text-white">{cfg.name}</span>
                  <span className="ml-2 text-[10px] uppercase text-slate-400">
                    ({cfg.role})
                  </span>
                </div>
                <span
                  className={`rounded px-2 py-0.5 font-semibold uppercase ${
                    act === 'eat'
                      ? 'bg-emerald-900/70 text-emerald-300'
                      : act === 'drink'
                        ? 'bg-cyan-900/70 text-cyan-300'
                        : act === 'sleep'
                          ? 'bg-purple-900/70 text-purple-300'
                          : 'bg-slate-800 text-slate-300'
                  }`}
                >
                  {act}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function HarvestModal({
  report,
  interactKeyLabel = 'E',
  interactKeyCode = 'KeyE',
  onCollect,
}: {
  report: HarvestReport;
  interactKeyLabel?: string;
  interactKeyCode?: string;
  onCollect: () => void;
}) {
  const wounds = report.wounds ?? [];
  const [selectedHitIdx, setSelectedHitIdx] = React.useState(() =>
    wounds.length > 0 ? wounds.length - 1 : 0
  );
  const activeWound = wounds[selectedHitIdx] ?? null;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === interactKeyCode || e.code === 'Enter' || e.code === 'Escape') {
        e.preventDefault();
        onCollect();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCollect, interactKeyCode]);

  const medalRingColors: Record<HarvestReport['medal'], string> = {
    Diamond: 'border-cyan-300 text-cyan-200 shadow-[0_0_24px_rgba(34,211,238,0.4)]',
    Gold: 'border-amber-300 text-amber-200 shadow-[0_0_24px_rgba(251,191,36,0.38)]',
    Silver: 'border-slate-300 text-slate-100 shadow-[0_0_20px_rgba(203,213,225,0.28)]',
    Bronze: 'border-orange-400 text-orange-200 shadow-[0_0_20px_rgba(251,146,60,0.3)]',
  };
  const spCfg = SPECIES_CONFIGS[report.speciesId];

  return (
    <div className="fixed inset-0 z-30 flex items-stretch bg-[#030a12]/55 backdrop-blur-[3px]">
      <div className="grid h-full w-full grid-cols-1 lg:grid-cols-12">
        {/* LEFT PANEL: Species Info, Trophy Medal & Rewards */}
        <div className="flex flex-col justify-between border-r border-slate-200/15 bg-gradient-to-b from-[#0f172a]/80 via-[#09121f]/82 to-[#060d18]/88 p-6 backdrop-blur-md lg:col-span-3">
          <div>
            <h2 className="text-3xl font-black uppercase tracking-wide text-white">
              {report.speciesName}
            </h2>
            <div className="mt-1 inline-flex items-center gap-1.5 rounded border border-emerald-400/50 bg-emerald-950/60 px-2 py-0.5 font-mono text-[11px] font-bold uppercase text-emerald-300">
              <span>Class {spCfg.bodyClass}</span>
              <span className="text-slate-400">•</span>
              <span>{spCfg.role}</span>
            </div>

            <div className="mt-6 space-y-2.5 border-t border-white/10 pt-4 font-mono text-xs">
              {[
                ['GENDER', report.isMale ? 'MALE' : 'FEMALE'],
                ['WEIGHT', `${report.weightKg} KG`],
                ['FUR / HIDE', 'COMMON'],
                ['SHOTS LANDED', wounds.length > 0 ? String(wounds.length) : report.killedByPredator ? '0' : '1'],
                ['LETHALITY', report.killedByPredator ? 'PREDATOR KILL' : LETHALITY_DISPLAY_NAMES[report.lethality].toUpperCase()],
                ['TROPHY ORGANS', report.speciesId === 'sporewalker' ? 'ANTLERS / SKULL' : report.speciesId === 'gloomboar' ? 'TUSKS / SKULL' : 'SKULL'],
              ].map(([k, v]) => (
                <div key={k} className="flex items-center justify-between border-b border-white/5 pb-1">
                  <span className="text-slate-400">{k}</span>
                  <span className="font-bold text-emerald-300">{v}</span>
                </div>
              ))}
            </div>

            {/* Diamond-rotated Trophy Medal Badge */}
            <div className="mt-8 flex items-center gap-5">
              <div className="flex flex-col items-center">
                <div
                  className={`flex h-16 w-16 rotate-45 items-center justify-center rounded-sm border-2 bg-slate-950/80 ${medalRingColors[report.medal]}`}
                >
                  <span className="-rotate-45 font-mono text-lg font-black">
                    {report.medal.charAt(0)}
                  </span>
                </div>
                <span className="mt-3 font-mono text-xs font-extrabold uppercase tracking-[0.18em] text-white">
                  {report.medal}
                </span>
              </div>
              <div className="space-y-1 font-mono text-xs">
                <div className="flex items-center justify-between gap-6">
                  <span className="text-slate-400">TROPHY RATING</span>
                  <span className="font-bold text-emerald-300">{report.trophyScore}</span>
                </div>
                <div className="text-[10px] uppercase tracking-wider text-slate-400">
                  Ethical Harvest Check Passed
                </div>
              </div>
            </div>
          </div>

          {/* Bottom Rewards Strip */}
          <div className="mt-6 grid grid-cols-3 gap-2 border-t border-white/15 pt-4 font-mono">
            <div>
              <div className="text-[10px] uppercase text-slate-400">XP</div>
              <div className="text-lg font-extrabold text-emerald-300">+{report.xpEarned}</div>
            </div>
            <div>
              <div className="text-[10px] uppercase text-slate-400">Cash</div>
              <div className="text-lg font-extrabold text-amber-300">+{report.creditsEarned}₡</div>
            </div>
            <div>
              <div className="text-[10px] uppercase text-slate-400">Score</div>
              <div className="text-lg font-extrabold text-cyan-200">{report.trophyScore}</div>
            </div>
          </div>
        </div>

        {/* CENTER PANEL: Interactable 1:1 3D Holographic X-Ray Viewer */}
        <div className="relative flex flex-col items-center justify-center p-4 lg:col-span-6">
          <div className="pointer-events-none mb-2 rounded-full border border-cyan-400/35 bg-[#040d18]/75 px-4 py-1 font-mono text-[10px] uppercase tracking-[0.16em] text-cyan-200 backdrop-blur-sm">
            Drag to Rotate 3D X-Ray • Scroll to Zoom
          </div>
          <div className="w-full max-w-[600px]">
            <HarvestXray3D
              speciesId={report.speciesId}
              isMale={report.isMale}
              hitOrgan={report.hitOrgan}
              wounds={wounds}
              activeWoundIndex={selectedHitIdx}
              killedByPredator={report.killedByPredator}
            />
          </div>
          <div className="pointer-events-none mt-2 flex flex-wrap justify-center gap-4 font-mono text-[10px] uppercase tracking-wider text-cyan-100/80">
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-rose-500 shadow-[0_0_8px_#f43f5e]" />
              Struck Organ
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-amber-300" />
              Exact Entry Point
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-0.5 w-4 bg-white" />
              Shot Trajectory
            </span>
          </div>
        </div>

        {/* RIGHT PANEL: Full Wound History List + Selected Shot Details */}
        <div className="flex flex-col justify-between border-l border-slate-200/15 bg-gradient-to-b from-[#0f172a]/80 via-[#09121f]/82 to-[#060d18]/88 p-6 backdrop-blur-md lg:col-span-3">
          <div>
            <div className="bg-amber-500 px-3 py-1 font-mono text-xs font-black uppercase tracking-wider text-slate-950">
              Hit #{wounds.length > 0 ? selectedHitIdx + 1 : 1}
              {wounds.length > 1 ? ` of ${wounds.length}` : ''}
            </div>

            <div className="mt-4 space-y-2.5 font-mono text-xs">
              <div className="flex items-center justify-between border-b border-white/10 pb-1.5">
                <span className="text-slate-400">WEAPON</span>
                <span className="font-bold text-emerald-300">
                  {activeWound ? activeWound.weaponName : report.weaponName}
                </span>
              </div>
              <div className="flex items-center justify-between border-b border-white/10 pb-1.5">
                <span className="text-slate-400">AMMO</span>
                <span className="font-bold text-emerald-300">
                  {activeWound ? activeWound.ammoName : report.ammoName}
                </span>
              </div>
              <div className="flex items-center justify-between border-b border-white/10 pb-1.5">
                <span className="text-slate-400">DISTANCE</span>
                <span className="font-bold text-emerald-300">
                  {report.killedByPredator
                    ? '—'
                    : `${activeWound ? activeWound.distance : report.shotDistance} m`}
                </span>
              </div>
              <div className="flex items-center justify-between border-b border-white/10 pb-1.5">
                <span className="text-slate-400">LETHALITY</span>
                <span className="font-bold text-amber-300">
                  {report.killedByPredator
                    ? 'Predator Kill'
                    : LETHALITY_DISPLAY_NAMES[
                        activeWound ? activeWound.lethality : report.lethality
                      ]}
                </span>
              </div>
              {activeWound && activeWound.overPenetrated && (
                <div className="text-[10px] font-bold uppercase text-cyan-300">
                  ● Over-Penetrated (Pass-Through)
                </div>
              )}
            </div>

            {/* Interactive List of EVERY Wound Sustained Until Death */}
            <div className="mt-5 max-h-[250px] space-y-1.5 overflow-y-auto pr-1">
              {wounds.length > 0 ? (
                wounds.map((wd, idx) => {
                  const isActive = idx === selectedHitIdx;
                  return (
                    <button
                      key={`wd-${idx}`}
                      type="button"
                      onClick={() => setSelectedHitIdx(idx)}
                      className={`flex w-full items-center justify-between border px-3 py-2 text-left font-mono text-[11px] transition ${
                        isActive
                          ? 'border-amber-400/85 bg-amber-500/20 text-white'
                          : 'border-white/10 bg-slate-900/55 text-slate-300 hover:border-cyan-400/45'
                      }`}
                    >
                      <div className="min-w-0 truncate">
                        <span className="mr-1.5 text-[10px] text-amber-300">#{idx + 1}</span>
                        <span className="font-bold uppercase">
                          {ORGAN_DISPLAY_NAMES[wd.organ]}
                        </span>
                      </div>
                      <span className="ml-2 shrink-0 text-[10px] text-slate-300">
                        {wd.distance}m
                      </span>
                    </button>
                  );
                })
              ) : (
                <div className="flex items-center justify-between border-y border-amber-400/60 bg-amber-500/15 px-3 py-2 font-mono text-xs">
                  <span className="font-bold uppercase text-amber-200">
                    {report.killedByPredator
                      ? 'PREDATOR TAKEDOWN'
                      : ORGAN_DISPLAY_NAMES[report.hitOrgan]}
                  </span>
                  <span className="font-extrabold text-white">100%</span>
                </div>
              )}
            </div>
          </div>

          <div className="mt-6 space-y-2">
            <button
              onClick={onCollect}
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-amber-300/90 bg-amber-500 py-3 font-mono text-sm font-black uppercase tracking-wider text-slate-950 shadow-[0_0_20px_rgba(245,158,11,0.35)] transition hover:bg-amber-400"
            >
              <span>[{interactKeyLabel}]</span>
              <span>Accept &amp; Resume Hunt</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

const RESOLUTION_OPTIONS: {
  id: ResolutionPreset;
  label: string;
  scale: number;
  desc: string;
}[] = [
  { id: 'retro', label: 'Retro PS2 (65%)', scale: 0.65, desc: 'Chunkier dithering & max FPS' },
  { id: 'balanced', label: 'Balanced (85%)', scale: 0.85, desc: 'Smooth performance & clarity' },
  { id: 'native', label: 'Native (100%)', scale: 1.0, desc: 'Crisp 1:1 display pixels' },
  { id: 'high', label: 'Supersampled (135%)', scale: 1.35, desc: 'Extra sharp long-range optics' },
];

export function SettingsModal({
  settings,
  isFullscreen,
  embedded = false,
  onUpdateSettings,
  onToggleFullscreen,
  onClose,
}: {
  settings: GameSettings;
  isFullscreen: boolean;
  embedded?: boolean;
  onUpdateSettings: (next: Partial<GameSettings>) => void;
  onToggleFullscreen: () => void;
  onClose: () => void;
}) {
  const [settingsCat, setSettingsCat] = React.useState<'display' | 'audio' | 'controls'>('display');
  const [listeningAction, setListeningAction] = React.useState<KeybindAction | null>(null);
  const [listeningPadAction, setListeningPadAction] = React.useState<GamepadAction | null>(null);
  const [connectedPadId, setConnectedPadId] = React.useState<string | null>(null);
  const viewportW = typeof window !== 'undefined' ? window.innerWidth : 1920;
  const viewportH = typeof window !== 'undefined' ? window.innerHeight : 1080;

  useEffect(() => {
    if (settingsCat !== 'controls') {
      setListeningAction(null);
      setListeningPadAction(null);
    }
  }, [settingsCat]);

  // Poll Xbox/USB/Bluetooth controller connection status & button remap capture
  useEffect(() => {
    if (settingsCat !== 'controls') return;
    let raf = 0;
    const tick = () => {
      const pad = getFirstConnectedGamepad();
      setConnectedPadId(pad ? pad.id : null);
      if (pad && listeningPadAction) {
        for (let i = 0; i < pad.buttons.length; i++) {
          if (isGamepadButtonDown(pad, i)) {
            onUpdateSettings({
              gamepadBindings: {
                ...settings.gamepadBindings,
                [listeningPadAction]: i,
              },
            });
            setListeningPadAction(null);
            return;
          }
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [settingsCat, listeningPadAction, settings.gamepadBindings, onUpdateSettings]);

  const padBtnCounts = React.useMemo(() => {
    const counts = new Map<number, number>();
    for (const btn of Object.values(settings.gamepadBindings)) {
      if (btn >= 0) counts.set(btn, (counts.get(btn) ?? 0) + 1);
    }
    return counts;
  }, [settings.gamepadBindings]);

  useEffect(() => {
    if (!listeningAction && !listeningPadAction) return;
    const onCaptureKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setListeningAction(null);
        setListeningPadAction(null);
        return;
      }
      if (!listeningAction) return;
      e.preventDefault();
      e.stopPropagation();
      onUpdateSettings({
        keybindings: {
          ...settings.keybindings,
          [listeningAction]: e.code,
        },
      });
      setListeningAction(null);
    };
    const onCaptureWheel = (e: WheelEvent) => {
      if (!listeningAction || e.deltaY === 0) return;
      e.preventDefault();
      e.stopPropagation();
      const wheelCode = e.deltaY < 0 ? 'WheelUp' : 'WheelDown';
      onUpdateSettings({
        keybindings: {
          ...settings.keybindings,
          [listeningAction]: wheelCode,
        },
      });
      setListeningAction(null);
    };
    window.addEventListener('keydown', onCaptureKey, true);
    window.addEventListener('wheel', onCaptureWheel, { capture: true, passive: false });
    return () => {
      window.removeEventListener('keydown', onCaptureKey, true);
      window.removeEventListener('wheel', onCaptureWheel, true);
    };
  }, [listeningAction, listeningPadAction, settings.keybindings, onUpdateSettings]);

  const keyCounts = React.useMemo(() => {
    const counts = new Map<string, number>();
    for (const code of Object.values(settings.keybindings)) {
      if (code) counts.set(code, (counts.get(code) ?? 0) + 1);
    }
    return counts;
  }, [settings.keybindings]);

  const body = (
    <>
      {!embedded && (
        <div className="mb-5 flex items-center justify-between border-b border-slate-700 pb-3">
          <div>
            <h2 className="text-xl font-bold text-cyan-300">
              Settings &amp; Controls
            </h2>
            <p className="text-xs text-slate-400">
              Adjust display settings, camera sensitivity, or review keybinds.
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-semibold hover:bg-slate-700"
          >
            Resume Hunt
          </button>
        </div>
      )}

      {/* Settings Sub-Categories: Display & Camera | Controls */}
      <div className="mb-5 flex items-center gap-2 border-b border-slate-800 pb-3">
        <button
          onClick={() => setSettingsCat('display')}
          className={`rounded-lg px-4 py-1.5 text-xs font-bold transition ${
            settingsCat === 'display'
              ? 'border border-cyan-400/70 bg-cyan-500/20 text-cyan-100'
              : 'border border-transparent bg-slate-900/60 text-slate-300 hover:bg-slate-800'
          }`}
        >
          Display &amp; Camera
        </button>
        <button
          onClick={() => setSettingsCat('audio')}
          className={`rounded-lg px-4 py-1.5 text-xs font-bold transition ${
            settingsCat === 'audio'
              ? 'border border-cyan-400/70 bg-cyan-500/20 text-cyan-100'
              : 'border border-transparent bg-slate-900/60 text-slate-300 hover:bg-slate-800'
          }`}
        >
          Audio
        </button>
        <button
          onClick={() => setSettingsCat('controls')}
          className={`rounded-lg px-4 py-1.5 text-xs font-bold transition ${
            settingsCat === 'controls'
              ? 'border border-cyan-400/70 bg-cyan-500/20 text-cyan-100'
              : 'border border-transparent bg-slate-900/60 text-slate-300 hover:bg-slate-800'
          }`}
        >
          Controls
        </button>
      </div>

      {settingsCat === 'display' && (
        <>
          {/* Display Mode (Fullscreen / Windowed) */}
          <div className="mb-5 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-sm font-bold text-white">Display Mode</div>
                <div className="text-xs text-slate-400">
                  Currently: {isFullscreen ? 'Fullscreen' : 'Windowed'}
                </div>
              </div>
              <button
                onClick={onToggleFullscreen}
                className={`rounded-lg px-4 py-2 text-xs font-bold transition ${
                  isFullscreen
                    ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                    : 'bg-cyan-400 text-slate-950 hover:bg-cyan-300'
                }`}
              >
                {isFullscreen ? 'Switch to Windowed' : 'Switch to Fullscreen'}
              </button>
            </div>
          </div>

          {/* Measurement Units Toggle (Metric vs Imperial) */}
          <div className="mb-5 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
            <div className="mb-2 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-white">Measurement Units</h3>
                <p className="text-[11px] text-slate-400">
                  Switch distances, weights, and projectile velocities between Metric and Imperial.
                </p>
              </div>
              <span className="rounded border border-cyan-400/40 bg-cyan-950/40 px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-cyan-200">
                {(settings.measurementSystem ?? 'metric') === 'metric' ? 'Metric' : 'Imperial'}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => onUpdateSettings({ measurementSystem: 'metric' })}
                className={`rounded-xl border p-3 text-left transition ${
                  (settings.measurementSystem ?? 'metric') === 'metric'
                    ? 'border-cyan-300 bg-cyan-950/50 text-white shadow-[0_0_14px_rgba(34,211,238,0.2)]'
                    : 'border-slate-700 bg-slate-900/60 text-slate-300 hover:border-slate-500'
                }`}
              >
                <div className="text-xs font-extrabold">Metric (SI)</div>
                <div className="mt-0.5 font-mono text-[10px] text-slate-400">
                  m • km • kg • m/s • km/h
                </div>
              </button>
              <button
                type="button"
                onClick={() => onUpdateSettings({ measurementSystem: 'imperial' })}
                className={`rounded-xl border p-3 text-left transition ${
                  settings.measurementSystem === 'imperial'
                    ? 'border-cyan-300 bg-cyan-950/50 text-white shadow-[0_0_14px_rgba(34,211,238,0.2)]'
                    : 'border-slate-700 bg-slate-900/60 text-slate-300 hover:border-slate-500'
                }`}
              >
                <div className="text-xs font-extrabold">Imperial (US)</div>
                <div className="mt-0.5 font-mono text-[10px] text-slate-400">
                  yd • mi • lb • fps • mph
                </div>
              </button>
            </div>
          </div>

          {/* Show FPS Toggle */}
          <div className="mb-5 flex items-center justify-between gap-4 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
            <div>
              <h3 className="text-sm font-bold text-white">Show FPS Counter</h3>
              <p className="text-[11px] text-slate-400">
                Display a live frames-per-second telemetry readout in the top-left HUD.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={Boolean(settings.showFps)}
              onClick={() => onUpdateSettings({ showFps: !settings.showFps })}
              className={`relative h-7 w-13 shrink-0 rounded-full border transition ${
                settings.showFps
                  ? 'border-cyan-300 bg-cyan-500/30 shadow-[0_0_12px_rgba(34,211,238,0.28)]'
                  : 'border-slate-700 bg-slate-900'
              }`}
            >
              <span
                className={`absolute top-0.5 h-5.5 w-5.5 rounded-full transition-all ${
                  settings.showFps
                    ? 'left-[26px] bg-cyan-300'
                    : 'left-0.5 bg-slate-400'
                }`}
              />
            </button>
          </div>

          {/* Input Device Selector (fixes touchscreen laptops/PCs & lets players lock their preferred device) */}
          <div className="mb-5 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-white">Input Device</h3>
                <p className="text-[11px] text-slate-400">
                  Lock your input method — pick <span className="text-slate-200">Keyboard &amp; Mouse</span> if you play on a touchscreen PC/laptop.
                </p>
              </div>
              <span className="rounded border border-cyan-400/40 bg-cyan-950/40 px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-cyan-200">
                {settings.inputDeviceMode === 'kbm'
                  ? 'PC'
                  : settings.inputDeviceMode === 'gamepad'
                    ? 'Pad'
                    : settings.inputDeviceMode === 'touch'
                      ? 'Touch'
                      : 'Auto'}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {(
                [
                  { id: 'auto', title: 'Auto Detect', sub: 'Switches live' },
                  { id: 'kbm', title: 'Keyboard & Mouse', sub: 'Desktop / Laptop' },
                  { id: 'gamepad', title: 'Controller', sub: 'Xbox / Gamepad' },
                  { id: 'touch', title: 'Touch / Mobile', sub: 'Phone / Tablet' },
                ] as const
              ).map((opt) => {
                const active = (settings.inputDeviceMode ?? 'auto') === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() =>
                      onUpdateSettings({
                        inputDeviceMode: opt.id,
                        touchControlsMode: opt.id === 'touch' ? 'on' : opt.id === 'auto' ? 'auto' : 'off',
                      })
                    }
                    className={`rounded-xl border p-2.5 text-left transition ${
                      active
                        ? 'border-cyan-300 bg-cyan-950/55 text-white shadow-[0_0_14px_rgba(34,211,238,0.22)]'
                        : 'border-slate-700 bg-slate-900/60 text-slate-300 hover:border-slate-500'
                    }`}
                  >
                    <div className="text-[11px] font-extrabold leading-tight">{opt.title}</div>
                    <div className="mt-0.5 font-mono text-[9.5px] text-slate-400">{opt.sub}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Resolution Scale (1080p target cap + fine-grained slider for mobile tuning) */}
          <div className="mb-5 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
            {(() => {
              const deviceDpr =
                typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
              const isMobile = viewportW < 900 || viewportH <= 540;
              const maxDim = Math.max(viewportW, viewportH, 1);
              const minDim = Math.min(viewportW, viewportH, 1);
              const cap1080Ratio = Math.min(1920 / maxDim, 1080 / minDim);
              const baseRatio = isMobile
                ? Math.min(Math.max(deviceDpr, 1.0), cap1080Ratio)
                : settings.resolutionPreset === 'high'
                  ? Math.min(deviceDpr * 1.15, 2.0)
                  : Math.min(deviceDpr, 2.0);
              const curScale = Math.max(0.4, Math.min(1.0, settings.renderScale ?? 1.0));
              const effRatio = Math.max(0.4, baseRatio * curScale);
              const outW = Math.round(viewportW * effRatio);
              const outH = Math.round(viewportH * effRatio);
              return (
                <>
                  <div className="mb-2.5 flex items-center justify-between">
                    <span className="text-sm font-bold text-white">
                      Render Resolution{isMobile ? ' (1080p Mobile Cap)' : ''}
                    </span>
                    <span className="font-mono text-xs text-cyan-300">
                      {outW} × {outH} ({Math.round(curScale * 100)}%)
                    </span>
                  </div>

                  {/* Fine-grained Render Resolution Slider */}
                  <div className="mb-3 rounded-lg border border-cyan-500/25 bg-slate-900/60 px-3 py-2.5">
                    <div className="mb-1.5 flex items-center justify-between text-[11px]">
                      <span className="font-semibold text-slate-200">
                        Render Scale Slider
                      </span>
                      <span className="font-mono font-bold text-cyan-300">
                        {Math.round(curScale * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.4}
                      max={1.0}
                      step={0.05}
                      value={curScale}
                      onChange={(e) =>
                        onUpdateSettings({ renderScale: Number(e.target.value) })
                      }
                      className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-slate-700 accent-cyan-400"
                    />
                    <div className="mt-1 flex justify-between font-mono text-[9.5px] text-slate-400">
                      <span>40% Fast</span>
                      <span>70% Mobile Balanced</span>
                      <span>100% 1080p</span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    {RESOLUTION_OPTIONS.map((opt) => {
                      const active = settings.resolutionPreset === opt.id;
                      const presetScale =
                        opt.id === 'retro'
                          ? 0.55
                          : opt.id === 'balanced'
                            ? 0.75
                            : 1.0;
                      return (
                        <button
                          key={opt.id}
                          onClick={() =>
                            onUpdateSettings({
                              resolutionPreset: opt.id,
                              renderScale: presetScale,
                            })
                          }
                          className={`rounded-xl border p-3 text-left transition ${
                            active
                              ? 'border-cyan-400 bg-cyan-950/60 text-cyan-100'
                              : 'border-slate-700 bg-slate-900/70 text-slate-300 hover:border-slate-500'
                          }`}
                        >
                          <div className="text-xs font-bold">{opt.label}</div>
                          <div className="mt-0.5 text-[11px] text-slate-400">
                            {opt.desc}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </>
              );
            })()}
          </div>

          {/* Camera FOV (all perspectives: on-foot, hover bike, tree stand, chair — PC, phone & tablet) */}
          <div className="mb-5 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-sm font-bold text-white">Camera FOV</span>
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs font-bold text-cyan-300">
                  {Math.round(settings.cameraFov ?? 72)}°
                </span>
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ cameraFov: 72 })}
                  className="rounded bg-slate-800 px-2 py-0.5 text-[10px] text-slate-300 hover:bg-slate-700"
                >
                  Reset
                </button>
              </div>
            </div>
            <input
              type="range"
              min={55}
              max={110}
              step={1}
              value={Math.round(settings.cameraFov ?? 72)}
              onChange={(e) =>
                onUpdateSettings({ cameraFov: parseInt(e.target.value, 10) })
              }
              className="w-full accent-cyan-400 cursor-pointer"
            />
            <div className="mt-1 flex justify-between text-[10px] text-slate-500">
              <span>55° (Narrow)</span>
              <span>72° (Default)</span>
              <span>110° (Wide)</span>
            </div>
          </div>

          {/* Camera Sensitivity */}
          <div className="mb-5 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-sm font-bold text-white">Camera Sensitivity</span>
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs font-bold text-cyan-300">
                  {settings.cameraSensitivity.toFixed(2)}x
                </span>
                <button
                  onClick={() => onUpdateSettings({ cameraSensitivity: 1.0 })}
                  className="rounded bg-slate-800 px-2 py-0.5 text-[10px] text-slate-300 hover:bg-slate-700"
                >
                  Reset
                </button>
              </div>
            </div>
            <input
              type="range"
              min={0.25}
              max={2.5}
              step={0.05}
              value={settings.cameraSensitivity}
              onChange={(e) =>
                onUpdateSettings({ cameraSensitivity: parseFloat(e.target.value) })
              }
              className="w-full accent-cyan-400 cursor-pointer"
            />
            <div className="mt-1 flex justify-between text-[10px] text-slate-500">
              <span>0.25x (Slow / Precision)</span>
              <span>1.00x (Default)</span>
              <span>2.50x (Fast)</span>
            </div>
          </div>

          {/* Hip-Fire Crosshair Selector (8 Styles) */}
          <div className="mb-5 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
            <div className="mb-2.5 flex items-center justify-between">
              <span className="text-sm font-bold text-white">Main Dot Crosshair</span>
              <span className="font-mono text-[11px] text-cyan-300">
                {CROSSHAIR_OPTIONS.find((c) => c.id === settings.crosshairStyle)?.label}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {CROSSHAIR_OPTIONS.map((opt) => {
                const active = settings.crosshairStyle === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onUpdateSettings({ crosshairStyle: opt.id })}
                    className={`flex flex-col items-center gap-1 rounded-xl border p-2.5 transition ${
                      active
                        ? 'border-cyan-400 bg-cyan-950/60 text-cyan-100 shadow-[0_0_12px_rgba(34,211,238,0.2)]'
                        : 'border-slate-700 bg-slate-900/70 text-slate-300 hover:border-slate-500'
                    }`}
                  >
                    <CrosshairSvg styleId={opt.id} size={34} />
                    <span className="text-[10px] font-semibold">{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Scope Crosshair Selector (4 Styles) */}
          <div className="mb-5 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
            <div className="mb-2.5 flex items-center justify-between">
              <span className="text-sm font-bold text-white">Scope Crosshair</span>
              <span className="font-mono text-[11px] text-cyan-300">
                {SCOPE_RETICLE_OPTIONS.find((s) => s.id === settings.scopeReticleStyle)?.label}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {SCOPE_RETICLE_OPTIONS.map((opt) => {
                const active = settings.scopeReticleStyle === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onUpdateSettings({ scopeReticleStyle: opt.id })}
                    className={`flex flex-col items-center gap-1.5 rounded-xl border p-2.5 transition ${
                      active
                        ? 'border-cyan-400 bg-cyan-950/60 text-cyan-100 shadow-[0_0_12px_rgba(34,211,238,0.2)]'
                        : 'border-slate-700 bg-slate-900/70 text-slate-300 hover:border-slate-500'
                    }`}
                  >
                    <ScopeReticleSvg styleId={opt.id} preview />
                    <span className="text-[10px] font-semibold">{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </>
      )}

      {settingsCat === 'audio' && (
        <div className="mb-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/60 px-4 py-2.5 text-xs">
            <span className="text-slate-300">
              All channels are capped at <span className="font-mono font-bold text-cyan-300">100%</span> of intended mix to preserve fair stealth hunting.
            </span>
            <button
              type="button"
              onClick={() => onUpdateSettings({ audio: { ...DEFAULT_AUDIO_SETTINGS } })}
              className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1 text-[11px] font-semibold text-slate-200 transition hover:border-cyan-400/60 hover:bg-slate-700"
            >
              Reset Mix
            </button>
          </div>

          <div className="space-y-2.5 rounded-xl border border-slate-800 bg-slate-950/60 p-4 text-xs">
            {(
              [
                { key: 'master', label: 'Master Volume', desc: 'Overall game volume cap' },
                { key: 'sfx', label: 'Weapons & SFX', desc: 'Gunfire, bow release, hit markers & UI chimes' },
                { key: 'ambient', label: 'Rain & Ambient', desc: 'Light rain, storms & atmospheric wind' },
                { key: 'wildlife', label: 'Wildlife Calls & Grunts', desc: 'Mating calls, grunts, eating & alert barks' },
                { key: 'footsteps', label: 'Footsteps', desc: 'Player & animal walking/running steps' },
              ] as { key: keyof AudioSettings; label: string; desc: string }[]
            ).map((ch) => {
              const val = Math.min(1, Math.max(0, settings.audio[ch.key]));
              return (
                <div key={ch.key} className="rounded-lg bg-slate-900/55 px-3 py-2.5">
                  <div className="mb-1 flex items-center justify-between">
                    <div>
                      <span className="font-bold text-white">{ch.label}</span>
                      <span className="ml-2 text-[10px] text-slate-400">{ch.desc}</span>
                    </div>
                    <span className="font-mono text-xs font-bold tabular-nums text-cyan-300">
                      {Math.round(val * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.02}
                    value={val}
                    onChange={(e) =>
                      onUpdateSettings({
                        audio: {
                          ...settings.audio,
                          [ch.key]: Math.min(1, Math.max(0, parseFloat(e.target.value))),
                        },
                      })
                    }
                    className="w-full cursor-pointer accent-cyan-400"
                  />
                </div>
              );
            })}
          </div>
        </div>
      )}

      {settingsCat === 'controls' && (
        <div className="mb-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/60 px-4 py-2.5 text-xs">
            <span className="text-slate-300">
              {listeningAction ? (
                <span className="font-semibold text-amber-300">
                  Press any key to rebind (ESC to cancel)...
                </span>
              ) : (
                'Click any keybind button below to remap it. Changes save automatically.'
              )}
            </span>
            <button
              onClick={() => {
                setListeningAction(null);
                onUpdateSettings({ keybindings: { ...DEFAULT_KEYBINDINGS } });
              }}
              className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1 text-[11px] font-semibold text-slate-200 transition hover:border-cyan-400/60 hover:bg-slate-700"
            >
              Reset Defaults
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {KEYBIND_CATEGORIES.map((cat) => (
              <div
                key={cat.id}
                className={`rounded-xl border border-slate-800 bg-slate-950/60 p-4 text-xs ${
                  cat.id === 'menus' ? 'md:col-span-2' : ''
                }`}
              >
                <div className={`mb-2.5 font-bold ${cat.accent}`}>{cat.title}</div>
                <div
                  className={
                    cat.id === 'menus'
                      ? 'grid grid-cols-1 gap-x-5 gap-y-1.5 sm:grid-cols-2'
                      : 'space-y-1.5'
                  }
                >
                  {cat.actions.map((action) => {
                    const boundCode = settings.keybindings[action.id];
                    const isListening = listeningAction === action.id;
                    const isDuplicate = (keyCounts.get(boundCode) ?? 0) > 1;
                    return (
                      <div
                        key={action.id}
                        className="flex items-center justify-between gap-2 rounded-lg bg-slate-900/50 px-2.5 py-1.5"
                      >
                        <span className="text-slate-300">{action.label}</span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              setListeningAction(isListening ? null : action.id)
                            }
                            title={
                              isDuplicate
                                ? 'This key is also bound to another action'
                                : 'Click to remap (keyboard or scroll wheel)'
                            }
                            className={`min-w-[84px] rounded-md border px-2.5 py-1 font-mono text-[11px] font-bold transition ${
                              isListening
                                ? 'animate-pulse border-amber-400 bg-amber-500/20 text-amber-200'
                                : isDuplicate
                                  ? 'border-amber-500/70 bg-amber-950/40 text-amber-200 hover:border-amber-400'
                                  : boundCode
                                    ? 'border-slate-700 bg-slate-800 text-cyan-200 hover:border-cyan-400 hover:bg-slate-700'
                                    : 'border-slate-800 bg-slate-900 text-slate-500 hover:border-cyan-400 hover:text-cyan-200'
                            }`}
                          >
                            {isListening ? 'Press key...' : formatKeyCode(boundCode)}
                          </button>
                          {(action.id === 'prevSlot' || action.id === 'nextSlot') && boundCode && (
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateSettings({
                                  keybindings: {
                                    ...settings.keybindings,
                                    [action.id]: '',
                                  },
                                })
                              }
                              title="Unbind"
                              className="rounded border border-slate-700 bg-slate-900 px-1.5 py-1 text-[10px] text-slate-400 hover:border-rose-500/60 hover:text-rose-300"
                            >
                              ✕
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          <div className="rounded-xl border border-slate-800/80 bg-slate-950/40 px-4 py-2.5 text-[11px] text-slate-400">
            <span className="font-semibold text-slate-200">Fixed Controls:</span>{' '}
            <span className="font-mono text-white">LMB / RMB</span> Fire &amp; Scope •{' '}
            <span className="font-mono text-white">Scroll (Scoped)</span> 6x / 10x Zoom •{' '}
            <span className="font-mono text-white">1–9</span> Tool Belt Slots •{' '}
            <span className="font-mono text-white">ESC</span> Pause / Unpause
          </div>

          {/* Xbox One / Xbox 360 Controller (USB & Bluetooth) */}
          <div className="mt-4 space-y-3 border-t border-cyan-500/20 pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/60 px-4 py-2.5 text-xs">
              <div>
                <div className="font-bold text-cyan-300">
                  Xbox One / Xbox 360 Controller (USB &amp; Bluetooth)
                </div>
                <div className="mt-0.5 text-[11px]">
                  {connectedPadId ? (
                    <span className="text-emerald-300">
                      ● Connected: {connectedPadId}
                    </span>
                  ) : (
                    <span className="text-slate-400">
                      ○ No controller detected — plug in USB or pair Bluetooth &amp; press any button
                    </span>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setListeningPadAction(null);
                  onUpdateSettings({
                    gamepadBindings: { ...CLEAN_DEFAULT_GAMEPAD_BINDINGS },
                    gamepadSensitivity: 1.0,
                  });
                }}
                className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1 text-[11px] font-semibold text-slate-200 transition hover:border-cyan-400/60 hover:bg-slate-700"
              >
                Reset Controller
              </button>
            </div>

            {listeningPadAction && (
              <div className="rounded-lg border border-amber-400/60 bg-amber-950/50 px-3 py-2 text-center font-mono text-xs font-semibold text-amber-200">
                Press any Xbox controller button or trigger to bind (ESC to cancel)...
              </div>
            )}

            {/* Right Stick Sensitivity */}
            <div className="rounded-xl border border-slate-800 bg-slate-950/60 px-4 py-2.5 text-xs">
              <div className="mb-1.5 flex items-center justify-between">
                <span className="font-semibold text-slate-200">Stick Look Sensitivity</span>
                <span className="font-mono font-bold text-cyan-300">
                  {settings.gamepadSensitivity.toFixed(2)}x
                </span>
              </div>
              <input
                type="range"
                min={0.4}
                max={3.0}
                step={0.05}
                value={settings.gamepadSensitivity}
                onChange={(e) =>
                  onUpdateSettings({ gamepadSensitivity: parseFloat(e.target.value) })
                }
                className="w-full cursor-pointer accent-cyan-400"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {GAMEPAD_ACTION_CATEGORIES.map((cat) => (
                <div
                  key={cat.id}
                  className={`rounded-xl border border-slate-800 bg-slate-950/60 p-4 text-xs ${
                    cat.id === 'menus' ? 'md:col-span-2' : ''
                  }`}
                >
                  <div className={`mb-2.5 font-bold ${cat.accent}`}>{cat.title}</div>
                  <div
                    className={
                      cat.id === 'menus'
                        ? 'grid grid-cols-1 gap-x-5 gap-y-1.5 sm:grid-cols-2'
                        : 'space-y-1.5'
                    }
                  >
                    {cat.actions.map((action) => {
                      const boundBtn = settings.gamepadBindings[action.id];
                      const isListening = listeningPadAction === action.id;
                      const isDup = boundBtn >= 0 && (padBtnCounts.get(boundBtn) ?? 0) > 1;
                      return (
                        <div
                          key={action.id}
                          className="flex items-center justify-between gap-2 rounded-lg bg-slate-900/50 px-2.5 py-1.5"
                        >
                          <span className="text-slate-300">{action.label}</span>
                          <button
                            type="button"
                            onClick={() => {
                              setListeningAction(null);
                              setListeningPadAction(isListening ? null : action.id);
                            }}
                            className={`min-w-[92px] rounded-md border px-2.5 py-1 font-mono text-[11px] font-bold transition ${
                              isListening
                                ? 'animate-pulse border-amber-400 bg-amber-500/20 text-amber-200'
                                : isDup
                                  ? 'border-amber-500/70 bg-amber-950/40 text-amber-200 hover:border-amber-400'
                                  : boundBtn < 0
                                    ? 'border-slate-800 bg-slate-900 text-slate-500 hover:border-cyan-400/50'
                                    : 'border-slate-700 bg-slate-800 text-emerald-200 hover:border-cyan-400 hover:bg-slate-700'
                            }`}
                          >
                            {isListening ? 'Press btn...' : formatXboxButton(boundBtn)}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {!embedded && (
        <button
          onClick={onClose}
          className="w-full rounded-xl bg-cyan-400 py-2.5 text-sm font-extrabold text-slate-950 hover:bg-cyan-300"
        >
          Apply &amp; Return
        </button>
      )}
    </>
  );

  if (embedded) return body;
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-md">
      <div className="w-full max-w-xl rounded-2xl border border-cyan-500/40 bg-slate-900 p-6 text-slate-100 shadow-2xl">
        {body}
      </div>
    </div>
  );
}
