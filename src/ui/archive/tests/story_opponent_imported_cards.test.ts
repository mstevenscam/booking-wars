/**
 * BOOKING WARS — Story Mode Computer Opponent Imported Cards Tests
 *
 * Verifies:
 * 1. Zero imported cards preserves canonical FIXED_ROSTER cleanly (no regressions).
 * 2. Valid imported cards (Characters, Work Study, Equipment, Policy, Incident, Supervisor, Unique)
 *    are legally blended into Story Mode opponent decks, hydrated into engine CardRegistry &
 *    P2 deck/hand, leased via CardArtworkManager, released on reset(), and executed via AI turns.
 * 3. Strict 30-card legality invariants across seeds: 1 Supervisor, <= 2 copies per title/source,
 *    <= 1 copy per isUnique card, >= 15 unique non-Supervisors, zero Option-A Supervisor+Work-Study
 *    source conflicts, and zero inactive/draft/invalid cards.
 * 4. Graceful fallback to pristine FIXED_ROSTER if augmented roster fails validation.
 * 5. Seed variation across launches/retries while preserving encounter identity, difficulty & theme.
 */

import 'fake-indexeddb/auto';
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import { ArchiveStorage } from '../storage';
import { CardCompatibilityValidator, BUILT_IN_CARD_IDS } from '../cardCompatibilityValidator';
import { CardBridge } from '../cardBridge';
import { CardArtworkManager } from '../cardArtworkManager';
import { LiveGameController, validateRosterForMatch } from '../matchBridge';
import { MemoryKeyValueStore, SAVED_DECKS_STORAGE_KEY, SavedDeck, SavedDeckService } from '../savedDeckService';
import { getCardCopyIdentity, isSupervisorCard, isUniqueCard, violatesOptionASourceRule } from '../cardAccessors';
import { HistoricalCardArchive, PlayableCardDefinition } from '../types';
import { GameViewCard } from '../../types';
import {
  FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN,
  buildEphemeralProvidedStarterDeck,
  buildStoryOpponentDeck,
  augmentStoryOpponentDeckWithImportedCards,
  launchStoryEncounter,
} from '../../story';

function makeArchiveRecord(archiveId: string, fileName: string, checksum: string): HistoricalCardArchive {
  const now = '2026-12-07T00:00:00.000Z';
  return {
    archiveId,
    schemaVersion: 2,
    originalCreationYear: 2024,
    originalFileName: fileName,
    originalFileType: 'image/png',
    originalFileSize: 128,
    originalFileChecksum: checksum,
    sourceProvider: 'LOCAL_UPLOAD',
    sourceFolderPath: null,
    sourceDriveFileId: null,
    importedAt: now,
    classification: 'CARD_ARTWORK',
    userNotes: null,
    frontAsset: {
      assetId: `asset-${archiveId}`,
      side: 'FRONT',
      binaryStorageKey: archiveId,
      fileName,
      fileType: 'image/png',
      fileSize: 128,
      fileChecksum: checksum,
      sourceProvider: 'LOCAL_UPLOAD',
      sourceFolderPath: null,
      sourceDriveFileId: null,
      importedAt: now,
    },
    backAsset: null,
  };
}

