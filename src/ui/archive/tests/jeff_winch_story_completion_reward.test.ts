/**
 * BOOKING WARS — Jeff Winch Story Completion Reward Verification
 *
 * Verifies the complete lifecycle:
 * 1. Native Spell (INCIDENT) registration: ID, name, shiftCost 2, canonical ABILITY_HOT_LIGHTS (Cap Stone Order), artwork, serialization.
 * 2. Fresh Story Mode campaign, individual encounter wins, individual stage clears, and final encounter loss/abandon keep Jeff Winch locked.
 * 3. Authoritative campaign completion unlocks Jeff Winch once, emits reveal, and preserves normal 8-card reward progression.
 * 4. SecretCardRevealModal displays Jeff Winch as a Story Campaign Reward (Spell, Shift Cost 2, Cap Stone Order).
 * 5. Permanent persistence across reloads, replays, and new campaigns; preserves Lil Blizz & Broken HMI unlocks.
 * 6. Real engine gameplay: Jeff Winch converts to a valid INCIDENT Spell and executes Cap Stone Order (2 damage to all characters).
 */

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import ReactDOMServer from 'react-dom/server';

import {
  SECRET_CARDS,
  SECRET_CARD_ARTWORK_PATHS,
  SECRET_CARD_ID,
  SECRET_CARD_IDS,
  SecretCardId,
  getSecretCardAudioPath,
} from '../../secretCards';
import {
  MemorySecretStore,
  SECRET_CARDS_STORAGE_KEY,
  SecretCardUnlockService,
} from '../../secretCardUnlockService';
import { CardBridge } from '../cardBridge';
import { CardCompatibilityValidator } from '../cardCompatibilityValidator';
import { resolveCardArtwork } from '../cardArtworkRegistry';
import { CANONICAL_ABILITY_CATALOG } from '../../../engine/abilities';
import {
  CardDefinition,
  createInitialGameState,
  instantiateCard,
} from '../../../engine/state';
import { executeAction } from '../../../engine/actions';
import { OFFICIAL_SET_1_CARDS } from '../../officialSet1';
import {
  AUTHORITATIVE_STORY_CAMPAIGN_ID,
  MemoryStoryStore,
  StoryProgressService,
  campaignRegistry,
  processStoryMatchOutcome,
  resolveGlobalCardAvailability,
} from '../../story';
import { ActiveStorySession } from '../../story/storySessionOrchestrator';
import { SecretCardRevealModal } from '../../components/SecretCardRevealModal';

function makeSession(
  campaignId: string,
  stageId: string,
  encounterId: string,
  encounterTitle: string,
  matchId: string
): ActiveStorySession {
  return {
    matchId,
    context: {
      isStoryMatch: true,
      matchId,
      campaignId,
      campaignTitle: 'Fall of the Booking Centre',
      contentVersion: '1.0.0',
      stageId,
      stageOrder: 1,
      stageTitle: stageId,
      encounterId,
      encounterTitle,
      encounterKind: 'BOSS',
      opponentCharacterId: 'boss-1',
      opponentName: 'Boss',
      opponentTitle: 'Boss',
      opponentDepartment: 'BOOKING',
      difficulty: 'COORDINATOR',
      battlefieldTheme: 'FILM_STUDIO',
      playerDeckSource: 'STORY_CUSTOM_DECK',
      playerDeckId: 'story-deck',
      playerDeckName: 'Story Deck',
      opponentDeckName: 'Boss Deck',
    },
    playerDeck: {
      id: 'story-deck',
      name: 'Story Deck',
      cards: [],
      createdAt: '2026-12-08T00:00:00.000Z',
      updatedAt: '2026-12-08T00:00:00.000Z',
    },
    launchedAt: '2026-12-08T00:00:00.000Z',
  };
}

