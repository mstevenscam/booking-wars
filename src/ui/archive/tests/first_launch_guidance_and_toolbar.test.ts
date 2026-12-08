/**
 * BOOKING WARS — First-Time Player Guidance & Home Menu Cleanup Verification
 */

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import ReactDOMServer from 'react-dom/server';

import { ArenaCommandMenu } from '../../components/arena/ArenaCommandMenu';
import { TopNavigation } from '../../components/TopNavigation';
import { GuidedTutorialOverlay } from '../../components/arena/GuidedTutorialOverlay';
import { DEFAULT_SETTINGS, settingsService } from '../../settingsService';
import { liveGameController } from '../matchBridge';

describe('First-Time Player Guidance & Home Menu Cleanup', () => {
  test('1–2 & 5–6. New player sees HOW TO PLAY above PLAY with glow; completed player sees it above Settings without glow', () => {
    const newPlayerHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(ArenaCommandMenu, {
        onPlay: () => {},
        onOpenDeckBuilder: () => {},
        onOpenCollection: () => {},
        onOpenHowToPlay: () => {},
        onOpenSettings: () => {},
        hasCompletedHowToPlay: false,
      })
    );
    const howToPlayIdxNew = newPlayerHtml.indexOf('data-testid="arena-cmd-how-to-play"');
    const playIdxNew = newPlayerHtml.indexOf('data-testid="arena-cmd-play"');
    assert.ok(howToPlayIdxNew > -1 && playIdxNew > -1);
    assert.ok(howToPlayIdxNew < playIdxNew, 'HOW TO PLAY must appear directly above PLAY for new players');
    assert.ok(newPlayerHtml.includes('bw-howtoplay-firstlaunch-glow'));
    assert.ok(newPlayerHtml.includes('data-first-launch-glow="true"'));
    // Consistent vertical button spacing across top command stack and secondary nav stack
    assert.ok(
      newPlayerHtml.includes('data-testid="arena-command-menu-stack" class="flex flex-col gap-2"'),
      'Top command stack must use uniform flex flex-col gap-2 spacing'
    );
    assert.ok(
      newPlayerHtml.includes('aria-label="Main menu navigation" class="flex flex-col gap-2"'),
      'Secondary navigation stack must use matching flex flex-col gap-2 spacing'
    );
    assert.equal(newPlayerHtml.includes('gap-1.5'), false, 'No mismatched gap-1.5 spacing in home menu');
    assert.equal(newPlayerHtml.includes('space-y-2'), false, 'No ineffective space-y-2 on ArenaPanel wrapper');

    const completedHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(ArenaCommandMenu, {
        onPlay: () => {},
        onOpenDeckBuilder: () => {},
        onOpenCollection: () => {},
        onOpenHowToPlay: () => {},
        onOpenSettings: () => {},
        hasCompletedHowToPlay: true,
      })
    );
    const howToPlayIdxDone = completedHtml.indexOf('data-testid="arena-cmd-how-to-play"');
    const playIdxDone = completedHtml.indexOf('data-testid="arena-cmd-play"');
    const settingsIdxDone = completedHtml.indexOf('data-testid="arena-cmd-settings"');
    assert.ok(playIdxDone < howToPlayIdxDone && howToPlayIdxDone < settingsIdxDone);
    assert.equal(completedHtml.includes('bw-howtoplay-firstlaunch-glow'), false);
    assert.ok(completedHtml.includes('data-first-launch-glow="false"'));

    const css = fs.readFileSync(path.resolve(process.cwd(), 'src/index.css'), 'utf8');
    assert.ok(css.includes('@keyframes bwHowToPlayGlow'));
    assert.ok(css.includes('.bw-howtoplay-firstlaunch-glow'));
  });

  test('3–4. GuidedTutorialOverlay hides step counter & step description while keeping tutorial interactive', () => {
    const html = ReactDOMServer.renderToStaticMarkup(
      React.createElement(GuidedTutorialOverlay, {
        isOpen: true,
        onClose: () => {},
        onComplete: () => {},
      })
    );
    assert.equal(html.includes('tutorial-step-counter'), false);
    assert.equal(/Step\s+\d+\s+of\s+\d+/i.test(html), false);
    assert.ok(html.includes('data-testid="tutorial-step-title"'));
    assert.ok(html.includes('data-testid="tutorial-action-hint"'));
    assert.ok(html.includes('data-testid="tutorial-practice-arena"'));
  });

  test('7. Settings persistence tracks hasCompletedHowToPlay across reloads without resetting existing settings', () => {
    const store = new Map<string, string>();
    const prevStorage = (globalThis as { localStorage?: Storage }).localStorage;
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      writable: true,
      value: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => {
          store.set(k, String(v));
        },
        removeItem: (k: string) => {
          store.delete(k);
        },
        clear: () => {
          store.clear();
        },
        key: (i: number) => Array.from(store.keys())[i] ?? null,
        get length() {
          return store.size;
        },
      } as Storage,
    });

    try {
      assert.equal(DEFAULT_SETTINGS.hasCompletedHowToPlay, false);
      const beforeVolume = settingsService.getSettings().musicVolume;
      const updated = settingsService.updateSettings({
        musicVolume: 0.42,
        hasCompletedHowToPlay: true,
      });
      assert.equal(updated.hasCompletedHowToPlay, true);
      assert.equal(updated.musicVolume, 0.42);
      assert.equal(settingsService.getSettings().hasCompletedHowToPlay, true);

      const persistedRaw = store.get('booking_wars_client_settings_v1');
      assert.ok(persistedRaw, 'Settings must persist to localStorage');
      const persisted = JSON.parse(persistedRaw);
      assert.equal(persisted.hasCompletedHowToPlay, true);
      assert.equal(persisted.musicVolume, 0.42);

      // Restore default in-memory state cleanly
      settingsService.updateSettings({
        musicVolume: beforeVolume,
        hasCompletedHowToPlay: false,
      });
    } finally {
      Object.defineProperty(globalThis, 'localStorage', {
        configurable: true,
        writable: true,
        value: prevStorage,
      });
    }
  });

  test('7b. GuidedTutorialOverlay completion screen renders Return to Game and wires completion without rewarding skip', () => {
    const completionHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(GuidedTutorialOverlay, {
        isOpen: true,
        initialStepIndex: 7,
        onClose: () => {},
        onComplete: () => {},
      })
    );
    assert.ok(completionHtml.includes('data-testid="tutorial-completion-screen"'));
    assert.ok(completionHtml.includes('data-testid="tutorial-completion-close"'));
    assert.ok(completionHtml.includes('data-testid="tutorial-btn-finish"'));

    const overlaySrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/ui/components/arena/GuidedTutorialOverlay.tsx'),
      'utf8'
    );
    assert.ok(overlaySrc.includes('skippedTutorialRef.current = true;'), 'Skip must prevent completion credit');
    assert.ok(
      overlaySrc.includes('if (nextIndex === TUTORIAL_STEPS.length - 1) {\n      markTutorialCompleted();'),
      'Advancing from final instructional step to completion screen must persist completion'
    );
    assert.ok(
      overlaySrc.includes('data-testid="tutorial-completion-close"'),
      'Completion modal close button must exist'
    );
  });

  test('8–13. TopNavigation hides RULES unconditionally and hides BATTLEFIELD unless an active match is resumable', () => {
    // No active resumable match: BATTLEFIELD and RULES are both hidden
    const idleNavHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(TopNavigation, {
        activeScreen: 'MAIN_MENU',
        onSelectScreen: () => {},
        onResetDemo: () => {},
        isMatchResumable: false,
      })
    );
    assert.equal(idleNavHtml.includes('Rules'), false);
    assert.equal(idleNavHtml.includes('Battlefield'), false);
    assert.ok(idleNavHtml.includes('Menu'));
    assert.ok(idleNavHtml.includes('Story'));

    // Active resumable match while navigated away: BATTLEFIELD becomes visible, RULES remains hidden
    const activeNavHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(TopNavigation, {
        activeScreen: 'COLLECTION',
        onSelectScreen: () => {},
        onResetDemo: () => {},
        isMatchResumable: true,
      })
    );
    assert.equal(activeNavHtml.includes('Rules'), false);
    assert.ok(activeNavHtml.includes('Battlefield'));

    // Fresh controller does not start a demo match on startup
    liveGameController.reset();
    assert.equal(liveGameController.isLiveMatch(), false);
  });
});
