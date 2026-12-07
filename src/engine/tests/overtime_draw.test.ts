/**
 * BOOKING WARS — OverTime Draw Mechanic Behavioral Test Suite
 *
 * Verifies:
 * 1. Option-A Unlock Gate: locked below 5 baseShiftCapacity (even with temporary Shift >= 5),
 *    unlocked at baseShiftCapacity >= 5 even after spending down to 2 Shift remaining.
 * 2. Execution: deducts 2 Shift, draws 1 card from deck to hand with zone='HAND', logs history event.
 * 3. Non-Repeatable: once per turn; second attempt rejected with OVERTIME_DRAW_ALREADY_USED; resets next SHIFT_START.
 * 4. Mutual Exclusion (Rule #5): using OverTime Draw locks Direct Strike (DIRECT_STRIKE_BLOCKED_BY_OVERTIME_DRAW);
 *    using Direct Strike locks OverTime Draw (OVERTIME_DRAW_BLOCKED_BY_DIRECT_STRIKE).
 * 5. Boundary Guards: rejects on hand full (8/8), empty deck, or non-OPERATIONAL_ACTION phase.
 * 6. AI Integration: AI triggers OverTime Draw on Turn 5+ when hand is low & non-lethal, never uses
 *    Direct Strike in the same turn, and still prioritizes lethal Direct Strike when P1 health <= 2.
 * 7. Battlefield UI SSR: locked/ready/used/mutual-lock button states & opponent turn badge render accurately.
 */

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import 'fake-indexeddb/auto';
import React from 'react';
import ReactDOMServer from 'react-dom/server';

import {
  CardDefinition,
  createInitialGameState,
  instantiateCard,
} from '../state';
import { executeAction } from '../actions';
import { executeShiftStart } from '../turn_manager';
import { LiveGameController, createStandardComplianceRoster } from '../../ui/archive/matchBridge';
import { getNextAIAction, executeAIOpponentTurn } from '../../ui/archive/aiOpponent';
import { ArchiveStorage } from '../../ui/archive/storage';
import { CardArtworkManager } from '../../ui/archive/cardArtworkManager';
import { CardCompatibilityValidator } from '../../ui/archive/cardCompatibilityValidator';
import { CardBridge } from '../../ui/archive/cardBridge';
import { createInitialDemoState } from '../../ui/mock_controller';
import { BattlefieldScreen } from '../../ui/screens/BattlefieldScreen';

function make30TestDeck(prefix: string): CardDefinition[] {
  const sup: CardDefinition = {
    id: `${prefix}-sup`,
    name: 'Test Supervisor',
    cardType: 'CHARACTER',
    rarity: 'SUPERVISOR',
    isSupervisor: true,
    baseCost: 0,
    efficiency: 3,
    attack: 3,
    stamina: 5,
    health: 5,
    maxHealth: 5,
    abilities: [],
  };
  const cards: CardDefinition[] = [sup];
  for (let i = 0; i < 15; i += 1) {
    const def: CardDefinition = {
      id: `${prefix}-char-${i}`,
      name: `Test Crew ${i}`,
      cardType: 'CHARACTER',
      rarity: 'COMMON',
      baseCost: (i % 4) + 1,
      efficiency: 2,
      attack: 2,
      stamina: 3,
      health: 3,
      maxHealth: 3,
      abilities: [],
    };
    cards.push(def);
    if (cards.length < 30) {
      cards.push(def);
    }
  }
  return cards.slice(0, 30);
}

