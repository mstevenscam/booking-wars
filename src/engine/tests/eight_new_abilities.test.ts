/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * 8 New Tactical Expansion Abilities — Comprehensive Behavioral Regression Test Suite
 *
 * Covers:
 * 1. #1 Double-Booked Rush (Trample / Overwhelm)
 * 2. #2 Cable Whip (Cleave — nearest occupied left/right neighbors)
 * 3. #4 Deadline Crunch (4 enemy damage + 2 self recoil; blocked at <= 2 HP)
 * 4. #5 Coffee Run (Lifesteal — attacking & defending)
 * 5. #7 Stand-In Crew (ON_CLOCK_OUT 1/1 Temp Intern token; vanishes on death)
 * 6. #10 Check the Schedule (Top-2 Scry choice -> hand + bottom of deck + UI modal)
 * 7. #11 Overtime Draw (Pay 2 HP, draw 2; blocked at <= 2 HP)
 * 8. #15 Gear Requisition (2-step Equipment steal, shield transfer & original-owner Breakroom return)
 * 9. Imported-card preset catalog & dropdown integration
 */

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import ReactDOMServer from 'react-dom/server';

import {
  createInitialGameState,
  CardDefinition,
  GameState,
  instantiateCard,
  grantFirstDamageShield,
  recalculateCharacterStats,
  recalculateKeywords,
  TOKEN_TEMP_INTERN_DEFINITION,
} from '../state.js';
import {
  CANONICAL_ABILITY_CATALOG,
  CREATION_OFFICIAL_ABILITIES_CATALOG,
  resolveAbilityEffect,
} from '../abilities.js';
import { executeAttack } from '../combat.js';
import { validateAction, executeAction } from '../actions.js';
import { evaluateStateBasedActions } from '../turn_manager.js';
import { DeckChoiceModal } from '../../ui/components/DeckChoiceModal';
import { getNextAIAction } from '../../ui/archive/aiOpponent';

function makeDeck(prefix: string, count = 30): CardDefinition[] {
  const deck: CardDefinition[] = [];
  for (let i = 0; i < count; i++) {
    deck.push({
      id: `${prefix}_c_${i}`,
      name: `${prefix} Worker ${i}`,
      cardType: 'CHARACTER',
      rarity: 'COMMON',
      baseCost: 1,
      attack: 2,
      health: 3,
      efficiency: 2,
      stamina: 3,
    });
  }
  return deck;
}

function makeReadyMatch(seed = 2026): GameState {
  const state = createInitialGameState({
    matchId: 'eight_abilities_test',
    p1Deck: makeDeck('p1'),
    p2Deck: makeDeck('p2'),
    prngSeed: seed,
  });
  state.currentPhase = 'OPERATIONAL_ACTION';
  state.activePlayerId = 'p1';
  state.currentTurn = 3;
  state.players.p1.currentShift = 10;
  state.players.p2.currentShift = 10;
  if (!state.cardRegistry) state.cardRegistry = {};
  return state;
}

