import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, Coins, Sparkles, X } from 'lucide-react';
import { OFFICIAL_SET_1_CARDS } from '../../officialSet1';
import { resolveCardArtwork } from '../../archive/cardArtworkRegistry';
import { cardBridge } from '../../archive/cardBridge';
import { settingsService } from '../../settingsService';
import type {
  LiveCardRecord,
  SlotPrizePoolCard,
  SlotPrizeSpinResult,
} from '../../../../worker/src/protocol';

export interface SlotReelCard {
  cardId: string;
  name: string;
  imageUrl: string;
  isSupervisor: boolean;
  isNewPrize?: boolean;
}

export interface SlotDeckCardInput {
  cardId: string;
  quantity: number;
}

export type SlotMatchType = 'JACKPOT_3' | 'PAIR_2' | 'NONE';

export interface SlotSpinOutcome {
  reels: [SlotReelCard, SlotReelCard, SlotReelCard];
  matchType: SlotMatchType;
  pointsAwarded: number;
  matchedCardId?: string;
}

const SLOT_CANDIDATE_POOL: SlotReelCard[] = OFFICIAL_SET_1_CARDS.slice(0, 7)
  .map((c) => ({
    cardId: c.playableCardId,
    name: c.displayName,
    imageUrl: resolveCardArtwork(c.playableCardId) || '',
    isSupervisor: Boolean((c as { isSupervisor?: boolean; subtype?: string }).isSupervisor || (c as { subtype?: string }).subtype === 'SUPERVISOR'),
  }))
  .filter((c) => Boolean(c.imageUrl));

export function getSlotSpinPool(): SlotReelCard[] {
  return SLOT_CANDIDATE_POOL;
}

/**
 * Resolves up to 8 unique cards with valid artwork from the player's currently
 * selected deck so the slot reels spin their own deck's cards.
 * Falls back to the default Set 1 pool if fewer than 3 cards resolve.
 */
export function buildSlotSpinPoolFromDeck(
  deckCards?: ReadonlyArray<SlotDeckCardInput>
): SlotReelCard[] {
  if (!deckCards || deckCards.length === 0) {
    return SLOT_CANDIDATE_POOL;
  }

  let catalogById = new Map<string, { name: string; imageUrl: string; isSupervisor: boolean }>();
  try {
    const staticCatalog = cardBridge.getStaticPlayableCatalogSync();
    catalogById = new Map(
      staticCatalog.map((card) => [
        card.templateId || card.id,
        {
          name: card.name,
          imageUrl: card.imageUrl || '',
          isSupervisor: Boolean(card.isSupervisor),
        },
      ])
    );
  } catch {
    catalogById = new Map();
  }

  const seen = new Set<string>();
  const resolved: SlotReelCard[] = [];

  for (const entry of deckCards) {
    if (!entry || entry.quantity <= 0 || seen.has(entry.cardId)) continue;
    seen.add(entry.cardId);

    const meta = catalogById.get(entry.cardId);
    const imageUrl = resolveCardArtwork(entry.cardId) || meta?.imageUrl || '';
    if (!imageUrl) continue;

    resolved.push({
      cardId: entry.cardId,
      name: meta?.name || entry.cardId,
      imageUrl,
      isSupervisor: Boolean(meta?.isSupervisor),
    });

    if (resolved.length >= 8) {
      break;
    }
  }

  return resolved.length >= 3 ? resolved : SLOT_CANDIDATE_POOL;
}

/**
 * Combines the player's active deck spin pool with unowned live prize-pool cards
 * for Prize Mode preview reels only. Free Play must never invoke this helper.
 */
export function buildPrizePreviewPool(
  deckPool: ReadonlyArray<SlotReelCard>,
  prizePoolCards: ReadonlyArray<SlotPrizePoolCard>
): SlotReelCard[] {
  const combined: SlotReelCard[] = [];
  const seen = new Set<string>();

  for (const prize of prizePoolCards) {
    if (!prize || !prize.playableCardId || seen.has(prize.playableCardId)) continue;
    seen.add(prize.playableCardId);
    combined.push({
      cardId: prize.playableCardId,
      name: prize.name || prize.playableCardId,
      imageUrl: prize.frontArtUrl || resolveCardArtwork(prize.playableCardId) || '',
      isSupervisor: Boolean(prize.isSupervisor),
      isNewPrize: true,
    });
  }

  for (const card of deckPool) {
    if (!card || !card.cardId || seen.has(card.cardId)) continue;
    seen.add(card.cardId);
    combined.push({
      ...card,
      isNewPrize: false,
    });
  }

  return combined;
}

export function evaluateSlotReels(
  reels: [SlotReelCard, SlotReelCard, SlotReelCard]
): SlotSpinOutcome {
  const [a, b, c] = reels;
  if (a.cardId === b.cardId && b.cardId === c.cardId) {
    return {
      reels,
      matchType: 'JACKPOT_3',
      pointsAwarded: 10,
      matchedCardId: a.cardId,
    };
  }
  if (a.cardId === b.cardId || a.cardId === c.cardId) {
    return {
      reels,
      matchType: 'PAIR_2',
      pointsAwarded: 2,
      matchedCardId: a.cardId,
    };
  }
  if (b.cardId === c.cardId) {
    return {
      reels,
      matchType: 'PAIR_2',
      pointsAwarded: 2,
      matchedCardId: b.cardId,
    };
  }
  return {
    reels,
    matchType: 'NONE',
    pointsAwarded: 0,
  };
}

