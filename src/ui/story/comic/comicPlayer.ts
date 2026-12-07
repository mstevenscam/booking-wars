/**
 * Animated Comic Story Mode — pure TypeScript playback state machine.
 * Injected clock + injected audio factory; no DOM/React dependencies.
 *
 * Invariants:
 *  - Audio only starts on an explicit forward transition while status==='playing'
 *    (play, next, auto-advance, replay). Stepping back / pausing / completing /
 *    re-mounting never starts audio.
 */
import type { CombatSpeed } from '../../settingsService';
import type { ComicBeat, ComicScene } from './comicSchema';

export interface ComicAudioLike {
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
}

export interface ComicClock {
  setTimeout(fn: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
}

export type ComicStatus = 'idle' | 'playing' | 'paused' | 'complete';
export type ComicAudioStatus = 'none' | 'playing' | 'blocked' | 'failed' | 'ended';

export const COMIC_SPEED_FACTOR: Record<CombatSpeed, number> = {
  extra_slow: 1.6,
  slow: 1.3,
  normal: 1,
  fast: 0.7,
  instant: 0,
};

export interface ComicPlayerOptions {
  scene: ComicScene;
  speed?: CombatSpeed;
  reducedMotion?: boolean;
  volume?: number;
  muted?: boolean;
  captions?: boolean;
  createAudio?: ((src: string) => ComicAudioLike) | null;
  clock?: ComicClock;
  /** Ducks BGM while voice is audible (balanced true/false calls). */
  onVoiceDuck?: (active: boolean) => void;
  onFinish?: () => void;
}

export interface ComicSnapshot {
  status: ComicStatus;
  beatIndex: number;
  beat: ComicBeat;
  panelIndex: number;
  captionsEnabled: boolean;
  muted: boolean;
  volume: number;
  staticMotion: boolean;
  motionMs: number;
  audioStatus: ComicAudioStatus;
  replayNonce: number;
  finished: boolean;
  isLastBeat: boolean;
}

const MIN_STATIC_HOLD_MS = 700;
const GAP_MS = 350;

function defaultClock(): ComicClock {
  return {
    setTimeout: (fn, ms) => setTimeout(fn, ms),
    clearTimeout: (h) => clearTimeout(h as ReturnType<typeof setTimeout>),
  };
}

import { resolvePublicAssetUrl } from '../../utils/publicAssetUrl';

function defaultCreateAudio(): ((src: string) => ComicAudioLike) | null {
  const A = (globalThis as { Audio?: new (src?: string) => unknown }).Audio;
  if (typeof A !== 'function') return null;
  return (src: string) => new A(resolvePublicAssetUrl(src)) as ComicAudioLike;
}

export class ComicPlayer {
  private scene: ComicScene;
  private speed: CombatSpeed;
  private reducedMotion: boolean;
  private volume: number;
  private muted: boolean;
  private captions: boolean;
  private createAudio: ((src: string) => ComicAudioLike) | null;
  private clock: ComicClock;
  private onVoiceDuck?: (active: boolean) => void;
  private onFinish?: () => void;

  private status: ComicStatus = 'idle';
  private beatIndex = 0;
  private audioStatus: ComicAudioStatus = 'none';
  private audio: ComicAudioLike | null = null;
  private timer: unknown = null;
  private timerStartedAt = 0;
  private timerMs = 0;
  private remainingMs: number | null = null;
  private token = 0;
  private replayNonce = 0;
  private finished = false;
  private ducking = false;
  private listeners = new Set<() => void>();
  private nowFn: () => number;

  constructor(opts: ComicPlayerOptions & { now?: () => number }) {
    this.scene = opts.scene;
    this.speed = opts.speed ?? 'normal';
    this.reducedMotion = opts.reducedMotion ?? false;
    this.volume = Math.max(0, Math.min(1, opts.volume ?? 0.9));
    this.muted = opts.muted ?? false;
    this.captions = opts.captions ?? true;
    this.createAudio = opts.createAudio === undefined ? defaultCreateAudio() : opts.createAudio;
    this.clock = opts.clock ?? defaultClock();
    this.onVoiceDuck = opts.onVoiceDuck;
    this.onFinish = opts.onFinish;
    this.nowFn = opts.now ?? (() => Date.now());
  }

  // ---- queries -----------------------------------------------------------
  isStaticMotion(): boolean {
    return this.reducedMotion || this.speed === 'instant';
  }

