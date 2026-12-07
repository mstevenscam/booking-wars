/**
 * BOOKING WARS — Centralized Game Audio, Music Direction & SFX Test Suite (Workstreams B–H)
 */

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import ReactDOMServer from 'react-dom/server';

import {
  AUDIO_FADE_CONFIG,
  AUDIO_TRACK_PATHS,
  AudioElementLike,
  AudioManager,
} from '../../audio/audioManager';
import { getShiftLandingProfile, getShiftWeightTier, MinimalAudioContext } from '../../audio/sfxSynth';
import {
  ATTACK_LAUNCH_POOL,
  SFX_CARD_ID_OVERRIDES,
  SFX_EVENT_DEFAULTS,
  SFX_LIBRARY_ASSETS,
  resolveSfxForAbility,
  resolveSfxForCard,
  resolveSfxForEvent,
  resolveShiftDeploySpec,
} from '../../audio/sfxRegistry';
import { OFFICIAL_SET_1_CARDS } from '../../officialSet1';
import { settingsService, DEFAULT_SETTINGS } from '../../settingsService';
import { SettingsScreen } from '../../screens/SettingsScreen';
import { VisualGameState } from '../../types';

class MockAudioElement implements AudioElementLike {
  public src: string;
  public loop = false;
  public volume = 0;
  public muted = false;
  public currentTime = 0;
  public paused = true;
  public preload = 'auto';
  public playCalls = 0;
  public pauseCalls = 0;
  private rejectPlay = false;

  constructor(src: string, rejectPlay = false) {
    this.src = src;
    this.rejectPlay = rejectPlay;
  }

  public setRejectPlay(reject: boolean): void {
    this.rejectPlay = reject;
  }

  public play(): Promise<void> {
    this.playCalls += 1;
    if (this.rejectPlay) {
      return Promise.reject(new DOMException('Autoplay prevented', 'NotAllowedError'));
    }
    this.paused = false;
    return Promise.resolve();
  }

  public pause(): void {
    this.pauseCalls += 1;
    this.paused = true;
  }
}

interface RecordedTone {
  type: OscillatorType;
  startFreq: number;
  endFreq: number;
  peakGain: number;
  startTime: number;
  endTime: number;
}

function createMockAudioContext() {
  const recordedTones: RecordedTone[] = [];
  const recordedNoise: Array<{ filterType: BiquadFilterType; startFreq: number; endFreq: number; peakGain: number }> = [];
  let closed = false;

  const ctx: MinimalAudioContext = {
    currentTime: 0,
    sampleRate: 44100,
    state: 'running',
    destination: {},
    resume: async () => {
      ctx.state = 'running';
    },
    close: async () => {
      closed = true;
      ctx.state = 'closed';
    },
    createOscillator: () => {
      let type: OscillatorType = 'sine';
      let startFreq = 0;
      let endFreq = 0;
      const osc = {
        get type() {
          return type;
        },
        set type(v: OscillatorType) {
          type = v;
        },
        frequency: {
          value: 0,
          setValueAtTime: (val: number) => {
            startFreq = val;
          },
          exponentialRampToValueAtTime: (val: number) => {
            endFreq = val;
          },
          linearRampToValueAtTime: () => {},
        },
        connect: () => {},
        start: (when = 0) => {
          osc._start = when;
        },
        stop: (when = 0) => {
          recordedTones.push({
            type,
            startFreq,
            endFreq,
            peakGain: osc._peakGain ?? 0,
            startTime: osc._start ?? 0,
            endTime: when,
          });
        },
        _start: 0,
        _peakGain: 0,
      };
      return osc;
    },
    createGain: () => {
      let peak = 0;
      return {
        gain: {
          value: 0,
          setValueAtTime: () => {},
          exponentialRampToValueAtTime: () => {},
          linearRampToValueAtTime: (val: number) => {
            if (val > peak) peak = val;
          },
        },
        connect: () => {},
        get peak() {
          return peak;
        },
      } as any;
    },
    createBiquadFilter: () => {
      let filterType: BiquadFilterType = 'lowpass';
      let startFreq = 0;
      let endFreq = 0;
      return {
        get type() {
          return filterType;
        },
        set type(v: BiquadFilterType) {
          filterType = v;
        },
        frequency: {
          value: 0,
          setValueAtTime: (val: number) => {
            startFreq = val;
          },
          exponentialRampToValueAtTime: (val: number) => {
            endFreq = val;
          },
          linearRampToValueAtTime: () => {},
        },
        connect: () => {
          recordedNoise.push({ filterType, startFreq, endFreq, peakGain: 0 });
        },
      };
    },
    createBuffer: (_c, len) => ({
      getChannelData: () => new Float32Array(len),
    }),
    createBufferSource: () => ({
      buffer: null,
      connect: () => {},
      start: () => {},
      stop: () => {},
    }),
  };

  return { ctx, recordedTones, recordedNoise, isClosed: () => closed };
}

