/**
 * BOOKING WARS — Story Mode Stage 6B.5 Tests
 * Data-Driven Guide, Act Titles, Alternate Guide & No-Guide Campaign Compatibility
 */

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import ReactDOMServer from 'react-dom/server';

import {
  BLANK_CAMPAIGN_TEMPLATE,
  CampaignDefinition,
  FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN,
  MemoryStoryStore,
  STORY_CAMPAIGN_SCHEMA_VERSION,
  StoryOutcomeSummary,
  StoryProgressService,
  buildEphemeralProvidedStarterDeck,
  campaignRegistry,
  defineCampaign,
  getStoryCustomDeckId,
  validateCampaignDefinition,
} from '../../story';
import { OFFICIAL_SET_1_CARDS } from '../../officialSet1';
import {
  MemoryKeyValueStore,
  SAVED_DECKS_STORAGE_KEY,
  SavedDeck,
  SavedDeckService,
} from '../savedDeckService';
import { createInitialDemoState } from '../../mock_controller';
import {
  EncounterBriefingModal,
  StoryModeScreen,
  formatActDisplayTitle,
  resolveCampaignGuideCheckIn,
} from '../../screens/StoryModeScreen';
import { BattlefieldScreen, resolveStoryFinishPresentation } from '../../screens/BattlefieldScreen';
import { resolveStoryDeckBuilderContext } from '../../../App';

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
    deckService: new SavedDeckService(kvStore, true),
  };
}

function makeTemplateDeckCards() {
  return [...BLANK_CAMPAIGN_TEMPLATE.stages[0].encounters[0].opponentDeck.strategy === 'FIXED_ROSTER'
    ? BLANK_CAMPAIGN_TEMPLATE.stages[0].encounters[0].opponentDeck.cards
    : []];
}

function makeTempAlternateGuideCampaign(): CampaignDefinition {
  const legalCards = makeTemplateDeckCards();
  return defineCampaign({
    schemaVersion: STORY_CAMPAIGN_SCHEMA_VERSION,
    id: 'temp-winter-festival-campaign',
    contentVersion: '1.0.0',
    order: 98,
    status: 'DRAFT',
    title: 'Winter Studio Clash',
    subtitle: 'Season 2 Preview Campaign',
    synopsis: 'A completely separate campaign starring Elena as campaign mentor.',
    difficultyBand: 'STANDARD',
    presentation: {
      defaultBattlefieldTheme: 'FILM_STUDIO',
      accentTheme: 'CHAOS',
    },
    deckPolicy: {
      mode: 'HYBRID',
      allowArchiveImportedCards: true,
      starterCardPoolIds: legalCards.map((c) => c.cardId),
      providedDeck: {
        id: 'temp_starter_winter_clash',
        name: 'Winter Apprentice Starter',
        cards: legalCards,
      },
    },
    guideCharacterId: 'mentor-elena',
    playerTitle: 'Apprentice',
    actTitles: {
      'CH I': 'Chapter I — Snowbound Stage',
      'CH II': 'Chapter II — Spotlight Finale',
    },
    guideConfig: {
      setupTitle: 'Festival Sign-In',
      setupWelcome: 'Welcome, Apprentice! Sign the festival ledger to lock your call sheet.',
      legacyWelcome: 'Welcome back, Apprentice! Confirm your name on the call sheet.',
      completionCheckIn: 'Splendid festival run, Apprentice!',
      defaultDefeatLine: 'Take a breather, Apprentice — review the call sheet and take the stage again!',
    },
    characters: {
      'mentor-elena': {
        id: 'mentor-elena',
        name: 'Director Elena',
        title: 'Stagehand Mentor',
        department: 'CHAOS',
        role: 'ALLY',
        portraits: { default: '/assets/story/elena_placeholder.png' },
      },
      'temp-villain': {
        id: 'temp-villain',
        name: 'Frost Rig Operator',
        title: 'Lightboard Challenger',
        department: 'TECH',
        role: 'OPPONENT',
      },
    },
    stages: [
      {
        id: 'ch1-stage-1',
        order: 1,
        actLabel: 'CH I',
        title: 'Frost on Stage B',
        locationName: 'Soundstage B',
        summary: 'Restore studio spotlights.',
        guideCheckIn: 'Mind the icy catwalks, Apprentice!',
        encounters: [
          {
            id: 'ch1-e1',
            title: 'Spotlight Check',
            kind: 'STANDARD',
            opponentCharacterId: 'temp-villain',
            difficulty: 'FIRST_YEAR',
            opponentDeck: {
              strategy: 'FIXED_ROSTER',
              deckName: 'Lightboard Deck',
              cards: legalCards,
            },
            preMatchDialogue: {
              id: 'ch1-e1-pre',
              lines: [
                {
                  speakerId: 'mentor-elena',
                  text: 'Keep the spotlight cables untangled, Apprentice.',
                },
              ],
            },
          },
        ],
        rewards: [],
      },
      {
        id: 'ch2-stage-2',
        order: 2,
        actLabel: 'CH II',
        title: 'Curtain Call',
        locationName: 'Grand Soundstage',
        summary: 'Clear the final rehearsal.',
        guideCheckIn: 'Final rehearsal awaits, Apprentice!',
        unlockRule: { requiresCompletedStageIds: ['ch1-stage-1'] },
        encounters: [
          {
            id: 'ch2-e1',
            title: 'Curtain Clash',
            kind: 'BOSS',
            opponentCharacterId: 'temp-villain',
            difficulty: 'WORK_STUDY',
            opponentDeck: {
              strategy: 'FIXED_ROSTER',
              deckName: 'Curtain Deck',
              cards: legalCards,
            },
          },
        ],
        rewards: [],
      },
    ],
  });
}