function nextRandomIndex(length: number, rng: () => number): number {
  return Math.floor(rng() * length) % length;
}

export function rollSlotSpin(
  seed?: number,
  poolOverride?: readonly SlotReelCard[]
): SlotSpinOutcome {
  const pool =
    poolOverride && poolOverride.length >= 3 ? poolOverride : SLOT_CANDIDATE_POOL;
  let state = seed ?? Math.floor(Math.random() * 1_000_000_000);
  const rng = () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0x100000000;
  };
  const r0 = pool[nextRandomIndex(pool.length, rng)];
  const r1 = pool[nextRandomIndex(pool.length, rng)];
  const r2 = pool[nextRandomIndex(pool.length, rng)];
  return evaluateSlotReels([r0, r1, r2]);
}

// ---------------------------------------------------------------------------
// Vintage Mechanical Slot Sound Synthesizer (Web Audio API, respects settings)
// ---------------------------------------------------------------------------

let sharedSlotAudioCtx: AudioContext | null = null;

function getSlotAudioConfig(): { ctx: AudioContext; gain: number } | null {
  try {
    if (typeof window === 'undefined') return null;
    const settings = settingsService.getSettings();
    if (settings.masterMuted || !settings.sfxEnabled) return null;

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    if (!sharedSlotAudioCtx) {
      sharedSlotAudioCtx = new AudioCtx();
    }
    if (sharedSlotAudioCtx.state === 'suspended') {
      void sharedSlotAudioCtx.resume().catch(() => {});
    }
    const vol = Math.max(0.05, Math.min(1, settings.sfxVolume ?? 0.7));
    return { ctx: sharedSlotAudioCtx, gain: vol };
  } catch {
    return null;
  }
}

function playSlotLeverSound(): void {
  const cfg = getSlotAudioConfig();
  if (!cfg) return;
  try {
    const { ctx, gain } = cfg;
    const now = ctx.currentTime;

    // Mechanical spring clunk
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(155, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.11);
    amp.gain.setValueAtTime(0.24 * gain, now);
    amp.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(amp);
    amp.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.13);

    // Latch click
    const click = ctx.createOscillator();
    const clickAmp = ctx.createGain();
    click.type = 'square';
    click.frequency.setValueAtTime(680, now + 0.04);
    click.frequency.exponentialRampToValueAtTime(240, now + 0.075);
    clickAmp.gain.setValueAtTime(0.09 * gain, now + 0.04);
    clickAmp.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    click.connect(clickAmp);
    clickAmp.connect(ctx.destination);
    click.start(now + 0.04);
    click.stop(now + 0.085);
  } catch {
    // Ignore audio errors
  }
}

function playSlotTickSound(step: number): void {
  const cfg = getSlotAudioConfig();
  if (!cfg) return;
  try {
    const { ctx, gain } = cfg;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = 'triangle';
    const baseFreq = 820 + (step % 4) * 90;
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(320, now + 0.028);
    amp.gain.setValueAtTime(0.055 * gain, now);
    amp.gain.exponentialRampToValueAtTime(0.001, now + 0.03);
    osc.connect(amp);
    amp.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.032);
  } catch {
    // Ignore audio errors
  }
}

function playSlotReelLockSound(reelIndex: number): void {
  const cfg = getSlotAudioConfig();
  if (!cfg) return;
  try {
    const { ctx, gain } = cfg;
    const now = ctx.currentTime;

    // Heavy mechanical drum stop
    const thud = ctx.createOscillator();
    const thudAmp = ctx.createGain();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(165 + reelIndex * 18, now);
    thud.frequency.exponentialRampToValueAtTime(64, now + 0.09);
    thudAmp.gain.setValueAtTime(0.22 * gain, now);
    thudAmp.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    thud.connect(thudAmp);
    thudAmp.connect(ctx.destination);
    thud.start(now);
    thud.stop(now + 0.11);

    // Brass detent ping
    const ping = ctx.createOscillator();
    const pingAmp = ctx.createGain();
    ping.type = 'triangle';
    ping.frequency.setValueAtTime(520 + reelIndex * 85, now);
    pingAmp.gain.setValueAtTime(0.08 * gain, now);
    pingAmp.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    ping.connect(pingAmp);
    pingAmp.connect(ctx.destination);
    ping.start(now);
    ping.stop(now + 0.075);
  } catch {
    // Ignore audio errors
  }
}

function playSlotPairBellSound(): void {
  const cfg = getSlotAudioConfig();
  if (!cfg) return;
  try {
    const { ctx, gain } = cfg;
    const now = ctx.currentTime;
    const notes = [1046.5, 1318.5];
    notes.forEach((freq, idx) => {
      const t = now + idx * 0.11;
      const osc = ctx.createOscillator();
      const amp = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      amp.gain.setValueAtTime(0.16 * gain, t);
      amp.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
      osc.connect(amp);
      amp.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.25);
    });
  } catch {
    // Ignore audio errors
  }
}

