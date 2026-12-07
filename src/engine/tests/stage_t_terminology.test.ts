/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Stage T: Terminology Migration Verification Suite
 *
 * Verifies the project-wide canonical terminology migration:
 * - Efficiency -> Attack
 * - Stamina -> Health
 * - Morale -> Player Health
 * - Dual-access backward compatibility for IndexedDB records, saved decks, and game runtime
 */

import { describe, test } from 'node:test';
import assert from 'node:assert';
import {
  instantiateCard,
  createPlayerState,
  createInitialGameState,
  CardDefinition,
  GameState
} from '../state.js';
import { executeAttack } from '../combat.js';
import { resolveAbilityEffect } from '../abilities.js';
import { THEMES } from '../theme.js';
import {
  getCardAttack,
  getCardHealth,
  getCardMaxHealth,
  getPlayerHealth,
  normalizePlayableDefinition
} from '../../ui/archive/cardAccessors.js';
import { PlayableCardDefinition } from '../../ui/archive/types.js';

function makeMockDeck(prefix: string): CardDefinition[] {
  const deck: CardDefinition[] = [];
  for (let i = 0; i < 30; i++) {
    deck.push({
      id: `${prefix}_card_${i}`,
      name: `${prefix} Worker ${i}`,
      cardType: 'CHARACTER',
      baseCost: 1,
      attack: 2,
      health: 3,
      efficiency: 2,
      stamina: 3
    });
  }
  return deck;
}

