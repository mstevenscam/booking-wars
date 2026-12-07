/**
 * BOOKING WARS — Story Mode Stage 6B Tests
 * Story Setup, Locked Player Identity UI, Confirmation-Gated New Campaign Reset,
 * Matt Check-In Strip, Briefing Portraits, Victory & Defeat Commentary, and PLAY Isolation
 */

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import ReactDOMServer from 'react-dom/server';

import {
  CampaignDefinition,
  FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN,
  MemoryStoryStore,
  STORY_PROGRESS_SCHEMA_VERSION,
  STORY_PROGRESS_STORAGE_KEY,
  StoryOutcomeSummary,
  StoryProgressService,
  buildEphemeralProvidedStarterDeck,
  campaignRegistry,
} from '../../story';
import {
  MemoryKeyValueStore,
  SAVED_DECKS_STORAGE_KEY,
  SavedDeck,
  SavedDeckService,
} from '../savedDeckService';
import { createInitialDemoState } from '../../mock_controller';
import { OFFICIAL_SET_1_CARDS } from '../../officialSet1';
import {
  EncounterBriefingModal,
  StoryModeScreen,
  resolveCampaignGuideCheckIn,
  resolveStoryNameGateState,
} from '../../screens/StoryModeScreen';
import { BattlefieldScreen, resolveStoryFinishPresentation } from '../../screens/BattlefieldScreen';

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

function makeStorySession(campaign: CampaignDefinition, starterDeck: SavedDeck) {
  const stage = campaign.stages[0];
  const enc = stage.encounters[0];
  const opp = campaign.characters[enc.opponentCharacterId];
  return {
    matchId: 'match-stage6b-1',
    playerDeck: starterDeck,
    context: {
      isStoryMatch: true as const,
      matchId: 'match-stage6b-1',
      campaignId: campaign.id,
      campaignTitle: campaign.title,
      contentVersion: campaign.contentVersion,
      stageId: stage.id,
      stageOrder: stage.order,
      stageTitle: stage.title,
      encounterId: enc.id,
      encounterTitle: enc.title,
      encounterKind: enc.kind,
      opponentCharacterId: enc.opponentCharacterId,
      opponentName: opp.name,
      opponentTitle: opp.title,
      opponentDepartment: opp.department,
      difficulty: enc.difficulty,
      battlefieldTheme: enc.battlefieldTheme ?? 'RENTAL_CENTRE',
      playerDeckId: starterDeck.id,
      playerDeckName: starterDeck.name,
      playerDeckSource: 'PROVIDED_STARTER' as const,
      opponentDeckName:
        enc.opponentDeck.strategy === 'FIXED_ROSTER' ? enc.opponentDeck.deckName : 'Adaptive Roster',
    },
    launchedAt: '2026-12-01T15:00:00.000Z',
  };
}

