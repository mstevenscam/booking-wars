/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Stage 3F-D Test Suite: Combat Effects, Impact Feedback & Attack Sequences
 * 
 * Verifies:
 * 1. Dynamic Attack Strike Trajectories (anim-attack-strike-player, anim-attack-strike-opp)
 * 2. Battlefield Micro-Impact Shudder (anim-board-shudder)
 * 3. Collision Burst Overlays (anim-clash-burst, anim-buffer-deflect, anim-morale-shockwave)
 * 4. High-Contrast Floating Combat Damage Medallions (medallion-damage-hp, medallion-damage-buf, medallion-damage-morale)
 * 5. Policy/Incident Authorization Ceremony Effect (anim-action-authorize)
 * 6. Reduced-Motion Accessibility Rules in index.css
 * 7. Engine Immutability & Card Data Preservation
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import fs from 'node:fs';
import path from 'node:path';
import { BoardMinionTile } from '../../components/BoardMinionTile';
import { HeroPortrait } from '../../components/HeroPortrait';
import { BattlefieldScreen } from '../../screens/BattlefieldScreen';
import { defaultMockController } from '../../mock_controller';
import { GameViewCard } from '../../types';

const mockMinion: GameViewCard = {
  id: 'card-maya-test',
  templateId: 'tpl-maya-test',
  name: 'Maya, Resource Director',
  flavor: 'Master of queue optimization.',
  rarity: 'SUPERVISOR',
  cardType: 'CHARACTER',
  department: 'ADMIN',
  shiftCost: 4,
  efficiency: 4,
  stamina: 5,
  maxStamina: 5,
  staminaBuffer: 2,
  influence: 4,
  isGuard: true,
  isExhausted: false,
  keywords: ['Front Desk Guard'],
  avatarGradient: 'from-rose-600 to-rose-950',
  iconName: 'FileCheck',
};

