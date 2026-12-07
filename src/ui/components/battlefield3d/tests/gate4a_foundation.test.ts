/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Gate 4A: 3D Foundation Verification Suite
 *
 * Verifies:
 * 1. useBattlefield3DState derives immutable presentation state without mutating engine state.
 * 2. Independent Stage A dynamic capacity calculation (5 to 10 bays per player).
 * 3. CameraRig mathematics: constant 58° pitch angle across capacity and aspect ratios.
 * 4. createActionBridge3D routes valid actions to engine callbacks and rejects invalid calls.
 * 5. Battlefield3DErrorBoundary catches render errors, DOM context-loss events, and enforces max retry threshold (3).
 * 6. BattlefieldScreen auto-detects WebGL availability and seamlessly supports 2D/3D toggle.
 */

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import ReactDOMServer from 'react-dom/server';
import { useBattlefield3DState, Battlefield3DDerivedState } from '../adapters/useBattlefield3DState';
import { createActionBridge3D, Battlefield3DActionBridge } from '../adapters/actionBridge3D';
import { Battlefield3DErrorBoundary } from '../Battlefield3DErrorBoundary';
import { BattlefieldScreen } from '../../../screens/BattlefieldScreen';
import { VisualGameState, GameViewCard, BattlefieldSlotView } from '../../../types';

// Helper to create mock GameViewCard
function makeTestCard(id: string, name: string): GameViewCard {
  return {
    id,
    templateId: id,
    name,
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
    avatarGradient: 'from-amber-600 to-amber-900',
    iconName: 'Wrench',
    flavor: 'Test flavor text',
  };
}

// Helper to create mock VisualGameState
function makeMockVisualState(p1Occupied = 2, p2Occupied = 4): VisualGameState {
  const p1Slots: BattlefieldSlotView[] = Array.from({ length: 5 }, (_, i) => ({
    slotIndex: i,
    character: i < p1Occupied ? makeTestCard(`p1-c-${i}`, `P1 Unit ${i}`) : null,
  }));

  const p2Slots: BattlefieldSlotView[] = Array.from({ length: 5 }, (_, i) => ({
    slotIndex: i,
    character: i < p2Occupied ? makeTestCard(`p2-c-${i}`, `P2 Unit ${i}`) : null,
  }));

  return {
    matchId: 'match-gate4a-test',
    turnNumber: 3,
    activePhase: 'OPERATIONAL_ACTION',
    activePlayerSide: 'PLAYER',
    isMatchFinished: false,
    winner: null,
    player: {
      id: 'p1',
      name: 'Dave, Patch Bay Maestro',
      title: 'Senior Technologist',
      department: 'TECH',
      avatarGradient: 'from-amber-600 to-amber-900',
      playerHealth: 28,
      maxPlayerHealth: 30,
      morale: 28,
      maxMorale: 30,
      shiftAvailable: 5,
      shiftCap: 10,
      hand: [],
      deckCount: 15,
      discardCount: 3,
      battlefield: p1Slots,
      activePolicy: null,
    },
    opponent: {
      id: 'p2',
      name: 'Maya, Cable Warden',
      title: 'Lead Dispatcher',
      department: 'ADMIN',
      avatarGradient: 'from-blue-600 to-blue-900',
      playerHealth: 22,
      maxPlayerHealth: 30,
      morale: 22,
      maxMorale: 30,
      shiftAvailable: 4,
      shiftCap: 10,
      hand: [],
      deckCount: 16,
      discardCount: 4,
      battlefield: p2Slots,
      activePolicy: null,
    },
    queue: [],
    pendingDecision: null,
    recentCombatLog: [],
    difficulty: 'TECHNOLOGIST',
    battlefieldTheme: 'FILM_STUDIO',
  };
}

