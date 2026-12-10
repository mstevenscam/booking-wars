/**
 * BOOKING WARS — Drag-to-Play Targeting Arrow Verification
 *
 * Verifies:
 * 1. TargetingArrow renders green (#22c55e) for valid card-play targets and red (#ef4444) when unavailable.
 * 2. isHandCardDropValid enforces slot availability for Character, Equipment (<2 attachments), Incident, Policy, Shift, and phase.
 * 3. HandFan preserves click-to-select alongside pointer-down drag-to-play aiming.
 */

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import ReactDOMServer from 'react-dom/server';

import fs from 'node:fs';
import path from 'node:path';
import { TargetingArrow } from '../../components/TargetingArrow';
import { HandFan } from '../../components/HandFan';
import { BoardMinionTile } from '../../components/BoardMinionTile';
import { isHandCardDropValid } from '../../screens/BattlefieldScreen';
import { BattlefieldSlotView, GameViewCard } from '../../types';

function makeCard(overrides?: Partial<GameViewCard>): GameViewCard {
  return {
    id: 'card-1',
    templateId: 'bw-s1-006',
    name: 'Cage Barcode Runner',
    cardType: 'CHARACTER',
    rarity: 'COMMON',
    department: 'TECH',
    shiftCost: 2,
    efficiency: 2,
    stamina: 3,
    maxStamina: 3,
    keywords: [],
    avatarGradient: 'from-amber-600 to-amber-900',
    iconName: 'Wrench',
    flavor: '',
    ...overrides,
  };
}

