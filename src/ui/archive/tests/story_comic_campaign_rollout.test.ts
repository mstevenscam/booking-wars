import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import ReactDOMServer from 'react-dom/server';
import { FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN } from '../../story';
import { getEncounterComicScene, registerableComicScenes } from '../../story/comic/comicRegistry';
import { S2_E1_OPENING_COMIC_SCENE } from '../../story/comic/s2e1OpeningShiftHandoff';
import { validateComicScene } from '../../story/comic/comicSchema';
import { STORY_VOICE_CAST, resolveVoiceCastEntry } from '../../story/comic/voiceCast';
import {
  STORY_CHARACTER_REFERENCE_MAP,
  buildCharacterInset,
} from '../../story/comic/characterReferenceMap';
import { CAMPAIGN_AUDIO_MANIFEST } from '../../story/comic/campaignAudioManifest';
import { ComicPlayer, ComicAudioLike, ComicClock, COMIC_SPEED_FACTOR } from '../../story/comic/comicPlayer';
import { ComicStoryModalPlayer } from '../../story/comic/ComicStoryModalPlayer';
import { settingsService } from '../../settingsService';
import type { CombatSpeed } from '../../settingsService';

const PUBLIC_DIR = path.resolve(process.cwd(), 'public');
const COMIC_SRC_DIR = path.resolve(process.cwd(), 'src/ui/story/comic');

function assertPublicAssetExists(publicUrl: string, context: string): void {
  assert.ok(publicUrl.startsWith('/assets/'), `${context}: expected /assets/ URL, got ${publicUrl}`);
  const abs = path.join(PUBLIC_DIR, publicUrl.replace(/^\/+/, ''));
  assert.ok(fs.existsSync(abs), `${context}: missing file on disk at ${abs}`);
  const stat = fs.statSync(abs);
  assert.ok(stat.size > 0, `${context}: empty file at ${abs}`);
}

class FakeClock implements ComicClock {
  t = 0;
  private id = 0;
  private q = new Map<number, { at: number; fn: () => void }>();
  setTimeout(fn: () => void, ms: number) {
    const i = ++this.id;
    this.q.set(i, { at: this.t + ms, fn });
    return i;
  }
  clearTimeout(h: unknown) {
    this.q.delete(h as number);
  }
  now = () => this.t;
  advance(ms: number) {
    const end = this.t + ms;
    for (;;) {
      const next = [...this.q.entries()]
        .filter(([, v]) => v.at <= end)
        .sort((a, b) => a[1].at - b[1].at)[0];
      if (!next) break;
      this.q.delete(next[0]);
      this.t = next[1].at;
      next[1].fn();
    }
    this.t = end;
  }
}

class TrackingAudio implements ComicAudioLike {
  volume = 1;
  muted = false;
  currentTime = 0;
  paused = true;
  preload = '';
  onplay: (() => void) | null = null;
  onended: (() => void) | null = null;
  onerror: ((e?: unknown) => void) | null = null;
  constructor(public src: string) {}
  play() {
    this.paused = false;
    return Promise.resolve();
  }
  pause() {
    this.paused = true;
  }
  end() {
    this.paused = true;
    this.onended?.();
  }
}

test('all 24 encounters are registered in comicRegistry and S2-E1 stays pinned to pilot', () => {
  const allEncounters = FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN.stages.flatMap((s) => s.encounters);
  assert.equal(allEncounters.length, 24);
  assert.equal(registerableComicScenes().length, 24);

  for (const enc of allEncounters) {
    const scene = getEncounterComicScene(enc.id, 'PRE');
    assert.ok(scene, `Expected comic scene for ${enc.id}`);
    assert.deepEqual(validateComicScene(scene), [], `Invalid scene for ${enc.id}`);
    assert.ok(scene.panels.length >= 3 && scene.panels.length <= 4, `${enc.id} panel count ${scene.panels.length}`);
  }

  assert.equal(getEncounterComicScene('s2-e1-walkout-dawn', 'PRE'), S2_E1_OPENING_COMIC_SCENE);
});

