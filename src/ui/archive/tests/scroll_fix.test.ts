/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Regression Test Suite: Viewport & Screen Scrolling Verification
 *
 * Verifies that Card Collection, Deck Builder, and Card Archive screens
 * allow smooth vertical scrolling down the page to access all available cards,
 * while Battlefield preserves its strict viewport-clamped overflow-hidden bounds.
 */

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import React from 'react';
import ReactDOMServer from 'react-dom/server';
import { TopNavigation } from '../../components/TopNavigation.js';
import { HandFan } from '../../components/HandFan.js';
import { cardBridge as __officialBridge } from "../cardBridge.js";
const CARD_LIBRARY = __officialBridge.getBuiltInCards();

describe('Screen Viewport & Scrolling Regression Suite', () => {
  const appTsxPath = path.resolve(process.cwd(), 'src/App.tsx');
  const collectionScreenPath = path.resolve(process.cwd(), 'src/ui/screens/CardCollectionScreen.tsx');
  const deckBuilderScreenPath = path.resolve(process.cwd(), 'src/ui/screens/DeckBuilderScreen.tsx');
  const archiveScreenPath = path.resolve(process.cwd(), 'src/ui/screens/CardArchiveScreen.tsx');

  test('App shell enforces root viewport bounding while enabling vertical scroll for non-battlefield screens', () => {
    const appTsx = fs.readFileSync(appTsxPath, 'utf-8');

    // Root shell bounds (desktop locked lg+; mobile allows vertical scroll)
    assert.ok(
      appTsx.includes('lg:h-screen lg:max-h-screen') && appTsx.includes('lg:overflow-hidden'),
      'App outer shell must preserve desktop viewport lock (lg:h-screen lg:max-h-screen ... lg:overflow-hidden)'
    );

    // Dynamic router overflow
    assert.ok(
      appTsx.includes("activeScreen === 'BATTLEFIELD' ? 'overflow-y-auto lg:overflow-hidden' : 'overflow-y-auto'"),
      'Main screen router must lock desktop battlefield overflow while keeping mobile & non-battlefield screens scrollable'
    );
  });

  test('CardCollectionScreen provides full vertical scroll clearance for card catalog', () => {
    const content = fs.readFileSync(collectionScreenPath, 'utf-8');

    assert.ok(
      content.includes('min-h-full'),
      'CardCollectionScreen must expand using min-h-full'
    );

    assert.ok(
      content.includes('pb-24'),
      'CardCollectionScreen must include pb-24 bottom padding so cards are fully viewable above viewport fold'
    );
  });

  test('DeckBuilderScreen provides full vertical scroll clearance and responsive pane constraints', () => {
    const content = fs.readFileSync(deckBuilderScreenPath, 'utf-8');

    assert.ok(
      content.includes('min-h-full'),
      'DeckBuilderScreen root must expand using min-h-full'
    );

    assert.ok(
      content.includes('pb-24'),
      'DeckBuilderScreen root must include pb-24 bottom padding'
    );

    assert.ok(
      content.includes('min-h-[560px]'),
      'DeckBuilderScreen left catalog pane must have min-h-[560px] to prevent compression'
    );

    assert.ok(
      content.includes('overflow-y-auto mt-4 pr-1 min-h-[400px]'),
      'DeckBuilderScreen card grid must support internal vertical scrolling with min-h-[400px]'
    );

    assert.ok(
      content.includes('shrink-0'),
      'DeckBuilderScreen right deck roster pane must have shrink-0 to prevent vertical squishing'
    );

    const panelContent = fs.readFileSync(
      path.resolve(process.cwd(), 'src/ui/components/ui/ArenaPanel.tsx'),
      'utf-8'
    );
    assert.ok(
      panelContent.includes('bodyClassName') &&
        content.includes('bodyClassName="flex flex-col flex-1 min-h-0 justify-between overflow-hidden"'),
      'DeckBuilderScreen saved roster panel must propagate flex height constraints through ArenaPanel bodyClassName so active roster scrolls smoothly'
    );
  });

  test('CardArchiveScreen provides full vertical scroll clearance for historical scans', () => {
    const content = fs.readFileSync(archiveScreenPath, 'utf-8');

    assert.ok(
      content.includes('min-h-full'),
      'CardArchiveScreen root must expand using min-h-full'
    );

    assert.ok(
      content.includes('pb-24'),
      'CardArchiveScreen root must include pb-24 bottom padding'
    );
  });

  test('TopNavigation avoids transition-all layout morphing during viewport changes', () => {
    const navPath = path.resolve(process.cwd(), 'src/ui/components/TopNavigation.tsx');
    const navContent = fs.readFileSync(navPath, 'utf-8');
    assert.ok(navContent.includes('transition-colors'), 'TopNavigation tabs must use transition-colors');
    assert.ok(!navContent.includes('transition-all'), 'TopNavigation tabs must not use transition-all that shifts button boxes on resize');

    const markup = ReactDOMServer.renderToStaticMarkup(
      React.createElement(TopNavigation, {
        activeScreen: 'MAIN_MENU',
        onSelectScreen: () => {},
        onResetDemo: () => {},
      })
    );
    assert.ok(markup.includes('Main Menu') && markup.includes('Deck Builder') && markup.includes('Card Collection'));
  });

  test('HandFan lifts resting arch on non-compact desktop viewports to avoid bottom clipping', () => {
    const markup = ReactDOMServer.renderToStaticMarkup(
      React.createElement(HandFan, {
        hand: CARD_LIBRARY.slice(0, 5),
        shiftAvailable: 5,
        selectedCardId: null,
        viewMode: '2D',
        onSelectCard: () => {},
        onInspectCard: () => {},
      })
    );
    assert.ok(markup.includes('bottom-3'), 'Non-compact 2D HandFan must lift resting arch with bottom-3');
  });
});
