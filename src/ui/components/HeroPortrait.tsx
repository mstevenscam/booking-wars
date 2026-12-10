/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Hearthstone-Style Hero / Supervisor Portrait Component
 * 
 * Commercial-grade visual depth: Sculpted metallic bezel, department crest,
 * faceted Morale jewel, active shift aura, and touch-friendly target states.
 */

import React from 'react';
import { Heart, UserCheck, Flame, Shield, Swords, Wrench, FileCheck, Award } from 'lucide-react';
import { PlayerStateView } from '../types';
import { getDepartmentColor, getDepartmentDisplayName } from './CardView';

interface HeroPortraitProps {
  player: PlayerStateView;
  isOpponent?: boolean;
  isActiveTurn?: boolean;
  canBeDirectlyAttacked?: boolean;
  moraleReaction?: 'damage' | 'heal' | null;
  onDirectAttack?: () => void;
  damagePopupText?: string | null;
  damagePopups?: { id: string; text: string; kind?: 'hp' | 'buf' | 'morale' }[];
  isMoraleShockwave?: boolean;
  isDemoMatch?: boolean;
}

export const HeroPortrait: React.FC<HeroPortraitProps> = React.memo(({
  player,
  isOpponent = false,
  isActiveTurn = false,
  canBeDirectlyAttacked = false,
  moraleReaction = null,
  onDirectAttack,
  damagePopupText,
  damagePopups,
  isMoraleShockwave = false,
  isDemoMatch = false
}) => {
  const [imgError, setImgError] = React.useState(false);
  React.useEffect(() => {
    setImgError(false);
  }, [player.portraitUrl]);

  const currentHp = player.playerHealth !== undefined ? player.playerHealth : player.morale;
  const maxHp = player.maxPlayerHealth !== undefined ? player.maxPlayerHealth : player.maxMorale;
  const percentage = Math.max(0, Math.min(100, (currentHp / maxHp) * 100));
  const deptBadgeClass = getDepartmentColor(player.department);

  // Character-specific iconic asset
  const HeroIcon = isOpponent ? FileCheck : Wrench;

  // Stage 3F-C Living Hero Presence & Morale Reaction Animations
  const idleClass = isOpponent ? 'anim-hero-idle-maya' : 'anim-hero-idle-dave';
  const reactionClass = moraleReaction === 'damage' ? 'anim-hero-damage' : moraleReaction === 'heal' ? 'anim-hero-heal' : '';

  const activePopups = damagePopups && damagePopups.length > 0 
    ? damagePopups 
    : (damagePopupText ? [{ id: 'legacy', text: damagePopupText, kind: 'morale' as const }] : []);

  const isInteractive = Boolean(canBeDirectlyAttacked && onDirectAttack);
  const ariaActionLabel = canBeDirectlyAttacked
    ? (isOpponent ? `Attack opponent supervisor ${player.name}` : `Select supervisor ${player.name} as target`)
    : `${player.name} (${player.title})`;

  return (
    <div 
      className={`relative flex flex-col items-center select-none group transition-transform ${
        canBeDirectlyAttacked ? 'cursor-pointer hover:scale-105 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 rounded-[2.6rem]' : ''
      }`}
      role={isInteractive ? 'button' : undefined}
      tabIndex={isInteractive ? 0 : undefined}
      aria-label={ariaActionLabel}
      onClick={canBeDirectlyAttacked ? onDirectAttack : undefined}
      onKeyDown={isInteractive ? (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          e.stopPropagation();
          onDirectAttack?.();
        }
      } : undefined}
      title={canBeDirectlyAttacked ? (isOpponent ? 'Tap to declare direct strike on Supervisor!' : 'Tap to select Supervisor target!') : `${player.name} (${player.title})`}
    >
      {/* Floating Damage Popups on Hero */}
      {activePopups.map((popup, idx) => (
        <div 
          key={popup.id}
          style={{ transform: `translate(-50%, calc(-100% - ${idx * 30}px))` }}
          className={`absolute -top-2 left-1/2 z-50 px-3.5 py-1.5 rounded-full font-black text-sm sm:text-base tracking-tight shadow-[0_8px_24px_rgba(0,0,0,0.85)] anim-damage-medallion whitespace-nowrap flex flex-col items-center leading-none ${
            popup.kind === 'buf' 
              ? 'medallion-damage-buf text-cyan-100 border-2 border-cyan-300 bg-cyan-950/95'
              : popup.kind === 'hp'
                ? 'medallion-damage-hp text-white border-2 border-rose-300 bg-rose-700/95'
                : 'medallion-damage-morale bg-red-600 text-white border-2 border-amber-200'
          }`}
        >
          <span>{popup.text}</span>
        </div>
      ))}

      {/* Target Reticle Badge */}
      {canBeDirectlyAttacked && (
        <div className="absolute -top-5 z-40 px-3 py-0.5 rounded-full bg-red-600 text-white text-[9px] sm:text-[10px] font-black tracking-wider uppercase shadow-2xl border-2 border-red-300 animate-bounce flex items-center gap-1">
          <Swords className="w-3 h-3" />
          <span>{isOpponent ? 'DIRECT STRIKE TARGET' : 'SELECT TARGET'}</span>
        </div>
      )}

      {/* Stage 3F-D Morale Shockwave Overlay */}
      {(isMoraleShockwave || moraleReaction === 'damage') && (
        <div className="absolute inset-0 rounded-[2.5rem] anim-morale-shockwave z-50 pointer-events-none" />
      )}

      {/* Outer Sculpted Hero Frame with 3D Depth */}
      <div className={`relative w-14 sm:w-20 lg:w-24 h-18 sm:h-24 lg:h-28 rounded-[1.8rem] sm:rounded-[2.5rem] border-3 sm:border-4 overflow-hidden shadow-2xl flex items-center justify-center transition-all ${idleClass} ${reactionClass} ${
        isOpponent 
          ? 'border-rose-600/90 bg-gradient-to-b from-rose-950 via-slate-900 to-slate-950 shadow-[0_10px_25px_rgba(0,0,0,0.8)]' 
          : 'border-amber-400/90 bg-gradient-to-b from-amber-950 via-slate-900 to-slate-950 shadow-[0_10px_25px_rgba(0,0,0,0.8)]'
      } ${
        isActiveTurn ? 'ring-4 ring-amber-400 shadow-[0_0_35px_rgba(245,158,11,0.8)]' : ''
      } ${
        canBeDirectlyAttacked ? 'ring-4 ring-red-500 shadow-[0_0_35px_rgba(239,68,68,0.9)] anim-target-valid' : ''
      }`}>
        {/* Hero Character Illustrated Portrait or Polished Department Emblem Fallback */}
        {player.portraitUrl && !imgError ? (
          <img 
            src={player.portraitUrl} 
            alt={player.name}
            onError={() => setImgError(true)}
            className="absolute inset-0 w-full h-full object-cover object-top filter contrast-105 select-none pointer-events-none group-hover:scale-105 transition-transform duration-300"
          />
        ) : (
          <div className="relative z-10 flex flex-col items-center justify-center text-center px-1.5 select-none pointer-events-none">
            <div className={`w-10 h-10 sm:w-12 sm:h-12 rounded-2xl flex items-center justify-center border shadow-inner mb-1 ${
              isOpponent
                ? 'bg-rose-900/60 border-rose-400/50 text-rose-200'
                : 'bg-amber-900/60 border-amber-300/50 text-amber-200'
            }`}>
              <HeroIcon className="w-5 h-5 sm:w-6 sm:h-6 drop-shadow" />
            </div>
            <span className={`text-[9px] sm:text-[10px] font-black uppercase tracking-widest ${
              isOpponent ? 'text-rose-200/80' : 'text-amber-200/80'
            }`}>
              {getDepartmentDisplayName(player.department)}
            </span>
          </div>
        )}
        <div className="absolute inset-0 shadow-[inset_0_0_20px_rgba(0,0,0,0.8)] pointer-events-none" />

        {/* Low Morale Warning Flame */}
        {percentage < 30 && (
          <div className="absolute top-1.5 right-2.5 z-20 text-rose-400 animate-bounce">
            <Flame className="w-4 h-4 fill-rose-500 drop-shadow" />
          </div>
        )}

        {/* Turn Active Shimmer Ring */}
        {isActiveTurn && (
          <div className="absolute inset-0 border-2 border-amber-300/80 rounded-[2.6rem] animate-pulse pointer-events-none" />
        )}
      </div>

      {/* Hero Nameplate Ribbon (QA-010: widened & wrapping-safe so longer character names don't truncate) */}
      <div className={`-mt-2.5 sm:-mt-3 relative z-20 px-2.5 sm:px-3.5 py-0.5 rounded-xl shadow-xl text-center max-w-[168px] sm:max-w-[215px] ${
        isOpponent ? 'executive-nameplate' : 'technician-nameplate'
      }`}>
        <div
          className="text-[9.5px] sm:text-[11px] font-black text-slate-100 leading-tight tracking-tight line-clamp-2"
          title={player.name}
        >
          {player.name}
        </div>
        <div
          className={`text-[7.5px] sm:text-[8px] font-bold uppercase tracking-wider leading-tight line-clamp-2 ${
            isOpponent ? 'text-amber-400' : 'text-sky-300'
          }`}
          title={player.title}
        >
          {player.title}
        </div>
      </div>

      {/* Hearthstone-Style Large Morale (Health) Jewel — Mounted on Right Portrait Flank above Nameplate */}
      <div 
        data-testid={isOpponent ? 'opponent-health-jewel' : 'player-health-jewel'}
        data-health-drop={moraleReaction === 'damage' ? 'true' : undefined}
        className={`absolute top-1/2 -translate-y-1/2 -right-3 sm:-right-4 z-30 w-8 sm:w-9 lg:w-10 h-8 sm:h-9 lg:h-10 rounded-full border-2 shadow-2xl flex items-center justify-center text-white font-black text-xs sm:text-sm lg:text-base font-mono drop-shadow-[0_4px_8px_rgba(0,0,0,0.95)] transition-all ${
          moraleReaction === 'damage'
            ? 'bw-health-drop-hit bg-gradient-to-br from-rose-400 via-red-600 to-rose-950 border-rose-200 ring-4 ring-rose-500'
            : moraleReaction === 'heal'
              ? 'ring-4 ring-emerald-400 shadow-[0_0_20px_rgba(52,211,153,0.9)] bg-gradient-to-br from-emerald-400 via-green-600 to-teal-800 border-emerald-200'
              : percentage > 50 
                ? 'bg-gradient-to-br from-emerald-400 via-green-600 to-teal-800 border-emerald-200 shadow-[0_0_12px_rgba(16,185,129,0.5)]' 
                : percentage > 25 
                  ? 'bg-gradient-to-br from-amber-400 via-orange-600 to-amber-800 border-amber-200 shadow-[0_0_12px_rgba(245,158,11,0.5)]' 
                  : 'bg-gradient-to-br from-rose-500 via-red-600 to-rose-900 border-rose-300 animate-pulse shadow-[0_0_16px_rgba(239,68,68,0.8)]'
        }`}
        title={`Player Health: ${currentHp} / ${maxHp}`}
      >
        <span className="leading-none drop-shadow">{currentHp}</span>
      </div>
    </div>
  );
});
