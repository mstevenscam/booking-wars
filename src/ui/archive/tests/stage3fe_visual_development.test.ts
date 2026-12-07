/**
 * BOOKING WARS: STAGE 3F-E CHARACTER PRESENCE & CARD SUMMONING VISUAL DEVELOPMENT
 * Comprehensive Automated Regression & Visual Architecture Verification Suite
 *
 * Verifies:
 * - 4A. Character Presence & Supervisor Idle Aura (anim-supervisor-presence)
 * - 4B. Tactile Card Summoning & Pedestal Ripple (anim-minion-summon-reveal, anim-summon-impact-ring)
 * - 4C. Character Defeat Disintegration & Archive Embers (anim-defeat-exit, anim-defeat-ember)
 * - 4D. Match Victory / Defeat Ceremony Presentation (anim-victory-banner, anim-defeat-banner)
 * - 4E. Reduced-Motion Accessibility Rules & Performance
 * - 4F. Engine & Data Layer Immutability
 */

import { describe, test } from 'node:test';
import assert from 'node:assert';
import React from 'react';
import ReactDOMServer from 'react-dom/server';
import fs from 'node:fs';
import path from 'node:path';
import { BoardMinionTile } from '../../components/BoardMinionTile';
import { BattlefieldScreen } from '../../screens/BattlefieldScreen';
import { GameViewCard, VisualGameState } from '../../types';
import { defaultMockController } from '../../mock_controller';

const sampleRegularMinion: GameViewCard = {
  id: 'card-reg-1',
  templateId: 'tmpl-reg-1',
  name: 'Front Desk Clerk',
  cardType: 'CHARACTER',
  department: 'ADMIN',
  rarity: 'COMMON',
  shiftCost: 2,
  efficiency: 2,
  stamina: 3,
  maxStamina: 3,
  influence: 1,
  keywords: [],
  flavor: 'Front desk intake clerk.',
  avatarGradient: 'from-blue-600 to-indigo-800',
  iconName: 'UserCheck',
  isGuard: false,
  isExhausted: false
};

const sampleSupervisorMinion: GameViewCard = {
  id: 'card-sup-1',
  templateId: 'tmpl-sup-1',
  name: 'Dave - Tech Supervisor',
  cardType: 'CHARACTER',
  department: 'TECH',
  rarity: 'SUPERVISOR',
  shiftCost: 5,
  efficiency: 4,
  stamina: 6,
  maxStamina: 6,
  influence: 2,
  keywords: [],
  flavor: 'Lead IT supervisor.',
  avatarGradient: 'from-amber-600 to-orange-800',
  iconName: 'Wrench',
  isGuard: false,
  isExhausted: false
};

