/**
 * Sound Library Sample Player (SFX Version 2)
 *
 * Loads, caches, and plays downloaded `.wav` sound effects from
 * `public/assets/audio/effect/` via the Web Audio API with:
 * - Lazy buffer decoding + in-flight deduplication
 * - Offset trimming (skips leading silence without altering source files)
 * - Clean duration clamping & smooth fade-out envelopes (no clicks)
 * - Protective master DynamicsCompressor bus + voice cap (prevents clipping/overload)
 * - Safe failure caching so missing/corrupt assets fall back cleanly to Version 1 synth
 */

import { resolvePublicAssetUrl } from '../utils/publicAssetUrl';
import { SfxPlaybackSpec } from './sfxRegistry';

export interface LibraryPlayerDependencies {
  getAudioContext: () => AudioContext | null;
  fetchArrayBuffer?: (url: string) => Promise<ArrayBuffer | null>;
  nowFn?: () => number;
}

interface ActiveVoice {
  source: AudioBufferSourceNode;
  gain: GainNode;
  startedAt: number;
}

const MAX_CONCURRENT_VOICES = 8;

const CORE_PREWARM_PATHS: readonly string[] = [
  '/assets/audio/effect/AV_AllianceArrows_Impact.wav',
  '/assets/audio/effect/AV_HordeArrows_Impact.wav',
  '/assets/audio/effect/AV_Ballista_Launch.wav',
  '/assets/audio/effect/AV_BallistaBolt_Launch_1.wav',
  '/assets/audio/effect/RockElemental_Underlay_Attack.wav',
  '/assets/audio/effect/HeroSkin_MechaIllidan_10l_SocketIn_FX_Impact_Sound.wav',
];

export class SfxLibraryPlayer {
  private deps: LibraryPlayerDependencies;
  private bufferCache: Map<string, AudioBuffer> = new Map();
  private pendingLoads: Map<string, Promise<AudioBuffer | null>> = new Map();
  private failedPaths: Set<string> = new Set();
  private activeVoices: ActiveVoice[] = [];
  private masterBus: AudioNode | null = null;
  private masterBusCtx: AudioContext | null = null;
  private prewarmed = false;
  private disposed = false;

  constructor(deps: LibraryPlayerDependencies) {
    this.deps = deps;
  }

  private getNow(): number {
    return this.deps.nowFn ? this.deps.nowFn() : Date.now();
  }

  private getMasterBus(ctx: AudioContext): AudioNode {
    if (this.masterBus && this.masterBusCtx === ctx) {
      return this.masterBus;
    }
    this.masterBusCtx = ctx;
    try {
      if (typeof ctx.createDynamicsCompressor === 'function') {
        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -6;
        comp.knee.value = 12;
        comp.ratio.value = 4;
        comp.attack.value = 0.005;
        comp.release.value = 0.14;
        comp.connect(ctx.destination);
        this.masterBus = comp;
        return comp;
      }
    } catch {
      // Fallback to direct destination
    }
    this.masterBus = ctx.destination;
    return ctx.destination;
  }

  private async fetchBuffer(url: string): Promise<ArrayBuffer | null> {
    if (this.deps.fetchArrayBuffer) {
      return this.deps.fetchArrayBuffer(url);
    }
    if (typeof fetch !== 'function') {
      return null;
    }
    try {
      const res = await fetch(resolvePublicAssetUrl(url));
      if (!res.ok) return null;
      return await res.arrayBuffer();
    } catch {
      return null;
    }
  }

  public isAssetFailed(assetPath: string): boolean {
    return this.failedPaths.has(assetPath);
  }

  public isAssetCached(assetPath: string): boolean {
    return this.bufferCache.has(assetPath);
  }

  public async loadBuffer(assetPath: string): Promise<AudioBuffer | null> {
    if (this.disposed) return null;
    const cached = this.bufferCache.get(assetPath);
    if (cached) return cached;
    if (this.failedPaths.has(assetPath)) return null;

    const inflight = this.pendingLoads.get(assetPath);
    if (inflight) return inflight;

    const ctx = this.deps.getAudioContext();
    if (!ctx || typeof ctx.decodeAudioData !== 'function') {
      return null;
    }

    const promise = (async () => {
      try {
        const raw = await this.fetchBuffer(assetPath);
        if (!raw || raw.byteLength === 0 || this.disposed) {
          this.failedPaths.add(assetPath);
          return null;
        }
        const decoded = await ctx.decodeAudioData(raw.slice(0));
        if (!decoded || this.disposed) {
          this.failedPaths.add(assetPath);
          return null;
        }
        this.bufferCache.set(assetPath, decoded);
        return decoded;
      } catch {
        this.failedPaths.add(assetPath);
        return null;
      } finally {
        this.pendingLoads.delete(assetPath);
      }
    })();

    this.pendingLoads.set(assetPath, promise);
    return promise;
  }

  public prewarmCoreAssets(): void {
    if (this.prewarmed || this.disposed) return;
    if (typeof fetch !== 'function' && !this.deps.fetchArrayBuffer) return;
    const ctx = this.deps.getAudioContext();
    if (!ctx || typeof ctx.decodeAudioData !== 'function') return;
    this.prewarmed = true;
    for (const path of CORE_PREWARM_PATHS) {
      void this.loadBuffer(path);
    }
  }

