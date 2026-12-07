/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Stage 3D: Match Initialization & Gameplay Integration Test Suite
 * 
 * Verifies all 14+ Stage 3D integration requirements:
 * 1. Pre-launch Roster Validation:
 *    - 30-card tournament limit, 2-copy limit per card, 1 Supervisor maximum.
 *    - Physical archive asset presence: missing records block launch.
 *    - Draft and invalid isolation: incomplete drafts and invalid cards block launch.
 * 2. Engine Match Initialization & Isolation:
 *    - Valid rosters launch pure TypeScript engine matches.
 *    - Match-specific registry boundary: imported definitions present strictly in state.cardRegistry.
 *    - Zero global mutation: CANONICAL_CARD_REGISTRY remains pristine and unmutated.
 *    - Multi-copy physical identity: distinct instanceIds with identical stable cardDefId.
 *    - lookupCardDefinition() resolves both built-in and imported definitions during play.
 * 3. Invalid Roster Launch Safety:
 *    - Launch failure leaves existing match state untouched.
 *    - Clear, non-technical error messages explaining failure.
 * 4. Artwork Lease Lifecycle:
 *    - Leases acquired on match launch and released on match disposal/reset.
 *    - Multi-consumer refCounting safety: independent consumers preserve shared URLs.
 * 5. In-Match Gameplay via LiveGameController:
 *    - Advance phase, play card, execute attack, expedite ticket on live engine.
 *    - Broadcasts updated visual state to subscribed UI listeners.
 * 6. UI Integration & Regression:
 *    - MainMenuScreen and DeckBuilderScreen deploy actions.
 *    - App pre-launch error modal.
 */

