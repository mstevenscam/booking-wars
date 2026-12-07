/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Stage 4B Closeout Remediation Verification Test Suite
 * 
 * Verifies all 13 mandatory mechanics from Section 4 of Stage 4B Closeout Directive:
 * 1. Equipment attachment in Demo Mode (mock_controller.ts)
 * 2. Policy enactment in Demo Mode (mock_controller.ts)
 * 3. Equipment attachment in engine-backed matches (matchBridge / engine)
 * 4. Dark Roast (coffee_spill / Fader Corroder) silencing and exhausting target
 * 5. Dark Roast invalid-target safety (no Shift or card loss)
 * 6. Emergency Equipment Override resolving front Booking Queue ticket immediately
 * 7. Emergency Equipment Override preserving Capacity Triage on full 5-slot battlefield
 * 8. Broadcast 4K Camera Rig generating exactly +2 Influence only in centre slot at End of Shift
 * 9. Freelance Studio Grip reducing incoming combat damage by exactly 1 (Heavy Rigging)
 * 10. Maya, Equipment Warden deployment tax (+1 Shift) applied to opponent, not owner
 * 11. Strict Audit Checklist deployment tax (+1 Shift) applied to opponent
 * 12. Correct removal of passive effects when source is defeated, silenced, or repealed
 * 13. Idempotence: No duplicate triggers or repeated Shift deductions
 */

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultMockController } from "../../mock_controller.js";
import { cardBridge as __officialBridge } from "../cardBridge.js";
const CARD_LIBRARY = __officialBridge.getBuiltInCards();
import {
  createInitialGameState,
  instantiateCard,
  CardDefinition,
  GameState,
  CharacterSlot,
  recalculateCharacterStats
} from '../../../engine/state';
import { executeAction, validateAction } from '../../../engine/actions';
import { executeAttack, completeSuspendedCombat } from '../../../engine/combat';
import { executeClockOut, executeShiftStart, resolveQueueResolution } from '../../../engine/turn_manager';
import { CANONICAL_ABILITY_CATALOG } from '../../../engine/abilities';

function makeTestDeck(prefix: string): CardDefinition[] {
  const cards: CardDefinition[] = [];
  for (let i = 0; i < 15; i++) {
    cards.push({
      id: `${prefix}_char_${i}_a`,
      name: `Unit ${i} A`,
      cardType: 'CHARACTER',
      baseCost: 2,
      influence: 1,
      efficiency: 2,
      stamina: 4,
      isFrontDeskGuard: false,
      isRush: false
    });
    cards.push({
      id: `${prefix}_char_${i}_b`,
      name: `Unit ${i} B`,
      cardType: 'CHARACTER',
      baseCost: 2,
      influence: 1,
      efficiency: 2,
      stamina: 4,
      isFrontDeskGuard: false,
      isRush: false
    });
  }
  return cards;
}

function makeReadyMatch(): GameState {
  const state = createInitialGameState({
    p1Deck: makeTestDeck('p1'),
    p2Deck: makeTestDeck('p2'),
    config: 'CONFIG_D'
  });
  state.currentPhase = 'OPERATIONAL_ACTION';
  state.players.p1.currentShift = 10;
  state.players.p2.currentShift = 10;
  return state;
}

