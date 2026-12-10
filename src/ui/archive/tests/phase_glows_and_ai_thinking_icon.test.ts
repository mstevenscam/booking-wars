/**
 * BOOKING WARS — Phase Transition Glows & Compact AI Thinking Icon Verification
 */

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import ReactDOMServer from 'react-dom/server';

import { EndTurnButton } from '../../components/EndTurnButton';
import { ShiftCrystals } from '../../components/ShiftCrystals';
import { HandFan } from '../../components/HandFan';
import { HeroPortrait } from '../../components/HeroPortrait';
import { ActivePolicyDock } from '../../components/ActivePolicyDock';
import { QueueConveyor } from '../../components/QueueConveyor';
import { BoardMinionTile } from '../../components/BoardMinionTile';
import { GuidedTutorialOverlay } from '../../components/arena/GuidedTutorialOverlay';
import { createInitialTutorialSandboxState, applyTutorialAbilityDemo, buildTutorialVisualGameState } from '../../tutorial/tutorialData';
import { BattlefieldScreen, resolveNonStoryMatchAvatars } from '../../screens/BattlefieldScreen';
import { defaultMockController } from '../../mock_controller';
import { GameViewCard } from '../../types';

function makeCard(id: string): GameViewCard {
  return {
    id,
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
  };
}

