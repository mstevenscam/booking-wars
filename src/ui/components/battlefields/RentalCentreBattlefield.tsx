/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Battlefield Theme 2: Media Equipment Rental Centre (RENTAL_CENTRE)
 * 
 * Authentic academic circulation desk & gear cage environment:
 * - Top-Left: Handheld Barcode Scanner (interactive laser beam, chime, scan count)
 * - Top-Right: Equipment Locker #104 (interactive locker door swings open to reveal gold lens & cables)
 * - Bottom-Left: Rolling Soundcraft Cart (interactive motorized faders & LED VU meters)
 * - Bottom-Right: Pelican Flight Lens Case (interactive dual-throw latches pop open to velvet foam cine lenses)
 */

import React, { useState } from 'react';
import { audioManager } from '../../audio/audioManager';

function playRentalSfx(type: 'laser' | 'locker' | 'fader' | 'pelican') {
  try {
    if (typeof window === 'undefined') return;
    if (audioManager.getTargetSfxVolume() <= 0) return;
    const ctx = audioManager.getOrCreateSharedAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    if (type === 'laser') {
      // Classic grocery/library barcode scanner double-beep
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1760, now);
      osc.frequency.setValueAtTime(2480, now + 0.04);
      gain.gain.setValueAtTime(0.25, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.11);
    } else if (type === 'locker') {
      // Hollow sheet-metal locker clank
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(180, now);
      osc.frequency.exponentialRampToValueAtTime(70, now + 0.15);
      gain.gain.setValueAtTime(0.3, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.19);
    } else if (type === 'fader') {
      // Analog motorized slider click
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(400, now);
      osc.frequency.exponentialRampToValueAtTime(150, now + 0.05);
      gain.gain.setValueAtTime(0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.07);
    } else if (type === 'pelican') {
      // Heavy polymer latch pop
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(260, now);
      osc.frequency.exponentialRampToValueAtTime(90, now + 0.08);
      gain.gain.setValueAtTime(0.28, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.1);
    }
  } catch {
    // Audio fallback
  }
}

// 1. TOP-LEFT: Handheld Barcode Scanner
export const BarcodeScannerProp: React.FC = () => {
  const [isScanning, setIsScanning] = useState<boolean>(false);
  const [scanCount, setScanCount] = useState<number>(1);

  const handleScan = () => {
    setIsScanning(true);
    playRentalSfx('laser');
    setScanCount(prev => prev + 1);
    setTimeout(() => setIsScanning(false), 350);
  };

  return (
    <div
      onClick={handleScan}
      className="diorama-corner-box group relative p-2 flex items-center gap-2 select-none shadow-2xl transition-all duration-300 pointer-events-auto cursor-pointer hover:scale-105 active:scale-95"
      title="BARCODE SCANNER: Click to fire red laser bar and check in equipment"
    >
      <div className="absolute top-1 left-1 hex-bolt" />
      <div className="absolute bottom-1 right-1 hex-bolt" />

      {/* SVG Barcode Scanner Gun on Stand */}
      <div className="relative">
        <svg className="w-10 h-10 sm:w-11 sm:h-11 shrink-0 drop-shadow-[0_4px_8px_rgba(0,0,0,0.8)]" viewBox="0 0 48 48" fill="none">
          {/* Base Stand Cradle */}
          <ellipse cx="24" cy="42" rx="14" ry="4" fill="#0f172a" stroke="#334155" strokeWidth="1.2" />
          <path d="M22 42 L22 28 L26 28 L26 42" fill="#1e293b" stroke="#475569" strokeWidth="1" />

          {/* Yellow Industrial Scanner Body */}
          <path d="M12 24 L24 10 L34 14 L24 30 Z" fill="#eab308" stroke="#ca8a04" strokeWidth="1.2" />
          {/* Black Rubberized Grip & Trigger */}
          <path d="M20 28 L26 38 L30 36 L26 26 Z" fill="#1e293b" stroke="#0f172a" strokeWidth="1" />
          <path d="M22 29 L19 32 L21 34" stroke="#ef4444" strokeWidth="1.5" strokeLinecap="round" />

          {/* Scanner Optics Window */}
          <path d="M12 24 L16 19 L19 22 L15 27 Z" fill="#0f172a" />
          <line x1="13" y1="23" x2="17" y2="21" stroke="#ef4444" strokeWidth="1.5" />

          {/* Barcode Tag on Desk */}
          <rect x="28" y="36" width="14" height="7" rx="1" fill="#f8fafc" stroke="#cbd5e1" strokeWidth="0.8" />
          <line x1="30" y1="38" x2="30" y2="42" stroke="#0f172a" strokeWidth="0.8" />
          <line x1="32" y1="38" x2="32" y2="42" stroke="#0f172a" strokeWidth="1.4" />
          <line x1="35" y1="38" x2="35" y2="42" stroke="#0f172a" strokeWidth="0.8" />
          <line x1="38" y1="38" x2="38" y2="42" stroke="#0f172a" strokeWidth="1.2" />
          <line x1="40" y1="38" x2="40" y2="42" stroke="#0f172a" strokeWidth="0.6" />
        </svg>

        {/* Fired Laser Line Effect */}
        {isScanning && (
          <div className="absolute top-4 -right-10 w-24 h-0.5 bg-red-500 shadow-[0_0_12px_rgba(239,68,68,1)] transform -rotate-12 pointer-events-none animate-pulse" />
        )}
      </div>

      <div className="flex flex-col">
        <div className="flex items-center gap-1.5">
          <span className={`w-2 h-2 rounded-full ${isScanning ? 'bg-red-500 scale-125 shadow-[0_0_8px_rgba(239,68,68,1)]' : 'bg-emerald-400'}`} />
          <span className="text-[8.5px] font-mono text-amber-300 font-black tracking-wider">
            BARCODE SCANNER
          </span>
        </div>
        <div className="text-[7.5px] font-mono text-slate-300 font-bold tracking-tight">
          {isScanning ? `ITEM #${scanCount} CHECKED IN` : `SCANS: ${scanCount} VERIFIED`}
        </div>
      </div>
    </div>
  );
};