function makeImportedPlayable(
  overrides: Partial<PlayableCardDefinition> & {
    playableCardId: string;
    archiveId: string;
    displayName: string;
  }
): PlayableCardDefinition {
  const now = '2026-12-07T00:00:00.000Z';
  return {
    source: 'IMPORTED',
    variationName: 'Standard Roster',
    cardType: 'CHARACTER',
    rarity: 'COMMON',
    department: 'BOOKING',
    shiftCost: 2,
    attack: 2,
    health: 3,
    maxHealth: 3,
    efficiency: 2,
    stamina: 3,
    maxStamina: 3,
    keywords: [],
    abilityId: null,
    abilityName: null,
    abilityDesc: null,
    flavor: 'Scanned from Booking Centre archive.',
    isActive: true,
    artworkPositioning: { zoom: 1.1, panX: 4, panY: -4 },
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function buildTestImportedCollection(): PlayableCardDefinition[] {
  const cards: PlayableCardDefinition[] = [
    // Imported Supervisor (shares archiveId with a Work Study card to test Option-A enforcement)
    makeImportedPlayable({
      playableCardId: 'imp-sup-shared',
      archiveId: 'arc-shared-person',
      displayName: 'Alex, Senior Booking Lead',
      rarity: 'SUPERVISOR',
      ...({ isSupervisor: true, subtype: 'SUPERVISOR' } as any),
      department: 'BOOKING',
      shiftCost: 0,
      attack: 3,
      health: 5,
      maxHealth: 5,
    }),
    // Work Study sharing archiveId with imp-sup-shared (Option A forbids both together)
    makeImportedPlayable({
      playableCardId: 'imp-ws-shared',
      archiveId: 'arc-shared-person',
      displayName: 'Alex, Morning Desk Trainee',
      rarity: 'COMMON',
      ...({ isWorkStudy: true, subtype: 'WORK_STUDY' } as any),
      department: 'BOOKING',
      shiftCost: 1,
      attack: 1,
      health: 2,
      maxHealth: 2,
    }),
    // Two non-Supervisor variants sharing archiveId arc-dual-variant (combined cap = 2)
    makeImportedPlayable({
      playableCardId: 'imp-eq-var-a',
      archiveId: 'arc-dual-variant',
      displayName: 'Archive Tripods (Variant A)',
      cardType: 'EQUIPMENT',
      rarity: 'UNCOMMON',
      department: 'TECH',
      shiftCost: 2,
      attack: 1,
      health: 2,
      maxHealth: 2,
      abilityId: 'ABILITY_MASTER_KEYCARD',
      abilityName: 'Studio Rig',
      abilityDesc: 'Attached crew gains +1/+2.',
    }),
    makeImportedPlayable({
      playableCardId: 'imp-inc-var-b',
      archiveId: 'arc-dual-variant',
      displayName: 'Emergency Tripod Drop (Variant B)',
      cardType: 'INCIDENT',
      rarity: 'COMMON',
      department: 'TECH',
      shiftCost: 1,
      attack: 0,
      health: 0,
      maxHealth: 0,
      abilityId: 'ABILITY_CABLE_STASH',
      abilityName: 'Cable Stash',
      abilityDesc: 'Draw 1 card.',
    }),
    // Unique imported character (max 1 copy)
    makeImportedPlayable({
      playableCardId: 'imp-unique-vip',
      archiveId: 'arc-unique-vip',
      displayName: 'Master Cage Archivist',
      rarity: 'RARE',
      ...({ isUnique: true } as any),
      department: 'ADMIN',
      shiftCost: 3,
      attack: 4,
      health: 4,
      maxHealth: 4,
    }),
  ];

  // Diverse valid Characters, Equipment, Policies, Incidents across departments
  const depts = ['BOOKING', 'TECH', 'ADMIN', 'FACILITIES', 'CHAOS'] as const;
  for (let i = 1; i <= 10; i += 1) {
    cards.push(
      makeImportedPlayable({
        playableCardId: `imp-char-${i}`,
        archiveId: `arc-char-${i}`,
        displayName: `Imported Crew #${i}`,
        cardType: 'CHARACTER',
        department: depts[i % depts.length],
        shiftCost: ((i - 1) % 5) + 1,
        attack: ((i - 1) % 4) + 1,
        health: ((i - 1) % 4) + 2,
        maxHealth: ((i - 1) % 4) + 2,
      })
    );
  }

  cards.push(
    makeImportedPlayable({
      playableCardId: 'imp-eq-kit',
      archiveId: 'arc-eq-kit',
      displayName: 'Scanned Boom Pole',
      cardType: 'EQUIPMENT',
      department: 'TECH',
      shiftCost: 2,
      attack: 2,
      health: 1,
      maxHealth: 1,
    }),
    makeImportedPlayable({
      playableCardId: 'imp-pol-rule',
      archiveId: 'arc-pol-rule',
      displayName: 'Scanned Checkout Mandate',
      cardType: 'POLICY',
      department: 'ADMIN',
      shiftCost: 2,
      attack: 0,
      health: 0,
      maxHealth: 0,
      abilityId: 'ABILITY_MANDATORY_CHECKIN',
      abilityName: 'Strict Log',
      abilityDesc: 'Enforce checkout sign-in.',
    }),
    makeImportedPlayable({
      playableCardId: 'imp-inc-sprint',
      archiveId: 'arc-inc-sprint',
      displayName: 'Scanned Rush Audit',
      cardType: 'INCIDENT',
      department: 'BOOKING',
      shiftCost: 1,
      attack: 0,
      health: 0,
      maxHealth: 0,
      abilityId: 'ABILITY_CABLE_STASH',
      abilityName: 'Quick Pull',
      abilityDesc: 'Draw 1 card.',
    }),
    // Inactive imported card — MUST NEVER be selected
    makeImportedPlayable({
      playableCardId: 'imp-inactive-draft',
      archiveId: 'arc-inactive-draft',
      displayName: 'Disabled Draft Scan',
      cardType: 'CHARACTER',
      department: 'BOOKING',
      shiftCost: 1,
      attack: 5,
      health: 5,
      maxHealth: 5,
      isActive: false,
    })
  );

  return cards;
}

async function createIsolatedEnvironment(importedCards: PlayableCardDefinition[]) {
  const storage = new ArchiveStorage();
  await storage.clearAll();
  const seenArchives = new Set<string>();
  for (let i = 0; i < importedCards.length; i += 1) {
    const c = importedCards[i];
    if (c.archiveId && !seenArchives.has(c.archiveId)) {
      seenArchives.add(c.archiveId);
      const checksum = `${i.toString(16).padStart(4, '0')}${'c'.repeat(60)}`;
      const blob = new Blob([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, i + 1])], {
        type: 'image/png',
      });
      await storage.saveArchiveRecord(
        makeArchiveRecord(c.archiveId, `${c.archiveId}.png`, checksum),
        blob,
        null
      );
    }
    await storage.savePlayableCard(c);
  }

  const artwork = new CardArtworkManager(storage);
  const validator = new CardCompatibilityValidator(storage);
  const bridge = new CardBridge(storage, artwork, validator);
  const controller = new LiveGameController(bridge, storage, artwork);

  const starterDeck = buildEphemeralProvidedStarterDeck(FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN);
  assert.ok(starterDeck);
  const kvStore = new MemoryKeyValueStore();
  kvStore.setItem(
    SAVED_DECKS_STORAGE_KEY,
    JSON.stringify({
      version: 1,
      activeDeckId: starterDeck.id,
      decks: [starterDeck],
      savedAt: '2026-12-07T00:00:00.000Z',
    })
  );
  const deckService = new SavedDeckService(kvStore, true);

  return { storage, artwork, bridge, controller, starterDeck, deckService };
}