  getSnapshot(): ComicSnapshot {
    const beat = this.scene.beats[this.beatIndex];
    const factor = COMIC_SPEED_FACTOR[this.speed];
    const staticMotion = this.isStaticMotion();
    return {
      status: this.status,
      beatIndex: this.beatIndex,
      beat,
      panelIndex: Math.max(0, this.scene.panels.findIndex((p) => p.id === beat.panelId)),
      captionsEnabled: this.captions,
      muted: this.muted,
      volume: this.volume,
      staticMotion,
      motionMs: staticMotion ? 0 : Math.round(beat.motionMs * factor),
      audioStatus: this.audioStatus,
      replayNonce: this.replayNonce,
      finished: this.finished,
      isLastBeat: this.beatIndex >= this.scene.beats.length - 1,
    };
  }

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  // ---- settings ----------------------------------------------------------
  setSpeed(speed: CombatSpeed): void { this.speed = speed; this.emit(); }
  setReducedMotion(v: boolean): void { this.reducedMotion = v; this.emit(); }
  setCaptions(v: boolean): void { this.captions = v; this.emit(); }
  toggleCaptions(): void { this.setCaptions(!this.captions); }
  setVolume(v: number): void {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.audio) this.audio.volume = this.volume;
    this.emit();
  }
  setMuted(m: boolean): void {
    this.muted = m;
    if (this.audio) this.audio.muted = m;
    this.emit();
  }
  toggleMute(): void { this.setMuted(!this.muted); }

  // ---- controls ----------------------------------------------------------
  /** Start / resume. Explicit user intent: audio may start for the current beat. */
  play(): void {
    if (this.finished && this.status === 'complete') return;
    if (this.status === 'playing') return;
    this.status = 'playing';
    if (this.audio && this.audioStatus === 'playing') {
      this.resumeAudio();
    } else if (this.remainingMs !== null) {
      this.startTimer(this.remainingMs);
    } else {
      this.enterBeat();
    }
    this.emit();
  }

  pause(): void {
    if (this.status !== 'playing') return;
    this.status = 'paused';
    if (this.timer !== null) {
      const elapsed = this.nowFn() - this.timerStartedAt;
      this.remainingMs = Math.max(0, this.timerMs - elapsed);
      this.clearTimer();
    }
    if (this.audio) {
      try { this.audio.pause(); } catch { /* ignore */ }
    }
    this.setDuck(false);
    this.emit();
  }

  /** Skip Dialogue: advance one beat. Keeps current play/pause intent. */
  next(): void {
    if (this.status === 'complete') return;
    if (this.beatIndex >= this.scene.beats.length - 1) {
      this.finish();
      return;
    }
    this.goToBeat(this.beatIndex + 1);
  }

  /** Step backwards. NEVER starts audio; leaves the player paused on that beat. */
  previous(): void {
    if (this.beatIndex === 0 && this.status !== 'complete') return;
    const target = this.status === 'complete' ? this.scene.beats.length - 1 : this.beatIndex - 1;
    this.stopBeat();
    this.status = 'paused';
    this.beatIndex = target;
    this.remainingMs = null;
    this.audioStatus = 'none';
    this.emit();
  }

  /** Skip Cinematic: complete scene immediately; roster is revealed via onFinish. */
  skipCinematic(): void {
    if (this.status === 'complete') return;
    this.stopBeat();
    this.beatIndex = this.scene.beats.length - 1;
    this.finish();
  }

  /** Replay Scene from beat 0; autoplay=true begins audio (explicit gesture). */
  replay(autoplay = true): void {
    this.stopBeat();
    this.beatIndex = 0;
    this.finished = false;
    this.remainingMs = null;
    this.audioStatus = 'none';
    this.replayNonce += 1;
    if (autoplay) {
      this.status = 'playing';
      this.enterBeat();
    } else {
      this.status = 'paused';
    }
    this.emit();
  }

  /** Continue to Encounter (same as completion). */
  continueToEncounter(): void {
    if (this.status !== 'complete') this.skipCinematic();
  }

  dispose(): void {
    this.stopBeat();
    this.listeners.clear();
    this.onFinish = undefined;
  }

  // ---- internals ---------------------------------------------------------
  private goToBeat(index: number): void {
    const wasPlaying = this.status === 'playing';
    this.stopBeat();
    this.beatIndex = index;
    this.remainingMs = null;
    this.audioStatus = 'none';
    if (wasPlaying) {
      this.enterBeat();
    } else {
      this.status = 'paused';
    }
    this.emit();
  }