  private scheduleBufferPlayback(
    ctx: AudioContext,
    buffer: AudioBuffer,
    spec: SfxPlaybackSpec,
    masterSfxVolume: number,
    fullLength = false
  ): boolean {
    if (this.disposed || masterSfxVolume <= 0) return false;
    if (typeof ctx.createBufferSource !== 'function' || typeof ctx.createGain !== 'function') {
      return false;
    }

    try {
      if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
        void ctx.resume().catch(() => {});
      }

      // Cap concurrent voices to prevent audio overload
      while (this.activeVoices.length >= MAX_CONCURRENT_VOICES) {
        const oldest = this.activeVoices.shift();
        if (oldest) {
          try {
            oldest.gain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.015);
            oldest.source.stop(ctx.currentTime + 0.05);
          } catch {
            // Ignore already-stopped source
          }
        }
      }

      const source = ctx.createBufferSource();
      source.buffer = buffer;
      const rate = Math.max(0.5, Math.min(2.0, fullLength ? 1.0 : spec.playbackRate));
      if (source.playbackRate) {
        source.playbackRate.value = rate;
      }

      const gainNode = ctx.createGain();
      const targetGain = Math.max(0.001, Math.min(1.0, (fullLength ? 0.8 : spec.gain) * masterSfxVolume));
      const now = ctx.currentTime;

      const offset = fullLength ? 0 : Math.min(Math.max(0, spec.offsetSec), Math.max(0, buffer.duration - 0.05));
      const availableSec = Math.max(0.05, (buffer.duration - offset) / rate);
      const playDuration = fullLength
        ? availableSec
        : Math.min(availableSec, Math.max(0.12, spec.maxDurationSec));
      const fadeOut = Math.min(playDuration * 0.45, Math.max(0.03, spec.fadeOutSec));

      // Gentle 4ms fade-in prevents sample offset clicks
      gainNode.gain.setValueAtTime(0.0001, now);
      gainNode.gain.linearRampToValueAtTime(targetGain, now + 0.004);

      if (playDuration > fadeOut + 0.02) {
        gainNode.gain.setValueAtTime(targetGain, now + playDuration - fadeOut);
      }
      gainNode.gain.exponentialRampToValueAtTime(0.0001, now + playDuration);

      source.connect(gainNode);
      gainNode.connect(this.getMasterBus(ctx));

      const voice: ActiveVoice = { source, gain: gainNode, startedAt: this.getNow() };
      this.activeVoices.push(voice);

      source.onended = () => {
        const idx = this.activeVoices.indexOf(voice);
        if (idx >= 0) this.activeVoices.splice(idx, 1);
        try {
          source.disconnect();
          gainNode.disconnect();
        } catch {
          // Ignore disconnect errors
        }
      };

      source.start(now, offset, playDuration * rate + 0.02);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Attempts to play a library SFX spec.
   * - If already decoded in cache, plays synchronously.
   * - If not yet cached and loader is available, loads & plays asynchronously (calling `onFallback` if load fails).
   * - If previously failed or no Web Audio decode support exists, calls `onFallback` synchronously and returns `false`.
   */
  public playSpec(
    spec: SfxPlaybackSpec,
    masterSfxVolume: number,
    onFallback?: () => void,
    fullLength = false
  ): boolean {
    if (this.disposed || masterSfxVolume <= 0) return false;
    if (this.failedPaths.has(spec.assetPath)) {
      onFallback?.();
      return false;
    }

    const ctx = this.deps.getAudioContext();
    if (!ctx || typeof ctx.createBufferSource !== 'function' || typeof ctx.decodeAudioData !== 'function') {
      onFallback?.();
      return false;
    }

    const cached = this.bufferCache.get(spec.assetPath);
    if (cached) {
      const ok = this.scheduleBufferPlayback(ctx, cached, spec, masterSfxVolume, fullLength);
      if (!ok) onFallback?.();
      return ok;
    }

    if (typeof fetch !== 'function' && !this.deps.fetchArrayBuffer) {
      onFallback?.();
      return false;
    }

    const requestedAt = this.getNow();
    void this.loadBuffer(spec.assetPath).then((buf) => {
      if (this.disposed) return;
      if (!buf) {
        onFallback?.();
        return;
      }
      // Play if decoded promptly (< 1.5s)
      if (this.getNow() - requestedAt <= 1500) {
        const ok = this.scheduleBufferPlayback(ctx, buf, spec, masterSfxVolume, fullLength);
        if (!ok) onFallback?.();
      }
    });

    return true;
  }

  public stopAll(): void {
    const voices = [...this.activeVoices];
    this.activeVoices = [];
    for (const v of voices) {
      try {
        v.source.stop();
        v.source.disconnect();
        v.gain.disconnect();
      } catch {
        // Ignore
      }
    }
  }

  public dispose(): void {
    this.disposed = true;
    this.stopAll();
    this.bufferCache.clear();
    this.pendingLoads.clear();
    this.failedPaths.clear();
    this.masterBus = null;
    this.masterBusCtx = null;
    this.prewarmed = false;
  }

  public revive(): void {
    this.disposed = false;
  }
}
