/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Work Package C: Reusable "Fantasy meets Humber" Layered Card Frame Hardware
 *
 * Implements Concept B — Industrial Fantasy ("The Mythic Soundstage & Gear Cage Foundry"):
 * - Cast-metal corner bolsters & hexagonal rivets tailored by CardType
 * - Supervisor winged 24k crown crest (classification, distinct from rarity)
 * - Compact etched UNIQUE designation seal (distinct from rarity gem)
 * - Recessed optical-bezel viewfinder ticks around the preserved artwork aperture
 */

import React from 'react';
import { Crown, Sparkles } from 'lucide-react';
import { CardType } from '../types';

export interface CardFrameHardwareProps {
  cardType: CardType;
  isSupervisor: boolean;
  isUnique: boolean;
  size: 'compact' | 'standard' | 'large' | 'board';
}

export const CardFrameHardware: React.FC<CardFrameHardwareProps> = React.memo(({
  cardType,
  isSupervisor,
  isUnique,
  size,
}) => {
  const isCompact = size === 'compact' || size === 'board';
  const cornerSize = isCompact ? 12 : size === 'large' ? 20 : 15;

  const bolsterColor = isSupervisor
    ? '#fbbf24'
    : cardType === 'EQUIPMENT'
      ? '#94a3b8'
      : cardType === 'INCIDENT'
        ? '#fb7185'
        : cardType === 'POLICY'
          ? '#eab308'
          : '#d4af37';

  const rivetColor = isSupervisor ? '#fef08a' : cardType === 'EQUIPMENT' ? '#38bdf8' : '#fde68a';

  return (
    <>
      {/* Layer 1: Inner Recessed Metallic Rarity Trim Channel */}
      <div
        className="bw-inner-trim-channel pointer-events-none"
        aria-hidden="true"
      />

      {/* Layer 2: Cast-Metal Flight-Case Corner Bolsters & Machined Rivets */}
      <svg
        width={cornerSize}
        height={cornerSize}
        viewBox="0 0 20 20"
        className="bw-corner-bolster bw-corner-tl pointer-events-none"
        aria-hidden="true"
      >
        <path d="M1 19 L1 5 Q1 1 5 1 L19 1 L15 5 L6 5 Q5 5 5 6 L5 15 Z" fill={bolsterColor} fillOpacity="0.88" />
        <circle cx="4.5" cy="4.5" r="1.4" fill={rivetColor} />
      </svg>
      <svg
        width={cornerSize}
        height={cornerSize}
        viewBox="0 0 20 20"
        className="bw-corner-bolster bw-corner-tr pointer-events-none"
        aria-hidden="true"
      >
        <path d="M1 1 L15 1 Q19 1 19 5 L19 19 L15 15 L15 6 Q15 5 14 5 L5 5 Z" fill={bolsterColor} fillOpacity="0.88" />
        <circle cx="15.5" cy="4.5" r="1.4" fill={rivetColor} />
      </svg>
      <svg
        width={cornerSize}
        height={cornerSize}
        viewBox="0 0 20 20"
        className="bw-corner-bolster bw-corner-bl pointer-events-none"
        aria-hidden="true"
      >
        <path d="M1 1 L5 5 L5 14 Q5 15 6 15 L15 15 L19 19 L5 19 Q1 19 1 15 Z" fill={bolsterColor} fillOpacity="0.88" />
        <circle cx="4.5" cy="15.5" r="1.4" fill={rivetColor} />
      </svg>
      <svg
        width={cornerSize}
        height={cornerSize}
        viewBox="0 0 20 20"
        className="bw-corner-bolster bw-corner-br pointer-events-none"
        aria-hidden="true"
      >
        <path d="M19 1 L19 15 Q19 19 15 19 L1 19 L5 15 L14 15 Q15 15 15 14 L15 5 Z" fill={bolsterColor} fillOpacity="0.88" />
        <circle cx="15.5" cy="15.5" r="1.4" fill={rivetColor} />
      </svg>

      {/* Layer 3: Supervisor Winged 24k Crown Crest (Classification, not Rarity) */}
      {isSupervisor && (
        <div
          className="bw-supervisor-crown pointer-events-none"
          title="Classification: Shift Supervisor (Max 1 per deck)"
        >
          <Crown className={`${isCompact ? 'w-2.5 h-2.5' : 'w-3 h-3'} text-amber-950 fill-amber-950`} />
        </div>
      )}

      {/* Layer 4: Compact Etched UNIQUE Designation Seal (Independent from Rarity Gem) */}
      {isUnique && (
        <div
          className={`bw-unique-seal pointer-events-none ${isCompact ? 'bw-unique-seal-compact' : ''}`}
          title="Special Designation: UNIQUE"
        >
          <Sparkles className="w-2 h-2 text-cyan-200 shrink-0" />
          <span>UNIQUE</span>
        </div>
      )}
    </>
  );
});