function playSlotJackpotFanfare(): void {
  const cfg = getSlotAudioConfig();
  if (!cfg) return;
  try {
    const { ctx, gain } = cfg;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((freq, idx) => {
      const t = now + idx * 0.085;
      const osc = ctx.createOscillator();
      const amp = ctx.createGain();
      osc.type = idx === notes.length - 1 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, t);
      amp.gain.setValueAtTime(0.18 * gain, t);
      amp.gain.exponentialRampToValueAtTime(0.001, t + (idx === notes.length - 1 ? 0.45 : 0.22));
      osc.connect(amp);
      amp.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.46);
    });
  } catch {
    // Ignore audio errors
  }
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export interface WaitingSlotSpinGameProps {
  deckCards?: ReadonlyArray<SlotDeckCardInput>;
  onNewHighScore?: (score: number, jackpots: number) => void;
  shiftTokens?: number;
  isSignedIn?: boolean;
  prizePoolCards?: ReadonlyArray<SlotPrizePoolCard>;
  onPrizeSpin?: (
    deckCardIds: string[]
  ) => Promise<
    { ok: true; result: SlotPrizeSpinResult } | { ok: false; code?: string; error: string }
  >;
  onCardUnlocked?: (card: LiveCardRecord, remainingTokens: number) => void;
  onTokensUpdated?: (remainingTokens: number) => void;
}

const MARQUEE_BULB_COUNT = 9;

