import { test, describe } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import ReactDOMServer from 'react-dom/server';
import 'fake-indexeddb/auto';
import { BattlefieldScreen } from '../../screens/BattlefieldScreen';
import { BoardMinionTile } from '../../components/BoardMinionTile';
import { LiveGameController } from '../matchBridge';
import { CardBridge } from '../cardBridge';
import { ArchiveStorage } from '../storage';
import { CardArtworkManager } from '../cardArtworkManager';
import { CardCompatibilityValidator } from '../cardCompatibilityValidator';
import { GameViewCard } from '../../types';

function makeViewState() {
  const storage = new ArchiveStorage();
  const artwork = new CardArtworkManager(storage);
  const validator = new CardCompatibilityValidator(storage);
  const bridge = new CardBridge(storage, artwork, validator);
  const controller = new LiveGameController(bridge, storage, artwork);
  const viewState = controller.getState();
  return {
    ...viewState,
    activePlayerSide: 'PLAYER' as const,
    activePhase: 'OPERATIONAL_ACTION' as const,
    player: { ...viewState.player, shiftAvailable: 4, hasUsedDirectStrikeThisTurn: false },
  };
}

describe('Work Package E — 2D Gameplay & Direct Strike Animations', () => {
  test('E1. CSS defines 2D Direct Strike & Equipment forge keyframes with prefers-reduced-motion guards', () => {
    const cssPath = path.resolve(process.cwd(), 'src/index.css');
    const css = fs.readFileSync(cssPath, 'utf-8');
    assert.ok(css.includes('@keyframes directStrikeBoltPlayer'));
    assert.ok(css.includes('@keyframes directStrikeBoltOpp'));
    assert.ok(css.includes('@keyframes equipAttachPulse'));
    assert.ok(css.includes('.anim-direct-strike-bolt-player'));
    assert.ok(css.includes('.anim-direct-strike-bolt-opp'));
    assert.ok(css.includes('.anim-equip-attach-pulse'));

    const reducedIdx = css.indexOf('@media (prefers-reduced-motion: reduce)');
    assert.ok(reducedIdx !== -1);
    const reducedBlock = css.slice(reducedIdx, reducedIdx + 3500);
    assert.ok(reducedBlock.includes('.anim-direct-strike-bolt-player'));
    assert.ok(reducedBlock.includes('.anim-direct-strike-bolt-opp'));
    assert.ok(reducedBlock.includes('.anim-equip-attach-pulse'));
  });

  test('E2. BoardMinionTile renders equipment attachment pulse only when isEquipping is true', () => {
    const sampleCard: GameViewCard = {
      ...makeViewState().player.hand[0]!,
      cardType: 'CHARACTER',
      rarity: 'COMMON',
    };

    const idleHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(BoardMinionTile, { card: sampleCard, isEquipping: false })
    );
    assert.strictEqual(idleHtml.includes('data-testid="minion-equip-pulse"'), false);

    const equipHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(BoardMinionTile, { card: sampleCard, isEquipping: true })
    );
    assert.strictEqual(equipHtml.includes('data-testid="minion-equip-pulse"'), true);
    assert.strictEqual(equipHtml.includes('anim-equip-attach-pulse'), true);
    assert.strictEqual(equipHtml.includes('pointer-events-none'), true);
  });

  test('E3. BattlefieldScreen 2D mode renders zero WebGL canvases and wires Direct Strike & AI Policy/Incident visuals safely', () => {
    const state = makeViewState();
    const html = ReactDOMServer.renderToStaticMarkup(
      React.createElement(BattlefieldScreen, {
        state,
        onAdvancePhase: () => {},
        onPlayCard: () => true,
        onExecuteAttack: () => true,
        onExpediteTicket: () => {},
        onResetDemo: () => {},
        onDirectStrike: () => true,
      })
    );
    assert.strictEqual(html.includes('<canvas'), false, '2D BattlefieldScreen must not render WebGL canvases');
    assert.strictEqual(html.includes('data-testid="direct-strike-button"'), true);

    const bfSource = fs.readFileSync(path.resolve(process.cwd(), 'src/ui/screens/BattlefieldScreen.tsx'), 'utf-8');
    assert.ok(bfSource.includes("if (dsOk !== false) {\n                      triggerDirectStrikeVisual('PLAYER');"));
    assert.ok(bfSource.includes("if (dsOk !== false) {\n              triggerDirectStrikeVisual('OPPONENT');"));
    assert.ok(bfSource.includes('data-testid="direct-strike-projectile"'));
  });
});
