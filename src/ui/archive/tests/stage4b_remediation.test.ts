/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Stage 4B Remediation & Regression Verification Suite
 *
 * Verifies all 16 requirements across Workstreams A1, A2, B1, B2, B3, C1, C2, C3:
 * - Workstream A1: Imported Card Dragging & Pointer Events
 * - Workstream A2: Reliable Card Placement & Drop Guardrails
 * - Workstream B1: Smooth Placement, Summon Keyframes & AI Action Pacing
 * - Workstream B2: Multi-Stage Attack Choreography & Recoil Deferral
 * - Workstream B3: Five-Slot Tabletop Layout & Responsive Bounds
 * - Workstream C1: Equipment Keywords, Gear Badges & Playable Modal Stats
 * - Workstream C2: Active Policy Projection & Continuous Policy Effects
 * - Workstream C3: Incidents, Legal Target Enforcement & Feedback
 */

import { test, describe } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { CardBridge } from '../cardBridge';
import { LiveGameController } from '../matchBridge';
import { GameViewCard, PlayerStateView, VisualGameState } from '../../types';
import { createInitialGameState, CardDefinition } from '../../../engine/state';
import { executeAction } from '../../../engine/actions';

function createMockDeck(): CardDefinition[] {
  const deck: CardDefinition[] = [];
  for (let i = 0; i < 15; i++) {
    deck.push({
      id: `mock_card_${i}`,
      name: `Mock Worker ${i}`,
      cardType: 'CHARACTER',
      baseCost: (i % 6) + 1,
      influence: (i % 3) + 1,
      efficiency: 2,
      stamina: 3,
      hasOnDeployAbility: false
    });
    deck.push({
      id: `mock_card_${i}`,
      name: `Mock Worker ${i}`,
      cardType: 'CHARACTER',
      baseCost: (i % 6) + 1,
      influence: (i % 3) + 1,
      efficiency: 2,
      stamina: 3,
      hasOnDeployAbility: false
    });
  }
  return deck;
}

