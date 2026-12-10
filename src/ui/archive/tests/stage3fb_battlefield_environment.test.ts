/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Stage 3F-B — Immersive Battlefield Environment & Board Transformation Test Suite
 * 
 * Verifies:
 * 1. Booking Centre Office Environment & Layered Lighting (booking-centre-room, desk lighting).
 * 2. Industrial Service Counter & Walnut Surround (desk-wood-surround, hex bolts, brass brackets).
 * 3. Dual-Zoned Opponent & Player Counter Mats (counter-mat-opponent, counter-mat-player).
 * 4. Recessed Tactical Equipment Bays (tactical-bay-slot, Bay 1-5 numbering).
 * 5. Centre Service Divider (divider-brass-rail, QueueConveyor roller pins, EndTurnButton timeclock).
 * 6. Hero Mounting & Grounding (executive-nameplate, technician-nameplate).
 * 7. Preservation of Stage 3F Card Frames & Gameplay Bindings.
 */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { BattlefieldScreen } from '../../screens/BattlefieldScreen';
import { defaultMockController } from '../../mock_controller';
import { EndTurnButton } from '../../components/EndTurnButton';
import { QueueConveyor } from '../../components/QueueConveyor';
import { HeroPortrait } from '../../components/HeroPortrait';

describe('Stage 3F-B — Immersive Battlefield Environment & Board Transformation', () => {
  const mockState = defaultMockController.getState();

  // ============================================================================
  // 1. ENVIRONMENT & ATMOSPHERIC LIGHTING
  // ============================================================================
  describe('1. Booking Centre Atmosphere & Desk Environment', () => {
    test('renders booking-centre-room with atmospheric lighting and office props', () => {
      const markup = renderToStaticMarkup(
        React.createElement(BattlefieldScreen, {
          state: mockState,
          onAdvancePhase: () => {},
          onPlayCard: () => true,
          onExecuteAttack: () => true,
          onExpediteTicket: () => {},
          onResetDemo: () => {},
        })
      );

      // Room & Lighting
      assert.ok(markup.includes('booking-centre-room'), 'Contains booking-centre-room background');
      assert.ok(markup.includes('board-spotlight'), 'Contains overhead spotlight');

      // Office Atmosphere & Visual Humor Props
      assert.ok(markup.includes('AUDIT MEMO'), 'Contains administrative audit memo');
      assert.ok(markup.includes('STATION G-104'), 'Contains station G-104 dispatch note');
      assert.ok(markup.includes("DAVE&#x27;S BENCH") || markup.includes("DAVE'S BENCH"), 'Contains Dave workbench note');
      assert.ok(markup.includes('CALIBRATED 2026'), 'Contains equipment calibration tag');
      assert.ok(markup.includes('coffee-ring-stain'), 'Contains coffee ring stain on desk');
    });
  });

  // ============================================================================
  // 2. INDUSTRIAL SERVICE COUNTER & WALNUT SURROUND
  // ============================================================================
  describe('2. Industrial Service Counter & Walnut Surround', () => {
    test('renders desk-wood-surround with brass corner brackets and hex bolts', () => {
      const markup = renderToStaticMarkup(
        React.createElement(BattlefieldScreen, {
          state: mockState,
          onAdvancePhase: () => {},
          onPlayCard: () => true,
          onExecuteAttack: () => true,
          onExpediteTicket: () => {},
          onResetDemo: () => {},
        })
      );

      assert.ok(markup.includes('desk-wood-surround'), 'Contains desk-wood-surround counter frame');
      assert.ok(markup.includes('hex-bolt'), 'Contains decorative hex bolts');
      assert.ok(markup.includes('INTAKE DOCK'), 'Contains intake dock corner bracket');
      assert.ok(markup.includes('AUDIT WING'), 'Contains audit wing corner bracket');
      assert.ok(markup.includes('TECH DESK'), 'Contains tech desk corner bracket');
      assert.ok(markup.includes('DISPATCH BAY'), 'Contains dispatch bay corner bracket');
    });
  });

  // ============================================================================
  // 3. DUAL-ZONED OPPONENT & PLAYER WORKSTATIONS
  // ============================================================================
  describe('3. Dual-Zoned Workstations & Counter Mats', () => {
    test('renders distinct administrative intake mat and technician dispatch mat', () => {
      const markup = renderToStaticMarkup(
        React.createElement(BattlefieldScreen, {
          state: mockState,
          onAdvancePhase: () => {},
          onPlayCard: () => true,
          onExecuteAttack: () => true,
          onExpediteTicket: () => {},
          onResetDemo: () => {},
        })
      );

      // Opponent Admin Mat
      assert.ok(markup.includes('counter-mat-opponent'), 'Contains opponent cutting mat');
      assert.ok(markup.includes('OPPONENT ADMINISTRATIVE COUNTER'), 'Contains opponent section header');
      assert.ok(markup.includes('RETURN INTAKE LANES 1-5'), 'Contains return intake lanes description');

      // Player Technician Workbench
      assert.ok(markup.includes('counter-mat-player'), 'Contains player workbench mat');
      assert.ok(markup.includes('PLAYER DISPATCH &amp; FAST BENCH') || markup.includes('PLAYER DISPATCH & FAST BENCH'), 'Contains player section header');
      assert.ok(markup.includes('GEAR STAGING LANES 1-5'), 'Contains gear staging lanes description');
    });

    test('renders recessed tactical equipment bays with distinct bay numbers', () => {
      const markup = renderToStaticMarkup(
        React.createElement(BattlefieldScreen, {
          state: mockState,
          onAdvancePhase: () => {},
          onPlayCard: () => true,
          onExecuteAttack: () => true,
          onExpediteTicket: () => {},
          onResetDemo: () => {},
        })
      );

      assert.ok(markup.includes('tactical-bay-slot'), 'Contains tactical-bay-slot class for empty bays');
      assert.equal(markup.includes('BAY 1'), false, 'Omits Bay 1 clutter text from empty slots');
      assert.equal(markup.includes('BAY 5'), false, 'Omits Bay 5 clutter text from empty slots');
      assert.equal(markup.includes('RETURN DROP'), false, 'Omits position flavor text from empty slots');
      assert.equal(markup.includes('FAST DISPATCH'), false, 'Omits position flavor text from empty slots');
    });
  });

  // ============================================================================
  // 4. CENTRE SERVICE DIVIDER & CONTROLS
  // ============================================================================
  describe('4. Centre Service Divider Rail & Controls', () => {
    test('renders heavy brushed brass divider rail', () => {
      const markup = renderToStaticMarkup(
        React.createElement(BattlefieldScreen, {
          state: mockState,
          onAdvancePhase: () => {},
          onPlayCard: () => true,
          onExecuteAttack: () => true,
          onExpediteTicket: () => {},
          onResetDemo: () => {},
        })
      );

      assert.ok(markup.includes('divider-brass-rail'), 'Contains divider-brass-rail boundary');
    });

    test('renders EndTurnButton with punch-clock housing and shift stamper', () => {
      const markup = renderToStaticMarkup(
        React.createElement(EndTurnButton, {
          isPlayerTurn: true,
          activePhase: 'OPERATIONAL_ACTION',
          onAdvancePhase: () => {},
        })
      );

      assert.ok(markup.includes('TIME CLOCK'), 'Contains time clock header');
      assert.ok(markup.includes('shift-stamper-btn'), 'Contains shift-stamper-btn styling');
      assert.ok(markup.includes('END TURN'), 'Contains END TURN label');
      assert.ok(markup.includes('hex-bolt'), 'Contains hex bolts on housing');
    });

    test('renders QueueConveyor with industrial roller pin accents', () => {
      const markup = renderToStaticMarkup(
        React.createElement(QueueConveyor, {
          queue: mockState.queue,
          onExpediteTicket: () => {},
          onInspectCard: () => {},
        })
      );

      assert.ok(markup.includes('QUEUE'), 'Renders compact queue label');
      assert.ok(markup.includes('conveyor-belt-strip'), 'Contains animated conveyor belt strip');
      assert.equal(markup.includes('Active Reservations'), false, 'Omits verbose reservation count copy');
    });
  });

  // ============================================================================
  // 5. HERO MOUNTING & GROUNDING
  // ============================================================================
  describe('5. Hero Mounting & Grounding', () => {
    test('renders executive desk plate for opponent and technician badge for player', () => {
      const oppMarkup = renderToStaticMarkup(
        React.createElement(HeroPortrait, {
          player: mockState.opponent,
          isOpponent: true,
        })
      );
      assert.ok(oppMarkup.includes('executive-nameplate'), 'Opponent hero uses executive-nameplate');

      const playerMarkup = renderToStaticMarkup(
        React.createElement(HeroPortrait, {
          player: mockState.player,
          isOpponent: false,
        })
      );
      assert.ok(playerMarkup.includes('technician-nameplate'), 'Player hero uses technician-nameplate');
    });
  });

  // ============================================================================
  // 6. PRESERVATION OF STAGE 3F CARDS & GAMEPLAY
  // ============================================================================
  describe('6. Preservation of Stage 3F Card Presentation & Gameplay', () => {
    test('preserves BoardMinionTile presentation within transformed battlefield', () => {
      const markup = renderToStaticMarkup(
        React.createElement(BattlefieldScreen, {
          state: mockState,
          onAdvancePhase: () => {},
          onPlayCard: () => true,
          onExecuteAttack: () => true,
          onExpediteTicket: () => {},
          onResetDemo: () => {},
        })
      );

      // Verify minion cards render intact with attack and stamina medallions
      assert.ok(markup.includes('card-rarity-supervisor') || markup.includes('card-rarity-common'), 'Retains Stage 3F rarity bezels');
      assert.ok(markup.includes('data-opponent-slot="0"'), 'Retains opponent slot bindings');
      assert.ok(markup.includes('data-opponent-hero="true"'), 'Retains opponent hero direct attack target');
    });
  });
});