describe('OverTime Draw Mechanic', () => {
  test('1. Option-A Unlock Gate: requires baseShiftCapacity >= 5 (ignores temporary Shift boosts below 5 cap)', () => {
    const p1Deck = make30TestDeck('otd1-p1');
    const p2Deck = make30TestDeck('otd1-p2');
    const state = createInitialGameState({ p1Deck, p2Deck, prngSeed: 101 });
    state.status = 'ACTIVE';
    state.activePlayerId = 'p1';
    state.currentPhase = 'OPERATIONAL_ACTION';

    // Capacity 4 with 5 currentShift (e.g. from Master Key) must still be LOCKED
    state.players.p1.baseShiftCapacity = 4;
    state.players.p1.currentShift = 5;

    const lockedRes = executeAction(state, { type: 'OVERTIME_DRAW', playerId: 'p1' });
    assert.equal(lockedRes.success, false);
    assert.equal(lockedRes.code, 'OVERTIME_DRAW_LOCKED');

    // Capacity 5 with only 2 currentShift remaining (after spending 3 Shift) must SUCCEED
    state.players.p1.baseShiftCapacity = 5;
    state.players.p1.currentShift = 2;
    const prevHand = state.players.p1.hand.length;
    const prevDeck = state.players.p1.deck.length;

    const okRes = executeAction(state, { type: 'OVERTIME_DRAW', playerId: 'p1' });
    assert.equal(okRes.success, true, okRes.error);
    assert.equal(state.players.p1.currentShift, 0);
    assert.equal(state.players.p1.hand.length, prevHand + 1);
    assert.equal(state.players.p1.deck.length, prevDeck - 1);
    assert.equal(state.players.p1.hand[state.players.p1.hand.length - 1].currentZone, 'HAND');
    assert.equal(state.players.p1.hasUsedOvertimeDrawThisTurn, true);
    assert.ok(state.historyLog.some((e) => e.includes('OverTime Draw: P1 spent 2 Shift to draw 1 card')));
  });

  test('2. Non-repeatable within a turn and resets cleanly on next SHIFT_START', () => {
    const state = createInitialGameState({
      p1Deck: make30TestDeck('otd2-p1'),
      p2Deck: make30TestDeck('otd2-p2'),
      prngSeed: 202,
    });
    state.status = 'ACTIVE';
    state.activePlayerId = 'p1';
    state.currentPhase = 'OPERATIONAL_ACTION';
    state.players.p1.baseShiftCapacity = 6;
    state.players.p1.currentShift = 6;

    const first = executeAction(state, { type: 'OVERTIME_DRAW', playerId: 'p1' });
    assert.equal(first.success, true);

    const second = executeAction(state, { type: 'OVERTIME_DRAW', playerId: 'p1' });
    assert.equal(second.success, false);
    assert.equal(second.code, 'OVERTIME_DRAW_ALREADY_USED');

    // Simulate next turn's SHIFT_START for p1
    state.currentTurn += 1;
    state.shiftStartExecutedFor = undefined;
    executeShiftStart(state);
    assert.equal(state.players.p1.hasUsedOvertimeDrawThisTurn, false);
    assert.equal(state.players.p1.hasUsedDirectStrikeThisTurn, false);

    state.currentPhase = 'OPERATIONAL_ACTION';
    state.players.p1.currentShift = 6;
    const nextTurnDraw = executeAction(state, { type: 'OVERTIME_DRAW', playerId: 'p1' });
    assert.equal(nextTurnDraw.success, true);
  });

  test('3. Rule #5 Mutual Exclusion: OverTime Draw locks Direct Strike, and Direct Strike locks OverTime Draw', () => {
    // Branch A: OverTime Draw -> Direct Strike must fail
    const stateA = createInitialGameState({
      p1Deck: make30TestDeck('otd3a-p1'),
      p2Deck: make30TestDeck('otd3a-p2'),
      prngSeed: 301,
    });
    stateA.status = 'ACTIVE';
    stateA.activePlayerId = 'p1';
    stateA.currentPhase = 'OPERATIONAL_ACTION';
    stateA.players.p1.baseShiftCapacity = 6;
    stateA.players.p1.currentShift = 6;

    assert.equal(executeAction(stateA, { type: 'OVERTIME_DRAW', playerId: 'p1' }).success, true);
    const blockedDs = executeAction(stateA, { type: 'DIRECT_STRIKE', playerId: 'p1' });
    assert.equal(blockedDs.success, false);
    assert.equal(blockedDs.code, 'DIRECT_STRIKE_BLOCKED_BY_OVERTIME_DRAW');
    assert.equal(stateA.players.p2.playerHealth, 30, 'Opponent health must remain untouched');

    // Branch B: Direct Strike -> OverTime Draw must also fail
    const stateB = createInitialGameState({
      p1Deck: make30TestDeck('otd3b-p1'),
      p2Deck: make30TestDeck('otd3b-p2'),
      prngSeed: 302,
    });
    stateB.status = 'ACTIVE';
    stateB.activePlayerId = 'p1';
    stateB.currentPhase = 'OPERATIONAL_ACTION';
    stateB.players.p1.baseShiftCapacity = 6;
    stateB.players.p1.currentShift = 6;

    assert.equal(executeAction(stateB, { type: 'DIRECT_STRIKE', playerId: 'p1' }).success, true);
    const blockedOtd = executeAction(stateB, { type: 'OVERTIME_DRAW', playerId: 'p1' });
    assert.equal(blockedOtd.success, false);
    assert.equal(blockedOtd.code, 'OVERTIME_DRAW_BLOCKED_BY_DIRECT_STRIKE');
  });

  test('4. Rejects OverTime Draw when hand is full (8/8), deck is empty, or phase is wrong', () => {
    const state = createInitialGameState({
      p1Deck: make30TestDeck('otd4-p1'),
      p2Deck: make30TestDeck('otd4-p2'),
      prngSeed: 404,
    });
    state.status = 'ACTIVE';
    state.activePlayerId = 'p1';
    state.players.p1.baseShiftCapacity = 6;
    state.players.p1.currentShift = 6;

    // Wrong phase
    state.currentPhase = 'SHIFT_BUDGETING';
    const badPhase = executeAction(state, { type: 'OVERTIME_DRAW', playerId: 'p1' });
    assert.equal(badPhase.success, false);
    assert.equal(badPhase.code, 'INVALID_PHASE');

    // Hand full (8/8)
    state.currentPhase = 'OPERATIONAL_ACTION';
    while (state.players.p1.hand.length < 8 && state.players.p1.deck.length > 0) {
      const card = state.players.p1.deck.shift()!;
      card.currentZone = 'HAND';
      state.players.p1.hand.push(card);
    }
    const fullHand = executeAction(state, { type: 'OVERTIME_DRAW', playerId: 'p1' });
    assert.equal(fullHand.success, false);
    assert.equal(fullHand.code, 'OVERTIME_DRAW_HAND_FULL');

    // Empty deck
    state.players.p1.hand = state.players.p1.hand.slice(0, 3);
    state.players.p1.deck = [];
    const emptyDeck = executeAction(state, { type: 'OVERTIME_DRAW', playerId: 'p1' });
    assert.equal(emptyDeck.success, false);
    assert.equal(emptyDeck.code, 'OVERTIME_DRAW_DECK_EMPTY');
  });

  test('5. AI uses OverTime Draw on Turn 5+ when low on cards & skips Direct Strike that turn, but keeps lethal Direct Strike priority', () => {
    const storage = new ArchiveStorage();
    const artwork = new CardArtworkManager(storage);
    const validator = new CardCompatibilityValidator(storage);
    const bridge = new CardBridge(storage, artwork, validator);
    const roster = createStandardComplianceRoster(bridge);
    const controller = new LiveGameController(bridge, storage, artwork);

    const state = createInitialGameState({ p1Deck: roster, p2Deck: roster, prngSeed: 505 });
    state.status = 'ACTIVE';
    state.activePlayerId = 'p2';
    state.currentPhase = 'OPERATIONAL_ACTION';
    state.players.p2.baseShiftCapacity = 5;
    state.players.p2.currentShift = 4;
    // Empty hand with expensive-free state or 2 unplayable expensive cards so AI looks at OverTime Draw
    state.players.p2.hand = state.players.p2.hand.slice(0, 1);
    state.players.p2.hand[0].currentCost = 9;
    state.players.p2.hand[0].baseCost = 9;

    const fakeController = {
      getEngineState: () => state,
      getState: () => controller.getState(),
      isLiveMatch: () => true,
      isEngineBacked: () => true,
      advancePhase: () => controller.advancePhase(),
      playCard: () => false,
      executeAttack: () => false,
      directStrike: () => executeAction(state, { type: 'DIRECT_STRIKE', playerId: 'p2' }).success,
      overtimeDraw: () => executeAction(state, { type: 'OVERTIME_DRAW', playerId: 'p2' }).success,
    };

    const nextStep = getNextAIAction(fakeController, 'TECHNOLOGIST');
    assert.deepEqual(nextStep, { type: 'OVERTIME_DRAW' });

    const otdOk = fakeController.overtimeDraw();
    assert.equal(otdOk, true);
    assert.equal(state.players.p2.hasUsedOvertimeDrawThisTurn, true);
    assert.equal(state.players.p2.currentShift, 2);

    // Even with 2 Shift remaining, AI must NOT propose DIRECT_STRIKE this turn
    const afterOtdStep = getNextAIAction(fakeController, 'TECHNOLOGIST');
    assert.notEqual(afterOtdStep.type, 'DIRECT_STRIKE');

    // Reset turn state & set lethal P1 health <= 2 -> lethal DIRECT_STRIKE takes precedence
    state.players.p2.hasUsedOvertimeDrawThisTurn = false;
    state.players.p2.currentShift = 4;
    state.players.p1.playerHealth = 2;
    state.players.p1.morale = 2;
    const lethalStep = getNextAIAction(fakeController, 'TECHNOLOGIST');
    assert.deepEqual(lethalStep, { type: 'DIRECT_STRIKE' });

    // Verify full executeAIOpponentTurn runs OverTime Draw without calling Direct Strike
    const fullTurnState = createInitialGameState({ p1Deck: roster, p2Deck: roster, prngSeed: 606 });
    fullTurnState.status = 'ACTIVE';
    fullTurnState.activePlayerId = 'p2';
    fullTurnState.currentPhase = 'OPERATIONAL_ACTION';
    fullTurnState.players.p2.baseShiftCapacity = 5;
    fullTurnState.players.p2.currentShift = 4;
    fullTurnState.players.p2.hand = [];
    // Make top drawn card unplayable so AI stops cleanly after OverTime Draw
    fullTurnState.players.p2.deck[0] = instantiateCard({ ...roster[1], id: 'expensive-test', baseCost: 8 }, 'p2', 'DECK');
    const aiTurnController = {
      getEngineState: () => fullTurnState,
      getState: () => controller.getState(),
      isLiveMatch: () => true,
      isEngineBacked: () => true,
      advancePhase: () => {
        fullTurnState.activePlayerId = 'p1';
        fullTurnState.currentPhase = 'SHIFT_START';
        return { success: true };
      },
      playCard: () => false,
      executeAttack: () => false,
      directStrike: () => executeAction(fullTurnState, { type: 'DIRECT_STRIKE', playerId: 'p2' }).success,
      overtimeDraw: () => executeAction(fullTurnState, { type: 'OVERTIME_DRAW', playerId: 'p2' }).success,
    };
    const turnResult = executeAIOpponentTurn(aiTurnController, 'TECHNOLOGIST');
    assert.equal(fullTurnState.players.p2.hasUsedOvertimeDrawThisTurn, true);
    assert.equal(fullTurnState.players.p2.hasUsedDirectStrikeThisTurn, false);
    assert.equal(fullTurnState.players.p1.playerHealth, 30);
    assert.ok(turnResult.events.some((e) => e.includes('OverTime Draw')));
  });

  test('6. BattlefieldScreen renders OverTime Draw locked, ready, mutual-lock, and Opponent AI indicator badge', () => {
    const baseState = createInitialDemoState();

    // Case A: Shift Cap 4 -> OverTime Draw locked at 5 Shift
    const lockedHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(BattlefieldScreen, {
        state: {
          ...baseState,
          activePlayerSide: 'PLAYER',
          activePhase: 'OPERATIONAL_ACTION',
          player: { ...baseState.player, shiftCap: 4, shiftAvailable: 4, deckCount: 20 },
        },
        initialViewMode: '2D',
        onAdvancePhase: () => {},
        onPlayCard: () => true,
        onExecuteAttack: () => true,
        onExpediteTicket: () => {},
        onResetDemo: () => {},
        onDirectStrike: () => true,
        onOvertimeDraw: () => true,
      })
    );
    assert.ok(lockedHtml.includes('data-testid="overtime-draw-button"'));
    assert.ok(lockedHtml.includes('OVERTIME DRAW (5 SHIFT)'));

    // Case B: Shift Cap 5 & >=2 Shift -> ready
    const readyHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(BattlefieldScreen, {
        state: {
          ...baseState,
          activePlayerSide: 'PLAYER',
          activePhase: 'OPERATIONAL_ACTION',
          player: { ...baseState.player, shiftCap: 5, shiftAvailable: 5, deckCount: 20 },
        },
        initialViewMode: '2D',
        onAdvancePhase: () => {},
        onPlayCard: () => true,
        onExecuteAttack: () => true,
        onExpediteTicket: () => {},
        onResetDemo: () => {},
        onDirectStrike: () => true,
        onOvertimeDraw: () => true,
      })
    );
    assert.ok(readyHtml.includes('OVERTIME DRAW — 2'));

    // Case C: After OverTime Draw used -> OverTime Draw Used + Direct Strike Locked + Opponent badge
    const usedHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(BattlefieldScreen, {
        state: {
          ...baseState,
          activePlayerSide: 'PLAYER',
          activePhase: 'OPERATIONAL_ACTION',
          player: {
            ...baseState.player,
            shiftCap: 5,
            shiftAvailable: 3,
            deckCount: 19,
            hasUsedOvertimeDrawThisTurn: true,
          },
          opponent: {
            ...baseState.opponent,
            hasUsedOvertimeDrawThisTurn: true,
          },
        },
        initialViewMode: '2D',
        onAdvancePhase: () => {},
        onPlayCard: () => true,
        onExecuteAttack: () => true,
        onExpediteTicket: () => {},
        onResetDemo: () => {},
        onDirectStrike: () => true,
        onOvertimeDraw: () => true,
      })
    );
    assert.ok(usedHtml.includes('OVERTIME DRAW USED'));
    assert.ok(usedHtml.includes('DIRECT STRIKE LOCKED'));
    assert.ok(usedHtml.includes('data-testid="opponent-overtime-draw-badge"'));
    assert.ok(usedHtml.includes('OVERTIME DRAW +1'));
  });
});