describe('Story Mode — Computer Opponent Imported Card Deck Integration', () => {
  test('1. Preserves canonical FIXED_ROSTER untouched when zero imported cards exist', async () => {
    const { bridge, storage, controller, starterDeck, deckService } = await createIsolatedEnvironment([]);

    const launchRes = await launchStoryEncounter({
      campaignId: 'fall-of-the-booking-centre',
      stageId: 'stage-01-first-shift',
      encounterId: 's1-e1-unusual-welcome',
      playerDeck: starterDeck,
      playerDeckSource: 'PROVIDED_STARTER',
      deckService,
      controller,
      rosterValidator: (deck) => validateRosterForMatch(deck, bridge, storage),
      importedCardsProvider: () => bridge.getImportedCards({ loadArtwork: false }),
    });

    assert.equal(launchRes.ok, true, launchRes.error);
    assert.equal(controller.getAIDeckDiagnostics(), null);
    const manifests = controller.getLastMatchManifests();
    assert.ok(manifests);
    assert.equal(manifests.p2.newlyGenerated, false);
    assert.equal(manifests.p2.importedCardCount, 0);
    assert.equal(manifests.p2.officialCardCount, 30);
    assert.equal(manifests.p2.legalityChecks.allPassed, true);

    controller.reset();
  });

  test('2. Blends valid imported cards into Story opponent deck, hydrates engine & executes AI turn cleanly', async () => {
    const importedPool = buildTestImportedCollection();
    const { bridge, storage, controller, starterDeck, deckService } = await createIsolatedEnvironment(importedPool);

    const launchRes = await launchStoryEncounter({
      campaignId: 'fall-of-the-booking-centre',
      stageId: 'stage-01-first-shift',
      encounterId: 's1-e1-unusual-welcome',
      playerDeck: starterDeck,
      playerDeckSource: 'PROVIDED_STARTER',
      deckService,
      controller,
      rosterValidator: (deck) => validateRosterForMatch(deck, bridge, storage),
      importedCardsProvider: () => bridge.getImportedCards({ loadArtwork: false }),
      opponentDeckSeed: 1337,
    });

    assert.equal(launchRes.ok, true, launchRes.error);
    assert.equal(controller.getAIDeckDiagnostics(), null);
    assert.equal(launchRes.context?.opponentName, 'First-Year Student');
    assert.equal(launchRes.context?.difficulty, 'FIRST_YEAR');

    const manifests = controller.getLastMatchManifests();
    assert.ok(manifests);
    assert.equal(manifests.p2.newlyGenerated, false);
    assert.equal(manifests.p2.totalCards, 30);
    assert.equal(manifests.p2.supervisorCount, 1);
    assert.equal(manifests.p2.legalityChecks.allPassed, true);
    assert.ok(
      manifests.p2.importedCardCount > 0 && manifests.p2.importedCardCount <= 16,
      `Expected blended imported cards in P2 deck, got ${manifests.p2.importedCardCount}`
    );
    assert.ok(
      manifests.p2.officialCardCount >= 14,
      `Expected base official identity preserved, got ${manifests.p2.officialCardCount}`
    );

    // Inactive/draft cards must NEVER appear
    assert.equal(
      manifests.p2.cards.some((c) => c.cardId === 'imp-inactive-draft'),
      false
    );

    // Verify P2 engine state + cardRegistry contain the selected imported cards
    const engineState = controller.getEngineState();
    assert.ok(engineState);
    const p2EngineCardIds = [...engineState.players.p2.hand, ...engineState.players.p2.deck].map(
      (c) => c.cardDefId
    );
    assert.ok(
      p2EngineCardIds.some((id) => !BUILT_IN_CARD_IDS.has(id)),
      'P2 engine hand/deck must include non-builtin imported card definitions'
    );
    for (const entry of manifests.p2.cards) {
      if (entry.source === 'IMPORTED') {
        assert.ok(
          engineState.cardRegistry?.[entry.cardId],
          `Imported card ${entry.cardId} must be registered in match engineState.cardRegistry`
        );
      }
    }

    // Verify artwork leases acquired for P2 imported cards and clean release on reset()
    assert.ok(
      controller.getLeasedArchiveIds().length > 0,
      'Expected artwork archive leases for P2 imported cards'
    );

    // Advance P1 phases to let P2 (computer) execute its turn with imported cards in hand/deck
    for (let guard = 0; guard < 10 && controller.getEngineState()?.activePlayerId !== 'p2'; guard += 1) {
      controller.advancePhase();
    }
    assert.equal(controller.getEngineState()?.activePlayerId, 'p2');
    const aiResult = controller.executeAITurn();
    assert.ok(aiResult, 'Story AI opponent must execute turn cleanly with imported cards');

    controller.reset();
    assert.deepEqual(controller.getLeasedArchiveIds(), []);
  });

  test('3. Enforces 30-card, 1-Supervisor, 2-copy/source, 1-Unique & Option-A legality across 25 seeds', async () => {
    const importedPool = buildTestImportedCollection();
    const { bridge, storage } = await createIsolatedEnvironment(importedPool);
    const importedCards = await bridge.getImportedCards({ loadArtwork: false });

    const bossEncounter = FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN.stages[7].encounters[2];
    const oppBuilt = buildStoryOpponentDeck(bossEncounter);
    assert.equal(oppBuilt.ok, true);

    const viewById = new Map<string, GameViewCard>(importedCards.map((c) => [c.id, c]));

    for (let seed = 1; seed <= 25; seed += 1) {
      const augmented = augmentStoryOpponentDeckWithImportedCards(oppBuilt.deck, {
        importedCards,
        opponentDepartment: 'ADMIN',
        prngSeed: seed * 97,
      });

      assert.equal(augmented.name, oppBuilt.deck.name);
      const report = await validateRosterForMatch(augmented, bridge, storage);
      assert.equal(report.valid, true, `Seed ${seed} failed validateRosterForMatch: ${report.errors.join('; ')}`);
      assert.equal(report.totalCards, 30);
      assert.equal(report.supervisorCount, 1);

      const supEntry = augmented.cards.find((e) => {
        const meta = viewById.get(e.cardId) || bridge.getBuiltInCard(e.cardId);
        return isSupervisorCard(meta);
      });
      assert.ok(supEntry);
      const supMeta = viewById.get(supEntry.cardId) || bridge.getBuiltInCard(supEntry.cardId);

      const sourceTotals = new Map<string, number>();
      let uniqueNonSup = 0;

      for (const entry of augmented.cards) {
        const meta = viewById.get(entry.cardId) || bridge.getBuiltInCard(entry.cardId);
        assert.ok(meta, `Missing card meta for ${entry.cardId}`);
        if (isUniqueCard(meta) && !isSupervisorCard(meta)) {
          assert.ok(entry.quantity <= 1, `Unique card ${entry.cardId} exceeded 1 copy (seed ${seed})`);
        }
        assert.equal(
          violatesOptionASourceRule(supMeta, meta),
          false,
          `Option-A violation between ${supEntry.cardId} and ${entry.cardId} (seed ${seed})`
        );
        const src = getCardCopyIdentity(meta);
        if (src) {
          sourceTotals.set(src, (sourceTotals.get(src) || 0) + entry.quantity);
        }
        if (!isSupervisorCard(meta)) {
          uniqueNonSup += 1;
        }
      }

      for (const [src, total] of sourceTotals.entries()) {
        assert.ok(total <= 2, `Source ${src} exceeded 2 combined copies (${total}) on seed ${seed}`);
      }
      assert.ok(uniqueNonSup >= 15, `Expected >= 15 unique non-Supervisors, got ${uniqueNonSup}`);
    }
  });

  test('4. Falls back cleanly to pristine FIXED_ROSTER if augmented deck fails validation', async () => {
    const importedPool = buildTestImportedCollection();
    const { bridge, storage, controller, starterDeck, deckService } = await createIsolatedEnvironment(importedPool);

    let oppValidationCalls = 0;
    const res = await launchStoryEncounter({
      campaignId: 'fall-of-the-booking-centre',
      stageId: 'stage-01-first-shift',
      encounterId: 's1-e1-unusual-welcome',
      playerDeck: starterDeck,
      deckService,
      controller,
      importedCardsProvider: () => bridge.getImportedCards({ loadArtwork: false }),
      opponentDeckSeed: 42,
      rosterValidator: async (deck) => {
        if (deck.id.startsWith('story_opponent_')) {
          oppValidationCalls += 1;
          const hasImported = deck.cards.some((c) => !BUILT_IN_CARD_IDS.has(c.cardId));
          if (hasImported) {
            return {
              valid: false,
              deckId: deck.id,
              deckName: deck.name,
              totalCards: 30,
              supervisorCount: 1,
              errors: ['Simulated corrupt imported card'],
              missingCardIds: [],
              draftCardIds: [],
            };
          }
        }
        return validateRosterForMatch(deck, bridge, storage);
      },
    });

    assert.equal(res.ok, true, res.error);
    assert.equal(oppValidationCalls, 2, 'Must re-validate pristine FIXED_ROSTER after fallback');
    const manifests = controller.getLastMatchManifests();
    assert.ok(manifests);
    assert.equal(manifests.p2.importedCardCount, 0);
    assert.equal(manifests.p2.officialCardCount, 30);

    controller.reset();
  });

  test('5. Varies imported mix across seeds/retries while preserving opponent deck name, difficulty & theme', async () => {
    const importedPool = buildTestImportedCollection();
    const { bridge, storage, controller, starterDeck, deckService } = await createIsolatedEnvironment(importedPool);

    const launchA = await launchStoryEncounter({
      campaignId: 'fall-of-the-booking-centre',
      stageId: 'stage-02-work-study-revolt',
      encounterId: 's2-e1-walkout-dawn',
      playerDeck: starterDeck,
      deckService,
      controller,
      rosterValidator: (deck) => validateRosterForMatch(deck, bridge, storage),
      importedCardsProvider: () => bridge.getImportedCards({ loadArtwork: false }),
      opponentDeckSeed: 101,
    });
    assert.equal(launchA.ok, true, launchA.error);
    const cardsA = controller.getLastMatchManifests()!.p2.cards.map((c) => `${c.cardId}:${c.quantity}`).sort();

    const launchB = await launchStoryEncounter({
      campaignId: 'fall-of-the-booking-centre',
      stageId: 'stage-02-work-study-revolt',
      encounterId: 's2-e1-walkout-dawn',
      playerDeck: starterDeck,
      deckService,
      controller,
      rosterValidator: (deck) => validateRosterForMatch(deck, bridge, storage),
      importedCardsProvider: () => bridge.getImportedCards({ loadArtwork: false }),
      opponentDeckSeed: 909,
    });
    assert.equal(launchB.ok, true, launchB.error);
    const cardsB = controller.getLastMatchManifests()!.p2.cards.map((c) => `${c.cardId}:${c.quantity}`).sort();

    assert.notDeepEqual(cardsA, cardsB, 'Different seeds should produce varied imported opponent mixes');
    assert.equal(launchA.context?.opponentDeckName, launchB.context?.opponentDeckName);
    assert.equal(launchA.context?.difficulty, launchB.context?.difficulty);
    assert.equal(launchA.context?.battlefieldTheme, launchB.context?.battlefieldTheme);

    controller.reset();
  });
});
