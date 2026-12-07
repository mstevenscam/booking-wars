/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Phase 3C — Workstream F1: Engine & Mock-Controller Legacy ID Cleanup Regression Suite
 */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import 'fake-indexeddb/auto';

import { ArchiveStorage } from '../storage.js';
import { CardArtworkManager } from '../cardArtworkManager.js';
import { CardCompatibilityValidator } from '../cardCompatibilityValidator.js';
import { CardBridge } from '../cardBridge.js';
import { createStandardComplianceRoster } from '../matchBridge.js';
import { OFFICIAL_SET_1_CARDS } from '../../officialSet1.js';
import {
  createInitialGameState,
  instantiateCard,
  registerCardDefinition,
  GameState,
} from '../../../engine/state.js';
import { calculateDeployTax, executeAction } from '../../../engine/actions.js';
import { executeClockOut } from '../../../engine/turn_manager.js';
import { getIncomingDamageReduction } from '../../../engine/combat.js';
import { CANONICAL_ABILITY_CATALOG } from '../../../engine/abilities.js';
import { PlayableCardDefinition } from '../types.js';

function makeBridge() {
  const storage = new ArchiveStorage();
  const artwork = new CardArtworkManager(storage);
  const validator = new CardCompatibilityValidator(storage);
  const bridge = new CardBridge(storage, artwork, validator);
  return { storage, artwork, validator, bridge };
}

function makeActiveState(): { state: GameState; bridge: CardBridge } {
  const { bridge } = makeBridge();
  const p1Deck = createStandardComplianceRoster(bridge);
  const p2Deck = createStandardComplianceRoster(bridge);
  const state = createInitialGameState({ p1Deck, p2Deck });
  state.status = 'ACTIVE';
  state.activePlayerId = 'p1';
  state.currentPhase = 'OPERATIONAL_ACTION';
  state.players.p1.currentShift = 10;
  state.players.p1.baseShiftCapacity = 10;
  state.players.p2.currentShift = 10;
  state.players.p2.baseShiftCapacity = 10;
  return { state, bridge };
}

