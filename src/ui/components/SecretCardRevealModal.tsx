/**
 * BOOKING WARS — Special Icy-Chrome Lil Blizz Secret Card Reveal Modal
 *
 * Features:
 * - Darkened frost backdrop + icy blue, silver & chrome metallic accents
 * - Initial concealed face-down state followed by dramatic shimmer reveal
 * - Displays full supplied uncropped card-front image, card name, stats & ability
 * - Plays the card's individual ~5s clip once cleanly without overlap or replay on rerender
 * - Respects prefers-reduced-motion and muted/audio settings
 */

import React, { useEffect, useRef, useState } from 'react';
import { Snowflake, Sparkles, X } from 'lucide-react';
import { GameViewCard } from '../types';
import { SECRET_CARD_ID, SecretCardId, isSecretCardId } from '../secretCards';
import { resolveCardArtwork } from '../archive/cardArtworkRegistry';
import {
  SecretRevealAudioController,
  secretRevealAudioController,
} from '../audio/secretRevealAudio';

export interface SecretCardRevealModalProps {
  card: GameViewCard | null;
  onClose: () => void;
  reducedMotionOverride?: boolean;
  audioController?: Pick<SecretRevealAudioController, 'playRevealClip' | 'stop'>;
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

export const SecretCardRevealModal: React.FC<SecretCardRevealModalProps> = ({
  card,
  onClose,
  reducedMotionOverride,
  audioController = secretRevealAudioController,
}) => {
  const [isReducedMotion] = useState<boolean>(() => detectReducedMotion(reducedMotionOverride));
  const [isRevealed, setIsRevealed] = useState<boolean>(false);
  const playedCardIdRef = useRef<string | null>(null);

  const cardId = card ? (card.templateId || card.id) : null;

  useEffect(() => {
    if (!cardId) {
      playedCardIdRef.current = null;
      audioController.stop();
      setIsRevealed(false);
      return;
    }

    setIsRevealed(false);

    if (playedCardIdRef.current !== cardId && isSecretCardId(cardId)) {
      playedCardIdRef.current = cardId;
      audioController.playRevealClip(cardId as SecretCardId);
    }

    const revealDelayMs = isReducedMotion ? 40 : 360;
    const timer = setTimeout(() => {
      setIsRevealed(true);
    }, revealDelayMs);

    return () => {
      clearTimeout(timer);
      audioController.stop();
      playedCardIdRef.current = null;
    };
  }, [cardId, isReducedMotion, audioController]);

  useEffect(() => {
    if (!card) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        audioController.stop();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [card, onClose, audioController]);

  if (!card) return null;

  const resolvedFrontArt =
    resolveCardArtwork(card.templateId || card.id, card.imageUrl) ?? card.imageUrl;

  const handleClose = () => {
    audioController.stop();
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isRevealed ? `Card unlocked: ${card.name}` : 'Mystery card discovery'}
      data-testid="secret-card-reveal-modal"
      data-reduced-motion={isReducedMotion ? 'true' : 'false'}
      data-revealed={isRevealed ? 'true' : 'false'}
      className={`fixed inset-0 z-[70] flex items-center justify-center p-3 sm:p-6 bg-slate-950/90 backdrop-blur-md ${
        isReducedMotion ? 'bw-ice-reduced' : ''
      }`}
    >
      <div className="bw-ice-reveal-panel relative w-full max-w-xl rounded-3xl overflow-hidden p-5 sm:p-7 flex flex-col items-center text-center gap-5 shadow-[0_0_70px_rgba(125,211,252,0.28)]">
        {/* Top metallic sweep highlight */}
        <div
          aria-hidden="true"
          className="bw-ice-light-sweep pointer-events-none absolute inset-0"
        />

        <button
          type="button"
          onClick={handleClose}
          aria-label="Close reveal popup"
          className="absolute top-3.5 right-3.5 z-20 w-8 h-8 rounded-full border border-sky-200/30 bg-slate-950/75 text-sky-100 hover:bg-sky-300/20 flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>

        {/* Subtle icy chrome badge */}
        <div className="relative z-10 inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-sky-200/45 bg-sky-950/60 text-sky-100 text-[10px] font-black uppercase tracking-[0.2em]">
          <Snowflake className="w-3.5 h-3.5 text-sky-300" aria-hidden="true" />
          <span>
            {isRevealed
              ? cardId === SECRET_CARD_ID.JEFF_WINCH
                ? 'Story Campaign Reward'
                : 'Card Discovered'
              : 'Archive Resonance'}
          </span>
        </div>

        {/* Centerpiece: Concealed Face-Down -> Revealed Card Front */}
        <div className="relative z-10 w-full flex flex-col items-center gap-4">
          {!isRevealed ? (
            <button
              type="button"
              data-testid="secret-reveal-face-down"
              onClick={() => setIsRevealed(true)}
              aria-label="Reveal discovered card"
              className="bw-ice-facedown relative w-[210px] sm:w-[240px] aspect-[5/7] rounded-2xl border-2 border-sky-200/60 flex flex-col items-center justify-center gap-3 p-4 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300"
            >
              <div className="w-16 h-16 rounded-full border-2 border-sky-200/75 bg-slate-900/90 flex items-center justify-center shadow-[0_0_28px_rgba(186,230,253,0.45)]">
                <Sparkles className="w-8 h-8 text-sky-200" aria-hidden="true" />
              </div>
              <span className="bw-font-display text-xs font-bold uppercase tracking-[0.22em] text-sky-100">
                ?
              </span>
            </button>
          ) : (
            <div
              data-testid="secret-reveal-card-front"
              className="bw-ice-card-emerge flex flex-col items-center gap-4 w-full"
            >
              <div className="relative w-[210px] sm:w-[244px] aspect-[5/7] rounded-2xl overflow-hidden border-2 border-sky-100/80 bg-slate-950 shadow-[0_0_40px_rgba(125,211,252,0.38)] p-1">
                {resolvedFrontArt && (
                  <img
                    src={resolvedFrontArt}
                    alt={card.name}
                    className="w-full h-full object-contain rounded-xl"
                  />
                )}
                <div
                  aria-hidden="true"
                  className="bw-ice-front-glint pointer-events-none absolute inset-0"
                />
              </div>

              <div className="w-full max-w-md space-y-2.5">
                <h2
                  data-testid="secret-reveal-card-name"
                  className="bw-font-display text-2xl sm:text-3xl font-black tracking-tight text-white drop-shadow-[0_2px_10px_rgba(125,211,252,0.45)]"
                >
                  {card.name}
                </h2>

                {card.cardType === 'CHARACTER' ? (
                  <div
                    data-testid="secret-reveal-stats"
                    className="grid grid-cols-3 gap-2 rounded-xl border border-sky-200/30 bg-slate-950/75 px-3 py-2 text-xs font-mono"
                  >
                    <div>
                      <span className="block text-[10px] uppercase tracking-wider text-sky-200/75">
                        Shift Length
                      </span>
                      <span className="text-base font-black text-sky-100">{card.shiftCost}</span>
                    </div>
                    <div className="border-x border-sky-200/20">
                      <span className="block text-[10px] uppercase tracking-wider text-sky-200/75">
                        Attack
                      </span>
                      <span className="text-base font-black text-amber-200">{card.attack}</span>
                    </div>
                    <div>
                      <span className="block text-[10px] uppercase tracking-wider text-sky-200/75">
                        Health
                      </span>
                      <span className="text-base font-black text-emerald-200">{card.health}</span>
                    </div>
                  </div>
                ) : (
                  <div
                    data-testid="secret-reveal-stats"
                    className="grid grid-cols-2 gap-2 rounded-xl border border-sky-200/30 bg-slate-950/75 px-3 py-2 text-xs font-mono"
                  >
                    <div className="border-r border-sky-200/20">
                      <span className="block text-[10px] uppercase tracking-wider text-sky-200/75">
                        Card Type
                      </span>
                      <span className="text-base font-black text-amber-200 capitalize">
                        {card.cardType === 'INCIDENT' ? 'Spell' : card.cardType.toLowerCase()}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[10px] uppercase tracking-wider text-sky-200/75">
                        Shift Cost
                      </span>
                      <span className="text-base font-black text-sky-100">{card.shiftCost}</span>
                    </div>
                  </div>
                )}

                {card.abilityName && (
                  <div
                    data-testid="secret-reveal-ability"
                    className="rounded-xl border border-sky-200/25 bg-slate-950/70 px-3.5 py-2.5 text-left"
                  >
                    <div className="text-xs font-black uppercase tracking-wider text-sky-200">
                      {card.abilityName}
                    </div>
                    {card.abilityDesc && (
                      <p className="text-xs text-slate-200 mt-0.5 leading-relaxed">
                        {card.abilityDesc}
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        <button
          type="button"
          data-testid="secret-reveal-close-btn"
          onClick={handleClose}
          className="relative z-10 w-full max-w-xs py-2.5 px-5 rounded-xl border border-sky-100/70 bg-gradient-to-r from-sky-200 via-white to-sky-200 hover:brightness-105 text-slate-950 text-xs font-black uppercase tracking-wider shadow-[0_0_24px_rgba(186,230,253,0.45)] transition-all cursor-pointer active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300"
        >
          {isRevealed ? 'Add to Collection' : 'Continue'}
        </button>
      </div>
    </div>
  );
};
