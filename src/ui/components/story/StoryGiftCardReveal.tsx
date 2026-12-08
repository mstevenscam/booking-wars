/**
 * BOOKING WARS — Story Mode Gift Card Reveal Presentation
 *
 * Presents each newly unlocked reward card as a sealed antique-brass gift card.
 * Clicking/activating a concealed card unwraps only that card to reveal its
 * actual CardView artwork and stats, without ever gating card unlock ownership.
 */

import React, { useEffect, useRef, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { GameViewCard } from '../../types';
import { CardView } from '../CardView';
import { BUILT_IN_CARD_IDS } from '../../archive/cardCompatibilityValidator';

export interface StoryGiftCardRevealProps {
  cards: readonly GameViewCard[];
  onInspectCard: (card: GameViewCard) => void;
  onCardRevealed?: (cardId: string) => void;
  initialRevealedIds?: readonly string[];
  reducedMotionOverride?: boolean;
}

function detectReducedMotion(override?: boolean): boolean {
  if (typeof override === 'boolean') return override;
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

export const StoryGiftCardReveal: React.FC<StoryGiftCardRevealProps> = ({
  cards,
  onInspectCard,
  onCardRevealed,
  initialRevealedIds = [],
  reducedMotionOverride,
}) => {
  const [isReducedMotion] = useState<boolean>(() => detectReducedMotion(reducedMotionOverride));
  const [revealedIds, setRevealedIds] = useState<Set<string>>(() => new Set(initialRevealedIds));
  const [animatingIds, setAnimatingIds] = useState<Set<string>>(() => new Set());
  const timersRef = useRef<Array<ReturnType<typeof setTimeout>>>([]);

  useEffect(() => {
    return () => {
      for (const timer of timersRef.current) {
        clearTimeout(timer);
      }
      timersRef.current = [];
    };
  }, []);

  if (cards.length === 0) return null;

  const remainingCount = cards.reduce((sum, c) => {
    const id = c.templateId || c.id;
    return sum + (revealedIds.has(id) ? 0 : 1);
  }, 0);

  const handleRevealCard = (cardId: string) => {
    if (revealedIds.has(cardId)) return;

    setRevealedIds((prev) => {
      const next = new Set(prev);
      next.add(cardId);
      return next;
    });

    if (!isReducedMotion) {
      setAnimatingIds((prev) => {
        const next = new Set(prev);
        next.add(cardId);
        return next;
      });
      const timer = setTimeout(() => {
        setAnimatingIds((prev) => {
          const next = new Set(prev);
          next.delete(cardId);
          return next;
        });
      }, 680);
      timersRef.current.push(timer);
    }

    onCardRevealed?.(cardId);
  };

  return (
    <div
      data-testid="story-victory-card-unlocks"
      data-reduced-motion={isReducedMotion ? 'true' : 'false'}
      className={`w-full rounded-xl border border-amber-500/45 bg-amber-950/25 p-3.5 text-left space-y-3 ${
        isReducedMotion ? 'bw-gift-reduced' : ''
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-[10px] font-black uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
          <span>
            Newly Unlocked Card{cards.length > 1 ? 's' : ''} ({cards.length})
          </span>
        </div>
        <span
          data-testid="story-gift-remaining-count"
          className="text-[10px] font-medium text-amber-200/90"
        >
          {remainingCount > 0
            ? `Added to collection · ${remainingCount} remaining to reveal`
            : 'All unlocked rewards revealed · Click card to inspect'}
        </span>
      </div>

      <div className="flex flex-wrap justify-center gap-3.5">
        {cards.map((unlockedCard, idx) => {
          const cardId = unlockedCard.templateId || unlockedCard.id;
          const isImportedCard =
            !BUILT_IN_CARD_IDS.has(unlockedCard.templateId) &&
            !BUILT_IN_CARD_IDS.has(unlockedCard.id);
          const isRevealed = revealedIds.has(cardId);
          const isAnimating = animatingIds.has(cardId);

          return (
            <div
              key={cardId}
              data-testid={`story-unlocked-card-${cardId}`}
              data-revealed={isRevealed ? 'true' : 'false'}
              data-card-source={isImportedCard ? 'IMPORTED' : 'OFFICIAL'}
              className="flex flex-col items-center gap-1.5"
            >
              {!isRevealed ? (
                <>
                  <button
                    type="button"
                    data-testid={`story-gift-reveal-btn-${cardId}`}
                    aria-label={`Reveal newly unlocked card reward ${idx + 1}`}
                    onClick={() => handleRevealCard(cardId)}
                    className="bw-gift-wrap relative w-[132px] h-[184px] rounded-xl overflow-hidden flex flex-col items-center justify-between p-2.5 text-center cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400"
                  >
                    {/* Restrained diagonal metallic sheen */}
                    <div
                      aria-hidden="true"
                      className="bw-gift-shimmer-band pointer-events-none absolute inset-y-0 left-0 w-[42%]"
                    />

                    {/* Subtle mitered brass corners */}
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 132 184"
                      className="pointer-events-none absolute inset-0 w-full h-full"
                    >
                      <rect
                        x="6"
                        y="6"
                        width="120"
                        height="172"
                        rx="8"
                        fill="none"
                        stroke="rgba(212, 175, 55, 0.32)"
                        strokeWidth="1"
                      />
                      <polygon
                        points="66,42 96,92 66,142 36,92"
                        fill="rgba(212, 175, 55, 0.05)"
                        stroke="rgba(212, 175, 55, 0.38)"
                        strokeWidth="1"
                      />
                    </svg>

                    <span className="relative z-10 px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/50 text-[9px] font-black uppercase tracking-widest text-amber-200">
                      New Unlock
                    </span>

                    <div className="relative z-10 flex flex-col items-center justify-center gap-1.5">
                      <div className="w-11 h-11 rounded-full border border-[#e7c86e]/70 bg-[#1a140d]/95 shadow-[0_0_16px_rgba(212,175,55,0.28)] flex items-center justify-center">
                        <Sparkles className="w-5 h-5 text-[#f3d678]" aria-hidden="true" />
                      </div>
                      <span className="bw-font-display text-[10px] font-bold uppercase tracking-[0.16em] text-[#e7c86e]">
                        Archive Seal
                      </span>
                    </div>

                    <span className="relative z-10 text-[9.5px] font-semibold uppercase tracking-wider text-amber-100/90">
                      Click to Reveal
                    </span>
                  </button>

                  <span className="px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-500/40 text-amber-200 text-[9px] font-black uppercase">
                    NEW UNLOCK
                  </span>
                </>
              ) : (
                <>
                  <div className={`relative ${isAnimating ? 'bw-gift-card-emerge' : ''}`}>
                    <CardView
                      card={unlockedCard}
                      size="compact"
                      onClick={() => onInspectCard(unlockedCard)}
                      onInspect={() => onInspectCard(unlockedCard)}
                    />
                    {isAnimating && (
                      <div
                        aria-hidden="true"
                        className="bw-gift-unwrap-cover pointer-events-none absolute inset-0 rounded-xl border border-[#f3d678]/85 bg-gradient-to-br from-[#2a1f12]/90 via-[#15100b]/85 to-[#0b0908]/90 flex items-center justify-center shadow-[0_0_24px_rgba(243,214,120,0.5)]"
                      >
                        <Sparkles className="w-7 h-7 text-[#fef08a]" />
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-1">
                    <span className="px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-500/40 text-amber-200 text-[9px] font-black uppercase">
                      NEW UNLOCK
                    </span>
                    <span
                      className={`px-1.5 py-0.5 rounded border text-[9px] font-black uppercase ${
                        isImportedCard
                          ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-200'
                          : 'bg-sky-500/20 border-sky-500/40 text-sky-200'
                      }`}
                    >
                      {isImportedCard ? 'IMPORTED' : 'OFFICIAL'}
                    </span>
                  </div>
                </>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
