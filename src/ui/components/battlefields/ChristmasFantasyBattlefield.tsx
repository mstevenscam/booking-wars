/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Battlefield Theme 3: Christmas Fantasy Battlefield (CHRISTMAS_FANTASY)
 * 
 * Whimsical holiday CCG environment with festive studio decorations:
 * - Top-Left: Enchanted Christmas Pine (interactive fairy light cascades & pine needles)
 * - Top-Right: Magical Snow Globe (interactive swirling blizzard flurry & chime)
 * - Bottom-Left: Holiday Gift Box (interactive bow wiggle & golden radiant unboxing)
 * - Bottom-Right: Frosty Sentinel Snowman (interactive headset tip & blinking wink)
 */

import React, { useState } from 'react';
import { audioManager } from '../../audio/audioManager';

function playHolidaySfx(type: 'chime' | 'blizzard' | 'unbox' | 'giggle') {
  try {
    if (typeof window === 'undefined') return;
    if (audioManager.getTargetSfxVolume() <= 0) return;
    const ctx = audioManager.getOrCreateSharedAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    if (type === 'chime') {
      // Shimmering holiday bell chime (pentatonic celestial tones)
      const freqs = [1046.5, 1318.5, 1567.98, 2093.0];
      freqs.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, now + idx * 0.05);
        gain.gain.setValueAtTime(0.12, now + idx * 0.05);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.05 + 0.35);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.05);
        osc.stop(now + idx * 0.05 + 0.38);
      });
    } else if (type === 'blizzard') {
      // Wind flurry & glass tap
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(260, now + 0.18);
      gain.gain.setValueAtTime(0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.22);
    } else if (type === 'unbox') {
      // Satin ribbon slide & warm golden chime
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(659.25, now);
      osc.frequency.exponentialRampToValueAtTime(880, now + 0.12);
      gain.gain.setValueAtTime(0.25, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.28);
    } else if (type === 'giggle') {
      // High-pitched playful snowman bounce
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(783.99, now);
      osc.frequency.setValueAtTime(987.77, now + 0.06);
      osc.frequency.setValueAtTime(1174.66, now + 0.12);
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.24);
    }
  } catch {
    // Audio fallback
  }
}

// 1. TOP-LEFT: Enchanted Christmas Pine
export const ChristmasPineProp: React.FC = () => {
  const [twinkleCount, setTwinkleCount] = useState<number>(0);
  const [isTwinkling, setIsTwinkling] = useState<boolean>(false);

  const handleTwinkle = () => {
    setIsTwinkling(true);
    playHolidaySfx('chime');
    setTwinkleCount(prev => prev + 1);
    setTimeout(() => setIsTwinkling(false), 500);
  };

  return (
    <div
      onClick={handleTwinkle}
      className="diorama-corner-box group relative p-2 flex items-center gap-2 select-none shadow-2xl transition-all duration-300 pointer-events-auto cursor-pointer hover:scale-105 active:scale-95"
      title="ENCHANTED CHRISTMAS PINE: Click to cascade golden fairy lights and holiday sparkle"
    >
      <div className="absolute top-1 left-1 hex-bolt" />
      <div className="absolute bottom-1 right-1 hex-bolt" />

      {/* SVG Festive Pine Tree with Baubles & Fairy Lights */}
      <svg className="w-10 h-10 sm:w-11 sm:h-11 shrink-0 drop-shadow-[0_4px_8px_rgba(0,0,0,0.8)]" viewBox="0 0 48 48" fill="none">
        {/* Wood Log Base */}
        <rect x="21" y="38" width="6" height="8" rx="1" fill="#78350f" stroke="#451a03" strokeWidth="1" />

        {/* 3 Tiered Pine Needle Tiers */}
        <polygon points="24,6 36,20 12,20" fill="#15803d" stroke="#166534" strokeWidth="1.2" />
        <polygon points="24,14 40,29 8,29" fill="#166534" stroke="#14532d" strokeWidth="1.2" />
        <polygon points="24,22 44,38 4,38" fill="#14532d" stroke="#052e16" strokeWidth="1.2" />

        {/* Snow Frosted Tips on Branches */}
        <path d="M12 20 Q18 22 24 19 Q30 22 36 20" stroke="#f8fafc" strokeWidth="1.5" strokeLinecap="round" />
        <path d="M8 29 Q16 31 24 28 Q32 31 40 29" stroke="#f8fafc" strokeWidth="1.5" strokeLinecap="round" />
        <path d="M4 38 Q14 40 24 37 Q34 40 44 38" stroke="#f8fafc" strokeWidth="1.5" strokeLinecap="round" />

        {/* Golden Starlight Topper */}
        <polygon points="24,2 26,6 30,6 27,9 28,13 24,10 20,13 21,9 18,6 22,6" fill="#facc15" stroke="#eab308" strokeWidth="0.8" />

        {/* Twinkling Colorful Fairy Bulbs */}
        <circle cx="20" cy="16" r="1.8" fill="#ef4444" className={isTwinkling ? 'animate-ping' : ''} />
        <circle cx="28" cy="18" r="1.8" fill="#38bdf8" className={isTwinkling ? 'animate-pulse' : ''} />
        <circle cx="16" cy="25" r="2" fill="#facc15" className={isTwinkling ? 'animate-ping' : ''} />
        <circle cx="32" cy="26" r="1.8" fill="#ec4899" className={isTwinkling ? 'animate-pulse' : ''} />
        <circle cx="12" cy="34" r="2.2" fill="#38bdf8" className={isTwinkling ? 'animate-pulse' : ''} />
        <circle cx="24" cy="33" r="2.2" fill="#ef4444" className={isTwinkling ? 'animate-ping' : ''} />
        <circle cx="36" cy="34" r="2.2" fill="#facc15" className={isTwinkling ? 'animate-pulse' : ''} />
      </svg>

      <div className="flex flex-col">
        <div className="flex items-center gap-1.5">
          <span className={`w-2 h-2 rounded-full ${isTwinkling ? 'bg-amber-300 scale-125 shadow-[0_0_10px_rgba(253,224,71,1)]' : 'bg-emerald-400'}`} />
          <span className="text-[8.5px] font-mono text-amber-300 font-black tracking-wider">
            ENCHANTED PINE
          </span>
        </div>
        <div className="text-[7.5px] font-mono text-slate-300 font-bold tracking-tight">
          FAIRY LIGHTS · {twinkleCount % 2 === 0 ? 'WARM GOLD' : 'STARBURST'}
        </div>
      </div>
    </div>
  );
};

