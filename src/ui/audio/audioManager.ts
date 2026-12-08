/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Centralized Game Audio & Music Direction Manager
 *
 * Responsibilities:
 * - Single owner of background music tracks, transitions, health-threshold music cues,
 *   browser autoplay unlock recovery, volume/mute synchronization, and tactile SFX.
 * - Crossfades smoothly between:
 *   * main_menu_audio.mp3 (Main Menu / non-match screens)
 *   * game_play_audio.mp3 (Active Battlefield match)
 *   * half_health.mp3     (Human player crosses <= 50% Player Health, once per match)
 *   * very_low_health.mp3 (Either player crosses <= 10% Player Health, priority override, once per match)
 * - Safe against React StrictMode remounts, rapid screen transitions, and duplicate state emits.
 */

import { VisualGameState, VisualScreenType } from '../types';
import { resolvePublicAssetUrl } from '../utils/publicAssetUrl';
import { BookingWarsSettings, DEFAULT_SETTINGS } from '../settingsService';
import {
  AttackSfxPhase,
  HealthWarningLevel,
  MinimalAudioContext,
  ShiftWeightTier,
  SfxSynth,
  getShiftWeightTier,
} from './sfxSynth';
import {
  CardSfxContext,
  SfxEventId,
  SfxPlaybackSpec,
  getLibraryAssetById,
  resolveSfxForAbility,
  resolveSfxForCard,
  resolveSfxForEvent,
  resolveShiftDeploySpec,
} from './sfxRegistry';
import { SfxLibraryPlayer } from './sfxLibraryPlayer';

export type SfxEngineMode = 'LIBRARY_V2' | 'SYNTH_V1';

export type MusicTrackId = 'MAIN_MENU' | 'GAMEPLAY' | 'HALF_HEALTH' | 'VERY_LOW_HEALTH';

export const AUDIO_TRACK_PATHS: Record<MusicTrackId, string> = {
  MAIN_MENU: '/assets/audio/main_menu_audio.mp3',
  GAMEPLAY: '/assets/audio/game_play_audio.mp3',
  HALF_HEALTH: '/assets/audio/half_health.mp3',
  VERY_LOW_HEALTH: '/assets/audio/very_low_health.mp3',
};

export const AUDIO_FADE_CONFIG = {
  menuFadeInMs: 900,
  crossfadeMs: 1100,
  warningCrossfadeMs: 850,
  fadeOutMs: 700,
  tickMs: 40,
  sfxDedupeWindowMs: 120,
} as const;

export interface AudioElementLike {
  src: string;
  loop: boolean;
  volume: number;
  muted: boolean;
  currentTime: number;
  paused: boolean;
  preload: string;
  play(): Promise<void> | void;
  pause(): void;
}

export interface AudioManagerDependencies {
  createAudioElement?: (src: string) => AudioElementLike | null;
  createAudioContext?: () => MinimalAudioContext | null;
  fetchArrayBuffer?: (url: string) => Promise<ArrayBuffer | null>;
  setIntervalFn?: (cb: () => void, ms: number) => ReturnType<typeof globalThis.setInterval>;
  clearIntervalFn?: (id: ReturnType<typeof globalThis.setInterval>) => void;
  nowFn?: () => number;
  addGestureListeners?: (handler: () => void) => () => void;
}

interface ActiveFade {
  timerId: ReturnType<typeof globalThis.setInterval>;
  generation: number;
}

interface MatchHealthTracker {
  matchId: string;
  halfTriggered: boolean;
  criticalTriggered: boolean;
  lastHumanRatio: number;
  lastOpponentRatio: number;
}

export class AudioManager {
  private deps: Required<Omit<AudioManagerDependencies, 'fetchArrayBuffer'>> & {
    fetchArrayBuffer?: (url: string) => Promise<ArrayBuffer | null>;
  };
  private synth: SfxSynth;
  private libraryPlayer: SfxLibraryPlayer;
  private sfxEngineMode: SfxEngineMode = 'LIBRARY_V2';
  private lastPlayedSfxSpec: SfxPlaybackSpec | null = null;
  private customAudioContextFactory?: () => MinimalAudioContext | null;
  private sharedAudioCtx: AudioContext | null = null;
  private tracks: Map<MusicTrackId, AudioElementLike> = new Map();
  private activeTrackId: MusicTrackId | null = null;
  private desiredTrackId: MusicTrackId | null = null;
  private currentFade: ActiveFade | null = null;
  private transitionGeneration = 0;

  private settings: BookingWarsSettings = { ...DEFAULT_SETTINGS };
  private autoplayBlocked = false;
  private gestureCleanup: (() => void) | null = null;
  private stateListeners: Array<() => void> = [];
  private disposed = false;

