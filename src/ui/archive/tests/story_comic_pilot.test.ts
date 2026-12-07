import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import ReactDOMServer from 'react-dom/server';
import { FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN } from '../../story';
import { EncounterBriefingModal } from '../../screens/StoryModeScreen';
import { ComicPlayer, ComicAudioLike, ComicClock, COMIC_SPEED_FACTOR } from '../../story/comic/comicPlayer';
import { S2_E1_OPENING_COMIC_SCENE as SCENE } from '../../story/comic/s2e1OpeningShiftHandoff';
import { getEncounterComicScene } from '../../story/comic/comicRegistry';
import { dialogueToFallbackScene, validateComicScene } from '../../story/comic/comicSchema';
import { AudioManager } from '../../audio/audioManager';
import { settingsService, DEFAULT_SETTINGS } from '../../settingsService';
import type { CombatSpeed } from '../../settingsService';

class FakeClock implements ComicClock {
  t = 0;
  private id = 0;
  private q = new Map<number, { at: number; fn: () => void }>();
  setTimeout(fn: () => void, ms: number) { const i = ++this.id; this.q.set(i, { at: this.t + ms, fn }); return i; }
  clearTimeout(h: unknown) { this.q.delete(h as number); }
  now = () => this.t;
  advance(ms: number) {
    const end = this.t + ms;
    for (;;) {
      const next = [...this.q.entries()].filter(([, v]) => v.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
      if (!next) break;
      this.q.delete(next[0]);
      this.t = next[1].at;
      next[1].fn();
    }
    this.t = end;
  }
}

class FakeAudio implements ComicAudioLike {
  volume = 1; muted = false; currentTime = 0; paused = true; preload = '';
  onplay: (() => void) | null = null; onended: (() => void) | null = null; onerror: ((e?: unknown) => void) | null = null;
  playCalls = 0; pauseCalls = 0;
  constructor(public src: string, private mode: 'ok' | 'blocked' | 'fail' = 'ok') {}
  play() {
    this.playCalls++;
    if (this.mode === 'blocked') { const e = new Error('x'); e.name = 'NotAllowedError'; return Promise.reject(e); }
    if (this.mode === 'fail') return Promise.reject(new Error('missing'));
    this.paused = false; return Promise.resolve();
  }
  pause() { this.paused = true; this.pauseCalls++; }
  end() { this.paused = true; this.onended?.(); }
}

function make(opts: { speed?: CombatSpeed; reducedMotion?: boolean; mode?: 'ok' | 'blocked' | 'fail' } = {}) {
  const clock = new FakeClock();
  const created: FakeAudio[] = [];
  const duck: boolean[] = [];
  const player = new ComicPlayer({
    scene: SCENE, speed: opts.speed, reducedMotion: opts.reducedMotion, clock, now: clock.now,
    createAudio: (src) => { const a = new FakeAudio(src, opts.mode); created.push(a); return a; },
    onVoiceDuck: (a) => duck.push(a),
  });
  return { clock, created, duck, player };
}
const flush = () => new Promise((r) => setImmediate(r));

test('S2-E1 scene fidelity: verbatim campaign dialogue, 4 panels, local assets', () => {
  const enc = FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN.stages.flatMap((s) => s.encounters).find((e) => e.id === 's2-e1-walkout-dawn')!;
  const lines = enc.preMatchDialogue!.lines;
  const sws = SCENE.beats.find((b) => b.speakerId === lines[0].speakerId)!;
  const matt = SCENE.beats.find((b) => b.speakerId === lines[1].speakerId)!;
  assert.equal(sws.text, lines[0].text);
  assert.equal(matt.text, lines[1].text);
  assert.equal(sws.side, 'RIGHT');
  assert.equal(matt.side, 'LEFT');
  assert.equal(SCENE.panels.length, 4);
  assert.deepEqual(validateComicScene(SCENE), []);
  assert.equal(SCENE.beats.filter((b) => b.audioSrc).length, 4);
  for (const b of SCENE.beats) if (b.audioSrc) assert.match(b.audioSrc, /^\/assets\/audio\/story\/s2-e1\/s2-e1-[a-z]+-0\d\.mp3$/);
  assert.equal(getEncounterComicScene('s2-e1-walkout-dawn', 'PRE'), SCENE);
  assert.equal(getEncounterComicScene('s1-e1-anything', 'PRE'), undefined);
  assert.equal(getEncounterComicScene('x', 'PRE', { lines: [{ text: 'hi' }] })!.beats.length, 1);
  assert.equal(dialogueToFallbackScene({ lines: [{ speakerId: 'a', text: 'yo', position: 'LEFT' }] }).beats[0].side, 'LEFT');
});

test('plays through all beats with audio, advancing on clip end, then completes without auto-continue', async () => {
  const { clock, created, duck, player } = make();
  player.play();
  await flush();
  assert.equal(created.length, 1);
  assert.match(created[0].src, /narrator-01/);
  assert.deepEqual(duck, [true]);
  created[0].end(); clock.advance(2000);
  assert.equal(player.getSnapshot().beatIndex, 1); // silent rookie beat
  assert.equal(created.length, 1);
  clock.advance(10000);
  assert.equal(player.getSnapshot().beatIndex, 2);
  await flush();
  assert.match(created[1].src, /sws-01/);
  created[1].end(); clock.advance(2000); await flush();
  assert.match(created[2].src, /matt-01/);
  created[2].end(); clock.advance(2000); await flush();
  assert.match(created[3].src, /narrator-02/);
  created[3].end(); clock.advance(2000);
  assert.equal(player.getSnapshot().status, 'complete');
  assert.equal(duck.filter(Boolean).length, duck.filter((d) => !d).length);
});

test('all 5 speeds + reduced motion: motion durations and static mode', () => {
  for (const speed of ['extra_slow', 'slow', 'normal', 'fast', 'instant'] as CombatSpeed[]) {
    const { player } = make({ speed });
    const s = player.getSnapshot();
    assert.equal(s.staticMotion, speed === 'instant', speed);
    assert.equal(s.motionMs, speed === 'instant' ? 0 : Math.round(s.beat.motionMs * COMIC_SPEED_FACTOR[speed]));
  }
  const rm = make({ speed: 'normal', reducedMotion: true }).player.getSnapshot();
  assert.equal(rm.staticMotion, true);
  assert.equal(rm.motionMs, 0);
  const slow = make({ speed: 'extra_slow' }), fast = make({ speed: 'fast' });
  assert.ok(slow.player.getSnapshot().motionMs > fast.player.getSnapshot().motionMs);
});

test('instant speed advances beats without waiting on motion timers', async () => {
  const { clock, player } = make({ speed: 'instant', mode: 'fail' });
  player.play();
  for (let i = 0; i < 10; i++) { await flush(); clock.advance(2000); }
  assert.equal(player.getSnapshot().status, 'complete');
});

test('skip dialogue, skip cinematic, replay, continue', async () => {
  const { created, player } = make();
  let finished = 0;
  const p2 = new ComicPlayer({ scene: SCENE, createAudio: (s) => new FakeAudio(s), clock: new FakeClock(), onFinish: () => finished++ });
  player.play(); await flush();
  player.next(); await flush();
  assert.equal(player.getSnapshot().beatIndex, 1);
  assert.equal(created[0].pauseCalls >= 1, true);
  player.skipCinematic();
  assert.equal(player.getSnapshot().status, 'complete');
  assert.equal(player.getSnapshot().beatIndex, SCENE.beats.length - 1);
  const before = created.length;
  player.replay(true); await flush();
  assert.equal(player.getSnapshot().beatIndex, 0);
  assert.equal(player.getSnapshot().status, 'playing');
  assert.equal(created.length, before + 1);
  p2.skipCinematic(); p2.continueToEncounter();
  assert.equal(finished, 1);
});

test('NO auto-restart: stepping back, pausing, completing, replay(false) never start audio', async () => {
  const { created, player } = make();
  player.play(); await flush();
  player.next(); player.next(); await flush();
  assert.equal(created.length, 2);
  player.previous();
  await flush();
  assert.equal(created.length, 2);
  assert.equal(player.getSnapshot().status, 'paused');
  assert.equal(player.getSnapshot().beatIndex, 1);
  player.skipCinematic();
  player.previous();
  assert.equal(created.length, 2);
  assert.equal(player.getSnapshot().status, 'paused');
  player.replay(false); await flush();
  assert.equal(created.length, 2);
  assert.equal(player.getSnapshot().status, 'paused');
  assert.equal(player.getSnapshot().beatIndex, 0);
  player.play(); await flush();
  assert.equal(created.length, 3); // only explicit Play starts audio
});

test('pause/resume does not recreate clip; dispose stops audio and releases ducking', async () => {
  const { created, duck, player } = make();
  player.play(); await flush();
  player.pause();
  assert.equal(created[0].paused, true);
  player.play(); await flush();
  assert.equal(created.length, 1);
  assert.equal(created[0].playCalls, 2);
  player.dispose();
  assert.equal(created[0].paused, true);
  assert.equal(duck[duck.length - 1], false);
});

test('mute / volume / captions toggles', async () => {
  const { created, player } = make();
  player.play(); await flush();
  player.toggleMute();
  assert.equal(created[0].muted, true);
  assert.equal(player.getSnapshot().muted, true);
  player.setVolume(0.3);
  assert.equal(created[0].volume, 0.3);
  assert.equal(player.getSnapshot().captionsEnabled, true);
  player.toggleCaptions();
  assert.equal(player.getSnapshot().captionsEnabled, false);
});

test('audio failure and autoplay-blocked degrade to timed captions', async () => {
  for (const mode of ['fail', 'blocked'] as const) {
    const { clock, player } = make({ mode });
    player.play(); await flush();
    assert.equal(player.getSnapshot().audioStatus, mode === 'fail' ? 'failed' : 'blocked');
    for (let i = 0; i < 10; i++) { clock.advance(15000); await flush(); }
    assert.equal(player.getSnapshot().status, 'complete', mode);
  }
  const noAudio = new ComicPlayer({ scene: SCENE, createAudio: null, clock: new FakeClock() });
  noAudio.play();
  assert.equal(noAudio.getSnapshot().status, 'playing');
});

test('AudioManager.setVoiceDucking is reference counted and never underflows', () => {
  const m = new AudioManager();
  m.setVoiceDucking(true); m.setVoiceDucking(true);
  const ducked = m.getTargetMusicVolume();
  m.setVoiceDucking(false);
  assert.equal(m.getTargetMusicVolume(), ducked);
  m.setVoiceDucking(false); m.setVoiceDucking(false);
  assert.equal(m.getVoiceDuckCount(), 0);
  assert.ok(m.getTargetMusicVolume() > ducked || ducked === 0);
  m.dispose();
});

test('settings: new fields default, clamp, and preserve existing fields', () => {
  assert.equal(DEFAULT_SETTINGS.storyVoiceVolume, 0.9);
  assert.equal(DEFAULT_SETTINGS.storyCaptions, true);
  assert.equal(DEFAULT_SETTINGS.combatSpeed, 'fast');
  const s = settingsService.updateSettings({ storyVoiceVolume: 7, storyCaptions: false });
  assert.equal(s.storyVoiceVolume, 1);
  assert.equal(s.storyCaptions, false);
  settingsService.updateSettings({ combatSpeed: 'instant' });
  assert.equal(settingsService.getSettings().combatSpeed, 'instant');
  settingsService.resetToDefaults();
});

function renderBriefing(encId: string) {
  const campaign = FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN;
  const stage = campaign.stages.find((s) => s.encounters.some((e) => e.id === encId))!;
  const encounter = stage.encounters.find((e) => e.id === encId)!;
  return ReactDOMServer.renderToStaticMarkup(
    React.createElement(EncounterBriefingModal, {
      campaign, stage, encounter, encounterIndex: stage.encounters.indexOf(encounter), isReplay: false,
      deckResolution: null, deckOptions: [], isResolvingDeck: false, isDeckPickerOpen: false,
      hasConfirmedChoice: false, deckChoiceError: null, isLaunchingEncounter: false, launchError: null,
      placeholderLaunchInfo: null, startEncounterDisabled: false,
      onClose: () => {}, onToggleDeckPicker: () => {}, onSelectDeck: () => {}, onOpenDeckBuilder: () => {}, onStartEncounter: () => {},
    })
  );
}

test('StoryModeScreen briefing: S2-E1 shows comic + preserved chrome; unregistered encounter keeps static dialogue', () => {
  const html = renderBriefing('s2-e1-walkout-dawn');
  assert.ok(html.includes('data-testid="comic-story-player"'));
  assert.ok(html.includes('The Opening Shift Handoff'));
  assert.ok(html.includes('Stage 2: ') && html.includes('Encounter 1 of 3'));
  assert.ok(html.includes('data-testid="story-briefing-close-btn"'));
  assert.ok(html.includes('data-testid="story-start-encounter-btn"'));
  assert.ok(html.includes('data-testid="comic-skip-cinematic-btn"'));
  assert.ok(html.includes('data-testid="comic-continue-btn"'));
  assert.ok(html.includes('Difficulty') && html.includes('Battlefield'));

  const campaign = FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN;
  const stage = campaign.stages[0];
  const baseEnc = stage.encounters[0];
  const unregisteredEnc = { ...baseEnc, id: 'unregistered-encounter-fallback' };
  const html2 = ReactDOMServer.renderToStaticMarkup(
    React.createElement(EncounterBriefingModal, {
      campaign, stage, encounter: unregisteredEnc, encounterIndex: 1, isReplay: false,
      deckResolution: null, deckOptions: [], isResolvingDeck: false, isDeckPickerOpen: false,
      hasConfirmedChoice: false, deckChoiceError: null, isLaunchingEncounter: false, launchError: null,
      placeholderLaunchInfo: null, startEncounterDisabled: false,
      onClose: () => {}, onToggleDeckPicker: () => {}, onSelectDeck: () => {}, onOpenDeckBuilder: () => {}, onStartEncounter: () => {},
    })
  );
  assert.ok(!html2.includes('comic-story-player'));
  assert.ok(html2.includes('Deployment Roster'));
  assert.ok(html2.includes('Mission Briefing'));
});
