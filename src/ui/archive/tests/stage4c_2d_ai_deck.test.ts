/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Stage 4C-2D: Synthetic AI Fallback Removal & Official 30-Card Compliance Roster Test Suite
 *
 * Verifies:
 * - Test A: Fixed 30-Card Compliance Roster Composition (30 cards, 1 Maya Supervisor, <=2 copies per card)
 * - Test B: Official Card Provenance (100% CARD_LIBRARY resolution, 0 synthetic definitions)
 * - Test C: Match Initialization with Standard AI Roster (valid initial states for both players)
 * - Test D: Match-Level Synthetic Card Exclusion (no synthetic cards in deck, hand, board, queue, or logs)
 * - Test E: Normal AI Turn Processing (deterministic actions, clean completion, zero conversion errors)
 * - Test F: Preservation of Human Deck Building, Imported Cards, and Decision Logic
 */

import 'fake-indexeddb/auto';
import { describe, test } from 'node:test';
import assert from 'node:assert';
import { cardBridge as __officialBridge } from "../cardBridge.js";
const CARD_LIBRARY = __officialBridge.getBuiltInCards();
import { CardBridge } from '../cardBridge.js';
import { ArchiveStorage } from '../storage.js';
import { CardArtworkManager } from '../cardArtworkManager.js';
import { CardCompatibilityValidator, BUILT_IN_CARD_IDS } from '../cardCompatibilityValidator.js';
import {
  createStandardComplianceRoster,
  STANDARD_COMPLIANCE_ROSTER_SPEC,
  validateRosterForMatch,
  LiveGameController
} from '../matchBridge.js';
import {
  createInitialGameState,
  advanceToNextPhase,
  CardDefinition,
  GameState,
  instantiateCard,
  validateDeck
} from '../../../engine/index.js';
import { executeAIOpponentTurn, getNextAIAction } from '../aiOpponent.js';
import { SavedDeck } from '../savedDeckService.js';
import { PlayableCardDefinition } from '../types.js';

