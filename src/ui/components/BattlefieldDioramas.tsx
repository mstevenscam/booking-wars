/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Stage 3F-B2 — 3D Illustrated Battlefield Dioramas
 * 
 * Four distinctive, illustrated 3D Booking Centre corner dioramas inspired by
 * Hearthstone's corner buildings, rendered with rich SVG artwork, animated practical
 * lighting, and authentic Booking Centre props.
 * 
 * Corner 1 (Top-Left):     The Intake Dock & Surveillance Turret
 * Corner 2 (Top-Right):    The Compliance & Audit Vault
 * Corner 3 (Bottom-Left):  Dave's Tech Workshop & Audio Patch Bench
 * Corner 4 (Bottom-Right): The Pneumatic Dispatch Bay & Service Bell
 */

import React from 'react';

export const IntakeDockDiorama: React.FC = () => {
  return (
    <div className="diorama-corner-box group relative p-2 flex items-center gap-2 select-none shadow-2xl transition-all duration-300 pointer-events-auto cursor-help"
         title="INTAKE DOCK: Master Equipment Intake & 24/7 CCTV Monitoring Rig">
      {/* Heavy Corner Hex Bolts */}
      <div className="absolute top-1 left-1 hex-bolt" />
      <div className="absolute bottom-1 right-1 hex-bolt" />

      {/* 3D Illustrated CCTV & Flight Case SVG with Stormwind & Pandaria Architectural Accents */}
      <svg className="w-10 h-10 sm:w-11 sm:h-11 shrink-0 drop-shadow-[0_4px_6px_rgba(0,0,0,0.8)]" viewBox="0 0 48 48" fill="none">
        {/* Stone Tower Masonry Wall (Stormwind Reference) */}
        <path d="M2 2 L20 2 L20 22 L2 22 Z" fill="#1e293b" stroke="#334155" strokeWidth="1" />
        <line x1="2" y1="8" x2="20" y2="8" stroke="#334155" strokeWidth="0.8" />
        <line x1="2" y1="15" x2="20" y2="15" stroke="#334155" strokeWidth="0.8" />
        <line x1="11" y1="2" x2="11" y2="8" stroke="#334155" strokeWidth="0.8" />
        <line x1="6" y1="8" x2="6" y2="15" stroke="#334155" strokeWidth="0.8" />
        <line x1="15" y1="8" x2="15" y2="15" stroke="#334155" strokeWidth="0.8" />

        {/* Cathedral Arched Blue Window (Stormwind Reference) */}
        <path d="M5 14 L5 8 A 4 4 0 0 1 13 8 L13 14 Z" fill="#0284c7" stroke="#38bdf8" strokeWidth="1" />
        <line x1="9" y1="4" x2="9" y2="14" stroke="#e0f2fe" strokeWidth="0.6" />
        <line x1="5" y1="9" x2="13" y2="9" stroke="#e0f2fe" strokeWidth="0.6" />

        {/* Street Lantern / Hanging Lamp (Stormwind & Pandaria Reference) */}
        <path d="M40 2 L40 6 L44 9 L44 14 L38 14 L38 9 L40 6" fill="#f59e0b" stroke="#78350f" strokeWidth="0.8" />
        <circle cx="41" cy="11" r="2" fill="#fef08a" />
        <line x1="40" y1="2" x2="34" y2="2" stroke="#475569" strokeWidth="1.2" strokeLinecap="round" />

        {/* Pelican Flight Case Base */}
        <rect x="4" y="24" width="26" height="20" rx="3" fill="#1e2430" stroke="#475569" strokeWidth="1.5" />
        <rect x="7" y="28" width="20" height="2" fill="#0f172a" />
        <rect x="7" y="34" width="20" height="2" fill="#0f172a" />
        {/* Reinforced Chrome Ball Corners */}
        <circle cx="4" cy="24" r="2.5" fill="#94a3b8" />
        <circle cx="30" cy="24" r="2.5" fill="#94a3b8" />
        <circle cx="4" cy="44" r="2.5" fill="#94a3b8" />
        <circle cx="30" cy="44" r="2.5" fill="#94a3b8" />
        {/* Yellow Hazard Stripe on Latch */}
        <path d="M12 25 L15 22 L17 22 L14 25 Z" fill="#eab308" />
        <path d="M18 25 L21 22 L23 22 L20 25 Z" fill="#eab308" />

        {/* Heavy Swivel Arm Mount */}
        <path d="M30 14 L40 10 L42 14 L32 18 Z" fill="#334155" stroke="#1e293b" strokeWidth="1" />
        <circle cx="31" cy="16" r="3" fill="#64748b" />

        {/* CCTV Dome Housing */}
        <ellipse cx="22" cy="12" rx="9" ry="6" fill="#0f172a" stroke="#64748b" strokeWidth="1.2" />
        <circle cx="22" cy="13" r="5" fill="#1e293b" />
        {/* Optical Glass Lens & Reflection */}
        <circle cx="22" cy="13" r="3.2" fill="#0284c7" />
        <circle cx="21" cy="12" r="1.2" fill="#e0f2fe" opacity="0.9" />

        {/* Active Red Recording LED */}
        <circle cx="26" cy="8" r="1.6" fill="#ef4444" className="animate-pulse" />
        <circle cx="26" cy="8" r="3.5" fill="#ef4444" opacity="0.4" className="animate-ping" />

        {/* Master Cage Key Ring on Hook */}
        <path d="M38 28 C38 25 42 25 42 28 C42 30 38 30 38 28 Z" fill="none" stroke="#d97706" strokeWidth="1.5" />
        <path d="M40 30 L40 40 L43 40 M40 36 L42 36" stroke="#d97706" strokeWidth="1.5" strokeLinecap="round" />
      </svg>

      {/* Text Callout with Illuminated Status */}
      <div className="flex flex-col">
        <div className="flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)] animate-pulse" />
          <span className="text-[8.5px] font-mono text-amber-300 font-black tracking-wider">
            INTAKE DOCK
          </span>
        </div>
        <div className="text-[7px] font-mono text-slate-400 font-bold tracking-tight">
          CCTV · G-104 ONLINE
        </div>
      </div>
    </div>
  );
};

