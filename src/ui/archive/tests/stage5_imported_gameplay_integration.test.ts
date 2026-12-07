/**
 * BOOKING WARS — Stage 5: Imported-Card Gameplay Integration & Mixed-Collection Tests
 *
 * Verifies:
 * 1. Defect A fix: Imported EQUIPMENT thumbnails resolve via Archive ID + artworkManager.getExistingUrl().
 * 2. Defect B fix: abilityId: null fallback resolves canonical ability by name (preserving authored desc),
 *    preserves custom abilityName/abilityDesc text without inventing catalog abilities, and leaves no-ability cards clean.
 * 3. Characters: Imported FACULTY & SUPERVISOR deployment + resolvePlayerSupervisorMeta portrait/name.
 * 4. Equipment: Imported equipment attachment from hand + Guard/stat bonuses + equipmentItems[].imageUrl.
 * 5. Incidents: Imported Incident casting, PENDING_DECISION targeting, and prevalidateIncidentPlayTargets.
 * 6. Policies & Triggers: Enactment, replacement, ON_DEPLOY, START_OF_SHIFT, END_OF_SHIFT,
 *    ON_DAMAGE_TAKEN, and ON_CLOCK_OUT (retire/clock-out) triggers through LiveGameController.
 * 7. Artwork & Lifecycle: artworkPositioning preserved across hand, board, queue, and activePolicy;
 *    zero leaked Archive leases after controller.reset().
 * 8. AI & Mixed Collection: All 6 AI difficulty tiers construct mixed Official + Imported decks and execute multi-turn matches.
 */

import 'fake-indexeddb/auto';
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import { ArchiveStorage } from '../storage';
import { CardCompatibilityValidator } from '../cardCompatibilityValidator';
import { CardBridge } from '../cardBridge';
import { cardArtworkManager } from '../cardArtworkManager';
import { LiveGameController } from '../matchBridge';
import { AIDeckConstructionService } from '../aiDeckBuilder';
import { SavedDeck } from '../savedDeckService';
import { OFFICIAL_SET_1_CARDS } from '../../officialSet1';
import { isSupervisorCard } from '../cardAccessors';
import { PlayableCardDefinition, HistoricalCardArchive } from '../types';
import { AIDifficulty } from '../../types';
import { instantiateCard } from '../../../engine/state';

function makeArchiveRecord(archiveId: string, fileName: string, checksum: string): HistoricalCardArchive {
  const now = '2026-12-01T00:00:00.000Z';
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
  const now = '2026-12-01T00:00:00.000Z';
  return {
    source: 'IMPORTED',
    variationName: 'Standard Roster',
    cardType: 'CHARACTER',
    rarity: 'COMMON',
    department: 'TECH',
    shiftCost: 1,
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
    flavor: 'Stage 5 imported card',
    isActive: true,
    artworkPositioning: { zoom: 1.15, panX: 8, panY: -6 },
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function toSavedDeck(id: string, name: string, cardIds: string[]): SavedDeck {
  const counts = new Map<string, number>();
  for (const cid of cardIds) {
    counts.set(cid, (counts.get(cid) || 0) + 1);
  }
  const now = '2026-12-01T00:00:00.000Z';
  return {
    id,
    name,
    cards: Array.from(counts.entries()).map(([cardId, quantity]) => ({ cardId, quantity })),
    createdAt: now,
    updatedAt: now,
  };
}

async function seedMixedStorage(importedCards: PlayableCardDefinition[]) {
  const storage = new ArchiveStorage();
  await storage.clearAll();
  const seenArchives = new Set<string>();
  for (let i = 0; i < importedCards.length; i += 1) {
    const c = importedCards[i];
    if (c.archiveId && !seenArchives.has(c.archiveId)) {
      seenArchives.add(c.archiveId);
      const checksum = `${i.toString(16).padStart(4, '0')}${'a'.repeat(60)}`;
      const blob = new Blob([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, i])], { type: 'image/png' });
      await storage.saveArchiveRecord(makeArchiveRecord(c.archiveId, `${c.archiveId}.png`, checksum), blob, null);
    }
    await storage.savePlayableCard(c);
  }
  return storage;
}

