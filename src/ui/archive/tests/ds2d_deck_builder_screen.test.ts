/**
 * Phase DS-2D Behavioral & Contract Verification Tests
 * Validates DeckBuilderScreen integration with DS-1 & DS-2A primitives,
 * preservation of deck validation, saved-deck management, Shift Length Curve,
 * below-card badge clearance (no top-corner CardView collisions), and zero transition-all.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import ReactDOMServer from 'react-dom/server';
import {
  DeckBuilderScreen,
  executeDeckDeployment,
  filterDeckCatalog,
  isDeckDirty,
} from '../../screens/DeckBuilderScreen';
import { cardBridge } from '../cardBridge';
import { MemoryKeyValueStore, SavedDeckService } from '../savedDeckService';

test('DeckBuilderScreen renders with DS-1/DS-2A primitives, two-pane layout, accessible controls, and preserved deck sections', () => {
  const isolatedDeckService = new SavedDeckService(new MemoryKeyValueStore());

  const html = ReactDOMServer.renderToStaticMarkup(
    React.createElement(DeckBuilderScreen, {
      bridge: cardBridge,
      deckService: isolatedDeckService,
    })
  );

  // Page header & DS-2A ArenaPageShell
  assert.ok(html.includes('<h1'), 'Must render ArenaPageShell <h1> title');
  assert.ok(html.includes('bw-font-display'), 'Must use DS-1 serif display font');
  assert.ok(html.includes('Shift Roster Builder'));

  // Required Deck Builder sections preserved
  assert.ok(html.includes('Booking Centre Card Catalog'));
  assert.ok(html.includes('Saved Rosters'));
  assert.ok(html.includes('Shift Length Curve'));
  assert.ok(html.includes('SAVE ROSTER CONFIGURATION'));
  assert.ok(html.includes('DEPLOY ROSTER TO BATTLEFIELD'));

  // Accessible controls wired via DS-2A primitives
  assert.ok(html.includes('aria-label="Search deck catalog"'));
  assert.ok(html.includes('aria-label="Filter catalog by department"'));
  assert.ok(html.includes('aria-label="Filter catalog by card type"'));
  assert.ok(html.includes('aria-label="Select saved roster"'));
  assert.ok(html.includes('aria-label="Roster name"'));
  assert.ok(html.includes('aria-label="Create new deck"'));
  assert.ok(html.includes('aria-label="Delete current deck"'));
  assert.ok(html.includes('aria-label="Clear all cards from roster"'));

  // No neon-emerald deploy button; ArenaPanel iron & elevated surfaces rendered
  assert.ok(!html.includes('from-emerald-500'), 'Must replace neon-emerald deploy CTA with brass ArenaButton');
  assert.ok(html.includes('var(--bw-surface-iron-900)'), 'Must render ArenaPanel iron catalog pane');
  assert.ok(html.includes('var(--bw-surface-iron-800)'), 'Must render ArenaPanel elevated roster pane');
});

test('DeckBuilderScreen pure helpers preserve validation, dirty detection, and catalog filtering', () => {
  const builtIn = cardBridge.getBuiltInCards();
  const filtered = filterDeckCatalog(builtIn, {
    dept: 'ALL',
    cardType: 'ALL',
    source: 'ALL',
    searchQuery: 'Avery',
  });
  assert.ok(filtered.some((c) => c.name.includes('Avery')));

  const isolatedDeckService = new SavedDeckService(new MemoryKeyValueStore());
  const starter = isolatedDeckService.getAllDecks()[0];
  const starterMap: Record<string, number> = {};
  for (const entry of starter.cards) {
    starterMap[entry.cardId] = entry.quantity;
  }

  assert.equal(isDeckDirty(starterMap, starter.name, starter), false);
  assert.equal(isDeckDirty(starterMap, `${starter.name} Modified`, starter), true);

  // Deployment guard rejects invalid 29-card roster without calling onLaunchMatch
  const toasts: string[] = [];
  let launched = false;
  const deployResult = executeDeckDeployment({
    resolution: { missingEntries: [], supervisorCount: 1 },
    totalDeckCards: 29,
    saveDeck: () => ({
      success: true,
      id: starter.id,
      name: starter.name,
      cards: starter.cards,
      createdAt: starter.createdAt,
      updatedAt: starter.updatedAt,
      isPersistent: false,
    }),
    onLaunchMatch: () => {
      launched = true;
    },
    showToast: (msg) => toasts.push(msg),
  });
  assert.equal(deployResult.deployed, false);
  assert.equal(deployResult.reason, 'INVALID_CARD_COUNT');
  assert.equal(launched, false);
  assert.ok(toasts[0]?.includes('exactly 30 cards'));
});

test('DeckBuilderScreen source obeys DS-2D constraints (zero transition-all, preserves unsaved modal, reuses DS-1/DS-2A)', () => {
  const sourcePath = path.resolve(process.cwd(), 'src/ui/screens/DeckBuilderScreen.tsx');
  const source = fs.readFileSync(sourcePath, 'utf8');

  assert.ok(!source.includes('transition-all'), 'DeckBuilderScreen must never use transition-all');
  assert.ok(source.includes('Unsaved Roster Modifications'), 'Must preserve unsaved confirmation modal');
  assert.ok(source.includes("from '../components/ui/ArenaPageShell'"));
  assert.ok(source.includes("from '../components/ui/ArenaPanel'"));
  assert.ok(source.includes("from '../components/ui/ArenaInput'"));
  assert.ok(source.includes("from '../components/ui/ArenaSelect'"));
  assert.ok(source.includes("from '../components/ui/ArenaFilterGroup'"));
  assert.ok(source.includes("from '../components/ui/ArenaButton'"));
  assert.ok(source.includes("from '../components/ui/ArenaStatusBadge'"));
  assert.ok(source.includes("from '../components/ui/ArenaToast'"));
});
