/**
 * Phase DS-2B Behavioral & Contract Verification Tests
 * Validates SettingsScreen integration with DS-1 & DS-2A primitives,
 * preservation of all 6 settings, settingsService reactive persistence,
 * Stage 9 UNIQUE terminology, and discreet Advanced / Development Demo Mode.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import ReactDOMServer from 'react-dom/server';
import { SettingsScreen } from '../../screens/SettingsScreen';
import { settingsService, DEFAULT_SETTINGS } from '../../settingsService';

test('SettingsScreen renders all four sections with DS-1/DS-2A primitives and accessible controls', () => {
  const html = ReactDOMServer.renderToStaticMarkup(
    React.createElement(SettingsScreen, {
      onResetDemo: () => {},
      onLoadDemoBattlefield: () => {},
    })
  );

  // Page header & DS-2A ArenaPageShell
  assert.ok(html.includes('<h1'), 'Must render ArenaPageShell <h1> title');
  assert.ok(html.includes('bw-font-display'), 'Must use DS-1 serif display heading');
  assert.ok(html.includes('Booking Centre Settings'));
  assert.ok(html.includes('Grand Booking Arena'));

  // All 4 required sections present
  assert.ok(html.includes('Audio &amp; Atmosphere'));
  assert.ok(html.includes('Visual Pacing &amp; Tactile Feedback'));
  assert.ok(html.includes('Pass-and-Play / Tablet Mode'));
  assert.ok(html.includes('Advanced / Development'));

  // 4 accessible role="switch" toggles (sfxEnabled, ambientAudio, screenShake, handoffCurtain)
  const switchMatches = html.match(/role="switch"/g) ?? [];
  assert.equal(switchMatches.length, 4, 'Must render 4 accessible ArenaToggle switches');

  // 2 ArenaFilterGroup controls (combatSpeed & foilShimmer)
  const groupMatches = html.match(/role="group"/g) ?? [];
  assert.equal(groupMatches.length, 2, 'Must render 2 ArenaFilterGroup segmented controls');
  assert.ok(html.includes('aria-label="Tactical Combat Resolution Speed"'));
  assert.ok(html.includes('aria-label="Card Holographic Foil Rendering"'));

  // Stage 9 UNIQUE terminology preserved
  assert.ok(html.includes('Supervisor and Unique cards.'));
  assert.ok(!html.includes('Supervisor and Rare cards.'));

  // Discreet Advanced / Development Demo Mode preserved, collapsed behind dropdown by default
  assert.ok(html.includes('data-testid="settings-advanced-toggle"'));
  assert.ok(html.includes('aria-expanded="false"'));
  assert.ok(html.includes('data-testid="settings-advanced-panel"'));
  assert.ok(html.includes('class="hidden"'));
  assert.ok(html.includes('data-testid="settings-load-demo-battlefield"'));
  assert.ok(html.includes('Load Demonstration Battlefield'));
  assert.ok(html.includes('Restore Fresh Demo State'));

  // Expanded state opens the Advanced / Development panel
  const expandedHtml = ReactDOMServer.renderToStaticMarkup(
    React.createElement(SettingsScreen, {
      onResetDemo: () => {},
      onLoadDemoBattlefield: () => {},
      initialAdvancedOpen: true,
    })
  );
  assert.ok(expandedHtml.includes('aria-expanded="true"'));
  assert.equal(expandedHtml.includes('id="settings-advanced-panel" data-testid="settings-advanced-panel" hidden=""'), false);

  // No neon-green / legacy slate dashboard classes or transition-all
  assert.ok(!html.includes('bg-emerald-500'), 'Must not use neon emerald toggles');
  assert.ok(!html.includes('bg-cyan-500'), 'Must not use legacy cyan toggles');
  assert.ok(!html.includes('bg-slate-950/80'), 'Must replace legacy slate panels with ArenaPanel');
});

test('SettingsScreen omits Load Demonstration Battlefield button when callback is not supplied', () => {
  const html = ReactDOMServer.renderToStaticMarkup(
    React.createElement(SettingsScreen, { onResetDemo: () => {} })
  );
  assert.ok(!html.includes('data-testid="settings-load-demo-battlefield"'));
  assert.ok(html.includes('Restore Fresh Demo State'));
});

test('settingsService preserves all 6 keys, defaults, updates, and subscription notifications', () => {
  const original = settingsService.getSettings();
  const observed: Array<typeof original> = [];
  const unsubscribe = settingsService.subscribe((snapshot) => {
    observed.push(snapshot);
  });

  try {
    // Verify all 6 keys exist with expected types
    assert.equal(typeof DEFAULT_SETTINGS.sfxEnabled, 'boolean');
    assert.equal(typeof DEFAULT_SETTINGS.ambientAudio, 'boolean');
    assert.equal(typeof DEFAULT_SETTINGS.screenShake, 'boolean');
    assert.equal(typeof DEFAULT_SETTINGS.handoffCurtain, 'boolean');
    assert.ok(['extra_slow', 'slow', 'normal', 'fast', 'instant'].includes(DEFAULT_SETTINGS.combatSpeed));
    assert.ok(['subtle', 'vibrant', 'off'].includes(DEFAULT_SETTINGS.foilShimmer));

    // Update settings and verify SettingsScreen reflects updated state
    settingsService.updateSettings({
      sfxEnabled: false,
      combatSpeed: 'instant',
      foilShimmer: 'subtle',
      handoffCurtain: false,
    });

    const updated = settingsService.getSettings();
    assert.equal(updated.sfxEnabled, false);
    assert.equal(updated.combatSpeed, 'instant');
    assert.equal(updated.foilShimmer, 'subtle');
    assert.equal(updated.handoffCurtain, false);
    assert.ok(observed.length >= 2, 'Subscriber must receive updated snapshot');

    const updatedHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(SettingsScreen, { onResetDemo: () => {} })
    );
    assert.ok(updatedHtml.includes('id="setting-sfx-enabled"'));
    assert.ok(updatedHtml.includes('aria-checked="false"'));
  } finally {
    // Restore original settings cleanly
    unsubscribe();
    settingsService.updateSettings(original);
  }
});

test('SettingsScreen source obeys DS-2B design-system constraints (zero transition-all, uses DS-1/DS-2A imports)', () => {
  const sourcePath = path.resolve(process.cwd(), 'src/ui/screens/SettingsScreen.tsx');
  const source = fs.readFileSync(sourcePath, 'utf8');
  assert.ok(!source.includes('transition-all'), 'SettingsScreen must never use transition-all');
  assert.ok(source.includes("from '../components/ui/ArenaPageShell'"));
  assert.ok(source.includes("from '../components/ui/ArenaPanel'"));
  assert.ok(source.includes("from '../components/ui/ArenaToggle'"));
  assert.ok(source.includes("from '../components/ui/ArenaFilterGroup'"));
  assert.ok(source.includes("from '../components/ui/ArenaButton'"));
  assert.ok(source.includes("from '../components/ui/ArenaStatusBadge'"));
  assert.ok(source.includes("from '../components/ui/ArenaToast'"));
});