describe('Phase Transition Glows & Compact AI Thinking Icon', () => {
  test('1. Phase 1–5 popup banners are removed and glow CSS rules exist', () => {
    const bfSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/ui/screens/BattlefieldScreen.tsx'),
      'utf8'
    );
    assert.equal(bfSrc.includes('PHASE 1: SHIFT START'), false);
    assert.equal(bfSrc.includes('PHASE 2: SHIFT BUDGETING'), false);
    assert.equal(bfSrc.includes('PHASE 3: ADMIN DRAW'), false);
    assert.equal(bfSrc.includes('PHASE 4: OPERATIONAL ACTION'), false);
    assert.equal(bfSrc.includes('PHASE 5: CLOCK OUT'), false);
    assert.equal(bfSrc.includes('Opponent is planning operational shift'), false);

    const css = fs.readFileSync(path.resolve(process.cwd(), 'src/index.css'), 'utf8');
    assert.ok(css.includes('.bw-phase-start-shift-glow'));
    assert.ok(css.includes('.bw-phase-shift-points-glow'));
    assert.ok(css.includes('.bw-phase-new-card-glow'));
    assert.ok(css.includes('.bw-ai-thinking-dot'));
  });

  test('2. EndTurnButton, ShiftCrystals, and HandFan render targeted phase glows when active', () => {
    const btnGlow = ReactDOMServer.renderToStaticMarkup(
      React.createElement(EndTurnButton, {
        isPlayerTurn: true,
        activePhase: 'SHIFT_START',
        onAdvancePhase: () => {},
        isGlowing: true,
      })
    );
    assert.ok(btnGlow.includes('bw-phase-start-shift-glow'));
    assert.ok(btnGlow.includes('data-phase-glow="true"'));

    const shiftGlow = ReactDOMServer.renderToStaticMarkup(
      React.createElement(ShiftCrystals, {
        available: 4,
        capacity: 4,
        isPlayer: true,
        isGlowing: true,
      })
    );
    assert.ok(shiftGlow.includes('bw-phase-shift-points-glow'));
    assert.ok(shiftGlow.includes('data-phase-glow="true"'));

    const handGlow = ReactDOMServer.renderToStaticMarkup(
      React.createElement(HandFan, {
        hand: [makeCard('old-card'), makeCard('new-card')],
        shiftAvailable: 4,
        selectedCardId: null,
        glowingCardIds: new Set(['new-card']),
        onSelectCard: () => {},
        onInspectCard: () => {},
      })
    );
    assert.ok(handGlow.includes('data-testid="hand-card-new-card"'));
    assert.ok(handGlow.includes('data-newly-drawn-glow="true"'));
    assert.ok(handGlow.includes('bw-phase-new-card-glow'));
  });

  test('3. Opponent turn renders compact thinking icon instead of planning text banner', () => {
    defaultMockController.reset();
    const state = {
      ...defaultMockController.getState(),
      activePlayerSide: 'OPPONENT' as const,
      isMatchFinished: false,
    };

    const html = ReactDOMServer.renderToStaticMarkup(
      React.createElement(BattlefieldScreen, {
        state,
        onAdvancePhase: () => {},
        onPlayCard: () => true,
        onExecuteAttack: () => true,
        onExpediteTicket: () => {},
        onResetDemo: () => {},
      })
    );
    assert.ok(html.includes('data-testid="ai-thinking-indicator"'));
    assert.ok(html.includes('aria-label="Opponent is thinking"'));
    assert.ok(html.includes('bw-ai-thinking-dot'));
    assert.equal(html.includes('Opponent is planning operational shift'), false);
  });

  test('4. Insufficient Shift shows compact Shift-counter notice and horizontal shake instead of top banner', () => {
    const idleShiftHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(ShiftCrystals, {
        available: 2,
        capacity: 4,
        isPlayer: true,
        insufficientShiftMessage: null,
        insufficientShiftSeq: 0,
      })
    );
    assert.equal(idleShiftHtml.includes('data-testid="shift-insufficient-notice"'), false);
    assert.equal(idleShiftHtml.includes('bw-shift-insufficient-shake'), false);

    const warnShiftHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(ShiftCrystals, {
        available: 2,
        capacity: 4,
        isPlayer: true,
        insufficientShiftMessage: 'Need 5 Shift',
        insufficientShiftSeq: 1,
      })
    );
    assert.ok(warnShiftHtml.includes('data-testid="shift-insufficient-notice"'));
    assert.ok(warnShiftHtml.includes('Need 5 Shift'));
    assert.ok(warnShiftHtml.includes('bw-shift-insufficient-shake'));
    assert.ok(warnShiftHtml.includes('data-shift-shake="true"'));

    const css = fs.readFileSync(path.resolve(process.cwd(), 'src/index.css'), 'utf8');
    assert.ok(css.includes('@keyframes bwShiftNoShake'));
    assert.ok(css.includes('.bw-shift-insufficient-shake'));

    const battlefieldSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/ui/screens/BattlefieldScreen.tsx'),
      'utf8'
    );
    assert.ok(battlefieldSrc.includes('const triggerInsufficientShiftWarning ='));
    assert.equal(battlefieldSrc.includes("showToast('Insufficient Shift points"), false);
  });

  test('5. Direct strike omits top banner toast and highlights HeroPortrait health drop', () => {
    const battlefieldSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/ui/screens/BattlefieldScreen.tsx'),
      'utf8'
    );
    assert.equal(
      battlefieldSrc.includes("showToast('Direct strike registered on Player Health!')"),
      false,
      'Direct strike registered toast must be removed'
    );

    const css = fs.readFileSync(path.resolve(process.cwd(), 'src/index.css'), 'utf8');
    assert.ok(css.includes('@keyframes bwHealthJewelDrop'));
    assert.ok(css.includes('.bw-health-drop-hit'));

    const opp = defaultMockController.getState().opponent;
    const hitHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(HeroPortrait, {
        player: { ...opp, playerHealth: 26, morale: 26 },
        isOpponent: true,
        moraleReaction: 'damage',
        damagePopups: [{ id: 'hit-1', text: '-4', kind: 'morale' }],
      })
    );
    assert.ok(hitHtml.includes('data-testid="opponent-health-jewel"'));
    assert.ok(hitHtml.includes('data-health-drop="true"'));
    assert.ok(hitHtml.includes('bw-health-drop-hit'));
    assert.ok(hitHtml.includes('-4'));
  });

  test('6. Policy card uses subtle play bar and shows compact ActivePolicyDock callout above Shift crystals on enact', () => {
    const policyCard: GameViewCard = {
      ...makeCard('pol-1'),
      name: 'Overtime Mandate',
      cardType: 'POLICY',
      abilityName: 'Overtime Mandate',
      abilityDesc: 'All friendly Work Studies gain +1 Attack.',
    };
    const idleDockHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(ActivePolicyDock, {
        side: 'PLAYER',
        policy: policyCard,
        transitionState: 'IDLE',
      })
    );
    const enactingDockHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(ActivePolicyDock, {
        side: 'PLAYER',
        policy: policyCard,
        transitionState: 'ENACTING',
      })
    );
    assert.equal(idleDockHtml.includes('data-testid="policy-enacted-callout-player"'), false);
    assert.ok(enactingDockHtml.includes('data-testid="policy-enacted-callout-player"'));
    assert.ok(enactingDockHtml.includes('Policy Active:'));
    assert.ok(enactingDockHtml.includes('Overtime Mandate'));

    const battlefieldSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/ui/screens/BattlefieldScreen.tsx'),
      'utf8'
    );
    assert.ok(battlefieldSrc.includes('onPlaySelectedCard={handlePlaySelectedHandCard}'));
    assert.ok(battlefieldSrc.includes("if (card.cardType !== 'POLICY') {\n        setAuthorizedCardEffect(card);"));
  });

  test('7. Non-Story matches always assign player to Vicky/Matt/Megan and opponent to a distinct Story avatar', () => {
    const baseState = defaultMockController.getState();
    const allowedPlayerNames = new Set(['Vicky Kao', 'Matt', 'Megan Naylor']);
    const seenPlayerNames = new Set<string>();
    const seenOpponentNames = new Set<string>();

    for (let i = 0; i < 40; i++) {
      const matchId = `quick-match-${i}`;
      const res = resolveNonStoryMatchAvatars({
        matchId,
        statePlayer: { ...baseState.player, name: 'Random Deck Card', portraitUrl: '/assets/cards/random.jpg' },
        stateOpponent: { ...baseState.opponent, name: 'Random Opp Card', portraitUrl: '/assets/cards/random2.jpg' },
        isStoryMatch: false,
      });
      assert.ok(allowedPlayerNames.has(res.playerAvatar.name), `Player avatar must be Vicky, Matt, or Megan; got ${res.playerAvatar.name}`);
      assert.ok(res.playerAvatar.portraitUrl?.includes('/assets/story/'), 'Player avatar must use Story portrait');
      assert.notEqual(res.opponentAvatar.name, 'Random Opp Card', 'Opponent avatar must not stay a random deck card');
      assert.ok(res.opponentAvatar.portraitUrl?.includes('/assets/story/'), 'Opponent avatar must use Story portrait');
      assert.notEqual(res.opponentAvatar.name, res.playerAvatar.name, 'Opponent avatar must not duplicate player avatar');
      seenPlayerNames.add(res.playerAvatar.name);
      seenOpponentNames.add(res.opponentAvatar.name);

      // Deterministic for same matchId
      const repeat = resolveNonStoryMatchAvatars({
        matchId,
        statePlayer: baseState.player,
        stateOpponent: baseState.opponent,
        isStoryMatch: false,
      });
      assert.equal(repeat.playerAvatar.name, res.playerAvatar.name);
      assert.equal(repeat.opponentAvatar.name, res.opponentAvatar.name);
    }

    assert.equal(seenPlayerNames.size, 3, 'All three player avatars (Vicky, Matt, Megan) should be reachable');
    assert.ok(seenOpponentNames.size >= 4, 'Multiple Story Mode opponent avatars should be reachable');

    // Story matches resolve player to Story protagonist (QA-008) while passing opponent through for Story override
    const storyRes = resolveNonStoryMatchAvatars({
      matchId: 'story-match-1',
      statePlayer: { ...baseState.player, name: 'Evelyn Frost, Cage Marshal' },
      stateOpponent: { ...baseState.opponent, name: 'Story Boss' },
      isStoryMatch: true,
      storyCampaignId: 'fall-of-the-booking-centre',
    });
    assert.ok(storyRes.playerAvatar.portraitUrl?.includes('recruit_default.svg'));
    assert.equal(storyRes.opponentAvatar.name, 'Story Boss');
  });

  test('8. Queue arrival pulses QueueConveyor and plays golden drop-in beam on arriving BoardMinionTile', () => {
    const idleQueueHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(QueueConveyor, { queue: [], isDispatching: false })
    );
    const dispatchingQueueHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(QueueConveyor, { queue: [], isDispatching: true })
    );
    assert.equal(idleQueueHtml.includes('bw-queue-dispatch-pulse'), false);
    assert.ok(dispatchingQueueHtml.includes('data-queue-dispatching="true"'));
    assert.ok(dispatchingQueueHtml.includes('bw-queue-dispatch-pulse'));

    const arrivedMinionHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(BoardMinionTile, {
        card: makeCard('q-arrived-1'),
        isQueueArrival: true,
      })
    );
    const normalMinionHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(BoardMinionTile, {
        card: makeCard('q-normal-1'),
        isQueueArrival: false,
      })
    );
    assert.ok(arrivedMinionHtml.includes('data-queue-arrival="true"'));
    assert.ok(arrivedMinionHtml.includes('bw-queue-card-drop-in'));
    assert.ok(arrivedMinionHtml.includes('bw-queue-beam-flash'));
    assert.equal(normalMinionHtml.includes('data-queue-arrival="true"'), false);

    const css = fs.readFileSync(path.resolve(process.cwd(), 'src/index.css'), 'utf8');
    assert.ok(css.includes('@keyframes bwQueueDispatchPulse'));
    assert.ok(css.includes('@keyframes bwQueueCardDropIn'));
    assert.ok(css.includes('@keyframes bwQueueBeamFlash'));
  });

  test('9. Tutorial sandbox starts with at least 5 Shift points and simplified top bar omits Practice Sandbox and narrator caption box', () => {
    const sandbox = createInitialTutorialSandboxState();
    assert.ok(sandbox.player.shiftAvailable >= 5, `Expected >= 5 Shift available, got ${sandbox.player.shiftAvailable}`);
    assert.ok(sandbox.player.shiftCap >= 5, `Expected >= 5 Shift cap, got ${sandbox.player.shiftCap}`);
    assert.ok(sandbox.sampleShiftAvailable >= 5, `Expected >= 5 sample Shift available, got ${sandbox.sampleShiftAvailable}`);
    assert.ok(sandbox.sampleShiftCapacity >= 5, `Expected >= 5 sample Shift cap, got ${sandbox.sampleShiftCapacity}`);

    const html = ReactDOMServer.renderToStaticMarkup(
      React.createElement(GuidedTutorialOverlay, {
        isOpen: true,
        onClose: () => {},
      })
    );
    assert.equal(html.includes('Practice Sandbox'), false, 'Practice Sandbox badge must be removed');
    assert.equal(html.includes('data-testid="tutorial-narration-status"'), false, 'Narration status pill next to Practice Sandbox must be removed');
    assert.equal(html.includes('data-testid="tutorial-caption-bar"'), false, 'Narrator caption text box must be removed');
    assert.equal(html.includes('data-testid="tutorial-narration-enabled"'), false, 'Redundant Narration On/Off toggle must be removed');
    assert.equal(html.includes('data-testid="tutorial-narration-captions"'), false, 'Captions toggle must be removed');
    assert.ok(html.includes('data-testid="tutorial-narration-play-pause"'));
    assert.ok(html.includes('data-testid="tutorial-narration-replay"'));
    assert.ok(html.includes('data-testid="tutorial-narration-mute"'));
    assert.ok(html.includes('data-testid="tutorial-btn-restart"'));
    assert.ok(html.includes('data-testid="tutorial-btn-skip"'));
    assert.ok(html.includes('data-testid="tutorial-btn-exit"'));
  });

  test('10. QA Easy Fixes: BoardMinionTile hides tooltip while targeting, deploy toast omits bay names, Settings toast bottom-right, tutorial trigger deduplicated', () => {
    const tileSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/ui/components/BoardMinionTile.tsx'),
      'utf8'
    );
    assert.ok(tileSrc.includes('{showTooltip && !isAiming && !isSelected && !isTargetable &&'));

    const battlefieldSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/ui/screens/BattlefieldScreen.tsx'),
      'utf8'
    );
    assert.equal(battlefieldSrc.includes('to ${POSITION_NAMES[slotIndex]}!'), false);

    const settingsSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/ui/screens/SettingsScreen.tsx'),
      'utf8'
    );
    assert.ok(settingsSrc.includes('fixed bottom-5 right-5 z-50'));

    const demoSandbox = applyTutorialAbilityDemo(createInitialTutorialSandboxState(), 'on-deploy');
    const vis = buildTutorialVisualGameState(demoSandbox, 'card-abilities');
    const trig = vis.recentAbilityTriggers?.[0];
    assert.ok(trig, 'Expected tutorial ability trigger');
    assert.notEqual(trig.abilityName, trig.summaryText, 'Tutorial ability trigger must not duplicate label');
  });
});
