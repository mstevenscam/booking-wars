/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Guided Tutorial Audio Narration Controller
 *
 * Plays pre-recorded studio MP3 narration clips via native HTMLAudioElement with:
 * - Zero Web Speech API dependency (removed completely)
 * - Live currentTime synchronization for audio-synced UI highlights
 * - Deterministic clip-to-action pacing (`speaking` -> `waiting_for_action` / `idle`)
 * - Play / Pause, Replay, Mute / Unmute, Enable / Disable, Captions toggle
 * - Immediate playback cancellation and reset on Skip, Exit, Restart, or teardown
 * - Graceful caption-only fallback when Audio playback is unsupported or a clip is missing
 */

import { resolvePublicAssetUrl } from '../utils/publicAssetUrl';

export type NarrationStatus =
  | 'idle'
  | 'speaking'
  | 'paused'
  | 'waiting_for_action'
  | 'unsupported';

export interface AudioElementLike {
  src: string;
  currentTime: number;
  volume: number;
  muted: boolean;
  paused?: boolean;
  preload?: string;
  play(): Promise<void> | void;
  pause(): void;
  onplay: (() => void) | null;
  onended: (() => void) | null;
  onerror: ((event?: unknown) => void) | null;
  ontimeupdate?: (() => void) | null;
}

export interface NarrationSnapshot {
  enabled: boolean;
  muted: boolean;
  captionsEnabled: boolean;
  isSupported: boolean;
  status: NarrationStatus;
  currentText: string;
  currentAudioSrc: string | null;
  currentTime: number;
}

export interface TutorialNarrationOptions {
  createAudio?: ((src: string) => AudioElementLike) | null;
}

export interface PlayClipOptions {
  waitForActionAfter?: boolean;
  autoplay?: boolean;
}

function isAutoplayBlockedError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const name = (err as { name?: unknown }).name;
  return name === 'NotAllowedError';
}

export class TutorialNarrationController {
  private readonly createAudioFn: ((src: string) => AudioElementLike) | null;
  private activeAudio: AudioElementLike | null = null;
  private timeTickTimer: ReturnType<typeof setInterval> | null = null;
  private enabled = true;
  private muted = false;
  private captionsEnabled = true;
  private status: NarrationStatus;
  private currentText = '';
  private currentAudioSrc: string | null = null;
  private currentTime = 0;
  private waitForActionAfterCurrent = false;
  private generation = 0;
  private listeners: Set<(snap: NarrationSnapshot) => void> = new Set();

  constructor(options: TutorialNarrationOptions = {}) {
    if (options.createAudio !== undefined) {
      this.createAudioFn = options.createAudio;
    } else if (typeof Audio === 'function') {
      this.createAudioFn = (src: string) => {
        const audio = new Audio(resolvePublicAssetUrl(src)) as unknown as AudioElementLike;
        audio.preload = 'auto';
        return audio;
      };
    } else {
      this.createAudioFn = null;
    }

    this.status = this.createAudioFn ? 'idle' : 'unsupported';
  }

  public isSupported(): boolean {
    return Boolean(this.createAudioFn);
  }

  public getSnapshot(): NarrationSnapshot {
    return {
      enabled: this.enabled,
      muted: this.muted,
      captionsEnabled: this.captionsEnabled,
      isSupported: this.isSupported(),
      status: this.status,
      currentText: this.currentText,
      currentAudioSrc: this.currentAudioSrc,
      currentTime: this.currentTime,
    };
  }

  public subscribe(listener: (snap: NarrationSnapshot) => void): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(): void {
    const snap = this.getSnapshot();
    this.listeners.forEach((fn) => fn(snap));
  }

  private clearTimeTicker(): void {
    if (this.timeTickTimer !== null) {
      clearInterval(this.timeTickTimer);
      this.timeTickTimer = null;
    }
  }

  private syncCurrentTimeFromAudio(): void {
    const rawTime = this.activeAudio?.currentTime;
    if (typeof rawTime !== 'number' || !Number.isFinite(rawTime)) return;
    const clamped = Math.max(0, rawTime);
    if (Math.abs(clamped - this.currentTime) >= 0.04 || (clamped === 0 && this.currentTime !== 0)) {
      this.currentTime = clamped;
      this.emit();
    }
  }

  private startTimeTicker(): void {
    this.clearTimeTicker();
    if (this.status !== 'speaking' || !this.activeAudio) return;
    this.timeTickTimer = setInterval(() => {
      if (this.status !== 'speaking' || !this.activeAudio) {
        this.clearTimeTicker();
        return;
      }
      this.syncCurrentTimeFromAudio();
    }, 120);
  }

  private safeStopAudio(): void {
    this.generation += 1;
    this.clearTimeTicker();
    this.currentTime = 0;

    const audio = this.activeAudio;
    this.activeAudio = null;
    if (!audio) return;

    audio.onplay = null;
    audio.onended = null;
    audio.onerror = null;
    audio.ontimeupdate = null;

    try {
      audio.pause();
    } catch {
      // Ignore audio pause quirks on teardown
    }

    try {
      audio.currentTime = 0;
    } catch {
      // Ignore seeking quirks on uninitialized media
    }
  }

  private finishStatus(): NarrationStatus {
    return this.waitForActionAfterCurrent ? 'waiting_for_action' : 'idle';
  }

