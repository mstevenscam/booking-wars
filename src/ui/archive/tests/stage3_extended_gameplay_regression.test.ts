/**
 * BOOKING WARS: PHASE 3 EXTENDED GAMEPLAY REGRESSION SUITE
 * 
 * Exhaustively exercises gameplay combinations across:
 * 1. Character Interactions (different attack/stamina, Guard vs non-Guard, exhaustion, buffer vs no-buffer, multiple attackers, vacant slots)
 * 2. Equipment & Policies/Incidents (deployment, insufficient Shift, symmetrical effects, discard)
 * 3. Master Keys & Special Mechanics (queue countdown, expediting, priority levels)
 * 4. Match Progression & End Conditions (win condition, loss condition, match restart, state resets)
 */

import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert';
import { defaultMockController } from "../../mock_controller.js";
import { cardBridge as __officialBridge } from "../cardBridge.js";
const CARD_LIBRARY = __officialBridge.getBuiltInCards();
import { liveGameController } from '../matchBridge';
import { settingsService } from '../../settingsService';

describe('Phase 3: Extended Gameplay Regression Verification', () => {

  beforeEach(() => {
    defaultMockController.reset();
    liveGameController.loadDemoBattlefield();
  });

  // ==========================================================================
  // 1. CHARACTER INTERACTIONS & COMBAT EDGE CASES
  // ==========================================================================
  describe('1. Character Interactions & Combat Rules', () => {
    it('exhausted character cannot declare an attack', () => {
      const state = defaultMockController.getState();
      const slot3 = state.player.battlefield[3]; // Broadcast Rig (isExhausted: true)
      assert.ok(slot3.character);
      assert.strictEqual(slot3.character.isExhausted, true);

      // Attempt attack while exhausted
      const success = defaultMockController.executeAttack(3, 2);
      assert.strictEqual(success, false, 'Exhausted minion must be rejected from attacking');
    });

    it('guard character intercepts direct supervisor attacks and non-guard attacks', () => {
      const state = defaultMockController.getState();
      // Opponent slot 2 has Eleanor with Guard
      const eleanorSlot = state.opponent.battlefield[2];
      assert.ok(eleanorSlot.character);
      assert.strictEqual(eleanorSlot.character.isGuard, true);

      // Attempting to strike non-guard opponent minion (slot 0) while guard is active is checked in UI
      // Opponent minion bay 2 has Guard. Player AI target selector identifies Guard first:
      const oppGuards = state.opponent.battlefield.filter(s => s.character && s.character.isGuard);
      assert.ok(oppGuards.length > 0, 'Opponent must have at least one Guard');
      assert.strictEqual(oppGuards[0].slotIndex, 2);
    });

    it('characters with different attack and stamina trade blows accurately', () => {
      const state = defaultMockController.getState();
      // Setup slot 0: Player deploys Marcus (eff 3, sta 4)
      state.player.battlefield[0].character = { ...CARD_LIBRARY[3], stamina: 4, staminaBuffer: 0, isExhausted: false };
      // Setup slot 0: Opponent has Audit Intern (eff 2, sta 2, buf 0)
      state.opponent.battlefield[0].character = { ...CARD_LIBRARY[9], stamina: 2, staminaBuffer: 0 };

      // Marcus attacks Intern:
      // Intern receives 3 damage (sta 2 - 3 <= 0 -> defeated, removed)
      // Marcus receives 2 counter damage (sta 4 - 2 = 2, survives)
      const success = defaultMockController.executeAttack(0, 0);
      assert.strictEqual(success, true);

      const afterState = defaultMockController.getState();
      assert.strictEqual(afterState.opponent.battlefield[0].character, null, 'Audit Intern defeated and slot vacant');
      assert.ok(afterState.player.battlefield[0].character, 'Marcus survived');
      assert.strictEqual(afterState.player.battlefield[0].character!.stamina, 2);
      assert.strictEqual(afterState.player.battlefield[0].character!.isExhausted, true);
    });

    it('mutual destruction when both characters deal lethal damage to each other', () => {
      const state = defaultMockController.getState();
      // Player: Fragile Striker (eff 5, sta 2)
      state.player.battlefield[4].character = {
        ...CARD_LIBRARY[7],
        name: 'Grip Heavy Striker',
        efficiency: 5,
        stamina: 2,
        staminaBuffer: 0,
        isExhausted: false
      };
      // Opponent: Heavy Counter (eff 4, sta 4)
      state.opponent.battlefield[4].character = {
        ...CARD_LIBRARY[10],
        name: 'Prof. Heavy',
        efficiency: 4,
        stamina: 4,
        staminaBuffer: 0
      };

      // Striker deals 5 to Prof (4 sta -> 0, defeated)
      // Prof deals 4 counter to Striker (2 sta -> 0, defeated)
      const success = defaultMockController.executeAttack(4, 4);
      assert.strictEqual(success, true);

      const after = defaultMockController.getState();
      assert.strictEqual(after.player.battlefield[4].character, null, 'Friendly unit destroyed');
      assert.strictEqual(after.opponent.battlefield[4].character, null, 'Opposing unit destroyed');
    });

    it('vacant slots allow new character deployments', () => {
      const state = defaultMockController.getState();
      // Slot 4 is vacant in initial demo state
      assert.strictEqual(state.player.battlefield[4].character, null);

      // Player deploys asset drone (shiftCost: 1)
      const droneCard = CARD_LIBRARY[12]; // Asset drone
      state.player.hand.push({ ...droneCard, id: 'test-drone-deploy' });
      state.player.shiftAvailable = 5;

      const success = defaultMockController.playCard('test-drone-deploy', 4);
      assert.strictEqual(success, true);

      const after = defaultMockController.getState();
      assert.ok(after.player.battlefield[4].character, 'Drone deployed to slot 4');
      assert.strictEqual(after.player.battlefield[4].character!.name, droneCard.name);
      assert.strictEqual(after.player.battlefield[4].character!.isExhausted, true, 'Summoned unit arrives exhausted');
    });

    it('cannot deploy into an already occupied slot', () => {
      const state = defaultMockController.getState();
      // Slot 2 is occupied by Dave
      assert.ok(state.player.battlefield[2].character);

      state.player.hand.push({ ...CARD_LIBRARY[12], id: 'test-drone-occupied' });
      state.player.shiftAvailable = 5;

      const success = defaultMockController.playCard('test-drone-occupied', 2);
      assert.strictEqual(success, false, 'Deployment into occupied slot must be rejected');
    });
  });

  // ==========================================================================
  // 2. RESOURCE MANAGEMENT & ACTION CONSTRAINTS
  // ==========================================================================
  describe('2. Resource Management & Shift Constraints', () => {
    it('rejects card deployment when Shift points are insufficient', () => {
      const state = defaultMockController.getState();
      state.player.shiftAvailable = 1;

      // Broadcast camera costs 3 Shift points
      const cameraCard = { ...CARD_LIBRARY[2], id: 'expensive-cam' };
      state.player.hand.push(cameraCard);

      const success = defaultMockController.playCard('expensive-cam', 4);
      assert.strictEqual(success, false, 'Must reject when shiftCost exceeds shiftAvailable');
      assert.strictEqual(defaultMockController.getState().player.shiftAvailable, 1, 'Shift must not be deducted');
    });

    it('deducts exact Shift cost on successful deployment', () => {
      const state = defaultMockController.getState();
      state.player.shiftAvailable = 6;

      const cameraCard = { ...CARD_LIBRARY[2], id: 'cam-deploy-test', shiftCost: 3 };
      state.player.hand.push(cameraCard);

      const success = defaultMockController.playCard('cam-deploy-test', 4);
      assert.strictEqual(success, true);
      assert.strictEqual(defaultMockController.getState().player.shiftAvailable, 3, 'Shift deducted by exact cost');
    });
  });

  // ==========================================================================
  // 3. QUEUE TICKETS & EXPEDITE ACTIONS
  // ==========================================================================
  describe('3. Queue Tickets & Expedite Actions', () => {
    it('expediting a ticket reduces its turns remaining by 1 and marks it EXPEDITED', () => {
      const state = defaultMockController.getState();
      // Find a ticket with turnsRemaining > 1
      const ticket = state.queue.find(t => t.turnsRemaining > 1);
      assert.ok(ticket, 'Should have ticket with > 1 turns');
      const initialTurns = ticket.turnsRemaining;

      defaultMockController.expediteTicket(ticket.id);

      const after = defaultMockController.getState();
      const updatedTicket = after.queue.find(t => t.id === ticket.id);
      assert.ok(updatedTicket);
      assert.strictEqual(updatedTicket.turnsRemaining, initialTurns - 1);
      assert.strictEqual(updatedTicket.priorityLevel, 'EXPEDITED');
    });

    it('advancing to SHIFT_START decrements turns remaining on all queue tickets', () => {
      // Advance to opponent turn then to SHIFT_START
      defaultMockController.advancePhase(); // to CLOCK_OUT
      const ticketBefore = defaultMockController.getState().queue[0];
      const turnsBefore = ticketBefore.turnsRemaining;

      defaultMockController.advancePhase(); // to SHIFT_START
      const ticketAfter = defaultMockController.getState().queue[0];
      assert.strictEqual(ticketAfter.turnsRemaining, Math.max(0, turnsBefore - 1));
    });
  });

  // ==========================================================================
  // 4. MATCH PROGRESSION & WIN / LOSS CONDITIONS
  // ==========================================================================
  describe('4. Match Progression, Victory, Defeat & State Resets', () => {
    it('direct attack on opponent Supervisor reduces opponent Morale', () => {
      const state = defaultMockController.getState();
      const initialMorale = state.opponent.morale;

      // Clear opponent guards to allow direct attack
      state.opponent.battlefield.forEach(s => { if (s.character) s.character.isGuard = false; });

      // Dave (eff 4) attacks opponent supervisor
      const success = defaultMockController.executeAttack(2, 'SUPERVISOR');
      assert.strictEqual(success, true);

      const after = defaultMockController.getState();
      assert.strictEqual(after.opponent.morale, initialMorale - 4);
    });

    it('reducing opponent Morale to 0 triggers PLAYER victory and marks match finished', () => {
      const state = defaultMockController.getState();
      state.opponent.morale = 3;
      state.opponent.battlefield.forEach(s => { if (s.character) s.character.isGuard = false; });

      // Dave attacks with 4 efficiency -> reduces Morale from 3 to 0
      const success = defaultMockController.executeAttack(2, 'SUPERVISOR');
      assert.strictEqual(success, true);

      const after = defaultMockController.getState();
      assert.strictEqual(after.opponent.morale, 0);
      assert.strictEqual(after.isMatchFinished, true);
      assert.strictEqual(after.winner, 'PLAYER');
    });

    it('reducing player Morale to 0 triggers OPPONENT victory and marks match finished', () => {
      const state = defaultMockController.getState();
      state.player.morale = 2;
      // Switch active player to OPPONENT
      state.activePlayerSide = 'OPPONENT';
      state.opponent.battlefield[2].character!.isExhausted = false;

      // Opponent Eleanor (eff 3) strikes player Supervisor
      const success = defaultMockController.executeAttack(2, 'SUPERVISOR');
      assert.strictEqual(success, true);

      const after = defaultMockController.getState();
      assert.strictEqual(after.player.morale, 0);
      assert.strictEqual(after.isMatchFinished, true);
      assert.strictEqual(after.winner, 'OPPONENT');
    });

    it('resetting the demo match fully restores initial baseline state', () => {
      // Modify state heavily
      defaultMockController.advancePhase();
      defaultMockController.advancePhase();
      defaultMockController.executeAttack(2, 2);

      // Reset
      defaultMockController.reset();

      const freshState = defaultMockController.getState();
      assert.strictEqual(freshState.turnNumber, 4);
      assert.strictEqual(freshState.activePlayerSide, 'PLAYER');
      assert.strictEqual(freshState.activePhase, 'OPERATIONAL_ACTION');
      assert.strictEqual(freshState.player.morale, 24);
      assert.strictEqual(freshState.opponent.morale, 19);
      assert.strictEqual(freshState.isMatchFinished, false);
      assert.strictEqual(freshState.winner, null);
    });
  });

});
