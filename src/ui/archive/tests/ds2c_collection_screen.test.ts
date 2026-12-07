/**
 * Phase DS-2C Behavioral & Contract Verification Tests
 * Validates CardCollectionScreen integration with DS-1 & DS-2A primitives,
 * preservation of CardView rendering, Stage 9 UNIQUE/SUPERVISOR filter & stats,
 * readable rarity labels, accessible search & filter groups, and zero transition-all.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import ReactDOMServer from 'react-dom/server';
import {
  CardCollectionScreen,
  calculateCollectionStats,
  filterCollectionCards,
} from '../../screens/CardCollectionScreen';
import { cardBridge } from '../cardBridge';

test('CardCollectionScreen renders with DS-1/DS-2A primitives, stats ledger, readable rarity filters, and untouched CardView items', () => {
  const html = ReactDOMServer.renderToStaticMarkup(
    React.createElement(CardCollectionScreen, { bridge: cardBridge })
  );

  // ArenaPageShell header & stats ledger
  assert.ok(html.includes('<h1'), 'Must render ArenaPageShell <h1> title');
  assert.ok(html.includes('bw-font-display'), 'Must use DS-1 serif display font');
  assert.ok(html.includes('Humber Booking Centre Archive'));
  assert.ok(html.includes('Series 1'));
  assert.ok(html.includes('Total Cards'));
  assert.ok(html.includes('Supervisors'));
  assert.ok(html.includes('Uniques'));
  assert.ok(html.includes('Uncommons'));

  // Accessible search input & filter groups
  assert.ok(html.includes('aria-label="Search collection cards"'));
  assert.ok(html.includes('aria-label="Filter by department"'));
  assert.ok(html.includes('aria-label="Filter by rarity"'));
  assert.ok(html.includes('aria-label="Filter by card type"'));

  // Full readable rarity labels preserving Stage 9 UNIQUE & SUPERVISOR coupling
  assert.ok(html.includes('>SUPERVISOR<'));
  assert.ok(html.includes('>UNIQUE<'));
  assert.ok(html.includes('>UNCOMMON<'));
  assert.ok(html.includes('>COMMON<'));
  assert.ok(!html.includes('>RARE<'), 'Must not display legacy RARE filter');
  assert.ok(!html.includes('>SUPE<'), 'Must replace cryptic truncated rarity labels');

  // Built-in CardView items & Inspect action rendered
  assert.ok(html.includes('Dave, Patch Bay Maestro'));
  assert.ok(html.includes('Inspect Lore &amp; Stats'));

  // Legacy cool-slate dashboard classes & double hover-scale removed
  assert.ok(!html.includes('bg-slate-950/70'));
  assert.ok(!html.includes('bg-purple-600'));
  assert.ok(!html.includes('bg-emerald-600'));
  assert.ok(!html.includes('hover:scale-105'));
});

test('filterCollectionCards and calculateCollectionStats preserve exact Stage 9 & built-in counts', () => {
  const builtIn = cardBridge.getBuiltInCards();
  const stats = calculateCollectionStats(builtIn);

  assert.equal(stats.total, builtIn.length);
  assert.equal(stats.official, builtIn.length);
  assert.equal(stats.imported, 0);
  assert.equal(stats.supervisors, 2);
  assert.equal(stats.uniques, 4);

  const uniqueCards = filterCollectionCards(builtIn, {
    dept: 'ALL',
    rarity: 'UNIQUE',
    cardType: 'ALL',
    source: 'ALL',
    searchQuery: '',
  });
  assert.equal(uniqueCards.length, 4);

  const searchMatches = filterCollectionCards(builtIn, {
    dept: 'ALL',
    rarity: 'ALL',
    cardType: 'ALL',
    source: 'ALL',
    searchQuery: 'Dave',
  });
  assert.ok(searchMatches.some((c) => c.name.includes('Dave')));
});

test('CardCollectionScreen obeys DS-2C constraints (zero transition-all, reuses DS-1/DS-2A primitives)', () => {
  const sourcePath = path.resolve(process.cwd(), 'src/ui/screens/CardCollectionScreen.tsx');
  const source = fs.readFileSync(sourcePath, 'utf8');

  assert.ok(!source.includes('transition-all'), 'CardCollectionScreen must never use transition-all');
  assert.ok(source.includes("from '../components/ui/ArenaPageShell'"));
  assert.ok(source.includes("from '../components/ui/ArenaPanel'"));
  assert.ok(source.includes("from '../components/ui/ArenaInput'"));
  assert.ok(source.includes("from '../components/ui/ArenaFilterGroup'"));
  assert.ok(source.includes("from '../components/ui/ArenaButton'"));
  assert.ok(source.includes("from '../components/ui/ArenaStatusBadge'"));
  assert.ok(source.includes("from '../components/ui/ArenaToast'"));
});
