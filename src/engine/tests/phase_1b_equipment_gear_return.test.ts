/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Phase 1B: Equipment Subsystem & Gear Return Verification Test Suite
 *
 * Authoritative verification of approved Phase 1B specifications:
 * 1. Equipment stat buffs, capacity expansion, and recalculation idempotence (T01, T05)
 * 2. Model A Safe Ceiling Clamp upon equipment removal (T02, T03)
 * 3. Equipment host eligibility, automated attachment, player selection, fallback & refunds (T04-A, T04-B, T04-C)
 * 4. Ability-source suppression tri-state protocol (isSuppressedAtCreation) & legacy compatibility (T04-D)
 * 5. Silence mechanics, cleansing, and permanent promotion preservation (T06)
 * 6. Host departure cleanup (cleanupCharacterAttachments)
 * 7. Live attached equipment missing/silenced host suppression
 * 8. Gear Return (ABILITY_WORKAROUND) targeting & destroying enemy equipment
 * 9. Save/load serialization of pending decisions & continuations
 */

import { describe, test } from 'node:test';
import assert from 'node:assert';
import {
  createInitialGameState,
  instantiateCard,
  CardDefinition,
  CardInstance,
  GameState,
  recalculateCharacterStats,
  cleanupCharacterAttachments,
  evaluateAbilitySourceSuppression,
  serializeGameState,
  deserializeGameState,
  PendingEquipmentAttachmentDecision,
  PendingAbilityTargetDecision,
  QueuedTriggerState,
  silenceEquipment,
  cleanseSilence,
  moveCardZone,
  registerCardDefinition,
  unregisterCardDefinition
} from '../state.js';
import {
  advanceToNextPhase,
  resolveQueueResolution,
  executeClockOut,
  evaluateStateBasedActions
} from '../turn_manager.js';
import {
  executeAction,
  validateAction
} from '../actions.js';
import {
  CANONICAL_ABILITY_CATALOG,
  OFFICIAL_ABILITIES_CATALOG,
  resolveAbilityEffect,
  dispatchTriggers,
  isTargetLegal,
  getLegalAbilityTargets,
  AbilityDefinition
} from '../abilities.js';
import { validateImportedCard } from '../card_importer.js';

function createTestDeck(prefix: string): CardDefinition[] {
  const cards: CardDefinition[] = [];
  for (let i = 0; i < 15; i++) {
    cards.push({
      id: `${prefix}_card_${i}_a`,
      name: `Test Unit ${i}`,
      cardType: 'CHARACTER',
      baseCost: (i % 5) + 1,
      influence: 2,
      efficiency: 2 + (i % 3),
      stamina: 3 + (i % 4),
      isFrontDeskGuard: false,
      isRush: false
    });
    cards.push({
      id: `${prefix}_card_${i}_b`,
      name: `Test Unit ${i} B`,
      cardType: 'CHARACTER',
      baseCost: (i % 5) + 1,
      influence: 2,
      efficiency: 2 + (i % 3),
      stamina: 3 + (i % 4),
      isFrontDeskGuard: false,
      isRush: false
    });
  }
  return cards;
}

function createReadyMatch(): GameState {
  const p1Deck = createTestDeck('p1');
  const p2Deck = createTestDeck('p2');
  const state = createInitialGameState({ p1Deck, p2Deck, config: 'CONFIG_D' });
  advanceToNextPhase(state); // advance to OPERATIONAL_ACTION
  return state;
}