export const WaitingSlotSpinGame: React.FC<WaitingSlotSpinGameProps> = ({
  deckCards,
  onNewHighScore,
  shiftTokens = 0,
  isSignedIn = false,
  prizePoolCards = [],
  onPrizeSpin,
  onCardUnlocked,
  onTokensUpdated,
}) => {
  const deckPool = useMemo(() => buildSlotSpinPoolFromDeck(deckCards), [deckCards]);
  const prizePreviewPool = useMemo(
    () => buildPrizePreviewPool(deckPool, prizePoolCards),
    [deckPool, prizePoolCards]
  );

  const hasTokens = Boolean(isSignedIn && shiftTokens >= 1);
  const hasPrizes = prizePoolCards.length > 0;
  const canUsePrizeMode = Boolean(hasTokens && hasPrizes && onPrizeSpin);

  const [userSelectedMode, setUserSelectedMode] = useState<'PRIZE' | 'FREE'>(() =>
    canUsePrizeMode ? 'PRIZE' : 'FREE'
  );
  const prevCanUsePrizeRef = useRef<boolean>(canUsePrizeMode);

  const isPrizeMode = canUsePrizeMode && userSelectedMode === 'PRIZE';
  const activePool = isPrizeMode ? prizePreviewPool : deckPool;

  const deckPoolSignature = useMemo(
    () => deckPool.map((c) => c.cardId).join('|'),
    [deckPool]
  );

  const [reels, setReels] = useState<[SlotReelCard, SlotReelCard, SlotReelCard]>(() => {
    const initialPool = isPrizeMode ? prizePreviewPool : deckPool;
    return [
      initialPool[0],
      initialPool[1 % initialPool.length],
      initialPool[2 % initialPool.length],
    ];
  });
  const [reelSpinning, setReelSpinning] = useState<[boolean, boolean, boolean]>([
    false,
    false,
    false,
  ]);
  const [leverPulled, setLeverPulled] = useState(false);
  const [lastOutcome, setLastOutcome] = useState<SlotSpinOutcome | null>(null);
  const [prizeSpinStatus, setPrizeSpinStatus] = useState<string | null>(null);
  const [prizeSpinError, setPrizeSpinError] = useState<string | null>(null);
  const [unlockedModalCard, setUnlockedModalCard] = useState<LiveCardRecord | null>(null);
  const [score, setScore] = useState(0);
  const [jackpots, setJackpots] = useState(0);

  const isMountedRef = useRef<boolean>(true);
  const spinSessionRef = useRef<number>(0);
  const timersRef = useRef<number[]>([]);
  const intervalRef = useRef<number | null>(null);
  const scoreRef = useRef<number>(0);
  const jackpotsRef = useRef<number>(0);
  const bestScoreRef = useRef<number>(0);
  const onNewHighScoreRef = useRef(onNewHighScore);
  onNewHighScoreRef.current = onNewHighScore;
  const onPrizeSpinRef = useRef(onPrizeSpin);
  onPrizeSpinRef.current = onPrizeSpin;
  const onCardUnlockedRef = useRef(onCardUnlocked);
  onCardUnlockedRef.current = onCardUnlocked;
  const onTokensUpdatedRef = useRef(onTokensUpdated);
  onTokensUpdatedRef.current = onTokensUpdated;

  const reelSpinningSnapshotRef = useRef<[boolean, boolean, boolean]>([
    false,
    false,
    false,
  ]);
  const isSpinning = reelSpinning[0] || reelSpinning[1] || reelSpinning[2];

  const clearSpinTimers = useCallback(() => {
    if (intervalRef.current !== null) {
      window.clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
    setLeverPulled(false);
  }, []);

  // Automatically switch mode when token/prize availability changes
  useEffect(() => {
    const prev = prevCanUsePrizeRef.current;
    prevCanUsePrizeRef.current = canUsePrizeMode;
    if (!canUsePrizeMode) {
      setUserSelectedMode('FREE');
    } else if (!prev && canUsePrizeMode) {
      setUserSelectedMode('PRIZE');
      if (!isSpinning && !unlockedModalCard) {
        setReels([
          prizePreviewPool[0],
          prizePreviewPool[1 % prizePreviewPool.length],
          prizePreviewPool[2 % prizePreviewPool.length],
        ]);
      }
    }
  }, [canUsePrizeMode, isSpinning, prizePreviewPool, unlockedModalCard]);

  // Re-seed idle reels whenever the player switches decks
  useEffect(() => {
    if (isSpinning) return;
    setReels([
      activePool[0],
      activePool[1 % activePool.length],
      activePool[2 % activePool.length],
    ]);
    setLastOutcome(null);
    setPrizeSpinStatus(null);
    setPrizeSpinError(null);
  }, [deckPoolSignature]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      spinSessionRef.current += 1;
      clearSpinTimers();
    };
  }, [clearSpinTimers]);

  useEffect(() => {
    if (!unlockedModalCard || typeof window === 'undefined') return;
    const handleKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        setUnlockedModalCard(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [unlockedModalCard]);

  const handleSelectFreeMode = useCallback(() => {
    if (isSpinning) return;
    setUserSelectedMode('FREE');
    setLastOutcome(null);
    setPrizeSpinStatus(null);
    setPrizeSpinError(null);
    setReels([
      deckPool[0],
      deckPool[1 % deckPool.length],
      deckPool[2 % deckPool.length],
    ]);
  }, [deckPool, isSpinning]);

  const handleSelectPrizeMode = useCallback(() => {
    if (isSpinning || !canUsePrizeMode) return;
    setUserSelectedMode('PRIZE');
    setLastOutcome(null);
    setPrizeSpinStatus(null);
    setPrizeSpinError(null);
    setReels([
      prizePreviewPool[0],
      prizePreviewPool[1 % prizePreviewPool.length],
      prizePreviewPool[2 % prizePreviewPool.length],
    ]);
  }, [canUsePrizeMode, isSpinning, prizePreviewPool]);

  const handleSpin = useCallback(() => {
    if (isSpinning || activePool.length < 3) return;
    clearSpinTimers();
    const spinSessionId = ++spinSessionRef.current;

    setLeverPulled(true);
    setReelSpinning([true, true, true]);
    reelSpinningSnapshotRef.current = [true, true, true];
    setLastOutcome(null);
    setPrizeSpinStatus(null);
    setPrizeSpinError(null);
    playSlotLeverSound();

    const leverReleaseTimer = window.setTimeout(() => {
      if (isMountedRef.current) {
        setLeverPulled(false);
      }
    }, 340);
    timersRef.current.push(leverReleaseTimer);

    const spinPool = isPrizeMode ? prizePreviewPool : deckPool;
    let tick = 0;

    intervalRef.current = window.setInterval(() => {
      tick += 1;
      playSlotTickSound(tick);
      setReels((prev) => [
        reelSpinningSnapshotRef.current[0]
          ? spinPool[(tick + 0) % spinPool.length]
          : prev[0],
        reelSpinningSnapshotRef.current[1]
          ? spinPool[(tick + 2) % spinPool.length]
          : prev[1],
        reelSpinningSnapshotRef.current[2]
          ? spinPool[(tick + 4) % spinPool.length]
          : prev[2],
      ]);
    }, 85);

    if (isPrizeMode && onPrizeSpinRef.current) {
      const spinStartedAt = Date.now();
      const deckCardIds = deckPool.map((c) => c.cardId);

      void onPrizeSpinRef.current(deckCardIds).then(
        (response) => {
          if (!isMountedRef.current || spinSessionRef.current !== spinSessionId) {
            return;
          }
          if (!response.ok) {
            clearSpinTimers();
            reelSpinningSnapshotRef.current = [false, false, false];
            setReelSpinning([false, false, false]);
            setPrizeSpinError(response.error || 'Prize spin failed — no token spent.');
            return;
          }

          const { result } = response;
          const serverReels = result.reelCards.map((item) => ({
            cardId: item.cardId,
            name: item.name,
            imageUrl: item.imageUrl || resolveCardArtwork(item.cardId) || '',
            isSupervisor: Boolean(item.isSupervisor),
            isNewPrize: Boolean(item.isNewPrize),
          })) as [SlotReelCard, SlotReelCard, SlotReelCard];

          const lockPrizeReel = (index: 0 | 1 | 2, delayMs: number) => {
            const id = window.setTimeout(() => {
              if (!isMountedRef.current || spinSessionRef.current !== spinSessionId) {
                return;
              }
              reelSpinningSnapshotRef.current[index] = false;
              setReelSpinning((prev) => {
                const next: [boolean, boolean, boolean] = [...prev] as [
                  boolean,
                  boolean,
                  boolean,
                ];
                next[index] = false;
                return next;
              });
              setReels((prev) => {
                const next: [SlotReelCard, SlotReelCard, SlotReelCard] = [...prev] as [
                  SlotReelCard,
                  SlotReelCard,
                  SlotReelCard,
                ];
                next[index] = serverReels[index];
                return next;
              });
              playSlotReelLockSound(index);

              if (index === 2) {
                if (intervalRef.current !== null) {
                  window.clearInterval(intervalRef.current);
                  intervalRef.current = null;
                }
                onTokensUpdatedRef.current?.(result.remainingTokens);

                if (result.won && result.unlockedCard) {
                  playSlotJackpotFanfare();
                  setPrizeSpinStatus(
                    `UNLOCKED! ${result.unlockedCard.definition.displayName}`
                  );
                  setUnlockedModalCard(result.unlockedCard);
                  onCardUnlockedRef.current?.(result.unlockedCard, result.remainingTokens);
                } else {
                  setPrizeSpinStatus('No prize unlock this pull — try again!');
                }
              }
            }, delayMs);
            timersRef.current.push(id);
          };

          const elapsed = Date.now() - spinStartedAt;
          lockPrizeReel(0, Math.max(80, 560 - elapsed));
          lockPrizeReel(1, Math.max(220, 900 - elapsed));
          lockPrizeReel(2, Math.max(380, 1240 - elapsed));
        },
        () => {
          if (!isMountedRef.current || spinSessionRef.current !== spinSessionId) {
            return;
          }
          clearSpinTimers();
          reelSpinningSnapshotRef.current = [false, false, false];
          setReelSpinning([false, false, false]);
          setPrizeSpinError('Unable to reach Arena prize spin service.');
        }
      );
      return;
    }

    // Free Play local spin strictly using deckPool
    const finalOutcome = rollSlotSpin(undefined, deckPool);

    const lockFreeReel = (index: 0 | 1 | 2, delayMs: number) => {
      const id = window.setTimeout(() => {
        if (!isMountedRef.current || spinSessionRef.current !== spinSessionId) {
          return;
        }
        reelSpinningSnapshotRef.current[index] = false;
        setReelSpinning((prev) => {
          const next: [boolean, boolean, boolean] = [...prev] as [boolean, boolean, boolean];
          next[index] = false;
          return next;
        });
        setReels((prev) => {
          const next: [SlotReelCard, SlotReelCard, SlotReelCard] = [...prev] as [
            SlotReelCard,
            SlotReelCard,
            SlotReelCard,
          ];
          next[index] = finalOutcome.reels[index];
          return next;
        });
        playSlotReelLockSound(index);

        if (index === 2) {
          if (intervalRef.current !== null) {
            window.clearInterval(intervalRef.current);
            intervalRef.current = null;
          }
          setLastOutcome(finalOutcome);
          const nextScore = scoreRef.current + finalOutcome.pointsAwarded;
          const nextJackpots =
            jackpotsRef.current + (finalOutcome.matchType === 'JACKPOT_3' ? 1 : 0);
          scoreRef.current = nextScore;
          jackpotsRef.current = nextJackpots;

          if (finalOutcome.pointsAwarded > 0) {
            setScore(nextScore);
          }
          if (finalOutcome.matchType === 'JACKPOT_3') {
            setJackpots(nextJackpots);
            playSlotJackpotFanfare();
          } else if (finalOutcome.matchType === 'PAIR_2') {
            playSlotPairBellSound();
          }
          if (nextScore > bestScoreRef.current) {
            bestScoreRef.current = nextScore;
            onNewHighScoreRef.current?.(nextScore, nextJackpots);
          }
        }
      }, delayMs);
      timersRef.current.push(id);
    };

    lockFreeReel(0, 560);
    lockFreeReel(1, 900);
    lockFreeReel(2, 1240);
  }, [activePool.length, clearSpinTimers, deckPool, isPrizeMode, isSpinning, prizePreviewPool]);

  const statusText = useMemo(() => {
    if (isSpinning) {
      return isPrizeMode ? 'Spinning for prize...' : 'Reels spinning...';
    }
    if (prizeSpinError) {
      return prizeSpinError;
    }
    if (prizeSpinStatus) {
      return prizeSpinStatus;
    }
    if (!lastOutcome) {
      return isPrizeMode
        ? 'Win an unowned live card!'
        : 'Spin to test your luck!';
    }
    if (lastOutcome.matchType === 'JACKPOT_3') {
      return `JACKPOT! 3x ${lastOutcome.reels[0].name} (+10)`;
    }
    if (lastOutcome.matchType === 'PAIR_2') {
      const matched =
        deckPool.find((c) => c.cardId === lastOutcome.matchedCardId)?.name || 'Pair';
      return `PAIR! 2x ${matched} (+2)`;
    }
    return 'No match — spin again!';
  }, [deckPool, isPrizeMode, isSpinning, lastOutcome, prizeSpinError, prizeSpinStatus]);

  const unlockModalArtUrl = unlockedModalCard
    ? unlockedModalCard.frontArtUrl || resolveCardArtwork(unlockedModalCard.playableCardId) || ''
    : '';

  const hasWinningReels =
    !isSpinning &&
    ((lastOutcome && lastOutcome.matchType !== 'NONE') || Boolean(unlockedModalCard));

  return (
    <div
      data-testid="mp-waiting-slot-game"
      className="relative w-full max-w-full min-w-0 pr-5 select-none"
    >
      {/* Tactile Side Pull-Lever (One-Armed Bandit Arm) */}
      <div className="absolute right-0 top-14 bottom-12 w-5 flex flex-col items-center justify-center z-20">
        {/* Brass Cabinet Mount */}
        <div className="w-2.5 h-9 rounded-r-md bg-gradient-to-b from-amber-300 via-amber-600 to-amber-900 border border-amber-200/40 shadow-md -ml-2" />
        {/* Interactive Pull Lever */}
        <button
          type="button"
          data-testid="mp-slot-lever"
          onClick={handleSpin}
          disabled={isSpinning}
          title={
            isSpinning
              ? 'Spinning...'
              : isPrizeMode
                ? 'Pull slot lever (1 Token)'
                : 'Pull slot lever (Free)'
          }
          aria-label="Pull slot machine lever"
          className={`group relative -mt-8 flex flex-col items-center cursor-pointer disabled:cursor-not-allowed focus:outline-none transition-transform duration-300 origin-bottom ${
            leverPulled ? 'bw-slot-lever-pulled' : 'hover:-translate-y-0.5'
          }`}
        >
          {/* Cherry-Red Knob */}
          <span className="w-4 h-4 rounded-full bg-gradient-to-br from-rose-300 via-red-600 to-red-950 border border-rose-200/60 shadow-[0_2px_8px_rgba(225,29,72,0.55)] group-hover:brightness-110 transition-all" />
          {/* Chrome/Brass Shaft */}
          <span className="w-1.5 h-16 rounded-b-full bg-gradient-to-r from-slate-300 via-amber-100 to-slate-500 border-x border-slate-700/60 shadow" />
        </button>
      </div>

      {/* Vintage Mahogany & Brass Slot Cabinet */}
      <div className="relative rounded-2xl border-2 border-amber-500/70 bg-gradient-to-b from-[#3d2112] via-[#26130a] to-[#170b06] p-3 shadow-[0_14px_34px_rgba(0,0,0,0.72),inset_0_1px_0_rgba(251,191,36,0.35)]">
        {/* Corner Brass Rivets */}
        <span className="absolute top-2 left-2 w-2 h-2 rounded-full bg-gradient-to-br from-amber-200 to-amber-700 border border-amber-950/80" />
        <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-gradient-to-br from-amber-200 to-amber-700 border border-amber-950/80" />
        <span className="absolute bottom-2 left-2 w-2 h-2 rounded-full bg-gradient-to-br from-amber-200 to-amber-700 border border-amber-950/80" />
        <span className="absolute bottom-2 right-2 w-2 h-2 rounded-full bg-gradient-to-br from-amber-200 to-amber-700 border border-amber-950/80" />

        {/* Illuminated Marquee Header */}
        <div className="rounded-xl border border-amber-400/50 bg-gradient-to-b from-[#2b1407] to-[#180a03] px-3 py-2 mb-2.5 shadow-inner">
          <div className="flex flex-wrap items-center justify-between gap-1.5 mb-1.5">
            <span className="text-[11px] font-black uppercase tracking-[0.18em] text-amber-200 drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
              Booking Centre Slots
            </span>
            <div className="flex items-center gap-1.5">
              {isSignedIn && (
                <span
                  data-testid="mp-slot-token-balance"
                  className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 border border-amber-400/50 px-2 py-0.5 text-[10px] font-black text-amber-200 tabular-nums"
                >
                  <Coins className="w-3 h-3 text-amber-300" />
                  <span>
                    {shiftTokens} {shiftTokens === 1 ? 'Token' : 'Tokens'}
                  </span>
                </span>
              )}
            </div>
          </div>

          {/* Chasing Marquee Bulbs — Dark/off when no prize cards exist; illuminated & flashing when prize cards are available */}
          <div
            data-testid="mp-slot-marquee-bulbs"
            data-bulbs-active={hasPrizes ? 'true' : 'false'}
            className="flex items-center justify-between px-2"
          >
            {Array.from({ length: MARQUEE_BULB_COUNT }).map((_, idx) => {
              const isWin =
                !isSpinning &&
                ((lastOutcome && lastOutcome.matchType !== 'NONE') ||
                  Boolean(unlockedModalCard));
              const bulbClass = !hasPrizes
                ? 'bg-[#1a1008] border-amber-950/75 opacity-55 shadow-none'
                : isWin
                  ? 'bg-emerald-300 border-emerald-200/80 shadow-[0_0_8px_rgba(110,231,183,0.95)] bw-slot-bulb-chase'
                  : 'bg-amber-300 border-amber-200/80 shadow-[0_0_8px_rgba(252,211,77,0.95)] bw-slot-bulb-chase';
              return (
                <span
                  key={idx}
                  style={hasPrizes ? { animationDelay: `${idx * 90}ms` } : undefined}
                  className={`w-2 h-2 rounded-full border transition-all ${bulbClass}`}
                />
              );
            })}
          </div>
        </div>

        {/* Mode Strip right under bulbs */}
        <div
          data-testid="mp-slot-mode-banner"
          className={`mb-2.5 rounded-lg border px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[10px] ${
            isPrizeMode
              ? 'border-amber-400/70 bg-gradient-to-r from-amber-500/20 via-amber-400/15 to-amber-500/20 text-amber-200'
              : 'border-slate-700/70 bg-slate-950/75 text-slate-300'
          }`}
        >
          <span className="font-black uppercase tracking-wider">
            {isPrizeMode ? 'PRIZE MODE · WIN NEW CARDS' : 'FREE PLAY · JUST FOR FUN'}
          </span>

          {isPrizeMode ? (
            <button
              type="button"
              data-testid="mp-slot-mode-free"
              disabled={isSpinning}
              onClick={handleSelectFreeMode}
              className="px-2 py-0.5 rounded border border-amber-300/45 bg-slate-950/70 hover:bg-slate-900 text-amber-100 font-bold transition-colors disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
            >
              Switch to Free Play
            </button>
          ) : canUsePrizeMode ? (
            <button
              type="button"
              data-testid="mp-slot-mode-prize"
              disabled={isSpinning}
              onClick={handleSelectPrizeMode}
              className="px-2 py-0.5 rounded border border-amber-400/60 bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 font-bold transition-colors disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
            >
              Use Token (Prize Spin)
            </button>
          ) : isSignedIn && hasPrizes && !hasTokens ? (
            <span className="text-[10px] text-slate-400 font-medium">
              Play matches for Shift Tokens
            </span>
          ) : isSignedIn && !hasPrizes ? (
            <span className="text-[10px] text-emerald-300/85 font-medium">
              All live prize cards collected
            </span>
          ) : null}
        </div>

        {/* Recessed Glass Reel Window */}
        <div className="relative rounded-xl border-2 border-amber-600/60 bg-[#0b0603] p-2 shadow-[inset_0_6px_16px_rgba(0,0,0,0.9)]">
          {/* Center Payline Wire */}
          <div
            className={`pointer-events-none absolute inset-x-1 top-1/2 -translate-y-1/2 h-[2px] z-10 transition-all duration-300 ${
              hasWinningReels
                ? 'opacity-95 bg-gradient-to-r from-amber-400 via-yellow-200 to-amber-400 shadow-[0_0_10px_rgba(251,191,36,0.9)]'
                : 'opacity-30 bg-gradient-to-r from-amber-500/45 via-amber-200/55 to-amber-500/45'
            }`}
          />

          <div className="grid grid-cols-3 gap-2">
            {reels.map((card, idx) => {
              const spinningThisReel = reelSpinning[idx];
              const isMatched =
                !isSpinning &&
                lastOutcome &&
                lastOutcome.matchType !== 'NONE' &&
                lastOutcome.matchedCardId === card.cardId;

              return (
                <div
                  key={idx}
                  data-testid={`mp-slot-reel-${idx}`}
                  className={`relative aspect-[3/4] rounded-lg overflow-hidden border-2 transition-all duration-200 bg-gradient-to-b from-[#1e120a] to-[#0f0804] ${
                    isMatched
                      ? 'border-amber-300 ring-1 ring-amber-300/75 shadow-[0_0_18px_rgba(251,191,36,0.5)] bw-online-card-match'
                      : card.isNewPrize && isPrizeMode
                        ? 'border-amber-400/85'
                        : !spinningThisReel && (lastOutcome || prizeSpinStatus)
                          ? 'border-amber-500/65 shadow-[inset_0_0_8px_rgba(245,158,11,0.2)]'
                          : 'border-amber-700/50'
                  }`}
                >
                  {card.imageUrl ? (
                    <img
                      src={card.imageUrl}
                      alt={card.name}
                      className={`w-full h-full object-cover transition-transform duration-150 ${
                        spinningThisReel
                          ? 'bw-slot-reel-spin opacity-85'
                          : 'scale-100'
                      }`}
                      draggable={false}
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center p-2 text-center bg-gradient-to-b from-amber-950/70 to-slate-950 text-[10px] font-bold text-amber-200">
                      {card.name}
                    </div>
                  )}

                  {/* Cylindrical Drum Top/Bottom Shading */}
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/75 via-transparent to-black/80" />

                  {/* NEW Corner Badge for Prize Pool Cards */}
                  {card.isNewPrize && !spinningThisReel && (
                    <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-gradient-to-b from-amber-300 to-amber-500 text-[8px] font-black uppercase tracking-wider text-slate-950 border border-amber-100/70 shadow">
                      NEW
                    </span>
                  )}

                  {/* Supervisor Corner Star */}
                  {card.isSupervisor && !spinningThisReel && (
                    <span className="absolute top-1 right-1 px-1 py-0.5 rounded bg-amber-500/90 text-[8px] font-black uppercase text-slate-950 shadow">
                      SUP
                    </span>
                  )}

                  {/* Card Name Plaque */}
                  <div className="absolute inset-x-0 bottom-0 px-1.5 py-1 bg-gradient-to-t from-black/95 via-black/75 to-transparent">
                    <p className="text-[10px] font-bold text-amber-100 truncate text-center leading-tight">
                      {card.name}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Brass Payout & Control Tray */}
        <div className="mt-2.5 rounded-xl border border-amber-500/35 bg-[#120904]/90 px-2.5 py-2 flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <p
              data-testid="mp-slot-status"
              className={`text-xs font-bold truncate ${
                prizeSpinError
                  ? 'text-rose-300'
                  : prizeSpinStatus && unlockedModalCard
                    ? 'text-amber-300'
                    : lastOutcome?.matchType === 'JACKPOT_3'
                      ? 'text-amber-300'
                      : lastOutcome?.matchType === 'PAIR_2'
                        ? 'text-emerald-300'
                        : 'text-amber-100/80'
              }`}
            >
              {statusText}
            </p>
            <div className="flex items-center gap-3 mt-0.5 text-[11px] font-mono text-amber-300/75">
              <span>
                Score:{' '}
                <strong data-testid="mp-slot-score" className="text-amber-200">
                  {score}
                </strong>
              </span>
              <span>
                Jackpots: <strong className="text-amber-200">{jackpots}</strong>
              </span>
            </div>
          </div>

          <button
            type="button"
            data-testid="mp-slot-spin-btn"
            onClick={handleSpin}
            disabled={isSpinning}
            className="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-black uppercase tracking-wider bg-gradient-to-b from-amber-300 via-amber-500 to-amber-600 text-slate-950 border border-amber-200/70 shadow-[0_3px_10px_rgba(245,158,11,0.35)] hover:brightness-110 active:translate-y-0.5 disabled:opacity-55 disabled:cursor-not-allowed transition-all cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>
              {isSpinning
                ? 'Spinning'
                : isPrizeMode
                  ? 'Pull (1 Token)'
                  : 'Pull (Free)'}
            </span>
          </button>
        </div>
      </div>

      {/* New Card Unlocked Celebration Modal */}
      {unlockedModalCard && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="New Card Unlocked"
          data-testid="mp-slot-unlock-modal"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setUnlockedModalCard(null);
            }
          }}
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="relative max-w-sm w-full max-h-[90vh] overflow-y-auto rounded-2xl border-2 border-amber-400/80 bg-gradient-to-b from-[#2b180c] via-slate-950 to-[#140c06] p-5 shadow-[0_24px_64px_rgba(0,0,0,0.85)] text-center space-y-4">
            <button
              type="button"
              onClick={() => setUnlockedModalCard(null)}
              aria-label="Close unlock modal"
              className="absolute top-3 right-3 p-1.5 rounded-lg bg-slate-900/80 hover:bg-slate-800 border border-slate-700 text-slate-300 hover:text-amber-200 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/50 text-[10px] font-black uppercase tracking-widest text-amber-200">
                <Sparkles className="w-3 h-3 text-amber-300" />
                <span>Shift Prize Jackpot</span>
              </div>
              <h3 className="text-xl font-black text-amber-100 tracking-tight">
                New Card Unlocked!
              </h3>
            </div>

            {unlockModalArtUrl && (
              <div className="mx-auto w-40 aspect-[3/4] rounded-xl overflow-hidden border-2 border-amber-400/75 shadow-[0_0_28px_rgba(245,158,11,0.35)] bg-slate-900">
                <img
                  src={unlockModalArtUrl}
                  alt={unlockedModalCard.definition.displayName}
                  className="w-full h-full object-cover"
                />
              </div>
            )}

            <div className="rounded-xl border border-amber-500/35 bg-slate-950/80 p-3 text-left space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-black text-amber-100">
                  {unlockedModalCard.definition.displayName}
                </span>
                <span className="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/40 text-[10px] font-mono font-bold text-amber-200 shrink-0">
                  Cost {unlockedModalCard.definition.shiftCost}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-slate-300">
                <span className="uppercase">{unlockedModalCard.definition.cardType}</span>
                {unlockedModalCard.definition.cardType === 'CHARACTER' && (
                  <>
                    <span>·</span>
                    <span className="text-amber-300 font-bold">
                      ATK {unlockedModalCard.definition.attack}
                    </span>
                    <span>/</span>
                    <span className="text-emerald-300 font-bold">
                      HP {unlockedModalCard.definition.health}
                    </span>
                  </>
                )}
              </div>

              {(unlockedModalCard.definition.abilityName ||
                unlockedModalCard.definition.abilityDesc) && (
                <p className="text-[11px] text-slate-300 leading-relaxed pt-1 border-t border-slate-800/80">
                  {unlockedModalCard.definition.abilityName && (
                    <strong className="text-amber-200 mr-1">
                      {unlockedModalCard.definition.abilityName}:
                    </strong>
                  )}
                  {unlockedModalCard.definition.abilityDesc}
                </p>
              )}
            </div>

            <div className="inline-flex items-center justify-center gap-1.5 text-xs font-bold text-emerald-300">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Added to your Collection &amp; Deck Builder!</span>
            </div>

            <button
              type="button"
              onClick={() => setUnlockedModalCard(null)}
              className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-b from-amber-400 via-amber-500 to-amber-600 hover:brightness-110 text-slate-950 text-xs font-black uppercase tracking-wider border border-amber-200/70 shadow-lg transition-colors cursor-pointer"
            >
              Awesome!
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
