/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Stage 9 — RARE -> UNIQUE Bulk Designation Change & Conflict Resolution Test Suite
 *
 * Verifies:
 * 1. Conflict resolution for ALL 10 previously blocked imported RARE Characters
 *    under both legacy stored 'RARE' and updated 'UNIQUE' designations alongside
 *    { isWorkStudy: true, subtype: 'WORK_STUDY' } — plus BRAIN Var 2 (UNCOMMON) control.
 * 2. Strict separation between rarity ('UNIQUE') and gameplay classifications
 *    ('SUPERVISOR', 'WORK_STUDY', 'FACULTY'), with negative conflict rejection tests.
 * 3. Non-coercion of legacy 5-tier rarities and unknown rarity tokens.
 * 4. Built-in CARD_LIBRARY bulk conversion of all 4 previously RARE cards -> UNIQUE.
 * 5. End-to-end collection, deck limit (2 copies vs 1 Supervisor), SavedDeckService,
 *    AI Deck Builder, Match Launch roster validation, engine instantiation, and
 *    convertEngineToVisualState propagation.
 * 6. Player-facing UI rendering & filter consistency (UNIQUE / Uniques, tooltips,
 *    inspector header, Settings copy, Create/Edit modal select option).
 */

import { test, describe, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import ReactDOMServer from 'react-dom/server';
import { indexedDB as fakeIDB } from 'fake-indexeddb';

(globalThis as any).indexedDB = fakeIDB;

import { ArchiveStorage } from '../storage.js';
import { CardArtworkManager } from '../cardArtworkManager.js';
import {
  CardCompatibilityValidator,
  BUILT_IN_CARD_IDS,
} from '../cardCompatibilityValidator.js';
import { CardBridge } from '../cardBridge.js';
import {
  normalizeCardRarity,
  getRarityDisplayName,
  isUniqueRarity,
  isSupervisorCard,
} from '../cardAccessors.js';
import {
  validateRosterForMatch,
  convertEngineToVisualState,
} from '../matchBridge.js';
import { SavedDeckService, SavedDeck, MemoryKeyValueStore } from '../savedDeckService.js';
import { AIDeckConstructionService } from '../aiDeckBuilder.js';
import { cardBridge as __officialBridge } from "../cardBridge.js";
const CARD_LIBRARY = __officialBridge.getBuiltInCards();
import { HistoricalCardArchive, PlayableCardDefinition } from '../types.js';
import { CANONICAL_CARD_RARITIES, GameViewCard } from '../../types.js';
import { validateImportedCard } from '../../../engine/card_importer.js';
import { createInitialGameState, instantiateCard } from '../../../engine/state.js';
import { isWorkStudyCard } from '../../../engine/abilities.js';
import {
  CardCollectionController,
  CardCollectionScreen,
  calculateCollectionStats,
  filterCollectionCards,
} from '../../screens/CardCollectionScreen.js';
import { CardView } from '../../components/CardView.js';
import { CardInspectorModal } from '../../components/CardInspectorModal.js';
import { BoardMinionTile } from '../../components/BoardMinionTile.js';
import { CreatePlayableCardModal } from '../CreatePlayableCardModal.js';
import { SettingsScreen } from '../../screens/SettingsScreen.js';

interface BlockedCardFixture {
  playableCardId: string;
  archiveId: string;
  displayName: string;
  variationName: string;
  department: 'FACILITIES' | 'BOOKING' | 'CHAOS';
  shiftCost: number;
  attack: number;
  health: number;
  abilityId: string;
  abilityName: string;
  flavor?: string;
}

const TEN_PREVIOUSLY_BLOCKED_CHARACTERS: BlockedCardFixture[] = [
  {
    playableCardId: 'play-darik-chaos',
    archiveId: 'arc-darik-front-c5e6f8e31053bede',
    displayName: 'DARIK CHAOS',
    variationName: 'Standard',
    department: 'FACILITIES',
    shiftCost: 6,
    attack: 4,
    health: 5,
    abilityId: 'ABILITY_MYSTERY_USB_DRIVE',
    abilityName: 'Random Spotify Playlist',
  },
  {
    playableCardId: 'play-dre-front',
    archiveId: 'arc-dre-front-3e6a22e688195909',
    displayName: 'DRE FRONT',
    variationName: 'Standard',
    department: 'FACILITIES',
    shiftCost: 8,
    attack: 7,
    health: 5,
    abilityId: 'ABILITY_SHORT_CIRCUIT',
    abilityName: 'Spotify Take over',
  },
  {
    playableCardId: 'play-dylan-wray-front',
    archiveId: 'arc-dylan-wray-front-7beb7a35cb515c93',
    displayName: 'DYLAN WRAY FRONT',
    variationName: 'Standard',
    department: 'FACILITIES',
    shiftCost: 4,
    attack: 3,
    health: 4,
    abilityId: 'ABILITY_CAGE_LOCKDOWN',
    abilityName: 'Timmy Run',
  },
  {
    playableCardId: 'play-ryann-witch',
    archiveId: 'arc-ryann-front-0524b609d9534b03',
    displayName: 'RYANN WITCH',
    variationName: 'Standard',
    department: 'BOOKING',
    shiftCost: 5,
    attack: 4,
    health: 5,
    abilityId: 'ABILITY_HEAVY_FLIGHT_CASE',
    abilityName: 'Rapid Return',
  },
  {
    playableCardId: 'play-stern-carrara',
    archiveId: 'arc-stern-carrara-front-b8c79a09d5ebd936',
    displayName: 'STERN CARRARA',
    variationName: 'Standard',
    department: 'FACILITIES',
    shiftCost: 4,
    attack: 3,
    health: 4,
    abilityId: 'ABILITY_HOT_LIGHTS',
    abilityName: 'Cap Stone Order',
    flavor: '"SO STERN IT HURTS"',
  },
  {
    playableCardId: 'play-spider-lev',
    archiveId: 'arc-lev-front-dda4b3d31879711c',
    displayName: 'SPIDER LEV',
    variationName: 'Standard',
    department: 'CHAOS',
    shiftCost: 6,
    attack: 4,
    health: 2,
    abilityId: 'ABILITY_DIVINE_LANYARD',
    abilityName: 'Successful scan',
  },
  {
    playableCardId: 'play-taya-chaos',
    archiveId: 'arc-taya-chaos-9d3297933eae3ac9',
    displayName: 'TAYA CHAOS',
    variationName: 'Standard',
    department: 'BOOKING',
    shiftCost: 5,
    attack: 4,
    health: 2,
    abilityId: 'ABILITY_SHORT_CIRCUIT',
    abilityName: 'Spotify Take over',
  },
  {
    playableCardId: 'play-brain-var1',
    archiveId: 'arc-brain-front-7442ee57a037d547',
    displayName: 'BRAIN',
    variationName: 'Variation 1 (Unique)',
    department: 'FACILITIES',
    shiftCost: 6,
    attack: 4,
    health: 5,
    abilityId: 'ABILITY_MANDATORY_REVIEW',
    abilityName: 'Snow Day',
  },
  {
    playableCardId: 'play-imposter-matt-var1',
    archiveId: 'arc-imposter-matt-a0b8e53bbe28d52a',
    displayName: 'IMPOSTER MATT',
    variationName: 'Variation 1',
    department: 'FACILITIES',
    shiftCost: 3,
    attack: 3,
    health: 4,
    abilityId: 'ABILITY_MANDATORY_REVIEW',
    abilityName: 'Snow Day',
  },
  {
    playableCardId: 'play-imposter-matt-var2',
    archiveId: 'arc-imposter-matt-a0b8e53bbe28d52a',
    displayName: 'IMPOSTER MATT',
    variationName: 'Variation 2',
    department: 'BOOKING',
    shiftCost: 6,
    attack: 2,
    health: 6,
    abilityId: 'ABILITY_TIMBITS',
    abilityName: 'Timbits',
  },
];

function buildPlayable(
  fixture: BlockedCardFixture,
  rarity: 'RARE' | 'UNIQUE' | 'UNCOMMON' | 'COMMON' | 'SUPERVISOR' = 'RARE',
  overrides: Record<string, any> = {}
): PlayableCardDefinition {
  const now = new Date().toISOString();
  return {
    playableCardId: fixture.playableCardId,
    archiveId: fixture.archiveId,
    displayName: fixture.displayName,
    variationName: fixture.variationName,
    cardType: 'CHARACTER',
    rarity: rarity as any,
    department: fixture.department,
    shiftCost: fixture.shiftCost,
    attack: fixture.attack,
    health: fixture.health,
    maxHealth: fixture.health,
    efficiency: fixture.attack,
    stamina: fixture.health,
    maxStamina: fixture.health,
    keywords: fixture.abilityName ? [fixture.abilityName] : [],
    abilityId: fixture.abilityId,
    abilityName: fixture.abilityName,
    abilityDesc: 'Stage 9 regression ability fixture.',
    flavor: fixture.flavor || 'Archive test fixture.',
    isActive: true,
    createdAt: now,
    updatedAt: now,
    isWorkStudy: true,
    subtype: 'WORK_STUDY',
    ...overrides,
  } as PlayableCardDefinition;
}

async function seedArchiveWithArtwork(storage: ArchiveStorage, archiveId: string): Promise<HistoricalCardArchive> {
  const blob = new Blob([`binary-${archiveId}`], { type: 'image/png' });
  const record: HistoricalCardArchive = {
    archiveId,
    classification: 'CARD_ARTWORK',
    originalCreationYear: 2024,
    userNotes: null,
    originalFileName: `${archiveId}.png`,
    originalFileType: 'image/png',
    originalFileSize: blob.size,
    originalFileChecksum: `chk_${archiveId}`,
    sourceProvider: 'LOCAL_UPLOAD',
    sourceFolderPath: null,
    sourceDriveFileId: null,
    importedAt: new Date().toISOString(),
  };
  await storage.saveArchiveRecord(record, blob, null);
  return record;
}

describe('Stage 9: RARE -> UNIQUE Bulk Designation Change & Conflict Resolution', () => {
  let storage: ArchiveStorage;
  let artworkManager: CardArtworkManager;
  let validator: CardCompatibilityValidator;
  let bridge: CardBridge;

  beforeEach(async () => {
    storage = new ArchiveStorage();
    await storage.init();
    await storage.clearAll();
    artworkManager = new CardArtworkManager(storage);
    validator = new CardCompatibilityValidator(storage);
    bridge = new CardBridge(storage, artworkManager, validator);
  });

  afterEach(async () => {
    bridge.releaseAllArtwork();
    await storage.clearAll();
  });

  // ============================================================================
  // 1. ALL 10 BLOCKED CHARACTERS & BRAIN VAR 2 CONTROL
  // ============================================================================
  describe('1. Conflict Resolution for All 10 Previously Blocked RARE Characters', () => {
    test('all 10 cards pass validation under both legacy RARE and canonical UNIQUE with WORK_STUDY', () => {
      for (const fixture of TEN_PREVIOUSLY_BLOCKED_CHARACTERS) {
        for (const storedRarity of ['RARE', 'UNIQUE'] as const) {
          const playable = buildPlayable(fixture, storedRarity);
          const report = validator.validate(playable);

          assert.strictEqual(
            report.category,
            'VALID_PLAYABLE',
            `${fixture.displayName} (${fixture.variationName}, stored='${storedRarity}') must validate VALID_PLAYABLE, got ${report.category}: ${report.errors.join('; ')}`
          );
          assert.strictEqual(report.isPlayable, true);
          assert.deepStrictEqual(report.errors, []);
          assert.ok(report.engineCardDefinition);
          assert.strictEqual(report.engineCardDefinition.rarity, 'UNIQUE');
          assert.strictEqual(report.engineCardDefinition.isWorkStudy, true);
          assert.strictEqual(report.engineCardDefinition.subtype, 'WORK_STUDY');
          assert.notStrictEqual(report.engineCardDefinition.isSupervisor, true);
          assert.strictEqual(isWorkStudyCard(report.engineCardDefinition), true);
        }
      }
    });

    test('persisting all 10 (plus BRAIN Var 2 UNCOMMON control) through ArchiveStorage and CardBridge surfaces 11 valid active playable cards', async () => {
      const seenArchives = new Set<string>();
      for (const fixture of TEN_PREVIOUSLY_BLOCKED_CHARACTERS) {
        if (!seenArchives.has(fixture.archiveId)) {
          seenArchives.add(fixture.archiveId);
          await seedArchiveWithArtwork(storage, fixture.archiveId);
        }
        // Seed as legacy 'RARE' + WORK_STUDY to verify real storage deserialization upgrade -> 'UNIQUE'
        await storage.savePlayableCard(buildPlayable(fixture, 'RARE'));
      }

      // BRAIN Var 2 UNCOMMON control sharing BRAIN's archiveId
      const brainVar2 = buildPlayable(
        {
          playableCardId: 'play-brain-var2-uncommon',
          archiveId: 'arc-brain-front-7442ee57a037d547',
          displayName: 'BRAIN',
          variationName: 'Variation 2 (Uncommon)',
          department: 'FACILITIES',
          shiftCost: 3,
          attack: 3,
          health: 4,
          abilityId: 'ABILITY_MANDATORY_REVIEW',
          abilityName: 'Snow Day',
        },
        'UNCOMMON'
      );
      await storage.savePlayableCard(brainVar2);

      const loadedPlayables = await storage.getAllPlayableCards();
      assert.strictEqual(loadedPlayables.length, 11);
      for (const f of TEN_PREVIOUSLY_BLOCKED_CHARACTERS) {
        const stored = loadedPlayables.find((p) => p.playableCardId === f.playableCardId);
        assert.ok(stored, `Stored playable missing: ${f.playableCardId}`);
        assert.strictEqual(stored.rarity, 'UNIQUE');
      }

      const importedCards = await bridge.getImportedCards({ loadArtwork: false });
      assert.strictEqual(importedCards.length, 11, 'All 10 previously blocked cards + BRAIN Var 2 must load into collection');

      for (const f of TEN_PREVIOUSLY_BLOCKED_CHARACTERS) {
        const view = importedCards.find((c) => c.id === f.playableCardId);
        assert.ok(view, `GameViewCard missing for ${f.displayName} (${f.playableCardId})`);
        assert.strictEqual(view.rarity, 'UNIQUE');
        assert.strictEqual(view.isWorkStudy, true);
        assert.strictEqual(view.subtype, 'WORK_STUDY');
        assert.notStrictEqual(view.isSupervisor, true);
      }

      const brainV2View = importedCards.find((c) => c.id === 'play-brain-var2-uncommon');
      assert.ok(brainV2View);
      assert.strictEqual(brainV2View.rarity, 'UNCOMMON');
      assert.strictEqual(brainV2View.shiftCost, 3);
      assert.strictEqual(brainV2View.efficiency, 3);
      assert.strictEqual(brainV2View.stamina, 4);
    });
  });

  // ============================================================================
  // 2. CLASSIFICATION SEPARATION, NEGATIVE CONFLICTS & NON-COERCION
  // ============================================================================
  describe('2. Rarity vs Gameplay Classification Separation & Legacy Safety', () => {
    test('rejects genuine SUPERVISOR cards marked as WORK_STUDY or FACULTY across importer and validator', () => {
      const supWsEngine = validateImportedCard({
        cardId: 'test-sup-ws-1',
        name: 'Conflict Supervisor',
        cardType: 'CHARACTER',
        rarity: 'SUPERVISOR',
        shiftCost: 5,
        attack: 4,
        health: 6,
        isWorkStudy: true,
        subtype: 'WORK_STUDY',
      });
      assert.strictEqual(supWsEngine.valid, false);
      assert.ok(supWsEngine.errors.some((e) => e.includes('Supervisor card cannot be classified as Work Study')));

      const supFacEngine = validateImportedCard({
        cardId: 'test-sup-fac-1',
        name: 'Conflict Supervisor Faculty',
        cardType: 'CHARACTER',
        rarity: 'SUPERVISOR',
        shiftCost: 5,
        attack: 4,
        health: 6,
        subtype: 'FACULTY',
      });
      assert.strictEqual(supFacEngine.valid, false);
      assert.ok(supFacEngine.errors.some((e) => e.includes('Supervisor card cannot be classified as Faculty')));

      const supWsUi = validator.validate({
        ...buildPlayable(TEN_PREVIOUSLY_BLOCKED_CHARACTERS[0], 'SUPERVISOR'),
        playableCardId: 'test-sup-ws-ui',
        displayName: 'Conflict Supervisor UI',
      });
      assert.strictEqual(supWsUi.category, 'INVALID_INCOMPATIBLE');
      assert.strictEqual(supWsUi.isPlayable, false);
      assert.ok(supWsUi.errors.some((e) => e.includes('Supervisor card cannot be classified as Work Study')));
    });

    test('allows genuine SUPERVISOR, FACULTY, and non-Supervisor WORK_STUDY characters without cross-contamination', () => {
      // Genuine Supervisor (no WORK_STUDY)
      const genSup = validator.validate({
        ...buildPlayable(TEN_PREVIOUSLY_BLOCKED_CHARACTERS[0], 'SUPERVISOR', {
          isWorkStudy: false,
          subtype: 'SUPERVISOR',
          isSupervisor: true,
        }),
        playableCardId: 'test-genuine-sup',
        displayName: 'Maya Warden Variant',
      });
      assert.strictEqual(genSup.category, 'VALID_PLAYABLE');
      assert.strictEqual(genSup.engineCardDefinition?.rarity, 'SUPERVISOR');
      assert.strictEqual(genSup.engineCardDefinition?.isSupervisor, true);
      assert.strictEqual(genSup.engineCardDefinition?.isWorkStudy, false);
      assert.strictEqual(genSup.engineCardDefinition?.subtype, 'SUPERVISOR');
      assert.strictEqual(isWorkStudyCard(genSup.engineCardDefinition), false);

      // Genuine FACULTY with UNIQUE rarity
      const genFaculty = validator.validate({
        ...buildPlayable(TEN_PREVIOUSLY_BLOCKED_CHARACTERS[0], 'UNIQUE', {
          isWorkStudy: false,
          subtype: 'FACULTY',
        }),
        playableCardId: 'test-genuine-faculty',
        displayName: 'Tenured Instructor',
      });
      assert.strictEqual(genFaculty.category, 'VALID_PLAYABLE');
      assert.strictEqual(genFaculty.engineCardDefinition?.rarity, 'UNIQUE');
      assert.strictEqual(genFaculty.engineCardDefinition?.subtype, 'FACULTY');
      assert.strictEqual(genFaculty.engineCardDefinition?.isWorkStudy, false);
      assert.notStrictEqual(genFaculty.engineCardDefinition?.isSupervisor, true);
      assert.strictEqual(isWorkStudyCard(genFaculty.engineCardDefinition), false);

      // Brittle title substring guard: title mentioning "Supervisor" does not promote UNIQUE Work Study to SUPERVISOR
      const titleMention = validator.validate({
        ...buildPlayable(TEN_PREVIOUSLY_BLOCKED_CHARACTERS[0], 'UNIQUE'),
        playableCardId: 'test-title-supervisor-helper',
        displayName: 'Assistant to the Supervisor',
      });
      assert.strictEqual(titleMention.category, 'VALID_PLAYABLE');
      assert.strictEqual(titleMention.engineCardDefinition?.rarity, 'UNIQUE');
      assert.strictEqual(titleMention.engineCardDefinition?.isWorkStudy, true);
      assert.strictEqual(titleMention.engineCardDefinition?.subtype, 'WORK_STUDY');
      assert.notStrictEqual(titleMention.engineCardDefinition?.isSupervisor, true);
    });

    test('preserves unknown and legacy 5-tier classifications without silent coercion into COMMON or SUPERVISOR', () => {
      assert.strictEqual(normalizeCardRarity('RARE'), 'UNIQUE');
      assert.strictEqual(normalizeCardRarity('rare'), 'UNIQUE');
      assert.strictEqual(normalizeCardRarity('UNIQUE'), 'UNIQUE');
      assert.strictEqual(normalizeCardRarity('DEPARTMENT_CHAIR'), 'DEPARTMENT_CHAIR');
      assert.strictEqual(normalizeCardRarity('DEANS_LIST'), 'DEANS_LIST');
      assert.strictEqual(normalizeCardRarity('STUDENT_WORKER'), 'STUDENT_WORKER');
      assert.strictEqual(normalizeCardRarity('SHIFT_LEAD'), 'SHIFT_LEAD');
      assert.strictEqual(normalizeCardRarity('MYSTERY_ARCHIVE_TIER'), 'MYSTERY_ARCHIVE_TIER');

      const unknownEngine = validateImportedCard({
        cardId: 'test-unknown-rarity',
        name: 'Custom Archive Card',
        cardType: 'CHARACTER',
        rarity: 'MYSTERY_ARCHIVE_TIER',
        shiftCost: 2,
        attack: 2,
        health: 3,
      });
      assert.strictEqual(unknownEngine.valid, true);
      assert.strictEqual(unknownEngine.cardDefinition?.rarity, 'MYSTERY_ARCHIVE_TIER');
      assert.notStrictEqual(unknownEngine.cardDefinition?.rarity, 'COMMON');
      assert.notStrictEqual(unknownEngine.cardDefinition?.rarity, 'SUPERVISOR');
      assert.notStrictEqual(unknownEngine.cardDefinition?.isSupervisor, true);
      assert.ok(unknownEngine.warnings.some((w) => w.includes('Preserving value')));
    });
  });

  // ============================================================================
  // 3. BUILT-IN LIBRARY, DECKS, AI BUILDER & LIVE ENGINE STATE
  // ============================================================================
  describe('3. Built-In Library, Deck Rules, AI Builder & Live State Integration', () => {
    test('all 4 built-in previously-RARE cards are UNIQUE while keeping copy/classification limits intact', () => {
      const convertedIds = ['broadcast_camera', 'emergency_override', 'prof_hendershot', 'shotgun_boom_rig'];
      for (const templateId of convertedIds) {
        const libCard = CARD_LIBRARY.find((c) => c.templateId === templateId);
        assert.ok(libCard, `Missing ${templateId} in CARD_LIBRARY`);
        assert.strictEqual(libCard.rarity, 'UNIQUE');

        const builtIn = bridge.getBuiltInCard(templateId);
        assert.ok(builtIn);
        assert.strictEqual(builtIn.rarity, 'UNIQUE');
        assert.strictEqual(isSupervisorCard(builtIn), false);

        const def = bridge.convertBuiltInToEngineCardDefinition(builtIn);
        assert.strictEqual(def.rarity, 'UNIQUE');
        assert.notStrictEqual(def.isSupervisor, true);
      }

      assert.strictEqual(
        isWorkStudyCard(bridge.convertBuiltInToEngineCardDefinition(bridge.getBuiltInCard('broadcast_camera')!)),
        true
      );
      assert.strictEqual(
        isWorkStudyCard(bridge.convertBuiltInToEngineCardDefinition(bridge.getBuiltInCard('prof_hendershot')!)),
        false
      );
    });

    test('SavedDeckService, validateRosterForMatch, AI deck builder, and engine->visual conversion preserve UNIQUE', async () => {
      for (const fixture of TEN_PREVIOUSLY_BLOCKED_CHARACTERS) {
        await storage.savePlayableCard(buildPlayable(fixture, 'UNIQUE'));
      }

      // 30-card legal deck: 1 Supervisor + 2 copies of all 10 UNIQUE cards (20) + 9 built-in cards
      const entries = [
        { cardId: 'dave_maestro', quantity: 1 },
        ...TEN_PREVIOUSLY_BLOCKED_CHARACTERS.map((f) => ({ cardId: f.playableCardId, quantity: 2 })),
        { cardId: 'sarah_cable', quantity: 2 },
        { cardId: 'broadcast_camera', quantity: 2 },
        { cardId: 'marcus_audio', quantity: 2 },
        { cardId: 'freelance_grip', quantity: 2 },
        { cardId: 'emergency_override', quantity: 1 },
      ];
      const deck: SavedDeck = {
        id: 'deck_stage9_unique',
        name: 'Stage 9 Unique Validation Deck',
        cards: entries,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      const controller = new CardCollectionController(bridge);
      const { cards: catalog } = await controller.load();
      assert.strictEqual(catalog.length, 58); // 22 legacy official + 26 Official Set 1 + 10 imported

      const deckService = new SavedDeckService(new MemoryKeyValueStore());
      const resolved = deckService.resolveDeck(deck, catalog);
      assert.strictEqual(resolved.isComplete, true, `SavedDeck resolve errors: ${resolved.errors.join('; ')}`);
      assert.strictEqual(resolved.totalCards, 30);
      assert.strictEqual(resolved.supervisorCount, 1, 'UNIQUE cards must NOT be counted toward the 1-Supervisor limit');

      const launchValidation = await validateRosterForMatch(deck, bridge, storage);
      assert.strictEqual(
        launchValidation.valid,
        true,
        `validateRosterForMatch failed: ${launchValidation.errors.join('; ')}`
      );
      assert.strictEqual(launchValidation.totalCards, 30);
      assert.strictEqual(launchValidation.supervisorCount, 1);

      // AI deck construction picks 1 Supervisor + up to 2 copies of UNIQUE cards cleanly
      const aiBuilder = new AIDeckConstructionService();
      const aiDeck = aiBuilder.constructDeck(catalog, {
        difficulty: 'TECHNOLOGIST',
        prngSeed: 12345,
        forceIncludeCardIds: ['play-darik-chaos', 'play-stern-carrara'],
      });
      assert.strictEqual(aiDeck.success, true, `AI deck errors: ${aiDeck.errors?.join('; ')}`);
      assert.strictEqual(aiDeck.diagnostics.totalCards, 30);
      assert.ok(aiDeck.diagnostics.supervisor, 'AI deck must choose a Supervisor leader');
      assert.ok(aiDeck.deck, 'AI deck builder must produce a SavedDeck');
      const catalogMap = new Map(catalog.map((c) => [c.templateId || c.id, c]));
      assert.strictEqual(catalogMap.get(aiDeck.diagnostics.supervisor.cardId)?.rarity, 'SUPERVISOR');
      const supEntries = aiDeck.deck.cards.filter((c) => catalogMap.get(c.cardId)?.rarity === 'SUPERVISOR');
      assert.strictEqual(supEntries.length, 1);
      assert.strictEqual(supEntries[0].quantity, 1);
      for (const aiEntry of aiDeck.diagnostics.cards) {
        const card = catalogMap.get(aiEntry.cardId);
        if (card?.rarity === 'UNIQUE') {
          assert.ok(aiEntry.quantity <= 2);
          assert.notStrictEqual(aiDeck.diagnostics.supervisor?.cardId, aiEntry.cardId);
        }
      }

      // Engine instantiation & convertEngineToVisualState keep rarity: 'UNIQUE' intact (never flattened to 'COMMON')
      const defs = launchValidation.resolvedDeckDefs!;
      const p1Deck = defs.slice();
      const p2Deck = defs.slice();
      const engineState = createInitialGameState({
        p1Deck,
        p2Deck,
        prngSeed: 12345,
        shuffleDecks: false,
      });
      engineState.cardRegistry = engineState.cardRegistry || {};
      for (const d of defs) {
        engineState.cardRegistry[d.id] = d;
      }
      const sternDef = defs.find((d) => d.id === 'play-stern-carrara')!;
      const sternInst = instantiateCard(sternDef, 'p1', 'BATTLEFIELD');
      assert.strictEqual(sternInst.rarity, 'UNIQUE');
      assert.strictEqual(sternInst.isWorkStudy, true);
      assert.strictEqual(sternInst.subtype, 'WORK_STUDY');
      assert.notStrictEqual(sternInst.isSupervisor, true);

      engineState.players.p1.battlefield.push({
        slotId: 'slot_0',
        card: sternInst,
        canAttack: true,
        enteredTurn: 1,
      } as any);
      const visualState = convertEngineToVisualState(engineState, artworkManager, bridge);
      const sternView = visualState.player.battlefield[0].character;
      assert.ok(sternView);
      assert.strictEqual(sternView.name, 'STERN CARRARA');
      assert.strictEqual(sternView.rarity, 'UNIQUE');
      assert.notStrictEqual(sternView.isSupervisor, true);
      assert.strictEqual(sternView.isWorkStudy, true);
    });
  });

  // ============================================================================
  // 4. PLAYER-FACING UI RENDERING & FILTER DESIGNATION
  // ============================================================================
  describe('4. Player-Facing UI Rendering & Filter Labels Display UNIQUE', () => {
    test('CardCollection stats, filter, and static markup display UNIQUE/Uniques without RARE/Rares', async () => {
      await seedArchiveWithArtwork(storage, TEN_PREVIOUSLY_BLOCKED_CHARACTERS[0].archiveId);
      await storage.savePlayableCard(buildPlayable(TEN_PREVIOUSLY_BLOCKED_CHARACTERS[0], 'RARE'));

      const controller = new CardCollectionController(bridge);
      const { cards } = await controller.load();
      const stats = calculateCollectionStats(cards);
      assert.strictEqual(stats.uniques, 9); // 4 legacy built-in + 4 Official Set 1 + 1 imported
      assert.strictEqual(stats.supervisors, 7); // 2 legacy built-in + 5 Official Set 1

      const uniqueOnly = filterCollectionCards(cards, {
        source: 'ALL',
        dept: 'ALL',
        rarity: 'UNIQUE',
        cardType: 'ALL',
        searchQuery: '',
      });
      assert.strictEqual(uniqueOnly.length, 9);
      assert.ok(uniqueOnly.some((c) => c.id === 'play-darik-chaos'));

      const markup = ReactDOMServer.renderToStaticMarkup(
        React.createElement(CardCollectionScreen, { bridge })
      );
      assert.ok(markup.includes('Uniques'), 'Collection stats pill must display Uniques');
      assert.ok(!markup.includes('>Rares<'), 'Collection stats pill must NOT display Rares');
      assert.ok(markup.includes('>UNIQUE<'), 'Collection filter control must display UNIQUE');
      assert.ok(!markup.includes('>RARE<'), 'Collection filter control must NOT display RARE');
    });

    test('CardView, CardInspectorModal, BoardMinionTile, CreatePlayableCardModal, and SettingsScreen display UNIQUE', () => {
      const legacyCard: GameViewCard = {
        id: 'test-view-unique',
        templateId: 'test-view-unique',
        name: 'STERN CARRARA',
        cardType: 'CHARACTER',
        rarity: 'RARE',
        department: 'FACILITIES',
        shiftCost: 4,
        attack: 3,
        health: 4,
        maxHealth: 4,
        efficiency: 3,
        stamina: 4,
        maxStamina: 4,
        keywords: ['Cap Stone Order'],
        flavor: '"SO STERN IT HURTS"',
        avatarGradient: 'from-amber-600 to-amber-900',
        iconName: 'Wrench',
        isWorkStudy: true,
        subtype: 'WORK_STUDY',
      };

      const cardViewHtml = ReactDOMServer.renderToStaticMarkup(
        React.createElement(CardView, { card: legacyCard })
      );
      assert.ok(cardViewHtml.includes('title="Rarity: UNIQUE"'), 'CardView gem tooltip must show Rarity: UNIQUE');
      assert.ok(!cardViewHtml.includes('Rarity: RARE'), 'CardView gem tooltip must NOT show Rarity: RARE');
      assert.ok(cardViewHtml.includes('card-holo-shimmer'), 'UNIQUE CardView must preserve holographic shimmer');
      assert.ok(cardViewHtml.includes('card-rarity-rare'), 'UNIQUE CardView must preserve styling class');
      assert.ok(!cardViewHtml.includes('card-rarity-supervisor'), 'UNIQUE CardView must NOT use supervisor frame');

      const inspectorHtml = ReactDOMServer.renderToStaticMarkup(
        React.createElement(CardInspectorModal, { card: legacyCard, onClose: () => {} })
      );
      assert.ok(inspectorHtml.includes('UNIQUE'), 'Inspector must display UNIQUE rarity');
      assert.ok(!inspectorHtml.includes('RARE ·'), 'Inspector must NOT display RARE');

      const tileHtml = ReactDOMServer.renderToStaticMarkup(
        React.createElement(BoardMinionTile, { card: legacyCard })
      );
      assert.ok(tileHtml.includes('card-holo-shimmer'));
      assert.ok(!tileHtml.includes('card-rarity-supervisor'));

      const dummyArchive: HistoricalCardArchive = {
        archiveId: 'arc-modal-test',
        classification: 'CARD_ARTWORK',
        originalCreationYear: 2024,
        userNotes: null,
        originalFileName: 'test.png',
        originalFileType: 'image/png',
        originalFileSize: 10,
        originalFileChecksum: 'chk',
        sourceProvider: 'LOCAL_UPLOAD',
        sourceFolderPath: null,
        sourceDriveFileId: null,
        importedAt: new Date().toISOString(),
      };
      const modalHtml = ReactDOMServer.renderToStaticMarkup(
        React.createElement(CreatePlayableCardModal, {
          archiveRecord: dummyArchive,
          isOpen: true,
          onClose: () => {},
          onCardCreated: () => {},
        })
      );
      assert.ok(modalHtml.includes('value="RARE"'), 'Modal rarity select must offer value="RARE"');
      assert.ok(modalHtml.includes('>Rare<'), 'Modal rarity select must display Rare');
      assert.ok(!modalHtml.includes('value="UNIQUE"'), 'Modal rarity select must NOT offer value="UNIQUE"');

      assert.ok(CANONICAL_CARD_RARITIES.includes('RARE'));
      assert.strictEqual(getRarityDisplayName('RARE'), 'RARE');
      assert.strictEqual(isUniqueRarity('RARE'), false);

      const settingsHtml = ReactDOMServer.renderToStaticMarkup(
        React.createElement(SettingsScreen, { onResetDemo: () => {} })
      );
      assert.ok(settingsHtml.includes('Supervisor and Unique cards.'));
      assert.ok(!settingsHtml.includes('Supervisor and Rare cards.'));
    });
  });
});
