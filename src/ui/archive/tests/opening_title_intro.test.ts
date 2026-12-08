import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  OPENING_INTRO_STORAGE_KEY,
  hasSeenOpeningIntro,
  markOpeningIntroSeen,
  resetOpeningIntroSeen,
  shouldAutoPlayOpeningIntro,
  type StorageLike,
} from '../../components/arena/openingIntroStorage';
import {
  CinematicOpeningIntro,
  OPENING_INTRO_DURATION_MS,
  OPENING_INTRO_FADE_START_MS,
  OPENING_INTRO_IMPACT_AUDIO_MS,
  OPENING_INTRO_REDUCED_DURATION_MS,
  OPENING_INTRO_SUBTITLE,
} from '../../components/arena/CinematicOpeningIntro';
import { ARENA_LOGO_URL } from '../../components/arena/BookingArenaBackdrop';
import { resolvePublicAssetUrl } from '../../utils/publicAssetUrl';
import { SettingsScreen } from '../../screens/SettingsScreen';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
    removeItem: (k) => {
      map.delete(k);
    },
  };
}

describe('Cinematic Opening Title Sequence', () => {
  test('1. First-launch storage tracks seen state cleanly and survives storage errors', () => {
    const store = createMemoryStorage();
    assert.equal(OPENING_INTRO_STORAGE_KEY, 'booking_wars_opening_intro_seen_v1');
    assert.equal(hasSeenOpeningIntro(store), false);
    assert.equal(shouldAutoPlayOpeningIntro({ storage: store }), true);
    assert.equal(shouldAutoPlayOpeningIntro({ isDevAuditionMode: true, storage: store }), false);

    markOpeningIntroSeen(store);
    assert.equal(hasSeenOpeningIntro(store), true);
    assert.equal(shouldAutoPlayOpeningIntro({ storage: store }), false);

    resetOpeningIntroSeen(store);
    assert.equal(hasSeenOpeningIntro(store), false);
    assert.equal(shouldAutoPlayOpeningIntro({ storage: store }), true);

    const throwingStore: StorageLike = {
      getItem: () => {
        throw new Error('storage blocked');
      },
      setItem: () => {
        throw new Error('quota exceeded');
      },
      removeItem: () => {
        throw new Error('storage blocked');
      },
    };
    assert.doesNotThrow(() => markOpeningIntroSeen(throwingStore));
    assert.doesNotThrow(() => resetOpeningIntroSeen(throwingStore));
    assert.equal(hasSeenOpeningIntro(throwingStore), false);
    assert.equal(shouldAutoPlayOpeningIntro({ storage: throwingStore }), true);
  });

  test('2. CinematicOpeningIntro uses existing authoritative logo (root & subpath), exact subtitle, and accessible skip', () => {
    const rootHtml = renderToStaticMarkup(
      React.createElement(CinematicOpeningIntro, {
        onComplete: () => {},
      })
    );
    const subpathLogo = resolvePublicAssetUrl(ARENA_LOGO_URL, '/booking-wars-playable/');
    assert.equal(subpathLogo, '/booking-wars-playable/assets/menu/layers/booking_wars_logo.png');

    const subpathHtml = renderToStaticMarkup(
      React.createElement(CinematicOpeningIntro, {
        onComplete: () => {},
        logoUrl: subpathLogo,
      })
    );

    assert.ok(rootHtml.includes('data-testid="cinematic-opening-intro"'));
    assert.ok(rootHtml.includes(`src="${ARENA_LOGO_URL}"`));
    assert.ok(subpathHtml.includes(`src="${subpathLogo}"`));
    assert.ok(rootHtml.includes(OPENING_INTRO_SUBTITLE));
    assert.ok(rootHtml.includes('data-testid="opening-intro-skip-btn"'));
    assert.ok(rootHtml.includes('type="button"'));
    assert.ok(rootHtml.includes('data-reduced-motion="false"'));

    // Logo reveal only: ensure no campus boards, arena backgrounds, or character portraits are embedded
    assert.ok(!rootHtml.includes('arena_background.jpg'));
    assert.ok(!rootHtml.includes('rental-centre-2d.webp'));
    assert.ok(!rootHtml.includes('film-studio-2d.webp'));
    assert.ok(!rootHtml.includes('christmas-campus-2d.webp'));
    assert.ok(!rootHtml.includes('/assets/story/'));

    // Verify storyboard duration constants match ~6s envelope
    assert.ok(OPENING_INTRO_DURATION_MS >= 5000 && OPENING_INTRO_DURATION_MS <= 7000);
    assert.ok(OPENING_INTRO_FADE_START_MS < OPENING_INTRO_DURATION_MS);
    assert.ok(OPENING_INTRO_IMPACT_AUDIO_MS < OPENING_INTRO_FADE_START_MS);
    assert.ok(OPENING_INTRO_REDUCED_DURATION_MS < OPENING_INTRO_DURATION_MS);
  });

  test('3. CinematicOpeningIntro honors reducedMotionOverride', () => {
    const reducedHtml = renderToStaticMarkup(
      React.createElement(CinematicOpeningIntro, {
        onComplete: () => {},
        reducedMotionOverride: true,
      })
    );
    assert.ok(reducedHtml.includes('data-reduced-motion="true"'));
    assert.ok(reducedHtml.includes('bw-intro-reduced'));
  });

  test('4. SettingsScreen surfaces Replay Opening Title button when wired and omits otherwise', () => {
    const withReplayHtml = renderToStaticMarkup(
      React.createElement(SettingsScreen, {
        onResetDemo: () => {},
        onReplayOpeningTitle: () => {},
      })
    );
    assert.ok(withReplayHtml.includes('data-testid="settings-replay-opening-btn"'));
    assert.ok(withReplayHtml.includes('Replay Opening Title'));

    const withoutReplayHtml = renderToStaticMarkup(
      React.createElement(SettingsScreen, {
        onResetDemo: () => {},
      })
    );
    assert.ok(!withoutReplayHtml.includes('data-testid="settings-replay-opening-btn"'));
  });

  test('5. src/index.css defines opening keyframes, masked logo sweep, and reduced-motion rules', () => {
    const cssPath = path.resolve(process.cwd(), 'src/index.css');
    const css = fs.readFileSync(cssPath, 'utf8');
    assert.ok(css.includes('@keyframes bwIntroLogoReveal'));
    assert.ok(css.includes('@keyframes bwIntroLogoSweep'));
    assert.ok(css.includes('@keyframes bwIntroLineConverge'));
    assert.ok(css.includes('@keyframes bwIntroSubtitleReveal'));
    assert.ok(css.includes('.bw-intro-reduced .bw-intro-logo-stage'));
  });
});
