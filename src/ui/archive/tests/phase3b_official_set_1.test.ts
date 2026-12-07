/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Phase 3B — 26 Redesigned Official Set 1 Cards & Imported-Ecosystem Compatibility Suite
 */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { indexedDB as fakeIDB } from 'fake-indexeddb';

(globalThis as any).indexedDB = fakeIDB;

import { OFFICIAL_SET_1_CARDS } from '../../officialSet1.js';
import { CardCompatibilityValidator, BUILT_IN_CARD_IDS } from '../cardCompatibilityValidator.js';
import { CardBridge } from '../cardBridge.js';
import { ArchiveStorage } from '../storage.js';
import { CardArtworkManager } from '../cardArtworkManager.js';
import { AIDeckConstructionService } from '../aiDeckBuilder.js';
import { SavedDeckService, SavedDeck, MemoryKeyValueStore } from '../savedDeckService.js';
import { validateRosterForMatch } from '../matchBridge.js';
import { calculateCollectionStats, filterCollectionCards } from '../../screens/CardCollectionScreen.js';
import { isSupervisorCard } from '../cardAccessors.js';
import { PlayableCardDefinition } from '../types.js';
import {
  createInitialGameState,
  instantiateCard,
  registerCardDefinition,
  CardDefinition,
  GameState,
} from '../../../engine/state.js';
import { executeAction } from '../../../engine/actions.js';
import { executeShiftStart, executeClockOut } from '../../../engine/turn_manager.js';
import { executeAttack } from '../../../engine/combat.js';

function createFreshBridge() {
  const storage = new ArchiveStorage();
  const artwork = new CardArtworkManager(storage);
  const validator = new CardCompatibilityValidator(storage);
  const bridge = new CardBridge(storage, artwork, validator);
  return { storage, artwork, validator, bridge };
}

function makeImportedPlayable(overrides: Partial<PlayableCardDefinition> & { playableCardId: string; displayName: string }): PlayableCardDefinition {
  return {
    archiveId: `arc-${overrides.playableCardId}`,
    variationName: 'Standard',
    cardType: 'CHARACTER',
    rarity: 'COMMON',
    department: 'TECH',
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
    flavor: 'Imported test card.',
    isActive: true,
    createdAt: '2026-11-26T00:00:00.000Z',
    updatedAt: '2026-11-26T00:00:00.000Z',
    ...overrides,
  };
}

