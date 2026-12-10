/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Hearthstone-Style 3D Tactile End Turn Button Component
 */

import React from 'react';
import { TurnPhase } from '../types';

interface EndTurnButtonProps {
  isPlayerTurn: boolean;
  activePhase: TurnPhase;
  onAdvancePhase: () => void;
  disabled?: boolean;
  disabledReason?: string;
  isGlowing?: boolean;
}

export const EndTurnButton: React.FC<EndTurnButtonProps> = ({
  isPlayerTurn,
  activePhase,
  onAdvancePhase,
  disabled = false,
  disabledReason,
  isGlowing = false,
}) => {
  const isActionPhase = activePhase === 'OPERATIONAL_ACTION';
  const isInteractive = isPlayerTurn && !disabled;

  return (
    <div
      data-phase-glow={isGlowing ? 'true' : undefined}
      className={`relative flex flex-col items-center select-none p-1 sm:p-1.5 rounded-2xl bg-gradient-to-b from-stone-900 via-amber-950/90 to-stone-950 border-2 border-amber-500/80 shadow-[0_12px_28px_rgba(0,0,0,0.95)] ${
        isGlowing ? 'bw-phase-start-shift-glow' : ''
      }`}
    >
      {/* Corner Hex Rivets */}
      <div className="absolute top-1 left-1 hex-bolt" />
      <div className="absolute top-1 right-1 hex-bolt" />
      <div className="absolute bottom-1 left-1 hex-bolt" />
      <div className="absolute bottom-1 right-1 hex-bolt" />

      {/* Industrial Punch Clock Housing */}
      <div className="flex items-center gap-1.5 px-2.5 py-0.5 text-[8px] font-mono font-black tracking-widest uppercase text-amber-300">
        <span className={`w-2 h-2 rounded-full shadow-md ${
          isInteractive ? 'bg-emerald-400 shadow-[0_0_10px_rgba(52,211,153,0.9)] animate-ping pointer-events-none' : 'bg-rose-500 shadow-[0_0_10px_rgba(244,63,94,0.7)]'
        }`} />
        <span>TIME CLOCK</span>
      </div>

      <button
        type="button"
        disabled={!isInteractive}
        onClick={isInteractive ? (e) => { e.stopPropagation(); onAdvancePhase(); } : undefined}
        title={!isPlayerTurn ? "Waiting for opponent's shift to conclude" : disabled ? (disabledReason || 'Resolve target selection before advancing') : 'Advance to next phase or end your turn'}
        className={`relative w-28 sm:w-34 md:w-36 h-11 sm:h-13 md:h-14 rounded-xl font-black text-xs sm:text-sm tracking-wider uppercase flex flex-col items-center justify-center transition-all ${
          isInteractive 
            ? 'shift-stamper-btn text-amber-950 cursor-pointer active:scale-95' 
            : 'bg-stone-900/90 border-2 border-stone-800 text-stone-500 opacity-60 cursor-not-allowed shadow-none'
        }`}
      >
        <span className="leading-none drop-shadow-sm font-black font-sans">
          {isPlayerTurn 
            ? (disabled ? 'TARGET REQUIRED' : (isActionPhase ? 'END TURN' : (activePhase === 'SHIFT_START' ? 'START SHIFT' : 'NEXT PHASE')))
            : "ENEMY SHIFT"
          }
        </span>
        <span className="text-[7.5px] sm:text-[8.5px] font-bold opacity-85 mt-0.5 tracking-tight font-mono">
          {isPlayerTurn ? (disabled ? 'RESOLVE DECISION' : activePhase.replace('_', ' ')) : 'WAITING...'}
        </span>
      </button>
    </div>
  );
};