export const AuditVaultDiorama: React.FC = () => {
  return (
    <div className="diorama-corner-box group relative p-2 flex items-center gap-2 select-none shadow-2xl transition-all duration-300 pointer-events-auto cursor-help"
         title="AUDIT WING: Official College Archival Vault & Regulatory Compliance Seal">
      {/* Heavy Corner Hex Bolts */}
      <div className="absolute top-1 right-1 hex-bolt" />
      <div className="absolute bottom-1 left-1 hex-bolt" />

      {/* Text Callout with Illuminated Status */}
      <div className="flex flex-col text-right">
        <div className="flex items-center justify-end gap-1.5">
          <span className="text-[8.5px] font-mono text-rose-300 font-black tracking-wider">
            AUDIT WING
          </span>
          <span className="w-2 h-2 rounded-full bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.9)] animate-ping" />
        </div>
        <div className="text-[7px] font-mono text-amber-400/90 font-bold tracking-tight">
          SEAL · OVERDUE 0
        </div>
      </div>

      {/* 3D Illustrated Archival Vault & Red Wax Seal SVG with Stormwind & Blackrock Architectural Accents */}
      <svg className="w-10 h-10 sm:w-11 sm:h-11 shrink-0 drop-shadow-[0_4px_6px_rgba(0,0,0,0.8)]" viewBox="0 0 48 48" fill="none">
        {/* Tudor Slate Shingle Roof Trim (Stormwind Reference) */}
        <polygon points="4,2 44,2 38,7 10,7" fill="#1e293b" stroke="#334155" strokeWidth="1" />
        <line x1="16" y1="2" x2="14" y2="7" stroke="#475569" strokeWidth="0.8" />
        <line x1="24" y1="2" x2="24" y2="7" stroke="#475569" strokeWidth="0.8" />
        <line x1="32" y1="2" x2="34" y2="7" stroke="#475569" strokeWidth="0.8" />

        {/* Leaded-Glass Diamond Window (Stormwind Reference) */}
        <rect x="3" y="10" width="8" height="12" rx="1.5" fill="#fef08a" stroke="#78350f" strokeWidth="1" />
        <path d="M7 10 L3 16 L7 22 L11 16 Z" fill="#fde047" stroke="#92400e" strokeWidth="0.6" />

        {/* Vault Frame Outer Ring */}
        <circle cx="26" cy="26" r="19" fill="#1e1814" stroke="#785333" strokeWidth="2.5" />
        <circle cx="26" cy="26" r="15" fill="#2d221a" stroke="#a37648" strokeWidth="1.2" />

        {/* Heavy Locking Spoke Pins */}
        <circle cx="26" cy="11" r="1.6" fill="#e2e8f0" />
        <circle cx="26" cy="41" r="1.6" fill="#e2e8f0" />
        <circle cx="11" cy="26" r="1.6" fill="#e2e8f0" />
        <circle cx="41" cy="26" r="1.6" fill="#e2e8f0" />
        <circle cx="15" cy="15" r="1.6" fill="#e2e8f0" />
        <circle cx="37" cy="15" r="1.6" fill="#e2e8f0" />
        <circle cx="15" cy="37" r="1.6" fill="#e2e8f0" />
        <circle cx="37" cy="37" r="1.6" fill="#e2e8f0" />

        {/* Central Rotating Wheel Hub */}
        <circle cx="26" cy="26" r="8" fill="#453123" stroke="#d4af37" strokeWidth="1.5" />
        {/* Wheel Spokes */}
        <line x1="26" y1="18" x2="26" y2="34" stroke="#d4af37" strokeWidth="1.8" strokeLinecap="round" />
        <line x1="18" y1="26" x2="34" y2="26" stroke="#d4af37" strokeWidth="1.8" strokeLinecap="round" />
        <circle cx="26" cy="26" r="4" fill="#b45309" stroke="#fde047" strokeWidth="1" />

        {/* College Red Wax Seal & Gold Ribbons */}
        <path d="M32 30 L38 44 L34 41 L30 44 Z" fill="#991b1b" opacity="0.9" />
        <path d="M28 30 L24 44 L28 41 L32 44 Z" fill="#b91c1c" opacity="0.8" />
        <circle cx="32" cy="30" r="4.5" fill="#dc2626" stroke="#fca5a5" strokeWidth="0.8" />
        <circle cx="32" cy="30" r="2.8" fill="#991b1b" />
        <path d="M31 28 L33 28 L32 32 Z" fill="#fef08a" />
      </svg>
    </div>
  );
};