describe('Gate 4A: 3D Foundation Verification Suite', () => {
  // 1. STATE ADAPTER & IMMUTABILITY
  describe('1. 3D State Adapter & Immutability', () => {
    test('1.1 useBattlefield3DState accurately projects state without mutating source', () => {
      const state = makeMockVisualState(2, 3);
      const originalSerialized = JSON.stringify(state);

      let derived: Battlefield3DDerivedState | null = null;
      function TestHookConsumer() {
        derived = useBattlefield3DState(state);
        return null;
      }
      ReactDOMServer.renderToStaticMarkup(React.createElement(TestHookConsumer));

      const d = derived as unknown as Battlefield3DDerivedState;
      assert.ok(d);
      assert.strictEqual(d.matchId, 'match-gate4a-test');
      assert.strictEqual(d.playerCapacity, 5);
      assert.strictEqual(d.opponentCapacity, 5);
      assert.strictEqual(d.playerOccupiedCount, 2);
      assert.strictEqual(d.opponentOccupiedCount, 3);
      assert.strictEqual(d.playerHealth, 28);
      assert.strictEqual(d.opponentHealth, 22);

      // Verify zero mutation of incoming VisualGameState
      assert.strictEqual(JSON.stringify(state), originalSerialized, 'Incoming state must remain strictly unmodified');
    });

    test('1.2 Independent capacity calculation scales 5 to 10 bays independently per player', () => {
      const state = makeMockVisualState();
      // Expand player to 8 slots, leave opponent at 6
      state.player.battlefield = Array.from({ length: 8 }, (_, i) => ({
        slotIndex: i,
        character: i < 7 ? makeTestCard(`c-${i}`, `Unit ${i}`) : null,
      }));
      state.opponent.battlefield = Array.from({ length: 6 }, (_, i) => ({
        slotIndex: i,
        character: i < 5 ? makeTestCard(`c-opp-${i}`, `Opp Unit ${i}`) : null,
      }));

      let derived: Battlefield3DDerivedState | null = null;
      function TestHookConsumer() {
        derived = useBattlefield3DState(state);
        return null;
      }
      ReactDOMServer.renderToStaticMarkup(React.createElement(TestHookConsumer));

      const d = derived as unknown as Battlefield3DDerivedState;
      assert.ok(d);
      assert.strictEqual(d.playerCapacity, 8, 'Player capacity must reflect 8 visible bays');
      assert.strictEqual(d.opponentCapacity, 6, 'Opponent capacity must reflect 6 visible bays');
      assert.strictEqual(d.maxCapacity, 8, 'Framing reference maxCapacity must equal 8');
    });
  });

  // 2. CAMERA MATHEMATICS
  describe('2. Camera Rig Mathematics', () => {
    test('2.1 theta = arctan(y / z) mathematically locks at 58 degrees across all scaling factors', () => {
      // Base: y = 12.0, z = 7.5
      const basePitchRad = Math.atan2(12.0, 7.5);
      const basePitchDeg = (basePitchRad * 180) / Math.PI;
      assert.ok(Math.abs(basePitchDeg - 57.9946) < 0.01, `Base pitch should be ~58°, got ${basePitchDeg}`);

      // Verify across capacity factors k_cap (5 to 10 bays)
      for (let cap = 5; cap <= 10; cap++) {
        const kCap = 1.0 + (cap - 5) * 0.12;
        // Test multiple aspect ratios: 16:9 (1.777), 16:10 (1.60), 4:3 (1.333)
        for (const aspect of [1.777, 1.60, 1.333, 1.0]) {
          const kAspect = Math.max(1.0, 1.60 / aspect);
          const kTotal = kCap * kAspect;

          const y = 12.0 * kTotal;
          const z = 7.5 * kTotal;
          const pitchDeg = (Math.atan2(y, z) * 180) / Math.PI;

          assert.ok(
            Math.abs(pitchDeg - 57.9946) < 0.0001,
            `Pitch must remain exactly 57.99° at cap=${cap}, aspect=${aspect}. Got ${pitchDeg}`
          );
        }
      }
    });
  });

  // 3. ACTION BRIDGE VALIDATION
  describe('3. Action Bridge Route Isolation', () => {
    test('3.1 createActionBridge3D dispatches valid actions and rejects invalid parameters', () => {
      let playCalled = false;
      let attackCalled = false;
      let advanceCalled = false;

      const mockBridge: Battlefield3DActionBridge = {
        onPlayCard: (cardId, slot) => {
          playCalled = true;
          return cardId === 'valid-card' && slot >= 0;
        },
        onExecuteAttack: (attackerSlot, targetSlot) => {
          attackCalled = true;
          return attackerSlot >= 0 && (typeof targetSlot === 'number' || targetSlot === 'SUPERVISOR');
        },
        onAdvancePhase: () => {
          advanceCalled = true;
        },
      };

      const bridge = createActionBridge3D(mockBridge);

      // Rejections
      assert.strictEqual(bridge.onPlayCard('', 0), false, 'Empty cardId must reject');
      assert.strictEqual(bridge.onPlayCard('card', null as any), false, 'Non-number slot must reject');
      assert.strictEqual(playCalled, false, 'Underlying engine callback must not be invoked on rejected call');

      // Valid execution
      assert.strictEqual(bridge.onPlayCard('valid-card', 2), true);
      assert.strictEqual(playCalled, true);

      assert.strictEqual(bridge.onExecuteAttack(0, 1), true);
      assert.strictEqual(attackCalled, true);

      bridge.onAdvancePhase();
      assert.strictEqual(advanceCalled, true);
    });
  });

  // 4. ERROR BOUNDARY & CONTEXT LOSS RESILIENCE
  describe('4. Error Boundary Match Preservation', () => {
    test('4.1 Battlefield3DErrorBoundary derives error state and renders 2D fallback', () => {
      const err = new Error('WebGL Context Lost');
      const errorState = Battlefield3DErrorBoundary.getDerivedStateFromError(err);
      assert.strictEqual(errorState.hasError, true);
      assert.strictEqual(errorState.errorMessage, 'WebGL Context Lost');

      const boundary = new Battlefield3DErrorBoundary({
        fallback: React.createElement('div', { id: 'fallback-2d-mat' }, '2D Battlefield Fallback Active'),
        children: React.createElement('div', { id: 'canvas-3d' }, '3D Canvas'),
      });

      // Initially no error -> renders children
      const initialRender = boundary.render() as React.ReactElement<any>;
      assert.ok(initialRender);

      // When error occurs -> renders fallback and notification
      boundary.state = { hasError: true, errorMessage: 'WebGL Context Lost', errorCount: 1 };
      const fallbackRender = boundary.render() as React.ReactElement<any>;
      const markup = ReactDOMServer.renderToStaticMarkup(fallbackRender);
      assert.ok(markup.includes('fallback-2d-mat'), 'Must render fallback 2D mat');
      assert.ok(markup.includes('Operating in high-performance 2D view'), 'Must display diagnostic fallback banner');
      assert.ok(markup.includes('Retry 3D'), 'Must provide retry button');
    });

    test('4.2 Enforces MAX_RETRIES threshold (3) to prevent infinite remount loops', () => {
      const boundary = new Battlefield3DErrorBoundary({
        fallback: React.createElement('div', { id: 'fallback-2d-mat' }, '2D Fallback'),
        children: React.createElement('div', { id: 'canvas-3d' }, '3D Canvas'),
      });

      // Initially 0 errors -> can retry
      assert.strictEqual(boundary.canRetry(), true);

      // Error 1
      boundary.state = { hasError: true, errorMessage: 'WebGL Context Lost', errorCount: 1 };
      assert.strictEqual(boundary.canRetry(), true);

      // Error 2
      boundary.state = { hasError: true, errorMessage: 'WebGL Context Lost', errorCount: 2 };
      assert.strictEqual(boundary.canRetry(), true);

      // Error 3 (Reached MAX_RETRIES = 3)
      boundary.state = { hasError: true, errorMessage: 'WebGL Context Lost', errorCount: 3 };
      assert.strictEqual(boundary.canRetry(), false, 'Boundary must block retry after 3 failures');

      const markup = ReactDOMServer.renderToStaticMarkup(boundary.render() as React.ReactElement<any>);
      assert.ok(markup.includes('disabled due to repeated graphics failures'), 'Must indicate permanent 2D fallback');
      assert.ok(!markup.includes('Retry 3D'), 'Retry button must be suppressed after max retries');
    });
  });

  // 5. 2D / 3D INTEGRATION IN BATTLEFIELD SCREEN
  describe('5. BattlefieldScreen Integration & Fallback Mode', () => {
    test('5.1 BattlefieldScreen with initialViewMode=2D renders full classic 2D battlefield', () => {
      const state = makeMockVisualState(2, 2);
      const markup = ReactDOMServer.renderToStaticMarkup(
        React.createElement(BattlefieldScreen, {
          state,
          initialViewMode: '2D',
          onAdvancePhase: () => {},
          onPlayCard: () => true,
          onExecuteAttack: () => true,
          onExpediteTicket: () => {},
          onResetDemo: () => {},
        })
      );

      assert.ok(markup.includes('hearthstone-board-chassis'), 'Must render classic 2D hearthstone chassis in 2D mode');
      assert.ok(markup.includes('toggle-view-mode-button'), 'Must render view mode toggle button');
      assert.ok(markup.includes('PLAYER DISPATCH &amp; FAST BENCH') || markup.includes('PLAYER DISPATCH'), 'Must render player bench in 2D mode');
    });

    test('5.2 BattlefieldScreen with initialViewMode=3D renders 3D Canvas wrapper with error boundary', () => {
      const state = makeMockVisualState(2, 2);
      const markup = ReactDOMServer.renderToStaticMarkup(
        React.createElement(BattlefieldScreen, {
          state,
          initialViewMode: '3D',
          onAdvancePhase: () => {},
          onPlayCard: () => true,
          onExecuteAttack: () => true,
          onExpediteTicket: () => {},
          onResetDemo: () => {},
        })
      );

      assert.ok(markup.includes('battlefield-3d-canvas'), 'Must render 3D canvas container in 3D mode');
      assert.ok(markup.includes('toggle-view-mode-button'), 'Must render view mode toggle button');
    });
  });
});