describe('Eight New Tactical Expansion Abilities', () => {
  test('#1 Double-Booked Rush: excess combat damage overflows to enemy Supervisor; shield absorbs overflow', () => {
    const state = makeReadyMatch();
    const attacker = state.players.p1.hand[0];
    attacker.attack = 5;
    attacker.efficiency = 5;
    attacker.health = 5;
    attacker.stamina = 5;
    attacker.maxStamina = 5;
    attacker.abilities = [CANONICAL_ABILITY_CATALOG.ABILITY_DOUBLE_BOOKED_RUSH];

    const defender = state.players.p2.hand[0];
    defender.attack = 1;
    defender.efficiency = 1;
    defender.health = 2;
    defender.stamina = 2;
    defender.maxStamina = 2;

    state.players.p1.battlefield.push({ slotId: 'slot_0', card: attacker, canAttack: true, enteredTurn: 1 });
    state.players.p2.battlefield.push({ slotId: 'slot_0', card: defender, canAttack: true, enteredTurn: 1 });

    const initialOppHp = state.players.p2.playerHealth ?? state.players.p2.morale;
    const res = executeAttack(state, attacker.instanceId, { type: 'CHARACTER', characterInstanceId: defender.instanceId });
    assert.strictEqual(res.success, true);
    assert.strictEqual(res.defenderDied, true);
    // 5 attack - 2 HP = 3 overflow damage
    assert.strictEqual(state.players.p2.playerHealth, initialOppHp - 3);
    assert.strictEqual(res.moraleDamageDealt, 3);

    // Shielded defender absorbs all damage -> 0 overflow
    const shieldedDef = state.players.p2.hand[1];
    shieldedDef.attack = 1;
    shieldedDef.efficiency = 1;
    shieldedDef.health = 1;
    shieldedDef.stamina = 1;
    shieldedDef.maxStamina = 1;
    grantFirstDamageShield(shieldedDef, 'shield_src');
    state.players.p2.battlefield.push({ slotId: 'slot_1', card: shieldedDef, canAttack: true, enteredTurn: 1 });
    state.players.p1.battlefield[0].canAttack = true;

    const hpBeforeShieldHit = state.players.p2.playerHealth;
    const resShield = executeAttack(state, attacker.instanceId, { type: 'CHARACTER', characterInstanceId: shieldedDef.instanceId });
    assert.strictEqual(resShield.success, true);
    assert.strictEqual(state.players.p2.playerHealth, hpBeforeShieldHit, 'Shielded defender must prevent Trample overflow');
  });

  test('#2 Cable Whip: splashes 1 damage to nearest occupied left & right neighbors ignoring empty slot gaps', () => {
    const state = makeReadyMatch();
    const attacker = state.players.p1.hand[0];
    attacker.attack = 3;
    attacker.efficiency = 3;
    attacker.health = 5;
    attacker.stamina = 5;
    attacker.maxStamina = 5;
    attacker.abilities = [CANONICAL_ABILITY_CATALOG.ABILITY_CABLE_WHIP];

    const leftNeighbor = state.players.p2.hand[0];
    leftNeighbor.health = 4; leftNeighbor.stamina = 4; leftNeighbor.maxStamina = 4;
    const centerTarget = state.players.p2.hand[1];
    centerTarget.health = 5; centerTarget.stamina = 5; centerTarget.maxStamina = 5;
    const rightNeighbor = state.players.p2.hand[2];
    rightNeighbor.health = 4; rightNeighbor.stamina = 4; rightNeighbor.maxStamina = 4;
    const farRight = state.players.p2.hand[3];
    farRight.health = 4; farRight.stamina = 4; farRight.maxStamina = 4;

    // Sparse slot IDs (slot_0, slot_2, slot_5, slot_7) — gaps must NOT block nearest occupied neighbors
    state.players.p1.battlefield.push({ slotId: 'slot_0', card: attacker, canAttack: true, enteredTurn: 1 });
    state.players.p2.battlefield.push(
      { slotId: 'slot_0', card: leftNeighbor, canAttack: true, enteredTurn: 1 },
      { slotId: 'slot_2', card: centerTarget, canAttack: true, enteredTurn: 1 },
      { slotId: 'slot_5', card: rightNeighbor, canAttack: true, enteredTurn: 1 },
      { slotId: 'slot_7', card: farRight, canAttack: true, enteredTurn: 1 }
    );

    const res = executeAttack(state, attacker.instanceId, { type: 'CHARACTER', characterInstanceId: centerTarget.instanceId });
    assert.strictEqual(res.success, true);
    assert.strictEqual(centerTarget.health, 2); // 5 - 3
    assert.strictEqual(leftNeighbor.health, 3, 'Left nearest occupied neighbor must take 1 splash damage');
    assert.strictEqual(rightNeighbor.health, 3, 'Right nearest occupied neighbor must take 1 splash damage');
    assert.strictEqual(farRight.health, 4, 'Non-adjacent unit must NOT take splash damage');
  });

  test('#4 Deadline Crunch: blocked when Supervisor Health <= 2; deals 4 to enemy and 2 recoil to self when > 2', () => {
    const state = makeReadyMatch();
    const enemy = state.players.p2.hand[0];
    enemy.health = 6; enemy.stamina = 6; enemy.maxStamina = 6;
    state.players.p2.battlefield.push({ slotId: 'slot_0', card: enemy, canAttack: true, enteredTurn: 1 });

    const crunchDef: CardDefinition = {
      id: 'inc_deadline_crunch',
      name: 'Deadline Crunch Card',
      cardType: 'INCIDENT',
      rarity: 'UNCOMMON',
      baseCost: 2,
      attack: 0,
      health: 0,
      efficiency: 0,
      stamina: 0,
      abilities: [CANONICAL_ABILITY_CATALOG.ABILITY_DEADLINE_CRUNCH],
    };
    state.cardRegistry![crunchDef.id] = crunchDef;
    const crunchCard = instantiateCard(crunchDef, 'p1', 'HAND');
    crunchCard.currentZone = 'HAND';
    state.players.p1.hand.push(crunchCard);

    // Blocked at <= 2 Health
    state.players.p1.playerHealth = 2;
    state.players.p1.morale = 2;
    const blocked = validateAction(state, {
      type: 'PLAY_CARD',
      playerId: 'p1',
      cardInstanceId: crunchCard.instanceId,
      target: { type: 'CHARACTER', characterInstanceId: enemy.instanceId },
    });
    assert.strictEqual(blocked.valid, false, 'Deadline Crunch must be blocked at <= 2 Supervisor Health');

    // Allowed at 10 Health: play Incident -> opens ABILITY_TARGET_SELECTION -> resolve target
    state.players.p1.playerHealth = 10;
    state.players.p1.morale = 10;
    const playRes = executeAction(state, {
      type: 'PLAY_CARD',
      playerId: 'p1',
      cardInstanceId: crunchCard.instanceId,
    });
    assert.strictEqual(playRes.success, true, playRes.error);
    assert.ok(state.pendingDecision && state.pendingDecision.type === 'ABILITY_TARGET_SELECTION');
    const resolveTargetRes = executeAction(state, {
      type: 'RESOLVE_ABILITY_TARGET',
      playerId: 'p1',
      target: { type: 'CHARACTER', characterInstanceId: enemy.instanceId },
    });
    assert.strictEqual(resolveTargetRes.success, true, resolveTargetRes.error);
    assert.strictEqual(enemy.health, 2, 'Enemy must take 4 damage (6 -> 2)');
    assert.strictEqual(state.players.p1.playerHealth, 8, 'Own Supervisor must take 2 recoil damage (10 -> 8)');
  });

  test('#5 Coffee Run: heals owner Supervisor on BOTH attacking and defending combat damage', () => {
    const state = makeReadyMatch();
    state.players.p1.playerHealth = 20;
    state.players.p1.morale = 20;
    state.players.p2.playerHealth = 20;
    state.players.p2.morale = 20;

    const p1Unit = state.players.p1.hand[0];
    p1Unit.attack = 3; p1Unit.efficiency = 3;
    p1Unit.health = 6; p1Unit.stamina = 6; p1Unit.maxStamina = 6;
    p1Unit.abilities = [CANONICAL_ABILITY_CATALOG.ABILITY_COFFEE_RUN];

    const p2Unit = state.players.p2.hand[0];
    p2Unit.attack = 2; p2Unit.efficiency = 2;
    p2Unit.health = 6; p2Unit.stamina = 6; p2Unit.maxStamina = 6;
    p2Unit.abilities = [CANONICAL_ABILITY_CATALOG.ABILITY_COFFEE_RUN];

    state.players.p1.battlefield.push({ slotId: 'slot_0', card: p1Unit, canAttack: true, enteredTurn: 1 });
    state.players.p2.battlefield.push({ slotId: 'slot_0', card: p2Unit, canAttack: true, enteredTurn: 1 });

    const res = executeAttack(state, p1Unit.instanceId, { type: 'CHARACTER', characterInstanceId: p2Unit.instanceId });
    assert.strictEqual(res.success, true);
    assert.strictEqual(state.players.p1.playerHealth, 23, 'Attacker Coffee Run heals P1 by 3 (20 -> 23)');
    assert.strictEqual(state.players.p2.playerHealth, 22, 'Defender Coffee Run heals P2 by 2 (20 -> 22)');
  });

  test('#7 Stand-In Crew: summons 1/1 Temp Intern token on clock-out; token vanishes on death instead of entering Breakroom', () => {
    const state = makeReadyMatch();
    const bearer = state.players.p1.hand[0];
    bearer.health = 0;
    bearer.stamina = 0;
    bearer.abilities = [CANONICAL_ABILITY_CATALOG.ABILITY_STAND_IN_CREW];
    state.players.p1.battlefield.push({ slotId: 'slot_0', card: bearer, canAttack: false, enteredTurn: 1 });

    evaluateStateBasedActions(state);

    // Bearer went to Breakroom; 1/1 Temp Intern summoned to battlefield
    assert.strictEqual(state.players.p1.breakroom.some(c => c.instanceId === bearer.instanceId), true);
    assert.strictEqual(state.players.p1.battlefield.length, 1);
    const tokenSlot = state.players.p1.battlefield[0];
    assert.strictEqual(tokenSlot.card.cardDefId, TOKEN_TEMP_INTERN_DEFINITION.id);
    assert.strictEqual(tokenSlot.card.attack, 1);
    assert.strictEqual(tokenSlot.card.health, 1);
    assert.strictEqual(tokenSlot.card.isToken, true);
    assert.strictEqual(tokenSlot.canAttack, false);

    // Kill the token -> must vanish (NOT enter Breakroom)
    const breakroomCountBefore = state.players.p1.breakroom.length;
    tokenSlot.card.health = 0;
    tokenSlot.card.stamina = 0;
    evaluateStateBasedActions(state);
    assert.strictEqual(state.players.p1.battlefield.length, 0);
    assert.strictEqual(state.players.p1.breakroom.length, breakroomCountBefore, 'Token must vanish instead of entering Breakroom');
  });

  test('#10 Check the Schedule: opens DECK_CARD_SELECTION with top 2, moves chosen to hand & other to bottom, renders DeckChoiceModal', () => {
    const state = makeReadyMatch();
    const top1 = state.players.p1.deck[0];
    const top2 = state.players.p1.deck[1];
    const initialDeckLen = state.players.p1.deck.length;
    const initialHandLen = state.players.p1.hand.length;

    const scryRes = resolveAbilityEffect(
      state,
      'p1',
      'src_scry',
      CANONICAL_ABILITY_CATALOG.ABILITY_CHECK_THE_SCHEDULE,
      { type: 'NONE' }
    );
    assert.strictEqual(scryRes.success, true);
    assert.ok(state.pendingDecision && state.pendingDecision.type === 'DECK_CARD_SELECTION');
    assert.strictEqual(state.pendingDecision.candidateCards.length, 2);
    assert.strictEqual(state.pendingDecision.candidateCards[0].instanceId, top1.instanceId);
    assert.strictEqual(state.pendingDecision.candidateCards[1].instanceId, top2.instanceId);

    // Choose top2 -> top2 goes to hand, top1 goes to bottom of deck
    const resolveRes = executeAction(state, {
      type: 'RESOLVE_DECK_SELECTION',
      playerId: 'p1',
      chosenInstanceId: top2.instanceId,
    });
    assert.strictEqual(resolveRes.success, true, resolveRes.error);
    assert.strictEqual(state.pendingDecision, null);
    assert.strictEqual(state.players.p1.hand.length, initialHandLen + 1);
    assert.strictEqual(state.players.p1.hand[state.players.p1.hand.length - 1].instanceId, top2.instanceId);
    assert.strictEqual(state.players.p1.deck.length, initialDeckLen - 1);
    assert.strictEqual(state.players.p1.deck[state.players.p1.deck.length - 1].instanceId, top1.instanceId);

    // DeckChoiceModal SSR check
    const modalHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(DeckChoiceModal, {
        pendingDecision: {
          id: 'dec-test',
          ownerSide: 'PLAYER',
          decisionType: 'DECK_CARD_SELECTION',
          title: 'Check the Schedule',
          description: 'Pick 1 card.',
          sourceCard: {
            id: 'c1', templateId: 'c1', name: 'Card One', cardType: 'CHARACTER', rarity: 'COMMON',
            department: 'TECH', shiftCost: 2, efficiency: 2, stamina: 2, maxStamina: 2, keywords: [],
            flavor: '', avatarGradient: '', iconName: 'User',
          },
          targetFilter: 'FRIENDLY_CHARACTER',
          eligibleSlots: [],
          candidateCards: [
            {
              id: 'c1', templateId: 'c1', name: 'Card One', cardType: 'CHARACTER', rarity: 'COMMON',
              department: 'TECH', shiftCost: 2, efficiency: 2, stamina: 2, maxStamina: 2, keywords: [],
              flavor: '', avatarGradient: '', iconName: 'User',
            },
            {
              id: 'c2', templateId: 'c2', name: 'Card Two', cardType: 'INCIDENT', rarity: 'RARE',
              department: 'BOOKING', shiftCost: 1, efficiency: 0, stamina: 0, maxStamina: 0, keywords: [],
              flavor: '', avatarGradient: '', iconName: 'Zap',
            },
          ],
        },
        onSelectCard: () => {},
      })
    );
    assert.ok(modalHtml.includes('role="dialog"'));
    assert.ok(modalHtml.includes('Card One'));
    assert.ok(modalHtml.includes('Card Two'));
    assert.ok(modalHtml.includes('Add to Hand'));
  });

  test('#11 Overtime Draw: blocked at <= 2 Supervisor Health; pays 2 HP and draws 2 cards when > 2', () => {
    const state = makeReadyMatch();
    const overtimeDef: CardDefinition = {
      id: 'inc_overtime_draw',
      name: 'Overtime Draw Card',
      cardType: 'INCIDENT',
      rarity: 'COMMON',
      baseCost: 1,
      attack: 0,
      health: 0,
      efficiency: 0,
      stamina: 0,
      abilities: [CANONICAL_ABILITY_CATALOG.ABILITY_OVERTIME_DRAW],
    };
    state.cardRegistry![overtimeDef.id] = overtimeDef;
    const otCard = instantiateCard(overtimeDef, 'p1', 'HAND');
    otCard.currentZone = 'HAND';
    state.players.p1.hand.push(otCard);

    // Blocked at <= 2 HP
    state.players.p1.playerHealth = 2;
    state.players.p1.morale = 2;
    const blocked = validateAction(state, {
      type: 'PLAY_CARD',
      playerId: 'p1',
      cardInstanceId: otCard.instanceId,
    });
    assert.strictEqual(blocked.valid, false, 'Overtime Draw must be blocked at <= 2 Supervisor Health');

    // Allowed at 15 HP
    state.players.p1.playerHealth = 15;
    state.players.p1.morale = 15;
    const handBefore = state.players.p1.hand.length; // includes otCard
    const playRes = executeAction(state, {
      type: 'PLAY_CARD',
      playerId: 'p1',
      cardInstanceId: otCard.instanceId,
    });
    assert.strictEqual(playRes.success, true, playRes.error);
    assert.strictEqual(state.players.p1.playerHealth, 13, 'Supervisor Health must drop from 15 to 13');
    // Played 1 card (-1) and drew 2 (+2) => net +1
    assert.strictEqual(state.players.p1.hand.length, handBefore + 1);
  });

  test('#15 Gear Requisition: 2-step steals enemy Equipment + unconsumed shield to chosen friendly host, returns to original owner Breakroom on death', () => {
    const state = makeReadyMatch();
    const friendlyHost = state.players.p1.hand[0];
    friendlyHost.attack = 2; friendlyHost.efficiency = 2;
    friendlyHost.health = 3; friendlyHost.stamina = 3; friendlyHost.maxStamina = 3;
    friendlyHost.baseTemplate = {
      baseCost: 1, efficiency: 2, stamina: 3, abilities: [],
      isFrontDeskGuard: false, isRush: false, isFirstResponder: false, isInfiltration: false, hasOnDeployAbility: false,
    };
    state.players.p1.battlefield.push({ slotId: 'slot_0', card: friendlyHost, canAttack: true, enteredTurn: 1 });

    const enemyHost = state.players.p2.hand[0];
    enemyHost.attack = 2; enemyHost.efficiency = 2;
    enemyHost.health = 3; enemyHost.stamina = 3; enemyHost.maxStamina = 3;
    enemyHost.baseTemplate = {
      baseCost: 1, efficiency: 2, stamina: 3, abilities: [],
      isFrontDeskGuard: false, isRush: false, isFirstResponder: false, isInfiltration: false, hasOnDeployAbility: false,
    };

    const eqDef: CardDefinition = {
      id: 'eq_lanyard_test',
      name: 'Test Lanyard',
      cardType: 'EQUIPMENT',
      rarity: 'COMMON',
      baseCost: 1,
      attack: 0,
      health: 0,
      efficiency: 0,
      stamina: 0,
      abilities: [CANONICAL_ABILITY_CATALOG.ABILITY_DIVINE_LANYARD],
      equipmentBonus: { attack: 1, health: 2, maxHealth: 2, efficiency: 1, maxStamina: 2 },
    };
    state.cardRegistry![eqDef.id] = eqDef;
    const eqInst = instantiateCard(eqDef, 'p2', 'BATTLEFIELD');
    eqInst.currentZone = 'BATTLEFIELD';
    enemyHost.attachments = [eqInst];
    recalculateCharacterStats(enemyHost);
    recalculateKeywords(enemyHost);
    grantFirstDamageShield(enemyHost, eqInst.instanceId);
    state.players.p2.battlefield.push({ slotId: 'slot_0', card: enemyHost, canAttack: true, enteredTurn: 1 });

    // Step 1: Steal opposing equipment
    const stealRes = resolveAbilityEffect(
      state,
      'p1',
      'src_req',
      CANONICAL_ABILITY_CATALOG.ABILITY_GEAR_REQUISITION,
      { type: 'EQUIPMENT', hostInstanceId: enemyHost.instanceId, equipmentInstanceId: eqInst.instanceId }
    );
    assert.strictEqual(stealRes.success, true);
    assert.strictEqual(enemyHost.attachments.length, 0);
    assert.strictEqual(enemyHost.hasFirstDamageShield, false, 'Shield must be stripped from enemy host');
    assert.ok(state.pendingDecision && state.pendingDecision.type === 'EQUIPMENT_ATTACHMENT_SELECTION');
    assert.strictEqual(state.pendingDecision.isRequisition, true);

    // Step 2: Choose friendly host
    const attachRes = executeAction(state, {
      type: 'SELECT_EQUIPMENT_HOST',
      playerId: 'p1',
      hostInstanceId: friendlyHost.instanceId,
    });
    assert.strictEqual(attachRes.success, true, attachRes.error);
    assert.strictEqual(state.pendingDecision, null);
    assert.strictEqual(friendlyHost.attachments?.length, 1);
    assert.strictEqual(friendlyHost.attack, 3, 'Friendly host gains +1 Attack');
    assert.strictEqual(friendlyHost.hasFirstDamageShield, true, 'Unconsumed shield transfers to friendly host');
    assert.strictEqual(eqInst.ownerId, 'p1');
    assert.strictEqual(eqInst.originalOwnerId, 'p2');

    // When friendly host later clocks out, stolen equipment returns to original owner (P2) Breakroom
    friendlyHost.health = 0;
    friendlyHost.stamina = 0;
    evaluateStateBasedActions(state);
    assert.strictEqual(state.players.p2.breakroom.some(c => c.instanceId === eqInst.instanceId), true, 'Stolen equipment must return to P2 Breakroom');
    assert.strictEqual(eqInst.ownerId, 'p2');
  });

  test('Preset catalog integrity: all 8 new abilities appear in CREATION_OFFICIAL_ABILITIES_CATALOG with unique IDs', () => {
    const newIds = [
      'ABILITY_DOUBLE_BOOKED_RUSH',
      'ABILITY_CABLE_WHIP',
      'ABILITY_DEADLINE_CRUNCH',
      'ABILITY_COFFEE_RUN',
      'ABILITY_STAND_IN_CREW',
      'ABILITY_CHECK_THE_SCHEDULE',
      'ABILITY_OVERTIME_DRAW',
      'ABILITY_GEAR_REQUISITION',
    ];
    const seen = new Set<string>();
    for (const p of CREATION_OFFICIAL_ABILITIES_CATALOG) {
      assert.strictEqual(seen.has(p.id), false, `Duplicate preset ID: ${p.id}`);
      seen.add(p.id);
    }
    for (const id of newIds) {
      assert.ok(seen.has(id), `${id} must exist in CREATION_OFFICIAL_ABILITIES_CATALOG`);
    }
  });

  test('QA Regression: #2 Cable Whip sorts by numeric slotId even when battlefield array is out of order ([slot_1, slot_2, slot_0])', () => {
    const state = makeReadyMatch();
    const attacker = state.players.p1.hand[0];
    attacker.attack = 3; attacker.efficiency = 3;
    attacker.health = 5; attacker.stamina = 5; attacker.maxStamina = 5;
    attacker.abilities = [CANONICAL_ABILITY_CATALOG.ABILITY_CABLE_WHIP];
    state.players.p1.battlefield.push({ slotId: 'slot_0', card: attacker, canAttack: true, enteredTurn: 1 });

    const unitAtSlot1 = state.players.p2.hand[0];
    unitAtSlot1.health = 5; unitAtSlot1.stamina = 5; unitAtSlot1.maxStamina = 5;
    const unitAtSlot2 = state.players.p2.hand[1];
    unitAtSlot2.health = 5; unitAtSlot2.stamina = 5; unitAtSlot2.maxStamina = 5;
    const unitAtSlot0 = state.players.p2.hand[2];
    unitAtSlot0.health = 5; unitAtSlot0.stamina = 5; unitAtSlot0.maxStamina = 5;

    // Out-of-order array: slot_1 at index 0, slot_2 at index 1, slot_0 at index 2
    // Visual order left-to-right is [slot_0, slot_1, slot_2]
    state.players.p2.battlefield.push(
      { slotId: 'slot_1', card: unitAtSlot1, canAttack: true, enteredTurn: 1 },
      { slotId: 'slot_2', card: unitAtSlot2, canAttack: true, enteredTurn: 1 },
      { slotId: 'slot_0', card: unitAtSlot0, canAttack: true, enteredTurn: 1 }
    );

    // Attacking slot_1 must splash BOTH slot_0 (left) and slot_2 (right)
    const res = executeAttack(state, attacker.instanceId, { type: 'CHARACTER', characterInstanceId: unitAtSlot1.instanceId });
    assert.strictEqual(res.success, true);
    assert.strictEqual(unitAtSlot1.health, 2);
    assert.strictEqual(unitAtSlot0.health, 4, 'slot_0 (visual left neighbor of slot_1) must take 1 splash');
    assert.strictEqual(unitAtSlot2.health, 4, 'slot_2 (visual right neighbor of slot_1) must take 1 splash');
  });

  test('QA Regression: #10 Check the Schedule via PLAY_CARD clears pendingContinuation and moves Incident to Breakroom', () => {
    const state = makeReadyMatch();
    const scryDef: CardDefinition = {
      id: 'inc_check_schedule',
      name: 'Check the Schedule Incident',
      cardType: 'INCIDENT',
      rarity: 'COMMON',
      baseCost: 1,
      attack: 0, health: 0, efficiency: 0, stamina: 0,
      abilities: [CANONICAL_ABILITY_CATALOG.ABILITY_CHECK_THE_SCHEDULE],
    };
    state.cardRegistry![scryDef.id] = scryDef;
    const incCard = instantiateCard(scryDef, 'p1', 'HAND');
    state.players.p1.hand.push(incCard);
    const top1 = state.players.p1.deck[0];

    const playRes = executeAction(state, { type: 'PLAY_CARD', playerId: 'p1', cardInstanceId: incCard.instanceId });
    assert.strictEqual(playRes.success, true, playRes.error);
    assert.ok(state.pendingDecision && state.pendingDecision.type === 'DECK_CARD_SELECTION');

    const pickRes = executeAction(state, { type: 'RESOLVE_DECK_SELECTION', playerId: 'p1', chosenInstanceId: top1.instanceId });
    assert.strictEqual(pickRes.success, true, pickRes.error);
    assert.strictEqual(state.pendingDecision, null);
    assert.strictEqual(state.pendingContinuation, null, 'pendingContinuation must be cleared after RESOLVE_DECK_SELECTION');
    assert.strictEqual(state.players.p1.breakroom.some(c => c.instanceId === incCard.instanceId), true, 'Incident must land in Breakroom');
  });

  test('QA Regression: #15 Gear Requisition via PLAY_CARD clears pendingContinuation, lands Incident in Breakroom, and DESTROY_EQUIPMENT restores originalOwnerId', () => {
    const state = makeReadyMatch();
    const friendlyHost = state.players.p1.hand[0];
    friendlyHost.attack = 2; friendlyHost.efficiency = 2;
    friendlyHost.health = 4; friendlyHost.stamina = 4; friendlyHost.maxStamina = 4;
    state.players.p1.battlefield.push({ slotId: 'slot_0', card: friendlyHost, canAttack: true, enteredTurn: 1 });

    const enemyHost = state.players.p2.hand[0];
    enemyHost.attack = 2; enemyHost.efficiency = 2;
    enemyHost.health = 4; enemyHost.stamina = 4; enemyHost.maxStamina = 4;
    const eqDef: CardDefinition = {
      id: 'eq_req_e2e',
      name: 'Boom Mic',
      cardType: 'EQUIPMENT',
      rarity: 'COMMON',
      baseCost: 1,
      attack: 0, health: 0, efficiency: 0, stamina: 0,
      abilities: [],
      equipmentBonus: { attack: 1, health: 1, maxHealth: 1, efficiency: 1, maxStamina: 1 },
    };
    state.cardRegistry![eqDef.id] = eqDef;
    const eqInst = instantiateCard(eqDef, 'p2', 'BATTLEFIELD');
    enemyHost.attachments = [eqInst];
    recalculateCharacterStats(enemyHost);
    state.players.p2.battlefield.push({ slotId: 'slot_0', card: enemyHost, canAttack: true, enteredTurn: 1 });

    const reqDef: CardDefinition = {
      id: 'inc_gear_req',
      name: 'Gear Requisition Incident',
      cardType: 'INCIDENT',
      rarity: 'UNCOMMON',
      baseCost: 2,
      attack: 0, health: 0, efficiency: 0, stamina: 0,
      abilities: [CANONICAL_ABILITY_CATALOG.ABILITY_GEAR_REQUISITION],
    };
    state.cardRegistry![reqDef.id] = reqDef;
    const reqCard = instantiateCard(reqDef, 'p1', 'HAND');
    state.players.p1.hand.push(reqCard);

    // Step 0: PLAY_CARD
    const playRes = executeAction(state, { type: 'PLAY_CARD', playerId: 'p1', cardInstanceId: reqCard.instanceId });
    assert.strictEqual(playRes.success, true, playRes.error);
    assert.ok(state.pendingDecision && state.pendingDecision.type === 'ABILITY_TARGET_SELECTION');

    // Step 1: RESOLVE_ABILITY_TARGET (choose enemy equipment)
    const targetRes = executeAction(state, {
      type: 'RESOLVE_ABILITY_TARGET',
      playerId: 'p1',
      target: { type: 'EQUIPMENT', hostInstanceId: enemyHost.instanceId, equipmentInstanceId: eqInst.instanceId },
    });
    assert.strictEqual(targetRes.success, true, targetRes.error);
    assert.strictEqual((state.pendingDecision as any)?.type, 'EQUIPMENT_ATTACHMENT_SELECTION');

    // Step 2: SELECT_EQUIPMENT_HOST (choose friendly host)
    const hostRes = executeAction(state, {
      type: 'SELECT_EQUIPMENT_HOST',
      playerId: 'p1',
      hostInstanceId: friendlyHost.instanceId,
    });
    assert.strictEqual(hostRes.success, true, hostRes.error);
    assert.strictEqual(state.pendingDecision, null);
    assert.strictEqual(state.pendingContinuation, null, 'pendingContinuation must be cleared after Gear Requisition Incident');
    assert.strictEqual(state.players.p1.breakroom.some(c => c.instanceId === reqCard.instanceId), true, 'Incident must land in Breakroom');

    // Now P2 destroys the stolen equipment with Gear Return (DESTROY_EQUIPMENT) -> must return to P2's Breakroom!
    const destroyRes = resolveAbilityEffect(
      state,
      'p2',
      'src_gear_return',
      CANONICAL_ABILITY_CATALOG.ABILITY_WORKAROUND,
      { type: 'EQUIPMENT', hostInstanceId: friendlyHost.instanceId, equipmentInstanceId: eqInst.instanceId }
    );
    assert.strictEqual(destroyRes.success, true);
    assert.strictEqual(eqInst.ownerId, 'p2', 'DESTROY_EQUIPMENT must restore originalOwnerId (p2)');
    assert.strictEqual(state.players.p2.breakroom.some(c => c.instanceId === eqInst.instanceId), true, 'Destroyed requisitioned gear must return to original owner (P2) Breakroom');
  });

  test('Workstream C: Double-Booked Rush emits zero bogus +0/+0 buff logs on attack', () => {
    const state = makeReadyMatch();
    const attacker = state.players.p1.hand[0];
    attacker.attack = 4; attacker.efficiency = 4;
    attacker.health = 4; attacker.stamina = 4; attacker.maxStamina = 4;
    attacker.abilities = [CANONICAL_ABILITY_CATALOG.ABILITY_DOUBLE_BOOKED_RUSH];
    const defender = state.players.p2.hand[0];
    defender.attack = 1; defender.efficiency = 1;
    defender.health = 2; defender.stamina = 2; defender.maxStamina = 2;
    state.players.p1.battlefield.push({ slotId: 'slot_0', card: attacker, canAttack: true, enteredTurn: 1 });
    state.players.p2.battlefield.push({ slotId: 'slot_0', card: defender, canAttack: true, enteredTurn: 1 });

    const res = executeAttack(state, attacker.instanceId, { type: 'CHARACTER', characterInstanceId: defender.instanceId });
    assert.strictEqual(res.success, true);
    const hasBogusBuffLog = res.events.some(e => e.includes('Double-Booked Rush') && (e.includes('+0') || e.includes('buffed')));
    assert.strictEqual(hasBogusBuffLog, false, 'Double-Booked Rush must not emit bogus +0/+0 buff log');
    const overflowLogs = res.events.filter(e => e.includes('Double-Booked Rush') && e.includes('overflow'));
    assert.strictEqual(overflowLogs.length, 1, 'Double-Booked Rush must emit exactly 1 overflow damage log');
  });

  test('Workstream C: Check the Schedule Incident is blocked when deck is empty', () => {
    const state = makeReadyMatch();
    state.players.p1.deck = [];
    const scryDef: CardDefinition = {
      id: 'inc_scry_empty',
      name: 'Empty Deck Schedule',
      cardType: 'INCIDENT',
      rarity: 'COMMON',
      baseCost: 1,
      attack: 0, health: 0, efficiency: 0, stamina: 0,
      abilities: [CANONICAL_ABILITY_CATALOG.ABILITY_CHECK_THE_SCHEDULE],
    };
    state.cardRegistry![scryDef.id] = scryDef;
    const scryCard = instantiateCard(scryDef, 'p1', 'HAND');
    state.players.p1.hand.push(scryCard);

    const check = validateAction(state, { type: 'PLAY_CARD', playerId: 'p1', cardInstanceId: scryCard.instanceId });
    assert.strictEqual(check.valid, false, 'Check the Schedule Incident must be blocked when deck is empty');
  });

  test('Workstream C: QUEUE_CARD blocks Deadline Crunch / Overtime Draw at <= 2 HP and runtime fizzles safely if HP drops before resolution', () => {
    const state = makeReadyMatch();
    const otDef: CardDefinition = {
      id: 'inc_ot_queue_guard',
      name: 'Overtime Draw Queue Guard',
      cardType: 'INCIDENT',
      rarity: 'COMMON',
      baseCost: 2,
      attack: 0, health: 0, efficiency: 0, stamina: 0,
      abilities: [CANONICAL_ABILITY_CATALOG.ABILITY_OVERTIME_DRAW],
    };
    state.cardRegistry![otDef.id] = otDef;
    const otCard = instantiateCard(otDef, 'p1', 'HAND');
    state.players.p1.hand.push(otCard);

    // Blocked from queueing at <= 2 HP
    state.players.p1.playerHealth = 2;
    state.players.p1.morale = 2;
    const queueBlocked = validateAction(state, {
      type: 'QUEUE_CARD',
      playerId: 'p1',
      cardInstanceId: otCard.instanceId,
      queueDuration: 1,
    });
    assert.strictEqual(queueBlocked.valid, false, 'QUEUE_CARD must reject Overtime Draw at <= 2 Supervisor Health');

    // Runtime fizzle safety if resolved at <= 2 HP (e.g. queued while healthy, then damaged)
    const handLenBefore = state.players.p1.hand.length;
    const fizzleRes = resolveAbilityEffect(
      state,
      'p1',
      otCard.instanceId,
      CANONICAL_ABILITY_CATALOG.ABILITY_OVERTIME_DRAW,
      { type: 'NONE' }
    );
    assert.strictEqual(fizzleRes.success, true);
    assert.strictEqual(fizzleRes.fizzled, true, 'Overtime Draw must fizzle safely if resolved at <= 2 HP');
    assert.strictEqual(state.players.p1.playerHealth, 2, 'Supervisor Health must not drop below 2 on fizzled Overtime Draw');
    assert.strictEqual(state.players.p1.hand.length, handLenBefore);
  });

  test('Workstream C QA Regression: AI getNextAIAction never queues Deadline Crunch / Overtime Draw at <= 2 HP', () => {
    const state = makeReadyMatch();
    state.activePlayerId = 'p2';
    state.players.p2.playerHealth = 2;
    state.players.p2.morale = 2;
    state.players.p2.currentShift = 3;
    state.players.p2.hasUsedDirectStrikeThisTurn = true;
    state.players.p2.hand = [];

    const crunchDef: CardDefinition = {
      id: 'inc_ai_crunch_3cost',
      name: 'AI Crunch 3-Cost',
      cardType: 'INCIDENT',
      rarity: 'UNCOMMON',
      baseCost: 3,
      attack: 0, health: 0, efficiency: 0, stamina: 0,
      abilities: [CANONICAL_ABILITY_CATALOG.ABILITY_DEADLINE_CRUNCH],
    };
    state.cardRegistry![crunchDef.id] = crunchDef;
    const crunchCard = instantiateCard(crunchDef, 'p2', 'HAND');
    state.players.p2.hand.push(crunchCard);

    const aiAction = getNextAIAction(state);
    assert.notStrictEqual(aiAction.type, 'QUEUE_CARD', 'AI must not attempt to queue Deadline Crunch at <= 2 HP');
    assert.strictEqual(aiAction.type, 'END_TURN');
  });
});
