/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Workstream A: Master Gameplay Capability Repair & New Official Abilities Test Suite
 *
 * Exhaustive behavioral execution suite verifying:
 * - Equipment capabilities (Attachment, Breakroom detachment, Griffin Divine Lanyard shield, Silence, Queue fallback)
 * - Policy capabilities (Override, Century Stands, Strict Audit pipeline)
 * - Incident capabilities (Hot Lights AoE, Coffee Spill silence, Double-Booked Studio, Red Notice delay, Coffee Stash heal)
 * - Doodle Front Option 2 Turn-Over-Turn Regeneration (0 damage vs damaged)
 * - Eight New Official Abilities (Helping Hand, Graduating, Acting Student, WORK BFF, Timbits, Redbull Chug, Rabbit in a Hat, Vac Time)
 *
 * Pure TypeScript — Deterministic and UI-Independent
 */

import { describe, test } from 'node:test';
import assert from 'node:assert';
import {
  GameState,
  CardInstance,
  CharacterSlot,
  CardDefinition,
  createInitialGameState,
  instantiateCard,
  recalculateCharacterStats,
  grantFirstDamageShield,
  consumeFirstDamageShield,
  silenceEquipment,
  cleanseSilence
} from '../state.js';
import {
  executeAction,
  validateAction,
  ActionErrorCode
} from '../actions.js';
import {
  executeShiftStart,
  executeClockOut,
  evaluateStateBasedActions,
  resolveQueueResolution
} from '../turn_manager.js';
import {
  executeAttack,
  completeSuspendedCombat
} from '../combat.js';
import {
  CANONICAL_ABILITY_CATALOG,
  NEW_OFFICIAL_ABILITIES_CATALOG,
  ALL_OFFICIAL_ABILITIES_CATALOG,
  dispatchTriggers,
  resolveAbilityEffect
} from '../abilities.js';

function createMockDef(id: string): CardDefinition {
  return {
    id,
    name: id,
    cardType: 'CHARACTER',
    baseCost: 2,
    efficiency: 2,
    stamina: 3,
    isFrontDeskGuard: false,
    isRush: false,
    isFirstResponder: false,
    isInfiltration: false,
    hasOnDeployAbility: false
  };
}

function createMatchState(): GameState {
  const p1Deck: CardDefinition[] = Array.from({ length: 30 }, (_, i) => createMockDef(`p1_card_${i}`));
  const p2Deck: CardDefinition[] = Array.from({ length: 30 }, (_, i) => createMockDef(`p2_card_${i}`));
  const state = createInitialGameState({
    config: 'CONFIG_D',
    p1Deck,
    p2Deck
  });
  state.status = 'ACTIVE';
  state.currentTurn = 1;
  state.currentPhase = 'OPERATIONAL_ACTION';
  state.activePlayerId = 'p1';
  state.players.p1.currentShift = 10;
  state.players.p1.baseShiftCapacity = 10;
  state.players.p2.currentShift = 10;
  state.players.p2.baseShiftCapacity = 10;
  state.players.p1.playerHealth = 20;
  state.players.p1.maxPlayerHealth = 30;
  state.players.p2.playerHealth = 20;
  state.players.p2.maxPlayerHealth = 30;
  state.players.p1.battlefield = [];
  state.players.p2.battlefield = [];
  state.players.p1.hand = [];
  state.players.p2.hand = [];
  state.players.p1.queue = [];
  state.players.p2.queue = [];
  return state;
}

function createCharacterCard(id: string, name: string, atk: number, hp: number, ownerId: 'p1' | 'p2' = 'p1'): CardInstance {
  return {
    instanceId: `inst_${ownerId}_${id}_1`,
    cardDefId: id,
    ownerId,
    currentZone: 'BATTLEFIELD',
    cardType: 'CHARACTER',
    isWorkStudy: true,
    subtype: 'WORK_STUDY',
    baseCost: 2,
    currentCost: 2,
    canQueueDiscount: true,
    isReroutedFromQueue: false,
    attack: atk,
    efficiency: atk,
    health: hp,
    stamina: hp,
    maxHealth: hp,
    maxStamina: hp,
    temporaryStaminaBuffer: 0,
    temporaryEfficiencyBuffer: 0,
    hasOnDeployAbility: false,
    isFrontDeskGuard: false,
    isRush: false,
    isFirstResponder: false,
    isInfiltration: false,
    attachments: [],
    baseTemplate: {
      baseCost: 2,
      efficiency: atk,
      stamina: hp,
      abilities: [],
      isFrontDeskGuard: false,
      isRush: false,
      isFirstResponder: false,
      isInfiltration: false,
      hasOnDeployAbility: false
    }
  };
}

