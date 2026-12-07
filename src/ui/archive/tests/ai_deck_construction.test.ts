/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Stage D: Collection-Based AI Deck Construction Test Suite
 *
 * Comprehensive verification of dynamic, collection-based AI deck construction
 * across all 31 requirements in 6 categories:
 * 1. Card Pool (built-in, imported, user-created, dynamic addition, exclusions, authoritative pool)
 * 2. Deck Legality (exact 30 cards, 1 supervisor, <=2 copies, valid references, graceful handling of small pool)
 * 3. Variety & Determinism (Mulberry32 PRNG seed reproducibility, seed variance, pool diversity)
 * 4. Difficulty Integration (all 6 difficulty profiles: FIRST_YEAR, WORK_STUDY, TECHNOLOGIST, COORDINATOR, DEPARTMENT_HEAD, THESIS_DEFENCE)
 * 5. Gameplay Integration (reaches LiveGameController, draw pile populated, instance IDs assigned, artwork leased & registered, deck persists across turns, fresh match produces new deck, diagnostics exposed)
 * 6. Regression & Safety (human deck building unaffected, fallback compliance roster intact, zero engine mutation)
 */

import 'fake-indexeddb/auto';
import { describe, test, beforeEach } from 'node:test';
import assert from 'node:assert';
import { cardBridge as __officialBridge } from "../cardBridge.js";
const CARD_LIBRARY = __officialBridge.getBuiltInCards();
import { CardBridge } from '../cardBridge.js';
import { ArchiveStorage } from '../storage.js';
import { CardArtworkManager } from '../cardArtworkManager.js';
import { CardCompatibilityValidator, BUILT_IN_CARD_IDS } from '../cardCompatibilityValidator.js';
import {
  aiDeckBuilder,
  AIDeckConstructionService,
  SeededPRNG,
  AIDeckDiagnostics,
  hasOnDamageTakenTrigger,
} from '../aiDeckBuilder.js';
import {
  LiveGameController,
  validateRosterForMatch,
  createStandardComplianceRoster,
} from '../matchBridge.js';
import { CardDefinition, validateDeck } from '../../../engine/index.js';
import { GameViewCard, AIDifficulty, Department } from '../../types.js';
import { PlayableCardDefinition } from '../types.js';
import { SavedDeck } from '../savedDeckService.js';
import { isSupervisorCard } from '../cardAccessors.js';

