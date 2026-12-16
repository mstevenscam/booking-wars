/**
 * BOOKING WARS — Client Multiplayer Perspective, Controller & UI Guard Tests
 */

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import 'fake-indexeddb/auto';
import React from 'react';
import ReactDOMServer from 'react-dom/server';

import { createInitialGameState, instantiateCard } from '../../../engine/state';
import { convertEngineToVisualState } from '../matchBridge';
import { createDefaultStarterDeck } from '../savedDeckService';
import { validateMultiplayerDeck } from '../../../../worker/src/catalog';
import { redactGameStateForPlayer } from '../../../../worker/src/redaction';
import {
  RemoteMatchController,
  type WebSocketLike,
} from '../../multiplayer/multiplayerClient';
import { validateOnlineCheckIn } from '../../multiplayer/config';
import {
  createWaitingFlipBoard,
  evaluateWaitingFlipSelection,
  WaitingCardFlipGame,
} from '../../components/multiplayer/WaitingCardFlipGame';
import {
  buildPrizePreviewPool,
  buildSlotSpinPoolFromDeck,
  evaluateSlotReels,
  getSlotSpinPool,
  rollSlotSpin,
  WaitingSlotSpinGame,
} from '../../components/multiplayer/WaitingSlotSpinGame';
import { OperatorProfileModal } from '../../components/multiplayer/OperatorProfileModal';
import {
  deduplicateLobbySavedDecks,
  MultiplayerLobbyScreen,
} from '../../screens/MultiplayerLobbyScreen';
import type { SlotPrizePoolCard } from '../../../../worker/src/protocol';
import { shouldScheduleLocalAIAction } from '../../screens/BattlefieldScreen';

function makeStarterEngineDeck() {
  const starter = createDefaultStarterDeck();
  const res = validateMultiplayerDeck({
    deckId: starter.id,
    deckName: starter.name,
    cards: starter.cards.map((c) => ({ cardId: c.cardId, quantity: c.quantity })),
  });
  assert.equal(res.valid, true);
  return res.cardDefinitions;
}

