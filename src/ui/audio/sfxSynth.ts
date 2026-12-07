/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Layered Physical & Cinematic Web Audio SFX Synthesizer
 *
 * Replaces arcade oscillator tones with multi-layered physical textures:
 * - Pre-computed white, warm pink/brown, and granular debris noise buffers
 * - Inharmonic wooden/metallic modal resonators + warm lowpass room shaping
 * - Graduated 1–10 Shift Length landing profiles (from restrained Shift 1–2 cardstock/oak
 *   placement to signature Shift 10 battlefield crash with debris & sub-bass weight)
 * - Distinct action signatures: Attack (Launch vs Impact), Equipment (Mechanical Latch),
 *   Incident (Urgent Authorization), Policy (Institutional Brass/Gavel Decree), Direct Strike
 * - Stereo panning where supported + non-flattening -6 dBFS bus limiter for multi-SFX bursts
 */

export type ShiftWeightTier = 'LOW' | 'MEDIUM' | 'HIGH';
export type AttackSfxPhase = 'INITIATE' | 'IMPACT';
export type HealthWarningLevel = 'HALF' | 'CRITICAL';

export interface MinimalAudioParam {
  value: number;
  setValueAtTime(value: number, startTime: number): void;
  exponentialRampToValueAtTime(value: number, endTime: number): void;
  linearRampToValueAtTime(value: number, endTime: number): void;
}

export interface MinimalGainNode {
  gain: MinimalAudioParam;
  connect(dest: unknown): void;
}

export interface MinimalOscillatorNode {
  type: OscillatorType;
  frequency: MinimalAudioParam;
  connect(dest: unknown): void;
  start(when?: number): void;
  stop(when?: number): void;
}

export interface MinimalBiquadFilterNode {
  type: BiquadFilterType;
  frequency: MinimalAudioParam;
  Q?: MinimalAudioParam;
  connect(dest: unknown): void;
}

export interface MinimalDynamicsCompressorNode {
  threshold?: MinimalAudioParam;
  knee?: MinimalAudioParam;
  ratio?: MinimalAudioParam;
  attack?: MinimalAudioParam;
  release?: MinimalAudioParam;
  connect(dest: unknown): void;
}

export interface MinimalStereoPannerNode {
  pan?: MinimalAudioParam;
  connect(dest: unknown): void;
}

export interface MinimalBufferSourceNode {
  buffer: unknown;
  connect(dest: unknown): void;
  start(when?: number): void;
  stop(when?: number): void;
}

export interface MinimalAudioContext {
  currentTime: number;
  sampleRate?: number;
  state?: 'suspended' | 'running' | 'closed';
  destination: unknown;
  resume?: () => Promise<void>;
  close?: () => Promise<void>;
  createOscillator(): MinimalOscillatorNode;
  createGain(): MinimalGainNode;
  createBiquadFilter?: () => MinimalBiquadFilterNode;
  createDynamicsCompressor?: () => MinimalDynamicsCompressorNode;
  createStereoPanner?: () => MinimalStereoPannerNode;
  createBuffer?: (numOfChannels: number, length: number, sampleRate: number) => {
    getChannelData(channel: number): Float32Array;
  };
  createBufferSource?: () => MinimalBufferSourceNode;
}

export interface ShiftLandingProfile {
  shiftLevel: number; // Clamped 1..10
  tier: ShiftWeightTier;
  woodKnockHz: number;
  bodyStartHz: number;
  bodyEndHz: number;
  bodyDurationSec: number;
  bodyGain: number;
  subGain: number;
  subStartHz: number;
  subEndHz: number;
  subDurationSec: number;
  airRushGain: number;
  debrisGain: number;
  debrisDelaySec: number;
  paperTransientGain: number;
}

export const SHIFT_WEIGHT_TIER_THRESHOLDS = {
  LOW_MAX: 3,
  MEDIUM_MAX: 6,
} as const;

