/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Phase 3C — Workstream C: AI Legacy Heuristic & Scoring Cleanup Tests
 */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import 'fake-indexeddb/auto';

import { ArchiveStorage } from '../storage.js';
import { CardArtworkManager } from '../cardArtworkManager.js';
import { CardCompatibilityValidator } from '../cardCompatibilityValidator.js';
import { CardBridge } from '../cardBridge.js';
import { createStandardComplianceRoster, validateRosterForMatch } from '../matchBridge.js';
import { AIDeckConstructionService } from '../aiDeckBuilder.js';
import {
  AI_DIFFICULTY_PROFILES,
  AIDifficulty,
  scorePolicyValue,
  scoreIncidentBenefit,
  getNextAIAction,
  executeAIOpponentTurn,
} from '../aiOpponent.js';
import { CANONICAL_ABILITY_CATALOG } from '../../../engine/abilities.js';
import { createInitialGameState, GameState, validateDeck } from '../../../engine/index.js';

const RETIRED_LEGACY_IDS = new Set([
  'dave_maestro', 'sarah_cable', 'broadcast_camera', 'marcus_audio', 'bulb_catastrophe',
  'gaffer_tape', 'emergency_override', 'freelance_grip', 'maya_warden', 'audit_intern',
  'prof_hendershot', 'senior_archivist', 'asset_tag_drone', 'coffee_spill', 'c_stand_forest',
  'admin_walkie_talkie', 'double_booked_studio', 'overdue_red_notice', 'assistant_booking_coord',
  'shotgun_boom_rig', 'lost_key_fob', 'red_bull_stash',
]);

function makeSet1EngineState(): GameState {
  const storage = new ArchiveStorage();
  const artwork = new CardArtworkManager(storage);
  const validator = new CardCompatibilityValidator(storage);
  const bridge = new CardBridge(storage, artwork, validator);
  const p1Deck = createStandardComplianceRoster(bridge);
  const p2Deck = createStandardComplianceRoster(bridge);
  const state = createInitialGameState({ p1Deck, p2Deck });
  state.status = 'ACTIVE';
  state.activePlayerId = 'p2';
  state.currentPhase = 'OPERATIONAL_ACTION';
  state.players.p2.currentShift = 10;
  state.players.p2.baseShiftCapacity = 10;
  return state;
}

