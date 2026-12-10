/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Interactive Guided Tutorial — Narration, Production Battlefield & Isolation Tests
 */

import { describe, test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import ReactDOMServer from 'react-dom/server';
import { indexedDB as fakeIDB } from 'fake-indexeddb';

(globalThis as any).indexedDB = fakeIDB;

import { HowToPlayModal } from '../../components/arena/HowToPlayModal';
import { GuidedTutorialOverlay } from '../../components/arena/GuidedTutorialOverlay';
import {
  TUTORIAL_ABILITY_SHOWCASE_CARDS,
  TUTORIAL_PHASE_SEQUENCE,
  TUTORIAL_STEPS,
  applyTutorialAbilityDemo,
  applyTutorialAdvancePhase,
  applyTutorialDeployCard,
  applyTutorialInspectHandCard,
  applyTutorialQueueTick,
  applyTutorialReserveCard,
  applyTutorialSampleClash,
  buildTutorialVisualGameState,
  createInitialTutorialSandboxState,
  resolveActiveTutorialCue,
} from '../../tutorial/tutorialData';
import {
  TutorialNarrationController,
  type AudioElementLike,
} from '../../tutorial/tutorialNarration';
import { settingsService, type CombatSpeed } from '../../settingsService';
import { savedDeckService } from '../savedDeckService';
import { storyProgressService } from '../../story';

function createMockAudioEnvironment(opts: { rejectPlayWith?: Error } = {}) {
  const events: string[] = [];
  const createdAudios: AudioElementLike[] = [];
  let activeAudio: AudioElementLike | null = null;
  let rejectOnce = opts.rejectPlayWith ?? null;

  const createAudio = (src: string): AudioElementLike => {
    const audio: AudioElementLike = {
      src,
      currentTime: 0,
      volume: 1,
      muted: false,
      paused: true,
      preload: 'auto',
      onplay: null,
      onended: null,
      onerror: null,
      ontimeupdate: null,
      play: () => {
        events.push(`play:${src}`);
        if (rejectOnce) {
          const err = rejectOnce;
          rejectOnce = null;
          return Promise.reject(err);
        }
        audio.paused = false;
        audio.onplay?.();
        return Promise.resolve();
      },
      pause: () => {
        events.push(`pause:${src}`);
        audio.paused = true;
      },
    };
    activeAudio = audio;
    createdAudios.push(audio);
    return audio;
  };

  return {
    createAudio,
    events,
    createdAudios,
    getActiveAudio: () => activeAudio,
    advanceTime: (seconds: number) => {
      if (activeAudio) {
        activeAudio.currentTime = seconds;
        activeAudio.ontimeupdate?.();
      }
    },
    finishCurrentAudio: () => {
      activeAudio?.onended?.();
    },
    failCurrentAudio: () => {
      activeAudio?.onerror?.(new Event('error'));
    },
  };
}

describe('Interactive Guided Tutorial — Narration, Production Battlefield & Isolation', () => {
  let savedSettings = settingsService.getSettings();

  beforeEach(() => {
    savedSettings = settingsService.getSettings();
  });

  afterEach(() => {
    settingsService.updateSettings(savedSettings);
  });

  test('1. HowToPlayModal renders Guided Tutorial entry point alongside single stepped box for all 7 written topics', () => {
    let tutorialTriggered = 0;
    const html = ReactDOMServer.renderToStaticMarkup(
      React.createElement(HowToPlayModal, {
        isOpen: true,
        onClose: () => {},
        onStartTutorial: () => {
          tutorialTriggered += 1;
        },
      })
    );

    assert.ok(html.includes('data-testid="how-to-play-tutorial-banner"'));
    assert.ok(html.includes('data-testid="how-to-play-start-tutorial"'));
    assert.ok(html.includes('Guided Tutorial'));
    assert.ok(html.includes('Learn the basics with a quick interactive walkthrough.'));
    assert.ok(html.includes('Step 1 of 7'));
    assert.ok(html.includes('data-testid="how-to-play-active-topic"'));
    assert.ok(html.includes('data-topic-id="objective"'));
    assert.ok(html.includes('data-testid="how-to-play-prev"'));
    assert.ok(html.includes('data-testid="how-to-play-next"'));

    const expectedTopicIds = [
      'objective',
      'turns-phases',
      'playing-cards',
      'combat',
      'stats',
      'abilities-unique',
      'match-completion',
    ];
    for (const id of expectedTopicIds) {
      assert.ok(html.includes(`data-testid="how-to-play-step-tab-${id}"`), `Missing step tab ${id}`);
    }

    // Verify each of the 7 topics renders cleanly one at a time via initialTopicIndex
    expectedTopicIds.forEach((id, idx) => {
      const stepHtml = ReactDOMServer.renderToStaticMarkup(
        React.createElement(HowToPlayModal, {
          isOpen: true,
          onClose: () => {},
          initialTopicIndex: idx,
        })
      );
      assert.ok(stepHtml.includes(`Step ${idx + 1} of 7`));
      assert.ok(stepHtml.includes(`data-topic-id="${id}"`), `Expected active topic ${id}`);
      assert.ok(!/\b(Efficiency|Stamina|Morale)\b/i.test(stepHtml));
    });

    assert.equal(tutorialTriggered, 0);
  });

  test('2. 8 tutorial steps include narration scripts, action requirements, and canonical terminology', () => {
    assert.equal(TUTORIAL_STEPS.length, 8);
    assert.equal(TUTORIAL_STEPS[0].title, 'Welcome to Booking Wars');
    assert.equal(TUTORIAL_STEPS[0].requiresAction, false);
    assert.equal(TUTORIAL_STEPS[TUTORIAL_STEPS.length - 1].title, "You're Ready to Play!");
    assert.equal(TUTORIAL_STEPS[TUTORIAL_STEPS.length - 1].requiresAction, false);

    TUTORIAL_STEPS.forEach((step, idx) => {
      assert.equal(step.stepNumber, idx + 1);
      assert.equal(step.totalSteps, 8);
      assert.ok(step.narrationIntro.length > 20);
      assert.ok(
        step.narrationIntroAudio.startsWith('/assets/audio/tutorial/') &&
          step.narrationIntroAudio.endsWith('.mp3'),
        `Step ${step.stepNumber} must specify intro MP3 path`
      );
      if (idx >= 1 && idx <= 6) {
        assert.equal(step.requiresAction, true, `Step ${step.stepNumber} must pause for player action`);
        assert.ok((step.narrationComplete || '').length > 10, `Step ${step.stepNumber} needs completion line`);
        assert.ok(
          (step.narrationCompleteAudio || '').startsWith('/assets/audio/tutorial/') &&
            (step.narrationCompleteAudio || '').endsWith('.mp3'),
          `Step ${step.stepNumber} needs completion MP3 path`
        );
      }
      const combined = `${step.title} ${step.summary} ${step.actionHint} ${step.narrationIntro} ${step.narrationComplete ?? ''} ${(step.bullets ?? []).join(' ')}`;
      assert.ok(!/\b(Efficiency|Stamina|Morale)\b/i.test(combined), `Legacy term found in step ${step.stepNumber}`);
    });

    // Verify the 13 installed unique MP3 clips exist on disk and are non-empty,
    // and that tutorialNarration.ts has completely removed Web Speech API references.
    const expectedInstalledClips = [
      '01-welcome-intro.mp3',
      '02-understanding-cards-intro.mp3',
      '02-understanding-cards-complete.mp3',
      '03-playing-card-intro.mp3',
      '03-playing-card-complete.mp3',
      '04-booking-queue-intro.mp3',
      '04-booking-queue-complete.mp3',
      '05-combat-intro.mp3',
      '05-combat-complete.mp3',
      '06-card-abilities-intro.mp3',
      '07-shift-and-health-intro.mp3',
      '07-shift-and-health-complete.mp3',
      '08-ready-to-play-intro.mp3',
    ];
    for (const file of expectedInstalledClips) {
      const fullPath = path.resolve(process.cwd(), 'public/assets/audio/tutorial', file);
      assert.ok(fs.existsSync(fullPath), `Missing tutorial audio asset: ${file}`);
      assert.ok(fs.statSync(fullPath).size > 1024, `Empty tutorial audio asset: ${file}`);
    }

    const narrationSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/ui/tutorial/tutorialNarration.ts'),
      'utf8'
    );
    assert.ok(!/speechSynthesis|SpeechSynthesisUtterance/i.test(narrationSrc), 'Old Web Speech API must be removed');

    const showcaseText = TUTORIAL_ABILITY_SHOWCASE_CARDS.map((c) => `${c.triggerLabel} ${c.demoFeedback}`).join(' ');
    assert.ok(showcaseText.includes('On Deploy'));
    assert.ok(showcaseText.includes('On Damage Taken'));
    assert.ok(showcaseText.includes('On Clock-Out'));
  });

  test('3. TutorialNarrationController plays MP3 clips, supports action wait, silent skip load, pause/resume/replay, mute/enable, error & autoplay fallback', async () => {
    const mock = createMockAudioEnvironment();
    const ctrl = new TutorialNarrationController({
      createAudio: mock.createAudio,
    });

    assert.equal(ctrl.isSupported(), true);
    ctrl.playClip('/assets/audio/tutorial/02-understanding-cards-intro.mp3', 'Click Cage Barcode Runner.', {
      waitForActionAfter: true,
    });
    assert.equal(ctrl.getSnapshot().status, 'speaking');
    assert.equal(
      ctrl.getSnapshot().currentAudioSrc,
      '/assets/audio/tutorial/02-understanding-cards-intro.mp3'
    );
    assert.equal(
      mock.getActiveAudio()?.src,
      '/assets/audio/tutorial/02-understanding-cards-intro.mp3'
    );
    assert.deepEqual(mock.events, ['play:/assets/audio/tutorial/02-understanding-cards-intro.mp3']);
    assert.equal(ctrl.getSnapshot().currentTime, 0);

    // Live audio currentTime updates propagate to subscribers via ontimeupdate
    mock.advanceTime(4.75);
    assert.equal(ctrl.getSnapshot().currentTime, 4.75);

    // Once audio finishes on interactive step, enters waiting_for_action cleanly
    mock.finishCurrentAudio();
    assert.equal(ctrl.getSnapshot().status, 'waiting_for_action');

    // Replay resets currentTime back to 0 cleanly
    ctrl.replay(true);
    assert.equal(ctrl.getSnapshot().status, 'speaking');
    assert.equal(ctrl.getSnapshot().currentTime, 0);
    ctrl.pause();
    assert.equal(ctrl.getSnapshot().status, 'paused');
    ctrl.resume();
    assert.equal(ctrl.getSnapshot().status, 'speaking');

    // togglePlayPause switches speaking -> paused -> speaking
    ctrl.togglePlayPause();
    assert.equal(ctrl.getSnapshot().status, 'paused');
    ctrl.togglePlayPause();
    assert.equal(ctrl.getSnapshot().status, 'speaking');

    // Mute stops audio immediately while keeping caption text and currentAudioSrc intact
    const activeBeforeMute = mock.getActiveAudio()!;
    activeBeforeMute.currentTime = 4.2;
    ctrl.setMuted(true);
    assert.equal(ctrl.getSnapshot().muted, true);
    assert.equal(activeBeforeMute.currentTime, 0);
    assert.equal(ctrl.getSnapshot().currentText, 'Click Cage Barcode Runner.');
    assert.equal(
      ctrl.getSnapshot().currentAudioSrc,
      '/assets/audio/tutorial/02-understanding-cards-intro.mp3'
    );

    ctrl.setMuted(false);
    assert.equal(ctrl.getSnapshot().status, 'speaking');

    // Silent load (autoplay: false) prepares clip & caption without calling play(), then replay() plays on demand
    const countBeforeSilent = mock.createdAudios.length;
    ctrl.playClip('/assets/audio/tutorial/08-ready-to-play-intro.mp3', 'And that covers the essentials!', {
      waitForActionAfter: false,
      autoplay: false,
    });
    assert.equal(ctrl.getSnapshot().status, 'idle');
    assert.equal(mock.createdAudios.length, countBeforeSilent);
    assert.equal(ctrl.getSnapshot().currentAudioSrc, '/assets/audio/tutorial/08-ready-to-play-intro.mp3');
    ctrl.replay(false);
    assert.equal(ctrl.getSnapshot().status, 'speaking');
    assert.equal(mock.createdAudios.length, countBeforeSilent + 1);

    // Missing audio clip (onerror) degrades gracefully without throwing
    ctrl.playClip('/assets/audio/tutorial/06-card-abilities-complete.mp3', 'Exactly right.', {
      waitForActionAfter: false,
    });
    mock.failCurrentAudio();
    assert.equal(ctrl.getSnapshot().status, 'idle');
    assert.equal(ctrl.getSnapshot().currentText, 'Exactly right.');

    // Disabling & stopping halt playback immediately
    ctrl.replay(false);
    ctrl.setEnabled(false);
    assert.equal(ctrl.getSnapshot().enabled, false);
    assert.equal(ctrl.getSnapshot().status, 'idle');
    ctrl.stop();
    assert.equal(ctrl.getSnapshot().status, 'idle');

    // Autoplay blocked (NotAllowedError) transitions cleanly to paused so user can press Play
    const blockedErr = new Error('Autoplay prevented');
    blockedErr.name = 'NotAllowedError';
    const blockedMock = createMockAudioEnvironment({ rejectPlayWith: blockedErr });
    const blockedCtrl = new TutorialNarrationController({ createAudio: blockedMock.createAudio });
    blockedCtrl.playClip('/assets/audio/tutorial/01-welcome-intro.mp3', 'Welcome to Booking Wars.');
    await Promise.resolve();
    assert.equal(blockedCtrl.getSnapshot().status, 'paused');

    // Unsupported audio environment fallback keeps captions readable
    const fallbackCtrl = new TutorialNarrationController({ createAudio: null });
    assert.equal(fallbackCtrl.isSupported(), false);
    assert.equal(fallbackCtrl.getSnapshot().status, 'unsupported');
    fallbackCtrl.playClip('/assets/audio/tutorial/01-welcome-intro.mp3', 'Caption remains readable.');
    assert.equal(fallbackCtrl.getSnapshot().currentText, 'Caption remains readable.');
    assert.equal(fallbackCtrl.getSnapshot().status, 'unsupported');
  });

  test('4. Interactive sandbox transitions & VisualGameState adapter map real Official Set 1 cards', () => {
    let s = createInitialTutorialSandboxState();
    const visBefore = buildTutorialVisualGameState(s, 'playing-card');
    assert.equal(visBefore.matchId, 'bw-tutorial-sandbox');
    assert.equal(visBefore.activePlayerSide, 'PLAYER');
    assert.equal(visBefore.player.battlefield.length, 5);
    assert.equal(visBefore.opponent.battlefield.length, 5);
    assert.ok(visBefore.queue.length >= 1);

    s = applyTutorialInspectHandCard(s, 'tut-hand-runner');
    assert.equal(s.inspectedCardId, 'tut-hand-runner');

    s = applyTutorialDeployCard(s, 0);
    assert.equal(s.deployedFromHand, true);
    assert.equal(s.player.shiftAvailable, 3);
    const visAfterDeploy = buildTutorialVisualGameState(s, 'playing-card');
    assert.equal(visAfterDeploy.player.battlefield[0]?.character?.name, 'Cage Barcode Runner');

    const initialQueueLen = s.queueTickets.length;
    s = applyTutorialReserveCard(s);
    assert.equal(s.reservedJulian, true);
    assert.equal(s.queueTickets.length, initialQueueLen + 1);
    s = applyTutorialQueueTick(s);
    assert.equal(s.queueArrivedCount, 1);

    s = applyTutorialSampleClash(s);
    assert.equal(s.combatResolved, true);
    assert.equal(s.enemyGuard.health, 2);
    assert.equal(s.readyAttacker.health, 2);

    s = applyTutorialAbilityDemo(s, 'on-clock-out');
    const visAbility = buildTutorialVisualGameState(s, 'card-abilities');
    assert.equal(visAbility.recentAbilityTriggers?.length, 1);

    const capBefore = s.sampleShiftCapacity;
    for (let i = 0; i < TUTORIAL_PHASE_SEQUENCE.length; i++) {
      s = applyTutorialAdvancePhase(s);
    }
    assert.equal(s.sampleShiftCapacity, capBefore + 1);
  });

  test('5. GuidedTutorialOverlay hosts production BattlefieldScreen, narration controls, completion screen, and all 5 speeds', () => {
    const closedHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(GuidedTutorialOverlay, { isOpen: false, onClose: () => {} })
    );
    assert.equal(closedHtml, '');

    const speeds: CombatSpeed[] = ['extra_slow', 'slow', 'normal', 'fast', 'instant'];
    for (const speed of speeds) {
      settingsService.updateSettings({ combatSpeed: speed });
      const html = ReactDOMServer.renderToStaticMarkup(
        React.createElement(GuidedTutorialOverlay, { isOpen: true, onClose: () => {} })
      );
      assert.ok(html.includes(`data-combat-speed="${speed}"`), `Missing speed ${speed}`);
      assert.ok(html.includes('Welcome to Booking Wars'));
      // Real production BattlefieldScreen elements
      assert.ok(html.includes('data-testid="booking-queue-conveyor"'), 'Must render real QueueConveyor');
      assert.ok(html.includes('data-testid="toggle-view-mode-button"'), 'Must render real 2D/3D Arena toggle');
      assert.ok(html.includes('data-tutorial-target="hand-tray"'));
      assert.ok(html.includes('data-tutorial-target="shift-tray"'));
      assert.ok(html.includes('data-tutorial-cue='));
      assert.ok(html.includes('data-tutorial-target="battlefield-board"'));
      assert.ok(html.includes('data-tutorial-target="turn-button"'));
      assert.ok(html.includes('data-tutorial-target="shift-crystals"'));
      assert.ok(html.includes('data-tutorial-target="player-deck"'));
      assert.ok(html.includes('data-tutorial-stat="shift-cost"'));
      assert.ok(html.includes('data-tutorial-stat="attack"'));
      assert.ok(html.includes('data-tutorial-stat="health"'));
      assert.ok(html.includes('data-tutorial-card-id="tut-hand-runner"'));
      // Simplified top playback controls (redundant Narration On/Off, Captions, and Narrator caption bar removed)
      assert.ok(html.includes('data-testid="tutorial-narration-play-pause"'));
      assert.ok(html.includes('data-testid="tutorial-narration-replay"'));
      assert.ok(html.includes('data-testid="tutorial-narration-mute"'));
      assert.equal(html.includes('data-testid="tutorial-caption-bar"'), false);
      // Navigation controls
      assert.ok(html.includes('data-testid="tutorial-btn-back"'));
      assert.ok(html.includes('data-testid="tutorial-btn-next"'));
      assert.ok(html.includes('data-testid="tutorial-btn-skip"'));
      assert.ok(html.includes('data-testid="tutorial-btn-restart"'));
      assert.ok(html.includes('data-testid="tutorial-btn-exit"'));

      const visibleText = html.replace(/<[^>]+>/g, ' ');
      assert.ok(!/\b(Efficiency|Stamina|Morale)\b/i.test(visibleText), `Legacy visible text found (${speed})`);
    }

    const doneHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(GuidedTutorialOverlay, {
        isOpen: true,
        onClose: () => {},
        initialStepIndex: 7,
      })
    );
    assert.ok(!doneHtml.includes('Step 8 of 8'));
    assert.ok(doneHtml.includes("You&#x27;re Ready to Play!") || doneHtml.includes("You're Ready to Play!"));
    assert.ok(doneHtml.includes('data-testid="tutorial-completion-screen"'));
    assert.ok(doneHtml.includes('data-testid="tutorial-completion-restart"'));
    assert.ok(doneHtml.includes('data-testid="tutorial-completion-close"'));
  });

  test('6. Tutorial state isolation leaves saved decks and Story progress completely untouched', () => {
    const decksBefore = JSON.stringify(savedDeckService.getAllDecks());
    const storyBefore = storyProgressService.loadAll().payload;

    let s = createInitialTutorialSandboxState();
    s = applyTutorialDeployCard(s, 0);
    s = applyTutorialReserveCard(s);
    s = applyTutorialQueueTick(s);
    s = applyTutorialSampleClash(s);
    s = applyTutorialAbilityDemo(s, 'on-deploy');
    s = applyTutorialAdvancePhase(s);
    buildTutorialVisualGameState(s, 'shift-and-health');

    const storyAfter = storyProgressService.loadAll().payload;
    assert.equal(JSON.stringify(savedDeckService.getAllDecks()), decksBefore);
    assert.equal(storyAfter.activeCampaignId, storyBefore.activeCampaignId);
    assert.equal(JSON.stringify(storyAfter.campaigns), JSON.stringify(storyBefore.campaigns));
  });

  test('7. Audio-synced highlight resolver & soft-glow CSS match spoken mechanics across all 8 steps', () => {
    const step1 = TUTORIAL_STEPS[0];
    assert.equal(resolveActiveTutorialCue(step1, 'intro', 'speaking', 0.5, false).target, 'battlefield-board');
    assert.equal(resolveActiveTutorialCue(step1, 'intro', 'speaking', 2.4, false).target, 'opponent-hero');
    assert.equal(resolveActiveTutorialCue(step1, 'intro', 'speaking', 6.5, false).target, 'player-hero');
    assert.equal(resolveActiveTutorialCue(step1, 'intro', 'speaking', 9.0, false).target, 'battlefield-board');

    const step2 = TUTORIAL_STEPS[1];
    assert.equal(resolveActiveTutorialCue(step2, 'intro', 'speaking', 0.2, false).target, 'hand-tray');
    assert.equal(resolveActiveTutorialCue(step2, 'intro', 'speaking', 2.5, false).target, 'card-shift-cost');
    assert.equal(resolveActiveTutorialCue(step2, 'intro', 'speaking', 5.0, false).target, 'card-attack');
    assert.equal(resolveActiveTutorialCue(step2, 'intro', 'speaking', 6.8, false).target, 'card-health');
    assert.equal(resolveActiveTutorialCue(step2, 'intro', 'speaking', 8.5, false).target, 'hand-runner');
    assert.equal(resolveActiveTutorialCue(step2, 'intro', 'waiting_for_action', 0, false).target, 'hand-runner');
    assert.equal(resolveActiveTutorialCue(step2, 'complete', 'speaking', 2.6, true).target, 'card-shift-cost');
    assert.equal(resolveActiveTutorialCue(step2, 'complete', 'idle', 0, true).target, 'none');

    const step5 = TUTORIAL_STEPS[4];
    assert.equal(resolveActiveTutorialCue(step5, 'intro', 'speaking', 0.5, false).target, 'ready-avery');
    assert.equal(resolveActiveTutorialCue(step5, 'intro', 'speaking', 4.0, false).target, 'enemy-guard');
    assert.equal(resolveActiveTutorialCue(step5, 'intro', 'speaking', 7.8, false).target, 'enemy-targets');
    assert.equal(resolveActiveTutorialCue(step5, 'intro', 'speaking', 10.5, false).target, 'combat-pair');
    assert.equal(resolveActiveTutorialCue(step5, 'intro', 'waiting_for_action', 0, false).target, 'combat-pair');

    const step7 = TUTORIAL_STEPS[6];
    assert.equal(resolveActiveTutorialCue(step7, 'intro', 'speaking', 0.5, false).target, 'shift-crystals');
    assert.equal(resolveActiveTutorialCue(step7, 'intro', 'speaking', 3.0, false).target, 'turn-button');
    assert.equal(resolveActiveTutorialCue(step7, 'complete', 'speaking', 2.0, true).target, 'player-deck');
    assert.equal(resolveActiveTutorialCue(step7, 'complete', 'speaking', 5.2, true).target, 'player-hero');

    // Verify tutorial CSS uses soft diffused glow (drop-shadow / feathered blur) and zero hard border rings
    const cssText = fs.readFileSync(path.resolve(process.cwd(), 'src/index.css'), 'utf8');
    const tutorialCssStart = cssText.indexOf('Guided Tutorial Audio-Synced Soft Diffused Glow Spotlights');
    assert.ok(tutorialCssStart >= 0, 'Expected soft diffused glow tutorial CSS section');
    const nextSectionIdx = cssText.indexOf('/* ============================================================================', tutorialCssStart + 80);
    const tutorialCss = nextSectionIdx > tutorialCssStart ? cssText.slice(tutorialCssStart, nextSectionIdx) : cssText.slice(tutorialCssStart);
    assert.ok(tutorialCss.includes('drop-shadow('));
    assert.ok(tutorialCss.includes('[data-tutorial-cue="card-shift-cost"]'));
    assert.ok(!/0\s+0\s+0\s+[1-9]px/.test(tutorialCss), 'Hard 0-blur outline ring must not be used');
  });
});