export function normalizeShiftLevel(shiftCost: number): number {
  if (!Number.isFinite(shiftCost)) return 2;
  return Math.max(1, Math.min(10, Math.round(shiftCost)));
}

export function getShiftWeightTier(shiftCost: number): ShiftWeightTier {
  const level = normalizeShiftLevel(shiftCost);
  if (level <= SHIFT_WEIGHT_TIER_THRESHOLDS.LOW_MAX) return 'LOW';
  if (level <= SHIFT_WEIGHT_TIER_THRESHOLDS.MEDIUM_MAX) return 'MEDIUM';
  return 'HIGH';
}

/**
 * Computes a continuous, graduated acoustic profile for Shift Length 1..10.
 * Shift 1-2 stay genuinely light and unassuming; Shift 3-6 build solid tabletop weight;
 * Shift 7-10 add air rush, sub-bass bloom, and secondary desk/debris textures.
 */
export function getShiftLandingProfile(shiftCost: number): ShiftLandingProfile {
  const level = normalizeShiftLevel(shiftCost);
  const t = (level - 1) / 9; // 0.0 (Shift 1) -> 1.0 (Shift 10)
  const tier = getShiftWeightTier(level);

  return {
    shiftLevel: level,
    tier,
    // Higher cost lowers oak/desk knock pitch & extends body resonance
    woodKnockHz: Math.round(255 - t * 145), // 255 Hz -> 110 Hz
    bodyStartHz: Math.round(165 - t * 90),  // 165 Hz -> 75 Hz
    bodyEndHz: Math.round(78 - t * 44),     // 78 Hz -> 34 Hz
    bodyDurationSec: Number((0.055 + t * 0.21).toFixed(3)), // 55ms -> 265ms
    bodyGain: Number((0.14 + t * 0.22).toFixed(3)),         // Restrained at 1-2; strong at 8-10
    subStartHz: Math.round(92 - t * 44),                    // 92 Hz -> 48 Hz
    subEndHz: Math.round(46 - t * 20),                      // 46 Hz -> 26 Hz
    subDurationSec: Number((0.08 + t * 0.28).toFixed(3)),   // 80ms -> 360ms
    subGain: level <= 2 ? 0 : Number((0.08 + ((level - 2) / 8) * 0.34).toFixed(3)),
    paperTransientGain: Number((0.15 - t * 0.05).toFixed(3)),
    airRushGain: level >= 7 ? Number((((level - 6) / 4) * 0.16).toFixed(3)) : 0,
    debrisGain: level >= 6 ? Number((((level - 5) / 5) * 0.22).toFixed(3)) : 0,
    debrisDelaySec: level >= 9 ? 0.042 : 0.025,
  };
}

interface NoiseBank {
  white: unknown;
  warm: unknown;
  debris: unknown;
}

export class SfxSynth {
  private ctx: MinimalAudioContext | null = null;
  private contextFactory: () => MinimalAudioContext | null;
  private noiseBank: NoiseBank | null = null;
  private masterOutput: unknown = null;

  constructor(contextFactory?: () => MinimalAudioContext | null) {
    this.contextFactory =
      contextFactory ??
      (() => {
        if (typeof window === 'undefined') return null;
        const Ctor = (window as unknown as {
          AudioContext?: new () => MinimalAudioContext;
          webkitAudioContext?: new () => MinimalAudioContext;
        }).AudioContext ||
          (window as unknown as { webkitAudioContext?: new () => MinimalAudioContext }).webkitAudioContext;
        if (!Ctor) return null;
        try {
          return new Ctor();
        } catch {
          return null;
        }
      });
  }

  public unlock(): void {
    const ctx = this.ensureContext();
    if (ctx && ctx.state === 'suspended' && typeof ctx.resume === 'function') {
      void Promise.resolve(ctx.resume()).catch(() => {
        // Ignore autoplay restrictions before user gesture completes
      });
    }
  }