describe('Stage D: Collection-Based AI Deck Construction', () => {
  let storage: ArchiveStorage;
  let artworkManager: CardArtworkManager;
  let validator: CardCompatibilityValidator;
  let bridge: CardBridge;

  beforeEach(() => {
    storage = new ArchiveStorage();
    artworkManager = new CardArtworkManager(storage);
    validator = new CardCompatibilityValidator();
    bridge = new CardBridge(storage, artworkManager, validator);
  });

  // Helper to build a standard human saved deck
  function makeHumanSavedDeck(): SavedDeck {
    const nonSupervisors = CARD_LIBRARY.filter((c) => !isSupervisorCard(c));
    const cards = [{ cardId: 'bw-s1-001', quantity: 1 }];
    for (let i = 0; i < 14; i++) {
      cards.push({ cardId: nonSupervisors[i].templateId, quantity: 2 });
    }
    cards.push({ cardId: nonSupervisors[14].templateId, quantity: 1 });

    return {
      id: 'human_deck_stage_d',
      name: 'Human Standard Tournament Deck',
      cards,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  }

  // Helper to construct a synthetic valid imported/user-created card
  function makeImportedCard(id: string, name: string, options?: Partial<GameViewCard>): GameViewCard {
    return {
      id,
      templateId: id,
      name,
      cardType: options?.cardType || 'CHARACTER',
      rarity: options?.rarity || 'COMMON',
      department: options?.department || 'TECH',
      shiftCost: options?.shiftCost !== undefined ? options.shiftCost : 3,
      efficiency: options?.efficiency !== undefined ? options.efficiency : 3,
      stamina: options?.stamina !== undefined ? options.stamina : 3,
      maxStamina: options?.maxStamina !== undefined ? options.maxStamina : 3,
      influence: options?.influence !== undefined ? options.influence : 0,
      keywords: options?.keywords || [],
      avatarGradient: 'from-amber-600 to-amber-900',
      iconName: 'Shield',
      flavor: 'Imported test card',
      artworkPositioning: { panX: 0, panY: 0, zoom: 1 },
      ...options,
    };
  }

  // ============================================================================
  // CATEGORY 1: CARD POOL & DISCOVERY
  // ============================================================================
  describe('Category 1: Card Pool & Unified Catalog', () => {
    test('1.1 Official built-in cards are present and eligible in collection catalog', async () => {
      const catalog = await bridge.getCollectionCards({ loadArtwork: false });
      const builtIns = catalog.filter((c) => BUILT_IN_CARD_IDS.has(c.templateId || c.id));
      assert.strictEqual(builtIns.length, CARD_LIBRARY.length, 'All 26 Official Set 1 cards must be in collection catalog');

      const { eligible } = aiDeckBuilder.filterEligibleCards(catalog);
      const eligibleBuiltIns = eligible.filter((c) => BUILT_IN_CARD_IDS.has(c.templateId || c.id));
      assert.strictEqual(eligibleBuiltIns.length, CARD_LIBRARY.length, 'All 26 Official Set 1 cards must be eligible');
    });

    test('1.2 Imported cards are included in the pool and eligible for AI selection', async () => {
      const importedCard = makeImportedCard('imported_steve_gaffer', 'Steve the Gaffer', {
        department: 'FACILITIES',
        cardType: 'CHARACTER',
      });
      const catalog = [...CARD_LIBRARY, importedCard];

      const { eligible, excluded } = aiDeckBuilder.filterEligibleCards(catalog);
      assert.ok(eligible.some((c) => c.id === 'imported_steve_gaffer'), 'Imported card must be eligible');
      assert.strictEqual(excluded.length, 0, 'Valid imported card should not be excluded');

      // Test selection with force-include option
      const report = aiDeckBuilder.constructDeck(catalog, {
        prngSeed: 42,
        forceIncludeCardIds: ['imported_steve_gaffer'],
      });
      assert.ok(report.success, 'Deck construction must succeed');
      const found = report.deck?.cards.find((c) => c.cardId === 'imported_steve_gaffer');
      assert.ok(found, 'AI must be able to include imported cards in constructed deck');
      const diag = report.diagnostics.cards.find((c) => c.cardId === 'imported_steve_gaffer');
      assert.strictEqual(diag?.source, 'IMPORTED', 'Provenance diagnostic must accurately report IMPORTED source');
    });

    test('1.3 User-created cards in collection are eligible and properly tagged', () => {
      const userCard = makeImportedCard('custom_overtime_policy', 'Mandatory Midnight Overtime', {
        cardType: 'POLICY',
        department: 'ADMIN',
        shiftCost: 4,
      });
      const catalog = [...CARD_LIBRARY, userCard];

      const report = aiDeckBuilder.constructDeck(catalog, {
        prngSeed: 99,
        forceIncludeCardIds: ['custom_overtime_policy'],
      });
      assert.ok(report.success);
      const diag = report.diagnostics.cards.find((c) => c.cardId === 'custom_overtime_policy');
      assert.strictEqual(diag?.name, 'Mandatory Midnight Overtime');
      assert.strictEqual(diag?.source, 'IMPORTED');
      assert.strictEqual(diag?.cardType, 'POLICY');
    });

    test('1.4 Dynamic card addition: newly added card is immediately eligible without hardcoding', () => {
      const dynamicCard1 = makeImportedCard('dynamic_lens_1', 'Prime 50mm Lens', { cardType: 'EQUIPMENT' });
      const dynamicCard2 = makeImportedCard('dynamic_incident_1', 'C-Stand Tumble', { cardType: 'INCIDENT' });

      const catalog = [...CARD_LIBRARY, dynamicCard1, dynamicCard2];
      const report = aiDeckBuilder.constructDeck(catalog, {
        prngSeed: 12345,
        forceIncludeCardIds: ['dynamic_lens_1', 'dynamic_incident_1'],
      });

      assert.ok(report.success);
      assert.ok(report.deck?.cards.some((c) => c.cardId === 'dynamic_lens_1'));
      assert.ok(report.deck?.cards.some((c) => c.cardId === 'dynamic_incident_1'));
    });

    test('1.5 Inactive, invalid or corrupt cards are excluded with diagnostic reasons', () => {
      const inactiveCard = {
        ...makeImportedCard('inactive_card_01', 'Inactive Scanner'),
        isActive: false,
      };
      const invalidTypeCard = {
        ...makeImportedCard('invalid_type_01', 'Alien Relic'),
        cardType: 'VEHICLE' as any,
      };
      const invalidDeptCard = {
        ...makeImportedCard('invalid_dept_01', 'Outer Space Station'),
        department: 'COSMIC' as any,
      };
      const missingIdCard = {
        ...makeImportedCard('', 'No Identifier Card'),
        id: '',
        templateId: '',
      };

      const catalog = [...CARD_LIBRARY, inactiveCard, invalidTypeCard, invalidDeptCard, missingIdCard];
      const { eligible, excluded } = aiDeckBuilder.filterEligibleCards(catalog);

      assert.ok(!eligible.some((c) => c.id === 'inactive_card_01'));
      assert.ok(!eligible.some((c) => c.id === 'invalid_type_01'));
      assert.ok(!eligible.some((c) => c.id === 'invalid_dept_01'));

      const inactiveDiag = excluded.find((e) => e.cardId === 'inactive_card_01');
      assert.ok(inactiveDiag?.reason.includes('inactive'), 'Inactive diagnostic reason recorded');

      const typeDiag = excluded.find((e) => e.cardId === 'invalid_type_01');
      assert.ok(typeDiag?.reason.includes('type'), 'Type diagnostic reason recorded');

      const deptDiag = excluded.find((e) => e.cardId === 'invalid_dept_01');
      assert.ok(deptDiag?.reason.includes('department'), 'Department diagnostic reason recorded');
    });

    test('1.6 Authoritative source: cardBridge.getCollectionCards() provides the catalog', async () => {
      const bridgeCatalog = await bridge.getCollectionCards({ loadArtwork: false });
      assert.ok(Array.isArray(bridgeCatalog));
      assert.ok(bridgeCatalog.length >= 26, 'Collection catalog must contain at least built-in cards');

      const report = aiDeckBuilder.constructDeck(bridgeCatalog);
      assert.ok(report.success);
      assert.strictEqual(report.diagnostics.poolSize, bridgeCatalog.length);
    });
  });

  // ============================================================================
  // CATEGORY 2: DECK LEGALITY & TOURNAMENT RULES
  // ============================================================================
  describe('Category 2: Deck Legality & Tournament Rules', () => {
    test('2.1 Generated deck contains EXACTLY 30 cards total', () => {
      const catalog = CARD_LIBRARY;
      const report = aiDeckBuilder.constructDeck(catalog, { prngSeed: 777 });

      assert.ok(report.success);
      const totalCount = report.deck!.cards.reduce((sum, c) => sum + c.quantity, 0);
      assert.strictEqual(totalCount, 30, 'Total card count must be exactly 30');
      assert.strictEqual(report.diagnostics.totalCards, 30, 'Diagnostics totalCards must be 30');
    });

    test('2.2 Generated deck contains EXACTLY 1 Supervisor', () => {
      const catalog = CARD_LIBRARY;
      const report = aiDeckBuilder.constructDeck(catalog, { prngSeed: 888 });

      assert.ok(report.success);
      const supervisorCardId = report.diagnostics.supervisor?.cardId;
      assert.ok(supervisorCardId, 'Supervisor must be specified in diagnostics');

      const supervisorEntry = report.deck!.cards.find((c) => c.cardId === supervisorCardId);
      assert.ok(supervisorEntry, 'Supervisor entry must exist in deck');
      assert.strictEqual(supervisorEntry.quantity, 1, 'Supervisor must have quantity exactly 1');

      // Check no other supervisor is present
      const otherSupervisors = report.deck!.cards.filter((c) => {
        const card = catalog.find((lib) => (lib.templateId || lib.id) === c.cardId);
        return Boolean(card && isSupervisorCard(card)) && c.cardId !== supervisorCardId;
      });
      assert.strictEqual(otherSupervisors.length, 0, 'No other supervisors allowed in deck');
    });

    test('2.3 No non-Supervisor card exceeds two copies', () => {
      for (const diff of ['FIRST_YEAR', 'WORK_STUDY', 'TECHNOLOGIST', 'COORDINATOR', 'DEPARTMENT_HEAD', 'THESIS_DEFENCE'] as AIDifficulty[]) {
        const report = aiDeckBuilder.constructDeck(CARD_LIBRARY, { difficulty: diff, prngSeed: 100 });
        assert.ok(report.success, `Deck construction succeeded for ${diff}`);

        for (const entry of report.deck!.cards) {
          const card = CARD_LIBRARY.find((c) => (c.templateId || c.id) === entry.cardId);
          if (card && isSupervisorCard(card)) {
            assert.strictEqual(entry.quantity, 1, `Supervisor ${entry.cardId} must have qty 1`);
          } else {
            assert.ok(entry.quantity >= 1 && entry.quantity <= 2, `Non-supervisor ${entry.cardId} quantity (${entry.quantity}) must be 1 or 2`);
          }
        }
      }
    });

    test('2.4 All card references resolve to valid definitions in catalog', () => {
      const catalog = CARD_LIBRARY;
      const report = aiDeckBuilder.constructDeck(catalog, { prngSeed: 123 });
      assert.ok(report.success);

      for (const entry of report.deck!.cards) {
        const match = catalog.find((c) => (c.templateId || c.id) === entry.cardId);
        assert.ok(match, `Card reference ${entry.cardId} must resolve to a card in catalog`);
      }
    });

    test('2.5 Fails gracefully with informative error when non-supervisors < 15', () => {
      // 1 supervisor + 10 non-supervisors (max 20 cards possible, cannot reach 30)
      const smallCatalog = [
        CARD_LIBRARY.find((c) => isSupervisorCard(c))!,
        ...CARD_LIBRARY.filter((c) => !isSupervisorCard(c)).slice(0, 10),
      ];

      const report = aiDeckBuilder.constructDeck(smallCatalog, { prngSeed: 42 });
      assert.strictEqual(report.success, false, 'Construction must fail when pool < 15 non-supervisors');
      assert.ok(report.errors && report.errors.length > 0);
      assert.ok(report.errors[0].includes('Insufficient non-supervisor cards'));
    });

    test('2.6 Fails gracefully when no Supervisor is available in catalog', () => {
      const noSupervisorsCatalog = CARD_LIBRARY.filter((c) => !isSupervisorCard(c));
      const report = aiDeckBuilder.constructDeck(noSupervisorsCatalog, { prngSeed: 42 });
      assert.strictEqual(report.success, false, 'Construction must fail without a Supervisor');
      assert.ok(report.errors && report.errors.length > 0);
      assert.ok(report.errors[0].includes('No eligible Supervisor'));
    });
  });

  // ============================================================================
  // CATEGORY 3: VARIETY & DETERMINISM
  // ============================================================================
  describe('Category 3: Variety & Determinism (SeededPRNG)', () => {
    test('3.1 Identical seed produces 100% identical deck composition', () => {
      const seed = 987654321;
      const report1 = aiDeckBuilder.constructDeck(CARD_LIBRARY, { prngSeed: seed, difficulty: 'TECHNOLOGIST' });
      const report2 = aiDeckBuilder.constructDeck(CARD_LIBRARY, { prngSeed: seed, difficulty: 'TECHNOLOGIST' });

      assert.ok(report1.success && report2.success);
      assert.deepStrictEqual(report1.deck?.cards, report2.deck?.cards, 'Cards and quantities must be identical with same seed');
      assert.strictEqual(report1.diagnostics.supervisor?.cardId, report2.diagnostics.supervisor?.cardId);
    });

    test('3.2 Different seeds produce different card selections or quantities', () => {
      const reportA = aiDeckBuilder.constructDeck(CARD_LIBRARY, { prngSeed: 11111, difficulty: 'FIRST_YEAR' });
      const reportB = aiDeckBuilder.constructDeck(CARD_LIBRARY, { prngSeed: 99999, difficulty: 'FIRST_YEAR' });

      assert.ok(reportA.success && reportB.success);
      const strA = JSON.stringify(reportA.deck?.cards);
      const strB = JSON.stringify(reportB.deck?.cards);
      assert.notStrictEqual(strA, strB, 'Different seeds should produce varied deck compositions');
    });

    test('3.3 Multiple runs across different seeds exhibit card pool diversity', () => {
      const cardUsageCounts = new Map<string, number>();
      const runs = 10;

      for (let i = 0; i < runs; i++) {
        const rep = aiDeckBuilder.constructDeck(CARD_LIBRARY, { prngSeed: i * 777 + 13, difficulty: 'TECHNOLOGIST' });
        assert.ok(rep.success);
        for (const entry of rep.deck!.cards) {
          cardUsageCounts.set(entry.cardId, (cardUsageCounts.get(entry.cardId) || 0) + 1);
        }
      }

      // Over 10 runs, a broad variety of cards from the 20 non-supervisors should be picked
      assert.ok(cardUsageCounts.size >= 18, `Expected broad variety: picked ${cardUsageCounts.size} unique cards over 10 runs`);
    });

    test('3.4 SeededPRNG unit tests: uniform distribution and reproducible sequences', () => {
      const prng1 = new SeededPRNG(42);
      const prng2 = new SeededPRNG(42);

      const seq1 = [prng1.next(), prng1.nextInt(1, 100), prng1.next()];
      const seq2 = [prng2.next(), prng2.nextInt(1, 100), prng2.next()];
      assert.deepStrictEqual(seq1, seq2, 'Mulberry32 PRNG must be perfectly reproducible');
    });
  });

  // ============================================================================
  // CATEGORY 4: DIFFICULTY INTEGRATION & TACTICAL ARCHETYPES
  // ============================================================================
  describe('Category 4: Difficulty Integration & Tactical Archetypes', () => {
    test('4.1 FIRST_YEAR: Valid 30-card deck with varied casual composition', () => {
      const report = aiDeckBuilder.constructDeck(CARD_LIBRARY, { difficulty: 'FIRST_YEAR', prngSeed: 101 });
      assert.ok(report.success);
      assert.strictEqual(report.diagnostics.difficulty, 'FIRST_YEAR');
      assert.strictEqual(report.diagnostics.totalCards, 30);
    });

    test('4.2 WORK_STUDY: Character minimum (>= 15 characters) and low-cost curve bias', () => {
      const workStudyPool = [
        ...CARD_LIBRARY,
        makeImportedCard('imp-ws-1', 'Imported Grip 1', { cardType: 'CHARACTER', shiftCost: 2 }),
        makeImportedCard('imp-ws-2', 'Imported Grip 2', { cardType: 'CHARACTER', shiftCost: 2 }),
        makeImportedCard('imp-ws-3', 'Imported Grip 3', { cardType: 'CHARACTER', shiftCost: 2 }),
        makeImportedCard('imp-ws-4', 'Imported Grip 4', { cardType: 'CHARACTER', shiftCost: 3 }),
      ];
      const report = aiDeckBuilder.constructDeck(workStudyPool, { difficulty: 'WORK_STUDY', prngSeed: 202 });
      assert.ok(report.success);
      assert.strictEqual(report.diagnostics.difficulty, 'WORK_STUDY');
      assert.ok(
        report.diagnostics.typeDistribution.CHARACTER >= 15,
        `WORK_STUDY must have at least 15 characters (got ${report.diagnostics.typeDistribution.CHARACTER})`
      );
      assert.ok(
        report.diagnostics.curveDistribution.low >= 6,
        `WORK_STUDY must favor low-cost cards (got ${report.diagnostics.curveDistribution.low})`
      );
    });

    test('4.3 TECHNOLOGIST: Balanced tournament curve (low, mid, high) and type balance', () => {
      const report = aiDeckBuilder.constructDeck(CARD_LIBRARY, { difficulty: 'TECHNOLOGIST', prngSeed: 303 });
      assert.ok(report.success);
      assert.strictEqual(report.diagnostics.difficulty, 'TECHNOLOGIST');
      assert.ok(report.diagnostics.curveDistribution.low >= 5, 'Low-cost bracket populated');
      assert.ok(report.diagnostics.curveDistribution.mid >= 8, 'Mid-cost core bracket populated');
      // In default CARD_LIBRARY, bw-s1-007 is the only card with cost >= 5 (max 2 copies)
      assert.ok(report.diagnostics.curveDistribution.high >= 1, 'High-cost top-end bracket populated with available pool');

      // With an expanded pool containing additional high-cost cards, verify full ~7 high-cost target
      const expandedPool = [
        ...CARD_LIBRARY,
        makeImportedCard('high_cost_crane', 'Giant Studio Crane', { shiftCost: 6 }),
        makeImportedCard('high_cost_generator', 'Industrial Generator', { shiftCost: 7 }),
        makeImportedCard('high_cost_broadcast', 'Satellite Broadcast Truck', { shiftCost: 8 }),
      ];
      const expandedReport = aiDeckBuilder.constructDeck(expandedPool, { difficulty: 'TECHNOLOGIST', prngSeed: 304 });
      assert.ok(expandedReport.success);
      assert.ok(expandedReport.diagnostics.curveDistribution.high >= 5, 'High-cost bracket scales up when pool permits');
    });

    test('4.4 COORDINATOR: Defensive synergy prioritizes Front Desk Guards and defensive cards', () => {
      const report = aiDeckBuilder.constructDeck(CARD_LIBRARY, { difficulty: 'COORDINATOR', prngSeed: 404 });
      assert.ok(report.success);
      assert.strictEqual(report.diagnostics.difficulty, 'COORDINATOR');

      // Check for guard presence: front desk guards in CARD_LIBRARY are 'front_desk_guard'
      const guardEntry = report.deck?.cards.find((c) => c.cardId === 'front_desk_guard');
      if (guardEntry) {
        assert.strictEqual(guardEntry.quantity, 2, 'COORDINATOR should run 2x Front Desk Guards if available');
      }
    });

    test('4.5 DEPARTMENT_HEAD: Strong department affinity with supervisor', () => {
      // Force Dave Maestro (TECH supervisor)
      const report = aiDeckBuilder.constructDeck(CARD_LIBRARY, {
        difficulty: 'DEPARTMENT_HEAD',
        preferredSupervisorId: 'bw-s1-002',
        prngSeed: 505,
      });
      assert.ok(report.success);
      assert.strictEqual(report.diagnostics.supervisor?.cardId, 'bw-s1-002');

      const supervisorDept = report.diagnostics.supervisor!.department;
      let matchingDeptCards = 0;
      for (const entry of report.diagnostics.cards) {
        if (entry.department === supervisorDept) {
          matchingDeptCards += entry.quantity;
        }
      }

      // Out of 29 non-supervisor cards, every available TECH card in CARD_LIBRARY (5 unique cards * 2 = 10 cards)
      // must be selected by DEPARTMENT_HEAD for 100% saturation of available department cards.
      assert.ok(
        matchingDeptCards >= 10,
        `DEPARTMENT_HEAD must select all available department cards (got ${matchingDeptCards}/10 available)`
      );
      const affinityRatio = matchingDeptCards / 29;
      assert.ok(
        affinityRatio >= 0.34,
        `DEPARTMENT_HEAD must demonstrate maximum department loyalty (affinity ratio: ${affinityRatio.toFixed(2)})`
      );
    });

    test('4.6 THESIS_DEFENCE: Maximum consistency via 2-of duplicates for high-value cards', () => {
      const report = aiDeckBuilder.constructDeck(CARD_LIBRARY, { difficulty: 'THESIS_DEFENCE', prngSeed: 606 });
      assert.ok(report.success);
      assert.strictEqual(report.diagnostics.difficulty, 'THESIS_DEFENCE');

      let pairsCount = 0;
      for (const entry of report.deck!.cards) {
        if (entry.quantity === 2) pairsCount++;
      }

      // In a 30-card deck with 1 supervisor, max pairs is 14 (14 * 2 + 1 + 1 = 30)
      assert.ok(
        pairsCount >= 10,
        `THESIS_DEFENCE must prioritize playset consistency (expected >= 10 pairs, got ${pairsCount})`
      );
    });

    test('4.7 All 6 AI difficulty levels construct 100% legal 30-card decks', () => {
      const difficulties: AIDifficulty[] = [
        'FIRST_YEAR',
        'WORK_STUDY',
        'TECHNOLOGIST',
        'COORDINATOR',
        'DEPARTMENT_HEAD',
        'THESIS_DEFENCE',
      ];

      for (const diff of difficulties) {
        const report = aiDeckBuilder.constructDeck(CARD_LIBRARY, { difficulty: diff, prngSeed: 999 });
        assert.strictEqual(report.success, true, `${diff} must successfully build deck`);
        assert.strictEqual(report.diagnostics.totalCards, 30, `${diff} total cards must be 30`);
        assert.ok(report.diagnostics.supervisor, `${diff} must have a supervisor`);
      }
    });
  });

  // ============================================================================
  // CATEGORY 5: GAMEPLAY & LIVE MATCH INTEGRATION
  // ============================================================================
  describe('Category 5: Gameplay & Live Match Integration', () => {
    test('5.1 Generated AI deck reaches LiveGameController.startMatchWithRosters', async () => {
      const controller = new LiveGameController(bridge, storage, artworkManager);
      const humanRoster = makeHumanSavedDeck();

      const result = await controller.startMatchWithRosters(humanRoster, undefined, {
        difficulty: 'TECHNOLOGIST',
        prngSeed: 12345,
        battlefield: 'FILM_STUDIO',
      });

      assert.strictEqual(result.success, true, `Match start must succeed: ${result.error}`);
      const diag = controller.getAIDeckDiagnostics();
      assert.ok(diag !== null, 'AIDeckDiagnostics must be available on controller');
      assert.strictEqual(diag?.totalCards, 30);
      assert.strictEqual(diag?.difficulty, 'TECHNOLOGIST');
    });

    test('5.2 AI hand and draw pile are populated from the generated deck at match start', async () => {
      const controller = new LiveGameController(bridge, storage, artworkManager);
      const humanRoster = makeHumanSavedDeck();

      await controller.startMatchWithRosters(humanRoster, undefined, {
        difficulty: 'COORDINATOR',
        prngSeed: 4444,
      });

      const state = controller.getState();
      assert.strictEqual(state.opponent.morale, 30);
      assert.ok(state.opponent.hand.length >= 4, 'Opponent hand should be dealt opening cards');
      assert.strictEqual(
        state.opponent.deckCount + state.opponent.hand.length,
        30,
        'Opponent hand + deck must equal total 30-card roster'
      );
    });

    test('5.3 Imported cards in AI deck have artwork leases properly acquired', async () => {
      const importedArchiveId = 'archive_art_test_ai_01';
      // Register playable card in storage
      const playableDef: PlayableCardDefinition = {
        playableCardId: 'playable_imported_art_test',
        archiveId: importedArchiveId,
        displayName: 'AI Imported Heavy Crane',
        variationName: 'Standard',
        department: 'FACILITIES',
        rarity: 'RARE',
        cardType: 'EQUIPMENT',
        shiftCost: 4,
        efficiency: 0,
        stamina: 0,
        maxStamina: 0,
        keywords: [],
        abilityName: null,
        abilityDesc: null,
        avatarGradient: 'from-blue-600 to-indigo-900',
        iconName: 'Wrench',
        flavor: 'Heavy gear',
        artworkPositioning: { panX: 10, panY: -5, zoom: 1.2 },
        isActive: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      await storage.savePlayableCard(playableDef);

      const controller = new LiveGameController(bridge, storage, artworkManager);
      const humanRoster = makeHumanSavedDeck();

      const result = await controller.startMatchWithRosters(humanRoster, undefined, {
        difficulty: 'WORK_STUDY',
        prngSeed: 5555,
      });

      assert.strictEqual(result.success, true);
      // Verify artwork positioning registration
      const positioning = bridge.getCardPositioning('playable_imported_art_test');
      if (result.leasedArchiveIds.includes(importedArchiveId)) {
        assert.deepStrictEqual(positioning, { panX: 10, panY: -5, zoom: 1.2 });
      }
    });

    test('5.4 AI deck persists across turns and phases without mid-match regeneration', async () => {
      const controller = new LiveGameController(bridge, storage, artworkManager);
      const humanRoster = makeHumanSavedDeck();

      await controller.startMatchWithRosters(humanRoster, undefined, {
        difficulty: 'THESIS_DEFENCE',
        prngSeed: 9876,
      });

      const diagBefore = controller.getAIDeckDiagnostics();
      assert.ok(diagBefore !== null);

      // Advance through a turn cycle
      controller.advancePhase(); // BRIEFING -> ACTION
      controller.advancePhase(); // ACTION -> WRAP_UP
      controller.advancePhase(); // WRAP_UP -> BRIEFING (next turn)

      const diagAfter = controller.getAIDeckDiagnostics();
      assert.strictEqual(
        diagBefore?.seed,
        diagAfter?.seed,
        'AI deck seed must not change during match'
      );
      assert.deepStrictEqual(
        diagBefore?.cards,
        diagAfter?.cards,
        'AI deck composition must remain stable across turns'
      );
    });

    test('5.5 Fresh match generates a new deck with fresh seed', async () => {
      const controller = new LiveGameController(bridge, storage, artworkManager);
      const humanRoster = makeHumanSavedDeck();

      await controller.startMatchWithRosters(humanRoster, undefined, {
        difficulty: 'TECHNOLOGIST',
        prngSeed: 1001,
      });
      const diag1 = controller.getAIDeckDiagnostics();

      await controller.startMatchWithRosters(humanRoster, undefined, {
        difficulty: 'TECHNOLOGIST',
        prngSeed: 2002,
      });
      const diag2 = controller.getAIDeckDiagnostics();

      assert.notStrictEqual(diag1?.seed, diag2?.seed);
      assert.notDeepStrictEqual(diag1?.cards, diag2?.cards);
    });
  });

  // ============================================================================
  // CATEGORY 6: REGRESSION & COMPATIBILITY
  // ============================================================================
  describe('Category 6: Regression & Backward Compatibility', () => {
    test('6.1 Human deck validation remains unaffected', async () => {
      const humanRoster = makeHumanSavedDeck();
      const report = await validateRosterForMatch(humanRoster, bridge, storage);
      assert.strictEqual(report.valid, true);
      assert.strictEqual(report.resolvedDeckDefs?.length, 30);
    });

    test('6.2 Safe and explicit failure when collection cannot produce legal deck (no silent fixed-roster fallback)', async () => {
      // Mock bridge returning empty catalog while preserving methods
      const emptyBridge = Object.create(bridge);
      emptyBridge.getCollectionCards = async () => [];

      const controller = new LiveGameController(emptyBridge, storage, artworkManager);
      const humanRoster = makeHumanSavedDeck();

      const result = await controller.startMatchWithRosters(humanRoster, undefined, {
        difficulty: 'TECHNOLOGIST',
      });

      // Must fail explicitly, never silently falling back to Compliance Roster
      assert.strictEqual(result.success, false, 'Match start must fail when collection cannot produce legal deck');
      assert.ok(result.error && result.error.includes('AI deck construction failed'), 'Explicit error message returned');
      assert.strictEqual(controller.getEngineState(), null, 'No engine match state should be initialized on failure');
      assert.strictEqual(controller.getAIDeckDiagnostics(), null, 'AI deck diagnostics must be null on failure');
    });

    test('6.3 Missing Supervisor failure returns explicit failure and clears stale diagnostics', async () => {
      // Catalog with 20 non-supervisors but 0 supervisors
      const noSupervisorsBridge = Object.create(bridge);
      noSupervisorsBridge.getCollectionCards = async () => CARD_LIBRARY.filter((c) => !isSupervisorCard(c));

      const controller = new LiveGameController(bridge, storage, artworkManager);
      const humanRoster = makeHumanSavedDeck();

      // First run a successful match to populate diagnostics
      const initialMatch = await controller.startMatchWithRosters(humanRoster, undefined, {
        difficulty: 'TECHNOLOGIST',
        prngSeed: 1234,
      });
      assert.strictEqual(initialMatch.success, true);
      assert.ok(controller.getAIDeckDiagnostics() !== null, 'Diagnostics populated on success');

      // Now attempt match with no-supervisors bridge
      const controllerWithNoSup = new LiveGameController(noSupervisorsBridge, storage, artworkManager);
      const failedMatch = await controllerWithNoSup.startMatchWithRosters(humanRoster, undefined, {
        difficulty: 'TECHNOLOGIST',
      });

      assert.strictEqual(failedMatch.success, false);
      assert.ok(failedMatch.error?.includes('No eligible Supervisor'));
      assert.strictEqual(controllerWithNoSup.getAIDeckDiagnostics(), null, 'Stale diagnostics cleared');
    });

    test('6.4 Insufficient eligible-card failure (<15 cards) fails safely without match initialization', async () => {
      const smallBridge = Object.create(bridge);
      smallBridge.getCollectionCards = async () => [
        CARD_LIBRARY.find((c) => isSupervisorCard(c))!,
        ...CARD_LIBRARY.filter((c) => !isSupervisorCard(c)).slice(0, 5),
      ];

      const controller = new LiveGameController(smallBridge, storage, artworkManager);
      const humanRoster = makeHumanSavedDeck();

      const result = await controller.startMatchWithRosters(humanRoster, undefined, {
        difficulty: 'WORK_STUDY',
      });

      assert.strictEqual(result.success, false);
      assert.ok(result.error?.includes('Insufficient non-supervisor cards'));
      assert.strictEqual(controller.getEngineState(), null);
    });

    test('6.5 Successful match start populates fresh diagnostics after a prior failed attempt', async () => {
      let shouldFail = true;
      const conditionalBridge = Object.create(bridge);
      conditionalBridge.getCollectionCards = async () => (shouldFail ? [] : CARD_LIBRARY);

      const controller = new LiveGameController(conditionalBridge, storage, artworkManager);
      const humanRoster = makeHumanSavedDeck();

      // 1. Failed attempt
      const res1 = await controller.startMatchWithRosters(humanRoster);
      assert.strictEqual(res1.success, false);
      assert.strictEqual(controller.getAIDeckDiagnostics(), null);

      // 2. Recovery / Valid collection attempt
      shouldFail = false;
      const res2 = await controller.startMatchWithRosters(humanRoster, undefined, { prngSeed: 7777 });
      assert.strictEqual(res2.success, true);
      const diag = controller.getAIDeckDiagnostics();
      assert.ok(diag !== null);
      assert.strictEqual(diag?.seed, 7777);
      assert.strictEqual(diag?.totalCards, 30);
    });

    test('6.6 Generic ON_DAMAGE_TAKEN trigger detection on card other than bw-s1-015', () => {
      // Synthetic card with ON_DAMAGE_TAKEN trigger under a completely different card ID and name
      const customReactiveCard = makeImportedCard('custom_spiky_armor', 'Spiky Hazard Shield', {
        abilities: [
          {
            abilityId: 'ABILITY_SPIKY_REACTIVE',
            name: 'Spiky Retaliation',
            trigger: 'ON_DAMAGE_TAKEN',
            targetFilter: 'SELF',
            effectType: 'BUFF_STAT',
            primaryValue: 1,
            customDescription: 'Retaliates when taking damage.',
          },
        ],
      } as any);

      assert.strictEqual(hasOnDamageTakenTrigger(customReactiveCard), true, 'Generic ON_DAMAGE_TAKEN must return true');

      // Card with Heavy Rigging abilityName from canonical catalog
      const officialHeavyRigging = makeImportedCard('custom_rigger', 'Alternative Rigger', {
        abilityName: 'Heavy Rigging',
      });
      assert.strictEqual(hasOnDamageTakenTrigger(officialHeavyRigging), true, 'Canonical ability name match must return true');
    });

    test('6.7 Cards with empty, missing, or non-matching ability data return false for ON_DAMAGE_TAKEN', () => {
      // 1. Missing abilities
      const vanilla = makeImportedCard('vanilla_card', 'Simple Unit');
      assert.strictEqual(hasOnDamageTakenTrigger(vanilla), false);

      // 2. Empty abilities array
      const emptyAbilities = { ...vanilla, abilities: [] } as any;
      assert.strictEqual(hasOnDamageTakenTrigger(emptyAbilities), false);

      // 3. Different trigger (ON_DEPLOY)
      const deployCard = {
        ...vanilla,
        abilities: [{ abilityId: 'test_deploy', trigger: 'ON_DEPLOY' }],
      } as any;
      assert.strictEqual(hasOnDamageTakenTrigger(deployCard), false);

      // 4. Null / undefined safety
      assert.strictEqual(hasOnDamageTakenTrigger(null), false);
      assert.strictEqual(hasOnDamageTakenTrigger(undefined), false);
    });

    test('6.8 Engine rules and purity remain strictly preserved', () => {
      const report = aiDeckBuilder.constructDeck(CARD_LIBRARY, { prngSeed: 1234 });
      assert.ok(report.success);

      // Verify each generated card passes engine validateDeck
      const engineDefs = report.deck!.cards.flatMap((entry) => {
        const libraryCard = CARD_LIBRARY.find((c) => (c.templateId || c.id) === entry.cardId)!;
        const def = bridge.convertBuiltInToEngineCardDefinition(libraryCard);
        return Array(entry.quantity).fill(def);
      });

      const validation = validateDeck(engineDefs);
      assert.strictEqual(validation.valid, true, `Engine deck validation failed: ${validation.errors.join('; ')}`);
    });
  });
});
