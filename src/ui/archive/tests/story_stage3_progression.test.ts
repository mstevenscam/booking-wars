/**
 * BOOKING WARS — Story Mode Stage 3A Progression, Deck Resolution, Persistence & Launch Tests
 *
 * Strictly validates Stage 3A contracts:
 * - Workstream A: storyProgression.ts (stage/encounter states, boss completion, replay, unknown IDs, 24-encounter clear)
 * - Workstream B: storyDeckResolver.ts (HYBRID resolution, priority, fallbacks, explicit choice, saved-deck immutability)
 * - Workstream C: storyProgressService.ts (setPreferredPlayerDeckId, nested normalization, recovery latching, quota errors)
 * - Workstream D: storyMatchLauncher.ts (FIXED_ROSTER opponent launch, difficulty/theme propagation, context preservation)
 */

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import {
  CampaignDefinition,
  FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN,
  MemoryStoryStore,
  STORY_PROGRESS_MAX_RECOVERY_ENTRIES,
  STORY_PROGRESS_RECOVERY_KEY,
  STORY_PROGRESS_STORAGE_KEY,
  StoryDeckCardEntry,
  StoryKeyValueStore,
  StoryProgressService,
  buildEphemeralProvidedStarterDeck,
  computeVictoryOutcome,
  evaluateCampaignProgress,
  getNextRecommendedEncounter,
  launchStoryEncounter,
  listStoryDeckOptions,
  resolveStoryPlayerDeck,
  validateExplicitStoryDeckChoice,
} from '../../story';
import { LiveGameController } from '../matchBridge';
import {
  MemoryKeyValueStore,
  SAVED_DECKS_STORAGE_KEY,
  STARTER_DECK_ID,
  SavedDeck,
  SavedDeckService,
} from '../savedDeckService';

function cloneCampaign() {
  return JSON.parse(JSON.stringify(FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN));
}

function getOfficialStarterDeck(): SavedDeck {
  const deck = buildEphemeralProvidedStarterDeck(FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN);
  assert.ok(deck, 'Expected providedDeck starter on Fall of the Booking Centre campaign');
  return deck;
}

function makeCustomValidDeck(id: string, name: string): SavedDeck {
  const starter = getOfficialStarterDeck();
  // Reorder entries slightly to remain 30 legal Official Set 1 cards while distinct by ID/name
  const cards: StoryDeckCardEntry[] = [...starter.cards];
  return {
    id,
    name,
    cards: cards.map((c) => ({ cardId: c.cardId, quantity: c.quantity })),
    createdAt: '2026-11-28T00:00:00.000Z',
    updatedAt: '2026-11-28T00:00:00.000Z',
  };
}

function makeInvalidDeck(id: string, name: string): SavedDeck {
  const starter = getOfficialStarterDeck();
  return {
    id,
    name,
    cards: starter.cards.slice(0, 4).map((c) => ({ cardId: c.cardId, quantity: c.quantity })),
    createdAt: '2026-11-28T00:00:00.000Z',
    updatedAt: '2026-11-28T00:00:00.000Z',
  };
}

function createIsolatedDeckService(
  decks: SavedDeck[],
  activeDeckId: string | null
): { kvStore: MemoryKeyValueStore; deckService: SavedDeckService; mutationCalls: string[] } {
  const kvStore = new MemoryKeyValueStore();
  kvStore.setItem(
    SAVED_DECKS_STORAGE_KEY,
    JSON.stringify({
      version: 1,
      activeDeckId,
      decks,
      savedAt: '2026-11-28T00:00:00.000Z',
    })
  );
  const service = new SavedDeckService(kvStore, true);
  const mutationCalls: string[] = [];

  // Guard against any mutation calls via proxy/override
  const origSave = service.saveDeck.bind(service);
  const origDelete = service.deleteDeck.bind(service);
  const origSetActive = service.setActiveDeckId.bind(service);

  service.saveDeck = (...args) => {
    mutationCalls.push('saveDeck');
    return origSave(...args);
  };
  service.deleteDeck = (...args) => {
    mutationCalls.push('deleteDeck');
    return origDelete(...args);
  };
  service.setActiveDeckId = (...args) => {
    mutationCalls.push('setActiveDeckId');
    return origSetActive(...args);
  };

  return { kvStore, deckService: service, mutationCalls };
}

