'use client';

import React from 'react';
import { TOOLBAR_ITEM_META } from '@/lib/game/config';
import { AmmoTypeId, EquipmentId, ToolbarItemId, WeaponId } from '@/lib/game/types';

export function WeaponIllustration({
  weaponId,
  className = 'h-14 w-36',
}: {
  weaponId: WeaponId;
  className?: string;
}) {
  if (weaponId === 'viper7') {
    return (
      <svg viewBox="0 0 180 64" className={className} fill="none">
        {/* Barrel + Suppressor */}
        <rect x="108" y="25" width="42" height="4" rx="1" fill="#475569" />
        <rect x="150" y="23.5" width="22" height="7" rx="1.5" fill="#1e293b" stroke="#64748b" strokeWidth="1" />
        <rect x="153" y="23.5" width="2" height="7" fill="#38bdf8" />
        {/* Scope + Rail */}
        <rect x="56" y="21" width="38" height="3" fill="#334155" />
        <path d="M52 14 L64 16 L88 16 L102 12 L102 22 L88 20 L64 20 L52 22 Z" fill="#1e293b" stroke="#64748b" strokeWidth="1" />
        <circle cx="77" cy="17.5" r="2.2" fill="#38bdf8" />
        {/* Receiver + Walnut Forend & Stock */}
        <path d="M12 29 L46 25 L62 27 L95 25 L122 27 L118 35 L90 35 L86 43 L74 43 L70 35 L58 36 L52 50 L42 50 L45 38 L12 45 Z" fill="#1e293b" stroke="#475569" strokeWidth="1.2" />
        <path d="M18 34 L42 30 L40 37 L18 42 Z" fill="#5c4033" />
        <path d="M74 29 L116 29 L114 33 L74 33 Z" fill="#5c4033" />
        {/* Cyan LED Trim */}
        <line x1="20" y1="32" x2="43" y2="30" stroke="#38bdf8" strokeWidth="1.4" />
        <line x1="75" y1="34" x2="108" y2="34" stroke="#38bdf8" strokeWidth="1.2" />
        {/* Bolt Handle */}
        <line x1="65" y1="28" x2="62" y2="34" stroke="#94a3b8" strokeWidth="2" />
        <circle cx="62" cy="35" r="2.5" fill="#0f172a" stroke="#94a3b8" strokeWidth="1" />
      </svg>
    );
  }

  if (weaponId === 'solstice_bow') {
    return (
      <svg viewBox="0 0 180 64" className={className} fill="none">
        {/* Stabilizer Rod */}
        <line x1="94" y1="44" x2="132" y2="55" stroke="#475569" strokeWidth="3" />
        <rect x="129" y="51" width="11" height="7" rx="2" transform="rotate(16 129 51)" fill="#1e293b" stroke="#38bdf8" strokeWidth="1" />
        {/* Carbon Riser & Limbs */}
        <path d="M62 11 Q82 14 96 22 L90 36 Q84 48 64 53" stroke="#334155" strokeWidth="4" strokeLinecap="round" />
        <path d="M62 11 Q78 15 86 20" stroke="#38bdf8" strokeWidth="1.5" />
        <path d="M64 53 Q78 49 85 43" stroke="#38bdf8" strokeWidth="1.5" />
        {/* Cams */}
        <circle cx="61" cy="12" r="8" fill="#0f172a" stroke="#64748b" strokeWidth="1.6" />
        <circle cx="61" cy="12" r="5" stroke="#38bdf8" strokeWidth="1.3" strokeDasharray="10 8" />
        <circle cx="63" cy="52" r="8" fill="#0f172a" stroke="#64748b" strokeWidth="1.6" />
        <circle cx="63" cy="52" r="5" stroke="#38bdf8" strokeWidth="1.3" strokeDasharray="10 8" />
        {/* Strings & Arrow */}
        <line x1="56" y1="12" x2="58" y2="52" stroke="#94a3b8" strokeWidth="1.2" />
        <line x1="65" y1="14" x2="67" y2="50" stroke="#64748b" strokeWidth="1" />
        <line x1="57" y1="32" x2="124" y2="32" stroke="#cbd5e1" strokeWidth="1.5" />
        <polygon points="124,29 133,32 124,35" fill="#38bdf8" />
      </svg>
    );
  }

  if (weaponId === 'thumper_carbine') {
    return (
      <svg viewBox="0 0 180 64" className={className} fill="none">
        {/* Barrel & Mag Tube */}
        <rect x="86" y="21" width="72" height="5" rx="1" fill="#334155" stroke="#64748b" strokeWidth="0.8" />
        <rect x="90" y="28" width="64" height="4" rx="1" fill="#1e293b" stroke="#475569" strokeWidth="0.8" />
        {/* Cooling Vents */}
        <line x1="132" y1="22" x2="135" y2="25" stroke="#0f172a" strokeWidth="1.6" />
        <line x1="138" y1="22" x2="141" y2="25" stroke="#0f172a" strokeWidth="1.6" />
        <line x1="144" y1="22" x2="147" y2="25" stroke="#0f172a" strokeWidth="1.6" />
        {/* Iron Sights & Rail */}
        <rect x="64" y="18" width="42" height="2.5" fill="#1e293b" />
        <rect x="65" y="13" width="6" height="5" rx="1" fill="#64748b" />
        <rect x="148" y="15" width="5" height="6" rx="1" fill="#334155" />
        <circle cx="150.5" cy="16" r="1.4" fill="#38bdf8" />
        {/* Titanium Receiver + Carbon Stock + Forend */}
        <rect x="62" y="21" width="32" height="12" rx="1.5" fill="#64748b" stroke="#94a3b8" strokeWidth="1" />
        <rect x="94" y="27" width="36" height="7" rx="1.5" fill="#1e293b" stroke="#475569" strokeWidth="1" />
        <line x1="106" y1="30.5" x2="118" y2="30.5" stroke="#38bdf8" strokeWidth="1.4" />
        <line x1="138" y1="30" x2="147" y2="30" stroke="#38bdf8" strokeWidth="1.4" />
        <path d="M16 32 L46 27 L62 24 L62 32 L50 38 L16 46 Z" fill="#1e293b" stroke="#475569" strokeWidth="1.2" />
        {/* Lever Loop */}
        <path d="M56 35 L72 33 L74 42 Q64 49 52 44 Z" fill="none" stroke="#94a3b8" strokeWidth="2.2" />
      </svg>
    );
  }

  if (weaponId === 'obsidian_magnum') {
    return (
      <svg viewBox="0 0 180 64" className={className} fill="none">
        {/* Vented Titanium Barrel Shroud */}
        <rect x="78" y="16" width="60" height="14" rx="2" fill="#64748b" stroke="#94a3b8" strokeWidth="1" />
        <rect x="86" y="21" width="42" height="4" rx="1" fill="#38bdf8" opacity="0.85" />
        <rect x="84" y="30" width="48" height="6" rx="1" fill="#1e293b" stroke="#475569" strokeWidth="1" />
        {/* Sights */}
        <rect x="52" y="13" width="6" height="4" fill="#334155" />
        <circle cx="55" cy="14" r="1.2" fill="#38bdf8" />
        <rect x="131" y="12" width="5" height="4" fill="#38bdf8" />
        {/* Fluted Cylinder & Frame */}
        <rect x="54" y="17" width="24" height="17" rx="2" fill="#475569" stroke="#94a3b8" strokeWidth="1" />
        <line x1="58" y1="21" x2="74" y2="21" stroke="#1e293b" strokeWidth="2.2" />
        <line x1="58" y1="26" x2="74" y2="26" stroke="#1e293b" strokeWidth="2.2" />
        <line x1="58" y1="30" x2="74" y2="30" stroke="#1e293b" strokeWidth="2.2" />
        {/* Charge Indicator & Grip */}
        <rect x="47" y="19" width="3" height="9" rx="0.5" fill="#38bdf8" />
        <path d="M40 20 L54 18 L54 36 L68 36 Q70 44 60 44 L54 36 L44 54 L32 52 L39 32 Z" fill="#1e293b" stroke="#64748b" strokeWidth="1.2" />
        <line x1="40" y1="38" x2="46" y2="45" stroke="#38bdf8" strokeWidth="1.6" />
      </svg>
    );
  }

  if (weaponId === 'titan_338') {
    return (
      <svg viewBox="0 0 180 64" className={className} fill="none">
        {/* Bare slotted Picatinny scope rail + flip-up iron sights (NO scope!) */}
        <rect x="44" y="18" width="44" height="3.5" rx="0.6" fill="#475569" stroke="#94a3b8" strokeWidth="0.6" />
        <line x1="50" y1="18" x2="50" y2="21.5" stroke="#0f172a" strokeWidth="1.4" />
        <line x1="57" y1="18" x2="57" y2="21.5" stroke="#0f172a" strokeWidth="1.4" />
        <line x1="64" y1="18" x2="64" y2="21.5" stroke="#0f172a" strokeWidth="1.4" />
        <line x1="71" y1="18" x2="71" y2="21.5" stroke="#0f172a" strokeWidth="1.4" />
        <line x1="78" y1="18" x2="78" y2="21.5" stroke="#0f172a" strokeWidth="1.4" />
        {/* Rear flip-up aperture sight + Front guarded post */}
        <rect x="46" y="12" width="5" height="6" rx="0.8" fill="#1e293b" stroke="#94a3b8" strokeWidth="0.8" />
        <circle cx="48.5" cy="14" r="1.2" fill="#38bdf8" />
        <rect x="148" y="16" width="4.5" height="8" rx="0.8" fill="#1e293b" stroke="#94a3b8" strokeWidth="0.8" />
        <circle cx="150.2" cy="17.5" r="1.3" fill="#34d399" />
        {/* Skeletonized folding chassis stock + cheek riser + rear monopod */}
        <path d="M10 27 L44 23 L44 37 L10 43 Z" fill="none" stroke="#64748b" strokeWidth="2.4" />
        <rect x="18" y="19" width="18" height="4" rx="1" fill="#0f172a" stroke="#64748b" strokeWidth="0.9" />
        <line x1="23" y1="23" x2="23" y2="27" stroke="#94a3b8" strokeWidth="1.4" />
        <line x1="31" y1="23" x2="31" y2="27" stroke="#94a3b8" strokeWidth="1.4" />
        <rect x="6" y="25" width="4" height="20" rx="1" fill="#0f172a" stroke="#475569" strokeWidth="0.8" />
        <line x1="15" y1="42" x2="15" y2="49" stroke="#94a3b8" strokeWidth="1.8" />
        <line x1="12" y1="49" x2="18" y2="49" stroke="#94a3b8" strokeWidth="1.8" />
        {/* Heavy titanium receiver, cyan port slit, bolt handle, grip & box mag */}
        <rect x="44" y="22" width="40" height="13" rx="1.5" fill="#64748b" stroke="#94a3b8" strokeWidth="1.1" />
        <line x1="52" y1="26" x2="72" y2="26" stroke="#38bdf8" strokeWidth="1.8" />
        <path d="M46 35 L54 35 L48 52 L39 51 Z" fill="#0f172a" stroke="#475569" strokeWidth="1" />
        <rect x="62" y="35" width="13" height="16" rx="1" fill="#1e293b" stroke="#64748b" strokeWidth="1" />
        {/* Free-float slotted handguard + folded bipod */}
        <rect x="84" y="23" width="44" height="9" rx="1.5" fill="#1e293b" stroke="#475569" strokeWidth="1" />
        <line x1="90" y1="27.5" x2="100" y2="27.5" stroke="#0f172a" strokeWidth="2.2" />
        <line x1="106" y1="27.5" x2="116" y2="27.5" stroke="#0f172a" strokeWidth="2.2" />
        <line x1="104" y1="33" x2="128" y2="36" stroke="#94a3b8" strokeWidth="2.4" strokeLinecap="round" />
        {/* Spiral-fluted barrel + 3-port muzzle brake */}
        <rect x="128" y="24" width="32" height="5" fill="#94a3b8" />
        <rect x="160" y="21.5" width="15" height="10" rx="1.2" fill="#0f172a" stroke="#64748b" strokeWidth="1" />
        <line x1="164" y1="22.5" x2="164" y2="30.5" stroke="#475569" strokeWidth="1.4" />
        <line x1="169" y1="22.5" x2="169" y2="30.5" stroke="#475569" strokeWidth="1.4" />
      </svg>
    );
  }

  if (weaponId === 'phantom_crossbow') {
    return (
      <svg viewBox="0 0 180 64" className={className} fill="none">
        {/* Reflex dot sight on top rail */}
        <rect x="64" y="17" width="22" height="4" rx="1" fill="#475569" />
        <rect x="70" y="9" width="12" height="8" rx="1.5" fill="#0f172a" stroke="#64748b" strokeWidth="1" />
        <circle cx="76" cy="13" r="1.8" fill="#38bdf8" />
        {/* Stock, buttpad & pistol grip */}
        <path d="M16 28 L56 23 L84 23 L84 32 L54 34 L16 42 Z" fill="#1e293b" stroke="#64748b" strokeWidth="1.1" />
        <path d="M56 33 L64 33 L58 50 L49 49 Z" fill="#0f172a" stroke="#475569" strokeWidth="1" />
        <rect x="13" y="28" width="4" height="15" rx="1" fill="#64748b" />
        {/* Titanium flight rail & cyan groove */}
        <rect x="76" y="21" width="68" height="7" rx="1" fill="#64748b" stroke="#94a3b8" strokeWidth="0.9" />
        <line x1="82" y1="21.5" x2="138" y2="21.5" stroke="#38bdf8" strokeWidth="1.6" />
        {/* Loaded bolt with cyan fletching */}
        <line x1="78" y1="19.5" x2="150" y2="19.5" stroke="#cbd5e1" strokeWidth="1.6" />
        <polygon points="150,16.5 160,19.5 150,22.5" fill="#38bdf8" />
        <line x1="80" y1="19.5" x2="88" y2="15.5" stroke="#38bdf8" strokeWidth="1.8" />
        {/* Swept bow limbs + cyan cam pulley + bowstring + front stirrup */}
        <path d="M138 24 L118 8 L108 11" stroke="#334155" strokeWidth="4" strokeLinecap="round" />
        <path d="M138 24 L118 44 L108 42" stroke="#334155" strokeWidth="4" strokeLinecap="round" />
        <circle cx="110" cy="11" r="5" fill="#0f172a" stroke="#38bdf8" strokeWidth="1.4" />
        <circle cx="110" cy="42" r="5" fill="#0f172a" stroke="#38bdf8" strokeWidth="1.4" />
        <line x1="108" y1="15" x2="84" y2="20" stroke="#cbd5e1" strokeWidth="1" />
        <line x1="108" y1="38" x2="84" y2="22" stroke="#cbd5e1" strokeWidth="1" />
        <path d="M144 21 L160 21 Q166 24.5 160 28 L144 28" fill="none" stroke="#94a3b8" strokeWidth="2.2" />
      </svg>
    );
  }

  if (weaponId === 'dustwind_revolver') {
    return (
      <svg viewBox="0 0 180 64" className={className} fill="none">
        {/* Compact SNUB-NOSE ported shroud + 3 angled muzzle ports */}
        <rect x="92" y="17" width="42" height="15" rx="2" fill="#475569" stroke="#94a3b8" strokeWidth="1" />
        <line x1="95" y1="22" x2="104" y2="22" stroke="#38bdf8" strokeWidth="1.8" />
        <line x1="116" y1="20" x2="119" y2="28" stroke="#0f172a" strokeWidth="2.2" />
        <line x1="122" y1="20" x2="125" y2="28" stroke="#0f172a" strokeWidth="2.2" />
        <line x1="128" y1="20" x2="131" y2="28" stroke="#0f172a" strokeWidth="2.2" />
        {/* Compact under-barrel rail */}
        <rect x="98" y="32" width="26" height="3.5" rx="0.6" fill="#1e293b" stroke="#64748b" strokeWidth="0.7" />
        {/* Snub front cyan fiber blade + rear adjustable notch sight */}
        <rect x="122" y="13" width="7" height="4" fill="#1e293b" />
        <line x1="122" y1="13" x2="129" y2="13" stroke="#38bdf8" strokeWidth="1.8" />
        <rect x="60" y="12" width="6" height="5" fill="#1e293b" stroke="#94a3b8" strokeWidth="0.8" />
        {/* Tactical frame, crane twin cyan slits, micro battery strip & hammer spur */}
        <rect x="60" y="17" width="32" height="19" rx="1.5" fill="#475569" stroke="#94a3b8" strokeWidth="1" />
        <line x1="90" y1="22" x2="90" y2="29" stroke="#38bdf8" strokeWidth="1.8" />
        <line x1="65" y1="32" x2="77" y2="32" stroke="#38bdf8" strokeWidth="1.4" />
        <path d="M60 19 L49 12 L53 20 Z" fill="#94a3b8" />
        {/* Fluted 6-chamber cylinder */}
        <rect x="66" y="20" width="20" height="12" rx="1.5" fill="#1e293b" stroke="#94a3b8" strokeWidth="0.9" />
        <line x1="68" y1="24" x2="84" y2="24" stroke="#0f172a" strokeWidth="2" />
        <line x1="68" y1="28.5" x2="84" y2="28.5" stroke="#0f172a" strokeWidth="2" />
        {/* Trigger guard */}
        <circle cx="74" cy="41" r="6" fill="none" stroke="#64748b" strokeWidth="2" />
        {/* Contoured dark carbon/rubber tactical grip */}
        <path d="M62 25 L50 53 L37 50 L49 23 Z" fill="#1e293b" stroke="#64748b" strokeWidth="1.1" />
        <line x1="37" y1="50" x2="50" y2="53" stroke="#94a3b8" strokeWidth="2.4" strokeLinecap="round" />
      </svg>
    );
  }

  if (weaponId === 'ironclad_12g') {
    return (
      <svg viewBox="0 0 180 64" className={className} fill="none">
        {/* Skeletonized tactical buttstock + cheek riser + recoil pad */}
        <path d="M10 26 L44 22 L44 33 L10 42 Z" fill="none" stroke="#64748b" strokeWidth="2.4" />
        <rect x="18" y="19" width="16" height="4" rx="1" fill="#0f172a" stroke="#64748b" strokeWidth="0.9" />
        <rect x="6" y="24" width="4" height="19" rx="1" fill="#0f172a" stroke="#475569" strokeWidth="0.8" />
        {/* Pistol grip & trigger guard */}
        <path d="M52 33 L60 33 L54 50 L45 49 Z" fill="#0f172a" stroke="#475569" strokeWidth="1" />
        {/* Angular titanium receiver + cyan ejection accent + bare slotted rail + rear ghost-ring */}
        <rect x="52" y="20" width="38" height="14" rx="1.5" fill="#475569" stroke="#94a3b8" strokeWidth="1" />
        <line x1="62" y1="26.5" x2="82" y2="26.5" stroke="#38bdf8" strokeWidth="1.6" />
        <rect x="54" y="17" width="32" height="3" fill="#1e293b" />
        <rect x="56" y="12" width="5" height="5" rx="0.8" fill="#1e293b" stroke="#94a3b8" strokeWidth="0.8" />
        {/* Ventilated barrel heat shroud with cooling slots + ported choke brake */}
        <rect x="90" y="19" width="66" height="9" rx="1" fill="#1e293b" stroke="#64748b" strokeWidth="0.9" />
        <line x1="96" y1="23.5" x2="106" y2="23.5" stroke="#0f172a" strokeWidth="2.4" />
        <line x1="111" y1="23.5" x2="121" y2="23.5" stroke="#0f172a" strokeWidth="2.4" />
        <line x1="126" y1="23.5" x2="136" y2="23.5" stroke="#0f172a" strokeWidth="2.4" />
        <line x1="141" y1="23.5" x2="151" y2="23.5" stroke="#0f172a" strokeWidth="2.4" />
        {/* Front raised cyan fiber blade sight */}
        <rect x="148" y="14" width="5" height="5" fill="#1e293b" />
        <line x1="148" y1="14" x2="153" y2="14" stroke="#38bdf8" strokeWidth="1.5" />
        <rect x="156" y="20" width="16" height="7.5" rx="1" fill="#0f172a" stroke="#64748b" strokeWidth="0.9" />
        {/* Under-barrel tubular mag + ribbed carbon pump forend with cyan bar */}
        <rect x="90" y="29" width="60" height="5.5" rx="1" fill="#334155" stroke="#64748b" strokeWidth="0.8" />
        <rect x="100" y="27.5" width="32" height="9" rx="1.5" fill="#0f172a" stroke="#64748b" strokeWidth="1" />
        <line x1="106" y1="29" x2="124" y2="29" stroke="#38bdf8" strokeWidth="1.3" />
        <line x1="105" y1="31" x2="105" y2="36" stroke="#475569" strokeWidth="1.4" />
        <line x1="111" y1="31" x2="111" y2="36" stroke="#475569" strokeWidth="1.4" />
        <line x1="117" y1="31" x2="117" y2="36" stroke="#475569" strokeWidth="1.4" />
        <line x1="123" y1="31" x2="123" y2="36" stroke="#475569" strokeWidth="1.4" />
      </svg>
    );
  }

  // Tactical Recon Binoculars (olive-titanium chassis, octagonal shrouds, cyan reticle glass & top telemetry bridge)
  return (
    <svg viewBox="0 0 180 64" className={className} fill="none">
      {/* Rear Ocular Eyecups */}
      <rect x="26" y="13" width="22" height="12" rx="2" fill="#1e293b" stroke="#475569" strokeWidth="1" />
      <rect x="26" y="39" width="22" height="12" rx="2" fill="#1e293b" stroke="#475569" strokeWidth="1" />
      <rect x="20" y="15" width="7" height="8" rx="1.5" fill="#0f172a" stroke="#64748b" strokeWidth="0.9" />
      <rect x="20" y="41" width="7" height="8" rx="1.5" fill="#0f172a" stroke="#64748b" strokeWidth="0.9" />
      {/* Armored Olive-Titanium Twin Housing & Rubber Side Grip */}
      <rect x="44" y="10" width="78" height="17" rx="3" fill="#525c50" stroke="#7c8778" strokeWidth="1.2" />
      <rect x="44" y="37" width="78" height="17" rx="3" fill="#525c50" stroke="#7c8778" strokeWidth="1.2" />
      <rect x="52" y="12" width="44" height="13" rx="2" fill="#181e24" stroke="#334155" strokeWidth="0.8" />
      <rect x="52" y="39" width="44" height="13" rx="2" fill="#181e24" stroke="#334155" strokeWidth="0.8" />
      {/* Center Bridge + Rotary Dial + Telemetry LCD + Conduits */}
      <rect x="54" y="25" width="58" height="14" rx="2" fill="#3f473e" stroke="#64748b" strokeWidth="1" />
      <rect x="58" y="27" width="16" height="10" rx="1.5" fill="#082430" stroke="#38bdf8" strokeWidth="1" />
      <circle cx="84" cy="32" r="5" fill="#1e293b" stroke="#64748b" strokeWidth="1" />
      <circle cx="84" cy="32" r="2.2" fill="#38bdf8" />
      <line x1="94" y1="28" x2="112" y2="28" stroke="#0f172a" strokeWidth="1.8" />
      <line x1="94" y1="36" x2="112" y2="36" stroke="#0f172a" strokeWidth="1.8" />
      {/* Front Rangefinder Micro-Pod */}
      <rect x="112" y="27" width="16" height="10" rx="2" fill="#1e293b" stroke="#64748b" strokeWidth="1" />
      <circle cx="123" cy="32" r="2.2" fill="#38bdf8" />
      {/* Octagonal Objective Shrouds + Etched Cyan Reticle Lenses */}
      <polygon points="118,8 134,8 144,12 144,24 134,28 118,28" fill="#1f262e" stroke="#64748b" strokeWidth="1.1" />
      <polygon points="118,36 134,36 144,40 144,52 134,56 118,56" fill="#1f262e" stroke="#64748b" strokeWidth="1.1" />
      <circle cx="137" cy="18" r="7.5" fill="#07222e" stroke="#38bdf8" strokeWidth="1.2" />
      <circle cx="137" cy="18" r="4.5" stroke="#52f2ff" strokeWidth="0.9" strokeDasharray="5 3" />
      <circle cx="137" cy="46" r="7.5" fill="#07222e" stroke="#38bdf8" strokeWidth="1.2" />
      <circle cx="137" cy="46" r="4.5" stroke="#52f2ff" strokeWidth="0.9" strokeDasharray="5 3" />
      {/* Lower Laser Emitters */}
      <circle cx="136" cy="28" r="2" fill="#52f2ff" />
      <circle cx="136" cy="36" r="2" fill="#52f2ff" />
    </svg>
  );
}

