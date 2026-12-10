/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Phase 2 (WS-C1 & WS-C2): Active Policy Docks & Mock Queue Expiration Tests
 *
 * Exercises real engine policy queuing & resolution (`createInitialGameState` ->
 * `executeAction('QUEUE_CARD')` -> `advanceToNextPhase` -> `convertEngineToVisualState`),
 * renders `BattlefieldScreen` and `ActivePolicyDock`, verifies `MockGameController`
 * ticket expiration & activePolicy isolation, and verifies reduced-motion CSS coverage.
 */

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import ReactDOMServer from 'react-dom/server';
import { indexedDB as fakeIDB } from 'fake-indexeddb';

(globalThis as any).indexedDB = fakeIDB;

import { createInitialGameState, executeAction, advanceToNextPhase } from '../../../engine/index';
import { createStandardComplianceRoster, convertEngineToVisualState } from '../matchBridge';
import { cardBridge } from '../cardBridge';
import { MockGameController, createInitialDemoState } from '../../mock_controller';
import { ActivePolicyDock } from '../../components/ActivePolicyDock';
import { BattlefieldScreen } from '../../screens/BattlefieldScreen';
import type { GameViewCard, QueueTicketView } from '../../types';

function makePolicyCard(id: string, name: string, abilityName: string): GameViewCard {
  return {
    id,
    templateId: 'bw-s1-024',
    name,
    cardType: 'POLICY',
    rarity: 'RARE',
    department: 'ADMIN',
    shiftCost: 2,
    efficiency: 0,
    stamina: 0,
    maxStamina: 0,
    influence: 1,
    keywords: [],
    abilityName,
    abilityDesc: `${abilityName} active directive.`,
    avatarGradient: 'from-amber-600 to-amber-900',
    iconName: 'FileText',
    flavor: 'Official Booking Centre policy.',
  };
}