function createFakeScheduler() {
  let nextId = 1;
  const timers = new Map<number, () => void>();
  let clockMs = 1000;
  let gestureHandler: (() => void) | null = null;

  return {
    setIntervalFn: (cb: () => void) => {
      const id = nextId++;
      timers.set(id, cb);
      return id as unknown as ReturnType<typeof globalThis.setInterval>;
    },
    clearIntervalFn: (id: ReturnType<typeof globalThis.setInterval>) => {
      timers.delete(id as unknown as number);
    },
    tickAll: (count = 40) => {
      for (let i = 0; i < count; i++) {
        const snapshot = Array.from(timers.values());
        if (snapshot.length === 0) break;
        snapshot.forEach((cb) => cb());
      }
    },
    advanceNow: (deltaMs: number) => {
      clockMs += deltaMs;
    },
    nowFn: () => clockMs,
    addGestureListeners: (handler: () => void) => {
      gestureHandler = handler;
      return () => {
        if (gestureHandler === handler) gestureHandler = null;
      };
    },
    triggerGesture: () => {
      gestureHandler?.();
    },
    activeTimerCount: () => timers.size,
  };
}

function makeMatchState(over: {
  matchId?: string;
  humanHp: number;
  humanMax?: number;
  oppHp: number;
  oppMax?: number;
  isMatchFinished?: boolean;
}): VisualGameState {
  const humanMax = over.humanMax ?? 30;
  const oppMax = over.oppMax ?? 30;
  return {
    matchId: over.matchId ?? 'match-audio-1',
    turnNumber: 1,
    activePhase: 'OPERATIONAL_ACTION',
    activePlayerSide: 'PLAYER',
    player: {
      id: 'p1',
      name: 'Player',
      title: 'Supervisor',
      department: 'ADMIN',
      avatarGradient: '',
      playerHealth: over.humanHp,
      maxPlayerHealth: humanMax,
      morale: over.humanHp,
      maxMorale: humanMax,
      shiftAvailable: 4,
      shiftCap: 4,
      hand: [],
      deckCount: 25,
      discardCount: 0,
      battlefield: [],
    },
    opponent: {
      id: 'p2',
      name: 'Opponent',
      title: 'Supervisor',
      department: 'CHAOS',
      avatarGradient: '',
      playerHealth: over.oppHp,
      maxPlayerHealth: oppMax,
      morale: over.oppHp,
      maxMorale: oppMax,
      shiftAvailable: 4,
      shiftCap: 4,
      hand: [],
      deckCount: 25,
      discardCount: 0,
      battlefield: [],
    },
    queue: [],
    pendingDecision: null,
    recentCombatLog: [],
    isMatchFinished: Boolean(over.isMatchFinished),
    winner: null,
  };
}