export function AmmoIllustration({ ammoId }: { ammoId: AmmoTypeId }) {
  const isArrow =
    ammoId === 'standard_arrow' ||
    ammoId === 'mid_arrow' ||
    ammoId === 'heavy_broadhead' ||
    ammoId === 'tracker_arrow';
  const isBolt =
    ammoId === 'standard_bolt' ||
    ammoId === 'mid_bolt' ||
    ammoId === 'heavy_bolt' ||
    ammoId === 'tracker_bolt';
  const isShell = ammoId === 'buckshot_12g' || ammoId === 'rifled_slug_12g';

  // 1. Bow Arrows (long slender shaft scaling with grain weight, matching fletching & tips)
  if (isArrow) {
    const shaftW =
      ammoId === 'heavy_broadhead' ? 3.2 : ammoId === 'mid_arrow' ? 2.6 : ammoId === 'tracker_arrow' ? 2.5 : 2.0;
    const tipColor =
      ammoId === 'heavy_broadhead'
        ? '#c084fc'
        : ammoId === 'mid_arrow'
          ? '#34d399'
          : ammoId === 'tracker_arrow'
            ? '#38bdf8'
            : '#e2e8f0';
    const fletchColor =
      ammoId === 'heavy_broadhead'
        ? '#a78bfa'
        : ammoId === 'mid_arrow'
          ? '#34d399'
          : ammoId === 'tracker_arrow'
            ? '#fbbf24'
            : '#38bdf8';

    return (
      <svg viewBox="0 0 44 44" className="h-10 w-10" fill="none">
        {/* Long diagonal arrow shaft */}
        <line x1="7" y1="37" x2="32" y2="12" stroke="#cbd5e1" strokeWidth={shaftW} strokeLinecap="round" />
        {/* Head: wide razor broadhead for heavy, sleek field point for others */}
        {ammoId === 'heavy_broadhead' ? (
          <polygon points="38,6 24,10 29,15 34,20" fill={tipColor} stroke="#f5f3ff" strokeWidth="0.7" />
        ) : (
          <polygon points="37,7 27,11 33,17" fill={tipColor} />
        )}
        {/* Matching fletching feathers */}
        <line x1="9" y1="35" x2="12" y2="25" stroke={fletchColor} strokeWidth="2.3" strokeLinecap="round" />
        <line x1="9" y1="35" x2="19" y2="32" stroke={fletchColor} strokeWidth="2.3" strokeLinecap="round" />
        <line x1="6" y1="38" x2="9" y2="30" stroke={fletchColor} strokeWidth="1.6" strokeLinecap="round" />
        <line x1="6" y1="38" x2="14" y2="35" stroke={fletchColor} strokeWidth="1.6" strokeLinecap="round" />
        {/* Blinking beacon LED orb at nock end for Tracker Arrow */}
        {ammoId === 'tracker_arrow' && (
          <>
            <circle cx="7" cy="37" r="4.6" fill="#38ffda" opacity="0.35" />
            <circle cx="7" cy="37" r="2.6" fill="#fbbf24" stroke="#38ffda" strokeWidth="1" />
          </>
        )}
      </svg>
    );
  }

  // 2. Crossbow Bolts (distinctly shorter, thicker flat-nock tactical bolts)
  if (isBolt) {
    const shaftW = ammoId === 'heavy_bolt' ? 4.4 : ammoId === 'mid_bolt' ? 3.8 : 3.2;
    const tipColor =
      ammoId === 'heavy_bolt'
        ? '#e879f9'
        : ammoId === 'mid_bolt'
          ? '#fbbf24'
          : ammoId === 'tracker_bolt'
            ? '#38ffda'
            : '#67e8f9';
    const vaneColor =
      ammoId === 'heavy_bolt'
        ? '#a78bfa'
        : ammoId === 'mid_bolt'
          ? '#f59e0b'
          : ammoId === 'tracker_bolt'
            ? '#fbbf24'
            : '#22d3ee';

    return (
      <svg viewBox="0 0 44 44" className="h-10 w-10" fill="none">
        {/* Shorter chunky bolt shaft */}
        <line x1="13" y1="31" x2="31" y2="13" stroke="#94a3b8" strokeWidth={shaftW} strokeLinecap="butt" />
        {/* Flat machined nock cap */}
        <line x1="10" y1="28" x2="16" y2="34" stroke="#e2e8f0" strokeWidth="2.4" strokeLinecap="round" />
        {/* Compact angled twin vanes */}
        <polygon points="13,31 15,22 21,23 17,27" fill={vaneColor} />
        <polygon points="13,31 22,29 21,23 17,27" fill={vaneColor} opacity="0.85" />
        {/* Bold chisel / broadhead tip */}
        {ammoId === 'heavy_bolt' ? (
          <polygon points="37,7 24,11 29,15 33,20" fill={tipColor} stroke="#fae8ff" strokeWidth="0.7" />
        ) : (
          <polygon points="36,8 26,11 33,18" fill={tipColor} />
        )}
        {/* Blinking beacon LED orb at nock for Tracker Bolt */}
        {ammoId === 'tracker_bolt' && (
          <>
            <circle cx="12" cy="32" r="4.8" fill="#38ffda" opacity="0.38" />
            <circle cx="12" cy="32" r="2.7" fill="#38ffda" stroke="#fbbf24" strokeWidth="1" />
          </>
        )}
      </svg>
    );
  }

  // 3. 12-Gauge Shotgun Shells (ribbed hull + high-brass rim, NOT bullets!)
  if (isShell) {
    const isSlug = ammoId === 'rifled_slug_12g';
    const hullColor = isSlug ? '#1e3a5f' : '#b91c1c';
    const hullStroke = isSlug ? '#60a5fa' : '#f87171';

    return (
      <svg viewBox="0 0 44 44" className="h-10 w-10" fill="none">
        <g transform="rotate(-32 22 22)">
          {/* Brass base rim & cup */}
          <rect x="13" y="34" width="18" height="3.2" rx="1" fill="#eab308" stroke="#fef08a" strokeWidth="0.6" />
          <rect x="14.5" y="25" width="15" height="9.5" fill="#ca8a04" stroke="#facc15" strokeWidth="0.8" />
          {/* Ribbed plastic shotshell hull */}
          <rect x="14.5" y="10" width="15" height="15.5" rx="1" fill={hullColor} stroke={hullStroke} strokeWidth="0.9" />
          <line x1="17.5" y1="11" x2="17.5" y2="24" stroke="#ffffff" strokeOpacity="0.22" strokeWidth="1" />
          <line x1="22" y1="11" x2="22" y2="24" stroke="#ffffff" strokeOpacity="0.22" strokeWidth="1" />
          <line x1="26.5" y1="11" x2="26.5" y2="24" stroke="#ffffff" strokeOpacity="0.22" strokeWidth="1" />
          {/* Top crimp: solid lead slug dome for slug, or pellet cluster dots for buckshot */}
          {isSlug ? (
            <path d="M16 10 Q22 2 28 10 Z" fill="#cbd5e1" stroke="#f8fafc" strokeWidth="0.8" />
          ) : (
            <>
              <rect x="14.5" y="8" width="15" height="3" rx="0.8" fill="#7f1d1d" stroke={hullStroke} strokeWidth="0.7" />
              <circle cx="19" cy="18" r="1.7" fill="#fef08a" />
              <circle cx="25" cy="18" r="1.7" fill="#fef08a" />
              <circle cx="22" cy="14" r="1.7" fill="#fef08a" />
            </>
          )}
        </g>
      </svg>
    );
  }

  // 4. Rifle & Sidearm Brass Cartridges (bullets)
  const tipColor =
    ammoId === 'polymer_ap'
      ? '#4ade80'
      : ammoId === 'heavy_slug'
        ? '#fbbf24'
        : '#94a3b8';

  return (
    <svg viewBox="0 0 44 44" className="h-10 w-10" fill="none">
      <g transform="rotate(-40 22 22)">
        <rect x="17" y="18" width="10" height="18" rx="1.5" fill="#b48a3e" stroke="#e2b866" strokeWidth="1" />
        <path d="M17 18 L18.5 11 L22 5 L25.5 11 L27 18 Z" fill={tipColor} />
      </g>
    </svg>
  );
}

