/**
 * BOOKING WARS — Story Mode Stage 3B.2A Bridge & Launcher Correlation Tests
 *
 * Verifies strictly isolated in-memory runtime behavior for:
 * 1. Collision-resistant unique match ID generation & full propagation (bridge + Story launcher)
 * 2. Explicit match ID preservation across startMatchWithRosters, executeAppLaunchMatch & launchStoryEncounter
 * 3. Fixed-roster AI diagnostics cleanup (clear stale diagnostics when p2Roster is supplied)
 * 4. LiveGameController.reset() cleanup of both lastMatchManifests & lastAIDeckDiagnostics
 * 5. Synchronous pre-validation re-entrancy lock & full lock release across success/failure/throw paths
 *
 * Zero real localStorage, IndexedDB, saved-deck, or campaign-progress mutations.
 */

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import {
  FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN,
  buildEphemeralProvidedStarterDeck,
  launchStoryEncounter,
} from '../../story';
import {
  LiveGameController,
  executeAppLaunchMatch,
  generateUniqueMatchId,
} from '../matchBridge';
import { cardBridge } from '../cardBridge';
import { archiveStorage } from '../storage';
import { cardArtworkManager } from '../cardArtworkManager';
import { PlayableCardDefinition } from '../types';
import {
  MemoryKeyValueStore,
  SAVED_DECKS_STORAGE_KEY,
  SavedDeck,
  SavedDeckService,
} from '../savedDeckService';

function getOfficialStarterDeck(): SavedDeck {
  const deck = buildEphemeralProvidedStarterDeck(FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN);
  assert.ok(deck, 'Expected providedDeck starter on Fall of the Booking Centre');
  return deck;
}

function makeInvalidDeck(id: string, name: string): SavedDeck {
  const starter = getOfficialStarterDeck();
  return {
    id,
    name,
    cards: starter.cards.slice(0, 3).map((c) => ({ cardId: c.cardId, quantity: c.quantity })),
    createdAt: '2026-11-30T00:00:00.000Z',
    updatedAt: '2026-11-30T00:00:00.000Z',
  };
}

function createIsolatedDeckService(
  decks: SavedDeck[],
  activeDeckId: string | null
): { kvStore: MemoryKeyValueStore; deckService: SavedDeckService } {
  const kvStore = new MemoryKeyValueStore();
  kvStore.setItem(
    SAVED_DECKS_STORAGE_KEY,
    JSON.stringify({
      version: 1,
      activeDeckId,
      decks,
      savedAt: '2026-11-30T00:00:00.000Z',
    })
  );
  return {
    kvStore,
    deckService: new SavedDeckService(kvStore, true),
  };
}