describe('Drag-to-Play Targeting Arrow', () => {
  test('1. TargetingArrow uses green (#22c55e) for available play targets and red (#ef4444) when unavailable', () => {
    const validPlayHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(TargetingArrow, {
        startX: 100,
        startY: 600,
        endX: 300,
        endY: 400,
        isOverValidTarget: true,
        mode: 'play',
      })
    );
    assert.ok(validPlayHtml.includes('data-arrow-mode="play"'));
    assert.ok(validPlayHtml.includes('data-arrow-color="#22c55e"'));
    assert.ok(validPlayHtml.includes('stroke="#22c55e"'));

    const invalidPlayHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(TargetingArrow, {
        startX: 100,
        startY: 600,
        endX: 300,
        endY: 400,
        isOverValidTarget: false,
        mode: 'play',
      })
    );
    assert.ok(invalidPlayHtml.includes('data-arrow-mode="play"'));
    assert.ok(invalidPlayHtml.includes('data-arrow-color="#ef4444"'));

    // Attack mode preserves amber/red
    const attackIdleHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(TargetingArrow, {
        startX: 100,
        startY: 400,
        endX: 300,
        endY: 200,
        isOverValidTarget: false,
        mode: 'attack',
      })
    );
    assert.ok(attackIdleHtml.includes('data-arrow-color="#f59e0b"'));
  });

  test('2. isHandCardDropValid checks open bays for Characters and eligible hosts (<2 gear) for Equipment', () => {
    const hostWithOneGear = makeCard({
      id: 'host-1',
      attachments: ['Pass'],
    });
    const hostWithTwoGear = makeCard({
      id: 'host-2',
      attachments: ['Pass', 'C-Stand'],
    });
    const board: BattlefieldSlotView[] = [
      { slotIndex: 0, character: null },
      { slotIndex: 1, character: hostWithOneGear },
      { slotIndex: 2, character: hostWithTwoGear },
      { slotIndex: 3, character: null },
      { slotIndex: 4, character: null },
    ];

    const charCard = makeCard({ id: 'c-1', cardType: 'CHARACTER', shiftCost: 2 });
    assert.equal(
      isHandCardDropValid({
        card: charCard,
        targetKind: 'PLAYER_SLOT',
        slotIndex: 0,
        playerBattlefield: board,
        shiftAvailable: 3,
        isActionPhase: true,
        isPlayerTurn: true,
        hasPendingDecision: false,
        isMatchFinished: false,
      }),
      true,
      'Character is green on empty slot 0'
    );
    assert.equal(
      isHandCardDropValid({
        card: charCard,
        targetKind: 'PLAYER_SLOT',
        slotIndex: 1,
        playerBattlefield: board,
        shiftAvailable: 3,
        isActionPhase: true,
        isPlayerTurn: true,
        hasPendingDecision: false,
        isMatchFinished: false,
      }),
      false,
      'Character is unavailable (red) on occupied slot 1'
    );
    assert.equal(
      isHandCardDropValid({
        card: charCard,
        targetKind: 'OPPONENT_SLOT',
        slotIndex: 0,
        playerBattlefield: board,
        shiftAvailable: 3,
        isActionPhase: true,
        isPlayerTurn: true,
        hasPendingDecision: false,
        isMatchFinished: false,
      }),
      false,
      'Character cannot be dropped on opponent slot'
    );

    const equipCard = makeCard({ id: 'eq-hand', cardType: 'EQUIPMENT', shiftCost: 3 });
    assert.equal(
      isHandCardDropValid({
        card: equipCard,
        targetKind: 'PLAYER_SLOT',
        slotIndex: 0,
        playerBattlefield: board,
        shiftAvailable: 3,
        isActionPhase: true,
        isPlayerTurn: true,
        hasPendingDecision: false,
        isMatchFinished: false,
      }),
      false,
      'Equipment is unavailable (red) on empty slot 0'
    );
    assert.equal(
      isHandCardDropValid({
        card: equipCard,
        targetKind: 'PLAYER_SLOT',
        slotIndex: 1,
        playerBattlefield: board,
        shiftAvailable: 3,
        isActionPhase: true,
        isPlayerTurn: true,
        hasPendingDecision: false,
        isMatchFinished: false,
      }),
      true,
      'Equipment is green on friendly host with 1 attachment'
    );
    assert.equal(
      isHandCardDropValid({
        card: equipCard,
        targetKind: 'PLAYER_SLOT',
        slotIndex: 2,
        playerBattlefield: board,
        shiftAvailable: 3,
        isActionPhase: true,
        isPlayerTurn: true,
        hasPendingDecision: false,
        isMatchFinished: false,
      }),
      false,
      'Equipment is unavailable (red) on friendly host already at 2 attachments'
    );
    assert.equal(
      isHandCardDropValid({
        card: equipCard,
        targetKind: 'PLAYER_SLOT',
        slotIndex: 1,
        playerBattlefield: board,
        shiftAvailable: 2,
        isActionPhase: true,
        isPlayerTurn: true,
        hasPendingDecision: false,
        isMatchFinished: false,
      }),
      false,
      'Equipment is unavailable (red) when Shift is insufficient'
    );

    const spellCard = makeCard({ id: 'sp-1', cardType: 'INCIDENT', shiftCost: 2 });
    assert.equal(
      isHandCardDropValid({
        card: spellCard,
        targetKind: 'OPPONENT_SLOT',
        slotIndex: 0,
        playerBattlefield: board,
        shiftAvailable: 2,
        isActionPhase: true,
        isPlayerTurn: true,
        hasPendingDecision: false,
        isMatchFinished: false,
      }),
      true,
      'Incident/Spell is green on opponent slot when affordable'
    );
  });

  test('3. HandFan & CardView disable native thumbnail dragging while keeping click selection intact', () => {
    const handHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(HandFan, {
        hand: [
          makeCard({ id: 'h1', templateId: 'bw-s1-006', cardType: 'CHARACTER' }),
          makeCard({ id: 'eq1', templateId: 'bw-s1-010', name: 'Laminated Pass Holder', cardType: 'EQUIPMENT', shiftCost: 1 }),
        ],
        shiftAvailable: 4,
        selectedCardId: null,
        onSelectCard: () => {},
        onInspectCard: () => {},
        onPointerDownCard: () => {},
      })
    );
    assert.ok(handHtml.includes('data-testid="hand-card-h1"'));
    assert.ok(handHtml.includes('data-testid="hand-card-eq1"'));
    assert.equal(handHtml.includes('draggable="true"'), false, 'Native HTML5 drag ghost disabled when pointer arrow is active');
    assert.ok(handHtml.includes('draggable="false"'), 'Card artwork images must explicitly disable native browser image dragging');
    assert.ok(handHtml.includes('pointer-events-none select-none'), 'Card artwork images must not capture native drag');
    assert.equal(handHtml.includes('data-testid="hand-card-detail-callout"'), false, 'Legacy gameplay pill box is completely removed');
    assert.equal(handHtml.includes('data-card-expanded="true"'), false, 'No card enlarged when none is hovered or selected');
    assert.equal((handHtml.match(/ccg-card-chassis/g) || []).length, 2, 'Exactly 1 CardView per hand card (zero duplicate previews)');

    const selectedHandHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(HandFan, {
        hand: [
          makeCard({ id: 'h1', templateId: 'bw-s1-006', name: 'Cage Barcode Runner', cardType: 'CHARACTER', abilityName: 'Quick Scan', abilityDesc: 'Draw 1 card on deploy.' }),
        ],
        shiftAvailable: 4,
        selectedCardId: 'h1',
        isAimingCard: false,
        onSelectCard: () => {},
        onPlaySelectedCard: () => {},
        onInspectCard: () => {},
        onPointerDownCard: () => {},
      })
    );
    assert.equal(selectedHandHtml.includes('data-testid="hand-card-detail-callout"'), false, 'Legacy gameplay pill box must not render for selected hand card');
    assert.equal((selectedHandHtml.match(/ccg-card-chassis/g) || []).length, 1, 'Selected card enlarges the single original CardView (no duplicate clone)');
    assert.ok(selectedHandHtml.includes('data-card-expanded="true"'), 'Original hand card element enlarges in place');
    assert.ok(selectedHandHtml.includes('data-expanded-mode="selected"'));
    assert.ok(selectedHandHtml.includes('data-testid="hand-card-play-action"'), 'Selected hand card renders compact Deploy/Play action in footer');
    assert.ok(selectedHandHtml.includes('>Deploy</span>'), 'Character footer action displays compact Deploy label');
    assert.ok(selectedHandHtml.includes('Quick Scan'));
    assert.ok(selectedHandHtml.includes('Draw 1 card on deploy.'));

    const aimingHandHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(HandFan, {
        hand: [makeCard({ id: 'h1', name: 'Cage Barcode Runner', cardType: 'CHARACTER' })],
        shiftAvailable: 4,
        selectedCardId: 'h1',
        isAimingCard: true,
        aimingCardId: 'h1',
        onSelectCard: () => {},
        onPlaySelectedCard: () => {},
        onInspectCard: () => {},
        onPointerDownCard: () => {},
      })
    );
    assert.equal(aimingHandHtml.includes('data-card-expanded="true"'), false, 'Card enlargement suppresses while dragging card');
  });

  test('4. Opponent red target box only renders while a ready attacker is actively targeting and clears on cancel/switch/attack', () => {
    const oppMinion = makeCard({ id: 'opp-1', name: 'Rival Tech', cardType: 'CHARACTER' });
    const targetableHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(BoardMinionTile, { card: oppMinion, isTargetable: true })
    );
    const idleHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(BoardMinionTile, { card: oppMinion, isTargetable: false })
    );
    assert.ok(targetableHtml.includes('ring-red-500'), 'Red target box appears when isTargetable is true');
    assert.equal(idleHtml.includes('ring-red-500'), false, 'Red target box disappears when isTargetable is false');

    const battlefieldSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/ui/screens/BattlefieldScreen.tsx'),
      'utf8'
    );
    assert.ok(
      battlefieldSrc.includes('const hasReadySelectedAttacker = Boolean(') &&
      battlefieldSrc.includes('!selectedAttackerCard.isExhausted'),
      'Opponent isTargetable must require an active, non-exhausted selected attacker'
    );
    assert.ok(
      battlefieldSrc.includes('const clearAttackSelection = () => {'),
      'BattlefieldScreen must centralize clearing attack selection and aiming state'
    );
    assert.ok(
      battlefieldSrc.includes('aimTapCompletedAtRef.current = Date.now();\n        if (isTap) {'),
      'Cancelled attack drags must stamp aimTapCompletedAtRef before isTap so synthetic click cannot re-select attacker'
    );

    const readyHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(BoardMinionTile, { card: oppMinion, canAttack: true })
    );
    const restingHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(BoardMinionTile, { card: oppMinion, canAttack: false })
    );
    assert.ok(readyHtml.includes('data-ready-attack-aura="true"'));
    assert.ok(readyHtml.includes('minion-ready-glow'));
    assert.equal(restingHtml.includes('data-ready-attack-aura="true"'), false);

    const baseAtkHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(BoardMinionTile, {
        card: makeCard({ id: 'ws-base', attack: 2, baseAttack: 2, efficiency: 2 }),
      })
    );
    const timbitsBuffedHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(BoardMinionTile, {
        card: makeCard({ id: 'ws-buff', attack: 3, baseAttack: 2, efficiency: 3 }),
        slotReaction: 'BUFF',
      })
    );
    assert.ok(baseAtkHtml.includes('data-attack-state="base"'));
    assert.ok(timbitsBuffedHtml.includes('data-attack-state="buffed"'));
    assert.ok(timbitsBuffedHtml.includes('bw-attack-buff-pop'));
    assert.ok(timbitsBuffedHtml.includes('Attack: 3 (Base 2, +1)'));
  });

  test('5. Redesigned HandFan expands all 4 card types cleanly with deliberate actions and zero legacy pill box', () => {
    const cases: Array<{ card: GameViewCard; expectedLabel: string }> = [
      {
        card: makeCard({ id: 'c1', cardType: 'CHARACTER', name: 'Cage Tech', shiftCost: 3, abilityName: 'Quick Check', abilityDesc: 'Gain +1 Attack when deployed to an empty bay.' }),
        expectedLabel: '>Deploy</span>',
      },
      {
        card: makeCard({ id: 'e1', cardType: 'EQUIPMENT', name: 'Broken HMI', shiftCost: 3, abilityName: 'Cable Whip', abilityDesc: 'Deal 2 damage when attached to a friendly Work Study.' }),
        expectedLabel: '>Equip</span>',
      },
      {
        card: makeCard({ id: 'i1', cardType: 'INCIDENT', name: 'Jeff Winch', shiftCost: 2, abilityName: 'Cap Stone Order', abilityDesc: 'Deal 2 damage to all characters on the battlefield.' }),
        expectedLabel: '>Play</span>',
      },
      {
        card: makeCard({ id: 'p1', cardType: 'POLICY', name: 'Overtime Mandate', shiftCost: 2, abilityName: 'Late Shift', abilityDesc: 'All friendly Work Studies gain +1 Attack.' }),
        expectedLabel: '>Play</span>',
      },
    ];

    for (const { card, expectedLabel } of cases) {
      const html = ReactDOMServer.renderToStaticMarkup(
        React.createElement(HandFan, {
          hand: [card],
          shiftAvailable: 5,
          selectedCardId: card.id,
          isAimingCard: false,
          onSelectCard: () => {},
          onPlaySelectedCard: () => {},
          onInspectCard: () => {},
        })
      );
      assert.equal(html.includes('data-testid="hand-card-detail-callout"'), false, `Legacy pill box must not appear for ${card.cardType}`);
      assert.equal((html.match(/ccg-card-chassis/g) || []).length, 1, `Must render exactly 1 original CardView for ${card.cardType} (no clone)`);
      assert.ok(html.includes('data-card-expanded="true"'), `Original card must enlarge in place for ${card.cardType}`);
      assert.ok(html.includes(card.abilityDesc!), `Full ability description must render unclipped for ${card.cardType}`);
      assert.ok(html.includes(expectedLabel), `Expected action label "${expectedLabel}" for ${card.cardType}`);
    }
  });
});
