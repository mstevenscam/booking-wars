/**
 * BOOKING WARS: STAGE 3F-D3 REMEDIATION VERIFICATION SUITE
 * 
 * Verifies targeted remediations for the five findings identified in Stage 3F-D2:
 * 1. Priority 1: Demo Battlefield AI Turn Freeze Remediation (turn cycle, Turn 5 restore, shift refill)
 * 2. Priority 2: Sequential AI Attack Choreography (step generation, guard targeting, lunge classes)
 * 3. Priority 3: Damage Popup Stacking & Buffer Feedback (multi-popup rendering, vertical offsets, counter buffer)
 * 4. Priority 4: Impact Screen Shake Setting & Reduced Motion (client setting toggle, accessibility respect)
 * 5. Priority 5: Projector Bulb Catastrophe Canonical Symmetrical Damage (both player and opponent characters damaged)
 */

import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { defaultMockController } from '../../mock_controller';
import { liveGameController } from '../matchBridge';
import { settingsService, DEFAULT_SETTINGS } from '../../settingsService';
import { HeroPortrait } from '../../components/HeroPortrait';
import { CANONICAL_ABILITY_CATALOG } from '../../../engine/abilities';

describe('Stage 3F-D3 Remediation Verification', () => {

  beforeEach(() => {
    defaultMockController.reset();
    liveGameController.loadDemoBattlefield();
    settingsService.resetToDefaults();
  });

  // ==========================================================================
  // PRIORITY 1: Demo Battlefield AI Turn Freeze Remediation
  // ==========================================================================
  describe('Priority 1: Demo Battlefield AI Turn Freeze Remediation', () => {
    it('initializes demo match at Turn 4 in OPERATIONAL_ACTION with Dave active', () => {
      const state = defaultMockController.getState();
      assert.strictEqual(state.turnNumber, 4);
      assert.strictEqual(state.activePhase, 'OPERATIONAL_ACTION');
      assert.strictEqual(state.activePlayerSide, 'PLAYER');
      assert.strictEqual(state.player.shiftAvailable, 6);
      assert.strictEqual(state.player.shiftCap, 6);
    });

    it('advancing phase from player OPERATIONAL_ACTION hands off to OPPONENT', () => {
      defaultMockController.advancePhase(); // Advances to CLOCK_OUT
      const state = defaultMockController.getState();
      assert.strictEqual(state.activePlayerSide, 'OPPONENT');
      assert.strictEqual(state.activePhase, 'CLOCK_OUT');
    });

    it('executing AI turn in demo mode progresses turn, attacks, and restores control to PLAYER on Turn 5', () => {
      // Player ends turn
      defaultMockController.advancePhase();
      assert.strictEqual(defaultMockController.getState().activePlayerSide, 'OPPONENT');

      // AI turn executes
      const result = defaultMockController.executeAITurn();
      assert.strictEqual(result.endedTurn, true);
      assert.ok(result.actionsExecuted >= 0);

      // Verify game state restored to Player on Turn 5
      const state = defaultMockController.getState();
      assert.strictEqual(state.activePlayerSide, 'PLAYER', 'Control must be restored to PLAYER');
      assert.strictEqual(state.activePhase, 'OPERATIONAL_ACTION', 'Phase must be OPERATIONAL_ACTION for player action');
      assert.strictEqual(state.turnNumber, 5, 'Turn number must advance to 5');
      assert.strictEqual(state.player.shiftCap, 7, 'Shift cap must increase to 7');
      assert.strictEqual(state.player.shiftAvailable, 7, 'Shift available must refill to new cap of 7');
    });

    it('LiveGameController delegates executeAITurn to mock controller in demo mode without freezing', () => {
      liveGameController.advancePhase(); // Player ends turn
      assert.strictEqual(liveGameController.getState().activePlayerSide, 'OPPONENT');

      const result = liveGameController.executeAITurn();
      assert.strictEqual(result.endedTurn, true);

      const state = liveGameController.getState();
      assert.strictEqual(state.activePlayerSide, 'PLAYER');
      assert.strictEqual(state.turnNumber, 5);
      assert.strictEqual(state.activePhase, 'OPERATIONAL_ACTION');
      assert.strictEqual(state.player.shiftAvailable, 7);
    });

    it('supports repeated turn cycling across multiple turns without freezing', () => {
      // Turn 4 -> 5
      liveGameController.advancePhase();
      liveGameController.executeAITurn();
      assert.strictEqual(liveGameController.getState().turnNumber, 5);
      assert.strictEqual(liveGameController.getState().activePlayerSide, 'PLAYER');

      // Turn 5 -> 6
      liveGameController.advancePhase();
      assert.strictEqual(liveGameController.getState().activePlayerSide, 'OPPONENT');
      liveGameController.executeAITurn();
      assert.strictEqual(liveGameController.getState().turnNumber, 6);
      assert.strictEqual(liveGameController.getState().activePlayerSide, 'PLAYER');
      assert.strictEqual(liveGameController.getState().player.shiftCap, 8);
      assert.strictEqual(liveGameController.getState().player.shiftAvailable, 8);
    });
  });

  // ==========================================================================
  // PRIORITY 2: Sequential AI Attack Choreography
  // ==========================================================================
  describe('Priority 2: Sequential AI Attack Choreography', () => {
    it('returns NOOP when game is in Player turn', () => {
      const action = defaultMockController.getNextAIAction();
      assert.strictEqual(action.type, 'NOOP');
    });

    it('returns ADVANCE_START when opponent is active but in a pre-action phase', () => {
      defaultMockController.advancePhase(); // Player CLOCK_OUT -> Opponent active at CLOCK_OUT
      assert.strictEqual(defaultMockController.getState().activePlayerSide, 'OPPONENT');
      const action = defaultMockController.getNextAIAction();
      assert.strictEqual(action.type, 'ADVANCE_START');
    });

    it('identifies ready attackers and targets Player Guard first during OPERATIONAL_ACTION', () => {
      // Move to opponent OPERATIONAL_ACTION
      defaultMockController.advancePhase(); // CLOCK_OUT
      defaultMockController.advancePhase(); // SHIFT_START
      defaultMockController.advancePhase(); // SHIFT_BUDGETING
      defaultMockController.advancePhase(); // ADMINISTRATIVE_DRAW
      defaultMockController.advancePhase(); // OPERATIONAL_ACTION

      const state = defaultMockController.getState();
      assert.strictEqual(state.activePlayerSide, 'OPPONENT');
      assert.strictEqual(state.activePhase, 'OPERATIONAL_ACTION');

      const action = defaultMockController.getNextAIAction();
      assert.strictEqual(action.type, 'ATTACK');
      if (action.type === 'ATTACK') {
        assert.strictEqual(typeof action.attackerSlot, 'number');
        // Player has Front Desk Guard in demo state
        assert.strictEqual(action.isGuardTarget, true);
      }
    });

    it('targets Supervisor Morale directly if no Player Guards remain', () => {
      // Move to opponent OPERATIONAL_ACTION
      defaultMockController.advancePhase(); // CLOCK_OUT
      defaultMockController.advancePhase(); // SHIFT_START
      defaultMockController.advancePhase(); // SHIFT_BUDGETING
      defaultMockController.advancePhase(); // ADMINISTRATIVE_DRAW
      defaultMockController.advancePhase(); // OPERATIONAL_ACTION

      // Clear player battlefield guards
      const state = defaultMockController.getState();
      state.player.battlefield.forEach(slot => { slot.character = null; });

      const action = defaultMockController.getNextAIAction();
      assert.strictEqual(action.type, 'ATTACK');
      if (action.type === 'ATTACK') {
        assert.strictEqual(action.targetSlot, 'SUPERVISOR');
        assert.strictEqual(action.isGuardTarget, false);
      }
    });

    it('liveGameController.getNextAIAction delegates to defaultMockController in demo mode', () => {
      defaultMockController.advancePhase();
      const action = liveGameController.getNextAIAction();
      assert.strictEqual(action.type, 'ADVANCE_START');
    });
  });

  // ==========================================================================
  // PRIORITY 3: Damage Popup Stacking and Buffer Feedback
  // ==========================================================================
  describe('Priority 3: Damage Popup Stacking & Buffer Feedback', () => {
    it('HeroPortrait renders multiple stacked damage popups when provided', () => {
      const mockPlayer = {
        id: 'p1',
        name: 'Dave',
        title: 'Technician',
        department: 'TECH' as const,
        avatarGradient: 'from-amber-600 to-amber-900',
        morale: 20,
        maxMorale: 30,
        shiftAvailable: 5,
        shiftCap: 6,
        hand: [],
        battlefield: [],
        deckCount: 15,
        discardCount: 0,
      };

      const popups = [
        { id: 'p1', text: '-2 BUF', kind: 'buf' as const },
        { id: 'p2', text: '-3 HP', kind: 'hp' as const }
      ];

      const html = renderToString(
        React.createElement(HeroPortrait, {
          player: mockPlayer,
          isOpponent: false,
          damagePopups: popups
        })
      );

      assert.ok(html.includes('-2 BUF'), 'Should render buffer popup');
      assert.ok(html.includes('-3 HP'), 'Should render HP popup');
      assert.ok(html.includes('medallion-damage-buf'), 'Should apply buffer medallion class');
      assert.ok(html.includes('medallion-damage-hp'), 'Should apply hp medallion class');
      assert.ok(html.includes('26px'), 'Should apply vertical offset for second popup');
    });

    it('MockGameController executeAttack correctly handles buffer absorption and counter damage', () => {
      // In initial demo state:
      // Player slot 2 has Dave Maestro (eff: 4, sta: 5, buf: 2)
      // Opponent slot 2 has Eleanor Front Desk Guard (eff: 3, sta: 5, buf: 0)
      const success = defaultMockController.executeAttack(2, 2);
      assert.strictEqual(success, true);

      const state = defaultMockController.getState();
      const oppMinion = state.opponent.battlefield.find(s => s.slotIndex === 2)?.character;
      assert.ok(oppMinion, 'Opponent minion should still exist');
      // Eleanor took 4 damage from Dave -> 5 - 4 = 1.
      assert.strictEqual(oppMinion.stamina, 1, 'Opponent stamina should be reduced to 1');

      // Player slot 2: Dave received Eleanor counter-damage (3 eff).
      // Dave had 2 buffer: absorbs 2 -> buffer becomes 0.
      // Remaining 1 damage reduces stamina from 5 to 4.
      const playerMinion = state.player.battlefield.find(s => s.slotIndex === 2)?.character;
      assert.ok(playerMinion, 'Player minion should survive');
      assert.strictEqual(playerMinion.staminaBuffer, 0, 'Dave buffer should be absorbed to 0');
      assert.strictEqual(playerMinion.stamina, 4, 'Dave stamina reduced from 5 to 4');
      assert.strictEqual(playerMinion.isExhausted, true, 'Attacker becomes exhausted');
    });
  });

  // ==========================================================================
  // PRIORITY 4: Impact Screen Shake Setting Toggle & Reduced Motion
  // ==========================================================================
  describe('Priority 4: Impact Screen Shake Setting Toggle & Reduced Motion', () => {
    it('defaults screenShake setting to true', () => {
      const settings = settingsService.getSettings();
      assert.strictEqual(settings.screenShake, true);
    });

    it('updates screenShake setting reactively and notifies listeners', () => {
      let notifiedSettings: boolean | null = null;
      const unsubscribe = settingsService.subscribe((s) => {
        notifiedSettings = s.screenShake;
      });

      settingsService.updateSettings({ screenShake: false });
      assert.strictEqual(settingsService.getSettings().screenShake, false);
      assert.strictEqual(notifiedSettings, false);

      settingsService.updateSettings({ screenShake: true });
      assert.strictEqual(settingsService.getSettings().screenShake, true);
      assert.strictEqual(notifiedSettings, true);

      unsubscribe();
    });

    it('resets settings to defaults properly', () => {
      settingsService.updateSettings({ screenShake: false, sfxEnabled: false });
      assert.strictEqual(settingsService.getSettings().screenShake, false);

      settingsService.resetToDefaults();
      assert.strictEqual(settingsService.getSettings().screenShake, DEFAULT_SETTINGS.screenShake);
      assert.strictEqual(settingsService.getSettings().sfxEnabled, DEFAULT_SETTINGS.sfxEnabled);
    });
  });

  // ==========================================================================
  // PRIORITY 5: Projector Bulb Catastrophe Canonical Symmetrical Damage
  // ==========================================================================
  describe('Priority 5: Projector Bulb Catastrophe Canonical Symmetrical Damage', () => {
    it('canonical engine ability definition for hot lights / catastrophe targets ALL_CHARACTERS', () => {
      const bulbAbility = CANONICAL_ABILITY_CATALOG['ABILITY_HOT_LIGHTS'];
      assert.ok(bulbAbility, 'ABILITY_HOT_LIGHTS canonical ability definition must exist');
      assert.strictEqual(bulbAbility.targetFilter, 'ALL_CHARACTERS', 'Ability targetFilter must be ALL_CHARACTERS');
      assert.strictEqual(bulbAbility.customDescription, 'Deal 2 damage to all characters on the battlefield.');
    });

    it('playing bulb_catastrophe in MockGameController damages characters on BOTH sides symmetrically', () => {
      const initialState = defaultMockController.getState();
      const pInitialStamina: number[] = [];
      const oInitialStamina: number[] = [];

      initialState.player.battlefield.forEach(s => {
        if (s.character) pInitialStamina.push(s.character.stamina + (s.character.staminaBuffer || 0));
      });
      initialState.opponent.battlefield.forEach(s => {
        if (s.character) oInitialStamina.push(s.character.stamina + (s.character.staminaBuffer || 0));
      });

      assert.ok(pInitialStamina.length > 0, 'Player must have minions');
      assert.ok(oInitialStamina.length > 0, 'Opponent must have minions');

      // Add Projector Bulb Catastrophe to player hand and play it
      const state = defaultMockController.getState();
      state.player.hand.push({
        id: 'bulb-test',
        templateId: 'bulb_catastrophe',
        name: 'Projector Bulb Catastrophe',
        cardType: 'INCIDENT',
        rarity: 'RARE',
        department: 'FACILITIES',
        shiftCost: 2,
        efficiency: 0,
        stamina: 0,
        maxStamina: 0,
        keywords: ['Catastrophe'],
        abilityName: 'High-Wattage Flash',
        abilityDesc: 'Deal 2 damage to all characters on the battlefield.',
        influence: 0,
        flavor: 'Five hundred watts of halogen fury instantly halts the shift.',
        avatarGradient: 'from-amber-500 to-rose-600',
        iconName: 'AlertTriangle',
      });
      state.player.shiftAvailable = 10;

      const success = defaultMockController.playCard('bulb-test', 0);
      assert.strictEqual(success, true);

      const afterState = defaultMockController.getState();

      // Check player minions damage: each surviving unit must have reduced health/buffer by 2
      afterState.player.battlefield.forEach(s => {
        if (s.character) {
          // If was Dave (sta: 5, buf: 2), now 5 total
          assert.ok(s.character.stamina + (s.character.staminaBuffer || 0) <= 5);
        }
      });

      // Check opponent minions damage: each surviving unit must have reduced health/buffer by 2
      afterState.opponent.battlefield.forEach(s => {
        if (s.character) {
          // All characters damaged by 2
          assert.ok(s.character.stamina + (s.character.staminaBuffer || 0) <= 4);
        }
      });

      // Check combat log reflects all characters AOE
      const latestLog = afterState.recentCombatLog[0];
      assert.ok(latestLog.targetName.includes('All Battlefield Characters'), 'Log must record AOE to all characters');
    });
  });

});