  private activeScreen: VisualScreenType = 'MAIN_MENU';
  private isLiveMatch = false;
  private outcomeDucked = false;
  private voiceDuckCount = 0;

  private healthTracker: MatchHealthTracker | null = null;
  private sfxLastPlayedAt: Map<string, number> = new Map();

  constructor(deps: AudioManagerDependencies = {}) {
    this.deps = {
      createAudioElement:
        deps.createAudioElement ??
        ((src: string) => {
          if (typeof Audio === 'undefined') return null;
          const el = new Audio(resolvePublicAssetUrl(src));
          el.preload = 'auto';
          return el;
        }),
      createAudioContext: deps.createAudioContext ?? (() => null),
      fetchArrayBuffer: deps.fetchArrayBuffer,
      setIntervalFn: deps.setIntervalFn ?? ((cb, ms) => globalThis.setInterval(cb, ms)),
      clearIntervalFn: deps.clearIntervalFn ?? ((id) => globalThis.clearInterval(id)),
      nowFn: deps.nowFn ?? (() => Date.now()),
      addGestureListeners:
        deps.addGestureListeners ??
        ((handler: () => void) => {
          if (typeof window === 'undefined') return () => {};
          const events: Array<keyof WindowEventMap> = ['pointerdown', 'keydown', 'click'];
          const options = { capture: true, passive: true };
          events.forEach((evt) => window.addEventListener(evt, handler, options));
          return () => {
            events.forEach((evt) => window.removeEventListener(evt, handler, options));
          };
        }),
    };

    this.customAudioContextFactory = deps.createAudioContext;
    this.synth = new SfxSynth(deps.createAudioContext ? () => this.deps.createAudioContext() : undefined);
    this.libraryPlayer = new SfxLibraryPlayer({
      getAudioContext: () => this.getOrCreateLibraryAudioContext(this.customAudioContextFactory),
      fetchArrayBuffer: deps.fetchArrayBuffer,
      nowFn: () => this.deps.nowFn(),
    });
  }

  private getOrCreateLibraryAudioContext(
    customFactory: (() => MinimalAudioContext | null) | undefined = this.customAudioContextFactory
  ): AudioContext | null {
    if (this.disposed) return null;
    if (this.sharedAudioCtx && this.sharedAudioCtx.state === 'closed') {
      this.sharedAudioCtx = null;
    }
    if (this.sharedAudioCtx) return this.sharedAudioCtx;
    if (customFactory) {
      this.sharedAudioCtx = customFactory() as unknown as AudioContext | null;
      return this.sharedAudioCtx;
    }
    if (typeof window === 'undefined') return null;
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    try {
      this.sharedAudioCtx = new Ctor();
      return this.sharedAudioCtx;
    } catch {
      return null;
    }
  }

  public setSfxEngineMode(mode: SfxEngineMode): void {
    this.sfxEngineMode = mode;
    this.notifyListeners();
  }

  public getSfxEngineMode(): SfxEngineMode {
    return this.sfxEngineMode;
  }

  public getSettings(): BookingWarsSettings {
    return { ...this.settings };
  }

  public getLastPlayedSfxSpec(): SfxPlaybackSpec | null {
    return this.lastPlayedSfxSpec;
  }

  public getLibraryPlayer(): SfxLibraryPlayer {
    return this.libraryPlayer;
  }

  public subscribe(listener: () => void): () => void {
    this.stateListeners.push(listener);
    return () => {
      this.stateListeners = this.stateListeners.filter((l) => l !== listener);
    };
  }

  private notifyListeners(): void {
    for (const listener of this.stateListeners) {
      listener();
    }
  }

  public isAutoplayBlocked(): boolean {
    return this.autoplayBlocked;
  }

  public getActiveTrackId(): MusicTrackId | null {
    return this.activeTrackId;
  }

  public getDesiredTrackId(): MusicTrackId | null {
    return this.desiredTrackId;
  }

  public getTrackElement(trackId: MusicTrackId): AudioElementLike | undefined {
    return this.tracks.get(trackId);
  }

  public getTrackCount(): number {
    return this.tracks.size;
  }