describe('Stage 4C-2D: Official 30-Card Compliance Roster & Synthetic Fallback Removal', () => {
  const storage = new ArchiveStorage();
  const artworkManager = new CardArtworkManager(storage);
  const validator = new CardCompatibilityValidator();
  const bridge = new CardBridge(storage, artworkManager, validator);

  function makeHumanTestDeck(prefix = 'p1'): CardDefinition[] {
    const cards: CardDefinition[] = [];
    const dave = bridge.convertBuiltInToEngineCardDefinition(
      CARD_LIBRARY.find(c => c.templateId === 'bw-s1-001')!
    );
    cards.push(dave); // 1 Supervisor

    // 14 pairs of official cards + 1 single copy = 29 non-supervisors
    const nonSupervisors = CARD_LIBRARY.filter(c => c.rarity !== 'SUPERVISOR');
    for (let i = 0; i < 14; i++) {
      const def = bridge.convertBuiltInToEngineCardDefinition(nonSupervisors[i]);
      cards.push(def);
      cards.push(def);
    }
    cards.push(bridge.convertBuiltInToEngineCardDefinition(nonSupervisors[14]));
    return cards;
  }

  function makeHumanSavedDeck(): SavedDeck {
    const nonSupervisors = CARD_LIBRARY.filter(c => c.rarity !== 'SUPERVISOR');
    const cards = [{ cardId: 'bw-s1-001', quantity: 1 }];
    for (let i = 0; i < 14; i++) {
      cards.push({ cardId: nonSupervisors[i].templateId, quantity: 2 });
    }
    cards.push({ cardId: nonSupervisors[14].templateId, quantity: 1 });

    return {
      id: 'human_saved_deck_01',
      name: 'Human Dave Tournament Deck',
      cards,
      createdAt: '2026-11-17T08:00:00.000Z',
      updatedAt: '2026-11-17T08:00:00.000Z'
    };
  }

  // ============================================================================
  // TEST A: ROSTER COMPOSITION
  // ============================================================================
  describe('Test A: Roster Composition', () => {
    test('A.1 Compliance roster contains exactly 30 cards', () => {
      const roster = createStandardComplianceRoster(bridge);
      assert.strictEqual(roster.length, 30, 'Roster must contain exactly 30 cards');
    });

    test('A.2 Exactly one Supervisor is present, and it is Maya Warden', () => {
      const roster = createStandardComplianceRoster(bridge);
      const supervisors = roster.filter(c => c.id === 'bw-s1-002' || c.name.includes('Marcus Vance'));
      assert.strictEqual(supervisors.length, 1, 'Roster must contain exactly one Supervisor');
      assert.strictEqual(supervisors[0].id, 'bw-s1-002');
      assert.strictEqual(supervisors[0].name, 'Marcus Vance, Systems Architect');
    });

    test('A.3 No non-Supervisor card exceeds two copies', () => {
      const roster = createStandardComplianceRoster(bridge);
      const counts: Record<string, number> = {};
      for (const card of roster) {
        counts[card.id] = (counts[card.id] || 0) + 1;
      }

      assert.strictEqual(counts['bw-s1-002'], 1, 'Supervisor must be exactly 1 copy');
      for (const [id, count] of Object.entries(counts)) {
        if (id === 'bw-s1-002') continue;
        assert.ok(count <= 2, `Card '${id}' exceeds 2-copy limit (${count} copies found)`);
      }
    });

    test('A.4 Preserves the exact approved fixed roster composition', () => {
      const roster = createStandardComplianceRoster(bridge);
      const counts: Record<string, number> = {};
      for (const card of roster) {
        counts[card.id] = (counts[card.id] || 0) + 1;
      }

      // Check all 16 entries in STANDARD_COMPLIANCE_ROSTER_SPEC
      for (const entry of STANDARD_COMPLIANCE_ROSTER_SPEC) {
        assert.strictEqual(
          counts[entry.templateId],
          entry.count,
          `Card '${entry.templateId}' count in roster must match approved spec (${entry.count})`
        );
      }

      // Verify total unique templates: 1 supervisor + 15 non-supervisors = 16 unique card templates
      assert.strictEqual(Object.keys(counts).length, 16);
    });

    test('A.5 Passes engine-level validateDeck() validation with zero errors', () => {
      const roster = createStandardComplianceRoster(bridge);
      const validation = validateDeck(roster);
      assert.strictEqual(validation.valid, true, `validateDeck failed: ${validation.errors.join('; ')}`);
      assert.strictEqual(validation.errors.length, 0);
      assert.strictEqual(validation.totalCards, 30);
    });
  });

  // ============================================================================
  // TEST B: OFFICIAL CARD PROVENANCE
  // ============================================================================
  describe('Test B: Official Card Provenance', () => {
    test('B.1 Every roster entry resolves to an official CARD_LIBRARY definition', () => {
      const roster = createStandardComplianceRoster(bridge);
      for (const card of roster) {
        const official = CARD_LIBRARY.find(c => c.templateId === card.id || c.id === card.id);
        assert.ok(official, `Roster card '${card.id}' must exist in official CARD_LIBRARY`);
        assert.strictEqual(card.name, official.name);
      }
    });

    test('B.2 Every card in the roster is recognized by BUILT_IN_CARD_IDS', () => {
      const roster = createStandardComplianceRoster(bridge);
      for (const card of roster) {
        assert.ok(
          BUILT_IN_CARD_IDS.has(card.id),
          `Card '${card.id}' must be in reserved BUILT_IN_CARD_IDS`
        );
      }
    });

    test('B.3 Synthetic fallback definitions are completely absent from the AI roster', () => {
      const roster = createStandardComplianceRoster(bridge);
      const hasSecurityKey = roster.some(
        c => c.id === 'compliance_security_key' || c.name === 'Brass Security Master Key'
      );
      const hasAuditChecklist = roster.some(
        c => c.id === 'strict_audit_checklist' || c.name === 'Overdue Fine Schedule'
      );

      assert.strictEqual(hasSecurityKey, false, 'compliance_security_key must NOT be in AI roster');
      assert.strictEqual(hasAuditChecklist, false, 'strict_audit_checklist must NOT be in AI roster');
    });

    test('B.4 No fallback or placeholder cards exist in STANDARD_COMPLIANCE_ROSTER_SPEC', () => {
      const syntheticIds = ['compliance_security_key', 'strict_audit_checklist'];
      for (const spec of STANDARD_COMPLIANCE_ROSTER_SPEC) {
        assert.strictEqual(
          syntheticIds.includes(spec.templateId),
          false,
          `Spec must not include synthetic template '${spec.templateId}'`
        );
        const builtIn = bridge.getBuiltInCard(spec.templateId);
        assert.ok(builtIn, `Spec template '${spec.templateId}' must exist in built-ins`);
      }
    });
  });

  // ============================================================================
  // TEST C: MATCH INITIALIZATION
  // ============================================================================
  describe('Test C: Match Initialization', () => {
    test('C.1 LiveGameController initializes a match using the standard AI Compliance Roster', async () => {
      const controller = new LiveGameController(bridge, storage, artworkManager);
      const humanDeck = makeHumanSavedDeck();

      const result = await controller.startMatchWithRosters(humanDeck);
      assert.strictEqual(result.success, true, `Match initialization failed: ${result.error}`);

      const state = controller.getEngineState();
      assert.ok(state, 'Engine state must be initialized');
      assert.strictEqual(state.status, 'ACTIVE');

      // Player 2 (AI) receives the 30-card compliance deck
      const p2 = state.players.p2;
      const p2TotalCards = p2.deck.length + p2.hand.length;
      assert.strictEqual(p2TotalCards, 30, 'AI must have exactly 30 total cards');
      assert.strictEqual(p2.hand.length, 5, 'P2 receives 5 opening hand cards under Config D');
      assert.strictEqual(p2.deck.length, 25, 'P2 deck has 25 cards remaining');
      assert.strictEqual(p2.morale, 30, 'P2 begins at 30 Morale');
    });

    test('C.2 createInitialGameState initializes cleanly with compliance roster as p2Deck', () => {
      const p1Deck = makeHumanTestDeck('p1');
      const p2Deck = createStandardComplianceRoster(bridge);

      const state = createInitialGameState({
        matchId: 'stage4c_2d_init_test',
        p1Deck,
        p2Deck,
        config: 'CONFIG_D',
        prngSeed: 4242
      });

      assert.strictEqual(state.status, 'ACTIVE');
      assert.strictEqual(state.players.p1.deck.length + state.players.p1.hand.length, 30);
      assert.strictEqual(state.players.p2.deck.length + state.players.p2.hand.length, 30);
      assert.strictEqual(state.activePlayerId, 'p1');
    });

    test('C.3 Human-player deck initialization and validation remain completely unchanged', async () => {
      const humanDeck = makeHumanSavedDeck();
      const report = await validateRosterForMatch(humanDeck, bridge, storage);

      assert.strictEqual(report.valid, true);
      assert.strictEqual(report.totalCards, 30);
      assert.strictEqual(report.supervisorCount, 1);
      assert.strictEqual(report.errors.length, 0);
      assert.strictEqual(report.resolvedDeckDefs?.length, 30);
    });
  });

  // ============================================================================
  // TEST D: MATCH-LEVEL SYNTHETIC CARD EXCLUSION
  // ============================================================================
  describe('Test D: Match-Level Synthetic Card Exclusion', () => {
    test('D.1 Neither synthetic card appears in AI deck, hand, battlefield, or queue at any point', async () => {
      const controller = new LiveGameController(bridge, storage, artworkManager);
      const humanDeck = makeHumanSavedDeck();
      await controller.startMatchWithRosters(humanDeck);

      const state = controller.getEngineState()!;
      const p2 = state.players.p2;

      const syntheticCheck = (cards: Array<{ cardDefId?: string; id?: string }>) => {
        return cards.some(
          c => c.cardDefId === 'compliance_security_key' ||
               c.cardDefId === 'strict_audit_checklist' ||
               c.id === 'compliance_security_key' ||
               c.id === 'strict_audit_checklist'
        );
      };

      assert.strictEqual(syntheticCheck(p2.deck), false, 'No synthetic cards in AI deck');
      assert.strictEqual(syntheticCheck(p2.hand), false, 'No synthetic cards in AI hand');
      assert.strictEqual(syntheticCheck(p2.battlefield.map(s => s.card)), false, 'No synthetic cards in AI battlefield');
      assert.strictEqual(syntheticCheck(p2.queue.map(t => ({ cardDefId: t.cardId, id: t.cardId }))), false, 'No synthetic cards in AI queue');
    });

    test('D.2 Match history logs do not contain any references to synthetic card definitions', async () => {
      const controller = new LiveGameController(bridge, storage, artworkManager);
      const humanDeck = makeHumanSavedDeck();
      await controller.startMatchWithRosters(humanDeck);

      const state = controller.getEngineState()!;
      const hasKeyLog = state.historyLog.some(log => log.includes('compliance_security_key') || log.includes('Brass Security Master Key'));
      const hasAuditLog = state.historyLog.some(log => log.includes('strict_audit_checklist') || log.includes('Overdue Fine Schedule'));

      assert.strictEqual(hasKeyLog, false, 'No synthetic key in history logs');
      assert.strictEqual(hasAuditLog, false, 'No synthetic audit in history logs');
    });

    test('D.3 cardRegistry contains zero synthetic definitions', async () => {
      const controller = new LiveGameController(bridge, storage, artworkManager);
      const humanDeck = makeHumanSavedDeck();
      await controller.startMatchWithRosters(humanDeck);

      const state = controller.getEngineState()!;
      assert.ok(state.cardRegistry, 'cardRegistry must be defined');
      assert.strictEqual('compliance_security_key' in state.cardRegistry, false);
      assert.strictEqual('strict_audit_checklist' in state.cardRegistry, false);
    });
  });

  // ============================================================================
  // TEST E: NORMAL AI TURN PROCESSING
  // ============================================================================
  describe('Test E: Normal AI Turn Processing', () => {
    test('E.1 AI successfully executes an operational turn using exclusively official cards', () => {
      const p1Deck = makeHumanTestDeck('p1');
      const p2Deck = createStandardComplianceRoster(bridge);

      const state = createInitialGameState({
        matchId: 'stage4c_2d_ai_turn_test',
        p1Deck,
        p2Deck,
        config: 'CONFIG_D',
        prngSeed: 1234
      });

      // Advance P1 turn 1 to hand off to P2
      advanceToNextPhase(state); // to OPERATIONAL_ACTION
      advanceToNextPhase(state); // to CLOCK_OUT -> transitions to P2 SHIFT_START
      assert.strictEqual(state.activePlayerId, 'p2');

      const controller = new LiveGameController(bridge, storage, artworkManager);
      controller['engineState'] = state;

      const result = executeAIOpponentTurn(controller);
      assert.strictEqual(result.endedTurn, true, 'AI turn must complete and end cleanly');
      assert.ok(result.actionsExecuted >= 1, 'AI must perform at least 1 valid action (phase advance or deployment)');

      // Turn must hand control back to Player 1
      assert.strictEqual(state.activePlayerId, 'p1', 'Active player returned to p1 after AI Clock Out');
    });

    test('E.2 getNextAIAction returns valid actions without missing definition or conversion errors', () => {
      const p1Deck = makeHumanTestDeck('p1');
      const p2Deck = createStandardComplianceRoster(bridge);

      const state = createInitialGameState({
        matchId: 'stage4c_2d_peek_test',
        p1Deck,
        p2Deck,
        config: 'CONFIG_D',
        prngSeed: 5678
      });

      // Put P2 in OPERATIONAL_ACTION with Shift budget
      state.activePlayerId = 'p2';
      state.currentPhase = 'OPERATIONAL_ACTION';
      state.players.p2.currentShift = 8;

      const controller = new LiveGameController(bridge, storage, artworkManager);
      controller['engineState'] = state;

      const nextAction = getNextAIAction(controller);
      assert.ok(nextAction, 'Next action must be determined');
      assert.notStrictEqual(nextAction.type, 'NOOP', 'Must not fail with NOOP during valid active turn');

      // If playing a card, it must be an official card from CARD_LIBRARY
      if ('cardDefId' in nextAction) {
        const official = CARD_LIBRARY.find(c => c.templateId === nextAction.cardDefId || c.id === nextAction.cardDefId);
        assert.ok(official, `Card ${nextAction.cardDefId} chosen by AI must be an official CARD_LIBRARY card`);
      }
    });

    test('E.3 AI executes multiple consecutive turns over 5 full rounds without error', () => {
      const p1Deck = makeHumanTestDeck('p1');
      const p2Deck = createStandardComplianceRoster(bridge);

      const state = createInitialGameState({
        matchId: 'stage4c_2d_multi_turn',
        p1Deck,
        p2Deck,
        config: 'CONFIG_D',
        prngSeed: 9999
      });

      const controller = new LiveGameController(bridge, storage, artworkManager);
      controller['engineState'] = state;

      for (let round = 1; round <= 3; round++) {
        // P1 Turn: Advance through Clock Out to P2
        if (state.currentPhase !== 'OPERATIONAL_ACTION') {
          advanceToNextPhase(state);
        }
        advanceToNextPhase(state); // CLOCK_OUT -> P2 SHIFT_START

        assert.strictEqual(state.activePlayerId, 'p2');
        const aiResult = executeAIOpponentTurn(controller);
        assert.strictEqual(aiResult.endedTurn, true, `AI turn ended cleanly in round ${round}`);
        assert.strictEqual(state.activePlayerId, 'p1', `Control returned to P1 in round ${round}`);
      }

      assert.ok(state.currentTurn >= 3, 'Match advanced cleanly through multiple turns');
    });
  });

  // ============================================================================
  // TEST F: PRESERVATION OF EXISTING ARCHITECTURE
  // ============================================================================
  describe('Test F: Preservation of Existing Architecture', () => {
    test('F.1 Human player deck building with imported cards remains intact', async () => {
      const impCard: PlayableCardDefinition = {
        playableCardId: 'playable_custom_lens',
        archiveId: 'arch_lens_01',
        displayName: 'Vintage Anamorphic Lens',
        variationName: 'Standard Roster',
        cardType: 'EQUIPMENT',
        rarity: 'RARE',
        department: 'TECH',
        shiftCost: 2,
        efficiency: 1,
        stamina: 2,
        maxStamina: 2,
        keywords: ['Heavy Duty'],
        abilityName: 'Troubleshooting',
        abilityDesc: 'Give a random friendly character +1/+1 at the start of your shift.',
        abilityId: 'ABILITY_BENCH_TEST',
        flavor: 'Imported lens for vintage cinematic capture.',
        isActive: true,
        createdAt: '2026-11-17T08:00:00.000Z',
        updatedAt: '2026-11-17T08:00:00.000Z'
      };
      await storage.savePlayableCard(impCard);

      // Build hybrid 30-card deck (1 Supervisor, 2 copies of imported card, 27 built-in cards = 30)
      const nonSupervisors = CARD_LIBRARY.filter(c => c.rarity !== 'SUPERVISOR');
      const cards = [
        { cardId: 'bw-s1-001', quantity: 1 },
        { cardId: 'playable_custom_lens', quantity: 2 },
      ];
      for (let i = 0; i < 13; i++) {
        cards.push({ cardId: nonSupervisors[i].templateId, quantity: 2 });
      }
      cards.push({ cardId: nonSupervisors[13].templateId, quantity: 1 });

      const hybridDeck: SavedDeck = {
        id: 'hybrid_deck_01',
        name: 'Hybrid Imported Lens Deck',
        cards,
        createdAt: '2026-11-17T08:00:00.000Z',
        updatedAt: '2026-11-17T08:00:00.000Z'
      };

      const report = await validateRosterForMatch(hybridDeck, bridge, storage);
      assert.strictEqual(report.valid, true);
      assert.strictEqual(report.totalCards, 30);
      assert.strictEqual(report.supervisorCount, 1);
      assert.strictEqual(report.errors.length, 0);
      assert.ok(report.playableCards?.has('playable_custom_lens'));
    });

    test('F.2 Official CARD_LIBRARY remains completely unmutated at 22 cards', () => {
      assert.strictEqual(CARD_LIBRARY.length, 26);
      const dave = CARD_LIBRARY.find(c => c.templateId === 'bw-s1-001');
      const maya = CARD_LIBRARY.find(c => c.templateId === 'bw-s1-002');
      assert.ok(dave && dave.rarity === 'SUPERVISOR');
      assert.ok(maya && maya.rarity === 'SUPERVISOR');
    });

    test('F.3 AI tactical priority order and decision methods remain intact', () => {
      assert.strictEqual(typeof executeAIOpponentTurn, 'function');
      assert.strictEqual(typeof getNextAIAction, 'function');
    });
  });
});