describe('Phase 3C Workstream C — Ability-Driven AI Scoring & Legacy Cleanup', () => {
  test('1. Strict Audit (ABILITY_STRICT_AUDIT) scores based on opponent deployment opportunities, never as owner Shift bonus', () => {
    const state = makeSet1EngineState();
    const strictAuditAbility = CANONICAL_ABILITY_CATALOG.ABILITY_STRICT_AUDIT;

    const strictAuditPolicy = {
      instanceId: 'inst_strict_audit',
      cardDefId: 'bw-s1-024',
      cardType: 'POLICY',
      baseCost: 3,
      currentCost: 3,
      abilities: [strictAuditAbility],
    };

    // Few enemy units (plenty of open opponent slots -> high deployment tax value)
    state.players.p1.battlefield.forEach((s) => (s.card = undefined as any));
    const openBoardScore = scorePolicyValue(strictAuditPolicy, state);
    assert.strictEqual(openBoardScore, 5);

    // Nearly full opponent board (8+ units -> lower deployment tax value)
    for (let i = 0; i < 8; i++) {
      state.players.p1.battlefield[i] = {
        slotId: `slot_${i}`,
        canAttack: false,
        enteredTurn: 1,
        card: { instanceId: `e_${i}`, cardDefId: 'bw-s1-006', stamina: 2, health: 2, efficiency: 2 } as any,
      };
    }
    const fullBoardScore = scorePolicyValue(strictAuditPolicy, state);
    assert.strictEqual(fullBoardScore, 2);
    assert.ok(openBoardScore > fullBoardScore, 'Strict Audit must be valued higher when opponent has deployment room');
  });

  test('2. Executive Exemption (ABILITY_EXECUTIVE_EXEMPTION) evaluates based on owner Booking Queue state', () => {
    const state = makeSet1EngineState();
    const execAbility = CANONICAL_ABILITY_CATALOG.ABILITY_EXECUTIVE_EXEMPTION;

    const execIncident = {
      instanceId: 'inst_exec_inc',
      cardDefId: 'custom_exec_incident',
      cardType: 'INCIDENT',
      baseCost: 2,
      currentCost: 2,
      abilities: [execAbility],
    };

    // Empty p2 queue -> scoreIncidentBenefit returns 0 and getNextAIAction does not play it
    state.players.p2.queue = [];
    const emptyQueueScore = scoreIncidentBenefit(execIncident, state);
    assert.strictEqual(emptyQueueScore.score, 0);

    state.players.p2.hand = [execIncident as any];
    const idleAction = getNextAIAction(state, 'THESIS_DEFENCE');
    assert.notStrictEqual(idleAction.type, 'PLAY_INCIDENT');

    // Populated p2 queue -> scoreIncidentBenefit returns >= 5 and getNextAIAction selects PLAY_INCIDENT
    state.players.p2.queue = [
      {
        id: 'ticket_1',
        cardId: 'bw-s1-008',
        cardName: 'Prof Julian Vance',
        baseCost: 4,
        remainingTurns: 2,
        ownerId: 'p2',
      } as any,
    ];
    const populatedQueueScore = scoreIncidentBenefit(execIncident, state);
    assert.ok(populatedQueueScore.score >= 5, `Expected >= 5, got ${populatedQueueScore.score}`);

    const playAction = getNextAIAction(state, 'THESIS_DEFENCE');
    assert.strictEqual(playAction.type, 'PLAY_INCIDENT');
    assert.strictEqual((playAction as any).cardDefId, 'custom_exec_incident');

    // Policy form also scales with p2.queue
    assert.strictEqual(scorePolicyValue({ cardDefId: 'exec_pol', abilities: [execAbility] }, { ...state, players: { ...state.players, p2: { ...state.players.p2, queue: [] } } } as any), 1);
    assert.ok(scorePolicyValue({ cardDefId: 'exec_pol', abilities: [execAbility] }, state) >= 4);
  });

  test('3. Rabbit in a Hat (ABILITY_RABBIT_IN_A_HAT) scales with friendly board presence and spell-casting opportunities', () => {
    const state = makeSet1EngineState();
    const rabbitAbility = CANONICAL_ABILITY_CATALOG.ABILITY_RABBIT_IN_A_HAT;

    const rabbitPolicy = {
      instanceId: 'inst_rabbit',
      cardDefId: 'bw-s1-026',
      cardType: 'POLICY',
      baseCost: 3,
      currentCost: 3,
      abilities: [rabbitAbility],
    };

    // Empty board & no other spells in hand -> low value (1)
    state.players.p2.battlefield.forEach((s) => (s.card = undefined as any));
    state.players.p2.hand = [rabbitPolicy as any];
    const emptyScore = scorePolicyValue(rabbitPolicy, state);
    assert.strictEqual(emptyScore, 1);

    // 2+ friendly units & 2+ spells in hand -> high value (5)
    state.players.p2.battlefield[0] = {
      slotId: 'slot_0',
      canAttack: false,
      enteredTurn: 1,
      card: { instanceId: 'f_0', cardDefId: 'bw-s1-006', stamina: 2, health: 2, efficiency: 2 } as any,
    };
    state.players.p2.battlefield[1] = {
      slotId: 'slot_1',
      canAttack: false,
      enteredTurn: 1,
      card: { instanceId: 'f_1', cardDefId: 'bw-s1-007', stamina: 3, health: 3, efficiency: 2 } as any,
    };
    state.players.p2.hand = [
      rabbitPolicy as any,
      { instanceId: 'sp_1', cardDefId: 'bw-s1-017', cardType: 'INCIDENT', baseCost: 1, currentCost: 1 } as any,
      { instanceId: 'sp_2', cardDefId: 'bw-s1-018', cardType: 'INCIDENT', baseCost: 2, currentCost: 2 } as any,
    ];
    const synergyScore = scorePolicyValue(rabbitPolicy, state);
    assert.strictEqual(synergyScore, 5);

    // Sequence-optimizing AI replaces a low-value active policy with Rabbit in a Hat when board + spells exist
    state.players.p2.activePolicy = {
      instanceId: 'old_pol',
      cardDefId: 'weak_symmetrical_pol',
      cardType: 'POLICY',
      abilities: [{ effectType: 'BUFF_STAT', targetFilter: 'ALL_CHARACTERS' }],
    } as any;
    const action = getNextAIAction(state, 'DEPARTMENT_HEAD');
    assert.strictEqual(action.type, 'PLAY_POLICY');
    assert.strictEqual((action as any).cardDefId, 'bw-s1-026');
  });

  test('4. Imported cards with equivalent supported abilities receive ability-driven evaluation without legacy IDs', () => {
    const state = makeSet1EngineState();

    // Imported queue-disruption Incident (PENDING_QUEUE_TICKET)
    const importedQueueDisruptor = {
      instanceId: 'imp_q_inc',
      cardDefId: 'imp-custom-queue-disruptor',
      cardType: 'INCIDENT',
      baseCost: 2,
      currentCost: 2,
      abilities: [
        {
          abilityId: 'ABILITY_CUSTOM_DELAY',
          targetFilter: 'PENDING_QUEUE_TICKET',
          effectType: 'DISRUPT_QUEUE',
          primaryValue: 1,
        },
      ],
    };

    state.players.p1.queue = [];
    assert.strictEqual(scoreIncidentBenefit(importedQueueDisruptor, state).score, 0);

    state.players.p1.queue = [
      { id: 't_slow', remainingTurns: 3 } as any,
      { id: 't_fast', remainingTurns: 1 } as any,
    ];
    const qResult = scoreIncidentBenefit(importedQueueDisruptor, state);
    assert.ok(qResult.score > 0);
    assert.strictEqual(qResult.bestEnemyTargetId, 't_fast');

    // Imported Telephoto Zoom character gets center slot (slot 2) when positionalAwareness is enabled
    state.players.p2.battlefield.forEach((s) => (s.card = undefined as any));
    const importedCenterUnit = {
      instanceId: 'imp_center_1',
      cardDefId: 'imp-telephoto-unit',
      cardType: 'CHARACTER',
      baseCost: 2,
      currentCost: 2,
      efficiency: 2,
      stamina: 3,
      abilities: [CANONICAL_ABILITY_CATALOG.ABILITY_TELEPHOTO_ZOOM],
    };
    state.players.p2.hand = [importedCenterUnit as any];
    const deployAction = getNextAIAction(state, 'TECHNOLOGIST');
    assert.strictEqual(deployAction.type, 'PLAY_CARD');
    assert.strictEqual((deployAction as any).targetSlot, 2);
  });

  test('5. All six difficulty tiers execute cleanly on Official Set 1 rosters', () => {
    const difficulties = Object.keys(AI_DIFFICULTY_PROFILES) as AIDifficulty[];
    assert.strictEqual(difficulties.length, 6);

    for (const diff of difficulties) {
      const state = makeSet1EngineState();
      state.currentPhase = 'SHIFT_START';
      let ended = false;
      const mockController = {
        getEngineState: () => state,
        isLiveMatch: () => true,
        isEngineBacked: () => true,
        advancePhase: () => {
          if (state.currentPhase === 'SHIFT_START') {
            state.currentPhase = 'OPERATIONAL_ACTION';
          } else {
            state.currentPhase = 'CLOCK_OUT';
            ended = true;
          }
          return { success: true };
        },
        playCard: (instanceId: string, targetSlot: number) => {
          const idx = state.players.p2.hand.findIndex((c) => c.instanceId === instanceId);
          if (idx === -1) return false;
          const [card] = state.players.p2.hand.splice(idx, 1);
          if (card.cardType === 'CHARACTER' && state.players.p2.battlefield[targetSlot]) {
            state.players.p2.battlefield[targetSlot].card = card;
          } else if (card.cardType === 'POLICY') {
            state.players.p2.activePolicy = card;
          }
          return true;
        },
        executeAttack: () => false,
      };

      const res = executeAIOpponentTurn(mockController as any, diff);
      assert.ok(res.actionsExecuted >= 1, `Tier ${diff} failed to execute actions`);
      assert.strictEqual(ended, true, `Tier ${diff} failed to end turn`);
    }
  });

  test('6. AI deck construction builds a valid 30-card deck from Official Set 1 + active pool with 0 legacy cards', async () => {
    const storage = new ArchiveStorage();
    const artwork = new CardArtworkManager(storage);
    const validator = new CardCompatibilityValidator(storage);
    const bridge = new CardBridge(storage, artwork, validator);
    const service = new AIDeckConstructionService();

    const legacyIds = RETIRED_LEGACY_IDS;
    const catalog = await bridge.getUnifiedPlayableCatalog();
    const report = service.constructDeck(catalog, { difficulty: 'TECHNOLOGIST', prngSeed: 20261126 });

    assert.strictEqual(report.diagnostics.totalCards, 30, 'AI deck must contain 30 cards');
    assert.ok(report.deck, 'Expected report.deck to be defined');
    for (const entry of report.deck.cards) {
      assert.strictEqual(legacyIds.has(entry.cardId), false, `Legacy card ${entry.cardId} must not be selected by AI`);
    }
    const rosterValidation = await validateRosterForMatch(report.deck, bridge, storage);
    assert.strictEqual(rosterValidation.valid, true, `AI deck failed validateRosterForMatch: ${rosterValidation.errors.join(', ')}`);
  });
});