describe('Phase 3B — 26 Official Set 1 Cards & Imported-Ecosystem Compatibility', () => {
  test('1. All 26 Official Set 1 definitions are registered, unique, and pass validation', async () => {
    assert.strictEqual(OFFICIAL_SET_1_CARDS.length, 26);

    const { validator, bridge } = createFreshBridge();
    const seenIds = new Set<string>();

    for (const card of OFFICIAL_SET_1_CARDS) {
      assert.strictEqual(card.source, 'OFFICIAL');
      assert.strictEqual(card.isActive, true);
      assert.ok(!seenIds.has(card.playableCardId), `Duplicate ID: ${card.playableCardId}`);
      seenIds.add(card.playableCardId);
      assert.ok(BUILT_IN_CARD_IDS.has(card.playableCardId), `${card.playableCardId} must be in BUILT_IN_CARD_IDS`);

      const report = await validator.validateWithStorage(card, { allowOfficialPlayable: true });
      assert.strictEqual(report.isPlayable, true, `${card.displayName} failed validation: ${report.errors.join('; ')}`);
      assert.strictEqual(report.category, 'VALID_PLAYABLE');

      const engineDef = bridge.convertPlayableToEngineCardDefinition(card);
      assert.strictEqual(engineDef.id, card.playableCardId);
    }

    // Distribution check: 5 Supervisors, 4 Other Characters, 6 Equipment, 7 Incidents, 4 Policies
    const sups = OFFICIAL_SET_1_CARDS.filter((c) => isSupervisorCard(c));
    const otherChars = OFFICIAL_SET_1_CARDS.filter((c) => c.cardType === 'CHARACTER' && !isSupervisorCard(c));
    const equip = OFFICIAL_SET_1_CARDS.filter((c) => c.cardType === 'EQUIPMENT');
    const incidents = OFFICIAL_SET_1_CARDS.filter((c) => c.cardType === 'INCIDENT');
    const policies = OFFICIAL_SET_1_CARDS.filter((c) => c.cardType === 'POLICY');
    assert.strictEqual(sups.length, 5);
    assert.strictEqual(otherChars.length, 4);
    assert.strictEqual(equip.length, 6);
    assert.strictEqual(incidents.length, 7);
    assert.strictEqual(policies.length, 4);
  });

  test('2. Collection, Deck Builder, and AI Deck Construction integrate all 26 Official cards alongside imported cards', async () => {
    const { storage, bridge } = createFreshBridge();

    // Seed representative imported cards into isolated fake-indexeddb storage
    const importedSample: PlayableCardDefinition[] = [
      makeImportedPlayable({ playableCardId: 'imp-tristan', displayName: 'TRISTAN FRONT', shiftCost: 2, attack: 6, health: 2, maxHealth: 2, efficiency: 6, stamina: 2, maxStamina: 2, isWorkStudy: true, subtype: 'WORK_STUDY' } as any),
      makeImportedPlayable({ playableCardId: 'imp-rob-front', displayName: 'ROB FRONT', shiftCost: 2, attack: 0, health: 4, maxHealth: 4, efficiency: 0, stamina: 4, maxStamina: 4, keywords: ['Front Desk Guard'], abilityId: 'ABILITY_FRONT_DESK_GUARD', abilityName: 'Staging Order 1', isWorkStudy: true, subtype: 'WORK_STUDY' } as any),
      makeImportedPlayable({ playableCardId: 'imp-undead-spencer', displayName: 'UNDEAD SPENCER', cardType: 'POLICY', rarity: 'UNIQUE', department: 'ADMIN', shiftCost: 1, attack: 0, health: 0, maxHealth: 0, efficiency: 0, stamina: 0, maxStamina: 0, abilityId: 'ABILITY_CAGE_LOCKDOWN', abilityName: 'Timmy Run' }),
      makeImportedPlayable({ playableCardId: 'imp-broken-gear', displayName: 'BROKEN GEAR', cardType: 'EQUIPMENT', rarity: 'UNIQUE', department: 'CHAOS', shiftCost: 4, attack: 0, health: 2, maxHealth: 2, efficiency: 0, stamina: 2, maxStamina: 2, abilityId: 'ABILITY_HEAVY_FLIGHT_CASE', abilityName: 'Rapid Return' }),
      makeImportedPlayable({ playableCardId: 'imp-doodle', displayName: 'DOODLE FRONT', cardType: 'INCIDENT', rarity: 'UNCOMMON', department: 'ADMIN', shiftCost: 3, attack: 0, health: 0, maxHealth: 0, efficiency: 0, stamina: 0, abilityId: 'ABILITY_ACTING_STUDENT', abilityName: 'Acting Student' }),
    ];
    for (const p of importedSample) {
      await storage.savePlayableCard(p);
    }

    const unified = await bridge.getUnifiedPlayableCatalog({ loadArtwork: false });
    assert.strictEqual(unified.length, 26 + 5, 'Unified catalog must contain 26 Set 1 + 5 imported');

    const officialFilter = filterCollectionCards(unified, {
      searchQuery: '',
      dept: 'ALL',
      rarity: 'ALL',
      cardType: 'ALL',
      source: 'OFFICIAL',
    });
    assert.strictEqual(officialFilter.length, 26);

    const stats = calculateCollectionStats(unified);
    assert.strictEqual(stats.total, 31);
    assert.strictEqual(stats.imported, 5);

    // AI Deck Builder can construct a legal 30-card deck from Official Set 1 + imported pool
    const set1PlusImported = unified.filter((c) => c.id.startsWith('bw-s1-') || c.id.startsWith('imp-'));
    const aiBuilder = new AIDeckConstructionService();
    const aiResult = aiBuilder.constructDeck(set1PlusImported, {
      difficulty: 'TECHNOLOGIST',
      prngSeed: 2026,
      preferredSupervisorId: 'bw-s1-001',
    });
    assert.strictEqual(aiResult.success, true, `AI deck construction failed: ${aiResult.errors?.join('; ')}`);
    assert.ok(aiResult.deck);
    assert.strictEqual(aiResult.diagnostics.totalCards, 30);
    assert.strictEqual(aiResult.diagnostics.supervisor?.cardId, 'bw-s1-001');

    const rosterValidation = await validateRosterForMatch(aiResult.deck!, bridge, storage);
    assert.strictEqual(rosterValidation.valid, true, `AI roster validation failed: ${rosterValidation.errors.join('; ')}`);
    assert.strictEqual(rosterValidation.totalCards, 30);
    assert.strictEqual(rosterValidation.supervisorCount, 1);

    // Legal mixed human 30-card deck (1 Supervisor + 29 mixed Official Set 1 & Imported)
    const mixedDeck: SavedDeck = {
      id: 'mixed_test_deck',
      name: 'Mixed Set 1 + Imported',
      cards: [
        { cardId: 'bw-s1-001', quantity: 1 },
        { cardId: 'imp-tristan', quantity: 2 },
        { cardId: 'imp-rob-front', quantity: 2 },
        { cardId: 'imp-undead-spencer', quantity: 2 },
        { cardId: 'imp-broken-gear', quantity: 2 },
        { cardId: 'imp-doodle', quantity: 2 },
        { cardId: 'bw-s1-006', quantity: 2 },
        { cardId: 'bw-s1-007', quantity: 2 },
        { cardId: 'bw-s1-008', quantity: 2 },
        { cardId: 'bw-s1-010', quantity: 2 },
        { cardId: 'bw-s1-012', quantity: 2 },
        { cardId: 'bw-s1-016', quantity: 2 },
        { cardId: 'bw-s1-017', quantity: 2 },
        { cardId: 'bw-s1-018', quantity: 2 },
        { cardId: 'bw-s1-021', quantity: 2 },
        { cardId: 'bw-s1-024', quantity: 1 },
      ],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    const mixedValidation = await validateRosterForMatch(mixedDeck, bridge, storage);
    assert.strictEqual(mixedValidation.valid, true, `Mixed deck failed: ${mixedValidation.errors.join('; ')}`);
    assert.strictEqual(mixedValidation.totalCards, 30);
    assert.strictEqual(mixedValidation.supervisorCount, 1);
  });

  test('3. Imported-card engine compatibility: Official Set 1 interacts cleanly with imported characters, equipment, policies, and incidents', () => {
    const { bridge } = createFreshBridge();
    const getDef = (id: string): CardDefinition => {
      const p = bridge.getOfficialSet1PlayableDefinition(id);
      assert.ok(p, `Missing Official Set 1 definition: ${id}`);
      const def = bridge.convertPlayableToEngineCardDefinition(p);
      registerCardDefinition(def);
      return def;
    };

    const p1Deck: CardDefinition[] = Array.from({ length: 30 }, (_, i) => ({ ...getDef('bw-s1-006'), id: `p1_filler_${i}` }));
    const p2Deck: CardDefinition[] = Array.from({ length: 30 }, (_, i) => ({ ...getDef('bw-s1-007'), id: `p2_filler_${i}` }));
    const state: GameState = createInitialGameState({ config: 'CONFIG_D', p1Deck, p2Deck });
    state.status = 'ACTIVE';
    state.currentPhase = 'OPERATIONAL_ACTION';
    state.activePlayerId = 'p1';
    state.currentTurn = 5;
    state.players.p1.baseShiftCapacity = 10;
    state.players.p1.currentShift = 10;
    state.players.p2.baseShiftCapacity = 10;
    state.players.p2.currentShift = 10;
    state.players.p1.hand = [];
    state.players.p2.hand = [];
    state.players.p1.battlefield = [];
    state.players.p2.battlefield = [];

    // Imported TRISTAN FRONT (2 SH 6/2 Work Study) + Official Peer Coaching Session (+2/+2) + Official Coiled XLR Boom Lead (+1 ATK on spell)
    const tristanDef: CardDefinition = {
      id: 'imp_tristan',
      name: 'TRISTAN FRONT',
      cardType: 'CHARACTER',
      rarity: 'COMMON',
      isWorkStudy: true,
      subtype: 'WORK_STUDY',
      baseCost: 2,
      attack: 6,
      health: 2,
      efficiency: 6,
      stamina: 2,
      isFrontDeskGuard: false,
      isRush: false,
      isFirstResponder: false,
      isInfiltration: false,
      hasOnDeployAbility: false,
      abilities: [],
    };
    const tristan = instantiateCard(tristanDef, 'p1', 'BATTLEFIELD');
    state.players.p1.battlefield.push({
      slotId: 'slot_0',
      card: tristan,
      canAttack: true,
      enteredTurn: 2,
      hasAttackedThisTurn: false,
    });

    // Attach Official Coiled XLR Boom Lead (ON_SPELL_CAST +1 ATK)
    const xlrInst = instantiateCard(getDef('bw-s1-012'), 'p1', 'HAND');
    state.players.p1.hand.push(xlrInst);
    const equipRes = executeAction(state, {
      type: 'PLAY_CARD',
      playerId: 'p1',
      cardInstanceId: xlrInst.instanceId,
      targetHostInstanceId: tristan.instanceId,
    });
    assert.strictEqual(equipRes.success, true);
    assert.strictEqual(tristan.attack, 7); // 6 + 1

    // Cast Official Peer Coaching Session (Helping Hand +2/+2 to Work Study) -> also triggers Coiled XLR Boom Lead (+1 ATK)
    const peerInst = instantiateCard(getDef('bw-s1-017'), 'p1', 'HAND');
    state.players.p1.hand.push(peerInst);
    const castRes = executeAction(state, {
      type: 'PLAY_CARD',
      playerId: 'p1',
      cardInstanceId: peerInst.instanceId,
    });
    assert.strictEqual(castRes.success, true);
    assert.strictEqual(state.pendingDecision?.type, 'ABILITY_TARGET_SELECTION');
    const targetRes = executeAction(state, {
      type: 'RESOLVE_ABILITY_TARGET',
      playerId: 'p1',
      target: { type: 'CHARACTER', characterInstanceId: tristan.instanceId },
    });
    assert.strictEqual(targetRes.success, true);
    assert.strictEqual(tristan.attack, 10, '6 base + 1 XLR + 2 Helping Hand + 1 Rabbit in a Hat = 10 ATK');
    assert.strictEqual(tristan.health, 5, '2 base + 1 XLR + 2 Helping Hand = 5 HP');

    // Imported ROB FRONT (Front Desk Guard) bypassed by Official Waitlist Courier (Infiltration + Rush)
    const robDef: CardDefinition = {
      id: 'imp_rob_front',
      name: 'ROB FRONT',
      cardType: 'CHARACTER',
      rarity: 'COMMON',
      isWorkStudy: true,
      subtype: 'WORK_STUDY',
      baseCost: 2,
      attack: 0,
      health: 4,
      efficiency: 0,
      stamina: 4,
      isFrontDeskGuard: true,
      isRush: false,
      isFirstResponder: false,
      isInfiltration: false,
      hasOnDeployAbility: false,
      abilities: [],
    };
    const rob = instantiateCard(robDef, 'p2', 'BATTLEFIELD');
    state.players.p2.battlefield.push({
      slotId: 'slot_0',
      card: rob,
      canAttack: true,
      enteredTurn: 2,
      hasAttackedThisTurn: false,
    });
    const decoy = instantiateCard(getDef('bw-s1-006'), 'p2', 'BATTLEFIELD');
    state.players.p2.battlefield.push({
      slotId: 'slot_1',
      card: decoy,
      canAttack: true,
      enteredTurn: 2,
      hasAttackedThisTurn: false,
    });

    const courier = instantiateCard(getDef('bw-s1-007'), 'p1', 'HAND');
    state.players.p1.hand.push(courier);
    const deployCourier = executeAction(state, {
      type: 'PLAY_CARD',
      playerId: 'p1',
      cardInstanceId: courier.instanceId,
      targetSlotIndex: 1,
    });
    assert.strictEqual(deployCourier.success, true);
    // Infiltration + Rush lets Waitlist Courier attack decoy past ROB FRONT on deploy turn
    const atkRes = executeAttack(state, courier.instanceId, { type: 'CHARACTER', characterInstanceId: decoy.instanceId });
    assert.strictEqual(atkRes.success, true);

    // Official Equipment Recall Notice destroys opponent's imported BROKEN GEAR
    const brokenGearDef: CardDefinition = {
      id: 'imp_broken_gear',
      name: 'BROKEN GEAR',
      cardType: 'EQUIPMENT',
      rarity: 'UNIQUE',
      baseCost: 4,
      attack: 0,
      health: 0,
      efficiency: 0,
      stamina: 0,
      isFrontDeskGuard: false,
      isRush: false,
      hasOnDeployAbility: false,
      abilities: [],
      equipmentBonus: { efficiency: 0, maxStamina: 2, stamina: 2, grantedKeywords: ['Rapid Return'] },
    };
    const brokenGear = instantiateCard(brokenGearDef, 'p2', 'BATTLEFIELD');
    rob.attachments = [brokenGear];
    const recallInst = instantiateCard(getDef('bw-s1-018'), 'p1', 'HAND');
    state.players.p1.hand.push(recallInst);
    const recallPlay = executeAction(state, { type: 'PLAY_CARD', playerId: 'p1', cardInstanceId: recallInst.instanceId });
    assert.strictEqual(recallPlay.success, true);
    const recallTarget = executeAction(state, {
      type: 'RESOLVE_ABILITY_TARGET',
      playerId: 'p1',
      target: { type: 'EQUIPMENT', hostInstanceId: rob.instanceId, equipmentInstanceId: brokenGear.instanceId },
    });
    assert.strictEqual(recallTarget.success, true);
    assert.strictEqual(rob.attachments?.length || 0, 0, 'Equipment Recall Notice must destroy imported BROKEN GEAR');

    // Official Mandatory Coffee Break heals Supervisor at END_OF_SHIFT
    state.players.p1.playerHealth = 18;
    state.players.p1.morale = 18;
    const coffeePolicy = instantiateCard(getDef('bw-s1-025'), 'p1', 'HAND');
    state.players.p1.hand.push(coffeePolicy);
    executeAction(state, { type: 'PLAY_CARD', playerId: 'p1', cardInstanceId: coffeePolicy.instanceId });
    executeClockOut(state);
    assert.strictEqual(state.players.p1.playerHealth, 19, 'Mandatory Coffee Break must heal +1 Player Health at END_OF_SHIFT');
  });

  test('4. Existing default starter saved deck remains readable and valid', async () => {
    const { storage, bridge } = createFreshBridge();
    const deckService = new SavedDeckService(new MemoryKeyValueStore());
    const starter = deckService.getActiveDeck();
    assert.ok(starter);
    const report = await validateRosterForMatch(starter, bridge, storage);
    assert.strictEqual(report.valid, true);
    assert.strictEqual(report.totalCards, 30);
  });
});
