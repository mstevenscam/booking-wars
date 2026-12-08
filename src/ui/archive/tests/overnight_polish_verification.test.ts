/**
 * BOOKING WARS: OVERNIGHT POLISH — WORKSTREAMS A–E REGRESSION SUITE
 *
 * Verifies:
 * 1. Workstream A: Empty-bay matte contrast CSS & campus chassis hook + Main Menu arena previews.
 * 2. Workstream B: Pure display sorting (sortGameViewCards), computeDeckCurveStats (0-cost safe,
 *    type counts, supervisor count), and CardInspectorModal provenance badge.
 * 3. Workstream C: BoardMinionTile damaged / full / buffer health medallion states.
 * 4. Workstream D: EncounterCardTile Next Up / Cleared / Locked status indicators.
 */

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import { sortGameViewCards } from '../cardSorting';
import { computeDeckCurveStats } from '../../screens/DeckBuilderScreen';
import { CardInspectorModal } from '../../components/CardInspectorModal';
import { BoardMinionTile } from '../../components/BoardMinionTile';
import { BattlefieldScreen } from '../../screens/BattlefieldScreen';
import { EncounterCardTile } from '../../story/components/EncounterCardTile';
import { FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN } from '../../story/campaigns/fall-of-the-booking-centre/campaign';
import { defaultMockController } from '../../mock_controller';
import { cardBridge } from '../cardBridge';
import { GameViewCard } from '../../types';

function makeViewCard(overrides: Partial<GameViewCard> & { id: string; name: string }): GameViewCard {
  return {
    templateId: overrides.id,
    cardType: 'CHARACTER',
    rarity: 'COMMON',
    department: 'TECH',
    shiftCost: 2,
    attack: 2,
    health: 3,
    maxHealth: 3,
    efficiency: 2,
    stamina: 3,
    maxStamina: 3,
    keywords: [],
    flavor: 'Test card',
    avatarGradient: 'from-slate-600 to-slate-900',
    iconName: 'User',
    ...overrides,
  };
}

