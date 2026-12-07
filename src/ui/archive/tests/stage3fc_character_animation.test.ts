/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Stage 3F-C — Character Animation & Living Battlefield Presence Test Suite
 * 
 * Verifies:
 * 1. Character Idle Animations (minion-idle-0 through minion-idle-4 staggered breathing).
 * 2. Character Selection & Target Reactions (anim-minion-selected, anim-target-valid).
 * 3. Attack Preparation & Anticipation (anim-attack-anticipate-player, anim-attack-anticipate-opp).
 * 4. Damage Reactions (anim-damage-recoil, red/amber flash, return to idle).
 * 5. Defeat & Removal Animations (anim-defeat-exit, controlled fade, unclickable exit).
 * 6. Hero Presence & Morale Reactions (anim-hero-idle-maya, anim-hero-idle-dave, anim-hero-damage, anim-hero-heal).
 * 7. Reduced-Motion Accessibility Rules in CSS.
 * 8. Strict Engine Purity & Non-Mutation.
 */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { BoardMinionTile } from '../../components/BoardMinionTile';
import { HeroPortrait } from '../../components/HeroPortrait';
import { BattlefieldScreen } from '../../screens/BattlefieldScreen';
import { defaultMockController } from '../../mock_controller';
import { GameViewCard } from '../../types';

const mockMinion: GameViewCard = {
  id: 'card-dave-test',
  templateId: 'tpl-dave-test',
  name: 'Dave, Patch Bay Maestro',
  flavor: 'Master of patching.',
  rarity: 'SUPERVISOR',
  cardType: 'CHARACTER',
  department: 'TECH',
  shiftCost: 4,
  efficiency: 4,
  stamina: 5,
  maxStamina: 5,
  staminaBuffer: 2,
  influence: 3,
  isGuard: true,
  isExhausted: false,
  keywords: ['Front Desk Guard'],
  avatarGradient: 'from-amber-600 to-amber-950',
  iconName: 'Wrench',
  abilityName: 'Emergency Patch',
  abilityDesc: 'Restore 2 Stamina to target.',
};

