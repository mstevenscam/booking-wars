/**
 * Phase DS-2E Behavioral & Contract Verification Tests
 * Validates CardArchiveScreen integration with DS-1 & DS-2A primitives,
 * preservation of 5 tabs (including Player Data & Telemetry and Live Drops & Packs),
 * 4 telemetry metrics, search/select filters,
 * hidden .json backup restore input, scroll_fix contract, and zero transition-all.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import ReactDOMServer from 'react-dom/server';
import { CardArchiveScreen } from '../../screens/CardArchiveScreen';

test('CardArchiveScreen renders with DS-1/DS-2A primitives, max-w-7xl shell, 4 telemetry metrics, 5 accessible tabs, and search/filter controls', () => {
  const html = ReactDOMServer.renderToStaticMarkup(
    React.createElement(CardArchiveScreen)
  );

  // ArenaPageShell with wide max-w-7xl & serif display title
  assert.ok(html.includes('<h1'), 'Must render ArenaPageShell <h1> title');
  assert.ok(html.includes('bw-font-display'), 'Must use DS-1 serif display font');
  assert.ok(html.includes('max-w-7xl'), 'Must preserve wide max-w-7xl Archive layout');
  assert.ok(html.includes('Physical Card Archive &amp; Import Centre'));

  // Action toolbar & hidden .json restore input
  assert.ok(html.includes('Import Cards'));
  assert.ok(html.includes('Link Scans'));
  assert.ok(html.includes('aria-label="Download JSON backup archive"'));
  assert.ok(html.includes('aria-label="Restore from JSON backup archive"'));
  assert.ok(html.includes('accept=".json"'));

  // 4 telemetry metrics with tabular monospace numerals
  assert.ok(html.includes('Historical Scans'));
  assert.ok(html.includes('PSD Templates'));
  assert.ok(html.includes('Playable Variations'));
  assert.ok(html.includes('IndexedDB Footprint'));
  assert.ok(html.includes('bw-font-mono'));

  // Accessible ArenaTabs (5 tabs including hidden Player Data & Telemetry and Live Drops & Packs)
  assert.ok(html.includes('role="tablist"'));
  assert.ok(html.includes('aria-label="Archive sections"'));
  const tabMatches = html.match(/role="tab"/g) ?? [];
  assert.equal(tabMatches.length, 5, 'Must render all 5 Archive tabs');
  assert.ok(html.includes('Historical Card Scans'));
  assert.ok(html.includes('Digital Playable Variations'));
  assert.ok(html.includes('Photoshop Templates'));
  assert.ok(html.includes('Player Data &amp; Telemetry'));
  assert.ok(html.includes('Live Drops &amp; Packs'));

  // Search & 4 ArenaSelect filters
  assert.ok(html.includes('aria-label="Search archive records"'));
  assert.ok(html.includes('aria-label="Filter by year"'));
  assert.ok(html.includes('aria-label="Filter by source provider"'));
  assert.ok(html.includes('aria-label="Filter by card side"'));
  assert.ok(html.includes('aria-label="Sort archive records"'));
});

test('CardArchiveScreen source obeys DS-2E constraints (zero transition-all, preserves scroll contract & modal mounts, zero artificial limits)', () => {
  const sourcePath = path.resolve(process.cwd(), 'src/ui/screens/CardArchiveScreen.tsx');
  const source = fs.readFileSync(sourcePath, 'utf8');

  assert.ok(!source.includes('transition-all'), 'CardArchiveScreen must never use transition-all');
  assert.ok(source.includes('min-h-full'), 'Must preserve scroll_fix min-h-full contract');
  assert.ok(source.includes('pb-24'), 'Must preserve scroll_fix pb-24 contract');

  // Reuses DS-1 & DS-2A primitives
  assert.ok(source.includes("from '../components/ui/ArenaPageShell'"));
  assert.ok(source.includes("from '../components/ui/ArenaPanel'"));
  assert.ok(source.includes("from '../components/ui/ArenaButton'"));
  assert.ok(source.includes("from '../components/ui/ArenaStatusBadge'"));
  assert.ok(source.includes("from '../components/ui/ArenaInput'"));
  assert.ok(source.includes("from '../components/ui/ArenaSelect'"));
  assert.ok(source.includes("from '../components/ui/ArenaTabs'") || source.includes("from '../components/ui/ArenaFilterGroup'"));
  assert.ok(source.includes("from '../components/ui/ArenaToast'"));

  // Preserves all 5 modal mounts
  assert.ok(source.includes('<ImportModal'));
  assert.ok(source.includes('<ArchiveCardDetailModal'));
  assert.ok(source.includes('<CreatePlayableCardModal'));
  assert.ok(source.includes('<GoogleDriveSetupModal'));
  assert.ok(source.includes('<LinkScansModal'));
});