export function EquipmentIllustration({ eqId, className = 'h-10 w-10' }: { eqId: EquipmentId; className?: string }) {
  if (eqId === 'tree_stand') {
    return (
      <svg viewBox="0 0 44 44" className={className} fill="none">
        <rect x="10" y="16" width="24" height="4" rx="1" fill="#38bdf8" />
        <line x1="12" y1="20" x2="22" y2="34" stroke="#64748b" strokeWidth="2" />
        <line x1="32" y1="20" x2="22" y2="34" stroke="#64748b" strokeWidth="2" />
        <rect x="13" y="9" width="18" height="7" rx="1" stroke="#94a3b8" strokeWidth="1.5" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 44 44" className={className} fill="none">
      <path d="M22 6 L34 16 L36 36 L8 36 L10 16 Z" fill="#14532d" stroke="#4ade80" strokeWidth="1.5" />
      <path d="M16 14 Q22 20 28 14" stroke="#4ade80" strokeWidth="1.4" />
    </svg>
  );
}

export function ToolbarItemIcon({
  itemId,
  compact = false,
}: {
  itemId: ToolbarItemId;
  compact?: boolean;
}) {
  const kind = TOOLBAR_ITEM_META[itemId].kind;
  if (kind === 'weapon') {
    return (
      <WeaponIllustration
        weaponId={itemId as WeaponId}
        className={compact ? 'h-6 w-14' : 'h-8 w-20'}
      />
    );
  }
  if (kind === 'equipment') {
    return (
      <EquipmentIllustration
        eqId={itemId as EquipmentId}
        className={compact ? 'h-6 w-6' : 'h-8 w-8'}
      />
    );
  }
  return <AmmoIllustration ammoId={itemId as AmmoTypeId} />;
}
