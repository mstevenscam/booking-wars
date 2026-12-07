/**
 * BOOKING WARS — Story Mode Stage 6A Tests
 * Player Identity Persistence, Name Locking, Legacy V1 Preservation & Matt Registration
 */

import fs from 'node:fs';
import path from 'node:path';
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import {
  MemoryStoryStore,
  STORY_PROGRESS_SCHEMA_VERSION,
  STORY_PROGRESS_STORAGE_KEY,
  StoryProgressService,
  normalizeStoryPlayerName,
} from '../../story/storyProgressService';
import { resolveCharacterPortrait } from '../../story/storyAssetResolver';
import { validateCampaignDefinition } from '../../story/validator';
import { OFFICIAL_SET_1_CARDS } from '../../officialSet1';
import { FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN } from '../../story/campaigns/fall-of-the-booking-centre/campaign';
import { SAVED_DECKS_STORAGE_KEY } from '../savedDeckService';

describe('Story Mode Stage 6A — Player Identity, Name Lock, Legacy V1 Saves & Matt Registration', () => {
  test('1. Requires a valid trimmed player name (1–32 chars) and persists + locks it on V1 storage', () => {
    const campaign = FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN;
    const store = new MemoryStoryStore();
    let tick = 0;
    const svc = new StoryProgressService({
      store,
      isPersistent: true,
      nowFn: () => `2026-12-01T14:00:0${tick++}.000Z`,
    });

    // Reject empty, whitespace-only, and >32-char names without writing to storage
    for (const invalid of ['', '    ', 'This Name Is Definitely Way Too Long For Booking Centre ID']) {
      const bad = svc.initializeCampaignProfile({
        campaignId: campaign.id,
        contentVersion: campaign.contentVersion,
        playerName: invalid,
      });
      assert.equal(bad.success, false);
      assert.ok(bad.validationError);
      assert.equal(store.getItem(STORY_PROGRESS_STORAGE_KEY), null);
    }

    assert.equal(normalizeStoryPlayerName('   Sam   Rivera  '), 'Sam Rivera');

    // Valid name saves trimmed playerName and playerNameLockedAt in V1 storage
    const init = svc.initializeCampaignProfile({
      campaignId: campaign.id,
      contentVersion: campaign.contentVersion,
      playerName: '  Alex   Mercer  ',
    });
    assert.equal(init.success, true);
    assert.equal(init.playerName, 'Alex Mercer');
    assert.ok(init.playerNameLockedAt);

    const record = svc.getCampaignProgress(campaign.id);
    assert.ok(record);
    assert.equal(record.playerName, 'Alex Mercer');
    assert.equal(record.playerNameLockedAt, init.playerNameLockedAt);
    assert.equal(svc.getCampaignPlayerName(campaign.id), 'Alex Mercer');

    const raw = JSON.parse(store.getItem(STORY_PROGRESS_STORAGE_KEY)!);
    assert.equal(raw.version, STORY_PROGRESS_SCHEMA_VERSION);
  });

  test('2. Enforces service-layer name lock for active campaigns across victories and defeats', () => {
    const campaign = FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN;
    const store = new MemoryStoryStore();
    const svc = new StoryProgressService({ store, isPersistent: true });

    const first = svc.initializeCampaignProfile({
      campaignId: campaign.id,
      contentVersion: campaign.contentVersion,
      playerName: 'Jordan',
    });
    assert.equal(first.success, true);

    // Attempt to overwrite locked name must fail cleanly without altering record
    const renameAttempt = svc.initializeCampaignProfile({
      campaignId: campaign.id,
      contentVersion: campaign.contentVersion,
      playerName: 'Someone Else',
    });
    assert.equal(renameAttempt.success, false);
    assert.equal(renameAttempt.alreadyLocked, true);
    assert.equal(renameAttempt.playerName, 'Jordan');
    assert.equal(renameAttempt.playerNameLockedAt, first.playerNameLockedAt);

    // Defeats and victories preserve locked name & timestamp
    svc.recordEncounterDefeat({
      campaignId: campaign.id,
      contentVersion: campaign.contentVersion,
      encounterId: 's1-e1-unusual-welcome',
    });
    svc.recordEncounterVictory({
      campaignId: campaign.id,
      contentVersion: campaign.contentVersion,
      encounterId: 's1-e1-unusual-welcome',
      rewardIds: ['lore-s1-e1'],
      turnCount: 5,
    });

    const reloaded = new StoryProgressService({ store, isPersistent: true });
    const afterPlay = reloaded.getCampaignProgress(campaign.id);
    assert.equal(afterPlay?.playerName, 'Jordan');
    assert.equal(afterPlay?.playerNameLockedAt, first.playerNameLockedAt);
    assert.deepEqual(afterPlay?.completedEncounterIds, ['s1-e1-unusual-welcome']);
  });

  test('3. Preserves legacy V1 campaign progress verbatim and allows one-time name registration', () => {
    const campaign = FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN;
    const store = new MemoryStoryStore();
    const legacySavedDecks = JSON.stringify({ version: 1, decks: [{ id: 'saved-1' }] });
    store.setItem(SAVED_DECKS_STORAGE_KEY, legacySavedDecks);

    store.setItem(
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
              name: 'My Story Roster',
              cards: [{ cardId: 'bw-s1-001', quantity: 1 }],
              updatedAt: '2026-11-30T09:30:00.000Z',
            },
            flags: { metVera: true },
            encounterStats: {
              's1-e1-unusual-welcome': { attempts: 2, wins: 1, bestTurnCount: 6, lastPlayedAt: '2026-11-30T09:15:00.000Z' },
              's2-e1-walkout-dawn': { attempts: 1, wins: 0, lastPlayedAt: '2026-11-30T09:50:00.000Z' },
            },
            preferredPlayerDeckId: 'story_custom_fall-of-the-booking-centre',
          },
        },
      })
    );

    const svc = new StoryProgressService({ store, isPersistent: true });
    const loadRes = svc.loadAll();
    assert.equal(loadRes.recovered, false);
    assert.equal(svc.getCampaignPlayerName(campaign.id), null);

    // Register player name once on existing campaign -> preserves ALL existing clears, wins, defeats, unlocks & deck
    const reg = svc.initializeCampaignProfile({
      campaignId: campaign.id,
      contentVersion: campaign.contentVersion,
      playerName: 'Casey',
    });
    assert.equal(reg.success, true);
    assert.equal(reg.playerName, 'Casey');

    const updated = svc.getCampaignProgress(campaign.id)!;
    assert.equal(updated.playerName, 'Casey');
    assert.deepEqual(updated.completedStageIds, ['stage-01-first-shift']);
    assert.equal(updated.completedEncounterIds.length, 3);
    assert.deepEqual(updated.unlockedCardIds, ['bw-s1-002']);
    assert.deepEqual(updated.unlockedRewardIds, ['lore-s1-e1', 'lore-s1-e2', 'unlock-s1-e3-marcus']);
    assert.equal(updated.storyCampaignDeck?.name, 'My Story Roster');
    assert.equal(updated.encounterStats['s2-e1-walkout-dawn'].attempts, 1);
    assert.equal(updated.encounterStats['s2-e1-walkout-dawn'].wins, 0);
    assert.equal(updated.flags.metVera, true);
    assert.equal(updated.preferredPlayerDeckId, 'story_custom_fall-of-the-booking-centre');
    assert.equal(store.getItem(SAVED_DECKS_STORAGE_KEY), legacySavedDecks);

    // Second registration attempt is locked out
    const secondReg = svc.initializeCampaignProfile({
      campaignId: campaign.id,
      contentVersion: campaign.contentVersion,
      playerName: 'Taylor',
    });
    assert.equal(secondReg.success, false);
    assert.equal(secondReg.alreadyLocked, true);
    assert.equal(svc.getCampaignPlayerName(campaign.id), 'Casey');
  });

  test('4. Sanitizes malformed stored playerName cleanly without wiping valid campaign progress', () => {
    const campaign = FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN;
    const store = new MemoryStoryStore();
    store.setItem(
      STORY_PROGRESS_STORAGE_KEY,
      JSON.stringify({
        version: STORY_PROGRESS_SCHEMA_VERSION,
        savedAt: '2026-12-01T00:00:00.000Z',
        activeCampaignId: campaign.id,
        campaigns: {
          [campaign.id]: {
            campaignId: campaign.id,
            lastPlayedContentVersion: campaign.contentVersion,
            startedAt: '2026-11-30T09:00:00.000Z',
            updatedAt: '2026-11-30T10:00:00.000Z',
            playerName: 99999,
            playerNameLockedAt: 123,
            completedStageIds: [],
            completedEncounterIds: ['s1-e1-unusual-welcome'],
            unlockedRewardIds: ['lore-s1-e1'],
            flags: {},
            encounterStats: {},
            preferredPlayerDeckId: null,
          },
        },
      })
    );

    const svc = new StoryProgressService({ store, isPersistent: true });
    const loaded = svc.loadAll();
    assert.equal(loaded.recovered, true);
    const rec = svc.getCampaignProgress(campaign.id)!;
    assert.equal(rec.playerName, null);
    assert.equal(rec.playerNameLockedAt, null);
    assert.deepEqual(rec.completedEncounterIds, ['s1-e1-unusual-welcome']);
  });

  test('5. Starting a new campaign (resetCampaignProgress) clears only that campaign lock while preserving others', () => {
    const campaign = FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN;
    const store = new MemoryStoryStore();
    const svc = new StoryProgressService({ store, isPersistent: true });

    svc.initializeCampaignProfile({
      campaignId: campaign.id,
      contentVersion: campaign.contentVersion,
      playerName: 'First Run Name',
    });
    svc.initializeCampaignProfile({
      campaignId: 'other-campaign',
      contentVersion: '1.0.0',
      playerName: 'Other Run Name',
    });

    const reset = svc.resetCampaignProgress(campaign.id);
    assert.equal(reset.success, true);
    assert.equal(svc.getCampaignPlayerName(campaign.id), null);
    assert.equal(svc.getCampaignPlayerName('other-campaign'), 'Other Run Name');

    const newRun = svc.initializeCampaignProfile({
      campaignId: campaign.id,
      contentVersion: campaign.contentVersion,
      playerName: 'Second Run Name',
    });
    assert.equal(newRun.success, true);
    assert.equal(svc.getCampaignPlayerName(campaign.id), 'Second Run Name');
  });

  test('6. Matt is registered as non-playable guide (no linkedCardId), portrait resolves, PNG exists, and campaign validates', () => {
    const campaign = FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN;
    const matt = campaign.characters['matt-supervisor'];
    assert.ok(matt, 'Expected matt-supervisor character definition');
    assert.equal(matt.name, 'Matt');
    assert.equal(matt.role, 'ALLY');
    assert.equal(matt.linkedCardId, undefined);

    const portrait = resolveCharacterPortrait(matt);
    assert.equal(portrait.sourceTier, 'PORTRAIT_DEFAULT');
    assert.equal(portrait.src, '/assets/story/matt_default.png');

    const pngPath = path.resolve(process.cwd(), 'public/assets/story/matt_default.png');
    assert.equal(fs.existsSync(pngPath), true, `Missing Matt portrait file at ${pngPath}`);
    const stat = fs.statSync(pngPath);
    assert.ok(stat.size > 1024, `Expected non-empty PNG at ${pngPath}, got ${stat.size} bytes`);
    const header = fs.readFileSync(pngPath).subarray(0, 8);
    assert.deepEqual(
      [...header],
      [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
      'Expected valid PNG signature'
    );

    const validation = validateCampaignDefinition(campaign, {
      cardCatalog: OFFICIAL_SET_1_CARDS,
    });
    assert.equal(validation.valid, true, `Validation errors: ${validation.errors.join('; ')}`);
    assert.equal(validation.completeness, 'COMPLETE');
  });
});
