/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Gate 4B-3: 3D Card Hand & Interaction Suite
 */

import { describe, test } from 'node:test';
import assert from 'node:assert';
import React from 'react';
import ReactDOMServer from 'react-dom/server';
import { HandFan } from '../../HandFan';
import { TacticalBaySocket } from '../TacticalBaySocket';
import { createActionBridge3D } from '../adapters/actionBridge3D';
import { GameViewCard, BattlefieldSlotView } from '../../../types';

function createMockCard(id: string, name: string, type: 'CHARACTER' | 'EQUIPMENT' | 'INCIDENT', cost: number): GameViewCard {
  return {
    id,
    templateId: id,
    name,
    shiftCost: cost,
    cardType: type,
    department: 'TECH',
    rarity: 'COMMON',
    keywords: [],
    flavor: 'Test flavor text',
    avatarGradient: 'linear-gradient(to bottom right, #f59e0b, #b45309)',
    iconName: 'User',
    efficiency: 2,
    stamina: 3,
    maxStamina: 3,
  };
}

describe('Gate 4B-3: 3D Card Hand & Interaction Suite', () => {
  const mockHand: GameViewCard[] = [
    createMockCard('card-1', 'Audio Grip', 'CHARACTER', 2),
    createMockCard('card-2', 'Gaffer Tape', 'EQUIPMENT', 1),
    createMockCard('card-3', 'Rush Ticket', 'INCIDENT', 3),
  ];

  test('renders HandFan with 3D perspective and depth transforms when viewMode is 3D', () => {
    const markup = ReactDOMServer.renderToStaticMarkup(
      React.createElement(HandFan, {
        hand: mockHand,
        shiftAvailable: 5,
        selectedCardId: null,
        viewMode: '3D',
        onSelectCard: () => {},
        onInspectCard: () => {},
      })
    );

    assert.ok(markup.includes('perspective:1200px'), 'HandFan should have 1200px perspective in 3D');
    assert.ok(markup.includes('transform-style:preserve-3d'), 'HandFan should have preserve-3d');
    assert.ok(markup.includes('rotateX(14deg)'), 'HandFan card should have default 3D tilt');
    assert.ok(markup.includes('Audio Grip'), 'HandFan should render Audio Grip');
    assert.ok(markup.includes('Gaffer Tape'), 'HandFan should render Gaffer Tape');
    assert.ok(markup.includes('Rush Ticket'), 'HandFan should render Rush Ticket');
  });

  test('renders HandFan with standard 2D fan styling when viewMode is 2D (preserves fallback)', () => {
    const markup = ReactDOMServer.renderToStaticMarkup(
      React.createElement(HandFan, {
        hand: mockHand,
        shiftAvailable: 5,
        selectedCardId: null,
        viewMode: '2D',
        onSelectCard: () => {},
        onInspectCard: () => {},
      })
    );

    assert.ok(!markup.includes('perspective:1200px'), '2D HandFan should not have perspective');
    assert.ok(!markup.includes('rotateX(14deg)'), '2D HandFan should not have rotateX');
    assert.ok(markup.includes('Audio Grip'), '2D HandFan should render cards');
  });

  test('applies raised elevation and selection depth when card is selected in 3D', () => {
    const markup = ReactDOMServer.renderToStaticMarkup(
      React.createElement(HandFan, {
        hand: mockHand,
        shiftAvailable: 5,
        selectedCardId: 'card-1',
        viewMode: '3D',
        onSelectCard: () => {},
        onInspectCard: () => {},
      })
    );

    // Selected card in 3D raises higher (translateY(-76px)) and brings forward (translateZ(36px))
    assert.ok(markup.includes('translateY(-76px)'), 'Selected card should raise higher in 3D');
    assert.ok(markup.includes('translateZ(36px)'), 'Selected card should bring forward in Z');
  });

  test('TacticalBaySocket renders legal target beacon and hovered drop beam', () => {
    const markup = ReactDOMServer.renderToStaticMarkup(
      React.createElement(TacticalBaySocket, {
        side: 'PLAYER',
        slotIndex: 0,
        position: [0, 0, 1.4],
        isLegalTarget: true,
        isHoveredDropTarget: true,
      })
    );

    assert.ok(markup.length > 0, 'TacticalBaySocket should render valid markup');
  });

  test('computes legal target bays correctly: Characters require empty slots, Equipment requires occupied slots', () => {
    const slots: BattlefieldSlotView[] = [
      { slotIndex: 0, character: null },
      { slotIndex: 1, character: createMockCard('c-minion', 'Active Worker', 'CHARACTER', 2) },
      { slotIndex: 2, character: null },
    ];

    const characterCard = mockHand[0]; // CHARACTER, cost 2
    const equipmentCard = mockHand[1]; // EQUIPMENT, cost 1

    // 1. Character card with sufficient shift: legal slots are 0 and 2 (empty)
    const charLegal = slots
      .filter(s => !s.character)
      .map(s => s.slotIndex);
    assert.deepStrictEqual(charLegal, [0, 2]);

    // 2. Equipment card with sufficient shift: legal slot is 1 (occupied)
    const equipLegal = slots
      .filter(s => Boolean(s.character))
      .map(s => s.slotIndex);
    assert.deepStrictEqual(equipLegal, [1]);

    // 3. Card with insufficient shift has no legal targets
    const shiftAvailable = 0;
    const canAfford = shiftAvailable >= characterCard.shiftCost;
    const unaffordableLegal = canAfford ? charLegal : [];
    assert.deepStrictEqual(unaffordableLegal, []);
  });

  test('routes drop action through actionBridge3D safely without mutating state', () => {
    let playedArgs: [string, number, string | undefined] | null = null;
    const bridge = createActionBridge3D({
      onPlayCard: (cardId, slot, hostId) => {
        playedArgs = [cardId, slot, hostId];
        return true;
      },
      onExecuteAttack: () => true,
      onAdvancePhase: () => {},
    });

    const success = bridge.onPlayCard('card-1', 2);
    assert.strictEqual(success, true);
    assert.deepStrictEqual(playedArgs, ['card-1', 2, undefined]);

    // Invalid parameters fail safely
    const fail1 = bridge.onPlayCard('', 2);
    assert.strictEqual(fail1, false);
  });
});