describe('Story Mode Stage 3B.2A — Match Identity, Diagnostics Cleanup & Launcher Re-Entrancy', () => {
  test('generates unique non-colliding match IDs across rapid sequential launches and preserves explicit matchId', async () => {
    const starterDeck = getOfficialStarterDeck();
    const { deckService } = createIsolatedDeckService([starterDeck], starterDeck.id);
    const controller = new LiveGameController();

    const seenIds = new Set<string>();
    for (let i = 0; i < 20; i += 1) {
      const generated = generateUniqueMatchId('bw-match');
      assert.ok(!/^bw-match-\d{4}$/.test(generated), `Must not use 4-digit timestamp suffix: ${generated}`);
      assert.notEqual(generated, 'bw-match-772');
      assert.notEqual(generated, 'demo-battlefield');
      seenIds.add(generated);
    }
    assert.equal(seenIds.size, 20, '20 rapid generateUniqueMatchId calls must be unique');

    // Rapid sequential startMatchWithRosters launches never collide
    const launchIds = new Set<string>();
    for (let i = 0; i < 10; i += 1) {
      const res = await controller.startMatchWithRosters(starterDeck, starterDeck, {
        shuffleDecks: false,
      });
      assert.equal(res.success, true);
      assert.ok(res.matchId);
      assert.equal(res.matchId, res.gameState?.matchId);
      assert.equal(res.matchId, res.visualState?.matchId);
      assert.equal(res.matchId, controller.getLastMatchManifests()?.matchId);
      launchIds.add(res.matchId);
    }
    assert.equal(launchIds.size, 10, '10 rapid sequential launches must yield 10 unique matchIds');

    // Explicit matchId is preserved end-to-end across executeAppLaunchMatch
    const isDeployingRef = { current: false };
    const explicitPlayRes = await executeAppLaunchMatch({
      isDeployingRef,
      deckOrId: starterDeck,
      matchId: 'explicit-play-match-9001',
      deckService,
      controller,
      difficulty: 'TECHNOLOGIST',
      battlefield: 'FILM_STUDIO',
      skipGlobalUnlockCheck: true,
    });
    assert.equal(explicitPlayRes.executed, true);
    assert.equal(explicitPlayRes.success, true);
    assert.equal(explicitPlayRes.matchId, 'explicit-play-match-9001');
    assert.equal(controller.getEngineState()?.matchId, 'explicit-play-match-9001');
    assert.equal(controller.getState().matchId, 'explicit-play-match-9001');
    assert.equal(controller.getLastMatchManifests()?.matchId, 'explicit-play-match-9001');

    // Story launch generates ONE unique ID and propagates it identically everywhere
    const storyRes = await launchStoryEncounter({
      campaignId: 'fall-of-the-booking-centre',
      stageId: 'stage-01-first-shift',
      encounterId: 's1-e1-unusual-welcome',
      playerDeck: starterDeck,
      playerDeckSource: 'PROVIDED_STARTER',
      deckService,
      controller,
    });
    assert.equal(storyRes.ok, true);
    assert.equal(storyRes.executed, true);
    assert.ok(storyRes.matchId);
    assert.ok(storyRes.matchId.startsWith('story-s1-e1-unusual-welcome-'));
    assert.equal(storyRes.context?.matchId, storyRes.matchId);
    assert.equal(storyRes.matchResult?.matchId, storyRes.matchId);
    assert.equal(controller.getEngineState()?.matchId, storyRes.matchId);
    assert.equal(controller.getState().matchId, storyRes.matchId);
    assert.equal(controller.getLastMatchManifests()?.matchId, storyRes.matchId);

    // Explicit matchId passed to launchStoryEncounter is also preserved identically
    const explicitStoryRes = await launchStoryEncounter({
      campaignId: 'fall-of-the-booking-centre',
      stageId: 'stage-01-first-shift',
      encounterId: 's1-e2-broken-reception',
      playerDeck: starterDeck,
      playerDeckSource: 'SAVED_DECK',
      matchId: 'explicit-story-id-42',
      deckService,
      controller,
    });
    assert.equal(explicitStoryRes.ok, true);
    assert.equal(explicitStoryRes.matchId, 'explicit-story-id-42');
    assert.equal(explicitStoryRes.context?.matchId, 'explicit-story-id-42');
    assert.equal(explicitStoryRes.matchResult?.matchId, 'explicit-story-id-42');
    assert.equal(controller.getEngineState()?.matchId, 'explicit-story-id-42');
    assert.equal(controller.getState().matchId, 'explicit-story-id-42');
    assert.equal(controller.getLastMatchManifests()?.matchId, 'explicit-story-id-42');

    // Whitespace-only matchId falls back to generated unique ID in both bridge and Story launcher
    const wsBridgeRes = await controller.startMatchWithRosters(starterDeck, starterDeck, {
      matchId: '   ',
      shuffleDecks: false,
    });
    assert.equal(wsBridgeRes.success, true);
    assert.ok(wsBridgeRes.matchId && wsBridgeRes.matchId.startsWith('bw-match-'));
    const wsStoryRes = await launchStoryEncounter({
      campaignId: 'fall-of-the-booking-centre',
      stageId: 'stage-01-first-shift',
      encounterId: 's1-e1-unusual-welcome',
      playerDeck: starterDeck,
      matchId: '   ',
      deckService,
      controller,
    });
    assert.equal(wsStoryRes.ok, true);
    assert.ok(wsStoryRes.matchId && wsStoryRes.matchId.startsWith('story-s1-e1-unusual-welcome-'));
    assert.equal(wsStoryRes.context?.matchId, wsStoryRes.matchId);
  });

  test('ordinary PLAY remains compatible, fixed-roster Story launch clears stale AI diagnostics, and reset() clears both manifests and diagnostics', async () => {
    const starterDeck = getOfficialStarterDeck();
    const { deckService } = createIsolatedDeckService([starterDeck], starterDeck.id);
    const controller = new LiveGameController();

    // 1. Run an ordinary PLAY match (no p2Roster -> constructs AI deck and sets diagnostics)
    const isDeployingRef = { current: false };
    const playRes = await executeAppLaunchMatch({
      isDeployingRef,
      deckOrId: starterDeck,
      deckService,
      controller,
      difficulty: 'COORDINATOR',
      battlefield: 'RENTAL_CENTRE',
      skipGlobalUnlockCheck: true,
    });
    assert.equal(playRes.executed, true);
    assert.equal(playRes.success, true);
    assert.ok(playRes.matchId);
    assert.ok(controller.getAIDeckDiagnostics(), 'Ordinary AI match must populate AIDeckDiagnostics');
    const playManifests = controller.getLastMatchManifests();
    assert.ok(playManifests);
    assert.equal(playManifests.p2.newlyGenerated, true);

    // 2. Run a Story FIXED_ROSTER encounter on the SAME controller
    const storyRes = await launchStoryEncounter({
      campaignId: 'fall-of-the-booking-centre',
      stageId: 'stage-01-first-shift',
      encounterId: 's1-e3-boss-gatekeeper',
      playerDeck: starterDeck,
      playerDeckSource: 'PROVIDED_STARTER',
      deckService,
      controller,
    });
    assert.equal(storyRes.ok, true);
    assert.equal(
      controller.getAIDeckDiagnostics(),
      null,
      'Fixed-roster launch must clear stale AIDeckDiagnostics from preceding AI match'
    );
    const storyManifests = controller.getLastMatchManifests();
    assert.ok(storyManifests);
    assert.equal(storyManifests.p2.newlyGenerated, false);
    assert.equal(storyManifests.p2.generationPathway, 'Explicitly Supplied SavedDeck Roster');
    assert.equal(storyManifests.p2.excludedCards, undefined);

    // 3. Re-populate AI diagnostics, then verify reset() clears BOTH manifests and diagnostics
    const secondPlayRes = await executeAppLaunchMatch({
      isDeployingRef,
      deckOrId: starterDeck,
      deckService,
      controller,
      difficulty: 'TECHNOLOGIST',
      battlefield: 'FILM_STUDIO',
      skipGlobalUnlockCheck: true,
    });
    assert.equal(secondPlayRes.success, true);
    assert.ok(controller.getAIDeckDiagnostics());
    assert.ok(controller.getLastMatchManifests());

    controller.reset();
    assert.equal(controller.getAIDeckDiagnostics(), null, 'reset() must clear lastAIDeckDiagnostics');
    assert.equal(controller.getLastMatchManifests(), null, 'reset() must clear lastMatchManifests');
    assert.equal(controller.isLiveMatch(), false);
    assert.equal(controller.isEngineBacked(), false);
    assert.equal(controller.getState().matchId, 'bw-match-772');
  });

  test('launchStoryEncounter acquires deployment lock synchronously before async validation and always releases it cleanly', async () => {
    const starterDeck = getOfficialStarterDeck();
    const { deckService, kvStore } = createIsolatedDeckService([starterDeck], starterDeck.id);
    const savedBefore = kvStore.getItem(SAVED_DECKS_STORAGE_KEY);
    const controller = new LiveGameController();
    const sharedDeployingRef = { current: false };

    // Deferred validator lets us inspect lock timing & force concurrent overlap
    let resolveDeferredValidation!: () => void;
    const deferredGate = new Promise<void>((resolve) => {
      resolveDeferredValidation = resolve;
    });

    let validatorCalls = 0;
    let executorCalls = 0;

    const firstPromise = launchStoryEncounter({
      campaignId: 'fall-of-the-booking-centre',
      stageId: 'stage-01-first-shift',
      encounterId: 's1-e1-unusual-welcome',
      playerDeck: starterDeck,
      isDeployingRef: sharedDeployingRef,
      deckService,
      controller,
      rosterValidator: async (deck) => {
        validatorCalls += 1;
        await deferredGate;
        return {
          valid: true,
          deckId: deck.id,
          deckName: deck.name,
          totalCards: 30,
          supervisorCount: 1,
          missingCardIds: [],
          draftCardIds: [],
          errors: [],
        };
      },
      launchExecutor: async (opts) => {
        executorCalls += 1;
        return executeAppLaunchMatch(opts);
      },
    });

    // Synchronously locked BEFORE deferred validation completes
    assert.equal(
      sharedDeployingRef.current,
      true,
      'Deployment lock must be acquired synchronously before async validation resolves'
    );

    // Concurrent second call while suspended in validation must reject immediately
    const secondRes = await launchStoryEncounter({
      campaignId: 'fall-of-the-booking-centre',
      stageId: 'stage-01-first-shift',
      encounterId: 's1-e1-unusual-welcome',
      playerDeck: starterDeck,
      isDeployingRef: sharedDeployingRef,
      deckService,
      controller,
      rosterValidator: async (deck) => {
        validatorCalls += 1;
        return {
          valid: true,
          deckId: deck.id,
          deckName: deck.name,
          totalCards: 30,
          supervisorCount: 1,
          missingCardIds: [],
          draftCardIds: [],
          errors: [],
        };
      },
      launchExecutor: async (opts) => {
        executorCalls += 1;
        return executeAppLaunchMatch(opts);
      },
    });

    assert.equal(secondRes.ok, false);
    assert.equal(secondRes.executed, false);
    assert.match(secondRes.error ?? '', /already in progress/i);
    assert.equal(validatorCalls, 1, 'Rejected concurrent invocation must not enter rosterValidator');
    assert.equal(executorCalls, 0, 'Rejected concurrent invocation must not invoke launchExecutor');
    assert.equal(sharedDeployingRef.current, true, 'First invocation must still hold lock');

    // Now unblock first invocation
    resolveDeferredValidation();
    const firstRes = await firstPromise;
    assert.equal(firstRes.ok, true);
    assert.equal(firstRes.executed, true);
    assert.equal(executorCalls, 1);
    assert.equal(sharedDeployingRef.current, false, 'Lock must be released on success');

    // Release on early validation rejection (unknown encounter) + observable onError
    const seenErrors: Array<{ title: string; errors: string[] }> = [];
    const badEncRes = await launchStoryEncounter({
      campaignId: 'fall-of-the-booking-centre',
      stageId: 'stage-01-first-shift',
      encounterId: 'non-existent',
      playerDeck: starterDeck,
      isDeployingRef: sharedDeployingRef,
      deckService,
      controller,
      onError: (err) => seenErrors.push(err),
    });
    assert.equal(badEncRes.ok, false);
    assert.equal(sharedDeployingRef.current, false, 'Lock must release after unknown encounter error');
    assert.equal(seenErrors.length, 1);

    // Release on invalid player deck
    const invalidRes = await launchStoryEncounter({
      campaignId: 'fall-of-the-booking-centre',
      stageId: 'stage-01-first-shift',
      encounterId: 's1-e1-unusual-welcome',
      playerDeck: makeInvalidDeck('bad_deck', 'Invalid Deck'),
      isDeployingRef: sharedDeployingRef,
      deckService,
      controller,
      onError: (err) => seenErrors.push(err),
    });
    assert.equal(invalidRes.ok, false);
    assert.equal(sharedDeployingRef.current, false, 'Lock must release after invalid player deck');
    assert.equal(seenErrors.length, 2);

    // Release when launchExecutor fails
    const failedExecRes = await launchStoryEncounter({
      campaignId: 'fall-of-the-booking-centre',
      stageId: 'stage-01-first-shift',
      encounterId: 's1-e1-unusual-welcome',
      playerDeck: starterDeck,
      isDeployingRef: sharedDeployingRef,
      deckService,
      controller,
      launchExecutor: async (opts) => {
        opts.onError?.({ title: 'Engine Failure', errors: ['Simulated launch failure'] });
        return { executed: true, success: false, error: 'Simulated launch failure', matchId: opts.matchId };
      },
      onError: (err) => seenErrors.push(err),
    });
    assert.equal(failedExecRes.ok, false);
    assert.equal(failedExecRes.executed, true);
    assert.equal(failedExecRes.error, 'Simulated launch failure');
    assert.equal(sharedDeployingRef.current, false, 'Lock must release after launch failure');
    assert.equal(seenErrors.length, 3);

    // Release even if rosterValidator throws unexpectedly
    await assert.rejects(
      () =>
        launchStoryEncounter({
          campaignId: 'fall-of-the-booking-centre',
          stageId: 'stage-01-first-shift',
          encounterId: 's1-e1-unusual-welcome',
          playerDeck: starterDeck,
          isDeployingRef: sharedDeployingRef,
          deckService,
          controller,
          rosterValidator: async () => {
            throw new Error('Validator crashed');
          },
        }),
      /Validator crashed/
    );
    assert.equal(sharedDeployingRef.current, false, 'Lock must release if validator throws');

    // Subsequent valid launch works cleanly after all prior failures
    const recoveryLaunchRes = await launchStoryEncounter({
      campaignId: 'fall-of-the-booking-centre',
      stageId: 'stage-01-first-shift',
      encounterId: 's1-e1-unusual-welcome',
      playerDeck: starterDeck,
      isDeployingRef: sharedDeployingRef,
      deckService,
      controller,
    });
    assert.equal(recoveryLaunchRes.ok, true);
    assert.equal(sharedDeployingRef.current, false);

    // Cross-lock exclusion: shared isDeployingRef rejects concurrent executeAppLaunchMatch when Story holds lock
    let releaseCrossGate!: () => void;
    const crossGate = new Promise<void>((resolve) => {
      releaseCrossGate = resolve;
    });
    const activeStoryPromise = launchStoryEncounter({
      campaignId: 'fall-of-the-booking-centre',
      stageId: 'stage-01-first-shift',
      encounterId: 's1-e1-unusual-welcome',
      playerDeck: starterDeck,
      isDeployingRef: sharedDeployingRef,
      deckService,
      controller,
      rosterValidator: async (deck) => {
        await crossGate;
        return {
          valid: true,
          deckId: deck.id,
          deckName: deck.name,
          totalCards: 30,
          supervisorCount: 1,
          missingCardIds: [],
          draftCardIds: [],
          errors: [],
        };
      },
    });
    assert.equal(sharedDeployingRef.current, true);
    const blockedPlayRes = await executeAppLaunchMatch({
      isDeployingRef: sharedDeployingRef,
      deckOrId: starterDeck,
      deckService,
      controller,
    });
    assert.equal(blockedPlayRes.executed, false);
    assert.match(blockedPlayRes.error ?? '', /already in progress/i);
    assert.equal(sharedDeployingRef.current, true, 'Cross-rejected PLAY must not release Story lock');
    releaseCrossGate();
    const activeStoryRes = await activeStoryPromise;
    assert.equal(activeStoryRes.ok, true);
    assert.equal(sharedDeployingRef.current, false);
    assert.equal(kvStore.getItem(SAVED_DECKS_STORAGE_KEY), savedBefore, 'Saved decks must stay untouched');
  });

  test('DEFECT-3B2A-01 regression: failed p2Roster validation or Step 3 lease failure leaves prior AI match & diagnostics intact', async () => {
    const starterDeck = getOfficialStarterDeck();
    const { deckService } = createIsolatedDeckService([starterDeck], starterDeck.id);

    const officialSample = cardBridge.getOfficialSet1PlayableDefinition('bw-s1-006');
    assert.ok(officialSample, 'Expected Official Set 1 card bw-s1-006');
    const importedPlayable: PlayableCardDefinition = {
      ...officialSample,
      playableCardId: 'imp_lease_fail_card',
      archiveId: 'arch_lease_fail_01',
      cardType: 'CHARACTER',
      isActive: true,
    };

    const customStorage = Object.create(archiveStorage) as typeof archiveStorage;
    customStorage.getAllPlayableCards = async () => [importedPlayable];

    const failingArtworkManager = Object.create(cardArtworkManager) as typeof cardArtworkManager;
    failingArtworkManager.acquireArtworkUrl = async (archiveId: string) => {
      if (archiveId === 'arch_lease_fail_01') {
        throw new Error('Simulated Step 3 lease failure');
      }
      return null;
    };

    const controller = new LiveGameController(cardBridge, customStorage, failingArtworkManager);
    const isDeployingRef = { current: false };

    // 1. Succeed with an ordinary AI match so engineState, manifests, and lastAIDeckDiagnostics are populated
    const aiRes = await executeAppLaunchMatch({
      isDeployingRef,
      deckOrId: starterDeck,
      deckService,
      controller,
      difficulty: 'WORK_STUDY',
      battlefield: 'RENTAL_CENTRE',
      skipGlobalUnlockCheck: true,
    });
    assert.equal(aiRes.success, true);
    const aiMatchId = aiRes.matchId;
    const aiDiagBefore = controller.getAIDeckDiagnostics();
    const aiManifestsBefore = controller.getLastMatchManifests();
    assert.ok(aiDiagBefore, 'AI match must populate diagnostics');
    assert.ok(aiManifestsBefore, 'AI match must populate manifests');

    // 2. Failed p2Roster validation leaves prior AI match & diagnostics intact
    const badP2Res = await controller.startMatchWithRosters(
      starterDeck,
      makeInvalidDeck('invalid_p2', 'Too Few Cards')
    );
    assert.equal(badP2Res.success, false);
    assert.equal(controller.getEngineState()?.matchId, aiMatchId);
    assert.equal(controller.getAIDeckDiagnostics(), aiDiagBefore);
    assert.equal(controller.getLastMatchManifests(), aiManifestsBefore);

    // 3. Valid p2Roster whose Step 3 artwork lease throws must ALSO leave prior AI match & diagnostics intact
    const leaseFailP2Deck: SavedDeck = {
      id: 'p2_lease_fail_deck',
      name: 'P2 Imported Lease Fail',
      cards: starterDeck.cards.map((c) =>
        c.cardId === 'bw-s1-006'
          ? { cardId: 'imp_lease_fail_card', quantity: c.quantity }
          : { ...c }
      ),
      createdAt: '2026-11-30T00:00:00.000Z',
      updatedAt: '2026-11-30T00:00:00.000Z',
    };
    const leaseFailRes = await controller.startMatchWithRosters(starterDeck, leaseFailP2Deck);
    assert.equal(leaseFailRes.success, false);
    assert.match(leaseFailRes.error ?? '', /Simulated Step 3 lease failure/);
    assert.equal(controller.getEngineState()?.matchId, aiMatchId);
    assert.equal(controller.getLastMatchManifests(), aiManifestsBefore);
    assert.equal(
      controller.getAIDeckDiagnostics(),
      aiDiagBefore,
      'Failed Step 3 lease acquisition must not prematurely wipe lastAIDeckDiagnostics'
    );

    // 4. Subsequent valid fixed-roster launch succeeds and clears lastAIDeckDiagnostics to null
    const validFixedRes = await controller.startMatchWithRosters(starterDeck, starterDeck);
    assert.equal(validFixedRes.success, true);
    assert.equal(controller.getAIDeckDiagnostics(), null);
    assert.equal(controller.getLastMatchManifests()?.p2.newlyGenerated, false);
  });
});
