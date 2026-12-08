/**
 * BOOKING WARS — Story Mode Stage 4B-2: Story Deck Builder, Reward Presentation & Card Vault Tests
 */

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import ReactDOMServer from 'react-dom/server';

import {
  FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN,
  MemoryStoryStore,
  StoryOutcomeSummary,
  StoryProgressService,
  buildEphemeralProvidedStarterDeck,
  getCampaignStarterPoolIds,
  getCardUnlockHintMap,
  getStoryCustomDeckId,
  resolveStoryPlayerDeck,
  validateStoryCustomDeckPool,
} from '../../story';
import { OFFICIAL_SET_1_CARDS } from '../../officialSet1';
import { cardBridge } from '../cardBridge';
import { LiveGameController } from '../matchBridge';
import {
  MemoryKeyValueStore,
  SAVED_DECKS_STORAGE_KEY,
  SavedDeck,
  SavedDeckService,
} from '../savedDeckService';
import { DeckBuilderScreen } from '../../screens/DeckBuilderScreen';
import { StoryModeScreen } from '../../screens/StoryModeScreen';
import { BattlefieldScreen, resolveStoryFinishPresentation } from '../../screens/BattlefieldScreen';
import { CardInspectorModal } from '../../components/CardInspectorModal';

function createIsolatedDeckService(decks: SavedDeck[], activeDeckId: string | null) {
  const kvStore = new MemoryKeyValueStore();
  kvStore.setItem(
    SAVED_DECKS_STORAGE_KEY,
    JSON.stringify({
      version: 1,
      activeDeckId,
      decks,
      savedAt: '2026-12-01T00:00:00.000Z',
    })
  );
  return {
    kvStore,
    deckService: new SavedDeckService(kvStore, true),
  };
}