describe('Stage T: Terminology Migration Verification Suite', () => {
  describe('1. Terminology Concepts & Definitions', () => {
    test('1.1 Attack represents character combat power (formerly Efficiency)', () => {
      const char = { attack: 4, efficiency: 4 };
      assert.strictEqual(char.attack, 4);
      assert.strictEqual(char.efficiency, 4);
    });

    test('1.2 Health represents individual character durability (formerly Stamina)', () => {
      const char = { health: 3, maxHealth: 3, stamina: 3, maxStamina: 3 };
      assert.strictEqual(char.health, 3);
      assert.strictEqual(char.maxHealth, 3);
      assert.strictEqual(char.stamina, 3);
      assert.strictEqual(char.maxStamina, 3);
    });

    test('1.3 Player Health represents supervisor life total (formerly Morale)', () => {
      const player = { playerHealth: 30, maxPlayerHealth: 30, morale: 30, maxMorale: 30 };
      assert.strictEqual(player.playerHealth, 30);
      assert.strictEqual(player.maxPlayerHealth, 30);
      assert.strictEqual(player.morale, 30);
      assert.strictEqual(player.maxMorale, 30);
    });
  });

  describe('2. Dual-Access Compatibility Adapter Specification', () => {
    test('2.1 Accessors resolve canonical properties when present', () => {
      const modernCard = { attack: 5, health: 6, maxHealth: 6, efficiency: 5, stamina: 6, maxStamina: 6 };
      assert.strictEqual(getCardAttack(modernCard), 5);
      assert.strictEqual(getCardHealth(modernCard), 6);
      assert.strictEqual(getCardMaxHealth(modernCard), 6);
    });

    test('2.2 Accessors seamlessly resolve legacy properties when canonical are omitted', () => {
      const legacyCard = { efficiency: 3, stamina: 4, maxStamina: 4 };
      assert.strictEqual(getCardAttack(legacyCard), 3);
      assert.strictEqual(getCardHealth(legacyCard), 4);
      assert.strictEqual(getCardMaxHealth(legacyCard), 4);
    });

    test('2.3 Player Health accessors resolve legacy morale cleanly', () => {
      const legacyPlayer = { morale: 22, maxMorale: 30 };
      assert.strictEqual(getPlayerHealth(legacyPlayer), 22);
    });

    test('2.4 normalizePlayableDefinition enriches legacy card records without data loss', () => {
      const legacyRecord: PlayableCardDefinition = {
        playableCardId: 'play-legacy-001',
        archiveId: 'arch-legacy-001',
        displayName: 'Vintage Technician',
        variationName: 'Standard',
        cardType: 'CHARACTER',
        rarity: 'COMMON',
        department: 'TECH',
        shiftCost: 3,
        efficiency: 4,
        stamina: 5,
        maxStamina: 5,
        keywords: ['Front Desk Guard'],
        abilityName: null,
        abilityDesc: null,
        flavor: 'Legacy card preserved in archive.',
        isActive: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };

      const normalized = normalizePlayableDefinition(legacyRecord);
      assert.strictEqual(normalized.attack, 4, 'Canonical attack must be derived from legacy efficiency');
      assert.strictEqual(normalized.health, 5, 'Canonical health must be derived from legacy stamina');
      assert.strictEqual(normalized.maxHealth, 5, 'Canonical maxHealth must be derived from legacy maxStamina');
      assert.strictEqual(normalized.efficiency, 4, 'Legacy efficiency must remain intact');
      assert.strictEqual(normalized.stamina, 5, 'Legacy stamina must remain intact');
      assert.strictEqual(normalized.maxStamina, 5, 'Legacy maxStamina must remain intact');
    });
  });

  describe('3. Engine State & Card Instantiation Dual-Access', () => {
    test('3.1 instantiateCard populates both canonical and legacy stats', () => {
      const def: CardDefinition = {
        id: 'test_tech_worker',
        name: 'Tech Worker',
        cardType: 'CHARACTER',
        baseCost: 2,
        attack: 3,
        health: 4,
        efficiency: 3,
        stamina: 4
      };

      const instance = instantiateCard(def, 'p1', 'HAND');
      assert.strictEqual(instance.attack, 3);
      assert.strictEqual(instance.efficiency, 3);
      assert.strictEqual(instance.health, 4);
      assert.strictEqual(instance.maxHealth, 4);
      assert.strictEqual(instance.stamina, 4);
      assert.strictEqual(instance.maxStamina, 4);
      assert.strictEqual(instance.baseTemplate?.attack, 3);
      assert.strictEqual(instance.baseTemplate?.efficiency, 3);
      assert.strictEqual(instance.baseTemplate?.health, 4);
      assert.strictEqual(instance.baseTemplate?.stamina, 4);
    });

    test('3.2 createPlayerState populates both playerHealth and morale at 30', () => {
      const deck = makeMockDeck('p1');
      const player = createPlayerState('p1', deck);
      assert.strictEqual(player.playerHealth, 30);
      assert.strictEqual(player.maxPlayerHealth, 30);
      assert.strictEqual(player.morale, 30);
      assert.strictEqual(player.maxMorale, 30);
    });
  });

  describe('4. Combat Engine & Damage Resolution with Canonical Terms', () => {
    test('4.1 Direct combat against Player Health synchronizes both playerHealth and morale', () => {
      const state = createInitialGameState({
        config: 'CONFIG_D',
        p1Deck: makeMockDeck('p1'),
        p2Deck: makeMockDeck('p2')
      });
      state.activePlayerId = 'p1';
      state.currentPhase = 'OPERATIONAL_ACTION';

      const attackerSlot = {
        slotId: 'slot_0',
        card: instantiateCard({
          id: 'striker',
          name: 'Direct Striker',
          cardType: 'CHARACTER',
          baseCost: 1,
          attack: 5,
          health: 5,
          efficiency: 5,
          stamina: 5
        }, 'p1', 'BATTLEFIELD'),
        canAttack: true,
        enteredTurn: 0
      };
      state.players.p1.battlefield.push(attackerSlot);

      // Execute attack directly targeting Player Health / Morale
      const result = executeAttack(state, attackerSlot.card.instanceId, {
        type: 'PLAYER_HEALTH',
        targetPlayerId: 'p2'
      });

      assert.strictEqual(result.success, true);
      assert.strictEqual(result.moraleDamageDealt, 5);
      assert.strictEqual(state.players.p2.playerHealth, 25);
      assert.strictEqual(state.players.p2.morale, 25);
    });

    test('4.2 Unit-on-unit combat updates both health and stamina synchronously', () => {
      const state = createInitialGameState({
        config: 'CONFIG_D',
        p1Deck: makeMockDeck('p1'),
        p2Deck: makeMockDeck('p2')
      });
      state.activePlayerId = 'p1';
      state.currentPhase = 'OPERATIONAL_ACTION';

      const attacker = instantiateCard({
        id: 'atk_unit',
        name: 'Attacker',
        cardType: 'CHARACTER',
        baseCost: 2,
        attack: 3,
        health: 5,
        efficiency: 3,
        stamina: 5
      }, 'p1', 'BATTLEFIELD');

      const defender = instantiateCard({
        id: 'def_unit',
        name: 'Defender',
        cardType: 'CHARACTER',
        baseCost: 2,
        attack: 2,
        health: 4,
        efficiency: 2,
        stamina: 4
      }, 'p2', 'BATTLEFIELD');

      state.players.p1.battlefield.push({
        slotId: 'slot_0',
        card: attacker,
        canAttack: true,
        enteredTurn: 0
      });

      state.players.p2.battlefield.push({
        slotId: 'slot_0',
        card: defender,
        canAttack: false,
        enteredTurn: 0
      });

      const result = executeAttack(state, attacker.instanceId, {
        type: 'CHARACTER',
        characterInstanceId: defender.instanceId
      });

      assert.strictEqual(result.success, true);
      // Defender took 3 damage (4 -> 1)
      assert.strictEqual(defender.health, 1);
      assert.strictEqual(defender.stamina, 1);
      // Attacker took 2 counter damage (5 -> 3)
      assert.strictEqual(attacker.health, 3);
      assert.strictEqual(attacker.stamina, 3);
    });
  });

  describe('5. Ability Engine Effects with Canonical Terms', () => {
    test('5.1 HEAL_HEALTH restores character health and synchronizes stamina', () => {
      const state = createInitialGameState({
        config: 'CONFIG_D',
        p1Deck: makeMockDeck('p1'),
        p2Deck: makeMockDeck('p2')
      });
      const wounded = instantiateCard({
        id: 'wounded_char',
        name: 'Wounded Char',
        cardType: 'CHARACTER',
        baseCost: 2,
        attack: 2,
        health: 5,
        efficiency: 2,
        stamina: 5
      }, 'p1', 'BATTLEFIELD');

      wounded.health = 2;
      wounded.stamina = 2;
      state.players.p1.battlefield.push({
        slotId: 'slot_0',
        card: wounded,
        canAttack: false,
        enteredTurn: 1
      });

      resolveAbilityEffect(state, 'p1', wounded.instanceId, {
        abilityId: 'AB_HEAL_TEST',
        name: 'Healing Touch',
        trigger: 'ON_PLAY',
        targetFilter: 'ANY_FRIENDLY_CHARACTER',
        effectType: 'HEAL_HEALTH',
        primaryValue: 2,
        customDescription: 'Restore 2 Health.'
      }, {
        type: 'CHARACTER',
        characterInstanceId: wounded.instanceId
      });

      assert.strictEqual(wounded.health, 4);
      assert.strictEqual(wounded.stamina, 4);
    });

    test('5.2 HEAL_PLAYER_HEALTH restores supervisor life and synchronizes morale', () => {
      const state = createInitialGameState({
        config: 'CONFIG_D',
        p1Deck: makeMockDeck('p1'),
        p2Deck: makeMockDeck('p2')
      });
      state.players.p1.playerHealth = 20;
      state.players.p1.morale = 20;

      resolveAbilityEffect(state, 'p1', 'inst_dummy', {
        abilityId: 'AB_HEAL_HERO',
        name: 'Emergency Relief',
        trigger: 'ON_PLAY',
        targetFilter: 'FRIENDLY_SUPERVISOR',
        effectType: 'HEAL_PLAYER_HEALTH',
        primaryValue: 5,
        customDescription: 'Restore 5 Player Health.'
      }, {
        type: 'SUPERVISOR',
        playerId: 'p1'
      });

      assert.strictEqual(state.players.p1.playerHealth, 25);
      assert.strictEqual(state.players.p1.morale, 25);
    });

    test('5.3 BUFF_STAT updates attack and health while synchronizing efficiency and stamina', () => {
      const state = createInitialGameState({
        config: 'CONFIG_D',
        p1Deck: makeMockDeck('p1'),
        p2Deck: makeMockDeck('p2')
      });
      const targetChar = instantiateCard({
        id: 'buff_target',
        name: 'Buff Target',
        cardType: 'CHARACTER',
        baseCost: 2,
        attack: 2,
        health: 3,
        efficiency: 2,
        stamina: 3
      }, 'p1', 'BATTLEFIELD');

      state.players.p1.battlefield.push({
        slotId: 'slot_0',
        card: targetChar,
        canAttack: false,
        enteredTurn: 1
      });

      resolveAbilityEffect(state, 'p1', targetChar.instanceId, {
        abilityId: 'AB_BUFF_TEST',
        name: 'Field Training',
        trigger: 'ON_PLAY',
        targetFilter: 'ALL_FRIENDLY_CHARACTERS',
        effectType: 'BUFF_STAT',
        primaryValue: 1, // +1 Attack
        secondaryValue: 2, // +2 Health
        duration: 'PERMANENT',
        customDescription: 'Give friendly characters +1/+2.'
      }, {
        type: 'ALL_FRIENDLY'
      });

      assert.strictEqual(targetChar.attack, 3);
      assert.strictEqual(targetChar.efficiency, 3);
      assert.strictEqual(targetChar.health, 5);
      assert.strictEqual(targetChar.stamina, 5);
      assert.strictEqual(targetChar.maxHealth, 5);
      assert.strictEqual(targetChar.maxStamina, 5);
    });
  });

  describe('6. Theme Dictionary Tokens', () => {
    test('6.1 Canonical Humber Centre theme dictionary presents canonical terminology tokens', () => {
      const tokens = THEMES.humber_centre.tokens;
      assert.strictEqual(tokens.attack, 'Attack');
      assert.strictEqual(tokens.health, 'Health');
      assert.strictEqual(tokens.player_health, 'Player Health');
      assert.strictEqual(tokens.efficiency, 'Efficiency');
      assert.strictEqual(tokens.stamina, 'Stamina');
      assert.strictEqual(tokens.morale, 'Morale');
    });
  });
});

