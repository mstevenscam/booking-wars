/**
 * BOOKING WARS — Self-Explanatory Waiting Mini-Game (3×2 Card Pair Flip)
 *
 * Purely local client-side diversion while waiting in the Global Lobby or Quick Match queue.
 * Uses zero Cloudflare Worker requests or server quota.
 */

import React, { useEffect, useRef, useState } from 'react';
import { Check, RefreshCw, Sparkles } from 'lucide-react';
import { OFFICIAL_SET_1_CARDS } from '../../officialSet1';
import { resolveCardArtwork } from '../../archive/cardArtworkRegistry';
import { audioManager } from '../../audio/audioManager';

export interface WaitingFlipTile {
  tileId: string;
  cardId: string;
  name: string;
  imageUrl: string;
  flipped: boolean;
  matched: boolean;
}

interface WaitingCandidateCard {
  cardId: string;
  name: string;
  imageUrl: string;
}

const CANDIDATE_CARDS: WaitingCandidateCard[] = OFFICIAL_SET_1_CARDS.map((card) => ({
  cardId: card.playableCardId,
  name: card.displayName,
  imageUrl: resolveCardArtwork(card.playableCardId) || '',
})).filter((c) => Boolean(c.imageUrl));

function seededNext(state: number): number {
  let x = state >>> 0 || 123456789;
  x ^= x << 13;
  x ^= x >>> 17;
  x ^= x << 5;
  return x >>> 0;
}

export function createWaitingFlipBoard(seed?: number): WaitingFlipTile[] {
  const pool = [...CANDIDATE_CARDS];
  let rng = seed !== undefined ? (seed >>> 0) || 1 : Math.floor(Math.random() * 0xffffffff) || 1;

  for (let i = pool.length - 1; i > 0; i--) {
    rng = seededNext(rng);
    const j = rng % (i + 1);
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }

  const chosen = pool.slice(0, 3);
  const rawTiles: WaitingFlipTile[] = [];
  for (const c of chosen) {
    rawTiles.push(
      {
        tileId: `${c.cardId}-a`,
        cardId: c.cardId,
        name: c.name,
        imageUrl: c.imageUrl,
        flipped: false,
        matched: false,
      },
      {
        tileId: `${c.cardId}-b`,
        cardId: c.cardId,
        name: c.name,
        imageUrl: c.imageUrl,
        flipped: false,
        matched: false,
      }
    );
  }

  for (let i = rawTiles.length - 1; i > 0; i--) {
    rng = seededNext(rng);
    const j = rng % (i + 1);
    [rawTiles[i], rawTiles[j]] = [rawTiles[j], rawTiles[i]];
  }

  return rawTiles;
}

export function evaluateWaitingFlipSelection(
  tiles: readonly WaitingFlipTile[],
  firstTileId: string,
  secondTileId: string
): {
  matched: boolean;
  nextTiles: WaitingFlipTile[];
  allMatched: boolean;
} {
  const first = tiles.find((t) => t.tileId === firstTileId);
  const second = tiles.find((t) => t.tileId === secondTileId);
  const matched = Boolean(
    first && second && first.tileId !== second.tileId && first.cardId === second.cardId
  );

  const nextTiles = tiles.map((tile) => {
    if (tile.tileId !== firstTileId && tile.tileId !== secondTileId) {
      return tile;
    }
    return matched
      ? { ...tile, flipped: true, matched: true }
      : { ...tile, flipped: false };
  });

  const allMatched = nextTiles.length > 0 && nextTiles.every((t) => t.matched);
  return { matched, nextTiles, allMatched };
}

