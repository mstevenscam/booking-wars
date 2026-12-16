/**
 * Development-Only Audio & SFX Audition Workbench (Version 2 — Sound Library + V1 A/B Comparison)
 *
 * Strictly gated behind `import.meta.env.DEV` and `?audio-audition=1` in App.tsx.
 * Allows direct auditioning of:
 *   - All 4 music tracks & health-threshold transitions
 *   - SFX Engine A/B toggle (Library V2 vs preserved Synth V1)
 *   - Graduated Shift Length 1–10 card deployments & Supervisor arrivals
 *   - Individual card overrides, combat, mechanics, victory/defeat
 *   - All 29 raw WAV files in `public/assets/audio/effect/` (Assigned & Unused)
 *
 * Never writes to IndexedDB, localStorage, or saved user decks.
 */

import React, { useEffect, useState } from 'react';
import {
  AUDIO_TRACK_PATHS,
  audioManager,
  MusicTrackId,
  SfxEngineMode,
} from './audioManager';
import { getShiftLandingProfile, getShiftWeightTier } from './sfxSynth';
import {
  SFX_CARD_ID_OVERRIDES,
  SFX_LIBRARY_ASSETS,
  SfxPlaybackSpec,
  resolveShiftDeploySpec,
} from './sfxRegistry';
import { VisualGameState } from '../types';

const makeHealthProbeState = (
  humanMorale: number,
  opponentMorale: number,
  maxMorale = 30
): VisualGameState =>
  ({
    matchId: 'audition-probe-match',
    turnNumber: 4,
    phase: 'ACTION',
    activePlayerSide: 'PLAYER',
    isMatchFinished: false,
    winnerSide: null,
    player: {
      side: 'PLAYER',
      name: 'Audition Player',
      morale: humanMorale,
      maxMorale,
      shiftAvailable: 4,
      shiftMax: 4,
      hand: [],
      battlefield: [],
      bookingQueue: [],
      deckCount: 10,
      discardCount: 0,
      directStrikeUsedThisTurn: false,
    },
    opponent: {
      side: 'OPPONENT',
      name: 'Audition Opponent',
      morale: opponentMorale,
      maxMorale,
      shiftAvailable: 4,
      shiftMax: 4,
      hand: [],
      battlefield: [],
      bookingQueue: [],
      deckCount: 10,
      discardCount: 0,
      directStrikeUsedThisTurn: false,
    },
    recentAbilityTriggers: [],
  }) as unknown as VisualGameState;

const SHIFT_LEVELS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;

const SUPERVISOR_AUDITION_ITEMS = [
  { id: 'default', label: 'Default Supervisor (Imported)', templateId: undefined, shiftCost: 5 },
  { id: 'bw-s1-001', label: 'Avery Chen (bw-s1-001)', templateId: 'bw-s1-001', shiftCost: 5 },
  { id: 'bw-s1-002', label: 'Marcus Vance (bw-s1-002)', templateId: 'bw-s1-002', shiftCost: 6 },
  { id: 'bw-s1-003', label: 'Evelyn Frost (bw-s1-003)', templateId: 'bw-s1-003', shiftCost: 5 },
  { id: 'bw-s1-004', label: 'Sloane Mercer (bw-s1-004)', templateId: 'bw-s1-004', shiftCost: 5 },
  { id: 'bw-s1-005', label: 'Zeke Sterling (bw-s1-005)', templateId: 'bw-s1-005', shiftCost: 6 },
] as const;

const NOTABLE_CARD_OVERRIDES = [
  { templateId: 'bw-s1-007', label: 'Waitlist Courier (Rush)', cardType: 'CHARACTER' as const, shiftCost: 2 },
  { templateId: 'bw-s1-009', label: 'Prof Helena Thorne', cardType: 'CHARACTER' as const, shiftCost: 6 },
  { templateId: 'bw-s1-014', label: 'Expedited Dolly Rig', cardType: 'EQUIPMENT' as const, shiftCost: 2 },
  { templateId: 'bw-s1-015', label: 'Shockproof Flight Case', cardType: 'EQUIPMENT' as const, shiftCost: 2 },
  { templateId: 'bw-s1-022', label: 'Emergency Power Surge', cardType: 'INCIDENT' as const, shiftCost: 4 },
] as const;

