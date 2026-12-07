/**
 * BOOKING WARS: POST-STAGE 6D POLISH — BEHAVIORAL REGRESSION SUITE
 *
 * Exercises genuine state transitions, bridge mappings, AI checks, audio lifecycle,
 * Story validation, and 3D fault-tolerance across Waves 1–5.
 */

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import 'fake-indexeddb/auto';
import React from 'react';
import ReactDOMServer from 'react-dom/server';

import { normalizePlayableDefinition } from '../cardAccessors';
import { ArchiveStorage } from '../storage';
import { CardArtworkManager } from '../cardArtworkManager';
import { CardCompatibilityValidator } from '../cardCompatibilityValidator';
import { CardBridge } from '../cardBridge';
import { PlayableCardDefinition } from '../types';
import { createStandardComplianceRoster, LiveGameController } from '../matchBridge';
import { getNextAIAction } from '../aiOpponent';

import {
  CardDefinition,
  createInitialGameState,
  instantiateCard,
  registerCardDefinition,
} from '../../../engine/state';
import {
  CANONICAL_ABILITY_CATALOG,
  dispatchTriggers,
  resolveAbilityEffect,
} from '../../../engine/abilities';
import { executeAction } from '../../../engine/actions';

import {
  AUDIO_TRACK_PATHS,
  AudioElementLike,
  AudioManager,
  MusicTrackId,
} from '../../audio/audioManager';
import { Battlefield3DErrorBoundary } from '../../components/battlefield3d/Battlefield3DErrorBoundary';
import { TabletopPlinth } from '../../components/battlefield3d/TabletopPlinth';
import { disposeDamageBadgeTextures } from '../../components/battlefield3d/vfx/DamageBadge3D';
import { CardInspectorModal } from '../../components/CardInspectorModal';
import { CardView, resolveCardBodyText } from '../../components/CardView';
import {
  DEFAULT_UPCOMING_LORE_PHRASES,
  assignUpcomingLoreToExistingPlaceholderCards,
  isLegacyPlaceholderLore,
} from '../defaultLorePhrases';
import { validateStoryCustomDeckPool } from '../../story/storyDeckResolver';
import {
  augmentStoryOpponentDeckWithImportedCards,
  buildStoryOpponentDeck,
} from '../../story/storyMatchLauncher';
import { FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN } from '../../story/campaigns/fall-of-the-booking-centre/campaign';
import { OFFICIAL_SET_1_CARDS } from '../../officialSet1';