describe('Stage 3F-C — Character Animation & Living Battlefield Presence', () => {
  const mockState = defaultMockController.getState();

  // ============================================================================
  // 1. CHARACTER IDLE ANIMATIONS
  // ============================================================================
  describe('1. Character Idle Animations', () => {
    test('renders staggered idle breathing variations across minion bays', () => {
      const markup0 = renderToStaticMarkup(
        React.createElement(BoardMinionTile, { card: mockMinion, idleVariant: 0 })
      );
      assert.ok(markup0.includes('minion-idle-0'), 'Bay 0 renders minion-idle-0');

      const markup1 = renderToStaticMarkup(
        React.createElement(BoardMinionTile, { card: mockMinion, idleVariant: 1 })
      );
      assert.ok(markup1.includes('minion-idle-1'), 'Bay 1 renders minion-idle-1');

      const markup2 = renderToStaticMarkup(
        React.createElement(BoardMinionTile, { card: mockMinion, idleVariant: 2 })
      );
      assert.ok(markup2.includes('minion-idle-2'), 'Bay 2 renders minion-idle-2');

      const markup3 = renderToStaticMarkup(
        React.createElement(BoardMinionTile, { card: mockMinion, idleVariant: 3 })
      );
      assert.ok(markup3.includes('minion-idle-3'), 'Bay 3 renders minion-idle-3');

      const markup4 = renderToStaticMarkup(
        React.createElement(BoardMinionTile, { card: mockMinion, idleVariant: 4 })
      );
      assert.ok(markup4.includes('minion-idle-4'), 'Bay 4 renders minion-idle-4');
    });

    test('suppresses idle class when minion is in an active action or reaction state', () => {
      const selectedMarkup = renderToStaticMarkup(
        React.createElement(BoardMinionTile, { card: mockMinion, isSelected: true, idleVariant: 1 })
      );
      assert.ok(!selectedMarkup.includes('minion-idle-1'), 'Selected minion does not run idle bounce');

      const damagedMarkup = renderToStaticMarkup(
        React.createElement(BoardMinionTile, { card: mockMinion, isDamaged: true, idleVariant: 2 })
      );
      assert.ok(!damagedMarkup.includes('minion-idle-2'), 'Damaged minion does not run idle bounce');

      const defeatedMarkup = renderToStaticMarkup(
        React.createElement(BoardMinionTile, { card: mockMinion, isDefeatedExit: true, idleVariant: 3 })
      );
      assert.ok(!defeatedMarkup.includes('minion-idle-3'), 'Defeated minion does not run idle bounce');
    });
  });

  // ============================================================================
  // 2. SELECTION AND TARGETING REACTIONS
  // ============================================================================
  describe('2. Character Selection & Target Reactions', () => {
    test('renders anim-minion-selected when a friendly character is selected', () => {
      const markup = renderToStaticMarkup(
        React.createElement(BoardMinionTile, { card: mockMinion, isSelected: true })
      );
      assert.ok(markup.includes('anim-minion-selected'), 'Contains anim-minion-selected class');
    });

    test('renders anim-target-valid and red ring when a minion is targetable', () => {
      const markup = renderToStaticMarkup(
        React.createElement(BoardMinionTile, { card: mockMinion, isTargetable: true })
      );
      assert.ok(markup.includes('anim-target-valid'), 'Contains anim-target-valid on targetable minion');
      assert.ok(markup.includes('ring-red-500'), 'Contains red target highlight');
      assert.ok(markup.includes('TARGET'), 'Contains TARGET text banner');
    });
  });

  // ============================================================================
  // 3. ATTACK PREPARATION & ANTICIPATION
  // ============================================================================
  describe('3. Attack Preparation & Anticipation Animation', () => {
    test('renders anim-attack-anticipate-player on friendly minion preparing to attack', () => {
      const markup = renderToStaticMarkup(
        React.createElement(BoardMinionTile, { 
          card: mockMinion, 
          isPlayerMinion: true, 
          isPreparingAttack: true 
        })
      );
      assert.ok(markup.includes('anim-attack-anticipate-player'), 'Friendly minion uses player attack anticipation');
    });

    test('renders anim-attack-anticipate-opp on enemy minion preparing to attack', () => {
      const markup = renderToStaticMarkup(
        React.createElement(BoardMinionTile, { 
          card: mockMinion, 
          isPlayerMinion: false, 
          isPreparingAttack: true 
        })
      );
      assert.ok(markup.includes('anim-attack-anticipate-opp'), 'Enemy minion uses opponent attack anticipation');
    });
  });

  // ============================================================================
  // 4. DAMAGE REACTIONS
  // ============================================================================
  describe('4. Damage Reaction Animation', () => {
    test('renders anim-damage-recoil when a character receives damage', () => {
      const markup = renderToStaticMarkup(
        React.createElement(BoardMinionTile, { card: mockMinion, isDamaged: true })
      );
      assert.ok(markup.includes('anim-damage-recoil'), 'Contains anim-damage-recoil class');
    });
  });

  // ============================================================================
  // 5. DEFEAT AND REMOVAL ANIMATIONS
  // ============================================================================
  describe('5. Defeat and Removal Animation', () => {
    test('renders anim-defeat-exit and disables pointer events when character is defeated', () => {
      const markup = renderToStaticMarkup(
        React.createElement(BoardMinionTile, { card: mockMinion, isDefeatedExit: true })
      );
      assert.ok(markup.includes('anim-defeat-exit'), 'Contains anim-defeat-exit class');
      assert.ok(markup.includes('pointer-events-none'), 'Exiting character has pointer events disabled');
      assert.ok(!markup.includes('cursor-pointer'), 'Exiting character does not display pointer cursor');
    });
  });

  // ============================================================================
  // 6. HERO CHARACTER PRESENCE & MORALE REACTIONS
  // ============================================================================
  describe('6. Hero Presence & Morale Reactions', () => {
    test('renders distinct idle classes for Supervisor Maya and Technician Dave', () => {
      const mayaMarkup = renderToStaticMarkup(
        React.createElement(HeroPortrait, { player: mockState.opponent, isOpponent: true })
      );
      assert.ok(mayaMarkup.includes('anim-hero-idle-maya'), 'Supervisor Maya uses anim-hero-idle-maya');

      const daveMarkup = renderToStaticMarkup(
        React.createElement(HeroPortrait, { player: mockState.player, isOpponent: false })
      );
      assert.ok(daveMarkup.includes('anim-hero-idle-dave'), 'Technician Dave uses anim-hero-idle-dave');
    });

    test('renders anim-hero-damage when hero takes morale damage', () => {
      const markup = renderToStaticMarkup(
        React.createElement(HeroPortrait, { 
          player: mockState.opponent, 
          isOpponent: true, 
          moraleReaction: 'damage' 
        })
      );
      assert.ok(markup.includes('anim-hero-damage'), 'Contains anim-hero-damage on morale drop');
    });

    test('renders anim-hero-heal when hero recovers morale', () => {
      const markup = renderToStaticMarkup(
        React.createElement(HeroPortrait, { 
          player: mockState.player, 
          isOpponent: false, 
          moraleReaction: 'heal' 
        })
      );
      assert.ok(markup.includes('anim-hero-heal'), 'Contains anim-hero-heal on morale gain');
    });
  });

  // ============================================================================
  // 7. ACCESSIBILITY & REDUCED-MOTION SUPPORT
  // ============================================================================
  describe('7. Reduced-Motion Accessibility', () => {
    test('defines @media (prefers-reduced-motion: reduce) in index.css', () => {
      const cssPath = path.resolve(process.cwd(), 'src/index.css');
      const cssContent = fs.readFileSync(cssPath, 'utf8');

      assert.ok(cssContent.includes('@media (prefers-reduced-motion: reduce)'), 'Contains prefers-reduced-motion query');
      assert.ok(cssContent.includes('.minion-idle-0'), 'Disables minion idle in reduced-motion');
      assert.ok(cssContent.includes('.anim-hero-idle-maya'), 'Disables hero idle in reduced-motion');
      assert.ok(cssContent.includes('.anim-minion-selected'), 'Preserves accessible selection feedback');
      assert.ok(cssContent.includes('.anim-target-valid'), 'Preserves accessible target feedback');
    });
  });

  // ============================================================================
  // 8. STRICT PRESERVATION & ENGINE INTEGRITY
  // ============================================================================
  describe('8. Preservation of Engine & Card Data', () => {
    test('animation layer does not alter card statistics or properties', () => {
      const originalStamina = mockMinion.stamina;
      const originalEfficiency = mockMinion.efficiency;

      renderToStaticMarkup(
        React.createElement(BoardMinionTile, { 
          card: mockMinion, 
          isDamaged: true, 
          isPreparingAttack: true, 
          isDefeatedExit: true 
        })
      );

      assert.equal(mockMinion.stamina, originalStamina, 'Stamina is immutable in presentation');
      assert.equal(mockMinion.efficiency, originalEfficiency, 'Efficiency is immutable in presentation');
    });
  });
});