export const TechDeskDiorama: React.FC = () => {
  return (
    <div className="diorama-corner-box group relative p-2 flex items-center gap-2 select-none shadow-2xl transition-all duration-300 pointer-events-auto cursor-help"
         title="TECH DESK: Dave's Repair Bench, Vintage Dual Analog VU Meters & Gaffer Tape">
      {/* Heavy Corner Hex Bolts */}
      <div className="absolute top-1 left-1 hex-bolt" />
      <div className="absolute bottom-1 right-1 hex-bolt" />

      {/* 3D Illustrated Analog VU Meter & Gaffer Roll SVG with Blackrock & Pandaria Plinth Accents */}
      <svg className="w-10 h-10 sm:w-11 sm:h-11 shrink-0 drop-shadow-[0_4px_6px_rgba(0,0,0,0.8)]" viewBox="0 0 48 48" fill="none">
        {/* Carved Stone Plinth Base (Blackrock & Pandaria Reference) */}
        <path d="M2 38 L46 38 L44 46 L4 46 Z" fill="#292524" stroke="#44403c" strokeWidth="1" />
        <line x1="16" y1="38" x2="16" y2="46" stroke="#44403c" strokeWidth="0.8" />
        <line x1="32" y1="38" x2="32" y2="46" stroke="#44403c" strokeWidth="0.8" />

        {/* Mini Brass Wrench / Tool on Bench (Blackrock Reference) */}
        <path d="M38 12 L43 17 L41 19 L36 14 Z" fill="#78716c" stroke="#44403c" strokeWidth="0.8" />
        <circle cx="36" cy="14" r="2.5" fill="#a8a29e" stroke="#57534e" strokeWidth="0.6" />

        {/* Walnut Cabinet Housing */}
        <rect x="3" y="8" width="30" height="30" rx="3" fill="#352317" stroke="#68472f" strokeWidth="1.5" />
        
        {/* Illuminated Warm Amber Glass Dial */}
        <rect x="6" y="11" width="24" height="15" rx="2" fill="#fef3c7" stroke="#92400e" strokeWidth="1" />
        {/* Scale Arc and Decibel Marks */}
        <path d="M8 22 A 12 12 0 0 1 28 22" stroke="#78350f" strokeWidth="0.8" strokeDasharray="1.2 1.5" fill="none" />
        <path d="M24 18 A 12 12 0 0 1 28 22" stroke="#dc2626" strokeWidth="1.2" fill="none" />
        
        {/* Analog Deflecting Needle */}
        <line x1="18" y1="25" x2="24" y2="13" stroke="#b91c1c" strokeWidth="1.2" strokeLinecap="round" className="origin-bottom transform group-hover:rotate-6 transition-transform duration-150" />
        <circle cx="18" cy="25" r="2" fill="#1c1917" />
        <text x="8" y="25" fill="#92400e" fontSize="4.5" fontWeight="bold" fontFamily="monospace">VU</text>
        <text x="21" y="25" fill="#b91c1c" fontSize="4" fontWeight="bold" fontFamily="monospace">+3dB</text>

        {/* Vintage Toggle Switch & Volume Knob */}
        <circle cx="11" cy="31" r="2" fill="#71717a" stroke="#27272a" strokeWidth="0.8" />
        <circle cx="25" cy="31" r="2.5" fill="#d97706" stroke="#451a03" strokeWidth="0.8" />
        <line x1="25" y1="29.5" x2="25" y2="32.5" stroke="#ffffff" strokeWidth="0.8" />

        {/* Heavy Spool of Black Gaffer Tape */}
        <ellipse cx="37" cy="29" rx="7.5" ry="10" fill="#18181b" stroke="#3f3f46" strokeWidth="1.5" />
        <ellipse cx="37" cy="29" rx="3.8" ry="5.5" fill="#352317" stroke="#78350f" strokeWidth="1" />
        <ellipse cx="37" cy="29" rx="1.8" ry="2.8" fill="#1c1917" />
        {/* Dangling Tape Strip */}
        <path d="M42 34 Q 44 40 41 43" stroke="#27272a" strokeWidth="2.5" strokeLinecap="square" fill="none" />
      </svg>

      {/* Text Callout with Illuminated Status */}
      <div className="flex flex-col">
        <div className="flex items-center gap-1.5">
          <span className="text-[8.5px] font-mono text-amber-300 font-black tracking-wider">
            TECH DESK
          </span>
          <span className="w-2 h-2 rounded-full bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.9)] animate-pulse" />
        </div>
        <div className="text-[7px] font-mono text-emerald-400 font-bold tracking-tight">
          VU 0dB · GAFFER READY
        </div>
      </div>
    </div>
  );
};