function makeTempNoGuideCampaign(): CampaignDefinition {
  const legalCards = makeTemplateDeckCards();
  return defineCampaign({
    schemaVersion: STORY_CAMPAIGN_SCHEMA_VERSION,
    id: 'temp-noguide- gauntlet',
    contentVersion: '1.0.0',
    order: 97,
    status: 'DRAFT',
    title: 'Silent Arena Gauntlet',
    subtitle: 'Four-Act Variable Structure',
    synopsis: 'A campaign with zero guide character and four custom acts.',
    difficultyBand: 'VETERAN',
    presentation: {
      defaultBattlefieldTheme: 'CHRISTMAS_FANTASY',
      accentTheme: 'TECH',
    },
    deckPolicy: {
      mode: 'HYBRID',
      allowArchiveImportedCards: true,
      starterCardPoolIds: legalCards.map((c) => c.cardId),
      providedDeck: {
        id: 'temp_starter_noguide',
        name: 'Gauntlet Default Deck',
        cards: legalCards,
      },
    },
    actTitles: {
      'P1': 'Part 1 — Gate',
      'P2': 'Part 2 — Spire',
      'P3': 'Part 3 — Vault',
      'P4': 'Part 4 — Summit',
    },
    characters: {
      'gauntlet-foe': {
        id: 'gauntlet-foe',
        name: 'Iron Sentinel',
        title: 'Gauntlet Guard',
        department: 'ADMIN',
        role: 'OPPONENT',
      },
    },
    stages: ['P1', 'P2', 'P3', 'P4'].map((act, idx) => ({
      id: `ng-stage-${idx + 1}`,
      order: idx + 1,
      actLabel: act,
      title: `Trial ${idx + 1}`,
      locationName: `Chamber ${idx + 1}`,
      summary: `Pass Trial ${idx + 1}.`,
      unlockRule: idx > 0 ? { requiresCompletedStageIds: [`ng-stage-${idx}`] } : undefined,
      encounters: [
        {
          id: `ng-e-${idx + 1}`,
          title: `Trial Encounter ${idx + 1}`,
          kind: idx === 3 ? ('BOSS' as const) : ('STANDARD' as const),
          opponentCharacterId: 'gauntlet-foe',
          difficulty: 'FIRST_YEAR' as const,
          opponentDeck: {
            strategy: 'FIXED_ROSTER' as const,
            deckName: 'Sentinel Deck',
            cards: legalCards,
          },
        },
      ],
      rewards: [],
    })),
  });
}