function makePlayableCard(overrides: Partial<PlayableCardDefinition> = {}): PlayableCardDefinition {
  const now = '2026-12-01T00:00:00.000Z';
  return {
    playableCardId: 'play-test-custom-001',
    archiveId: null,
    displayName: 'Test Clerk',
    variationName: 'Standard',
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
    abilityName: null,
    abilityDesc: null,
    flavor: 'Ready for shift.',
    isActive: true,
    source: 'IMPORTED',
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function makeCharDef(id: string, name: string, eff = 2, sta = 4, cost = 1): CardDefinition {
  return {
    id,
    name,
    cardType: 'CHARACTER',
    rarity: 'COMMON',
    baseCost: cost,
    influence: 1,
    efficiency: eff,
    stamina: sta,
    isFrontDeskGuard: false,
    isRush: false,
    isFirstResponder: false,
    isInfiltration: false,
    abilities: [],
  };
}

function make30Deck(prefix: string): CardDefinition[] {
  return Array.from({ length: 30 }, (_, i) => makeCharDef(`${prefix}_${i}`, `Clerk ${i}`, 2, 4, 1));
}

class MockAudioEl implements AudioElementLike {
  public src: string;
  public loop = false;
  public volume = 0;
  public muted = false;
  public currentTime = 0;
  public paused = true;
  public preload = 'auto';
  public playCalls = 0;
  public pauseCalls = 0;
  constructor(src: string) {
    this.src = src;
  }
  play(): Promise<void> {
    this.paused = false;
    this.playCalls++;
    return Promise.resolve();
  }
  pause(): void {
    this.paused = true;
    this.pauseCalls++;
  }
}

describe('Post-Stage 6D Polish Behavioral Regressions', () => {
  describe('Wave 1: Archive Data, Engine Abilities, AI & Bridge Fixes', () => {
    test('1.1 normalizePlayableDefinition migrates legacy imported SUPERVISOR rarity to classification without touching OFFICIAL', () => {
      const legacyImported = makePlayableCard({
        playableCardId: 'play-spider-mom-v2',
        displayName: 'Spider Mom Variation 2',
        rarity: 'SUPERVISOR' as any,
        source: 'IMPORTED',
      });
      const migrated = normalizePlayableDefinition(legacyImported) as PlayableCardDefinition & {
        isSupervisor?: boolean;
        isWorkStudy?: boolean;
        subtype?: string;
      };
      assert.strictEqual(migrated.isSupervisor, true);
      assert.strictEqual(migrated.isWorkStudy, false);
      assert.strictEqual(migrated.subtype, 'SUPERVISOR');
      assert.strictEqual(migrated.rarity, 'UNASSIGNED');

      const officialUntouched = normalizePlayableDefinition(
        makePlayableCard({
          playableCardId: 'bw-s1-test-official',
          source: 'OFFICIAL',
          rarity: 'SUPERVISOR' as any,
        })
      ) as PlayableCardDefinition & { isSupervisor?: boolean; subtype?: string };
      assert.strictEqual(officialUntouched.rarity, 'UNASSIGNED');
      assert.strictEqual(officialUntouched.isSupervisor, undefined);
      assert.strictEqual(officialUntouched.subtype, undefined);
    });

    test('1.2 CardBridge.getImportedCards excludes inactive (isActive === false) cards while keeping active valid cards', async () => {
      const storage = new ArchiveStorage();
      await storage.init();
      const artwork = new CardArtworkManager(storage);
      const validator = new CardCompatibilityValidator(storage);
      const bridge = new CardBridge(storage, artwork, validator);

      const activeCard = makePlayableCard({
        playableCardId: 'play-active-regression-1',
        displayName: 'Active Clerk',
        isActive: true,
      });
      const inactiveCard = makePlayableCard({
        playableCardId: 'play-inactive-regression-2',
        displayName: 'Inactive Clerk',
        isActive: false,
      });

      await storage.savePlayableCard(activeCard);
      await storage.savePlayableCard(inactiveCard);
      try {
        const imported = await bridge.getImportedCards();
        assert.ok(imported.some((c) => c.id === 'play-active-regression-1'), 'Active card should be returned');
        assert.ok(!imported.some((c) => c.id === 'play-inactive-regression-2'), 'Inactive card must be excluded');
      } finally {
        await storage.deletePlayableCard(activeCard.playableCardId);
        await storage.deletePlayableCard(inactiveCard.playableCardId);
      }
    });

    test('1.3 Opponent activePolicy only triggers for its own sourceInstanceId and not on unrelated events', () => {
      const deck = make30Deck('pol_char');
      const state = createInitialGameState({ p1Deck: deck, p2Deck: deck, prngSeed: 42 });
      const oppPolicyDef: CardDefinition = {
        id: 'bw-s1-025',
        name: 'Asset Tag Tax',
        cardType: 'POLICY',
        rarity: 'UNCOMMON',
        baseCost: 2,
        influence: 1,
        efficiency: 0,
        stamina: 0,
        abilities: [
          {
            abilityId: 'ABILITY_TEST_OPP_POLICY',
            name: 'Policy Ping',
            trigger: 'ON_DEPLOY',
            targetFilter: 'FRIENDLY_SUPERVISOR',
            effectType: 'HEAL_PLAYER_HEALTH',
            primaryValue: 1,
            customDescription: 'Gain +1 Player Health.',
          },
        ],
      };
      registerCardDefinition(oppPolicyDef);
      const oppPolicy = instantiateCard(oppPolicyDef, 'p2', 'BATTLEFIELD');
      state.players.p2.activePolicy = oppPolicy;

      const unrelated = instantiateCard(deck[0], 'p1', 'BATTLEFIELD');
      const unrelatedRes = dispatchTriggers(state, 'ON_DEPLOY', {
        trigger: 'ON_DEPLOY',
        sourcePlayerId: 'p1',
        sourceInstanceId: unrelated.instanceId,
      });
      assert.strictEqual(
        unrelatedRes.events.some((e) => e.includes('Policy Ping')),
        false,
        'Opponent activePolicy must not fire for unrelated ON_DEPLOY events'
      );

      const specificRes = dispatchTriggers(state, 'ON_DEPLOY', {
        trigger: 'ON_DEPLOY',
        sourcePlayerId: 'p2',
        sourceInstanceId: oppPolicy.instanceId,
      });
      assert.strictEqual(
        specificRes.events.some((e) => e.includes('Policy Ping')),
        true,
        'Opponent activePolicy must fire when its own sourceInstanceId triggers'
      );
    });

    test('1.4 Intrinsic ABILITY_DIVINE_LANYARD grants SELF shield and absorbs first incoming damage', () => {
      const deck = make30Deck('lanyard_deck');
      const state = createInitialGameState({ p1Deck: deck, p2Deck: deck, prngSeed: 7 });
      state.status = 'ACTIVE';
      state.activePlayerId = 'p1';
      state.currentPhase = 'OPERATIONAL_ACTION';
      state.players.p1.currentShift = 5;

      const shieldedDef: CardDefinition = {
        ...makeCharDef('test-griffin-self', 'Griffin', 2, 4, 2),
        abilities: [CANONICAL_ABILITY_CATALOG.ABILITY_DIVINE_LANYARD],
      };
      registerCardDefinition(shieldedDef);
      const inst = instantiateCard(shieldedDef, 'p1', 'HAND');
      state.players.p1.hand.push(inst);

      const res = executeAction(state, {
        type: 'PLAY_CARD',
        playerId: 'p1',
        cardInstanceId: inst.instanceId,
        targetSlotIndex: 0,
      });
      assert.strictEqual(res.success, true);

      const deployed = state.players.p1.battlefield.find((s) => s.card?.instanceId === inst.instanceId)?.card;
      assert.ok(deployed, 'Character should be deployed on battlefield');
      assert.strictEqual(deployed.hasFirstDamageShield, true, 'Intrinsic ABILITY_DIVINE_LANYARD must set hasFirstDamageShield');

      const enemy = instantiateCard(deck[0], 'p2', 'BATTLEFIELD');
      state.players.p2.battlefield.push({ slotId: 'slot_0', card: enemy, canAttack: false, enteredTurn: 1 });
      const dmgRes = resolveAbilityEffect(
        state,
        'p2',
        enemy.instanceId,
        {
          abilityId: 'TEST_PING',
          name: 'Test Ping',
          trigger: 'ON_PLAY',
          targetFilter: 'ANY_ENEMY_CHARACTER',
          effectType: 'DAMAGE',
          primaryValue: 3,
          customDescription: 'Deal 3 damage.',
        },
        { type: 'CHARACTER', characterInstanceId: deployed.instanceId }
      );
      assert.strictEqual(dmgRes.success, true);
      assert.strictEqual(deployed.stamina, 4, 'First Damage Shield must absorb incoming damage');
      assert.strictEqual(deployed.hasFirstDamageShield, false, 'Shield must be consumed after blocking damage');
    });

    test('1.5 ABILITY_COFFEE_BREAK skips undamaged START_OF_SHIFT without 0 HP log and heals wounded incident target', () => {
      const deck = make30Deck('coffee');
      const state = createInitialGameState({ p1Deck: deck, p2Deck: deck, prngSeed: 11 });
      state.status = 'ACTIVE';
      state.activePlayerId = 'p1';
      state.currentPhase = 'SHIFT_START';

      const coffeeCharDef: CardDefinition = {
        ...makeCharDef('coffee-char', 'Caffeinator', 2, 5, 2),
        abilities: [CANONICAL_ABILITY_CATALOG.ABILITY_COFFEE_BREAK],
      };
      registerCardDefinition(coffeeCharDef);
      const charInst = instantiateCard(coffeeCharDef, 'p1', 'BATTLEFIELD');
      charInst.damageTakenLastTurn = 0;
      state.players.p1.battlefield.push({ slotId: 'slot_0', card: charInst, canAttack: true, enteredTurn: 1 });

      const startRes = dispatchTriggers(state, 'START_OF_SHIFT', {
        trigger: 'START_OF_SHIFT',
        sourcePlayerId: 'p1',
        sourceInstanceId: charInst.instanceId,
      });
      assert.ok(
        !startRes.events.some((e) => e.includes('restored 0 Health')),
        'Must suppress misleading restored 0 Health event'
      );

      // Wounded unit healed by Incident source even when damageTakenLastTurn === 0
      charInst.stamina = 3;
      charInst.health = 3;
      charInst.damageTakenLastTurn = 0;
      const incidentDef: CardDefinition = {
        id: 'test-doodle-incident',
        name: 'Doodle Break',
        cardType: 'INCIDENT',
        rarity: 'COMMON',
        baseCost: 1,
        influence: 0,
        efficiency: 0,
        stamina: 0,
        abilities: [
          {
            ...CANONICAL_ABILITY_CATALOG.ABILITY_COFFEE_BREAK,
            trigger: 'ON_PLAY',
            targetFilter: 'ANY_FRIENDLY_CHARACTER',
            primaryValue: 2,
          },
        ],
      };
      registerCardDefinition(incidentDef);
      const incInst = instantiateCard(incidentDef, 'p1', 'HAND');
      const healRes = resolveAbilityEffect(
        state,
        'p1',
        incInst.instanceId,
        incidentDef.abilities![0],
        { type: 'CHARACTER', characterInstanceId: charInst.instanceId },
        undefined,
        {
          trigger: 'ON_PLAY',
          sourcePlayerId: 'p1',
          sourceInstanceId: incInst.instanceId,
          sourceCardType: 'INCIDENT',
        }
      );
      assert.strictEqual(healRes.success, true);
      assert.strictEqual(charInst.stamina, 5);
    });

    test('1.6 RETURN_TO_HAND clears temporary buffs, expiration markers, damageTakenLastTurn, and self-shield', () => {
      const deck = make30Deck('ret');
      const state = createInitialGameState({ p1Deck: deck, p2Deck: deck, prngSeed: 15 });
      state.status = 'ACTIVE';
      state.activePlayerId = 'p1';
      state.currentPhase = 'OPERATIONAL_ACTION';

      const target = instantiateCard(deck[0], 'p1', 'BATTLEFIELD');
      target.temporaryBuffAttack = 2;
      target.temporaryBuffHealth = 3;
      target.temporaryBuffDuration = 'UNTIL_NEXT_TURN_START';
      target.temporaryBuffExpiresTurn = 9;
      target.temporaryBuffExpiresAtShiftStartOf = 'p1';
      target.damageTakenLastTurn = 2;
      target.hasFirstDamageShield = true;
      target.firstDamageShieldGrantedBy = 'SELF';
      state.players.p1.battlefield.push({ slotId: 'slot_0', card: target, canAttack: true, enteredTurn: 1 });

      const bounceSource = instantiateCard(deck[1], 'p2', 'BATTLEFIELD');
      state.players.p2.battlefield.push({ slotId: 'slot_0', card: bounceSource, canAttack: false, enteredTurn: 1 });

      const retRes = resolveAbilityEffect(
        state,
        'p2',
        bounceSource.instanceId,
        {
          abilityId: 'TEST_BOUNCE',
          name: 'Send Back',
          trigger: 'ON_PLAY',
          targetFilter: 'ANY_TARGET',
          effectType: 'RETURN_TO_HAND',
          primaryValue: 0,
          customDescription: 'Return target to hand.',
        },
        { type: 'CHARACTER', characterInstanceId: target.instanceId }
      );
      assert.strictEqual(retRes.success, true);
      const returned = state.players.p1.hand.find((c) => c.instanceId === target.instanceId);
      assert.ok(returned, 'Returned card must be in hand');
      assert.strictEqual(returned.temporaryBuffAttack, 0);
      assert.strictEqual(returned.temporaryBuffHealth, 0);
      assert.strictEqual(returned.temporaryBuffDuration, undefined);
      assert.strictEqual(returned.temporaryBuffExpiresTurn, undefined);
      assert.strictEqual(returned.temporaryBuffExpiresAtShiftStartOf, undefined);
      assert.strictEqual(returned.damageTakenLastTurn, 0);
      assert.strictEqual(returned.hasFirstDamageShield, false);
      assert.deepStrictEqual(returned.activeKeywords, [], 'Equipment-derived activeKeywords must be cleared on RETURN_TO_HAND');
    });

    test('1.7 AI respects deploy tax and resolves sparse equipment slotId; executeAttack rejects missing sparse slot', () => {
      const storage = new ArchiveStorage();
      const artwork = new CardArtworkManager(storage);
      const validator = new CardCompatibilityValidator(storage);
      const bridge = new CardBridge(storage, artwork, validator);
      const deck = createStandardComplianceRoster(bridge);
      const state = createInitialGameState({ p1Deck: deck, p2Deck: deck, prngSeed: 21 });
      state.status = 'ACTIVE';
      state.activePlayerId = 'p2';
      state.currentPhase = 'OPERATIONAL_ACTION';

      const controller = new LiveGameController(bridge, storage, artwork);
      (controller as any).engineState = state;

      // Put an attacker at slot_0, make target slot 99 non-existent -> must return false cleanly
      const p1Char = instantiateCard(deck[0], 'p1', 'BATTLEFIELD');
      state.players.p1.battlefield.push({ slotId: 'slot_0', card: p1Char, canAttack: true, enteredTurn: 0 });
      state.activePlayerId = 'p1';
      assert.strictEqual(controller.executeAttack(0, 99), false, 'Missing sparse slot 99 must return false');

      // Switch back to AI turn under Strict Audit Policy tax (+1) so cost-2 char costs 3 with only 2 currentShift
      state.activePlayerId = 'p2';
      state.players.p2.currentShift = 2;
      state.players.p2.hand = [instantiateCard(makeCharDef('taxed-char', 'Taxed Clerk', 2, 3, 2), 'p2', 'HAND')];
      const taxPolicy: CardDefinition = {
        id: 'bw-s1-025',
        name: 'Strict Audit Checklist',
        cardType: 'POLICY',
        rarity: 'UNCOMMON',
        baseCost: 2,
        influence: 0,
        efficiency: 0,
        stamina: 0,
        abilities: [CANONICAL_ABILITY_CATALOG.ABILITY_STRICT_AUDIT],
      };
      registerCardDefinition(taxPolicy);
      state.players.p1.activePolicy = instantiateCard(taxPolicy, 'p1', 'BATTLEFIELD');

      const taxedAction = getNextAIAction(controller);
      assert.notStrictEqual(taxedAction.type, 'PLAY_CARD', 'AI must not try to play a taxed character it cannot afford');

      // Verify sparse hostSlot (slot_3 at array index 0) for equipment
      state.players.p1.activePolicy = undefined;
      state.players.p2.currentShift = 3;
      const hostChar = instantiateCard(makeCharDef('equip-host', 'Host Clerk', 2, 4, 1), 'p2', 'BATTLEFIELD');
      state.players.p2.battlefield = [{ slotId: 'slot_3', card: hostChar, canAttack: false, enteredTurn: 1 }];
      const equipDef: CardDefinition = {
        id: 'test-equip-card',
        name: 'Test Headset',
        cardType: 'EQUIPMENT',
        rarity: 'COMMON',
        baseCost: 1,
        influence: 0,
        efficiency: 0,
        stamina: 0,
        equipmentBonus: { efficiency: 1, maxStamina: 1 },
        abilities: [],
      };
      registerCardDefinition(equipDef);
      state.players.p2.hand = [instantiateCard(equipDef, 'p2', 'HAND')];
      const equipAction = getNextAIAction(controller);
      assert.strictEqual(equipAction.type, 'PLAY_EQUIPMENT');
      if (equipAction.type === 'PLAY_EQUIPMENT') {
        assert.strictEqual(equipAction.hostSlot, 3, 'AI PLAY_EQUIPMENT must use parsed slot_3 instead of array index 0');
      }
    });

    test('1.8 matchBridge projects Rush turn-1 canAttackHero = false and PendingDecisionView.ownerSide', () => {
      const storage = new ArchiveStorage();
      const artwork = new CardArtworkManager(storage);
      const validator = new CardCompatibilityValidator(storage);
      const bridge = new CardBridge(storage, artwork, validator);
      const deck = createStandardComplianceRoster(bridge);
      const state = createInitialGameState({ p1Deck: deck, p2Deck: deck, prngSeed: 31 });
      state.status = 'ACTIVE';
      state.currentTurn = 2;
      state.activePlayerId = 'p1';
      state.currentPhase = 'OPERATIONAL_ACTION';

      const rushChar = instantiateCard(
        { ...makeCharDef('rush-unit', 'Sprint Intern', 2, 2, 1), isRush: true },
        'p1',
        'BATTLEFIELD'
      );
      state.players.p1.battlefield.push({
        slotId: 'slot_0',
        card: rushChar,
        canAttack: true,
        enteredTurn: 2,
      });
      state.pendingDecision = {
        type: 'ABILITY_TARGET_SELECTION',
        decisionId: 'dec-opp-1',
        playerId: 'p2',
        sourceInstanceId: rushChar.instanceId,
        sourceCardName: 'Sprint Intern',
        abilityId: 'TEST_PING',
        targetFilter: 'ANY_ENEMY_CHARACTER',
        allowedTargets: [],
      } as any;

      const taxedHandChar = instantiateCard(makeCharDef('taxed-hand-unit', 'Taxed Clerk', 2, 3, 2), 'p1', 'HAND');
      state.players.p1.hand = [taxedHandChar];
      const auditPolicyDef: CardDefinition = {
        id: 'bw-s1-026-tax',
        name: 'Strict Audit Checklist',
        cardType: 'POLICY',
        rarity: 'UNCOMMON',
        baseCost: 2,
        influence: 0,
        efficiency: 0,
        stamina: 0,
        abilities: [CANONICAL_ABILITY_CATALOG.ABILITY_STRICT_AUDIT],
      };
      registerCardDefinition(auditPolicyDef);
      state.players.p2.activePolicy = instantiateCard(auditPolicyDef, 'p2', 'BATTLEFIELD');

      const controller = new LiveGameController(bridge, storage, artwork);
      (controller as any).engineState = state;
      (controller as any).syncVisualState();
      const visual = controller.getState();
      assert.strictEqual(visual.player.battlefield[0]?.character?.canAttackHero, false);
      assert.strictEqual(visual.pendingDecision?.ownerSide, 'OPPONENT');
      assert.strictEqual(visual.player.hand[0]?.deployTax, 1);
      assert.strictEqual(visual.player.hand[0]?.shiftCost, 3);
    });
  });

  describe('Wave 2: AudioManager Crossfade Guard, Ducking & Context Disposal', () => {
    test('2.1 AudioManager preserves active GAMEPLAY fade, resets health tracker per matchId, scales outcome ducking, and closes shared AudioContext', () => {
      const created: Record<string, MockAudioEl> = {};
      let closedCount = 0;
      const sharedCtx = {
        state: 'running' as 'suspended' | 'running' | 'closed',
        currentTime: 0,
        destination: {},
        createOscillator() {
          return {
            type: 'sine',
            frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} },
            connect() {},
            start() {},
            stop() {},
          } as any;
        },
        createGain() {
          return {
            gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {}, linearRampToValueAtTime() {} },
            connect() {},
          } as any;
        },
        createBufferSource() { return {} as any; },
        decodeAudioData() { return Promise.resolve({} as any); },
        resume() {
          this.state = 'running';
          return Promise.resolve();
        },
        close() {
          this.state = 'closed';
          closedCount++;
          return Promise.resolve();
        },
      };

      const manager = new AudioManager({
        createAudioElement: (src: string) => {
          const el = new MockAudioEl(src);
          created[src] = el;
          return el;
        },
        createAudioContext: () => sharedCtx as any,
      });

      try {
        manager.setScreenContext('BATTLEFIELD', true);
        const gameplayPath = AUDIO_TRACK_PATHS['GAMEPLAY' as MusicTrackId];
        const firstPlayCount = created[gameplayPath]?.playCalls ?? 0;
        assert.ok(firstPlayCount >= 1, 'Entering BATTLEFIELD should initiate GAMEPLAY music');

        manager.setScreenContext('BATTLEFIELD', true);
        assert.strictEqual(
          created[gameplayPath]?.playCalls,
          firstPlayCount,
          'Repeated setScreenContext("BATTLEFIELD") must not restart active fade'
        );

        manager.setOutcomeDucking(true);
        const duckedVol = manager.getTargetMusicVolume();
        manager.setOutcomeDucking(false);
        const normalVol = manager.getTargetMusicVolume();
        assert.ok(normalVol > 0);
        assert.ok(Math.abs(duckedVol - normalVol * 0.25) < 0.001, 'Outcome ducking must scale music to 0.25x');

        const makeVisualMatch = (matchId: string, hp = 30) =>
          ({
            matchId,
            turnNumber: 1,
            activePhase: 'OPERATIONAL_ACTION',
            activePlayerSide: 'PLAYER',
            winner: null,
            isMatchFinished: false,
            battlefieldTheme: 'FILM_STUDIO',
            queue: [],
            combatLog: [],
            recentEvents: [],
            player: {
              id: 'p1',
              name: 'P1',
              title: 'Clerk',
              morale: hp,
              maxMorale: 30,
              playerHealth: hp,
              maxPlayerHealth: 30,
              shiftAvailable: 1,
              shiftCap: 1,
              deckCount: 10,
              discardCount: 0,
              hand: [],
              battlefield: [],
              activePolicy: null,
            },
            opponent: {
              id: 'p2',
              name: 'P2',
              title: 'Rival',
              morale: 30,
              maxMorale: 30,
              playerHealth: 30,
              maxPlayerHealth: 30,
              shiftAvailable: 1,
              shiftCap: 1,
              deckCount: 10,
              discardCount: 0,
              hand: [],
              battlefield: [],
              activePolicy: null,
            },
          }) as any;

        manager.syncMatchHealth(makeVisualMatch('m-1', 30));
        const warn = manager.syncMatchHealth(makeVisualMatch('m-1', 12));
        assert.strictEqual(warn, 'HALF');

        manager.syncMatchHealth(makeVisualMatch('m-2', 30));
        const gameplayPlaysAfterReset = created[gameplayPath]?.playCalls ?? 0;
        assert.ok(gameplayPlaysAfterReset > firstPlayCount, 'New matchId should transition back from warning to GAMEPLAY');

        const obtainedCtx = manager.getOrCreateSharedAudioContext();
        assert.ok(obtainedCtx, 'Shared AudioContext should be created');
        manager.dispose();
        assert.strictEqual(sharedCtx.state, 'closed', 'dispose() must transition shared AudioContext to closed');
        assert.strictEqual(closedCount, 1, 'dispose() must not call close() redundantly when already closed');
        assert.strictEqual(manager.getOrCreateSharedAudioContext(), null, 'Disposed AudioManager must not allocate a new AudioContext');
      } finally {
        manager.dispose();
      }
    });
  });

  describe('Wave 4 & 5: UI Modals, Story Pool Validation, and 3D Fault-Tolerance', () => {
    test('3.1 Battlefield3DErrorBoundary invokes renderFallback lazily only when an error has occurred', () => {
      let renderCalls = 0;
      const boundary = new Battlefield3DErrorBoundary({
        renderFallback: () => {
          renderCalls++;
          return React.createElement('div', { id: 'lazy-fallback' }, 'Lazy Fallback Mat');
        },
        children: React.createElement('div', { id: 'live-3d' }, '3D Scene'),
      });

      const okTree = boundary.render();
      assert.strictEqual(renderCalls, 0, 'Healthy render must never construct fallback tree');
      assert.ok(ReactDOMServer.renderToStaticMarkup(okTree as React.ReactElement).includes('live-3d'));

      boundary.state = { hasError: true, errorMessage: 'Simulated WebGL loss', errorCount: 1 };
      const errTree = boundary.render();
      assert.strictEqual(renderCalls, 1, 'Error state must lazily construct fallback exactly once');
      const errMarkup = ReactDOMServer.renderToStaticMarkup(errTree as React.ReactElement);
      assert.ok(errMarkup.includes('lazy-fallback'));
      assert.ok(errMarkup.includes('Retry 3D'));
    });

    test('3.2 TabletopPlinth renders safely with OPPONENT active turn and disposeDamageBadgeTextures runs cleanly', () => {
      disposeDamageBadgeTextures();
      const markup = ReactDOMServer.renderToStaticMarkup(
        React.createElement(TabletopPlinth, {
          playerCapacity: 5,
          opponentCapacity: 5,
          activePlayerSide: 'OPPONENT',
        })
      );
      assert.ok(markup.includes('group'), 'TabletopPlinth should render Three.js scene group');
    });

    test('3.3 CardInspectorModal readOnly suppresses Remove/Adjust controls and Story pool rejects locked Official cards', () => {
      const sampleImportedCard = {
        id: 'play-custom-inspector-test',
        templateId: 'play-custom-inspector-test',
        name: 'Vault Test Card',
        cardType: 'CHARACTER' as const,
        rarity: 'COMMON' as const,
        department: 'BOOKING' as const,
        shiftCost: 2,
        efficiency: 2,
        stamina: 3,
        maxStamina: 3,
        keywords: [],
        flavor: 'Read only test',
        avatarGradient: 'from-slate-800 to-slate-900',
        iconName: 'Wrench',
        imageUrl: '/assets/cards/official-set-1/bw-s1-001.jpg',
      };
      const readOnlyMarkup = ReactDOMServer.renderToStaticMarkup(
        React.createElement(CardInspectorModal, {
          card: sampleImportedCard,
          readOnly: true,
          onDeleteCard: () => {},
          onUpdateCard: () => {},
          onClose: () => {},
        })
      );
      assert.ok(readOnlyMarkup.includes('Vault Test Card'));
      assert.ok(!readOnlyMarkup.includes('Remove from Collection'), 'readOnly modal must hide Remove from Collection button');
      assert.ok(!readOnlyMarkup.includes('Adjust Framing'), 'readOnly modal must hide Adjust Framing button');

      const editableMarkup = ReactDOMServer.renderToStaticMarkup(
        React.createElement(CardInspectorModal, {
          card: sampleImportedCard,
          readOnly: false,
          onDeleteCard: () => {},
          onUpdateCard: () => {},
          onClose: () => {},
        })
      );
      assert.ok(editableMarkup.includes('Remove from Collection'), 'editable modal must show Remove from Collection button');
      assert.ok(editableMarkup.includes('Adjust Framing'), 'editable modal must show Adjust Framing button');

      const officialIds = OFFICIAL_SET_1_CARDS.map((c) => c.playableCardId);
      const poolCheck = validateStoryCustomDeckPool(
        FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN,
        [{ cardId: 'bw-s1-009', quantity: 1 }],
        null,
        officialIds
      );
      assert.strictEqual(poolCheck.valid, false);
      assert.deepStrictEqual(poolCheck.lockedCardIds, ['bw-s1-009']);
    });

    test('3.4 Card lore styling distinguishes flavor lore (italic slate-400) from gameplay abilities across CardView, CardInspectorModal, and shared body resolver', () => {
      assert.deepStrictEqual(
        resolveCardBodyText({ abilityDesc: 'Gain +2 ATK.', flavor: 'Always early.' }),
        { text: 'Gain +2 ATK.', isLore: false }
      );
      assert.deepStrictEqual(
        resolveCardBodyText({ abilityDesc: '   ', flavor: 'Archived shift note.' }),
        { text: 'Archived shift note.', isLore: true }
      );
      assert.strictEqual(resolveCardBodyText({ abilityDesc: '  ', flavor: '  ' }), null);

      const loreOnlyCard = {
        id: 'play-lore-only',
        templateId: 'play-lore-only',
        name: 'Coffee Runner',
        cardType: 'CHARACTER' as const,
        rarity: 'COMMON' as const,
        department: 'BOOKING' as const,
        shiftCost: 1,
        efficiency: 1,
        stamina: 2,
        maxStamina: 2,
        keywords: [],
        abilityDesc: '   ',
        flavor: 'Never drops a tray during rush hour.',
        avatarGradient: 'from-slate-800 to-slate-900',
        iconName: 'Coffee',
      };

      const loreCardMarkup = ReactDOMServer.renderToStaticMarkup(
        React.createElement(CardView, { card: loreOnlyCard })
      );
      assert.ok(loreCardMarkup.includes('data-card-text-kind="lore"'));
      assert.ok(
        /data-card-text-kind="lore"[^>]*class="[^"]*italic text-slate-400/.test(loreCardMarkup),
        'CardView fallback lore text must render as italic text-slate-400'
      );

      const abilityCard = {
        ...loreOnlyCard,
        id: 'play-ability-card',
        abilityName: 'Espresso Boost',
        abilityDesc: 'Deploy: Friendly staff gain +1 Attack.',
        flavor: 'Roasted at 6 AM.',
      };
      const abilityCardMarkup = ReactDOMServer.renderToStaticMarkup(
        React.createElement(CardView, { card: abilityCard })
      );
      assert.ok(abilityCardMarkup.includes('data-card-text-kind="ability"'));
      assert.ok(
        /data-card-text-kind="ability"[^>]*class="[^"]*text-slate-200/.test(abilityCardMarkup),
        'CardView real ability text must stay upright text-slate-200'
      );
      assert.ok(!/data-card-text-kind="ability"[^>]*class="[^"]*\bitalic\b/.test(abilityCardMarkup));
      assert.ok(abilityCardMarkup.includes('italic text-slate-400'));

      const inspectorMarkup = ReactDOMServer.renderToStaticMarkup(
        React.createElement(CardInspectorModal, {
          card: abilityCard,
          readOnly: true,
          onClose: () => {},
        })
      );
      assert.ok(
        /data-testid="inspector-card-lore"[^>]*class="[^"]*italic text-slate-400/.test(inspectorMarkup),
        'CardInspectorModal Archive Lore must render as italic text-slate-400'
      );
    });

    test('3.5 Legacy placeholder lore migrates idempotently to one of the 4 upcoming-lore phrases without modifying real lore', async () => {
      assert.strictEqual(DEFAULT_UPCOMING_LORE_PHRASES.length, 4);
      assert.strictEqual(
        isLegacyPlaceholderLore('"Originally scanned from physical card archives (Historical)."'),
        true
      );
      assert.strictEqual(isLegacyPlaceholderLore(DEFAULT_UPCOMING_LORE_PHRASES[0]), false);

      const saved = new Map<string, PlayableCardDefinition>();
      saved.set('legacy-1', makePlayableCard({
        playableCardId: 'legacy-1',
        flavor: '"Originally scanned from physical card archives (Historical)."',
      }));
      saved.set('custom-1', makePlayableCard({
        playableCardId: 'custom-1',
        flavor: 'Custom lore that must remain intact.',
      }));

      const storage = {
        getAllPlayableCards: async () => Array.from(saved.values()),
        savePlayableCard: async (card: PlayableCardDefinition) => {
          saved.set(card.playableCardId, card);
        },
      };

      const first = await assignUpcomingLoreToExistingPlaceholderCards(storage, { rng: () => 0.75 });
      assert.deepStrictEqual(first, { updatedCount: 1, skippedCount: 1 });
      assert.strictEqual(saved.get('legacy-1')!.flavor, DEFAULT_UPCOMING_LORE_PHRASES[3]);
      assert.strictEqual(saved.get('custom-1')!.flavor, 'Custom lore that must remain intact.');

      const second = await assignUpcomingLoreToExistingPlaceholderCards(storage);
      assert.deepStrictEqual(second, { updatedCount: 0, skippedCount: 2 });
    });

    test('3.6 Story Mode opponent decks legally include valid imported cards and preserve fallback', () => {
      const firstEncounter = FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN.stages[0].encounters[0];
      const baseOpp = buildStoryOpponentDeck(firstEncounter);
      assert.strictEqual(baseOpp.ok, true);

      // Empty imported list leaves base deck reference intact
      const unchanged = augmentStoryOpponentDeckWithImportedCards(baseOpp.deck, {
        importedCards: [],
        opponentDepartment: 'BOOKING',
        prngSeed: 7,
      });
      assert.strictEqual(unchanged, baseOpp.deck);

      // Imported cards blend cleanly up to 30 legal cards without inactive/conflicting entries
      const importedPool = [
        ...Array.from({ length: 8 }, (_, idx) => ({
          id: `reg-imp-char-${idx}`,
          templateId: `reg-imp-char-${idx}`,
          archiveId: `reg-arc-${idx}`,
          sourceCardId: `reg-arc-${idx}`,
          name: `Imported Crew ${idx}`,
          cardType: 'CHARACTER' as const,
          rarity: 'COMMON' as const,
          department: 'BOOKING' as const,
          shiftCost: (idx % 4) + 1,
          efficiency: 2,
          stamina: 3,
          maxStamina: 3,
          keywords: [],
          flavor: 'Imported',
          avatarGradient: 'from-slate-800 to-slate-900',
          iconName: 'User',
        })),
        {
          id: 'reg-imp-inactive',
          templateId: 'reg-imp-inactive',
          archiveId: 'reg-arc-inactive',
          sourceCardId: 'reg-arc-inactive',
          name: 'Inactive Card',
          cardType: 'CHARACTER' as const,
          rarity: 'COMMON' as const,
          department: 'BOOKING' as const,
          shiftCost: 1,
          efficiency: 3,
          stamina: 3,
          maxStamina: 3,
          keywords: [],
          flavor: 'Inactive',
          avatarGradient: 'from-slate-800 to-slate-900',
          iconName: 'User',
          isActive: false,
        },
      ];

      const augmented = augmentStoryOpponentDeckWithImportedCards(baseOpp.deck, {
        importedCards: importedPool,
        opponentDepartment: 'BOOKING',
        prngSeed: 2026,
      });
      assert.strictEqual(augmented.name, baseOpp.deck.name);
      const total = augmented.cards.reduce((sum, c) => sum + c.quantity, 0);
      assert.strictEqual(total, 30);
      assert.strictEqual(
        augmented.cards.some((c) => c.cardId.startsWith('reg-imp-char-')),
        true
      );
      assert.strictEqual(
        augmented.cards.some((c) => c.cardId === 'reg-imp-inactive'),
        false
      );
    });

    test('3.7 OverTime Draw unlocks at 5 Shift capacity, costs 2 Shift to draw 1 card, and locks Direct Strike for the turn', () => {
      const deck = make30Deck('otd-reg');
      const state = createInitialGameState({ p1Deck: deck, p2Deck: deck, prngSeed: 707 });
      state.status = 'ACTIVE';
      state.activePlayerId = 'p1';
      state.currentPhase = 'OPERATIONAL_ACTION';

      state.players.p1.baseShiftCapacity = 4;
      state.players.p1.currentShift = 5;
      const beforeUnlocked = executeAction(state, { type: 'OVERTIME_DRAW', playerId: 'p1' });
      assert.strictEqual(beforeUnlocked.success, false);
      assert.strictEqual(beforeUnlocked.code, 'OVERTIME_DRAW_LOCKED');

      state.players.p1.baseShiftCapacity = 5;
      state.players.p1.currentShift = 4;
      const prevHand = state.players.p1.hand.length;
      const drawRes = executeAction(state, { type: 'OVERTIME_DRAW', playerId: 'p1' });
      assert.strictEqual(drawRes.success, true);
      assert.strictEqual(state.players.p1.currentShift, 2);
      assert.strictEqual(state.players.p1.hand.length, prevHand + 1);

      const repeatRes = executeAction(state, { type: 'OVERTIME_DRAW', playerId: 'p1' });
      assert.strictEqual(repeatRes.success, false);
      assert.strictEqual(repeatRes.code, 'OVERTIME_DRAW_ALREADY_USED');

      const dsBlocked = executeAction(state, { type: 'DIRECT_STRIKE', playerId: 'p1' });
      assert.strictEqual(dsBlocked.success, false);
      assert.strictEqual(dsBlocked.code, 'DIRECT_STRIKE_BLOCKED_BY_OVERTIME_DRAW');
    });
  });
});
