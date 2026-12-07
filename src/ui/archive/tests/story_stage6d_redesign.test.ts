/**
 * BOOKING WARS — Story Mode Stage 6D-B Redesign Tests
 * Hearthstone Adventure Hub Architecture, Stage Accordion, Boss Framing,
 * Reusable Multi-Act / Alternate-Guide / No-Guide Support & Baseline Content Integrity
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
  StoryProgressService,
  buildEphemeralProvidedStarterDeck,
  campaignRegistry,
  defineCampaign,
  evaluateCampaignProgress,
} from '../../story';
import { OFFICIAL_SET_1_CARDS } from '../../officialSet1';
import {
  MemoryKeyValueStore,
  SAVED_DECKS_STORAGE_KEY,
  SavedDeck,
  SavedDeckService,
} from '../savedDeckService';
import {
  StoryModeScreen,
  getDefaultExpandedStageId,
  groupStagesByAct,
} from '../../screens/StoryModeScreen';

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
  return new SavedDeckService(kvStore, true);
}

function makeLegalCards() {
  const deck = BLANK_CAMPAIGN_TEMPLATE.stages[0].encounters[0].opponentDeck;
  return deck.strategy === 'FIXED_ROSTER' ? [...deck.cards] : [];
}

function makeAltGuideCampaign(): CampaignDefinition {
  const legalCards = makeLegalCards();
  return defineCampaign({
    schemaVersion: STORY_CAMPAIGN_SCHEMA_VERSION,
    id: 'stage6d-temp-alt-guide',
    contentVersion: '1.0.0',
    order: 95,
    status: 'DRAFT',
    title: 'Midnight Ledger Trials',
    subtitle: 'Season 2 Preview',
    synopsis: 'A multi-chapter campaign led by Archivist Sera.',
    difficultyBand: 'STANDARD',
    presentation: {
      defaultBattlefieldTheme: 'FILM_STUDIO',
      accentTheme: 'TECH',
    },
    deckPolicy: {
      mode: 'HYBRID',
      allowArchiveImportedCards: true,
      starterCardPoolIds: legalCards.map((c) => c.cardId),
      providedDeck: {
        id: 'temp_starter_6d_alt',
        name: 'Apprentice Starter',
        cards: legalCards,
      },
    },
    guideCharacterId: 'guide-sera',
    playerTitle: 'Initiates',
    actTitles: {
      'ARC I': 'Arc I — Neon Basement',
      'ARC II': 'Arc II — Rooftop Archive',
    },
    guideConfig: {
      setupTitle: 'Guild Ledger Entry',
      setupWelcome: 'Welcome! Register your guild name before your first trial.',
      legacyWelcome: 'Confirm your guild name.',
      completionCheckIn: 'Every trial is sealed.',
      defaultDefeatLine: 'Regroup and try the encounter once more!',
    },
    characters: {
      'guide-sera': {
        id: 'guide-sera',
        name: 'Archivist Sera',
        title: 'Keeper of Seals',
        department: 'TECH',
        role: 'ALLY',
        portraits: { default: '/assets/story/sera_placeholder.png' },
      },
      'foe-warden': {
        id: 'foe-warden',
        name: 'Basement Warden',
        title: 'Night Guard',
        department: 'ADMIN',
        role: 'OPPONENT',
      },
    },
    stages: [
      {
        id: 'arc1-s1',
        order: 1,
        actLabel: 'ARC I',
        title: 'Dimly Lit Corridor',
        locationName: 'Sub-Level B2',
        summary: 'Unlock the basement seal.',
        guideCheckIn: 'Keep your lantern lit in the corridor!',
        encounters: [
          {
            id: 'arc1-e1',
            title: 'Flicker Test',
            kind: 'STANDARD',
            opponentCharacterId: 'foe-warden',
            difficulty: 'FIRST_YEAR',
            opponentDeck: {
              strategy: 'FIXED_ROSTER',
              deckName: 'Warden Patrol',
              cards: legalCards,
            },
          },
          {
            id: 'arc1-boss',
            title: 'Vault Threshold',
            kind: 'BOSS',
            opponentCharacterId: 'foe-warden',
            difficulty: 'WORK_STUDY',
            opponentDeck: {
              strategy: 'FIXED_ROSTER',
              deckName: 'Vault Wardens',
              cards: legalCards,
            },
          },
        ],
        rewards: [],
      },
      {
        id: 'arc2-s2',
        order: 2,
        actLabel: 'ARC II',
        title: 'Signal Tower',
        locationName: 'Roof Spire',
        summary: 'Claim the rooftop beacon.',
        guideCheckIn: 'Watch the crosswinds at the top!',
        unlockRule: { requiresCompletedStageIds: ['arc1-s1'] },
        encounters: [
          {
            id: 'arc2-e1',
            title: 'Aerial Clash',
            kind: 'BOSS',
            opponentCharacterId: 'foe-warden',
            difficulty: 'DEPARTMENT_HEAD',
            opponentDeck: {
              strategy: 'FIXED_ROSTER',
              deckName: 'Spire Guard',
              cards: legalCards,
            },
          },
        ],
        rewards: [],
      },
    ],
  });
}

function makeNoGuideFourStageCampaign(): CampaignDefinition {
  const legalCards = makeLegalCards();
  return defineCampaign({
    schemaVersion: STORY_CAMPAIGN_SCHEMA_VERSION,
    id: 'stage6d-temp-noguide',
    contentVersion: '1.0.0',
    order: 96,
    status: 'DRAFT',
    title: 'Solo Iron Circuit',
    subtitle: 'Zero-Guide Campaign',
    synopsis: 'Four stages across two custom parts without any companion guide.',
    difficultyBand: 'VETERAN',
    presentation: {
      defaultBattlefieldTheme: 'CHRISTMAS_FANTASY',
      accentTheme: 'CHAOS',
    },
    deckPolicy: {
      mode: 'HYBRID',
      allowArchiveImportedCards: true,
      starterCardPoolIds: legalCards.map((c) => c.cardId),
      providedDeck: {
        id: 'temp_starter_6d_noguide',
        name: 'Circuit Deck',
        cards: legalCards,
      },
    },
    actTitles: {
      'PART A': 'Part A — Opening Ring',
      'PART B': 'Part B — Final Ring',
    },
    characters: {
      'circuit-foe': {
        id: 'circuit-foe',
        name: 'Automated Arbiter',
        title: 'Circuit Construct',
        department: 'TECH',
        role: 'OPPONENT',
      },
    },
    stages: ['PART A', 'PART A', 'PART B', 'PART B'].map((act, idx) => ({
      id: `circuit-s-${idx + 1}`,
      order: idx + 1,
      actLabel: act,
      title: `Ring ${idx + 1}`,
      locationName: `Sector ${idx + 1}`,
      summary: `Clear Ring ${idx + 1}.`,
      unlockRule: idx > 0 ? { requiresCompletedStageIds: [`circuit-s-${idx}`] } : undefined,
      encounters: [
        {
          id: `circuit-e-${idx + 1}`,
          title: `Circuit Trial ${idx + 1}`,
          kind: idx === 3 ? ('BOSS' as const) : ('STANDARD' as const),
          opponentCharacterId: 'circuit-foe',
          difficulty: 'FIRST_YEAR' as const,
          opponentDeck: {
            strategy: 'FIXED_ROSTER' as const,
            deckName: 'Arbiter List',
            cards: legalCards,
          },
        },
      ],
      rewards: [],
    })),
  });
}

describe('Story Mode Stage 6D-B — Adventure Hub UX Redesign', () => {
  test('1. getDefaultExpandedStageId focuses current stage, then unlocked stage, then first stage', () => {
    const campaign = FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN;
    const store = new MemoryStoryStore();
    const progressService = new StoryProgressService({ store });
    progressService.initializeCampaignProfile({
      campaignId: campaign.id,
      contentVersion: campaign.contentVersion,
      playerName: 'Alex',
    });

    const evalStart = evaluateCampaignProgress(campaign, progressService.getCampaignProgress(campaign.id));
    const groupsStart = groupStagesByAct(campaign, evalStart);
    assert.equal(getDefaultExpandedStageId(groupsStart[0]), 'stage-01-first-shift');
    assert.equal(getDefaultExpandedStageId(groupsStart[1]), 'stage-03-silent-systems');
    assert.equal(getDefaultExpandedStageId(undefined), null);

    // Clear Stage 1 so Stage 2 becomes current inside Act I
    campaign.stages[0].encounters.forEach((enc, idx) => {
      const isLast = idx === campaign.stages[0].encounters.length - 1;
      progressService.recordEncounterVictory({
        campaignId: campaign.id,
        contentVersion: campaign.contentVersion,
        encounterId: enc.id,
        completedStageId: isLast ? campaign.stages[0].id : undefined,
      });
    });
    const evalAfterS1 = evaluateCampaignProgress(
      campaign,
      progressService.getCampaignProgress(campaign.id)
    );
    const groupsAfterS1 = groupStagesByAct(campaign, evalAfterS1);
    assert.equal(getDefaultExpandedStageId(groupsAfterS1[0]), 'stage-02-work-study-revolt');
  });

  test('2. Stage 6D layout hierarchy: Band 1 utility bar, Band 2 progress/tabs/intel, Band 3 spotlight & Stage 1 expanded / Stage 2 collapsed with SSR encounters intact', () => {
    const campaign = FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN;
    const starterDeck = buildEphemeralProvidedStarterDeck(campaign)!;
    const deckService = createIsolatedDeckService([starterDeck], starterDeck.id);
    const store = new MemoryStoryStore();
    const progressService = new StoryProgressService({ store });
    progressService.initializeCampaignProfile({
      campaignId: campaign.id,
      contentVersion: campaign.contentVersion,
      playerName: 'Alex',
    });

    const html = ReactDOMServer.renderToStaticMarkup(
      React.createElement(StoryModeScreen, {
        onNavigate: () => {},
        campaignId: campaign.id,
        progressService,
        deckService,
      })
    );

    // Core Band 1, Band 2, Band 3 elements & test IDs
    assert.ok(html.includes('data-testid="story-mode-screen"'));
    assert.ok(html.includes('data-testid="story-back-menu-btn"'));
    assert.ok(html.includes('data-testid="story-player-staff-id"'));
    assert.ok(html.includes('data-testid="story-open-vault-btn"'));
    assert.ok(html.includes('data-testid="story-new-campaign-btn"'));
    assert.ok(html.includes('data-testid="story-mobile-utility-toggle"'));
    assert.ok(html.includes('data-testid="story-intel-toggle"'));
    assert.ok(html.includes('role="progressbar"'));
    assert.ok(html.includes('role="tablist"'));
    assert.ok(html.includes('data-testid="story-act-tab-act-i"'));
    assert.ok(html.includes('data-testid="story-act-tab-act-ii"'));
    assert.ok(html.includes('data-testid="story-act-tab-act-iii"'));
    assert.ok(html.includes('data-testid="story-continue-btn"'));
    assert.ok(html.includes('CONTINUE ADVENTURE'));
    assert.ok(html.includes('data-testid="story-guide-checkin-banner"'));

    // Single CTA guarantee: only Continue Adventure primary gold CTA exists inside Spotlight
    const continueBtnMatches = html.match(/data-testid="story-continue-btn"/g) ?? [];
    assert.equal(continueBtnMatches.length, 1);

    // Stage Accordion: Stage 1 expanded (aria-expanded="true"), Stage 2 collapsed (aria-expanded="false")
    assert.ok(html.includes('data-testid="story-stage-toggle-stage-01-first-shift"'));
    assert.ok(
      html.includes('data-testid="story-stage-toggle-stage-01-first-shift" aria-expanded="true"') ||
        html.includes('aria-expanded="true" data-testid="story-stage-toggle-stage-01-first-shift"') ||
        /data-testid="story-stage-toggle-stage-01-first-shift"[^>]*aria-expanded="true"/.test(html)
    );
    assert.ok(
      /data-testid="story-stage-toggle-stage-02-work-study-revolt"[^>]*aria-expanded="false"/.test(
        html
      )
    );

    // Collapsed Stage 2 keeps its encounters in SSR DOM inside CSS hidden container
    assert.ok(
      /id="story-stage-body-stage-02-work-study-revolt"[^>]*class="[^"]*\bhidden\b/.test(html) ||
        /class="[^"]*\bhidden\b[^"]*"[^>]*id="story-stage-body-stage-02-work-study-revolt"/.test(
          html
        )
    );
    assert.ok(html.includes('data-testid="story-encounter-btn-s2-e1-walkout-dawn"'));

    // Boss row uses bespoke crimson-gold banner styling while Standard uses standard row framing
    assert.ok(
      /data-testid="story-encounter-btn-s1-e3-boss-gatekeeper"[^>]*data-encounter-kind="BOSS"/.test(
        html
      )
    );
    assert.ok(
      /data-testid="story-encounter-btn-s1-e3-boss-gatekeeper"[^>]*class="[^"]*story-boss-banner/.test(
        html
      )
    );
    assert.ok(
      !/data-testid="story-encounter-btn-s1-e1-unusual-welcome"[^>]*class="[^"]*story-boss-banner/.test(
        html
      )
    );
  });

  test('3. Alternate-guide & No-guide campaigns initialize Act tabs, guide framing, and Vault text dynamically', () => {
    const alt = makeAltGuideCampaign();
    const noGuide = makeNoGuideFourStageCampaign();
    const regAlt = campaignRegistry.register(alt, { cardCatalog: OFFICIAL_SET_1_CARDS });
    const regNoGuide = campaignRegistry.register(noGuide, { cardCatalog: OFFICIAL_SET_1_CARDS });
    assert.equal(regAlt.registered, true, regAlt.validation.errors.join('; '));
    assert.equal(regNoGuide.registered, true, regNoGuide.validation.errors.join('; '));

    try {
      // Alternate-guide campaign (2 custom Acts, Archivist Sera guide, zero Matt/ACT I)
      const altDeck = buildEphemeralProvidedStarterDeck(alt)!;
      const altDeckService = createIsolatedDeckService([altDeck], altDeck.id);
      const altProgress = new StoryProgressService({ store: new MemoryStoryStore() });
      altProgress.initializeCampaignProfile({
        campaignId: alt.id,
        contentVersion: alt.contentVersion,
        playerName: 'Morgan',
      });

      const altHtml = ReactDOMServer.renderToStaticMarkup(
        React.createElement(StoryModeScreen, {
          onNavigate: () => {},
          campaignId: alt.id,
          progressService: altProgress,
          deckService: altDeckService,
        })
      );
      assert.ok(altHtml.includes('data-testid="story-act-tab-arc-i"'));
      assert.ok(altHtml.includes('data-testid="story-act-tab-arc-ii"'));
      assert.ok(altHtml.includes('Arc I — Neon Basement'));
      assert.ok(altHtml.includes('Archivist Sera'));
      assert.ok(altHtml.includes('Initiates'));
      assert.ok(altHtml.includes('/assets/story/sera_placeholder.png'));
      assert.equal(altHtml.includes('story-act-tab-act-i'), false);
      assert.equal(altHtml.includes('Matt'), false);
      assert.equal(altHtml.includes('Rookie'), false);

      // No-guide campaign (4 stages, 2 Acts, zero companion banner)
      const ngDeck = buildEphemeralProvidedStarterDeck(noGuide)!;
      const ngDeckService = createIsolatedDeckService([ngDeck], ngDeck.id);
      const ngProgress = new StoryProgressService({ store: new MemoryStoryStore() });
      ngProgress.initializeCampaignProfile({
        campaignId: noGuide.id,
        contentVersion: noGuide.contentVersion,
        playerName: 'Taylor',
      });

      const ngHtml = ReactDOMServer.renderToStaticMarkup(
        React.createElement(StoryModeScreen, {
          onNavigate: () => {},
          campaignId: noGuide.id,
          progressService: ngProgress,
          deckService: ngDeckService,
        })
      );
      assert.ok(ngHtml.includes('data-testid="story-act-tab-part-a"'));
      assert.ok(ngHtml.includes('data-testid="story-act-tab-part-b"'));
      assert.equal(ngHtml.includes('data-testid="story-guide-checkin-banner"'), false);
      assert.equal(ngHtml.includes('matt_default.png'), false);

      // Vault count string renders dynamic campaign.stages.length ("all 4 stages") rather than "all 8 stages"
      const ngVaultHtml = ReactDOMServer.renderToStaticMarkup(
        React.createElement(StoryModeScreen, {
          onNavigate: () => {},
          campaignId: noGuide.id,
          progressService: ngProgress,
          deckService: ngDeckService,
          initialVaultOpen: true,
        })
      );
      assert.ok(ngVaultHtml.includes('all 4 stages'));
      assert.equal(ngVaultHtml.includes('all 8 stages'), false);
    } finally {
      campaignRegistry.unregister(alt.id);
      campaignRegistry.unregister(noGuide.id);
    }
  });

  test('4. Pre-Implementation Baseline Content Protection: exact counts for stages, encounters, dialogue sequences, characters & rewards', () => {
    const c = FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN;
    assert.equal(c.id, 'fall-of-the-booking-centre');
    assert.equal(c.deckPolicy.starterCardPoolIds?.length, 16);

    const acts = new Set(c.stages.map((s) => s.actLabel));
    assert.equal(acts.size, 3);
    assert.equal(c.stages.length, 8);

    const allEncounters = c.stages.flatMap((s) => s.encounters);
    assert.equal(allEncounters.length, 24);
    assert.equal(allEncounters.filter((e) => e.kind === 'STANDARD').length, 16);
    assert.equal(allEncounters.filter((e) => e.kind === 'BOSS').length, 8);

    const stageIntros = c.stages.filter((s) => Boolean(s.introSequence?.lines.length)).length;
    const preMatches = allEncounters.filter((e) => Boolean(e.preMatchDialogue?.lines.length)).length;
    const wins = allEncounters.filter((e) => Boolean(e.postVictoryDialogue?.lines.length)).length;
    const losses = allEncounters.filter((e) => Boolean(e.postDefeatDialogue?.lines.length)).length;
    assert.equal(stageIntros, 8);
    assert.equal(preMatches, 24);
    assert.equal(wins, 24);
    assert.equal(losses, 24);
    assert.equal(stageIntros + preMatches + wins + losses, 80);

    for (const s of c.stages) {
      assert.ok(s.guideCheckIn && s.guideCheckIn.length > 0, `Expected guideCheckIn on ${s.id}`);
      assert.equal((s.rewards ?? []).length, 0);
    }

    assert.equal(Object.keys(c.characters).length, 19);

    const allEncounterRewards = allEncounters.flatMap((e) => e.rewards ?? []);
    assert.equal(allEncounterRewards.filter((r) => r.type === 'CARD_UNLOCK').length, 10);
    assert.equal(allEncounterRewards.filter((r) => r.type === 'LORE_ENTRY').length, 14);
    assert.equal((c.completionRewards ?? []).length, 2);
  });
});