test('all panel images, characterInset portraits, and beat audioSrc files exist on disk under public/', () => {
  const allEncounters = FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN.stages.flatMap((s) => s.encounters);
  const pendingQuotaEncounters = new Set([
    's7-e2-audit-tribunal',
    's7-e3-boss-auditor',
    's8-e1-last-defenders',
    's8-e2-original-order',
    's8-e3-boss-first-registrar',
  ]);

  for (const enc of allEncounters) {
    const scene = getEncounterComicScene(enc.id, 'PRE')!;
    for (const panel of scene.panels) {
      assert.ok(panel.imageSrc, `${enc.id}/${panel.id} missing imageSrc`);
      assertPublicAssetExists(panel.imageSrc, `${enc.id}/${panel.id}`);
      if (panel.characterInset) {
        assertPublicAssetExists(panel.characterInset.src, `${enc.id}/${panel.id} inset`);
      }
    }

    for (const beat of scene.beats) {
      if (beat.audioSrc) {
        assertPublicAssetExists(beat.audioSrc, `${enc.id}/${beat.id} audio`);
      }
      if (pendingQuotaEncounters.has(enc.id) && beat.id !== `${enc.id}-b-close`) {
        assert.equal(
          beat.audioSrc,
          undefined,
          `${enc.id}/${beat.id} is PENDING_QUOTA and must omit audioSrc to prevent 404s`
        );
      }
    }
  }
});

test('100% verbatim dialogue equality vs campaign.ts and all speakers mapped in voiceCast.ts', () => {
  for (const stage of FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN.stages) {
    stage.encounters.forEach((enc, encIdx) => {
      const scene = getEncounterComicScene(enc.id, 'PRE')!;
      const expectedLines =
        enc.id === 's2-e1-walkout-dawn'
          ? [...(enc.preMatchDialogue?.lines ?? [])]
          : [
              ...(encIdx === 0 && stage.introSequence ? stage.introSequence.lines : []),
              ...(enc.preMatchDialogue?.lines ?? []),
            ];

      const balloonBeats = scene.beats.filter((b) => b.kind === 'BALLOON');
      assert.equal(
        balloonBeats.length,
        expectedLines.length,
        `${enc.id}: expected ${expectedLines.length} dialogue beats, got ${balloonBeats.length}`
      );

      expectedLines.forEach((line, i) => {
        const beat = balloonBeats[i];
        assert.equal(beat.text, line.text, `${enc.id} line ${i} text mismatch`);
        assert.equal(beat.speakerId, line.speakerId, `${enc.id} line ${i} speaker mismatch`);
        if (beat.speakerId) {
          assert.ok(
            resolveVoiceCastEntry(beat.speakerId),
            `${enc.id} speaker ${beat.speakerId} missing in STORY_VOICE_CAST`
          );
        }
      });

      for (const beat of scene.beats) {
        if (beat.speakerId) {
          assert.ok(STORY_VOICE_CAST[beat.speakerId], `Missing voiceCast entry for ${beat.speakerId}`);
        }
      }
    });
  }
});

test('characterReferenceMap covers all 19 characters, Google Flow assets, SILENT_POV, and MISSING_VISUAL_REF', () => {
  const campaignCharIds = Object.keys(FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN.characters);
  assert.equal(campaignCharIds.length, 19);

  for (const charId of campaignCharIds) {
    const ref = STORY_CHARACTER_REFERENCE_MAP[charId];
    assert.ok(ref, `Missing character reference for ${charId}`);
    if (ref.status === 'VERIFIED') {
      assert.ok(ref.primaryPortraitSrc, `${charId} VERIFIED must have primaryPortraitSrc`);
      assertPublicAssetExists(ref.primaryPortraitSrc, `charRef:${charId}`);
    } else {
      assert.equal(ref.primaryPortraitSrc, null, `${charId} non-verified must have null portrait`);
      assert.equal(buildCharacterInset(charId, 'RIGHT'), undefined);
    }
    for (const p of ref.scenePanelRefs ?? []) {
      assertPublicAssetExists(p, `charRef:${charId}:panelRef`);
    }
  }

  // Google Flow canonical characters
  assert.equal(STORY_CHARACTER_REFERENCE_MAP['vicky-kao'].primaryPortraitSrc, '/assets/story/comic/shared/flow/vicky_kao_flow.jpg');
  assert.equal(STORY_CHARACTER_REFERENCE_MAP['eva-producer'].primaryPortraitSrc, '/assets/story/comic/shared/flow/eva_producer_flow.jpg');
  assert.equal(STORY_CHARACTER_REFERENCE_MAP['jeff-winch'].primaryPortraitSrc, '/assets/story/comic/shared/flow/jeff_winch_flow.jpg');

  // SILENT_POV
  assert.equal(STORY_CHARACTER_REFERENCE_MAP['recruit-protagonist'].status, 'SILENT_POV');

  // Explicitly flagged MISSING_VISUAL_REF (zero invented portraits)
  for (const id of ['cage-technologist', 'media-comm-lead', 'film-prod-lead', 's5-studio-clash']) {
    assert.equal(STORY_CHARACTER_REFERENCE_MAP[id].status, 'MISSING_VISUAL_REF', `${id} must be MISSING_VISUAL_REF`);
  }
});