  public playClip(
    audioSrc: string | null | undefined,
    captionText: string,
    opts: PlayClipOptions = {}
  ): void {
    const cleanText = captionText.trim();
    const cleanSrc = audioSrc && audioSrc.trim() ? audioSrc.trim() : null;
    const autoplay = opts.autoplay !== false;

    this.currentText = cleanText;
    this.currentAudioSrc = cleanSrc;
    this.waitForActionAfterCurrent = Boolean(opts.waitForActionAfter);

    this.safeStopAudio();
    this.currentTime = 0;
    const myGen = this.generation;

    if (!this.isSupported()) {
      this.status = 'unsupported';
      this.emit();
      return;
    }

    if (!autoplay) {
      this.status = 'idle';
      this.emit();
      return;
    }

    if (!cleanSrc || !this.enabled || this.muted) {
      this.status = this.finishStatus();
      this.emit();
      return;
    }

    try {
      const audio = this.createAudioFn!(cleanSrc);
      audio.volume = 1.0;
      audio.muted = this.muted;
      this.activeAudio = audio;

      let terminalHandled = false;

      audio.onplay = () => {
        if (this.generation !== myGen) return;
        this.status = 'speaking';
        this.syncCurrentTimeFromAudio();
        this.startTimeTicker();
        this.emit();
      };

      audio.ontimeupdate = () => {
        if (this.generation !== myGen) return;
        this.syncCurrentTimeFromAudio();
      };

      audio.onended = () => {
        if (this.generation !== myGen || terminalHandled) return;
        terminalHandled = true;
        this.clearTimeTicker();
        this.activeAudio = null;
        this.status = this.finishStatus();
        this.emit();
      };

      audio.onerror = () => {
        if (this.generation !== myGen || terminalHandled) return;
        terminalHandled = true;
        this.clearTimeTicker();
        this.activeAudio = null;
        this.status = this.finishStatus();
        this.emit();
      };

      this.status = 'speaking';
      this.startTimeTicker();
      this.emit();

      const maybePromise = audio.play();
      if (maybePromise && typeof (maybePromise as Promise<void>).then === 'function') {
        (maybePromise as Promise<void>).catch((err: unknown) => {
          if (this.generation !== myGen || terminalHandled) return;
          this.clearTimeTicker();
          if (isAutoplayBlockedError(err)) {
            this.status = 'paused';
            this.emit();
            return;
          }
          terminalHandled = true;
          this.activeAudio = null;
          this.status = this.finishStatus();
          this.emit();
        });
      }
    } catch {
      this.clearTimeTicker();
      this.activeAudio = null;
      this.status = this.finishStatus();
      this.emit();
    }
  }

  public pause(): void {
    if (!this.isSupported() || this.status !== 'speaking' || !this.activeAudio) return;
    this.clearTimeTicker();
    try {
      this.activeAudio.pause();
      this.status = 'paused';
      this.emit();
    } catch {
      // Ignore pause quirks
    }
  }

  public resume(): void {
    if (!this.isSupported() || !this.enabled || this.muted) return;

    if (this.status === 'paused' && this.activeAudio) {
      const myGen = this.generation;
      try {
        this.status = 'speaking';
        this.startTimeTicker();
        this.emit();
        const maybePromise = this.activeAudio.play();
        if (maybePromise && typeof (maybePromise as Promise<void>).then === 'function') {
          (maybePromise as Promise<void>).catch((err: unknown) => {
            if (this.generation !== myGen) return;
            this.clearTimeTicker();
            if (isAutoplayBlockedError(err)) {
              this.status = 'paused';
              this.emit();
              return;
            }
            this.activeAudio = null;
            this.status = this.finishStatus();
            this.emit();
          });
        }
        return;
      } catch {
        this.clearTimeTicker();
        // Fall through to replay from start
      }
    }

    if (this.currentAudioSrc) {
      this.replay(this.waitForActionAfterCurrent);
    }
  }

  public togglePlayPause(): void {
    if (this.status === 'speaking') {
      this.pause();
    } else {
      this.resume();
    }
  }

  public replay(waitForActionAfter: boolean = this.waitForActionAfterCurrent): void {
    if (!this.currentAudioSrc) return;
    this.playClip(this.currentAudioSrc, this.currentText, {
      waitForActionAfter,
      autoplay: true,
    });
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) {
      this.safeStopAudio();
      if (this.isSupported()) {
        this.status = this.finishStatus();
      }
      this.emit();
    } else {
      this.emit();
      if (this.enabled && this.currentAudioSrc) {
        this.replay(this.waitForActionAfterCurrent);
      }
    }
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) {
      this.safeStopAudio();
      if (this.isSupported()) {
        this.status = this.finishStatus();
      }
      this.emit();
    } else {
      this.emit();
      if (!this.muted && this.currentAudioSrc) {
        this.replay(this.waitForActionAfterCurrent);
      }
    }
  }

  public setCaptionsEnabled(captionsEnabled: boolean): void {
    this.captionsEnabled = captionsEnabled;
    this.emit();
  }

  public stop(): void {
    this.safeStopAudio();
    this.status = this.isSupported() ? 'idle' : 'unsupported';
    this.emit();
  }
}
