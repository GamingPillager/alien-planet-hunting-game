'use client';

import React from 'react';
import { AmmoTypeId, EquipmentId, WeaponId } from '@/lib/game/types';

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

  // Binoculars
  return (
    <svg viewBox="0 0 180 64" className={className} fill="none">
      <rect x="46" y="18" width="84" height="12" rx="4" fill="#1e293b" stroke="#64748b" strokeWidth="1.4" />
      <rect x="46" y="34" width="84" height="12" rx="4" fill="#1e293b" stroke="#64748b" strokeWidth="1.4" />
      <rect x="76" y="26" width="24" height="12" rx="2" fill="#334155" />
      <circle cx="130" cy="24" r="5" fill="#38bdf8" opacity="0.85" />
      <circle cx="130" cy="40" r="5" fill="#38bdf8" opacity="0.85" />
    </svg>
  );
}

export function AmmoIllustration({ ammoId }: { ammoId: AmmoTypeId }) {
  const isArrow = ammoId === 'standard_arrow' || ammoId === 'heavy_broadhead';
  const tipColor =
    ammoId === 'polymer_ap'
      ? '#4ade80'
      : ammoId === 'heavy_broadhead'
        ? '#38bdf8'
        : ammoId === 'heavy_slug'
          ? '#fbbf24'
          : '#94a3b8';

  if (isArrow) {
    return (
      <svg viewBox="0 0 44 44" className="h-10 w-10" fill="none">
        <line x1="8" y1="36" x2="32" y2="12" stroke="#cbd5e1" strokeWidth="2.4" />
        <polygon points="36,8 26,11 33,18" fill={tipColor} />
        <line x1="8" y1="36" x2="12" y2="28" stroke="#38bdf8" strokeWidth="2" />
        <line x1="8" y1="36" x2="16" y2="32" stroke="#38bdf8" strokeWidth="2" />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 44 44" className="h-10 w-10" fill="none">
      <g transform="rotate(-40 22 22)">
        <rect x="17" y="18" width="10" height="18" rx="1.5" fill="#b48a3e" stroke="#e2b866" strokeWidth="1" />
        <path d="M17 18 L18.5 11 L22 5 L25.5 11 L27 18 Z" fill={tipColor} />
      </g>
    </svg>
  );
}

export function EquipmentIllustration({ eqId }: { eqId: EquipmentId }) {
  if (eqId === 'tree_stand') {
    return (
      <svg viewBox="0 0 44 44" className="h-10 w-10" fill="none">
        <rect x="10" y="16" width="24" height="4" rx="1" fill="#38bdf8" />
        <line x1="12" y1="20" x2="22" y2="34" stroke="#64748b" strokeWidth="2" />
        <line x1="32" y1="20" x2="22" y2="34" stroke="#64748b" strokeWidth="2" />
        <rect x="13" y="9" width="18" height="7" rx="1" stroke="#94a3b8" strokeWidth="1.5" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 44 44" className="h-10 w-10" fill="none">
      <path d="M22 6 L34 16 L36 36 L8 36 L10 16 Z" fill="#14532d" stroke="#4ade80" strokeWidth="1.5" />
      <path d="M16 14 Q22 20 28 14" stroke="#4ade80" strokeWidth="1.4" />
    </svg>
  );
}
