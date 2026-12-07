/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Battlefield Theme 1: Film Studio Soundstage (FILM_STUDIO)
 * 
 * Commercial-grade broadcast production studio environment:
 * - Top-Left: Clapperboard (interactive snap & take counter)
 * - Top-Right: Broadcast 4K Camera Rig (interactive tally light & lens zoom)
 * - Bottom-Left: Fresnel Spotlight (interactive gel color cycling: 3200K -> 5600K -> Neon -> Cyan)
 * - Bottom-Right: Director's Monitor Wall (interactive multiview / color bars / scope feeds)
 */

import React, { useState } from 'react';
import { audioManager } from '../../audio/audioManager';

// Web Audio sound generator for satisfying tactile physical feedback
function playStudioSfx(type: 'snap' | 'tally' | 'gel' | 'static') {
  try {
    if (typeof window === 'undefined') return;
    if (audioManager.getTargetSfxVolume() <= 0) return;
    const ctx = audioManager.getOrCreateSharedAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    if (type === 'snap') {
      // Crisp wooden clapperboard snap
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(320, now);
      osc.frequency.exponentialRampToValueAtTime(80, now + 0.06);
      gain.gain.setValueAtTime(0.35, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.08);
    } else if (type === 'tally') {
      // High-pitched camera electronic click
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, now);
      gain.gain.setValueAtTime(0.15, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.06);
    } else if (type === 'gel') {
      // Heavy mechanical barn-door friction click
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(140, now);
      osc.frequency.exponentialRampToValueAtTime(60, now + 0.09);
      gain.gain.setValueAtTime(0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.11);
    } else if (type === 'static') {
      // CRT monitor switch pulse
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(440, now);
      osc.frequency.exponentialRampToValueAtTime(220, now + 0.04);
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.06);
    }
  } catch {
    // Ignore audio permission or context restrictions
  }
}

// 1. TOP-LEFT: Interactive Clapperboard
export const ClapperboardProp: React.FC = () => {
  const [takeCount, setTakeCount] = useState<number>(1);
  const [isSnapping, setIsSnapping] = useState<boolean>(false);

  const handleSnap = () => {
    setIsSnapping(true);
    playStudioSfx('snap');
    setTakeCount(prev => (prev >= 9 ? 1 : prev + 1));
    setTimeout(() => setIsSnapping(false), 220);
  };

  return (
    <div
      onClick={handleSnap}
      className="diorama-corner-box group relative p-2 flex items-center gap-2 select-none shadow-2xl transition-all duration-300 pointer-events-auto cursor-pointer hover:scale-105 active:scale-95"
      title="SOUNDSTAGE CLAPPERBOARD: Click to snap clapper and increment production take"
    >
      <div className="absolute top-1 left-1 hex-bolt" />
      <div className="absolute bottom-1 right-1 hex-bolt" />

      {/* SVG Clapperboard */}
      <svg className="w-10 h-10 sm:w-11 sm:h-11 shrink-0 drop-shadow-[0_4px_8px_rgba(0,0,0,0.8)]" viewBox="0 0 48 48" fill="none">
        {/* Board Slate Base */}
        <rect x="6" y="16" width="36" height="28" rx="2" fill="#0f172a" stroke="#475569" strokeWidth="1.2" />
        {/* Chalk Text Lines */}
        <line x1="10" y1="24" x2="38" y2="24" stroke="#334155" strokeWidth="0.8" />
        <line x1="10" y1="32" x2="38" y2="32" stroke="#334155" strokeWidth="0.8" />
        <line x1="24" y1="24" x2="24" y2="40" stroke="#334155" strokeWidth="0.8" />

        <text x="10" y="22" fill="#94a3b8" fontSize="4" fontFamily="monospace" fontWeight="bold">PROD: BW-CCG</text>
        <text x="10" y="30" fill="#f8fafc" fontSize="4.5" fontFamily="monospace" fontWeight="black">SCENE: 4C</text>
        <text x="26" y="30" fill="#fbbf24" fontSize="4.5" fontFamily="monospace" fontWeight="black">TAKE: {takeCount}</text>
        <text x="10" y="38" fill="#38bdf8" fontSize="4" fontFamily="monospace" fontWeight="bold">ROLL: 01</text>
        <text x="26" y="38" fill="#34d399" fontSize="3.5" fontFamily="monospace" fontWeight="bold">SYNC: MOS</text>

        {/* Animated Clapper Arm (Sticks) */}
        <g
          style={{
            transformOrigin: '8px 16px',
            transform: isSnapping ? 'rotate(0deg)' : 'rotate(-18deg)',
            transition: 'transform 0.12s cubic-bezier(0.34, 1.56, 0.64, 1)',
          }}
        >
          <rect x="6" y="10" width="36" height="6" rx="1.5" fill="#1e293b" stroke="#cbd5e1" strokeWidth="1" />
          {/* Black & White Chevron Stripes */}
          <path d="M12 10 L16 16 L20 16 L16 10 Z" fill="#ffffff" />
          <path d="M22 10 L26 16 L30 16 L26 10 Z" fill="#ffffff" />
          <path d="M32 10 L36 16 L40 16 L36 10 Z" fill="#ffffff" />
          {/* Hinge Pin */}
          <circle cx="9" cy="13" r="2" fill="#94a3b8" stroke="#0f172a" strokeWidth="0.8" />
        </g>
      </svg>

      <div className="flex flex-col">
        <div className="flex items-center gap-1.5">
          <span className={`w-2 h-2 rounded-full ${isSnapping ? 'bg-amber-400 scale-125' : 'bg-emerald-400'} shadow-[0_0_8px_rgba(52,211,153,0.9)] transition-all`} />
          <span className="text-[8.5px] font-mono text-amber-300 font-black tracking-wider">
            CLAPPERBOARD
          </span>
        </div>
        <div className="text-[7.5px] font-mono text-slate-400 font-bold tracking-tight">
          SCENE 4C · TAKE {takeCount}
        </div>
      </div>
    </div>
  );
};