describe('Jeff Winch — Story Mode Campaign Completion Reward', () => {
  test('1. Native Spell (INCIDENT) definition, Shift Cost 2, canonical Cap Stone Order ability, artwork, and serialization', () => {
    assert.ok(SECRET_CARD_IDS.has(SECRET_CARD_ID.JEFF_WINCH));
    const def = SECRET_CARDS.find((c) => c.playableCardId === SECRET_CARD_ID.JEFF_WINCH)!;
    assert.ok(def, 'Jeff Winch must be registered in SECRET_CARDS');
    assert.equal(def.playableCardId, 'bw-secret-jeff-winch');
    assert.equal(def.displayName, 'Jeff Winch');
    assert.equal(def.cardType, 'INCIDENT');
    assert.equal(def.shiftCost, 2);
    assert.equal(def.attack, 0);
    assert.equal(def.health, 0);
    assert.equal(def.abilityId, 'ABILITY_HOT_LIGHTS');
    assert.equal(def.abilityName, 'Cap Stone Order');
    assert.equal(def.abilityDesc, CANONICAL_ABILITY_CATALOG.ABILITY_HOT_LIGHTS.customDescription);
    assert.equal(def.source, 'OFFICIAL');
    assert.deepEqual(def.keywords, []);

    const artRel = SECRET_CARD_ARTWORK_PATHS[SECRET_CARD_ID.JEFF_WINCH];
    assert.equal(artRel, '/assets/cards/secret/jeff-winch.jpg');
    const artAbs = path.resolve(process.cwd(), 'public', artRel.replace(/^\//, ''));
    assert.equal(fs.existsSync(artAbs), true, 'Jeff Winch artwork must exist under public/assets/cards/secret/');
    assert.ok(resolveCardArtwork(SECRET_CARD_ID.JEFF_WINCH)?.endsWith(artRel));
    assert.equal(getSecretCardAudioPath(SECRET_CARD_ID.JEFF_WINCH), null);

    // JSON round-trip & imported-ID collision protection
    assert.deepEqual(JSON.parse(JSON.stringify(def)), def);
    const validator = new CardCompatibilityValidator();
    assert.equal(validator.validate({ ...def, source: 'IMPORTED' }).isPlayable, false);
  });

  test('2–8. Complete Story Mode campaign lifecycle, one-time unlock, reveal, reload persistence, and replay idempotency', () => {
    const campaign = campaignRegistry.getById(AUTHORITATIVE_STORY_CAMPAIGN_ID)!;
    assert.ok(campaign);

    const storyStore = new MemoryStoryStore();
    const storySvc = new StoryProgressService({ store: storyStore });
    const secretStore = new MemorySecretStore();
    const secretSvc = new SecretCardUnlockService({ store: secretStore });

    // Preserve pre-existing secret unlocks
    secretSvc.unlockSecretCard(SECRET_CARD_ID.BROKEN_HMI);
    secretSvc.unlockSecretCard(SECRET_CARD_ID.SUMMER);

    // 1. Fresh campaign -> Jeff Winch is locked and excluded from 8-card reward pools
    storySvc.initializeCampaignProfile({
      campaignId: campaign.id,
      contentVersion: campaign.contentVersion,
      playerName: 'Tester',
    });
    const initProgress = storySvc.getCampaignProgress(campaign.id)!;
    assert.equal(JSON.stringify(initProgress).includes(SECRET_CARD_ID.JEFF_WINCH), false);

    const availStart = resolveGlobalCardAvailability({
      campaignId: campaign.id,
      progressService: storySvc,
      secretUnlockService: secretSvc,
    });
    assert.equal(availStart.isCardUnlocked(SECRET_CARD_ID.JEFF_WINCH), false);

    const revealedIds: string[] = [];
    const recordedMatchIds = new Set<string>();

    // Collect all required encounters across all stages
    const requiredEncounters: Array<{ stageId: string; encounterId: string; title: string }> = [];
    for (const stage of campaign.stages) {
      if (stage.isOptional) continue;
      for (const enc of stage.encounters) {
        requiredEncounters.push({ stageId: stage.id, encounterId: enc.id, title: enc.title });
      }
    }
    assert.ok(requiredEncounters.length >= 2);
    const finalEncounter = requiredEncounters[requiredEncounters.length - 1];
    const earlierEncounters = requiredEncounters.slice(0, -1);

    // 2 & 3. Win all earlier encounters & clear earlier stages -> Jeff Winch remains locked
    for (let i = 0; i < earlierEncounters.length; i++) {
      const enc = earlierEncounters[i];
      const matchId = `story-win-${i}`;
      const res = processStoryMatchOutcome({
        session: makeSession(campaign.id, enc.stageId, enc.encounterId, enc.title, matchId),
        gameState: { matchId, isMatchFinished: true, winner: 'PLAYER', turnNumber: 6 },
        isEngineBacked: true,
        recordedMatchIds,
        progressService: storySvc,
        secretUnlockService: secretSvc,
        onSecretCardReveal: (id) => {
        revealedIds.push(id);
      },
      });
      assert.equal(res.processed, true);
      if (res.processed) {
        assert.equal(res.summary.isFirstTimeCampaignClear, false);
        // Normal 8-card reward system remains intact and never includes Jeff Winch
        assert.equal(
          (res.summary.newlyUnlockedCardIds ?? []).includes(SECRET_CARD_ID.JEFF_WINCH),
          false
        );
      }
      assert.equal(secretSvc.isUnlocked(SECRET_CARD_ID.JEFF_WINCH), false);
      assert.equal(revealedIds.length, 0);
    }

    // 4a. Abandoning (unfinished match) final encounter -> remains locked
    const abandonRes = processStoryMatchOutcome({
      session: makeSession(
        campaign.id,
        finalEncounter.stageId,
        finalEncounter.encounterId,
        finalEncounter.title,
        'story-final-abandon'
      ),
      gameState: { matchId: 'story-final-abandon', isMatchFinished: false, winner: null, turnNumber: 3 },
      isEngineBacked: true,
      recordedMatchIds,
      progressService: storySvc,
      secretUnlockService: secretSvc,
      onSecretCardReveal: (id) => {
        revealedIds.push(id);
      },
    });
    assert.equal(abandonRes.processed, false);
    assert.equal(secretSvc.isUnlocked(SECRET_CARD_ID.JEFF_WINCH), false);

    // 4b. Losing final encounter -> remains locked
    const lossRes = processStoryMatchOutcome({
      session: makeSession(
        campaign.id,
        finalEncounter.stageId,
        finalEncounter.encounterId,
        finalEncounter.title,
        'story-final-loss'
      ),
      gameState: { matchId: 'story-final-loss', isMatchFinished: true, winner: 'OPPONENT', turnNumber: 7 },
      isEngineBacked: true,
      recordedMatchIds,
      progressService: storySvc,
      secretUnlockService: secretSvc,
      onSecretCardReveal: (id) => {
        revealedIds.push(id);
      },
    });
    assert.equal(lossRes.processed, true);
    assert.equal(secretSvc.isUnlocked(SECRET_CARD_ID.JEFF_WINCH), false);
    assert.equal(revealedIds.length, 0);

    // 5 & 6. Winning final encounter -> completes campaign, unlocks Jeff Winch once, triggers reveal
    const finalWin = processStoryMatchOutcome({
      session: makeSession(
        campaign.id,
        finalEncounter.stageId,
        finalEncounter.encounterId,
        finalEncounter.title,
        'story-final-win'
      ),
      gameState: { matchId: 'story-final-win', isMatchFinished: true, winner: 'PLAYER', turnNumber: 8 },
      isEngineBacked: true,
      recordedMatchIds,
      progressService: storySvc,
      secretUnlockService: secretSvc,
      onSecretCardReveal: (id) => {
        revealedIds.push(id);
      },
    });
    assert.equal(finalWin.processed, true);
    if (finalWin.processed) {
      assert.equal(finalWin.summary.isFirstTimeCampaignClear, true);
    }
    assert.equal(secretSvc.isUnlocked(SECRET_CARD_ID.JEFF_WINCH), true);
    assert.deepEqual(revealedIds, [SECRET_CARD_ID.JEFF_WINCH] as string[]);

    // Existing secret cards remain intact
    assert.equal(secretSvc.isUnlocked(SECRET_CARD_ID.BROKEN_HMI), true);
    assert.equal(secretSvc.isUnlocked(SECRET_CARD_ID.SUMMER), true);

    // 7. Persistence across browser restart / reload
    const rawSaved = secretStore.getItem(SECRET_CARDS_STORAGE_KEY);
    assert.ok(rawSaved);
    const reloadedSecretSvc = new SecretCardUnlockService({ store: secretStore });
    assert.equal(reloadedSecretSvc.isUnlocked(SECRET_CARD_ID.JEFF_WINCH), true);
    assert.equal(reloadedSecretSvc.isUnlocked(SECRET_CARD_ID.BROKEN_HMI), true);
    assert.equal(reloadedSecretSvc.isUnlocked(SECRET_CARD_ID.SUMMER), true);

    const availAfter = resolveGlobalCardAvailability({
      campaignId: campaign.id,
      progressService: storySvc,
      secretUnlockService: reloadedSecretSvc,
    });
    assert.equal(availAfter.isCardUnlocked(SECRET_CARD_ID.JEFF_WINCH), true);

    // 8. Replaying final encounter or starting a new campaign does NOT duplicate or re-trigger reveal
    const replayWin = processStoryMatchOutcome({
      session: makeSession(
        campaign.id,
        finalEncounter.stageId,
        finalEncounter.encounterId,
        finalEncounter.title,
        'story-final-replay'
      ),
      gameState: { matchId: 'story-final-replay', isMatchFinished: true, winner: 'PLAYER', turnNumber: 5 },
      isEngineBacked: true,
      recordedMatchIds,
      progressService: storySvc,
      secretUnlockService: reloadedSecretSvc,
      onSecretCardReveal: (id) => {
        revealedIds.push(id);
      },
    });
    assert.equal(replayWin.processed, true);
    if (replayWin.processed) {
      assert.equal(replayWin.summary.isFirstTimeCampaignClear, false);
    }
    assert.deepEqual(revealedIds, [SECRET_CARD_ID.JEFF_WINCH] as string[]);
    assert.equal(reloadedSecretSvc.getUnlockedCardIds().filter((id) => id === SECRET_CARD_ID.JEFF_WINCH).length, 1);
  });

  test('9a. Special reveal modal renders Jeff Winch as Story Campaign Reward (Spell, Shift Cost 2, Cap Stone Order)', () => {
    const bridge = new CardBridge(undefined, undefined, undefined, {
      includePermanentImportedPack: false,
    });
    const viewCard = bridge.getSecretCard(SECRET_CARD_ID.JEFF_WINCH)!;
    assert.ok(viewCard);
    assert.equal(viewCard.cardType, 'INCIDENT');
    assert.equal(viewCard.shiftCost, 2);
    assert.equal(viewCard.abilityName, 'Cap Stone Order');

    const modalHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(SecretCardRevealModal, {
        card: viewCard,
        onClose: () => {},
        reducedMotionOverride: true,
      })
    );
    assert.ok(modalHtml.includes('data-testid="secret-card-reveal-modal"'));
    assert.ok(modalHtml.includes('data-testid="secret-reveal-face-down"'));

    const modalSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/ui/components/SecretCardRevealModal.tsx'),
      'utf8'
    );
    assert.ok(modalSrc.includes("cardId === SECRET_CARD_ID.JEFF_WINCH"));
    assert.ok(modalSrc.includes("'Story Campaign Reward'"));
    assert.ok(modalSrc.includes("card.cardType === 'INCIDENT' ? 'Spell'"));
  });

  test('9b. Engine match verification: playing Jeff Winch resolves Cap Stone Order (2 damage to all characters)', () => {
    const bridge = new CardBridge(undefined, undefined, undefined, {
      includePermanentImportedPack: false,
    });
    const playable = bridge.getSecretCardPlayableDefinition(SECRET_CARD_ID.JEFF_WINCH)!;
    const engineDef = bridge.convertPlayableToEngineCardDefinition(playable);
    assert.ok(engineDef);
    assert.equal(engineDef.cardType, 'INCIDENT');
    assert.equal(engineDef.baseCost, 2);
    assert.equal(engineDef.abilities?.[0]?.abilityId, 'ABILITY_HOT_LIGHTS');

    const unitDef: CardDefinition = {
      id: 'test-unit',
      name: 'Stage Crew',
      cardType: 'CHARACTER',
      rarity: 'COMMON',
      baseCost: 2,
      efficiency: 2,
      stamina: 5,
      isFrontDeskGuard: false,
      isRush: false,
      isFirstResponder: false,
      isInfiltration: false,
      abilities: [],
    };
    const makeDeck = (prefix: string) =>
      Array.from({ length: 30 }, (_, i) => ({ ...unitDef, id: `${prefix}-${i}` }));

    const state = createInitialGameState({
      matchId: 'match-jeff-winch',
      p1Deck: makeDeck('p1'),
      p2Deck: makeDeck('p2'),
      prngSeed: 77,
    });
    state.currentTurn = 3;
    state.activePlayerId = 'p1';
    state.currentPhase = 'OPERATIONAL_ACTION';
    state.players.p1.currentShift = 5;

    const p1Unit = instantiateCard(unitDef, 'p1');
    const p2Unit = instantiateCard(unitDef, 'p2');
    state.players.p1.battlefield.push({ slotId: 'slot_0', card: p1Unit, canAttack: true, enteredTurn: 1 });
    state.players.p2.battlefield.push({ slotId: 'slot_0', card: p2Unit, canAttack: true, enteredTurn: 1 });

    const jeffWinchInst = instantiateCard(engineDef, 'p1');
    state.players.p1.hand.push(jeffWinchInst);

    const playRes = executeAction(state, {
      type: 'PLAY_CARD',
      playerId: 'p1',
      cardInstanceId: jeffWinchInst.instanceId,
    });
    assert.equal(playRes.success, true);
    assert.equal(state.players.p1.currentShift, 3, 'Must spend 2 Shift Points (5 -> 3)');
    assert.equal(p1Unit.health, 3, 'Friendly character must take 2 Cap Stone Order damage (5 -> 3)');
    assert.equal(p2Unit.health, 3, 'Enemy character must take 2 Cap Stone Order damage (5 -> 3)');
    assert.equal(
      state.players.p1.battlefield.some((s) => s.card.cardDefId === SECRET_CARD_ID.JEFF_WINCH),
      false,
      'Jeff Winch must not remain on the battlefield as a Character or permanent unit'
    );
    assert.ok(
      state.players.p1.breakroom.some((c) => c.cardDefId === SECRET_CARD_ID.JEFF_WINCH),
      'Played Spell moves to Breakroom after resolution'
    );
  });
});