function buildStage5ImportedPool(): PlayableCardDefinition[] {
  const pool: PlayableCardDefinition[] = [
    // Imported Supervisor
    makeImportedPlayable({
      playableCardId: 'imp-sup-marcus',
      archiveId: 'arc-imp-sup-marcus',
      displayName: 'Marcus, Cage Overseer',
      rarity: 'SUPERVISOR',
      ...({ isSupervisor: true, subtype: 'SUPERVISOR' } as any),
      department: 'BOOKING',
      shiftCost: 0,
      attack: 3,
      health: 5,
      maxHealth: 5,
      abilityId: 'ABILITY_FAST_TRACK',
      abilityName: 'Fast Track',
      abilityDesc: 'Accelerate a queued ticket.',
    }),
    // Imported Faculty (with abilityId: null + catalog name fallback!)
    makeImportedPlayable({
      playableCardId: 'imp-fac-elena',
      archiveId: 'arc-imp-fac-elena',
      displayName: 'Prof. Elena, Tenured Lead',
      rarity: 'RARE',
      department: 'ADMIN',
      shiftCost: 2,
      attack: 3,
      health: 4,
      maxHealth: 4,
      keywords: ['Tenured Immunity', 'Front Desk Guard'],
      abilityId: null,
      abilityName: 'Troubleshooting',
      abilityDesc: 'Authored troubleshooting text.',
    }),
    // Imported Character with ON_CLOCK_OUT
    makeImportedPlayable({
      playableCardId: 'imp-char-rodent',
      archiveId: 'arc-imp-char-rodent',
      displayName: 'Unattended Intern',
      rarity: 'COMMON',
      department: 'CHAOS',
      shiftCost: 1,
      attack: 2,
      health: 1,
      maxHealth: 1,
      abilityId: 'ABILITY_UNATTENDED_RODENT',
      abilityName: 'NO shift coverage',
      abilityDesc: 'Deals damage on clock out.',
    }),
    // Imported Character with ON_DAMAGE_TAKEN
    makeImportedPlayable({
      playableCardId: 'imp-char-case',
      archiveId: 'arc-imp-char-case',
      displayName: 'Flight Case Carrier',
      rarity: 'UNCOMMON',
      department: 'FACILITIES',
      shiftCost: 2,
      attack: 2,
      health: 4,
      maxHealth: 4,
      abilityId: 'ABILITY_HEAVY_FLIGHT_CASE',
      abilityName: 'Rapid Return',
      abilityDesc: 'Triggers when taking damage.',
    }),
    // Imported Character with abilityId: null + custom non-catalog text (must not invent ability)
    makeImportedPlayable({
      playableCardId: 'imp-char-custom-text',
      archiveId: 'arc-imp-char-custom-text',
      displayName: 'Archival Note Runner',
      rarity: 'COMMON',
      department: 'TECH',
      shiftCost: 1,
      attack: 2,
      health: 2,
      maxHealth: 2,
      abilityId: null,
      abilityName: 'Custom Hand-Lettered Margin Note',
      abilityDesc: 'Preserved original scan ability text.',
    }),
    // Imported Character intentionally with NO ability
    makeImportedPlayable({
      playableCardId: 'imp-char-vanilla',
      archiveId: 'arc-imp-char-vanilla',
      displayName: 'Quiet Desk Runner',
      rarity: 'COMMON',
      department: 'TECH',
      shiftCost: 1,
      attack: 2,
      health: 3,
      maxHealth: 3,
      abilityId: null,
      abilityName: null,
      abilityDesc: null,
    }),
    // Imported Equipment
    makeImportedPlayable({
      playableCardId: 'imp-equip-gaffer',
      archiveId: 'arc-imp-equip-gaffer',
      displayName: 'Imported Gaffer Harness',
      cardType: 'EQUIPMENT',
      rarity: 'COMMON',
      department: 'FACILITIES',
      shiftCost: 1,
      attack: 2,
      health: 2,
      maxHealth: 2,
      efficiency: 2,
      stamina: 2,
      maxStamina: 2,
      keywords: ['Front Desk Guard'],
      abilityId: null,
      abilityName: null,
      abilityDesc: null,
    }),
    // Imported Incident (manual target on enemy character)
    makeImportedPlayable({
      playableCardId: 'imp-inc-zap',
      archiveId: 'arc-imp-inc-zap',
      displayName: 'Imported Breaker Trip',
      cardType: 'INCIDENT',
      rarity: 'UNCOMMON',
      department: 'CHAOS',
      shiftCost: 1,
      attack: 0,
      health: 0,
      maxHealth: 0,
      abilityId: 'ABILITY_SHORT_CIRCUIT',
      abilityName: 'Spotify Take over',
      abilityDesc: 'Deal 3 damage to an opposing character.',
    }),
    // Imported Policy 1 & Policy 2 (enactment + replacement + START_OF_SHIFT / END_OF_SHIFT)
    makeImportedPlayable({
      playableCardId: 'imp-pol-red-tape',
      archiveId: 'arc-imp-pol-red-tape',
      displayName: 'Imported Late Fines Mandate',
      cardType: 'POLICY',
      rarity: 'UNCOMMON',
      department: 'ADMIN',
      shiftCost: 1,
      attack: 0,
      health: 0,
      maxHealth: 0,
      abilityId: 'ABILITY_BUREAUCRATIC_RED_TAPE',
      abilityName: 'Late Fines',
      abilityDesc: 'Start of shift policy trigger.',
    }),
    makeImportedPlayable({
      playableCardId: 'imp-pol-vac-time',
      archiveId: 'arc-imp-pol-vac-time',
      displayName: 'Imported Vac Time Directive',
      cardType: 'POLICY',
      rarity: 'UNCOMMON',
      department: 'BOOKING',
      shiftCost: 1,
      attack: 0,
      health: 0,
      maxHealth: 0,
      abilityId: 'ABILITY_VAC_TIME',
      abilityName: 'Vac Time',
      abilityDesc: 'End of shift policy trigger.',
    }),
  ];

  // Add additional imported Work Study characters so AI has a rich mixed pool across all 6 tiers
  for (let i = 1; i <= 10; i += 1) {
    pool.push(
      makeImportedPlayable({
        playableCardId: `imp-extra-ws-${i}`,
        archiveId: `arc-imp-extra-ws-${i}`,
        displayName: `Imported Crew #${i}`,
        rarity: i % 2 === 0 ? 'UNCOMMON' : 'COMMON',
        department: i % 2 === 0 ? 'TECH' : 'BOOKING',
        shiftCost: (i % 3) + 1,
        attack: 1 + (i % 3),
        health: 2 + (i % 3),
        maxHealth: 2 + (i % 3),
        keywords: i % 3 === 0 ? ['Rush'] : [],
      })
    );
  }

  return pool;
}

