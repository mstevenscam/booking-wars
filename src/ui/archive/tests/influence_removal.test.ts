/**
 * BOOKING WARS — INFLUENCE REMOVAL REGRESSION TEST SUITE (STAGE 4C)
 * 
 * Verifies the complete decoupling and removal of the legacy Influence mechanic:
 * 1. CardDefinition & CardInstance instantiate cleanly without influence.
 * 2. Booking Queue resolves multiple 0-turn tickets in strict FIFO order without Influence tie-breaking.
 * 3. Broadcast 4K Camera Rig (Telephoto Zoom) grants +1 Efficiency at End of Shift while occupying centre slot.
 * 4. Card bridge cleanly converts playable cards and built-in cards without requiring or populating influence.
 * 5. Card balance formulas evaluate vanilla stat budgets without Influence taxation.
 */

import test, { describe } from 'node:test';
import assert from 'node:assert/strict';
import { 
  instantiateCard, 
  createInitialGameState, 
  CardDefinition 
} from '../../../engine/state.ts';
import { 
  sortResolvingTickets, 
  QueuedTicket 
} from '../../../engine/booking_queue.ts';
import { 
  executeClockOut 
} from '../../../engine/turn_manager.ts';
import { 
  evaluateCardBalance 
} from '../../../engine/balance.ts';
import { CardBridge } from '../cardBridge.ts';
import { PlayableCardDefinition } from '../types.ts';