describe('Story Mode Stage 3A — Workstream A: Pure Progression Evaluator', () => {
  test('new campaign unlocks Stage 1 E1 only, and enforces E1 -> E2 -> Boss E3 -> Stage 2 gating', () => {
    const campaign = FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN;
    const initial = evaluateCampaignProgress(campaign, null);

    assert.equal(initial.completedStageCount, 0);
    assert.equal(initial.completedEncounterCount, 0);
    assert.equal(initial.totalStageCount, 8);
    assert.equal(initial.totalEncounterCount, 24);
    assert.equal(initial.isCampaignCompleted, false);
    assert.equal(initial.currentStageId, 'stage-01-first-shift');
    assert.equal(initial.currentEncounterId, 's1-e1-unusual-welcome');
    assert.equal(initial.stages[0].status, 'CURRENT');
    assert.equal(initial.stages[0].encounters[0].status, 'CURRENT');
    assert.equal(initial.stages[0].encounters[1].status, 'LOCKED');
    assert.equal(initial.stages[0].encounters[2].status, 'LOCKED');
    assert.equal(initial.stages[1].status, 'LOCKED');

    const rec0 = getNextRecommendedEncounter(campaign, null);
    assert.equal(rec0.status, 'AVAILABLE');
    if (rec0.status === 'AVAILABLE') {
      assert.equal(rec0.encounterId, 's1-e1-unusual-welcome');
    }

    // E1 victory unlocks E2, NOT boss E3 and NOT Stage 2
    const service = new StoryProgressService({ store: new MemoryStoryStore() });
    const out1 = computeVictoryOutcome(campaign, service.getCampaignProgress(campaign.id), 's1-e1-unusual-welcome');
    assert.equal(out1.completedStageId, undefined);
    assert.equal(out1.unlocksNextStageId, undefined);
    service.recordEncounterVictory({
      campaignId: campaign.id,
      contentVersion: campaign.contentVersion,
      encounterId: 's1-e1-unusual-welcome',
      completedStageId: out1.completedStageId,
      rewardIds: out1.newlyClaimedRewardIds,
      turnCount: 7,
    });

    const afterE1 = evaluateCampaignProgress(campaign, service.getCampaignProgress(campaign.id));
    assert.equal(afterE1.currentEncounterId, 's1-e2-broken-reception');
    assert.equal(afterE1.stages[0].encounters[0].status, 'COMPLETED');
    assert.equal(afterE1.stages[0].encounters[0].isReplayable, true);
    assert.equal(afterE1.stages[0].encounters[1].status, 'CURRENT');
    assert.equal(afterE1.stages[0].encounters[2].status, 'LOCKED');
    assert.equal(afterE1.stages[1].isUnlocked, false);

    // E2 victory unlocks Boss E3; Stage 2 still LOCKED
    const out2 = computeVictoryOutcome(campaign, service.getCampaignProgress(campaign.id), 's1-e2-broken-reception');
    assert.equal(out2.completedStageId, undefined);
    assert.equal(out2.unlocksNextStageId, undefined);
    service.recordEncounterVictory({
      campaignId: campaign.id,
      contentVersion: campaign.contentVersion,
      encounterId: 's1-e2-broken-reception',
      turnCount: 8,
    });

    const afterE2 = evaluateCampaignProgress(campaign, service.getCampaignProgress(campaign.id));
    assert.equal(afterE2.currentEncounterId, 's1-e3-boss-gatekeeper');
    assert.equal(afterE2.stages[0].encounters[2].status, 'CURRENT');
    assert.equal(afterE2.stages[1].isUnlocked, false);

    // Defeat on Boss E3 does NOT advance progression or unlock Stage 2
    service.recordEncounterDefeat({
      campaignId: campaign.id,
      contentVersion: campaign.contentVersion,
      encounterId: 's1-e3-boss-gatekeeper',
    });
    const afterDefeat = evaluateCampaignProgress(campaign, service.getCampaignProgress(campaign.id));
    assert.equal(afterDefeat.currentEncounterId, 's1-e3-boss-gatekeeper');
    assert.equal(afterDefeat.completedStageCount, 0);
    assert.equal(afterDefeat.stages[1].isUnlocked, false);

    // Boss E3 victory completes Stage 1, grants Stage 1 Boss unlock, and unlocks Stage 2
    const outBoss1 = computeVictoryOutcome(campaign, service.getCampaignProgress(campaign.id), 's1-e3-boss-gatekeeper');
    assert.equal(outBoss1.completedStageId, 'stage-01-first-shift');
    assert.equal(outBoss1.unlocksNextStageId, 'stage-02-work-study-revolt');
    assert.ok(outBoss1.newlyClaimedRewardIds.includes('unlock-s1-e3-marcus'));

    const saveBoss = service.recordEncounterVictory({
      campaignId: campaign.id,
      contentVersion: campaign.contentVersion,
      encounterId: 's1-e3-boss-gatekeeper',
      completedStageId: outBoss1.completedStageId,
      rewardIds: outBoss1.newlyClaimedRewardIds,
      turnCount: 9,
    });
    assert.ok(saveBoss.newlyClaimedRewardIds.includes('unlock-s1-e3-marcus'));

    const afterBoss1 = evaluateCampaignProgress(campaign, service.getCampaignProgress(campaign.id));
    assert.equal(afterBoss1.completedStageCount, 1);
    assert.equal(afterBoss1.stages[0].status, 'COMPLETED');
    assert.equal(afterBoss1.stages[1].status, 'CURRENT');
    assert.equal(afterBoss1.currentEncounterId, 's2-e1-walkout-dawn');

    // Replaying Stage 1 Boss returns isReplay=true and newlyClaimedRewardIds=[], never regressing
    const replayOutcome = computeVictoryOutcome(campaign, service.getCampaignProgress(campaign.id), 's1-e3-boss-gatekeeper');
    assert.equal(replayOutcome.isReplay, true);
    assert.deepEqual(replayOutcome.newlyClaimedRewardIds, []);
    const afterReplay = evaluateCampaignProgress(campaign, service.getCampaignProgress(campaign.id));
    assert.equal(afterReplay.stages[1].isUnlocked, true);
    assert.equal(afterReplay.completedStageCount, 1);
  });

  test('walks all 24 encounters & 8 bosses to CAMPAIGN_COMPLETED and safely ignores unknown stored IDs', () => {
    const campaign = FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN;
    const service = new StoryProgressService({ store: new MemoryStoryStore() });

    // Inject unknown/stale IDs via direct payload or check via compute/evaluate
    const staleRecord = {
      campaignId: campaign.id,
      lastPlayedContentVersion: '0.9.0',
      startedAt: '2026-11-28T00:00:00.000Z',
      updatedAt: '2026-11-28T00:00:00.000Z',
      completedStageIds: ['stage-99-removed', 'stage-01-first-shift'],
      completedEncounterIds: ['enc-99-removed'],
      unlockedRewardIds: ['badge-removed'],
      flags: {},
      encounterStats: {},
      preferredPlayerDeckId: null,
    };

    // Stale completedStageIds without actual boss encounter completion cannot spoof Stage 2 unlock
    const sanitizedEval = evaluateCampaignProgress(campaign, staleRecord);
    assert.equal(sanitizedEval.completedEncounterCount, 0);
    assert.equal(sanitizedEval.completedStageCount, 0);
    assert.equal(sanitizedEval.stages[1].isUnlocked, false);
    assert.equal(sanitizedEval.currentEncounterId, 's1-e1-unusual-welcome');

    // Walk all 24 encounters in deterministic order
    for (let i = 0; i < 24; i += 1) {
      const next = getNextRecommendedEncounter(campaign, service.getCampaignProgress(campaign.id));
      assert.equal(next.status, 'AVAILABLE', `Expected AVAILABLE encounter at step ${i}`);
      if (next.status !== 'AVAILABLE') break;

      const outcome = computeVictoryOutcome(
        campaign,
        service.getCampaignProgress(campaign.id),
        next.encounterId
      );
      service.recordEncounterVictory({
        campaignId: campaign.id,
        contentVersion: campaign.contentVersion,
        encounterId: next.encounterId,
        completedStageId: outcome.completedStageId,
        rewardIds: outcome.newlyClaimedRewardIds,
        turnCount: 6,
      });
    }

    const doneEval = evaluateCampaignProgress(campaign, service.getCampaignProgress(campaign.id));
    assert.equal(doneEval.isCampaignCompleted, true);
    assert.equal(doneEval.completedStageCount, 8);
    assert.equal(doneEval.completedEncounterCount, 24);
    assert.equal(doneEval.requiredEncounterCount, 24);
    assert.equal(doneEval.completedRequiredEncounterCount, 24);
    assert.equal(doneEval.completionPercent, 100);
    assert.equal(doneEval.currentStageId, null);
    assert.equal(doneEval.currentEncounterId, null);
    assert.equal(doneEval.recommended.status, 'CAMPAIGN_COMPLETED');
    const finalRewards = service.getCampaignProgress(campaign.id)?.unlockedRewardIds ?? [];
    assert.ok(finalRewards.includes('story_championship_fall_bc'));
    assert.ok(finalRewards.includes('lore-epilogue-master-ledger'));
    assert.equal(finalRewards.some((id) => id.startsWith('badge-')), false);
  });

  test('Stage 3A.1: optional encounters never block bosses or stage completion, optional stages never block campaign completion, and replays preserve reward idempotency', () => {
    const base = cloneCampaign() as CampaignDefinition;
    const s1 = JSON.parse(JSON.stringify(base.stages[0]));
    const s2Side = JSON.parse(JSON.stringify(base.stages[1]));

    // Stage 1: [E1 STANDARD, E2 OPTIONAL (before boss!), E3 BOSS]
    s1.encounters[1].kind = 'OPTIONAL';
    s1.encounters[1].rewards = [
      {
        type: 'TITLE_BADGE',
        id: 'badge-opt-brawl',
        label: 'Optional Bonus',
        description: 'Cleared optional encounter',
      },
    ];
    // Stage 2: optional side stage unlocked after Stage 1
    s2Side.isOptional = true;

    const optionalCampaign: CampaignDefinition = {
      ...base,
      id: 'opt-test-campaign',
      stages: [s1, s2Side],
      completionRewards: [
        {
          type: 'TITLE_BADGE',
          id: 'badge-campaign-complete',
          label: 'Campaign Master',
          description: 'Finished required stages',
        },
      ],
    };

    const service = new StoryProgressService({ store: new MemoryStoryStore() });

    // Initially: Stage 1 E1 is CURRENT; E2 (OPTIONAL) is unlocked immediately; E3 (BOSS) is LOCKED by E1
    const initEval = evaluateCampaignProgress(optionalCampaign, null);
    assert.equal(initEval.requiredEncounterCount, 2); // Only s1 E1 + E3 BOSS
    assert.equal(initEval.totalEncounterCount, 6);
    assert.equal(initEval.stages[0].encounters[0].status, 'CURRENT');
    assert.equal(initEval.stages[0].encounters[1].isUnlocked, true);
    assert.equal(initEval.stages[0].encounters[1].status, 'AVAILABLE');
    assert.equal(initEval.stages[0].encounters[2].isUnlocked, false);

    // Clear E1 (STANDARD): BOSS E3 MUST unlock even though E2 (OPTIONAL) is incomplete!
    const outE1 = computeVictoryOutcome(optionalCampaign, null, s1.encounters[0].id);
    assert.equal(outE1.completedStageId, undefined);
    assert.equal(outE1.completesCampaign, false);
    service.recordEncounterVictory({
      campaignId: optionalCampaign.id,
      contentVersion: optionalCampaign.contentVersion,
      encounterId: s1.encounters[0].id,
    });

    const afterE1 = evaluateCampaignProgress(
      optionalCampaign,
      service.getCampaignProgress(optionalCampaign.id)
    );
    assert.equal(afterE1.stages[0].encounters[1].isCompleted, false);
    assert.equal(afterE1.stages[0].encounters[2].isUnlocked, true);
    assert.equal(afterE1.stages[0].encounters[2].status, 'CURRENT'); // Recommends BOSS, NOT optional E2
    assert.equal(afterE1.currentEncounterId, s1.encounters[2].id);

    // Clear BOSS E3 while OPTIONAL E2 & optional Stage 2 remain incomplete:
    // Both computeVictoryOutcome() and evaluateCampaignProgress() MUST mark stage & campaign complete!
    const progBeforeBoss = service.getCampaignProgress(optionalCampaign.id);
    const outBoss = computeVictoryOutcome(optionalCampaign, progBeforeBoss, s1.encounters[2].id);
    assert.equal(outBoss.completedStageId, s1.id);
    assert.equal(outBoss.completesCampaign, true);
    assert.ok(outBoss.newlyClaimedRewardIds.includes('unlock-s1-e3-marcus'));
    assert.ok(outBoss.newlyClaimedRewardIds.includes('badge-campaign-complete'));

    service.recordEncounterVictory({
      campaignId: optionalCampaign.id,
      contentVersion: optionalCampaign.contentVersion,
      encounterId: s1.encounters[2].id,
      completedStageId: outBoss.completedStageId,
      rewardIds: outBoss.newlyClaimedRewardIds,
    });

    const afterBoss = evaluateCampaignProgress(
      optionalCampaign,
      service.getCampaignProgress(optionalCampaign.id)
    );
    assert.equal(afterBoss.stages[0].isCompleted, true);
    assert.equal(afterBoss.stages[0].status, 'COMPLETED');
    assert.equal(afterBoss.stages[1].isUnlocked, true); // Optional side stage unlocked & playable
    assert.equal(afterBoss.isCampaignCompleted, true); // Agrees with outBoss.completesCampaign === true
    assert.equal(afterBoss.recommended.status, 'CAMPAIGN_COMPLETED');
    assert.equal(afterBoss.requiredEncounterCount, 2);
    assert.equal(afterBoss.completedRequiredEncounterCount, 2);
    assert.equal(afterBoss.completionPercent, 100);

    // Play OPTIONAL E2 first time -> earns badge-opt-brawl; replay -> newlyClaimedRewardIds === []
    const optFirst = computeVictoryOutcome(
      optionalCampaign,
      service.getCampaignProgress(optionalCampaign.id),
      s1.encounters[1].id
    );
    assert.equal(optFirst.isReplay, false);
    assert.deepEqual(optFirst.newlyClaimedRewardIds, ['badge-opt-brawl']);
    service.recordEncounterVictory({
      campaignId: optionalCampaign.id,
      contentVersion: optionalCampaign.contentVersion,
      encounterId: s1.encounters[1].id,
      rewardIds: optFirst.newlyClaimedRewardIds,
    });

    const optReplay = computeVictoryOutcome(
      optionalCampaign,
      service.getCampaignProgress(optionalCampaign.id),
      s1.encounters[1].id
    );
    assert.equal(optReplay.isReplay, true);
    assert.deepEqual(optReplay.newlyClaimedRewardIds, []);
  });

  test('Stage 3A.1: fallback treats all stages and encounters as required when a campaign has only optional content', () => {
    const base = cloneCampaign() as CampaignDefinition;
    const onlyStage = JSON.parse(JSON.stringify(base.stages[0]));
    onlyStage.isOptional = true;
    onlyStage.encounters = onlyStage.encounters.slice(0, 2);
    onlyStage.encounters[0].kind = 'OPTIONAL';
    onlyStage.encounters[1].kind = 'OPTIONAL';

    const allOptionalCampaign: CampaignDefinition = {
      ...base,
      id: 'all-optional-campaign',
      stages: [onlyStage],
    };

    const init = evaluateCampaignProgress(allOptionalCampaign, null);
    assert.equal(init.isCampaignCompleted, false);
    assert.equal(init.requiredEncounterCount, 2);
    assert.equal(init.currentEncounterId, onlyStage.encounters[0].id);

    const out1 = computeVictoryOutcome(allOptionalCampaign, null, onlyStage.encounters[0].id);
    assert.equal(out1.completesCampaign, false);

    const service = new StoryProgressService({ store: new MemoryStoryStore() });
    service.recordEncounterVictory({
      campaignId: allOptionalCampaign.id,
      contentVersion: allOptionalCampaign.contentVersion,
      encounterId: onlyStage.encounters[0].id,
    });
    const out2 = computeVictoryOutcome(
      allOptionalCampaign,
      service.getCampaignProgress(allOptionalCampaign.id),
      onlyStage.encounters[1].id
    );
    assert.equal(out2.completedStageId, onlyStage.id);
    assert.equal(out2.completesCampaign, true);
  });

  test('Stage 3A.1: required stages containing only OPTIONAL encounters stay aligned with stage completion, recommendation, and metrics (Cases A & B)', () => {
    const base = cloneCampaign() as CampaignDefinition;

    // Case A: Required Stage 1 has only [OPTIONAL], Required Stage 2 (gated on Stage 1) has [STANDARD, BOSS]
    {
      const s1 = JSON.parse(JSON.stringify(base.stages[0]));
      s1.encounters = [s1.encounters[0]];
      s1.encounters[0].kind = 'OPTIONAL';
      const s2 = JSON.parse(JSON.stringify(base.stages[1]));
      s2.encounters = [s2.encounters[0], s2.encounters[2]];

      const caseACampaign: CampaignDefinition = {
        ...base,
        id: 'case-a-campaign',
        stages: [s1, s2],
      };

      const init = evaluateCampaignProgress(caseACampaign, null);
      assert.equal(init.isCampaignCompleted, false);
      assert.equal(init.requiredEncounterCount, 3);
      assert.equal(init.recommended.status, 'AVAILABLE');
      assert.equal(init.currentStageId, s1.id);
      assert.equal(init.currentEncounterId, s1.encounters[0].id);
      assert.equal(init.stages[1].isUnlocked, false);
    }

    // Case B: Optional Stage 1 (isOptional: true, [STANDARD]) + Required Stage 2 (isOptional: false, [OPTIONAL])
    {
      const s1Opt = JSON.parse(JSON.stringify(base.stages[0]));
      s1Opt.isOptional = true;
      s1Opt.encounters = [s1Opt.encounters[0]]; // STANDARD inside optional stage

      const s2Req = JSON.parse(JSON.stringify(base.stages[1]));
      s2Req.isOptional = false;
      s2Req.unlockRule = undefined;
      s2Req.encounters = [s2Req.encounters[0]];
      s2Req.encounters[0].kind = 'OPTIONAL';

      const caseBCampaign: CampaignDefinition = {
        ...base,
        id: 'case-b-campaign',
        stages: [s1Opt, s2Req],
      };

      const init = evaluateCampaignProgress(caseBCampaign, null);
      assert.equal(init.requiredEncounterCount, 1);
      assert.equal(init.currentStageId, s2Req.id);
      assert.equal(init.currentEncounterId, s2Req.encounters[0].id);

      const service = new StoryProgressService({ store: new MemoryStoryStore() });
      const out = computeVictoryOutcome(caseBCampaign, null, s2Req.encounters[0].id);
      assert.equal(out.completedStageId, s2Req.id);
      assert.equal(out.completesCampaign, true);
      service.recordEncounterVictory({
        campaignId: caseBCampaign.id,
        contentVersion: caseBCampaign.contentVersion,
        encounterId: s2Req.encounters[0].id,
        completedStageId: out.completedStageId,
      });

      const done = evaluateCampaignProgress(
        caseBCampaign,
        service.getCampaignProgress(caseBCampaign.id)
      );
      assert.equal(done.isCampaignCompleted, true);
      assert.equal(done.requiredEncounterCount, 1);
      assert.equal(done.completedRequiredEncounterCount, 1);
      assert.equal(done.completionPercent, 100);
      assert.equal(done.recommended.status, 'CAMPAIGN_COMPLETED');
    }
  });
});