// 2. TOP-RIGHT: Interactive Broadcast 4K Camera Rig
export const CameraRigProp: React.FC = () => {
  const [tallyOn, setTallyOn] = useState<boolean>(true);
  const [isZooming, setIsZooming] = useState<boolean>(false);

  const handleToggle = () => {
    playStudioSfx('tally');
    setTallyOn(prev => !prev);
    setIsZooming(true);
    setTimeout(() => setIsZooming(false), 300);
  };

  return (
    <div
      onClick={handleToggle}
      className="diorama-corner-box group relative p-2 flex items-center gap-2 select-none shadow-2xl transition-all duration-300 pointer-events-auto cursor-pointer hover:scale-105 active:scale-95"
      title="BROADCAST 4K RIG: Click to toggle red tally recording light and zoom lens"
    >
      <div className="absolute top-1 right-1 hex-bolt" />
      <div className="absolute bottom-1 left-1 hex-bolt" />

      {/* SVG Camera Rig */}
      <svg
        className={`w-10 h-10 sm:w-11 sm:h-11 shrink-0 drop-shadow-[0_4px_8px_rgba(0,0,0,0.8)] transition-transform duration-300 ${
          isZooming ? 'scale-110' : 'scale-100'
        }`}
        viewBox="0 0 48 48"
        fill="none"
      >
        {/* Camera Matte Body */}
        <rect x="18" y="16" width="22" height="18" rx="2" fill="#1e293b" stroke="#475569" strokeWidth="1.2" />
        {/* V-Mount Battery Brick */}
        <rect x="36" y="20" width="8" height="12" rx="1.5" fill="#0f172a" stroke="#334155" strokeWidth="1" />
        {/* Top Handle */}
        <path d="M22 16 L22 10 L34 10 L34 16" stroke="#64748b" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />

        {/* Telephoto Cine Lens Barrel */}
        <rect x="10" y="20" width="8" height="10" fill="#334155" stroke="#475569" strokeWidth="1" />
        <rect x="6" y="18" width="4" height="14" fill="#1e293b" stroke="#64748b" strokeWidth="1" />
        {/* Matte Box Hood */}
        <path d="M6 17 L2 14 L2 34 L6 31 Z" fill="#0f172a" stroke="#334155" strokeWidth="1" />
        {/* Front Glass Element Reflection */}
        <ellipse cx="6" cy="24" rx="1" ry="5" fill="#38bdf8" opacity={tallyOn ? '0.9' : '0.4'} />

        {/* Studio Top Tally Lamp */}
        <rect x="25" y="6" width="6" height="4" rx="1" fill={tallyOn ? '#ef4444' : '#475569'} stroke="#1e293b" strokeWidth="0.8" />
        {tallyOn && (
          <>
            <circle cx="28" cy="8" r="2.5" fill="#ef4444" className="animate-pulse" />
            <circle cx="28" cy="8" r="6" fill="#ef4444" opacity="0.35" className="animate-ping" />
          </>
        )}
      </svg>

      <div className="flex flex-col">
        <div className="flex items-center gap-1.5">
          <span className={`w-2 h-2 rounded-full ${tallyOn ? 'bg-red-500 shadow-[0_0_10px_rgba(239,68,68,1)] animate-pulse' : 'bg-slate-600'}`} />
          <span className="text-[8.5px] font-mono text-amber-300 font-black tracking-wider">
            BROADCAST 4K
          </span>
        </div>
        <div className="text-[7.5px] font-mono text-slate-400 font-bold tracking-tight">
          {tallyOn ? 'ON AIR · RECORDING' : 'STANDBY · CAM 1'}
        </div>
      </div>
    </div>
  );
};