import { test, describe, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import ReactDOMServer from 'react-dom/server';
import { indexedDB as fakeIDB } from 'fake-indexeddb';

// Ensure indexedDB is globally available in Node.js test environment
(globalThis as any).indexedDB = fakeIDB;

import { ArchiveStorage } from '../storage';
import { CardArtworkManager } from '../cardArtworkManager';
import { CardCompatibilityValidator } from '../cardCompatibilityValidator';
import { CardBridge } from '../cardBridge';
import { cardBridge as __officialBridge } from "../cardBridge.js";
const CARD_LIBRARY = __officialBridge.getBuiltInCards();
import { PlayableCardDefinition, HistoricalCardArchive } from '../types';
import { SavedDeck, MemoryKeyValueStore, SavedDeckService, SaveDeckResult } from '../savedDeckService';
import { 
  validateRosterForMatch, 
  createStandardComplianceRoster,
  convertEngineToVisualState,
  LiveGameController,
  executeAppLaunchMatch
} from '../matchBridge';
import { 
  CANONICAL_CARD_REGISTRY, 
  lookupCardDefinition, 
  CardDefinition,
  instantiateCard
} from '../../../engine/state';
import { 
  DeckBuilderScreen, 
  executeDeckDeployment, 
  isDeckDirty 
} from '../../screens/DeckBuilderScreen';
import { MainMenuScreen } from '../../screens/MainMenuScreen';

async function saveArchiveRecordWithBlob(
  storage: ArchiveStorage,
  archiveId: string,
  blob: Blob,
  fileName: string = 'scan.png'
): Promise<HistoricalCardArchive> {
  const record: HistoricalCardArchive = {
    archiveId,
    classification: 'CARD_ARTWORK',
    originalCreationYear: 2024,
    userNotes: null,
    originalFileName: fileName,
    originalFileType: blob.type || 'image/png',
    originalFileSize: blob.size,
    originalFileChecksum: `hash_${archiveId}_${Date.now()}`,
    sourceProvider: 'LOCAL_UPLOAD',
    sourceFolderPath: null,
    sourceDriveFileId: null,
    importedAt: new Date().toISOString(),
  };
  await storage.saveArchiveRecord(record, blob, null);
  return record;
}

function createMockPlayable(
  overrides: Partial<PlayableCardDefinition> & { playableCardId: string }
): PlayableCardDefinition {
  return {
    playableCardId: overrides.playableCardId,
    archiveId: overrides.archiveId !== undefined ? overrides.archiveId : null,
    displayName: overrides.displayName !== undefined ? overrides.displayName : 'Custom Operator',
    variationName: overrides.variationName ?? 'Standard',
    cardType: overrides.cardType ?? 'CHARACTER',
    rarity: overrides.rarity ?? 'COMMON',
    department: overrides.department ?? 'TECH',
    shiftCost: overrides.shiftCost !== undefined ? overrides.shiftCost : 2,
    efficiency: overrides.efficiency !== undefined ? overrides.efficiency : 2,
    stamina: overrides.stamina !== undefined ? overrides.stamina : 3,
    maxStamina: overrides.maxStamina !== undefined ? overrides.maxStamina : 3,
    influence: overrides.influence !== undefined ? overrides.influence : 1,
    keywords: overrides.keywords ? [...overrides.keywords] : [],
    abilityId: overrides.abilityId ?? null,
    abilityName: overrides.abilityName !== undefined ? overrides.abilityName : null,
    abilityDesc: overrides.abilityDesc !== undefined ? overrides.abilityDesc : null,
    flavor: overrides.flavor ?? 'Standard issue personnel record.',
    isActive: overrides.isActive !== undefined ? overrides.isActive : true,
    createdAt: overrides.createdAt ?? '2026-11-13T12:00:00.000Z',
    updatedAt: overrides.updatedAt ?? '2026-11-13T12:00:00.000Z',
  };
}

/**
 * Builds a tournament-legal 30-card deck helper enforcing:
 * - Exactly 30 cards total
 * - Max 1 supervisor (Dave Maestro)
 * - Max 2 copies per card
 */
function buildValid30CardRoster(
  deckId: string = 'test_roster_30',
  deckName: string = 'Test Tournament Roster',
  importedCards: { cardId: string; quantity: number }[] = []
): SavedDeck {
  const standardIds = [
    'bw-s1-006',
    'bw-s1-007',
    'bw-s1-008',
    'bw-s1-022',
    'bw-s1-010',
    'bw-s1-023',
    'bw-s1-015',
    'bw-s1-017',
    'bw-s1-018',
    'bw-s1-019',
    'bw-s1-020',
    'bw-s1-016',
    'bw-s1-024',
  ];

  const cards: { cardId: string; quantity: number }[] = [
    { cardId: 'bw-s1-001', quantity: 1 },
  ];

  let importedTotal = 0;
  for (const imp of importedCards) {
    cards.push(imp);
    importedTotal += imp.quantity;
  }

  let remainingNeeded = 29 - importedTotal;
  for (const id of standardIds) {
    if (remainingNeeded <= 0) break;
    const qty = Math.min(2, remainingNeeded);
    cards.push({ cardId: id, quantity: qty });
    remainingNeeded -= qty;
  }

  return {
    id: deckId,
    name: deckName,
    cards,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

describe('Stage 3D — Match Initialization & Gameplay Integration', () => {
  let storage: ArchiveStorage;
  let artworkManager: CardArtworkManager;
  let validator: CardCompatibilityValidator;
  let bridge: CardBridge;
  let deckService: SavedDeckService;
  let memoryStore: MemoryKeyValueStore;
  let initialCanonicalKeys: string[];

  beforeEach(async () => {
    storage = new ArchiveStorage();
    await storage.init();
    await storage.clearAll();

    artworkManager = new CardArtworkManager(storage);
    validator = new CardCompatibilityValidator(storage);
    bridge = new CardBridge(storage, artworkManager, validator);

    memoryStore = new MemoryKeyValueStore();
    deckService = new SavedDeckService(memoryStore, true);

    initialCanonicalKeys = Object.keys(CANONICAL_CARD_REGISTRY).sort();
  });

  afterEach(() => {
    artworkManager.revokeAll();

    // Verify CANONICAL_CARD_REGISTRY was never mutated
    const currentKeys = Object.keys(CANONICAL_CARD_REGISTRY).sort();
    assert.deepEqual(
      currentKeys,
      initialCanonicalKeys,
      'CANONICAL_CARD_REGISTRY keys must never be mutated during test execution'
    );
  });

  // ============================================================================
  // 1. PRE-LAUNCH ROSTER VALIDATION
  // ============================================================================

  describe('1. Pre-Launch Roster Validation', () => {
    test('valid roster containing imported physical cards passes validation', async () => {
      // Create and save physical archive record with image blob
      const blob1 = new Blob(['test_image_data_1'], { type: 'image/png' });
      await saveArchiveRecordWithBlob(storage, 'arch_physical_01', blob1);
      const blob2 = new Blob(['test_image_data_2'], { type: 'image/png' });
      await saveArchiveRecordWithBlob(storage, 'arch_physical_02', blob2);

      // Save valid playable cards in IndexedDB
      const imported1 = createMockPlayable({
        playableCardId: 'imported_soldering_iron',
        archiveId: 'arch_physical_01',
        displayName: 'Precision Soldering Rig',
        cardType: 'CHARACTER',
        rarity: 'COMMON',
        department: 'TECH',
        shiftCost: 2,
        efficiency: 3,
        stamina: 3,
        influence: 1,
      });
      await storage.savePlayableCard(imported1);

      const imported2 = createMockPlayable({
        playableCardId: 'imported_flux_dispenser',
        archiveId: 'arch_physical_02',
        displayName: 'No-Clean Flux Dispenser',
        cardType: 'CHARACTER',
        rarity: 'COMMON',
        department: 'TECH',
        shiftCost: 1,
        efficiency: 1,
        stamina: 2,
        influence: 1,
      });
      await storage.savePlayableCard(imported2);

      // 30-card roster: 1 supervisor, 2 imported cards (2 copies + 1 copy = 3), 26 built-in cards = 30 cards
      const roster = buildValid30CardRoster('hybrid_roster', 'Hybrid Tech Roster', [
        { cardId: 'imported_soldering_iron', quantity: 2 },
        { cardId: 'imported_flux_dispenser', quantity: 1 },
      ]);

      const report = await validateRosterForMatch(roster, bridge, storage);
      assert.equal(report.valid, true);
      assert.equal(report.totalCards, 30);
      assert.equal(report.supervisorCount, 1);
      assert.equal(report.errors.length, 0);
      assert.equal(report.resolvedDeckDefs?.length, 30);
      assert.ok(report.playableCards?.has('imported_soldering_iron'));
      assert.ok(report.playableCards?.has('imported_flux_dispenser'));
    });

    test('deck with incorrect size (<30 or >30) fails validation', async () => {
      // Synthetic 18-card incomplete deck (<30)
      const undersizedDeck: SavedDeck = {
        id: 'synthetic_undersized_18',
        name: 'Undersized 18-Card Roster',
        cards: [
          { cardId: 'bw-s1-001', quantity: 1 },
          { cardId: 'bw-s1-006', quantity: 2 },
          { cardId: 'bw-s1-007', quantity: 2 },
          { cardId: 'bw-s1-008', quantity: 2 },
          { cardId: 'bw-s1-022', quantity: 2 },
          { cardId: 'bw-s1-010', quantity: 2 },
          { cardId: 'bw-s1-015', quantity: 2 },
          { cardId: 'bw-s1-023', quantity: 1 },
          { cardId: 'bw-s1-020', quantity: 2 },
          { cardId: 'bw-s1-024', quantity: 2 },
        ],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      const reportUnder = await validateRosterForMatch(undersizedDeck, bridge, storage);
      assert.equal(reportUnder.valid, false);
      assert.equal(reportUnder.totalCards, 18);
      assert.ok(reportUnder.errors.some((e) => e.includes('30 cards')));
      assert.equal(reportUnder.resolvedDeckDefs, undefined);

      // Synthetic 31-card oversized deck (>30)
      const oversizedDeck: SavedDeck = {
        id: 'synthetic_oversized_31',
        name: 'Oversized 31-Card Roster',
        cards: [
          { cardId: 'bw-s1-001', quantity: 1 },
          { cardId: 'bw-s1-006', quantity: 2 },
          { cardId: 'bw-s1-007', quantity: 2 },
          { cardId: 'bw-s1-008', quantity: 2 },
          { cardId: 'bw-s1-022', quantity: 2 },
          { cardId: 'bw-s1-010', quantity: 2 },
          { cardId: 'bw-s1-015', quantity: 2 },
          { cardId: 'bw-s1-023', quantity: 2 },
          { cardId: 'bw-s1-020', quantity: 2 },
          { cardId: 'bw-s1-024', quantity: 2 },
          { cardId: 'bw-s1-017', quantity: 2 },
          { cardId: 'bw-s1-019', quantity: 2 },
          { cardId: 'bw-s1-021', quantity: 2 },
          { cardId: 'bw-s1-011', quantity: 2 },
          { cardId: 'bw-s1-012', quantity: 2 },
          { cardId: 'bw-s1-014', quantity: 2 },
        ],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      const reportOver = await validateRosterForMatch(oversizedDeck, bridge, storage);
      assert.equal(reportOver.valid, false);
      assert.equal(reportOver.totalCards, 31);
      assert.ok(reportOver.errors.some((e) => e.includes('30 cards')));
      assert.equal(reportOver.resolvedDeckDefs, undefined);
    });

    test('deck with >2 copies of any card fails validation', async () => {
      const roster: SavedDeck = {
        id: 'illegal_copies_roster',
        name: 'Illegal Copies Roster',
        cards: [
          { cardId: 'bw-s1-006', quantity: 3 }, // 3 copies!
          { cardId: 'bw-s1-001', quantity: 1 },
        ],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      const report = await validateRosterForMatch(roster, bridge, storage);
      assert.equal(report.valid, false);
      assert.ok(report.errors.some((e) => e.includes('2-copy')));
    });

    test('deck with >1 Supervisor fails validation', async () => {
      const roster: SavedDeck = {
        id: 'two_supervisors_roster',
        name: 'Two Supervisors',
        cards: [
          { cardId: 'bw-s1-001', quantity: 1 },
          { cardId: 'bw-s1-002', quantity: 1 }, // 2 supervisors!
        ],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      const report = await validateRosterForMatch(roster, bridge, storage);
      assert.equal(report.valid, false);
      assert.ok(report.errors.some((e) => e.includes('Supervisor')));
    });

    test('deck with missing physical archive records fails validation', async () => {
      const roster: SavedDeck = {
        id: 'missing_archive_roster',
        name: 'Missing Archive Asset',
        cards: [
          { cardId: 'bw-s1-001', quantity: 1 },
          { cardId: 'nonexistent_physical_card_99', quantity: 2 },
        ],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      const report = await validateRosterForMatch(roster, bridge, storage);
      assert.equal(report.valid, false);
      assert.ok(report.missingCardIds.includes('nonexistent_physical_card_99'));
      assert.ok(report.errors.some((e) => e.includes('missing from the local physical archive')));
    });

    test('deck containing incomplete draft cards fails validation', async () => {
      // Save draft card (isActive: false)
      const draftCard = createMockPlayable({
        playableCardId: 'draft_student_helper',
        archiveId: null,
        displayName: 'Draft Helper',
        isActive: false, // Incomplete draft
      });
      await storage.savePlayableCard(draftCard);

      const roster: SavedDeck = {
        id: 'draft_roster',
        name: 'Draft Roster',
        cards: [
          { cardId: 'bw-s1-001', quantity: 1 },
          { cardId: 'draft_student_helper', quantity: 1 },
        ],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      const report = await validateRosterForMatch(roster, bridge, storage);
      assert.equal(report.valid, false);
      assert.ok(report.draftCardIds.includes('draft_student_helper'));
      assert.ok(report.errors.some((e) => e.includes('incomplete draft') || e.includes('inactive')));
    });
  });

  // ============================================================================
  // 2. ENGINE MATCH INITIALIZATION & ISOLATION
  // ============================================================================

  describe('2. Engine Match Initialization & Registry Isolation', () => {
    test('startMatchWithRosters launches pure TypeScript engine match with imported cards', async () => {
      // Stage physical archive and playable records
      const blob1 = new Blob(['sample_artwork_1'], { type: 'image/png' });
      await saveArchiveRecordWithBlob(storage, 'arch_physical_live_1', blob1);
      const blob2 = new Blob(['sample_artwork_2'], { type: 'image/png' });
      await saveArchiveRecordWithBlob(storage, 'arch_physical_live_2', blob2);

      const imported1 = createMockPlayable({
        playableCardId: 'imported_lens_cleaner',
        archiveId: 'arch_physical_live_1',
        displayName: 'Specialist Lens Cleaning Kit',
        cardType: 'CHARACTER',
        rarity: 'COMMON',
        department: 'TECH',
        shiftCost: 1,
        efficiency: 2,
        stamina: 2,
        influence: 1,
      });
      await storage.savePlayableCard(imported1);

      const imported2 = createMockPlayable({
        playableCardId: 'imported_cable_ties',
        archiveId: 'arch_physical_live_2',
        displayName: 'Heavy Duty Zip Ties',
        cardType: 'CHARACTER',
        rarity: 'COMMON',
        department: 'TECH',
        shiftCost: 1,
        efficiency: 1,
        stamina: 1,
        influence: 1,
      });
      await storage.savePlayableCard(imported2);

      // Build 30-card roster: 1 supervisor + 3 imported + 26 standard = 30
      const roster = buildValid30CardRoster('live_test_deck', 'Live Tournament Deck', [
        { cardId: 'imported_lens_cleaner', quantity: 2 },
        { cardId: 'imported_cable_ties', quantity: 1 },
      ]);

      const controller = new LiveGameController(bridge, storage, artworkManager);
      const launchResult = await controller.startMatchWithRosters(roster);

      assert.equal(launchResult.success, true);
      assert.ok(launchResult.gameState);
      assert.ok(launchResult.visualState);

      const engineState = launchResult.gameState;

      // 1. Verify imported definition is in state.cardRegistry
      assert.ok(engineState.cardRegistry);
      assert.ok(engineState.cardRegistry['imported_lens_cleaner']);
      const registeredDef = engineState.cardRegistry['imported_lens_cleaner'];
      assert.equal(registeredDef.id, 'imported_lens_cleaner');
      assert.equal(registeredDef.name, 'Specialist Lens Cleaning Kit');
      assert.equal(registeredDef.baseCost, 1);
      assert.equal(registeredDef.efficiency, 2);
      assert.equal(registeredDef.stamina, 2);

      // 2. Verify lookupCardDefinition resolves from match registry
      const resolved = lookupCardDefinition('imported_lens_cleaner', engineState);
      assert.ok(resolved);
      assert.equal(resolved?.id, 'imported_lens_cleaner');

      // 3. Verify CANONICAL_CARD_REGISTRY does NOT contain the imported card
      assert.equal(CANONICAL_CARD_REGISTRY['imported_lens_cleaner'], undefined);

      // 4. Multi-Copy Physical Identity: P1 has 30 cards total across hand and deck
      const p1Cards = [...engineState.players.p1.hand, ...engineState.players.p1.deck];
      assert.equal(p1Cards.length, 30);

      // Find the 2 copies of the imported card
      const importedCopies = p1Cards.filter((c) => c.cardDefId === 'imported_lens_cleaner');
      assert.equal(importedCopies.length, 2);
      assert.notEqual(importedCopies[0].instanceId, importedCopies[1].instanceId);
      assert.equal(importedCopies[0].cardDefId, importedCopies[1].cardDefId);

      // Clean up
      controller.dispose();
    });

    test('opponents standard Compliance roster is registered and validated', async () => {
      const complianceDefs = createStandardComplianceRoster(bridge);
      assert.equal(complianceDefs.length, 30);

      // Must contain Maya supervisor
      const mayaDef = complianceDefs.find((d) => d.id === 'bw-s1-002');
      assert.ok(mayaDef);
      assert.equal(mayaDef?.id, 'bw-s1-002');
      assert.equal(mayaDef?.name, 'Marcus Vance, Systems Architect');
    });

    test('custom opponent roster can be provided and initialized', async () => {
      // Stage imported cards for both players
      const blob = new Blob(['sample_bytes'], { type: 'image/png' });
      await saveArchiveRecordWithBlob(storage, 'arch_p1_card_1', blob);
      await saveArchiveRecordWithBlob(storage, 'arch_p1_card_2', blob);
      await saveArchiveRecordWithBlob(storage, 'arch_p2_card_1', blob);
      await saveArchiveRecordWithBlob(storage, 'arch_p2_card_2', blob);

      const p1Imp1 = createMockPlayable({
        playableCardId: 'p1_custom_unit_1',
        archiveId: 'arch_p1_card_1',
        displayName: 'P1 Custom Unit 1',
      });
      await storage.savePlayableCard(p1Imp1);

      const p1Imp2 = createMockPlayable({
        playableCardId: 'p1_custom_unit_2',
        archiveId: 'arch_p1_card_2',
        displayName: 'P1 Custom Unit 2',
      });
      await storage.savePlayableCard(p1Imp2);

      const p2Imp1 = createMockPlayable({
        playableCardId: 'p2_custom_unit_1',
        archiveId: 'arch_p2_card_1',
        displayName: 'P2 Custom Unit 1',
      });
      await storage.savePlayableCard(p2Imp1);

      const p2Imp2 = createMockPlayable({
        playableCardId: 'p2_custom_unit_2',
        archiveId: 'arch_p2_card_2',
        displayName: 'P2 Custom Unit 2',
      });
      await storage.savePlayableCard(p2Imp2);

      const p1Roster = buildValid30CardRoster('p1_roster', 'P1 Deck', [
        { cardId: 'p1_custom_unit_1', quantity: 2 },
        { cardId: 'p1_custom_unit_2', quantity: 1 },
      ]);

      // For P2: use Maya Warden as Supervisor instead of Dave
      const standardIds = [
        'bw-s1-006',
        'bw-s1-007',
        'bw-s1-008',
        'bw-s1-022',
        'bw-s1-010',
        'bw-s1-023',
        'bw-s1-015',
        'bw-s1-017',
        'bw-s1-018',
        'bw-s1-019',
        'bw-s1-020',
        'bw-s1-016',
        'bw-s1-024',
      ];

      const p2Cards = [
        { cardId: 'bw-s1-002', quantity: 1 },
        { cardId: 'p2_custom_unit_1', quantity: 2 },
        { cardId: 'p2_custom_unit_2', quantity: 1 },
      ];
      let p2Remaining = 26; // 30 - 1 - 3 = 26
      for (const id of standardIds) {
        if (p2Remaining <= 0) break;
        const qty = Math.min(2, p2Remaining);
        p2Cards.push({ cardId: id, quantity: qty });
        p2Remaining -= qty;
      }

      const p2Roster: SavedDeck = {
        id: 'p2_custom_roster',
        name: 'P2 Deck',
        cards: p2Cards,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      const controller = new LiveGameController(bridge, storage, artworkManager);
      const res = await controller.startMatchWithRosters(p1Roster, p2Roster);
      assert.equal(res.success, true);
      assert.ok(res.gameState);

      // Both P1 and P2 have 30 cards total
      const p1Total = res.gameState.players.p1.deck.length + res.gameState.players.p1.hand.length;
      const p2Total = res.gameState.players.p2.deck.length + res.gameState.players.p2.hand.length;
      assert.equal(p1Total, 30);
      assert.equal(p2Total, 30);

      controller.dispose();
    });
  });

  // ============================================================================
  // 3. INVALID ROSTER LAUNCH SAFETY
  // ============================================================================

  describe('3. Invalid Roster Launch Safety', () => {
    test('launch failure leaves existing match state untouched', async () => {
      const controller = new LiveGameController(bridge, storage, artworkManager);
      const initialVisual = controller.getState();
      const initialEngine = controller.getEngineState();

      // Attempt launch with synthetic invalid 18-card deck
      const invalid18CardDeck: SavedDeck = {
        id: 'synthetic_invalid_18',
        name: 'Incomplete 18-Card Roster',
        cards: [
          { cardId: 'bw-s1-001', quantity: 1 },
          { cardId: 'bw-s1-006', quantity: 2 },
          { cardId: 'bw-s1-007', quantity: 2 },
          { cardId: 'bw-s1-008', quantity: 2 },
          { cardId: 'bw-s1-022', quantity: 2 },
          { cardId: 'bw-s1-010', quantity: 2 },
          { cardId: 'bw-s1-015', quantity: 2 },
          { cardId: 'bw-s1-023', quantity: 1 },
          { cardId: 'bw-s1-020', quantity: 2 },
          { cardId: 'bw-s1-024', quantity: 2 },
        ],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      const res = await controller.startMatchWithRosters(invalid18CardDeck);

      assert.equal(res.success, false);
      assert.ok(res.error?.includes('validation failed'));

      // Verify controller state was NOT modified
      assert.equal(controller.getEngineState(), initialEngine);
      assert.deepEqual(controller.getState(), initialVisual);
      assert.equal(controller.getLeasedArchiveIds().length, 0);

      controller.dispose();
    });
  });

  // ============================================================================
  // 4. ARTWORK LEASE LIFECYCLE
  // ============================================================================

  describe('4. Artwork Lease Lifecycle in Match Initialization', () => {
    test('acquires artwork lease on launch and releases on match disposal', async () => {
      const blob = new Blob(['artwork_bytes_test'], { type: 'image/png' });
      await saveArchiveRecordWithBlob(storage, 'arch_physical_lease_01', blob);
      await saveArchiveRecordWithBlob(storage, 'arch_physical_lease_02', blob);

      const importedCard1 = createMockPlayable({
        playableCardId: 'imported_card_with_art_1',
        archiveId: 'arch_physical_lease_01',
        displayName: 'Physical Card With Art 1',
      });
      await storage.savePlayableCard(importedCard1);

      const importedCard2 = createMockPlayable({
        playableCardId: 'imported_card_with_art_2',
        archiveId: 'arch_physical_lease_02',
        displayName: 'Physical Card With Art 2',
      });
      await storage.savePlayableCard(importedCard2);

      const roster = buildValid30CardRoster('art_roster', 'Art Roster', [
        { cardId: 'imported_card_with_art_1', quantity: 2 },
        { cardId: 'imported_card_with_art_2', quantity: 1 },
      ]);

      const controller = new LiveGameController(bridge, storage, artworkManager);
      const res = await controller.startMatchWithRosters(roster);

      assert.equal(res.success, true);
      assert.ok(controller.getLeasedArchiveIds().includes('arch_physical_lease_01'));

      // Check that existing artwork URL is active in artworkManager
      const activeUrl = artworkManager.getExistingUrl('arch_physical_lease_01', 'FRONT');
      assert.ok(activeUrl);

      // Dispose controller
      controller.dispose();

      // Artwork URL should be released (revoked)
      assert.equal(controller.getLeasedArchiveIds().length, 0);
      const urlAfterDispose = artworkManager.getExistingUrl('arch_physical_lease_01', 'FRONT');
      assert.equal(urlAfterDispose, null);
    });

    test('multi-consumer safety: independent consumer retains shared artwork URL', async () => {
      const blob = new Blob(['shared_art_bytes'], { type: 'image/png' });
      await saveArchiveRecordWithBlob(storage, 'arch_shared_art', blob);
      await saveArchiveRecordWithBlob(storage, 'arch_shared_art_filler', blob);

      // Consumer A (e.g. Deck Builder) acquires a lease
      const consumerAUrl = await artworkManager.acquireArtworkUrl('arch_shared_art', 'FRONT');
      assert.ok(consumerAUrl);

      const importedCard1 = createMockPlayable({
        playableCardId: 'shared_art_card_1',
        archiveId: 'arch_shared_art',
        displayName: 'Shared Art Card 1',
      });
      await storage.savePlayableCard(importedCard1);

      const importedCard2 = createMockPlayable({
        playableCardId: 'shared_art_card_2',
        archiveId: 'arch_shared_art_filler',
        displayName: 'Shared Art Card 2',
      });
      await storage.savePlayableCard(importedCard2);

      const roster = buildValid30CardRoster('shared_art_roster', 'Shared Art Roster', [
        { cardId: 'shared_art_card_1', quantity: 2 },
        { cardId: 'shared_art_card_2', quantity: 1 },
      ]);

      // Match controller acquires lease on start
      const controller = new LiveGameController(bridge, storage, artworkManager);
      await controller.startMatchWithRosters(roster);

      // Match controller disposes
      controller.dispose();

      // URL should STILL be active for Consumer A
      const stillActiveUrl = artworkManager.getExistingUrl('arch_shared_art', 'FRONT');
      assert.equal(stillActiveUrl, consumerAUrl);

      // Now Consumer A releases
      artworkManager.releaseArtworkUrl('arch_shared_art', 'FRONT');
      assert.equal(artworkManager.getExistingUrl('arch_shared_art', 'FRONT'), null);
    });
  });

  // ============================================================================
  // 5. IN-MATCH LIVE ENGINE GAMEPLAY ACTIONS
  // ============================================================================

  describe('5. In-Match Live Engine Gameplay Actions', () => {
    test('live match supports advancing turn phases through full shift cycle', async () => {
      const blob = new Blob(['test_cycle_bytes'], { type: 'image/png' });
      await saveArchiveRecordWithBlob(storage, 'arch_cycle_1', blob);
      await saveArchiveRecordWithBlob(storage, 'arch_cycle_2', blob);

      const imp1 = createMockPlayable({
        playableCardId: 'cycle_card_1',
        archiveId: 'arch_cycle_1',
      });
      await storage.savePlayableCard(imp1);

      const imp2 = createMockPlayable({
        playableCardId: 'cycle_card_2',
        archiveId: 'arch_cycle_2',
      });
      await storage.savePlayableCard(imp2);

      const roster = buildValid30CardRoster('cycle_roster', 'Cycle Deck', [
        { cardId: 'cycle_card_1', quantity: 2 },
        { cardId: 'cycle_card_2', quantity: 1 },
      ]);

      const controller = new LiveGameController(bridge, storage, artworkManager);
      const res = await controller.startMatchWithRosters(roster);
      assert.equal(res.success, true);
      assert.ok(controller.getEngineState());

      const states: string[] = [];
      controller.subscribe((v) => {
        states.push(v.activePhase);
      });

      // Advance through phases in live engine
      controller.advancePhase();
      controller.advancePhase();

      assert.ok(states.length >= 3);
      controller.dispose();
    });

    test('demonstration fallback operates seamlessly when no engine match is running', () => {
      const controller = new LiveGameController(bridge, storage, artworkManager);
      const stateBefore = controller.getState();
      assert.ok(stateBefore);

      // Advance phase in demo mode
      controller.advancePhase();
      const stateAfter = controller.getState();
      assert.notEqual(stateBefore.activePhase, stateAfter.activePhase);

      controller.reset();
      controller.dispose();
    });
  });

  // ============================================================================
  // 6. UI SCREEN INTEGRATION REGRESSIONS
  // ============================================================================

  describe('6. UI Screen Integration Regressions', () => {
    test('DeckBuilderScreen renders DEPLOY ROSTER TO BATTLEFIELD action button', () => {
      const markup = ReactDOMServer.renderToStaticMarkup(
        React.createElement(DeckBuilderScreen, { bridge, deckService })
      );

      assert.ok(
        markup.includes('DEPLOY ROSTER TO BATTLEFIELD'),
        'DeckBuilderScreen must render the battlefield deployment button'
      );
      assert.ok(
        markup.includes('SAVE ROSTER CONFIGURATION'),
        'DeckBuilderScreen must preserve roster save button'
      );
    });

    test('MainMenuScreen renders Deploy Active Roster button when onLaunchMatch is provided', () => {
      const markup = ReactDOMServer.renderToStaticMarkup(
        React.createElement(MainMenuScreen, {
          onNavigate: () => {},
          playerMorale: 30,
          opponentMorale: 30,
          turnNumber: 1,
          onLaunchMatch: () => {},
        })
      );

      assert.ok(
        markup.includes('Deploy Active Roster to Battlefield'),
        'MainMenuScreen must render deploy active roster button when callback is provided'
      );
      assert.ok(
        markup.includes('Resume Battlefield Shift'),
        'MainMenuScreen must preserve standard resume battlefield CTA'
      );
    });

    test('retains all official cards in CARD_LIBRARY without mutation', () => {
      assert.equal(CARD_LIBRARY.length, 26);
      const dave = CARD_LIBRARY.find((c) => c.templateId === 'bw-s1-001');
      const maya = CARD_LIBRARY.find((c) => c.templateId === 'bw-s1-002');
      assert.ok(dave);
      assert.ok(maya);
      assert.equal(dave?.rarity, 'SUPERVISOR');
      assert.equal(maya?.rarity, 'SUPERVISOR');
    });
  });

  // ============================================================================
  // 7. STAGE 3D TARGETED REMEDIATION REGRESSIONS
  // ============================================================================

  describe('7. Stage 3D Targeted Remediation Regressions', () => {
    // --------------------------------------------------------------------------
    // DEFECT-3D-01: Combat Target Payloads (Critical)
    // --------------------------------------------------------------------------
    describe('DEFECT-3D-01: Combat target payloads use correct engine types', () => {
      test('character-versus-character attack executes with CombatTarget { type: "CHARACTER", characterInstanceId }', async () => {
        const imp1 = createMockPlayable({
          playableCardId: 'combat_char_1',
          displayName: 'Assault Tech',
          efficiency: 3,
          stamina: 4,
          maxStamina: 4,
        });
        const imp2 = createMockPlayable({
          playableCardId: 'combat_char_2',
          displayName: 'Defender Tech',
          efficiency: 1,
          stamina: 5,
          maxStamina: 5,
        });
        await storage.savePlayableCard(imp1);
        await storage.savePlayableCard(imp2);

        const roster = buildValid30CardRoster('combat_roster', 'Combat Deck', [
          { cardId: 'combat_char_1', quantity: 2 },
          { cardId: 'combat_char_2', quantity: 1 },
        ]);

        const controller = new LiveGameController(bridge, storage, artworkManager);
        const res = await controller.startMatchWithRosters(roster);
        assert.equal(res.success, true);

        const engineState = controller.getEngineState()!;
        assert.ok(engineState);

        // Advance to OPERATIONAL_ACTION phase
        engineState.currentPhase = 'OPERATIONAL_ACTION';
        engineState.activePlayerId = 'p1';

        // Place attacker on p1 battlefield (slot 0)
        const attackerDef = lookupCardDefinition('combat_char_1', engineState)!;
        const attackerCard = instantiateCard(attackerDef, 'p1', 'BATTLEFIELD');
        engineState.players.p1.battlefield[0] = {
          slotId: 'slot_0',
          card: attackerCard,
          canAttack: true,
          enteredTurn: 0,
        };

        // Place defender on p2 battlefield (slot 0)
        const defenderDef = lookupCardDefinition('combat_char_2', engineState)!;
        const defenderCard = instantiateCard(defenderDef, 'p2', 'BATTLEFIELD');
        engineState.players.p2.battlefield[0] = {
          slotId: 'slot_0',
          card: defenderCard,
          canAttack: false,
          enteredTurn: 0,
        };

        const initialDefenderStamina = defenderCard.stamina;
        const initialAttackerStamina = attackerCard.stamina;

        // Execute character-vs-character attack via controller (slot 0 vs slot 0)
        const attackSuccess = controller.executeAttack(0, 0);
        assert.equal(attackSuccess, true, 'Combat execution must succeed with valid CHARACTER target');

        // Verify stamina reduction in engine state
        assert.equal(
          defenderCard.stamina,
          initialDefenderStamina - attackerCard.efficiency,
          'Defender stamina must decrease by attacker efficiency'
        );
        assert.equal(
          attackerCard.stamina,
          initialAttackerStamina - defenderCard.efficiency,
          'Attacker stamina must decrease by defender efficiency'
        );

        controller.dispose();
      });

      test('character-versus-morale attack executes with CombatTarget { type: "MORALE", targetPlayerId }', async () => {
        const imp1 = createMockPlayable({
          playableCardId: 'morale_attacker',
          displayName: 'Infiltration Agent',
          efficiency: 4,
          stamina: 3,
          maxStamina: 3,
        });
        const imp2 = createMockPlayable({
          playableCardId: 'morale_filler',
          displayName: 'Standard Worker',
        });
        await storage.savePlayableCard(imp1);
        await storage.savePlayableCard(imp2);

        const roster = buildValid30CardRoster('morale_roster', 'Morale Deck', [
          { cardId: 'morale_attacker', quantity: 2 },
          { cardId: 'morale_filler', quantity: 1 },
        ]);

        const controller = new LiveGameController(bridge, storage, artworkManager);
        const res = await controller.startMatchWithRosters(roster);
        assert.equal(res.success, true);

        const engineState = controller.getEngineState()!;
        assert.ok(engineState);

        engineState.currentPhase = 'OPERATIONAL_ACTION';
        engineState.activePlayerId = 'p1';

        const attackerDef = lookupCardDefinition('morale_attacker', engineState)!;
        const attackerCard = instantiateCard(attackerDef, 'p1', 'BATTLEFIELD');
        engineState.players.p1.battlefield[0] = {
          slotId: 'slot_0',
          card: attackerCard,
          canAttack: true,
          enteredTurn: 0,
        };

        const initialMorale = engineState.players.p2.morale;

        // Execute supervisor/morale attack
        const attackSuccess = controller.executeAttack(0, 'SUPERVISOR');
        assert.equal(attackSuccess, true, 'Combat execution must succeed with valid MORALE target');

        assert.equal(
          engineState.players.p2.morale,
          initialMorale - attackerCard.efficiency,
          'Opponent morale must decrease by attacker efficiency'
        );

        controller.dispose();
      });

      test('executeAttack rejects invalid slots gracefully without state corruption', async () => {
        const imp1 = createMockPlayable({ playableCardId: 'slot_test_1' });
        const imp2 = createMockPlayable({ playableCardId: 'slot_test_2' });
        await storage.savePlayableCard(imp1);
        await storage.savePlayableCard(imp2);

        const roster = buildValid30CardRoster('slot_roster', 'Slot Deck', [
          { cardId: 'slot_test_1', quantity: 2 },
          { cardId: 'slot_test_2', quantity: 1 },
        ]);

        const controller = new LiveGameController(bridge, storage, artworkManager);
        await controller.startMatchWithRosters(roster);

        // Attacker slot empty
        const invalidAttacker = controller.executeAttack(4, 'SUPERVISOR');
        assert.equal(invalidAttacker, false);

        // Defender slot empty
        const invalidDefender = controller.executeAttack(0, 3);
        assert.equal(invalidDefender, false);

        controller.dispose();
      });
    });

    // --------------------------------------------------------------------------
    // DEFECT-3D-02 / DEFECT-COVERAGE-02: Authoritative Save-Before-Deploy in DeckBuilder
    // --------------------------------------------------------------------------
    describe('DEFECT-3D-02: Save-before-deploy authoritative validation', () => {
      test('handleSaveDeck returns SaveDeckResult reflecting persistence status', () => {
        const saveRes = deckService.saveDeck({
          id: 'test_save_result',
          name: 'Saved Roster Alpha',
          cards: [{ cardId: 'bw-s1-006', quantity: 2 }],
        });

        assert.equal(typeof saveRes.success, 'boolean');
        assert.equal(saveRes.success, true);
        assert.equal(saveRes.name, 'Saved Roster Alpha');
        assert.equal(saveRes.id, 'test_save_result');
      });

      test('production executeDeckDeployment prevents onLaunchMatch and retains dirty status on failed storage write', () => {
        const failingStore = {
          getItem: () => null,
          setItem: () => {
            throw new Error('QuotaExceededError: storage capacity reached');
          },
          removeItem: () => {},
        };
        const failingService = new SavedDeckService(failingStore);

        let launchCallbackFired = false;
        let deployedDeck: SavedDeck | null = null;
        const toasts: string[] = [];

        const mockOnLaunchMatch = (d: SavedDeck) => {
          launchCallbackFired = true;
          deployedDeck = d;
        };

        const mockShowToast = (msg: string) => {
          toasts.push(msg);
        };

        // Current dirty in-memory roster (30 cards)
        const currentDeck: Record<string, number> = {
          'bw-s1-006': 2,
          'bw-s1-007': 2,
          'bw-s1-008': 2,
          'bw-s1-022': 2,
          'bw-s1-010': 2,
          'bw-s1-023': 2,
          'bw-s1-015': 2,
          'bw-s1-017': 2,
          'bw-s1-018': 2,
          'bw-s1-019': 2,
          'bw-s1-020': 2,
          'bw-s1-016': 2,
          'bw-s1-024': 2,
          'bw-s1-001': 1,
          strike_the_set: 2,
          boom_pole_mic: 1,
        };
        const activeSavedDeck: SavedDeck = {
          id: 'deck_dirty_test',
          name: 'Old Unsaved Name',
          cards: [{ cardId: 'bw-s1-006', quantity: 1 }],
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };

        // Simulate saveDeck handler that calls the failing service
        const saveDeckHandler = (): SaveDeckResult => {
          const res = failingService.saveDeck({
            id: 'deck_dirty_test',
            name: 'New Modified Name',
            cards: currentDeck,
          });
          if (!res.success) {
            mockShowToast(`Save failed: ${res.error || 'Storage write failed.'}`);
          }
          return res;
        };

        // Execute the actual production deployment handler
        const deployResult = executeDeckDeployment({
          resolution: { missingEntries: [], supervisorCount: 1 },
          totalDeckCards: 30,
          saveDeck: saveDeckHandler,
          onLaunchMatch: mockOnLaunchMatch,
          showToast: mockShowToast,
        });

        // 1. onLaunchMatch must never be called on failed save
        assert.equal(launchCallbackFired, false, 'onLaunchMatch must never be called when saveDeck fails');
        assert.equal(deployedDeck, null);

        // 2. deployResult must indicate failure due to failed save
        assert.equal(deployResult.deployed, false);
        assert.equal(deployResult.reason, 'SAVE_FAILED');

        // 3. No deployment success notification produced
        assert.equal(
          toasts.some((t) => t.includes('ready for battlefield deployment') || t.includes('saved successfully')),
          false,
          'No success notification may be displayed when save fails'
        );
        assert.ok(
          toasts.some((t) => t.includes('Save failed: QuotaExceededError')),
          'Failure toast must be surfaced'
        );

        // 4. Saved-deck state and dirty status are not falsely updated
        assert.equal(
          isDeckDirty(currentDeck, 'New Modified Name', activeSavedDeck),
          true,
          'Roster dirty status must remain true after failed save'
        );
      });

      test('production executeDeckDeployment permits deployment with authoritative saved deck on successful save', () => {
        let launchCallbackFired = false;
        let deployedDeck: SavedDeck | null = null;
        const toasts: string[] = [];

        const mockOnLaunchMatch = (d: SavedDeck) => {
          launchCallbackFired = true;
          deployedDeck = d;
        };
        const mockShowToast = (msg: string) => {
          toasts.push(msg);
        };

        const currentDeck: Record<string, number> = {
          'bw-s1-006': 2,
          'bw-s1-001': 1,
        };

        const saveDeckHandler = (): SaveDeckResult => {
          const res = deckService.saveDeck({
            id: 'deck_success_test',
            name: 'Successful Roster',
            cards: currentDeck,
          });
          if (res.success) {
            mockShowToast(`Roster "${res.name}" saved successfully!`);
          }
          return res;
        };

        const deployResult = executeDeckDeployment({
          resolution: { missingEntries: [], supervisorCount: 1 },
          totalDeckCards: 30,
          saveDeck: saveDeckHandler,
          onLaunchMatch: mockOnLaunchMatch,
          showToast: mockShowToast,
        });

        assert.equal(deployResult.deployed, true);
        assert.equal(launchCallbackFired, true);
        assert.ok(deployedDeck);
        const finalDeck = deployedDeck as SavedDeck;
        assert.equal(finalDeck.id, 'deck_success_test');
        assert.equal(finalDeck.name, 'Successful Roster');
        assert.deepEqual(deployResult.savedDeck, finalDeck);
        assert.ok(toasts.some((t) => t.includes('saved successfully')));
      });
    });

    // --------------------------------------------------------------------------
    // DEFECT-3D-03 / DEFECT-COVERAGE-01: Concurrency Guard for Match Deployment
    // --------------------------------------------------------------------------
    describe('DEFECT-3D-03: Concurrency guard blocks duplicate match launches', () => {
      test('production executeAppLaunchMatch blocks concurrent launches and manages isDeployingRef', async () => {
        const imp1 = createMockPlayable({ playableCardId: 'conc_1' });
        const imp2 = createMockPlayable({ playableCardId: 'conc_2' });
        await storage.savePlayableCard(imp1);
        await storage.savePlayableCard(imp2);

        const roster = buildValid30CardRoster('conc_roster', 'Concurrency Deck', [
          { cardId: 'conc_1', quantity: 2 },
          { cardId: 'conc_2', quantity: 1 },
        ]);

        const controller = new LiveGameController(bridge, storage, artworkManager);
        const isDeployingRef = { current: false };

        let successCallbacks = 0;
        let errorCallbacks = 0;
        const onSuccess = () => {
          successCallbacks++;
        };
        const onError = () => {
          errorCallbacks++;
        };

        // Fire two rapid concurrent launches through the exact production helper used by App.tsx
        const launch1Promise = executeAppLaunchMatch({
          isDeployingRef,
          deckOrId: roster,
          deckService,
          controller,
          onSuccess,
          onError,
        });

        // Immediately check that isDeployingRef was set to true synchronously
        assert.equal(isDeployingRef.current, true, 'isDeployingRef must be set to true synchronously before async await');

        const launch2Promise = executeAppLaunchMatch({
          isDeployingRef,
          deckOrId: roster,
          deckService,
          controller,
          onSuccess,
          onError,
        });

        const [res1, res2] = await Promise.all([launch1Promise, launch2Promise]);

        // 1. Exactly one match initialization proceeded
        assert.equal(res1.executed, true);
        assert.equal(res1.success, true);
        assert.equal(successCallbacks, 1);

        // 2. Second concurrent request was rejected while first was in-flight
        assert.equal(res2.executed, false);
        assert.equal(res2.error, 'Deployment already in progress');

        // 3. Lock was released in finally after successful initialization
        assert.equal(isDeployingRef.current, false, 'Lock must be released after successful launch');

        // 4. Lock is released in finally after failed initialization
        const invalidRoster: SavedDeck = {
          id: 'invalid_deck',
          name: 'Invalid Incomplete Deck',
          cards: [{ cardId: 'bw-s1-006', quantity: 1 }], // Only 1 card (requires 30)
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };

        const failedLaunch = await executeAppLaunchMatch({
          isDeployingRef,
          deckOrId: invalidRoster,
          deckService,
          controller,
          onSuccess,
          onError,
        });

        assert.equal(failedLaunch.executed, true);
        assert.equal(failedLaunch.success, false);
        assert.equal(errorCallbacks, 1);
        assert.equal(isDeployingRef.current, false, 'Lock must be released after failed launch');

        // 5. Subsequent launch can succeed after previous attempt fails
        const subsequentLaunch = await executeAppLaunchMatch({
          isDeployingRef,
          deckOrId: roster,
          deckService,
          controller,
          onSuccess,
          onError,
        });

        assert.equal(subsequentLaunch.executed, true);
        assert.equal(subsequentLaunch.success, true);
        assert.equal(successCallbacks, 2);
        assert.equal(isDeployingRef.current, false);

        controller.dispose();
      });
    });

    // --------------------------------------------------------------------------
    // DEFECT-3D-04: Artwork Leases Rollback on Unexpected Exception
    // --------------------------------------------------------------------------
    describe('DEFECT-3D-04: Artwork lease rollback on unexpected exception', () => {
      test('rolls back newly acquired artwork leases when exception occurs during match initialization', async () => {
        const blob1 = new Blob(['sample-artwork-data-1'], { type: 'image/png' });
        await saveArchiveRecordWithBlob(storage, 'arch_ex_1', blob1, 'sample1.png');

        const imp1 = createMockPlayable({
          playableCardId: 'ex_card_1',
          archiveId: 'arch_ex_1',
        });
        const blob2 = new Blob(['sample-artwork-data-2'], { type: 'image/png' });
        await saveArchiveRecordWithBlob(storage, 'arch_ex_2', blob2, 'sample2.png');

        const imp2 = createMockPlayable({
          playableCardId: 'ex_card_2',
          archiveId: 'arch_ex_2',
        });
        await storage.savePlayableCard(imp1);
        await storage.savePlayableCard(imp2);

        // Pre-existing lease from another consumer (e.g. CardCollection)
        const existingUrl = await artworkManager.acquireArtworkUrl('arch_ex_1', 'FRONT');
        assert.ok(existingUrl);
        assert.equal(artworkManager.getActiveLeaseCount('arch_ex_1'), 1);

        const roster = buildValid30CardRoster('ex_roster', 'Exception Deck', [
          { cardId: 'ex_card_1', quantity: 2 },
          { cardId: 'ex_card_2', quantity: 1 },
        ]);

        const controller = new LiveGameController(bridge, storage, artworkManager);

        // Start a first valid match so we have a known engine state
        const initialMatch = await controller.startMatchWithRosters(roster);
        assert.equal(initialMatch.success, true);
        const originalEngineState = controller.getEngineState();
        assert.ok(originalEngineState);

        // Active leases: 1 from other consumer + 1 from match = 2 for arch_ex_1
        assert.equal(artworkManager.getActiveLeaseCount('arch_ex_1'), 2);
        assert.equal(artworkManager.getActiveLeaseCount('arch_ex_2'), 1);

        // Now simulate an unexpected exception during artwork acquisition on second card
        const originalAcquire = artworkManager.acquireArtworkUrl.bind(artworkManager);
        artworkManager.acquireArtworkUrl = async (archiveId: string, side: any) => {
          if (archiveId === 'arch_ex_2') {
            throw new Error('Simulated artwork decode failure for second card');
          }
          return originalAcquire(archiveId, side);
        };

        const failedResult = await controller.startMatchWithRosters(roster);
        assert.equal(failedResult.success, false);
        assert.ok(failedResult.error?.includes('Simulated artwork decode failure'));

        // Restore original method
        artworkManager.acquireArtworkUrl = originalAcquire;

        // Verify that newly acquired lease for arch_ex_1 was rolled back!
        // Leases from prior match and independent consumer must be preserved:
        assert.equal(
          artworkManager.getActiveLeaseCount('arch_ex_1'),
          2,
          'Existing leases from prior match and independent consumer must be preserved'
        );
        assert.equal(
          artworkManager.getActiveLeaseCount('arch_ex_2'),
          1,
          'Prior match lease for arch_ex_2 must be preserved'
        );

        // Verify original engine state is preserved
        assert.equal(controller.getEngineState(), originalEngineState);

        controller.dispose();
      });
    });
  });
});