describe('Story Mode Stage 3A — Workstream B: Production HYBRID Deck Resolver', () => {
  test('prefers valid preferred deck, flags missing/invalid preferred without silent saved-deck swap, falls back to ephemeral starter, and never mutates storage', async () => {
    const campaign = FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN;
    const validPreferred = makeCustomValidDeck('deck_pref_valid', 'Preferred Legal Deck');
    const validActive = makeCustomValidDeck('deck_active_valid', 'Active Legal Deck');
    const invalidPreferred = makeInvalidDeck('deck_pref_invalid', 'Broken Preferred');
    const invalidActive = makeInvalidDeck('deck_active_invalid', 'Broken Active');

    // 1. Valid preferred saved deck wins over valid active deck
    {
      const { kvStore, deckService, mutationCalls } = createIsolatedDeckService(
        [validActive, validPreferred],
        validActive.id
      );
      const beforeSnapshot = kvStore.getItem(SAVED_DECKS_STORAGE_KEY);
      const res = await resolveStoryPlayerDeck({
        campaign,
        preferredPlayerDeckId: validPreferred.id,
        deckService,
      });
      assert.equal(res.resolved, true);
      assert.equal(res.source, 'SAVED_DECK');
      assert.equal(res.deck?.id, validPreferred.id);
      assert.equal(res.usedFallback, false);
      assert.equal(res.requiresPlayerChoice, false);
      assert.deepEqual(mutationCalls, []);
      assert.equal(kvStore.getItem(SAVED_DECKS_STORAGE_KEY), beforeSnapshot);
    }

    // 2. Missing preferred deck MUST NOT silently pick validActive — offers starter explicitly
    {
      const { deckService, mutationCalls } = createIsolatedDeckService([validActive], validActive.id);
      const res = await resolveStoryPlayerDeck({
        campaign,
        preferredPlayerDeckId: 'deleted_pref_id',
        deckService,
      });
      assert.equal(res.resolved, true);
      assert.equal(res.source, 'PROVIDED_STARTER');
      assert.equal(res.deck?.id, 'story_starter_fall_bc');
      assert.equal(res.usedFallback, true);
      assert.equal(res.fallbackReason, 'PREFERRED_DECK_MISSING');
      assert.equal(res.requiresPlayerChoice, true);
      assert.equal(deckService.getAllDecks().some((d) => d.id === 'story_starter_fall_bc'), false);
      assert.deepEqual(mutationCalls, []);
    }

    // 3. Invalid preferred deck falls back to starter with validationErrors
    {
      const { deckService, mutationCalls } = createIsolatedDeckService(
        [validActive, invalidPreferred],
        validActive.id
      );
      const res = await resolveStoryPlayerDeck({
        campaign,
        preferredPlayerDeckId: invalidPreferred.id,
        deckService,
      });
      assert.equal(res.resolved, true);
      assert.equal(res.source, 'PROVIDED_STARTER');
      assert.equal(res.fallbackReason, 'PREFERRED_DECK_INVALID');
      assert.equal(res.requiresPlayerChoice, true);
      assert.ok(res.validationErrors.length > 0);
      assert.deepEqual(mutationCalls, []);
    }

    // 4. Valid active deck used when no preferredPlayerDeckId is set
    {
      const { deckService, mutationCalls } = createIsolatedDeckService([validActive], validActive.id);
      const res = await resolveStoryPlayerDeck({
        campaign,
        preferredPlayerDeckId: null,
        deckService,
      });
      assert.equal(res.resolved, true);
      assert.equal(res.source, 'SAVED_DECK');
      assert.equal(res.deck?.id, validActive.id);
      assert.equal(res.usedFallback, false);
      assert.deepEqual(mutationCalls, []);
    }

    // 5. Missing active deck (getActiveDeck returns null)
    {
      const { deckService, mutationCalls } = createIsolatedDeckService([validActive], null);
      deckService.getActiveDeck = () => null;
      const res = await resolveStoryPlayerDeck({ campaign, deckService });
      assert.equal(res.source, 'PROVIDED_STARTER');
      assert.equal(res.fallbackReason, 'ACTIVE_DECK_MISSING');
      assert.equal(res.requiresPlayerChoice, true);
      assert.deepEqual(mutationCalls, []);
    }

    // 6. Invalid active deck -> starter fallback
    {
      const { deckService, mutationCalls } = createIsolatedDeckService([invalidActive], invalidActive.id);
      const res = await resolveStoryPlayerDeck({ campaign, deckService });
      assert.equal(res.source, 'PROVIDED_STARTER');
      assert.equal(res.fallbackReason, 'ACTIVE_DECK_INVALID');
      assert.equal(res.requiresPlayerChoice, true);
      assert.ok(res.validationErrors.length > 0);
      assert.deepEqual(mutationCalls, []);
    }

    // 7. True empty ReadOnlySavedDeckService (no saved decks) -> Story starter fallback, plus fresh SavedDeckService default starter behavior
    {
      const emptyReadOnlyService = {
        getAllDecks: () => [],
        getDeck: () => null,
        getActiveDeck: () => null,
        getActiveDeckId: () => null,
      };
      const res = await resolveStoryPlayerDeck({ campaign, deckService: emptyReadOnlyService });
      assert.equal(res.resolved, true);
      assert.equal(res.source, 'PROVIDED_STARTER');
      assert.equal(res.fallbackReason, 'NO_SAVED_DECKS');
      assert.equal(res.requiresPlayerChoice, false);
      assert.equal(res.deck?.id, 'story_starter_fall_bc');

      // Fresh real SavedDeckService with empty storage auto-seeds starter_deck_av_crew,
      // which Story Mode treats as an unconfirmed system default and offers story_starter_fall_bc.
      const { deckService: freshRealService, mutationCalls } = createIsolatedDeckService([], null);
      const realRes = await resolveStoryPlayerDeck({ campaign, deckService: freshRealService });
      assert.equal(realRes.resolved, true);
      assert.equal(realRes.source, 'PROVIDED_STARTER');
      assert.equal(realRes.usedFallback, true);
      assert.equal(realRes.fallbackReason, 'SYSTEM_DEFAULT_ACTIVE_DECK');
      assert.equal(realRes.requiresPlayerChoice, false);
      assert.equal(realRes.deck?.id, 'story_starter_fall_bc');
      assert.deepEqual(mutationCalls, []);
    }

    // 8. Explicit selection, options listing & validation without mutating activeDeckId
    {
      const { kvStore, deckService, mutationCalls } = createIsolatedDeckService(
        [validActive, validPreferred, invalidPreferred],
        validActive.id
      );
      const beforeSnapshot = kvStore.getItem(SAVED_DECKS_STORAGE_KEY);

      const options = await listStoryDeckOptions({ campaign, deckService });
      assert.equal(options.length, 4); // 3 saved decks + 1 starter
      assert.equal(options.find((o) => o.id === 'story_starter_fall_bc')?.isValid, true);
      assert.equal(options.find((o) => o.id === invalidPreferred.id)?.isValid, false);

      const goodChoice = await validateExplicitStoryDeckChoice({
        campaign,
        deckId: validPreferred.id,
        deckService,
      });
      assert.equal(goodChoice.valid, true);
      assert.equal(goodChoice.source, 'SAVED_DECK');

      const badChoice = await validateExplicitStoryDeckChoice({
        campaign,
        deckId: invalidPreferred.id,
        deckService,
      });
      assert.equal(badChoice.valid, false);
      assert.ok(badChoice.validationErrors.length > 0);

      assert.equal(deckService.getActiveDeckId(), validActive.id);
      assert.equal(kvStore.getItem(SAVED_DECKS_STORAGE_KEY), beforeSnapshot);
      assert.deepEqual(mutationCalls, []);
    }
  });

  test('Stage 3A.1: fresh, malformed, and unreadable SavedDeckService offer Story starter without mutating storage, while explicit starter_deck_av_crew remains selectable', async () => {
    const campaign = FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN;

    // 1. Clean empty localStorage (no prior saved-decks key)
    {
      const emptyKv = new MemoryKeyValueStore();
      const service = new SavedDeckService(emptyKv, true);
      const res = await resolveStoryPlayerDeck({ campaign, deckService: service });
      assert.equal(res.resolved, true);
      assert.equal(res.source, 'PROVIDED_STARTER');
      assert.equal(res.usedFallback, true);
      assert.equal(res.fallbackReason, 'SYSTEM_DEFAULT_ACTIVE_DECK');
      assert.equal(res.requiresPlayerChoice, false);
      assert.equal(res.deck?.id, 'story_starter_fall_bc');
      assert.equal(service.getAllDecks().some((d) => d.id === 'story_starter_fall_bc'), false);

      // starter_deck_av_crew remains explicitly selectable via listStoryDeckOptions + preferredPlayerDeckId
      const options = await listStoryDeckOptions({ campaign, deckService: service });
      assert.equal(options.some((o) => o.id === STARTER_DECK_ID && o.isValid), true);

      const explicitAvRes = await resolveStoryPlayerDeck({
        campaign,
        preferredPlayerDeckId: STARTER_DECK_ID,
        deckService: service,
      });
      assert.equal(explicitAvRes.resolved, true);
      assert.equal(explicitAvRes.source, 'SAVED_DECK');
      assert.equal(explicitAvRes.usedFallback, false);
      assert.equal(explicitAvRes.fallbackReason, 'NONE');
      assert.equal(explicitAvRes.deck?.id, STARTER_DECK_ID);
    }

    // 2. Malformed JSON in SAVED_DECKS_STORAGE_KEY
    {
      const corruptKv = new MemoryKeyValueStore();
      corruptKv.setItem(SAVED_DECKS_STORAGE_KEY, '{not-valid-json');
      const service = new SavedDeckService(corruptKv, true);
      const res = await resolveStoryPlayerDeck({ campaign, deckService: service });
      assert.equal(res.resolved, true);
      assert.equal(res.source, 'PROVIDED_STARTER');
      assert.equal(res.usedFallback, true);
      assert.equal(res.fallbackReason, 'SYSTEM_DEFAULT_ACTIVE_DECK');
      assert.equal(res.requiresPlayerChoice, false);
      assert.equal(res.deck?.id, 'story_starter_fall_bc');
    }

    // 3. Unreadable storage (getItem throws)
    {
      const throwingKv = {
        getItem: () => {
          throw new Error('SecurityError');
        },
        setItem: () => {},
        removeItem: () => {},
      };
      const service = new SavedDeckService(throwingKv, false);
      const res = await resolveStoryPlayerDeck({ campaign, deckService: service });
      assert.equal(res.resolved, true);
      assert.equal(res.source, 'PROVIDED_STARTER');
      assert.equal(res.usedFallback, true);
      assert.equal(res.fallbackReason, 'SYSTEM_DEFAULT_ACTIVE_DECK');
      assert.equal(res.requiresPlayerChoice, false);
      assert.equal(res.deck?.id, 'story_starter_fall_bc');
    }
  });
});