  public getOrCreateSharedAudioContext(): AudioContext | null {
    const ctx = this.getOrCreateLibraryAudioContext();
    if (ctx && typeof ctx.resume === 'function' && ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    return ctx;
  }

  public getTargetMusicVolume(): number {
    if (this.settings.masterMuted) return 0;
    const vol = Number.isFinite(this.settings.musicVolume) ? this.settings.musicVolume : DEFAULT_SETTINGS.musicVolume;
    const clamped = Math.max(0, Math.min(1, vol));
    const ducked = this.outcomeDucked ? clamped * 0.25 : clamped;
    return this.voiceDuckCount > 0 ? ducked * 0.35 : ducked;
  }

  public setOutcomeDucking(ducked: boolean): void {
    if (this.disposed || this.outcomeDucked === ducked) return;
    this.outcomeDucked = ducked;
    if (!this.currentFade && this.activeTrackId) {
      const activeEl = this.tracks.get(this.activeTrackId);
      if (activeEl && !activeEl.paused) {
        activeEl.volume = this.getTargetMusicVolume();
      }
    }
  }

  /** Reference-counted BGM ducking while story voice clips play. */
  public setVoiceDucking(active: boolean): void {
    if (this.disposed) return;
    const prev = this.voiceDuckCount;
    this.voiceDuckCount = active ? prev + 1 : Math.max(0, prev - 1);
    if ((prev > 0) === (this.voiceDuckCount > 0)) return;
    if (!this.currentFade && this.activeTrackId) {
      const activeEl = this.tracks.get(this.activeTrackId);
      if (activeEl && !activeEl.paused) {
        activeEl.volume = this.getTargetMusicVolume();
      }
    }
  }

  public getVoiceDuckCount(): number {
    return this.voiceDuckCount;
  }

  public getTargetSfxVolume(): number {
    if (this.settings.masterMuted || !this.settings.sfxEnabled) return 0;
    const vol = Number.isFinite(this.settings.sfxVolume) ? this.settings.sfxVolume : DEFAULT_SETTINGS.sfxVolume;
    return Math.max(0, Math.min(1, vol));
  }

  public syncSettings(nextSettings: BookingWarsSettings): void {
    this.settings = { ...nextSettings };
    const targetVol = this.getTargetMusicVolume();

    // Update playing tracks cleanly unless an active crossfade is stepping their volume
    if (!this.currentFade && this.activeTrackId) {
      const activeEl = this.tracks.get(this.activeTrackId);
      if (activeEl) {
        activeEl.muted = this.settings.masterMuted;
        activeEl.volume = targetVol;
      }
    } else if (this.settings.masterMuted) {
      this.tracks.forEach((el) => {
        el.muted = true;
      });
    } else {
      this.tracks.forEach((el, id) => {
        el.muted = false;
        if (id === this.activeTrackId && !this.currentFade) {
          el.volume = targetVol;
        }
      });
    }

    if (!this.settings.masterMuted && targetVol > 0 && this.desiredTrackId) {
      const desiredEl = this.tracks.get(this.desiredTrackId);
      if (!desiredEl || desiredEl.paused) {
        void this.transitionToTrack(this.desiredTrackId, AUDIO_FADE_CONFIG.menuFadeInMs);
      }
    }

    this.notifyListeners();
  }

  public setScreenContext(screen: VisualScreenType, isLiveMatch: boolean): void {
    if (this.disposed) return;
    this.activeScreen = screen;
    this.isLiveMatch = isLiveMatch;

    if (screen === 'BATTLEFIELD') {
      // Preserve an active health-warning track while still in the same match
      if (
        this.healthTracker &&
        (this.healthTracker.criticalTriggered || this.healthTracker.halfTriggered)
      ) {
        const targetWarning: MusicTrackId = this.healthTracker.criticalTriggered
          ? 'VERY_LOW_HEALTH'
          : 'HALF_HEALTH';
        if (this.desiredTrackId !== targetWarning) {
          void this.transitionToTrack(targetWarning, AUDIO_FADE_CONFIG.warningCrossfadeMs);
        }
      } else if (this.desiredTrackId !== 'GAMEPLAY') {
        void this.transitionToTrack('GAMEPLAY', AUDIO_FADE_CONFIG.crossfadeMs);
      }
    } else {
      this.outcomeDucked = false;
      // Any non-battlefield screen keeps or resumes Main Menu music without restarting an active fade
      if (this.desiredTrackId !== 'MAIN_MENU') {
        void this.transitionToTrack('MAIN_MENU', AUDIO_FADE_CONFIG.crossfadeMs);
      }
    }
  }

  public stopMatchAudio(): void {
    if (this.disposed) return;
    this.isLiveMatch = false;
    this.healthTracker = null;
    if (this.activeScreen !== 'BATTLEFIELD') {
      void this.transitionToTrack('MAIN_MENU', AUDIO_FADE_CONFIG.crossfadeMs);
    } else {
      void this.fadeOutAll();
    }
  }

  /**
   * Evaluates human & opponent Player Health ratios against 50% (human only) and
   * 10% (either player, priority override) using actual current/max values.
   */
  public syncMatchHealth(state: VisualGameState): HealthWarningLevel | null {
    if (this.disposed) return null;

    if (!this.healthTracker || this.healthTracker.matchId !== state.matchId) {
      const humanMax = Math.max(1, state.player.maxPlayerHealth ?? state.player.maxMorale ?? 30);
      const humanHp = state.player.playerHealth ?? state.player.morale ?? humanMax;
      const oppMax = Math.max(1, state.opponent.maxPlayerHealth ?? state.opponent.maxMorale ?? 30);
      const oppHp = state.opponent.playerHealth ?? state.opponent.morale ?? oppMax;

      this.outcomeDucked = false;
      this.healthTracker = {
        matchId: state.matchId,
        halfTriggered: false,
        criticalTriggered: false,
        lastHumanRatio: humanHp / humanMax,
        lastOpponentRatio: oppHp / oppMax,
      };
      if (this.activeScreen === 'BATTLEFIELD' && this.desiredTrackId !== 'GAMEPLAY') {
        void this.transitionToTrack('GAMEPLAY', AUDIO_FADE_CONFIG.crossfadeMs);
      }
      return null;
    }

    if (this.activeScreen !== 'BATTLEFIELD') {
      return null;
    }

    const humanMax = Math.max(1, state.player.maxPlayerHealth ?? state.player.maxMorale ?? 30);
    const humanHp = state.player.playerHealth ?? state.player.morale ?? 0;
    const oppMax = Math.max(1, state.opponent.maxPlayerHealth ?? state.opponent.maxMorale ?? 30);
    const oppHp = state.opponent.playerHealth ?? state.opponent.morale ?? 0;

    const humanRatio = humanHp / humanMax;
    const oppRatio = oppHp / oppMax;

    // Do not play new threshold warning cues once match has concluded or a player is already defeated (<= 0 HP)
    if (state.isMatchFinished || humanHp <= 0 || oppHp <= 0) {
      this.healthTracker.lastHumanRatio = humanRatio;
      this.healthTracker.lastOpponentRatio = oppRatio;
      return null;
    }

    // Priority 1: Either player crosses into <= 10% critical health (one-time per match)
    const humanCrossedCritical = this.healthTracker.lastHumanRatio > 0.1 && humanRatio <= 0.1;
    const oppCrossedCritical = this.healthTracker.lastOpponentRatio > 0.1 && oppRatio <= 0.1;
    if (!this.healthTracker.criticalTriggered && (humanCrossedCritical || oppCrossedCritical)) {
      this.healthTracker.criticalTriggered = true;
      this.healthTracker.halfTriggered = true; // Suppress lower-priority 50% warning once 10% critical fires
      this.healthTracker.lastHumanRatio = humanRatio;
      this.healthTracker.lastOpponentRatio = oppRatio;
      this.triggerHealthWarning('CRITICAL');
      return 'CRITICAL';
    }

    // Priority 2: Human player crosses into <= 50% health (one-time per match; opponent 50% ignored)
    const humanCrossedHalf = this.healthTracker.lastHumanRatio > 0.5 && humanRatio <= 0.5;
    if (!this.healthTracker.criticalTriggered && !this.healthTracker.halfTriggered && humanCrossedHalf) {
      this.healthTracker.halfTriggered = true;
      this.healthTracker.lastHumanRatio = humanRatio;
      this.healthTracker.lastOpponentRatio = oppRatio;
      this.triggerHealthWarning('HALF');
      return 'HALF';
    }

    this.healthTracker.lastHumanRatio = humanRatio;
    this.healthTracker.lastOpponentRatio = oppRatio;
    return null;
  }

  private triggerHealthWarning(level: HealthWarningLevel): void {
    const targetTrack: MusicTrackId = level === 'CRITICAL' ? 'VERY_LOW_HEALTH' : 'HALF_HEALTH';
    void this.transitionToTrack(targetTrack, AUDIO_FADE_CONFIG.warningCrossfadeMs);
    const sfxVol = this.getTargetSfxVolume();
    if (sfxVol > 0) {
      this.synth.playHealthWarningStinger(level, sfxVol * 0.7);
    }
  }

  public unlockFromUserGesture(): void {
    if (this.disposed) return;
    this.synth.unlock();
    if (!this.autoplayBlocked) return;
    this.autoplayBlocked = false;
    this.clearGestureListeners();
    if (this.desiredTrackId) {
      void this.transitionToTrack(this.desiredTrackId, AUDIO_FADE_CONFIG.menuFadeInMs);
    }
    this.notifyListeners();
  }

  private ensureGestureListeners(): void {
    if (this.gestureCleanup || this.disposed) return;
    this.gestureCleanup = this.deps.addGestureListeners(() => {
      this.unlockFromUserGesture();
    });
  }

  private clearGestureListeners(): void {
    if (this.gestureCleanup) {
      this.gestureCleanup();
      this.gestureCleanup = null;
    }
  }

  private getOrCreateTrack(trackId: MusicTrackId): AudioElementLike | null {
    let existing = this.tracks.get(trackId);
    if (!existing) {
      const created = this.deps.createAudioElement(AUDIO_TRACK_PATHS[trackId]);
      if (!created) return null;
      created.loop = true;
      created.volume = 0;
      created.muted = this.settings.masterMuted;
      this.tracks.set(trackId, created);
      existing = created;
    }
    existing.loop = true;
    return existing;
  }

  private cancelActiveFade(): void {
    if (this.currentFade) {
      this.deps.clearIntervalFn(this.currentFade.timerId);
      this.currentFade = null;
    }
  }

  private async safePlayElement(el: AudioElementLike): Promise<boolean> {
    try {
      const result = el.play();
      if (result && typeof (result as Promise<void>).then === 'function') {
        await result;
      }
      return true;
    } catch {
      return false;
    }
  }

  public async transitionToTrack(targetTrackId: MusicTrackId, durationMs: number): Promise<boolean> {
    if (this.disposed) return false;
    this.desiredTrackId = targetTrackId;

    const targetEl = this.getOrCreateTrack(targetTrackId);
    if (!targetEl) return false;

    const targetVolume = this.getTargetMusicVolume();

    // Already cleanly playing this exact track without an active transition
    if (this.activeTrackId === targetTrackId && !targetEl.paused && !this.currentFade) {
      targetEl.muted = this.settings.masterMuted;
      targetEl.volume = targetVolume;
      return true;
    }

    const gen = ++this.transitionGeneration;
    this.cancelActiveFade();

    // Ensure every non-target track other than the current outgoing track is paused at 0
    this.tracks.forEach((el, id) => {
      if (id !== targetTrackId && id !== this.activeTrackId) {
        el.pause();
        el.volume = 0;
      }
    });

    const outgoingId = this.activeTrackId !== targetTrackId ? this.activeTrackId : null;
    const outgoingEl = outgoingId ? this.tracks.get(outgoingId) ?? null : null;

    targetEl.muted = this.settings.masterMuted;
    if (targetEl.paused) {
      targetEl.volume = 0;
      const started = await this.safePlayElement(targetEl);
      if (gen !== this.transitionGeneration || this.disposed) {
        // Another transition superseded this one while play() was resolving
        if (this.desiredTrackId !== targetTrackId) {
          targetEl.pause();
          targetEl.volume = 0;
        }
        return false;
      }
      if (!started) {
        // Browser autoplay blocked: wait cleanly for first user interaction without marking active
        targetEl.volume = 0;
        if (!this.autoplayBlocked) {
          this.autoplayBlocked = true;
          this.ensureGestureListeners();
          this.notifyListeners();
        }
        return false;
      }
    }

    if (this.autoplayBlocked) {
      this.autoplayBlocked = false;
      this.clearGestureListeners();
      this.notifyListeners();
    }

    const startTargetVol = targetEl.volume;
    const startOutgoingVol = outgoingEl ? outgoingEl.volume : 0;
    const steps = Math.max(1, Math.round(Math.max(0, durationMs) / AUDIO_FADE_CONFIG.tickMs));
    let step = 0;

    if (steps <= 1 || durationMs <= 0) {
      targetEl.volume = targetVolume;
      if (outgoingEl) {
        outgoingEl.volume = 0;
        outgoingEl.pause();
      }
      this.activeTrackId = targetTrackId;
      return true;
    }

    this.activeTrackId = targetTrackId;

    const timerId = this.deps.setIntervalFn(() => {
      if (gen !== this.transitionGeneration || this.disposed) {
        this.cancelActiveFade();
        return;
      }

      step += 1;
      const progress = Math.min(1, step / steps);
      // Equal-power / smoothstep-like easing curve to avoid perceived middle dip
      const easedIn = progress * (2 - progress);
      const easedOut = 1 - easedIn;

      targetEl.muted = this.settings.masterMuted;
      targetEl.volume = Math.max(0, Math.min(1, startTargetVol + (this.getTargetMusicVolume() - startTargetVol) * easedIn));

      if (outgoingEl) {
        outgoingEl.volume = Math.max(0, Math.min(1, startOutgoingVol * easedOut));
      }

      if (progress >= 1) {
        this.cancelActiveFade();
        targetEl.volume = this.getTargetMusicVolume();
        this.tracks.forEach((el, id) => {
          if (id !== targetTrackId) {
            el.volume = 0;
            el.pause();
          }
        });
      }
    }, AUDIO_FADE_CONFIG.tickMs);

    this.currentFade = { timerId, generation: gen };
    return true;
  }

  public async fadeOutAll(durationMs: number = AUDIO_FADE_CONFIG.fadeOutMs): Promise<void> {
    if (this.disposed) return;
    this.desiredTrackId = null;
    const gen = ++this.transitionGeneration;
    this.cancelActiveFade();

    const playingEntries: Array<{ el: AudioElementLike; startVol: number }> = [];
    this.tracks.forEach((el) => {
      if (!el.paused || el.volume > 0) {
        playingEntries.push({ el, startVol: el.volume });
      }
    });

    if (playingEntries.length === 0 || durationMs <= 0) {
      this.tracks.forEach((el) => {
        el.volume = 0;
        el.pause();
      });
      this.activeTrackId = null;
      return;
    }

    const steps = Math.max(1, Math.round(durationMs / AUDIO_FADE_CONFIG.tickMs));
    let step = 0;
    const timerId = this.deps.setIntervalFn(() => {
      if (gen !== this.transitionGeneration || this.disposed) {
        this.cancelActiveFade();
        return;
      }
      step += 1;
      const progress = Math.min(1, step / steps);
      for (const item of playingEntries) {
        item.el.volume = Math.max(0, Math.min(1, item.startVol * (1 - progress)));
      }
      if (progress >= 1) {
        this.cancelActiveFade();
        this.tracks.forEach((el) => {
          el.volume = 0;
          el.pause();
        });
        this.activeTrackId = null;
      }
    }, AUDIO_FADE_CONFIG.tickMs);

    this.currentFade = { timerId, generation: gen };
  }

  private shouldPlaySfx(dedupeKey?: string): number {
    if (this.disposed) return 0;
    const vol = this.getTargetSfxVolume();
    if (vol <= 0) return 0;

    if (dedupeKey) {
      const now = this.deps.nowFn();
      const last = this.sfxLastPlayedAt.get(dedupeKey);
      if (last !== undefined && now - last < AUDIO_FADE_CONFIG.sfxDedupeWindowMs) {
        return 0;
      }
      this.sfxLastPlayedAt.set(dedupeKey, now);
    }
    return vol;
  }

  private playLibrarySpecWithFallback(
    spec: SfxPlaybackSpec,
    vol: number,
    fallbackFn: () => void,
    fullLength = false
  ): boolean {
    this.lastPlayedSfxSpec = spec;
    if (this.sfxEngineMode === 'SYNTH_V1') {
      fallbackFn();
      return true;
    }
    this.libraryPlayer.prewarmCoreAssets();
    const ok = this.libraryPlayer.playSpec(spec, vol, fallbackFn, fullLength);
    return ok || true;
  }

  public playCardLanding(
    shiftCost: number,
    logicalKey?: string,
    cardCtx?: CardSfxContext
  ): ShiftWeightTier | null {
    const key = logicalKey ? `land:${logicalKey}` : undefined;
    const vol = this.shouldPlaySfx(key);
    if (vol <= 0) return null;

    const spec = cardCtx
      ? resolveSfxForCard({ ...cardCtx, shiftCost: cardCtx.shiftCost ?? shiftCost })
      : resolveShiftDeploySpec(shiftCost);

    this.playLibrarySpecWithFallback(spec, vol, () => {
      this.synth.playCardLanding(shiftCost, vol);
    });
    return getShiftWeightTier(shiftCost);
  }

  public playAttack(
    phase: AttackSfxPhase,
    logicalKey?: string,
    options?: { heavy?: boolean }
  ): boolean {
    const key = logicalKey ? `atk:${phase}:${logicalKey}` : undefined;
    const vol = this.shouldPlaySfx(key);
    if (vol <= 0) return false;

    const eventId: SfxEventId =
      phase === 'INITIATE'
        ? options?.heavy
          ? 'ATTACK_INITIATE_HEAVY'
          : 'ATTACK_INITIATE'
        : options?.heavy
          ? 'ATTACK_IMPACT_HEAVY'
          : 'ATTACK_IMPACT';
    const spec = resolveSfxForEvent(eventId);
    return this.playLibrarySpecWithFallback(spec, vol, () => {
      this.synth.playAttack(phase, vol);
    });
  }

  public playIncident(logicalKey?: string, cardCtx?: CardSfxContext): boolean {
    const key = logicalKey ? `inc:${logicalKey}` : undefined;
    const vol = this.shouldPlaySfx(key);
    if (vol <= 0) return false;

    const spec = cardCtx
      ? resolveSfxForCard({ ...cardCtx, cardType: 'INCIDENT' })
      : resolveSfxForEvent('INCIDENT_PLAY');
    return this.playLibrarySpecWithFallback(spec, vol, () => {
      this.synth.playIncident(vol);
    });
  }

  public playPolicy(logicalKey?: string, cardCtx?: CardSfxContext): boolean {
    const key = logicalKey ? `pol:${logicalKey}` : undefined;
    const vol = this.shouldPlaySfx(key);
    if (vol <= 0) return false;

    const spec = cardCtx
      ? resolveSfxForCard({ ...cardCtx, cardType: 'POLICY' })
      : resolveSfxForEvent('POLICY_PLAY');
    return this.playLibrarySpecWithFallback(spec, vol, () => {
      this.synth.playPolicy(vol);
    });
  }

  public playEquipmentAttach(logicalKey?: string, cardCtx?: CardSfxContext): boolean {
    const key = logicalKey ? `eq:${logicalKey}` : undefined;
    const vol = this.shouldPlaySfx(key);
    if (vol <= 0) return false;

    const spec = cardCtx
      ? resolveSfxForCard({ ...cardCtx, cardType: 'EQUIPMENT' })
      : resolveSfxForEvent('EQUIPMENT_ATTACH');
    return this.playLibrarySpecWithFallback(spec, vol, () => {
      this.synth.playEquipmentAttach(vol);
    });
  }

  public playDirectStrike(logicalKey?: string): boolean {
    const key = logicalKey ? `ds:${logicalKey}` : undefined;
    const vol = this.shouldPlaySfx(key);
    if (vol <= 0) return false;

    const spec = resolveSfxForEvent('DIRECT_STRIKE');
    return this.playLibrarySpecWithFallback(spec, vol, () => {
      this.synth.playDirectStrike(vol);
    });
  }

  public playEventSfx(eventId: SfxEventId, logicalKey?: string): SfxPlaybackSpec | null {
    const key = logicalKey ? `evt:${eventId}:${logicalKey}` : undefined;
    const vol = this.shouldPlaySfx(key);
    if (vol <= 0) return null;

    const spec = resolveSfxForEvent(eventId);
    this.playLibrarySpecWithFallback(spec, vol, () => {
      if (eventId === 'POLICY_PLAY') this.synth.playPolicy(vol);
      else if (eventId === 'EQUIPMENT_ATTACH' || eventId === 'EQUIPMENT_DESTROY') this.synth.playEquipmentAttach(vol);
      else if (eventId === 'DIRECT_STRIKE') this.synth.playDirectStrike(vol);
      else if (eventId === 'ATTACK_INITIATE' || eventId === 'ATTACK_INITIATE_HEAVY') this.synth.playAttack('INITIATE', vol);
      else if (eventId === 'ATTACK_IMPACT' || eventId === 'ATTACK_IMPACT_HEAVY' || eventId === 'SHIELD_BLOCK') this.synth.playAttack('IMPACT', vol);
      else if (eventId === 'CARD_DEPLOY_LIGHT') this.synth.playCardLanding(2, vol);
      else if (eventId === 'CARD_DEPLOY_MEDIUM') this.synth.playCardLanding(5, vol);
      else if (eventId === 'CARD_DEPLOY_HEAVY' || eventId === 'SUPERVISOR_DEPLOY') this.synth.playCardLanding(8, vol);
      else if (eventId === 'CARD_DEPLOY_SIGNATURE') this.synth.playCardLanding(10, vol);
      else this.synth.playIncident(vol);
    });
    return spec;
  }

  public playCardAction(card: CardSfxContext, logicalKey?: string): SfxPlaybackSpec | null {
    const key = logicalKey ? `card:${logicalKey}` : undefined;
    const vol = this.shouldPlaySfx(key);
    if (vol <= 0) return null;

    const spec = resolveSfxForCard(card);
    this.playLibrarySpecWithFallback(spec, vol, () => {
      if (card.cardType === 'EQUIPMENT') this.synth.playEquipmentAttach(vol);
      else if (card.cardType === 'POLICY') this.synth.playPolicy(vol);
      else if (card.cardType === 'INCIDENT') this.synth.playIncident(vol);
      else this.synth.playCardLanding(card.shiftCost ?? 2, vol);
    });
    return spec;
  }

  public playAbilityCue(
    abilityId?: string | null,
    abilityNameOrText?: string | null,
    logicalKey?: string
  ): SfxPlaybackSpec | null {
    const spec = resolveSfxForAbility(abilityId, abilityNameOrText);
    if (!spec) return null;
    const key = logicalKey ? `ab:${logicalKey}` : undefined;
    const vol = this.shouldPlaySfx(key);
    if (vol <= 0) return null;

    this.playLibrarySpecWithFallback(spec, vol, () => {
      this.synth.playIncident(vol * 0.7);
    });
    return spec;
  }

  public playCharacterDefeat(logicalKey?: string): boolean {
    return this.playEventSfx('CHARACTER_DEFEAT', logicalKey) !== null;
  }

  public playHeal(logicalKey?: string): boolean {
    return this.playEventSfx('HEAL', logicalKey) !== null;
  }

  public playShieldBlock(logicalKey?: string): boolean {
    return this.playEventSfx('SHIELD_BLOCK', logicalKey) !== null;
  }

  public playShieldApply(logicalKey?: string): boolean {
    return this.playEventSfx('SHIELD_APPLY', logicalKey) !== null;
  }

  public playBuff(logicalKey?: string): boolean {
    return this.playEventSfx('BUFF', logicalKey) !== null;
  }

  public playDebuff(logicalKey?: string): boolean {
    return this.playEventSfx('DEBUFF', logicalKey) !== null;
  }

  public playEquipmentDestroy(logicalKey?: string): boolean {
    return this.playEventSfx('EQUIPMENT_DESTROY', logicalKey) !== null;
  }

  public playTurnStart(logicalKey?: string): boolean {
    return this.playEventSfx('TURN_START', logicalKey) !== null;
  }

  public playMatchOutcome(outcome: 'VICTORY' | 'DEFEAT', logicalKey?: string): boolean {
    return this.playEventSfx(outcome === 'VICTORY' ? 'MATCH_VICTORY' : 'MATCH_DEFEAT', logicalKey) !== null;
  }

  /**
   * Direct audition of any of the 29 raw WAV assets in the library (used by ?audio-audition=1).
   */
  public playLibraryAssetDirect(
    assetId: string,
    opts?: { fullLength?: boolean }
  ): SfxPlaybackSpec | null {
    const asset = getLibraryAssetById(assetId);
    if (!asset) return null;
    const vol = this.shouldPlaySfx();
    if (vol <= 0) return null;

    const spec: SfxPlaybackSpec = {
      soundId: `direct_${asset.assetId}`,
      assetId: asset.assetId,
      assetPath: asset.assetPath,
      filename: asset.filename,
      descriptiveName: asset.descriptiveName,
      eventId: 'INCIDENT_PLAY',
      gain: 0.78,
      playbackRate: 1.0,
      offsetSec: 0,
      maxDurationSec: opts?.fullLength ? asset.durationSec : Math.min(asset.durationSec, 4.0),
      fadeOutSec: 0.25,
      reason: 'Direct library asset audition',
    };
    this.lastPlayedSfxSpec = spec;
    this.libraryPlayer.playSpec(spec, vol, undefined, opts?.fullLength ?? true);
    return spec;
  }

  /**
   * Plays a restrained metallic impact cue during the cinematic opening title reveal
   * using an existing approved library asset, failing silently if autoplay is blocked.
   */
  public playOpeningTitleImpact(): boolean {
    try {
      const vol = this.shouldPlaySfx('opening-title-impact');
      if (vol <= 0 || this.sfxEngineMode === 'SYNTH_V1') return false;
      const ctx = this.getOrCreateLibraryAudioContext(this.customAudioContextFactory);
      if (!ctx || ctx.state === 'suspended') return false;
      const asset = getLibraryAssetById('mecha_illidan_impact');
      if (!asset) return false;

      const spec: SfxPlaybackSpec = {
        soundId: 'opening_title_impact',
        assetId: asset.assetId,
        assetPath: asset.assetPath,
        filename: asset.filename,
        descriptiveName: asset.descriptiveName,
        eventId: 'CARD_DEPLOY_SIGNATURE',
        gain: 0.36,
        playbackRate: 0.92,
        offsetSec: 0,
        maxDurationSec: 2.2,
        fadeOutSec: 0.6,
        reason: 'Cinematic opening title logo impact cue',
      };
      this.lastPlayedSfxSpec = spec;
      return this.libraryPlayer.playSpec(spec, vol, undefined, false);
    } catch {
      return false;
    }
  }

  public resetMatchHealthTracker(): void {
    this.healthTracker = null;
    this.outcomeDucked = false;
  }

  public revive(): void {
    this.disposed = false;
    this.libraryPlayer.revive();
  }

  public dispose(): void {
    this.disposed = true;
    ++this.transitionGeneration;
    this.cancelActiveFade();
    this.clearGestureListeners();
    this.tracks.forEach((el) => {
      el.volume = 0;
      el.pause();
    });
    this.tracks.clear();
    this.synth.dispose();
    this.libraryPlayer.dispose();
    if (
      this.sharedAudioCtx &&
      this.sharedAudioCtx.state !== 'closed' &&
      typeof this.sharedAudioCtx.close === 'function'
    ) {
      void this.sharedAudioCtx.close().catch(() => {});
    }
    this.sharedAudioCtx = null;
    this.outcomeDucked = false;
    this.activeTrackId = null;
    this.desiredTrackId = null;
    this.healthTracker = null;
    this.lastPlayedSfxSpec = null;
    this.sfxLastPlayedAt.clear();
    this.stateListeners = [];
  }
}

export const audioManager = new AudioManager();
