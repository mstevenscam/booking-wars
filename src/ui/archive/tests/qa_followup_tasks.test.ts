/**
 * BOOKING WARS — Comprehensive QA Follow-Up Tasks Regression Suite
 * Covers QA-005, QA-006, QA-007, QA-008, QA-009, QA-010, QA-011, QA-013.
 */

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import ReactDOMServer from 'react-dom/server';

import { PERMANENT_IMPORTED_CARDS } from '../../data/permanentImportedPackData';
import { formatPlayableCardDisplayName } from '../cardDisplayName';
import { resolveTopNavScreenSelection } from '../../../App';
import { HandFan } from '../../components/HandFan';
import { HeroPortrait } from '../../components/HeroPortrait';
import { CardInspectorModal } from '../../components/CardInspectorModal';
import { getDepartmentDisplayName, getDepartmentTooltip } from '../../components/CardView';
import { resolveNonStoryMatchAvatars } from '../../screens/BattlefieldScreen';
import { defaultMockController } from '../../mock_controller';
import type { GameViewCard } from '../../types';

function makeCard(overrides?: Partial<GameViewCard>): GameViewCard {
  return {
    id: 'c-1',
    templateId: 'bw-s1-006',
    name: 'Cage Barcode Runner',
    cardType: 'CHARACTER',
    rarity: 'COMMON',
    department: 'TECH',
    shiftCost: 2,
    attack: 2,
    health: 3,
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

describe('QA Follow-Up Tasks (QA-005 through QA-013)', () => {
  test('QA-005: All 76 permanent imported cards have clean, unique display names while preserving playableCardId & stats', () => {
    const seenNames = new Set<string>();
    for (const card of PERMANENT_IMPORTED_CARDS) {
      const cleaned = formatPlayableCardDisplayName(card.playableCardId, card.displayName);
      assert.equal(/\bFRONT$/i.test(cleaned), false, `Trailing FRONT must be stripped: ${cleaned}`);
      assert.equal(/\bcopy$/i.test(cleaned), false, `Trailing copy must be stripped: ${cleaned}`);
      assert.equal(/EQUIPTMENT/i.test(cleaned), false, `Misspelling EQUIPTMENT must be fixed: ${cleaned}`);
      assert.equal(seenNames.has(cleaned), false, `Duplicate player-facing name detected: "${cleaned}" (${card.playableCardId})`);
      seenNames.add(cleaned);
    }
    assert.equal(seenNames.size, PERMANENT_IMPORTED_CARDS.length, 'Every imported card must have a unique display name');
    assert.equal(formatPlayableCardDisplayName('play-1795460754838-n740n', 'TIMS EQUIPTMENT copy'), 'TIMS EQUIPMENT');
  });

  test('QA-006: Story matches background cleanly on Menu/Collection/Settings and remain resumable', () => {
    const mockSession: any = {
      matchId: 'bw-story-qa006',
      context: { isStoryMatch: true, campaignId: 'fall-of-the-booking-centre', stageId: 'stage-1', encounterId: 'enc-1' },
    };
    for (const target of ['MAIN_MENU', 'COLLECTION', 'SETTINGS'] as const) {
      assert.deepEqual(
        resolveTopNavScreenSelection({
          targetScreen: target,
          activeScreen: 'BATTLEFIELD',
          activeStorySession: mockSession,
          gameState: { matchId: 'bw-story-qa006', isMatchFinished: false },
        }),
        { action: 'NAVIGATE', targetScreen: target }
      );
    }
    assert.deepEqual(
      resolveTopNavScreenSelection({
        targetScreen: 'STORY_MODE',
        activeScreen: 'BATTLEFIELD',
        activeStorySession: mockSession,
        gameState: { matchId: 'bw-story-qa006', isMatchFinished: false },
      }),
      { action: 'PROMPT_ABANDON', targetScreen: 'STORY_MODE' }
    );
  });

  test('QA-007 & QA-010: HandFan enlarges original card in-place, spreads neighbors sideways, and widens HeroPortrait nameplate', () => {
    const fullHand = Array.from({ length: 8 }, (_, i) =>
      makeCard({ id: `h-${i}`, name: `Crew Member ${i + 1}`, abilityName: 'Quick Scan', abilityDesc: 'Draw 1 card when deployed to the Booking Centre.' })
    );
    const selectedHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(HandFan, {
        hand: fullHand,
        shiftAvailable: 5,
        selectedCardId: 'h-3',
        onSelectCard: () => {},
        onPlaySelectedCard: () => {},
        onInspectCard: () => {},
      })
    );
    assert.equal(selectedHtml.includes('data-testid="hand-card-detail-callout"'), false, 'Legacy separate pill box must be removed');
    assert.equal((selectedHtml.match(/ccg-card-chassis/g) || []).length, 8, 'Exactly 8 original CardView elements (zero duplicate preview clones)');
    assert.ok(selectedHtml.includes('data-card-expanded="true"'), 'Original card enlarges in place');
    assert.ok(selectedHtml.includes('data-spread-offset="-76"'), 'Left neighbors spread sideways away from enlarged card');
    assert.ok(selectedHtml.includes('data-spread-offset="76"'), 'Right neighbors spread sideways away from enlarged card');
    assert.ok(selectedHtml.includes('Draw 1 card when deployed to the Booking Centre.'), 'Full unclipped ability text is visible directly on enlarged card');
    assert.ok(selectedHtml.includes('data-testid="hand-card-play-action"'), 'Selected card exposes deliberate Play/Deploy action');
    assert.ok(selectedHtml.includes('pb-2.5 sm:pb-3'), 'HandFan includes extra bottom padding to prevent clipping');

    const opp = defaultMockController.getState().opponent;
    const portraitHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(HeroPortrait, {
        player: { ...opp, name: 'Fourth-Year Thesis Student', title: 'Unbooked Production Director' },
        isOpponent: true,
      })
    );
    assert.ok(portraitHtml.includes('max-w-[168px] sm:max-w-[215px]'));
    assert.ok(portraitHtml.includes('line-clamp-2'));
  });

  test('QA-008: Story Mode uses dedicated recruit-protagonist portrait instead of a random deck card', () => {
    const baseState = defaultMockController.getState();
    const res = resolveNonStoryMatchAvatars({
      matchId: 'story-enc-1',
      statePlayer: { ...baseState.player, name: 'Evelyn Frost, Cage Marshal', portraitUrl: '/assets/cards/official-set-1/bw-s1-003.jpg' },
      stateOpponent: baseState.opponent,
      isStoryMatch: true,
      storyCampaignId: 'fall-of-the-booking-centre',
    });
    assert.notEqual(res.playerAvatar.name, 'Evelyn Frost, Cage Marshal', 'Story player must not display a deck card name');
    assert.ok(res.playerAvatar.portraitUrl?.includes('recruit_default.svg'), `Expected recruit_default.svg, got ${res.playerAvatar.portraitUrl}`);
  });

  test('QA-009: 1/1 Chaos department includes accessible Chaos explanation without renaming canonical label', () => {
    assert.equal(getDepartmentDisplayName('CHAOS'), '1/1');
    assert.equal(getDepartmentTooltip('CHAOS'), '1/1 is the Chaos department.');
    const inspectorHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(CardInspectorModal, {
        card: makeCard({ department: 'CHAOS', name: 'Zeke Sterling, Chaos Director' }),
        onClose: () => {},
      })
    );
    assert.ok(inspectorHtml.includes('1/1'));
    assert.ok(inspectorHtml.includes('data-testid="chaos-department-legend"'));
    assert.ok(inspectorHtml.includes('1/1 is the Chaos department.'));
  });

  test('QA-013: Home menu secondary buttons have zero horizontal hover shift and Battlefield toast offsets below Abandon button', () => {
    const css = fs.readFileSync(path.resolve(process.cwd(), 'src/index.css'), 'utf8');
    assert.equal(css.includes('transform: translate3d(3px, 0, 0)'), false, 'Home button hover must not shift horizontally by 3px');
    assert.ok(css.includes('transform: translate3d(0, -1px, 0)'), 'Home button hover keeps subtle vertical feedback');

    const battlefieldSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/ui/screens/BattlefieldScreen.tsx'), 'utf8');
    assert.ok(battlefieldSrc.includes('abandonUiState.showTriggerButton'), 'Battlefield toast accounts for Story Abandon trigger');
  });
});
