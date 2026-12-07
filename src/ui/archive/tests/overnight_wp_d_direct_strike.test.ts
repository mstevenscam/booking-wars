/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Work Package D Verification Suite — Once-Per-Turn 2-Shift Direct Strike (Engine, AI & HUD)
 */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import ReactDOMServer from 'react-dom/server';
import 'fake-indexeddb/auto';

import { ArchiveStorage } from '../storage';
import { CardArtworkManager } from '../cardArtworkManager';
import { CardCompatibilityValidator } from '../cardCompatibilityValidator';
import { CardBridge } from '../cardBridge';
import { createStandardComplianceRoster, LiveGameController } from '../matchBridge';
import { createInitialGameState } from '../../../engine/state';
import { executeAction } from '../../../engine/actions';
import { executeShiftStart, completeClockOutCleanup } from '../../../engine/turn_manager';
import { executeAIOpponentTurn } from '../aiOpponent';
import { BattlefieldScreen } from '../../screens/BattlefieldScreen';

function makeLiveState() {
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
  state.players.p1.currentShift = 4;
  state.players.p1.baseShiftCapacity = 4;
  state.players.p2.currentShift = 4;
  state.players.p2.baseShiftCapacity = 4;
  return { state, bridge, storage, artwork };
}

describe('Work Package D — Direct Strike Mechanic (2 Shift -> 2 Player Health, Once Per Turn)', () => {
  test('D3. Human player executes Direct Strike once, deducts 2 Shift, deals 2 Player Health, rejects second use, resets next turn', () => {
    const { state } = makeLiveState();
    const p2StartHp = state.players.p2.playerHealth ?? state.players.p2.morale;

    // 1. Valid first use
    const res1 = executeAction(state, { type: 'DIRECT_STRIKE', playerId: 'p1' });
    assert.strictEqual(res1.success, true);
    assert.strictEqual(state.players.p1.currentShift, 2);
    assert.strictEqual(state.players.p1.hasUsedDirectStrikeThisTurn, true);
    assert.strictEqual(state.players.p2.playerHealth, p2StartHp - 2);
    assert.strictEqual(state.players.p2.morale, p2StartHp - 2);

    // 2. Second use in same turn rejected cleanly without mutating Shift or HP
    const res2 = executeAction(state, { type: 'DIRECT_STRIKE', playerId: 'p1' });
    assert.strictEqual(res2.success, false);
    assert.strictEqual(res2.code, 'DIRECT_STRIKE_ALREADY_USED');
    assert.strictEqual(state.players.p1.currentShift, 2);
    assert.strictEqual(state.players.p2.playerHealth, p2StartHp - 2);

    // 3. Opponent-turn use rejected
    const resOpp = executeAction(state, { type: 'DIRECT_STRIKE', playerId: 'p2' });
    assert.strictEqual(resOpp.success, false);
    assert.strictEqual(resOpp.code, 'NOT_ACTIVE_PLAYER');

    // 4. Turn boundary resets P1 eligibility on P1's next SHIFT_START
    completeClockOutCleanup(state); // switches to p2
    assert.strictEqual(state.activePlayerId, 'p2');
    state.currentPhase = 'OPERATIONAL_ACTION';
    completeClockOutCleanup(state); // switches back to p1
    assert.strictEqual(state.activePlayerId, 'p1');
    executeShiftStart(state);
    assert.strictEqual(state.players.p1.hasUsedDirectStrikeThisTurn, false);
  });

  test('D3. Insufficient Shift (<2), non-OPERATIONAL_ACTION phase, and game-over state reject Direct Strike atomically', () => {
    const { state } = makeLiveState();

    // Insufficient Shift
    state.players.p1.currentShift = 1;
    const lowShift = executeAction(state, { type: 'DIRECT_STRIKE', playerId: 'p1' });
    assert.strictEqual(lowShift.success, false);
    assert.strictEqual(lowShift.code, 'INSUFFICIENT_SHIFT');
    assert.strictEqual(state.players.p1.currentShift, 1);

    // Wrong phase
    state.players.p1.currentShift = 4;
    state.currentPhase = 'SHIFT_START';
    const wrongPhase = executeAction(state, { type: 'DIRECT_STRIKE', playerId: 'p1' });
    assert.strictEqual(wrongPhase.success, false);
    assert.strictEqual(wrongPhase.code, 'INVALID_PHASE');

    // Lethal strike ends match and subsequent strike is rejected
    state.currentPhase = 'OPERATIONAL_ACTION';
    state.players.p2.playerHealth = 2;
    state.players.p2.morale = 2;
    const lethal = executeAction(state, { type: 'DIRECT_STRIKE', playerId: 'p1' });
    assert.strictEqual(lethal.success, true);
    assert.strictEqual(state.players.p2.playerHealth, 0);
    assert.strictEqual(state.status, 'COMPLETED');
    assert.strictEqual(state.result?.winner, 'p1');

    const postGame = executeAction(state, { type: 'DIRECT_STRIKE', playerId: 'p1' });
    assert.strictEqual(postGame.success, false);
    assert.strictEqual(postGame.code, 'MATCH_NOT_ACTIVE');
  });

  test('D4. AI opponent uses Direct Strike at most once per turn when affordable', () => {
    const { state, bridge, storage, artwork } = makeLiveState();
    const controller = new LiveGameController(bridge, storage, artwork);
    (controller as any).engineState = state;
    state.activePlayerId = 'p2';
    state.currentPhase = 'OPERATIONAL_ACTION';
    state.players.p2.hand = []; // no cards to play -> AI uses remaining Shift for Direct Strike
    state.players.p2.currentShift = 4;
    const p1Before = state.players.p1.playerHealth ?? state.players.p1.morale;

    const aiRes = executeAIOpponentTurn(controller, 'TECHNOLOGIST');
    assert.strictEqual(aiRes.endedTurn, true);
    assert.strictEqual(state.players.p1.playerHealth, p1Before - 2, 'AI must strike once for 2 damage, never twice');
  });

  test('D2. BattlefieldScreen renders Direct Strike HUD button beside Shift crystals in enabled and used states', () => {
    const { bridge, storage, artwork } = makeLiveState();
    const controller = new LiveGameController(bridge, storage, artwork);
    const viewState = controller.getState();

    const activeHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(BattlefieldScreen, {
        state: {
          ...viewState,
          activePlayerSide: 'PLAYER',
          activePhase: 'OPERATIONAL_ACTION',
          player: { ...viewState.player, shiftAvailable: 4, hasUsedDirectStrikeThisTurn: false },
        },
        onAdvancePhase: () => {},
        onPlayCard: () => true,
        onExecuteAttack: () => true,
        onExpediteTicket: () => {},
        onResetDemo: () => {},
        onDirectStrike: () => true,
      })
    );
    assert.ok(activeHtml.includes('DIRECT STRIKE — 2'));

    const usedHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(BattlefieldScreen, {
        state: {
          ...viewState,
          activePlayerSide: 'PLAYER',
          activePhase: 'OPERATIONAL_ACTION',
          player: { ...viewState.player, shiftAvailable: 2, hasUsedDirectStrikeThisTurn: true },
        },
        onAdvancePhase: () => {},
        onPlayCard: () => true,
        onExecuteAttack: () => true,
        onExpediteTicket: () => {},
        onResetDemo: () => {},
        onDirectStrike: () => true,
      })
    );
    assert.ok(usedHtml.includes('DIRECT STRIKE USED'));
  });
});
