/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Stage 4C-2C: Official Card Collection Expansion Test Suite
 *
 * Validates the expansion of the official shared card collection from 15 to 22 cards:
 * 1. Built-in Collection Registration & Metadata
 * 2. Card Bridge & Engine Conversion
 * 3. Assistant Booking Coordinator (+2 Morale Card-Specific Override)
 * 4. Equipment Stat & Capacity Invariants (Admin Walkie-Talkie, Shotgun Boom Rig, Key Fob)
 * 5. First Responder Equipment-Readiness Safeguards
 * 6. Webco Spell Resolution (Snow Day, Pending Approval, Emergency Coffee Stash)
 * 7. Tournament 30-Card Deck Construction & Legality (Zero Imports Required)
 */

import { describe, test } from 'node:test';
import assert from 'node:assert';
import { cardBridge as __officialBridge } from "../cardBridge.js";
const CARD_LIBRARY = __officialBridge.getBuiltInCards();
import { CardBridge } from '../cardBridge.js';
import { ArchiveStorage } from '../storage.js';
import { CardArtworkManager } from '../cardArtworkManager.js';
import { CardCompatibilityValidator, BUILT_IN_CARD_IDS } from '../cardCompatibilityValidator.js';
import { CANONICAL_ABILITY_CATALOG } from '../../../engine/abilities.js';
import {
  createInitialGameState,
  advanceToNextPhase,
  CardDefinition,
  GameState,
  instantiateCard,
  recalculateCharacterStats,
  recalculateKeywords,
  executeAction,
  getLegalAttackTargets,
  resolveAbilityEffect
} from '../../../engine/index.js';

function createTestDeck(prefix: string): CardDefinition[] {
  const cards: CardDefinition[] = [];
  for (let i = 0; i < 15; i++) {
    cards.push({
      id: `${prefix}_card_${i}_a`,
      name: `Test Unit ${i} A`,
      cardType: 'CHARACTER',
      baseCost: (i % 4) + 1,
      efficiency: 2 + (i % 3),
      stamina: 3 + (i % 4),
      abilities: []
    });
    cards.push({
      id: `${prefix}_card_${i}_b`,
      name: `Test Unit ${i} B`,
      cardType: 'CHARACTER',
      baseCost: (i % 4) + 1,
      efficiency: 2 + (i % 3),
      stamina: 3 + (i % 4),
      abilities: []
    });
  }
  return cards;
}

function createReadyMatch(seed = 42): GameState {
  const p1Deck = createTestDeck('p1');
  const p2Deck = createTestDeck('p2');
  const state = createInitialGameState({
    matchId: 'stage4c_2c_test_match',
    p1Deck,
    p2Deck,
    config: 'CONFIG_D',
    prngSeed: seed
  });
  advanceToNextPhase(state);
  return state;
}