describe('Stage 4C: Influence Mechanic Removal Verification', () => {

  test('1. CardDefinition & CardInstance instantiate cleanly without influence attribute', () => {
    const cardDef: CardDefinition = {
      id: 'clean_worker_unit',
      name: 'Clean Worker Unit',
      cardType: 'CHARACTER',
      baseCost: 3,
      efficiency: 3,
      stamina: 4,
      isFrontDeskGuard: false,
      abilities: []
    };

    // Assert type definition allows cardDef without influence
    assert.strictEqual(cardDef.influence, undefined, 'CardDefinition must not require influence');

    const instance = instantiateCard(cardDef, 'p1', 'HAND');
    assert.strictEqual(instance.cardDefId, 'clean_worker_unit');
    assert.strictEqual(instance.efficiency, 3);
    assert.strictEqual(instance.stamina, 4);
    assert.strictEqual(instance.influence, undefined, 'CardInstance must not have mandatory influence');
  });

  test('2. Booking Queue resolves multiple 0-turn tickets in strict FIFO order without Influence tie-breaking', () => {
    // 3 tickets all ready to resolve (remainingTurns = 0), queued on different turns/fifo indices
    const tickets: QueuedTicket[] = [
      {
        id: 'ticket_late_high_inf',
        cardId: 'late_card',
        cardName: 'Late Submission',
        baseCost: 5,
        effectiveCost: 4,
        queuedTurn: 3,
        queueDuration: 1,
        remainingTurns: 0,
        ownerId: 'p1',
        fifoIndex: 1
      },
      {
        id: 'ticket_early_a',
        cardId: 'early_card_a',
        cardName: 'Early Submission A',
        baseCost: 3,
        effectiveCost: 2,
        queuedTurn: 1,
        queueDuration: 3,
        remainingTurns: 0,
        ownerId: 'p1',
        fifoIndex: 1
      },
      {
        id: 'ticket_early_b',
        cardId: 'early_card_b',
        cardName: 'Early Submission B',
        baseCost: 4,
        effectiveCost: 3,
        queuedTurn: 1,
        queueDuration: 3,
        remainingTurns: 0,
        ownerId: 'p1',
        fifoIndex: 2
      }
    ];

    const sorted = sortResolvingTickets(tickets, 'p1');

    // Expected FIFO order:
    // 1st: ticket_early_a (Queued Turn 1, FIFO index 1)
    // 2nd: ticket_early_b (Queued Turn 1, FIFO index 2)
    // 3rd: ticket_late_high_inf (Queued Turn 3, FIFO index 1)
    assert.strictEqual(sorted[0].id, 'ticket_early_a', 'Older queuedTurn (Turn 1) must resolve before Turn 3');
    assert.strictEqual(sorted[1].id, 'ticket_early_b', 'Same queuedTurn resolves by fifoIndex');
    assert.strictEqual(sorted[2].id, 'ticket_late_high_inf', 'Later queuedTurn resolves after earlier tickets');
  });

  test('3. Broadcast 4K Camera Rig (Telephoto Zoom) gains +1 Efficiency at End of Shift while in centre slot', () => {
    const p1Deck = Array(30).fill(null).map((_, i) => ({
      id: `p1_card_${i}`,
      name: `Card ${i}`,
      cardType: 'CHARACTER' as const,
      baseCost: 1,
      efficiency: 1,
      stamina: 1
    }));
    const p2Deck = Array(30).fill(null).map((_, i) => ({
      id: `p2_card_${i}`,
      name: `Card ${i}`,
      cardType: 'CHARACTER' as const,
      baseCost: 1,
      efficiency: 1,
      stamina: 1
    }));

    const match = createInitialGameState({
      p1Deck,
      p2Deck,
      config: 'CONFIG_D'
    });
    const p1 = match.players.p1;
    match.currentTurn = 1;
    match.activePlayerId = 'p1';
    match.currentPhase = 'OPERATIONAL_ACTION';

    const cameraCard = instantiateCard({
      id: 'broadcast_camera',
      name: 'Broadcast 4K Camera Rig',
      cardType: 'CHARACTER',
      baseCost: 5,
      efficiency: 2,
      stamina: 6,
      abilities: [{
        abilityId: 'ABILITY_TELEPHOTO_ZOOM',
        name: 'Telephoto Zoom',
        trigger: 'END_OF_SHIFT',
        targetFilter: 'SELF',
        effectType: 'BUFF_STAT',
        primaryValue: 0,
        customDescription: 'End of Shift: Gains +1 Efficiency if occupying the centre slot.'
      }]
    }, 'p1', 'BATTLEFIELD');

    p1.battlefield = [
      { slotId: 'slot_0', card: instantiateCard({ id: 'dummy_0', name: 'D0', cardType: 'CHARACTER', baseCost: 1, efficiency: 1, stamina: 1 }, 'p1', 'BATTLEFIELD'), canAttack: false, enteredTurn: 1 },
      { slotId: 'slot_1', card: instantiateCard({ id: 'dummy_1', name: 'D1', cardType: 'CHARACTER', baseCost: 1, efficiency: 1, stamina: 1 }, 'p1', 'BATTLEFIELD'), canAttack: false, enteredTurn: 1 },
      { slotId: 'slot_2', card: cameraCard, canAttack: false, enteredTurn: 1 }
    ];

    assert.strictEqual(cameraCard.efficiency, 2, 'Initial efficiency must be 2');

    // Clock out turn
    executeClockOut(match);

    assert.strictEqual(cameraCard.efficiency, 3, 'Camera in centre slot must gain +1 Efficiency at End of Shift');

    // Negative case: move camera to slot 0 and verify no efficiency buff
    const dummySlot2Card = instantiateCard({ id: 'dummy_2', name: 'D2', cardType: 'CHARACTER', baseCost: 1, efficiency: 1, stamina: 1 }, 'p1', 'BATTLEFIELD');
    p1.battlefield[0].card = cameraCard;
    p1.battlefield[2].card = dummySlot2Card;
    cameraCard.efficiency = 3;
    executeClockOut(match);
    assert.strictEqual(cameraCard.efficiency, 3, 'Camera in slot 0 must NOT gain Efficiency');

    // Negative case: silenced camera in centre slot
    p1.battlefield[2].card = cameraCard;
    p1.battlefield[0].card = dummySlot2Card;
    cameraCard.isSilenced = true;
    executeClockOut(match);
    assert.strictEqual(cameraCard.efficiency, 3, 'Silenced camera in centre slot must NOT gain Efficiency');
  });

  test('4. Card bridge converts playable definitions and built-ins cleanly without influence', () => {
    const bridge = new CardBridge();

    const mockPlayable: PlayableCardDefinition = {
      playableCardId: 'play-sound-engineer-test',
      archiveId: null,
      displayName: 'Lead Sound Recordist',
      variationName: 'Standard',
      cardType: 'CHARACTER',
      rarity: 'COMMON',
      department: 'TECH',
      shiftCost: 3,
      efficiency: 3,
      stamina: 4,
      maxStamina: 4,
      keywords: ['Staging Order 1'],
      abilityId: null,
      abilityName: null,
      abilityDesc: null,
      flavor: 'Listens intently to hums and buzzes.',
      isActive: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    const engineDef = bridge.convertPlayableToEngineCardDefinition(mockPlayable);
    assert.strictEqual(engineDef.id, 'play-sound-engineer-test');
    assert.strictEqual(engineDef.baseCost, 3);
    assert.strictEqual(engineDef.efficiency, 3);
    assert.strictEqual(engineDef.stamina, 4);
    assert.strictEqual(engineDef.influence, undefined, 'Converted CardDefinition must not have influence');

    const builtInDave = bridge.getBuiltInCard('dave_maestro');
    assert.ok(builtInDave);
    const builtInDef = bridge.convertBuiltInToEngineCardDefinition(builtInDave);
    assert.strictEqual(builtInDef.id, 'dave_maestro');
    assert.strictEqual(builtInDef.influence, undefined, 'Built-in conversion must not populate influence');
  });

  test('5. Card balance formula evaluates without requiring influence', () => {
    // 2-cost vanilla card: Expected budget = (2 * 2) + 1 = 5
    const vanillaCard = evaluateCardBalance({
      shiftCost: 2,
      power: 2,
      stamina: 3
    });

    assert.strictEqual(vanillaCard.isBalanced, true, '2-cost 2/3 card without influence is perfectly balanced');
    assert.strictEqual(vanillaCard.delta, 0);
    assert.strictEqual(vanillaCard.breakdown.influenceTax, 0, 'Influence tax must be 0 when omitted');
  });

});
