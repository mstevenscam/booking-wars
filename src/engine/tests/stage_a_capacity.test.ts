/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Stage A: Dynamic Battlefield Capacity Expansion Verification Suite
 *
 * Verifies the complete Stage A requirements:
 * 1. Authoritative constants: MAX_BATTLEFIELD_CAPACITY = 10, MIN_VISIBLE_BATTLEFIELD_SLOTS = 5.
 * 2. Dynamic visual progression across all 11 cases (0 to 10 characters occupied):
 *    - 0 occupied -> 5 slots
 *    - 1 occupied -> 5 slots
 *    - 2 occupied -> 5 slots
 *    - 3 occupied -> 5 slots
 *    - 4 occupied -> 5 slots
 *    - 5 occupied -> 6 slots
 *    - 6 occupied -> 7 slots
 *    - 7 occupied -> 8 slots
 *    - 8 occupied -> 9 slots
 *    - 9 occupied -> 10 slots
 *    - 10 occupied -> 10 slots
 * 3. 11th deployment rejected with BATTLEFIELD_FULL error payload.
 * 4. Contraction behavior when characters leave the board (never drops below 5).
 * 5. Independent slot expansion per player (asymmetrical layouts).
 * 6. Engine action validation & execution for slots 0-9.
 * 7. Booking Queue Capacity Triage triggers strictly at >= 10, resolving directly at < 10.
 * 8. Live match bridge visual state mapping across dynamic capacities.
 */

import { describe, test } from 'node:test';
import assert from 'node:assert';
import {
  MAX_BATTLEFIELD_CAPACITY,
  MIN_VISIBLE_BATTLEFIELD_SLOTS,
  calculateVisibleSlotCount,
  createInitialGameState,
  instantiateCard,
  moveCardZone,
  GameState,
  CardDefinition
} from '../state.js';
import { executeAction } from '../actions.js';
import { executeShiftStart } from '../turn_manager.js';
import { convertEngineToVisualState } from '../../ui/archive/matchBridge.js';

function createMockCharacterDef(id: string, cost = 2, atk = 2, hp = 3): CardDefinition {
  return {
    id,
    name: `Worker ${id}`,
    cardType: 'CHARACTER',
    baseCost: cost,
    attack: atk,
    health: hp,
    efficiency: atk,
    stamina: hp,
    influence: 1,
    abilities: []
  };
}

function createEmptyMatch(): GameState {
  const p1Deck: CardDefinition[] = Array.from({ length: 30 }, (_, i) => createMockCharacterDef(`p1_card_${i}`));
  const p2Deck: CardDefinition[] = Array.from({ length: 30 }, (_, i) => createMockCharacterDef(`p2_card_${i}`));
  const state = createInitialGameState({
    config: 'CONFIG_D',
    p1Deck,
    p2Deck
  });
  state.players.p1.battlefield = [];
  state.players.p2.battlefield = [];
  return state;
}