// 2. TOP-RIGHT: Equipment Locker #104
export const EquipmentLockerProp: React.FC = () => {
  const [isOpen, setIsOpen] = useState<boolean>(false);

  const handleToggle = () => {
    playRentalSfx('locker');
    setIsOpen(prev => !prev);
  };

  return (
    <div
      onClick={handleToggle}
      className="diorama-corner-box group relative p-2 flex items-center gap-2 select-none shadow-2xl transition-all duration-300 pointer-events-auto cursor-pointer hover:scale-105 active:scale-95"
      title="EQUIPMENT LOCKER #104: Click to swing steel locker door open/closed"
    >
      <div className="absolute top-1 right-1 hex-bolt" />
      <div className="absolute bottom-1 left-1 hex-bolt" />

      {/* SVG Steel Locker */}
      <svg className="w-10 h-10 sm:w-11 sm:h-11 shrink-0 drop-shadow-[0_4px_8px_rgba(0,0,0,0.8)]" viewBox="0 0 48 48" fill="none">
        {/* Locker Outer Steel Frame */}
        <rect x="10" y="4" width="28" height="40" rx="2" fill="#1e293b" stroke="#475569" strokeWidth="1.5" />

        {/* Locker Interior Contents (Visible when open) */}
        <rect x="13" y="7" width="22" height="34" fill="#090d16" />
        {/* Interior Shelves */}
        <line x1="13" y1="18" x2="35" y2="18" stroke="#334155" strokeWidth="1.2" />
        <line x1="13" y1="30" x2="35" y2="30" stroke="#334155" strokeWidth="1.2" />
        {/* Golden Prime Cine Lens on Shelf 1 */}
        <circle cx="24" cy="13" r="4" fill="#f59e0b" stroke="#b45309" strokeWidth="1" />
        <circle cx="24" cy="13" r="2.2" fill="#0284c7" />
        <circle cx="23" cy="12" r="0.8" fill="#e0f2fe" />
        {/* Coiled Orange Heavy Cable on Shelf 2 */}
        <ellipse cx="24" cy="25" rx="7" ry="3" fill="none" stroke="#ea580c" strokeWidth="1.5" />
        <ellipse cx="24" cy="24" rx="6" ry="2.5" fill="none" stroke="#f97316" strokeWidth="1.2" />

        {/* Hinged Locker Front Door */}
        <g
          style={{
            transformOrigin: '10px 24px',
            transform: isOpen ? 'rotateY(-75deg)' : 'rotateY(0deg)',
            transition: 'transform 0.25s cubic-bezier(0.4, 0, 0.2, 1)',
          }}
        >
          <rect x="10" y="4" width="28" height="40" rx="2" fill="#334155" stroke="#64748b" strokeWidth="1.2" />
          {/* Ventilation Louver Slits */}
          <line x1="16" y1="9" x2="32" y2="9" stroke="#0f172a" strokeWidth="1.2" strokeLinecap="round" />
          <line x1="16" y1="13" x2="32" y2="13" stroke="#0f172a" strokeWidth="1.2" strokeLinecap="round" />
          <line x1="16" y1="17" x2="32" y2="17" stroke="#0f172a" strokeWidth="1.2" strokeLinecap="round" />

          {/* Brass Tag "104" */}
          <rect x="19" y="22" width="10" height="5" rx="1" fill="#f59e0b" stroke="#78350f" strokeWidth="0.8" />
          <text x="20.5" y="26" fill="#78350f" fontSize="3.5" fontFamily="monospace" fontWeight="black">104</text>

          {/* Chrome Door Recessed Handle & Padlock */}
          <rect x="33" y="20" width="3" height="9" rx="1" fill="#0f172a" />
          <circle cx="34.5" cy="24" r="1.5" fill="#e2e8f0" />
        </g>
      </svg>

      <div className="flex flex-col">
        <div className="flex items-center gap-1.5">
          <span className={`w-2 h-2 rounded-full ${isOpen ? 'bg-amber-400 animate-pulse' : 'bg-slate-500'}`} />
          <span className="text-[8.5px] font-mono text-amber-300 font-black tracking-wider">
            LOCKER #104
          </span>
        </div>
        <div className="text-[7.5px] font-mono text-slate-300 font-bold tracking-tight">
          {isOpen ? 'DOOR AJAR · GOLD LENS' : 'SECURE · LOCKED'}
        </div>
      </div>
    </div>
  );
};