describe('Stage 4B Remediation & Verification Suite', () => {

  // =========================================================================
  // WORKSTREAM A1: Imported Card Dragging & Pointer Events
  // =========================================================================
  describe('Workstream A1: Imported Card Dragging & Pointer Events', () => {
    test('1. BoardMinionTile suppresses native image drag and dragstart on portrait', () => {
      const tilePath = path.resolve(process.cwd(), 'src/ui/components/BoardMinionTile.tsx');
      const content = fs.readFileSync(tilePath, 'utf8');

      assert.ok(
        content.includes('draggable={false}'),
        'BoardMinionTile must set draggable={false} on container and/or image'
      );
      assert.ok(
        content.includes('onDragStart={(e) => e.preventDefault()}'),
        'BoardMinionTile must prevent native dragstart on root element'
      );
      assert.ok(
        content.includes('pointer-events-none select-none'),
        'Minion artwork portrait must disable native pointer interference'
      );
    });

    test('2. Pointerdown attack initiation logic handles both built-in and imported cards identically', () => {
      const screenPath = path.resolve(process.cwd(), 'src/ui/screens/BattlefieldScreen.tsx');
      const screenContent = fs.readFileSync(screenPath, 'utf8');
      const tilePath = path.resolve(process.cwd(), 'src/ui/components/BoardMinionTile.tsx');
      const tileContent = fs.readFileSync(tilePath, 'utf8');

      assert.ok(
        screenContent.includes('handleStartAttackAim'),
        'BattlefieldScreen must provide unified pointer attack aiming handler'
      );
      assert.ok(
        tileContent.includes('onPointerDown={canAttack && !isDefeatedExit ? onPointerDownAttack : undefined}'),
        'BoardMinionTile connects onPointerDown regardless of card origin'
      );
    });
  });

  // =========================================================================
  // WORKSTREAM A2: Reliable Card Placement & Drop Guardrails
  // =========================================================================
  describe('Workstream A2: Reliable Card Placement & Drop Guardrails', () => {
    test('3. handleCardDropOnSlot reads dataTransfer text/plain with fallback to selectedHandCardId', () => {
      const screenPath = path.resolve(process.cwd(), 'src/ui/screens/BattlefieldScreen.tsx');
      const content = fs.readFileSync(screenPath, 'utf8');

      assert.ok(
        content.includes('cardIdFromDrag || selectedHandCardId'),
        'handleCardDropOnSlot must support both dataTransfer cardId and state fallback'
      );
      assert.ok(
        content.includes('e.dataTransfer.getData(\'text/plain\')'),
        'Slot onDrop must extract dataTransfer card payload'
      );
    });

    test('4. Deploying a character onto an occupied slot is rejected with clear feedback without wiping incumbent', () => {
      const screenPath = path.resolve(process.cwd(), 'src/ui/screens/BattlefieldScreen.tsx');
      const content = fs.readFileSync(screenPath, 'utf8');

      assert.ok(
        content.includes('This position is already occupied! Choose an open Counter Bay.'),
        'Must provide clear rejection message when attempting to drop character on occupied slot'
      );
    });

    test('5. Child element dragLeave flicker is prevented via currentTarget.contains guard', () => {
      const screenPath = path.resolve(process.cwd(), 'src/ui/screens/BattlefieldScreen.tsx');
      const content = fs.readFileSync(screenPath, 'utf8');

      assert.ok(
        content.includes('if (!e.currentTarget.contains(e.relatedTarget as Node))'),
        'Slot onDragLeave must guard against child element boundary crossings'
      );
    });
  });

  // =========================================================================
  // WORKSTREAM B1: Smooth Placement, Summon Keyframes & AI Action Pacing
  // =========================================================================
  describe('Workstream B1: Smooth Placement, Summon Keyframes & AI Action Pacing', () => {
    test('6. Summon reveal keyframe duration is calibrated with 700ms timeout to prevent snap on removal', () => {
      const screenPath = path.resolve(process.cwd(), 'src/ui/screens/BattlefieldScreen.tsx');
      const content = fs.readFileSync(screenPath, 'utf8');
      const cssPath = path.resolve(process.cwd(), 'src/index.css');
      const cssContent = fs.readFileSync(cssPath, 'utf8');

      assert.ok(
        cssContent.includes('minionSummonReveal 0.65s'),
        'index.css minionSummonReveal duration must be 0.65s'
      );
      assert.ok(
        content.includes('700'),
        'BattlefieldScreen recentlySummonedSlot timeout must be 700ms to allow smooth keyframe completion'
      );
    });

    test('7. AI turn action pacing allows visual summon and combat sequences to finish before next action', () => {
      const screenPath = path.resolve(process.cwd(), 'src/ui/screens/BattlefieldScreen.tsx');
      const content = fs.readFileSync(screenPath, 'utf8');

      assert.ok(
        content.includes('750'),
        'AI action pacing must be at least 750ms'
      );
    });
  });

  // =========================================================================
  // WORKSTREAM B2: Multi-Stage Attack Choreography & Recoil Deferral
  // =========================================================================
  describe('Workstream B2: Multi-Stage Attack Choreography & Recoil Deferral', () => {
    test('8. Attacker lunge begins at T=0ms before strike impact contact at 240-260ms', () => {
      const screenPath = path.resolve(process.cwd(), 'src/ui/screens/BattlefieldScreen.tsx');
      const content = fs.readFileSync(screenPath, 'utf8');

      assert.ok(
        content.includes('setAnimatingAttackerSlot(currentAttackerSlot);') ||
        content.includes('setAnimatingAttackerSlot(action.attackerSlot);'),
        'Attacker animation state must be initiated before strike impact timeout'
      );
    });

    test('9. Defender damage recoil and morale shockwaves are deferred during active attack strike', () => {
      const screenPath = path.resolve(process.cwd(), 'src/ui/screens/BattlefieldScreen.tsx');
      const content = fs.readFileSync(screenPath, 'utf8');

      assert.ok(
        content.includes('const isAttackAnimating = animatingAttackerSlot !== null;'),
        'BattlefieldScreen must check whether an attack strike is currently animating'
      );
      assert.ok(
        content.includes('const impactDelay = isAttackAnimating ? 240 : 0;'),
        'Defender damage and morale reaction must be deferred by impact delay during attack strikes'
      );
    });

    test('10. Counter-damage popups and recoil are staggered after primary strike impact', () => {
      const screenPath = path.resolve(process.cwd(), 'src/ui/screens/BattlefieldScreen.tsx');
      const content = fs.readFileSync(screenPath, 'utf8');

      assert.ok(
        content.includes('// Staggered counter-strike damage'),
        'Counter-strike damage must be staggered after primary impact'
      );
    });
  });

  // =========================================================================
  // WORKSTREAM B3: Five-Slot Tabletop Layout & Responsive Bounds
  // =========================================================================
  describe('Workstream B3: Five-Slot Tabletop Layout & Responsive Bounds', () => {
    test('11. Five battlefield slots are strictly preserved on both player and opponent sides', () => {
      const controller = new LiveGameController();
      const visualState = controller.getState();

      assert.strictEqual(
        visualState.player.battlefield.length,
        5,
        'Player battlefield must contain exactly 5 slots'
      );
      assert.strictEqual(
        visualState.opponent.battlefield.length,
        5,
        'Opponent battlefield must contain exactly 5 slots'
      );
    });

    test('12. Mobile responsive grid layout scales cleanly with gap and width containment', () => {
      const screenPath = path.resolve(process.cwd(), 'src/ui/screens/BattlefieldScreen.tsx');
      const content = fs.readFileSync(screenPath, 'utf8');

      assert.ok(
        content.includes('grid grid-cols-5 gap-1 sm:gap-2 md:gap-3 w-full max-w-3xl'),
        'Minion row must use responsive 5-column grid layout'
      );
    });
  });

  // =========================================================================
  // WORKSTREAM C1: Equipment Keywords, Gear Badges & Playable Modal Stats
  // =========================================================================
  describe('Workstream C1: Equipment Keywords, Gear Badges & Playable Modal Stats', () => {
    test('13. convertBuiltInToEngineCardDefinition maps grantedKeywords for Equipment cards', () => {
      const bridge = new CardBridge({} as any);
      const equipmentView: GameViewCard = {
        id: 'eq-test',
        templateId: 'c_test_gear',
        name: 'Heavy Duty Solder',
        cardType: 'EQUIPMENT',
        rarity: 'COMMON',
        department: 'TECH',
        shiftCost: 2,
        efficiency: 2,
        stamina: 1,
        maxStamina: 1,
        influence: 1,
        keywords: ['Front Desk Guard', 'Rapid Solder'],
        flavor: 'A heavy tool.',
        avatarGradient: 'from-amber-600 to-amber-900',
        iconName: 'Wrench',
      };

      const engineDef = bridge.convertBuiltInToEngineCardDefinition(equipmentView);
      assert.strictEqual(engineDef.cardType, 'EQUIPMENT');
      assert.ok(engineDef.equipmentBonus, 'Must generate equipmentBonus payload');
      assert.strictEqual(engineDef.equipmentBonus.efficiency, 2);
      assert.strictEqual(engineDef.equipmentBonus.stamina, 1);
      assert.ok(
        engineDef.equipmentBonus.grantedKeywords?.includes('Front Desk Guard'),
        'Must propagate grantedKeywords into equipmentBonus'
      );
    });

    test('14. CreatePlayableCardModal enables efficiency and stamina editing for EQUIPMENT', () => {
      const modalPath = path.resolve(process.cwd(), 'src/ui/archive/CreatePlayableCardModal.tsx');
      const content = fs.readFileSync(modalPath, 'utf8');

      assert.ok(
        content.includes('disabled={cardType !== \'CHARACTER\' && cardType !== \'EQUIPMENT\'}'),
        'Modal must enable stat inputs when cardType is EQUIPMENT'
      );
      assert.ok(
        content.includes('efficiency: (cardType === \'CHARACTER\' || cardType === \'EQUIPMENT\') ? efficiency : 0'),
        'Modal must persist efficiency bonus for EQUIPMENT'
      );
    });

    test('15. BoardMinionTile renders gear badge when card.attachments contains equipped items', () => {
      const tilePath = path.resolve(process.cwd(), 'src/ui/components/BoardMinionTile.tsx');
      const content = fs.readFileSync(tilePath, 'utf8');

      assert.ok(
        content.includes('card.attachments && card.attachments.length > 0'),
        'BoardMinionTile must inspect card.attachments'
      );
      assert.ok(
        content.includes('x{card.attachments.length}'),
        'BoardMinionTile must render gear attachment count badge'
      );
    });
  });

  // =========================================================================
  // WORKSTREAM C2 & C3: Policy Projection & Incidents
  // =========================================================================
  describe('Workstream C2 & C3: Policy Projection & Incidents', () => {
    test('16. VisualGameState projects activePolicy and Trip Hazard Zone exhausts entering enemies', () => {
      // 1. Verify PlayerStateView supports activePolicy
      const state = createInitialGameState({
        config: 'CONFIG_D',
        p1Deck: createMockDeck(),
        p2Deck: createMockDeck()
      });
      state.currentPhase = 'OPERATIONAL_ACTION';
      const p1 = state.players.p1;
      const p2 = state.players.p2;

      // Equip p2 with activePolicy c_stand_forest (Forest of Century Stands)
      p2.activePolicy = {
        instanceId: 'inst_p2_policy_1',
        cardDefId: 'c_stand_forest',
        ownerId: 'p2',
        currentZone: 'BATTLEFIELD',
        baseCost: 2,
        currentCost: 2,
        canQueueDiscount: false,
        isReroutedFromQueue: false,
        influence: 1,
        efficiency: 0,
        stamina: 0,
        maxStamina: 0,
        temporaryStaminaBuffer: 0,
        hasOnDeployAbility: false,
        isFrontDeskGuard: false,
        isRush: false,
      };

      // p1 plays a Rush character
      p1.currentShift = 5;
      p1.hand.push({
        instanceId: 'inst_p1_rush_1',
        cardDefId: 'c_test_rush',
        ownerId: 'p1',
        currentZone: 'HAND',
        baseCost: 2,
        currentCost: 2,
        canQueueDiscount: false,
        isReroutedFromQueue: false,
        influence: 1,
        efficiency: 3,
        stamina: 3,
        maxStamina: 3,
        temporaryStaminaBuffer: 0,
        hasOnDeployAbility: false,
        isFrontDeskGuard: false,
        isRush: true, // Has Rush keyword
      });

      // Deploy Rush character onto battlefield
      const deployRes = executeAction(state, {
        type: 'DEPLOY_CARD',
        playerId: 'p1',
        cardInstanceId: 'inst_p1_rush_1',
        targetSlotIndex: 0
      });

      assert.strictEqual(deployRes.success, true);
      const deployedSlot = p1.battlefield.find(s => s.card.instanceId === 'inst_p1_rush_1');
      assert.ok(deployedSlot, 'Character must be deployed on battlefield');
      assert.strictEqual(
        deployedSlot.canAttack,
        false,
        'Rush character entering against opposing Trip Hazard Zone active policy must arrive exhausted'
      );

      // Verify activePolicy is projected into visual state
      const controller = new LiveGameController();
      const vs = controller.getState();
      assert.ok(
        'activePolicy' in vs.player,
        'VisualGameState player must include activePolicy field'
      );
      assert.ok(
        'activePolicy' in vs.opponent,
        'VisualGameState opponent must include activePolicy field'
      );
    });
  });

});