// 3. BOTTOM-LEFT: Interactive Fresnel Spotlight (Gel cycling)
export const FresnelSpotlightProp: React.FC = () => {
  const [gelIdx, setGelIdx] = useState<number>(0);

  const GELS = [
    { name: '3200K TUNGSTEN', color: '#f59e0b', glow: 'rgba(245, 158, 11, 0.6)', border: 'border-amber-500/50' },
    { name: '5600K DAYLIGHT', color: '#38bdf8', glow: 'rgba(56, 189, 248, 0.6)', border: 'border-sky-500/50' },
    { name: 'NEON MAGENTA', color: '#ec4899', glow: 'rgba(236, 72, 153, 0.6)', border: 'border-pink-500/50' },
    { name: 'MIDNIGHT CYAN', color: '#06b6d4', glow: 'rgba(6, 182, 212, 0.6)', border: 'border-cyan-500/50' },
  ];

  const currentGel = GELS[gelIdx];

  const handleNextGel = () => {
    playStudioSfx('gel');
    setGelIdx(prev => (prev + 1) % GELS.length);
  };

  return (
    <div
      onClick={handleNextGel}
      className="diorama-corner-box group relative p-2 flex items-center gap-2 select-none shadow-2xl transition-all duration-300 pointer-events-auto cursor-pointer hover:scale-105 active:scale-95"
      title="FRESNEL SPOTLIGHT: Click to cycle colored gel filters (Tungsten, Daylight, Magenta, Cyan)"
    >
      <div className="absolute top-1 left-1 hex-bolt" />
      <div className="absolute bottom-1 right-1 hex-bolt" />

      {/* SVG Spotlight with Barn Doors */}
      <svg className="w-10 h-10 sm:w-11 sm:h-11 shrink-0 drop-shadow-[0_4px_8px_rgba(0,0,0,0.8)]" viewBox="0 0 48 48" fill="none">
        {/* C-Stand Base & Column */}
        <line x1="24" y1="36" x2="24" y2="46" stroke="#475569" strokeWidth="2.5" />
        <path d="M16 46 L24 43 L32 46" stroke="#64748b" strokeWidth="2" strokeLinecap="round" />

        {/* Yoke Mount */}
        <path d="M14 26 C14 34 34 34 34 26" stroke="#334155" strokeWidth="2" fill="none" />
        <circle cx="14" cy="26" r="2" fill="#94a3b8" />
        <circle cx="34" cy="26" r="2" fill="#94a3b8" />

        {/* Lamp Housing Body */}
        <rect x="16" y="16" width="16" height="14" rx="2" fill="#1e293b" stroke="#475569" strokeWidth="1.2" />
        {/* Heat Cooling Ribs */}
        <line x1="18" y1="18" x2="18" y2="28" stroke="#0f172a" strokeWidth="1" />
        <line x1="21" y1="18" x2="21" y2="28" stroke="#0f172a" strokeWidth="1" />
        <line x1="24" y1="18" x2="24" y2="28" stroke="#0f172a" strokeWidth="1" />
        <line x1="27" y1="18" x2="27" y2="28" stroke="#0f172a" strokeWidth="1" />
        <line x1="30" y1="18" x2="30" y2="28" stroke="#0f172a" strokeWidth="1" />

        {/* Circular Ribbed Fresnel Lens */}
        <circle cx="24" cy="14" r="8" fill="#0f172a" stroke="#64748b" strokeWidth="1.2" />
        <circle cx="24" cy="14" r="6" fill={currentGel.color} opacity="0.8" style={{ filter: `drop-shadow(0 0 8px ${currentGel.glow})` }} />
        <circle cx="24" cy="14" r="4" fill="#ffffff" opacity="0.6" />
        <circle cx="24" cy="14" r="2" fill="#ffffff" />

        {/* 4-Way Barn Doors (Flaps) */}
        <path d="M16 6 L32 6 L28 12 L20 12 Z" fill="#0f172a" stroke="#334155" strokeWidth="0.8" />
        <path d="M10 12 L16 16 L16 24 L10 28 Z" fill="#0f172a" stroke="#334155" strokeWidth="0.8" />
        <path d="M38 12 L32 16 L32 24 L38 28 Z" fill="#0f172a" stroke="#334155" strokeWidth="0.8" />
      </svg>

      <div className="flex flex-col">
        <div className="flex items-center gap-1.5">
          <span
            className="w-2 h-2 rounded-full transition-colors duration-300"
            style={{ backgroundColor: currentGel.color, boxShadow: `0 0 8px ${currentGel.glow}` }}
          />
          <span className="text-[8.5px] font-mono text-amber-300 font-black tracking-wider">
            FRESNEL KEY LIGHT
          </span>
        </div>
        <div className="text-[7.5px] font-mono text-slate-300 font-bold tracking-tight">
          {currentGel.name}
        </div>
      </div>
    </div>
  );
};

