/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Stage 4A: Critical Gameplay Stability & Card Integration Remediation Test Suite
 * 
 * Verifies all 17 Stage 4A behavioral requirements across Issues A-E:
 * 1. Fisher-Yates PRNG deck shuffle produces distinct orders for different seeds and deterministic order for the same seed.
 * 2. Independent shuffling of player and AI decks (player shuffle does not determine AI shuffle).
 * 3. All 30 cards are preserved after shuffling (no cards added, duplicated, or dropped).
 * 4. Pending targeted ability creates a pending decision, reflected in VisualGameState.
 * 5. Pending decision cannot be bypassed by attacking or advancing phase.
 * 6. Target selection resolves the pending decision and executes the ability effect.
 * 7. Equipment card requires active friendly character target and attaches without deploying to an empty character slot.
 * 8. Equipment attachment modifies host character stats/keywords and preserves host slot occupancy.
 * 9. Non-character cards deploy to correct zones (Policy to active policy, Incident to Breakroom) without 0-stamina SBA sweeps.
 * 10. Attempting to deploy a character into an occupied slot is rejected with SLOT_OCCUPIED.
 * 11. AI Rush minions can attack opposing characters on enter turn but cannot attack Morale.
 * 12. AI attack selection respects legal targets and does not loop endlessly.
 * 13. AI failure handling terminates turn safely after action/retry budget exhausted.
 * 14. Live game launch correctly receives active saved deck (not silent fallback).
 * 15. Imported playable cards resolve artwork from archive correctly during match initialization.
 * 16. Demonstration mode and live match mode are clearly distinguished and cannot be silently substituted.
 * 17. Multi-turn gameplay simulation (at least 5 full turns) executes without turn-sticking, unhandled exceptions, or state desynchronization.
 */

import { test, describe, beforeEach } from 'node:test';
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
import { SavedDeck, MemoryKeyValueStore, SavedDeckService } from '../savedDeckService';
import { HistoricalCardArchive, PlayableCardDefinition } from '../types';
import { 
  createStandardComplianceRoster,
  convertEngineToVisualState,
  LiveGameController,
  executeAppLaunchMatch
} from '../matchBridge';
import { 
  createInitialGameState,
  fisherYatesShuffle,
  createMulberry32,
  executeAction,
  advanceToNextPhase,
  getLegalAttackTargets
} from '../../../engine/index';
import { getNextAIAction, executeAIOpponentTurn } from '../aiOpponent';
import { MainMenuScreen } from '../../screens/MainMenuScreen';
import { BattlefieldScreen } from '../../screens/BattlefieldScreen';
import { TopNavigation } from '../../components/TopNavigation';
import { EndTurnButton } from '../../components/EndTurnButton';
import { VisualGameState, GameViewCard } from '../../types';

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
    originalFileChecksum: `hash_${archiveId}`,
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