describe('Story Mode Stage 6B.5 — Data-Driven Guide & Campaign Metadata Cleanup', () => {
  test('1. Original campaign & refreshed BLANK_CAMPAIGN_TEMPLATE pass validation; bad guideCharacterId fails', () => {
    const base = FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN;
    const baseVal = validateCampaignDefinition(base, { cardCatalog: OFFICIAL_SET_1_CARDS });
    assert.equal(baseVal.valid, true, baseVal.errors.join('; '));
    assert.equal(baseVal.completeness, 'COMPLETE');
    assert.ok(campaignRegistry.getById(base.id));

    const tmplVal = validateCampaignDefinition(BLANK_CAMPAIGN_TEMPLATE, {
      cardCatalog: OFFICIAL_SET_1_CARDS,
    });
    assert.equal(tmplVal.valid, true, tmplVal.errors.join('; '));
    assert.equal(
      BLANK_CAMPAIGN_TEMPLATE.stages[0].rewards?.some((r) => r.type === 'TITLE_BADGE') ?? false,
      false,
      'BLANK_CAMPAIGN_TEMPLATE should not retain obsolete TITLE_BADGE example'
    );

    const invalidGuideCampaign: CampaignDefinition = {
      ...BLANK_CAMPAIGN_TEMPLATE,
      id: 'bad-guide-ref',
      guideCharacterId: 'non-existent-guide',
    };
    const invalidVal = validateCampaignDefinition(invalidGuideCampaign, {
      cardCatalog: OFFICIAL_SET_1_CARDS,
    });
    assert.equal(invalidVal.valid, false);
    assert.ok(invalidVal.errors.some((e) => e.includes('guideCharacterId')));
  });

  test('2. Fall of the Booking Centre preserves all 8 stage check-ins, completion quote, Matt portrait, setup & defeat fallbacks, and dynamic acts', () => {
    const campaign = FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN;
    assert.equal(campaign.guideCharacterId, 'matt-supervisor');
    assert.equal(campaign.playerTitle, 'Rookie');
    assert.equal(formatActDisplayTitle('ACT I', campaign.actTitles), 'Act I — The Rookie');
    assert.equal(formatActDisplayTitle('ACT II', campaign.actTitles), 'Act II — Under Pressure');
    assert.equal(formatActDisplayTitle('ACT III', campaign.actTitles), 'Act III — The Final Push');

    assert.equal(campaign.stages.length, 8);
    for (const stage of campaign.stages) {
      const checkIn = resolveCampaignGuideCheckIn(campaign, {
        stageId: stage.id,
        isCampaignCompleted: false,
      });
      assert.ok(checkIn && checkIn.length > 0, `Expected guideCheckIn on ${stage.id}`);
    }
    assert.ok(
      resolveCampaignGuideCheckIn(campaign, { stageId: null, isCampaignCompleted: true })?.includes(
        'Rookie'
      )
    );

    const starterDeck = buildEphemeralProvidedStarterDeck(campaign)!;
    const s1e1 = campaign.stages[0].encounters[0];
    const pres = resolveStoryFinishPresentation({
      stateMatchId: 'm-default-defeat',
      stateWinner: 'OPPONENT',
      storySession: {
        matchId: 'm-default-defeat',
        playerDeck: starterDeck,
        context: {
          isStoryMatch: true,
          matchId: 'm-default-defeat',
          campaignId: campaign.id,
          campaignTitle: campaign.title,
          contentVersion: campaign.contentVersion,
          stageId: campaign.stages[0].id,
          stageOrder: 1,
          stageTitle: campaign.stages[0].title,
          encounterId: s1e1.id,
          encounterTitle: s1e1.title,
          encounterKind: s1e1.kind,
          opponentCharacterId: s1e1.opponentCharacterId,
          opponentName: 'Bram',
          opponentDepartment: 'ADMIN',
          difficulty: 'FIRST_YEAR',
          battlefieldTheme: 'RENTAL_CENTRE',
          playerDeckId: starterDeck.id,
          playerDeckName: starterDeck.name,
          playerDeckSource: 'PROVIDED_STARTER',
          opponentDeckName: 'Intake Desk Standard',
        },
        launchedAt: '2026-12-01T15:20:00.000Z',
      },
      storyOutcome: {
        matchId: 'm-default-defeat',
        campaignId: campaign.id,
        stageId: campaign.stages[0].id,
        encounterId: s1e1.id,
        encounterTitle: s1e1.title,
        winner: 'OPPONENT',
        isVictory: false,
        isReplay: false,
        isFirstTimeStageClear: false,
        isFirstTimeCampaignClear: false,
        newlyClaimedRewardIds: [],
        saveSucceeded: true,
        isPersistent: true,
        turnCount: 4,
        recordedAt: '2026-12-01T15:20:00.000Z',
      },
    });
    assert.equal(pres.isStoryMatch, true);
    if (pres.isStoryMatch) {
      assert.equal(pres.postDefeatDialogueLines.length, 1);
      assert.equal(pres.postDefeatDialogueLines[0].speakerId, 'matt-supervisor');
      assert.equal(pres.postDefeatDialogueLines[0].portrait?.src, '/assets/story/matt_default.png');
    }
  });

  test('3. Alternate campaign with different guide, playerTitle, and 2 custom acts renders cleanly without Matt or Rookie', () => {
    const alt = makeTempAlternateGuideCampaign();
    const reg = campaignRegistry.register(alt, { cardCatalog: OFFICIAL_SET_1_CARDS });
    assert.equal(reg.registered, true, reg.validation.errors.join('; '));

    try {
      const starterDeck = buildEphemeralProvidedStarterDeck(alt)!;
      const { deckService } = createIsolatedDeckService([starterDeck], starterDeck.id);
      const store = new MemoryStoryStore();
      const progressService = new StoryProgressService({ store });

      // Setup modal shows Elena + Festival Sign-In (zero Matt)
      const setupHtml = ReactDOMServer.renderToStaticMarkup(
        React.createElement(StoryModeScreen, {
          onNavigate: () => {},
          campaignId: alt.id,
          progressService,
          deckService,
        })
      );
      assert.ok(setupHtml.includes('Festival Sign-In'));
      assert.ok(setupHtml.includes('Director Elena'));
      assert.ok(setupHtml.includes('/assets/story/elena_placeholder.png'));
      assert.equal(setupHtml.includes('Matt'), false);
      assert.equal(setupHtml.includes('Rookie'), false);

      // Register name -> Staff ID shows Apprentice, Hub shows Elena check-in & Chapter act titles
      progressService.initializeCampaignProfile({
        campaignId: alt.id,
        contentVersion: alt.contentVersion,
        playerName: 'Sora',
      });
      const hubHtml = ReactDOMServer.renderToStaticMarkup(
        React.createElement(StoryModeScreen, {
          onNavigate: () => {},
          campaignId: alt.id,
          progressService,
          deckService,
        })
      );
      assert.ok(hubHtml.includes('data-testid="story-player-staff-id"'));
      assert.ok(hubHtml.includes('Sora'));
      assert.ok(hubHtml.includes('Apprentice'));
      assert.ok(hubHtml.includes('Chapter I — Snowbound Stage'));
      assert.ok(hubHtml.includes('Chapter II — Spotlight Finale'));
      assert.ok(hubHtml.includes('data-testid="story-guide-checkin-banner"'));
      assert.ok(hubHtml.includes('Mind the icy catwalks, Apprentice!'));
      assert.equal(hubHtml.includes('Matt'), false);
      assert.equal(hubHtml.includes('Rookie'), false);

      // Briefing highlights alternate guide Elena with portrait
      const briefingHtml = ReactDOMServer.renderToStaticMarkup(
        React.createElement(EncounterBriefingModal, {
          campaign: alt,
          stage: alt.stages[0],
          encounter: alt.stages[0].encounters[0],
          encounterIndex: 0,
          isReplay: false,
          deckResolution: null,
          deckOptions: [],
          isResolvingDeck: false,
          isDeckPickerOpen: false,
          hasConfirmedChoice: false,
          deckChoiceError: null,
          isLaunchingEncounter: false,
          launchError: null,
          placeholderLaunchInfo: null,
          startEncounterDisabled: true,
          onClose: () => {},
          onToggleDeckPicker: () => {},
          onSelectDeck: () => {},
          onOpenDeckBuilder: () => {},
          onStartEncounter: () => {},
        })
      );
      assert.ok(briefingHtml.includes('data-speaker-id="mentor-elena"'));
      assert.ok(briefingHtml.includes('/assets/story/elena_placeholder.png'));

      // Defeat modal uses Elena's defaultDefeatLine and portrait
      const defeatSession = {
        matchId: 'alt-defeat-1',
        playerDeck: starterDeck,
        context: {
          isStoryMatch: true as const,
          matchId: 'alt-defeat-1',
          campaignId: alt.id,
          campaignTitle: alt.title,
          contentVersion: alt.contentVersion,
          stageId: alt.stages[0].id,
          stageOrder: 1,
          stageTitle: alt.stages[0].title,
          encounterId: alt.stages[0].encounters[0].id,
          encounterTitle: alt.stages[0].encounters[0].title,
          encounterKind: 'STANDARD' as const,
          opponentCharacterId: 'temp-villain',
          opponentName: 'Frost Rig Operator',
          opponentDepartment: 'TECH' as const,
          difficulty: 'FIRST_YEAR' as const,
          battlefieldTheme: 'FILM_STUDIO' as const,
          playerDeckId: starterDeck.id,
          playerDeckName: starterDeck.name,
          playerDeckSource: 'PROVIDED_STARTER' as const,
          opponentDeckName: 'Lightboard Deck',
        },
        launchedAt: '2026-12-01T15:20:00.000Z',
      };
      const defeatOutcome: StoryOutcomeSummary = {
        matchId: 'alt-defeat-1',
        campaignId: alt.id,
        stageId: alt.stages[0].id,
        encounterId: alt.stages[0].encounters[0].id,
        encounterTitle: alt.stages[0].encounters[0].title,
        winner: 'OPPONENT',
        isVictory: false,
        isReplay: false,
        isFirstTimeStageClear: false,
        isFirstTimeCampaignClear: false,
        newlyClaimedRewardIds: [],
        saveSucceeded: true,
        isPersistent: true,
        turnCount: 3,
        recordedAt: '2026-12-01T15:20:00.000Z',
      };
      const defeatHtml = ReactDOMServer.renderToStaticMarkup(
        React.createElement(BattlefieldScreen, {
          state: { ...createInitialDemoState(), matchId: 'alt-defeat-1', isMatchFinished: true, winner: 'OPPONENT' },
          initialViewMode: '2D',
          onAdvancePhase: () => {},
          onPlayCard: () => true,
          onExecuteAttack: () => true,
          onExpediteTicket: () => {},
          onResetDemo: () => {},
          storySession: defeatSession,
          storyOutcome: defeatOutcome,
        })
      );
      assert.ok(defeatHtml.includes('data-testid="story-defeat-dialogue"'));
      assert.ok(defeatHtml.includes('/assets/story/elena_placeholder.png'));
      assert.ok(defeatHtml.includes('Take a breather, Apprentice'));
      assert.equal(defeatHtml.includes('Matt'), false);
    } finally {
      campaignRegistry.unregister(alt.id);
    }
  });

  test('4. No-guide 4-act campaign works cleanly, hides guide banners/portraits, and wires Deck Builder dynamically', () => {
    const noGuide = makeTempNoGuideCampaign();
    const reg = campaignRegistry.register(noGuide, { cardCatalog: OFFICIAL_SET_1_CARDS });
    assert.equal(reg.registered, true, reg.validation.errors.join('; '));

    try {
      const starterDeck = buildEphemeralProvidedStarterDeck(noGuide)!;
      const { deckService } = createIsolatedDeckService([starterDeck], starterDeck.id);
      const store = new MemoryStoryStore();
      const progressService = new StoryProgressService({ store });

      const setupHtml = ReactDOMServer.renderToStaticMarkup(
        React.createElement(StoryModeScreen, {
          onNavigate: () => {},
          campaignId: noGuide.id,
          progressService,
          deckService,
        })
      );
      assert.ok(setupHtml.includes('Campaign Check-In'));
      assert.equal(setupHtml.includes('data-testid="story-guide-checkin-banner"'), false);
      assert.equal(setupHtml.includes('matt_default.png'), false);

      progressService.initializeCampaignProfile({
        campaignId: noGuide.id,
        contentVersion: noGuide.contentVersion,
        playerName: 'Kai',
      });
      const hubHtml = ReactDOMServer.renderToStaticMarkup(
        React.createElement(StoryModeScreen, {
          onNavigate: () => {},
          campaignId: noGuide.id,
          progressService,
          deckService,
        })
      );
      assert.ok(hubHtml.includes('Part 1 — Gate'));
      assert.ok(hubHtml.includes('Part 4 — Summit'));
      assert.equal(hubHtml.includes('data-testid="story-guide-checkin-banner"'), false);
      assert.equal(hubHtml.includes('matt_default.png'), false);

      // Defeat modal renders cleanly without empty portrait or defeat dialogue container
      const defeatSession = {
        matchId: 'ng-defeat-1',
        playerDeck: starterDeck,
        context: {
          isStoryMatch: true as const,
          matchId: 'ng-defeat-1',
          campaignId: noGuide.id,
          campaignTitle: noGuide.title,
          contentVersion: noGuide.contentVersion,
          stageId: noGuide.stages[0].id,
          stageOrder: 1,
          stageTitle: noGuide.stages[0].title,
          encounterId: noGuide.stages[0].encounters[0].id,
          encounterTitle: noGuide.stages[0].encounters[0].title,
          encounterKind: 'STANDARD' as const,
          opponentCharacterId: 'gauntlet-foe',
          opponentName: 'Iron Sentinel',
          opponentDepartment: 'ADMIN' as const,
          difficulty: 'FIRST_YEAR' as const,
          battlefieldTheme: 'CHRISTMAS_FANTASY' as const,
          playerDeckId: starterDeck.id,
          playerDeckName: starterDeck.name,
          playerDeckSource: 'PROVIDED_STARTER' as const,
          opponentDeckName: 'Sentinel Deck',
        },
        launchedAt: '2026-12-01T15:20:00.000Z',
      };
      const defeatHtml = ReactDOMServer.renderToStaticMarkup(
        React.createElement(BattlefieldScreen, {
          state: { ...createInitialDemoState(), matchId: 'ng-defeat-1', isMatchFinished: true, winner: 'OPPONENT' },
          initialViewMode: '2D',
          onAdvancePhase: () => {},
          onPlayCard: () => true,
          onExecuteAttack: () => true,
          onExpediteTicket: () => {},
          onResetDemo: () => {},
          storySession: defeatSession,
          storyOutcome: {
            matchId: 'ng-defeat-1',
            campaignId: noGuide.id,
            stageId: noGuide.stages[0].id,
            encounterId: noGuide.stages[0].encounters[0].id,
            encounterTitle: noGuide.stages[0].encounters[0].title,
            winner: 'OPPONENT',
            isVictory: false,
            isReplay: false,
            isFirstTimeStageClear: false,
            isFirstTimeCampaignClear: false,
            newlyClaimedRewardIds: [],
            saveSucceeded: true,
            isPersistent: true,
            turnCount: 2,
            recordedAt: '2026-12-01T15:20:00.000Z',
          },
        })
      );
      assert.ok(defeatHtml.includes('data-testid="story-defeat-modal"'));
      assert.equal(defeatHtml.includes('data-testid="story-defeat-dialogue"'), false);
      assert.equal(defeatHtml.includes('matt_default.png'), false);

      // App.tsx Deck Builder context resolves dynamic campaignId cleanly
      const ctx = resolveStoryDeckBuilderContext({
        campaignId: noGuide.id,
        registry: campaignRegistry,
        progressService,
        officialCardIds: OFFICIAL_SET_1_CARDS.map((c) => c.playableCardId),
      });
      assert.ok(ctx);
      assert.equal(ctx.campaignId, noGuide.id);
      assert.equal(ctx.campaignTitle, noGuide.title);
      assert.equal(ctx.initialDeck.id, getStoryCustomDeckId(noGuide.id));
    } finally {
      campaignRegistry.unregister(noGuide.id);
    }
  });
});