export const DispatchBayDiorama: React.FC = () => {
  return (
    <div className="diorama-corner-box group relative p-2 flex items-center gap-2 select-none shadow-2xl transition-all duration-300 pointer-events-auto cursor-help"
         title="DISPATCH BAY: Pneumatic Rapid Dispatch Capsule Chute & Solid Brass Calling Bell">
      {/* Heavy Corner Hex Bolts */}
      <div className="absolute top-1 right-1 hex-bolt" />
      <div className="absolute bottom-1 left-1 hex-bolt" />

      {/* Text Callout with Illuminated Status */}
      <div className="flex flex-col text-right">
        <div className="flex items-center justify-end gap-1.5">
          <span className="text-[8.5px] font-mono text-sky-300 font-black tracking-wider">
            DISPATCH BAY
          </span>
          <span className="w-2 h-2 rounded-full bg-sky-400 shadow-[0_0_8px_rgba(56,189,248,0.9)] animate-pulse" />
        </div>
        <div className="text-[7px] font-mono text-slate-400 font-bold tracking-tight">
          BELL · PRESSURE OK
        </div>
      </div>

      {/* 3D Illustrated Pneumatic Tube & Service Bell SVG with Stormwind & Stranglethorn Crate Accents */}
      <svg className="w-10 h-10 sm:w-11 sm:h-11 shrink-0 drop-shadow-[0_4px_6px_rgba(0,0,0,0.8)]" viewBox="0 0 48 48" fill="none">
        {/* Weathered Wooden Shipping Crate (Stormwind & Stranglethorn Reference) */}
        <rect x="2" y="24" width="14" height="20" rx="1.5" fill="#78350f" stroke="#92400e" strokeWidth="1" />
        <line x1="2" y1="30" x2="16" y2="30" stroke="#451a03" strokeWidth="0.8" />
        <line x1="2" y1="37" x2="16" y2="37" stroke="#451a03" strokeWidth="0.8" />
        <line x1="2" y1="24" x2="16" y2="44" stroke="#451a03" strokeWidth="0.6" strokeDasharray="2 2" />
        {/* Packing Straw wisps */}
        <path d="M14 23 L18 20 M15 25 L19 23 M13 26 L17 26" stroke="#fef08a" strokeWidth="1" strokeLinecap="round" />

        {/* Pneumatic Cylinder Chute Tube */}
        <rect x="18" y="4" width="10" height="38" rx="3.5" fill="#0f172a" stroke="#d97706" strokeWidth="1.4" />
        {/* Transparent Glass Capsule Chamber */}
        <rect x="19.5" y="12" width="7" height="18" rx="2" fill="#38bdf8" fillOpacity="0.25" stroke="#7dd3fc" strokeWidth="0.8" />
        {/* Acrylic Tube Capsule inside */}
        <rect x="20.5" y="15" width="5" height="11" rx="2" fill="#fbbf24" stroke="#92400e" strokeWidth="0.8" />
        <line x1="20.5" y1="20" x2="25.5" y2="20" stroke="#451a03" strokeWidth="0.8" />
        {/* Heavy Brass Ring Couplings */}
        <rect x="17" y="8" width="12" height="2.5" rx="1" fill="#b45309" stroke="#fde047" strokeWidth="0.8" />
        <rect x="17" y="32" width="12" height="2.5" rx="1" fill="#b45309" stroke="#fde047" strokeWidth="0.8" />

        {/* Solid Brass Desk Calling Bell */}
        {/* Wooden Base Plinth */}
        <ellipse cx="37" cy="40" rx="9" ry="3.5" fill="#382112" stroke="#68472f" strokeWidth="1" />
        {/* Brass Resonator Dome */}
        <path d="M30 38 C30 29 44 29 44 38 Z" fill="#d97706" stroke="#fde047" strokeWidth="1.2" />
        {/* Bell Highlights */}
        <path d="M33 36 C33 32 41 32 41 36" stroke="#fef08a" strokeWidth="1" fill="none" opacity="0.8" />
        {/* Striker Shaft & Hammer Finial */}
        <rect x="36" y="25" width="2" height="5" fill="#fde047" stroke="#b45309" strokeWidth="0.6" />
        <ellipse cx="37" cy="24.5" rx="3" ry="1.6" fill="#f59e0b" stroke="#78350f" strokeWidth="0.8" className="group-hover:translate-y-0.5 transition-transform" />
      </svg>
    </div>
  );
};