describe('Story Mode Stage 4B-2 — Story Deck Builder, Victory Rewards & Campaign Card Vault', () => {
  test('1. Story Deck Builder shows Story context, marks locked Official cards, and keeps non-Story Deck Builder unchanged', () => {
    const campaign = FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN;
    const starterDeck = buildEphemeralProvidedStarterDeck(campaign)!;
    const { deckService } = createIsolatedDeckService([starterDeck], starterDeck.id);

    const storyMarkup = ReactDOMServer.renderToStaticMarkup(
      React.createElement(DeckBuilderScreen, {
        bridge: cardBridge,
        deckService,
        storyReturnLabel: 'Return to An Unusual Welcome',
        onReturnToStoryBriefing: () => {},
        storyCampaignContext: {
          campaignId: campaign.id,
          campaignTitle: campaign.title,
          unlockedCardIds: getCampaignStarterPoolIds(campaign),
          unlockHints: getCardUnlockHintMap(campaign),
          initialDeck: {
            ...starterDeck,
            id: getStoryCustomDeckId(campaign.id),
            name: 'Story Campaign Roster',
          },
          onSaveStoryDeck: () => ({ success: true, isPersistent: true }),
        },
      })
    );

    assert.ok(storyMarkup.includes('story-deck-builder-banner'));
    assert.ok(storyMarkup.includes('Story Campaign Roster'));
    assert.ok(storyMarkup.includes('Return to An Unusual Welcome'));
    assert.ok(storyMarkup.includes('story-locked-card-bw-s1-009'));
    assert.equal(storyMarkup.includes('story-locked-card-bw-s1-006'), false);

    // Normal Deck Builder renders Saved Rosters and enforces global Story lock availability (no Story banner)
    const normalMarkup = ReactDOMServer.renderToStaticMarkup(
      React.createElement(DeckBuilderScreen, {
        bridge: cardBridge,
        deckService,
      })
    );
    assert.ok(normalMarkup.includes('Saved Rosters'));
    assert.equal(normalMarkup.includes('story-deck-builder-banner'), false);
    assert.ok(normalMarkup.includes('story-locked-card-bw-s1-009'));
  });

  test('2. Story custom deck saves/reloads exclusively in Story progress; global saved decks stay immutable; starter fallback preserved', async () => {
    const campaign = FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN;
    const starterDeck = buildEphemeralProvidedStarterDeck(campaign)!;
    const { kvStore, deckService } = createIsolatedDeckService([starterDeck], starterDeck.id);
    const savedBefore = kvStore.getItem(SAVED_DECKS_STORAGE_KEY);

    const storyStore = new MemoryStoryStore();
    const svc1 = new StoryProgressService({ store: storyStore });
    const saveRes = svc1.saveStoryCampaignDeck({
      campaignId: campaign.id,
      contentVersion: campaign.contentVersion,
      deckName: 'Reloaded Story Roster',
      cards: starterDeck.cards,
      preferredDeckId: getStoryCustomDeckId(campaign.id),
    });
    assert.equal(saveRes.success, true);

    // Simulate reload on fresh StoryProgressService
    const svc2 = new StoryProgressService({ store: storyStore });
    const reloadedProgress = svc2.getCampaignProgress(campaign.id);
    const resolved = await resolveStoryPlayerDeck({
      campaign,
      preferredPlayerDeckId: reloadedProgress?.preferredPlayerDeckId,
      progress: reloadedProgress,
      deckService,
    });
    assert.equal(resolved.resolved, true);
    assert.equal(resolved.source, 'STORY_CUSTOM_DECK');
    assert.equal(resolved.deck?.name, 'Reloaded Story Roster');

    // Missing preferred deck falls back cleanly to PROVIDED_STARTER
    const missingRes = await resolveStoryPlayerDeck({
      campaign,
      preferredPlayerDeckId: 'nonexistent-story-deck',
      progress: reloadedProgress,
      deckService,
    });
    assert.equal(missingRes.resolved, true);
    assert.equal(missingRes.source, 'PROVIDED_STARTER');
    assert.equal(missingRes.requiresPlayerChoice, true);

    // Locked Official card rejection vs Imported eligibility
    const officialIds = OFFICIAL_SET_1_CARDS.map((c) => c.playableCardId);
    assert.equal(
      validateStoryCustomDeckPool(campaign, [{ cardId: 'bw-s1-009', quantity: 1 }], reloadedProgress, officialIds).valid,
      false
    );
    assert.equal(
      validateStoryCustomDeckPool(campaign, [{ cardId: 'play-imported-custom-1', quantity: 1 }], reloadedProgress, officialIds).valid,
      true
    );

    assert.equal(kvStore.getItem(SAVED_DECKS_STORAGE_KEY), savedBefore);
  });

  test('3. Victory reward overlay announces newly unlocked cards on persisted win, suppresses on replay/defeat/failed-save, and inspects read-only', () => {
    const campaign = FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN;
    const boss = campaign.stages[0].encounters[2];
    const controller = new LiveGameController();
    const state = {
      ...controller.getState(),
      matchId: 'match-4b2-boss-1',
      isMatchFinished: true,
      winner: 'PLAYER' as const,
    };

    const storySession = {
      matchId: 'match-4b2-boss-1',
      playerDeck: buildEphemeralProvidedStarterDeck(campaign)!,
      context: {
        isStoryMatch: true as const,
        matchId: 'match-4b2-boss-1',
        campaignId: campaign.id,
        campaignTitle: campaign.title,
        contentVersion: campaign.contentVersion,
        stageId: campaign.stages[0].id,
        stageOrder: campaign.stages[0].order,
        stageTitle: campaign.stages[0].title,
        encounterId: boss.id,
        encounterTitle: boss.title,
        encounterKind: boss.kind,
        opponentCharacterId: boss.opponentCharacterId,
        opponentName: 'The Gatekeeper',
        opponentTitle: 'Threshold Warden',
        opponentDepartment: 'ADMIN' as const,
        difficulty: boss.difficulty,
        battlefieldTheme: 'RENTAL_CENTRE' as const,
        playerDeckId: 'story_starter_fall_bc',
        playerDeckName: 'Recruit Emergency Shift Roster',
        playerDeckSource: 'PROVIDED_STARTER' as const,
        opponentDeckName: 'Gatekeeper Roster',
      },
      launchedAt: '2026-12-01T00:00:00.000Z',
    };

    const persistedOutcome: StoryOutcomeSummary = {
      matchId: 'match-4b2-boss-1',
      campaignId: campaign.id,
      stageId: campaign.stages[0].id,
      encounterId: boss.id,
      encounterTitle: boss.title,
      winner: 'PLAYER',
      isVictory: true,
      isReplay: false,
      isFirstTimeStageClear: true,
      isFirstTimeCampaignClear: false,
      completedStageId: campaign.stages[0].id,
      newlyClaimedRewardIds: ['unlock-s1-e3-marcus'],
      newlyUnlockedCardIds: ['bw-s1-002'],
      saveSucceeded: true,
      isPersistent: true,
      turnCount: 6,
      recordedAt: '2026-12-01T00:00:00.000Z',
    };

    const winPresentation = resolveStoryFinishPresentation({
      stateMatchId: state.matchId,
      stateWinner: 'PLAYER',
      storySession,
      storyOutcome: persistedOutcome,
    });
    assert.equal(winPresentation.isStoryMatch, true);
    if (winPresentation.isStoryMatch) {
      assert.equal(winPresentation.newlyUnlockedCards.length, 1);
      assert.equal(winPresentation.newlyUnlockedCards[0].templateId, 'bw-s1-002');
    }

    const winHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(BattlefieldScreen, {
        state,
        initialViewMode: '2D',
        onAdvancePhase: () => {},
        onPlayCard: () => true,
        onExecuteAttack: () => true,
        onExpediteTicket: () => {},
        onResetDemo: () => {},
        storySession,
        storyOutcome: persistedOutcome,
      })
    );
    assert.ok(winHtml.includes('story-victory-card-unlocks'));
    assert.ok(winHtml.includes('story-unlocked-card-bw-s1-002'));
    assert.ok(winHtml.includes('NEW UNLOCK'));

    // Replay, Defeat, and Failed-Save suppress card unlock announcements
    for (const suppressed of [
      { ...persistedOutcome, isReplay: true },
      { ...persistedOutcome, saveSucceeded: false },
      { ...persistedOutcome, winner: 'OPPONENT' as const, isVictory: false },
    ]) {
      const supPres = resolveStoryFinishPresentation({
        stateMatchId: state.matchId,
        stateWinner: suppressed.winner,
        storySession,
        storyOutcome: suppressed,
      });
      if (supPres.isStoryMatch) {
        assert.deepEqual(supPres.newlyUnlockedCards, []);
      }
    }

    // Read-only CardInspectorModal displays full card details without edit/delete controls
    const marcusCard = cardBridge.getOfficialSet1Cards().find((c) => c.templateId === 'bw-s1-002')!;
    const inspectorHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(CardInspectorModal, {
        card: marcusCard,
        onClose: () => {},
      })
    );
    assert.ok(inspectorHtml.includes('Marcus Vance'));
    assert.ok(inspectorHtml.includes('Shift Length'));
    assert.equal(inspectorHtml.includes('Delete Card'), false);
  });

  test('4. Campaign Card Vault button tracks unlocked Official card count across progression', () => {
    const campaign = FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN;
    const starterDeck = buildEphemeralProvidedStarterDeck(campaign)!;
    const { deckService } = createIsolatedDeckService([starterDeck], starterDeck.id);
    const storyStore = new MemoryStoryStore();
    const svc = new StoryProgressService({ store: storyStore });

    const htmlInitial = ReactDOMServer.renderToStaticMarkup(
      React.createElement(StoryModeScreen, {
        onNavigate: () => {},
        progressService: svc,
        deckService,
      })
    );
    assert.ok(htmlInitial.includes('Campaign Card Vault (16 / 26)'));

    svc.recordEncounterVictory({
      campaignId: campaign.id,
      contentVersion: campaign.contentVersion,
      encounterId: 's1-e3-boss-gatekeeper',
      completedStageId: 'stage-01-first-shift',
      rewardIds: ['unlock-s1-e3-marcus'],
      unlockedCardIds: ['bw-s1-002'],
    });
    const htmlAfterBoss1 = ReactDOMServer.renderToStaticMarkup(
      React.createElement(StoryModeScreen, {
        onNavigate: () => {},
        progressService: svc,
        deckService,
      })
    );
    assert.ok(htmlAfterBoss1.includes('Campaign Card Vault (17 / 26)'));
  });
});