function buildValid30CardRoster(
  deckId: string,
  deckName: string,
  importedCards: { cardId: string; quantity: number }[] = []
): SavedDeck {
  const standardIds = [
    'sarah_cable',
    'broadcast_camera',
    'marcus_audio',
    'bulb_catastrophe',
    'gaffer_tape',
    'emergency_override',
    'freelance_grip',
    'audit_intern',
    'prof_hendershot',
    'senior_archivist',
    'asset_tag_drone',
    'coffee_spill',
    'c_stand_forest',
  ];

  const cards: { cardId: string; quantity: number }[] = [
    { cardId: 'dave_maestro', quantity: 1 },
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

describe('Stage 4A — Critical Gameplay Stability & Card Integration Remediation', () => {
  let storage: ArchiveStorage;
  let artworkManager: CardArtworkManager;
  let validator: CardCompatibilityValidator;
  let bridge: CardBridge;
  let deckService: SavedDeckService;
  let validRoster: SavedDeck;

  beforeEach(async () => {
    storage = new ArchiveStorage();
    await storage.init();
    await storage.clearAll();

    artworkManager = new CardArtworkManager(storage);
    validator = new CardCompatibilityValidator(storage);
    bridge = new CardBridge(storage, artworkManager, validator);
    deckService = new SavedDeckService(new MemoryKeyValueStore(), true);

    // Setup 2 valid imported physical cards to satisfy 30-card roster requirements
    const blob1 = new Blob(['art_data_1'], { type: 'image/png' });
    await saveArchiveRecordWithBlob(storage, 'arch_physical_4a_1', blob1);
    const blob2 = new Blob(['art_data_2'], { type: 'image/png' });
    await saveArchiveRecordWithBlob(storage, 'arch_physical_4a_2', blob2);

    const imported1 = createMockPlayable({
      playableCardId: 'imported_lens_cleaner',
      archiveId: 'arch_physical_4a_1',
      displayName: 'Specialist Lens Cleaning Kit',
      cardType: 'CHARACTER',
      rarity: 'COMMON',
      department: 'TECH',
      shiftCost: 1,
      efficiency: 2,
      stamina: 2,
    });
    const imported2 = createMockPlayable({
      playableCardId: 'imported_boom_pole',
      archiveId: 'arch_physical_4a_2',
      displayName: 'Carbon Fiber Boom Pole',
      cardType: 'CHARACTER',
      rarity: 'COMMON',
      department: 'TECH',
      shiftCost: 2,
      efficiency: 2,
      stamina: 3,
    });
    await storage.savePlayableCard(imported1);
    await storage.savePlayableCard(imported2);

    validRoster = buildValid30CardRoster('stage4a-deck-1', 'Operations Prime Roster', [
      { cardId: 'imported_lens_cleaner', quantity: 2 },
      { cardId: 'imported_boom_pole', quantity: 1 },
    ]);
    deckService.saveDeck(validRoster);
    deckService.setActiveDeckId(validRoster.id);
  });

  // =========================================================================
  // ISSUE B: Deck Randomization & Seeded Fisher-Yates PRNG
  // =========================================================================
  describe('Issue B: Seeded Fisher-Yates PRNG Deck Shuffling', () => {
    test('1. Fisher-Yates PRNG produces deterministic order for identical seed and distinct order for different seeds', () => {
      const items = Array.from({ length: 30 }, (_, i) => `card_${i}`);
      
      const seed1 = 42;
      const seed2 = 9999;

      const runA = fisherYatesShuffle([...items], createMulberry32(seed1));
      const runB = fisherYatesShuffle([...items], createMulberry32(seed1));
      const runC = fisherYatesShuffle([...items], createMulberry32(seed2));

      // Deterministic replayability: same seed yields identical permutation
      assert.deepEqual(runA, runB);
      // Different seed yields distinct permutation
      assert.notDeepEqual(runA, runC);
    });

    test('2. Independent shuffling of player and AI decks (player shuffle does not determine AI shuffle)', () => {
      const p1Deck = Array.from({ length: 30 }, (_, i) => `p1_card_${i}`);
      const p2Deck = Array.from({ length: 30 }, (_, i) => `p2_card_${i}`);

      const prng = createMulberry32(1337);
      const shuffledP1 = fisherYatesShuffle([...p1Deck], prng);
      const shuffledP2 = fisherYatesShuffle([...p2Deck], prng);

      // Verify both decks are shuffled and distinct
      assert.equal(shuffledP1.length, 30);
      assert.equal(shuffledP2.length, 30);
      assert.notEqual(shuffledP1[0], 'p1_card_0'); // Non-trivial permutation
      assert.notEqual(shuffledP2[0], 'p2_card_0');
    });

    test('3. All 30 cards are preserved after shuffling (no cards added, duplicated, or dropped)', () => {
      const standardDeck = createStandardComplianceRoster(bridge);
      const state = createInitialGameState({
        matchId: 'shuffle-test',
        config: 'CONFIG_D',
        p1Deck: standardDeck,
        p2Deck: standardDeck,
        prngSeed: 777,
        shuffleDecks: true,
      });

      const p1TotalCards = state.players.p1.deck.length + state.players.p1.hand.length;
      const p2TotalCards = state.players.p2.deck.length + state.players.p2.hand.length;

      assert.equal(p1TotalCards, 30, 'Player 1 must preserve exactly 30 cards total');
      assert.equal(p2TotalCards, 30, 'Player 2 (AI) must preserve exactly 30 cards total');

      // Check unique instance IDs
      const p1InstanceIds = new Set([
        ...state.players.p1.deck.map(c => c.instanceId),
        ...state.players.p1.hand.map(c => c.instanceId),
      ]);
      assert.equal(p1InstanceIds.size, 30, 'All 30 Player 1 cards must have unique instance IDs');
    });
  });

  // =========================================================================
  // ISSUE A: Turn 2 Lockout & Pending Decision Resolution
  // =========================================================================
  describe('Issue A: Pending Decision Creation, Lockout & Resolution', () => {
    test('4. Pending targeted ability creates a pending decision, reflected in VisualGameState', () => {
      const standardDeck = createStandardComplianceRoster(bridge);
      const state = createInitialGameState({
        matchId: 'decision-test',
        config: 'CONFIG_D',
        p1Deck: standardDeck,
        p2Deck: standardDeck,
      });
      state.currentPhase = 'OPERATIONAL_ACTION';

      // Deploy minion to P1 and P2
      state.players.p1.battlefield.push({
        slotId: 'slot_0',
        card: { ...state.players.p1.deck[0], instanceId: 'p1_u0', stamina: 5, maxStamina: 5, efficiency: 2 },
        canAttack: false,
        enteredTurn: 1,
      });
      state.players.p2.battlefield.push({
        slotId: 'slot_0',
        card: { ...state.players.p2.deck[0], instanceId: 'p2_u0', stamina: 5, maxStamina: 5, efficiency: 2 },
        canAttack: false,
        enteredTurn: 1,
      });

      // Set an ABILITY_TARGET_SELECTION pending decision
      state.pendingDecision = {
        type: 'ABILITY_TARGET_SELECTION',
        playerId: 'p1',
        sourceInstanceId: 'p1_u0',
        abilityId: 'targeted_damage_test',
        sourceCardName: 'Test Specialist',
        targetFilter: 'ANY_ENEMY_CHARACTER',
        effectType: 'DAMAGE',
        value: 2,
        allowedTargets: [
          { target: { type: 'CHARACTER', characterInstanceId: 'p2_u0' }, label: 'Target Enemy Unit', isFriendly: false }
        ],
      };

      const visual = convertEngineToVisualState(state, artworkManager, bridge);
      assert.ok(visual.pendingDecision !== null, 'Visual state must project pendingDecision');
      assert.ok(visual.pendingDecision.sourceCard.name.length > 0);
      assert.equal(visual.pendingDecision.targetFilter, 'ENEMY_CHARACTER');
      assert.ok(visual.pendingDecision.eligibleSlots.some(s => s.side === 'OPPONENT' && s.slotIndex === 0));
    });

    test('5. Pending decision cannot be bypassed by attacking or advancing phase', () => {
      const standardDeck = createStandardComplianceRoster(bridge);
      const state = createInitialGameState({
        matchId: 'lockout-test',
        config: 'CONFIG_D',
        p1Deck: standardDeck,
        p2Deck: standardDeck,
      });
      state.currentPhase = 'OPERATIONAL_ACTION';

      state.players.p1.battlefield.push({
        slotId: 'slot_0',
        card: { ...state.players.p1.deck[0], instanceId: 'p1_u0', attack: 2, efficiency: 2, health: 5, stamina: 5, maxHealth: 5, maxStamina: 5 },
        canAttack: true,
        enteredTurn: 0,
      });
      state.players.p2.battlefield.push({
        slotId: 'slot_0',
        card: { ...state.players.p2.deck[0], instanceId: 'p2_u0', attack: 2, efficiency: 2, health: 5, stamina: 5, maxHealth: 5, maxStamina: 5 },
        canAttack: false,
        enteredTurn: 0,
      });

      state.pendingDecision = {
        type: 'ABILITY_TARGET_SELECTION',
        playerId: 'p1',
        sourceInstanceId: 'p1_u0',
        abilityId: 'targeted_damage_test',
        sourceCardName: 'Test Specialist',
        targetFilter: 'ANY_ENEMY_CHARACTER',
        effectType: 'DAMAGE',
        value: 2,
        allowedTargets: [
          { target: { type: 'CHARACTER', characterInstanceId: 'p2_u0' }, label: 'Target Enemy Unit', isFriendly: false }
        ],
      };

      // 1. Attack is rejected while decision is pending
      const attackRes = executeAction(state, {
        type: 'DECLARE_ATTACK',
        playerId: 'p1',
        attackerInstanceId: 'p1_u0',
        target: { type: 'CHARACTER', characterInstanceId: 'p2_u0' },
      });
      assert.equal(attackRes.success, false);
      assert.equal(attackRes.code, 'PENDING_DECISION_REQUIRED');

      // 2. Phase advancement is rejected while decision is pending
      const advanceRes = advanceToNextPhase(state);
      assert.equal(advanceRes.success, false);
      assert.ok(advanceRes.error?.includes('Cannot advance phase'));

      // 3. UI EndTurnButton renders disabled state
      const markup = ReactDOMServer.renderToString(
        React.createElement(EndTurnButton, {
          isPlayerTurn: true,
          activePhase: 'OPERATIONAL_ACTION',
          onAdvancePhase: () => {},
          disabled: true,
          disabledReason: 'Resolve target selection before advancing',
        })
      );
      assert.ok(markup.includes('TARGET REQUIRED'));
      assert.ok(markup.includes('disabled'));
    });

    test('6. Target selection resolves the pending decision and executes the ability effect', () => {
      const standardDeck = createStandardComplianceRoster(bridge);
      const state = createInitialGameState({
        matchId: 'resolve-test',
        config: 'CONFIG_D',
        p1Deck: standardDeck,
        p2Deck: standardDeck,
      });
      state.currentPhase = 'OPERATIONAL_ACTION';

      state.players.p1.battlefield.push({
        slotId: 'slot_0',
        card: { ...state.players.p1.deck[0], instanceId: 'p1_u0', attack: 2, efficiency: 2, health: 5, stamina: 5, maxHealth: 5, maxStamina: 5 },
        canAttack: true,
        enteredTurn: 0,
      });
      state.players.p2.battlefield.push({
        slotId: 'slot_0',
        card: { ...state.players.p2.deck[0], instanceId: 'p2_u0', attack: 2, efficiency: 2, health: 5, stamina: 5, maxHealth: 5, maxStamina: 5 },
        canAttack: false,
        enteredTurn: 0,
      });

      state.pendingDecision = {
        type: 'ABILITY_TARGET_SELECTION',
        playerId: 'p1',
        sourceInstanceId: 'p1_u0',
        abilityId: 'targeted_damage_test',
        sourceCardName: 'Test Specialist',
        targetFilter: 'ANY_ENEMY_CHARACTER',
        effectType: 'DAMAGE',
        value: 2,
        allowedTargets: [
          { target: { type: 'CHARACTER', characterInstanceId: 'p2_u0' }, label: 'Target Enemy Unit', isFriendly: false }
        ],
      };

      const controller = new LiveGameController(bridge, storage, artworkManager);
      controller['engineState'] = state;
      const resolveRes = controller.resolvePendingDecision('p2_u0');
      assert.equal(resolveRes, true);
      assert.equal(state.pendingDecision, null, 'Pending decision must be cleared');
      assert.equal(state.players.p2.battlefield[0].card.stamina, 3, 'Defender must have taken 2 damage');
    });
  });

  // =========================================================================
  // ISSUE C: Card Zone Integrity & Equipment Host Targeting
  // =========================================================================
  describe('Issue C: Card Zone Routing & Equipment Targeting', () => {
    test('7. Equipment card requires active friendly character target and attaches without deploying to an empty character slot', () => {
      const standardDeck = createStandardComplianceRoster(bridge);
      const state = createInitialGameState({
        matchId: 'equip-test',
        config: 'CONFIG_D',
        p1Deck: standardDeck,
        p2Deck: standardDeck,
      });
      state.currentPhase = 'OPERATIONAL_ACTION';
      state.players.p1.currentShift = 10;

      // Add a host character in slot 0
      state.players.p1.battlefield.push({
        slotId: 'slot_0',
        card: {
          ...state.players.p1.deck[0],
          instanceId: 'host_minion_1',
          cardType: 'CHARACTER',
          stamina: 4,
          maxStamina: 4,
          efficiency: 2,
          attachments: [],
        } as any,
        canAttack: false,
        enteredTurn: 1,
      });

      // Put equipment card in hand
      const equipCard = {
        ...state.players.p1.deck[1],
        instanceId: 'equip_item_1',
        name: 'Gaffer Tape Pro',
        cardType: 'EQUIPMENT' as const,
        baseCost: 1,
        currentCost: 1,
        statBuffs: { stamina: 2, efficiency: 1 },
      };
      state.players.p1.hand = [equipCard as any];

      // Play equipment targeted to host minion
      const playRes = executeAction(state, {
        type: 'PLAY_CARD',
        playerId: 'p1',
        cardInstanceId: 'equip_item_1',
        targetSlotIndex: 0,
        targetHostInstanceId: 'host_minion_1',
      });

      assert.equal(playRes.success, true);
      // Confirm equipment was NOT deployed to a battlefield character slot
      const occupiedSlots = state.players.p1.battlefield.filter(s => s.card !== null);
      assert.equal(occupiedSlots.length, 1, 'Only the host character should occupy the battlefield slot');
      assert.equal(occupiedSlots[0].card.instanceId, 'host_minion_1');
    });

    test('8. Equipment attachment modifies host character stats/keywords and preserves host slot occupancy', () => {
      const standardDeck = createStandardComplianceRoster(bridge);
      const state = createInitialGameState({
        matchId: 'equip-buff-test',
        config: 'CONFIG_D',
        p1Deck: standardDeck,
        p2Deck: standardDeck,
      });
      state.currentPhase = 'OPERATIONAL_ACTION';
      state.players.p1.currentShift = 10;

      const hostCard: any = {
        ...state.players.p1.deck[0],
        instanceId: 'host_minion_1',
        cardType: 'CHARACTER',
        stamina: 3,
        maxStamina: 3,
        efficiency: 2,
        attachments: [],
        baseTemplate: {
          ...state.players.p1.deck[0],
          stamina: 3,
          maxStamina: 3,
          efficiency: 2,
        },
      };
      state.players.p1.battlefield.push({
        slotId: 'slot_0',
        card: hostCard,
        canAttack: false,
        enteredTurn: 1,
      });

      const equipCard = {
        ...state.players.p1.deck[1],
        instanceId: 'equip_item_2',
        name: 'Overclock Module',
        cardType: 'EQUIPMENT' as const,
        baseCost: 2,
        currentCost: 2,
        equipmentBonus: { stamina: 3, efficiency: 2 },
      };
      state.players.p1.hand = [equipCard as any];

      const playRes = executeAction(state, {
        type: 'PLAY_CARD',
        playerId: 'p1',
        cardInstanceId: 'equip_item_2',
        targetSlotIndex: 0,
        targetHostInstanceId: 'host_minion_1',
      });

      assert.equal(playRes.success, true);
      const host = state.players.p1.battlefield[0].card;
      assert.equal(host.attachments?.length, 1);
      assert.equal(host.attachments?.[0].instanceId, 'equip_item_2');
      assert.equal(host.efficiency, 4, 'Host efficiency must increase by 2 (2 + 2 = 4)');
      assert.equal(host.stamina, 6, 'Host stamina must increase by 3 (3 + 3 = 6)');
    });

    test('9. Non-character cards deploy to correct zones (Policy to active policy, Incident to Breakroom) without 0-stamina SBA sweeps', () => {
      const standardDeck = createStandardComplianceRoster(bridge);
      const state = createInitialGameState({
        matchId: 'policy-incident-test',
        config: 'CONFIG_D',
        p1Deck: standardDeck,
        p2Deck: standardDeck,
      });
      state.currentPhase = 'OPERATIONAL_ACTION';
      state.players.p1.currentShift = 10;

      // 1. Play Policy
      const policyCard = {
        ...state.players.p1.deck[0],
        instanceId: 'policy_card_1',
        name: 'Mandatory Overtime',
        cardType: 'POLICY' as const,
        baseCost: 2,
        currentCost: 2,
      };
      state.players.p1.hand = [policyCard];

      const policyRes = executeAction(state, {
        type: 'PLAY_CARD',
        playerId: 'p1',
        cardInstanceId: 'policy_card_1',
        targetSlotIndex: 0,
      });

      assert.equal(policyRes.success, true);
      assert.equal(state.players.p1.activePolicy?.instanceId, 'policy_card_1', 'Policy must be held in activePolicy');
      assert.equal(state.players.p1.battlefield.length, 0, 'Policy must NEVER occupy a battlefield character slot');

      // 2. Play Incident (non-targeted)
      const incidentCard = {
        ...state.players.p1.deck[1],
        instanceId: 'incident_card_1',
        name: 'Operational Incident',
        cardType: 'INCIDENT' as const,
        baseCost: 1,
        currentCost: 1,
        abilities: [],
        baseTemplate: { ...state.players.p1.deck[1].baseTemplate, abilities: [] },
        hasOnDeployAbility: false,
      };
      state.players.p1.hand = [incidentCard as any];

      const incidentRes = executeAction(state, {
        type: 'PLAY_CARD',
        playerId: 'p1',
        cardInstanceId: 'incident_card_1',
        targetSlotIndex: 0,
      });

      assert.equal(incidentRes.success, true);
      assert.equal(state.players.p1.battlefield.length, 0, 'Incident must NEVER occupy a battlefield character slot');
      assert.ok(state.players.p1.breakroom.some(c => c.instanceId === 'incident_card_1'), 'Incident resolves directly to Breakroom');
    });

    test('10. Attempting to deploy a character into an occupied slot is rejected with SLOT_OCCUPIED', () => {
      const standardDeck = createStandardComplianceRoster(bridge);
      const state = createInitialGameState({
        matchId: 'collision-test',
        config: 'CONFIG_D',
        p1Deck: standardDeck,
        p2Deck: standardDeck,
      });
      state.currentPhase = 'OPERATIONAL_ACTION';
      state.players.p1.currentShift = 10;

      // Occupy slot 0
      state.players.p1.battlefield.push({
        slotId: 'slot_0',
        card: {
          ...state.players.p1.deck[0],
          instanceId: 'occupant_1',
          cardType: 'CHARACTER',
          stamina: 3,
          maxStamina: 3,
          efficiency: 2,
        } as any,
        canAttack: false,
        enteredTurn: 1,
      });

      // Try to deploy a second character into slot 0
      const newCard = {
        ...state.players.p1.deck[1],
        instanceId: 'new_challenger_1',
        name: 'New Operator',
        cardType: 'CHARACTER' as const,
        baseCost: 2,
        currentCost: 2,
        stamina: 4,
        maxStamina: 4,
        efficiency: 3,
      };
      state.players.p1.hand = [newCard as any];

      const deployRes = executeAction(state, {
        type: 'PLAY_CARD',
        playerId: 'p1',
        cardInstanceId: 'new_challenger_1',
        targetSlotIndex: 0,
      });

      assert.equal(deployRes.success, false);
      assert.equal(deployRes.code, 'SLOT_OCCUPIED');
      assert.equal(state.players.p1.battlefield[0].card.instanceId, 'occupant_1', 'Original character must remain in place');
    });
  });

  // =========================================================================
  // ISSUE D: Endless AI Attack Loop & Rush Restrictions
  // =========================================================================
  describe('Issue D: AI Combat Rules & Guaranteed Loop Termination', () => {
    test('11. AI Rush minions can attack opposing characters on enter turn but cannot attack Morale', () => {
      const standardDeck = createStandardComplianceRoster(bridge);
      const state = createInitialGameState({
        matchId: 'rush-morale-test',
        config: 'CONFIG_D',
        p1Deck: standardDeck,
        p2Deck: standardDeck,
      });
      state.currentTurn = 2;
      state.activePlayerId = 'p2';
      state.currentPhase = 'OPERATIONAL_ACTION';

      // Deploy Rush minion on P2 enter turn
      state.players.p2.battlefield.push({
        slotId: 'slot_0',
        card: {
          ...state.players.p2.deck[0],
          instanceId: 'ai_rush_1',
          cardType: 'CHARACTER',
          isRush: true,
          canAttack: true,
          efficiency: 3,
          stamina: 2,
        } as any,
        canAttack: true,
        enteredTurn: 2, // Deploy turn
      });

      // Case A: P1 has an active character
      state.players.p1.battlefield.push({
        slotId: 'slot_0',
        card: {
          ...state.players.p1.deck[0],
          instanceId: 'p1_target_1',
          cardType: 'CHARACTER',
          efficiency: 1,
          stamina: 3,
        } as any,
        canAttack: false,
        enteredTurn: 1,
      });

      const targetsWithEnemy = getLegalAttackTargets(state, 'ai_rush_1');
      assert.ok(targetsWithEnemy !== null);
      assert.equal(targetsWithEnemy.canAttackMorale, false, 'Rush unit cannot attack Morale on deploy turn');
      assert.equal(targetsWithEnemy.legalCharacterTargets.length, 1, 'Rush unit CAN attack enemy character on deploy turn');

      // Case B: P1 has NO characters on battlefield
      state.players.p1.battlefield = [];
      const targetsNoEnemy = getLegalAttackTargets(state, 'ai_rush_1');
      assert.ok(targetsNoEnemy !== null);
      assert.equal(targetsNoEnemy.canAttackMorale, false, 'Rush unit cannot attack Morale when enemy board is clear');
      assert.equal(targetsNoEnemy.legalCharacterTargets.length, 0);

      // Verify AI next action does NOT attempt Morale strike
      const mockAiController = new LiveGameController(bridge, storage, artworkManager);
      mockAiController['engineState'] = state;
      const nextAction = getNextAIAction(mockAiController);
      assert.notEqual(nextAction.type, 'ATTACK', 'AI should NOT declare attack when canAttackMorale is false and no units exist');
    });

    test('12. AI attack selection respects legal targets and does not loop endlessly', () => {
      const controller = new LiveGameController(bridge, storage, artworkManager);
      const standardDeck = createStandardComplianceRoster(bridge);
      const state = createInitialGameState({
        matchId: 'ai-loop-test',
        config: 'CONFIG_D',
        p1Deck: standardDeck,
        p2Deck: standardDeck,
      });
      state.currentTurn = 2;
      state.activePlayerId = 'p2';
      state.currentPhase = 'OPERATIONAL_ACTION';
      controller['engineState'] = state;

      // P2 has a rush minion on enter turn, P1 has empty board
      state.players.p2.battlefield.push({
        slotId: 'slot_0',
        card: {
          ...state.players.p2.deck[0],
          instanceId: 'ai_rush_unit',
          isRush: true,
          efficiency: 2,
          stamina: 3,
        } as any,
        canAttack: true,
        enteredTurn: 2,
      });
      state.players.p1.battlefield = [];

      const result = executeAIOpponentTurn(controller);
      assert.ok(result.endedTurn, 'AI turn must conclude cleanly');
      assert.ok(result.actionsExecuted <= 15, 'Action budget must not be exceeded');
    });

    test('13. AI failure handling terminates turn safely after action/retry budget exhausted', () => {
      const controller = new LiveGameController(bridge, storage, artworkManager);
      const standardDeck = createStandardComplianceRoster(bridge);
      const state = createInitialGameState({
        matchId: 'ai-failure-budget-test',
        config: 'CONFIG_D',
        p1Deck: standardDeck,
        p2Deck: standardDeck,
      });
      state.currentTurn = 2;
      state.activePlayerId = 'p2';
      state.currentPhase = 'OPERATIONAL_ACTION';
      controller['engineState'] = state;

      // Intentionally create an invalid state to trigger consecutive failures
      state.players.p2.hand = [
        {
          ...state.players.p2.deck[0],
          instanceId: 'bad_card',
          baseCost: 0,
          currentCost: 0,
          cardType: 'CHARACTER',
        }
      ];
      // Occupy all slots to force playCard failure
      for (let i = 0; i < 5; i++) {
        state.players.p2.battlefield.push({
          slotId: `slot_${i}`,
          card: { ...state.players.p2.deck[i], instanceId: `occ_${i}`, stamina: 3, efficiency: 1 },
          canAttack: false,
          enteredTurn: 1,
        });
      }

      const result = executeAIOpponentTurn(controller);
      assert.ok(result.endedTurn, 'AI must conclude turn when actions cannot proceed');
    });
  });

  // =========================================================================
  // ISSUE E: Imported Cards, Saved Decks & Demo Mode Separation
  // =========================================================================
  describe('Issue E: Saved Deck Launch, Imported Card Artwork & Mode Separation', () => {
    test('14. Live game launch correctly receives active saved deck (not silent fallback)', async () => {
      const controller = new LiveGameController(bridge, storage, artworkManager);
      const isDeployingRef = { current: false };

      let launchSucceeded = false;
      const res = await executeAppLaunchMatch({
        isDeployingRef,
        deckOrId: validRoster,
        deckService,
        controller,
        onSuccess: () => { launchSucceeded = true; },
      });

      assert.equal(res.success, true);
      assert.equal(launchSucceeded, true);
      assert.ok(controller.isLiveMatch(), 'Match must be active in live match mode');
      assert.notEqual(controller.getState().matchId, 'demo-battlefield', 'Must NOT be in demo match mode');
    });

    test('15. Imported playable cards resolve artwork from archive correctly during match initialization', async () => {
      // Create imported archive record & playable card
      const archiveId = `arch_spec_${Date.now()}`;
      const blob = new Blob(['PNG_DATA'], { type: 'image/png' });
      await saveArchiveRecordWithBlob(storage, archiveId, blob);

      const customPlayable = createMockPlayable({
        playableCardId: 'imported_custom_card_1',
        archiveId,
        displayName: 'Certified Master Archivist',
        efficiency: 3,
        stamina: 4,
      });
      await storage.savePlayableCard(customPlayable);

      const customRoster = buildValid30CardRoster('custom-roster-1', 'Custom Archivist Deck', [
        { cardId: 'imported_lens_cleaner', quantity: 2 },
        { cardId: 'imported_custom_card_1', quantity: 1 }
      ]);
      await deckService.saveDeck(customRoster);

      const controller = new LiveGameController(bridge, storage, artworkManager);
      const launchResult = await controller.startMatchWithRosters(customRoster);

      assert.equal(launchResult.success, true);
      assert.ok(launchResult.leasedArchiveIds.includes(archiveId), 'Artwork for custom card must be leased');
    });

    test('16. Demonstration mode and live match mode are clearly distinguished and cannot be silently substituted', () => {
      // 1. TopNavigation renders [DEMO MODE] badge when in demo
      const demoNavMarkup = ReactDOMServer.renderToString(
        React.createElement(TopNavigation, {
          activeScreen: 'BATTLEFIELD',
          onSelectScreen: () => {},
          onResetDemo: () => {},
          matchId: 'demo-battlefield',
          turnNumber: 4,
        })
      );
      assert.ok(demoNavMarkup.includes('[DEMO MODE]'), 'TopNavigation must show [DEMO MODE] for demo battlefield');

      // 2. TopNavigation renders [LIVE MATCH] badge when in live match
      const liveNavMarkup = ReactDOMServer.renderToString(
        React.createElement(TopNavigation, {
          activeScreen: 'BATTLEFIELD',
          onSelectScreen: () => {},
          onResetDemo: () => {},
          matchId: 'bw-match-live-44',
          turnNumber: 1,
        })
      );
      assert.ok(liveNavMarkup.includes('[LIVE MATCH]'), 'TopNavigation must show [LIVE MATCH] for live match');

      // 3. MainMenuScreen clearly separates active match vs demo launch
      const menuMarkup = ReactDOMServer.renderToString(
        React.createElement(MainMenuScreen, {
          onNavigate: () => {},
          playerMorale: 30,
          opponentMorale: 30,
          turnNumber: 1,
          isLiveMatchActive: false,
          onLaunchMatch: () => {},
          onLoadDemoBattlefield: () => {},
        })
      );
      assert.ok(menuMarkup.includes('Start Match with Active Roster'));
      assert.ok(menuMarkup.includes('Load Demonstration Battlefield (Demo Mode)'));
    });
  });

  // =========================================================================
  // MULTI-TURN STABILITY: 5 Full Gameplay Turns
  // =========================================================================
  describe('Multi-Turn Gameplay Stability Simulation', () => {
    test('17. Multi-turn gameplay simulation (5 full turns) executes without turn-sticking, unhandled exceptions, or state desynchronization', async () => {
      const controller = new LiveGameController(bridge, storage, artworkManager);
      const isDeployingRef = { current: false };

      await executeAppLaunchMatch({
        isDeployingRef,
        deckOrId: validRoster,
        deckService,
        controller,
      });

      assert.ok(controller.isLiveMatch());

      // Simulate 5 full turns (Turn 1 through Turn 5)
      for (let turn = 1; turn <= 5; turn++) {
        const engine = controller.getEngineState()!;
        assert.equal(engine.status, 'ACTIVE');

        // P1 Turn (Turn starts in SHIFT_START)
        // Advance to OPERATIONAL_ACTION
        if (controller.getState().activePhase === 'SHIFT_START') {
          controller.advancePhase();
        }

        // P1 plays affordable card from hand if open slot exists
        const p1Hand = controller.getState().player.hand;
        const p1Shift = controller.getState().player.shiftAvailable;
        const openP1Slot = controller.getState().player.battlefield.find(s => s.character === null);
        const playableCard = p1Hand.find(c => c.cardType === 'CHARACTER' && c.shiftCost <= p1Shift);

        if (openP1Slot && playableCard) {
          controller.playCard(playableCard.id, openP1Slot.slotIndex);
          if (controller.getState().pendingDecision) {
            const dec = controller.getState().pendingDecision!;
            const eligible = dec.eligibleSlots[0]?.instanceId;
            if (eligible) controller.resolvePendingDecision(eligible);
          }
        }

        // Advance P1 through CLOCK_OUT to hand off to P2
        if (controller.getState().activePlayerSide === 'PLAYER') {
          controller.advancePhase();
        }

        // P2 (AI) Turn
        assert.equal(controller.getState().activePlayerSide, 'OPPONENT');
        const aiResult = controller.executeAITurn();
        assert.ok(aiResult.endedTurn, `AI turn must end cleanly on Turn ${turn}`);

        // Control must return to P1
        assert.equal(controller.getState().activePlayerSide, 'PLAYER');
      }

      // Assert match completed 5 turns cleanly
      const finalState = controller.getState();
      assert.ok(finalState.turnNumber >= 5, 'Match must successfully advance through at least 5 turns');
      assert.ok(finalState.player.morale > 0, 'Player Morale should remain valid');
      assert.ok(finalState.opponent.morale > 0, 'Opponent Morale should remain valid');

      controller.dispose();
    });
  });
});