test('PENDING_QUOTA scene (s8-e3) plays cleanly via timed captions across all 5 speeds and reduced motion', async () => {
  const scene = getEncounterComicScene('s8-e3-boss-first-registrar', 'PRE')!;
  const flush = () => new Promise((r) => setImmediate(r));

  for (const speed of ['extra_slow', 'slow', 'normal', 'fast', 'instant'] as CombatSpeed[]) {
    const clock = new FakeClock();
    const audioCalls: TrackingAudio[] = [];
    const player = new ComicPlayer({
      scene,
      speed,
      clock,
      now: clock.now,
      createAudio: (src) => {
        const a = new TrackingAudio(src);
        audioCalls.push(a);
        return a;
      },
    });

    const snap0 = player.getSnapshot();
    assert.equal(snap0.staticMotion, speed === 'instant');
    assert.equal(snap0.motionMs, speed === 'instant' ? 0 : Math.round(snap0.beat.motionMs * COMIC_SPEED_FACTOR[speed]));

    player.play();
    // Advance through narrator-open and 3 dialogue beats (no audioSrc -> timed captions)
    for (let step = 0; step < 6; step++) {
      clock.advance(20000);
      await flush();
      for (const a of audioCalls) {
        if (!a.paused) a.end();
      }
      clock.advance(2000);
    }

    assert.equal(player.getSnapshot().status, 'complete', `Failed to complete at speed=${speed}`);
    // Only the shared closing narrator clip has audioSrc
    assert.equal(audioCalls.length, 1);
    assert.equal(audioCalls[0].src, '/assets/audio/story/shared/narrator-ready.mp3');
    player.dispose();
  }

  // Reduced motion forces staticMotion regardless of speed
  const rmPlayer = new ComicPlayer({
    scene,
    speed: 'normal',
    reducedMotion: true,
    clock: new FakeClock(),
    createAudio: null,
  });
  assert.equal(rmPlayer.getSnapshot().staticMotion, true);
  assert.equal(rmPlayer.getSnapshot().motionMs, 0);
  rmPlayer.dispose();
});

test('campaignAudioManifest reports 19 voiced encounters, 91 generated, 18 pending_quota, and zero API keys in comic/', () => {
  assert.equal(CAMPAIGN_AUDIO_MANIFEST.fullyVoicedEncounters.length, 19);
  assert.equal(CAMPAIGN_AUDIO_MANIFEST.generatedClipCount, 91);
  assert.equal(CAMPAIGN_AUDIO_MANIFEST.pendingQuotaClipCount, 18);

  const files = fs.readdirSync(COMIC_SRC_DIR).filter((f) => f.endsWith('.ts') || f.endsWith('.tsx'));
  for (const file of files) {
    const content = fs.readFileSync(path.join(COMIC_SRC_DIR, file), 'utf8');
    assert.ok(!/sk_[a-zA-Z0-9]{20,}/.test(content), `Potential API key found in ${file}`);
    assert.ok(!/api\.elevenlabs\.io/i.test(content), `Forbidden ElevenLabs API URL in ${file}`);
    assert.ok(!/xi-api-key/i.test(content), `Forbidden ElevenLabs header in ${file}`);
  }
});