// 3. BOTTOM-LEFT: Rolling Soundcraft Cart
export const SoundcraftCartProp: React.FC = () => {
  const [faderLevel, setFaderLevel] = useState<number>(3);

  const handleAdjust = () => {
    playRentalSfx('fader');
    setFaderLevel(prev => (prev >= 5 ? 1 : prev + 1));
  };

  return (
    <div
      onClick={handleAdjust}
      className="diorama-corner-box group relative p-2 flex items-center gap-2 select-none shadow-2xl transition-all duration-300 pointer-events-auto cursor-pointer hover:scale-105 active:scale-95"
      title="SOUNDCRAFT MIXER CART: Click to bump faders and drive stereo VU meter levels"
    >
      <div className="absolute top-1 left-1 hex-bolt" />
      <div className="absolute bottom-1 right-1 hex-bolt" />

      {/* SVG Soundcraft Audio Console */}
      <svg className="w-10 h-10 sm:w-11 sm:h-11 shrink-0 drop-shadow-[0_4px_8px_rgba(0,0,0,0.8)]" viewBox="0 0 48 48" fill="none">
        {/* Angled Console Chassis */}
        <rect x="4" y="8" width="40" height="32" rx="3" fill="#1e293b" stroke="#475569" strokeWidth="1.2" />
        {/* Wooden Side Cheeks */}
        <rect x="4" y="8" width="4" height="32" rx="1" fill="#78350f" />
        <rect x="40" y="8" width="4" height="32" rx="1" fill="#78350f" />

        {/* Fader Tracks (Channels 1, 2, 3, Master) */}
        <line x1="14" y1="18" x2="14" y2="34" stroke="#0f172a" strokeWidth="2" strokeLinecap="round" />
        <line x1="21" y1="18" x2="21" y2="34" stroke="#0f172a" strokeWidth="2" strokeLinecap="round" />
        <line x1="28" y1="18" x2="28" y2="34" stroke="#0f172a" strokeWidth="2" strokeLinecap="round" />
        <line x1="35" y1="18" x2="35" y2="34" stroke="#0f172a" strokeWidth="2" strokeLinecap="round" />

        {/* Fader Knobs (Sliding according to state) */}
        <rect x="11.5" y={32 - faderLevel * 2.5} width="5" height="4" rx="1" fill="#e2e8f0" stroke="#0f172a" strokeWidth="0.8" />
        <rect x="18.5" y={34 - faderLevel * 3} width="5" height="4" rx="1" fill="#38bdf8" stroke="#0f172a" strokeWidth="0.8" />
        <rect x="25.5" y={30 - faderLevel * 2} width="5" height="4" rx="1" fill="#e2e8f0" stroke="#0f172a" strokeWidth="0.8" />
        <rect x="32.5" y={28 - faderLevel * 2.8} width="5" height="4" rx="1" fill="#ef4444" stroke="#0f172a" strokeWidth="0.8" />

        {/* Stereo LED VU Meters */}
        <g>
          {/* Green LEDs */}
          <rect x="14" y="11" width="3" height="1.5" fill="#22c55e" />
          <rect x="19" y="11" width="3" height="1.5" fill="#22c55e" />
          <rect x="24" y="11" width="3" height="1.5" fill="#22c55e" />
          {/* Amber LEDs */}
          <rect x="29" y="11" width="3" height="1.5" fill={faderLevel >= 3 ? '#eab308' : '#334155'} />
          <rect x="34" y="11" width="3" height="1.5" fill={faderLevel >= 4 ? '#f97316' : '#334155'} />
          {/* Red Peak LED */}
          <rect x="39" y="11" width="3" height="1.5" fill={faderLevel >= 5 ? '#ef4444' : '#334155'} />
        </g>
      </svg>

      <div className="flex flex-col">
        <div className="flex items-center gap-1.5">
          <span className={`w-2 h-2 rounded-full ${faderLevel >= 4 ? 'bg-amber-400' : 'bg-emerald-400'} shadow-[0_0_8px_rgba(52,211,153,0.9)]`} />
          <span className="text-[8.5px] font-mono text-amber-300 font-black tracking-wider">
            SOUNDCRAFT CART
          </span>
        </div>
        <div className="text-[7.5px] font-mono text-slate-300 font-bold tracking-tight">
          VU LEVEL {faderLevel * 20}% · {faderLevel >= 5 ? 'PEAK 0dB' : 'NORMAL'}
        </div>
      </div>
    </div>
  );
};