// 2. TOP-RIGHT: Magical Snow Globe
export const SnowGlobeProp: React.FC = () => {
  const [isSwirling, setIsSwirling] = useState<boolean>(false);

  const handleSwirl = () => {
    setIsSwirling(true);
    playHolidaySfx('blizzard');
    setTimeout(() => setIsSwirling(false), 600);
  };

  return (
    <div
      onClick={handleSwirl}
      className="diorama-corner-box group relative p-2 flex items-center gap-2 select-none shadow-2xl transition-all duration-300 pointer-events-auto cursor-pointer hover:scale-105 active:scale-95"
      title="MAGICAL SNOW GLOBE: Click to swirl festive blizzard flurries over the mini booking desk"
    >
      <div className="absolute top-1 right-1 hex-bolt" />
      <div className="absolute bottom-1 left-1 hex-bolt" />

      {/* SVG Glass Snow Globe */}
      <svg className="w-10 h-10 sm:w-11 sm:h-11 shrink-0 drop-shadow-[0_4px_8px_rgba(0,0,0,0.8)]" viewBox="0 0 48 48" fill="none">
        {/* Heavy Mahogany & Brass Pedestal Base */}
        <path d="M12 40 L36 40 L38 46 L10 46 Z" fill="#78350f" stroke="#451a03" strokeWidth="1" />
        <rect x="14" y="38" width="20" height="3" rx="1" fill="#f59e0b" stroke="#b45309" strokeWidth="0.8" />

        {/* Clear Glass Sphere */}
        <circle cx="24" cy="22" r="16" fill="#0284c7" fillOpacity="0.2" stroke="#38bdf8" strokeWidth="1.5" />
        <path d="M12 14 A 14 14 0 0 1 24 8" stroke="#ffffff" strokeWidth="1.5" strokeLinecap="round" opacity="0.6" />

        {/* Miniature Wooden Booking Desk Inside */}
        <rect x="17" y="26" width="14" height="6" rx="1" fill="#b45309" stroke="#78350f" strokeWidth="0.8" />
        <rect x="21" y="22" width="6" height="4" rx="0.5" fill="#1e293b" />
        {/* Tiny Tiny Golden Bell */}
        <circle cx="28" cy="25" r="1" fill="#facc15" />

        {/* Snow Drift at Bottom */}
        <path d="M10 30 Q17 27 24 29 Q31 27 38 30 C36 36 30 38 24 38 C18 38 12 36 10 30 Z" fill="#f8fafc" />

        {/* Swirling Snow Flakes */}
        <g className={isSwirling ? 'animate-spin' : ''} style={{ transformOrigin: '24px 22px' }}>
          <circle cx="16" cy="16" r="1" fill="#ffffff" opacity="0.9" />
          <circle cx="28" cy="14" r="1.2" fill="#ffffff" opacity="0.9" />
          <circle cx="32" cy="22" r="0.9" fill="#ffffff" opacity="0.8" />
          <circle cx="18" cy="24" r="1.1" fill="#ffffff" opacity="0.9" />
          <circle cx="24" cy="18" r="1.3" fill="#ffffff" opacity="1" />
          <circle cx="22" cy="11" r="0.8" fill="#ffffff" opacity="0.8" />
        </g>
      </svg>

      <div className="flex flex-col">
        <div className="flex items-center gap-1.5">
          <span className={`w-2 h-2 rounded-full ${isSwirling ? 'bg-sky-400 animate-spin' : 'bg-cyan-400'}`} />
          <span className="text-[8.5px] font-mono text-amber-300 font-black tracking-wider">
            SNOW GLOBE
          </span>
        </div>
        <div className="text-[7.5px] font-mono text-slate-300 font-bold tracking-tight">
          {isSwirling ? 'BLIZZARD ACTIVE · 200 FLAKES' : 'DESK DIORAMA · CALM'}
        </div>
      </div>
    </div>
  );
};