describe('Client Multiplayer Perspective & Remote Controller', () => {
  test('1. convertEngineToVisualState flips player/opponent perspective cleanly for p2', () => {
    const deck = makeStarterEngineDeck();
    const state = createInitialGameState({
      matchId: 'mp-persp-1',
      config: 'CONFIG_D',
      p1Deck: deck,
      p2Deck: deck,
      prngSeed: 777,
      shuffleDecks: false,
    });

    // Put a distinct unit on p1 and p2 battlefields
    const p1Def = deck.find((d) => d.cardType === 'CHARACTER' && !d.isSupervisor)!;
    const p2Def = deck.find((d) => d.cardType === 'CHARACTER' && !d.isSupervisor && d.id !== p1Def.id)!;

    const p1Unit = instantiateCard(p1Def, 'p1', 'BATTLEFIELD');
    const p2Unit = instantiateCard(p2Def, 'p2', 'BATTLEFIELD');
    state.players.p1.battlefield.push({ slotId: 'slot_0', card: p1Unit, canAttack: true, enteredTurn: 1 });
    state.players.p2.battlefield.push({ slotId: 'slot_1', card: p2Unit, canAttack: true, enteredTurn: 1 });
    state.players.p2.morale = 18;
    state.players.p2.playerHealth = 18;
    state.activePlayerId = 'p2';

    const redactedForP2 = redactGameStateForPlayer(state, 'p2');

    const visualP2 = convertEngineToVisualState(
      redactedForP2,
      undefined,
      undefined,
      undefined,
      'RENTAL_CENTRE',
      {
        localPlayerId: 'p2',
        localPlayerName: 'Bob',
        opponentPlayerName: 'Alice',
        localSupervisorCardId: 'bw-s1-001',
        opponentSupervisorCardId: 'bw-s1-001',
      }
    );

    assert.equal(visualP2.activePlayerSide, 'PLAYER');
    assert.equal(visualP2.player.name, 'Bob');
    assert.equal(visualP2.opponent.name, 'Alice');
    assert.equal(visualP2.player.morale, 18);
    assert.equal(visualP2.opponent.morale, 30);
    // P2 has 5 real cards in hand; P1's 4 hand cards are redacted placeholders
    assert.equal(visualP2.player.hand.length, 5);
    assert.ok(visualP2.player.hand.every((c) => c.templateId !== 'hidden_card'));
    assert.equal(visualP2.opponent.hand.length, 4);
    assert.ok(visualP2.opponent.hand.every((c) => c.templateId === 'hidden_card'));
    // Battlefield slots flipped so p2Unit is on PLAYER side slot 1, p1Unit is on OPPONENT side slot 0
    assert.equal(visualP2.player.battlefield[1]?.character?.id, p2Unit.instanceId);
    assert.equal(visualP2.opponent.battlefield[0]?.character?.id, p1Unit.instanceId);
  });

  test('2. convertEngineToVisualState maps pendingDecision ownerSide and eligibleSlots relative to p2', () => {
    const deck = makeStarterEngineDeck();
    const state = createInitialGameState({
      matchId: 'mp-persp-dec',
      config: 'CONFIG_D',
      p1Deck: deck,
      p2Deck: deck,
      prngSeed: 888,
      shuffleDecks: false,
    });
    const unitDef = deck.find((d) => d.cardType === 'CHARACTER' && !d.isSupervisor)!;
    const p1Unit = instantiateCard(unitDef, 'p1', 'BATTLEFIELD');
    state.players.p1.battlefield.push({ slotId: 'slot_2', card: p1Unit, canAttack: true, enteredTurn: 1 });

    state.pendingDecision = {
      type: 'ABILITY_TARGET_SELECTION',
      playerId: 'p2',
      sourceInstanceId: 'inst_src',
      sourceCardName: 'Pin Lockout',
      abilityId: 'ABILITY_PIN_LOCKOUT',
      effectType: 'DAMAGE',
      value: 1,
      targetFilter: 'ANY_ENEMY_CHARACTER',
      allowedTargets: [
        {
          target: { type: 'CHARACTER', characterInstanceId: p1Unit.instanceId },
          label: p1Unit.cardDefId,
          isFriendly: false,
        },
      ],
    };

    const visualP2 = convertEngineToVisualState(state, undefined, undefined, undefined, 'FILM_STUDIO', {
      localPlayerId: 'p2',
    });
    assert.equal(visualP2.pendingDecision?.ownerSide, 'PLAYER');
    assert.deepEqual(visualP2.pendingDecision?.eligibleSlots, [
      { side: 'OPPONENT', slotIndex: 2, instanceId: p1Unit.instanceId },
    ]);
  });

  test('3. RemoteMatchController maps p2 attacks and supervisor pending decisions accurately over WebSocket', () => {
    const sentMessages: any[] = [];
    const mockSocket: WebSocketLike = {
      readyState: 1,
      send: (data: string) => sentMessages.push(JSON.parse(data)),
      close: () => {},
      onopen: null,
      onmessage: null,
      onerror: null,
      onclose: null,
    };

    const controller = new RemoteMatchController(() => mockSocket);
    controller.connect({
      serverUrl: 'wss://example.workers.dev',
      matchId: 'mp-ctrl-1',
      playerId: 'p2',
      playerToken: 'tok-p2',
    });

    const deck = makeStarterEngineDeck();
    const state = createInitialGameState({
      matchId: 'mp-ctrl-1',
      config: 'CONFIG_D',
      p1Deck: deck,
      p2Deck: deck,
      prngSeed: 999,
      shuffleDecks: false,
    });
    const unitDef = deck.find((d) => d.cardType === 'CHARACTER' && !d.isSupervisor)!;
    const p1Unit = instantiateCard(unitDef, 'p1', 'BATTLEFIELD');
    const p2Unit = instantiateCard(unitDef, 'p2', 'BATTLEFIELD');
    state.players.p1.battlefield.push({ slotId: 'slot_0', card: p1Unit, canAttack: true, enteredTurn: 1 });
    state.players.p2.battlefield.push({ slotId: 'slot_1', card: p2Unit, canAttack: true, enteredTurn: 1 });
    state.activePlayerId = 'p2';
    state.currentPhase = 'OPERATIONAL_ACTION';

    controller.applyServerPayload({
      matchId: 'mp-ctrl-1',
      gameState: redactGameStateForPlayer(state, 'p2'),
      localPlayerId: 'p2',
      localPlayerName: 'Bob',
      opponentPlayerName: 'Alice',
      localSupervisorCardId: 'bw-s1-001',
      opponentSupervisorCardId: 'bw-s1-001',
      battlefieldTheme: 'FILM_STUDIO',
      turnDeadlineAt: Date.now() + 90_000,
      opponentConnected: true,
      opponentReconnectDeadlineAt: null,
      rematchRequestedBy: [],
      finishReason: null,
      serverTime: Date.now(),
    });

    // Attacking opposing unit at slot 0 from p2 slot 1 targets p1Unit
    const okUnitAtk = controller.executeAttack(1, 0);
    assert.equal(okUnitAtk, true);
    const unitAtkMsg = sentMessages.pop();
    assert.equal(unitAtkMsg.type, 'ENGINE_ACTION');
    assert.equal(unitAtkMsg.payload.action.type, 'DECLARE_ATTACK');
    assert.equal(unitAtkMsg.payload.action.attackerInstanceId, p2Unit.instanceId);
    assert.deepEqual(unitAtkMsg.payload.action.target, {
      type: 'CHARACTER',
      characterInstanceId: p1Unit.instanceId,
    });

    // Attacking opposing supervisor targets p1
    const okSupAtk = controller.executeAttack(1, 'SUPERVISOR');
    assert.equal(okSupAtk, true);
    const supAtkMsg = sentMessages.pop();
    assert.deepEqual(supAtkMsg.payload.action.target, {
      type: 'MORALE',
      targetPlayerId: 'p1',
    });

    // Resolving OPPONENT_SUPERVISOR pending decision when playing as p2 resolves to p1
    state.pendingDecision = {
      type: 'ABILITY_TARGET_SELECTION',
      playerId: 'p2',
      sourceInstanceId: p2Unit.instanceId,
      sourceCardName: 'Test Card',
      abilityId: 'ABILITY_TEST',
      effectType: 'DAMAGE',
      value: 2,
      targetFilter: 'ENEMY_SUPERVISOR',
      allowedTargets: [
        { target: { type: 'SUPERVISOR', playerId: 'p1' }, label: 'P1', isFriendly: false },
      ],
    };
    controller.applyServerPayload({
      matchId: 'mp-ctrl-1',
      gameState: redactGameStateForPlayer(state, 'p2'),
      localPlayerId: 'p2',
      localPlayerName: 'Bob',
      opponentPlayerName: 'Alice',
      battlefieldTheme: 'FILM_STUDIO',
      turnDeadlineAt: Date.now() + 90_000,
      opponentConnected: true,
      opponentReconnectDeadlineAt: null,
      rematchRequestedBy: [],
      finishReason: null,
      serverTime: Date.now(),
    });

    const okDec = controller.resolvePendingDecision('OPPONENT_SUPERVISOR');
    assert.equal(okDec, true);
    const decMsg = sentMessages.pop();
    assert.deepEqual(decMsg.payload.action.target, { type: 'SUPERVISOR', playerId: 'p1' });
  });

  test('4. shouldScheduleLocalAIAction strictly suppresses local AI execution in multiplayer matches', () => {
    assert.equal(
      shouldScheduleLocalAIAction({
        isMultiplayer: true,
        activePlayerSide: 'OPPONENT',
        hasResolveAIDecision: true,
        isMatchFinished: false,
        isExecutingAIAction: false,
      }),
      false
    );

    assert.equal(
      shouldScheduleLocalAIAction({
        isMultiplayer: false,
        activePlayerSide: 'OPPONENT',
        hasResolveAIDecision: true,
        isMatchFinished: false,
        isExecutingAIAction: false,
      }),
      true
    );
  });

  test('5. RemoteMatchController ignores raw pong heartbeat frames cleanly without altering state or errors', () => {
    const mockSocket: WebSocketLike = {
      readyState: 1,
      send: () => {},
      close: () => {},
      onopen: null,
      onmessage: null,
      onerror: null,
      onclose: null,
    };

    const controller = new RemoteMatchController(() => mockSocket);
    controller.connect({
      serverUrl: 'wss://example.workers.dev',
      matchId: 'mp-pong-1',
      playerId: 'p1',
      playerToken: 'tok-p1',
    });

    const beforeState = controller.getState();
    const beforeStatus = controller.getConnectionStatus();
    mockSocket.onmessage?.({ data: 'pong' });

    assert.equal(controller.getState(), beforeState);
    assert.equal(controller.getConnectionStatus().lastRejectedReason, beforeStatus.lastRejectedReason);
    assert.equal(controller.getConnectionStatus().lastRejectedReason, null);
    controller.disconnect();
  });

  test('6. validateOnlineCheckIn enforces display name and valid deck before entering lobby', () => {
    assert.equal(validateOnlineCheckIn({ displayName: '', hasValidDeck: true }).canEnter, false);
    assert.equal(validateOnlineCheckIn({ displayName: '   ', hasValidDeck: true }).canEnter, false);
    assert.equal(validateOnlineCheckIn({ displayName: 'A', hasValidDeck: true }).canEnter, false);
    assert.equal(validateOnlineCheckIn({ displayName: 'Alice', hasValidDeck: false }).canEnter, false);

    const ok = validateOnlineCheckIn({ displayName: '  Alice  ', hasValidDeck: true });
    assert.equal(ok.canEnter, true);
    assert.equal(ok.reason, null);
  });

  test('7. WaitingCardFlipGame board creates 3 pairs and evaluates match/mismatch transitions accurately', () => {
    const board = createWaitingFlipBoard(12345);
    assert.equal(board.length, 6);

    const counts = new Map<string, number>();
    for (const tile of board) {
      counts.set(tile.cardId, (counts.get(tile.cardId) || 0) + 1);
      assert.ok(tile.imageUrl.length > 0);
      assert.equal(tile.flipped, false);
      assert.equal(tile.matched, false);
    }
    assert.equal(counts.size, 3);
    for (const qty of counts.values()) {
      assert.equal(qty, 2);
    }

    // Mismatch keeps both unmatched & flipped=false
    const first = board[0];
    const diff = board.find((t) => t.cardId !== first.cardId)!;
    const mismatchRes = evaluateWaitingFlipSelection(board, first.tileId, diff.tileId);
    assert.equal(mismatchRes.matched, false);
    assert.equal(mismatchRes.allMatched, false);
    assert.equal(mismatchRes.nextTiles.every((t) => !t.matched && !t.flipped), true);

    // Match all 3 pairs sequentially
    let current = board;
    const cardIds = Array.from(counts.keys());
    cardIds.forEach((cid, idx) => {
      const pair = current.filter((t) => t.cardId === cid);
      const res = evaluateWaitingFlipSelection(current, pair[0].tileId, pair[1].tileId);
      assert.equal(res.matched, true);
      assert.equal(res.allMatched, idx === cardIds.length - 1);
      current = res.nextTiles;
    });
  });

  test('8. WaitingSlotSpinGame evaluates 3-of-a-kind jackpot, 2-of-a-kind pair, and no-match outcomes cleanly', () => {
    const pool = getSlotSpinPool();
    assert.ok(pool.length >= 3);

    const jackpot = evaluateSlotReels([pool[0], pool[0], pool[0]]);
    assert.equal(jackpot.matchType, 'JACKPOT_3');
    assert.equal(jackpot.pointsAwarded, 10);
    assert.equal(jackpot.matchedCardId, pool[0].cardId);

    const pair = evaluateSlotReels([pool[0], pool[1], pool[0]]);
    assert.equal(pair.matchType, 'PAIR_2');
    assert.equal(pair.pointsAwarded, 2);
    assert.equal(pair.matchedCardId, pool[0].cardId);

    const miss = evaluateSlotReels([pool[0], pool[1], pool[2]]);
    assert.equal(miss.matchType, 'NONE');
    assert.equal(miss.pointsAwarded, 0);

    const rolled = rollSlotSpin(42);
    assert.equal(rolled.reels.length, 3);
  });

  test('9. buildSlotSpinPoolFromDeck resolves cards from the player deck and rollSlotSpin draws from it', () => {
    const starterDeck = createDefaultStarterDeck();
    const deckPool = buildSlotSpinPoolFromDeck(starterDeck.cards);
    assert.ok(deckPool.length >= 3);
    assert.ok(deckPool.length <= 8);

    const starterIds = new Set(starterDeck.cards.map((c) => c.cardId));
    for (const card of deckPool) {
      assert.ok(starterIds.has(card.cardId), `Expected ${card.cardId} to come from starter deck`);
      assert.ok(card.imageUrl.length > 0);
    }

    const rolled = rollSlotSpin(77, deckPool);
    const poolIds = new Set(deckPool.map((c) => c.cardId));
    for (const reelCard of rolled.reels) {
      assert.ok(poolIds.has(reelCard.cardId));
    }

    const fallbackPool = buildSlotSpinPoolFromDeck([]);
    assert.deepEqual(fallbackPool, getSlotSpinPool());
  });

  test('10. Free Play excludes prize cards, Prize Mode includes isNewPrize cards, and UI never leaks a pity meter', () => {
    const starterDeck = createDefaultStarterDeck();
    const deckPool = buildSlotSpinPoolFromDeck(starterDeck.cards);
    const prizeCards: SlotPrizePoolCard[] = [
      {
        playableCardId: 'live-prize-999',
        name: 'Secret Night Rig',
        frontArtUrl: 'https://cdn.example.com/secret-night-rig.webp',
        isSupervisor: false,
        packId: 'pack-locked-1',
        packName: 'Night Shift Vault',
      },
    ];

    // Free Play pool must strictly draw from deckPool and never include prize cards
    assert.equal(
      deckPool.some((c) => c.cardId === 'live-prize-999' || c.isNewPrize === true),
      false
    );
    const freeSpin = rollSlotSpin(101, deckPool);
    assert.equal(
      freeSpin.reels.some((c) => c.cardId === 'live-prize-999' || c.isNewPrize === true),
      false
    );

    // Prize preview pool includes prize cards marked isNewPrize: true alongside deck cards
    const prizePreview = buildPrizePreviewPool(deckPool, prizeCards);
    const prizeEntry = prizePreview.find((c) => c.cardId === 'live-prize-999');
    assert.ok(prizeEntry, 'Prize card must appear in Prize Preview pool');
    assert.equal(prizeEntry.isNewPrize, true);
    assert.equal(prizeEntry.imageUrl, 'https://cdn.example.com/secret-night-rig.webp');
    assert.ok(
      prizePreview.filter((c) => !c.isNewPrize).length === deckPool.length,
      'Deck cards remain in preview pool with isNewPrize=false'
    );

    // SSR check: Free Play (0 tokens) must NOT show prize card or PRIZE MODE or pity meter
    const freeHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(WaitingSlotSpinGame, {
        deckCards: starterDeck.cards,
        isSignedIn: true,
        shiftTokens: 0,
        prizePoolCards: prizeCards,
        onPrizeSpin: async () => ({
          ok: false as const,
          error: 'No tokens',
        }),
      })
    );
    assert.ok(freeHtml.includes('data-testid="mp-slot-mode-banner"'));
    assert.ok(freeHtml.includes('FREE PLAY'));
    assert.ok(freeHtml.includes('Pull (Free)'));
    assert.ok(freeHtml.includes('0 Tokens'));
    assert.ok(freeHtml.includes('Spin to test your luck!'));
    assert.equal(freeHtml.includes('Pull the lever to spin your deck!'), false);
    assert.ok(freeHtml.includes('opacity-30'));
    assert.equal(freeHtml.includes('Secret Night Rig'), false);
    assert.equal(freeHtml.includes('PRIZE MODE'), false);
    assert.equal(/pity/i.test(freeHtml), false);

    // SSR check: Prize Mode (>=1 token + prizes) shows PRIZE MODE, NEW badge, token balance, and zero pity meter
    const prizeHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(WaitingSlotSpinGame, {
        deckCards: starterDeck.cards,
        isSignedIn: true,
        shiftTokens: 2,
        prizePoolCards: prizeCards,
        onPrizeSpin: async () => ({
          ok: false as const,
          error: 'noop',
        }),
      })
    );
    assert.ok(prizeHtml.includes('PRIZE MODE'));
    assert.ok(prizeHtml.includes('Pull (1 Token)'));
    assert.ok(prizeHtml.includes('2 Tokens'));
    assert.ok(prizeHtml.includes('Win an unowned live card!'));
    assert.ok(prizeHtml.includes('Secret Night Rig'));
    assert.ok(prizeHtml.includes('NEW'));
    assert.ok(prizeHtml.includes('data-testid="mp-slot-mode-free"'));
    assert.ok(prizeHtml.includes('data-bulbs-active="true"'));
    assert.ok(prizeHtml.includes('bw-slot-bulb-chase'));
    assert.equal(prizeHtml.includes('Deck Cards'), false);
    assert.equal(/pity/i.test(prizeHtml), false);

    // SSR check: No prize cards available -> marquee bulbs stay unlit/off and no Deck Cards pill
    const noPrizeHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(WaitingSlotSpinGame, {
        deckCards: starterDeck.cards,
        isSignedIn: true,
        shiftTokens: 1,
        prizePoolCards: [],
      })
    );
    assert.ok(noPrizeHtml.includes('data-bulbs-active="false"'));
    assert.equal(noPrizeHtml.includes('bw-slot-bulb-chase'), false);
    assert.equal(noPrizeHtml.includes('Deck Cards'), false);
  });

  test('11. MultiplayerLobbyScreen deduplicates starter roster and avoids nested buttons', () => {
    const starter = createDefaultStarterDeck();
    const duplicateStarter = { ...starter };
    const customDeck = {
      ...starter,
      id: 'custom_deck_1',
      name: 'Custom Tech Roster',
    };
    const customizedStarterId = {
      ...starter,
      name: 'Edited Starter Roster',
    };

    const deduped = deduplicateLobbySavedDecks(starter, [
      duplicateStarter,
      customDeck,
      { ...customDeck }, // duplicate id
    ]);
    assert.equal(deduped.length, 1);
    assert.equal(deduped[0].id, 'custom_deck_1');

    // Modified starter deck with a distinct name is retained
    const withEditedStarter = deduplicateLobbySavedDecks(starter, [customizedStarterId]);
    assert.equal(withEditedStarter.length, 1);
    assert.equal(withEditedStarter[0].name, 'Edited Starter Roster');

    const lobbyHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(MultiplayerLobbyScreen, {
        onNavigate: () => {},
        onEnterOnlineMatch: () => {},
        resumableMatchSession: null,
        onResumeOnlineMatch: () => {},
        onDismissResumableMatch: () => {},
      })
    );

    const starterCount = lobbyHtml.match(/AV Shift Roster \(Default\)/g)?.length ?? 0;
    assert.equal(starterCount, 1, 'Expected AV Shift Roster (Default) to render only once');
    assert.equal(
      lobbyHtml.includes('role="button"'),
      false,
      'Must not use nested <span role="button"> inside a button'
    );
  });

  test('12. OperatorProfileModal suppresses Challenge on self and always renders Close footer', () => {
    const onlinePlayer = {
      clientId: 'client-self',
      playerId: 'player-self',
      displayName: 'SelfOp',
      deckName: 'AV Shift Roster (Default)',
      status: 'IN_LOBBY' as const,
      joinedAt: Date.now(),
    };

    const selfHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(OperatorProfileModal, {
        playerId: 'player-self',
        currentPlayerId: 'player-self',
        onlinePlayer,
        onClose: () => {},
        onChallenge: () => {},
      })
    );
    assert.ok(selfHtml.includes('data-testid="mp-profile-close-btn"'));
    assert.equal(selfHtml.includes('data-testid="mp-profile-challenge-btn"'), false);

    const otherHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(OperatorProfileModal, {
        playerId: 'player-other',
        currentPlayerId: 'player-self',
        onlinePlayer: { ...onlinePlayer, clientId: 'client-other', playerId: 'player-other', displayName: 'OtherOp' },
        onClose: () => {},
        onChallenge: () => {},
      })
    );
    assert.ok(otherHtml.includes('data-testid="mp-profile-close-btn"'));
    assert.ok(otherHtml.includes('data-testid="mp-profile-challenge-btn"'));
  });

  test('13. WaitingCardFlipGame renders 3D flip faces and Round label', () => {
    const flipHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(WaitingCardFlipGame)
    );
    assert.ok(flipHtml.includes('preserve-3d'));
    assert.ok(flipHtml.includes('backface-visibility:hidden'));
    assert.ok(flipHtml.includes('Round 1'));
    for (let i = 0; i < 6; i++) {
      assert.ok(flipHtml.includes(`data-testid="mp-waiting-card-${i}"`));
    }
  });
});
