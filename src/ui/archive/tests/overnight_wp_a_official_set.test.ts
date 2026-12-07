/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Work Package A Verification Suite — Official Set 1 Completeness, Artwork & All Card Types
 */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import 'fake-indexeddb/auto';

import { OFFICIAL_SET_1_CARDS } from '../../officialSet1';
import { OFFICIAL_CARD_ARTWORK, resolveCardArtwork } from '../cardArtworkRegistry';
import { ArchiveStorage } from '../storage';
import { CardArtworkManager } from '../cardArtworkManager';
import { CardCompatibilityValidator } from '../cardCompatibilityValidator';
import { CardBridge } from '../cardBridge';
import { CANONICAL_ABILITY_CATALOG } from '../../../engine/abilities';
import {
  createInitialGameState,
  instantiateCard,
  registerCardDefinition,
} from '../../../engine/state';
import { executeAction } from '../../../engine/actions';
import { createStandardComplianceRoster } from '../matchBridge';

const GENERATED_ART_IDS = OFFICIAL_SET_1_CARDS.map((c) => c.playableCardId);

describe('Work Package A — Complete Official Set 1 (26 Cards, Artwork & Abilities)', () => {
  test('A1. Exactly 26 unique Official Set 1 definitions with valid catalog abilities across all card types', () => {
    assert.strictEqual(OFFICIAL_SET_1_CARDS.length, 26);
    const ids = new Set(OFFICIAL_SET_1_CARDS.map((c) => c.playableCardId));
    assert.strictEqual(ids.size, 26);

    const storage = new ArchiveStorage();
    const validator = new CardCompatibilityValidator(storage);

    let supervisors = 0;
    let nonSupChars = 0;
    let equipment = 0;
    let incidents = 0;
    let policies = 0;

    for (const card of OFFICIAL_SET_1_CARDS) {
      const report = validator.validate(card, { allowOfficialPlayable: true });
      assert.strictEqual(report.isPlayable, true, `Official card ${card.playableCardId} failed: ${report.errors.join('; ')}`);

      if (card.abilityId) {
        assert.ok(
          (CANONICAL_ABILITY_CATALOG as Record<string, unknown>)[card.abilityId],
          `Missing canonical ability ${card.abilityId} for ${card.playableCardId}`
        );
      }

      if ((card as any).isSupervisor) supervisors++;
      else if (card.cardType === 'CHARACTER') nonSupChars++;
      else if (card.cardType === 'EQUIPMENT') equipment++;
      else if (card.cardType === 'INCIDENT') incidents++;
      else if (card.cardType === 'POLICY') policies++;
    }

    assert.strictEqual(supervisors, 5);
    assert.strictEqual(nonSupChars, 4);
    assert.strictEqual(equipment, 6);
    assert.strictEqual(incidents, 7);
    assert.strictEqual(policies, 4);
  });

  test('A2. All 26 Official Set 1 artworks exist on disk and resolve cleanly', () => {
    const publicDir = path.resolve(process.cwd(), 'public');
    for (const id of GENERATED_ART_IDS) {
      const resolved = resolveCardArtwork(id);
      assert.strictEqual(resolved, `/assets/cards/official-set-1/${id}.jpg`);
      assert.ok(fs.existsSync(path.join(publicDir, resolved.replace(/^\//, ''))), `Missing artwork file for ${id}`);
    }

    assert.strictEqual(Object.keys(OFFICIAL_CARD_ARTWORK).length, 26);
  });

  test('A4. All 5 Official Set 1 card types/classifications (Supervisor, Character, Equipment, Incident, Policy) execute cleanly', () => {
    const storage = new ArchiveStorage();
    const artwork = new CardArtworkManager(storage);
    const validator = new CardCompatibilityValidator(storage);
    const bridge = new CardBridge(storage, artwork, validator);

    const p1Deck = createStandardComplianceRoster(bridge);
    const p2Deck = createStandardComplianceRoster(bridge);
    const state = createInitialGameState({ p1Deck, p2Deck });
    state.status = 'ACTIVE';
    state.activePlayerId = 'p1';
    state.currentPhase = 'OPERATIONAL_ACTION';
    state.players.p1.currentShift = 20;
    state.players.p1.baseShiftCapacity = 20;

    // 1. Deploy Supervisor (bw-s1-001) + Character (bw-s1-006)
    const supDef = bridge.convertPlayableToEngineCardDefinition(OFFICIAL_SET_1_CARDS.find((c) => c.playableCardId === 'bw-s1-001')!);
    const charDef = bridge.convertPlayableToEngineCardDefinition(OFFICIAL_SET_1_CARDS.find((c) => c.playableCardId === 'bw-s1-006')!);
    const equipDef = bridge.convertPlayableToEngineCardDefinition(OFFICIAL_SET_1_CARDS.find((c) => c.playableCardId === 'bw-s1-011')!);
    const incDef = bridge.convertPlayableToEngineCardDefinition(OFFICIAL_SET_1_CARDS.find((c) => c.playableCardId === 'bw-s1-021')!);
    const polDef = bridge.convertPlayableToEngineCardDefinition(OFFICIAL_SET_1_CARDS.find((c) => c.playableCardId === 'bw-s1-024')!);

    for (const def of [supDef, charDef, equipDef, incDef, polDef]) {
      registerCardDefinition(def);
    }

    const supInst = instantiateCard(supDef, 'p1', 'HAND');
    const charInst = instantiateCard(charDef, 'p1', 'HAND');
    const equipInst = instantiateCard(equipDef, 'p1', 'HAND');
    const incInst = instantiateCard(incDef, 'p1', 'HAND');
    const polInst = instantiateCard(polDef, 'p1', 'HAND');
    state.players.p1.hand.push(supInst, charInst, equipInst, incInst, polInst);

    assert.strictEqual(executeAction(state, { type: 'PLAY_CARD', playerId: 'p1', cardInstanceId: supInst.instanceId, targetSlotIndex: 0 }).success, true);
    assert.strictEqual(executeAction(state, { type: 'PLAY_CARD', playerId: 'p1', cardInstanceId: charInst.instanceId, targetSlotIndex: 1 }).success, true);
    assert.strictEqual(executeAction(state, { type: 'PLAY_CARD', playerId: 'p1', cardInstanceId: equipInst.instanceId, targetHostInstanceId: charInst.instanceId }).success, true);
    assert.ok(charInst.activeKeywords?.includes('Front Desk Guard'), 'Sandbagged C-Stand Harness must grant Front Desk Guard');

    const shiftBeforeInc = state.players.p1.currentShift;
    assert.strictEqual(executeAction(state, { type: 'PLAY_CARD', playerId: 'p1', cardInstanceId: incInst.instanceId }).success, true);
    assert.strictEqual(state.players.p1.currentShift, shiftBeforeInc - 1 + 2, 'Emergency Shift Extension grants +2 temporary Shift');

    assert.strictEqual(executeAction(state, { type: 'PLAY_CARD', playerId: 'p1', cardInstanceId: polInst.instanceId }).success, true);
    assert.strictEqual(state.players.p1.activePolicy?.cardDefId, 'bw-s1-024');
  });
});