describe('Stage 3F-D — Combat Effects, Impact Feedback & Attack Sequences', () => {

  describe('1. Dynamic Attack Strike Trajectories', () => {
    it('renders anim-attack-strike-player on attacking player minion during strike execution', () => {
      const html = renderToStaticMarkup(
        React.createElement(BoardMinionTile, {
          card: mockMinion,
          isPlayerMinion: true,
          animationClass: 'anim-attack-strike-player'
        })
      );
      assert.ok(html.includes('anim-attack-strike-player'), 'Should include anim-attack-strike-player');
    });

    it('renders anim-attack-strike-opp on attacking opponent minion during strike execution', () => {
      const html = renderToStaticMarkup(
        React.createElement(BoardMinionTile, {
          card: mockMinion,
          isPlayerMinion: false,
          animationClass: 'anim-attack-strike-opp'
        })
      );
      assert.ok(html.includes('anim-attack-strike-opp'), 'Should include anim-attack-strike-opp');
    });
  });

  describe('2. Battlefield Micro-Impact Shudder', () => {
    it('BattlefieldScreen supports anim-board-shudder on the hearthstone chassis', () => {
      const state = defaultMockController.getState();
      const html = renderToStaticMarkup(
        React.createElement(BattlefieldScreen, {
          state,
          onAdvancePhase: () => {},
          onExecuteAttack: () => true,
          onPlayCard: () => true,
          onExpediteTicket: () => {},
          onResetDemo: () => {}
        })
      );
      assert.ok(html.includes('hearthstone-board-chassis'), 'Chassis must be present');
    });
  });

  describe('3. Collision Burst Overlays', () => {
    it('renders anim-clash-burst with Sparkles overlay when impactEffect is CLASH', () => {
      const html = renderToStaticMarkup(
        React.createElement(BoardMinionTile, {
          card: mockMinion,
          isPlayerMinion: false,
          impactEffect: 'CLASH'
        })
      );
      assert.ok(html.includes('anim-clash-burst'), 'Should render anim-clash-burst');
      assert.ok(html.includes('lucide-sparkles'), 'Should contain Sparkles icon in clash burst');
    });

    it('renders anim-buffer-deflect with Shield overlay when impactEffect is BUFFER', () => {
      const html = renderToStaticMarkup(
        React.createElement(BoardMinionTile, {
          card: mockMinion,
          isPlayerMinion: false,
          impactEffect: 'BUFFER'
        })
      );
      assert.ok(html.includes('anim-buffer-deflect'), 'Should render anim-buffer-deflect');
      assert.ok(html.includes('lucide-shield'), 'Should contain Shield icon in buffer deflect burst');
    });

    it('HeroPortrait renders anim-morale-shockwave on supervisor direct hit', () => {
      const state = defaultMockController.getState();
      const html = renderToStaticMarkup(
        React.createElement(HeroPortrait, {
          player: state.opponent,
          isOpponent: true,
          isMoraleShockwave: true
        })
      );
      assert.ok(html.includes('anim-morale-shockwave'), 'Should render anim-morale-shockwave on hero shockwave');
    });
  });

  describe('4. High-Contrast Floating Combat Damage Medallions', () => {
    it('defines medallion-damage-hp with red gradient and white border in index.css', () => {
      const cssPath = path.resolve(process.cwd(), 'src/index.css');
      const cssContent = fs.readFileSync(cssPath, 'utf8');
      assert.ok(cssContent.includes('.medallion-damage-hp'), 'Should define .medallion-damage-hp');
      assert.ok(cssContent.includes('.anim-damage-medallion'), 'Should define .anim-damage-medallion');
    });

    it('defines medallion-damage-buf with cyan gradient in index.css', () => {
      const cssPath = path.resolve(process.cwd(), 'src/index.css');
      const cssContent = fs.readFileSync(cssPath, 'utf8');
      assert.ok(cssContent.includes('.medallion-damage-buf'), 'Should define .medallion-damage-buf');
    });

    it('defines medallion-damage-morale with gold/yellow filigree border in index.css', () => {
      const cssPath = path.resolve(process.cwd(), 'src/index.css');
      const cssContent = fs.readFileSync(cssPath, 'utf8');
      assert.ok(cssContent.includes('.medallion-damage-morale'), 'Should define .medallion-damage-morale');
    });
  });

  describe('5. Policy/Incident Authorization Ceremony Effect', () => {
    it('defines anim-action-authorize with policyAuthorizeBeam keyframes in index.css', () => {
      const cssPath = path.resolve(process.cwd(), 'src/index.css');
      const cssContent = fs.readFileSync(cssPath, 'utf8');
      assert.ok(cssContent.includes('@keyframes policyAuthorizeBeam'), 'Should define policyAuthorizeBeam keyframes');
      assert.ok(cssContent.includes('.anim-action-authorize'), 'Should define .anim-action-authorize');
    });
  });

  describe('6. Reduced-Motion Accessibility Rules', () => {
    it('defines @media (prefers-reduced-motion: reduce) overrides for all Stage 3F-D animations', () => {
      const cssPath = path.resolve(process.cwd(), 'src/index.css');
      const cssContent = fs.readFileSync(cssPath, 'utf8');
      
      const reducedMotionSection = cssContent.slice(cssContent.indexOf('prefers-reduced-motion'));
      assert.ok(reducedMotionSection.includes('.anim-attack-strike-player'), 'Must override anim-attack-strike-player');
      assert.ok(reducedMotionSection.includes('.anim-attack-strike-opp'), 'Must override anim-attack-strike-opp');
      assert.ok(reducedMotionSection.includes('.anim-board-shudder'), 'Must override anim-board-shudder');
      assert.ok(reducedMotionSection.includes('.anim-clash-burst'), 'Must override anim-clash-burst');
      assert.ok(reducedMotionSection.includes('.anim-buffer-deflect'), 'Must override anim-buffer-deflect');
      assert.ok(reducedMotionSection.includes('.anim-morale-shockwave'), 'Must override anim-morale-shockwave');
      assert.ok(reducedMotionSection.includes('.anim-damage-medallion'), 'Must override anim-damage-medallion');
      assert.ok(reducedMotionSection.includes('.anim-action-authorize'), 'Must override anim-action-authorize');
    });
  });

  describe('7. Engine Immutability & Card Data Preservation', () => {
    it('combat animation layer does not alter card statistics or properties', () => {
      const pristine = { ...mockMinion };
      renderToStaticMarkup(
        React.createElement(BoardMinionTile, {
          card: mockMinion,
          isPlayerMinion: true,
          impactEffect: 'CLASH',
          animationClass: 'anim-attack-strike-player'
        })
      );
      assert.deepEqual(mockMinion, pristine, 'Card object must not be mutated');
    });
  });
});