describe('Story Mode Stage 3A — Workstream C: Preferred Deck Persistence, Normalization & Recovery Latch', () => {
  test('persists and clears preferredPlayerDeckId without touching saved decks, repairs malformed nested fields with FIFO recovery, and latches recovery events', () => {
    const store = new MemoryStoryStore();
    store.setItem(SAVED_DECKS_STORAGE_KEY, '{"sentinel":"intact"}');
    const service = new StoryProgressService({ store });

    // Set & clear preferredPlayerDeckId
    const setRes = service.setPreferredPlayerDeckId({
      campaignId: 'fall-of-the-booking-centre',
      contentVersion: '1.0.0',
      deckId: 'my_story_deck_01',
    });
    assert.equal(setRes.success, true);
    assert.equal(
      service.getCampaignProgress('fall-of-the-booking-centre')?.preferredPlayerDeckId,
      'my_story_deck_01'
    );

    const clearRes = service.setPreferredPlayerDeckId({
      campaignId: 'fall-of-the-booking-centre',
      contentVersion: '1.0.0',
      deckId: null,
    });
    assert.equal(clearRes.success, true);
    assert.equal(
      service.getCampaignProgress('fall-of-the-booking-centre')?.preferredPlayerDeckId,
      null
    );
    assert.equal(store.getItem(SAVED_DECKS_STORAGE_KEY), '{"sentinel":"intact"}');

    // Malformed nested CampaignProgressRecord fields -> archived in recovery before repair + latched
    store.setItem(
      STORY_PROGRESS_STORAGE_KEY,
      JSON.stringify({
        version: 1,
        savedAt: 12345,
        activeCampaignId: 'fall-of-the-booking-centre',
        campaigns: {
          'fall-of-the-booking-centre': {
            campaignId: 'fall-of-the-booking-centre',
            lastPlayedContentVersion: '1.0.0',
            startedAt: '2026-11-28T00:00:00Z',
            updatedAt: '2026-11-28T00:00:00Z',
            completedStageIds: 'corrupt-string',
            completedEncounterIds: ['s1-e1-unusual-welcome', 42, null],
            unlockedRewardIds: { bad: true },
            flags: ['not-a-record'],
            encounterStats: {
              's1-e1-unusual-welcome': { attempts: 'bad', wins: 1 },
            },
            preferredPlayerDeckId: 999,
          },
        },
      })
    );

    // Another caller invokes getCampaignProgress() first — would normally swallow one-shot recovered flag!
    const repairedRecord = service.getCampaignProgress('fall-of-the-booking-centre');
    assert.ok(repairedRecord);
    assert.deepEqual(repairedRecord.completedStageIds, []);
    assert.deepEqual(repairedRecord.completedEncounterIds, ['s1-e1-unusual-welcome']);
    assert.deepEqual(repairedRecord.unlockedRewardIds, []);
    assert.deepEqual(repairedRecord.flags, {});
    assert.equal(repairedRecord.preferredPlayerDeckId, null);

    // Original malformed payload was preserved in bounded recovery BEFORE normalization
    const recEntries = service.getRecoveryEntries();
    assert.equal(recEntries.length, 1);
    assert.ok(recEntries[0].rawPayload.includes('corrupt-string'));

    // Latched recovery event is STILL observable even though getCampaignProgress() already ran!
    const pending = service.getPendingRecoveryEvent();
    assert.ok(pending);
    assert.equal(pending.recoveryPreserved, true);
    const consumed = service.consumePendingRecoveryEvent();
    assert.ok(consumed);
    assert.equal(service.getPendingRecoveryEvent(), null);

    // Bounded FIFO retention still holds across 5 additional corruptions
    for (let i = 1; i <= 6; i += 1) {
      store.setItem(STORY_PROGRESS_STORAGE_KEY, `{"corrupt":${i}}`);
      service.loadAll();
    }
    const fifo = service.getRecoveryEntries();
    assert.equal(fifo.length, STORY_PROGRESS_MAX_RECOVERY_ENTRIES);
    assert.ok(store.getItem(STORY_PROGRESS_RECOVERY_KEY));

    // Quota failure during setPreferredPlayerDeckId does not claim persistent save
    const quotaStore: StoryKeyValueStore = {
      getItem: () => null,
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
      removeItem: () => {},
    };
    const quotaService = new StoryProgressService({ store: quotaStore, isPersistent: true });
    const quotaRes = quotaService.setPreferredPlayerDeckId({
      campaignId: 'fall-of-the-booking-centre',
      contentVersion: '1.0.0',
      deckId: 'any',
    });
    assert.equal(quotaRes.success, false);
    assert.equal(quotaRes.isPersistent, false);
  });
});