describe('Post-Remediation Audio System & Controls (Workstreams B–H)', () => {
  test('Music tracks start, loop, crossfade smoothly, handle rapid transitions without duplicate instances or overlap', async () => {
    const scheduler = createFakeScheduler();
    const createdBySrc = new Map<string, MockAudioElement[]>();
    const manager = new AudioManager({
      createAudioElement: (src) => {
        const el = new MockAudioElement(src);
        const list = createdBySrc.get(src) ?? [];
        list.push(el);
        createdBySrc.set(src, list);
        return el;
      },
      setIntervalFn: scheduler.setIntervalFn,
      clearIntervalFn: scheduler.clearIntervalFn,
      nowFn: scheduler.nowFn,
      addGestureListeners: scheduler.addGestureListeners,
    });

    const flush = () => new Promise<void>((r) => setTimeout(r, 0));

    manager.syncSettings({ ...DEFAULT_SETTINGS, musicVolume: 0.5, masterMuted: false });
    manager.setScreenContext('MAIN_MENU', false);
    await flush();
    scheduler.tickAll();

    const menuEl = manager.getTrackElement('MAIN_MENU') as MockAudioElement;
    assert.ok(menuEl);
    assert.strictEqual(menuEl.src, AUDIO_TRACK_PATHS.MAIN_MENU);
    assert.strictEqual(menuEl.loop, true);
    assert.strictEqual(menuEl.paused, false);
    assert.strictEqual(menuEl.volume, 0.5);

    // Repeated Main Menu / Collection transitions reuse the single cached element cleanly
    manager.setScreenContext('COLLECTION', false);
    manager.setScreenContext('MAIN_MENU', false);
    await flush();
    scheduler.tickAll();
    assert.strictEqual(createdBySrc.get(AUDIO_TRACK_PATHS.MAIN_MENU)?.length, 1);

    // Crossfade Main Menu -> Gameplay
    manager.setScreenContext('BATTLEFIELD', true);
    await flush();
    scheduler.tickAll();
    const gameplayEl = manager.getTrackElement('GAMEPLAY') as MockAudioElement;
    assert.ok(gameplayEl);
    assert.strictEqual(gameplayEl.src, AUDIO_TRACK_PATHS.GAMEPLAY);
    assert.strictEqual(gameplayEl.loop, true);
    assert.strictEqual(gameplayEl.paused, false);
    assert.strictEqual(gameplayEl.volume, 0.5);
    assert.strictEqual(menuEl.paused, true);
    assert.strictEqual(menuEl.volume, 0);

    // Rapid transition back while a crossfade is partway through must never leave both tracks playing
    const slowMenuPromise = manager.transitionToTrack('MAIN_MENU', AUDIO_FADE_CONFIG.crossfadeMs);
    await flush();
    scheduler.tickAll(3);
    // Interrupt mid-crossfade back to GAMEPLAY
    await manager.transitionToTrack('GAMEPLAY', AUDIO_FADE_CONFIG.crossfadeMs);
    await slowMenuPromise;
    await flush();
    scheduler.tickAll(60);

    assert.strictEqual(manager.getActiveTrackId(), 'GAMEPLAY');
    assert.strictEqual(gameplayEl.paused, false);
    assert.strictEqual(gameplayEl.volume, 0.5);
    assert.strictEqual(menuEl.paused, true);
    assert.strictEqual(menuEl.volume, 0);

    manager.dispose();
    assert.strictEqual(gameplayEl.paused, true);
    assert.strictEqual(scheduler.activeTimerCount(), 0);
  });

  test('Health thresholds: human 50% triggers once, opponent 50% does not, 10% takes priority using actual maxPlayerHealth', async () => {
    const scheduler = createFakeScheduler();
    const { ctx } = createMockAudioContext();
    const manager = new AudioManager({
      createAudioElement: (src) => new MockAudioElement(src),
      createAudioContext: () => ctx,
      setIntervalFn: scheduler.setIntervalFn,
      clearIntervalFn: scheduler.clearIntervalFn,
      nowFn: scheduler.nowFn,
      addGestureListeners: scheduler.addGestureListeners,
    });

    const flush = () => new Promise<void>((r) => setTimeout(r, 0));
    manager.syncSettings({ ...DEFAULT_SETTINGS, musicVolume: 0.6, sfxVolume: 0.5 });
    manager.setScreenContext('BATTLEFIELD', true);
    await flush();
    scheduler.tickAll();

    // Match 1 with custom maxPlayerHealth (20 for human, 40 for opponent — never hardcoded 30)
    assert.strictEqual(manager.syncMatchHealth(makeMatchState({ matchId: 'm1', humanHp: 20, humanMax: 20, oppHp: 40, oppMax: 40 })), null);

    // Opponent drops to 50% (20/40) -> MUST NOT trigger human half_health cue
    assert.strictEqual(manager.syncMatchHealth(makeMatchState({ matchId: 'm1', humanHp: 20, humanMax: 20, oppHp: 20, oppMax: 40 })), null);
    assert.strictEqual(manager.getActiveTrackId(), 'GAMEPLAY');

    // Human at 55% (11/20) -> above threshold
    assert.strictEqual(manager.syncMatchHealth(makeMatchState({ matchId: 'm1', humanHp: 11, humanMax: 20, oppHp: 20, oppMax: 40 })), null);

    // Human hits exact 50% (10/20) -> triggers HALF_HEALTH once
    assert.strictEqual(manager.syncMatchHealth(makeMatchState({ matchId: 'm1', humanHp: 10, humanMax: 20, oppHp: 20, oppMax: 40 })), 'HALF');
    await flush();
    scheduler.tickAll();
    assert.strictEqual(manager.getActiveTrackId(), 'HALF_HEALTH');
    const halfEl = manager.getTrackElement('HALF_HEALTH') as MockAudioElement;
    const playsAfterTrigger = halfEl.playCalls;

    // Subsequent updates below 50% + heal above 50% and re-drop stay one-time per match
    assert.strictEqual(manager.syncMatchHealth(makeMatchState({ matchId: 'm1', humanHp: 8, humanMax: 20, oppHp: 20, oppMax: 40 })), null);
    assert.strictEqual(manager.syncMatchHealth(makeMatchState({ matchId: 'm1', humanHp: 14, humanMax: 20, oppHp: 20, oppMax: 40 })), null);
    assert.strictEqual(manager.syncMatchHealth(makeMatchState({ matchId: 'm1', humanHp: 10, humanMax: 20, oppHp: 20, oppMax: 40 })), null);
    assert.strictEqual(halfEl.playCalls, playsAfterTrigger);

    // Opponent crosses <= 10% (4/40) -> priority critical warning overrides HALF_HEALTH
    assert.strictEqual(manager.syncMatchHealth(makeMatchState({ matchId: 'm1', humanHp: 10, humanMax: 20, oppHp: 4, oppMax: 40 })), 'CRITICAL');
    await flush();
    scheduler.tickAll();
    assert.strictEqual(manager.getActiveTrackId(), 'VERY_LOW_HEALTH');
    assert.strictEqual(halfEl.paused, true);

    // Match 2: simultaneous drop from full to 10% triggers CRITICAL directly without HALF_HEALTH overlap; defeat (<= 0) never fires warning
    assert.strictEqual(manager.syncMatchHealth(makeMatchState({ matchId: 'm2', humanHp: 30, oppHp: 30 })), null);
    assert.strictEqual(manager.syncMatchHealth(makeMatchState({ matchId: 'm2', humanHp: 3, oppHp: 30 })), 'CRITICAL');

    assert.strictEqual(manager.syncMatchHealth(makeMatchState({ matchId: 'm3', humanHp: 30, oppHp: 30 })), null);
    assert.strictEqual(manager.syncMatchHealth(makeMatchState({ matchId: 'm3', humanHp: 0, oppHp: 30, isMatchFinished: true })), null);

    manager.dispose();
  });

  test('Gameplay SFX & Shift Length landing tiers differentiate weights, deduplicate, and respect mute', () => {
    const scheduler = createFakeScheduler();
    const { ctx, recordedTones } = createMockAudioContext();
    const manager = new AudioManager({
      createAudioElement: (src) => new MockAudioElement(src),
      createAudioContext: () => ctx,
      setIntervalFn: scheduler.setIntervalFn,
      clearIntervalFn: scheduler.clearIntervalFn,
      nowFn: scheduler.nowFn,
      addGestureListeners: scheduler.addGestureListeners,
    });
    manager.syncSettings({ ...DEFAULT_SETTINGS, sfxEnabled: true, masterMuted: false, sfxVolume: 0.7 });

    assert.strictEqual(getShiftWeightTier(1), 'LOW');
    assert.strictEqual(getShiftWeightTier(2), 'LOW');
    assert.strictEqual(getShiftWeightTier(3), 'LOW');
    assert.strictEqual(getShiftWeightTier(4), 'MEDIUM');
    assert.strictEqual(getShiftWeightTier(6), 'MEDIUM');
    assert.strictEqual(getShiftWeightTier(7), 'HIGH');
    assert.strictEqual(getShiftWeightTier(10), 'HIGH');

    // Verify full 1..10 Shift Length progression across pitch, duration, sub weight, and texture layers
    const profiles = Array.from({ length: 10 }, (_, idx) => getShiftLandingProfile(idx + 1));
    for (let i = 1; i < profiles.length; i++) {
      assert.ok(profiles[i].woodKnockHz < profiles[i - 1].woodKnockHz, `Shift ${i + 1} wood knock must be deeper than Shift ${i}`);
      assert.ok(profiles[i].bodyDurationSec > profiles[i - 1].bodyDurationSec, `Shift ${i + 1} body decay must be longer than Shift ${i}`);
    }
    assert.strictEqual(profiles[0].subGain, 0);
    assert.strictEqual(profiles[1].subGain, 0);
    assert.ok(profiles[2].subGain > 0 && profiles[9].subGain > profiles[4].subGain);
    assert.ok(profiles[5].debrisGain > 0 && profiles[9].debrisGain > profiles[5].debrisGain);
    assert.ok(profiles[6].airRushGain > 0 && profiles[9].airRushGain > profiles[6].airRushGain);

    for (let cost = 1; cost <= 10; cost++) {
      scheduler.advanceNow(200);
      const before = recordedTones.length;
      const tier = manager.playCardLanding(cost, `card-shift-${cost}`);
      assert.ok(tier !== null);
      assert.ok(recordedTones.length > before, `Shift ${cost} must synthesize landing resonators`);
    }

    const beforeLow = recordedTones.length;
    assert.strictEqual(manager.playCardLanding(2, 'card-low-2'), 'LOW');
    const lowStartFreq = recordedTones[beforeLow].startFreq;
    // Duplicate same-window logical key is suppressed
    assert.strictEqual(manager.playCardLanding(2, 'card-low-2'), null);

    scheduler.advanceNow(200);
    const beforeHigh = recordedTones.length;
    assert.strictEqual(manager.playCardLanding(10, 'card-high-10'), 'HIGH');
    const highStartFreq = recordedTones[beforeHigh].startFreq;

    assert.ok(lowStartFreq > highStartFreq, 'Shift 10 lands at significantly lower fundamental resonance than Shift 2');

    // Distinct action SFX work cleanly (including separated Policy vs Incident)
    assert.strictEqual(manager.playAttack('INITIATE', 'atk-1'), true);
    assert.strictEqual(manager.playAttack('IMPACT', 'atk-1'), true);
    assert.strictEqual(manager.playIncident('inc-1'), true);
    assert.strictEqual(manager.playPolicy('pol-1'), true);
    assert.strictEqual(manager.playPolicy('pol-1'), false); // Deduplicated
    assert.strictEqual(manager.playEquipmentAttach('eq-1'), true);
    assert.strictEqual(manager.playDirectStrike('ds-player'), true);
    assert.strictEqual(manager.playDirectStrike('ds-player'), false); // Deduplicated

    // Muting stops SFX cleanly
    manager.syncSettings({ ...DEFAULT_SETTINGS, masterMuted: true });
    scheduler.advanceNow(200);
    assert.strictEqual(manager.playDirectStrike('ds-muted'), false);

    // Master limiter/dynamics compressor routes SFX when createDynamicsCompressor is available
    let compressorAttached = false;
    const compCtx: MinimalAudioContext = {
      ...ctx,
      createDynamicsCompressor: () => ({
        threshold: { value: 0, setValueAtTime: () => {}, exponentialRampToValueAtTime: () => {}, linearRampToValueAtTime: () => {} },
        knee: { value: 0, setValueAtTime: () => {}, exponentialRampToValueAtTime: () => {}, linearRampToValueAtTime: () => {} },
        ratio: { value: 0, setValueAtTime: () => {}, exponentialRampToValueAtTime: () => {}, linearRampToValueAtTime: () => {} },
        attack: { value: 0, setValueAtTime: () => {}, exponentialRampToValueAtTime: () => {}, linearRampToValueAtTime: () => {} },
        release: { value: 0, setValueAtTime: () => {}, exponentialRampToValueAtTime: () => {}, linearRampToValueAtTime: () => {} },
        connect: () => {
          compressorAttached = true;
        },
      }),
    };
    const compManager = new AudioManager({
      createAudioElement: (src) => new MockAudioElement(src),
      createAudioContext: () => compCtx,
      nowFn: scheduler.nowFn,
    });
    compManager.syncSettings({ ...DEFAULT_SETTINGS, sfxEnabled: true, masterMuted: false, sfxVolume: 0.7 });
    assert.strictEqual(compManager.playDirectStrike('ds-comp'), true);
    assert.strictEqual(compressorAttached, true);
    compManager.dispose();

    manager.dispose();
  });

  test('Autoplay block recovers on first user gesture respecting mute & settings controls', async () => {
    const scheduler = createFakeScheduler();
    const elements: MockAudioElement[] = [];
    const manager = new AudioManager({
      createAudioElement: (src) => {
        const el = new MockAudioElement(src, true);
        elements.push(el);
        return el;
      },
      setIntervalFn: scheduler.setIntervalFn,
      clearIntervalFn: scheduler.clearIntervalFn,
      nowFn: scheduler.nowFn,
      addGestureListeners: scheduler.addGestureListeners,
    });

    manager.syncSettings({ ...DEFAULT_SETTINGS, masterMuted: false, musicVolume: 0.4 });
    manager.setScreenContext('MAIN_MENU', false);
    await new Promise((r) => setTimeout(r, 0));

    assert.strictEqual(manager.isAutoplayBlocked(), true);
    assert.strictEqual(elements[0].paused, true);

    // User interacts for the first time (browser now allows play)
    elements[0].setRejectPlay(false);
    scheduler.triggerGesture();
    await new Promise((r) => setTimeout(r, 0));
    scheduler.tickAll();

    assert.strictEqual(manager.isAutoplayBlocked(), false);
    assert.strictEqual(elements[0].paused, false);
    assert.strictEqual(elements[0].volume, 0.4);

    // SettingsService & SettingsScreen expose Master Mute, Music Volume, and SFX Volume without breaking role="switch" count
    const original = settingsService.getSettings();
    try {
      settingsService.updateSettings({ masterMuted: true, musicVolume: 0.2, sfxVolume: 0.8 });
      const html = ReactDOMServer.renderToStaticMarkup(
        React.createElement(SettingsScreen, { onResetDemo: () => {} })
      );
      assert.ok(html.includes('data-testid="setting-master-mute"'));
      assert.ok(html.includes('aria-pressed="true"'));
      assert.ok(html.includes('data-testid="setting-music-volume"'));
      assert.ok(html.includes('data-testid="setting-sfx-volume"'));
      assert.strictEqual((html.match(/role="switch"/g) ?? []).length, 4);
    } finally {
      settingsService.updateSettings(original);
      manager.dispose();
    }
  });

  test('StrictMode dispose() -> revive() restores playback and resetMatchHealthTracker() re-arms same matchId', async () => {
    const scheduler = createFakeScheduler();
    const manager = new AudioManager({
      createAudioElement: (src) => new MockAudioElement(src),
      setIntervalFn: scheduler.setIntervalFn,
      clearIntervalFn: scheduler.clearIntervalFn,
      nowFn: scheduler.nowFn,
      addGestureListeners: scheduler.addGestureListeners,
    });

    manager.syncSettings({ ...DEFAULT_SETTINGS, musicVolume: 0.5, masterMuted: false });
    manager.setScreenContext('BATTLEFIELD', true);
    await new Promise((r) => setTimeout(r, 0));
    scheduler.tickAll();

    assert.strictEqual(manager.syncMatchHealth(makeMatchState({ matchId: 'bw-match-772', humanHp: 30, oppHp: 30 })), null);
    assert.strictEqual(manager.syncMatchHealth(makeMatchState({ matchId: 'bw-match-772', humanHp: 15, oppHp: 30 })), 'HALF');

    // Simulate React StrictMode unmount/remount cleanup + revive
    manager.dispose();
    manager.revive();
    manager.syncSettings({ ...DEFAULT_SETTINGS, musicVolume: 0.5, masterMuted: false });
    manager.setScreenContext('BATTLEFIELD', true);
    await new Promise((r) => setTimeout(r, 0));
    scheduler.tickAll();
    assert.strictEqual(manager.getActiveTrackId(), 'GAMEPLAY');

    // Resetting demo match with identical matchId must re-arm threshold cues
    manager.resetMatchHealthTracker();
    assert.strictEqual(manager.syncMatchHealth(makeMatchState({ matchId: 'bw-match-772', humanHp: 30, oppHp: 30 })), null);
    assert.strictEqual(manager.syncMatchHealth(makeMatchState({ matchId: 'bw-match-772', humanHp: 15, oppHp: 30 })), 'HALF');

    manager.dispose();
  });

  test('SFX Library V2: all 29 WAV assets exist on disk, Shift 1–10 scales cleanly, and all 26 Official Set 1 + Imported cards resolve', () => {
    assert.strictEqual(SFX_LIBRARY_ASSETS.length, 29);
    const effectDir = path.resolve(process.cwd(), 'public/assets/audio/effect');
    for (const asset of SFX_LIBRARY_ASSETS) {
      const fullPath = path.join(effectDir, asset.filename);
      assert.ok(fs.existsSync(fullPath), `Missing audio asset on disk: ${asset.filename}`);
      const stat = fs.statSync(fullPath);
      assert.ok(stat.size > 0, `Empty audio asset on disk: ${asset.filename}`);
      assert.strictEqual(stat.size, asset.fileSizeBytes, `Byte size mismatch for ${asset.filename}`);
    }

    // Shift 1–10 graduated progression
    const s1 = resolveShiftDeploySpec(1);
    const s2 = resolveShiftDeploySpec(2);
    const s5 = resolveShiftDeploySpec(5);
    const s8 = resolveShiftDeploySpec(8);
    const s10 = resolveShiftDeploySpec(10);
    assert.strictEqual(s1.filename, 'AV_AllianceArrows_Impact.wav');
    assert.strictEqual(s2.filename, 'AV_AllianceArrows_Impact.wav');
    assert.strictEqual(s5.filename, 'AV_HordeArrows_Impact.wav');
    assert.strictEqual(s8.filename, 'RockElemental_Underlay_Attack.wav');
    assert.strictEqual(s10.filename, 'HeroSkin_MechaIllidan_10l_SocketIn_FX_Impact_Sound.wav');
    assert.ok(s10.gain > s8.gain && s8.gain > s5.gain && s5.gain > s2.gain);

    // Attack launch rotating pool produces 3 distinct variants
    const launchFiles = new Set([
      resolveSfxForEvent('ATTACK_INITIATE', 0).filename,
      resolveSfxForEvent('ATTACK_INITIATE', 1).filename,
      resolveSfxForEvent('ATTACK_INITIATE', 2).filename,
    ]);
    assert.strictEqual(launchFiles.size, ATTACK_LAUNCH_POOL.length);

    // Policy vs Incident distinction
    assert.notStrictEqual(
      SFX_EVENT_DEFAULTS.POLICY_PLAY.filename,
      SFX_EVENT_DEFAULTS.INCIDENT_PLAY.filename
    );

    // Ability overrides resolve cleanly
    assert.strictEqual(resolveSfxForAbility('ABILITY_VAC_TIME')?.eventId, 'HEAL');
    assert.strictEqual(resolveSfxForAbility('ABILITY_DIVINE_LANYARD')?.eventId, 'SHIELD_APPLY');
    assert.strictEqual(resolveSfxForAbility('ABILITY_WORKAROUND')?.eventId, 'EQUIPMENT_DESTROY');
    assert.strictEqual(resolveSfxForAbility('ABILITY_FADER_CORRODER')?.eventId, 'DEBUFF');
    assert.strictEqual(resolveSfxForAbility('ABILITY_WORK_BFF')?.eventId, 'BUFF');

    // Every single Official Set 1 card (26/26) resolves cleanly without errors
    assert.strictEqual(OFFICIAL_SET_1_CARDS.length, 26);
    for (const card of OFFICIAL_SET_1_CARDS) {
      const spec = resolveSfxForCard({
        templateId: card.playableCardId,
        cardType: card.cardType,
        shiftCost: card.shiftCost,
        isSupervisor: Boolean((card as unknown as { isSupervisor?: boolean }).isSupervisor),
        abilityId: card.abilityId,
        abilityName: card.abilityName,
      });
      assert.ok(spec.assetPath.startsWith('/assets/audio/effect/'));
      assert.ok(spec.filename.endsWith('.wav'));
    }

    // Specific Official Set 1 Card-ID overrides
    assert.strictEqual(SFX_CARD_ID_OVERRIDES['bw-s1-001'].filename, 'Amara_Play_Stinger.wav');
    assert.strictEqual(SFX_CARD_ID_OVERRIDES['bw-s1-002'].filename, 'Amet_Play_Stinger.wav');
    assert.strictEqual(SFX_CARD_ID_OVERRIDES['bw-s1-004'].filename, 'Alexstrasza_Play_Stinger.wav');
    assert.strictEqual(SFX_CARD_ID_OVERRIDES['bw-s1-007'].filename, 'FourHooves_C_Attack.wav');
    assert.strictEqual(SFX_CARD_ID_OVERRIDES['bw-s1-014'].filename, 'Underwater_Scooter_Underlay_Attack.wav');
    assert.strictEqual(SFX_CARD_ID_OVERRIDES['bw-s1-022'].filename, 'HeroSkin_MechaIllidan_10l_SocketIn_FX_Impact_Sound.wav');

    // Imported card fallbacks (Supervisor + standard Character + Equipment + Policy + Incident)
    assert.strictEqual(
      resolveSfxForCard({ templateId: 'imported-sup-99', cardType: 'CHARACTER', shiftCost: 5, isSupervisor: true }).eventId,
      'SUPERVISOR_DEPLOY'
    );
    assert.strictEqual(
      resolveSfxForCard({ templateId: 'imported-char-2', cardType: 'CHARACTER', shiftCost: 2 }).eventId,
      'CARD_DEPLOY_LIGHT'
    );
    assert.strictEqual(
      resolveSfxForCard({ templateId: 'imported-eq-1', cardType: 'EQUIPMENT', shiftCost: 2 }).eventId,
      'EQUIPMENT_ATTACH'
    );
  });

  test('SFX Library V2: loads & plays decoded WAV buffers, handles missing assets with V1 fallback, and supports SYNTH_V1 A/B mode', async () => {
    const scheduler = createFakeScheduler();
    const { ctx, recordedTones } = createMockAudioContext();
    let bufferSourcesStarted = 0;
    let fetchedUrls: string[] = [];

    const mockDecodeCtx = {
      ...ctx,
      decodeAudioData: async (buf: ArrayBuffer) => {
        if (buf.byteLength < 8) throw new Error('corrupt');
        return { duration: 1.5, sampleRate: 48000, numberOfChannels: 2, __isDecodedLibraryBuffer: true } as unknown as AudioBuffer;
      },
      createBufferSource: () => {
        const src = {
          buffer: null as (AudioBuffer & { __isDecodedLibraryBuffer?: boolean }) | null,
          playbackRate: { value: 1 },
          onended: null as (() => void) | null,
          connect: () => {},
          disconnect: () => {},
          start: () => {
            if (src.buffer?.__isDecodedLibraryBuffer) {
              bufferSourcesStarted += 1;
            }
          },
          stop: () => {},
        };
        return src;
      },
    } as unknown as MinimalAudioContext;

    const manager = new AudioManager({
      createAudioElement: (src) => new MockAudioElement(src),
      createAudioContext: () => mockDecodeCtx,
      fetchArrayBuffer: async (url: string) => {
        fetchedUrls.push(url);
        if (url.includes('AV_HordeArrows_Impact')) {
          return null; // Simulate missing asset
        }
        return new ArrayBuffer(32);
      },
      nowFn: scheduler.nowFn,
    });

    manager.syncSettings({ ...DEFAULT_SETTINGS, sfxEnabled: true, masterMuted: false, sfxVolume: 0.8 });
    assert.strictEqual(manager.getSfxEngineMode(), 'LIBRARY_V2');

    // 1. Valid WAV asset decodes & plays via AudioBufferSourceNode
    manager.playDirectStrike('ds-lib-1');
    await new Promise((r) => setTimeout(r, 10));
    assert.ok(fetchedUrls.some((u) => u.includes('HeroSkin_MechaIllidan_10l_SocketIn_FX_Impact_Sound.wav')));
    assert.ok(bufferSourcesStarted >= 1, 'Decoded WAV should play via buffer source');
    assert.strictEqual(manager.getLastPlayedSfxSpec()?.soundId, 'direct_strike');

    // 2. Missing asset falls back cleanly to Version 1 procedural synth without throwing
    const tonesBeforeFallback = recordedTones.length;
    manager.playCardLanding(5, 'missing-medium-card');
    await new Promise((r) => setTimeout(r, 10));
    assert.ok(recordedTones.length > tonesBeforeFallback, 'Missing WAV should trigger V1 synth fallback');
    assert.strictEqual(
      manager.getLibraryPlayer().isAssetFailed('/assets/audio/effect/AV_HordeArrows_Impact.wav'),
      true
    );

    // 3. Explicit SYNTH_V1 mode bypasses library playback and routes directly to preserved V1 synth
    manager.setSfxEngineMode('SYNTH_V1');
    assert.strictEqual(manager.getSfxEngineMode(), 'SYNTH_V1');
    const sourcesBeforeV1 = bufferSourcesStarted;
    const tonesBeforeV1 = recordedTones.length;
    scheduler.advanceNow(200);
    manager.playPolicy('v1-pol');
    assert.strictEqual(bufferSourcesStarted, sourcesBeforeV1);
    assert.ok(recordedTones.length > tonesBeforeV1, 'SYNTH_V1 mode routes directly to V1 synth');

    // 4. All new semantic gameplay event methods fire & deduplicate cleanly
    manager.setSfxEngineMode('LIBRARY_V2');
    scheduler.advanceNow(200);
    assert.strictEqual(manager.playCharacterDefeat('def-1'), true);
    assert.strictEqual(manager.playCharacterDefeat('def-1'), false);
    assert.strictEqual(manager.playHeal('heal-1'), true);
    assert.strictEqual(manager.playShieldBlock('sh-1'), true);
    assert.strictEqual(manager.playBuff('buf-1'), true);
    assert.strictEqual(manager.playDebuff('deb-1'), true);
    assert.strictEqual(manager.playEquipmentDestroy('eqd-1'), true);
    assert.strictEqual(manager.playTurnStart('trn-1'), true);
    assert.strictEqual(manager.playMatchOutcome('VICTORY', 'out-1'), true);

    manager.dispose();
  });
});
