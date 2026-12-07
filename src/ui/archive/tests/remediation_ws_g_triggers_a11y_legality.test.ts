/**
 * BOOKING WARS — Workstream G Regression Tests
 * Ability-Trigger Visual Cues, Reduced Motion Overrides, Keyboard A11y & Engine Target Legality
 */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import ReactDOMServer from 'react-dom/server';
import 'fake-indexeddb/auto';

import { createInitialGameState, instantiateCard, lookupCardDefinition } from '../../../engine/state';
import { CANONICAL_ABILITY_CATALOG } from '../../../engine/abilities';
import {
  convertEngineToVisualState,
  createStandardComplianceRoster,
  LiveGameController,
} from '../matchBridge';
import { ArchiveStorage } from '../storage';
import { CardArtworkManager } from '../cardArtworkManager';
import { CardCompatibilityValidator } from '../cardCompatibilityValidator';
import { CardBridge } from '../cardBridge';
import { BoardMinionTile } from '../../components/BoardMinionTile';
import { HeroPortrait } from '../../components/HeroPortrait';
import { BattlefieldScreen } from '../../screens/BattlefieldScreen';
import { GameViewCard } from '../../types';

describe('Workstream G — Trigger Cues, Reduced Motion, Keyboard A11y & Engine Target Legality', () => {
  test('G1. convertEngineToVisualState computes unplayableHandCardIds via engine legality and BattlefieldScreen has no hardcoded ability strings', () => {
    const storage = new ArchiveStorage();
    const artwork = new CardArtworkManager(storage);
    const validator = new CardCompatibilityValidator(storage);
    const bridge = new CardBridge(storage, artwork, validator);

    const p1Deck = createStandardComplianceRoster(bridge);
    const p2Deck = createStandardComplianceRoster(bridge);
    const engineState = createInitialGameState({
      matchId: 'ws-g-legality',
      config: 'CONFIG_D',
      p1Deck,
      p2Deck,
      prngSeed: 42,
      shuffleDecks: false,
    });
    engineState.currentPhase = 'OPERATIONAL_ACTION';

    // Put an Equipment card + a targeted Incident (Gear Return) into P1 hand with empty boards
    const eqCard = instantiateCard(lookupCardDefinition('bw-s1-010', engineState)!, 'p1', 'HAND');
    const targetedIncident = instantiateCard(lookupCardDefinition('bw-s1-018', engineState)!, 'p1', 'HAND');
    targetedIncident.abilities = [CANONICAL_ABILITY_CATALOG.ABILITY_WORKAROUND];
    engineState.players.p1.battlefield = [];
    engineState.players.p2.battlefield = [];
    engineState.players.p1.hand = [eqCard, targetedIncident];

    const emptyView = convertEngineToVisualState(engineState, artwork, bridge);
    assert.ok(emptyView.unplayableHandCardIds?.includes(eqCard.instanceId), 'Equipment must be marked unplayable with 0 friendly hosts');
    assert.ok(emptyView.unplayableHandCardIds?.includes(targetedIncident.instanceId), 'Gear Return incident must be marked unplayable with 0 enemy equipment');

    // Add a friendly character (with 0 attachments) and an enemy character WITH equipment
    const hostChar = instantiateCard(lookupCardDefinition('bw-s1-006', engineState)!, 'p1', 'BATTLEFIELD');
    hostChar.attachments = [];
    engineState.players.p1.battlefield = [{ slotId: 'slot_0', card: hostChar, canAttack: true, enteredTurn: 1 }];

    const enemyChar = instantiateCard(lookupCardDefinition('bw-s1-006', engineState)!, 'p2', 'BATTLEFIELD');
    const enemyEq = instantiateCard(lookupCardDefinition('bw-s1-010', engineState)!, 'p2', 'BATTLEFIELD');
    enemyChar.attachments = [enemyEq];
    engineState.players.p2.battlefield = [{ slotId: 'slot_0', card: enemyChar, canAttack: true, enteredTurn: 1 }];

    const readyView = convertEngineToVisualState(engineState, artwork, bridge);
    assert.strictEqual(readyView.unplayableHandCardIds?.includes(eqCard.instanceId), false, 'Equipment becomes playable when friendly host exists');
    assert.strictEqual(readyView.unplayableHandCardIds?.includes(targetedIncident.instanceId), false, 'Gear Return becomes playable when enemy equipment exists');

    // Confirm BattlefieldScreen.tsx removed hardcoded lowercase ability strings in unplayableHandCardIds
    const bfSource = fs.readFileSync(path.resolve(process.cwd(), 'src/ui/screens/BattlefieldScreen.tsx'), 'utf-8');
    assert.strictEqual(bfSource.includes("ab === 'red bull'"), false);
    assert.strictEqual(bfSource.includes("ab === 'fader corroder'"), false);
    assert.ok(bfSource.includes('state.unplayableHandCardIds'));
  });

  test('G2. convertEngineToVisualState extracts genuine non-fizzle ability triggers and skips fizzles', () => {
    const storage = new ArchiveStorage();
    const artwork = new CardArtworkManager(storage);
    const validator = new CardCompatibilityValidator(storage);
    const bridge = new CardBridge(storage, artwork, validator);

    const engineState = createInitialGameState({
      matchId: 'ws-g-triggers',
      config: 'CONFIG_D',
      p1Deck: createStandardComplianceRoster(bridge),
      p2Deck: createStandardComplianceRoster(bridge),
      prngSeed: 7,
      shuffleDecks: false,
    });
    const hostChar = instantiateCard(lookupCardDefinition('bw-s1-006', engineState)!, 'p1', 'BATTLEFIELD');
    engineState.players.p1.battlefield = [{ slotId: 'slot_0', card: hostChar, canAttack: true, enteredTurn: 1 }];

    engineState.historyLog.push(
      'Ability [Shift Help] fizzled: target is no longer legal.',
      'Ability [Doodle Regen] skipped: bw-s1-006 took damage last turn.',
      `Ability [Shift Help] granted +1 temporary Shift Hour(s).`,
      `Successful scan (Divine Lanyard) absorbed all incoming damage to ${hostChar.cardDefId}!`
    );

    const view = convertEngineToVisualState(engineState, artwork, bridge);
    const triggers = view.recentAbilityTriggers || [];
    assert.strictEqual(triggers.length, 2, 'Fizzled and skipped triggers must be excluded');
    assert.strictEqual(triggers[0].abilityName, 'Shift Help');
    assert.strictEqual(triggers[1].abilityName, 'Divine Lanyard');
    assert.strictEqual(triggers[1].slotIndex, 0);
    assert.strictEqual(triggers[1].instanceId, hostChar.instanceId);
  });

  test('G3. Trigger cue UI, keyboard a11y attributes, and reduced-motion Tailwind overrides render properly', () => {
    const storage = new ArchiveStorage();
    const artwork = new CardArtworkManager(storage);
    const validator = new CardCompatibilityValidator(storage);
    const bridge = new CardBridge(storage, artwork, validator);
    const controller = new LiveGameController(bridge, storage, artwork);
    const viewState = controller.getState();

    const sampleCard: GameViewCard = {
      ...viewState.player.hand[0]!,
      cardType: 'CHARACTER',
      rarity: 'COMMON',
    };

    const cueHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(BoardMinionTile, {
        card: sampleCard,
        abilityTriggerCue: { id: 'trig-1', abilityName: 'Shift Help' },
        onClick: () => {},
      })
    );
    assert.ok(cueHtml.includes('data-testid="ability-trigger-cue"'));
    assert.ok(cueHtml.includes('anim-ability-trigger-cue'));
    assert.ok(cueHtml.includes('pointer-events-none'));
    assert.ok(cueHtml.includes('Shift Help'));
    assert.ok(cueHtml.includes('role="button"'));
    assert.ok(cueHtml.includes('tabindex="0"'));

    const heroHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(HeroPortrait, {
        player: viewState.opponent,
        isOpponent: true,
        canBeDirectlyAttacked: true,
        onDirectAttack: () => {},
      })
    );
    assert.ok(heroHtml.includes('role="button"'));
    assert.ok(heroHtml.includes('tabindex="0"'));

    const bfHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(BattlefieldScreen, {
        state: {
          ...viewState,
          player: { ...viewState.player, activePolicy: { ...sampleCard, cardType: 'POLICY', name: 'Test Policy' } },
          opponent: { ...viewState.opponent, activePolicy: { ...sampleCard, cardType: 'POLICY', name: 'Opp Policy' } },
        },
        onAdvancePhase: () => {},
        onPlayCard: () => true,
        onExecuteAttack: () => true,
        onExpediteTicket: () => {},
        onResetDemo: () => {},
        onDirectStrike: () => true,
      })
    );
    assert.ok(bfHtml.includes('aria-label="Inspect active policy Test Policy"'));
    assert.ok(bfHtml.includes('aria-label="Inspect opponent active policy Opp Policy"'));

    const css = fs.readFileSync(path.resolve(process.cwd(), 'src/index.css'), 'utf-8');
    const reducedBlock = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)'), css.indexOf('@keyframes abilityTriggerCueRise'));
    assert.ok(reducedBlock.includes('.anim-ability-trigger-cue'));
    assert.ok(reducedBlock.includes('.animate-pulse'));
    assert.ok(reducedBlock.includes('.animate-bounce'));
    assert.ok(reducedBlock.includes('.animate-ping'));
    assert.ok(reducedBlock.includes('.animate-spin'));
  });
});