describe('Story Mode Stage 3A — Workstream D: Story Match Launch Contract', () => {
  test('launches valid Stage 1 and Stage 8 Boss encounters with FIXED_ROSTER opponent, exact difficulty/theme, and preserved StoryMatchContext', async () => {
    const starterDeck = getOfficialStarterDeck();
    const { deckService } = createIsolatedDeckService([starterDeck], starterDeck.id);
    const controller = new LiveGameController();

    // Launch Stage 1 Encounter 1
    const launchRes = await launchStoryEncounter({
      campaignId: 'fall-of-the-booking-centre',
      stageId: 'stage-01-first-shift',
      encounterId: 's1-e1-unusual-welcome',
      playerDeck: starterDeck,
      playerDeckSource: 'PROVIDED_STARTER',
      deckService,
      controller,
    });

    assert.equal(launchRes.ok, true, `Expected launch success, got: ${launchRes.error}`);
    assert.equal(launchRes.executed, true);
    assert.ok(launchRes.context);
    assert.equal(launchRes.context.isStoryMatch, true);
    assert.equal(launchRes.context.campaignId, 'fall-of-the-booking-centre');
    assert.equal(launchRes.context.stageId, 'stage-01-first-shift');
    assert.equal(launchRes.context.encounterId, 's1-e1-unusual-welcome');
    assert.equal(launchRes.context.encounterKind, 'STANDARD');
    assert.equal(launchRes.context.opponentCharacterId, 'first-year-student');
    assert.equal(launchRes.context.opponentName, 'First-Year Student');
    assert.equal(launchRes.context.difficulty, 'FIRST_YEAR');
    assert.equal(launchRes.context.battlefieldTheme, 'RENTAL_CENTRE');
    assert.equal(launchRes.context.playerDeckSource, 'PROVIDED_STARTER');

    assert.equal(controller.getDifficulty(), 'FIRST_YEAR');
    assert.equal(controller.getBattlefield(), 'RENTAL_CENTRE');
    assert.equal(controller.isLiveMatch(), true);

    // Launch Stage 8 Boss (Jeff Winch)
    const bossRes = await launchStoryEncounter({
      campaignId: 'fall-of-the-booking-centre',
      stageId: 'stage-08-battle-for-booking-centre',
      encounterId: 's8-e3-boss-first-registrar',
      playerDeck: starterDeck,
      playerDeckSource: 'SAVED_DECK',
      deckService,
      controller,
    });
    assert.equal(bossRes.ok, true);
    assert.equal(bossRes.context?.encounterKind, 'BOSS');
    assert.equal(bossRes.context?.difficulty, 'THESIS_DEFENCE');
    assert.equal(bossRes.context?.opponentName, 'Jeff Winch');
    assert.equal(controller.getDifficulty(), 'THESIS_DEFENCE');
  });

  test('rejects invalid player deck, non-FIXED_ROSTER opponent, and unknown campaign/stage/encounter IDs without launching', async () => {
    const validDeck = getOfficialStarterDeck();
    const invalidPlayerDeck = makeInvalidDeck('bad_player', 'Too Short');
    const controller = new LiveGameController();

    // 1. Invalid player deck
    const badPlayer = await launchStoryEncounter({
      campaignId: 'fall-of-the-booking-centre',
      stageId: 'stage-01-first-shift',
      encounterId: 's1-e1-unusual-welcome',
      playerDeck: invalidPlayerDeck,
      controller,
    });
    assert.equal(badPlayer.ok, false);
    assert.equal(badPlayer.executed, false);
    assert.equal(controller.isLiveMatch(), false);

    // 2. Unknown campaign / stage / encounter
    const badCamp = await launchStoryEncounter({
      campaignId: 'missing-campaign',
      stageId: 'stage-01-first-shift',
      encounterId: 's1-e1-unusual-welcome',
      playerDeck: validDeck,
      controller,
    });
    assert.equal(badCamp.ok, false);
    assert.equal(badCamp.executed, false);

    const badStage = await launchStoryEncounter({
      campaignId: 'fall-of-the-booking-centre',
      stageId: 'stage-missing',
      encounterId: 's1-e1-unusual-welcome',
      playerDeck: validDeck,
      controller,
    });
    assert.equal(badStage.ok, false);

    const badEnc = await launchStoryEncounter({
      campaignId: 'fall-of-the-booking-centre',
      stageId: 'stage-01-first-shift',
      encounterId: 'enc-missing',
      playerDeck: validDeck,
      controller,
    });
    assert.equal(badEnc.ok, false);

    // 3. Invalid / non-FIXED_ROSTER opponent roster rejected via isolated campaign registry
    const badCampaign = cloneCampaign();
    badCampaign.stages[0].encounters[0].opponentDeck = {
      strategy: 'AI_GENERATED',
      preferredDepartment: 'ADMIN',
    };
    const mockRegistry = {
      getById: (id: string) => (id === badCampaign.id ? badCampaign : undefined),
    };
    const badOpp = await launchStoryEncounter({
      campaignId: badCampaign.id,
      stageId: badCampaign.stages[0].id,
      encounterId: badCampaign.stages[0].encounters[0].id,
      playerDeck: validDeck,
      registry: mockRegistry,
      controller,
    });
    assert.equal(badOpp.ok, false);
    assert.equal(badOpp.executed, false);
    assert.equal(controller.isLiveMatch(), false);
  });
});