export const WaitingCardFlipGame: React.FC = () => {
  const [tiles, setTiles] = useState<WaitingFlipTile[]>(() => createWaitingFlipBoard());
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [isLocked, setIsLocked] = useState<boolean>(false);
  const [roundsWon, setRoundsWon] = useState<number>(0);
  const [isCelebrating, setIsCelebrating] = useState<boolean>(false);
  const mismatchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const redealTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (mismatchTimerRef.current) clearTimeout(mismatchTimerRef.current);
      if (redealTimerRef.current) clearTimeout(redealTimerRef.current);
    };
  }, []);

  const handleReset = () => {
    if (mismatchTimerRef.current) clearTimeout(mismatchTimerRef.current);
    if (redealTimerRef.current) clearTimeout(redealTimerRef.current);
    setIsLocked(false);
    setIsCelebrating(false);
    setSelectedIds([]);
    setTiles(createWaitingFlipBoard());
  };

  const handleFlip = (tileId: string) => {
    if (isLocked || isCelebrating) return;
    const target = tiles.find((t) => t.tileId === tileId);
    if (!target || target.flipped || target.matched) return;
    if (selectedIds.includes(tileId)) return;

    try {
      audioManager.playCardLanding(1, `waiting-flip-${tileId}`);
    } catch {
      // Ignore in headless/non-audio environments
    }

    const revealed = tiles.map((t) => (t.tileId === tileId ? { ...t, flipped: true } : t));
    setTiles(revealed);

    if (selectedIds.length === 0) {
      setSelectedIds([tileId]);
      return;
    }

    const firstId = selectedIds[0];
    setSelectedIds([firstId, tileId]);
    setIsLocked(true);

    const { matched, nextTiles, allMatched } = evaluateWaitingFlipSelection(
      revealed,
      firstId,
      tileId
    );

    if (matched) {
      try {
        audioManager.playBuff(`waiting-match-${firstId}`);
      } catch {
        // Ignore
      }
      setTiles(nextTiles);
      setSelectedIds([]);
      setIsLocked(false);
      if (allMatched) {
        setRoundsWon((n) => n + 1);
        setIsCelebrating(true);
        redealTimerRef.current = setTimeout(() => {
          setIsCelebrating(false);
          setTiles(createWaitingFlipBoard());
        }, 1250);
      }
      return;
    }

    mismatchTimerRef.current = setTimeout(() => {
      setTiles(nextTiles);
      setSelectedIds([]);
      setIsLocked(false);
    }, 620);
  };

  const matchedPairs = tiles.filter((t) => t.matched).length / 2;

  return (
    <div
      data-testid="mp-waiting-card-game"
      className="rounded-2xl border border-amber-500/35 bg-gradient-to-b from-[#23150c]/85 via-slate-950/80 to-[#110c08]/90 backdrop-blur-md p-3.5 shadow-xl"
    >
      {/* Minimal Visual Header — Self-Explanatory */}
      <div className="flex items-center justify-between gap-2 mb-2.5">
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1" aria-label={`${matchedPairs} of 3 pairs matched`}>
            {[0, 1, 2].map((idx) => (
              <span
                key={idx}
                className={`w-2.5 h-2.5 rounded-full border transition-all duration-300 ${
                  idx < matchedPairs
                    ? 'bg-amber-400 border-amber-200 shadow-[0_0_8px_rgba(251,191,36,0.75)] scale-110'
                    : 'bg-slate-800 border-slate-700'
                }`}
              />
            ))}
          </div>
          <span
            data-testid="mp-waiting-streak"
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-400/40 text-[10px] font-mono font-bold text-amber-200"
          >
            <Sparkles className="w-2.5 h-2.5 text-amber-300" />
            <span>Round {roundsWon + 1}</span>
          </span>
        </div>

        <button
          type="button"
          data-testid="mp-waiting-reshuffle"
          onClick={handleReset}
          aria-label="Deal fresh cards"
          title="Deal fresh cards"
          className="p-1.5 rounded-lg bg-slate-900/90 hover:bg-slate-800 border border-slate-700/80 text-slate-300 hover:text-amber-200 transition-colors cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* 3x2 Tactile Card Pair Grid with 3D Flip Physics */}
      <div className="relative">
        <div className="grid grid-cols-3 gap-2">
          {tiles.map((tile, idx) => {
            const isFaceUp = tile.flipped || tile.matched;
            return (
              <button
                key={tile.tileId}
                type="button"
                data-testid={`mp-waiting-card-${idx}`}
                data-card-id={tile.cardId}
                data-matched={tile.matched ? 'true' : 'false'}
                data-flipped={isFaceUp ? 'true' : 'false'}
                aria-label={isFaceUp ? tile.name : `Hidden card ${idx + 1}`}
                onClick={() => handleFlip(tile.tileId)}
                style={{ perspective: '800px' }}
                className={`group relative aspect-[3/4] rounded-xl cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-400 transition-transform duration-150 motion-reduce:transition-none ${
                  tile.matched
                    ? 'bw-online-card-match-pop'
                    : !isFaceUp
                      ? 'hover:-translate-y-0.5'
                      : ''
                }`}
              >
                <div
                  className="relative w-full h-full rounded-xl transition-transform duration-300 ease-out motion-reduce:transition-none"
                  style={{
                    transformStyle: 'preserve-3d',
                    transform: isFaceUp ? 'rotateY(180deg)' : 'rotateY(0deg)',
                  }}
                >
                  {/* Card Back Face */}
                  <div
                    style={{
                      backfaceVisibility: 'hidden',
                      WebkitBackfaceVisibility: 'hidden',
                    }}
                    className="absolute inset-0 rounded-xl overflow-hidden bg-gradient-to-br from-[#2b1f14] via-[#1b140e] to-[#0f131c] border border-amber-500/40 group-hover:border-amber-400/75 shadow-md flex flex-col items-center justify-center p-1.5"
                  >
                    <div className="w-full h-full rounded-lg border border-amber-400/25 flex items-center justify-center bg-[radial-gradient(circle_at_center,rgba(245,158,11,0.16),transparent_70%)]">
                      <div className="w-7 h-7 rounded-full border border-amber-400/55 bg-amber-500/12 flex items-center justify-center text-amber-300/90 group-hover:scale-110 transition-transform motion-reduce:transition-none">
                        <span className="text-[10px] font-black tracking-tighter">BW</span>
                      </div>
                    </div>
                  </div>

                  {/* Card Front Face */}
                  <div
                    style={{
                      backfaceVisibility: 'hidden',
                      WebkitBackfaceVisibility: 'hidden',
                      transform: 'rotateY(180deg)',
                    }}
                    className={`absolute inset-0 rounded-xl overflow-hidden bg-slate-900 ${
                      tile.matched
                        ? 'ring-2 ring-amber-400/90 shadow-[0_0_16px_rgba(251,191,36,0.4)]'
                        : 'ring-2 ring-amber-200/70 shadow-lg'
                    }`}
                  >
                    <img
                      src={tile.imageUrl}
                      alt={tile.name}
                      draggable={false}
                      className="w-full h-full object-cover"
                    />
                    {tile.matched && (
                      <span className="absolute top-1 right-1 w-4 h-4 rounded-full bg-amber-400 text-slate-950 flex items-center justify-center shadow">
                        <Check className="w-2.5 h-2.5 stroke-[3]" />
                      </span>
                    )}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Crisp Brass Win Stamp Overlay during 1250ms celebration pause */}
        {isCelebrating && (
          <div
            data-testid="mp-waiting-clear-stamp"
            className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center rounded-xl bg-slate-950/50 backdrop-blur-[1px]"
          >
            <div className="-rotate-6 px-4 py-2 rounded-lg border-2 border-amber-300 bg-gradient-to-b from-[#2b1a0c]/95 to-[#170d05]/95 shadow-[0_10px_28px_rgba(0,0,0,0.85)] text-center">
              <div className="text-xs font-black uppercase tracking-[0.16em] text-amber-300 drop-shadow">
                SHIFT CLEARED!
              </div>
              <div className="text-[10px] font-semibold text-amber-100/90 mt-0.5">
                Dealing next...
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
