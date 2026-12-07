/**
 * BOOKING WARS — Story Mode UX 2.0 ("The Living Booking Centre") Regression Suite
 *
 * Verifies:
 * 1. All 17 optimized UX 2.0 JPEG assets exist on disk with valid JPEG headers and budget sizes,
 *    while preserving `matt_default.png` and all 18 canonical Story SVG assets untouched.
 * 2. `resolveStoryUx2Portrait` maps the 13 approved portrait sheet/Flow characters cleanly, keeps
 *    Matt on `/assets/story/matt_default.png`, keeps the 5 unrepresented IDs on their existing SVGs,
 *    and never leaks UX 2.0 assets into alternate campaigns.
 * 3. `resolveBookingCentreAtmosphere` shifts across progression milestones (`0`, `3`, `6`, `8` stages).
 * 4. Living Booking Centre hero, 8-stage Semester Journey Map, standard/boss cards, and
 *    upgraded EncounterBriefingModal reflect live `StoryProgressService` state transitions.
 */

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import ReactDOMServer from 'react-dom/server';

import {
  BLANK_CAMPAIGN_TEMPLATE,
  FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN,
  MemoryStoryStore,
  STORY_UX2_CAMPAIGN_ID,
  STORY_UX2_ENVIRONMENTS,
  STORY_UX2_PORTRAIT_OVERRIDES,
  STORY_UX2_STAGE_MAP_NODES,
  StoryProgressService,
  buildEphemeralProvidedStarterDeck,
  campaignRegistry,
  evaluateCampaignProgress,
  isUx2IllustratedCampaign,
  resolveBookingCentreAtmosphere,
  resolveCharacterPortrait,
  resolveEncounterFeatureArt,
  resolveStoryUx2Portrait,
} from '../../story';
import {
  MemoryKeyValueStore,
  SAVED_DECKS_STORAGE_KEY,
  SavedDeck,
  SavedDeckService,
} from '../savedDeckService';
import { OFFICIAL_SET_1_CARDS } from '../../officialSet1';
import {
  EncounterBriefingModal,
  StoryModeScreen,
} from '../../screens/StoryModeScreen';

function createIsolatedDeckService(decks: SavedDeck[], activeDeckId: string | null) {
  const kvStore = new MemoryKeyValueStore();
  kvStore.setItem(
    SAVED_DECKS_STORAGE_KEY,
    JSON.stringify({
      version: 1,
      activeDeckId,
      decks,
      savedAt: '2026-12-02T00:00:00.000Z',
    })
  );
  return new SavedDeckService(kvStore, true);
}