// 4. BOTTOM-RIGHT: Interactive Director's Monitor Wall
export const DirectorMonitorProp: React.FC = () => {
  const [feedIdx, setFeedIdx] = useState<number>(0);

  const FEEDS = [
    { label: 'QUAD MULTIVIEW', sub: 'CAM 1 · 2 · 3 · PGM' },
    { label: 'COLOR BARS', sub: 'SMPTE CALIBRATION' },
    { label: 'WAVEFORM / SCOPE', sub: 'LUMA 100 IRE' },
    { label: 'STUDIO PROGRAM', sub: 'LIVE SWITCH FEED' },
  ];

  const currentFeed = FEEDS[feedIdx];

  const handleNextFeed = () => {
    playStudioSfx('static');
    setFeedIdx(prev => (prev + 1) % FEEDS.length);
  };

  return (
    <div
      onClick={handleNextFeed}
      className="diorama-corner-box group relative p-2 flex items-center gap-2 select-none shadow-2xl transition-all duration-300 pointer-events-auto cursor-pointer hover:scale-105 active:scale-95"
      title="DIRECTOR'S MONITOR: Click to switch live video feeds (Multiview, Color Bars, Waveform, Program)"
    >
      <div className="absolute top-1 right-1 hex-bolt" />
      <div className="absolute bottom-1 left-1 hex-bolt" />

      {/* SVG Monitor Display */}
      <svg className="w-10 h-10 sm:w-11 sm:h-11 shrink-0 drop-shadow-[0_4px_8px_rgba(0,0,0,0.8)]" viewBox="0 0 48 48" fill="none">
        {/* Heavy Bezel Frame */}
        <rect x="4" y="8" width="40" height="28" rx="2" fill="#0f172a" stroke="#475569" strokeWidth="1.5" />
        {/* Screen Glass Area */}
        <rect x="7" y="11" width="34" height="22" rx="1" fill="#020617" />

        {feedIdx === 0 && (
          // Quad Multiview Display
          <>
            <line x1="24" y1="11" x2="24" y2="33" stroke="#334155" strokeWidth="0.8" />
            <line x1="7" y1="22" x2="41" y2="22" stroke="#334155" strokeWidth="0.8" />
            <rect x="9" y="13" width="13" height="7" fill="#0284c7" opacity="0.3" />
            <rect x="26" y="13" width="13" height="7" fill="#eab308" opacity="0.3" />
            <rect x="9" y="24" width="13" height="7" fill="#10b981" opacity="0.3" />
            <rect x="26" y="24" width="13" height="7" fill="#ef4444" opacity="0.4" />
            <text x="10" y="18" fill="#e0f2fe" fontSize="3" fontFamily="monospace">CAM1</text>
            <text x="27" y="18" fill="#fef08a" fontSize="3" fontFamily="monospace">CAM2</text>
            <text x="10" y="29" fill="#a7f3d0" fontSize="3" fontFamily="monospace">CAM3</text>
            <text x="27" y="29" fill="#fecaca" fontSize="3" fontFamily="monospace" fontWeight="bold">PGM</text>
          </>
        )}

        {feedIdx === 1 && (
          // SMPTE Color Bars
          <>
            <rect x="7" y="11" width="4.8" height="16" fill="#e2e8f0" />
            <rect x="11.8" y="11" width="4.8" height="16" fill="#facc15" />
            <rect x="16.6" y="11" width="4.8" height="16" fill="#38bdf8" />
            <rect x="21.4" y="11" width="4.8" height="16" fill="#4ade80" />
            <rect x="26.2" y="11" width="4.8" height="16" fill="#f472b6" />
            <rect x="31" y="11" width="4.8" height="16" fill="#ef4444" />
            <rect x="35.8" y="11" width="5.2" height="16" fill="#3b82f6" />
            <rect x="7" y="27" width="34" height="6" fill="#0f172a" />
            <text x="15" y="31.5" fill="#f8fafc" fontSize="3.5" fontFamily="monospace">100% BARS</text>
          </>
        )}

        {feedIdx === 2 && (
          // Waveform Scope
          <>
            <path d="M8 25 Q14 14 20 23 T32 18 T40 24" fill="none" stroke="#22c55e" strokeWidth="1.2" />
            <line x1="7" y1="16" x2="41" y2="16" stroke="#15803d" strokeWidth="0.5" strokeDasharray="1 1" />
            <line x1="7" y1="28" x2="41" y2="28" stroke="#15803d" strokeWidth="0.5" strokeDasharray="1 1" />
            <text x="9" y="15" fill="#4ade80" fontSize="3" fontFamily="monospace">100 IRE</text>
          </>
        )}

        {feedIdx === 3 && (
          // Studio Program Feed
          <>
            <rect x="7" y="11" width="34" height="22" fill="#1e1b4b" />
            <circle cx="24" cy="20" r="5" fill="#4338ca" />
            <rect x="18" y="25" width="12" height="6" rx="2" fill="#6366f1" />
            <text x="9" y="15" fill="#ef4444" fontSize="3" fontFamily="monospace" fontWeight="bold">● LIVE</text>
          </>
        )}

        {/* Desk Mounting Stand */}
        <path d="M20 36 L24 42 L28 36" stroke="#64748b" strokeWidth="2" strokeLinecap="round" />
        <line x1="16" y1="42" x2="32" y2="42" stroke="#475569" strokeWidth="2" strokeLinecap="round" />
      </svg>

      <div className="flex flex-col">
        <div className="flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-cyan-400 shadow-[0_0_8px_rgba(6,182,212,0.8)] animate-pulse" />
          <span className="text-[8.5px] font-mono text-amber-300 font-black tracking-wider">
            DIRECTOR MONITOR
          </span>
        </div>
        <div className="text-[7.5px] font-mono text-slate-300 font-bold tracking-tight">
          {currentFeed.label}
        </div>
      </div>
    </div>
  );
};
