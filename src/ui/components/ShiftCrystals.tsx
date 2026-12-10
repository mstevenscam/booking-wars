/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Hearthstone-Style Shift Mana Crystals Tray Component
 */

import React from 'react';
import { Zap } from 'lucide-react';

interface ShiftCrystalsProps {
  available: number;
  capacity: number;
  isPlayer?: boolean;
  isGlowing?: boolean;
  insufficientShiftMessage?: string | null;
  insufficientShiftSeq?: number;
}

export const ShiftCrystals: React.FC<ShiftCrystalsProps> = ({
  available,
  capacity,
  isPlayer = true,
  isGlowing = false,
  insufficientShiftMessage = null,
  insufficientShiftSeq = 0,
}) => {
  const crystalSockets = Array.from({ length: 10 }, (_, i) => i);
  const isShaking = Boolean(insufficientShiftMessage);

  return (
    <div className="relative inline-flex items-center">
      {insufficientShiftMessage && (
        <div
          key={`shift-msg-${insufficientShiftSeq}`}
          role="status"
          aria-live="polite"
          data-testid="shift-insufficient-notice"
          className="bw-shift-alert-pill absolute bottom-full right-0 mb-2 z-50 pointer-events-none whitespace-nowrap px-2.5 py-1 rounded-lg bg-slate-950/95 border border-red-400/80 text-red-200 text-[11px] font-bold tracking-wide shadow-[0_6px_18px_rgba(0,0,0,0.65)] flex items-center gap-1.5"
        >
          <Zap className="w-3 h-3 text-red-400 fill-red-400/30 shrink-0" />
          <span>{insufficientShiftMessage}</span>
          <span
            aria-hidden="true"
            className="absolute -bottom-1 right-5 w-2 h-2 rotate-45 bg-slate-950 border-r border-b border-red-400/80"
          />
        </div>
      )}

      <div
        key={`shift-tray-${insufficientShiftSeq}`}
        data-phase-glow={isGlowing ? 'true' : undefined}
        data-shift-shake={isShaking ? 'true' : undefined}
        className={`flex items-center gap-2 px-3 py-1.5 rounded-2xl bg-slate-950/95 border-2 border-slate-800 shadow-xl card-tactile-depth select-none ${
          isShaking ? 'bw-shift-insufficient-shake' : isGlowing ? 'bw-phase-shift-points-glow' : ''
        }`}
      >
      {/* Numerical Counter */}
      <div className="flex items-center gap-1 pr-1 border-r border-slate-800">
        <Zap className="w-4 h-4 fill-amber-400 text-amber-400" />
        <div className="flex items-baseline font-mono font-black">
          <span className="text-sm sm:text-base text-amber-400">{available}</span>
          <span className="text-[10px] text-slate-500">/{capacity}</span>
        </div>
      </div>

      {/* 10 Faceted Crystals Tray */}
      <div className="flex items-center gap-1">
        {crystalSockets.map((index) => {
          const isUnlocked = index < capacity;
          const isCharged = index < available;

          if (!isUnlocked) {
            return (
              <div
                key={index}
                className="w-2 sm:w-2.5 h-4 sm:h-5 rounded-xs bg-slate-900 border border-slate-800/80 opacity-20"
                title={`Locked capacity (${index + 1})`}
              />
            );
          }

          return (
            <div
              key={index}
              className={`w-2.5 sm:w-3 h-4 sm:h-5 rounded-xs transition-all duration-300 border ${
                isCharged
                  ? 'bg-gradient-to-t from-amber-600 via-amber-400 to-amber-200 border-amber-200 shadow-[0_0_10px_rgba(245,158,11,0.8)]'
                  : 'bg-slate-900/90 border-slate-700/60 opacity-40 shadow-inner'
              }`}
              title={isCharged ? `Charged Shift point` : `Spent Shift point`}
            />
          );
        })}
      </div>

      <span className="text-[9px] font-black text-amber-400/90 tracking-widest uppercase hidden lg:inline">
        SHIFT
      </span>
      </div>
    </div>
  );
};