// 3. BOTTOM-LEFT: Holiday Gift Box
export const HolidayGiftBoxProp: React.FC = () => {
  const [isOpen, setIsOpen] = useState<boolean>(false);

  const handleToggle = () => {
    playHolidaySfx('unbox');
    setIsOpen(prev => !prev);
  };

  return (
    <div
      onClick={handleToggle}
      className="diorama-corner-box group relative p-2 flex items-center gap-2 select-none shadow-2xl transition-all duration-300 pointer-events-auto cursor-pointer hover:scale-105 active:scale-95"
      title="HOLIDAY GIFT BOX: Click to untie satin ribbon and unbox golden studio surprise"
    >
      <div className="absolute top-1 left-1 hex-bolt" />
      <div className="absolute bottom-1 right-1 hex-bolt" />

      {/* SVG Gift Parcel */}
      <svg className="w-10 h-10 sm:w-11 sm:h-11 shrink-0 drop-shadow-[0_4px_8px_rgba(0,0,0,0.8)]" viewBox="0 0 48 48" fill="none">
        {/* Emerald Green Parcel Box Base */}
        <rect x="8" y="20" width="32" height="24" rx="2" fill="#047857" stroke="#065f46" strokeWidth="1.2" />

        {/* Vertical Gold Ribbon */}
        <rect x="22" y="20" width="4" height="24" fill="#facc15" stroke="#ca8a04" strokeWidth="0.8" />
        {/* Horizontal Gold Ribbon */}
        <rect x="8" y="30" width="32" height="4" fill="#facc15" stroke="#ca8a04" strokeWidth="0.8" />

        {/* Radiating Light if Open */}
        {isOpen && (
          <g>
            <circle cx="24" cy="18" r="8" fill="#fef08a" opacity="0.6" className="animate-ping" />
            <polygon points="24,8 26,16 34,16 27,21 30,28 24,24 18,28 21,21 14,16 22,16" fill="#facc15" />
          </g>
        )}

        {/* Box Lid & Bow (Lifts up when opened) */}
        <g
          style={{
            transform: isOpen ? 'translateY(-8px) rotate(-6deg)' : 'translateY(0px)',
            transition: 'transform 0.25s cubic-bezier(0.34, 1.56, 0.64, 1)',
            transformOrigin: '8px 16px',
          }}
        >
          <rect x="6" y="14" width="36" height="8" rx="2" fill="#065f46" stroke="#047857" strokeWidth="1.2" />
          <rect x="22" y="14" width="4" height="8" fill="#facc15" stroke="#ca8a04" strokeWidth="0.8" />

          {/* Satin Gold Ribbon Bow Loops */}
          <path d="M24 14 C18 6 12 12 22 14 Z" fill="#facc15" stroke="#ca8a04" strokeWidth="0.8" />
          <path d="M24 14 C30 6 36 12 26 14 Z" fill="#facc15" stroke="#ca8a04" strokeWidth="0.8" />
          <circle cx="24" cy="14" r="2.2" fill="#eab308" />
        </g>
      </svg>

      <div className="flex flex-col">
        <div className="flex items-center gap-1.5">
          <span className={`w-2 h-2 rounded-full ${isOpen ? 'bg-amber-300 scale-125 shadow-[0_0_8px_rgba(253,224,71,1)]' : 'bg-emerald-400'}`} />
          <span className="text-[8.5px] font-mono text-amber-300 font-black tracking-wider">
            HOLIDAY GIFT
          </span>
        </div>
        <div className="text-[7.5px] font-mono text-slate-300 font-bold tracking-tight">
          {isOpen ? 'UNBOXED · GOLDEN STAR' : 'WRAPPED · SHIFT BONUS'}
        </div>
      </div>
    </div>
  );
};