describe('Stage A: Dynamic Battlefield Capacity Expansion Suite', () => {

  describe('1. Authoritative Constants & Pure Formula', () => {
    test('1.1 Authoritative constants are strictly exported', () => {
      assert.strictEqual(MAX_BATTLEFIELD_CAPACITY, 10, 'MAX_BATTLEFIELD_CAPACITY must be 10');
      assert.strictEqual(MIN_VISIBLE_BATTLEFIELD_SLOTS, 5, 'MIN_VISIBLE_BATTLEFIELD_SLOTS must be 5');
    });

    test('1.2 Formula calculateVisibleSlotCount returns 5 for 0 to 4 occupied characters', () => {
      assert.strictEqual(calculateVisibleSlotCount(0), 5, '0 occupied -> 5 slots');
      assert.strictEqual(calculateVisibleSlotCount(1), 5, '1 occupied -> 5 slots');
      assert.strictEqual(calculateVisibleSlotCount(2), 5, '2 occupied -> 5 slots');
      assert.strictEqual(calculateVisibleSlotCount(3), 5, '3 occupied -> 5 slots');
      assert.strictEqual(calculateVisibleSlotCount(4), 5, '4 occupied -> 5 slots');
    });

    test('1.3 Formula calculateVisibleSlotCount expands dynamically from 5 to 10 for 5 to 10 characters', () => {
      assert.strictEqual(calculateVisibleSlotCount(5), 6, '5 occupied -> 6 slots');
      assert.strictEqual(calculateVisibleSlotCount(6), 7, '6 occupied -> 7 slots');
      assert.strictEqual(calculateVisibleSlotCount(7), 8, '7 occupied -> 8 slots');
      assert.strictEqual(calculateVisibleSlotCount(8), 9, '8 occupied -> 9 slots');
      assert.strictEqual(calculateVisibleSlotCount(9), 10, '9 occupied -> 10 slots');
      assert.strictEqual(calculateVisibleSlotCount(10), 10, '10 occupied -> 10 slots');
    });

    test('1.4 Formula calculateVisibleSlotCount clamps hard at MAX_BATTLEFIELD_CAPACITY (10)', () => {
      assert.strictEqual(calculateVisibleSlotCount(11), 10, '11 occupied clamps to 10');
      assert.strictEqual(calculateVisibleSlotCount(15), 10, '15 occupied clamps to 10');
    });

    test('1.5 Formula respects maxOccupiedSlotIndex when explicit slot placement is used', () => {
      // If 1 card is occupied but placed explicitly at slot_6, visible slots must be at least 7
      assert.strictEqual(calculateVisibleSlotCount(1, 6), 7);
      // If 2 cards are occupied and max index is slot_9, visible slots must be 10
      assert.strictEqual(calculateVisibleSlotCount(2, 9), 10);
    });
  });

  describe('2. All 11 Exact Progression Steps in Engine & Match Bridge', () => {
    // Test each step 0 through 10 consecutively
    for (let count = 0; count <= 10; count++) {
      const expectedSlots = count < 5 ? 5 : (count === 10 ? 10 : count + 1);

      test(`2.${count + 1} Step ${count}: ${count} characters occupied -> exactly ${expectedSlots} visible slots`, () => {
        const state = createEmptyMatch();
        const p1 = state.players.p1;

        for (let i = 0; i < count; i++) {
          const card = instantiateCard(createMockCharacterDef(`unit_${i}`), 'p1', 'BATTLEFIELD');
          p1.battlefield.push({
            slotId: `slot_${i}`,
            card,
            canAttack: false,
            enteredTurn: 1
          });
        }

        assert.strictEqual(p1.battlefield.length, count, `Battlefield must contain ${count} cards`);

        const visual = convertEngineToVisualState(state);
        assert.strictEqual(
          visual.player.battlefield.length,
          expectedSlots,
          `Visual player battlefield must show exactly ${expectedSlots} slots when ${count} are occupied`
        );

        // Verify slot indexing 0..expectedSlots - 1
        for (let s = 0; s < expectedSlots; s++) {
          assert.strictEqual(visual.player.battlefield[s].slotIndex, s);
          if (s < count) {
            assert.notStrictEqual(visual.player.battlefield[s].character, null, `Slot ${s} must have character`);
          } else {
            assert.strictEqual(visual.player.battlefield[s].character, null, `Slot ${s} must be empty`);
          }
        }
      });
    }
  });

  describe('3. Hard Capacity Enforcement & 11th Deployment Rejection', () => {
    test('3.1 DEPLOY_CARD rejects 11th character with BATTLEFIELD_FULL code', () => {
      const state = createEmptyMatch();
      const p1 = state.players.p1;
      p1.currentShift = 50;
      state.currentPhase = 'OPERATIONAL_ACTION';

      // Deploy 10 characters to saturate the battlefield
      for (let i = 0; i < 10; i++) {
        const card = instantiateCard(createMockCharacterDef(`board_${i}`), 'p1', 'BATTLEFIELD');
        p1.battlefield.push({
          slotId: `slot_${i}`,
          card,
          canAttack: false,
          enteredTurn: 1
        });
      }
      assert.strictEqual(p1.battlefield.length, 10);

      // Give player an 11th character in hand
      p1.hand = [];
      const extraCard = instantiateCard(createMockCharacterDef('overflow_11'), 'p1', 'HAND');
      p1.hand.push(extraCard);

      // Attempt to deploy 11th character
      const result = executeAction(state, {
        type: 'DEPLOY_CARD',
        playerId: 'p1',
        cardInstanceId: extraCard.instanceId
      });

      assert.strictEqual(result.success, false, '11th deployment must fail');
      assert.strictEqual(result.code, 'BATTLEFIELD_FULL');
      assert.match(result.error || '', /maximum capacity \(10 characters\)/i);
      assert.strictEqual(p1.battlefield.length, 10, 'Battlefield must remain strictly at 10');
      assert.strictEqual(p1.hand.length, 1, 'Card must remain in hand');
    });

    test('3.2 moveCardZone rejects moving an 11th card to BATTLEFIELD and rolls back atomically', () => {
      const state = createEmptyMatch();
      const p1 = state.players.p1;

      for (let i = 0; i < 10; i++) {
        const card = instantiateCard(createMockCharacterDef(`b_${i}`), 'p1', 'BATTLEFIELD');
        p1.battlefield.push({
          slotId: `slot_${i}`,
          card,
          canAttack: false,
          enteredTurn: 1
        });
      }

      const extraCard = instantiateCard(createMockCharacterDef('deck_overflow'), 'p1', 'DECK');
      p1.deck.push(extraCard);

      const moveRes = moveCardZone(state, extraCard.instanceId, 'BATTLEFIELD');
      assert.strictEqual(moveRes.success, false);
      assert.match(moveRes.error || '', /maximum capacity \(10 characters\)/i);
      assert.strictEqual(p1.battlefield.length, 10);
      assert.strictEqual(extraCard.currentZone, 'DECK', 'Card must remain in source zone');
    });
  });

  describe('4. Graceful Contraction Invariants', () => {
    test('4.1 Contraction: removing characters from 10 occupied shrinks visible slots appropriately', () => {
      const state = createEmptyMatch();
      const p1 = state.players.p1;

      // Populate 10 characters
      for (let i = 0; i < 10; i++) {
        p1.battlefield.push({
          slotId: `slot_${i}`,
          card: instantiateCard(createMockCharacterDef(`c_${i}`), 'p1', 'BATTLEFIELD'),
          canAttack: false,
          enteredTurn: 1
        });
      }

      let visual = convertEngineToVisualState(state);
      assert.strictEqual(visual.player.battlefield.length, 10, '10 occupied -> 10 slots');

      // Remove the 10th card (slot_9) -> 9 occupied, max index 8 -> 10 slots
      p1.battlefield.pop();
      visual = convertEngineToVisualState(state);
      assert.strictEqual(visual.player.battlefield.length, 10, '9 occupied (max slot 8) -> 10 slots');

      // Remove 9th card (slot_8) -> 8 occupied, max index 7 -> 9 slots
      p1.battlefield.pop();
      visual = convertEngineToVisualState(state);
      assert.strictEqual(visual.player.battlefield.length, 9, '8 occupied (max slot 7) -> 9 slots');

      // Remove down to 5 occupied (slots 0..4) -> 6 slots
      while (p1.battlefield.length > 5) {
        p1.battlefield.pop();
      }
      visual = convertEngineToVisualState(state);
      assert.strictEqual(visual.player.battlefield.length, 6, '5 occupied (max slot 4) -> 6 slots');

      // Remove down to 4 occupied (slots 0..3) -> 5 slots (minimum floor)
      p1.battlefield.pop();
      visual = convertEngineToVisualState(state);
      assert.strictEqual(visual.player.battlefield.length, 5, '4 occupied -> 5 slots (minimum floor)');

      // Remove down to 0 occupied -> strictly 5 slots, never fewer
      p1.battlefield = [];
      visual = convertEngineToVisualState(state);
      assert.strictEqual(visual.player.battlefield.length, 5, '0 occupied -> strictly 5 slots, never fewer');
    });
  });

  describe('5. Independent Per-Player Expansion (Asymmetrical Layouts)', () => {
    test('5.1 Player 1 and Player 2 calculate visual slots completely independently', () => {
      const state = createEmptyMatch();
      const p1 = state.players.p1;
      const p2 = state.players.p2;

      // P1 has 8 units deployed -> 9 visible slots
      for (let i = 0; i < 8; i++) {
        p1.battlefield.push({
          slotId: `slot_${i}`,
          card: instantiateCard(createMockCharacterDef(`p1_unit_${i}`), 'p1', 'BATTLEFIELD'),
          canAttack: false,
          enteredTurn: 1
        });
      }

      // P2 has only 2 units deployed -> 5 visible slots
      for (let i = 0; i < 2; i++) {
        p2.battlefield.push({
          slotId: `slot_${i}`,
          card: instantiateCard(createMockCharacterDef(`p2_unit_${i}`), 'p2', 'BATTLEFIELD'),
          canAttack: false,
          enteredTurn: 1
        });
      }

      const visual = convertEngineToVisualState(state);
      assert.strictEqual(visual.player.battlefield.length, 9, 'P1 has 8 units -> 9 slots');
      assert.strictEqual(visual.opponent.battlefield.length, 5, 'P2 has 2 units -> 5 slots');
    });
  });

  describe('6. Booking Queue Capacity Triage Boundary (Strictly at 10)', () => {
    test('6.1 Queue ticket resolves directly onto battlefield without triage when battlefield has 9 characters', () => {
      const state = createEmptyMatch();
      const p1 = state.players.p1;
      state.currentPhase = 'SHIFT_START';

      // 9 characters on battlefield (< 10)
      for (let i = 0; i < 9; i++) {
        p1.battlefield.push({
          slotId: `slot_${i}`,
          card: instantiateCard(createMockCharacterDef(`unit_${i}`), 'p1', 'BATTLEFIELD'),
          canAttack: false,
          enteredTurn: 1
        });
      }
      assert.strictEqual(p1.battlefield.length, 9);

      // Queued ticket with 0 remaining turns
      p1.queue.push({
        id: 'ticket_9th_to_10th',
        cardId: 'c_arriving_10th',
        cardName: 'Arriving 10th Character',
        baseCost: 3,
        effectiveCost: 2,
        queuedTurn: 1,
        queueDuration: 1,
        remainingTurns: 0,
        influence: 2,
        ownerId: 'p1',
        fifoIndex: 1
      });

      executeShiftStart(state);

      // Must resolve DIRECTLY without opening Capacity Triage decision
      assert.strictEqual(state.pendingDecision, null, 'Must not open CAPACITY_TRIAGE when board has 9 units');
      assert.strictEqual(p1.battlefield.length, 10, 'Arriving card must be deployed as the 10th character');
      assert.strictEqual(p1.queue.length, 0, 'Ticket must be removed from queue');
    });

    test('6.2 Queue ticket triggers CAPACITY_TRIAGE strictly when battlefield has 10 characters', () => {
      const state = createEmptyMatch();
      const p1 = state.players.p1;
      state.currentPhase = 'SHIFT_START';

      // 10 characters on battlefield (saturated at capacity 10)
      for (let i = 0; i < 10; i++) {
        p1.battlefield.push({
          slotId: `slot_${i}`,
          card: instantiateCard(createMockCharacterDef(`unit_${i}`), 'p1', 'BATTLEFIELD'),
          canAttack: false,
          enteredTurn: 1
        });
      }
      assert.strictEqual(p1.battlefield.length, 10);

      // Queued ticket with 0 remaining turns
      p1.queue.push({
        id: 'ticket_overflow_11th',
        cardId: 'c_arriving_11th',
        cardName: 'Arriving 11th Character',
        baseCost: 3,
        effectiveCost: 2,
        queuedTurn: 1,
        queueDuration: 1,
        remainingTurns: 0,
        influence: 2,
        ownerId: 'p1',
        fifoIndex: 1
      });

      executeShiftStart(state);

      // Must pause on CAPACITY_TRIAGE
      assert.notStrictEqual(state.pendingDecision, null, 'Must open decision on saturated board');
      assert.strictEqual(state.pendingDecision?.type, 'CAPACITY_TRIAGE');
      if (state.pendingDecision?.type === 'CAPACITY_TRIAGE') {
        assert.strictEqual(state.pendingDecision.ticketId, 'ticket_overflow_11th');
      }
      assert.strictEqual(p1.battlefield.length, 10, 'Board remains at 10 during decision');
    });
  });
});
