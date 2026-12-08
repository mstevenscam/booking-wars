/**
 * BOOKING WARS — Special Lil Blizz Secret Card Reveal Audio Controller
 *
 * Plays each secret card's individual ~5s audio clip once upon reveal.
 * Guarantees:
 * - Never loops; never overlaps two clips; never replays on React re-renders.
 * - Stops immediately when the popup closes or finishes.
 * - Respects BookingWarsSettings (`masterMuted`, `musicVolume`) and ducks BGM cleanly.
 * - Handles browser autoplay restrictions gracefully without breaking the visual reveal.
 */

import { BookingWarsSettings } from '../settingsService';
import { SecretCardId, getSecretCardAudioPath } from '../secretCards';
import { resolvePublicAssetUrl } from '../utils/publicAssetUrl';
import { audioManager } from './audioManager';

export interface RevealAudioElementLike {
  src: string;
  loop: boolean;
  volume: number;
  muted: boolean;
  currentTime: number;
  paused: boolean;
  preload: string;
  play(): Promise<void> | void;
  pause(): void;
  addEventListener?: (type: 'ended' | 'error', listener: () => void) => void;
  removeEventListener?: (type: 'ended' | 'error', listener: () => void) => void;
}

export interface SecretRevealAudioDependencies {
  createAudioElement?: (src: string) => RevealAudioElementLike | null;
  getSettings?: () => BookingWarsSettings;
  onDuckChange?: (active: boolean) => void;
  setTimeoutFn?: (cb: () => void, ms: number) => ReturnType<typeof globalThis.setTimeout>;
  clearTimeoutFn?: (id: ReturnType<typeof globalThis.setTimeout>) => void;
}

const SAFETY_STOP_MS = 7000;

function defaultCreateRevealAudioElement(src: string): RevealAudioElementLike | null {
  try {
    if (typeof Audio === 'undefined') return null;
    return new Audio(src) as unknown as RevealAudioElementLike;
  } catch {
    return null;
  }
}

export class SecretRevealAudioController {
  private createAudioElement: (src: string) => RevealAudioElementLike | null;
  private getSettings: () => BookingWarsSettings;
  private onDuckChange: (active: boolean) => void;
  private setTimeoutFn: (cb: () => void, ms: number) => ReturnType<typeof globalThis.setTimeout>;
  private clearTimeoutFn: (id: ReturnType<typeof globalThis.setTimeout>) => void;

  private activeElement: RevealAudioElementLike | null = null;
  private activeCleanup: (() => void) | null = null;
  private safetyTimerId: ReturnType<typeof globalThis.setTimeout> | null = null;
  private activeCardId: SecretCardId | null = null;
  private isDucking = false;
  private generation = 0;

  constructor(deps?: SecretRevealAudioDependencies) {
    this.createAudioElement = deps?.createAudioElement ?? defaultCreateRevealAudioElement;
    this.getSettings = deps?.getSettings ?? (() => audioManager.getSettings());
    this.onDuckChange = deps?.onDuckChange ?? ((active) => audioManager.setVoiceDucking(active));
    this.setTimeoutFn = deps?.setTimeoutFn ?? ((cb, ms) => globalThis.setTimeout(cb, ms));
    this.clearTimeoutFn = deps?.clearTimeoutFn ?? ((id) => globalThis.clearTimeout(id));
  }

  public getActiveCardId(): SecretCardId | null {
    return this.activeCardId;
  }

  public isPlaying(): boolean {
    return this.activeElement !== null && !this.activeElement.paused;
  }

  public stop(): void {
    this.generation += 1;

    if (this.safetyTimerId !== null) {
      this.clearTimeoutFn(this.safetyTimerId);
      this.safetyTimerId = null;
    }

    if (this.activeCleanup) {
      try {
        this.activeCleanup();
      } catch {
        // Ignore cleanup errors
      }
      this.activeCleanup = null;
    }

    if (this.activeElement) {
      try {
        this.activeElement.pause();
        this.activeElement.currentTime = 0;
      } catch {
        // Ignore media element pause errors
      }
      this.activeElement = null;
    }

    this.activeCardId = null;

    if (this.isDucking) {
      this.isDucking = false;
      try {
        this.onDuckChange(false);
      } catch {
        // Ignore duck release errors
      }
    }
  }

  public playRevealClip(cardId: SecretCardId): {
    started: boolean;
    skippedMuted?: boolean;
    blockedAutoplay?: boolean;
    src?: string;
  } {
    this.stop();

    const relPath = getSecretCardAudioPath(cardId);
    if (!relPath) {
      return { started: false };
    }

    const settings = this.getSettings();
    if (settings.masterMuted || settings.musicVolume <= 0) {
      return { started: false, skippedMuted: true };
    }

    const resolvedSrc = resolvePublicAssetUrl(relPath);
    const el = this.createAudioElement(resolvedSrc);
    if (!el) {
      return { started: false, src: resolvedSrc };
    }

    const playGeneration = this.generation;
    el.loop = false;
    el.preload = 'auto';
    el.muted = false;
    el.volume = Math.max(0, Math.min(1, settings.musicVolume));
    try {
      el.currentTime = 0;
    } catch {
      // Some minimal audio mocks do not allow setting currentTime before load
    }

    const handleFinish = () => {
      if (this.generation !== playGeneration) return;
      this.stop();
    };

    el.addEventListener?.('ended', handleFinish);
    el.addEventListener?.('error', handleFinish);

    this.activeElement = el;
    this.activeCardId = cardId;
    this.activeCleanup = () => {
      el.removeEventListener?.('ended', handleFinish);
      el.removeEventListener?.('error', handleFinish);
    };

    this.safetyTimerId = this.setTimeoutFn(handleFinish, SAFETY_STOP_MS);

    this.isDucking = true;
    try {
      this.onDuckChange(true);
    } catch {
      this.isDucking = false;
    }

    try {
      const playResult = el.play();
      if (playResult && typeof (playResult as Promise<void>).catch === 'function') {
        (playResult as Promise<void>).catch(() => {
          if (this.generation === playGeneration) {
            this.stop();
          }
        });
      }
      return { started: true, src: resolvedSrc };
    } catch {
      this.stop();
      return { started: false, blockedAutoplay: true, src: resolvedSrc };
    }
  }
}

export const secretRevealAudioController = new SecretRevealAudioController();