// 4. BOTTOM-RIGHT: Frosty Sentinel Snowman
export const FrostySnowmanProp: React.FC = () => {
  const [isTipping, setIsTipping] = useState<boolean>(false);

  const handleTip = () => {
    setIsTipping(true);
    playHolidaySfx('giggle');
    setTimeout(() => setIsTipping(false), 400);
  };

  return (
    <div
      onClick={handleTip}
      className="diorama-corner-box group relative p-2 flex items-center gap-2 select-none shadow-2xl transition-all duration-300 pointer-events-auto cursor-pointer hover:scale-105 active:scale-95"
      title="FROSTY SENTINEL: Click to make snowman tip its Humber broadcast headset"
    >
      <div className="absolute top-1 right-1 hex-bolt" />
      <div className="absolute bottom-1 left-1 hex-bolt" />

      {/* SVG Snowman with Headset */}
      <svg className="w-10 h-10 sm:w-11 sm:h-11 shrink-0 drop-shadow-[0_4px_8px_rgba(0,0,0,0.8)]" viewBox="0 0 48 48" fill="none">
        {/* Bottom Snowball */}
        <circle cx="24" cy="34" r="11" fill="#f8fafc" stroke="#cbd5e1" strokeWidth="1.2" />
        {/* Middle Snowball */}
        <circle cx="24" cy="22" r="8" fill="#f8fafc" stroke="#cbd5e1" strokeWidth="1.2" />
        {/* Head Snowball */}
        <circle cx="24" cy="12" r="6" fill="#f8fafc" stroke="#cbd5e1" strokeWidth="1.2" />

        {/* Coal Eyes */}
        <circle cx="22" cy="11" r="1" fill="#0f172a" />
        <circle cx="26" cy="11" r="1" fill="#0f172a" />
        {/* Carrot Nose */}
        <polygon points="24,12 24,14 30,13" fill="#ea580c" />
        {/* Cheerful Smile */}
        <path d="M22 15 Q24 17 26 15" stroke="#0f172a" strokeWidth="0.8" fill="none" strokeLinecap="round" />

        {/* Humber Red Knit Scarf */}
        <path d="M17 18 Q24 22 31 18 L32 23 Q24 25 16 23 Z" fill="#ef4444" stroke="#b91c1c" strokeWidth="0.8" />
        <rect x="26" y="20" width="3" height="8" rx="1" fill="#ef4444" />

        {/* Humber Broadcast Headset & Beanie (Tips when clicked) */}
        <g
          style={{
            transform: isTipping ? 'translateY(-4px) rotate(12deg)' : 'translateY(0px)',
            transition: 'transform 0.2s cubic-bezier(0.34, 1.56, 0.64, 1)',
            transformOrigin: '24px 10px',
          }}
        >
          {/* Knit Beanie */}
          <path d="M19 8 C19 4 29 4 29 8 Z" fill="#1e293b" stroke="#0f172a" strokeWidth="0.8" />
          <circle cx="24" cy="4" r="1.5" fill="#facc15" />

          {/* Over-Ear Broadcast Headset Band */}
          <path d="M17 13 C17 6 31 6 31 13" stroke="#334155" strokeWidth="1.5" fill="none" />
          {/* Ear Cups */}
          <rect x="16" y="10" width="2.5" height="5" rx="1" fill="#0284c7" />
          <rect x="29.5" y="10" width="2.5" height="5" rx="1" fill="#0284c7" />
          {/* Boom Mic */}
          <path d="M17 14 L20 17 L23 16" stroke="#64748b" strokeWidth="1" strokeLinecap="round" fill="none" />
          <circle cx="23" cy="16" r="0.8" fill="#1e293b" />
        </g>
      </svg>

      <div className="flex flex-col">
        <div className="flex items-center gap-1.5">
          <span className={`w-2 h-2 rounded-full ${isTipping ? 'bg-amber-300 scale-125' : 'bg-emerald-400'}`} />
          <span className="text-[8.5px] font-mono text-amber-300 font-black tracking-wider">
            FROSTY SENTINEL
          </span>
        </div>
        <div className="text-[7.5px] font-mono text-slate-300 font-bold tracking-tight">
          {isTipping ? 'TIPPING HEADSET · *GIGGLE*' : 'BROADCAST CREW · READY'}
        </div>
      </div>
    </div>
  );
};