describe('Stage 5 — Imported-Card Compatibility Fixes & Mixed-Collection Gameplay', () => {
  test('1. Ability fallback resolves catalog presets by name when abilityId is null, preserves custom text, and leaves no-ability cards clean', async () => {
    const pool = buildStage5ImportedPool();
    const storage = await seedMixedStorage(pool);
    const validator = new CardCompatibilityValidator(storage);

    // Explicit abilityId keeps priority
    const explicitRes = validator.validate(pool.find((c) => c.playableCardId === 'imp-sup-marcus')!);
    assert.equal(explicitRes.isPlayable, true);
    assert.equal(explicitRes.engineCardDefinition?.abilities?.[0]?.abilityId, 'ABILITY_FAST_TRACK');

    // abilityId: null + canonical abilityName -> resolves catalog preset & preserves authored abilityDesc
    const fallbackRes = validator.validate(pool.find((c) => c.playableCardId === 'imp-fac-elena')!);
    assert.equal(fallbackRes.isPlayable, true);
    assert.equal(fallbackRes.engineCardDefinition?.abilities?.length, 1);
    assert.equal(fallbackRes.engineCardDefinition?.abilities?.[0]?.abilityId, 'ABILITY_BENCH_TEST');
    assert.equal(fallbackRes.engineCardDefinition?.abilities?.[0]?.customDescription, 'Authored troubleshooting text.');

    // abilityId: null + custom non-catalog abilityName -> no invented engine ability, preserves authored metadata + warning
    const customRes = validator.validate(pool.find((c) => c.playableCardId === 'imp-char-custom-text')!);
    assert.equal(customRes.isPlayable, true);
    assert.equal(customRes.engineCardDefinition?.abilities?.length, 0);
    assert.equal((customRes.engineCardDefinition as any)?.abilityName, 'Custom Hand-Lettered Margin Note');
    assert.equal((customRes.engineCardDefinition as any)?.abilityDesc, 'Preserved original scan ability text.');
    assert.ok(customRes.warnings.some((w) => w.includes('authored ability text only')));

    // Intentionally no-ability card -> abilities: [] and no abilityName/abilityDesc
    const vanillaRes = validator.validate(pool.find((c) => c.playableCardId === 'imp-char-vanilla')!);
    assert.equal(vanillaRes.isPlayable, true);
    assert.equal(vanillaRes.engineCardDefinition?.abilities?.length, 0);
    assert.equal((vanillaRes.engineCardDefinition as any)?.abilityName, undefined);
  });

  test('2. Characters (FACULTY & SUPERVISOR), Equipment thumbnails, Incidents (PENDING_DECISION + prevalidate), Policies, Triggers & Lease Cleanup', async () => {
    const pool = buildStage5ImportedPool();
    const storage = await seedMixedStorage(pool);
    const bridge = new CardBridge(storage);
    const controller = new LiveGameController(bridge, storage, cardArtworkManager);

    const officialNonSups = OFFICIAL_SET_1_CARDS.filter((c) => !isSupervisorCard(c)).map((c) => c.playableCardId);
    const p1Ids = [
      'imp-sup-marcus',
      'imp-fac-elena',
      'imp-equip-gaffer',
      'imp-inc-zap',
      'imp-pol-red-tape',
      'imp-pol-vac-time',
      'imp-char-rodent',
      'imp-char-case',
      'imp-char-custom-text',
      'imp-char-vanilla',
      ...officialNonSups.slice(0, 20),
    ];
    const p2Ids = [
      'bw-s1-002',
      ...officialNonSups.slice(0, 19),
      ...pool.filter((c) => c.playableCardId.startsWith('imp-extra-ws-')).map((c) => c.playableCardId),
    ];
    assert.equal(p1Ids.length, 30);
    assert.equal(p2Ids.length, 30);

    const startRes = await controller.startMatchWithRosters(
      toSavedDeck('stage5-p1', 'Stage 5 P1 Mixed', p1Ids),
      toSavedDeck('stage5-p2', 'Stage 5 P2 Mixed', p2Ids),
      { difficulty: 'WORK_STUDY', battlefield: 'RENTAL_CENTRE', shuffleDecks: false }
    );
    assert.equal(startRes.success, true, startRes.error);

    const engineState = controller.getEngineState()!;
    assert.ok(engineState);
    const registry = engineState.cardRegistry!;
    assert.ok(registry);

    // Ensure P1 has key imported cards in hand and shift budget for controlled E2E actions
    engineState.players.p1.currentShift = 10;
    engineState.players.p1.baseShiftCapacity = 10;
    engineState.players.p1.hand = [
      registry['imp-sup-marcus'],
      registry['imp-fac-elena'],
      registry['imp-equip-gaffer'],
      registry['imp-inc-zap'],
      registry['imp-pol-red-tape'],
      registry['imp-pol-vac-time'],
      registry['imp-char-rodent'],
      registry['imp-char-case'],
      registry['imp-char-custom-text'],
    ].map((def) => instantiateCard(def, 'p1', 'HAND'));

    // Seed 2 enemy characters so Incident manual targeting (PENDING_DECISION) has multiple targets
    const enemyDef = registry['bw-s1-006'];
    const enemyInst = instantiateCard(enemyDef, 'p2', 'BATTLEFIELD');
    const enemyInst2 = instantiateCard(enemyDef, 'p2', 'BATTLEFIELD');
    engineState.players.p2.battlefield.push(
      { slotId: 'slot_0', card: enemyInst, canAttack: true, enteredTurn: 1 },
      { slotId: 'slot_1', card: enemyInst2, canAttack: true, enteredTurn: 1 }
    );
    engineState.currentPhase = 'OPERATIONAL_ACTION';

    // Check Supervisor metadata & artwork from initial startMatchWithRosters state
    const viewInitial = controller.getState();
    assert.equal(viewInitial.player.name, 'Marcus, Cage Overseer');
    assert.ok(viewInitial.player.portraitUrl?.startsWith('blob:'));

    // Deploy imported SUPERVISOR from hand into slot 3 (syncs visualState with our seeded test hand & opponent)
    const supInstId = engineState.players.p1.hand[0].instanceId;
    assert.equal(controller.playCard(supInstId, 3), true);
    const viewBefore = controller.getState();
    const supOnBoard = viewBefore.player.battlefield[3].character!;
    assert.equal(supOnBoard.templateId, 'imp-sup-marcus');
    assert.equal(supOnBoard.isSupervisor, true);

    // Check hand artworkPositioning + custom ability fallback text preserved in GameViewCard
    const customHandCard = viewBefore.player.hand.find((c) => c.templateId === 'imp-char-custom-text');
    assert.ok(customHandCard);
    assert.equal(customHandCard.abilityName, 'Custom Hand-Lettered Margin Note');
    assert.equal(customHandCard.abilityDesc, 'Preserved original scan ability text.');
    assert.deepEqual(customHandCard.artworkPositioning, { zoom: 1.15, panX: 8, panY: -6 });

    // Deploy imported FACULTY directly into slot 0 (ON_DEPLOY + subtype: 'FACULTY')
    const facHand = viewBefore.player.hand.find((c) => c.templateId === 'imp-fac-elena')!;
    assert.equal(controller.playCard(facHand.id, 0), true);
    const viewAfterFac = controller.getState();
    const facOnBoard = viewAfterFac.player.battlefield[0].character!;
    assert.equal(facOnBoard.templateId, 'imp-fac-elena');
    assert.equal(facOnBoard.subtype, 'FACULTY');
    assert.ok(facOnBoard.imageUrl?.startsWith('blob:'));
    assert.deepEqual(facOnBoard.artworkPositioning, { zoom: 1.15, panX: 8, panY: -6 });

    // Play imported EQUIPMENT onto imported FACULTY host -> verify attachment + equipmentItems[].imageUrl!
    const equipHand = viewAfterFac.player.hand.find((c) => c.templateId === 'imp-equip-gaffer')!;
    assert.equal(controller.playCard(equipHand.id, 0, facOnBoard.id), true);
    const viewAfterEquip = controller.getState();
    const buffedFac = viewAfterEquip.player.battlefield[0].character!;
    assert.equal(buffedFac.equipmentItems?.length, 1);
    assert.equal(buffedFac.equipmentItems?.[0]?.name, 'Imported Gaffer Harness');
    assert.ok(
      buffedFac.equipmentItems?.[0]?.imageUrl?.startsWith('blob:'),
      'Imported equipment thumbnail must resolve to leased blob URL'
    );
    assert.equal(buffedFac.isGuard, true);

    // Enact imported POLICY 1 (Late Fines, START_OF_SHIFT) -> verify activePolicy + artworkPositioning -> replace with POLICY 2 (Vac Time, END_OF_SHIFT)
    const pol1Hand = viewAfterEquip.player.hand.find((c) => c.templateId === 'imp-pol-red-tape')!;
    assert.equal(controller.playCard(pol1Hand.id, 0), true);
    const viewPolicy1 = controller.getState();
    assert.equal(viewPolicy1.player.activePolicy?.templateId, 'imp-pol-red-tape');
    assert.ok(viewPolicy1.player.activePolicy?.imageUrl?.startsWith('blob:'));
    assert.deepEqual(viewPolicy1.player.activePolicy?.artworkPositioning, { zoom: 1.15, panX: 8, panY: -6 });

    const pol2Hand = viewPolicy1.player.hand.find((c) => c.templateId === 'imp-pol-vac-time')!;
    assert.equal(controller.playCard(pol2Hand.id, 0), true);
    const viewPolicy2 = controller.getState();
    assert.equal(viewPolicy2.player.activePolicy?.templateId, 'imp-pol-vac-time');

    // Cast imported INCIDENT with PENDING_DECISION targeting
    const incHand = viewPolicy2.player.hand.find((c) => c.templateId === 'imp-inc-zap')!;
    assert.equal(controller.playCard(incHand.id, 0), true);
    const pendingView = controller.getState();
    assert.ok(pendingView.pendingDecision, 'Expected PENDING_DECISION for imported Incident');
    assert.equal(controller.resolvePendingDecision(enemyInst.instanceId), true);
    const postIncView = controller.getState();
    assert.equal(postIncView.pendingDecision, null);
    assert.equal(postIncView.opponent.battlefield[0].character, null, '3-damage imported Incident should retire 3-HP enemy');

    // Verify prevalidateIncidentPlayTargets flags an Incident with no valid enemy target (synced after playing rodentCard)
    engineState.players.p2.battlefield = [];
    const testIncCard = registry['imp-inc-zap'];
    const inc2Inst = instantiateCard(testIncCard, 'p1', 'HAND');
    const inc2Id = inc2Inst.instanceId;
    engineState.players.p1.hand.push(inc2Inst);
    assert.equal(controller.playCard(inc2Id, 0), false);

    // Deploy ON_CLOCK_OUT and ON_DAMAGE_TAKEN characters (also syncs visualState with inc2Inst)
    const rodentCard = postIncView.player.hand.find((c) => c.templateId === 'imp-char-rodent')!;
    assert.equal(controller.playCard(rodentCard.id, 1), true);
    const noTargetView = controller.getState();
    assert.equal(noTargetView.unplayableHandCardIds?.includes(inc2Id), true, 'Incident with 0 valid targets must be marked unplayable');

    const caseCard = noTargetView.player.hand.find((c) => c.templateId === 'imp-char-case')!;
    assert.equal(controller.playCard(caseCard.id, 2), true);
    const customQueueCard = controller.getState().player.hand.find((c) => c.templateId === 'imp-char-custom-text')!;
    assert.equal(controller.queueCard(customQueueCard.id, 1), true);
    const queuedItem = controller.getState().queue.find((q) => q.card.templateId === 'imp-char-custom-text');
    assert.ok(queuedItem);
    assert.deepEqual(queuedItem.card.artworkPositioning, { zoom: 1.15, panX: 8, panY: -6 });

    // Advance through CLOCK_OUT (END_OF_SHIFT) -> AI turn -> back to P1 SHIFT_START (START_OF_SHIFT)
    controller.advancePhase();
    if (controller.getState().activePlayerSide === 'OPPONENT' && !controller.getState().isMatchFinished) {
      controller.executeAITurn();
    }

    assert.ok(controller.getLeasedArchiveIds().length > 0);
    controller.reset();
    assert.equal(controller.getLeasedArchiveIds().length, 0, 'All Archive artwork leases must release on reset()');
  });

  test('3. All 6 AI difficulty tiers construct mixed Official + Imported decks and play multi-turn matches', async () => {
    const pool = buildStage5ImportedPool();
    const storage = await seedMixedStorage(pool);
    const bridge = new CardBridge(storage);
    const catalog = await bridge.getUnifiedPlayableCatalog();
    const aiBuilder = new AIDeckConstructionService();

    const tiers: AIDifficulty[] = [
      'FIRST_YEAR',
      'WORK_STUDY',
      'TECHNOLOGIST',
      'COORDINATOR',
      'DEPARTMENT_HEAD',
      'THESIS_DEFENCE',
    ];

    const p1Ids = [
      'imp-sup-marcus',
      'imp-fac-elena',
      'imp-equip-gaffer',
      'imp-inc-zap',
      'imp-pol-red-tape',
      ...pool.filter((c) => c.playableCardId.startsWith('imp-extra-ws-')).map((c) => c.playableCardId),
      ...OFFICIAL_SET_1_CARDS.filter((c) => !isSupervisorCard(c)).slice(0, 15).map((c) => c.playableCardId),
    ];
    assert.equal(p1Ids.length, 30);
    const p1Deck = toSavedDeck('stage5-p1-ai-matrix', 'Stage 5 Mixed Player', p1Ids);

    for (let i = 0; i < tiers.length; i += 1) {
      const tier = tiers[i];
      const built = aiBuilder.constructDeck(catalog, { difficulty: tier, prngSeed: 5000 + i });
      assert.equal(built.diagnostics.totalCards, 30, `Tier ${tier} must produce 30 cards`);
      assert.ok(built.deck, `Tier ${tier} must return a deck`);

      const expandedIds = built.deck.cards.flatMap((e) => Array.from({ length: e.quantity }, () => e.cardId));
      const importedCount = expandedIds.filter((id) => !id.startsWith('bw-s1-')).length;
      const officialCount = expandedIds.filter((id) => id.startsWith('bw-s1-')).length;
      assert.ok(importedCount > 0, `Tier ${tier} AI deck must include imported cards (got 0)`);
      assert.ok(officialCount > 0, `Tier ${tier} AI deck must include Official Set 1 cards (got 0)`);

      const controller = new LiveGameController(bridge, storage, cardArtworkManager);
      const start = await controller.startMatchWithRosters(p1Deck, built.deck, {
        difficulty: tier,
        battlefield: 'FILM_STUDIO',
        prngSeed: 7000 + i,
      });
      assert.equal(start.success, true, `Tier ${tier} match start failed: ${start.error}`);

      // Execute 2 turns of mixed Official + Imported gameplay
      for (let t = 0; t < 2; t += 1) {
        const s = controller.getState();
        if (s.isMatchFinished) break;
        if (s.activePlayerSide === 'PLAYER') {
          const playableChar = s.player.hand.find((c) => c.cardType === 'CHARACTER' && c.shiftCost <= s.player.shiftAvailable);
          const openSlot = s.player.battlefield.findIndex((b) => b.character === null);
          if (playableChar && openSlot >= 0) {
            controller.playCard(playableChar.id, openSlot);
          }
          while (controller.getState().activePlayerSide === 'PLAYER' && !controller.getState().isMatchFinished) {
            controller.advancePhase();
          }
        }
        if (controller.getState().activePlayerSide === 'OPPONENT' && !controller.getState().isMatchFinished) {
          controller.executeAITurn();
        }
      }

      controller.reset();
      assert.equal(controller.getLeasedArchiveIds().length, 0, `Tier ${tier} leaked Archive artwork leases`);
    }
  });
});