describe('Stage 4C-2C: Official Card Collection Expansion Suite', () => {
  const storage = new ArchiveStorage();
  const artworkManager = new CardArtworkManager(storage);
  const validator = new CardCompatibilityValidator();
  const bridge = new CardBridge(storage, artworkManager, validator);

  // ============================================================================
  // 1. BUILT-IN COLLECTION REGISTRATION & METADATA
  // ============================================================================
  describe('1. Built-In Collection Registration & Metadata', () => {
    test('1.1 CARD_LIBRARY contains exactly 22 official card definitions', () => {
      assert.strictEqual(CARD_LIBRARY.length, 22);
    });

    test('1.2 All 22 cards possess valid unique IDs, templateIds, rarities, and departments', () => {
      const ids = new Set<string>();
      const templateIds = new Set<string>();

      for (const card of CARD_LIBRARY) {
        assert.ok(card.id, 'Card must have an ID');
        assert.ok(card.templateId, 'Card must have a templateId');
        assert.ok(!ids.has(card.id), `Duplicate card id: ${card.id}`);
        assert.ok(!templateIds.has(card.templateId), `Duplicate templateId: ${card.templateId}`);
        ids.add(card.id);
        templateIds.add(card.templateId);

        assert.ok(card.name && card.name.length > 0, `Card ${card.id} must have a name`);
        assert.ok(card.shiftCost >= 0, `Card ${card.id} must have non-negative shiftCost`);
        assert.ok(['CHARACTER', 'EQUIPMENT', 'INCIDENT', 'POLICY'].includes(card.cardType));
        assert.ok(['SUPERVISOR', 'COMMON', 'UNCOMMON', 'UNIQUE'].includes(card.rarity));
        assert.ok(['TECH', 'ADMIN', 'FACILITIES', 'BOOKING', 'CHAOS'].includes(card.department));
      }
    });

    test('1.3 BUILT_IN_CARD_IDS recognizes all 22 cards as reserved official cards', () => {
      for (const card of CARD_LIBRARY) {
        assert.ok(BUILT_IN_CARD_IDS.has(card.templateId), `BUILT_IN_CARD_IDS must have templateId: ${card.templateId}`);
        assert.ok(BUILT_IN_CARD_IDS.has(card.id), `BUILT_IN_CARD_IDS must have catalog ID: ${card.id}`);
      }
    });

    test('1.4 Original 15 built-in cards remain completely unmutated', () => {
      const dave = CARD_LIBRARY.find(c => c.templateId === 'dave_maestro');
      assert.ok(dave);
      assert.strictEqual(dave.name, 'Dave, Patch Bay Maestro');
      assert.strictEqual(dave.shiftCost, 4);
      assert.strictEqual(dave.efficiency, 4);
      assert.strictEqual(dave.stamina, 5);
      assert.strictEqual(dave.rarity, 'SUPERVISOR');

      const maya = CARD_LIBRARY.find(c => c.templateId === 'maya_warden');
      assert.ok(maya);
      assert.strictEqual(maya.name, 'Maya, Equipment Warden');
      assert.strictEqual(maya.shiftCost, 4);
      assert.strictEqual(maya.rarity, 'SUPERVISOR');

      const tape = CARD_LIBRARY.find(c => c.templateId === 'gaffer_tape');
      assert.ok(tape);
      assert.strictEqual(tape.cardType, 'EQUIPMENT');
    });
  });

  // ============================================================================
  // 2. CARD BRIDGE & CATALOG CONVERSION
  // ============================================================================
  describe('2. Card Bridge & Catalog Conversion', () => {
    test('2.1 convertBuiltInToEngineCardDefinition converts all 22 cards to valid engine definitions', () => {
      for (const card of CARD_LIBRARY) {
        const engineDef = bridge.convertBuiltInToEngineCardDefinition(card);
        assert.ok(engineDef, `Engine definition must exist for ${card.templateId}`);
        assert.strictEqual(engineDef.id, card.templateId);
        assert.strictEqual(engineDef.baseCost, card.shiftCost);
        assert.strictEqual(engineDef.cardType, card.cardType);

        if (card.cardType === 'CHARACTER') {
          assert.strictEqual(engineDef.efficiency, card.efficiency);
          assert.strictEqual(engineDef.stamina, card.stamina);
        } else if (card.cardType === 'EQUIPMENT') {
          assert.ok(engineDef.equipmentBonus, `Equipment ${card.templateId} must have equipmentBonus`);
          assert.strictEqual(engineDef.equipmentBonus.efficiency, card.efficiency);
          assert.strictEqual(engineDef.equipmentBonus.maxStamina, card.maxStamina);
        }
      }
    });

    test('2.2 getBuiltInCards returns 22 deep-cloned immutable definitions', () => {
      const builtIns = bridge.getBuiltInCards();
      assert.strictEqual(builtIns.length, 22);

      // Mutating returned object does not mutate CARD_LIBRARY
      builtIns[0].name = 'MUTATED_NAME_TEST';
      assert.notStrictEqual(CARD_LIBRARY[0].name, 'MUTATED_NAME_TEST');
    });

    test('2.3 Unified catalog contains 22 cards on clean install with 0 imported cards', async () => {
      const unified = await bridge.getUnifiedPlayableCatalog();
      assert.strictEqual(unified.length, 22);
    });
  });

  // ============================================================================
  // 3. ASSISTANT BOOKING COORDINATOR (+2 MORALE VERIFICATION)
  // ============================================================================
  describe('3. Assistant Booking Coordinator (+2 Morale Verification)', () => {
    test('3.1 Assistant Booking Coordinator carries abilityPrimaryValue: 2', () => {
      const vicky = CARD_LIBRARY.find(c => c.templateId === 'assistant_booking_coord');
      assert.ok(vicky, 'Assistant Booking Coordinator must exist in CARD_LIBRARY');
      assert.strictEqual(vicky.name, 'Assistant Booking Coordinator');
      assert.strictEqual(vicky.abilityName, 'Happy Vicky');
      assert.strictEqual(vicky.abilityPrimaryValue, 2);
      assert.strictEqual(vicky.cardType, 'CHARACTER');
      assert.strictEqual(vicky.efficiency, 2);
      assert.strictEqual(vicky.stamina, 5);
      assert.strictEqual(vicky.isGuard, true);

      const engineDef = bridge.convertBuiltInToEngineCardDefinition(vicky);
      assert.ok(engineDef.abilities && engineDef.abilities.length > 0);
      assert.strictEqual(engineDef.abilities[0].primaryValue, 2, 'Must carry card-specific primaryValue: 2');
    });

    test('3.2 Global CANONICAL_ABILITY_CATALOG remains intact at +4 Morale', () => {
      assert.strictEqual(
        CANONICAL_ABILITY_CATALOG['ABILITY_SUPERVISOR_COUNSEL'].primaryValue,
        4,
        'Global catalog must remain untouched at 4 Morale'
      );
    });

    test('3.3 Deploying Assistant Booking Coordinator restores exactly 2 Morale to friendly Supervisor', () => {
      const state = createReadyMatch();
      const p1 = state.players.p1;
      p1.morale = 20; // Damaged supervisor

      const vickyCard = CARD_LIBRARY.find(c => c.templateId === 'assistant_booking_coord')!;
      const engineDef = bridge.convertBuiltInToEngineCardDefinition(vickyCard);
      const instance = instantiateCard(engineDef, 'p1', 'HAND');

      p1.hand = [instance];
      p1.currentShift = 5;

      const res = executeAction(state, {
        type: 'PLAY_CARD',
        playerId: 'p1',
        cardInstanceId: instance.instanceId,
        targetSlotIndex: 0
      });

      assert.strictEqual(res.success, true);
      assert.strictEqual(p1.morale, 22, 'Morale must increase by exactly +2 (20 -> 22)');
      assert.ok(res.events.some(e => e.includes('restored 2 Player Health')));
    });

    test('3.4 Morale healing is clamped at maxMorale (30)', () => {
      const state = createReadyMatch();
      const p1 = state.players.p1;
      p1.morale = 29; // 1 point below max

      const vickyCard = CARD_LIBRARY.find(c => c.templateId === 'assistant_booking_coord')!;
      const engineDef = bridge.convertBuiltInToEngineCardDefinition(vickyCard);
      const instance = instantiateCard(engineDef, 'p1', 'HAND');

      p1.hand = [instance];
      p1.currentShift = 5;

      const res = executeAction(state, {
        type: 'PLAY_CARD',
        playerId: 'p1',
        cardInstanceId: instance.instanceId,
        targetSlotIndex: 0
      });

      assert.strictEqual(res.success, true);
      assert.strictEqual(p1.morale, 30, 'Morale must be clamped at maxMorale 30');
    });
  });

  // ============================================================================
  // 4. EQUIPMENT STAT & CAPACITY INVARIANTS
  // ============================================================================
  describe('4. Equipment Stat & Capacity Invariants', () => {
    test('4.1 Admin Walkie-Talkie increases host Efficiency by +1 and Max Stamina by +2', () => {
      const state = createReadyMatch();
      const p1 = state.players.p1;

      // Deploy host (Broadcast 4K Camera Rig: 2 Eff / 6 Sta)
      const hostDef = bridge.convertBuiltInToEngineCardDefinition(
        CARD_LIBRARY.find(c => c.templateId === 'broadcast_camera')!
      );
      const hostInstance = instantiateCard(hostDef, 'p1', 'BATTLEFIELD');
      p1.battlefield.push({ slotId: 'slot_0', card: hostInstance, canAttack: true, enteredTurn: 1 });

      assert.strictEqual(hostInstance.efficiency, 2);
      assert.strictEqual(hostInstance.maxStamina, 6);
      assert.strictEqual(hostInstance.stamina, 6);

      // Equip Admin Walkie-Talkie (+1 Eff, +2 Sta)
      const walkieDef = bridge.convertBuiltInToEngineCardDefinition(
        CARD_LIBRARY.find(c => c.templateId === 'admin_walkie_talkie')!
      );
      const walkieInstance = instantiateCard(walkieDef, 'p1', 'HAND');
      p1.hand = [walkieInstance];
      p1.currentShift = 5;

      const playRes = executeAction(state, {
        type: 'PLAY_CARD',
        playerId: 'p1',
        cardInstanceId: walkieInstance.instanceId,
        targetSlotIndex: 0,
        targetHostInstanceId: hostInstance.instanceId
      });

      assert.strictEqual(playRes.success, true);
      assert.strictEqual(hostInstance.efficiency, 3, '2 base + 1 walkie = 3');
      assert.strictEqual(hostInstance.maxStamina, 8, '6 base + 2 walkie = 8');
      assert.strictEqual(hostInstance.stamina, 8, 'Expanded capacity increases current stamina');
    });

    test('4.2 Detaching Admin Walkie-Talkie contracts host Max Stamina without healing past damage', () => {
      const state = createReadyMatch();
      const p1 = state.players.p1;

      const hostDef = bridge.convertBuiltInToEngineCardDefinition(
        CARD_LIBRARY.find(c => c.templateId === 'broadcast_camera')!
      );
      const hostInstance = instantiateCard(hostDef, 'p1', 'BATTLEFIELD');
      p1.battlefield.push({ slotId: 'slot_0', card: hostInstance, canAttack: true, enteredTurn: 1 });

      const walkieDef = bridge.convertBuiltInToEngineCardDefinition(
        CARD_LIBRARY.find(c => c.templateId === 'admin_walkie_talkie')!
      );
      const walkieInstance = instantiateCard(walkieDef, 'p1', 'BATTLEFIELD');
      hostInstance.attachments = [walkieInstance];
      recalculateCharacterStats(hostInstance);

      assert.strictEqual(hostInstance.stamina, 8);
      assert.strictEqual(hostInstance.maxStamina, 8);

      // Deal 4 damage: stamina drops from 8 to 4
      hostInstance.stamina = 4;

      // Detach walkie-talkie
      hostInstance.attachments = [];
      recalculateCharacterStats(hostInstance);

      assert.strictEqual(hostInstance.maxStamina, 6, 'Max stamina contracts back to base 6');
      assert.strictEqual(hostInstance.stamina, 4, 'Damaged stamina (4) remains 4 and does NOT heal');
      assert.strictEqual(hostInstance.efficiency, 2, 'Efficiency reverts to base 2');
    });

    test('4.3 Repeated recalculateCharacterStats calls produce identical, idempotent stats', () => {
      const hostDef = bridge.convertBuiltInToEngineCardDefinition(
        CARD_LIBRARY.find(c => c.templateId === 'broadcast_camera')!
      );
      const hostInstance = instantiateCard(hostDef, 'p1', 'BATTLEFIELD');
      const walkieDef = bridge.convertBuiltInToEngineCardDefinition(
        CARD_LIBRARY.find(c => c.templateId === 'admin_walkie_talkie')!
      );
      const walkieInstance = instantiateCard(walkieDef, 'p1', 'BATTLEFIELD');
      hostInstance.attachments = [walkieInstance];

      recalculateCharacterStats(hostInstance);
      const eff1 = hostInstance.efficiency;
      const sta1 = hostInstance.stamina;
      const max1 = hostInstance.maxStamina;

      recalculateCharacterStats(hostInstance);
      recalculateCharacterStats(hostInstance);

      assert.strictEqual(hostInstance.efficiency, eff1);
      assert.strictEqual(hostInstance.stamina, sta1);
      assert.strictEqual(hostInstance.maxStamina, max1);
    });

    test('4.4 Lost Master Key Fob increases host Stamina by +2 and grants Infiltration', () => {
      const hostDef = bridge.convertBuiltInToEngineCardDefinition(
        CARD_LIBRARY.find(c => c.templateId === 'sarah_cable')!
      );
      const hostInstance = instantiateCard(hostDef, 'p1', 'BATTLEFIELD');
      assert.strictEqual(hostInstance.isInfiltration, false);

      const keyFobDef = bridge.convertBuiltInToEngineCardDefinition(
        CARD_LIBRARY.find(c => c.templateId === 'lost_key_fob')!
      );
      const keyFobInstance = instantiateCard(keyFobDef, 'p1', 'BATTLEFIELD');
      hostInstance.attachments = [keyFobInstance];

      recalculateCharacterStats(hostInstance);
      recalculateKeywords(hostInstance);

      assert.strictEqual(hostInstance.efficiency, 3, '0 efficiency bonus leaves 3 intact');
      assert.strictEqual(hostInstance.maxStamina, 6, '4 base + 2 fob = 6');
      assert.strictEqual(hostInstance.isInfiltration, true, 'Granted keyword Infiltration active');
    });

    test('4.5 High-Gain Shotgun Boom Rig increases host Efficiency by +3 and Stamina by +1', () => {
      const hostDef = bridge.convertBuiltInToEngineCardDefinition(
        CARD_LIBRARY.find(c => c.templateId === 'audit_intern')!
      );
      const hostInstance = instantiateCard(hostDef, 'p1', 'BATTLEFIELD');
      assert.strictEqual(hostInstance.efficiency, 2);
      assert.strictEqual(hostInstance.stamina, 2);
      assert.strictEqual(hostInstance.maxStamina, 3, 'Decision C2: Audit Intern preserves 2/3 starting Health');

      const boomDef = bridge.convertBuiltInToEngineCardDefinition(
        CARD_LIBRARY.find(c => c.templateId === 'shotgun_boom_rig')!
      );
      const boomInstance = instantiateCard(boomDef, 'p1', 'BATTLEFIELD');
      hostInstance.attachments = [boomInstance];

      recalculateCharacterStats(hostInstance);
      recalculateKeywords(hostInstance);

      assert.strictEqual(hostInstance.efficiency, 5, '2 base + 3 boom = 5');
      assert.strictEqual(hostInstance.maxStamina, 4, '3 base max + 1 boom = 4');
      assert.strictEqual(hostInstance.isFirstResponder, true, 'Granted keyword First Responder active');
    });
  });

  // ============================================================================
  // 5. FIRST RESPONDER & INFILTRATION COMBAT SAFEGUARDS
  // ============================================================================
  describe('5. First Responder & Infiltration Combat Safeguards', () => {
    test('5.1 Attaching High-Gain Shotgun Boom Rig awakens newly deployed unit for immediate attack', () => {
      const state = createReadyMatch();
      const p1 = state.players.p1;
      p1.currentShift = 6;

      // Deploy Drone on turn 1 (without Rush or First Responder)
      const droneDef = bridge.convertBuiltInToEngineCardDefinition(
        CARD_LIBRARY.find(c => c.templateId === 'asset_tag_drone')!
      );
      const droneInstance = instantiateCard(droneDef, 'p1', 'HAND');
      p1.hand = [droneInstance];

      const deployRes = executeAction(state, {
        type: 'PLAY_CARD',
        playerId: 'p1',
        cardInstanceId: droneInstance.instanceId,
        targetSlotIndex: 0
      });
      assert.strictEqual(deployRes.success, true);
      assert.strictEqual(p1.battlefield[0].canAttack, false, 'Summoning sick unit cannot attack initially');

      // Now attach High-Gain Shotgun Boom Rig in same turn
      const boomDef = bridge.convertBuiltInToEngineCardDefinition(
        CARD_LIBRARY.find(c => c.templateId === 'shotgun_boom_rig')!
      );
      const boomInstance = instantiateCard(boomDef, 'p1', 'HAND');
      p1.hand = [boomInstance];

      const equipRes = executeAction(state, {
        type: 'PLAY_CARD',
        playerId: 'p1',
        cardInstanceId: boomInstance.instanceId,
        targetSlotIndex: 0,
        targetHostInstanceId: droneInstance.instanceId
      });
      assert.strictEqual(equipRes.success, true);
      assert.strictEqual(p1.battlefield[0].canAttack, true, 'First Responder equipment awakens unit immediately');

      // Can declare combat immediately
      const attackTargets = getLegalAttackTargets(state, droneInstance.instanceId);
      assert.ok(attackTargets, 'Attack targets must be available');
      assert.strictEqual(attackTargets.canAttackMorale, true, 'First Responder can target Morale on turn 1');
    });

    test('5.2 Attaching equipment to an already-attacked unit does NOT grant a second attack', () => {
      const state = createReadyMatch();
      const p1 = state.players.p1;
      p1.currentShift = 10;

      // Ready attacker established from previous turn
      const hostDef = bridge.convertBuiltInToEngineCardDefinition(
        CARD_LIBRARY.find(c => c.templateId === 'broadcast_camera')!
      );
      const hostInstance = instantiateCard(hostDef, 'p1', 'BATTLEFIELD');
      p1.battlefield.push({ slotId: 'slot_0', card: hostInstance, canAttack: true, enteredTurn: 0 });

      // Attack enemy Morale
      const attackRes = executeAction(state, {
        type: 'DECLARE_ATTACK',
        playerId: 'p1',
        attackerInstanceId: hostInstance.instanceId,
        target: { type: 'MORALE', targetPlayerId: 'p2' }
      });
      assert.strictEqual(attackRes.success, true);
      assert.strictEqual(p1.battlefield[0].canAttack, false, 'Exhausted after attacking');
      assert.strictEqual(p1.battlefield[0].hasAttackedThisTurn, true, 'hasAttackedThisTurn recorded');

      // Now attach High-Gain Shotgun Boom Rig to exhausted unit
      const boomDef = bridge.convertBuiltInToEngineCardDefinition(
        CARD_LIBRARY.find(c => c.templateId === 'shotgun_boom_rig')!
      );
      const boomInstance = instantiateCard(boomDef, 'p1', 'HAND');
      p1.hand = [boomInstance];

      const equipRes = executeAction(state, {
        type: 'PLAY_CARD',
        playerId: 'p1',
        cardInstanceId: boomInstance.instanceId,
        targetSlotIndex: 0,
        targetHostInstanceId: hostInstance.instanceId
      });
      assert.strictEqual(equipRes.success, true);
      assert.strictEqual(p1.battlefield[0].canAttack, false, 'Exhausted unit must NEVER receive a second attack');
    });

    test('5.3 Host equipped with Lost Master Key Fob ignores enemy Front Desk Guards in combat', () => {
      const state = createReadyMatch();
      const p1 = state.players.p1;
      const p2 = state.players.p2;

      // Enemy has a Front Desk Guard
      const guardDef = bridge.convertBuiltInToEngineCardDefinition(
        CARD_LIBRARY.find(c => c.templateId === 'assistant_booking_coord')!
      );
      const guardInstance = instantiateCard(guardDef, 'p2', 'BATTLEFIELD');
      p2.battlefield.push({ slotId: 'slot_0', card: guardInstance, canAttack: false, enteredTurn: 1 });

      // Friendly attacker equipped with Lost Master Key Fob
      const attackerDef = bridge.convertBuiltInToEngineCardDefinition(
        CARD_LIBRARY.find(c => c.templateId === 'marcus_audio')!
      );
      const attackerInstance = instantiateCard(attackerDef, 'p1', 'BATTLEFIELD');
      const fobDef = bridge.convertBuiltInToEngineCardDefinition(
        CARD_LIBRARY.find(c => c.templateId === 'lost_key_fob')!
      );
      const fobInstance = instantiateCard(fobDef, 'p1', 'BATTLEFIELD');
      attackerInstance.attachments = [fobInstance];
      recalculateKeywords(attackerInstance);

      p1.battlefield.push({ slotId: 'slot_0', card: attackerInstance, canAttack: true, enteredTurn: 0 });

      const targets = getLegalAttackTargets(state, attackerInstance.instanceId);
      assert.ok(targets);
      assert.strictEqual(targets.canAttackMorale, true, 'Infiltration allows attacking Morale directly despite guard');
      assert.strictEqual(targets.isRestrictedByGuard, false);
    });
  });

  // ============================================================================
  // 6. WEBCO SPELL RESOLUTION
  // ============================================================================
  describe('6. Webco Spell Resolution', () => {
    test('6.1 Double-Booked Studio 4B bounces enemy Work Study and strips attached equipment', () => {
      const state = createReadyMatch();
      const p1 = state.players.p1;
      const p2 = state.players.p2;
      p1.currentShift = 5;

      // Enemy has equipped unit
      const enemyDef = bridge.convertBuiltInToEngineCardDefinition(
        CARD_LIBRARY.find(c => c.templateId === 'marcus_audio')!
      );
      const enemyInstance = instantiateCard(enemyDef, 'p2', 'BATTLEFIELD');
      const eqDef = bridge.convertBuiltInToEngineCardDefinition(
        CARD_LIBRARY.find(c => c.templateId === 'gaffer_tape')!
      );
      const eqInstance = instantiateCard(eqDef, 'p2', 'BATTLEFIELD');
      enemyInstance.attachments = [eqInstance];
      p2.battlefield.push({ slotId: 'slot_0', card: enemyInstance, canAttack: true, enteredTurn: 1 });

      // Cast Double-Booked Studio 4B
      const bounceDef = bridge.convertBuiltInToEngineCardDefinition(
        CARD_LIBRARY.find(c => c.templateId === 'double_booked_studio')!
      );
      const bounceInstance = instantiateCard(bounceDef, 'p1', 'HAND');
      p1.hand = [bounceInstance];

      const playRes = executeAction(state, {
        type: 'PLAY_CARD',
        playerId: 'p1',
        cardInstanceId: bounceInstance.instanceId,
        targetSlotIndex: 0
      });
      assert.strictEqual(playRes.success, true);

      // Handle manual target selection
      assert.ok(state.pendingDecision);
      assert.strictEqual(state.pendingDecision.type, 'ABILITY_TARGET_SELECTION');

      const targetRes = executeAction(state, {
        type: 'RESOLVE_ABILITY_TARGET',
        playerId: 'p1',
        target: { type: 'CHARACTER', characterInstanceId: enemyInstance.instanceId }
      });
      assert.strictEqual(targetRes.success, true);

      // Verify battlefield, hand, and breakroom
      assert.strictEqual(p2.battlefield.length, 0, 'Enemy unit removed from battlefield');
      assert.ok(p2.hand.some(c => c.instanceId === enemyInstance.instanceId), 'Unit returned to hand');
      assert.ok(p2.breakroom.some(c => c.instanceId === eqInstance.instanceId), 'Equipment detached to Breakroom');
      assert.strictEqual(enemyInstance.attachments?.length, 0);
    });

    test('6.2 Overdue Equipment Red Notice delays target opposing queue ticket by +1 turn', () => {
      const state = createReadyMatch();
      const p1 = state.players.p1;
      const p2 = state.players.p2;
      p1.currentShift = 5;

      // Opponent has a pending ticket with 2 turns remaining
      p2.queue = [{
        id: 'ticket_p2_cam_1',
        cardId: 'broadcast_camera',
        cardName: 'Broadcast Camera',
        baseCost: 3,
        effectiveCost: 2,
        queuedTurn: 1,
        queueDuration: 2,
        remainingTurns: 2,
        ownerId: 'p2',
        fifoIndex: 1
      }];

      // Cast Overdue Equipment Red Notice
      const noticeDef = bridge.convertBuiltInToEngineCardDefinition(
        CARD_LIBRARY.find(c => c.templateId === 'overdue_red_notice')!
      );
      const noticeInstance = instantiateCard(noticeDef, 'p1', 'HAND');
      p1.hand = [noticeInstance];

      const playRes = executeAction(state, {
        type: 'PLAY_CARD',
        playerId: 'p1',
        cardInstanceId: noticeInstance.instanceId,
        targetSlotIndex: 0
      });
      assert.strictEqual(playRes.success, true);

      // Resolve queue ticket target
      assert.ok(state.pendingDecision);
      const targetRes = executeAction(state, {
        type: 'RESOLVE_ABILITY_TARGET',
        playerId: 'p1',
        target: { type: 'QUEUE_TICKET', ticketId: 'ticket_p2_cam_1', ownerId: 'p2' }
      });
      assert.strictEqual(targetRes.success, true);
      assert.strictEqual(p2.queue[0].remainingTurns, 3, 'Remaining turns delayed by +1 (2 -> 3)');
    });

    test('6.3 Emergency Coffee Stash heals 3 Stamina on damaged friendly Work Study', () => {
      const state = createReadyMatch();
      const p1 = state.players.p1;
      p1.currentShift = 5;

      // Friendly unit damaged from 5 to 1 Stamina
      const hostDef = bridge.convertBuiltInToEngineCardDefinition(
        CARD_LIBRARY.find(c => c.templateId === 'assistant_booking_coord')!
      );
      const hostInstance = instantiateCard(hostDef, 'p1', 'BATTLEFIELD');
      hostInstance.stamina = 1;
      p1.battlefield.push({ slotId: 'slot_0', card: hostInstance, canAttack: true, enteredTurn: 1 });

      // Cast Emergency Coffee Stash
      const coffeeDef = bridge.convertBuiltInToEngineCardDefinition(
        CARD_LIBRARY.find(c => c.templateId === 'red_bull_stash')!
      );
      const coffeeInstance = instantiateCard(coffeeDef, 'p1', 'HAND');
      p1.hand = [coffeeInstance];

      const playRes = executeAction(state, {
        type: 'PLAY_CARD',
        playerId: 'p1',
        cardInstanceId: coffeeInstance.instanceId,
        targetSlotIndex: 0
      });
      assert.strictEqual(playRes.success, true);

      assert.ok(state.pendingDecision);
      const targetRes = executeAction(state, {
        type: 'RESOLVE_ABILITY_TARGET',
        playerId: 'p1',
        target: { type: 'CHARACTER', characterInstanceId: hostInstance.instanceId }
      });
      assert.strictEqual(targetRes.success, true);
      assert.strictEqual(hostInstance.stamina, 4, 'Healed 3 Stamina (1 + 3 = 4)');
      assert.strictEqual(hostInstance.maxStamina, 5, 'Max stamina remains 5');
    });
  });

  // ============================================================================
  // 7. TOURNAMENT DECK CONSTRUCTION & LEGALITY
  // ============================================================================
  describe('7. Tournament Deck Construction & Legality', () => {
    test('7.1 Clean install pool contains 2 Supervisors and 20 Non-Supervisors (41 total copies)', () => {
      const builtIns = bridge.getBuiltInCards();
      const supervisors = builtIns.filter(c => c.rarity === 'SUPERVISOR');
      const nonSupervisors = builtIns.filter(c => c.rarity !== 'SUPERVISOR');

      assert.strictEqual(supervisors.length, 2, 'Exactly 2 Supervisors (Dave Maestro, Maya Warden)');
      assert.strictEqual(nonSupervisors.length, 20, 'Exactly 20 Non-Supervisor definitions');

      // Max legal copies = 1 Supervisor + (20 * 2) = 41 copies
      const maxCopies = 1 + (nonSupervisors.length * 2);
      assert.strictEqual(maxCopies, 41);
    });

    test('7.2 Legal 30-card tournament deck can be constructed using exclusively built-in cards', () => {
      const builtIns = bridge.getBuiltInCards();
      const daveSupervisor = builtIns.find(c => c.templateId === 'dave_maestro')!;
      const nonSupervisors = builtIns.filter(c => c.rarity !== 'SUPERVISOR');

      // Select 1 Supervisor + 2 copies of 14 non-Supervisors + 1 copy of 1 non-Supervisor = 30 cards
      const legalDeck: Array<{ cardId: string; templateId: string }> = [
        { cardId: daveSupervisor.id, templateId: daveSupervisor.templateId }
      ];

      for (let i = 0; i < 14; i++) {
        const card = nonSupervisors[i];
        legalDeck.push({ cardId: card.id, templateId: card.templateId });
        legalDeck.push({ cardId: card.id, templateId: card.templateId });
      }
      // Add 1 copy of the 15th non-supervisor
      legalDeck.push({ cardId: nonSupervisors[14].id, templateId: nonSupervisors[14].templateId });

      assert.strictEqual(legalDeck.length, 30, 'Must contain exactly 30 cards');

      // Verify limits
      const counts: Record<string, number> = {};
      for (const card of legalDeck) {
        counts[card.templateId] = (counts[card.templateId] || 0) + 1;
      }

      assert.strictEqual(counts['dave_maestro'], 1, 'Max 1 Supervisor');
      for (const [id, count] of Object.entries(counts)) {
        if (id === 'dave_maestro') continue;
        assert.ok(count <= 2, `Non-supervisor ${id} cannot exceed 2 copies (found: ${count})`);
      }
    });

    test('7.3 Synthetic AI fallback cards are NOT present in official built-in CARD_LIBRARY', () => {
      const syntheticKey = CARD_LIBRARY.find(c => c.templateId === 'compliance_security_key');
      const syntheticAudit = CARD_LIBRARY.find(c => c.templateId === 'strict_audit_checklist');
      assert.strictEqual(syntheticKey, undefined, 'compliance_security_key must NOT be in CARD_LIBRARY');
      assert.strictEqual(syntheticAudit, undefined, 'strict_audit_checklist must NOT be in CARD_LIBRARY');
    });
  });

  // ============================================================================
  // 8. STAGE 4C-2C-R: REGRESSION COVERAGE REMEDIATION
  // ============================================================================
  describe('8. Stage 4C-2C-R: Regression Coverage Remediation', () => {
    test('8.1 hasAttackedThisTurn resets to false upon advancing through turn lifecycle to next shift', () => {
      const state = createReadyMatch();
      const p1 = state.players.p1;
      p1.currentShift = 10;

      // 1. Deploy a Work Study
      const workerDef = bridge.convertBuiltInToEngineCardDefinition(
        CARD_LIBRARY.find(c => c.templateId === 'marcus_audio')!
      );
      const workerInstance = instantiateCard(workerDef, 'p1', 'HAND');
      p1.hand = [workerInstance];

      const deployRes = executeAction(state, {
        type: 'PLAY_CARD',
        playerId: 'p1',
        cardInstanceId: workerInstance.instanceId,
        targetSlotIndex: 0
      });
      assert.strictEqual(deployRes.success, true);
      assert.strictEqual(p1.battlefield[0].canAttack, false, 'Summoning sick on deploy');
      assert.strictEqual(p1.battlefield[0].hasAttackedThisTurn, false, 'Initial hasAttackedThisTurn is false');

      // 2. Gives it First Responder via High-Gain Shotgun Boom Rig
      const boomDef = bridge.convertBuiltInToEngineCardDefinition(
        CARD_LIBRARY.find(c => c.templateId === 'shotgun_boom_rig')!
      );
      const boomInstance = instantiateCard(boomDef, 'p1', 'HAND');
      p1.hand = [boomInstance];

      const equipRes = executeAction(state, {
        type: 'PLAY_CARD',
        playerId: 'p1',
        cardInstanceId: boomInstance.instanceId,
        targetSlotIndex: 0,
        targetHostInstanceId: workerInstance.instanceId
      });
      assert.strictEqual(equipRes.success, true);

      // 3. Confirms it can attack when legally eligible
      assert.strictEqual(p1.battlefield[0].canAttack, true, 'First responder awakens unit');
      const targets = getLegalAttackTargets(state, workerInstance.instanceId);
      assert.ok(targets, 'Legal attack targets available');
      assert.strictEqual(targets.canAttackMorale, true, 'Eligible to target opposing Morale');

      // 4. Executes an attack
      const attackRes = executeAction(state, {
        type: 'DECLARE_ATTACK',
        playerId: 'p1',
        attackerInstanceId: workerInstance.instanceId,
        target: { type: 'MORALE', targetPlayerId: 'p2' }
      });
      assert.strictEqual(attackRes.success, true);

      // 5. Confirms hasAttackedThisTurn === true
      assert.strictEqual(p1.battlefield[0].canAttack, false, 'Exhausted after attacking');
      assert.strictEqual(p1.battlefield[0].hasAttackedThisTurn, true, 'hasAttackedThisTurn is true after attack');

      // 6. Advances the game through the appropriate shift/turn lifecycle
      // Step A: P1 OPERATIONAL_ACTION -> CLOCK_OUT cleanup concludes and transitions to P2 SHIFT_START
      const p1ClockOut = advanceToNextPhase(state);
      assert.strictEqual(p1ClockOut.success, true);
      assert.strictEqual(state.activePlayerId, 'p2');
      assert.strictEqual(state.currentPhase, 'SHIFT_START');

      // Step B: Advance P2 from SHIFT_START through Budgeting and Draw to OPERATIONAL_ACTION
      const p2Operational = advanceToNextPhase(state);
      assert.strictEqual(p2Operational.success, true);
      assert.strictEqual(state.activePlayerId, 'p2');
      assert.strictEqual(state.currentPhase, 'OPERATIONAL_ACTION');

      // Step C: P2 OPERATIONAL_ACTION -> CLOCK_OUT cleanup concludes and transitions back to P1 SHIFT_START
      const p2ClockOut = advanceToNextPhase(state);
      assert.strictEqual(p2ClockOut.success, true);
      assert.strictEqual(state.activePlayerId, 'p1');
      assert.strictEqual(state.currentPhase, 'SHIFT_START');

      // Step D: Advance P1 from SHIFT_START (executes executeShiftStart: readies units and resets hasAttackedThisTurn)
      const p1NextOperational = advanceToNextPhase(state);
      assert.strictEqual(p1NextOperational.success, true);
      assert.strictEqual(state.activePlayerId, 'p1');
      assert.strictEqual(state.currentPhase, 'OPERATIONAL_ACTION');

      // 7. Confirms that when the same player's next shift begins, hasAttackedThisTurn === false
      assert.strictEqual(
        p1.battlefield[0].hasAttackedThisTurn,
        false,
        'hasAttackedThisTurn must reset to false upon beginning next shift'
      );

      // 8. Confirms the unit's attack readiness follows the existing turn rules
      assert.strictEqual(p1.battlefield[0].canAttack, true, 'Unit readied for new shift');
      const nextTargets = getLegalAttackTargets(state, workerInstance.instanceId);
      assert.ok(nextTargets, 'Unit ready to attack in the new shift');
      assert.strictEqual(nextTargets.canAttackMorale, true);
    });

    test('8.2 Trip Hazard blocks equipment awakening when High-Gain Shotgun Boom Rig is equipped', () => {
      const state = createReadyMatch();
      const p1 = state.players.p1;
      const p2 = state.players.p2;
      p1.currentShift = 10;

      // 1. Establishes the opposing Trip Hazard policy
      const tripPolicyDef: CardDefinition = {
        id: 'c_stand_forest',
        name: 'Trip Hazard Zone',
        cardType: 'POLICY',
        baseCost: 2,
        efficiency: 0,
        stamina: 0,
        abilities: [{
          abilityId: 'ABILITY_TRIP_HAZARD',
          name: 'Trip Hazard Zone',
          trigger: 'ON_PLAY',
          targetFilter: 'SELF',
          effectType: 'BUFF_STAT',
          primaryValue: 0,
          customDescription: 'Trip Hazard Zone'
        }]
      };
      p2.activePolicy = instantiateCard(tripPolicyDef, 'p2', 'HAND');
      p2.activePolicy.activeKeywords = ['Obstruction'];

      // 2. Deploys a friendly Work Study during the current turn
      const hostDef = bridge.convertBuiltInToEngineCardDefinition(
        CARD_LIBRARY.find(c => c.templateId === 'marcus_audio')!
      );
      const hostInstance = instantiateCard(hostDef, 'p1', 'HAND');
      p1.hand = [hostInstance];

      const deployRes = executeAction(state, {
        type: 'PLAY_CARD',
        playerId: 'p1',
        cardInstanceId: hostInstance.instanceId,
        targetSlotIndex: 0
      });
      assert.strictEqual(deployRes.success, true);
      assert.strictEqual(p1.battlefield[0].canAttack, false, 'Summoning sick');
      assert.strictEqual(p1.battlefield[0].enteredTurn, state.currentTurn);

      // 3. Attaches High-Gain Shotgun Boom Rig
      const boomDef = bridge.convertBuiltInToEngineCardDefinition(
        CARD_LIBRARY.find(c => c.templateId === 'shotgun_boom_rig')!
      );
      const boomInstance = instantiateCard(boomDef, 'p1', 'HAND');
      p1.hand = [boomInstance];

      const equipRes = executeAction(state, {
        type: 'PLAY_CARD',
        playerId: 'p1',
        cardInstanceId: boomInstance.instanceId,
        targetSlotIndex: 0,
        targetHostInstanceId: hostInstance.instanceId
      });
      assert.strictEqual(equipRes.success, true);

      // 4. Confirms that First Responder is granted
      assert.strictEqual(hostInstance.isFirstResponder, true, 'First Responder keyword granted');

      // 5. Confirms Work Study does NOT become attack-ready while Trip Hazard applies
      assert.strictEqual(p1.battlefield[0].canAttack, false, 'Trip Hazard prevents immediate attack awakening');
      const targets = getLegalAttackTargets(state, hostInstance.instanceId);
      assert.strictEqual(targets, null, 'No legal attack targets while Trip Hazard suppresses awakening');

      // 6. Confirms no unrelated attack permissions or keywords are changed
      assert.strictEqual(p1.battlefield[0].hasAttackedThisTurn, false, 'hasAttackedThisTurn remains false');
      assert.strictEqual(hostInstance.isInfiltration, false, 'Infiltration unaffected');
      assert.strictEqual(hostInstance.isFrontDeskGuard, false, 'Guard unaffected');
    });

    test('8.3 Equipment keyword lifecycle across attachment, detachment, and multi-equipment stacking', () => {
      const state = createReadyMatch();
      const p1 = state.players.p1;
      p1.currentShift = 10;

      // 1. Host has intrinsic Front Desk Guard (Assistant Booking Coordinator)
      const hostDef = bridge.convertBuiltInToEngineCardDefinition(
        CARD_LIBRARY.find(c => c.templateId === 'assistant_booking_coord')!
      );
      const hostInstance = instantiateCard(hostDef, 'p1', 'HAND');
      p1.hand = [hostInstance];

      const deployRes = executeAction(state, {
        type: 'PLAY_CARD',
        playerId: 'p1',
        cardInstanceId: hostInstance.instanceId,
        targetSlotIndex: 0
      });
      assert.strictEqual(deployRes.success, true);
      assert.strictEqual(hostInstance.isFrontDeskGuard, true, 'Intrinsic Front Desk Guard active');
      assert.strictEqual(hostInstance.isFirstResponder, false, 'No First Responder initially');
      assert.strictEqual(hostInstance.isInfiltration, false, 'No Infiltration initially');

      // 2. Attach High-Gain Shotgun Boom Rig (grants First Responder)
      const boomDef = bridge.convertBuiltInToEngineCardDefinition(
        CARD_LIBRARY.find(c => c.templateId === 'shotgun_boom_rig')!
      );
      const boomInstance = instantiateCard(boomDef, 'p1', 'HAND');
      p1.hand = [boomInstance];

      const equipBoomRes = executeAction(state, {
        type: 'PLAY_CARD',
        playerId: 'p1',
        cardInstanceId: boomInstance.instanceId,
        targetSlotIndex: 0,
        targetHostInstanceId: hostInstance.instanceId
      });
      assert.strictEqual(equipBoomRes.success, true);
      assert.strictEqual(hostInstance.isFirstResponder, true, 'Boom Rig grants First Responder');
      assert.strictEqual(hostInstance.isFrontDeskGuard, true, 'Intrinsic Front Desk Guard preserved');

      // 3. Attach Lost Master Key Fob (grants Infiltration)
      const fobDef = bridge.convertBuiltInToEngineCardDefinition(
        CARD_LIBRARY.find(c => c.templateId === 'lost_key_fob')!
      );
      const fobInstance = instantiateCard(fobDef, 'p1', 'HAND');
      p1.hand = [fobInstance];

      const equipFobRes = executeAction(state, {
        type: 'PLAY_CARD',
        playerId: 'p1',
        cardInstanceId: fobInstance.instanceId,
        targetSlotIndex: 0,
        targetHostInstanceId: hostInstance.instanceId
      });
      assert.strictEqual(equipFobRes.success, true);
      assert.strictEqual(hostInstance.attachments?.length, 2, 'Two equipment items attached');
      assert.strictEqual(hostInstance.isFirstResponder, true, 'First Responder active');
      assert.strictEqual(hostInstance.isInfiltration, true, 'Infiltration active');
      assert.strictEqual(hostInstance.isFrontDeskGuard, true, 'Intrinsic Front Desk Guard active');

      // 4. Detach High-Gain Shotgun Boom Rig via canonical DESTROY_EQUIPMENT ability (Gear Return)
      const dummyP2Card = instantiateCard(hostDef, 'p2', 'HAND');
      const destroyBoomRes = resolveAbilityEffect(
        state,
        'p2',
        dummyP2Card.instanceId,
        CANONICAL_ABILITY_CATALOG['ABILITY_WORKAROUND'],
        {
          type: 'EQUIPMENT',
          hostInstanceId: hostInstance.instanceId,
          equipmentInstanceId: boomInstance.instanceId
        }
      );
      assert.strictEqual(destroyBoomRes.success, true);
      assert.strictEqual(hostInstance.attachments?.length, 1, 'Only Key Fob remains attached');
      assert.strictEqual(boomInstance.currentZone, 'BREAKROOM', 'Boom Rig sent to Breakroom');

      // Boom Rig keyword removed, Key Fob keyword retained, intrinsic keyword intact
      assert.strictEqual(hostInstance.isFirstResponder, false, 'First Responder removed upon Boom Rig detachment');
      assert.strictEqual(hostInstance.isInfiltration, true, 'Lost Master Key Fob retains Infiltration');
      assert.strictEqual(hostInstance.isFrontDeskGuard, true, 'Intrinsic Front Desk Guard remains intact');

      // 5. Detach Lost Master Key Fob via canonical DESTROY_EQUIPMENT ability (Gear Return)
      const destroyFobRes = resolveAbilityEffect(
        state,
        'p2',
        dummyP2Card.instanceId,
        CANONICAL_ABILITY_CATALOG['ABILITY_WORKAROUND'],
        {
          type: 'EQUIPMENT',
          hostInstanceId: hostInstance.instanceId,
          equipmentInstanceId: fobInstance.instanceId
        }
      );
      assert.strictEqual(destroyFobRes.success, true);
      assert.strictEqual(hostInstance.attachments?.length, 0, 'No equipment remains attached');
      assert.strictEqual(fobInstance.currentZone, 'BREAKROOM', 'Key Fob sent to Breakroom');

      // Key Fob keyword removed, intrinsic keyword intact
      assert.strictEqual(hostInstance.isInfiltration, false, 'Infiltration removed upon Key Fob detachment');
      assert.strictEqual(hostInstance.isFirstResponder, false, 'First Responder remains removed');
      assert.strictEqual(hostInstance.isFrontDeskGuard, true, 'Intrinsic Front Desk Guard remains intact');

      // 6. Recalculation idempotence and no duplicate keywords
      recalculateKeywords(hostInstance);
      recalculateCharacterStats(hostInstance);
      assert.strictEqual(
        (hostInstance.activeKeywords || []).filter(k => k === 'Front Desk Guard').length,
        1,
        'No duplicate keyword entries in activeKeywords'
      );
    });
  });
});