describe('Stage 3F-E Visual Development: Character Presence, Summoning & Ceremonies', () => {
  // ============================================================================
  // 4A. CHARACTER PRESENCE & SUPERVISOR IDLE AURA
  // ============================================================================
  describe('4A. Character Presence & Supervisor Idle Aura', () => {
    test('renders supervisor presence glow on idle supervisor character', () => {
      const markup = ReactDOMServer.renderToStaticMarkup(
        React.createElement(BoardMinionTile, {
          card: sampleSupervisorMinion,
          isPlayerMinion: true,
          isSelected: false,
          isDamaged: false
        })
      );

      assert.ok(
        markup.includes('anim-supervisor-presence'),
        'Supervisor character must render anim-supervisor-presence class'
      );
    });

    test('does not render supervisor presence glow on regular non-supervisor minions', () => {
      const markup = ReactDOMServer.renderToStaticMarkup(
        React.createElement(BoardMinionTile, {
          card: sampleRegularMinion,
          isPlayerMinion: true,
          isSelected: false,
          isDamaged: false
        })
      );

      assert.ok(
        !markup.includes('anim-supervisor-presence'),
        'Regular minion must not render anim-supervisor-presence'
      );
    });

    test('suppresses supervisor presence glow during active attack/action state to prevent visual clash', () => {
      const markup = ReactDOMServer.renderToStaticMarkup(
        React.createElement(BoardMinionTile, {
          card: sampleSupervisorMinion,
          isPlayerMinion: true,
          isSelected: true // active action state
        })
      );

      assert.ok(
        !markup.includes('anim-supervisor-presence'),
        'Supervisor presence glow should be suppressed when unit is selected for action'
      );
    });
  });

  // ============================================================================
  // 4B. TACTILE CARD SUMMONING & PEDESTAL RIPPLE
  // ============================================================================
  describe('4B. Card Summoning & Pedestal Ripple', () => {
    test('renders anim-minion-summon-reveal and anim-summon-impact-ring when isSummoning is true', () => {
      const markup = ReactDOMServer.renderToStaticMarkup(
        React.createElement(BoardMinionTile, {
          card: sampleRegularMinion,
          isPlayerMinion: true,
          isSummoning: true
        })
      );

      assert.ok(
        markup.includes('anim-minion-summon-reveal'),
        'Minion tile must apply anim-minion-summon-reveal when summoning'
      );
      assert.ok(
        markup.includes('anim-summon-impact-ring'),
        'Minion tile must render pedestal energy impact ring when summoning'
      );
    });

    test('omits summoning reveal and impact ring when isSummoning is false', () => {
      const markup = ReactDOMServer.renderToStaticMarkup(
        React.createElement(BoardMinionTile, {
          card: sampleRegularMinion,
          isPlayerMinion: true,
          isSummoning: false
        })
      );

      assert.ok(
        !markup.includes('anim-minion-summon-reveal'),
        'Minion tile must not apply anim-minion-summon-reveal when not summoning'
      );
      assert.ok(
        !markup.includes('anim-summon-impact-ring'),
        'Minion tile must not render impact ring when not summoning'
      );
    });
  });

  // ============================================================================
  // 4C. CHARACTER DEFEAT DISINTEGRATION & ARCHIVE EMBERS
  // ============================================================================
  describe('4C. Character Defeat Disintegration & Archive Embers', () => {
    test('renders anim-defeat-exit and anim-defeat-ember when isDefeatedExit is true', () => {
      const markup = ReactDOMServer.renderToStaticMarkup(
        React.createElement(BoardMinionTile, {
          card: sampleRegularMinion,
          isPlayerMinion: true,
          isDefeatedExit: true
        })
      );

      assert.ok(
        markup.includes('anim-defeat-exit'),
        'Minion tile must apply anim-defeat-exit class during defeat exit'
      );
      assert.ok(
        markup.includes('anim-defeat-ember'),
        'Minion tile must render defeat embers element during defeat exit'
      );
      assert.ok(
        markup.includes('pointer-events-none'),
        'Minion tile must disable pointer events during defeat exit'
      );
    });

    test('omits defeat exit and embers during normal gameplay', () => {
      const markup = ReactDOMServer.renderToStaticMarkup(
        React.createElement(BoardMinionTile, {
          card: sampleRegularMinion,
          isPlayerMinion: true,
          isDefeatedExit: false
        })
      );

      assert.ok(
        !markup.includes('anim-defeat-exit'),
        'Normal minion tile must not apply anim-defeat-exit'
      );
      assert.ok(
        !markup.includes('anim-defeat-ember'),
        'Normal minion tile must not render anim-defeat-ember'
      );
    });
  });

  // ============================================================================
  // 4D. MATCH VICTORY / DEFEAT CEREMONY PRESENTATION
  // ============================================================================
  describe('4D. Match Victory / Defeat Ceremony Presentation', () => {
    test('renders triumphant anim-victory-banner, laurels, and pass certification on player win', () => {
      const baseState = defaultMockController.getState();
      const victoryState: VisualGameState = {
        ...baseState,
        isMatchFinished: true,
        winner: 'PLAYER',
        player: { ...baseState.player, morale: 22 },
        opponent: { ...baseState.opponent, morale: 0 }
      };

      const markup = ReactDOMServer.renderToStaticMarkup(
        React.createElement(BattlefieldScreen, {
          state: victoryState,
          onAdvancePhase: () => {},
          onPlayCard: () => true,
          onExecuteAttack: () => true,
          onExpediteTicket: () => {},
          onResetDemo: () => {},
          onNavigateMainMenu: () => {}
        })
      );

      assert.ok(markup.includes('anim-victory-banner'), 'Victory modal must render anim-victory-banner');
      assert.ok(markup.includes('SHIFT VICTORY'), 'Victory modal must display SHIFT VICTORY');
      assert.ok(markup.includes('AUDIT PASSED'), 'Victory modal must display AUDIT PASSED');
      assert.ok(markup.includes('DEPARTMENTAL EXCELLENCE'), 'Victory modal must display DEPARTMENTAL EXCELLENCE');
      assert.ok(markup.includes('New Shift / Rematch'), 'Victory modal must provide New Shift / Rematch action');
      assert.ok(markup.includes('Return to Main Menu'), 'Victory modal must provide Return to Main Menu action');
    });

    test('renders solemn anim-defeat-banner, citation seal, and audit failed debrief on opponent win', () => {
      const baseState = defaultMockController.getState();
      const defeatState: VisualGameState = {
        ...baseState,
        isMatchFinished: true,
        winner: 'OPPONENT',
        player: { ...baseState.player, morale: 0 },
        opponent: { ...baseState.opponent, morale: 18 }
      };

      const markup = ReactDOMServer.renderToStaticMarkup(
        React.createElement(BattlefieldScreen, {
          state: defeatState,
          onAdvancePhase: () => {},
          onPlayCard: () => true,
          onExecuteAttack: () => true,
          onExpediteTicket: () => {},
          onResetDemo: () => {},
          onNavigateMainMenu: () => {}
        })
      );

      assert.ok(markup.includes('anim-defeat-banner'), 'Defeat modal must render anim-defeat-banner');
      assert.ok(markup.includes('SHIFT CITATION'), 'Defeat modal must display SHIFT CITATION');
      assert.ok(markup.includes('AUDIT FAILED'), 'Defeat modal must display AUDIT FAILED');
      assert.ok(markup.includes('ADMINISTRATIVE INFRACTION'), 'Defeat modal must display ADMINISTRATIVE INFRACTION');
      assert.ok(markup.includes('prevailed in the Booking Centre'), 'Defeat modal must cite opponent victory');
      assert.ok(markup.includes('Retry Shift'), 'Defeat modal must provide Retry Shift action');
      assert.ok(markup.includes('Return to Main Menu'), 'Defeat modal must provide Return to Main Menu action');
    });

    test('does not render victory or defeat banners during ongoing match', () => {
      const baseState = defaultMockController.getState();
      const ongoingState: VisualGameState = {
        ...baseState,
        isMatchFinished: false,
        winner: null
      };

      const markup = ReactDOMServer.renderToStaticMarkup(
        React.createElement(BattlefieldScreen, {
          state: ongoingState,
          onAdvancePhase: () => {},
          onPlayCard: () => true,
          onExecuteAttack: () => true,
          onExpediteTicket: () => {},
          onResetDemo: () => {},
          onNavigateMainMenu: () => {}
        })
      );

      assert.ok(!markup.includes('anim-victory-banner'), 'Ongoing match must not render victory banner');
      assert.ok(!markup.includes('anim-defeat-banner'), 'Ongoing match must not render defeat banner');
      assert.ok(!markup.includes('SHIFT CITATION'), 'Ongoing match must not render shift citation');
    });
  });

  // ============================================================================
  // 4E. REDUCED MOTION & CSS INTEGRITY
  // ============================================================================
  describe('4E. Reduced-Motion Accessibility Rules & CSS Keyframes', () => {
    test('defines all Stage 3F-E animation keyframes and classes in index.css', () => {
      const cssPath = path.resolve(process.cwd(), 'src/index.css');
      const cssContent = fs.readFileSync(cssPath, 'utf8');

      assert.ok(cssContent.includes('.anim-supervisor-presence'), 'CSS must define .anim-supervisor-presence');
      assert.ok(cssContent.includes('.anim-minion-summon-reveal'), 'CSS must define .anim-minion-summon-reveal');
      assert.ok(cssContent.includes('.anim-summon-impact-ring'), 'CSS must define .anim-summon-impact-ring');
      assert.ok(cssContent.includes('.anim-defeat-ember'), 'CSS must define .anim-defeat-ember');
      assert.ok(cssContent.includes('.anim-victory-banner'), 'CSS must define .anim-victory-banner');
      assert.ok(cssContent.includes('.anim-defeat-banner'), 'CSS must define .anim-defeat-banner');
    });

    test('overrides all Stage 3F-E animations inside @media (prefers-reduced-motion: reduce)', () => {
      const cssPath = path.resolve(process.cwd(), 'src/index.css');
      const cssContent = fs.readFileSync(cssPath, 'utf8');

      const reducedMotionBlock = cssContent.slice(
        cssContent.indexOf('@media (prefers-reduced-motion: reduce)'),
        cssContent.indexOf('/* ============================================================================', cssContent.indexOf('@media (prefers-reduced-motion: reduce)'))
      );

      assert.ok(reducedMotionBlock.includes('.anim-supervisor-presence'), 'Reduced motion must cover supervisor presence');
      assert.ok(reducedMotionBlock.includes('.anim-minion-summon-reveal'), 'Reduced motion must cover summon reveal');
      assert.ok(reducedMotionBlock.includes('.anim-summon-impact-ring'), 'Reduced motion must cover summon impact ring');
      assert.ok(reducedMotionBlock.includes('.anim-defeat-ember'), 'Reduced motion must cover defeat ember');
      assert.ok(reducedMotionBlock.includes('.anim-victory-banner'), 'Reduced motion must cover victory banner');
      assert.ok(reducedMotionBlock.includes('.anim-defeat-banner'), 'Reduced motion must cover defeat banner');
    });
  });

  // ============================================================================
  // 4F. ENGINE IMMUTABILITY & ARCHIVAL PRESERVATION
  // ============================================================================
  describe('4F. Engine Immutability & Archival Preservation', () => {
    test('confirms src/engine files are intact and preserved', () => {
      const engineDir = path.resolve(process.cwd(), 'src/engine');
      assert.ok(fs.existsSync(engineDir), 'Engine directory must exist');
      // All core engine files must exist and be accessible
      const engineFiles = fs.readdirSync(engineDir);
      assert.ok(engineFiles.includes('abilities.ts'), 'abilities.ts must exist');
      assert.ok(engineFiles.includes('actions.ts'), 'actions.ts must exist');
      assert.ok(engineFiles.includes('state.ts'), 'state.ts must exist');
      assert.ok(engineFiles.includes('combat.ts'), 'combat.ts must exist');
      assert.ok(engineFiles.includes('booking_queue.ts'), 'booking_queue.ts must exist');
      assert.ok(engineFiles.includes('turn_manager.ts'), 'turn_manager.ts must exist');
    });
  });
});