describe('Story Mode Stage 6B — Setup, Locked Identity, Matt Check-In & Finish Commentary', () => {
  test('1. New campaign renders First Shift Check-In setup modal with Matt portrait & Start Shift gate', () => {
    const campaign = FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN;
    const starterDeck = buildEphemeralProvidedStarterDeck(campaign)!;
    const { deckService } = createIsolatedDeckService([starterDeck], starterDeck.id);
    const storyStore = new MemoryStoryStore();
    const progressService = new StoryProgressService({ store: storyStore });

    assert.deepEqual(resolveStoryNameGateState(null), {
      mode: 'NEW_CAMPAIGN',
      lockedPlayerName: null,
    });

    const html = ReactDOMServer.renderToStaticMarkup(
      React.createElement(StoryModeScreen, {
        onNavigate: () => {},
        progressService,
        deckService,
      })
    );

    assert.ok(html.includes('data-testid="story-name-setup-modal"'));
    assert.ok(html.includes('First Shift Sign-In'));
    assert.ok(html.includes('data-testid="story-player-name-input"'));
    assert.ok(html.includes('data-testid="story-start-campaign-btn"'));
    assert.ok(html.includes('Start Shift'));
    assert.ok(html.includes('/assets/story/matt_default.png'));
    assert.equal(html.includes('data-testid="story-player-staff-id"'), false);
  });

  test('2. Required name validation rejects bad input; valid name locks UI as read-only Staff ID pill', () => {
    const campaign = FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN;
    const starterDeck = buildEphemeralProvidedStarterDeck(campaign)!;
    const { deckService } = createIsolatedDeckService([starterDeck], starterDeck.id);
    const storyStore = new MemoryStoryStore();
    const progressService = new StoryProgressService({ store: storyStore });

    // Reject blank and >32-char names
    assert.equal(
      progressService.initializeCampaignProfile({
        campaignId: campaign.id,
        contentVersion: campaign.contentVersion,
        playerName: '   ',
      }).success,
      false
    );
    assert.equal(
      progressService.initializeCampaignProfile({
        campaignId: campaign.id,
        contentVersion: campaign.contentVersion,
        playerName: 'A'.repeat(33),
      }).success,
      false
    );

    // Valid name locks profile and switches StoryModeScreen to read-only Staff ID
    const ok = progressService.initializeCampaignProfile({
      campaignId: campaign.id,
      contentVersion: campaign.contentVersion,
      playerName: '  Alex   Rivera  ',
    });
    assert.equal(ok.success, true);

    const record = progressService.getCampaignProgress(campaign.id);
    assert.deepEqual(resolveStoryNameGateState(record), {
      mode: 'LOCKED',
      lockedPlayerName: 'Alex Rivera',
    });

    // Attempting rename while locked fails cleanly
    const rename = progressService.initializeCampaignProfile({
      campaignId: campaign.id,
      contentVersion: campaign.contentVersion,
      playerName: 'Blocked Change',
    });
    assert.equal(rename.success, false);
    assert.equal(rename.alreadyLocked, true);

    const html = ReactDOMServer.renderToStaticMarkup(
      React.createElement(StoryModeScreen, {
        onNavigate: () => {},
        progressService,
        deckService,
      })
    );
    assert.equal(html.includes('data-testid="story-name-setup-modal"'), false);
    assert.equal(html.includes('data-testid="story-player-name-input"'), false);
    assert.ok(html.includes('data-testid="story-player-staff-id"'));
    assert.ok(html.includes('Alex Rivera'));
    assert.ok(html.includes('Rookie'));
  });

  test('3. Legacy V1 save without playerName opens one-time registration without losing any progress', () => {
    const campaign = FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN;
    const starterDeck = buildEphemeralProvidedStarterDeck(campaign)!;
    const { deckService } = createIsolatedDeckService([starterDeck], starterDeck.id);
    const storyStore = new MemoryStoryStore();

    storyStore.setItem(
      STORY_PROGRESS_STORAGE_KEY,
      JSON.stringify({
        version: STORY_PROGRESS_SCHEMA_VERSION,
        savedAt: '2026-11-30T10:00:00.000Z',
        activeCampaignId: campaign.id,
        campaigns: {
          [campaign.id]: {
            campaignId: campaign.id,
            lastPlayedContentVersion: campaign.contentVersion,
            startedAt: '2026-11-30T09:00:00.000Z',
            updatedAt: '2026-11-30T10:00:00.000Z',
            completedStageIds: ['stage-01-first-shift'],
            completedEncounterIds: [
              's1-e1-unusual-welcome',
              's1-e2-broken-reception',
              's1-e3-boss-gatekeeper',
            ],
            unlockedRewardIds: ['lore-s1-e1', 'lore-s1-e2', 'unlock-s1-e3-marcus'],
            unlockedCardIds: ['bw-s1-002'],
            storyCampaignDeck: {
              name: 'Legacy Veteran Deck',
              cards: [{ cardId: 'bw-s1-001', quantity: 1 }],
              updatedAt: '2026-11-30T09:30:00.000Z',
            },
            flags: { legacyFlag: true },
            encounterStats: {
              's1-e1-unusual-welcome': { attempts: 1, wins: 1, bestTurnCount: 5, lastPlayedAt: '2026-11-30T09:05:00.000Z' },
            },
            preferredPlayerDeckId: 'story_custom_fall-of-the-booking-centre',
          },
        },
      })
    );

    const progressService = new StoryProgressService({ store: storyStore });
    const preRecord = progressService.getCampaignProgress(campaign.id);
    assert.deepEqual(resolveStoryNameGateState(preRecord), {
      mode: 'LEGACY_REGISTRATION',
      lockedPlayerName: null,
    });

    const promptHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(StoryModeScreen, {
        onNavigate: () => {},
        progressService,
        deckService,
      })
    );
    assert.ok(promptHtml.includes('data-testid="story-name-setup-modal"'));
    assert.ok(promptHtml.includes('Register Your Staff Badge'));
    assert.ok(promptHtml.includes('Register &amp; Continue'));
    assert.ok(promptHtml.includes('Your existing wins, unlocked cards, notes, and custom deck remain exactly where you left them'));

    // Complete one-time registration -> prior progress remains 100% preserved & locked
    const reg = progressService.initializeCampaignProfile({
      campaignId: campaign.id,
      contentVersion: campaign.contentVersion,
      playerName: 'Morgan',
    });
    assert.equal(reg.success, true);

    const after = progressService.getCampaignProgress(campaign.id)!;
    assert.equal(after.playerName, 'Morgan');
    assert.deepEqual(after.completedStageIds, ['stage-01-first-shift']);
    assert.equal(after.completedEncounterIds.length, 3);
    assert.deepEqual(after.unlockedCardIds, ['bw-s1-002']);
    assert.equal(after.storyCampaignDeck?.name, 'Legacy Veteran Deck');
    assert.equal(after.flags.legacyFlag, true);
    assert.deepEqual(resolveStoryNameGateState(after), {
      mode: 'LOCKED',
      lockedPlayerName: 'Morgan',
    });
  });

  test('4. Active campaign exposes Start New Campaign and reset clears lock without touching saved decks', () => {
    const campaign = FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN;
    const starterDeck = buildEphemeralProvidedStarterDeck(campaign)!;
    const { kvStore, deckService } = createIsolatedDeckService([starterDeck], starterDeck.id);
    const savedBefore = kvStore.getItem(SAVED_DECKS_STORAGE_KEY);
    const storyStore = new MemoryStoryStore();
    const progressService = new StoryProgressService({ store: storyStore });

    progressService.initializeCampaignProfile({
      campaignId: campaign.id,
      contentVersion: campaign.contentVersion,
      playerName: 'First Clerk',
    });

    const activeHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(StoryModeScreen, {
        onNavigate: () => {},
        progressService,
        deckService,
      })
    );
    assert.ok(activeHtml.includes('data-testid="story-new-campaign-btn"'));
    assert.ok(activeHtml.includes('Start New Campaign'));

    // Explicit reset returns campaign to NEW_CAMPAIGN without modifying saved decks
    progressService.resetCampaignProgress(campaign.id);
    assert.equal(kvStore.getItem(SAVED_DECKS_STORAGE_KEY), savedBefore);
    assert.deepEqual(resolveStoryNameGateState(progressService.getCampaignProgress(campaign.id)), {
      mode: 'NEW_CAMPAIGN',
      lockedPlayerName: null,
    });

    const resetHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(StoryModeScreen, {
        onNavigate: () => {},
        progressService,
        deckService,
      })
    );
    assert.ok(resetHtml.includes('data-testid="story-name-setup-modal"'));
    assert.ok(resetHtml.includes('Start Shift'));
  });

  test('5. Matt check-in strip renders Matt portrait and stage-appropriate Rookie quips across all 8 stages', () => {
    const campaign = FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN;
    const starterDeck = buildEphemeralProvidedStarterDeck(campaign)!;
    const { deckService } = createIsolatedDeckService([starterDeck], starterDeck.id);
    const storyStore = new MemoryStoryStore();
    const progressService = new StoryProgressService({ store: storyStore });

    progressService.initializeCampaignProfile({
      campaignId: campaign.id,
      contentVersion: campaign.contentVersion,
      playerName: 'Taylor',
    });

    for (const stage of campaign.stages) {
      const q = resolveCampaignGuideCheckIn(campaign, {
        stageId: stage.id,
        isCampaignCompleted: false,
      });
      assert.ok(q && q.includes('Rookie'), `Stage ${stage.order} check-in should address Rookie`);
    }
    const completionQ = resolveCampaignGuideCheckIn(campaign, {
      stageId: null,
      isCampaignCompleted: true,
    });
    assert.ok(completionQ && completionQ.includes('Rookie'));

    const html = ReactDOMServer.renderToStaticMarkup(
      React.createElement(StoryModeScreen, {
        onNavigate: () => {},
        progressService,
        deckService,
      })
    );
    assert.ok(html.includes('data-testid="story-guide-checkin-banner"'));
    assert.ok(html.includes('Matt · Booking Centre Supervisor'));
    assert.ok(html.includes('/assets/story/matt_default.png'));
    assert.ok(html.includes('Welcome to your first shift, Rookie!'));
  });

  test('6. EncounterBriefingModal renders Matt portrait beside his dialogue in intro/pre-match briefing', () => {
    const base = FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN;
    const stage1 = base.stages[0];
    const enc1 = stage1.encounters[0];
    const customCampaign: CampaignDefinition = {
      ...base,
      stages: [
        {
          ...stage1,
          introSequence: {
            id: 'stage-1-matt-test-intro',
            lines: [
              {
                speakerId: 'matt-supervisor',
                text: "Don't worry, Rookie. Everything is completely under control. I think.",
              },
            ],
          },
        },
        ...base.stages.slice(1),
      ],
    };
    const starterDeck = buildEphemeralProvidedStarterDeck(customCampaign)!;

    const briefingHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(EncounterBriefingModal, {
        campaign: customCampaign,
        stage: customCampaign.stages[0],
        encounter: enc1,
        encounterIndex: 0,
        isReplay: false,
        deckResolution: {
          resolved: true,
          deck: starterDeck,
          source: 'PROVIDED_STARTER',
          usedFallback: true,
          fallbackReason: 'EXPLICIT_STARTER_SELECTED',
          requiresPlayerChoice: false,
          validationErrors: [],
        },
        deckOptions: [],
        isResolvingDeck: false,
        isDeckPickerOpen: false,
        hasConfirmedChoice: true,
        deckChoiceError: null,
        isLaunchingEncounter: false,
        launchError: null,
        placeholderLaunchInfo: null,
        startEncounterDisabled: false,
        onClose: () => {},
        onToggleDeckPicker: () => {},
        onSelectDeck: () => {},
        onOpenDeckBuilder: () => {},
        onStartEncounter: () => {},
      })
    );

    assert.ok(briefingHtml.includes('data-speaker-id="matt-supervisor"'));
    assert.ok(briefingHtml.includes('/assets/story/matt_default.png'));
    assert.ok(briefingHtml.includes('Matt — Booking Centre Supervisor'));
    assert.ok(briefingHtml.includes('Everything is completely under control'));
  });

  test('7. BattlefieldScreen renders Matt commentary + portrait on Story win/loss and keeps normal PLAY isolated', () => {
    const base = FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN;
    const customCampaign: CampaignDefinition = {
      ...base,
      id: 'stage6b-matt-finish-test-campaign',
      stages: [
        {
          ...base.stages[0],
          encounters: [
            {
              ...base.stages[0].encounters[0],
              postVictoryDialogue: {
                id: 'stage6b-win',
                lines: [
                  {
                    speakerId: 'matt-supervisor',
                    text: "Fantastic work, Rookie! We've only lost three booking stations and half the department!",
                  },
                ],
              },
              postDefeatDialogue: {
                id: 'stage6b-loss',
                lines: [
                  {
                    speakerId: 'matt-supervisor',
                    text: 'That counts as a strategic tactical nap, Rookie! Let us tweak the roster and try again!',
                  },
                ],
              },
            },
            ...base.stages[0].encounters.slice(1),
          ],
        },
        ...base.stages.slice(1),
      ],
    };
    const regRes = campaignRegistry.register(customCampaign, {
      cardCatalog: OFFICIAL_SET_1_CARDS,
    });
    assert.equal(regRes.registered, true);

    try {
      const starterDeck = buildEphemeralProvidedStarterDeck(customCampaign)!;
      const session = makeStorySession(customCampaign, starterDeck);

      // Victory with Matt portrait
      const winState = {
        ...createInitialDemoState(),
        matchId: session.matchId,
        isMatchFinished: true,
        winner: 'PLAYER' as const,
      };
      const winOutcome: StoryOutcomeSummary = {
        matchId: session.matchId,
        campaignId: customCampaign.id,
        stageId: session.context.stageId,
        encounterId: session.context.encounterId,
        encounterTitle: session.context.encounterTitle,
        winner: 'PLAYER',
        isVictory: true,
        isReplay: false,
        isFirstTimeStageClear: false,
        isFirstTimeCampaignClear: false,
        newlyClaimedRewardIds: [],
        saveSucceeded: true,
        isPersistent: true,
        turnCount: 6,
        recordedAt: '2026-12-01T15:01:00.000Z',
      };

      const winHtml = ReactDOMServer.renderToStaticMarkup(
        React.createElement(BattlefieldScreen, {
          state: winState,
          initialViewMode: '2D',
          onAdvancePhase: () => {},
          onPlayCard: () => true,
          onExecuteAttack: () => true,
          onExpediteTicket: () => {},
          onResetDemo: () => {},
          storySession: session,
          storyOutcome: winOutcome,
        })
      );
      assert.ok(winHtml.includes('data-testid="story-victory-dialogue"'));
      assert.ok(winHtml.includes('data-speaker-id="matt-supervisor"'));
      assert.ok(winHtml.includes('/assets/story/matt_default.png'));
      assert.ok(winHtml.includes('Fantastic work, Rookie!'));

      // Defeat with explicit postDefeatDialogue + Matt portrait
      const defeatState = {
        ...winState,
        winner: 'OPPONENT' as const,
      };
      const defeatOutcome: StoryOutcomeSummary = {
        ...winOutcome,
        winner: 'OPPONENT',
        isVictory: false,
      };
      const defeatHtml = ReactDOMServer.renderToStaticMarkup(
        React.createElement(BattlefieldScreen, {
          state: defeatState,
          initialViewMode: '2D',
          onAdvancePhase: () => {},
          onPlayCard: () => true,
          onExecuteAttack: () => true,
          onExpediteTicket: () => {},
          onResetDemo: () => {},
          storySession: session,
          storyOutcome: defeatOutcome,
        })
      );
      assert.ok(defeatHtml.includes('data-testid="story-defeat-dialogue"'));
      assert.ok(defeatHtml.includes('/assets/story/matt_default.png'));
      assert.ok(defeatHtml.includes('strategic tactical nap, Rookie!'));

      // Default campaign encounter without explicit postDefeatDialogue gets encouraging Matt fallback
      const defaultSession = makeStorySession(base, starterDeck);
      const fallbackPres = resolveStoryFinishPresentation({
        stateMatchId: defaultSession.matchId,
        stateWinner: 'OPPONENT',
        storySession: defaultSession,
        storyOutcome: {
          ...defeatOutcome,
          matchId: defaultSession.matchId,
          campaignId: base.id,
        },
      });
      assert.equal(fallbackPres.isStoryMatch, true);
      if (fallbackPres.isStoryMatch) {
        assert.equal(fallbackPres.postDefeatDialogueLines.length, 1);
        assert.equal(fallbackPres.postDefeatDialogueLines[0].speakerId, 'matt-supervisor');
        assert.equal(
          fallbackPres.postDefeatDialogueLines[0].portrait?.src,
          '/assets/story/matt_default.png'
        );
      }

      // Normal PLAY mode stays completely isolated
      const playHtml = ReactDOMServer.renderToStaticMarkup(
        React.createElement(BattlefieldScreen, {
          state: { ...createInitialDemoState(), isMatchFinished: true, winner: 'PLAYER' },
          initialViewMode: '2D',
          onAdvancePhase: () => {},
          onPlayCard: () => true,
          onExecuteAttack: () => true,
          onExpediteTicket: () => {},
          onResetDemo: () => {},
          storySession: null,
          storyOutcome: null,
        })
      );
      assert.equal(playHtml.includes('data-testid="story-victory-modal"'), false);
      assert.equal(playHtml.includes('data-testid="story-defeat-modal"'), false);
      assert.equal(playHtml.includes('data-testid="story-victory-dialogue"'), false);
      assert.equal(playHtml.includes('data-testid="story-defeat-dialogue"'), false);
      assert.equal(playHtml.includes('/assets/story/matt_default.png'), false);
    } finally {
      campaignRegistry.unregister(customCampaign.id);
    }
  });
});