describe('Phase 1B: Equipment Subsystem & Gear Return Verification', () => {

  // ==========================================================================
  // SECTION 1: STAT BUFFS, SAFE CEILING CLAMP, AND RECALCULATION IDEMPOTENCE
  // ==========================================================================
  describe('1. Stat Buffs, Capacity Expansion & Safe Ceiling Clamp', () => {

    test('T01: 8/8 base character + 3 stamina equipment expands to 11/11', () => {
      const host = instantiateCard({
        id: 'host_01',
        name: 'Veteran Host',
        cardType: 'CHARACTER',
        baseCost: 4,
        influence: 2,
        efficiency: 4,
        stamina: 8
      }, 'p1', 'BATTLEFIELD');

      const equipment = instantiateCard({
        id: 'eq_stamina_3',
        name: 'Heavy Duty Vest',
        cardType: 'EQUIPMENT',
        baseCost: 2,
        influence: 0,
        efficiency: 0,
        stamina: 0,
        equipmentBonus: { stamina: 3 }
      }, 'p1', 'BATTLEFIELD');

      host.attachments = [equipment];
      recalculateCharacterStats(host);

      assert.strictEqual(host.maxStamina, 11, 'Max stamina expands from 8 to 11');
      assert.strictEqual(host.stamina, 11, 'Current stamina expands to 11 when attached at full health');
    });

    test('T02: Model A Safe Ceiling Clamp: 5/11 damaged character removes 3 eq -> clamps to 5/8', () => {
      const host = instantiateCard({
        id: 'host_02',
        name: 'Wounded Host',
        cardType: 'CHARACTER',
        baseCost: 4,
        influence: 2,
        efficiency: 4,
        stamina: 8
      }, 'p1', 'BATTLEFIELD');

      const equipment = instantiateCard({
        id: 'eq_stamina_3',
        name: 'Heavy Duty Vest',
        cardType: 'EQUIPMENT',
        baseCost: 2,
        influence: 0,
        efficiency: 0,
        stamina: 0,
        equipmentBonus: { stamina: 3 }
      }, 'p1', 'BATTLEFIELD');

      host.attachments = [equipment];
      recalculateCharacterStats(host);
      assert.strictEqual(host.stamina, 11);
      assert.strictEqual(host.maxStamina, 11);

      // Suffer 6 damage -> 5/11
      host.stamina = 5;

      // Remove equipment
      host.attachments = [];
      recalculateCharacterStats(host);

      assert.strictEqual(host.maxStamina, 8, 'Max stamina reverts to 8');
      assert.strictEqual(host.stamina, 5, 'Current stamina remains 5 (min(5, 8) = 5)');
    });

    test('T03: Model A Safe Ceiling Clamp: 11/11 undamaged character removes 3 eq -> clamps to 8/8', () => {
      const host = instantiateCard({
        id: 'host_03',
        name: 'Full Health Host',
        cardType: 'CHARACTER',
        baseCost: 4,
        influence: 2,
        efficiency: 4,
        stamina: 8
      }, 'p1', 'BATTLEFIELD');

      const equipment = instantiateCard({
        id: 'eq_stamina_3',
        name: 'Heavy Duty Vest',
        cardType: 'EQUIPMENT',
        baseCost: 2,
        influence: 0,
        efficiency: 0,
        stamina: 0,
        equipmentBonus: { stamina: 3 }
      }, 'p1', 'BATTLEFIELD');

      host.attachments = [equipment];
      recalculateCharacterStats(host);
      assert.strictEqual(host.stamina, 11);
      assert.strictEqual(host.maxStamina, 11);

      // Remove equipment while at 11 health
      host.attachments = [];
      recalculateCharacterStats(host);

      assert.strictEqual(host.maxStamina, 8, 'Max stamina reverts to 8');
      assert.strictEqual(host.stamina, 8, 'Current stamina safely clamped to max ceiling 8 (min(11, 8) = 8)');
    });

    test('T05: Recalculation Idempotence: 5 consecutive calls on 5/8 character produce 5/8 without drift', () => {
      const host = instantiateCard({
        id: 'host_05',
        name: 'Idempotent Host',
        cardType: 'CHARACTER',
        baseCost: 4,
        influence: 2,
        efficiency: 3,
        stamina: 8
      }, 'p1', 'BATTLEFIELD');

      host.stamina = 5;
      host.maxStamina = 8;

      for (let i = 0; i < 5; i++) {
        recalculateCharacterStats(host);
        assert.strictEqual(host.stamina, 5, `Call ${i + 1}: stamina remains 5`);
        assert.strictEqual(host.maxStamina, 8, `Call ${i + 1}: maxStamina remains 8`);
      }
    });

    test('T06: Base 8 + permanent promotion 2 stamina under Silence retains max 10', () => {
      const host = instantiateCard({
        id: 'host_06',
        name: 'Promoted Host',
        cardType: 'CHARACTER',
        baseCost: 4,
        influence: 2,
        efficiency: 4,
        stamina: 8
      }, 'p1', 'BATTLEFIELD');

      const eq = instantiateCard({
        id: 'eq_stamina_3',
        name: 'Heavy Duty Vest',
        cardType: 'EQUIPMENT',
        baseCost: 2,
        influence: 0,
        efficiency: 1,
        stamina: 0,
        equipmentBonus: { stamina: 3, efficiency: 1 }
      }, 'p1', 'BATTLEFIELD');

      host.permanentPromotionStamina = 2;
      host.temporaryStaminaBuffer = 2;
      host.temporaryEfficiencyBuffer = 1;
      host.attachments = [eq];

      // Before Silence: base 8 + promo 2 + eq 3 + temp 2 = 15
      recalculateCharacterStats(host);
      assert.strictEqual(host.maxStamina, 15);

      // Apply Silence: temporary buffers cleared, equipment bonus suppressed, permanent promotion retained
      host.isSilenced = true;
      host.temporaryStaminaBuffer = 0;
      host.temporaryEfficiencyBuffer = 0;
      recalculateCharacterStats(host);

      assert.strictEqual(host.maxStamina, 10, 'Silence suppresses equipment (+3) and temporary buffers, retaining base 8 + promotion 2 = 10');
      assert.strictEqual(host.efficiency, 4, 'Efficiency reverts to base template 4 without eq bonus');
    });
  });

  // ==========================================================================
  // SECTION 2: QUEUE RESOLUTION, HOST ELIGIBILITY, AUTOMATIC ATTACHMENT & FALLBACK
  // ==========================================================================
  describe('2. Queue Arrival, Attachment Decisions, Fallback & Escrow Refund', () => {

    test('T04-A: Character A (0 stamina) excluded; Character B (4 stamina) sole eligible host auto-attaches without prompt', () => {
      const state = createReadyMatch();
      const p1 = state.players.p1;
      p1.battlefield = [];

      const charA = instantiateCard({
        id: 'char_a_dead',
        name: 'Defeated Unit A',
        cardType: 'CHARACTER',
        baseCost: 2,
        influence: 1,
        efficiency: 2,
        stamina: 3
      }, 'p1', 'BATTLEFIELD');
      charA.stamina = 0; // 0 stamina, ineligible
      p1.battlefield.push({ slotId: 'slot_0', card: charA, canAttack: false, enteredTurn: 1 });

      const charB = instantiateCard({
        id: 'char_b_alive',
        name: 'Living Unit B',
        cardType: 'CHARACTER',
        baseCost: 3,
        influence: 2,
        efficiency: 3,
        stamina: 4
      }, 'p1', 'BATTLEFIELD');
      charB.stamina = 4;
      p1.battlefield.push({ slotId: 'slot_1', card: charB, canAttack: true, enteredTurn: 1 });

      const eqCard = instantiateCard({
        id: 'eq_reinforce',
        name: 'Reinforced Plating',
        cardType: 'EQUIPMENT',
        baseCost: 3,
        influence: 1,
        efficiency: 1,
        stamina: 2,
        equipmentBonus: { stamina: 2, efficiency: 1 }
      }, 'p1', 'BOOKING_QUEUE');

      p1.queue = [{
        id: 'ticket_eq_1',
        cardId: eqCard.cardDefId,
        cardName: eqCard.cardDefId,
        baseCost: 3,
        effectiveCost: 2,
        queuedTurn: 1,
        queueDuration: 1,
        remainingTurns: 0,
        influence: 1,
        ownerId: 'p1',
        fifoIndex: 1,
        cardType: 'EQUIPMENT',
        cardInstance: eqCard
      }];

      const events: string[] = [];
      resolveQueueResolution(state, events, false);

      // Verify no selection prompt was opened
      assert.strictEqual(state.pendingDecision, null, 'No selection prompt is opened when exactly one eligible host exists');
      // Verify Equipment automatically attached to Character B
      assert.strictEqual(charB.attachments?.length, 1, 'Equipment automatically attached to Character B');
      assert.strictEqual(charB.attachments[0].instanceId, eqCard.instanceId);
      assert.strictEqual(charB.maxStamina, 6, 'Character B maxStamina expanded to 6 (4 + 2)');
      assert.strictEqual(charB.stamina, 6, 'Character B current stamina expanded to 6');
      assert.strictEqual(charB.efficiency, 4, 'Character B efficiency increased to 4 (3 + 1)');

      // Verify Character A remains completely unchanged at 0 stamina
      assert.strictEqual(charA.stamina, 0, 'Character A remains unchanged at 0 stamina');
      assert.strictEqual(charA.attachments?.length, 0, 'Character A received no equipment');
    });

    test('T04-B: Defensive Invariant: Zero-stamina character is never resurrected or granted stamina', () => {
      const deadHost = instantiateCard({
        id: 'dead_host',
        name: 'Defeated Host',
        cardType: 'CHARACTER',
        baseCost: 3,
        influence: 1,
        efficiency: 2,
        stamina: 4
      }, 'p1', 'BATTLEFIELD');
      deadHost.stamina = 0;

      const eq = instantiateCard({
        id: 'eq_stamina_5',
        name: 'Mega Battery',
        cardType: 'EQUIPMENT',
        baseCost: 2,
        influence: 0,
        efficiency: 0,
        stamina: 0,
        equipmentBonus: { stamina: 5 }
      }, 'p1', 'BATTLEFIELD');

      deadHost.attachments = [eq];
      recalculateCharacterStats(deadHost);

      assert.strictEqual(deadHost.stamina, 0, 'Zero-stamina character current stamina remains strictly 0');
    });

    test('T04-C: Multi-host selection prompt rejects invalid hostInstanceId and preserves prompt and ticket', () => {
      const state = createReadyMatch();
      const p1 = state.players.p1;
      p1.battlefield = [];

      const host1 = instantiateCard({
        id: 'host_1',
        name: 'Host One',
        cardType: 'CHARACTER',
        baseCost: 3,
        influence: 1,
        efficiency: 3,
        stamina: 4
      }, 'p1', 'BATTLEFIELD');
      p1.battlefield.push({ slotId: 'slot_0', card: host1, canAttack: true, enteredTurn: 1 });

      const host2 = instantiateCard({
        id: 'host_2',
        name: 'Host Two',
        cardType: 'CHARACTER',
        baseCost: 3,
        influence: 1,
        efficiency: 3,
        stamina: 4
      }, 'p1', 'BATTLEFIELD');
      p1.battlefield.push({ slotId: 'slot_1', card: host2, canAttack: true, enteredTurn: 1 });

      const eqCard = instantiateCard({
        id: 'eq_tactical',
        name: 'Tactical Scope',
        cardType: 'EQUIPMENT',
        baseCost: 2,
        influence: 0,
        efficiency: 2,
        stamina: 0,
        equipmentBonus: { efficiency: 2 }
      }, 'p1', 'BOOKING_QUEUE');

      p1.queue = [{
        id: 'ticket_scope_1',
        cardId: eqCard.cardDefId,
        cardName: eqCard.cardDefId,
        baseCost: 2,
        effectiveCost: 1,
        queuedTurn: 1,
        queueDuration: 1,
        remainingTurns: 0,
        influence: 0,
        ownerId: 'p1',
        fifoIndex: 1,
        cardType: 'EQUIPMENT',
        cardInstance: eqCard
      }];

      const events: string[] = [];
      resolveQueueResolution(state, events, false);

      // Verify prompt is opened
      assert.notStrictEqual(state.pendingDecision, null);
      assert.strictEqual(state.pendingDecision?.type, 'EQUIPMENT_ATTACHMENT_SELECTION');
      const decision = state.pendingDecision as PendingEquipmentAttachmentDecision;
      assert.strictEqual(decision.eligibleHostInstanceIds.length, 2);

      // Submit an invalid hostInstanceId
      const invalidActionRes = executeAction(state, {
        type: 'SELECT_EQUIPMENT_HOST',
        playerId: 'p1',
        hostInstanceId: 'invalid_nonexistent_host_id'
      });

      assert.strictEqual(invalidActionRes.success, false, 'Invalid host choice must be rejected');
      assert.strictEqual(invalidActionRes.code, 'INVALID_EQUIPMENT_HOST');

      // Verify prompt remains open with the same eligible hosts
      assert.notStrictEqual(state.pendingDecision, null, 'Selection prompt remains open');
      assert.strictEqual(state.pendingDecision?.type, 'EQUIPMENT_ATTACHMENT_SELECTION');
      const decisionAfter = state.pendingDecision as PendingEquipmentAttachmentDecision;
      assert.deepStrictEqual(decisionAfter.eligibleHostInstanceIds, [host1.instanceId, host2.instanceId]);
      assert.strictEqual(decisionAfter.ticket.id, 'ticket_scope_1');

      // Now submit a valid choice
      const validActionRes = executeAction(state, {
        type: 'SELECT_EQUIPMENT_HOST',
        playerId: 'p1',
        hostInstanceId: host1.instanceId
      });

      assert.strictEqual(validActionRes.success, true);
      assert.strictEqual(state.pendingDecision, null, 'Pending decision cleared on valid selection');
      assert.strictEqual(host1.attachments?.length, 1);
      assert.strictEqual(host1.efficiency, 5, 'Host 1 efficiency increased from 3 to 5 (3 + 2)');
      assert.strictEqual(host2.attachments?.length, 0, 'Host 2 has no attachments');
    });

    test('Fallback: 0 eligible hosts reroutes equipment to Hand with escrow refund', () => {
      const state = createReadyMatch();
      const p1 = state.players.p1;
      p1.battlefield = []; // No living hosts
      p1.hand = [];

      const eqCard = instantiateCard({
        id: 'eq_fallback',
        name: 'Fallback Shield',
        cardType: 'EQUIPMENT',
        baseCost: 3,
        influence: 1,
        efficiency: 1,
        stamina: 2,
        equipmentBonus: { stamina: 2 }
      }, 'p1', 'BOOKING_QUEUE');

      p1.queue = [{
        id: 'ticket_fallback_1',
        cardId: eqCard.cardDefId,
        cardName: eqCard.cardDefId,
        baseCost: 3,
        effectiveCost: 2,
        queuedTurn: 1,
        queueDuration: 1,
        remainingTurns: 0,
        influence: 1,
        ownerId: 'p1',
        fifoIndex: 1,
        cardType: 'EQUIPMENT',
        cardInstance: eqCard
      }];

      const events: string[] = [];
      resolveQueueResolution(state, events, false);

      assert.strictEqual(state.pendingDecision, null);
      assert.strictEqual(p1.hand.length, 1, 'Equipment rerouted to hand');
      assert.strictEqual(p1.hand[0].instanceId, eqCard.instanceId);
      assert.strictEqual(p1.pendingEscrowRefund, 2, 'Escrow cost (2) refunded to pendingEscrowRefund');
    });
  });

  // ==========================================================================
  // SECTION 3: ABILITY SOURCE SUPPRESSION, TRI-STATE PROTOCOL & LEGACY COMPATIBILITY
  // ==========================================================================
  describe('3. Ability Source Suppression & Tri-State Protocol', () => {

    test('T04-D: Legacy non-departure queued trigger without departure snapshot resolves normally when unsilenced', () => {
      const state = createReadyMatch();
      const p1 = state.players.p1;

      // Deploy active character
      const unit = p1.hand[0];
      p1.battlefield.push({
        slotId: 'slot_0',
        card: unit,
        canAttack: true,
        enteredTurn: 1
      });

      // Legacy trigger state with no isSuppressedAtCreation and no departingCard
      const legacyTrigger: QueuedTriggerState = {
        sourceInstanceId: unit.instanceId,
        sourcePlayerId: 'p1',
        ability: CANONICAL_ABILITY_CATALOG['ABILITY_EXPRESS_CHECKOUT'], // DRAW_CARDS
        trigger: 'ON_DEPLOY',
        executionContext: { depth: 0, budgetCount: 0 }
      };

      const suppCheck = evaluateAbilitySourceSuppression(state, unit.instanceId, undefined, legacyTrigger);
      assert.strictEqual(suppCheck.isSuppressed, false, 'Legacy non-departure trigger from valid unsilenced source must not be suppressed');
    });

    test('Tri-State: isSuppressedAtCreation === true is immediately suppressed at execution time', () => {
      const state = createReadyMatch();
      const trigger: QueuedTriggerState = {
        sourceInstanceId: 'inst_test_src',
        sourcePlayerId: 'p1',
        ability: CANONICAL_ABILITY_CATALOG['ABILITY_EXPRESS_CHECKOUT'],
        trigger: 'ON_CLOCK_OUT',
        isSuppressedAtCreation: true,
        executionContext: { depth: 0, budgetCount: 0 }
      };

      const suppCheck = evaluateAbilitySourceSuppression(state, 'inst_test_src', undefined, trigger);
      assert.strictEqual(suppCheck.isSuppressed, true, 'isSuppressedAtCreation: true must be suppressed');
    });

    test('Tri-State: isSuppressedAtCreation === false executes normally without recalculating mutable properties', () => {
      const state = createReadyMatch();
      const snapshot = instantiateCard({
        id: 'c_snap',
        name: 'Snapshot Unit',
        cardType: 'CHARACTER',
        baseCost: 2,
        influence: 1,
        efficiency: 2,
        stamina: 3
      }, 'p1', 'BREAKROOM');

      const trigger: QueuedTriggerState = {
        sourceInstanceId: snapshot.instanceId,
        sourcePlayerId: 'p1',
        ability: CANONICAL_ABILITY_CATALOG['ABILITY_DIRECT_REPAIR'],
        trigger: 'ON_CLOCK_OUT',
        departingCard: snapshot,
        isSuppressedAtCreation: false,
        executionContext: { depth: 0, budgetCount: 0 }
      };

      const suppCheck = evaluateAbilitySourceSuppression(state, snapshot.instanceId, snapshot, trigger);
      assert.strictEqual(suppCheck.isSuppressed, false, 'isSuppressedAtCreation: false must execute normally');
    });

    test('Departing snapshot: Equipment host silenced at departure suppresses queued equipment trigger', () => {
      const state = createReadyMatch();
      const eqSnapshot = instantiateCard({
        id: 'eq_trigger',
        name: 'Emergency Beacon',
        cardType: 'EQUIPMENT',
        baseCost: 2,
        influence: 0,
        efficiency: 0,
        stamina: 0
      }, 'p1', 'BREAKROOM');

      // Equipment itself was not directly silenced, but host was silenced at departure
      eqSnapshot.departingHostWasSilenced = true;
      eqSnapshot.isSilenced = false;

      // When trigger is evaluated using legacy compatibility path (isSuppressedAtCreation === undefined)
      const legacyTrigger: QueuedTriggerState = {
        sourceInstanceId: eqSnapshot.instanceId,
        sourcePlayerId: 'p1',
        ability: CANONICAL_ABILITY_CATALOG['ABILITY_DIRECT_REPAIR'],
        trigger: 'ON_CLOCK_OUT',
        departingCard: eqSnapshot,
        executionContext: { depth: 0, budgetCount: 0 }
      };

      const suppCheck = evaluateAbilitySourceSuppression(state, eqSnapshot.instanceId, eqSnapshot, legacyTrigger);
      assert.strictEqual(suppCheck.isSuppressed, true, 'Equipment departure trigger suppressed because host was silenced at departure');
    });

    test('Live attached Equipment with unresolvable host is safely suppressed and logs warning', () => {
      const state = createReadyMatch();
      const host = instantiateCard({
        id: 'host_ghost',
        name: 'Ghost Host',
        cardType: 'CHARACTER',
        baseCost: 3,
        influence: 1,
        efficiency: 3,
        stamina: 4
      }, 'p1', 'BATTLEFIELD');

      const eq = instantiateCard({
        id: 'eq_floating',
        name: 'Floating Gear',
        cardType: 'EQUIPMENT',
        baseCost: 2,
        influence: 0,
        efficiency: 1,
        stamina: 0
      }, 'p1', 'BATTLEFIELD');

      host.attachments = [eq];
      // 1. Host is NOT on battlefield -> Equipment trigger with host metadata must be suppressed & logged
      const missingHostCheck = evaluateAbilitySourceSuppression(state, eq.instanceId, undefined, {
        trigger: 'START_OF_SHIFT',
        sourceCardType: 'EQUIPMENT',
        hostInstanceId: host.instanceId
      });
      assert.strictEqual(missingHostCheck.isSuppressed, true, 'Missing/off-board host suppresses Equipment trigger');
      assert.ok(state.historyLog.some(l => l.includes('WARNING:') && l.includes('missing or unresolvable')), 'Logs warning for missing Equipment host');

      // 2. Host resides in Breakroom with orphaned attachment -> must resolve as suppressed & log warning
      host.currentZone = 'BREAKROOM';
      state.players.p1.breakroom.push(host);
      const orphanBreakroomCheck = evaluateAbilitySourceSuppression(state, eq.instanceId);
      assert.strictEqual(orphanBreakroomCheck.isSuppressed, true, 'Orphaned attachment on Breakroom card is suppressed');

      // 3. Place living host on battlefield and eq in attachments -> active and unsuppressed
      state.players.p1.breakroom = [];
      host.currentZone = 'BATTLEFIELD';
      state.players.p1.battlefield.push({ slotId: 'slot_0', card: host, canAttack: true, enteredTurn: 1 });
      const attachedCheck = evaluateAbilitySourceSuppression(state, eq.instanceId);
      assert.strictEqual(attachedCheck.isSuppressed, false, 'Attached to unsilenced living host -> not suppressed');

      // 4. Silence the host -> attached Equipment trigger is suppressed
      host.isSilenced = true;
      const silencedHostCheck = evaluateAbilitySourceSuppression(state, eq.instanceId);
      assert.strictEqual(silencedHostCheck.isSuppressed, true, 'Attached to silenced host -> suppressed');
    });
  });

  // ==========================================================================
  // SECTION 4: HOST DEPARTURE & CLEANUP
  // ==========================================================================
  describe('4. Host Departure Cleanup', () => {

    test('cleanupCharacterAttachments moves all attached equipment to owner breakroom', () => {
      const state = createReadyMatch();
      const p1 = state.players.p1;
      p1.breakroom = [];

      const host = instantiateCard({
        id: 'host_departing',
        name: 'Departing Unit',
        cardType: 'CHARACTER',
        baseCost: 4,
        influence: 2,
        efficiency: 3,
        stamina: 6
      }, 'p1', 'BATTLEFIELD');

      const eq1 = instantiateCard({
        id: 'eq_1',
        name: 'Gear A',
        cardType: 'EQUIPMENT',
        baseCost: 2,
        influence: 0,
        efficiency: 1,
        stamina: 0
      }, 'p1', 'BATTLEFIELD');

      const eq2 = instantiateCard({
        id: 'eq_2',
        name: 'Gear B',
        cardType: 'EQUIPMENT',
        baseCost: 2,
        influence: 0,
        efficiency: 0,
        stamina: 2
      }, 'p1', 'BATTLEFIELD');

      host.attachments = [eq1, eq2];
      p1.battlefield.push({ slotId: 'slot_0', card: host, canAttack: false, enteredTurn: 1 });

      // Host leaves play
      cleanupCharacterAttachments(state, host);

      assert.strictEqual(host.attachments.length, 0, 'Host attachments array cleared');
      assert.strictEqual(p1.breakroom.length, 2, 'Both equipment cards moved to Breakroom');
      assert.strictEqual(p1.breakroom[0].currentZone, 'BREAKROOM');
      assert.strictEqual(p1.breakroom[1].currentZone, 'BREAKROOM');
    });
  });

  // ==========================================================================
  // SECTION 5: GEAR RETURN (ABILITY_WORKAROUND) DESTROYING OPPOSING EQUIPMENT
  // ==========================================================================
  describe('5. Gear Return (DESTROY_EQUIPMENT) Targeting & Destruction', () => {

    const gearReturnAbility: AbilityDefinition = {
      abilityId: 'ABILITY_WORKAROUND',
      name: 'Gear Return',
      trigger: 'ON_PLAY',
      requiresManualTarget: true,
      targetFilter: 'ENEMY_EQUIPMENT',
      effectType: 'DESTROY_EQUIPMENT',
      primaryValue: 0,
      customDescription: 'Destroy an opposing attached Equipment card and clamp host stamina safely.'
    };

    test('Gear Return targets and destroys opposing equipment, moving it to breakroom and clamping host stamina', () => {
      const state = createReadyMatch();
      const p1 = state.players.p1;
      const p2 = state.players.p2;
      p2.breakroom = [];

      const enemyHost = instantiateCard({
        id: 'enemy_host',
        name: 'Enemy Heavy Unit',
        cardType: 'CHARACTER',
        baseCost: 4,
        influence: 2,
        efficiency: 4,
        stamina: 6
      }, 'p2', 'BATTLEFIELD');

      const enemyVest = instantiateCard({
        id: 'enemy_vest',
        name: 'Blast Vest',
        cardType: 'EQUIPMENT',
        baseCost: 2,
        influence: 0,
        efficiency: 0,
        stamina: 0,
        equipmentBonus: { stamina: 3 }
      }, 'p2', 'BATTLEFIELD');

      enemyHost.attachments = [enemyVest];
      p2.battlefield.push({ slotId: 'slot_0', card: enemyHost, canAttack: false, enteredTurn: 1 });
      recalculateCharacterStats(enemyHost);

      assert.strictEqual(enemyHost.maxStamina, 9, 'Enemy host expanded to 9 max stamina');
      assert.strictEqual(enemyHost.stamina, 9, 'Enemy host at 9 current stamina');

      // Verify legal targets includes the enemy equipment
      const legalTargets = getLegalAbilityTargets(state, 'p1', 'test_p1_source', gearReturnAbility);
      assert.strictEqual(legalTargets.length, 1);
      assert.strictEqual(legalTargets[0].type, 'EQUIPMENT');
      if (legalTargets[0].type === 'EQUIPMENT') {
        assert.strictEqual(legalTargets[0].hostInstanceId, enemyHost.instanceId);
        assert.strictEqual(legalTargets[0].equipmentInstanceId, enemyVest.instanceId);
      }

      // Execute Gear Return
      const result = resolveAbilityEffect(state, 'p1', 'test_p1_source', gearReturnAbility, {
        type: 'EQUIPMENT',
        hostInstanceId: enemyHost.instanceId,
        equipmentInstanceId: enemyVest.instanceId
      });

      assert.strictEqual(result.success, true);
      assert.strictEqual(enemyHost.attachments?.length, 0, 'Equipment removed from enemy host');
      assert.strictEqual(enemyHost.maxStamina, 6, 'Host max stamina reverted to base 6');
      assert.strictEqual(enemyHost.stamina, 6, 'Host current stamina clamped to ceiling 6 (min(9, 6) = 6)');
      assert.strictEqual(p2.breakroom.length, 1, 'Destroyed equipment moved to opponent breakroom');
      assert.strictEqual(p2.breakroom[0].instanceId, enemyVest.instanceId);
      assert.strictEqual(p2.breakroom[0].currentZone, 'BREAKROOM');
    });

    test('Gear Return fizzles safely if target equipment is no longer attached', () => {
      const state = createReadyMatch();
      const p2 = state.players.p2;

      const enemyHost = instantiateCard({
        id: 'enemy_host_empty',
        name: 'Host Without Gear',
        cardType: 'CHARACTER',
        baseCost: 3,
        influence: 1,
        efficiency: 3,
        stamina: 5
      }, 'p2', 'BATTLEFIELD');
      enemyHost.attachments = [];
      p2.battlefield.push({ slotId: 'slot_0', card: enemyHost, canAttack: false, enteredTurn: 1 });

      const result = resolveAbilityEffect(state, 'p1', 'test_p1_source', gearReturnAbility, {
        type: 'EQUIPMENT',
        hostInstanceId: enemyHost.instanceId,
        equipmentInstanceId: 'non_existent_eq_id'
      });

      assert.strictEqual(result.success, true);
      assert.strictEqual(result.fizzled, true);
    });
  });

  // ==========================================================================
  // SECTION 6: SERIALIZATION ROUND TRIP
  // ==========================================================================
  describe('6. Deterministic State Serialization & Pending Decisions', () => {

    test('Preserves PendingEquipmentAttachmentDecision and continuation across serialization', () => {
      const state = createReadyMatch();
      const p1 = state.players.p1;
      p1.battlefield = [];

      const host1 = instantiateCard({
        id: 'host_serial_1',
        name: 'Unit 1',
        cardType: 'CHARACTER',
        baseCost: 3,
        influence: 1,
        efficiency: 2,
        stamina: 4
      }, 'p1', 'BATTLEFIELD');
      const host2 = instantiateCard({
        id: 'host_serial_2',
        name: 'Unit 2',
        cardType: 'CHARACTER',
        baseCost: 3,
        influence: 1,
        efficiency: 2,
        stamina: 4
      }, 'p1', 'BATTLEFIELD');
      p1.battlefield.push({ slotId: 'slot_0', card: host1, canAttack: true, enteredTurn: 1 });
      p1.battlefield.push({ slotId: 'slot_1', card: host2, canAttack: true, enteredTurn: 1 });

      const eqCard = instantiateCard({
        id: 'eq_serial',
        name: 'Serial Gear',
        cardType: 'EQUIPMENT',
        baseCost: 2,
        influence: 0,
        efficiency: 1,
        stamina: 1,
        equipmentBonus: { efficiency: 1, stamina: 1 }
      }, 'p1', 'BOOKING_QUEUE');

      p1.queue = [{
        id: 'ticket_serial_1',
        cardId: eqCard.cardDefId,
        cardName: eqCard.cardDefId,
        baseCost: 2,
        effectiveCost: 1,
        queuedTurn: 1,
        queueDuration: 1,
        remainingTurns: 0,
        influence: 0,
        ownerId: 'p1',
        fifoIndex: 1,
        cardType: 'EQUIPMENT',
        cardInstance: eqCard
      }];

      const events: string[] = [];
      resolveQueueResolution(state, events, false);

      assert.notStrictEqual(state.pendingDecision, null);
      assert.strictEqual(state.pendingDecision?.type, 'EQUIPMENT_ATTACHMENT_SELECTION');
      assert.strictEqual(state.pendingContinuation?.type, 'CONTINUE_QUEUE_RESOLUTION');

      const serialized = serializeGameState(state);
      const deserialized = deserializeGameState(serialized);

      assert.strictEqual(deserialized.pendingDecision?.type, 'EQUIPMENT_ATTACHMENT_SELECTION');
      assert.strictEqual(deserialized.pendingContinuation?.type, 'CONTINUE_QUEUE_RESOLUTION');
      assert.deepStrictEqual(deserialized, state, 'State preserves pending equipment decision and continuation across JSON serialization');
    });

    test('Full Save/Load/Resume integration with PendingEquipmentAttachmentDecision, QueuedTicket, CardInstance, CONTINUE_QUEUE_RESOLUTION, and non-empty pendingTriggerQueue', () => {
      const state = createReadyMatch();
      const p1 = state.players.p1;
      const p2 = state.players.p2;
      p1.battlefield = [];
      p2.battlefield = [];
      p1.hand = [];

      const host1 = instantiateCard({
        id: 'host_sl_1',
        name: 'SaveLoad Host 1',
        cardType: 'CHARACTER',
        baseCost: 3,
        influence: 1,
        efficiency: 2,
        stamina: 4
      }, 'p1', 'BATTLEFIELD');
      const host2 = instantiateCard({
        id: 'host_sl_2',
        name: 'SaveLoad Host 2',
        cardType: 'CHARACTER',
        baseCost: 3,
        influence: 1,
        efficiency: 2,
        stamina: 4
      }, 'p1', 'BATTLEFIELD');
      p1.battlefield.push({ slotId: 'slot_0', card: host1, canAttack: true, enteredTurn: 1 });
      p1.battlefield.push({ slotId: 'slot_1', card: host2, canAttack: true, enteredTurn: 1 });

      const eq1 = instantiateCard({
        id: 'eq_sl_1',
        name: 'Saved Rig',
        cardType: 'EQUIPMENT',
        baseCost: 2,
        influence: 1,
        efficiency: 0,
        stamina: 0,
        equipmentBonus: { efficiency: 2, stamina: 1 }
      }, 'p1', 'BOOKING_QUEUE');

      const charFollowupDef: CardDefinition = {
        id: 'char_sl_followup',
        name: 'Followup Agent',
        cardType: 'CHARACTER',
        baseCost: 2,
        influence: 0,
        efficiency: 3,
        stamina: 3,
        hasOnDeployAbility: true,
        abilities: [CANONICAL_ABILITY_CATALOG['ABILITY_EXPOSÉ_REPORT']]
      };

      p1.queue = [
        {
          id: 'ticket_sl_eq',
          cardId: eq1.cardDefId,
          cardName: eq1.cardDefId || 'Saved Rig',
          baseCost: 2,
          effectiveCost: 1,
          queuedTurn: 1,
          queueDuration: 1,
          remainingTurns: 0,
          influence: 2,
          ownerId: 'p1',
          fifoIndex: 1,
          cardType: 'EQUIPMENT',
          cardInstance: eq1
        },
        {
          id: 'ticket_sl_char',
          cardId: charFollowupDef.id,
          cardName: charFollowupDef.name,
          baseCost: 2,
          effectiveCost: 1,
          queuedTurn: 1,
          queueDuration: 1,
          remainingTurns: 0,
          influence: 0,
          ownerId: 'p1',
          fifoIndex: 2,
          hasOnDeployAbility: true,
          abilities: charFollowupDef.abilities,
          baseTemplate: {
            baseCost: 2,
            efficiency: 3,
            stamina: 3,
            influence: 0,
            abilities: charFollowupDef.abilities!,
            isFrontDeskGuard: false,
            isRush: false,
            isFirstResponder: false,
            isInfiltration: false,
            hasOnDeployAbility: true
          }
        }
      ];

      // Resolve queue -> pauses at EQUIPMENT_ATTACHMENT_SELECTION for eq1 while ticket_sl_char waits in queue
      resolveQueueResolution(state, [], false);
      assert.strictEqual(state.pendingDecision?.type, 'EQUIPMENT_ATTACHMENT_SELECTION');
      assert.strictEqual(state.pendingContinuation?.type, 'CONTINUE_QUEUE_RESOLUTION');
      assert.strictEqual(p1.queue.length, 1);

      // Enqueue a pending trigger alongside the paused equipment selection (e.g. a delayed draw trigger)
      state.pendingTriggerQueue = [
        {
          sourceInstanceId: host2.instanceId,
          sourcePlayerId: 'p1',
          ability: CANONICAL_ABILITY_CATALOG['ABILITY_EXPRESS_CHECKOUT'],
          trigger: 'ON_DEPLOY',
          isSuppressedAtCreation: false,
          executionContext: { depth: 1, budgetCount: 1 }
        }
      ];

      const p2InitialMorale = p2.morale;
      const p1DeckBefore = p1.deck.length;

      // Save & Load round trip
      const restored = deserializeGameState(serializeGameState(state));
      assert.strictEqual(restored.pendingTriggerQueue?.length, 1);

      // Resume on loaded state by choosing host1
      const selectRes = executeAction(restored, {
        type: 'SELECT_EQUIPMENT_HOST',
        playerId: 'p1',
        hostInstanceId: host1.instanceId
      });

      assert.strictEqual(selectRes.success, true);
      assert.strictEqual(restored.pendingDecision, null);
      assert.strictEqual(restored.pendingContinuation, null);
      assert.strictEqual(restored.pendingTriggerQueue?.length, 0);

      // Verify Equipment attached to host1 with bonuses, queued draw fired, and followup character deployed + ON_DEPLOY fired
      const restoredHost1 = restored.players.p1.battlefield.find(s => s.card.instanceId === host1.instanceId)!.card;
      assert.strictEqual(restoredHost1.attachments?.length, 1);
      assert.strictEqual(restoredHost1.efficiency, 4); // 2 + 2
      assert.strictEqual(restoredHost1.stamina, 5);    // 4 + 1
      assert.strictEqual(restored.players.p1.hand.length, 1, 'Queued DRAW_CARDS trigger resolved before queue resumed');
      assert.strictEqual(restored.players.p1.deck.length, p1DeckBefore - 1);
      assert.strictEqual(restored.players.p1.battlefield.length, 3, 'Followup queued Character resolved onto battlefield');
      assert.strictEqual(restored.players.p2.morale, p2InitialMorale - 2, 'Followup Character ON_DEPLOY damage resolved');
    });
  });

  // ==========================================================================
  // SECTION 7: COMPREHENSIVE DEPARTURE CLEANUP ACROSS ALL PATHS (AREA 1)
  // ==========================================================================
  describe('7. Comprehensive Departure Cleanup Across All Removal Paths & Cross-Owner Ownership', () => {

    test('DESTROY_CHARACTER detaches Equipment to eq owner Breakroom and dispatches Equipment ON_CLOCK_OUT', () => {
      const state = createReadyMatch();
      const p1 = state.players.p1;
      const p2 = state.players.p2;
      p1.battlefield = [];
      p2.battlefield = [];
      p1.breakroom = [];
      p2.breakroom = [];

      const p2Host = instantiateCard({
        id: 'p2_host_destroy',
        name: 'Enemy Carrier',
        cardType: 'CHARACTER',
        baseCost: 3,
        influence: 1,
        efficiency: 2,
        stamina: 5
      }, 'p2', 'BATTLEFIELD');

      // Cross-owner Equipment owned by p1 attached to p2 host with ON_CLOCK_OUT
      const crossEq = instantiateCard({
        id: 'cross_eq_clockout',
        name: 'Tracking Beacon',
        cardType: 'EQUIPMENT',
        baseCost: 2,
        influence: 0,
        efficiency: 0,
        stamina: 0,
        equipmentBonus: { stamina: 1 },
        abilities: [CANONICAL_ABILITY_CATALOG['ABILITY_UNATTENDED_RODENT']]
      }, 'p1', 'BATTLEFIELD');

      p2Host.attachments = [crossEq];
      p2.battlefield.push({ slotId: 'slot_0', card: p2Host, canAttack: false, enteredTurn: 1 });
      recalculateCharacterStats(p2Host);

      const p2MoraleBefore = p2.morale;
      const destroyRes = resolveAbilityEffect(state, 'p1', 'dismiss_src', CANONICAL_ABILITY_CATALOG['ABILITY_DISCIPLINARY_DISMISSAL'], {
        type: 'CHARACTER',
        characterInstanceId: p2Host.instanceId
      });

      assert.strictEqual(destroyRes.success, true);
      assert.strictEqual(p2.battlefield.length, 0);
      assert.strictEqual(p2.breakroom.length, 1);
      assert.strictEqual(p2.breakroom[0].instanceId, p2Host.instanceId);
      assert.strictEqual(p1.breakroom.length, 1, 'Cross-owner Equipment moved to p1 Breakroom, not p2');
      assert.strictEqual(p1.breakroom[0].instanceId, crossEq.instanceId);
      assert.strictEqual(crossEq.currentZone, 'BREAKROOM');
      assert.strictEqual(crossEq.hasTriggeredClockOut, true);
      // p1 equipment ON_CLOCK_OUT (NO shift coverage) hits opponent p2 morale (since p2 has no living characters)
      assert.strictEqual(p2.morale, p2MoraleBefore - 2, 'Departing Equipment ON_CLOCK_OUT dispatched');
    });

    test('Combat defeat via DECLARE_ATTACK detaches Equipment to owner Breakroom', () => {
      const state = createReadyMatch();
      const p1 = state.players.p1;
      const p2 = state.players.p2;
      p1.battlefield = [];
      p2.battlefield = [];
      p2.breakroom = [];

      const attacker = instantiateCard({
        id: 'combat_att',
        name: 'Heavy Striker',
        cardType: 'CHARACTER',
        baseCost: 4,
        influence: 1,
        efficiency: 10,
        stamina: 8
      }, 'p1', 'BATTLEFIELD');
      p1.battlefield.push({ slotId: 'slot_0', card: attacker, canAttack: true, enteredTurn: 0 });

      const defender = instantiateCard({
        id: 'combat_def',
        name: 'Geared Defender',
        cardType: 'CHARACTER',
        baseCost: 2,
        influence: 1,
        efficiency: 2,
        stamina: 3
      }, 'p2', 'BATTLEFIELD');
      const eq = instantiateCard({
        id: 'combat_eq',
        name: 'Field Armor',
        cardType: 'EQUIPMENT',
        baseCost: 2,
        influence: 0,
        efficiency: 0,
        stamina: 0,
        equipmentBonus: { stamina: 2 },
        abilities: [CANONICAL_ABILITY_CATALOG['ABILITY_UNATTENDED_RODENT']]
      }, 'p2', 'BATTLEFIELD');
      defender.attachments = [eq];
      p2.battlefield.push({ slotId: 'slot_0', card: defender, canAttack: false, enteredTurn: 1 });
      recalculateCharacterStats(defender);

      const p1Before = p1.battlefield[0].card.stamina;
      const atkRes = executeAction(state, {
        type: 'DECLARE_ATTACK',
        playerId: 'p1',
        attackerInstanceId: attacker.instanceId,
        target: { type: 'CHARACTER', characterInstanceId: defender.instanceId }
      });

      assert.strictEqual(atkRes.success, true);
      assert.strictEqual(p2.battlefield.length, 0);
      assert.ok(p2.breakroom.some(c => c.instanceId === defender.instanceId));
      assert.ok(p2.breakroom.some(c => c.instanceId === eq.instanceId), 'Equipment moved to Breakroom on combat defeat');
      assert.strictEqual(eq.currentZone, 'BREAKROOM');
      assert.strictEqual(eq.hasTriggeredClockOut, true);
      // After combat damage (8 - 2 = 6), eq ON_CLOCK_OUT deals 2 damage to attacker
      assert.strictEqual(attacker.stamina, p1Before - 2 - 2);
    });

    test('RETURN_TO_HAND detaches Equipment to owner Breakroom while resetting host permanent stats', () => {
      const state = createReadyMatch();
      const p1 = state.players.p1;
      const p2 = state.players.p2;
      p1.breakroom = [];
      p2.battlefield = [];
      p2.hand = [];
      p2.breakroom = [];

      const enemyHost = instantiateCard({
        id: 'bounce_host',
        name: 'Bounced Worker',
        cardType: 'CHARACTER',
        baseCost: 3,
        influence: 1,
        efficiency: 2,
        stamina: 4
      }, 'p2', 'BATTLEFIELD');
      const crossEq = instantiateCard({
        id: 'bounce_cross_eq',
        name: 'Borrowed Badge',
        cardType: 'EQUIPMENT',
        baseCost: 1,
        influence: 0,
        efficiency: 0,
        stamina: 0,
        equipmentBonus: { efficiency: 2, stamina: 2 }
      }, 'p1', 'BATTLEFIELD');

      enemyHost.attachments = [crossEq];
      enemyHost.permanentPromotionEfficiency = 2;
      enemyHost.permanentPromotionStamina = 2;
      recalculateCharacterStats(enemyHost);
      p2.battlefield.push({ slotId: 'slot_0', card: enemyHost, canAttack: false, enteredTurn: 1 });

      const bounceRes = resolveAbilityEffect(state, 'p1', 'admin_src', CANONICAL_ABILITY_CATALOG['ABILITY_MANDATORY_REVIEW'], {
        type: 'CHARACTER',
        characterInstanceId: enemyHost.instanceId
      });

      assert.strictEqual(bounceRes.success, true);
      assert.strictEqual(p2.battlefield.length, 0);
      assert.strictEqual(p2.hand.length, 1);
      assert.strictEqual(enemyHost.attachments.length, 0);
      assert.strictEqual(enemyHost.permanentPromotionEfficiency, 0);
      assert.strictEqual(enemyHost.permanentPromotionStamina, 0);
      assert.strictEqual(enemyHost.efficiency, 2);
      assert.strictEqual(enemyHost.stamina, 4);
      assert.strictEqual(p1.breakroom.length, 1);
      assert.strictEqual(p1.breakroom[0].instanceId, crossEq.instanceId);
    });

    test('moveCardZone cleans up attachments on departure (BREAKROOM/DECK/HAND) and preserves on BATTLEFIELD relocation', () => {
      const state = createReadyMatch();
      const p1 = state.players.p1;
      p1.battlefield = [];
      p1.hand = [];
      p1.breakroom = [];

      const host = instantiateCard({
        id: 'mover_host',
        name: 'Relocating Unit',
        cardType: 'CHARACTER',
        baseCost: 3,
        influence: 1,
        efficiency: 2,
        stamina: 5
      }, 'p1', 'BATTLEFIELD');
      const eq = instantiateCard({
        id: 'mover_eq',
        name: 'Attached Kit',
        cardType: 'EQUIPMENT',
        baseCost: 1,
        influence: 0,
        efficiency: 0,
        stamina: 0,
        equipmentBonus: { efficiency: 1 }
      }, 'p1', 'BATTLEFIELD');

      host.attachments = [eq];
      p1.battlefield.push({ slotId: 'slot_0', card: host, canAttack: true, enteredTurn: 1 });

      // Relocation within BATTLEFIELD preserves attachment
      const relocRes = moveCardZone(state, host.instanceId, 'BATTLEFIELD', 0);
      assert.strictEqual(relocRes.success, true);
      assert.strictEqual(host.attachments.length, 1, 'Battlefield relocation must NOT detach Equipment');
      assert.strictEqual(p1.breakroom.length, 0);

      // Moving to HAND when hand is full (8 cards) rejects WITHOUT detaching Equipment prematurely
      for (let i = 0; i < 8; i++) {
        p1.hand.push(instantiateCard({ id: `filler_${i}`, name: `Filler ${i}`, cardType: 'CHARACTER', baseCost: 1, influence: 0, efficiency: 1, stamina: 1 }, 'p1', 'HAND'));
      }
      const rejectedHandMove = moveCardZone(state, host.instanceId, 'HAND');
      assert.strictEqual(rejectedHandMove.success, false);
      assert.strictEqual(host.attachments.length, 1, 'Failed moveCardZone must preserve attachments');

      // Purge / move to DECK detaches Equipment to Breakroom
      const deckMove = moveCardZone(state, host.instanceId, 'DECK');
      assert.strictEqual(deckMove.success, true);
      assert.strictEqual(host.attachments.length, 0);
      assert.strictEqual(p1.breakroom.length, 1);
      assert.strictEqual(p1.breakroom[0].instanceId, eq.instanceId);
    });

    test('Triage RETIRE_EXISTING detaches Equipment on retired host to owner Breakroom', () => {
      const state = createReadyMatch();
      const p1 = state.players.p1;
      const p2 = state.players.p2;
      p1.battlefield = [];
      p1.breakroom = [];
      p2.breakroom = [];

      for (let i = 0; i < 10; i++) {
        const u = instantiateCard({
          id: `triage_board_${i}`,
          name: `Board ${i}`,
          cardType: 'CHARACTER',
          baseCost: 2,
          influence: 1,
          efficiency: 2,
          stamina: 3
        }, 'p1', 'BATTLEFIELD');
        if (i === 0) {
          const crossEq = instantiateCard({
            id: 'triage_cross_eq',
            name: 'Triage Vest',
            cardType: 'EQUIPMENT',
            baseCost: 1,
            influence: 0,
            efficiency: 0,
            stamina: 0,
            equipmentBonus: { stamina: 2 }
          }, 'p2', 'BATTLEFIELD');
          u.attachments = [crossEq];
          recalculateCharacterStats(u);
        }
        p1.battlefield.push({ slotId: `slot_${i}`, card: u, canAttack: true, enteredTurn: 1 });
      }

      const targetHostId = p1.battlefield[0].card.instanceId;
      const attachedEqId = p1.battlefield[0].card.attachments![0].instanceId;

      p1.queue = [{
        id: 'ticket_triage_retire',
        cardId: 'triage_arriver',
        cardName: 'Arriving Staff',
        baseCost: 2,
        effectiveCost: 1,
        queuedTurn: 1,
        queueDuration: 1,
        remainingTurns: 0,
        influence: 1,
        ownerId: 'p1',
        fifoIndex: 1
      }];

      state.pendingDecision = {
        type: 'CAPACITY_TRIAGE',
        playerId: 'p1',
        ticketId: 'ticket_triage_retire',
        cardDefId: 'triage_arriver',
        cardName: 'Arriving Staff',
        effectiveCost: 1,
        baseCost: 2,
        influence: 1,
        hasOnDeployAbility: false,
        allowedOptions: []
      };

      const res = executeAction(state, {
        type: 'RESOLVE_TRIAGE',
        playerId: 'p1',
        ticketId: 'ticket_triage_retire',
        decision: { type: 'RETIRE_EXISTING', boardUnitId: targetHostId }
      });

      assert.strictEqual(res.success, true);
      assert.strictEqual(p1.battlefield.length, 10);
      assert.ok(p1.breakroom.some(c => c.instanceId === targetHostId));
      assert.ok(p2.breakroom.some(c => c.instanceId === attachedEqId), 'Triage retirement moved Equipment to its owner Breakroom');
    });
  });

  // ==========================================================================
  // SECTION 8: OFFICIAL GEAR RETURN END-TO-END FLOW & IMPORTER (AREA 2)
  // ==========================================================================
  describe('8. Official Gear Return (ABILITY_WORKAROUND) End-to-End Play & Continuation Flow', () => {

    test('Deploying Character with ABILITY_WORKAROUND opens target prompt, destroys enemy Equipment, then advances CONTINUE_DEPLOY to ON_DEPLOY', () => {
      const state = createReadyMatch();
      const p1 = state.players.p1;
      const p2 = state.players.p2;
      p1.currentShift = 10;
      p1.battlefield = [];
      p2.battlefield = [];
      p2.breakroom = [];

      const gearBreaker = instantiateCard({
        id: 'gear_breaker_char',
        name: 'Asset Inspector',
        cardType: 'CHARACTER',
        baseCost: 3,
        influence: 1,
        efficiency: 3,
        stamina: 4,
        hasOnDeployAbility: true,
        abilities: [
          CANONICAL_ABILITY_CATALOG['ABILITY_WORKAROUND'],    // ON_PLAY (DESTROY_EQUIPMENT / ENEMY_EQUIPMENT)
          CANONICAL_ABILITY_CATALOG['ABILITY_EXPRESS_CHECKOUT'] // ON_DEPLOY (DRAW_CARDS)
        ]
      }, 'p1', 'HAND');
      p1.hand = [gearBreaker];

      const enemyHost = instantiateCard({
        id: 'p2_carrier',
        name: 'Enemy Carrier',
        cardType: 'CHARACTER',
        baseCost: 3,
        influence: 1,
        efficiency: 3,
        stamina: 5
      }, 'p2', 'BATTLEFIELD');
      const enemyEq = instantiateCard({
        id: 'p2_eq_target',
        name: 'Opposing Headset',
        cardType: 'EQUIPMENT',
        baseCost: 2,
        influence: 0,
        efficiency: 0,
        stamina: 0,
        equipmentBonus: { efficiency: 2, stamina: 2 }
      }, 'p2', 'BATTLEFIELD');
      enemyHost.attachments = [enemyEq];
      recalculateCharacterStats(enemyHost);
      p2.battlefield.push({ slotId: 'slot_0', card: enemyHost, canAttack: false, enteredTurn: 1 });

      const deckBefore = p1.deck.length;

      // 1. PLAY_CARD triggers ON_PLAY (Gear Return) -> opens ABILITY_TARGET_SELECTION without overwriting decision or skipping ON_DEPLOY
      const playRes = executeAction(state, {
        type: 'PLAY_CARD',
        playerId: 'p1',
        cardInstanceId: gearBreaker.instanceId
      });

      assert.strictEqual(playRes.success, true);
      assert.strictEqual(state.pendingDecision?.type, 'ABILITY_TARGET_SELECTION');
      const abilityDecision = state.pendingDecision as PendingAbilityTargetDecision;
      assert.strictEqual(abilityDecision.abilityId, 'ABILITY_WORKAROUND');
      assert.strictEqual(abilityDecision.effectType, 'DESTROY_EQUIPMENT');
      assert.strictEqual(abilityDecision.targetFilter, 'ENEMY_EQUIPMENT');
      assert.strictEqual(state.pendingContinuation?.type, 'CONTINUE_DEPLOY');
      if (state.pendingContinuation?.type === 'CONTINUE_DEPLOY') {
        assert.strictEqual(state.pendingContinuation.stage, 'AWAITING_ON_PLAY');
      }
      assert.strictEqual(p1.deck.length, deckBefore, 'ON_DEPLOY has not fired yet while ON_PLAY decision is open');

      // Reject non-enemy / non-equipment target
      const badTargetRes = executeAction(state, {
        type: 'RESOLVE_ABILITY_TARGET',
        playerId: 'p1',
        target: { type: 'CHARACTER', characterInstanceId: enemyHost.instanceId }
      });
      assert.strictEqual(badTargetRes.success, false);
      assert.strictEqual(badTargetRes.code, 'INVALID_TARGET');

      // 2. RESOLVE_ABILITY_TARGET destroys opposing Equipment, clamps enemy stats, and resumes CONTINUE_DEPLOY -> ON_DEPLOY
      const resolveRes = executeAction(state, {
        type: 'RESOLVE_ABILITY_TARGET',
        playerId: 'p1',
        target: {
          type: 'EQUIPMENT',
          hostInstanceId: enemyHost.instanceId,
          equipmentInstanceId: enemyEq.instanceId
        }
      });

      assert.strictEqual(resolveRes.success, true);
      assert.strictEqual(state.pendingDecision, null);
      assert.strictEqual(state.pendingContinuation, null);
      assert.strictEqual(enemyHost.attachments?.length, 0);
      assert.strictEqual(enemyHost.efficiency, 3);
      assert.strictEqual(enemyHost.maxStamina, 5);
      assert.strictEqual(enemyHost.stamina, 5);
      assert.strictEqual(p2.breakroom.length, 1);
      assert.strictEqual(p2.breakroom[0].instanceId, enemyEq.instanceId);
      assert.strictEqual(p1.hand.length, 1, 'ON_DEPLOY Express Checkout drew 1 card after ON_PLAY resolved');
      assert.strictEqual(p1.deck.length, deckBefore - 1);
    });

    test('card_importer validates DESTROY_EQUIPMENT and ENEMY_EQUIPMENT cleanly', () => {
      const importRes = validateImportedCard({
        cardId: 'imp_gear_breaker',
        name: 'Archive Breaker',
        cardType: 'CHARACTER',
        rarity: 'COMMON',
        shiftCost: 2,
        power: 2,
        stamina: 3,
        influence: 1,
        abilities: [
          {
            abilityId: 'ABILITY_WORKAROUND',
            name: 'Workaround',
            trigger: 'ON_PLAY',
            targetFilter: 'ENEMY_EQUIPMENT',
            effectType: 'DESTROY_EQUIPMENT',
            primaryValue: 0,
            requiresManualTarget: true,
            customDescription: 'Destroy an opposing Equipment.'
          }
        ]
      });

      assert.strictEqual(importRes.valid, true);
      assert.strictEqual(importRes.cardDefinition?.abilities?.[0].name, 'Gear Return');
      assert.strictEqual(importRes.cardDefinition?.abilities?.[0].effectType, 'DESTROY_EQUIPMENT');
      assert.strictEqual(importRes.cardDefinition?.abilities?.[0].targetFilter, 'ENEMY_EQUIPMENT');
    });
  });

  // ==========================================================================
  // SECTION 9: TRIGGER QUEUE SAFETY, ATTACKER RESUME & TRIAGE DRAIN (AREA 3 & 7)
  // ==========================================================================
  describe('9. Trigger Queue Capture, Pre-Prompt Suppression, ATTACKER Resume & Safe Drain', () => {

    test('Mid-loop manual pause captures isSuppressedAtCreation on remaining triggers and skips suppressed prompts', () => {
      const state = createReadyMatch();
      const p1 = state.players.p1;
      const p2 = state.players.p2;
      p1.battlefield = [];
      p2.battlefield = [];

      // Candidate 1: unsilenced manual-target START_OF_SHIFT
      const manualUnit = instantiateCard({
        id: 'start_manual',
        name: 'Manual Triggerer',
        cardType: 'CHARACTER',
        baseCost: 2,
        influence: 0,
        efficiency: 2,
        stamina: 3,
        abilities: [{
          abilityId: 'AB_MAN_START',
          name: 'Start Bolt',
          trigger: 'START_OF_SHIFT',
          targetFilter: 'ANY_ENEMY_CHARACTER',
          effectType: 'DAMAGE',
          primaryValue: 1,
          requiresManualTarget: true,
          customDescription: 'Deal 1 damage'
        }]
      }, 'p1', 'BATTLEFIELD');

      // Candidate 2: manual-target START_OF_SHIFT on a currently SILENCED unit
      const silencedUnit = instantiateCard({
        id: 'start_silenced',
        name: 'Silenced Start Unit',
        cardType: 'CHARACTER',
        baseCost: 2,
        influence: 0,
        efficiency: 2,
        stamina: 3,
        abilities: [{
          abilityId: 'AB_SIL_START',
          name: 'Hidden Strike',
          trigger: 'START_OF_SHIFT',
          targetFilter: 'ANY_ENEMY_CHARACTER',
          effectType: 'DAMAGE',
          primaryValue: 4,
          requiresManualTarget: true,
          customDescription: 'Deal 4 damage'
        }]
      }, 'p1', 'BATTLEFIELD');
      silencedUnit.isSilenced = true;

      // Candidate 3: auto START_OF_SHIFT on living unit
      const healthyUnit = instantiateCard({
        id: 'start_auto',
        name: 'Auto Buffer',
        cardType: 'CHARACTER',
        baseCost: 2,
        influence: 0,
        efficiency: 2,
        stamina: 3,
        abilities: [CANONICAL_ABILITY_CATALOG['ABILITY_BENCH_TEST']]
      }, 'p1', 'BATTLEFIELD');

      const enemy = instantiateCard({
        id: 'p2_target',
        name: 'Target Dummy',
        cardType: 'CHARACTER',
        baseCost: 2,
        influence: 0,
        efficiency: 1,
        stamina: 6
      }, 'p2', 'BATTLEFIELD');

      p1.battlefield.push(
        { slotId: 'slot_0', card: manualUnit, canAttack: true, enteredTurn: 1 },
        { slotId: 'slot_1', card: silencedUnit, canAttack: true, enteredTurn: 1 },
        { slotId: 'slot_2', card: healthyUnit, canAttack: true, enteredTurn: 1 }
      );
      p2.battlefield.push({ slotId: 'slot_0', card: enemy, canAttack: false, enteredTurn: 1 });

      // Wait: Candidate 2 is skipped before manual pause? If Candidate 2 wasn't skipped, e.g. Candidate 2 had an UNSILENCED eq when queued then silenced -> test BOTH!
      // Swap: put an unsilenced unit AFTER manualUnit, AND put a manually queued trigger with isSuppressedAtCreation: true!
      const disp = dispatchTriggers(state, 'START_OF_SHIFT', {
        trigger: 'START_OF_SHIFT',
        sourceInstanceId: '',
        sourcePlayerId: 'p1'
      });

      assert.strictEqual(disp.pendingDecisionCreated, true);
      // Both remaining candidates (j = 1 silencedUnit, j = 2 healthyUnit) are queued mid-loop with captured tri-state
      assert.strictEqual(state.pendingTriggerQueue?.length, 2);
      assert.strictEqual(state.pendingTriggerQueue![0].isSuppressedAtCreation, true, 'Silenced candidate captured at j=i+1 with isSuppressedAtCreation: true');
      assert.strictEqual(state.pendingTriggerQueue![1].isSuppressedAtCreation, false, 'Healthy candidate captured at j=i+1 with isSuppressedAtCreation: false');

      // Flip live Silence flags AFTER capture to prove tri-state capture is irreversible
      silencedUnit.isSilenced = false; // Even cleansing afterwards cannot un-suppress queued true
      healthyUnit.isSilenced = true;   // Even silencing afterwards cannot suppress queued false

      const resolveRes = executeAction(state, {
        type: 'RESOLVE_ABILITY_TARGET',
        playerId: 'p1',
        target: { type: 'CHARACTER', characterInstanceId: enemy.instanceId }
      });

      assert.strictEqual(resolveRes.success, true);
      assert.strictEqual(state.pendingDecision, null, 'Pre-suppressed manual trigger did NOT open a manual target prompt despite subsequent cleanse');
      assert.strictEqual(enemy.stamina, 5, 'Only manualUnit 1 damage resolved; silenced 4 damage skipped');
      assert.ok(p1.battlefield.some(s => s.card.efficiency > 2), 'healthyUnit trigger with isSuppressedAtCreation: false executed despite post-capture silence');
    });

    test('Queued ATTACKER auto-target trigger resumes correctly from pendingTriggerQueue', () => {
      const state = createReadyMatch();
      const p1 = state.players.p1;
      const p2 = state.players.p2;
      p1.battlefield = [];
      p2.battlefield = [];

      const defender = instantiateCard({
        id: 'retaliator',
        name: 'Retaliating Worker',
        cardType: 'CHARACTER',
        baseCost: 2,
        influence: 0,
        efficiency: 2,
        stamina: 5,
        abilities: [CANONICAL_ABILITY_CATALOG['ABILITY_HEAVY_FLIGHT_CASE']] // ON_DAMAGE_TAKEN -> ATTACKER
      }, 'p1', 'BATTLEFIELD');

      const attacker = instantiateCard({
        id: 'atk_src',
        name: 'Opposing Attacker',
        cardType: 'CHARACTER',
        baseCost: 2,
        influence: 0,
        efficiency: 2,
        stamina: 4
      }, 'p2', 'BATTLEFIELD');
      const attackerSlot = { slotId: 'slot_0', card: attacker, canAttack: true, enteredTurn: 1 };

      const p1TriggerSource = instantiateCard({
        id: 'p1_init',
        name: 'Initiator',
        cardType: 'CHARACTER',
        baseCost: 2,
        influence: 0,
        efficiency: 2,
        stamina: 4
      }, 'p1', 'BATTLEFIELD');

      p1.battlefield.push(
        { slotId: 'slot_0', card: defender, canAttack: true, enteredTurn: 1 },
        { slotId: 'slot_1', card: p1TriggerSource, canAttack: true, enteredTurn: 1 }
      );
      p2.battlefield.push(attackerSlot);

      state.pendingDecision = {
        type: 'ABILITY_TARGET_SELECTION',
        playerId: 'p1',
        sourceInstanceId: p1TriggerSource.instanceId,
        sourceCardName: 'Initiator',
        abilityId: 'ABILITY_DIRECT_REPAIR',
        effectType: 'HEAL_STAMINA',
        value: 2,
        targetFilter: 'ANY_FRIENDLY_CHARACTER',
        allowedTargets: [{ target: { type: 'CHARACTER', characterInstanceId: defender.instanceId }, label: 'Def', isFriendly: true }]
      };

      // Queue ON_DAMAGE_TAKEN ATTACKER trigger behind pendingDecision
      dispatchTriggers(state, 'ON_DAMAGE_TAKEN', {
        trigger: 'ON_DAMAGE_TAKEN',
        sourceInstanceId: defender.instanceId,
        sourcePlayerId: 'p1',
        attackerSlot,
        damageAmount: 2
      });
      assert.strictEqual(state.pendingTriggerQueue?.length, 1);

      const res = executeAction(state, {
        type: 'RESOLVE_ABILITY_TARGET',
        playerId: 'p1',
        target: { type: 'CHARACTER', characterInstanceId: defender.instanceId }
      });

      assert.strictEqual(res.success, true);
      assert.strictEqual(attacker.stamina, 3, 'Queued ATTACKER retaliation dealt 1 damage to original attacker');
    });

    test('RESOLVE_TRIAGE safely drains queued triggers without bypassing manual prompts or losing triageDecisions', () => {
      const state = createReadyMatch();
      const p1 = state.players.p1;
      const p2 = state.players.p2;
      p1.battlefield = [];
      p2.battlefield = [];

      for (let i = 0; i < 5; i++) {
        p1.battlefield.push({
          slotId: `slot_${i}`,
          card: instantiateCard({ id: `u_${i}`, name: `Unit ${i}`, cardType: 'CHARACTER', baseCost: 2, influence: 1, efficiency: 2, stamina: 3 }, 'p1', 'BATTLEFIELD'),
          canAttack: true,
          enteredTurn: 1
        });
      }
      const enemyUnit = instantiateCard({ id: 'e_0', name: 'Enemy', cardType: 'CHARACTER', baseCost: 2, influence: 1, efficiency: 2, stamina: 5 }, 'p2', 'BATTLEFIELD');
      p2.battlefield.push({ slotId: 'slot_0', card: enemyUnit, canAttack: false, enteredTurn: 1 });

      p1.queue = [{
        id: 't_triage',
        cardId: 'u_arriving',
        cardName: 'Arriving Unit',
        baseCost: 3,
        effectiveCost: 2,
        queuedTurn: 1,
        queueDuration: 1,
        remainingTurns: 0,
        influence: 1,
        ownerId: 'p1',
        fifoIndex: 1
      }];

      state.pendingDecision = {
        type: 'CAPACITY_TRIAGE',
        playerId: 'p1',
        ticketId: 't_triage',
        cardDefId: 'u_arriving',
        cardName: 'Arriving Unit',
        effectiveCost: 2,
        baseCost: 3,
        influence: 1,
        hasOnDeployAbility: false,
        allowedOptions: []
      };

      // Pre-existing queued manual trigger waiting behind triage
      state.pendingTriggerQueue = [{
        sourceInstanceId: p1.battlefield[0].card.instanceId,
        sourcePlayerId: 'p1',
        ability: CANONICAL_ABILITY_CATALOG['ABILITY_SHORT_CIRCUIT'],
        trigger: 'START_OF_SHIFT',
        isSuppressedAtCreation: false,
        executionContext: { depth: 1, budgetCount: 1 }
      }];

      const triageRes = executeAction(state, {
        type: 'RESOLVE_TRIAGE',
        playerId: 'p1',
        ticketId: 't_triage',
        decision: { type: 'DISCARD_TO_BREAKROOM' }
      });

      assert.strictEqual(triageRes.success, true);
      assert.strictEqual(state.pendingDecision?.type, 'ABILITY_TARGET_SELECTION', 'Queued manual trigger opened prompt instead of being bypassed by RESOLVE_TRIAGE');
      assert.strictEqual(p1.queue.length, 1, 'Queue ticket preserved until queued trigger finishes');
      assert.strictEqual(state.pendingContinuation?.type, 'CONTINUE_QUEUE_RESOLUTION');

      // Resolving the ability target then resumes CONTINUE_QUEUE_RESOLUTION using preserved triageDecisions
      const afterAbility = executeAction(state, {
        type: 'RESOLVE_ABILITY_TARGET',
        playerId: 'p1',
        target: { type: 'CHARACTER', characterInstanceId: enemyUnit.instanceId }
      });

      assert.strictEqual(afterAbility.success, true);
      assert.strictEqual(state.pendingDecision, null);
      assert.strictEqual(p1.queue.length, 0, 'Queued ticket resolved cleanly after ability target resolved');
      assert.strictEqual(enemyUnit.stamina, 2, 'Queued Spotify Take over dealt 3 damage');
    });
  });

  // ==========================================================================
  // SECTION 10: LEGACY REGISTRY LOOKUP & MALFORMED QUARANTINE (AREA 4)
  // ==========================================================================
  describe('10. Legacy & Malformed Equipment Ticket Registry Resolution & Quarantine', () => {

    test('Legacy Equipment ticket without cardInstance resolves via canonical registry without misinterpreting legacy efficiency/stamina', () => {
      const state = createReadyMatch();
      const p1 = state.players.p1;
      p1.battlefield = [];

      const regEqDef: CardDefinition = {
        id: 'legacy_eq_vest',
        name: 'Legacy Vest',
        cardType: 'EQUIPMENT',
        baseCost: 3,
        influence: 1,
        efficiency: 99, // Legacy shadow stats that must NOT be added as additive bonuses
        stamina: 99,
        equipmentBonus: { efficiency: 1, stamina: 2, grantedKeywords: ['RUSH'] }
      };
      registerCardDefinition(regEqDef);

      try {
        const host = instantiateCard({
          id: 'reg_host',
          name: 'Sole Host',
          cardType: 'CHARACTER',
          baseCost: 2,
          influence: 1,
          efficiency: 2,
          stamina: 3
        }, 'p1', 'BATTLEFIELD');
        p1.battlefield.push({ slotId: 'slot_0', card: host, canAttack: true, enteredTurn: 1 });

        // Legacy ticket missing cardInstance
        p1.queue = [{
          id: 'ticket_legacy_reg',
          cardId: 'legacy_eq_vest',
          cardName: 'Legacy Vest',
          baseCost: 3,
          effectiveCost: 2,
          queuedTurn: 1,
          queueDuration: 1,
          remainingTurns: 0,
          influence: 1,
          ownerId: 'p1',
          fifoIndex: 1,
          cardType: 'EQUIPMENT',
          efficiency: 50,
          stamina: 50
        }];

        resolveQueueResolution(state, [], false);

        assert.strictEqual(host.attachments?.length, 1);
        assert.strictEqual(host.efficiency, 3, 'Only canonical equipmentBonus.efficiency (+1) applied, not legacy 99 or 50');
        assert.strictEqual(host.maxStamina, 5, 'Only canonical equipmentBonus.stamina (+2) applied, not legacy 99 or 50');
        assert.strictEqual(host.isRush, true, 'Canonical grantedKeywords RUSH applied');
      } finally {
        unregisterCardDefinition('legacy_eq_vest');
      }
    });

    test('Unknown legacy Equipment ticket is quarantined to owner Breakroom with warning and escrow refund', () => {
      const state = createReadyMatch();
      const p1 = state.players.p1;
      p1.battlefield = [];
      p1.breakroom = [];
      p1.pendingEscrowRefund = 0;

      const host = instantiateCard({
        id: 'q_host',
        name: 'Living Host',
        cardType: 'CHARACTER',
        baseCost: 2,
        influence: 0,
        efficiency: 2,
        stamina: 3
      }, 'p1', 'BATTLEFIELD');
      p1.battlefield.push({ slotId: 'slot_0', card: host, canAttack: true, enteredTurn: 1 });

      p1.queue = [{
        id: 'ticket_unknown_eq',
        cardId: 'nonexistent_eq_def_id',
        cardName: 'Corrupted Gear',
        baseCost: 4,
        effectiveCost: 3,
        queuedTurn: 1,
        queueDuration: 1,
        remainingTurns: 0,
        influence: 0,
        ownerId: 'p1',
        fifoIndex: 1,
        cardType: 'EQUIPMENT'
      }];

      const events: string[] = [];
      resolveQueueResolution(state, events, false);

      assert.strictEqual(p1.queue.length, 0);
      assert.strictEqual(host.attachments?.length, 0, 'Quarantined Equipment never attaches');
      assert.strictEqual(p1.breakroom.length, 1);
      assert.strictEqual(p1.breakroom[0].isQuarantined, true);
      assert.strictEqual(p1.breakroom[0].ownerId, 'p1');
      assert.strictEqual(p1.pendingEscrowRefund, 3, 'Escrow cost refunded on quarantine');
      assert.ok(events.some(e => e.includes('WARNING:') && e.includes('quarantined')));
    });

    test('Canonical Equipment missing equipmentBonus resolves with zero-valued bonus and logs warning', () => {
      const state = createReadyMatch();
      const p1 = state.players.p1;
      p1.battlefield = [];

      const zeroBonusDef: CardDefinition = {
        id: 'eq_missing_bonus_def',
        name: 'Unconfigured Tool',
        cardType: 'EQUIPMENT',
        baseCost: 2,
        influence: 0,
        efficiency: 5,
        stamina: 5
      };
      registerCardDefinition(zeroBonusDef);

      try {
        const host = instantiateCard({
          id: 'zb_host',
          name: 'ZB Host',
          cardType: 'CHARACTER',
          baseCost: 2,
          influence: 0,
          efficiency: 2,
          stamina: 3
        }, 'p1', 'BATTLEFIELD');
        p1.battlefield.push({ slotId: 'slot_0', card: host, canAttack: true, enteredTurn: 1 });

        p1.queue = [{
          id: 'ticket_zero_bonus',
          cardId: 'eq_missing_bonus_def',
          cardName: 'Unconfigured Tool',
          baseCost: 2,
          effectiveCost: 1,
          queuedTurn: 1,
          queueDuration: 1,
          remainingTurns: 0,
          influence: 0,
          ownerId: 'p1',
          fifoIndex: 1,
          cardType: 'EQUIPMENT'
        }];

        const events: string[] = [];
        resolveQueueResolution(state, events, false);

        assert.strictEqual(host.attachments?.length, 1);
        assert.strictEqual(host.efficiency, 2, 'Zero additive efficiency applied when equipmentBonus missing');
        assert.strictEqual(host.stamina, 3, 'Zero additive stamina applied when equipmentBonus missing');
        assert.ok(events.some(e => e.includes('WARNING:') && e.includes('missing equipmentBonus')));
      } finally {
        unregisterCardDefinition('eq_missing_bonus_def');
      }
    });
  });

  // ==========================================================================
  // SECTION 11: SELECT_EQUIPMENT_HOST INVALIDATION RECOVERY (AREA 5)
  // ==========================================================================
  describe('11. SELECT_EQUIPMENT_HOST Stale/Invalidated Host Recovery', () => {

    test('When all previously eligible hosts die before SELECT_EQUIPMENT_HOST resolves, action triggers fallback & escrow refund without soft-lock', () => {
      const state = createReadyMatch();
      const p1 = state.players.p1;
      p1.battlefield = [];
      p1.hand = [];

      const host1 = instantiateCard({ id: 'die_h1', name: 'H1', cardType: 'CHARACTER', baseCost: 2, influence: 0, efficiency: 2, stamina: 3 }, 'p1', 'BATTLEFIELD');
      const host2 = instantiateCard({ id: 'die_h2', name: 'H2', cardType: 'CHARACTER', baseCost: 2, influence: 0, efficiency: 2, stamina: 3 }, 'p1', 'BATTLEFIELD');
      p1.battlefield.push({ slotId: 'slot_0', card: host1, canAttack: true, enteredTurn: 1 });
      p1.battlefield.push({ slotId: 'slot_1', card: host2, canAttack: true, enteredTurn: 1 });

      const eq = instantiateCard({
        id: 'eq_recover',
        name: 'Recovered Gear',
        cardType: 'EQUIPMENT',
        baseCost: 3,
        influence: 0,
        efficiency: 0,
        stamina: 0,
        equipmentBonus: { efficiency: 1 }
      }, 'p1', 'BOOKING_QUEUE');

      p1.queue = [{
        id: 'ticket_eq_rec',
        cardId: eq.cardDefId,
        cardName: eq.cardDefId,
        baseCost: 3,
        effectiveCost: 2,
        queuedTurn: 1,
        queueDuration: 1,
        remainingTurns: 0,
        influence: 0,
        ownerId: 'p1',
        fifoIndex: 1,
        cardType: 'EQUIPMENT',
        cardInstance: eq
      }];

      resolveQueueResolution(state, [], false);
      assert.strictEqual(state.pendingDecision?.type, 'EQUIPMENT_ATTACHMENT_SELECTION');

      // Invalidate all previously eligible hosts
      p1.battlefield = [];

      const recoverRes = executeAction(state, {
        type: 'SELECT_EQUIPMENT_HOST',
        playerId: 'p1',
        hostInstanceId: host1.instanceId
      });

      assert.strictEqual(recoverRes.success, true, 'Must not soft-lock when all hosts became invalid');
      assert.strictEqual(state.pendingDecision, null);
      assert.strictEqual(state.pendingContinuation, null);
      assert.strictEqual(p1.hand.length, 1);
      assert.strictEqual(p1.hand[0].instanceId, eq.instanceId);
      assert.strictEqual(p1.pendingEscrowRefund, 2, 'Escrow refunded upon 0-host recovery');
    });

    test('When one of two previously eligible hosts dies before SELECT_EQUIPMENT_HOST, stale submission updates eligibleHostInstanceIds and remaining host succeeds', () => {
      const state = createReadyMatch();
      const p1 = state.players.p1;
      p1.battlefield = [];

      const host1 = instantiateCard({ id: 'surv_h1', name: 'H1', cardType: 'CHARACTER', baseCost: 2, influence: 0, efficiency: 2, stamina: 3 }, 'p1', 'BATTLEFIELD');
      const host2 = instantiateCard({ id: 'dead_h2', name: 'H2', cardType: 'CHARACTER', baseCost: 2, influence: 0, efficiency: 2, stamina: 3 }, 'p1', 'BATTLEFIELD');
      p1.battlefield.push({ slotId: 'slot_0', card: host1, canAttack: true, enteredTurn: 1 });
      p1.battlefield.push({ slotId: 'slot_1', card: host2, canAttack: true, enteredTurn: 1 });

      const eq = instantiateCard({
        id: 'eq_reprompt',
        name: 'Reprompt Gear',
        cardType: 'EQUIPMENT',
        baseCost: 2,
        influence: 0,
        efficiency: 0,
        stamina: 0,
        equipmentBonus: { efficiency: 2 }
      }, 'p1', 'BOOKING_QUEUE');

      p1.queue = [{
        id: 'ticket_reprompt',
        cardId: eq.cardDefId,
        cardName: eq.cardDefId,
        baseCost: 2,
        effectiveCost: 1,
        queuedTurn: 1,
        queueDuration: 1,
        remainingTurns: 0,
        influence: 0,
        ownerId: 'p1',
        fifoIndex: 1,
        cardType: 'EQUIPMENT',
        cardInstance: eq
      }];

      resolveQueueResolution(state, [], false);
      assert.strictEqual(state.pendingDecision?.type, 'EQUIPMENT_ATTACHMENT_SELECTION');

      // Remove host2 from battlefield
      p1.battlefield = [p1.battlefield[0]];

      const staleAttempt = executeAction(state, {
        type: 'SELECT_EQUIPMENT_HOST',
        playerId: 'p1',
        hostInstanceId: host2.instanceId
      });

      assert.strictEqual(staleAttempt.success, false);
      assert.strictEqual(staleAttempt.code, 'INVALID_EQUIPMENT_HOST');
      const updatedDecision = state.pendingDecision as PendingEquipmentAttachmentDecision;
      assert.deepStrictEqual(updatedDecision.eligibleHostInstanceIds, [host1.instanceId], 'Eligible list pruned to remaining live host');

      const validAttempt = executeAction(state, {
        type: 'SELECT_EQUIPMENT_HOST',
        playerId: 'p1',
        hostInstanceId: host1.instanceId
      });
      assert.strictEqual(validAttempt.success, true);
      assert.strictEqual(host1.attachments?.length, 1);
      assert.strictEqual(host1.efficiency, 4);
    });
  });

  // ==========================================================================
  // SECTION 12: EQUIPMENT SILENCE, CLEANSING & BUFF_STAT PERMANENT PROMOTIONS (AREA 6)
  // ==========================================================================
  describe('12. Direct Equipment Silence, Cleansing Without Buffer Restoration & Permanent Promotions', () => {

    test('Permanent BUFF_STAT survives recalculateCharacterStats and SILENCE_CHARACTER without losing promotion', () => {
      const state = createReadyMatch();
      const p1 = state.players.p1;
      p1.battlefield = [];

      const host = instantiateCard({
        id: 'promo_real',
        name: 'Promotable Worker',
        cardType: 'CHARACTER',
        baseCost: 3,
        influence: 1,
        efficiency: 2,
        stamina: 4
      }, 'p1', 'BATTLEFIELD');
      p1.battlefield.push({ slotId: 'slot_0', card: host, canAttack: true, enteredTurn: 1 });

      const eq = instantiateCard({
        id: 'eq_promo_test',
        name: 'Power Mic',
        cardType: 'EQUIPMENT',
        baseCost: 2,
        influence: 0,
        efficiency: 0,
        stamina: 0,
        equipmentBonus: { efficiency: 2, stamina: 1 }
      }, 'p1', 'BATTLEFIELD');

      // Apply permanent promotion via real BUFF_STAT ability
      resolveAbilityEffect(state, 'p1', 'promo_src', CANONICAL_ABILITY_CATALOG['ABILITY_FIELD_PROMOTION'], {
        type: 'CHARACTER',
        characterInstanceId: host.instanceId
      });

      assert.strictEqual(host.permanentPromotionEfficiency, 1);
      assert.strictEqual(host.permanentPromotionStamina, 1);
      assert.strictEqual(host.efficiency, 3);
      assert.strictEqual(host.maxStamina, 5);

      // Attach Equipment and recalculate -> base 2/4 + promo 1/1 + eq 2/1 = 5/6
      host.attachments = [eq];
      recalculateCharacterStats(host);
      assert.strictEqual(host.efficiency, 5);
      assert.strictEqual(host.maxStamina, 6);

      // Silence Character from opponent p2 -> eq suppressed, permanent promotion (3/5) retained
      const silenceRes = resolveAbilityEffect(state, 'p2', 'silencer_src', CANONICAL_ABILITY_CATALOG['ABILITY_ROOT_CAUSE_ANALYSIS'], {
        type: 'CHARACTER',
        characterInstanceId: host.instanceId
      });
      assert.strictEqual(silenceRes.success, true);
      assert.strictEqual(host.isSilenced, true);
      assert.strictEqual(host.efficiency, 3, 'Permanent +1 efficiency survives Silence');
      assert.strictEqual(host.maxStamina, 5, 'Permanent +1 maxStamina survives Silence');
    });

    test('silenceEquipment suppresses Equipment stats/keywords/abilities while leaving host intrinsic abilities active', () => {
      const state = createReadyMatch();
      const p1 = state.players.p1;
      const p2 = state.players.p2;
      p1.battlefield = [];
      p2.battlefield = [];
      const initP2Morale = p2.morale;

      const host = instantiateCard({
        id: 'host_intrinsic',
        name: 'Intrinsic Reporter',
        cardType: 'CHARACTER',
        baseCost: 3,
        influence: 1,
        efficiency: 3,
        stamina: 4,
        isFrontDeskGuard: true,
        abilities: [{
          ...CANONICAL_ABILITY_CATALOG['ABILITY_EXPOSÉ_REPORT'],
          trigger: 'START_OF_SHIFT'
        }]
      }, 'p1', 'BATTLEFIELD');

      const eq = instantiateCard({
        id: 'eq_silenced_direct',
        name: 'Broadcast Dish',
        cardType: 'EQUIPMENT',
        baseCost: 2,
        influence: 0,
        efficiency: 0,
        stamina: 0,
        equipmentBonus: { efficiency: 2, stamina: 2, grantedKeywords: ['RUSH'] },
        abilities: [{
          abilityId: 'EQ_START_DRAW',
          name: 'Dish Draw',
          trigger: 'START_OF_SHIFT',
          targetFilter: 'SELF',
          effectType: 'DRAW_CARDS',
          primaryValue: 1,
          customDescription: 'Draw 1 card.'
        }]
      }, 'p1', 'BATTLEFIELD');

      host.attachments = [eq];
      recalculateCharacterStats(host);
      p1.battlefield.push({ slotId: 'slot_0', card: host, canAttack: true, enteredTurn: 1 });

      assert.strictEqual(host.efficiency, 5);
      assert.strictEqual(host.maxStamina, 6);
      assert.strictEqual(host.isRush, true);
      assert.strictEqual(host.isFrontDeskGuard, true);

      // Directly Silence Equipment ONLY
      silenceEquipment(eq, host);

      assert.strictEqual(eq.isSilenced, true);
      assert.strictEqual(host.isSilenced, false);
      assert.strictEqual(host.efficiency, 3, 'Silenced Equipment bonus removed');
      assert.strictEqual(host.maxStamina, 4, 'Silenced Equipment stamina bonus clamped safely');
      assert.strictEqual(host.isRush, false, 'Silenced Equipment granted RUSH removed');
      assert.strictEqual(host.isFrontDeskGuard, true, 'Host intrinsic GUARD preserved');

      const handBefore = p1.hand.length;
      dispatchTriggers(state, 'START_OF_SHIFT', {
        trigger: 'START_OF_SHIFT',
        sourceInstanceId: '',
        sourcePlayerId: 'p1'
      });

      assert.strictEqual(p1.hand.length, handBefore, 'Silenced Equipment trigger did NOT fire');
      assert.strictEqual(p2.morale, initP2Morale - 2, 'Host intrinsic trigger still fired cleanly');

      // Cleanse Equipment restores bonuses, keywords, and abilities
      cleanseSilence(eq, state);
      assert.strictEqual(eq.isSilenced, false);
      assert.strictEqual(host.efficiency, 5);
      assert.strictEqual(host.maxStamina, 6);
      assert.strictEqual(host.isRush, true);
    });

    test('cleanseSilence restores host abilities without restoring cleared temporaryStaminaBuffer/temporaryEfficiencyBuffer', () => {
      const state = createReadyMatch();
      const p1 = state.players.p1;
      p1.battlefield = [];

      const host = instantiateCard({
        id: 'host_cleanse_test',
        name: 'Cleanse Target',
        cardType: 'CHARACTER',
        baseCost: 3,
        influence: 1,
        efficiency: 3,
        stamina: 5,
        isFrontDeskGuard: true,
        abilities: [CANONICAL_ABILITY_CATALOG['ABILITY_EXPRESS_CHECKOUT']]
      }, 'p1', 'BATTLEFIELD');
      const eq = instantiateCard({
        id: 'eq_cleanse_test',
        name: 'Cleanse Gear',
        cardType: 'EQUIPMENT',
        baseCost: 2,
        influence: 0,
        efficiency: 0,
        stamina: 0,
        equipmentBonus: { efficiency: 1, stamina: 2 }
      }, 'p1', 'BATTLEFIELD');

      host.attachments = [eq];
      host.temporaryEfficiencyBuffer = 3;
      host.temporaryStaminaBuffer = 4;
      recalculateCharacterStats(host);
      p1.battlefield.push({ slotId: 'slot_0', card: host, canAttack: true, enteredTurn: 1 });
      // Before Silence: 3 + 1 + 3 = 7 eff, 5 + 2 + 4 = 11 maxSta

      resolveAbilityEffect(state, 'p2', 'p2_sil', CANONICAL_ABILITY_CATALOG['ABILITY_ROOT_CAUSE_ANALYSIS'], {
        type: 'CHARACTER',
        characterInstanceId: host.instanceId
      });
      assert.strictEqual(host.isSilenced, true);
      assert.strictEqual(host.temporaryEfficiencyBuffer, 0);
      assert.strictEqual(host.temporaryStaminaBuffer, 0);
      assert.strictEqual(host.efficiency, 3);
      assert.strictEqual(host.maxStamina, 5);

      // Cleanse host -> restores intrinsic abilities & unsilenced Equipment bonuses, but NOT cleared temp buffers!
      cleanseSilence(host, state);
      assert.strictEqual(host.isSilenced, false);
      assert.strictEqual(host.temporaryEfficiencyBuffer, 0);
      assert.strictEqual(host.temporaryStaminaBuffer, 0);
      assert.strictEqual(host.abilities?.length, 1);
      assert.strictEqual(host.isFrontDeskGuard, true);
      assert.strictEqual(host.efficiency, 4, 'Base 3 + Eq 1 = 4 (cleared temp 3 stays gone)');
      assert.strictEqual(host.maxStamina, 7, 'Base 5 + Eq 2 = 7 (cleared temp 4 stays gone)');
    });
  });
});