export const AudioAuditionPanel: React.FC = () => {
  const [activeTrack, setActiveTrack] = useState<MusicTrackId | null>(audioManager.getActiveTrackId());
  const [autoplayBlocked, setAutoplayBlocked] = useState<boolean>(audioManager.isAutoplayBlocked());
  const [engineMode, setEngineMode] = useState<SfxEngineMode>(audioManager.getSfxEngineMode());
  const [selectedShift, setSelectedShift] = useState<number>(2);
  const [nowPlaying, setNowPlaying] = useState<SfxPlaybackSpec | null>(audioManager.getLastPlayedSfxSpec());
  const [lastEvent, setLastEvent] = useState<string>(
    'Ready. Click any control to unlock Web Audio & audition live output.'
  );
  const [libraryFilter, setLibraryFilter] = useState<'ALL' | 'ASSIGNED' | 'UNUSED'>('ALL');

  const initialSettings = audioManager.getSettings();
  const [sessionMuted, setSessionMuted] = useState<boolean>(initialSettings.masterMuted);
  const [sessionMusicVol, setSessionMusicVol] = useState<number>(Math.round(initialSettings.musicVolume * 100));
  const [sessionSfxVol, setSessionSfxVol] = useState<number>(Math.round(initialSettings.sfxVolume * 100));

  useEffect(() => {
    audioManager.revive();
    const sync = () => {
      setActiveTrack(audioManager.getActiveTrackId());
      setAutoplayBlocked(audioManager.isAutoplayBlocked());
      setEngineMode(audioManager.getSfxEngineMode());
    };
    const unsubscribe = audioManager.subscribe(sync);
    const poll = window.setInterval(sync, 250);
    return () => {
      unsubscribe();
      window.clearInterval(poll);
    };
  }, []);

  const applySessionSettings = (muted: boolean, musicPct: number, sfxPct: number) => {
    const current = audioManager.getSettings();
    audioManager.syncSettings({
      ...current,
      masterMuted: muted,
      musicVolume: Math.max(0, Math.min(1, musicPct / 100)),
      sfxVolume: Math.max(0, Math.min(1, sfxPct / 100)),
    });
  };

  const handleToggleEngineMode = (mode: SfxEngineMode) => {
    audioManager.setSfxEngineMode(mode);
    setEngineMode(mode);
    log(
      mode === 'LIBRARY_V2'
        ? 'Switched SFX Engine -> Library V2 (Downloaded Hearthstone WAVs)'
        : 'Switched SFX Engine -> Synth V1 (Preserved Procedural Synthesis)'
    );
  };

  const handleToggleMute = () => {
    const next = !sessionMuted;
    setSessionMuted(next);
    applySessionSettings(next, sessionMusicVol, sessionSfxVol);
    log(`Session Master Mute -> ${next ? 'MUTED' : 'UNMUTED'} (not persisted)`);
  };

  const handleMusicVolumeChange = (val: number) => {
    setSessionMusicVol(val);
    applySessionSettings(sessionMuted, val, sessionSfxVol);
    log(`Session Music Volume -> ${val}% (not persisted)`);
  };

  const handleSfxVolumeChange = (val: number) => {
    setSessionSfxVol(val);
    applySessionSettings(sessionMuted, sessionMusicVol, val);
    log(`Session SFX Volume -> ${val}% (not persisted)`);
  };

  const log = (msg: string) => {
    setNowPlaying(audioManager.getLastPlayedSfxSpec());
    setLastEvent(`${new Date().toLocaleTimeString()} — ${msg}`);
  };

  const triggerShift = (shiftCost: number) => {
    setSelectedShift(shiftCost);
    const tier = getShiftWeightTier(shiftCost);
    const spec = resolveShiftDeploySpec(shiftCost);
    audioManager.playCardLanding(shiftCost);
    log(
      `Shift Length ${shiftCost} (${tier}) [${engineMode}] — ${spec.descriptiveName} (${spec.filename})`
    );
  };

  const triggerFullAttack = (heavy: boolean) => {
    audioManager.playAttack('INITIATE', undefined, { heavy });
    log(
      `${heavy ? 'Heavy' : 'Standard'} Attack Launch + 240ms Impact [${engineMode}]`
    );
    window.setTimeout(() => {
      audioManager.playAttack('IMPACT', undefined, { heavy });
      setNowPlaying(audioManager.getLastPlayedSfxSpec());
    }, 240);
  };

  const triggerRapidBurst = () => {
    audioManager.playCardLanding(2);
    window.setTimeout(() => audioManager.playCardLanding(7), 120);
    window.setTimeout(() => audioManager.playAttack('IMPACT'), 250);
    window.setTimeout(() => audioManager.playDirectStrike(), 420);
    log(`Rapid Multi-Event Burst (Shift 2 -> Shift 7 -> Impact -> Direct Strike) [${engineMode}]`);
  };

  const selectedV1Profile = getShiftLandingProfile(selectedShift);
  const selectedV2Spec = resolveShiftDeploySpec(selectedShift);

  const filteredLibraryAssets = SFX_LIBRARY_ASSETS.filter((a) => {
    if (libraryFilter === 'ASSIGNED') return a.used;
    if (libraryFilter === 'UNUSED') return !a.used;
    return true;
  });

  const assignedCount = SFX_LIBRARY_ASSETS.filter((a) => a.used).length;
  const unusedCount = SFX_LIBRARY_ASSETS.length - assignedCount;

  return (
    <div
      data-testid="audio-audition-workbench"
      className="min-h-screen w-full bg-[#1a1511] text-[#f5efe6] p-4 sm:p-6 font-sans overflow-y-auto"
    >
      <div className="max-w-5xl mx-auto space-y-5">
        {/* Header + A/B Engine Switcher */}
        <header className="border-b border-amber-700/40 pb-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-[0.2em] text-amber-400 font-bold">
              Development-Only Audio Audition Workbench (V2 Library + V1 A/B)
            </p>
            <h1 className="text-2xl font-serif font-bold text-[#fdf7ec] mt-1">
              BOOKING WARS — Sound Library &amp; SFX Review
            </h1>
            <p className="text-xs text-stone-400 mt-1">
              29 WAV library files ({assignedCount} assigned, {unusedCount} unused) · Zero IndexedDB / localStorage writes.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="audition-mode-v2"
              onClick={() => handleToggleEngineMode('LIBRARY_V2')}
              className={`px-3 py-2 rounded-lg border text-xs font-bold transition ${
                engineMode === 'LIBRARY_V2'
                  ? 'bg-emerald-800/80 border-emerald-400 text-emerald-50'
                  : 'bg-stone-800 border-stone-600 text-stone-300 hover:bg-stone-700'
              }`}
            >
              Library V2 (WAVs)
            </button>
            <button
              type="button"
              data-testid="audition-mode-v1"
              onClick={() => handleToggleEngineMode('SYNTH_V1')}
              className={`px-3 py-2 rounded-lg border text-xs font-bold transition ${
                engineMode === 'SYNTH_V1'
                  ? 'bg-amber-800/80 border-amber-400 text-amber-50'
                  : 'bg-stone-800 border-stone-600 text-stone-300 hover:bg-stone-700'
              }`}
            >
              Synth V1 (Preserved)
            </button>
            <a
              href="/"
              className="px-3 py-2 rounded-lg bg-stone-800 hover:bg-stone-700 border border-stone-600 text-xs font-semibold text-stone-200"
            >
              Exit to Game
            </a>
          </div>
        </header>

        {/* Live Telemetry + Now Playing Banner */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-3 bg-[#241d17] border border-amber-800/40 rounded-xl p-4 text-sm">
          <div>
            <span className="text-stone-400 text-xs uppercase block">Active Music Track</span>
            <strong className="text-amber-300">{activeTrack ?? 'NONE (Stopped)'}</strong>
            <span className="block text-[11px] text-stone-400 mt-0.5">
              Autoplay: {autoplayBlocked ? 'Blocked (click any button)' : 'Unlocked'}
            </span>
          </div>
          <div data-testid="audition-now-playing" className="md:col-span-2">
            <span className="text-stone-400 text-xs uppercase block">
              Last Triggered SFX ({engineMode === 'LIBRARY_V2' ? 'Library V2' : 'Synth V1 Comparison'})
            </span>
            {nowPlaying ? (
              <div className="text-xs space-y-0.5 mt-0.5">
                <div className="text-emerald-300 font-semibold">
                  {nowPlaying.descriptiveName}{' '}
                  <span className="text-stone-400 font-normal">({nowPlaying.soundId})</span>
                </div>
                <div className="text-amber-200/90 font-mono text-[11px]">
                  Asset: {engineMode === 'LIBRARY_V2' ? nowPlaying.filename : 'Procedural WebAudio (sfxSynth.ts V1)'}
                </div>
                <div className="text-stone-400 text-[11px]">{nowPlaying.reason}</div>
              </div>
            ) : (
              <span className="text-stone-400 text-xs">No SFX triggered yet.</span>
            )}
          </div>
        </section>

        {/* Live Session Mix Controls */}
        <section className="bg-[#241d17] border border-amber-800/40 rounded-xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold uppercase tracking-wider text-amber-300">
              1. Live Mix &amp; Music Bed Balance (Session Only)
            </h2>
            <button
              type="button"
              data-testid="audition-master-mute"
              onClick={handleToggleMute}
              className={`px-3 py-1.5 rounded-lg border text-xs font-bold transition ${
                sessionMuted
                  ? 'bg-red-900/70 border-red-500 text-red-100'
                  : 'bg-emerald-900/50 border-emerald-600/60 text-emerald-100'
              }`}
            >
              {sessionMuted ? 'Master Muted (Click Unmute)' : 'Master Active (Mute)'}
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <label className="flex flex-col gap-1">
              <span className="flex justify-between text-stone-300 font-semibold">
                <span>Music Volume</span>
                <span className="text-amber-300">{sessionMusicVol}%</span>
              </span>
              <input
                type="range"
                data-testid="audition-music-volume"
                min={0}
                max={100}
                value={sessionMusicVol}
                onChange={(e) => handleMusicVolumeChange(Number(e.target.value))}
                className="accent-amber-500"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="flex justify-between text-stone-300 font-semibold">
                <span>SFX Volume</span>
                <span className="text-amber-300">{sessionSfxVol}%</span>
              </span>
              <input
                type="range"
                data-testid="audition-sfx-volume"
                min={0}
                max={100}
                value={sessionSfxVol}
                onChange={(e) => handleSfxVolumeChange(Number(e.target.value))}
                className="accent-amber-500"
              />
            </label>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                audioManager.setScreenContext('MAIN_MENU', false);
                log(`Transition -> MAIN_MENU (${AUDIO_TRACK_PATHS.MAIN_MENU})`);
              }}
              className="px-2.5 py-2 rounded-lg bg-amber-900/50 hover:bg-amber-800/60 border border-amber-700/50 text-xs font-semibold"
            >
              Main Menu Music
            </button>
            <button
              type="button"
              onClick={() => {
                audioManager.resetMatchHealthTracker();
                audioManager.setScreenContext('BATTLEFIELD', true);
                log(`Crossfade -> GAMEPLAY (${AUDIO_TRACK_PATHS.GAMEPLAY})`);
              }}
              className="px-2.5 py-2 rounded-lg bg-amber-900/50 hover:bg-amber-800/60 border border-amber-700/50 text-xs font-semibold"
            >
              Gameplay Music
            </button>
            <button
              type="button"
              onClick={() => {
                audioManager.resetMatchHealthTracker();
                audioManager.setScreenContext('BATTLEFIELD', true);
                audioManager.syncMatchHealth(makeHealthProbeState(30, 30));
                audioManager.syncMatchHealth(makeHealthProbeState(15, 30));
                log(`50% Health Warning (${AUDIO_TRACK_PATHS.HALF_HEALTH})`);
              }}
              className="px-2.5 py-2 rounded-lg bg-orange-900/60 hover:bg-orange-800/70 border border-orange-600/50 text-xs font-semibold"
            >
              50% Warning
            </button>
            <button
              type="button"
              onClick={() => {
                audioManager.resetMatchHealthTracker();
                audioManager.setScreenContext('BATTLEFIELD', true);
                audioManager.syncMatchHealth(makeHealthProbeState(30, 30));
                audioManager.syncMatchHealth(makeHealthProbeState(3, 30));
                log(`10% Critical Warning (${AUDIO_TRACK_PATHS.VERY_LOW_HEALTH})`);
              }}
              className="px-2.5 py-2 rounded-lg bg-red-900/60 hover:bg-red-800/70 border border-red-600/50 text-xs font-semibold"
            >
              10% Critical
            </button>
            <button
              type="button"
              onClick={() => {
                audioManager.stopMatchAudio();
                log('Fade Out All Music Tracks');
              }}
              className="px-2.5 py-2 rounded-lg bg-stone-800 hover:bg-stone-700 border border-stone-600 text-xs font-semibold"
            >
              Stop Music
            </button>
          </div>
        </section>

        {/* Shift Length 1–10 Card Deployments */}
        <section className="bg-[#241d17] border border-amber-800/40 rounded-xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold uppercase tracking-wider text-amber-300">
                2. Card Deployment — Shift Length 1–10 Progression
              </h2>
              <p className="text-xs text-stone-400">
                Shift 1–3 light contact → Shift 4–6 medium wooden hit → Shift 7–9 heavy stone slam → Shift 10 signature crash.
              </p>
            </div>
            <button
              type="button"
              data-testid="audition-replay-shift"
              onClick={() => triggerShift(selectedShift)}
              className="px-3 py-1.5 rounded-lg bg-amber-700/70 hover:bg-amber-600/80 border border-amber-400/60 text-xs font-bold"
            >
              Replay Shift {selectedShift}
            </button>
          </div>
          <div className="grid grid-cols-5 sm:grid-cols-10 gap-2">
            {SHIFT_LEVELS.map((lvl) => {
              const isSelected = selectedShift === lvl;
              const tier = getShiftWeightTier(lvl);
              const tone =
                tier === 'LOW'
                  ? 'border-stone-500/60 bg-stone-800/80 hover:bg-stone-700'
                  : tier === 'MEDIUM'
                    ? 'border-amber-600/60 bg-amber-900/40 hover:bg-amber-800/50'
                    : 'border-red-500/60 bg-red-950/60 hover:bg-red-900/60';
              return (
                <button
                  key={lvl}
                  type="button"
                  data-testid={`audition-shift-${lvl}`}
                  onClick={() => triggerShift(lvl)}
                  className={`px-2 py-2.5 rounded-lg border text-xs font-bold transition flex flex-col items-center ${tone} ${
                    isSelected ? 'ring-2 ring-amber-400' : ''
                  }`}
                >
                  <span>Shift {lvl}</span>
                  <span className="text-[10px] font-normal text-stone-300">{tier}</span>
                </button>
              );
            })}
          </div>
          <div
            data-testid="audition-selected-shift"
            className="text-xs text-stone-300 bg-[#1b1510] rounded-lg px-3 py-2 border border-stone-800 flex flex-wrap justify-between gap-2"
          >
            <span>
              <strong>Shift {selectedShift}</strong> ({selectedV1Profile.tier} · V1 wood {selectedV1Profile.woodKnockHz} Hz)
            </span>
            <span className="font-mono text-[11px] text-amber-300">
              V2: {selectedV2Spec.filename} (gain {selectedV2Spec.gain}, rate {selectedV2Spec.playbackRate}x)
            </span>
          </div>
        </section>

        {/* Supervisor & Individual Card Overrides */}
        <section className="bg-[#241d17] border border-amber-800/40 rounded-xl p-4 space-y-3">
          <h2 className="text-sm font-bold uppercase tracking-wider text-amber-300">
            3. Supervisor Deployments &amp; Signature Card Overrides
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {SUPERVISOR_AUDITION_ITEMS.map((sup) => (
              <button
                key={sup.id}
                type="button"
                data-testid={`audition-supervisor-${sup.id}`}
                onClick={() => {
                  audioManager.playCardLanding(sup.shiftCost, undefined, {
                    templateId: sup.templateId,
                    cardType: 'CHARACTER',
                    shiftCost: sup.shiftCost,
                    isSupervisor: true,
                  });
                  const spec = sup.templateId ? SFX_CARD_ID_OVERRIDES[sup.templateId] : null;
                  log(
                    `Supervisor: ${sup.label} -> ${spec?.filename ?? 'Akali_Play_Stinger.m4a'}`
                  );
                }}
                className="px-3 py-2 rounded-lg bg-purple-950/60 hover:bg-purple-900/60 border border-purple-500/40 text-xs font-semibold text-left"
              >
                {sup.label}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-1">
            {NOTABLE_CARD_OVERRIDES.map((c) => (
              <button
                key={c.templateId}
                type="button"
                data-testid={`audition-card-${c.templateId}`}
                onClick={() => {
                  audioManager.playCardAction({
                    templateId: c.templateId,
                    cardType: c.cardType,
                    shiftCost: c.shiftCost,
                  });
                  const spec = SFX_CARD_ID_OVERRIDES[c.templateId];
                  log(`Card Override: ${c.label} -> ${spec?.filename}`);
                }}
                className="px-2.5 py-2 rounded-lg bg-indigo-950/50 hover:bg-indigo-900/60 border border-indigo-500/40 text-xs font-semibold"
              >
                {c.label}
              </button>
            ))}
          </div>
        </section>

        {/* Combat, Mechanics & Game Events */}
        <section className="bg-[#241d17] border border-amber-800/40 rounded-xl p-4 space-y-3">
          <h2 className="text-sm font-bold uppercase tracking-wider text-amber-300">
            4. Combat, Card Mechanics &amp; Match Outcomes
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <button
              type="button"
              data-testid="audition-attack-launch"
              onClick={() => {
                audioManager.playAttack('INITIATE');
                log('Attack Launch (Standard Rotating Pool)');
              }}
              className="px-3 py-2 rounded-lg bg-stone-800 hover:bg-stone-700 border border-stone-600 text-xs font-semibold"
            >
              Attack Launch (Std)
            </button>
            <button
              type="button"
              data-testid="audition-attack-launch-heavy"
              onClick={() => {
                audioManager.playAttack('INITIATE', undefined, { heavy: true });
                log('Attack Launch (Heavy / Supervisor)');
              }}
              className="px-3 py-2 rounded-lg bg-stone-800 hover:bg-stone-700 border border-stone-600 text-xs font-semibold"
            >
              Attack Launch (Heavy)
            </button>
            <button
              type="button"
              data-testid="audition-attack-impact"
              onClick={() => {
                audioManager.playAttack('IMPACT');
                log('Attack Impact (Standard)');
              }}
              className="px-3 py-2 rounded-lg bg-stone-800 hover:bg-stone-700 border border-stone-600 text-xs font-semibold"
            >
              Attack Impact (Std)
            </button>
            <button
              type="button"
              data-testid="audition-attack-full"
              onClick={() => triggerFullAttack(false)}
              className="px-3 py-2 rounded-lg bg-amber-900/50 hover:bg-amber-800/60 border border-amber-700/50 text-xs font-semibold"
            >
              Attack: Launch + 240ms Hit
            </button>
            <button
              type="button"
              data-testid="audition-equipment"
              onClick={() => {
                audioManager.playEquipmentAttach();
                log('Equipment Attachment');
              }}
              className="px-3 py-2 rounded-lg bg-stone-800 hover:bg-stone-700 border border-stone-600 text-xs font-semibold"
            >
              Equipment Attach
            </button>
            <button
              type="button"
              data-testid="audition-equipment-destroy"
              onClick={() => {
                audioManager.playEquipmentDestroy();
                log('Equipment Destroy / Recall');
              }}
              className="px-3 py-2 rounded-lg bg-stone-800 hover:bg-stone-700 border border-stone-600 text-xs font-semibold"
            >
              Equipment Destroy
            </button>
            <button
              type="button"
              data-testid="audition-incident"
              onClick={() => {
                audioManager.playIncident();
                log('Incident Authorization');
              }}
              className="px-3 py-2 rounded-lg bg-sky-950/70 hover:bg-sky-900/70 border border-sky-600/50 text-xs font-semibold"
            >
              Incident Authorization
            </button>
            <button
              type="button"
              data-testid="audition-policy"
              onClick={() => {
                audioManager.playPolicy();
                log('Policy Activation (Decree)');
              }}
              className="px-3 py-2 rounded-lg bg-indigo-950/70 hover:bg-indigo-900/70 border border-indigo-500/50 text-xs font-semibold"
            >
              Policy Activation
            </button>
            <button
              type="button"
              data-testid="audition-heal"
              onClick={() => {
                audioManager.playHeal();
                log('Healing / Morale Restore');
              }}
              className="px-3 py-2 rounded-lg bg-emerald-950/70 hover:bg-emerald-900/70 border border-emerald-500/50 text-xs font-semibold"
            >
              Healing / Restore
            </button>
            <button
              type="button"
              data-testid="audition-shield-block"
              onClick={() => {
                audioManager.playShieldBlock();
                log('Shield / Buffer Block');
              }}
              className="px-3 py-2 rounded-lg bg-cyan-950/70 hover:bg-cyan-900/70 border border-cyan-500/50 text-xs font-semibold"
            >
              Shield / Buffer Block
            </button>
            <button
              type="button"
              data-testid="audition-buff"
              onClick={() => {
                audioManager.playBuff();
                log('Buff / Stat Increase');
              }}
              className="px-3 py-2 rounded-lg bg-emerald-900/40 hover:bg-emerald-800/50 border border-emerald-600/40 text-xs font-semibold"
            >
              Buff / Stat Increase
            </button>
            <button
              type="button"
              data-testid="audition-debuff"
              onClick={() => {
                audioManager.playDebuff();
                log('Debuff / Silence / Hold');
              }}
              className="px-3 py-2 rounded-lg bg-rose-950/60 hover:bg-rose-900/60 border border-rose-600/40 text-xs font-semibold"
            >
              Debuff / Silence
            </button>
            <button
              type="button"
              data-testid="audition-defeat-unit"
              onClick={() => {
                audioManager.playCharacterDefeat();
                log('Character Defeat / Clock-Out');
              }}
              className="px-3 py-2 rounded-lg bg-stone-800 hover:bg-stone-700 border border-stone-600 text-xs font-semibold"
            >
              Character Defeat
            </button>
            <button
              type="button"
              data-testid="audition-direct-strike"
              onClick={() => {
                audioManager.playDirectStrike();
                log('Signature Direct Strike');
              }}
              className="px-3 py-2 rounded-lg bg-red-900/60 hover:bg-red-800/70 border border-red-500/60 text-xs font-bold"
            >
              Direct Strike
            </button>
            <button
              type="button"
              data-testid="audition-victory"
              onClick={() => {
                audioManager.playMatchOutcome('VICTORY');
                log('Match Victory Fanfare');
              }}
              className="px-3 py-2 rounded-lg bg-amber-800/70 hover:bg-amber-700/80 border border-amber-400/60 text-xs font-bold"
            >
              Match Victory
            </button>
            <button
              type="button"
              data-testid="audition-defeat-match"
              onClick={() => {
                audioManager.playMatchOutcome('DEFEAT');
                log('Match Defeat Stinger');
              }}
              className="px-3 py-2 rounded-lg bg-stone-900 hover:bg-stone-800 border border-red-700/50 text-xs font-bold"
            >
              Match Defeat
            </button>
          </div>
          <div className="pt-1 flex flex-wrap gap-2">
            <button
              type="button"
              data-testid="audition-turn-start"
              onClick={() => {
                audioManager.playTurnStart();
                log('Turn / Shift Advance');
              }}
              className="px-3 py-2 rounded-lg bg-stone-800 hover:bg-stone-700 border border-stone-600 text-xs font-semibold"
            >
              Turn Advance
            </button>
            <button
              type="button"
              data-testid="audition-rapid-burst"
              onClick={triggerRapidBurst}
              className="px-3 py-2 rounded-lg bg-amber-800/60 hover:bg-amber-700/70 border border-amber-500/50 text-xs font-semibold"
            >
              Rapid Multi-Event Burst (Limiter Check)
            </button>
          </div>
        </section>

        {/* Complete 29-File Raw Library Browser */}
        <section className="bg-[#241d17] border border-amber-800/40 rounded-xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold uppercase tracking-wider text-amber-300">
              5. Complete Downloaded Library Browser ({SFX_LIBRARY_ASSETS.length} WAV Assets)
            </h2>
            <div className="flex gap-1.5 text-xs">
              {(['ALL', 'ASSIGNED', 'UNUSED'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setLibraryFilter(tab)}
                  className={`px-2.5 py-1 rounded border font-semibold ${
                    libraryFilter === tab
                      ? 'bg-amber-700/70 border-amber-400 text-amber-50'
                      : 'bg-stone-800 border-stone-600 text-stone-300'
                  }`}
                >
                  {tab === 'ALL'
                    ? `All (${SFX_LIBRARY_ASSETS.length})`
                    : tab === 'ASSIGNED'
                      ? `Assigned (${assignedCount})`
                      : `Unused (${unusedCount})`}
                </button>
              ))}
            </div>
          </div>
          <div
            data-testid="audition-library-list"
            className="grid grid-cols-1 md:grid-cols-2 gap-2 max-h-96 overflow-y-auto pr-1"
          >
            {filteredLibraryAssets.map((asset) => (
              <div
                key={asset.assetId}
                className="flex items-center justify-between gap-2 bg-[#1a1511] border border-stone-800 rounded-lg px-3 py-2"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-semibold text-stone-100 truncate">
                      {asset.descriptiveName}
                    </span>
                    <span
                      className={`text-[10px] px-1.5 py-0.5 rounded font-bold ${
                        asset.used
                          ? 'bg-emerald-900/70 text-emerald-200'
                          : 'bg-stone-700 text-stone-300'
                      }`}
                    >
                      {asset.used ? 'USED' : 'UNUSED'}
                    </span>
                  </div>
                  <div className="text-[11px] font-mono text-stone-400 truncate">
                    {asset.filename} · {asset.durationSec.toFixed(2)}s · {asset.channels}ch
                  </div>
                </div>
                <button
                  type="button"
                  data-testid={`audition-raw-${asset.assetId}`}
                  onClick={() => {
                    audioManager.playLibraryAssetDirect(asset.assetId, { fullLength: true });
                    log(`Raw Library Asset: ${asset.descriptiveName} (${asset.filename})`);
                  }}
                  className="shrink-0 px-2.5 py-1.5 rounded bg-amber-800/70 hover:bg-amber-700 text-xs font-bold text-amber-50"
                >
                  Play
                </button>
              </div>
            ))}
          </div>
        </section>

        {/* Status Log */}
        <footer
          data-testid="audition-status-log"
          className="text-xs text-stone-300 bg-[#120e0b] border border-stone-800 rounded-lg p-3 font-mono"
        >
          {lastEvent}
        </footer>
      </div>
    </div>
  );
};