describe('Overnight Polish — Workstreams A–E', () => {
  test('1. Workstream A: Campus chassis & empty-bay contrast CSS present in src/index.css and rendered in 2D RENTAL_CENTRE', () => {
    const css = fs.readFileSync(path.resolve(process.cwd(), 'src', 'index.css'), 'utf8');
    assert.ok(css.includes('.battlefield-chassis-campus'));
    assert.ok(css.includes('.battlefield-mat-rental-matte .card-slot-3d'));
    assert.ok(css.includes('.battlefield-mat-studio-matte .card-slot-3d'));
    assert.ok(css.includes('.battlefield-mat-holiday-matte .card-slot-3d'));

    const html = renderToStaticMarkup(
      React.createElement(BattlefieldScreen, {
        state: { ...defaultMockController.getState(), battlefieldTheme: 'RENTAL_CENTRE' },
        initialViewMode: '2D',
        onAdvancePhase: () => {},
        onPlayCard: () => true,
        onExecuteAttack: () => true,
        onExpediteTicket: () => {},
        onResetDemo: () => {},
      })
    );
    assert.ok(html.includes('battlefield-chassis-campus'));
  });

  test('2. Workstream B: sortGameViewCards sorts cleanly without mutating input array', () => {
    const cards: GameViewCard[] = [
      makeViewCard({ id: 'c1', name: 'Zebra Rig', shiftCost: 4, attack: 1, health: 7 }),
      makeViewCard({ id: 'c2', name: 'Alpha Tech', shiftCost: 1, attack: 5, health: 2 }),
      makeViewCard({ id: 'c3', name: 'Middle Mic', shiftCost: 3, attack: 3, health: 4 }),
    ];
    const snapshotIds = cards.map((c) => c.id);

    assert.deepEqual(sortGameViewCards(cards, 'DEFAULT').map((c) => c.id), ['c1', 'c2', 'c3']);
    assert.deepEqual(sortGameViewCards(cards, 'NAME_ASC').map((c) => c.id), ['c2', 'c3', 'c1']);
    assert.deepEqual(sortGameViewCards(cards, 'SHIFT_ASC').map((c) => c.id), ['c2', 'c3', 'c1']);
    assert.deepEqual(sortGameViewCards(cards, 'ATTACK_DESC').map((c) => c.id), ['c2', 'c3', 'c1']);
    assert.deepEqual(sortGameViewCards(cards, 'HEALTH_DESC').map((c) => c.id), ['c1', 'c3', 'c2']);
    assert.deepEqual(cards.map((c) => c.id), snapshotIds, 'Input array must not be mutated');
  });

  test('3. Workstream B: computeDeckCurveStats safely handles 0-cost cards, type breakdown, and supervisors', () => {
    const catalog: GameViewCard[] = [
      makeViewCard({ id: 'sup1', name: 'Boss', cardType: 'CHARACTER', isSupervisor: true, subtype: 'SUPERVISOR', shiftCost: 5 }),
      makeViewCard({ id: 'zero1', name: 'Quick Note', cardType: 'POLICY', shiftCost: 0 }),
      makeViewCard({ id: 'eq1', name: 'Wrench', cardType: 'EQUIPMENT', shiftCost: 2 }),
      makeViewCard({ id: 'inc1', name: 'Alert', cardType: 'INCIDENT', shiftCost: 3 }),
      makeViewCard({ id: 'big1', name: 'Camera Van', cardType: 'CHARACTER', shiftCost: 6 }),
    ];
    const stats = computeDeckCurveStats(
      { sup1: 1, zero1: 2, eq1: 2, inc1: 1, big1: 2 },
      catalog
    );

    assert.equal(stats.totalCards, 8);
    assert.equal(stats.supervisorCount, 1);
    assert.deepEqual(stats.costCurve, { '1': 2, '2': 2, '3': 1, '4': 0, '5+': 3 });
    assert.deepEqual(stats.typeCounts, {
      CHARACTER: 3,
      EQUIPMENT: 2,
      INCIDENT: 1,
      POLICY: 2,
    });
    assert.equal(stats.averageShift, '3.0');
  });

  test('4. Workstream B: CardInspectorModal shows clear provenance badge for Official and Physical Archive cards', () => {
    const official = cardBridge.getBuiltInCards()[0];
    assert.ok(official);
    const officialHtml = renderToStaticMarkup(
      React.createElement(CardInspectorModal, { card: official, onClose: () => {} })
    );
    assert.ok(officialHtml.includes('data-testid="card-inspector-provenance-badge"'));
    assert.ok(officialHtml.includes('Official Set 1'));

    const permanent = cardBridge.getPermanentImportedPlayableDefinitions()[0];
    const permView = makeViewCard({
      id: permanent.playableCardId,
      templateId: permanent.playableCardId,
      name: permanent.displayName,
    });
    const permHtml = renderToStaticMarkup(
      React.createElement(CardInspectorModal, { card: permView, onClose: () => {} })
    );
    assert.ok(permHtml.includes('Physical Archive'));
  });

  test('5. Workstream C: BoardMinionTile distinguishes full, damaged, and buffered health states visually', () => {
    const fullCard = makeViewCard({ id: 'm1', name: 'Full Tech', health: 4, maxHealth: 4, stamina: 4, maxStamina: 4 });
    const woundedCard = makeViewCard({ id: 'm2', name: 'Wounded Tech', health: 2, maxHealth: 5, stamina: 2, maxStamina: 5 });
    const bufferedCard = makeViewCard({ id: 'm3', name: 'Buffered Tech', health: 3, maxHealth: 4, stamina: 3, maxStamina: 4, staminaBuffer: 2, healthBuffer: 2 });

    const fullHtml = renderToStaticMarkup(React.createElement(BoardMinionTile, { card: fullCard }));
    const woundedHtml = renderToStaticMarkup(React.createElement(BoardMinionTile, { card: woundedCard }));
    const bufferedHtml = renderToStaticMarkup(React.createElement(BoardMinionTile, { card: bufferedCard }));

    assert.ok(fullHtml.includes('data-health-state="full"'));
    assert.ok(woundedHtml.includes('data-health-state="damaged"'));
    assert.ok(woundedHtml.includes('from-rose-500'));
    assert.ok(bufferedHtml.includes('data-health-state="buffer"'));
  });

  test('6. Workstream D: EncounterCardTile distinctly badges CURRENT (Next Up), COMPLETED (Cleared · Replay), and LOCKED states', () => {
    const stage = FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN.stages[0];
    const encounter = stage.encounters[0];

    const currHtml = renderToStaticMarkup(
      React.createElement(EncounterCardTile, {
        campaign: FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN,
        stage,
        encounter,
        encProg: {
          stageId: stage.id,
          encounterId: encounter.id,
          orderIndex: 0,
          isBoss: false,
          isUnlocked: true,
          isCompleted: false,
          isReplayable: false,
          status: 'CURRENT',
        },
        index: 0,
        isLastInStage: false,
        badgeLabel: 'CURRENT',
        difficultyLabel: 'Level 1',
        onSelectEncounter: () => {},
      })
    );
    const doneHtml = renderToStaticMarkup(
      React.createElement(EncounterCardTile, {
        campaign: FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN,
        stage,
        encounter,
        encProg: {
          stageId: stage.id,
          encounterId: encounter.id,
          orderIndex: 0,
          isBoss: false,
          isUnlocked: true,
          isCompleted: true,
          isReplayable: true,
          status: 'COMPLETED',
        },
        index: 0,
        isLastInStage: false,
        badgeLabel: 'COMPLETED',
        difficultyLabel: 'Level 1',
        onSelectEncounter: () => {},
      })
    );
    const lockHtml = renderToStaticMarkup(
      React.createElement(EncounterCardTile, {
        campaign: FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN,
        stage,
        encounter,
        encProg: {
          stageId: stage.id,
          encounterId: encounter.id,
          orderIndex: 0,
          isBoss: false,
          isUnlocked: false,
          isCompleted: false,
          isReplayable: false,
          status: 'LOCKED',
          lockReason: 'Clear prior encounter',
        },
        index: 0,
        isLastInStage: false,
        badgeLabel: 'LOCKED',
        difficultyLabel: 'Level 1',
        onSelectEncounter: () => {},
      })
    );

    assert.ok(currHtml.includes('Next Up'));
    assert.ok(doneHtml.includes('Cleared · Replay'));
    assert.ok(lockHtml.includes('Locked'));
  });
});
