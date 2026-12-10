/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Phase 2 (WS-C1): Dedicated Active Policy Dock
 *
 * Visually separates enacted Active Policies from the central Booking Queue
 * conveyor by anchoring each side's Active Policy Dock near its Hero/Supervisor
 * header. Displays authoritative `activePolicy` state with clear ACTIVE status,
 * side-distinct styling, artwork thumbnail, readable name/effect summary, and
 * restrained enact/repeal animations that respect `prefers-reduced-motion`.
 */

import React, { useState, useEffect } from 'react';
import { FileText, ShieldCheck } from 'lucide-react';
import type { GameViewCard } from '../types';
import { resolveCardArtwork } from '../archive/cardArtworkRegistry';

export type PolicyDockTransition = 'IDLE' | 'ENACTING' | 'REPEALING';

interface ActivePolicyDockProps {
  side: 'PLAYER' | 'OPPONENT';
  policy: GameViewCard | null;
  repealingPolicy?: GameViewCard | null;
  transitionState?: PolicyDockTransition;
  onInspect?: (card: GameViewCard) => void;
  className?: string;
}

export const ActivePolicyDock: React.FC<ActivePolicyDockProps> = React.memo(({
  side,
  policy,
  repealingPolicy = null,
  transitionState = 'IDLE',
  onInspect,
  className = '',
}) => {
  const isOpponent = side === 'OPPONENT';
  const isRepealing = !policy && Boolean(repealingPolicy) && transitionState === 'REPEALING';
  const displayPolicy = policy || (isRepealing ? repealingPolicy : null);

  const [imgError, setImgError] = useState(false);
  const artUrl = displayPolicy
    ? resolveCardArtwork(displayPolicy.templateId || displayPolicy.id, displayPolicy.imageUrl)
    : undefined;

  useEffect(() => {
    setImgError(false);
  }, [artUrl]);

  const dockTestId = isOpponent ? 'active-policy-dock-opponent' : 'active-policy-dock-player';
  const statusTestId = isOpponent ? 'active-policy-status-opponent' : 'active-policy-status-player';

  const animClass = isRepealing
    ? 'anim-policy-repeal pointer-events-none'
    : transitionState === 'ENACTING' && Boolean(policy)
      ? 'anim-policy-enact'
      : '';

  if (!displayPolicy) {
    return (
      <div
        data-testid={dockTestId}
        data-policy-state="inactive"
        className={`hidden md:flex items-center gap-1.5 px-2 py-1 rounded-xl border border-dashed ${
          isOpponent
            ? 'border-rose-900/45 bg-slate-950/45 text-rose-300/50'
            : 'border-amber-800/45 bg-slate-950/45 text-amber-300/50'
        } shrink-0 select-none ${className}`}
        title={isOpponent ? 'No opponent active policy' : 'No active policy'}
      >
        <FileText className="w-3 h-3 shrink-0 opacity-60" />
        <span className="text-[7.5px] font-mono font-bold uppercase tracking-wider whitespace-nowrap">
          {isOpponent ? 'NO OPP POLICY' : 'NO ACTIVE POLICY'}
        </span>
      </div>
    );
  }

  const effectSummary = displayPolicy.abilityName || displayPolicy.abilityDesc || 'Continuous Policy';
  const tooltipText = `${isOpponent ? 'Opponent' : 'Player'} Active Policy: ${displayPolicy.name}${
    displayPolicy.abilityName ? ` — ${displayPolicy.abilityName}` : ''
  }${displayPolicy.abilityDesc ? `: ${displayPolicy.abilityDesc}` : ''}`;

  const isEnacting = transitionState === 'ENACTING' && Boolean(policy) && !isRepealing;
  const calloutTestId = isOpponent ? 'policy-enacted-callout-opponent' : 'policy-enacted-callout-player';

  return (
    <div
      data-testid={dockTestId}
      data-policy-state={isRepealing ? 'repealing' : 'active'}
      data-policy-id={displayPolicy.id}
      className={`relative shrink-0 max-w-[180px] sm:max-w-[235px] min-w-0 ${className}`}
    >
      {isEnacting && (
        <div
          role="status"
          aria-live="polite"
          data-testid={calloutTestId}
          className={`bw-shift-alert-pill absolute bottom-full right-0 mb-2 z-50 pointer-events-none whitespace-nowrap px-2.5 py-1 rounded-lg bg-slate-950/95 border text-[10px] font-bold tracking-wide shadow-[0_6px_18px_rgba(0,0,0,0.65)] flex items-center gap-1.5 ${
            isOpponent
              ? 'border-rose-400/80 text-rose-200'
              : 'border-amber-300/85 text-amber-200'
          }`}
        >
          <ShieldCheck
            className={`w-3 h-3 shrink-0 ${isOpponent ? 'text-rose-400' : 'text-emerald-400'}`}
          />
          <span>
            {isOpponent ? 'Opp Policy Active:' : 'Policy Active:'}{' '}
            <strong className="text-white">{displayPolicy.name}</strong>
          </span>
          <span
            aria-hidden="true"
            className={`absolute -bottom-1 right-5 w-2 h-2 rotate-45 bg-slate-950 border-r border-b ${
              isOpponent ? 'border-rose-400/80' : 'border-amber-300/85'
            }`}
          />
        </div>
      )}
      <div
        key={displayPolicy.id}
        role={isRepealing ? undefined : 'button'}
        tabIndex={isRepealing ? -1 : 0}
        aria-label={
          isRepealing
            ? `${isOpponent ? 'Opponent' : 'Player'} policy repealed: ${displayPolicy.name}`
            : `Inspect ${isOpponent ? 'opponent ' : ''}active policy ${displayPolicy.name}`
        }
        onClick={isRepealing ? undefined : () => onInspect?.(displayPolicy)}
        onKeyDown={
          isRepealing
            ? undefined
            : (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  e.stopPropagation();
                  onInspect?.(displayPolicy);
                }
              }
        }
        title={tooltipText}
        className={`relative flex items-center gap-2 px-2 py-1 rounded-xl border-2 shadow-lg transition-transform duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 ${
          isRepealing ? '' : 'cursor-pointer hover:scale-[1.03]'
        } ${
          isOpponent
            ? 'bg-gradient-to-r from-rose-950/95 via-red-950/95 to-slate-950/95 border-rose-500/90 shadow-[0_4px_16px_rgba(244,63,94,0.35)]'
            : 'bg-gradient-to-r from-amber-950/95 via-stone-900/95 to-slate-950/95 border-amber-400/90 shadow-[0_4px_16px_rgba(245,158,11,0.35)]'
        } ${
          isEnacting
            ? isOpponent
              ? 'ring-2 ring-rose-300/90 shadow-[0_0_22px_rgba(244,63,94,0.55)]'
              : 'ring-2 ring-amber-300/90 shadow-[0_0_22px_rgba(245,158,11,0.55)]'
            : ''
        } ${animClass}`}
      >
        {/* Artwork Thumbnail or Policy Seal Icon */}
        <div
          className={`w-7 h-7 sm:w-8 sm:h-8 rounded-lg overflow-hidden border shrink-0 flex items-center justify-center ${
            isOpponent
              ? 'border-rose-400/70 bg-rose-950/80 text-rose-300'
              : 'border-amber-300/70 bg-amber-950/80 text-amber-300'
          }`}
        >
          {artUrl && !imgError ? (
            <img
              src={artUrl}
              alt={displayPolicy.name}
              onError={() => setImgError(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <FileText className="w-4 h-4" />
          )}
        </div>

        {/* Policy Status, Name & Effect Summary */}
        <div className="min-w-0 flex-1 text-left">
          <div className="flex items-center gap-1 leading-none mb-0.5">
            <span
              data-testid={statusTestId}
              className={`inline-flex items-center gap-1 px-1 py-0.5 rounded text-[6.5px] font-mono font-black uppercase tracking-wider ${
                isRepealing
                  ? 'bg-slate-700/80 text-slate-300 border border-slate-500/60'
                  : isOpponent
                    ? 'bg-rose-500/25 text-rose-200 border border-rose-400/60'
                    : 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/60'
              }`}
            >
              {!isRepealing && (
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    isOpponent ? 'bg-rose-400' : 'bg-emerald-400'
                  }`}
                />
              )}
              {isRepealing ? 'REPEALED' : isOpponent ? 'OPP ACTIVE' : 'ACTIVE'}
            </span>
            {!isRepealing && (
              <ShieldCheck
                className={`w-2.5 h-2.5 shrink-0 ${
                  isOpponent ? 'text-rose-400' : 'text-amber-300'
                }`}
              />
            )}
          </div>
          <div className="text-[9.5px] sm:text-[10.5px] font-black text-white truncate leading-tight">
            {displayPolicy.name}
          </div>
          <div
            className={`text-[7.5px] sm:text-[8px] font-mono truncate leading-tight ${
              isOpponent ? 'text-rose-200/80' : 'text-amber-200/80'
            }`}
          >
            {effectSummary}
          </div>
        </div>
      </div>
    </div>
  );
});
