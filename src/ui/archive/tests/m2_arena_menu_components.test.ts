/**
 * Phase M2 / M4 Component & Behavioral Verification Tests
 * Validates BookingArenaBackdrop (diagonal lighting, central logo layer, zero
 * Clap Slate / Brass Plaque), ArenaCommandMenu (no Demo Mode, no status panel),
 * SettingsScreen (discreet Demo Mode action), and HowToPlayModal.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import ReactDOMServer from 'react-dom/server';
import {
  BookingArenaBackdrop,
  ARENA_BACKGROUND_URL,
  ARENA_LOGO_URL,
  attachArenaVisibilityListener,
  VisibilityDocumentLike,
} from '../../components/arena/BookingArenaBackdrop';
import { ArenaCommandMenu } from '../../components/arena/ArenaCommandMenu';
import { HowToPlayModal } from '../../components/arena/HowToPlayModal';
import { SettingsScreen } from '../../screens/SettingsScreen';

function collectElements(node: unknown, out: React.ReactElement[] = []): React.ReactElement[] {
  if (!node) return out;
  if (Array.isArray(node)) {
    for (const child of node) collectElements(child, out);
    return out;
  }
  if (React.isValidElement(node)) {
    out.push(node);
    const props = node.props as Record<string, unknown>;
    if (props.children) collectElements(props.children, out);
  }
  return out;
}

test('BookingArenaBackdrop renders approved background, 30deg feathered lighting, central logo above lighting, and removes Clap Slate & Brass Plaque', () => {
  const fullHtml = ReactDOMServer.renderToStaticMarkup(
    React.createElement(BookingArenaBackdrop, {})
  );

  // Approved background & 1376:768 scene stage
  assert.ok(fullHtml.includes(`src="${ARENA_BACKGROUND_URL}"`), 'Must load canonical arena_background.jpg');
  assert.ok(fullHtml.includes('data-testid="arena-scene-stage"'), 'Must render aspect-locked scene stage');
  assert.ok(fullHtml.includes('data-aspect-ratio="1376:768"'), 'Must preserve 1376:768 aspect ratio');

  // M4-B: Feathered diagonal ~30deg lighting layer present
  assert.ok(fullHtml.includes('data-testid="arena-diagonal-lighting"'), 'Diagonal lighting layer missing');
  assert.ok(fullHtml.includes('rotate(30deg)'), 'Lighting must be rotated ~30deg');

  // M4-C: Clap Slate and Brass Plaque completely removed
  assert.ok(!fullHtml.includes('arena-golden-clap-slate'), 'Golden Clap Slate must be removed');
  assert.ok(!fullHtml.includes('arena-brass-plaque'), 'Brass plaque must be removed');
  assert.ok(!fullHtml.includes('LATE RETURNS = EXILE'), 'Brass plaque text must be removed');

  // M4-D Amended: Central transparent logo layer rendered ABOVE lighting
  assert.ok(fullHtml.includes('data-testid="arena-central-logo-layer"'), 'Central logo layer missing');
  assert.ok(fullHtml.includes(`src="${ARENA_LOGO_URL}"`), 'Must load processed transparent PNG logo');
  const idxLight = fullHtml.indexOf('data-testid="arena-diagonal-lighting"');
  const idxLogo = fullHtml.indexOf('data-testid="arena-central-logo-layer"');
  assert.ok(idxLight > 0 && idxLogo > idxLight, 'Central logo layer must render above background lighting');

  // Optional showLogo: false leaves logo layer cleanly empty
  const emptyLogoHtml = ReactDOMServer.renderToStaticMarkup(
    React.createElement(BookingArenaBackdrop, { showLogo: false })
  );
  assert.ok(emptyLogoHtml.includes('data-testid="arena-central-logo-layer"'));
  assert.ok(!emptyLogoHtml.includes('data-testid="arena-central-logo-img"'));

  // Zero Three.js / WebGL / canvas imports
  const src = fs.readFileSync(
    path.resolve(process.cwd(), 'src/ui/components/arena/BookingArenaBackdrop.tsx'),
    'utf8'
  );
  assert.ok(!src.includes("from 'three'") && !src.includes('@react-three'), 'Must not import Three.js or R3F');
  assert.ok(!src.includes('<canvas'), 'Must not render canvas animation loops');
  assert.ok(src.includes('prefers-reduced-motion: reduce'), 'Must respect prefers-reduced-motion');
});

test('BookingArenaBackdrop Page Visibility listener suspends ambient motion when hidden and cleans up', () => {
  const listeners = new Set<() => void>();
  const mockDoc: VisibilityDocumentLike = {
    hidden: false,
    addEventListener: (_t, fn) => listeners.add(fn),
    removeEventListener: (_t, fn) => listeners.delete(fn),
  };

  const observed: boolean[] = [];
  const cleanup = attachArenaVisibilityListener(mockDoc, (hidden) => observed.push(hidden));
  assert.deepEqual(observed, [false]);
  assert.equal(listeners.size, 1);

  mockDoc.hidden = true;
  for (const fn of listeners) fn();
  assert.deepEqual(observed, [false, true]);

  mockDoc.hidden = false;
  for (const fn of listeners) fn();
  assert.deepEqual(observed, [false, true, false]);

  cleanup();
  assert.equal(listeners.size, 0);
});

test('ArenaCommandMenu renders all 5 actions in order, omits Demo Mode and Single-Player CCG status panel, and fires callbacks', () => {
  const calls: string[] = [];
  const props = {
    onPlay: () => calls.push('play'),
    onOpenDeckBuilder: () => calls.push('deck'),
    onOpenCollection: () => calls.push('collection'),
    onOpenHowToPlay: () => calls.push('howToPlay'),
    onOpenSettings: () => calls.push('settings'),
    onResumeMatch: () => calls.push('resume'),
    isMatchActive: false,
  };

  const inactiveHtml = ReactDOMServer.renderToStaticMarkup(
    React.createElement(ArenaCommandMenu, { ...props, logoUrl: ARENA_LOGO_URL })
  );

  // Unified centred composition: logo above PLAY -> DECK BUILDER -> COLLECTION -> HOW TO PLAY -> SETTINGS
  const idxLogo = inactiveHtml.indexOf(`src="${ARENA_LOGO_URL}"`);
  const idxPlay = inactiveHtml.indexOf('PLAY');
  const idxDeck = inactiveHtml.indexOf('DECK BUILDER');
  const idxColl = inactiveHtml.indexOf('COLLECTION');
  const idxHow = inactiveHtml.indexOf('HOW TO PLAY');
  const idxSet = inactiveHtml.indexOf('SETTINGS');
  assert.ok(
    idxLogo > 0 && idxLogo < idxPlay && idxPlay < idxDeck && idxDeck < idxColl && idxColl < idxHow && idxHow < idxSet
  );

  // M4-A & M4-E: Zero Demo Mode button & zero Single-Player CCG status panel
  assert.ok(!inactiveHtml.includes('Load Demonstration Battlefield'), 'Demo Mode button must be removed from Main Menu');
  assert.ok(!inactiveHtml.includes('SINGLE-PLAYER CCG'), 'Single-Player CCG status panel must be removed');
  assert.ok(!inactiveHtml.includes('arena-match-status-strip'), 'Status panel container must be removed');
  assert.ok(!inactiveHtml.includes('Player 1 Health'), 'Health indicators must be removed from Main Menu');
  assert.ok(!inactiveHtml.includes('Resume Battlefield Shift'), 'Resume must not appear when isMatchActive is false');
  assert.ok(!inactiveHtml.includes('Rules &amp; Specs'), 'Rules & Specs must stay exclusively in TopNavigation');

  // Active match still shows Resume Battlefield Shift
  const activeHtml = ReactDOMServer.renderToStaticMarkup(
    React.createElement(ArenaCommandMenu, { ...props, isMatchActive: true })
  );
  assert.ok(activeHtml.includes('Resume Battlefield Shift'));

  // Callback verification
  const tree = ArenaCommandMenu({ ...props, isMatchActive: true });
  const elements = collectElements(tree);
  const byTestId = (id: string) =>
    elements.find((el) => (el.props as Record<string, unknown>)['data-testid'] === id);

  for (const id of [
    'arena-cmd-play',
    'arena-cmd-resume',
    'arena-cmd-deck-builder',
    'arena-cmd-collection',
    'arena-cmd-how-to-play',
    'arena-cmd-settings',
  ]) {
    const el = byTestId(id);
    assert.ok(el, `Missing button ${id}`);
    (el.props as { onClick: () => void }).onClick();
  }

  assert.deepEqual(calls, ['play', 'resume', 'deck', 'collection', 'howToPlay', 'settings']);
});

test('SettingsScreen exposes discreet Advanced / Development Demo Battlefield action (M4-A)', () => {
  const html = ReactDOMServer.renderToStaticMarkup(
    React.createElement(SettingsScreen, {
      onResetDemo: () => {},
      onLoadDemoBattlefield: () => {},
    })
  );
  assert.ok(html.includes('Advanced / Development'));
  assert.ok(html.includes('data-testid="settings-load-demo-battlefield"'));
  assert.ok(html.includes('Load Demonstration Battlefield'));
});

test('HowToPlayModal renders all 7 required topics via single stepped DS-1 ArenaModal, uses approved terminology, and respects open/close props', () => {
  const closedHtml = ReactDOMServer.renderToStaticMarkup(
    React.createElement(HowToPlayModal, { isOpen: false, onClose: () => {} })
  );
  assert.equal(closedHtml, '');

  const openHtml = ReactDOMServer.renderToStaticMarkup(
    React.createElement(HowToPlayModal, { isOpen: true, onClose: () => {} })
  );

  assert.ok(openHtml.includes('role="dialog"'));
  assert.ok(openHtml.includes('aria-modal="true"'));
  assert.ok(openHtml.includes('overflow-y-auto'));
  assert.ok(openHtml.includes('Step 1 of 7'));
  assert.ok(openHtml.includes('data-testid="how-to-play-active-topic"'));
  assert.ok(openHtml.includes('data-testid="how-to-play-prev"'));
  assert.ok(openHtml.includes('data-testid="how-to-play-next"'));
  assert.ok(openHtml.includes('data-testid="how-to-play-close"'));

  const expectedHeadings = [
    'Objective and Winning',
    'Turns and Phases',
    'Playing and Deploying Cards',
    'Attacking and Defending',
    'Attack, Health, and Player Health',
    'Abilities, Effects, and UNIQUE',
    'Completing a Match',
  ];

  expectedHeadings.forEach((topicHeading, idx) => {
    const stepHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(HowToPlayModal, { isOpen: true, onClose: () => {}, initialTopicIndex: idx })
    );
    assert.ok(stepHtml.includes(topicHeading), `Missing HowToPlayModal topic: ${topicHeading}`);
    assert.ok(stepHtml.includes(`Step ${idx + 1} of 7`));
    assert.ok(!/\b(Efficiency|Stamina|Morale)\b/i.test(stepHtml), 'Must use Attack, Health, and Player Health');
    if (idx === expectedHeadings.length - 1) {
      assert.ok(stepHtml.includes('>Done<'), 'Final step should show Done button');
    } else {
      assert.ok(stepHtml.includes('>Next<'), `Step ${idx + 1} should show Next button`);
    }
  });
});