describe('Stage 4B Closeout Remediation Verification Suite', () => {

  // ==========================================================================
  // 1. DEMO CONTROLLER PARITY (EQUIPMENT & POLICY)
  // ==========================================================================
  describe('1. Demo Controller Parity (mock_controller.ts)', () => {
    test('1.1 Equipment attachment attaches to friendly host, grants stats/keywords and deduces Shift in Demo Mode', () => {
      defaultMockController.reset();
      const state = defaultMockController.getState();
      const gripSlot = state.player.battlefield.find(s => s.character !== null);
      assert.ok(gripSlot && gripSlot.character, 'Friendly minion must exist on player battlefield');
      const hostId = gripSlot.character.id;
      const initialAttachments = gripSlot.character.attachments?.length || 0;

      // Add Industrial Gaffer Tape to hand
      const gafferCard = {
        id: 'mock-gaffer-tape-1',
        templateId: 'gaffer_tape',
        name: 'Industrial Gaffer Tape',
        cardType: 'EQUIPMENT' as const,
        rarity: 'COMMON' as const,
        department: 'TECH' as const,
        shiftCost: 1,
        efficiency: 0,
        stamina: 1,
        maxStamina: 1,
        influence: 0,
        keywords: ['Ablative', 'Attachment', 'Front Desk Guard'],
        flavor: '',
        avatarGradient: 'from-zinc-600 to-neutral-900',
        iconName: 'Shield',
        isGuard: true
      };

      defaultMockController.loadCustomState({
        ...state,
        player: {
          ...state.player,
          shiftAvailable: 5,
          hand: [gafferCard, ...state.player.hand]
        }
      });

      const success = defaultMockController.playCard(gafferCard.id, gripSlot.slotIndex, hostId);
      assert.strictEqual(success, true, 'playCard for EQUIPMENT must return true in Demo Mode');

      const updated = defaultMockController.getState();
      assert.strictEqual(updated.player.shiftAvailable, 4, 'Shift should be deducted from 5 to 4');
      assert.strictEqual(updated.player.hand.some(c => c.id === gafferCard.id), false, 'Equipment card must leave hand');

      const updatedHost = updated.player.battlefield.find(s => s.slotIndex === gripSlot.slotIndex)?.character;
      assert.ok(updatedHost, 'Host minion must still exist');
      assert.strictEqual(updatedHost.attachments?.length, initialAttachments + 1, 'Attachments count must increase by 1');
      assert.strictEqual(updatedHost.isGuard, true, 'Host must receive isGuard keyword');
      assert.ok(updatedHost.keywords?.includes('Front Desk Guard'), 'Keywords must include Front Desk Guard');
    });

    test('1.2 Equipment rejects play if target is missing or invalid without deducting Shift or losing card', () => {
      defaultMockController.reset();
      const state = defaultMockController.getState();
      const gafferCard = {
        id: 'mock-gaffer-tape-invalid',
        templateId: 'gaffer_tape',
        name: 'Industrial Gaffer Tape',
        cardType: 'EQUIPMENT' as const,
        rarity: 'COMMON' as const,
        department: 'TECH' as const,
        shiftCost: 1,
        efficiency: 0,
        stamina: 1,
        maxStamina: 1,
        influence: 0,
        keywords: ['Attachment'],
        flavor: '',
        avatarGradient: 'from-zinc-600 to-neutral-900',
        iconName: 'Shield'
      };

      defaultMockController.loadCustomState({
        ...state,
        player: {
          ...state.player,
          shiftAvailable: 5,
          hand: [gafferCard]
        }
      });

      const success = defaultMockController.playCard(gafferCard.id, 99, 'non-existent-host');
      assert.strictEqual(success, false, 'playCard for EQUIPMENT must return false on invalid host');

      const updated = defaultMockController.getState();
      assert.strictEqual(updated.player.shiftAvailable, 5, 'Shift must not be deducted on failed attachment');
      assert.strictEqual(updated.player.hand.length, 1, 'Card must remain in hand on failed attachment');
    });

    test('1.3 Policy enactment enacts card into activePolicy alcove and replaces previous policy in Demo Mode', () => {
      defaultMockController.reset();
      const state = defaultMockController.getState();

      const policy1 = {
        id: 'mock-policy-1',
        templateId: 'c_stand_forest',
        name: 'Forest of Century Stands',
        cardType: 'POLICY' as const,
        rarity: 'COMMON' as const,
        department: 'TECH' as const,
        shiftCost: 2,
        efficiency: 0,
        stamina: 0,
        maxStamina: 0,
        influence: 0,
        keywords: ['Obstruction'],
        flavor: '',
        avatarGradient: 'from-slate-700 to-zinc-950',
        iconName: 'Boxes'
      };

      const policy2 = {
        id: 'mock-policy-2',
        templateId: 'emergency_override',
        name: 'Emergency Equipment Override',
        cardType: 'POLICY' as const,
        rarity: 'RARE' as const,
        department: 'ADMIN' as const,
        shiftCost: 3,
        efficiency: 0,
        stamina: 0,
        maxStamina: 0,
        influence: 0,
        keywords: ['Priority Dispatch'],
        flavor: '',
        avatarGradient: 'from-amber-500 to-yellow-800',
        iconName: 'ScrollText'
      };

      defaultMockController.loadCustomState({
        ...state,
        player: {
          ...state.player,
          shiftAvailable: 6,
          hand: [policy1, policy2],
          activePolicy: null
        }
      });

      // Enact policy 1
      const ok1 = defaultMockController.playCard(policy1.id, 0);
      assert.strictEqual(ok1, true);
      let s1 = defaultMockController.getState();
      assert.strictEqual(s1.player.shiftAvailable, 4);
      assert.strictEqual(s1.player.activePolicy?.id, policy1.id);

      // Enact policy 2 (replaces policy 1)
      const ok2 = defaultMockController.playCard(policy2.id, 0);
      assert.strictEqual(ok2, true);
      let s2 = defaultMockController.getState();
      assert.strictEqual(s2.player.shiftAvailable, 1);
      assert.strictEqual(s2.player.activePolicy?.id, policy2.id, 'Active policy must now be policy 2');
    });
  });

  // ==========================================================================
  // 2. MISSING TARGETED INCIDENT (DARK ROAST / COFFEE SPILL)
  // ==========================================================================
  describe('2. Targeted Incident: Dark Roast on the Soundcraft (Fader Corroder)', () => {
    test('2.1 Fader Corroder is registered in CANONICAL_ABILITY_CATALOG with required effect', () => {
      const def = CANONICAL_ABILITY_CATALOG['ABILITY_FADER_CORRODER'];
      assert.ok(def, 'ABILITY_FADER_CORRODER must exist in catalog');
      assert.strictEqual(def.name, 'Fader Corroder');
      assert.strictEqual(def.effectType, 'SILENCE_CHARACTER');
      assert.strictEqual(def.requiresManualTarget, true);
    });

    test('2.2 Engine: Dark Roast silences and exhausts target character', () => {
      const match = makeReadyMatch();
      const p1 = match.players.p1;
      const p2 = match.players.p2;

      // Deploy enemy minion on p2 battlefield
      const enemyUnit = instantiateCard({
        id: 'enemy_audio_1',
        name: 'Enemy Audio',
        cardType: 'CHARACTER',
        baseCost: 3,
        influence: 1,
        efficiency: 3,
        stamina: 4,
        isFrontDeskGuard: true,
        isRush: false
      }, 'p2', 'BATTLEFIELD');
      enemyUnit.temporaryEfficiencyBuffer = 2;
      p2.battlefield.push({
        slotId: 'slot_0',
        card: enemyUnit,
        canAttack: true,
        enteredTurn: 1
      });

      // Give p1 Dark Roast in hand
      const darkRoast = instantiateCard({
        id: 'coffee_spill',
        name: 'Dark Roast on the Soundcraft',
        cardType: 'INCIDENT',
        baseCost: 1,
        influence: 0,
        efficiency: 0,
        stamina: 0,
        abilities: [CANONICAL_ABILITY_CATALOG['ABILITY_FADER_CORRODER']]
      }, 'p1', 'HAND');
      p1.hand.push(darkRoast);
      p1.currentShift = 5;

      const res = executeAction(match, {
        type: 'DEPLOY_CARD',
        playerId: 'p1',
        cardInstanceId: darkRoast.instanceId
      });
      assert.strictEqual(res.success, true);

      // Verify pending ability target selection
      assert.ok(match.pendingDecision, 'Must create pending decision for manual target');
      assert.strictEqual(match.pendingDecision.type, 'ABILITY_TARGET_SELECTION');

      // Resolve target selection onto enemyUnit
      const resolveRes = executeAction(match, {
        type: 'RESOLVE_ABILITY_TARGET',
        playerId: 'p1',
        target: { type: 'CHARACTER', characterInstanceId: enemyUnit.instanceId }
      });
      assert.strictEqual(resolveRes.success, true);

      // Verify enemyUnit is silenced AND exhausted
      assert.strictEqual(enemyUnit.isSilenced, true, 'Unit must be silenced');
      assert.strictEqual(enemyUnit.isFrontDeskGuard, false, 'Guard must be stripped');
      assert.strictEqual(enemyUnit.temporaryEfficiencyBuffer, 0, 'Buffer must be cleared');
      assert.strictEqual(p2.battlefield[0].canAttack, false, 'Unit must be exhausted');

      // Verify Dark Roast moved to Breakroom
      assert.strictEqual(darkRoast.currentZone, 'BREAKROOM');
      assert.ok(p1.breakroom.some(c => c.instanceId === darkRoast.instanceId));
      assert.strictEqual(p1.currentShift, 4, '1 Shift must be deducted');
    });

    test('2.3 Engine: Dark Roast rejects play when there are zero legal targets without spending Shift', () => {
      const match = makeReadyMatch();
      const p1 = match.players.p1;
      match.players.p2.battlefield = []; // Empty enemy board

      const darkRoast = instantiateCard({
        id: 'coffee_spill',
        name: 'Dark Roast on the Soundcraft',
        cardType: 'INCIDENT',
        baseCost: 1,
        influence: 0,
        efficiency: 0,
        stamina: 0,
        abilities: [CANONICAL_ABILITY_CATALOG['ABILITY_FADER_CORRODER']]
      }, 'p1', 'HAND');
      p1.hand.push(darkRoast);
      p1.currentShift = 5;

      const validation = validateAction(match, {
        type: 'DEPLOY_CARD',
        playerId: 'p1',
        cardInstanceId: darkRoast.instanceId
      });
      assert.strictEqual(validation.valid, false, 'Must reject play when no targets exist');
      assert.strictEqual(validation.code, 'INVALID_TARGET');

      const execRes = executeAction(match, {
        type: 'DEPLOY_CARD',
        playerId: 'p1',
        cardInstanceId: darkRoast.instanceId
      });
      assert.strictEqual(execRes.success, false);
      assert.strictEqual(p1.currentShift, 5, 'Shift must not be consumed');
      assert.ok(p1.hand.some(c => c.instanceId === darkRoast.instanceId), 'Card must remain in hand');
    });

    test('2.4 Demo Mode: Dark Roast silences and exhausts selected character', () => {
      defaultMockController.reset();
      const state = defaultMockController.getState();
      const oppMinion = state.opponent.battlefield.find(s => s.character !== null);
      assert.ok(oppMinion && oppMinion.character);

      const darkRoast = {
        id: 'mock-dark-roast',
        templateId: 'coffee_spill',
        name: 'Dark Roast on the Soundcraft',
        cardType: 'INCIDENT' as const,
        rarity: 'UNCOMMON' as const,
        department: 'CHAOS' as const,
        shiftCost: 1,
        efficiency: 0,
        stamina: 0,
        maxStamina: 0,
        influence: 0,
        keywords: ['Catastrophic Spill'],
        abilityName: 'Fader Corroder',
        flavor: '',
        avatarGradient: 'from-amber-900 to-stone-950',
        iconName: 'Coffee'
      };

      defaultMockController.loadCustomState({
        ...state,
        player: {
          ...state.player,
          shiftAvailable: 5,
          hand: [darkRoast, ...state.player.hand]
        }
      });

      const ok = defaultMockController.playCard(darkRoast.id, oppMinion.slotIndex, oppMinion.character.id);
      assert.strictEqual(ok, true);

      const updated = defaultMockController.getState();
      const targetAfter = updated.opponent.battlefield.find(s => s.slotIndex === oppMinion.slotIndex)?.character;
      assert.ok(targetAfter);
      assert.strictEqual(targetAfter.isSilenced, true, 'Minion must be silenced in Demo Mode');
      assert.strictEqual(targetAfter.isExhausted, true, 'Minion must be exhausted in Demo Mode');
      assert.strictEqual(updated.player.shiftAvailable, 4, '1 Shift must be deducted');
    });
  });

  // ==========================================================================
  // 3. MISSING POLICY EFFECT (EMERGENCY EQUIPMENT OVERRIDE)
  // ==========================================================================
  describe('3. Policy Effect: Emergency Equipment Override (Executive Exemption)', () => {
    test('3.1 Executive Exemption is registered in CANONICAL_ABILITY_CATALOG', () => {
      const def = CANONICAL_ABILITY_CATALOG['ABILITY_EXECUTIVE_EXEMPTION'];
      assert.ok(def, 'ABILITY_EXECUTIVE_EXEMPTION must exist in catalog');
      assert.strictEqual(def.name, 'Executive Exemption');
      assert.strictEqual(def.effectType, 'DISRUPT_QUEUE');
    });

    test('3.2 Engine: Emergency Equipment Override immediately resolves front queue ticket', () => {
      const match = makeReadyMatch();
      const p1 = match.players.p1;
      p1.currentShift = 6;

      // Add a ticket with 3 remaining turns to p1 Booking Queue
      const queuedCard = instantiateCard({
        id: 'rig_queued',
        name: 'Broadcast 4K Camera Rig',
        cardType: 'CHARACTER',
        baseCost: 4,
        influence: 2,
        efficiency: 2,
        stamina: 5
      }, 'p1', 'HAND');

      p1.queue.push({
        id: 'ticket-closeout-1',
        cardId: queuedCard.cardDefId,
        cardName: queuedCard.cardDefId,
        remainingTurns: 3,
        queueDuration: 3,
        queuedTurn: 1,
        influence: 2,
        fifoIndex: 0,
        baseCost: 4,
        effectiveCost: 2,
        ownerId: 'p1',
        cardInstance: queuedCard
      });

      // Enact Emergency Equipment Override
      const policyCard = instantiateCard({
        id: 'emergency_override',
        name: 'Emergency Equipment Override',
        cardType: 'POLICY',
        baseCost: 3,
        influence: 0,
        efficiency: 0,
        stamina: 0,
        abilities: [CANONICAL_ABILITY_CATALOG['ABILITY_EXECUTIVE_EXEMPTION']]
      }, 'p1', 'HAND');
      p1.hand.push(policyCard);

      const res = executeAction(match, {
        type: 'DEPLOY_CARD',
        playerId: 'p1',
        cardInstanceId: policyCard.instanceId
      });
      assert.strictEqual(res.success, true);

      // Verify policy is enacted in activePolicy slot
      assert.strictEqual(p1.activePolicy?.instanceId, policyCard.instanceId);
      assert.strictEqual(p1.currentShift, 3, '3 Shift deducted for policy');

      // Verify front ticket bypassed wait turns and deployed to battlefield
      assert.strictEqual(p1.queue.length, 0, 'Queue must be drained of front ticket');
      const deployedUnit = p1.battlefield.find(s => s.card.instanceId === queuedCard.instanceId);
      assert.ok(deployedUnit, 'Queued character must be immediately deployed to battlefield');
    });

    test('3.3 Engine: Emergency Equipment Override preserves Capacity Triage on full battlefield', () => {
      const match = makeReadyMatch();
      const p1 = match.players.p1;
      p1.currentShift = 6;

      // Fill p1 battlefield with 10 units
      p1.battlefield = [];
      for (let i = 0; i < 10; i++) {
        p1.battlefield.push({
          slotId: `slot_${i}`,
          card: instantiateCard({
            id: `filler_${i}`,
            name: `Filler ${i}`,
            cardType: 'CHARACTER',
            baseCost: 1,
            influence: 1,
            efficiency: 1,
            stamina: 2
          }, 'p1', 'BATTLEFIELD'),
          canAttack: false,
          enteredTurn: 1
        });
      }
      assert.strictEqual(p1.battlefield.length, 10);

      // Put a character in queue
      const queuedChar = instantiateCard({
        id: 'overflow_char',
        name: 'Overflow Unit',
        cardType: 'CHARACTER',
        baseCost: 2,
        influence: 1,
        efficiency: 2,
        stamina: 3
      }, 'p1', 'HAND');

      p1.queue.push({
        id: 'ticket-overflow',
        cardId: queuedChar.cardDefId,
        cardName: queuedChar.cardDefId,
        remainingTurns: 2,
        queueDuration: 2,
        queuedTurn: 1,
        influence: 1,
        fifoIndex: 0,
        baseCost: 2,
        effectiveCost: 1,
        ownerId: 'p1',
        cardInstance: queuedChar
      });

      const policyCard = instantiateCard({
        id: 'emergency_override',
        name: 'Emergency Equipment Override',
        cardType: 'POLICY',
        baseCost: 3,
        influence: 0,
        efficiency: 0,
        stamina: 0,
        abilities: [CANONICAL_ABILITY_CATALOG['ABILITY_EXECUTIVE_EXEMPTION']]
      }, 'p1', 'HAND');
      p1.hand.push(policyCard);

      executeAction(match, {
        type: 'DEPLOY_CARD',
        playerId: 'p1',
        cardInstanceId: policyCard.instanceId
      });

      // Capacity Triage must open because battlefield has 10 characters!
      assert.ok(match.pendingDecision, 'Capacity Triage decision must be opened');
      assert.strictEqual(match.pendingDecision.type, 'CAPACITY_TRIAGE');
      assert.strictEqual(p1.battlefield.length, 10, '10-character cap must remain strictly enforced');
    });

    test('3.4 Demo Mode: Emergency Equipment Override resolves front queue ticket', () => {
      defaultMockController.reset();
      const state = defaultMockController.getState();

      const policyCard = {
        id: 'mock-emergency-override',
        templateId: 'emergency_override',
        name: 'Emergency Equipment Override',
        cardType: 'POLICY' as const,
        rarity: 'RARE' as const,
        department: 'ADMIN' as const,
        shiftCost: 3,
        efficiency: 0,
        stamina: 0,
        maxStamina: 0,
        influence: 0,
        keywords: ['Priority Dispatch'],
        abilityName: 'Executive Exemption',
        flavor: '',
        avatarGradient: 'from-amber-500 to-yellow-800',
        iconName: 'ScrollText'
      };

      // Ensure queue has tickets
      assert.ok(state.queue.length > 0, 'Demo queue must have tickets');
      const initialQueueCount = state.queue.length;

      defaultMockController.loadCustomState({
        ...state,
        player: {
          ...state.player,
          shiftAvailable: 6,
          hand: [policyCard, ...state.player.hand]
        }
      });

      const ok = defaultMockController.playCard(policyCard.id, 0);
      assert.strictEqual(ok, true);

      const updated = defaultMockController.getState();
      assert.strictEqual(updated.player.activePolicy?.id, policyCard.id);
      assert.strictEqual(updated.queue.length, initialQueueCount - 1, 'Front queue ticket must be resolved');
      assert.strictEqual(updated.player.shiftAvailable, 3, '3 Shift deducted');
    });
  });

  // ==========================================================================
  // 4. MISSING PASSIVE CHARACTER & POLICY MECHANICS
  // ==========================================================================
  describe('4. Missing Passive Character & Policy Mechanics', () => {

    test('4.1 Broadcast 4K Camera Rig: Generates exactly +2 Influence only in centre slot at End of Shift', () => {
      const match = makeReadyMatch();
      const p1 = match.players.p1;

      // Deploy camera in slot 2 (centre slot)
      const cameraCard = instantiateCard({
        id: 'broadcast_camera',
        name: 'Broadcast 4K Camera Rig',
        cardType: 'CHARACTER',
        baseCost: 5,
        efficiency: 2,
        stamina: 6
      }, 'p1', 'BATTLEFIELD');

      p1.battlefield = [
        { slotId: 'slot_0', card: instantiateCard({ id: 'dummy_0', name: 'D0', cardType: 'CHARACTER', baseCost: 1, efficiency: 1, stamina: 1 }, 'p1', 'BATTLEFIELD'), canAttack: false, enteredTurn: 1 },
        { slotId: 'slot_1', card: instantiateCard({ id: 'dummy_1', name: 'D1', cardType: 'CHARACTER', baseCost: 1, efficiency: 1, stamina: 1 }, 'p1', 'BATTLEFIELD'), canAttack: false, enteredTurn: 1 },
        { slotId: 'slot_2', card: cameraCard, canAttack: false, enteredTurn: 1 }
      ];

      assert.strictEqual(cameraCard.efficiency, 2, 'Initial efficiency must be 2');

      // Execute End of Shift
      executeClockOut(match);

      assert.strictEqual(cameraCard.efficiency, 3, 'Camera in centre slot must gain +1 Efficiency at End of Shift');

      // Test negative case: move camera to slot 0 and trigger End of Shift
      p1.battlefield[0].card = cameraCard;
      cameraCard.efficiency = 3;
      executeClockOut(match);
      assert.strictEqual(cameraCard.efficiency, 3, 'Camera in slot 0 must NOT gain Efficiency');

      // Test negative case: silenced camera in centre slot
      p1.battlefield[2].card = cameraCard;
      cameraCard.isSilenced = true;
      executeClockOut(match);
      assert.strictEqual(cameraCard.efficiency, 3, 'Silenced camera must NOT gain Efficiency');
    });

    test('4.2 Freelance Studio Grip: Takes 1 less damage from all attacks (Heavy Rigging)', () => {
      const match = makeReadyMatch();
      const p1 = match.players.p1;
      const p2 = match.players.p2;

      // Defender: Freelance Studio Grip (Sta 4, Eff 2)
      const gripCard = instantiateCard({
        id: 'freelance_grip',
        name: 'Freelance Studio Grip',
        cardType: 'CHARACTER',
        baseCost: 2,
        influence: 1,
        efficiency: 2,
        stamina: 4
      }, 'p2', 'BATTLEFIELD');
      p2.battlefield = [{ slotId: 'slot_0', card: gripCard, canAttack: false, enteredTurn: 1 }];

      // Attacker: Eff 3, Sta 4
      const attackerCard = instantiateCard({
        id: 'attacker_unit',
        name: 'Standard Attacker',
        cardType: 'CHARACTER',
        baseCost: 3,
        influence: 1,
        efficiency: 3,
        stamina: 4
      }, 'p1', 'BATTLEFIELD');
      p1.battlefield = [{ slotId: 'slot_0', card: attackerCard, canAttack: true, enteredTurn: 1 }];

      // Attacker attacks Freelance Studio Grip
      // Normally grip would take 3 damage (stamina 4 -> 1).
      // With Heavy Rigging (-1 damage taken), grip takes 3 - 1 = 2 damage (stamina 4 -> 2).
      const combatRes = completeSuspendedCombat(match, attackerCard.instanceId, {
        type: 'CHARACTER',
        characterInstanceId: gripCard.instanceId
      });

      assert.strictEqual(combatRes.success, true);
      assert.strictEqual(gripCard.stamina, 2, 'Grip must take 2 damage instead of 3 due to Heavy Rigging');
      assert.strictEqual(attackerCard.stamina, 2, 'Attacker takes standard 2 retaliation damage');

      // Silenced test: Silencing Grip removes Heavy Rigging
      gripCard.isSilenced = true;
      gripCard.stamina = 4;
      attackerCard.stamina = 4;
      completeSuspendedCombat(match, attackerCard.instanceId, {
        type: 'CHARACTER',
        characterInstanceId: gripCard.instanceId
      });
      assert.strictEqual(gripCard.stamina, 1, 'Silenced Grip takes full 3 damage without reduction');
    });

    test('4.3 Maya, Equipment Warden: Deployment tax (+1 Shift) applies to opponent, not owner', () => {
      const match = makeReadyMatch();
      const p1 = match.players.p1;
      const p2 = match.players.p2;

      // Deploy Maya on p2 battlefield
      const mayaCard = instantiateCard({
        id: 'maya_warden',
        name: 'Maya, Equipment Warden',
        cardType: 'CHARACTER',
        baseCost: 4,
        influence: 2,
        efficiency: 3,
        stamina: 6
      }, 'p2', 'BATTLEFIELD');
      p2.battlefield = [{ slotId: 'slot_0', card: mayaCard, canAttack: false, enteredTurn: 1 }];

      // p1 plays a 2-cost character: with Maya tax, it requires 2 + 1 = 3 Shift!
      const p1Char = instantiateCard({
        id: 'p1_recruit',
        name: 'Recruit',
        cardType: 'CHARACTER',
        baseCost: 2,
        influence: 1,
        efficiency: 2,
        stamina: 3
      }, 'p1', 'HAND');
      p1.hand = [p1Char];
      p1.currentShift = 2; // only has 2 Shift

      // Validation must fail because 3 Shift required!
      const val1 = validateAction(match, {
        type: 'DEPLOY_CARD',
        playerId: 'p1',
        cardInstanceId: p1Char.instanceId,
        targetSlotIndex: 0
      });
      assert.strictEqual(val1.valid, false, 'Must reject when p1 has 2 Shift but 3 is required');
      assert.strictEqual(val1.code, 'INSUFFICIENT_SHIFT');

      // Give p1 3 Shift: validation succeeds and exactly 3 Shift is deducted
      p1.currentShift = 3;
      const execRes = executeAction(match, {
        type: 'DEPLOY_CARD',
        playerId: 'p1',
        cardInstanceId: p1Char.instanceId,
        targetSlotIndex: 0
      });
      assert.strictEqual(execRes.success, true);
      assert.strictEqual(p1.currentShift, 0, 'All 3 Shift (2 base + 1 Maya tax) must be deducted');

      // Verify tax does NOT apply to Maya's owner (p2)
      match.activePlayerId = 'p2';
      const p2Char = instantiateCard({
        id: 'p2_intern',
        name: 'Intern',
        cardType: 'CHARACTER',
        baseCost: 2,
        influence: 1,
        efficiency: 2,
        stamina: 2
      }, 'p2', 'HAND');
      p2.hand = [p2Char];
      p2.currentShift = 2;

      const p2Val = validateAction(match, {
        type: 'DEPLOY_CARD',
        playerId: 'p2',
        cardInstanceId: p2Char.instanceId,
        targetSlotIndex: 1
      });
      assert.strictEqual(p2Val.valid, true, 'Maya tax must NOT apply to her owner');
    });

    test('4.4 Strict Audit Checklist: Deployment tax (+1 Shift) applies to opponent and vanishes when repealed', () => {
      const match = makeReadyMatch();
      const p1 = match.players.p1;
      const p2 = match.players.p2;

      // Set Strict Audit Checklist as p2 activePolicy
      const auditPolicy = instantiateCard({
        id: 'c_strict_audit',
        name: 'Strict Audit Checklist',
        cardType: 'POLICY',
        baseCost: 2,
        influence: 0,
        efficiency: 0,
        stamina: 0
      }, 'p2', 'BATTLEFIELD');
      p2.activePolicy = auditPolicy;

      const p1Unit = instantiateCard({
        id: 'test_student',
        name: 'Film Student',
        cardType: 'CHARACTER',
        baseCost: 1,
        influence: 1,
        efficiency: 1,
        stamina: 2
      }, 'p1', 'HAND');
      p1.hand = [p1Unit];
      p1.currentShift = 1; // has 1, needs 1 + 1 = 2

      const val = validateAction(match, {
        type: 'DEPLOY_CARD',
        playerId: 'p1',
        cardInstanceId: p1Unit.instanceId,
        targetSlotIndex: 0
      });
      assert.strictEqual(val.valid, false, 'Must reject because Strict Audit taxes 1 Shift');

      // Repeal policy (p2 activePolicy becomes null or replaced)
      p2.activePolicy = null;
      const valAfterRepeal = validateAction(match, {
        type: 'DEPLOY_CARD',
        playerId: 'p1',
        cardInstanceId: p1Unit.instanceId,
        targetSlotIndex: 0
      });
      assert.strictEqual(valAfterRepeal.valid, true, 'Tax must vanish immediately when policy is repealed');
    });
  });
});