describe('Phase 2 — Active Policy Docks (WS-C1) & Mock Queue Cleanup (WS-C2)', () => {
  test('1. Live engine: queued policy moves out of QueueConveyor into dedicated Player Active Policy Dock (outside queue rail)', () => {
    const deck = createStandardComplianceRoster(cardBridge);
    const engineState = createInitialGameState({
      matchId: 'phase2-live-policy',
      p1Deck: deck,
      p2Deck: deck,
      prngSeed: 42,
      shuffleDecks: false,
    });

    const p1Pol = [...engineState.players.p1.hand, ...engineState.players.p1.deck].find(
      (c) => c.cardType === 'POLICY'
    );
    assert.ok(p1Pol, 'Expected a POLICY card in compliance roster');

    if (p1Pol.currentZone === 'DECK') {
      engineState.players.p1.deck.splice(engineState.players.p1.deck.indexOf(p1Pol), 1);
      p1Pol.currentZone = 'HAND';
      engineState.players.p1.hand.push(p1Pol);
    }
    engineState.players.p1.currentShift = 10;
    engineState.currentPhase = 'OPERATIONAL_ACTION';
    engineState.activePlayerId = 'p1';

    // Queue the policy for 1 turn
    const qRes = executeAction(engineState, {
      type: 'QUEUE_CARD',
      playerId: 'p1',
      cardInstanceId: p1Pol.instanceId,
      queueDuration: 1,
    });
    assert.equal(qRes.success, true);

    const pendingVis = convertEngineToVisualState(engineState);
    assert.equal(pendingVis.queue.length, 1);
    assert.equal(pendingVis.player.activePolicy, null);

    // Advance to P2 turn, then back to P1 OPERATIONAL_ACTION so policy resolves
    let guard = 0;
    while (!((engineState.activePlayerId as string) === 'p2' && engineState.currentPhase === 'OPERATIONAL_ACTION') && guard++ < 10) {
      advanceToNextPhase(engineState);
    }
    guard = 0;
    while (!((engineState.activePlayerId as string) === 'p1' && engineState.currentPhase === 'OPERATIONAL_ACTION') && guard++ < 10) {
      advanceToNextPhase(engineState);
    }

    const activeVis = convertEngineToVisualState(engineState);
    assert.equal(activeVis.queue.length, 0, 'Resolved policy must leave pending queue');
    assert.ok(activeVis.player.activePolicy, 'Resolved policy must populate player.activePolicy');

    const html = ReactDOMServer.renderToStaticMarkup(
      React.createElement(BattlefieldScreen, {
        state: activeVis,
        onAdvancePhase: () => {},
        onPlayCard: () => false,
        onExecuteAttack: () => false,
        onExpediteTicket: () => {},
        onResetDemo: () => {},
        initialViewMode: '2D',
      })
    );

    // Active Policy appears in Player Active Policy Dock with ACTIVE badge
    assert.ok(html.includes('data-testid="active-policy-dock-player"'));
    assert.ok(html.includes('data-testid="active-policy-status-player"'));
    assert.ok(html.includes(activeVis.player.activePolicy.name));

    // Confirm QueueConveyor renders empty state and does NOT contain the active policy name
    const conveyorIdx = html.indexOf('data-testid="booking-queue-conveyor"');
    const playerRowIdx = html.indexOf('PLAYER DISPATCH &amp; FAST BENCH');
    assert.ok(conveyorIdx >= 0, 'Expected QueueConveyor in 2D battlefield');
    const conveyorSnippet = html
      .slice(conveyorIdx, playerRowIdx > conveyorIdx ? playerRowIdx : conveyorIdx + 3500)
      .replace(/<!-- -->/g, '');
    assert.ok(conveyorSnippet.includes('data-queue-count="0"'));
    assert.ok(conveyorSnippet.includes('data-queue-drop-zone="true"'));
    assert.equal(conveyorSnippet.includes('Booking Queue is clear'), false);
    assert.ok(!conveyorSnippet.includes(activeVis.player.activePolicy.name));
  });

  test('2. Simultaneous player & opponent active policies render in independent docks while pending tickets remain in QueueConveyor', () => {
    const demoState = createInitialDemoState();
    const playerPolicy = makePolicyCard('pol-p1', 'Equipment Sign-Out Mandate', 'Strict Audit Checklist');
    const opponentPolicy = makePolicyCard('pol-p2', 'Mandatory Coffee Break', 'Vac Time');
    demoState.player.activePolicy = playerPolicy;
    demoState.opponent.activePolicy = opponentPolicy;

    const html = ReactDOMServer.renderToStaticMarkup(
      React.createElement(BattlefieldScreen, {
        state: demoState,
        onAdvancePhase: () => {},
        onPlayCard: () => false,
        onExecuteAttack: () => false,
        onExpediteTicket: () => {},
        onResetDemo: () => {},
        initialViewMode: '2D',
      })
    );

    const normalizedHtml = html.replace(/<!-- -->/g, '');
    assert.ok(normalizedHtml.includes('data-testid="active-policy-dock-player"'));
    assert.ok(normalizedHtml.includes('data-testid="active-policy-dock-opponent"'));
    assert.ok(normalizedHtml.includes('data-policy-id="pol-p1"'));
    assert.ok(normalizedHtml.includes('data-policy-id="pol-p2"'));
    assert.ok(normalizedHtml.includes('Equipment Sign-Out Mandate'));
    assert.ok(normalizedHtml.includes('Mandatory Coffee Break'));
    assert.ok(normalizedHtml.includes('OPP ACTIVE'));
    assert.ok(normalizedHtml.includes('data-queue-count="3"'), 'Pending queue tickets must remain in central QueueConveyor');
  });

  test('3. ActivePolicyDock transition states: IDLE does not replay enactment, ENACTING animates once, REPEALING exits cleanly, null is inactive', () => {
    const policy = makePolicyCard('pol-1', 'Weekend Overtime Mandate', 'Rabbit in a Hat');

    // IDLE (unchanged policy): MUST NOT apply anim-policy-enact
    const idleHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(ActivePolicyDock, {
        side: 'PLAYER',
        policy,
        transitionState: 'IDLE',
      })
    );
    assert.ok(idleHtml.includes('data-policy-state="active"'));
    assert.ok(!idleHtml.includes('anim-policy-enact'));
    assert.ok(!idleHtml.includes('anim-policy-repeal'));

    // ENACTING: applies anim-policy-enact
    const enactHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(ActivePolicyDock, {
        side: 'PLAYER',
        policy,
        transitionState: 'ENACTING',
      })
    );
    assert.ok(enactHtml.includes('anim-policy-enact'));

    // REPEALING: displays departing policy with anim-policy-repeal & REPEALED tag
    const repealHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(ActivePolicyDock, {
        side: 'OPPONENT',
        policy: null,
        repealingPolicy: policy,
        transitionState: 'REPEALING',
      })
    );
    assert.ok(repealHtml.includes('data-policy-state="repealing"'));
    assert.ok(repealHtml.includes('anim-policy-repeal'));
    assert.ok(repealHtml.includes('REPEALED'));

    // Inactive (repeal finished / expired): disappears from active dock
    const inactiveHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(ActivePolicyDock, {
        side: 'PLAYER',
        policy: null,
        repealingPolicy: null,
        transitionState: 'IDLE',
      })
    );
    assert.ok(inactiveHtml.includes('data-policy-state="inactive"'));
    assert.ok(!inactiveHtml.includes(policy.name));
  });

  test('4. MockGameController removes expired policy/queue tickets at 0 turns exactly once without disturbing other active policies', () => {
    const initialState = createInitialDemoState();
    const existingOppPolicy = makePolicyCard('opp-pol-existing', 'Mandatory Coffee Break', 'Vac Time');
    const queuedPlayerPolicy = makePolicyCard('p1-pol-queued', 'Equipment Sign-Out Mandate', 'Strict Audit Checklist');

    const policyTicket: QueueTicketView = {
      id: 'ticket-pol-2t',
      ticketNumber: '#BK-9001',
      card: queuedPlayerPolicy,
      turnsRemaining: 2,
      owner: 'PLAYER',
      priorityLevel: 'STANDARD',
    };

    initialState.activePhase = 'CLOCK_OUT';
    initialState.activePlayerSide = 'PLAYER';
    initialState.player.activePolicy = null;
    initialState.opponent.activePolicy = existingOppPolicy;
    initialState.queue = [policyTicket];

    const ctrl = new MockGameController(initialState);

    // Tick 1: CLOCK_OUT -> SHIFT_START (turnsRemaining: 2 -> 1; stays in queue)
    ctrl.advancePhase();
    let s = ctrl.getState();
    assert.equal(s.queue.length, 1);
    assert.equal(s.queue[0].turnsRemaining, 1);
    assert.equal(s.queue[0].priorityLevel, 'EXPEDITED');
    assert.equal(s.player.activePolicy, null);
    assert.equal(s.opponent.activePolicy?.id, existingOppPolicy.id);

    // Advance 4 phases back to CLOCK_OUT, then 1 more to next SHIFT_START (turnsRemaining: 1 -> 0)
    for (let i = 0; i < 5; i++) {
      ctrl.advancePhase();
    }
    s = ctrl.getState();
    assert.equal(s.queue.length, 0, 'Expired 0-turn policy ticket must be removed from queue');
    assert.equal(s.player.activePolicy?.id, queuedPlayerPolicy.id, 'Expired policy ticket must enact into owner activePolicy');
    assert.equal(s.opponent.activePolicy?.id, existingOppPolicy.id, 'Opponent activePolicy must remain unaffected');

    // Advance 2 more full turn cycles: queue stays empty, both active policies stay intact
    for (let i = 0; i < 10; i++) {
      ctrl.advancePhase();
    }
    s = ctrl.getState();
    assert.equal(s.queue.length, 0);
    assert.equal(s.player.activePolicy?.id, queuedPlayerPolicy.id);
    assert.equal(s.opponent.activePolicy?.id, existingOppPolicy.id);
  });

  test('5. MockGameController.expediteTicket removes 1-turn policy ticket reaching 0 and enacts it', () => {
    const initialState = createInitialDemoState();
    const queuedPolicy = makePolicyCard('p1-pol-exp', 'Priority Queue Override', 'Executive Exemption');
    initialState.player.activePolicy = null;
    initialState.queue = [
      {
        id: 'ticket-exp-1',
        ticketNumber: '#BK-9002',
        card: queuedPolicy,
        turnsRemaining: 1,
        owner: 'PLAYER',
        priorityLevel: 'EXPEDITED',
      },
    ];

    const ctrl = new MockGameController(initialState);
    ctrl.expediteTicket('ticket-exp-1');
    const s = ctrl.getState();
    assert.equal(s.queue.length, 0);
    assert.equal(s.player.activePolicy?.id, queuedPolicy.id);
  });

  test('6. Reduced-motion CSS covers policy enactment and repeal animations', () => {
    const css = fs.readFileSync(path.resolve(process.cwd(), 'src/index.css'), 'utf8');
    const reducedBlockIdx = css.indexOf('@media (prefers-reduced-motion: reduce)');
    assert.ok(reducedBlockIdx >= 0);
    const reducedSection = css.slice(reducedBlockIdx, reducedBlockIdx + 3800);
    assert.ok(reducedSection.includes('.anim-policy-enact'), 'Expected .anim-policy-enact in prefers-reduced-motion');
    assert.ok(reducedSection.includes('.anim-policy-repeal'), 'Expected .anim-policy-repeal in prefers-reduced-motion');
  });
});