// 4. BOTTOM-RIGHT: Pelican Flight Lens Case
export const PelicanCaseProp: React.FC = () => {
  const [isOpen, setIsOpen] = useState<boolean>(false);

  const handleToggle = () => {
    playRentalSfx('pelican');
    setIsOpen(prev => !prev);
  };

  return (
    <div
      onClick={handleToggle}
      className="diorama-corner-box group relative p-2 flex items-center gap-2 select-none shadow-2xl transition-all duration-300 pointer-events-auto cursor-pointer hover:scale-105 active:scale-95"
      title="PELICAN 1510 LENS CASE: Click to unlatch pressure valve and inspect prime cine lenses"
    >
      <div className="absolute top-1 right-1 hex-bolt" />
      <div className="absolute bottom-1 left-1 hex-bolt" />

      {/* SVG Pelican Flight Case */}
      <svg className="w-10 h-10 sm:w-11 sm:h-11 shrink-0 drop-shadow-[0_4px_8px_rgba(0,0,0,0.8)]" viewBox="0 0 48 48" fill="none">
        {/* Black Polymer Rugged Ribbed Case Base */}
        <rect x="6" y="18" width="36" height="24" rx="3" fill="#0f172a" stroke="#475569" strokeWidth="1.5" />
        {/* Exterior Molded Stiffener Ribs */}
        <line x1="12" y1="22" x2="12" y2="38" stroke="#1e293b" strokeWidth="2" strokeLinecap="round" />
        <line x1="18" y1="22" x2="18" y2="38" stroke="#1e293b" strokeWidth="2" strokeLinecap="round" />
        <line x1="30" y1="22" x2="30" y2="38" stroke="#1e293b" strokeWidth="2" strokeLinecap="round" />
        <line x1="36" y1="22" x2="36" y2="38" stroke="#1e293b" strokeWidth="2" strokeLinecap="round" />

        {/* Interior Foam Cutouts with Lenses (Visible when open) */}
        {isOpen && (
          <g>
            <rect x="9" y="21" width="30" height="18" rx="2" fill="#18181b" />
            {/* 3 Lens Cylinder Cutouts */}
            <circle cx="14" cy="30" r="3.5" fill="#27272a" stroke="#52525b" strokeWidth="0.8" />
            <circle cx="14" cy="30" r="1.8" fill="#38bdf8" />
            <circle cx="24" cy="30" r="4.2" fill="#27272a" stroke="#52525b" strokeWidth="0.8" />
            <circle cx="24" cy="30" r="2.2" fill="#f59e0b" />
            <circle cx="34" cy="30" r="3.5" fill="#27272a" stroke="#52525b" strokeWidth="0.8" />
            <circle cx="34" cy="30" r="1.8" fill="#ec4899" />
          </g>
        )}

        {/* Heavy Double-Throw Latches */}
        <rect x="13" y="15" width="5" height="6" rx="1" fill={isOpen ? '#22c55e' : '#f59e0b'} stroke="#0f172a" strokeWidth="0.8" />
        <rect x="30" y="15" width="5" height="6" rx="1" fill={isOpen ? '#22c55e' : '#f59e0b'} stroke="#0f172a" strokeWidth="0.8" />

        {/* Center Rubber Handle */}
        <rect x="20" y="12" width="8" height="4" rx="2" fill="#334155" stroke="#1e293b" strokeWidth="0.8" />

        {/* Auto Pressure Purge Valve */}
        <circle cx="24" cy="20" r="1.5" fill="#64748b" />
      </svg>

      <div className="flex flex-col">
        <div className="flex items-center gap-1.5">
          <span className={`w-2 h-2 rounded-full ${isOpen ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)] animate-pulse' : 'bg-amber-400'}`} />
          <span className="text-[8.5px] font-mono text-amber-300 font-black tracking-wider">
            PELICAN 1510
          </span>
        </div>
        <div className="text-[7.5px] font-mono text-slate-300 font-bold tracking-tight">
          {isOpen ? 'UNLATCHED · 3× PRIMES' : 'PRESSURE PURGED · SEALED'}
        </div>
      </div>
    </div>
  );
};