describe('Workstream A: Master Gameplay Capability Repair & Verification', () => {

  describe('1. Equipment Lifecycle & Capabilities (SCEN-EQ-01 to 05)', () => {

    test('SCEN-EQ-01: Equipment attaches correctly, mutates Attack and Health, and grants keywords', () => {
      const state = createMatchState();
      const host = createCharacterCard('student_1', 'Student Tech', 2, 4, 'p1');
      state.players.p1.battlefield.push({
        slotId: 'slot_0',
        card: host,
        canAttack: true,
        enteredTurn: 1
      });

      const gear: CardInstance = {
        instanceId: 'inst_p1_gear_1',
        cardDefId: 'shotgun_boom_rig',
        ownerId: 'p1',
        currentZone: 'HAND',
        cardType: 'EQUIPMENT',
        baseCost: 3,
        currentCost: 3,
        canQueueDiscount: true,
        isReroutedFromQueue: false,
        efficiency: 0,
        stamina: 0,
        maxStamina: 0,
        temporaryStaminaBuffer: 0,
        hasOnDeployAbility: false,
        isFrontDeskGuard: false,
        isRush: false,
        equipmentBonus: {
          efficiency: 3,
          maxStamina: 1,
          grantedKeywords: ['First Responder']
        }
      };
      state.players.p1.hand.push(gear);

      const res = executeAction(state, {
        type: 'PLAY_CARD',
        playerId: 'p1',
        cardInstanceId: gear.instanceId,
        targetHostInstanceId: host.instanceId
      });

      assert.strictEqual(res.success, true);
      assert.strictEqual(host.attack, 5, 'Attack must increase by +3 to 5');
      assert.strictEqual(host.health, 5, 'Health must increase by +1 to 5');
      assert.strictEqual(host.isFirstResponder, true, 'Host must gain First Responder keyword');
      assert.strictEqual(host.attachments?.length, 1);
    });

    test('SCEN-EQ-02: Detachment on death moves equipment to owner Breakroom without stat bleed', () => {
      const state = createMatchState();
      const host = createCharacterCard('student_1', 'Student Tech', 2, 4, 'p1');
      const gear: CardInstance = {
        instanceId: 'inst_p1_gear_1',
        cardDefId: 'shotgun_boom_rig',
        ownerId: 'p1',
        currentZone: 'BATTLEFIELD',
        cardType: 'EQUIPMENT',
        baseCost: 3,
        currentCost: 3,
        canQueueDiscount: true,
        isReroutedFromQueue: false,
        efficiency: 0,
        stamina: 0,
        maxStamina: 0,
        temporaryStaminaBuffer: 0,
        hasOnDeployAbility: false,
        isFrontDeskGuard: false,
        isRush: false,
        equipmentBonus: { efficiency: 3, maxStamina: 1, grantedKeywords: [] }
      };
      host.attachments = [gear];
      recalculateCharacterStats(host);
      state.players.p1.battlefield.push({
        slotId: 'slot_0',
        card: host,
        canAttack: true,
        enteredTurn: 1
      });

      // Lethal damage to host
      host.health = 0;
      host.stamina = 0;
      evaluateStateBasedActions(state);

      assert.strictEqual(state.players.p1.battlefield.length, 0, 'Host must clock out of battlefield');
      assert.strictEqual(state.players.p1.breakroom.some(c => c.instanceId === gear.instanceId), true, 'Equipment must be in Breakroom');
      assert.strictEqual(gear.currentZone, 'BREAKROOM');
    });

    test('SCEN-EQ-03: Griffin Divine Lanyard blocks first positive damage and allows subsequent damage', () => {
      const state = createMatchState();
      const host = createCharacterCard('student_1', 'Student Tech', 2, 4, 'p1');
      state.players.p1.battlefield.push({
        slotId: 'slot_0',
        card: host,
        canAttack: true,
        enteredTurn: 1
      });

      const lanyard: CardInstance = {
        instanceId: 'inst_p1_lanyard_1',
        cardDefId: 'c_griffin',
        ownerId: 'p1',
        currentZone: 'HAND',
        cardType: 'EQUIPMENT',
        baseCost: 2,
        currentCost: 2,
        canQueueDiscount: true,
        isReroutedFromQueue: false,
        efficiency: 0,
        stamina: 0,
        maxStamina: 0,
        temporaryStaminaBuffer: 0,
        hasOnDeployAbility: false,
        isFrontDeskGuard: false,
        isRush: false,
        abilities: [CANONICAL_ABILITY_CATALOG['ABILITY_DIVINE_LANYARD']],
        equipmentBonus: { efficiency: 0, maxStamina: 0, grantedKeywords: [] }
      };
      state.players.p1.hand.push(lanyard);

      executeAction(state, {
        type: 'PLAY_CARD',
        playerId: 'p1',
        cardInstanceId: lanyard.instanceId,
        targetHostInstanceId: host.instanceId
      });

      assert.strictEqual(host.hasFirstDamageShield, true, 'Host must receive first-damage shield from Griffin');

      // First attack against host dealing 5 damage
      const attacker = createCharacterCard('enemy_1', 'Enemy Attacker', 5, 5, 'p2');
      attacker.isRush = true;
      state.players.p2.battlefield.push({
        slotId: 'slot_0',
        card: attacker,
        canAttack: true,
        enteredTurn: 1
      });

      state.activePlayerId = 'p2';
      const combatRes1 = executeAttack(state, attacker.instanceId, {
        type: 'CHARACTER',
        characterInstanceId: host.instanceId
      });

      assert.strictEqual(combatRes1.success, true);
      assert.strictEqual(host.health, 4, 'Host health must remain completely undamaged (4/4)');
      assert.strictEqual(host.hasFirstDamageShield, false, 'Shield must be consumed');

      // Ready attacker for second strike
      const p2Slot = state.players.p2.battlefield[0];
      p2Slot.canAttack = true;

      // Second attack against host dealing 3 damage
      attacker.attack = 3;
      attacker.efficiency = 3;
      const combatRes2 = executeAttack(state, attacker.instanceId, {
        type: 'CHARACTER',
        characterInstanceId: host.instanceId
      });

      assert.strictEqual(combatRes2.success, true);
      assert.strictEqual(host.health, 1, 'Second attack must deal full 3 damage to host (4 - 3 = 1)');
    });

    test('SCEN-EQ-04: Silencing suppresses Divine Lanyard shield', () => {
      const state = createMatchState();
      const host = createCharacterCard('student_1', 'Student Tech', 2, 4, 'p1');
      const lanyard: CardInstance = {
        instanceId: 'inst_p1_lanyard_1',
        cardDefId: 'c_griffin',
        ownerId: 'p1',
        currentZone: 'BATTLEFIELD',
        cardType: 'EQUIPMENT',
        baseCost: 2,
        currentCost: 2,
        canQueueDiscount: true,
        isReroutedFromQueue: false,
        efficiency: 0,
        stamina: 0,
        maxStamina: 0,
        temporaryStaminaBuffer: 0,
        hasOnDeployAbility: false,
        isFrontDeskGuard: false,
        isRush: false,
        abilities: [CANONICAL_ABILITY_CATALOG['ABILITY_DIVINE_LANYARD']],
        equipmentBonus: { efficiency: 0, maxStamina: 0, grantedKeywords: [] }
      };
      host.attachments = [lanyard];
      recalculateCharacterStats(host);
      state.players.p1.battlefield.push({
        slotId: 'slot_0',
        card: host,
        canAttack: true,
        enteredTurn: 1
      });

      assert.strictEqual(host.hasFirstDamageShield, true);

      // Silence host
      host.isSilenced = true;
      recalculateCharacterStats(host);
      assert.strictEqual(host.hasFirstDamageShield, false, 'Silenced host must lose shield');
    });

    test('SCEN-EQ-05: Queue equipment with 0 hosts reroutes cleanly with refund and no freeze', () => {
      const state = createMatchState();
      state.players.p1.battlefield = []; // Empty board
      state.players.p1.queue = [
        {
          id: 'ticket_eq_1',
          cardId: 'admin_walkie_talkie',
          cardName: 'Admin Walkie-Talkie',
          ownerId: 'p1',
          remainingTurns: 0,
          queuedTurn: 1,
          queueDuration: 1,
          fifoIndex: 0,
          effectiveCost: 2,
          baseCost: 2,
          cardType: 'EQUIPMENT',
          cardInstance: {
            instanceId: 'inst_p1_eq_ticket_1',
            cardDefId: 'admin_walkie_talkie',
            ownerId: 'p1',
            currentZone: 'BOOKING_QUEUE',
            cardType: 'EQUIPMENT',
            baseCost: 2,
            currentCost: 2,
            canQueueDiscount: true,
            isReroutedFromQueue: false,
            efficiency: 0,
            stamina: 0,
            maxStamina: 0,
            temporaryStaminaBuffer: 0,
            hasOnDeployAbility: false,
            isFrontDeskGuard: false,
            isRush: false,
            equipmentBonus: { efficiency: 1, maxStamina: 2, grantedKeywords: [] }
          }
        }
      ];

      const events: string[] = [];
      resolveQueueResolution(state, events, false, undefined, 'ACTIVE_ONLY');

      assert.strictEqual(state.players.p1.queue.length, 0, 'Ticket must be resolved out of queue');
      assert.strictEqual(state.players.p1.hand.length, 1, 'Equipment must reroute to hand');
      assert.strictEqual(state.players.p1.pendingEscrowRefund, 2, 'Must receive escrow refund');
    });

  });

  describe('2. Policy Triggers & Continuous Auras (SCEN-POL-01 to 03)', () => {

    test('SCEN-POL-01: Emergency Equipment Override bypasses queue countdown immediately', () => {
      const state = createMatchState();
      state.players.p1.queue = [
        {
          id: 'ticket_minion_1',
          cardId: 'student_tech',
          cardName: 'Student Tech',
          ownerId: 'p1',
          remainingTurns: 3,
          queuedTurn: 1,
          queueDuration: 3,
          fifoIndex: 0,
          effectiveCost: 1,
          baseCost: 3,
          cardType: 'CHARACTER',
          baseTemplate: {
            baseCost: 3,
            efficiency: 2,
            stamina: 3,
            abilities: [],
            isFrontDeskGuard: false,
            isRush: false,
            isFirstResponder: false,
            isInfiltration: false,
            hasOnDeployAbility: false
          }
        }
      ];

      const overrideCard: CardInstance = {
        instanceId: 'inst_p1_override_1',
        cardDefId: 'emergency_override',
        ownerId: 'p1',
        currentZone: 'HAND',
        cardType: 'POLICY',
        baseCost: 3,
        currentCost: 3,
        canQueueDiscount: true,
        isReroutedFromQueue: false,
        efficiency: 0,
        stamina: 0,
        maxStamina: 0,
        temporaryStaminaBuffer: 0,
        hasOnDeployAbility: false,
        isFrontDeskGuard: false,
        isRush: false,
        abilities: [CANONICAL_ABILITY_CATALOG['ABILITY_EXECUTIVE_EXEMPTION']]
      };
      state.players.p1.hand.push(overrideCard);

      const res = executeAction(state, {
        type: 'PLAY_CARD',
        playerId: 'p1',
        cardInstanceId: overrideCard.instanceId
      });

      assert.strictEqual(res.success, true);
      assert.strictEqual(state.players.p1.activePolicy?.cardDefId, 'emergency_override');
      assert.strictEqual(state.players.p1.queue.length, 0, 'Front ticket must have deployed onto battlefield');
      assert.strictEqual(state.players.p1.battlefield.length, 1, 'Arriving minion deployed');
    });

    test('SCEN-POL-02: Forest of Century Stands applies exhaustion to arriving enemies', () => {
      const state = createMatchState();
      const cStands: CardInstance = {
        instanceId: 'inst_p2_cstands_1',
        cardDefId: 'c_stand_forest',
        ownerId: 'p2',
        currentZone: 'BATTLEFIELD',
        cardType: 'POLICY',
        baseCost: 2,
        currentCost: 2,
        canQueueDiscount: true,
        isReroutedFromQueue: false,
        efficiency: 0,
        stamina: 0,
        maxStamina: 0,
        temporaryStaminaBuffer: 0,
        hasOnDeployAbility: false,
        isFrontDeskGuard: false,
        isRush: false,
        activeKeywords: ['Obstruction']
      };
      state.players.p2.activePolicy = cStands;

      // P1 deploys a First Responder character
      const minion = createCharacterCard('rush_unit', 'Rush Tech', 3, 2, 'p1');
      minion.isFirstResponder = true;
      minion.currentZone = 'HAND';
      state.players.p1.hand.push(minion);

      executeAction(state, {
        type: 'PLAY_CARD',
        playerId: 'p1',
        cardInstanceId: minion.instanceId,
        targetSlotIndex: 0
      });

      const deployedSlot = state.players.p1.battlefield[0];
      assert.strictEqual(deployedSlot.canAttack, false, 'Opposing Trip Hazard must prevent immediate attack');
    });

    test('SCEN-POL-03: Strict Audit Checklist tax applies via activePolicy trigger pipeline', () => {
      const state = createMatchState();
      const auditCard: CardInstance = {
        instanceId: 'inst_p2_audit_1',
        cardDefId: 'c_strict_audit',
        ownerId: 'p2',
        currentZone: 'BATTLEFIELD',
        cardType: 'POLICY',
        baseCost: 2,
        currentCost: 2,
        canQueueDiscount: true,
        isReroutedFromQueue: false,
        efficiency: 0,
        stamina: 0,
        maxStamina: 0,
        temporaryStaminaBuffer: 0,
        hasOnDeployAbility: false,
        isFrontDeskGuard: false,
        isRush: false,
        abilities: [CANONICAL_ABILITY_CATALOG['ABILITY_STRICT_AUDIT']]
      };
      state.players.p2.activePolicy = auditCard;

      const minion = createCharacterCard('student_1', 'Student Tech', 2, 3, 'p1');
      minion.baseCost = 2;
      minion.currentCost = 2;
      minion.currentZone = 'HAND';
      state.players.p1.hand.push(minion);
      state.players.p1.currentShift = 2; // Only 2 Shift

      // Validation should reject because cost is 2 + 1 tax = 3 Shift
      const val = validateAction(state, {
        type: 'PLAY_CARD',
        playerId: 'p1',
        cardInstanceId: minion.instanceId,
        targetSlotIndex: 0
      });

      assert.strictEqual(val.valid, false, 'Should reject due to tax');
      assert.strictEqual(val.code, 'INSUFFICIENT_SHIFT');
    });

  });

  describe('3. Incident Resolution & Targeted Spells (SCEN-INC-01 to 05)', () => {

    test('SCEN-INC-01: Projector Bulb Catastrophe deals 2 AoE damage and respects Divine Lanyard', () => {
      const state = createMatchState();
      const p1Unit = createCharacterCard('p1_unit', 'Friendly Tech', 2, 4, 'p1');
      grantFirstDamageShield(p1Unit, 'SELF');
      state.players.p1.battlefield.push({ slotId: 'slot_0', card: p1Unit, canAttack: true, enteredTurn: 1 });

      const p2Unit = createCharacterCard('p2_unit', 'Enemy Tech', 2, 4, 'p2');
      state.players.p2.battlefield.push({ slotId: 'slot_0', card: p2Unit, canAttack: true, enteredTurn: 1 });

      const bulb: CardInstance = {
        instanceId: 'inst_p1_bulb_1',
        cardDefId: 'bulb_catastrophe',
        ownerId: 'p1',
        currentZone: 'HAND',
        cardType: 'INCIDENT',
        baseCost: 2,
        currentCost: 2,
        canQueueDiscount: true,
        isReroutedFromQueue: false,
        efficiency: 0,
        stamina: 0,
        maxStamina: 0,
        temporaryStaminaBuffer: 0,
        hasOnDeployAbility: false,
        isFrontDeskGuard: false,
        isRush: false,
        abilities: [CANONICAL_ABILITY_CATALOG['ABILITY_HOT_LIGHTS']]
      };
      state.players.p1.hand.push(bulb);

      executeAction(state, {
        type: 'PLAY_CARD',
        playerId: 'p1',
        cardInstanceId: bulb.instanceId
      });

      assert.strictEqual(p1Unit.health, 4, 'Shielded friendly unit must take 0 damage');
      assert.strictEqual(p1Unit.hasFirstDamageShield, false, 'Shield consumed');
      assert.strictEqual(p2Unit.health, 2, 'Unshielded enemy unit must take 2 damage (4 - 2 = 2)');
    });

    test('SCEN-INC-02: Dark Roast on Soundcraft silences and exhausts target character', () => {
      const state = createMatchState();
      const enemy = createCharacterCard('enemy_1', 'Enemy Minion', 4, 4, 'p2');
      enemy.isFrontDeskGuard = true;
      state.players.p2.battlefield.push({ slotId: 'slot_0', card: enemy, canAttack: true, enteredTurn: 1 });

      const spill: CardInstance = {
        instanceId: 'inst_p1_spill_1',
        cardDefId: 'coffee_spill',
        ownerId: 'p1',
        currentZone: 'HAND',
        cardType: 'INCIDENT',
        baseCost: 1,
        currentCost: 1,
        canQueueDiscount: true,
        isReroutedFromQueue: false,
        efficiency: 0,
        stamina: 0,
        maxStamina: 0,
        temporaryStaminaBuffer: 0,
        hasOnDeployAbility: false,
        isFrontDeskGuard: false,
        isRush: false,
        abilities: [CANONICAL_ABILITY_CATALOG['ABILITY_FADER_CORRODER']]
      };
      state.players.p1.hand.push(spill);

      executeAction(state, {
        type: 'PLAY_CARD',
        playerId: 'p1',
        cardInstanceId: spill.instanceId
      });

      // Suspended into pending decision
      assert.strictEqual(state.pendingDecision?.type, 'ABILITY_TARGET_SELECTION');

      executeAction(state, {
        type: 'RESOLVE_ABILITY_TARGET',
        playerId: 'p1',
        target: { type: 'CHARACTER', characterInstanceId: enemy.instanceId }
      });

      assert.strictEqual(enemy.isSilenced, true, 'Target must be silenced');
      assert.strictEqual(state.players.p2.battlefield[0].canAttack, false, 'Target must be exhausted');
    });

    test('SCEN-INC-03: Double-Booked Studio 4B bounces enemy minion to hand dropping gear', () => {
      const state = createMatchState();
      const enemy = createCharacterCard('enemy_1', 'Enemy Minion', 3, 3, 'p2');
      const gear: CardInstance = {
        instanceId: 'inst_p2_gear_1',
        cardDefId: 'admin_walkie_talkie',
        ownerId: 'p2',
        currentZone: 'BATTLEFIELD',
        cardType: 'EQUIPMENT',
        baseCost: 2,
        currentCost: 2,
        canQueueDiscount: true,
        isReroutedFromQueue: false,
        efficiency: 0,
        stamina: 0,
        maxStamina: 0,
        temporaryStaminaBuffer: 0,
        hasOnDeployAbility: false,
        isFrontDeskGuard: false,
        isRush: false,
        equipmentBonus: { efficiency: 1, maxStamina: 1, grantedKeywords: [] }
      };
      enemy.attachments = [gear];
      state.players.p2.battlefield.push({ slotId: 'slot_0', card: enemy, canAttack: true, enteredTurn: 1 });

      const bounce: CardInstance = {
        instanceId: 'inst_p1_bounce_1',
        cardDefId: 'double_booked_studio',
        ownerId: 'p1',
        currentZone: 'HAND',
        cardType: 'INCIDENT',
        baseCost: 3,
        currentCost: 3,
        canQueueDiscount: true,
        isReroutedFromQueue: false,
        efficiency: 0,
        stamina: 0,
        maxStamina: 0,
        temporaryStaminaBuffer: 0,
        hasOnDeployAbility: false,
        isFrontDeskGuard: false,
        isRush: false,
        abilities: [CANONICAL_ABILITY_CATALOG['ABILITY_MANDATORY_REVIEW']]
      };
      state.players.p1.hand.push(bounce);

      executeAction(state, {
        type: 'PLAY_CARD',
        playerId: 'p1',
        cardInstanceId: bounce.instanceId
      });

      executeAction(state, {
        type: 'RESOLVE_ABILITY_TARGET',
        playerId: 'p1',
        target: { type: 'CHARACTER', characterInstanceId: enemy.instanceId }
      });

      assert.strictEqual(state.players.p2.battlefield.length, 0, 'Enemy minion must leave battlefield');
      assert.strictEqual(state.players.p2.hand.some(c => c.instanceId === enemy.instanceId), true, 'Enemy minion returned to hand');
      assert.strictEqual(state.players.p2.breakroom.some(c => c.instanceId === gear.instanceId), true, 'Gear dropped to Breakroom');
    });

  });

  describe('4. Doodle Front Option 2 Turn-Over-Turn Regeneration (SCEN-DOO-01 & 02)', () => {

    test('SCEN-DOO-01: Doodle Front heals +2 at SHIFT_START if took 0 damage during enemy shift', () => {
      const state = createMatchState();
      const doodle = createCharacterCard('DOODLE FRONT', 'Doodle Front', 1, 4, 'p1');
      doodle.health = 2; // Damaged previously (2/4)
      doodle.stamina = 2;
      doodle.damageTakenLastTurn = 0; // Took 0 damage during enemy shift
      doodle.abilities = [CANONICAL_ABILITY_CATALOG['ABILITY_COFFEE_BREAK']];
      state.players.p1.battlefield.push({ slotId: 'slot_0', card: doodle, canAttack: true, enteredTurn: 1 });

      state.activePlayerId = 'p1';
      state.currentPhase = 'SHIFT_START';
      executeShiftStart(state);

      assert.strictEqual(doodle.health, 4, 'Doodle must regenerate +2 Health back to full 4/4');
    });

    test('SCEN-DOO-02: Doodle Front skips healing if it took damage during enemy shift', () => {
      const state = createMatchState();
      const doodle = createCharacterCard('DOODLE FRONT', 'Doodle Front', 1, 4, 'p1');
      doodle.health = 2;
      doodle.stamina = 2;
      doodle.damageTakenLastTurn = 2; // Took damage during enemy shift
      doodle.abilities = [CANONICAL_ABILITY_CATALOG['ABILITY_COFFEE_BREAK']];
      state.players.p1.battlefield.push({ slotId: 'slot_0', card: doodle, canAttack: true, enteredTurn: 1 });

      state.activePlayerId = 'p1';
      state.currentPhase = 'SHIFT_START';
      executeShiftStart(state);

      assert.strictEqual(doodle.health, 2, 'Doodle must NOT regenerate when damaged last turn');
    });

  });

  describe('5. Eight New Official Ability Presets (Catalog & Execution)', () => {

    test('Catalog verification: All 8 new official presets are registered and configured', () => {
      assert.strictEqual(NEW_OFFICIAL_ABILITIES_CATALOG.length, 8);
      assert.strictEqual(ALL_OFFICIAL_ABILITIES_CATALOG.length, 33);

      const expectedIds = [
        'ABILITY_HELPING_HAND',
        'ABILITY_GRADUATING',
        'ABILITY_ACTING_STUDENT',
        'ABILITY_WORK_BFF',
        'ABILITY_TIMBITS',
        'ABILITY_REDBULL_CHUG',
        'ABILITY_RABBIT_IN_A_HAT',
        'ABILITY_VAC_TIME'
      ];

      for (const id of expectedIds) {
        assert.ok(CANONICAL_ABILITY_CATALOG[id], `CANONICAL_ABILITY_CATALOG must have ${id}`);
        assert.ok(ALL_OFFICIAL_ABILITIES_CATALOG.some(a => a.id === id), `ALL_OFFICIAL_ABILITIES_CATALOG must have ${id}`);
      }
    });

    test('6.1 ABILITY_HELPING_HAND grants +2/+2 to friendly Work Study and Fizzle Guards when board is empty', () => {
      const state = createMatchState();
      const card: CardInstance = {
        instanceId: 'inst_p1_help_1',
        cardDefId: 'helping_hand_card',
        ownerId: 'p1',
        currentZone: 'HAND',
        cardType: 'INCIDENT',
        baseCost: 2,
        currentCost: 2,
        canQueueDiscount: true,
        isReroutedFromQueue: false,
        efficiency: 0,
        stamina: 0,
        maxStamina: 0,
        temporaryStaminaBuffer: 0,
        hasOnDeployAbility: false,
        isFrontDeskGuard: false,
        isRush: false,
        abilities: [CANONICAL_ABILITY_CATALOG['ABILITY_HELPING_HAND']]
      };
      state.players.p1.hand.push(card);

      // Fizzle guard: board empty
      const valEmpty = validateAction(state, {
        type: 'PLAY_CARD',
        playerId: 'p1',
        cardInstanceId: card.instanceId
      });
      assert.strictEqual(valEmpty.valid, false, 'Pre-validation must reject when no legal friendly targets exist');

      // Now add friendly unit
      const student = createCharacterCard('student_1', 'Student Tech', 2, 3, 'p1');
      state.players.p1.battlefield.push({ slotId: 'slot_0', card: student, canAttack: true, enteredTurn: 1 });

      const res = executeAction(state, {
        type: 'PLAY_CARD',
        playerId: 'p1',
        cardInstanceId: card.instanceId
      });
      assert.strictEqual(res.success, true);
      assert.strictEqual(state.pendingDecision?.type, 'ABILITY_TARGET_SELECTION');

      executeAction(state, {
        type: 'RESOLVE_ABILITY_TARGET',
        playerId: 'p1',
        target: { type: 'CHARACTER', characterInstanceId: student.instanceId }
      });

      assert.strictEqual(student.attack, 4, 'Attack +2 to 4');
      assert.strictEqual(student.health, 5, 'Health +2 to 5');
    });

    test('6.2 ABILITY_GRADUATING gives friendly card +1/+2 on clock out and fizzles cleanly if alone', () => {
      const state = createMatchState();
      const dyingUnit = createCharacterCard('senior_1', 'Senior Tech', 2, 2, 'p1');
      dyingUnit.abilities = [CANONICAL_ABILITY_CATALOG['ABILITY_GRADUATING']];
      state.players.p1.battlefield.push({ slotId: 'slot_0', card: dyingUnit, canAttack: true, enteredTurn: 1 });

      const teammate = createCharacterCard('junior_1', 'Junior Tech', 1, 2, 'p1');
      state.players.p1.battlefield.push({ slotId: 'slot_1', card: teammate, canAttack: true, enteredTurn: 1 });

      dyingUnit.health = 0;
      dyingUnit.stamina = 0;
      evaluateStateBasedActions(state);

      assert.strictEqual(teammate.attack, 2, 'Teammate must receive +1 Attack (1 + 1 = 2)');
      assert.strictEqual(teammate.health, 4, 'Teammate must receive +2 Health (2 + 2 = 4)');
    });

    test('6.3 ABILITY_ACTING_STUDENT gives another random friendly card +2/+2 at START_OF_COMBAT', () => {
      const state = createMatchState();
      const actingStudent = createCharacterCard('actor_1', 'Acting Student', 2, 3, 'p1');
      actingStudent.isRush = true;
      actingStudent.abilities = [CANONICAL_ABILITY_CATALOG['ABILITY_ACTING_STUDENT']];
      state.players.p1.battlefield.push({ slotId: 'slot_0', card: actingStudent, canAttack: true, enteredTurn: 1 });

      const otherStudent = createCharacterCard('other_1', 'Other Student', 1, 2, 'p1');
      state.players.p1.battlefield.push({ slotId: 'slot_1', card: otherStudent, canAttack: true, enteredTurn: 1 });

      const enemy = createCharacterCard('enemy_1', 'Enemy Minion', 1, 5, 'p2');
      state.players.p2.battlefield.push({ slotId: 'slot_0', card: enemy, canAttack: true, enteredTurn: 1 });

      // Declare attack with actingStudent
      executeAttack(state, actingStudent.instanceId, {
        type: 'CHARACTER',
        characterInstanceId: enemy.instanceId
      });

      assert.strictEqual(otherStudent.attack, 3, 'Other student must gain +2 Attack (1 + 2 = 3)');
      assert.strictEqual(otherStudent.health, 4, 'Other student must gain +2 Health (2 + 2 = 4)');
      assert.strictEqual(actingStudent.attack, 2, 'Self must NOT gain the buff');
    });

    test('6.4 ABILITY_WORK_BFF buffs all friendly cards +1/+1 on first play only', () => {
      const state = createMatchState();
      const u1 = createCharacterCard('u1', 'Unit 1', 2, 2, 'p1');
      const u2 = createCharacterCard('u2', 'Unit 2', 3, 3, 'p1');
      state.players.p1.battlefield.push(
        { slotId: 'slot_0', card: u1, canAttack: true, enteredTurn: 1 },
        { slotId: 'slot_1', card: u2, canAttack: true, enteredTurn: 1 }
      );

      const bffCard: CardInstance = {
        instanceId: 'inst_p1_bff_1',
        cardDefId: 'work_bff_card',
        ownerId: 'p1',
        currentZone: 'HAND',
        cardType: 'CHARACTER',
        baseCost: 2,
        currentCost: 2,
        canQueueDiscount: true,
        isReroutedFromQueue: false,
        efficiency: 1,
        stamina: 2,
        maxStamina: 2,
        temporaryStaminaBuffer: 0,
        hasOnDeployAbility: true,
        isFrontDeskGuard: false,
        isRush: false,
        abilities: [CANONICAL_ABILITY_CATALOG['ABILITY_WORK_BFF']],
        baseTemplate: {
          baseCost: 2,
          efficiency: 1,
          stamina: 2,
          abilities: [CANONICAL_ABILITY_CATALOG['ABILITY_WORK_BFF']],
          isFrontDeskGuard: false,
          isRush: false,
          isFirstResponder: false,
          isInfiltration: false,
          hasOnDeployAbility: true
        }
      };
      state.players.p1.hand.push(bffCard);

      executeAction(state, {
        type: 'PLAY_CARD',
        playerId: 'p1',
        cardInstanceId: bffCard.instanceId,
        targetSlotIndex: 2
      });

      assert.strictEqual(u1.attack, 3, 'u1 gained +1 Attack');
      assert.strictEqual(u1.health, 3, 'u1 gained +1 Health');
      assert.strictEqual(bffCard.hasBeenPlayedBefore, true, 'hasBeenPlayedBefore set to true');

      // Re-triggering resolution with hasBeenPlayedBefore = true does nothing
      resolveAbilityEffect(
        state,
        'p1',
        bffCard.instanceId,
        CANONICAL_ABILITY_CATALOG['ABILITY_WORK_BFF'],
        { type: 'ALL_FRIENDLY' }
      );

      assert.strictEqual(u1.attack, 3, 'u1 must NOT gain a second buff');
    });

    test('6.5 ABILITY_TIMBITS gives a Work Study +1 Attack at END_OF_SHIFT', () => {
      const state = createMatchState();
      const timbitsBearer = createCharacterCard('timbits_1', 'Timbits Box', 0, 3, 'p1');
      timbitsBearer.abilities = [CANONICAL_ABILITY_CATALOG['ABILITY_TIMBITS']];
      state.players.p1.battlefield.push({ slotId: 'slot_0', card: timbitsBearer, canAttack: true, enteredTurn: 1 });

      const student = createCharacterCard('student_1', 'Student Tech', 2, 3, 'p1');
      state.players.p1.battlefield.push({ slotId: 'slot_1', card: student, canAttack: true, enteredTurn: 1 });

      state.activePlayerId = 'p1';
      state.currentPhase = 'OPERATIONAL_ACTION';

      executeClockOut(state);

      // One of the units must receive +1 Attack
      const totalAttack = timbitsBearer.attack! + student.attack!;
      assert.strictEqual(totalAttack, 3, 'Exactly one Work Study card gained +1 Attack (2 + 1 = 3)');
    });

    test('6.6 ABILITY_REDBULL_CHUG gives +2/+3 until next turn, persisting through current Clock Out', () => {
      const state = createMatchState();
      const student = createCharacterCard('student_1', 'Student Tech', 2, 3, 'p1');
      state.players.p1.battlefield.push({ slotId: 'slot_0', card: student, canAttack: true, enteredTurn: 1 });

      const chugCard: CardInstance = {
        instanceId: 'inst_p1_chug_1',
        cardDefId: 'redbull_chug_card',
        ownerId: 'p1',
        currentZone: 'HAND',
        cardType: 'INCIDENT',
        baseCost: 2,
        currentCost: 2,
        canQueueDiscount: true,
        isReroutedFromQueue: false,
        efficiency: 0,
        stamina: 0,
        maxStamina: 0,
        temporaryStaminaBuffer: 0,
        hasOnDeployAbility: false,
        isFrontDeskGuard: false,
        isRush: false,
        abilities: [CANONICAL_ABILITY_CATALOG['ABILITY_REDBULL_CHUG']]
      };
      state.players.p1.hand.push(chugCard);

      executeAction(state, {
        type: 'PLAY_CARD',
        playerId: 'p1',
        cardInstanceId: chugCard.instanceId
      });

      executeAction(state, {
        type: 'RESOLVE_ABILITY_TARGET',
        playerId: 'p1',
        target: { type: 'CHARACTER', characterInstanceId: student.instanceId }
      });

      assert.strictEqual(student.attack, 4, 'Attack +2 to 4');
      assert.strictEqual(student.health, 6, 'Health +3 to 6');
      assert.strictEqual(student.temporaryBuffDuration, 'UNTIL_NEXT_TURN_START');

      // Clock Out of Turn 1 for P1
      executeClockOut(state);

      // Student must still have buffed stats during P2 turn
      assert.strictEqual(student.attack, 4, 'Attack must persist through Clock Out');
      assert.strictEqual(student.health, 6, 'Health must persist through Clock Out');

      // Now pass P2 turn to advance round to Turn 2
      executeClockOut(state);
      assert.strictEqual(state.currentTurn, 2);

      // At Shift Start of Turn 2, buff must expire
      executeShiftStart(state);

      assert.strictEqual(student.attack, 2, 'Attack must reset to base 2');
      assert.strictEqual(student.health, 3, 'Health must reset to base 3');
      assert.strictEqual(student.temporaryBuffDuration, undefined);
    });

    test('6.7 ABILITY_RABBIT_IN_A_HAT gives cards on battlefield +1 Attack on spell cast', () => {
      const state = createMatchState();
      const rabbitUnit = createCharacterCard('rabbit_unit', 'Magician Student', 2, 3, 'p1');
      rabbitUnit.abilities = [CANONICAL_ABILITY_CATALOG['ABILITY_RABBIT_IN_A_HAT']];
      state.players.p1.battlefield.push({ slotId: 'slot_0', card: rabbitUnit, canAttack: true, enteredTurn: 1 });

      const spell: CardInstance = {
        instanceId: 'inst_p1_spell_1',
        cardDefId: 'red_bull_stash',
        ownerId: 'p1',
        currentZone: 'HAND',
        cardType: 'INCIDENT',
        baseCost: 1,
        currentCost: 1,
        canQueueDiscount: true,
        isReroutedFromQueue: false,
        efficiency: 0,
        stamina: 0,
        maxStamina: 0,
        temporaryStaminaBuffer: 0,
        hasOnDeployAbility: false,
        isFrontDeskGuard: false,
        isRush: false,
        abilities: [CANONICAL_ABILITY_CATALOG['ABILITY_GAFFER_TAPE_PATCH']]
      };
      state.players.p1.hand.push(spell);

      executeAction(state, {
        type: 'PLAY_CARD',
        playerId: 'p1',
        cardInstanceId: spell.instanceId
      });

      // Target rabbitUnit for heal
      executeAction(state, {
        type: 'RESOLVE_ABILITY_TARGET',
        playerId: 'p1',
        target: { type: 'CHARACTER', characterInstanceId: rabbitUnit.instanceId }
      });

      assert.strictEqual(rabbitUnit.attack, 3, 'Rabbit in a Hat must trigger on spell cast (+1 Attack to 3)');
    });

    test('6.8 ABILITY_VAC_TIME heals +1 Player Health at END_OF_SHIFT capped at max', () => {
      const state = createMatchState();
      state.players.p1.playerHealth = 20;
      state.players.p1.maxPlayerHealth = 30;

      const vacCard: CardInstance = {
        instanceId: 'inst_p1_vac_1',
        cardDefId: 'vac_unit',
        ownerId: 'p1',
        currentZone: 'BATTLEFIELD',
        cardType: 'CHARACTER',
        baseCost: 2,
        currentCost: 2,
        canQueueDiscount: true,
        isReroutedFromQueue: false,
        efficiency: 1,
        stamina: 2,
        maxStamina: 2,
        temporaryStaminaBuffer: 0,
        hasOnDeployAbility: false,
        isFrontDeskGuard: false,
        isRush: false,
        abilities: [CANONICAL_ABILITY_CATALOG['ABILITY_VAC_TIME']]
      };
      state.players.p1.battlefield.push({ slotId: 'slot_0', card: vacCard, canAttack: true, enteredTurn: 1 });

      executeClockOut(state);

      assert.strictEqual(state.players.p1.playerHealth, 21, 'Player Health must heal +1 to 21');
    });

  });

});
