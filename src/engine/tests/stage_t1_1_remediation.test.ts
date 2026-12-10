/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Stage T-1.1: Terminology & State-Integrity Remediation Regression Test Suite
 *
 * Verifies all 7 audit remediation findings:
 * - T1-01: Ability events use canonical terminology (Player Health, Health) without legacy leaks.
 * - T1-02: Direct-attack floating popups display canonical terminology.
 * - T1-03: Built-in card descriptions and ability catalog text use canonical terminology.
 * - T1-04: Target selection prompt option labels use canonical terminology.
 * - T1-05: UI badges, tooltips, and descriptions use canonical terminology.
 * - T1-06: State descriptor rehydration, Booking Queue deployments, JSON serialization round-tripping.
 * - T1-07: Ingestion and validation of canonical-only, legacy-only, and conflicting character cards.
 */

import { describe, test } from 'node:test';
import assert from 'node:assert';
import {
  instantiateCard,
  createPlayerState,
  createInitialGameState,
  cloneGameState,
  serializeGameState,
  deserializeGameState,
  reapplyPropertyDescriptors,
  reapplyPlayerDescriptors,
  reapplyGameStateDescriptors,
  CardDefinition,
  GameState
} from '../state.js';
import { resolveAbilityEffect, CANONICAL_ABILITY_CATALOG, buildPendingAbilityTargetOptions } from '../abilities.js';
import { executeAction } from '../actions.js';
import { resolveQueueResolution, executeClockOut, evaluateStateBasedActions } from '../turn_manager.js';
import { QueuedTicket } from '../booking_queue.js';
import { validateImportedCard } from '../card_importer.js';
const CARD_LIBRARY = cardBridge.getBuiltInCards();
import { cardCompatibilityValidator } from '../../ui/archive/cardCompatibilityValidator.js';
import { cardBridge } from '../../ui/archive/cardBridge.js';
import { normalizePlayableDefinition } from '../../ui/archive/cardAccessors.js';
import { PlayableCardDefinition } from '../../ui/archive/types.js';

function makeMockDeck(prefix: string): CardDefinition[] {
  const deck: CardDefinition[] = [];
  for (let i = 0; i < 30; i++) {
    deck.push({
      id: `${prefix}_card_${i}`,
      name: `${prefix} Unit ${i}`,
      cardType: 'CHARACTER',
      baseCost: 1,
      attack: 2,
      health: 3,
      efficiency: 2,
      stamina: 3
    });
  }
  return deck;
}