  private finish(): void {
    this.stopBeat();
    this.status = 'complete';
    this.audioStatus = 'none';
    const first = !this.finished;
    this.finished = true;
    this.emit();
    if (first) this.onFinish?.();
  }

  private holdMs(beat: ComicBeat): number {
    const factor = COMIC_SPEED_FACTOR[this.speed];
    if (this.isStaticMotion() && this.speed === 'instant') {
      return Math.max(MIN_STATIC_HOLD_MS, beat.holdMs * 0.4);
    }
    return Math.max(MIN_STATIC_HOLD_MS, beat.holdMs * (factor || 1));
  }

  private enterBeat(): void {
    const beat = this.scene.beats[this.beatIndex];
    const token = ++this.token;
    this.remainingMs = null;
    this.audioStatus = 'none';
    if (beat.audioSrc && this.createAudio) {
      let el: ComicAudioLike;
      try {
        el = this.createAudio(beat.audioSrc);
      } catch {
        this.audioStatus = 'failed';
        this.startTimer(this.holdMs(beat));
        return;
      }
      this.audio = el;
      el.volume = this.volume;
      el.muted = this.muted;
      el.onended = () => {
        if (token !== this.token) return;
        this.audioStatus = 'ended';
        this.setDuck(false);
        this.startTimer(this.isStaticMotion() ? 150 : GAP_MS * (COMIC_SPEED_FACTOR[this.speed] || 1), true);
        this.emit();
      };
      el.onerror = () => {
        if (token !== this.token) return;
        this.audioFailed('failed', beat);
      };
      this.audioStatus = 'playing';
      try {
        const res = el.play();
        if (res && typeof (res as Promise<void>).catch === 'function') {
          (res as Promise<void>).then(
            () => {
              if (token === this.token && this.status === 'playing') this.setDuck(true);
            },
            (err: unknown) => {
              if (token !== this.token) return;
              const name = (err as { name?: string } | null)?.name;
              this.audioFailed(name === 'NotAllowedError' ? 'blocked' : 'failed', beat);
            }
          );
        } else {
          this.setDuck(true);
        }
      } catch (err) {
        const name = (err as { name?: string } | null)?.name;
        this.audioFailed(name === 'NotAllowedError' ? 'blocked' : 'failed', beat);
      }
    } else {
      this.audio = null;
      this.startTimer(this.holdMs(beat));
    }
  }

  private audioFailed(kind: 'blocked' | 'failed', beat: ComicBeat): void {
    this.audioStatus = kind;
    this.setDuck(false);
    if (this.audio) {
      this.audio.onended = null;
      this.audio.onerror = null;
      this.audio = null;
    }
    if (this.status === 'playing') this.startTimer(this.holdMs(beat));
    this.emit();
  }

  private resumeAudio(): void {
    const el = this.audio;
    if (!el) return;
    const token = this.token;
    try {
      const res = el.play();
      if (res && typeof (res as Promise<void>).then === 'function') {
        (res as Promise<void>).then(
          () => { if (token === this.token && this.status === 'playing') this.setDuck(true); },
          () => { if (token === this.token) this.audioFailed('blocked', this.scene.beats[this.beatIndex]); }
        );
      } else this.setDuck(true);
    } catch {
      this.audioFailed('blocked', this.scene.beats[this.beatIndex]);
    }
  }

  private startTimer(ms: number, advanceOnly = false): void {
    this.clearTimer();
    this.timerMs = ms;
    this.timerStartedAt = this.nowFn();
    const token = this.token;
    this.timer = this.clock.setTimeout(() => {
      this.timer = null;
      if (token !== this.token || this.status !== 'playing') return;
      void advanceOnly;
      this.next();
    }, ms);
  }

  private clearTimer(): void {
    if (this.timer !== null) {
      this.clock.clearTimeout(this.timer);
      this.timer = null;
    }
  }

  private stopBeat(): void {
    this.token += 1;
    this.clearTimer();
    if (this.audio) {
      this.audio.onended = null;
      this.audio.onerror = null;
      try { this.audio.pause(); } catch { /* ignore */ }
      this.audio = null;
    }
    this.setDuck(false);
  }

  private setDuck(active: boolean): void {
    if (this.ducking === active) return;
    this.ducking = active;
    try { this.onVoiceDuck?.(active); } catch { /* ignore */ }
  }

  private emit(): void {
    for (const l of Array.from(this.listeners)) l();
  }
}