  public dispose(): void {
    if (this.ctx && typeof this.ctx.close === 'function' && this.ctx.state !== 'closed') {
      void Promise.resolve(this.ctx.close()).catch(() => {});
    }
    this.ctx = null;
    this.noiseBank = null;
    this.masterOutput = null;
  }

  public hasContext(): boolean {
    return this.ctx !== null;
  }

  private ensureContext(): MinimalAudioContext | null {
    if (!this.ctx || this.ctx.state === 'closed') {
      this.ctx = this.contextFactory();
      this.noiseBank = null;
      this.masterOutput = null;
    }
    if (this.ctx && this.ctx.state === 'suspended' && typeof this.ctx.resume === 'function') {
      void Promise.resolve(this.ctx.resume()).catch(() => {});
    }
    return this.ctx;
  }

  /**
   * Gentle -6 dBFS bus limiter: preserves full dynamic separation between
   * Shift 1-2 placements and Shift 8-10 crashes while catching multi-SFX burst peaks.
   */
  private getMasterOutput(ctx: MinimalAudioContext): unknown {
    if (this.masterOutput) return this.masterOutput;
    if (typeof ctx.createDynamicsCompressor === 'function') {
      try {
        const comp = ctx.createDynamicsCompressor();
        const now = ctx.currentTime;
        comp.threshold?.setValueAtTime(-6, now);
        comp.knee?.setValueAtTime(14, now);
        comp.ratio?.setValueAtTime(3.5, now);
        comp.attack?.setValueAtTime(0.008, now);
        comp.release?.setValueAtTime(0.14, now);
        comp.connect(ctx.destination);
        this.masterOutput = comp;
        return comp;
      } catch {
        // Fall back to direct destination
      }
    }
    this.masterOutput = ctx.destination;
    return this.masterOutput;
  }