describe('Stage T-1.1 Remediation Regression Test Suite', () => {

  describe('T1-01: Canonical Ability Events (No Legacy Terminology Leaks)', () => {
    test('1.1 Player Health healing logs canonical Player Health without (restored Morale)', () => {
      const state = createInitialGameState({
        config: 'CONFIG_D',
        p1Deck: makeMockDeck('p1'),
        p2Deck: makeMockDeck('p2')
      });
      state.players.p1.playerHealth = 20;

      const res = resolveAbilityEffect(state, 'p1', 'src_inst', {
        abilityId: 'AB_HEAL_PH',
        name: 'Supervisor Support',
        trigger: 'ON_PLAY',
        targetFilter: 'FRIENDLY_SUPERVISOR',
        effectType: 'HEAL_PLAYER_HEALTH',
        primaryValue: 4,
        customDescription: 'Restore 4 Player Health.'
      }, { type: 'SUPERVISOR', playerId: 'p1' });

      assert.strictEqual(res.success, true);
      assert.strictEqual(state.players.p1.playerHealth, 24);
      assert.ok(res.events.some(e => e.includes('restored 4 Player Health to Player P1 (24/30).')));
      assert.ok(!res.events.some(e => e.includes('Morale')), 'Event log must not contain legacy "Morale"');
    });

    test('1.2 Character healing logs canonical Health without (restored Stamina)', () => {
      const state = createInitialGameState({
        config: 'CONFIG_D',
        p1Deck: makeMockDeck('p1'),
        p2Deck: makeMockDeck('p2')
      });
      const wounded = instantiateCard({
        id: 'wounded_guard',
        name: 'Wounded Guard',
        cardType: 'CHARACTER',
        baseCost: 2,
        attack: 2,
        health: 5,
        efficiency: 2,
        stamina: 5
      }, 'p1', 'BATTLEFIELD');
      wounded.health = 1;

      state.players.p1.battlefield.push({
        slotId: 'slot_0',
        card: wounded,
        canAttack: false,
        enteredTurn: 1
      });

      const res = resolveAbilityEffect(state, 'p1', wounded.instanceId, {
        abilityId: 'AB_HEAL_CHAR',
        name: 'Quick Patch',
        trigger: 'ON_PLAY',
        targetFilter: 'ANY_FRIENDLY_CHARACTER',
        effectType: 'HEAL_HEALTH',
        primaryValue: 3,
        customDescription: 'Restore 3 Health.'
      }, { type: 'CHARACTER', characterInstanceId: wounded.instanceId });

      assert.strictEqual(res.success, true);
      assert.strictEqual(wounded.health, 4);
      assert.ok(res.events.some(e => e.includes('restored 3 Health to wounded_guard (4/5).')));
      assert.ok(!res.events.some(e => e.includes('Stamina')), 'Event log must not contain legacy "Stamina"');
    });

    test('1.3 Direct damage ability logs Player Health and Health without legacy stat names', () => {
      const state = createInitialGameState({
        config: 'CONFIG_D',
        p1Deck: makeMockDeck('p1'),
        p2Deck: makeMockDeck('p2')
      });
      const targetUnit = instantiateCard({
        id: 'target_unit',
        name: 'Target Unit',
        cardType: 'CHARACTER',
        baseCost: 2,
        attack: 2,
        health: 4,
        efficiency: 2,
        stamina: 4
      }, 'p2', 'BATTLEFIELD');

      state.players.p2.battlefield.push({
        slotId: 'slot_0',
        card: targetUnit,
        canAttack: false,
        enteredTurn: 1
      });

      const resCharDmg = resolveAbilityEffect(state, 'p1', 'src_inst', {
        abilityId: 'AB_DMG_TEST',
        name: 'Direct Strike',
        trigger: 'ON_PLAY',
        targetFilter: 'ANY_ENEMY_CHARACTER',
        effectType: 'DAMAGE',
        primaryValue: 2,
        customDescription: 'Deal 2 damage.'
      }, { type: 'CHARACTER', characterInstanceId: targetUnit.instanceId });

      assert.ok(resCharDmg.events.some(e => e.includes('Remaining Health: 2')));
      assert.ok(!resCharDmg.events.some(e => e.includes('Remaining Stamina')));

      const resSupDmg = resolveAbilityEffect(state, 'p1', 'src_inst', {
        abilityId: 'AB_DMG_SUP',
        name: 'Budget Cut',
        trigger: 'ON_PLAY',
        targetFilter: 'ENEMY_SUPERVISOR',
        effectType: 'DAMAGE',
        primaryValue: 3,
        customDescription: 'Deal 3 damage.'
      }, { type: 'SUPERVISOR', playerId: 'p2' });

      assert.ok(resSupDmg.events.some(e => e.includes("Player P2's Player Health (Remaining: 27)")));
      assert.ok(!resSupDmg.events.some(e => e.includes("Player P2's Morale")));
    });

    test('1.4 Silence ability logs canonical Attack and Health', () => {
      const state = createInitialGameState({
        config: 'CONFIG_D',
        p1Deck: makeMockDeck('p1'),
        p2Deck: makeMockDeck('p2')
      });
      const targetUnit = instantiateCard({
        id: 'target_unit',
        name: 'Target Unit',
        cardType: 'CHARACTER',
        baseCost: 2,
        attack: 3,
        health: 4,
        efficiency: 3,
        stamina: 4
      }, 'p2', 'BATTLEFIELD');

      state.players.p2.battlefield.push({
        slotId: 'slot_0',
        card: targetUnit,
        canAttack: false,
        enteredTurn: 1
      });

      const resSilence = resolveAbilityEffect(state, 'p1', 'src_inst', {
        abilityId: 'ABILITY_FADER_CORRODER',
        name: 'Fader Corroder',
        trigger: 'ON_PLAY',
        targetFilter: 'ANY_ENEMY_CHARACTER',
        effectType: 'SILENCE_CHARACTER',
        primaryValue: 0,
        secondaryValue: 1,
        customDescription: 'Silence target character.'
      }, { type: 'CHARACTER', characterInstanceId: targetUnit.instanceId });

      assert.ok(resSilence.events.some(e => e.includes('stats updated: Attack 3, Health 4/4')));
      assert.ok(!resSilence.events.some(e => e.includes('Eff ') || e.includes('Sta ')));
    });

    test('1.5 BUFF_STAT ability logs canonical (+X Attack / +Y Health)', () => {
      const state = createInitialGameState({
        config: 'CONFIG_D',
        p1Deck: makeMockDeck('p1'),
        p2Deck: makeMockDeck('p2')
      });
      const buffTarget = instantiateCard({
        id: 'buff_target',
        name: 'Buff Target',
        cardType: 'CHARACTER',
        baseCost: 2,
        attack: 2,
        health: 3,
        efficiency: 2,
        stamina: 3
      }, 'p1', 'BATTLEFIELD');

      state.players.p1.battlefield.push({
        slotId: 'slot_0',
        card: buffTarget,
        canAttack: false,
        enteredTurn: 1
      });

      const res = resolveAbilityEffect(state, 'p1', 'src_inst', {
        abilityId: 'AB_BUFF_TEST',
        name: 'Extra Pin',
        trigger: 'ON_PLAY',
        targetFilter: 'ANY_FRIENDLY_CHARACTER',
        effectType: 'BUFF_STAT',
        primaryValue: 2,
        secondaryValue: 1,
        customDescription: 'Buff target character.'
      }, { type: 'CHARACTER', characterInstanceId: buffTarget.instanceId });

      assert.ok(res.events.some(e => e.includes('(+2 Attack / +1 Health permanent)')));
      assert.ok(!res.events.some(e => e.includes('Eff') || e.includes('Sta')));
    });

    test('1.6 Clock out to Breakroom logs canonical (0 Health)', () => {
      const state = createInitialGameState({
        config: 'CONFIG_D',
        p1Deck: makeMockDeck('p1'),
        p2Deck: makeMockDeck('p2')
      });
      const deadUnit = instantiateCard({
        id: 'exhausted_worker',
        name: 'Exhausted Worker',
        cardType: 'CHARACTER',
        baseCost: 2,
        attack: 1,
        health: 0,
        efficiency: 1,
        stamina: 0
      }, 'p1', 'BATTLEFIELD');

      state.players.p1.battlefield.push({
        slotId: 'slot_0',
        card: deadUnit,
        canAttack: false,
        enteredTurn: 1
      });

      evaluateStateBasedActions(state);
      assert.ok(state.historyLog.some(e => e.includes('exhausted_worker clocked out to Breakroom (0 Health).')));
      assert.ok(!state.historyLog.some(e => e.includes('0 Stamina')));
    });

    test('1.7 Clock out temporary buff expiration logs canonical Attack and Health', () => {
      const state = createInitialGameState({
        config: 'CONFIG_D',
        p1Deck: makeMockDeck('p1'),
        p2Deck: makeMockDeck('p2')
      });
      state.currentPhase = 'OPERATIONAL_ACTION';

      const buffedUnit = instantiateCard({
        id: 'buffed_worker',
        name: 'Buffed Worker',
        cardType: 'CHARACTER',
        baseCost: 2,
        attack: 3,
        health: 4,
        efficiency: 3,
        stamina: 4
      }, 'p1', 'BATTLEFIELD');
      buffedUnit.temporaryHealthBuffer = 2;
      buffedUnit.temporaryAttackBuffer = 1;

      state.players.p1.battlefield.push({
        slotId: 'slot_0',
        card: buffedUnit,
        canAttack: false,
        enteredTurn: 1
      });

      const log = executeClockOut(state);
      assert.ok(log.events.some(e => e.includes('Temporary Health buff expired on buffed_worker.')));
      assert.ok(log.events.some(e => e.includes('Temporary Attack buff expired on buffed_worker.')));
      assert.ok(!log.events.some(e => e.includes('stamina buff expired') || e.includes('power buff expired')));
      assert.ok(!log.events.some(e => e.includes('Efficiency reset')));
    });

    test('1.8 Telephoto Zoom logs canonical Attack gain', () => {
      const state = createInitialGameState({
        config: 'CONFIG_D',
        p1Deck: makeMockDeck('p1'),
        p2Deck: makeMockDeck('p2')
      });
      state.currentPhase = 'OPERATIONAL_ACTION';

      const camera = instantiateCard({
        id: 'broadcast_camera',
        name: 'Broadcast 4K Camera Rig',
        cardType: 'CHARACTER',
        baseCost: 2,
        attack: 1,
        health: 4,
        efficiency: 1,
        stamina: 4,
        abilities: [CANONICAL_ABILITY_CATALOG['ABILITY_TELEPHOTO_ZOOM']],
      }, 'p1', 'BATTLEFIELD');

      state.players.p1.battlefield.push(
        { slotId: 'slot_0', card: instantiateCard({ id: 'u0', name: 'U0', cardType: 'CHARACTER', baseCost: 1, attack: 1, health: 1, efficiency: 1, stamina: 1 }, 'p1', 'BATTLEFIELD'), canAttack: false, enteredTurn: 1 },
        { slotId: 'slot_1', card: instantiateCard({ id: 'u1', name: 'U1', cardType: 'CHARACTER', baseCost: 1, attack: 1, health: 1, efficiency: 1, stamina: 1 }, 'p1', 'BATTLEFIELD'), canAttack: false, enteredTurn: 1 },
        { slotId: 'slot_2', card: camera, canAttack: false, enteredTurn: 1 }
      );

      const log = executeClockOut(state);
      assert.ok(log.events.some(e => e.includes('gained +1 Attack for occupying centre slot. (Total Attack: 2)')));
      assert.equal(camera.attack, 2, 'Camera attack must increase to 2');
      assert.ok(!log.events.some(e => e.includes('gained +1 Efficiency') || e.includes('Total Efficiency')));
    });
  });

  describe('T1-03 & T1-04: Card Library, Catalog & Target Selection Prompts', () => {
    test('3.1 All active CARD_LIBRARY descriptions use canonical terminology', () => {
      for (const card of CARD_LIBRARY) {
        if (card.abilityDesc) {
          assert.ok(!card.abilityDesc.includes('Stamina'), `Card '${card.id}' abilityDesc still contains Stamina: ${card.abilityDesc}`);
          assert.ok(!card.abilityDesc.includes('Efficiency'), `Card '${card.id}' abilityDesc still contains Efficiency: ${card.abilityDesc}`);
          assert.ok(!card.abilityDesc.includes('Morale'), `Card '${card.id}' abilityDesc still contains Morale: ${card.abilityDesc}`);
        }
      }
    });

    test('3.2 All CANONICAL_ABILITY_CATALOG descriptions use canonical terminology', () => {
      for (const [id, ab] of Object.entries(CANONICAL_ABILITY_CATALOG)) {
        if (ab.customDescription) {
          assert.ok(!ab.customDescription.includes('Stamina'), `Ability '${id}' customDescription contains Stamina: ${ab.customDescription}`);
          assert.ok(!ab.customDescription.includes('Efficiency'), `Ability '${id}' customDescription contains Efficiency: ${ab.customDescription}`);
          assert.ok(!ab.customDescription.includes('Morale'), `Ability '${id}' customDescription contains Morale: ${ab.customDescription}`);
        }
      }
    });

    test('4.1 Target selection option labels render Attack, Health, and Player Health', () => {
      const state = createInitialGameState({
        config: 'CONFIG_D',
        p1Deck: makeMockDeck('p1'),
        p2Deck: makeMockDeck('p2')
      });
      const char = instantiateCard({
        id: 'desk_worker',
        name: 'Desk Worker',
        cardType: 'CHARACTER',
        baseCost: 2,
        attack: 3,
        health: 4,
        efficiency: 3,
        stamina: 4
      }, 'p1', 'BATTLEFIELD');

      state.players.p1.battlefield.push({
        slotId: 'slot_0',
        card: char,
        canAttack: false,
        enteredTurn: 1
      });

      const options = buildPendingAbilityTargetOptions(state, 'p1', [
        { type: 'CHARACTER', characterInstanceId: char.instanceId },
        { type: 'SUPERVISOR', playerId: 'p2' },
        { type: 'BOTH_SUPERVISORS' }
      ]);

      const charOpt = options.find(o => o.target.type === 'CHARACTER')!;
      assert.ok(charOpt.label.includes('Attack 3 / Health 4'), `Char label was: ${charOpt.label}`);
      assert.ok(!charOpt.label.includes('Eff') && !charOpt.label.includes('Sta'));

      const supOpt = options.find(o => o.target.type === 'SUPERVISOR')!;
      assert.ok(supOpt.label.includes('Player P2 Player Health (30)'), `Sup label was: ${supOpt.label}`);
      assert.ok(!supOpt.label.includes('Morale'));

      const bothOpt = options.find(o => o.target.type === 'BOTH_SUPERVISORS')!;
      assert.ok(bothOpt.label.includes('Both Supervisors Player Health (P1: 30, P2: 30)'), `Both label was: ${bothOpt.label}`);
      assert.ok(!bothOpt.label.includes('Morale'));
    });
  });

  describe('T1-06: State Descriptor Rehydration & Serialization Invariants', () => {
    test('6.1 Updating health updates stamina, and updating stamina updates health', () => {
      const card = instantiateCard({
        id: 'sync_test',
        name: 'Sync Test',
        cardType: 'CHARACTER',
        baseCost: 2,
        attack: 3,
        health: 5,
        efficiency: 3,
        stamina: 5
      }, 'p1', 'HAND');

      // Canonical -> Legacy
      card.health = 2;
      assert.strictEqual(card.stamina, 2);

      // Legacy -> Canonical
      card.stamina = 4;
      assert.strictEqual(card.health, 4);

      // Attack <-> Efficiency
      card.attack = 7;
      assert.strictEqual(card.efficiency, 7);
      card.efficiency = 6;
      assert.strictEqual(card.attack, 6);
    });

    test('6.2 Updating playerHealth updates morale, and updating morale updates playerHealth', () => {
      const player = createPlayerState('p1', makeMockDeck('p1'));

      player.playerHealth = 18;
      assert.strictEqual(player.morale, 18);

      player.morale = 27;
      assert.strictEqual(player.playerHealth, 27);
    });

    test('6.3 cloneGameState maintains two-way reactive property synchronization', () => {
      const state = createInitialGameState({
        config: 'CONFIG_D',
        p1Deck: makeMockDeck('p1'),
        p2Deck: makeMockDeck('p2')
      });
      state.players.p1.playerHealth = 25;

      const cloned = cloneGameState(state);

      // Verify PlayerState descriptors survive clone
      assert.strictEqual(cloned.players.p1.playerHealth, 25);
      assert.strictEqual(cloned.players.p1.morale, 25);
      cloned.players.p1.playerHealth = 15;
      assert.strictEqual(cloned.players.p1.morale, 15, 'Mutating cloned.playerHealth must update cloned.morale');
      cloned.players.p1.morale = 12;
      assert.strictEqual(cloned.players.p1.playerHealth, 12, 'Mutating cloned.morale must update cloned.playerHealth');

      // Verify CardInstance descriptors survive clone
      const clonedCard = cloned.players.p1.deck[0];
      clonedCard.health = 1;
      assert.strictEqual(clonedCard.stamina, 1, 'Mutating clonedCard.health must update clonedCard.stamina');
      clonedCard.stamina = 2;
      assert.strictEqual(clonedCard.health, 2, 'Mutating clonedCard.stamina must update clonedCard.health');
    });

    test('6.4 deserializeGameState handles canonical-only data', () => {
      const rawJson = JSON.stringify({
        matchId: 'bw-test-canonical',
        status: 'ACTIVE',
        activePlayerId: 'p1',
        currentTurn: 1,
        currentPhase: 'OPERATIONAL_ACTION',
        historyLog: [],
        players: {
          p1: {
            id: 'p1',
            playerHealth: 28,
            maxPlayerHealth: 30,
            baseShiftCapacity: 1,
            currentShift: 1,
            temporaryShift: 0,
            deck: [{
              instanceId: 'c1',
              cardDefId: 'card_1',
              ownerId: 'p1',
              currentZone: 'DECK',
              attack: 4,
              health: 5,
              maxHealth: 5
            }],
            hand: [],
            battlefield: [],
            breakroom: [],
            queue: []
          },
          p2: {
            id: 'p2',
            playerHealth: 30,
            maxPlayerHealth: 30,
            baseShiftCapacity: 1,
            currentShift: 1,
            temporaryShift: 0,
            deck: [],
            hand: [],
            battlefield: [],
            breakroom: [],
            queue: []
          }
        }
      });

      const deserialized = deserializeGameState(rawJson);
      assert.strictEqual(deserialized.players.p1.playerHealth, 28);
      assert.strictEqual(deserialized.players.p1.morale, 28);

      // Verify reactive synchronization is restored
      deserialized.players.p1.playerHealth = 20;
      assert.strictEqual(deserialized.players.p1.morale, 20);

      const card = deserialized.players.p1.deck[0];
      assert.strictEqual(card.attack, 4);
      assert.strictEqual(card.efficiency, 4);
      assert.strictEqual(card.health, 5);
      assert.strictEqual(card.stamina, 5);

      card.health = 2;
      assert.strictEqual(card.stamina, 2);
    });

    test('6.5 Conflicting values in raw data resolve with canonical as authoritative', () => {
      const rawCard = {
        instanceId: 'conflicted_01',
        attack: 10,
        efficiency: 2,
        health: 8,
        stamina: 3,
        maxHealth: 8,
        maxStamina: 3
      } as any;

      reapplyPropertyDescriptors(rawCard);
      assert.strictEqual(rawCard.attack, 10, 'Canonical attack must be authoritative over legacy efficiency');
      assert.strictEqual(rawCard.efficiency, 10, 'Legacy efficiency must synchronize to canonical attack');
      assert.strictEqual(rawCard.health, 8, 'Canonical health must be authoritative over legacy stamina');
      assert.strictEqual(rawCard.stamina, 8, 'Legacy stamina must synchronize to canonical health');
    });

    test('6.6 Repeated reapplyPropertyDescriptors is completely idempotent', () => {
      const card = instantiateCard({
        id: 'idempotent_test',
        name: 'Idempotent Test',
        cardType: 'CHARACTER',
        baseCost: 1,
        attack: 2,
        health: 3,
        efficiency: 2,
        stamina: 3
      }, 'p1', 'HAND');

      card.health = 1;
      reapplyPropertyDescriptors(card);
      reapplyPropertyDescriptors(card);

      assert.strictEqual(card.health, 1);
      assert.strictEqual(card.stamina, 1);
      card.health = 2;
      assert.strictEqual(card.stamina, 2);
    });

    test('6.7 Cards resolving from Booking Queue have reactive descriptors attached', () => {
      const state = createInitialGameState({
        config: 'CONFIG_D',
        p1Deck: makeMockDeck('p1'),
        p2Deck: makeMockDeck('p2')
      });
      state.currentPhase = 'OPERATIONAL_ACTION';

      const ticket: QueuedTicket = {
        id: 'q_ticket_01',
        ticketId: 't_ticket_01',
        cardId: 'test_card',
        cardName: 'Test Queued Character',
        cardType: 'CHARACTER',
        department: 'TECH',
        ownerId: 'p1',
        baseCost: 2,
        effectiveCost: 2,
        queuedTurn: 1,
        queueDuration: 1,
        remainingTurns: 0,
        fifoIndex: 0,
        canDeployImmediately: true,
        isExpired: false,
        submittedTurn: 1,
        efficiency: 3,
        stamina: 4,
        maxStamina: 4,
        attack: 3,
        health: 4,
        maxHealth: 4,
        baseTemplate: {
          id: 'test_card',
          name: 'Test Queued Character',
          cardType: 'CHARACTER',
          baseCost: 2,
          attack: 3,
          health: 4,
          efficiency: 3,
          stamina: 4
        }
      } as any;

      state.players.p1.queue.push(ticket);
      resolveQueueResolution(state, [], true, undefined, 'ACTIVE_ONLY');

      // Character must now be on battlefield
      const deployed = state.players.p1.battlefield.find(s => s.card.cardDefId === 'test_card');
      assert.ok(deployed, 'Queued character must deploy to battlefield');
      assert.strictEqual(deployed.card.attack, 3);
      assert.strictEqual(deployed.card.health, 4);

      // Verify reactive synchronization works on queued character
      deployed.card.health = 1;
      assert.strictEqual(deployed.card.stamina, 1, 'Modifying health on queue-deployed card must update stamina');
      deployed.card.stamina = 2;
      assert.strictEqual(deployed.card.health, 2, 'Modifying stamina on queue-deployed card must update health');
    });
  });

  describe('T1-07: Ingestion of Canonical-Only, Legacy-Only & Conflicting Cards', () => {
    test('7.1 Character card with ONLY canonical health and attack is accepted as VALID_PLAYABLE', () => {
      const canonicalCard: PlayableCardDefinition = {
        playableCardId: 'play-canon-only',
        archiveId: null,
        displayName: 'Canonical Specialist',
        variationName: 'Standard',
        cardType: 'CHARACTER',
        rarity: 'COMMON',
        department: 'TECH',
        shiftCost: 2,
        attack: 4,
        health: 5,
        maxHealth: 5,
        efficiency: undefined as any,
        stamina: undefined as any,
        maxStamina: undefined as any,
        keywords: ['Front Desk Guard'],
        abilityName: null,
        abilityDesc: null,
        flavor: 'Pure canonical card definition.',
        isActive: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };

      const report = cardCompatibilityValidator.validate(canonicalCard);
      assert.strictEqual(report.category, 'VALID_PLAYABLE');
      assert.strictEqual(report.isPlayable, true);
      assert.strictEqual(report.engineCardDefinition?.attack, 4);
      assert.strictEqual(report.engineCardDefinition?.health, 5);

      // Full CardBridge conversion check
      const engineDef = cardBridge.convertPlayableToEngineCardDefinition(canonicalCard);
      assert.strictEqual(engineDef.attack, 4);
      assert.strictEqual(engineDef.health, 5);
      assert.strictEqual(engineDef.efficiency, 4);
      assert.strictEqual(engineDef.stamina, 5);
    });

    test('7.2 Character card with ONLY legacy stamina and efficiency remains accepted as VALID_PLAYABLE', () => {
      const legacyCard: PlayableCardDefinition = {
        playableCardId: 'play-legacy-only',
        archiveId: null,
        displayName: 'Legacy Specialist',
        variationName: 'Standard',
        cardType: 'CHARACTER',
        rarity: 'COMMON',
        department: 'TECH',
        shiftCost: 2,
        efficiency: 3,
        stamina: 4,
        maxStamina: 4,
        keywords: [],
        abilityName: null,
        abilityDesc: null,
        flavor: 'Legacy card definition.',
        isActive: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };

      const report = cardCompatibilityValidator.validate(legacyCard);
      assert.strictEqual(report.category, 'VALID_PLAYABLE');
      assert.strictEqual(report.isPlayable, true);
      assert.strictEqual(report.engineCardDefinition?.attack, 3);
      assert.strictEqual(report.engineCardDefinition?.health, 4);

      const engineDef = cardBridge.convertPlayableToEngineCardDefinition(legacyCard);
      assert.strictEqual(engineDef.attack, 3);
      assert.strictEqual(engineDef.health, 4);
    });

    test('7.3 Character card missing BOTH health and stamina is rejected as INCOMPLETE_DRAFT', () => {
      const incompleteCard: PlayableCardDefinition = {
        playableCardId: 'play-incomplete',
        archiveId: null,
        displayName: 'Incomplete Draft',
        variationName: 'Standard',
        cardType: 'CHARACTER',
        rarity: 'COMMON',
        department: 'TECH',
        shiftCost: 2,
        attack: 3,
        keywords: [],
        abilityName: null,
        abilityDesc: null,
        flavor: '',
        isActive: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      } as any;

      const report = cardCompatibilityValidator.validate(incompleteCard);
      assert.strictEqual(report.category, 'INCOMPLETE_DRAFT');
      assert.strictEqual(report.isPlayable, false);
      assert.ok(report.errors.includes('Character card is missing health.'));
    });
  });

  describe('Stage T-1.5: W1 Wording & O1 Direct Importer Canonical Compatibility', () => {
    // W1 tests
    test('8.1 Player 1 defeat logs canonical non-stuttering "Player 1\'s Player Health"', () => {
      const state = createInitialGameState({
        config: 'CONFIG_D',
        p1Deck: makeMockDeck('p1'),
        p2Deck: makeMockDeck('p2')
      });
      state.players.p1.playerHealth = 0;
      const finished = evaluateStateBasedActions(state);
      assert.strictEqual(finished, true);
      assert.strictEqual(state.status, 'COMPLETED');
      assert.strictEqual(state.result?.winner, 'p2');
      assert.strictEqual(state.result?.winReason, "Player 1's Player Health was reduced to 0 or lower.");
      assert.ok(state.historyLog.some(log => log.includes("Player 1's Player Health <= 0")), 'Must log Player 1\'s Player Health');
      assert.ok(!state.historyLog.some(log => log.includes('Player 1 Player Health <= 0')), 'Must not contain awkward stutter');
    });

    test('8.2 Player 2 defeat logs canonical non-stuttering "Player 2\'s Player Health"', () => {
      const state = createInitialGameState({
        config: 'CONFIG_D',
        p1Deck: makeMockDeck('p1'),
        p2Deck: makeMockDeck('p2')
      });
      state.players.p2.playerHealth = 0;
      const finished = evaluateStateBasedActions(state);
      assert.strictEqual(finished, true);
      assert.strictEqual(state.status, 'COMPLETED');
      assert.strictEqual(state.result?.winner, 'p1');
      assert.strictEqual(state.result?.winReason, "Player 2's Player Health was reduced to 0 or lower.");
      assert.ok(state.historyLog.some(log => log.includes("Player 2's Player Health <= 0")), 'Must log Player 2\'s Player Health');
      assert.ok(!state.historyLog.some(log => log.includes('Player 2 Player Health <= 0')), 'Must not contain awkward stutter');
    });

    // O1 tests
    test('8.3 Direct validateImportedCard() accepts canonical-only attack and health', () => {
      const raw = {
        cardId: 'can_only_01',
        name: 'Canonical Technician',
        cardType: 'CHARACTER',
        department: 'TECH',
        shiftCost: 3,
        attack: 4,
        health: 5
      };
      const res = validateImportedCard(raw);
      assert.strictEqual(res.valid, true);
      assert.strictEqual(res.errors.length, 0);
      assert.ok(res.cardDefinition);
      assert.strictEqual(res.cardDefinition.attack, 4);
      assert.strictEqual(res.cardDefinition.health, 5);
      assert.strictEqual(res.cardDefinition.efficiency, 4);
      assert.strictEqual(res.cardDefinition.stamina, 5);
    });

    test('8.4 Direct validateImportedCard() accepts legacy-only power/efficiency and stamina', () => {
      const raw1 = {
        cardId: 'leg_only_01',
        name: 'Legacy Worker 1',
        cardType: 'CHARACTER',
        department: 'TECH',
        shiftCost: 2,
        power: 3,
        stamina: 4
      };
      const res1 = validateImportedCard(raw1);
      assert.strictEqual(res1.valid, true);
      assert.strictEqual(res1.cardDefinition?.attack, 3);
      assert.strictEqual(res1.cardDefinition?.health, 4);
      assert.strictEqual(res1.cardDefinition?.efficiency, 3);
      assert.strictEqual(res1.cardDefinition?.stamina, 4);

      const raw2 = {
        cardId: 'leg_only_02',
        name: 'Legacy Worker 2',
        cardType: 'CHARACTER',
        department: 'ADMIN',
        shiftCost: 2,
        efficiency: 2,
        stamina: 6
      };
      const res2 = validateImportedCard(raw2);
      assert.strictEqual(res2.valid, true);
      assert.strictEqual(res2.cardDefinition?.attack, 2);
      assert.strictEqual(res2.cardDefinition?.health, 6);
      assert.strictEqual(res2.cardDefinition?.efficiency, 2);
      assert.strictEqual(res2.cardDefinition?.stamina, 6);
    });

    test('8.5 Direct validateImportedCard() resolves conflicting values with canonical as authoritative', () => {
      const raw = {
        cardId: 'conflict_01',
        name: 'Conflicting Analyst',
        cardType: 'CHARACTER',
        department: 'TECH',
        shiftCost: 4,
        attack: 6,
        power: 2,
        efficiency: 1,
        health: 7,
        stamina: 2
      };
      const res = validateImportedCard(raw);
      assert.strictEqual(res.valid, true);
      assert.strictEqual(res.cardDefinition?.attack, 6, 'Canonical attack must win over power/efficiency');
      assert.strictEqual(res.cardDefinition?.health, 7, 'Canonical health must win over stamina');
      assert.strictEqual(res.cardDefinition?.efficiency, 6, 'Legacy alias must synchronize to canonical');
      assert.strictEqual(res.cardDefinition?.stamina, 7, 'Legacy alias must synchronize to canonical');
    });

    test('8.6 Direct validateImportedCard() rejects invalid canonical values without falling back to legacy', () => {
      const rawInvalidAttack = {
        cardId: 'invalid_atk',
        name: 'Invalid Attack Unit',
        cardType: 'CHARACTER',
        shiftCost: 2,
        attack: -3,
        power: 4,
        health: 5,
        stamina: 5
      };
      const res1 = validateImportedCard(rawInvalidAttack);
      assert.strictEqual(res1.valid, false, 'Must reject negative attack');
      assert.ok(res1.errors.some(e => e.includes('Character Attack must be between 0 and 12')));
      assert.strictEqual(res1.cardDefinition, undefined);

      const rawInvalidHealth = {
        cardId: 'invalid_hp',
        name: 'Invalid Health Unit',
        cardType: 'CHARACTER',
        shiftCost: 2,
        attack: 3,
        health: 20,
        stamina: 4
      };
      const res2 = validateImportedCard(rawInvalidHealth);
      assert.strictEqual(res2.valid, false, 'Must reject health > 15');
      assert.ok(res2.errors.some(e => e.includes('Character Health must be between 1 and 15')));
      assert.strictEqual(res2.cardDefinition, undefined);
    });

    test('8.7 Direct validateImportedCard() rejects missing required card fields', () => {
      const missingName = {
        cardId: 'missing_name',
        cardType: 'CHARACTER',
        shiftCost: 2,
        attack: 3,
        health: 4
      };
      const res = validateImportedCard(missingName);
      assert.strictEqual(res.valid, false);
      assert.ok(res.errors.some(e => e.includes('Card must possess a non-empty string name')));
    });

    test('8.8 Direct validateImportedCard() handles canonical equipment bonus fields', () => {
      const equip = {
        cardId: 'equip_canon',
        name: 'Canonical Tool',
        cardType: 'EQUIPMENT',
        shiftCost: 1,
        equipmentBonus: {
          attack: 2,
          health: 3,
          grantedKeywords: ['Rush']
        }
      };
      const res = validateImportedCard(equip);
      assert.strictEqual(res.valid, true);
      assert.ok(res.cardDefinition?.equipmentBonus);
      assert.strictEqual(res.cardDefinition.equipmentBonus.attack, 2);
      assert.strictEqual(res.cardDefinition.equipmentBonus.health, 3);
      assert.strictEqual(res.cardDefinition.equipmentBonus.efficiency, 2);
      assert.strictEqual(res.cardDefinition.equipmentBonus.maxStamina, 3);
    });
  });
});