describe('Story Mode UX 2.0 — The Living Booking Centre', () => {
  test('1. All 17 optimized UX 2.0 production assets exist with valid JPEG signatures and preserved originals', () => {
    const envPaths = Object.values(STORY_UX2_ENVIRONMENTS);
    const portraitPaths = Object.values(STORY_UX2_PORTRAIT_OVERRIDES);
    assert.equal(envPaths.length, 4);
    assert.equal(portraitPaths.length, 13);

    for (const urlPath of envPaths) {
      const diskPath = path.resolve('public' + urlPath);
      assert.equal(fs.existsSync(diskPath), true, `Missing scene asset: ${diskPath}`);
      const buf = fs.readFileSync(diskPath);
      assert.ok(buf.length > 20_000 && buf.length < 600_000, `Unexpected size for ${urlPath}: ${buf.length}`);
      assert.equal(buf[0], 0xff, `Expected JPEG SOI byte 0 for ${urlPath}`);
      assert.equal(buf[1], 0xd8, `Expected JPEG SOI byte 1 for ${urlPath}`);
    }

    for (const urlPath of portraitPaths) {
      const diskPath = path.resolve('public' + urlPath);
      assert.equal(fs.existsSync(diskPath), true, `Missing portrait asset: ${diskPath}`);
      const buf = fs.readFileSync(diskPath);
      assert.ok(buf.length > 5_000 && buf.length < 120_000, `Unexpected size for ${urlPath}: ${buf.length}`);
      assert.equal(buf[0], 0xff, `Expected JPEG SOI byte 0 for ${urlPath}`);
      assert.equal(buf[1], 0xd8, `Expected JPEG SOI byte 1 for ${urlPath}`);
    }

    // Legacy canonical PNG + 18 SVGs remain untouched on disk and in `resolveCharacterPortrait`
    assert.equal(fs.existsSync(path.resolve('public/assets/story/matt_default.png')), true);
    const originalSvgFiles = fs
      .readdirSync(path.resolve('public/assets/story'))
      .filter((f) => f.endsWith('_default.svg'));
    assert.equal(originalSvgFiles.length, 18);
  });

  test('2. resolveStoryUx2Portrait maps 13 approved cast members while preserving Matt, 5 SVG-only IDs, and alternate campaigns', () => {
    const campaign = FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN;
    assert.equal(isUx2IllustratedCampaign(STORY_UX2_CAMPAIGN_ID), true);
    assert.equal(isUx2IllustratedCampaign(BLANK_CAMPAIGN_TEMPLATE.id), false);

    for (const [charId, expectedUrl] of Object.entries(STORY_UX2_PORTRAIT_OVERRIDES)) {
      const ch = campaign.characters[charId];
      assert.ok(ch, `Missing character ${charId}`);
      assert.equal(resolveStoryUx2Portrait(campaign.id, ch).src, expectedUrl);
      // Base resolver must retain canonical SVG asset path untouched
      assert.ok(resolveCharacterPortrait(ch).src?.endsWith('.svg'));
      // Non-UX2 campaign context must ignore overrides cleanly
      assert.equal(
        resolveStoryUx2Portrait('other-campaign', ch).src,
        resolveCharacterPortrait(ch).src
      );
    }

    // Matt stays on untouched /assets/story/matt_default.png
    const matt = campaign.characters['matt-supervisor'];
    assert.equal(resolveStoryUx2Portrait(campaign.id, matt).src, '/assets/story/matt_default.png');

    // Remaining 5 characters retain their approved SVG assets
    const preservedSvgIds = [
      'recruit-protagonist',
      'cage-technologist',
      's5-studio-clash',
      'media-comm-lead',
      'film-prod-lead',
    ];
    for (const id of preservedSvgIds) {
      const ch = campaign.characters[id];
      assert.ok(ch, `Missing preserved SVG character ${id}`);
      const resolved = resolveStoryUx2Portrait(campaign.id, ch);
      assert.equal(resolved.src, resolveCharacterPortrait(ch).src);
      assert.ok(resolved.src?.endsWith('.svg'));
    }
  });

  test('3. resolveBookingCentreAtmosphere tracks semester progression milestones', () => {
    assert.equal(
      resolveBookingCentreAtmosphere({ completedStageCount: 0, isCampaignCompleted: false }).phaseKey,
      'EARLY_SHIFT'
    );
    assert.equal(
      resolveBookingCentreAtmosphere({ completedStageCount: 3, isCampaignCompleted: false }).phaseKey,
      'MIDTERM_RUSH'
    );
    assert.equal(
      resolveBookingCentreAtmosphere({ completedStageCount: 6, isCampaignCompleted: false }).phaseKey,
      'SCREENING_CRUNCH'
    );
    assert.equal(
      resolveBookingCentreAtmosphere({ completedStageCount: 8, isCampaignCompleted: true }).phaseKey,
      'CLEARANCE_TRIUMPH'
    );
  });

  test('4. StoryModeScreen renders Living Booking Centre Hero, 8 Semester Map nodes matching progression, and isolated alternate campaigns', () => {
    const campaign = FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN;
    const starterDeck = buildEphemeralProvidedStarterDeck(campaign)!;
    const deckService = createIsolatedDeckService([starterDeck], starterDeck.id);
    const store = new MemoryStoryStore();
    const progressService = new StoryProgressService({ store });
    progressService.initializeCampaignProfile({
      campaignId: campaign.id,
      contentVersion: campaign.contentVersion,
      playerName: 'Jordan',
    });

    const freshHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(StoryModeScreen, {
        onNavigate: () => {},
        campaignId: campaign.id,
        progressService,
        deckService,
      })
    );

    assert.ok(freshHtml.includes('data-testid="story-living-booking-centre-hero"'));
    assert.ok(freshHtml.includes(STORY_UX2_ENVIRONMENTS.bookingCentreHero));
    assert.ok(freshHtml.includes('data-testid="story-semester-journey-map"'));
    assert.ok(freshHtml.includes(STORY_UX2_ENVIRONMENTS.semesterJourneyMap));
    assert.equal(freshHtml.includes('00_contact_sheet_gallery.png'), false);

    // Every one of the 8 map nodes renders with accurate fresh statuses
    assert.equal(STORY_UX2_STAGE_MAP_NODES.length, 8);
    assert.ok(/data-testid="story-map-node-stage-01-first-shift"[^>]*data-status="CURRENT"/.test(freshHtml));
    assert.ok(/data-testid="story-map-node-stage-02-work-study-revolt"[^>]*data-status="LOCKED"/.test(freshHtml));
    assert.ok(/data-testid="story-map-node-stage-08-battle-for-booking-centre"[^>]*data-status="LOCKED"/.test(freshHtml));
    assert.ok(freshHtml.includes('/assets/story/ux2/portraits/first_year_student.jpg'));
    assert.ok(freshHtml.includes('/assets/story/ux2/portraits/security_guard.jpg'));
    assert.ok(freshHtml.includes('/assets/story/matt_default.png'));

    // Single CTA guarantee maintained
    const continueMatches = freshHtml.match(/data-testid="story-continue-btn"/g) ?? [];
    assert.equal(continueMatches.length, 1);

    // Advance through Stage 1 + 2 + 3 so Stage 4 becomes CURRENT and atmosphere updates to MIDTERM_RUSH
    for (const stage of campaign.stages.slice(0, 3)) {
      stage.encounters.forEach((enc, idx) => {
        const isLast = idx === stage.encounters.length - 1;
        progressService.recordEncounterVictory({
          campaignId: campaign.id,
          contentVersion: campaign.contentVersion,
          encounterId: enc.id,
          completedStageId: isLast ? stage.id : undefined,
        });
      });
    }

    const midEval = evaluateCampaignProgress(campaign, progressService.getCampaignProgress(campaign.id));
    assert.equal(midEval.completedStageCount, 3);

    const midHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(StoryModeScreen, {
        onNavigate: () => {},
        campaignId: campaign.id,
        progressService,
        deckService,
      })
    );

    assert.ok(midHtml.includes('data-atmosphere-phase="MIDTERM_RUSH"'));
    // All 8 map nodes render with accurate progression statuses after Stages 1–3 clear
    const expectedMidStatuses: Record<string, string> = {
      'stage-01-first-shift': 'COMPLETED',
      'stage-02-work-study-revolt': 'COMPLETED',
      'stage-03-silent-systems': 'COMPLETED',
      'stage-04-iron-decree': 'CURRENT',
      'stage-05-chaos-division': 'LOCKED',
      'stage-06-war-of-departments': 'LOCKED',
      'stage-07-final-audit': 'LOCKED',
      'stage-08-battle-for-booking-centre': 'LOCKED',
    };
    for (const [stageId, expectedStatus] of Object.entries(expectedMidStatuses)) {
      const re = new RegExp(`data-testid="story-map-node-${stageId}"[^>]*data-status="${expectedStatus}"`);
      assert.ok(re.test(midHtml), `Expected map node ${stageId} status ${expectedStatus}`);
    }
    assert.ok(midHtml.includes('/assets/story/ux2/portraits/vicky_kao.jpg'));
    assert.ok(!midHtml.includes('max-h-[340px]'), 'Map container must not distort 16:9 height independently');
    assert.ok(!midHtml.includes('focus:outline-none'), 'Map stage pins must retain visible keyboard focus rings');

    // Non-UX2 campaign omits Booking Centre hero artwork and Semester Journey map cleanly
    const tempAlt = {
      ...BLANK_CAMPAIGN_TEMPLATE,
      id: 'ux2-temp-alt-check',
      title: 'Alternate Check Campaign',
    };
    const reg = campaignRegistry.register(tempAlt, { cardCatalog: OFFICIAL_SET_1_CARDS });
    assert.equal(reg.registered, true, reg.validation.errors.join('; '));
    try {
      const altHtml = ReactDOMServer.renderToStaticMarkup(
        React.createElement(StoryModeScreen, {
          onNavigate: () => {},
          campaignId: tempAlt.id,
          progressService: new StoryProgressService({ store: new MemoryStoryStore() }),
          deckService,
        })
      );
      assert.equal(altHtml.includes('story-living-booking-centre-hero'), false);
      assert.equal(altHtml.includes('story-semester-journey-map'), false);
      assert.equal(altHtml.includes('/assets/story/ux2/'), false);
    } finally {
      campaignRegistry.unregister(tempAlt.id);
    }
  });

  test('5. EncounterBriefingModal renders bespoke UX 2.0 showcase art for Equipment Emergency and Eva Boss encounters', () => {
    const campaign = FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN;
    const starterDeck = buildEphemeralProvidedStarterDeck(campaign)!;

    const s1 = campaign.stages[0];
    const s1e1 = s1.encounters[0];
    assert.equal(
      resolveEncounterFeatureArt(campaign.id, s1e1)?.src,
      STORY_UX2_ENVIRONMENTS.encounterEquipmentEmergencyArt
    );

    const s7 = campaign.stages[6];
    const evaBoss = s7.encounters[2];
    assert.equal(
      resolveEncounterFeatureArt(campaign.id, evaBoss)?.src,
      STORY_UX2_ENVIRONMENTS.bossEncounterEva
    );

    const evaHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(EncounterBriefingModal, {
        campaign,
        stage: s7,
        encounter: evaBoss,
        encounterIndex: 2,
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

    assert.ok(evaHtml.includes('data-testid="story-briefing-feature-art"'));
    assert.ok(evaHtml.includes(STORY_UX2_ENVIRONMENTS.bossEncounterEva));
    assert.ok(evaHtml.includes('/assets/story/ux2/portraits/eva_producer.jpg'));
    assert.ok(evaHtml.includes('/assets/story/ux2/portraits/vicky_kao.jpg'));
  });
});
