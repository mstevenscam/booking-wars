/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Phase 3C — Workstream B: Standard Match Roster, HeroPortrait & CommandCenterScreen Cleanup
 */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import ReactDOMServer from 'react-dom/server';
import { indexedDB as fakeIDB } from 'fake-indexeddb';

(globalThis as any).indexedDB = fakeIDB;

import { ArchiveStorage } from '../storage.js';
import { CardArtworkManager } from '../cardArtworkManager.js';
import { CardCompatibilityValidator } from '../cardCompatibilityValidator.js';
import { CardBridge } from '../cardBridge.js';
import {
  STANDARD_COMPLIANCE_ROSTER_SPEC,
  createStandardComplianceRoster,
  convertEngineToVisualState,
  validateRosterForMatch,
} from '../matchBridge.js';
import { OFFICIAL_SET_1_CARDS } from '../../officialSet1.js';

const RETIRED_LEGACY_IDS = new Set([
  'dave_maestro', 'sarah_cable', 'broadcast_camera', 'marcus_audio', 'bulb_catastrophe',
  'gaffer_tape', 'emergency_override', 'freelance_grip', 'maya_warden', 'audit_intern',
  'prof_hendershot', 'senior_archivist', 'asset_tag_drone', 'coffee_spill', 'c_stand_forest',
  'admin_walkie_talkie', 'double_booked_studio', 'overdue_red_notice', 'assistant_booking_coord',
  'shotgun_boom_rig', 'lost_key_fob', 'red_bull_stash',
]);
import { validateDeck, createInitialGameState } from '../../../engine/index.js';
import { HeroPortrait } from '../../components/HeroPortrait.js';
import { CommandCenterScreen } from '../../screens/CommandCenterScreen.js';
import { PlayerStateView } from '../../types.js';
import { PlayableCardDefinition } from '../types.js';

function makeBridge() {
  const storage = new ArchiveStorage();
  const artwork = new CardArtworkManager(storage);
  const validator = new CardCompatibilityValidator(storage);
  const bridge = new CardBridge(storage, artwork, validator);
  return { storage, artwork, validator, bridge };
}