test('representative 8-stage ComicStoryModalPlayer render, cross-stage continuity, and audioUnavailable caption fallback', () => {
  const representativeIds = [
    's1-e1-unusual-welcome',
    's2-e1-walkout-dawn',
    's2-e2-picket-line',
    's3-e1-broken-network',
    's3-e3-boss-hex',
    's4-e3-boss-voss',
    's5-e2-experimental-ops',
    's5-e3-boss-jester',
    's6-e3-boss-marshal',
    's7-e3-boss-auditor',
    's8-e3-boss-first-registrar',
  ];

  for (const encId of representativeIds) {
    const scene = getEncounterComicScene(encId, 'PRE')!;
    const html = ReactDOMServer.renderToStaticMarkup(
      React.createElement(ComicStoryModalPlayer, {
        scene,
        autoStart: false,
        onFinish: () => {},
        createAudio: null,
      })
    );
    assert.ok(html.includes(`data-scene-id="${scene.id}"`), `${encId} failed to render`);
    assert.ok(html.includes('data-testid="comic-caption"'), `${encId} missing opening caption`);
  }

  // Cross-stage continuity: counter-handoff (Senior Work-Study + Matt) never appears outside s2-e1 / s4-e2
  const allowedCounterHandoff = new Set(['s2-e1-walkout-dawn', 's4-e2-tribunal-shifts']);
  for (const scene of registerableComicScenes()) {
    for (const panel of scene.panels) {
      if (panel.imageSrc === '/assets/story/comic/s2-e1/panel-02-counter-handoff.jpg') {
        assert.ok(
          allowedCounterHandoff.has(scene.encounterId),
          `Unexpected panel-02-counter-handoff.jpg in ${scene.encounterId}`
        );
      }
    }
  }

  // s3-e1 missing-ref uses rack/chute plate with no characterInset
  const s3e1 = getEncounterComicScene('s3-e1-broken-network', 'PRE')!;
  assert.equal(s3e1.panels.find((p) => p.id.endsWith('-p-challenge'))?.characterInset, undefined);

  // s4-e3 uses Google Flow Vicky portrait inset
  const s4e3 = getEncounterComicScene('s4-e3-boss-voss', 'PRE')!;
  assert.equal(
    s4e3.panels.find((p) => p.id.endsWith('-p-challenge'))?.characterInset?.src,
    '/assets/story/comic/shared/flow/vicky_kao_flow.jpg'
  );

  // s5-e3 dual-cart alignment: media-comm-lead TOP_RIGHT/RIGHT, film-prod-lead TOP_LEFT/LEFT
  const s5e3 = getEncounterComicScene('s5-e3-boss-jester', 'PRE')!;
  const s5e3Pre0 = s5e3.beats.find((b) => b.id === 's5-e3-boss-jester-b-pre-0')!;
  const s5e3Pre1 = s5e3.beats.find((b) => b.id === 's5-e3-boss-jester-b-pre-1')!;
  assert.equal(s5e3Pre0.anchor, 'TOP_RIGHT');
  assert.equal(s5e3Pre0.side, 'RIGHT');
  assert.equal(s5e3Pre1.anchor, 'TOP_LEFT');
  assert.equal(s5e3Pre1.side, 'LEFT');

  // s7-e3 Eva + Google Flow Vicky & s8-e3 Google Flow Jeff Winch
  const s7e3 = getEncounterComicScene('s7-e3-boss-auditor', 'PRE')!;
  assert.equal(s7e3.panels.find((p) => p.id.endsWith('-p4-vicky'))?.characterInset?.src, '/assets/story/comic/shared/flow/vicky_kao_flow.jpg');
  const s8e3 = getEncounterComicScene('s8-e3-boss-first-registrar', 'PRE')!;
  assert.equal(s8e3.panels.find((p) => p.id.endsWith('-p-challenge'))?.characterInset?.src, '/assets/story/comic/shared/flow/jeff_winch_flow.jpg');

  // storyCaptions: false still renders written text + comic-text-only-badge on PENDING_QUOTA beats
  try {
    settingsService.updateSettings({ storyCaptions: false });
    for (const pendingId of ['s7-e3-boss-auditor', 's8-e3-boss-first-registrar']) {
      const scene = getEncounterComicScene(pendingId, 'PRE')!;
      const html = ReactDOMServer.renderToStaticMarkup(
        React.createElement(ComicStoryModalPlayer, {
          scene,
          autoStart: false,
          onFinish: () => {},
          createAudio: null,
        })
      );
      assert.ok(html.includes('data-testid="comic-caption"'), `${pendingId} hid written text when storyCaptions=false`);
      assert.ok(html.includes('data-testid="comic-text-only-badge"'), `${pendingId} missing Audio Pending badge`);
    }

    // Whereas voiced S2-E1 beat hides caption when storyCaptions=false and does not show Audio Pending
    const s2e1 = getEncounterComicScene('s2-e1-walkout-dawn', 'PRE')!;
    const s2e1Html = ReactDOMServer.renderToStaticMarkup(
      React.createElement(ComicStoryModalPlayer, {
        scene: s2e1,
        autoStart: false,
        onFinish: () => {},
        createAudio: null,
      })
    );
    assert.ok(!s2e1Html.includes('data-testid="comic-caption"'));
    assert.ok(!s2e1Html.includes('data-testid="comic-text-only-badge"'));
  } finally {
    settingsService.resetToDefaults();
  }
});
