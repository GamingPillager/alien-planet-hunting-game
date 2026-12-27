'use client';

import React from 'react';
import {
  AMMO_DEFS,
  EQUIPMENT_DEFS,
  PERK_DEFS,
  SPECIES_CONFIGS,
  WEAPON_DEFS,
} from '@/lib/game/config';
import { getScheduledActivity } from '@/lib/game/animals';
import {
  AmmoTypeId,
  EquipmentId,
  GameSettings,
  HarvestReport,
  HUDState,
  PerkId,
  ResolutionPreset,
  SpeciesId,
  WeaponId,
} from '@/lib/game/types';
import {
  AmmoIllustration,
  EquipmentIllustration,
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
  onBuyWeapon,
  onSelectWeapon,
  onBuyAmmo,
  onBuyEquipment,
  onOpenInventory,
}: ModalProps & {
  onBuyWeapon: (id: WeaponId) => void;
  onSelectWeapon: (id: WeaponId | null) => void;
  onBuyAmmo: (id: AmmoTypeId) => void;
  onBuyEquipment: (id: EquipmentId) => void;
  onOpenInventory: () => void;
}) {
  const weapons = Object.values(WEAPON_DEFS).filter((w) => w.category !== 'optic');
  const ammos = Object.values(AMMO_DEFS);
  const equipment = Object.values(EQUIPMENT_DEFS);

  const body = (
    <>
      {!embedded && (
        <div className="mb-4 flex items-center justify-between border-b border-slate-700 pb-3">
          <div>
            <h2 className="text-xl font-bold text-cyan-300">
              Expedition Armory & Supply
            </h2>
            <p className="text-xs text-slate-400">
              Purchase silent bows, carbines, armor-piercing rounds, and deployable tree stands.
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
                      disabled={hud.credits < w.price}
                      onClick={() => onBuyWeapon(w.id)}
                      className="w-full rounded-lg border border-amber-400/35 bg-amber-950/55 py-2 text-xs font-bold text-amber-200 transition hover:bg-amber-500 hover:text-slate-950 disabled:border-slate-800 disabled:bg-slate-900/60 disabled:text-slate-500"
                    >
                      Buy for {w.price} ₡
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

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
                disabled={hud.credits < a.cost}
                onClick={() => onBuyAmmo(a.id)}
                className="shrink-0 rounded-lg border border-emerald-400/50 bg-emerald-600/85 px-3.5 py-2 text-xs font-bold text-white shadow hover:bg-emerald-500 disabled:border-slate-800 disabled:bg-slate-800 disabled:text-slate-500"
              >
                +{a.packSize} ({a.cost}₡)
              </button>
            </div>
          ))}
        </div>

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
                      disabled={hud.credits < eq.price}
                      onClick={() => onBuyEquipment(eq.id)}
                      className="w-full rounded-lg border border-amber-400/35 bg-amber-950/55 py-1.5 text-xs font-bold text-amber-200 hover:bg-amber-500 hover:text-slate-950 disabled:border-slate-800 disabled:bg-slate-900/60 disabled:text-slate-500"
                    >
                      Buy for {eq.price} ₡
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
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

export function InventoryModal({
  hud,
  onClose,
  embedded = false,
  onSelectWeapon,
  onToggleEquipment,
  onEquipAmmo,
  onRecallStands,
  onOpenShop,
}: ModalProps & {
  onSelectWeapon: (id: WeaponId | null) => void;
  onToggleEquipment: (id: EquipmentId) => void;
  onEquipAmmo: (weaponId: WeaponId, ammoId: AmmoTypeId) => void;
  onRecallStands: () => void;
  onOpenShop: () => void;
}) {
  const ownedWeapons = hud.ownedWeapons.map((id) => WEAPON_DEFS[id]);
  const equipmentDefs = Object.values(EQUIPMENT_DEFS);
  const ownedAmmos = Object.values(AMMO_DEFS).filter(
    (a) => hud.ammoReserve[a.id] > 0 || a.weaponIds.some((wid) => hud.activeAmmoByWeapon[wid] === a.id && hud.ownedWeapons.includes(wid))
  );

  const body = (
    <>
      {!embedded && (
        <div className="mb-4 flex items-center justify-between border-b border-slate-700 pb-3">
          <div>
            <h2 className="text-xl font-bold text-emerald-300">
              Hunter Loadout & Inventory
            </h2>
            <p className="text-xs text-slate-400">
              Equip or unequip purchased weapons, optics, ammunition, and tree-stand equipment.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={onOpenShop}
              className="rounded-lg bg-cyan-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-cyan-500"
            >
              Shop [B] ({hud.credits}₡)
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

        {/* Equipment / Gear */}
        <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">
          Purchased Equipment & Field Gear
        </h3>
        <div className="mb-6 grid grid-cols-1 gap-3 md:grid-cols-2">
          {equipmentDefs.map((eq) => {
            const count = hud.ownedEquipment[eq.id] || 0;
            const deployed = eq.id === 'tree_stand' ? hud.deployedStandCount : 0;
            const equipped = hud.equippedEquipment[eq.id];
            const ownedAny = count > 0 || deployed > 0;

            return (
              <div
                key={eq.id}
                className="flex flex-col justify-between rounded-xl border border-slate-700 bg-slate-950/60 p-3.5"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-white">{eq.name}</span>
                    <span
                      className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                        equipped
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                          : ownedAny
                            ? 'bg-slate-800 text-slate-300'
                            : 'bg-slate-900 text-slate-500'
                      }`}
                    >
                      {equipped ? 'Equipped' : ownedAny ? 'Unequipped' : 'Not Purchased'}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-400">{eq.description}</p>
                  <div className="mt-2 text-[11px] text-cyan-300">
                    In Pack: {count}
                    {eq.id === 'tree_stand' && ` • Deployed on Trees: ${deployed}`}
                  </div>
                  {eq.id === 'tree_stand' && equipped && count > 0 && (
                    <div className="mt-1 text-[11px] text-amber-300">
                      Walk up to any tall tree and press [E] to mount stand.
                    </div>
                  )}
                </div>
                <div className="mt-3 flex gap-2">
                  {count > 0 ? (
                    <button
                      onClick={() => onToggleEquipment(eq.id)}
                      className={`flex-1 rounded-lg py-1.5 text-xs font-semibold ${
                        equipped
                          ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                          : 'bg-slate-800 text-emerald-200 hover:bg-slate-700'
                      }`}
                    >
                      {equipped ? 'Unequip' : 'Equip'}
                    </button>
                  ) : (
                    <button
                      onClick={onOpenShop}
                      className="flex-1 rounded-lg bg-slate-800 py-1.5 text-xs font-semibold text-slate-400 hover:bg-slate-700 hover:text-white"
                    >
                      {deployed > 0 ? 'All Stands Deployed' : `Buy in Shop (${eq.price}₡)`}
                    </button>
                  )}
                  {eq.id === 'tree_stand' && deployed > 0 && (
                    <button
                      onClick={onRecallStands}
                      className="rounded-lg border border-cyan-500/40 bg-cyan-950/60 px-3 py-1.5 text-xs font-semibold text-cyan-200 hover:bg-cyan-900/70"
                    >
                      Recall All
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Owned Weapons & Optics */}
        <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">
          Owned Weapons & Optics
        </h3>
        <div className="mb-6 grid grid-cols-1 gap-3 md:grid-cols-2">
          {ownedWeapons.map((w) => {
            const equipped = hud.activeWeaponId === w.id;
            const activeAmmo = AMMO_DEFS[hud.activeAmmoByWeapon[w.id]];
            return (
              <div
                key={w.id}
                className={`flex flex-col justify-between rounded-xl border p-3.5 ${
                  equipped
                    ? 'border-cyan-400/80 bg-cyan-950/30 shadow-[0_0_20px_rgba(34,211,238,0.14)]'
                    : 'border-slate-700/80 bg-slate-950/65'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="font-bold text-white">{w.name}</span>
                      <div>
                        <span
                          className={`mt-1 inline-block rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                            equipped
                              ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-400/40'
                              : 'bg-slate-800 text-slate-400'
                          }`}
                        >
                          {equipped ? 'Equipped' : 'Holstered'}
                        </span>
                      </div>
                    </div>
                    <WeaponIllustration weaponId={w.id} className="h-12 w-28 shrink-0" />
                  </div>
                  <p className="mt-1 text-xs text-slate-400">{w.description}</p>
                  {w.magSize > 0 && (
                    <div className="mt-1.5 text-[11px] text-slate-300">
                      Loaded Ammo: <span className="text-cyan-300">{activeAmmo.name}</span>
                    </div>
                  )}
                </div>
                <div className="mt-3">
                  <button
                    onClick={() => onSelectWeapon(equipped ? null : w.id)}
                    className={`w-full rounded-lg py-1.5 text-xs font-semibold ${
                      equipped
                        ? 'bg-cyan-500 text-slate-950 hover:bg-cyan-400'
                        : 'bg-slate-800 text-cyan-200 hover:bg-slate-700'
                    }`}
                  >
                    {equipped ? 'Unequip (Holster)' : 'Equip to Hands'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Owned Ammunition */}
        <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">
          Ammunition & Arrows in Pack
        </h3>
        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
          {ownedAmmos.map((a) => {
            const compatibleOwned = a.weaponIds.filter((wid) =>
              hud.ownedWeapons.includes(wid)
            );
            return (
              <div
                key={a.id}
                className="flex items-center justify-between rounded-xl border border-slate-700 bg-slate-950/60 p-3"
              >
                <div className="pr-2">
                  <div className="text-sm font-semibold text-white">{a.name}</div>
                  <div className="text-[11px] text-cyan-300">
                    Reserve: {hud.ammoReserve[a.id]} • Pen: {a.penetration}x
                  </div>
                </div>
                <div className="flex flex-col gap-1">
                  {compatibleOwned.map((wid) => {
                    const isLoaded = hud.activeAmmoByWeapon[wid] === a.id;
                    return (
                      <button
                        key={wid}
                        disabled={isLoaded || hud.ammoReserve[a.id] <= 0}
                        onClick={() => onEquipAmmo(wid, a.id)}
                        className={`rounded-md px-2.5 py-1 text-[11px] font-semibold ${
                          isLoaded
                            ? 'bg-emerald-600/40 text-emerald-200'
                            : 'bg-slate-800 text-cyan-200 hover:bg-slate-700 disabled:text-slate-500'
                        }`}
                      >
                        {isLoaded
                          ? `Equipped (${WEAPON_DEFS[wid].name.split(' ')[0]})`
                          : `Load in ${WEAPON_DEFS[wid].name.split(' ')[0]}`}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
    </>
  );

  if (embedded) return body;
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-md">
      <div className="max-h-[88vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-emerald-500/40 bg-slate-900 p-6 text-slate-100 shadow-2xl">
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
  onCollect,
}: {
  report: HarvestReport;
  onCollect: () => void;
}) {
  const medalColors: Record<HarvestReport['medal'], string> = {
    Diamond: 'text-cyan-300 border-cyan-400/60 bg-cyan-950/70',
    Gold: 'text-amber-300 border-amber-400/60 bg-amber-950/70',
    Silver: 'text-slate-200 border-slate-400/60 bg-slate-800/70',
    Bronze: 'text-orange-300 border-orange-500/60 bg-orange-950/70',
  };

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-md">
      <div className="w-full max-w-lg rounded-2xl border border-amber-400/50 bg-slate-900 p-6 text-slate-100 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <div className="text-xs uppercase tracking-widest text-amber-300">
              Trophy Harvested
            </div>
            <h2 className="text-2xl font-bold text-white">
              {report.speciesName}
            </h2>
            <div className="text-xs text-slate-400">
              {report.isMale ? 'Male' : 'Female'} • {report.weightKg} kg
            </div>
          </div>
          <div
            className={`rounded-xl border px-4 py-2 text-center ${medalColors[report.medal]}`}
          >
            <div className="text-xs uppercase">Medal</div>
            <div className="text-lg font-extrabold">{report.medal}</div>
            <div className="text-[11px]">Score: {report.trophyScore}</div>
          </div>
        </div>

        <div className="mb-5 grid grid-cols-2 gap-2.5 rounded-xl border border-slate-800 bg-slate-950/60 p-4 text-xs">
          <div>
            <span className="text-slate-400">Vital Organ Hit:</span>
            <div className="font-bold uppercase text-rose-300">
              {report.hitOrgan}
            </div>
          </div>
          <div>
            <span className="text-slate-400">Shot Distance:</span>
            <div className="font-bold text-cyan-200">
              {report.killedByPredator ? 'Predator Kill' : `${report.shotDistance} m`}
            </div>
          </div>
          <div>
            <span className="text-slate-400">Weapon / Method:</span>
            <div className="font-semibold text-white">{report.weaponName}</div>
          </div>
          <div>
            <span className="text-slate-400">Ammo:</span>
            <div className="font-semibold text-white">{report.ammoName}</div>
          </div>
        </div>

        <div className="mb-5 flex items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-950/30 px-4 py-3 text-sm">
          <span className="font-semibold text-emerald-300">
            +{report.creditsEarned} ₡ Credits
          </span>
          <span className="font-semibold text-purple-300">
            +{report.xpEarned} XP
          </span>
        </div>

        <button
          onClick={onCollect}
          className="w-full rounded-xl bg-amber-500 py-3 text-sm font-bold text-slate-950 shadow-lg hover:bg-amber-400"
        >
          Collect Trophy & Clear Animal Tracks
        </button>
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
  const viewportW = typeof window !== 'undefined' ? window.innerWidth : 1920;
  const viewportH = typeof window !== 'undefined' ? window.innerHeight : 1080;

  const body = (
    <>
      {!embedded && (
        <div className="mb-5 flex items-center justify-between border-b border-slate-700 pb-3">
          <div>
            <h2 className="text-xl font-bold text-cyan-300">
              Display & Camera Settings
            </h2>
            <p className="text-xs text-slate-400">
              Adjust render resolution, mouse sensitivity, and screen mode.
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

        {/* Resolution Scale */}
        <div className="mb-5 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
          <div className="mb-2.5 flex items-center justify-between">
            <span className="text-sm font-bold text-white">Render Resolution</span>
            <span className="font-mono text-xs text-cyan-300">
              {Math.round(
                viewportW *
                  (RESOLUTION_OPTIONS.find((r) => r.id === settings.resolutionPreset)
                    ?.scale ?? 1)
              )}{' '}
              ×{' '}
              {Math.round(
                viewportH *
                  (RESOLUTION_OPTIONS.find((r) => r.id === settings.resolutionPreset)
                    ?.scale ?? 1)
              )}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            {RESOLUTION_OPTIONS.map((opt) => {
              const active = settings.resolutionPreset === opt.id;
              return (
                <button
                  key={opt.id}
                  onClick={() => onUpdateSettings({ resolutionPreset: opt.id })}
                  className={`rounded-xl border p-3 text-left transition ${
                    active
                      ? 'border-cyan-400 bg-cyan-950/60 text-cyan-100'
                      : 'border-slate-700 bg-slate-900/70 text-slate-300 hover:border-slate-500'
                  }`}
                >
                  <div className="text-xs font-bold">{opt.label}</div>
                  <div className="mt-0.5 text-[11px] text-slate-400">{opt.desc}</div>
                </button>
              );
            })}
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

        {!embedded && (
          <button
            onClick={onClose}
            className="w-full rounded-xl bg-cyan-400 py-2.5 text-sm font-extrabold text-slate-950 hover:bg-cyan-300"
          >
            Apply & Return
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