describe('Phase 3C Workstream F1 — Engine & Mock-Controller Legacy ID Cleanup', () => {
  test('1 & 2. Strict Audit (bw-s1-024) and Asset Tag Interrogation impose +1 opposing deploy tax via abilities without legacy IDs', () => {
    const { state, bridge } = makeActiveState();

    assert.strictEqual(calculateDeployTax(state, 'p1'), 0);

    // Enact bw-s1-024 (Equipment Sign-Out Mandate -> ABILITY_STRICT_AUDIT) for P2
    state.activePlayerId = 'p2';
    const strictAuditPlayable = OFFICIAL_SET_1_CARDS.find((c) => c.playableCardId === 'bw-s1-024')!;
    const strictAuditDef = bridge.convertPlayableToEngineCardDefinition(strictAuditPlayable);
    registerCardDefinition(strictAuditDef);
    const strictAuditInst = instantiateCard(strictAuditDef, 'p2', 'HAND');
    state.players.p2.hand.push(strictAuditInst);

    const shiftBefore = state.players.p2.currentShift;
    const playRes = executeAction(state, {
      type: 'PLAY_CARD',
      playerId: 'p2',
      cardInstanceId: strictAuditInst.instanceId,
    });
    assert.strictEqual(playRes.success, true);
    assert.strictEqual(state.players.p2.currentShift, shiftBefore - strictAuditInst.currentCost, 'Strict Audit must never grant owner Shift');
    assert.strictEqual(calculateDeployTax(state, 'p1'), 1);

    // Also add a non-legacy imported character carrying Asset Tag Interrogation
    const taxUnitDef = {
      ...bridge.convertPlayableToEngineCardDefinition(OFFICIAL_SET_1_CARDS.find((c) => c.playableCardId === 'bw-s1-007')!),
      id: 'imp-asset-tax-unit',
      name: 'Imported Tag Inspector',
      abilities: [CANONICAL_ABILITY_CATALOG.ABILITY_ASSET_TAG_INTERROGATION],
    };
    const taxUnitInst = instantiateCard(taxUnitDef, 'p2', 'BATTLEFIELD');
    state.players.p2.battlefield.push({
      slotId: 'slot_0',
      card: taxUnitInst,
      canAttack: false,
      enteredTurn: 1,
    });
    assert.strictEqual(calculateDeployTax(state, 'p1'), 2);
  });

  test('3. Official Set 1 bw-s1-023 (Priority Queue Override) resolves front queue ticket without emergency_override', () => {
    const { state, bridge } = makeActiveState();

    // Queue a character for P1
    const unitDef = bridge.convertPlayableToEngineCardDefinition(OFFICIAL_SET_1_CARDS.find((c) => c.playableCardId === 'bw-s1-008')!);
    registerCardDefinition(unitDef);
    const queuedInst = instantiateCard(unitDef, 'p1', 'DECK');
    state.players.p1.queue = [
      {
        id: 'ticket_override_test',
        cardInstance: queuedInst,
        cardId: unitDef.id,
        cardName: unitDef.name,
        remainingTurns: 2,
        queueDuration: 2,
        queuedTurn: 1,
        ownerId: 'p1',
        fifoIndex: 1,
        cardType: 'CHARACTER',
        effectiveCost: 2,
        baseCost: unitDef.baseCost,
        hasOnDeployAbility: false,
        abilities: [],
        baseTemplate: queuedInst.baseTemplate,
      },
    ];

    const overridePlayable = OFFICIAL_SET_1_CARDS.find((c) => c.playableCardId === 'bw-s1-023')!;
    const overrideDef = bridge.convertPlayableToEngineCardDefinition(overridePlayable);
    registerCardDefinition(overrideDef);
    const overrideInst = instantiateCard(overrideDef, 'p1', 'HAND');
    state.players.p1.hand.push(overrideInst);

    const playRes = executeAction(state, {
      type: 'PLAY_CARD',
      playerId: 'p1',
      cardInstanceId: overrideInst.instanceId,
    });
    assert.strictEqual(playRes.success, true);
    assert.strictEqual(state.players.p1.queue.length, 0, 'Front ticket must be immediately resolved');
    assert.ok(
      state.players.p1.battlefield.some((s) => s.card.instanceId === queuedInst.instanceId),
      'Queued character must deploy onto battlefield'
    );
  });

  test('4. Trip Hazard Zone ability and Obstruction keyword prevent Rush readiness without c_stand_forest', () => {
    const { state, bridge } = makeActiveState();

    // Test Trip Hazard Zone ability name
    const tripPolicyDef = bridge.convertPlayableToEngineCardDefinition(OFFICIAL_SET_1_CARDS.find((c) => c.playableCardId === 'bw-s1-025')!);
    const tripPolicy = instantiateCard(
      {
        ...tripPolicyDef,
        id: 'imp-trip-hazard-policy',
        abilities: [{ abilityId: 'CUSTOM_TRIP', name: 'Trip Hazard Zone', trigger: 'ON_PLAY', targetFilter: 'ALL_ENEMY_CHARACTERS', effectType: 'MODIFY_SHIFT', primaryValue: 0, customDescription: 'Opposing characters enter without Rush readiness.' }],
      },
      'p2',
      'BATTLEFIELD'
    );
    state.players.p2.activePolicy = tripPolicy;

    const rushDef = {
      ...bridge.convertPlayableToEngineCardDefinition(OFFICIAL_SET_1_CARDS.find((c) => c.playableCardId === 'bw-s1-007')!),
      id: 'imp-rush-unit',
      isRush: true,
    };
    registerCardDefinition(rushDef);
    const rushInst = instantiateCard(rushDef, 'p1', 'HAND');
    state.players.p1.hand.push(rushInst);

    executeAction(state, {
      type: 'PLAY_CARD',
      playerId: 'p1',
      cardInstanceId: rushInst.instanceId,
      targetSlotIndex: 0,
    });
    const deployedSlot = state.players.p1.battlefield.find((s) => s.card.instanceId === rushInst.instanceId);
    assert.ok(deployedSlot);
    assert.strictEqual(deployedSlot.canAttack, false, 'Trip Hazard Zone must suppress Rush readiness');

    // Test Obstruction keyword on an imported policy
    const obsPolicy = instantiateCard(tripPolicyDef, 'p2', 'BATTLEFIELD');
    obsPolicy.activeKeywords = ['Obstruction'];
    state.players.p2.activePolicy = obsPolicy;
    const rushInst2 = instantiateCard(rushDef, 'p1', 'HAND');
    state.players.p1.hand.push(rushInst2);
    executeAction(state, {
      type: 'PLAY_CARD',
      playerId: 'p1',
      cardInstanceId: rushInst2.instanceId,
      targetSlotIndex: 1,
    });
    const deployedSlot2 = state.players.p1.battlefield.find((s) => s.card.instanceId === rushInst2.instanceId);
    assert.ok(deployedSlot2);
    assert.strictEqual(deployedSlot2.canAttack, false, 'Obstruction keyword must suppress Rush readiness');
  });

  test('5. Heavy Rigging ability and Sandbag Mastery keyword preserve -1 incoming damage without freelance_grip', () => {
    const { bridge } = makeBridge();
    const baseDef = bridge.convertPlayableToEngineCardDefinition(OFFICIAL_SET_1_CARDS.find((c) => c.playableCardId === 'bw-s1-007')!);

    const heavyUnit = instantiateCard(
      { ...baseDef, id: 'imp-heavy-unit', abilities: [CANONICAL_ABILITY_CATALOG.ABILITY_HEAVY_RIGGING] },
      'p1',
      'BATTLEFIELD'
    );
    assert.strictEqual(getIncomingDamageReduction(heavyUnit), 1);

    heavyUnit.isSilenced = true;
    assert.strictEqual(getIncomingDamageReduction(heavyUnit), 0);

    const sandbagUnit = instantiateCard(baseDef, 'p1', 'BATTLEFIELD');
    sandbagUnit.activeKeywords = ['Sandbag Mastery'];
    assert.strictEqual(getIncomingDamageReduction(sandbagUnit), 1);
  });

  test('6. Telephoto Zoom in slot_2 grants +1 permanent Attack on executeClockOut without broadcast_camera or legacy log name', () => {
    const { state, bridge } = makeActiveState();
    const baseDef = bridge.convertPlayableToEngineCardDefinition(OFFICIAL_SET_1_CARDS.find((c) => c.playableCardId === 'bw-s1-007')!);
    const zoomDef = {
      ...baseDef,
      id: 'imp-zoom-camera',
      name: 'Imported Cinema Rig',
      abilities: [CANONICAL_ABILITY_CATALOG.ABILITY_TELEPHOTO_ZOOM],
    };
    const zoomInst = instantiateCard(zoomDef, 'p1', 'BATTLEFIELD');
    const initialAtk = zoomInst.attack ?? zoomInst.efficiency;

    state.players.p1.battlefield = [
      { slotId: 'slot_0', card: instantiateCard(baseDef, 'p1', 'BATTLEFIELD'), canAttack: false, enteredTurn: 1 },
      { slotId: 'slot_1', card: instantiateCard(baseDef, 'p1', 'BATTLEFIELD'), canAttack: false, enteredTurn: 1 },
      { slotId: 'slot_2', card: zoomInst, canAttack: false, enteredTurn: 1 },
    ];

    const log = executeClockOut(state);
    assert.strictEqual(zoomInst.efficiency, initialAtk + 1);
    assert.strictEqual(zoomInst.attack, initialAtk + 1);
    assert.ok(log.events.some((e) => e.includes('Telephoto Zoom:') && e.includes('imp-zoom-camera')));
    assert.strictEqual(log.events.some((e) => e.includes('Broadcast 4K Camera Rig')), false);
  });

  test('7. Divine Lanyard (bw-s1-010) grants first-damage shield cleanly on attachment', () => {
    const { state, bridge } = makeActiveState();
    const charDef = bridge.convertPlayableToEngineCardDefinition(OFFICIAL_SET_1_CARDS.find((c) => c.playableCardId === 'bw-s1-007')!);
    const charInst = instantiateCard(charDef, 'p1', 'BATTLEFIELD');
    state.players.p1.battlefield = [{ slotId: 'slot_0', card: charInst, canAttack: false, enteredTurn: 1 }];

    const lanyardPlayable = OFFICIAL_SET_1_CARDS.find((c) => c.playableCardId === 'bw-s1-010')!;
    const lanyardDef = bridge.convertPlayableToEngineCardDefinition(lanyardPlayable);
    registerCardDefinition(lanyardDef);
    const lanyardInst = instantiateCard(lanyardDef, 'p1', 'HAND');
    state.players.p1.hand.push(lanyardInst);

    const res = executeAction(state, {
      type: 'PLAY_CARD',
      playerId: 'p1',
      cardInstanceId: lanyardInst.instanceId,
      targetHostInstanceId: charInst.instanceId,
    });
    assert.strictEqual(res.success, true);
    assert.strictEqual(charInst.hasFirstDamageShield, true);
  });

  test('8. Active collection remains 26 Official Set 1 + 74 Imported = 100 with zero legacy ID dependencies', async () => {
    const { storage, bridge } = makeBridge();
    const builtIn = bridge.getBuiltInCards();
    assert.strictEqual(builtIn.length, 26);

    const blob = new Blob(['img'], { type: 'image/png' });
    for (let i = 1; i <= 74; i++) {
      const archiveId = `arc-f1-${i}`;
      await storage.saveArchiveRecord(
        {
          archiveId,
          classification: 'CARD_ARTWORK',
          originalCreationYear: 2024,
          userNotes: null,
          originalFileName: `f1_${i}.png`,
          originalFileType: 'image/png',
          originalFileSize: blob.size,
          originalFileChecksum: `hash_${archiveId}`,
          sourceProvider: 'LOCAL_UPLOAD',
          sourceFolderPath: null,
          sourceDriveFileId: null,
          importedAt: '2026-11-26T00:00:00.000Z',
        },
        blob,
        null
      );
      const p: PlayableCardDefinition = {
        playableCardId: `play-f1-${i}`,
        displayName: `Imported Card ${i}`,
        archiveId,
        variationName: `Var ${(i % 10) + 1}`,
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
        flavor: 'Active imported card.',
        isActive: true,
        createdAt: '2026-11-26T00:00:00.000Z',
        updatedAt: '2026-11-26T00:00:00.000Z',
      };
      await storage.savePlayableCard(p);
    }

    const unified = await bridge.getUnifiedPlayableCatalog({ loadArtwork: false });
    assert.strictEqual(unified.length, 100);
  });
});