  private getNoiseBank(ctx: MinimalAudioContext): NoiseBank | null {
    if (this.noiseBank) return this.noiseBank;
    if (typeof ctx.createBuffer !== 'function') return null;

    const sampleRate = ctx.sampleRate || 44100;
    const length = Math.floor(sampleRate * 0.6);

    const whiteBuf = ctx.createBuffer(1, length, sampleRate);
    const white = whiteBuf.getChannelData(0);
    for (let i = 0; i < length; i++) {
      white[i] = Math.random() * 2 - 1;
    }

    // Warm 1/f-weighted noise for organic wood air, cloth, and sub thumps
    const warmBuf = ctx.createBuffer(1, length, sampleRate);
    const warm = warmBuf.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < length; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + w * 0.099046;
      b1 = 0.96300 * b1 + w * 0.296516;
      b2 = 0.57000 * b2 + w * 1.052691;
      warm[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + w * 0.1848) * 0.22));
    }

    // Sparse granular micro-impacts for wood/stone/desk rattle textures
    const debrisBuf = ctx.createBuffer(1, length, sampleRate);
    const debris = debrisBuf.getChannelData(0);
    let env = 0;
    for (let i = 0; i < length; i++) {
      if (Math.random() < 0.009) {
        env = (Math.random() * 0.7 + 0.3) * (Math.random() < 0.5 ? 1 : -1);
      }
      debris[i] = env;
      env *= 0.965;
    }

    this.noiseBank = { white: whiteBuf, warm: warmBuf, debris: debrisBuf };
    return this.noiseBank;
  }

  private connectWithPan(ctx: MinimalAudioContext, sourceNode: { connect(dest: unknown): void }, panValue?: number): void {
    const master = this.getMasterOutput(ctx);
    if (panValue !== undefined && panValue !== 0 && typeof ctx.createStereoPanner === 'function') {
      try {
        const panner = ctx.createStereoPanner();
        panner.pan?.setValueAtTime(Math.max(-0.85, Math.min(0.85, panValue)), ctx.currentTime);
        sourceNode.connect(panner);
        panner.connect(master);
        return;
      } catch {
        // Fall through to centered master
      }
    }
    sourceNode.connect(master);
  }

  private scheduleTone(
    ctx: MinimalAudioContext,
    options: {
      type: OscillatorType;
      startFreq: number;
      endFreq: number;
      durationSec: number;
      gainPeak: number;
      attackSec?: number;
      startOffsetSec?: number;
      filterHz?: number;
      filterQ?: number;
      pan?: number;
    }
  ): void {
    const now = ctx.currentTime + (options.startOffsetSec ?? 0);
    const dur = Math.max(0.025, options.durationSec);
    const peak = Math.max(0.002, Math.min(0.62, options.gainPeak));
    const attack = Math.max(0.003, Math.min(dur * 0.45, options.attackSec ?? 0.006));

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = options.type;
    osc.frequency.setValueAtTime(Math.max(22, options.startFreq), now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(22, options.endFreq), now + dur);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    if (options.filterHz && typeof ctx.createBiquadFilter === 'function') {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(options.filterHz, now);
      if (options.filterQ) {
        filter.Q?.setValueAtTime(options.filterQ, now);
      }
      osc.connect(filter);
      filter.connect(gain);
    } else {
      osc.connect(gain);
    }

    this.connectWithPan(ctx, gain, options.pan);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  private scheduleNoiseLayer(
    ctx: MinimalAudioContext,
    options: {
      texture: 'white' | 'warm' | 'debris';
      durationSec: number;
      gainPeak: number;
      filterType: BiquadFilterType;
      startFreq: number;
      endFreq: number;
      q?: number;
      attackSec?: number;
      startOffsetSec?: number;
      pan?: number;
    }
  ): void {
    if (typeof ctx.createBufferSource !== 'function' || typeof ctx.createBiquadFilter !== 'function') {
      return;
    }
    const bank = this.getNoiseBank(ctx);
    if (!bank) return;

    const now = ctx.currentTime + (options.startOffsetSec ?? 0);
    const dur = Math.max(0.02, options.durationSec);
    const peak = Math.max(0.002, Math.min(0.55, options.gainPeak));
    const attack = Math.max(0.003, Math.min(dur * 0.45, options.attackSec ?? 0.007));

    const src = ctx.createBufferSource();
    src.buffer = bank[options.texture];

    const filter = ctx.createBiquadFilter();
    filter.type = options.filterType;
    filter.frequency.setValueAtTime(Math.max(35, options.startFreq), now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(35, options.endFreq), now + dur);
    if (options.q) {
      filter.Q?.setValueAtTime(options.q, now);
    }

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    src.connect(filter);
    filter.connect(gain);
    this.connectWithPan(ctx, gain, options.pan);
    src.start(now);
    src.stop(now + dur + 0.02);
  }

  /**
   * Graduated Shift Length 1–10 Card Landing:
   * Combines cardstock placement, resonant oak-desk modal knock, warm sub weight,
   * and (for Shift 6–10) air displacement + secondary desk/debris settling.
   */
  public playCardLanding(shiftCost: number, volume: number): ShiftWeightTier | null {
    if (volume <= 0) return null;
    const profile = getShiftLandingProfile(shiftCost);
    const ctx = this.ensureContext();
    if (!ctx) return profile.tier;
    const v = Math.max(0, Math.min(1, volume));
    const s = profile.shiftLevel;

    // 1. Optional pre-impact air displacement for heavy Shift 7-10 arrivals
    if (profile.airRushGain > 0) {
      this.scheduleNoiseLayer(ctx, {
        texture: 'warm',
        durationSec: 0.065,
        gainPeak: profile.airRushGain * v,
        filterType: 'bandpass',
        startFreq: 240,
        endFreq: 780,
        q: 1.1,
        attackSec: 0.025,
      });
    }

    const impactDelay = s >= 8 ? 0.022 : 0;

    // 2. Physical cardstock/wood transient contact
    this.scheduleNoiseLayer(ctx, {
      texture: 'white',
      durationSec: 0.028 + s * 0.004,
      gainPeak: profile.paperTransientGain * v,
      filterType: 'bandpass',
      startFreq: Math.max(700, 2600 - s * 160),
      endFreq: Math.max(320, 1100 - s * 70),
      q: 1.4,
      attackSec: 0.003,
      startOffsetSec: impactDelay,
    });

    // 3. Wooden desk modal resonance (two tightly damped wood modes)
    this.scheduleTone(ctx, {
      type: 'sine',
      startFreq: profile.woodKnockHz,
      endFreq: Math.max(48, profile.woodKnockHz * 0.56),
      durationSec: 0.042 + s * 0.008,
      gainPeak: (0.11 + (s / 10) * 0.14) * v,
      attackSec: 0.003,
      startOffsetSec: impactDelay,
      pan: -0.08,
    });
    this.scheduleTone(ctx, {
      type: 'triangle',
      startFreq: Math.round(profile.woodKnockHz * 1.58),
      endFreq: Math.round(profile.woodKnockHz * 1.08),
      durationSec: 0.032 + s * 0.004,
      gainPeak: (0.06 + (s / 10) * 0.08) * v,
      filterHz: 1100,
      attackSec: 0.003,
      startOffsetSec: impactDelay,
      pan: 0.08,
    });

    // 4. Warm desk body thump (all costs, deepens from 1 -> 10)
    this.scheduleTone(ctx, {
      type: 'sine',
      startFreq: profile.bodyStartHz,
      endFreq: profile.bodyEndHz,
      durationSec: profile.bodyDurationSec,
      gainPeak: profile.bodyGain * v,
      attackSec: 0.005,
      startOffsetSec: impactDelay,
    });

    // 5. Controlled sub-bass weight & warm low-end bloom (Shift 3..10)
    if (profile.subGain > 0) {
      this.scheduleTone(ctx, {
        type: 'sine',
        startFreq: profile.subStartHz,
        endFreq: profile.subEndHz,
        durationSec: profile.subDurationSec,
        gainPeak: profile.subGain * v,
        attackSec: 0.007,
        startOffsetSec: impactDelay,
      });
      this.scheduleNoiseLayer(ctx, {
        texture: 'warm',
        durationSec: profile.subDurationSec * 0.72,
        gainPeak: profile.subGain * 0.55 * v,
        filterType: 'lowpass',
        startFreq: 340 - s * 14,
        endFreq: 95,
        attackSec: 0.006,
        startOffsetSec: impactDelay,
      });
    }

    // 6. Secondary desk / gear rattle & signature crash tail (Shift 6..10)
    if (profile.debrisGain > 0) {
      this.scheduleNoiseLayer(ctx, {
        texture: 'debris',
        durationSec: 0.14 + (s - 6) * 0.045,
        gainPeak: profile.debrisGain * v,
        filterType: 'bandpass',
        startFreq: 980 - (s - 6) * 110,
        endFreq: 320,
        q: 0.9,
        attackSec: 0.012,
        startOffsetSec: impactDelay + profile.debrisDelaySec,
        pan: 0.16,
      });
      if (s >= 9) {
        // Secondary oak-chassis settle thud for signature Shift 9-10 landings
        this.scheduleTone(ctx, {
          type: 'sine',
          startFreq: s === 10 ? 74 : 82,
          endFreq: 30,
          durationSec: s === 10 ? 0.28 : 0.21,
          gainPeak: (s === 10 ? 0.24 : 0.16) * v,
          attackSec: 0.014,
          startOffsetSec: impactDelay + 0.055,
          pan: -0.14,
        });
      }
    }

    return profile.tier;
  }

  /**
   * Character Attack:
   * - INITIATE: Organic cloth/air lunge whoosh + subtle wooden tension creak
   * - IMPACT: Sharp physical strike crack + heavy body hit + leather/grit texture
   */
  public playAttack(phase: AttackSfxPhase, volume: number): boolean {
    if (volume <= 0) return false;
    const ctx = this.ensureContext();
    if (!ctx) return false;
    const v = Math.max(0, Math.min(1, volume));

    if (phase === 'INITIATE') {
      this.scheduleNoiseLayer(ctx, {
        texture: 'warm',
        durationSec: 0.14,
        gainPeak: 0.26 * v,
        filterType: 'bandpass',
        startFreq: 280,
        endFreq: 1350,
        q: 1.2,
        attackSec: 0.035,
        pan: -0.18,
      });
      this.scheduleNoiseLayer(ctx, {
        texture: 'white',
        durationSec: 0.09,
        gainPeak: 0.12 * v,
        filterType: 'bandpass',
        startFreq: 900,
        endFreq: 2600,
        q: 1.6,
        attackSec: 0.02,
        startOffsetSec: 0.025,
        pan: 0.12,
      });
      return true;
    }

    // IMPACT: physical contact transient + solid low-end punch + grit scatter
    this.scheduleNoiseLayer(ctx, {
      texture: 'white',
      durationSec: 0.045,
      gainPeak: 0.24 * v,
      filterType: 'bandpass',
      startFreq: 1950,
      endFreq: 540,
      q: 1.5,
      attackSec: 0.003,
    });
    this.scheduleTone(ctx, {
      type: 'sine',
      startFreq: 138,
      endFreq: 42,
      durationSec: 0.16,
      gainPeak: 0.36 * v,
      attackSec: 0.004,
    });
    this.scheduleTone(ctx, {
      type: 'triangle',
      startFreq: 215,
      endFreq: 72,
      durationSec: 0.095,
      gainPeak: 0.20 * v,
      filterHz: 520,
      attackSec: 0.003,
    });
    this.scheduleNoiseLayer(ctx, {
      texture: 'warm',
      durationSec: 0.11,
      gainPeak: 0.22 * v,
      filterType: 'lowpass',
      startFreq: 720,
      endFreq: 180,
      attackSec: 0.004,
    });
    return true;
  }

  /**
   * Equipment Attachment:
   * Physical strap slide + dual-mode steel latch click + solid locking clunk.
   */
  public playEquipmentAttach(volume: number): boolean {
    if (volume <= 0) return false;
    const ctx = this.ensureContext();
    if (!ctx) return false;
    const v = Math.max(0, Math.min(1, volume));

    // Strap / housing slide
    this.scheduleNoiseLayer(ctx, {
      texture: 'warm',
      durationSec: 0.048,
      gainPeak: 0.16 * v,
      filterType: 'bandpass',
      startFreq: 1200,
      endFreq: 2600,
      q: 1.8,
      attackSec: 0.006,
      pan: -0.14,
    });

    // Crisp metallic latch snap (inharmonic steel modes)
    this.scheduleNoiseLayer(ctx, {
      texture: 'white',
      durationSec: 0.022,
      gainPeak: 0.18 * v,
      filterType: 'highpass',
      startFreq: 2400,
      endFreq: 3800,
      startOffsetSec: 0.032,
      pan: 0.12,
    });
    this.scheduleTone(ctx, {
      type: 'sine',
      startFreq: 1240,
      endFreq: 1180,
      durationSec: 0.055,
      gainPeak: 0.11 * v,
      startOffsetSec: 0.036,
      pan: 0.14,
    });
    this.scheduleTone(ctx, {
      type: 'sine',
      startFreq: 1960,
      endFreq: 1890,
      durationSec: 0.048,
      gainPeak: 0.08 * v,
      startOffsetSec: 0.038,
      pan: -0.1,
    });

    // Solid mechanical lock seat
    this.scheduleTone(ctx, {
      type: 'sine',
      startFreq: 245,
      endFreq: 105,
      durationSec: 0.095,
      gainPeak: 0.24 * v,
      startOffsetSec: 0.068,
    });
    this.scheduleTone(ctx, {
      type: 'triangle',
      startFreq: 680,
      endFreq: 620,
      durationSec: 0.11,
      gainPeak: 0.09 * v,
      filterHz: 1400,
      startOffsetSec: 0.072,
    });
    return true;
  }

  /**
   * Incident Authorization:
   * Urgent action & consequence — crisp authorization slap, kinetic whoosh, and tense minor-fifth swell.
   */
  public playIncident(volume: number): boolean {
    if (volume <= 0) return false;
    const ctx = this.ensureContext();
    if (!ctx) return false;
    const v = Math.max(0, Math.min(1, volume));

    // Urgent paper slap + stamp thud
    this.scheduleNoiseLayer(ctx, {
      texture: 'white',
      durationSec: 0.042,
      gainPeak: 0.19 * v,
      filterType: 'bandpass',
      startFreq: 1850,
      endFreq: 750,
      q: 1.3,
    });
    this.scheduleTone(ctx, {
      type: 'sine',
      startFreq: 145,
      endFreq: 68,
      durationSec: 0.11,
      gainPeak: 0.25 * v,
    });

    // Kinetic consequence rush
    this.scheduleNoiseLayer(ctx, {
      texture: 'warm',
      durationSec: 0.19,
      gainPeak: 0.18 * v,
      filterType: 'bandpass',
      startFreq: 420,
      endFreq: 1550,
      q: 1.4,
      attackSec: 0.03,
      startOffsetSec: 0.025,
    });

    // Tense warm low-passed cinematic swell (A3 + E4 + Bb4 tension)
    this.scheduleTone(ctx, {
      type: 'triangle',
      startFreq: 220,
      endFreq: 218,
      durationSec: 0.28,
      gainPeak: 0.16 * v,
      filterHz: 920,
      attackSec: 0.028,
      startOffsetSec: 0.04,
      pan: -0.15,
    });
    this.scheduleTone(ctx, {
      type: 'sine',
      startFreq: 329.63,
      endFreq: 311.13,
      durationSec: 0.26,
      gainPeak: 0.14 * v,
      attackSec: 0.032,
      startOffsetSec: 0.055,
      pan: 0.15,
    });
    return true;
  }

  /**
   * Policy Activation:
   * Distinct institutional mechanism — weighty oak gavel strike + dignified brass/chime decree chord.
   */
  public playPolicy(volume: number): boolean {
    if (volume <= 0) return false;
    const ctx = this.ensureContext();
    if (!ctx) return false;
    const v = Math.max(0, Math.min(1, volume));

    // Heavy oak gavel strike
    this.scheduleTone(ctx, {
      type: 'sine',
      startFreq: 155,
      endFreq: 58,
      durationSec: 0.15,
      gainPeak: 0.28 * v,
      attackSec: 0.004,
    });
    this.scheduleTone(ctx, {
      type: 'sine',
      startFreq: 480,
      endFreq: 290,
      durationSec: 0.065,
      gainPeak: 0.12 * v,
      attackSec: 0.003,
    });
    this.scheduleNoiseLayer(ctx, {
      texture: 'warm',
      durationSec: 0.055,
      gainPeak: 0.14 * v,
      filterType: 'lowpass',
      startFreq: 950,
      endFreq: 320,
    });

    // Institutional brass/chime decree (warm C4 - G4 - C5 harmonic swell)
    this.scheduleTone(ctx, {
      type: 'triangle',
      startFreq: 261.63,
      endFreq: 261.63,
      durationSec: 0.36,
      gainPeak: 0.16 * v,
      filterHz: 980,
      attackSec: 0.035,
      startOffsetSec: 0.045,
      pan: -0.18,
    });
    this.scheduleTone(ctx, {
      type: 'sine',
      startFreq: 392.0,
      endFreq: 392.0,
      durationSec: 0.34,
      gainPeak: 0.14 * v,
      attackSec: 0.04,
      startOffsetSec: 0.07,
    });
    this.scheduleTone(ctx, {
      type: 'sine',
      startFreq: 523.25,
      endFreq: 523.25,
      durationSec: 0.30,
      gainPeak: 0.11 * v,
      attackSec: 0.045,
      startOffsetSec: 0.095,
      pan: 0.18,
    });
    return true;
  }

  /**
   * Direct Strike:
   * Decisive signature impact — tense air-cut buildup into a deep physical smash,
   * stereo debris burst, and resonant arena brass confirmation.
   */
  public playDirectStrike(volume: number): boolean {
    if (volume <= 0) return false;
    const ctx = this.ensureContext();
    if (!ctx) return false;
    const v = Math.max(0, Math.min(1, volume));

    // Tight air-cut buildup
    this.scheduleNoiseLayer(ctx, {
      texture: 'warm',
      durationSec: 0.095,
      gainPeak: 0.22 * v,
      filterType: 'bandpass',
      startFreq: 340,
      endFreq: 2200,
      q: 1.5,
      attackSec: 0.04,
    });

    // Decisive heavy impact smash
    this.scheduleTone(ctx, {
      type: 'sine',
      startFreq: 132,
      endFreq: 32,
      durationSec: 0.31,
      gainPeak: 0.44 * v,
      attackSec: 0.005,
      startOffsetSec: 0.085,
    });
    this.scheduleNoiseLayer(ctx, {
      texture: 'white',
      durationSec: 0.075,
      gainPeak: 0.26 * v,
      filterType: 'bandpass',
      startFreq: 2400,
      endFreq: 480,
      q: 1.2,
      startOffsetSec: 0.085,
    });
    this.scheduleNoiseLayer(ctx, {
      texture: 'debris',
      durationSec: 0.24,
      gainPeak: 0.22 * v,
      filterType: 'bandpass',
      startFreq: 1100,
      endFreq: 280,
      q: 0.85,
      attackSec: 0.01,
      startOffsetSec: 0.105,
      pan: 0.22,
    });

    // Warm authoritative brass fifth confirmation
    this.scheduleTone(ctx, {
      type: 'triangle',
      startFreq: 220,
      endFreq: 218,
      durationSec: 0.34,
      gainPeak: 0.20 * v,
      filterHz: 1150,
      attackSec: 0.025,
      startOffsetSec: 0.095,
      pan: -0.16,
    });
    this.scheduleTone(ctx, {
      type: 'sine',
      startFreq: 329.63,
      endFreq: 329.63,
      durationSec: 0.32,
      gainPeak: 0.16 * v,
      attackSec: 0.03,
      startOffsetSec: 0.11,
      pan: 0.16,
    });
    return true;
  }

  public playHealthWarningStinger(level: HealthWarningLevel, volume: number): boolean {
    if (volume <= 0) return false;
    const ctx = this.ensureContext();
    if (!ctx) return false;
    const v = Math.max(0, Math.min(1, volume));

    if (level === 'HALF') {
      // Subtle low warm tension swell accompanying half_health crossfade
      this.scheduleNoiseLayer(ctx, {
        texture: 'warm',
        durationSec: 0.26,
        gainPeak: 0.14 * v,
        filterType: 'lowpass',
        startFreq: 480,
        endFreq: 160,
        attackSec: 0.04,
      });
      this.scheduleTone(ctx, {
        type: 'sine',
        startFreq: 146.83,
        endFreq: 130.81,
        durationSec: 0.32,
        gainPeak: 0.16 * v,
        attackSec: 0.04,
      });
    } else {
      // Critical dual heartbeat thump
      this.scheduleTone(ctx, {
        type: 'sine',
        startFreq: 96,
        endFreq: 42,
        durationSec: 0.18,
        gainPeak: 0.24 * v,
        attackSec: 0.012,
      });
      this.scheduleTone(ctx, {
        type: 'sine',
        startFreq: 88,
        endFreq: 38,
        durationSec: 0.22,
        gainPeak: 0.22 * v,
        attackSec: 0.012,
        startOffsetSec: 0.21,
      });
    }
    return true;
  }
}