describe('Phase 3C Workstream B — Standard Roster, HeroPortrait & CommandCenterScreen Cleanup', () => {
  test('1. STANDARD_COMPLIANCE_ROSTER_SPEC & createStandardComplianceRoster contain 30 Official Set 1 cards, 0 legacy IDs, 1 Supervisor (bw-s1-002), max 2 copies', () => {
    const { bridge } = makeBridge();
    const legacyIds = RETIRED_LEGACY_IDS;
    const set1Ids = new Set(OFFICIAL_SET_1_CARDS.map((c) => c.playableCardId));

    const specTotal = STANDARD_COMPLIANCE_ROSTER_SPEC.reduce((sum, e) => sum + e.count, 0);
    assert.strictEqual(specTotal, 30, 'STANDARD_COMPLIANCE_ROSTER_SPEC must total 30 cards');

    for (const entry of STANDARD_COMPLIANCE_ROSTER_SPEC) {
      assert.ok(set1Ids.has(entry.templateId), `Expected Set 1 ID, got ${entry.templateId}`);
      assert.strictEqual(legacyIds.has(entry.templateId), false, `Legacy ID ${entry.templateId} must not appear`);
      assert.ok(entry.count >= 1 && entry.count <= 2, `Copy count must be 1 or 2 for ${entry.templateId}`);
    }

    const roster = createStandardComplianceRoster(bridge);
    assert.strictEqual(roster.length, 30);

    const supervisors = roster.filter((d) => d.isSupervisor || d.rarity === 'SUPERVISOR' || d.subtype === 'SUPERVISOR');
    assert.strictEqual(supervisors.length, 1);
    assert.strictEqual(supervisors[0].id, 'bw-s1-002');
    assert.strictEqual(supervisors[0].name, 'Marcus Vance, Systems Architect');

    const counts = new Map<string, number>();
    for (const def of roster) {
      counts.set(def.id, (counts.get(def.id) || 0) + 1);
      assert.strictEqual(legacyIds.has(def.id), false, `Legacy card ${def.id} found in standard roster`);
    }
    for (const [id, count] of counts.entries()) {
      assert.ok(count <= 2, `Card ${id} exceeds 2-copy limit (${count})`);
    }
  });

  test('2. createStandardComplianceRoster passes validateDeck, validateRosterForMatch, and createInitialGameState', async () => {
    const { bridge } = makeBridge();
    const p1Deck = createStandardComplianceRoster(bridge);
    const p2Deck = createStandardComplianceRoster(bridge);

    const validation = validateDeck(p1Deck);
    assert.strictEqual(validation.valid, true, `validateDeck failed: ${validation.errors.join(', ')}`);

    const report = await validateRosterForMatch(
      {
        id: 'std-compliance-test',
        name: 'Standard Compliance Roster',
        cards: STANDARD_COMPLIANCE_ROSTER_SPEC.map((e) => ({ cardId: e.templateId, quantity: e.count })),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      bridge
    );
    assert.strictEqual(report.valid, true, `validateRosterForMatch failed: ${report.errors.join(', ')}`);

    const state = createInitialGameState({
      p1Deck,
      p2Deck,
    });
    assert.ok(state.players.p1.hand.length + state.players.p1.deck.length === 30);
    assert.ok(state.players.p2.hand.length + state.players.p2.deck.length === 30);
  });

  test('3 & 4. convertEngineToVisualState marks isSupervisor without dave/maya special-case and dynamically resolves Supervisor metadata & portraitUrl', () => {
    const { artwork, bridge } = makeBridge();

    // Build P1 roster with Set 1 Supervisor bw-s1-001 (no static legacy portrait)
    const set1StarterDefs = OFFICIAL_SET_1_CARDS.filter((c) => c.playableCardId === 'bw-s1-001').map((c) =>
      bridge.convertPlayableToEngineCardDefinition(c)
    );
    const fillerDefs = createStandardComplianceRoster(bridge).filter((d) => d.id !== 'bw-s1-002');
    const p1Deck = [...set1StarterDefs, ...fillerDefs]; // 30 cards with bw-s1-001

    // Build P2 roster with an imported Supervisor that has cached artwork URL
    const impSup: PlayableCardDefinition = {
      playableCardId: 'imp-sup-001',
      archiveId: 'arch-imp-sup-001',
      source: 'IMPORTED',
      displayName: 'Nadia Patel, Night Desk Lead',
      variationName: 'Standard Roster',
      cardType: 'CHARACTER',
      rarity: 'SUPERVISOR',
      department: 'BOOKING',
      shiftCost: 5,
      attack: 4,
      health: 6,
      maxHealth: 6,
      efficiency: 4,
      stamina: 6,
      maxStamina: 6,
      keywords: [],
      abilityId: null,
      abilityName: 'Night Desk Protocol',
      abilityDesc: 'Test supervisor ability.',
      flavor: 'Handles overnight bookings.',
      isActive: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    const impSupDef = bridge.convertPlayableToEngineCardDefinition(impSup);
    (impSupDef as any).department = impSup.department;
    const p2Deck = [impSupDef, ...fillerDefs];

    // Seed archive mapping & artwork lease for the imported Supervisor
    bridge.registerCardArchiveMapping('imp-sup-001', 'arch-imp-sup-001');
    (artwork as any).leases.set(CardArtworkManager.getCacheKey('arch-imp-sup-001', 'FRONT'), {
      url: 'blob:mock-nadia-portrait',
      refCount: 1,
    });

    const engineState = createInitialGameState({
      p1Deck,
      p2Deck,
    });

    const visual = convertEngineToVisualState(engineState, artwork, bridge);

    // P1 resolved dynamically to bw-s1-001 (Avery Chen) with Official Set 1 artwork
    assert.strictEqual(visual.player.supervisorCardId, 'bw-s1-001');
    assert.strictEqual(visual.player.name, 'Avery Chen, Floor Coordinator');
    assert.strictEqual(visual.player.department, 'TECH');
    assert.strictEqual(visual.player.portraitUrl, '/assets/cards/official-set-1/bw-s1-001.jpg');

    // P2 resolved dynamically to imported Supervisor with cached artwork URL
    assert.strictEqual(visual.opponent.supervisorCardId, 'imp-sup-001');
    assert.strictEqual(visual.opponent.name, 'Nadia Patel, Night Desk Lead');
    assert.strictEqual(visual.opponent.department, 'BOOKING');
    assert.strictEqual(visual.opponent.portraitUrl, 'blob:mock-nadia-portrait');

    // Verify isSupervisor flag is set on card view items without dave_maestro/maya_warden IDs
    const allP1Cards = [...visual.player.hand];
    const allP2Cards = [...visual.opponent.hand];
    for (const c of allP1Cards) {
      if (c.templateId === 'bw-s1-001') {
        assert.strictEqual(c.isSupervisor, true);
      }
    }
    for (const c of allP2Cards) {
      if (c.templateId === 'imp-sup-001') {
        assert.strictEqual(c.isSupervisor, true);
      }
    }
  });

  test('5. HeroPortrait renders <img> when portraitUrl is provided and department-emblem fallback when absent for both players', () => {
    const basePlayer: PlayerStateView = {
      id: 'p1',
      name: 'Avery Chen, Floor Coordinator',
      title: 'Floor Calibration',
      department: 'TECH',
      avatarGradient: 'from-amber-600 via-amber-700 to-amber-900',
      morale: 20,
      maxMorale: 20,
      shiftAvailable: 2,
      shiftCap: 2,
      hand: [],
      deckCount: 25,
      discardCount: 0,
      battlefield: [],
    };

    // With portraitUrl
    const withPortraitHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(HeroPortrait, {
        player: { ...basePlayer, portraitUrl: 'blob:test-portrait-url' },
        isOpponent: false,
      })
    );
    assert.ok(withPortraitHtml.includes('<img'), 'Expected <img> when portraitUrl is present');
    assert.ok(withPortraitHtml.includes('blob:test-portrait-url'));
    assert.strictEqual(withPortraitHtml.includes('maya_warden.jpg'), false);
    assert.strictEqual(withPortraitHtml.includes('dave_maestro.jpg'), false);

    // Without portraitUrl (Player)
    const p1FallbackHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(HeroPortrait, {
        player: { ...basePlayer, portraitUrl: undefined },
        isOpponent: false,
      })
    );
    assert.strictEqual(p1FallbackHtml.includes('<img'), false, 'Fallback must not render broken <img>');
    assert.ok(p1FallbackHtml.includes('TECH'), 'Fallback must display player department emblem');
    assert.strictEqual(p1FallbackHtml.includes('dave_maestro.jpg'), false);
    assert.strictEqual(p1FallbackHtml.includes('maya_warden.jpg'), false);

    // Without portraitUrl (Opponent)
    const p2FallbackHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(HeroPortrait, {
        player: { ...basePlayer, id: 'p2', name: 'Marcus Vance, Systems Architect', department: 'ADMIN', portraitUrl: undefined },
        isOpponent: true,
      })
    );
    assert.strictEqual(p2FallbackHtml.includes('<img'), false, 'Opponent fallback must not render broken <img>');
    assert.ok(p2FallbackHtml.includes('ADMIN'), 'Opponent fallback must display ADMIN department emblem');
    assert.strictEqual(p2FallbackHtml.includes('maya_warden.jpg'), false);
    assert.strictEqual(p2FallbackHtml.includes('dave_maestro.jpg'), false);
  });

  test('6. CommandCenterScreen renders Official Set 1 showcase cards and zero legacy card names', () => {
    const html = ReactDOMServer.renderToStaticMarkup(
      React.createElement(CommandCenterScreen as any, { initialTab: 'calculator' })
    );

    // Must include Official Set 1 showcase cards
    assert.ok(html.includes('Avery Chen, Floor Coordinator'));
    assert.ok(html.includes('Marcus Vance, Systems Architect'));
    assert.ok(html.includes('Cage Barcode Runner'));
    assert.ok(html.includes('Emergency Power Surge'));
    assert.ok(html.includes('Sandbagged C-Stand Harness'));
    assert.ok(html.includes('Equipment Sign-Out Mandate'));

    // Must exclude legacy card names
    assert.strictEqual(html.includes('Dave, Patch Bay Maestro'), false);
    assert.strictEqual(html.includes('Maya, Gear Cage Warden'), false);
    assert.strictEqual(html.includes('Junior Tech Kevin'), false);
    assert.strictEqual(html.includes('Patch Bay Overload'), false);
    assert.strictEqual(html.includes('Compliance Audit'), false);
  });
});
