/**
 * BOOKING WARS — Story Mode Stage 1 & 1.1 Framework Tests
 *
 * Tests schema validation, incomplete-catalog rejection, providedDeck & encounter
 * fixed-roster checks, isolated progress persistence, malformed recovery preservation,
 * bounded FIFO retention, storage probe cleanup, flag/reset semantics, registry, and fallbacks.
 */

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import { OFFICIAL_SET_1_CARDS } from '../../officialSet1';
import { validateRosterForMatch } from '../matchBridge';
import { SAVED_DECKS_STORAGE_KEY } from '../savedDeckService';
import {
  BLANK_CAMPAIGN_TEMPLATE,
  CampaignDefinition,
  CampaignRegistry,
  MemoryStoryStore,
  STORY_PROGRESS_MAX_RECOVERY_ENTRIES,
  STORY_PROGRESS_RECOVERY_KEY,
  STORY_PROGRESS_STORAGE_KEY,
  STORY_STORAGE_PROBE_KEY,
  StoryCharacter,
  StoryKeyValueStore,
  StoryProgressService,
  probeBrowserStorage,
  resolveCharacterPortrait,
  resolveStageBackdrop,
  resolveStoryMusicCue,
  resolveStorySfxCue,
  validateCampaignDefinition,
} from '../../story';

const EXISTING_SETTINGS_STORAGE_KEY = 'booking_wars_client_settings_v1';

function cloneTemplate(): CampaignDefinition {
  return JSON.parse(JSON.stringify(BLANK_CAMPAIGN_TEMPLATE)) as CampaignDefinition;
}

describe('Story Mode Stage 1 & 1.1 — Framework Foundation & Hardening', () => {
  test('BLANK_CAMPAIGN_TEMPLATE passes complete catalog validation & matchBridge validation against Official Set 1', async () => {
    const res = validateCampaignDefinition(BLANK_CAMPAIGN_TEMPLATE, {
      cardCatalog: OFFICIAL_SET_1_CARDS,
    });
    assert.strictEqual(res.valid, true, `Expected valid template, got: ${res.errors.join('; ')}`);
    assert.strictEqual(res.catalogVerified, true);
    assert.strictEqual(res.completeness, 'COMPLETE');
    assert.deepStrictEqual(res.errors, []);
    assert.strictEqual(BLANK_CAMPAIGN_TEMPLATE.deckPolicy.mode, 'HYBRID');

    const enc = BLANK_CAMPAIGN_TEMPLATE.stages[0].encounters[0];
    assert.strictEqual(enc.opponentDeck.strategy, 'FIXED_ROSTER');
    const savedDeckShape = {
      id: 'template-roster-check',
      name: enc.opponentDeck.deckName,
      cards: enc.opponentDeck.cards.map((c) => ({ cardId: c.cardId, quantity: c.quantity })),
      createdAt: '2026-11-28T00:00:00Z',
      updatedAt: '2026-11-28T00:00:00Z',
    };
    const bridgeResult = await validateRosterForMatch(savedDeckShape);
    assert.deepStrictEqual(bridgeResult.errors, []);
  });

  test('Explicit incomplete-catalog behavior: omitting cardCatalog fails by default and flags INCOMPLETE_CATALOG even if allowIncompleteCatalog is true', () => {
    // Default behavior when cardCatalog is omitted: NOT valid, explicitly INCOMPLETE_CATALOG
    const omitted = validateCampaignDefinition(BLANK_CAMPAIGN_TEMPLATE);
    assert.strictEqual(omitted.valid, false);
    assert.strictEqual(omitted.catalogVerified, false);
    assert.strictEqual(omitted.completeness, 'INCOMPLETE_CATALOG');
    assert.ok(omitted.errors.some((e) => e.includes('Incomplete roster validation')));

    // Explicit allowIncompleteCatalog: true still marks catalogVerified=false and completeness=INCOMPLETE_CATALOG
    const structuralOnly = validateCampaignDefinition(BLANK_CAMPAIGN_TEMPLATE, {
      allowIncompleteCatalog: true,
    });
    assert.strictEqual(structuralOnly.valid, true);
    assert.strictEqual(structuralOnly.catalogVerified, false);
    assert.strictEqual(structuralOnly.completeness, 'INCOMPLETE_CATALOG');
    assert.ok(structuralOnly.warnings.some((w) => w.includes('Incomplete roster validation')));
  });

  test('Validator rejects invalid schemaVersion, duplicate IDs, broken references, bad enums, unlock cycles, unknown IDs, and bad Supervisor counts', () => {
    const badVer = cloneTemplate() as unknown as Record<string, unknown>;
    badVer.schemaVersion = 999;
    const verRes = validateCampaignDefinition(badVer, { cardCatalog: OFFICIAL_SET_1_CARDS });
    assert.strictEqual(verRes.valid, false);
    assert.ok(verRes.errors.some((e) => e.includes('schemaVersion')));

    const badRefs = cloneTemplate();
    const s2 = JSON.parse(JSON.stringify(badRefs.stages[0]));
    s2.encounters[0].id = 'unique-enc-2';
    s2.encounters[0].opponentCharacterId = 'missing-char';
    (s2.encounters[0] as { difficulty: string }).difficulty = 'IMPOSSIBLE_TIER';
    badRefs.stages.push(s2);
    const refRes = validateCampaignDefinition(badRefs, { cardCatalog: OFFICIAL_SET_1_CARDS });
    assert.strictEqual(refRes.valid, false);
    assert.ok(refRes.errors.some((e) => e.includes('Duplicate stage id')));
    assert.ok(refRes.errors.some((e) => e.includes('unknown opponentCharacterId')));
    assert.ok(refRes.errors.some((e) => e.includes('invalid AIDifficulty')));

    const cyclic = cloneTemplate();
    const stageA = cyclic.stages[0];
    stageA.id = 'stage-a';
    stageA.unlockRule = { requiresCompletedStageIds: ['stage-b'] };
    const stageB = JSON.parse(JSON.stringify(stageA));
    stageB.id = 'stage-b';
    stageB.encounters[0].id = 'enc-b-1';
    stageB.preMatchDialogue = { id: 'dlg-b-pre', lines: [{ text: 'Hi' }] };
    stageB.postVictoryDialogue = { id: 'dlg-b-win', lines: [{ text: 'Bye' }] };
    stageB.unlockRule = { requiresCompletedStageIds: ['stage-a'] };
    cyclic.stages.push(stageB);
    const cycleRes = validateCampaignDefinition(cyclic, { cardCatalog: OFFICIAL_SET_1_CARDS });
    assert.strictEqual(cycleRes.valid, false);
    assert.ok(cycleRes.errors.some((e) => e.includes('unlock cycle detected')));

    // Unknown card ID + 2 Supervisors + >2 copies + wrong count
    const badDeck = cloneTemplate();
    const deck = badDeck.stages[0].encounters[0].opponentDeck;
    if (deck.strategy === 'FIXED_ROSTER') {
      deck.cards[0].quantity = 2; // 2 Supervisors
      deck.cards[1].quantity = 3; // >2 copies
      deck.cards.push({ cardId: 'nonexistent-card', quantity: 1 });
    }
    const deckRes = validateCampaignDefinition(badDeck, { cardCatalog: OFFICIAL_SET_1_CARDS });
    assert.strictEqual(deckRes.valid, false);
    assert.ok(deckRes.errors.some((e) => e.includes('exceeds maximum 2 copies')));
    assert.ok(deckRes.errors.some((e) => e.includes('does not exist in the provided card catalog')));
    assert.ok(deckRes.errors.some((e) => e.includes('exactly 30 cards')));
    assert.ok(deckRes.errors.some((e) => e.includes('exactly 1 Supervisor card')));

    // 0 Supervisors also fails explicitly
    const zeroSup = cloneTemplate();
    if (zeroSup.stages[0].encounters[0].opponentDeck.strategy === 'FIXED_ROSTER') {
      zeroSup.stages[0].encounters[0].opponentDeck.cards[0] = { cardId: 'bw-s1-012', quantity: 1 };
    }
    const zeroSupRes = validateCampaignDefinition(zeroSup, { cardCatalog: OFFICIAL_SET_1_CARDS });
    assert.strictEqual(zeroSupRes.valid, false);
    assert.ok(zeroSupRes.errors.some((e) => e.includes('exactly 1 Supervisor card (found 0)')));
  });

  test('customRosterValidator runs on BOTH deckPolicy.providedDeck and FIXED_ROSTER encounters, and skips AI_GENERATED encounters', () => {
    const campaign = cloneTemplate();
    campaign.deckPolicy.providedDeck = {
      id: 'starter-hybrid',
      name: 'Hybrid Starter',
      cards: JSON.parse(
        JSON.stringify(
          campaign.stages[0].encounters[0].opponentDeck.strategy === 'FIXED_ROSTER'
            ? campaign.stages[0].encounters[0].opponentDeck.cards
            : []
        )
      ),
    };

    // Add an AI_GENERATED encounter (customRosterValidator must NOT be called for it)
    const aiEnc = JSON.parse(JSON.stringify(campaign.stages[0].encounters[0]));
    aiEnc.id = 'ai-enc';
    aiEnc.opponentDeck = { strategy: 'AI_GENERATED', preferredDepartment: 'TECH' };
    aiEnc.preMatchDialogue = { id: 'ai-pre', lines: [{ text: 'AI pre' }] };
    aiEnc.postVictoryDialogue = { id: 'ai-win', lines: [{ text: 'AI win' }] };
    campaign.stages[0].encounters.push(aiEnc);

    const visitedKinds: string[] = [];
    const customRes = validateCampaignDefinition(campaign, {
      cardCatalog: OFFICIAL_SET_1_CARDS,
      customRosterValidator: (target) => {
        visitedKinds.push(`${target.kind}:${target.label}`);
        if (target.kind === 'CAMPAIGN_PROVIDED_DECK') {
          return ['Option A rule violated on starter'];
        }
        return [];
      },
    });

    assert.strictEqual(customRes.valid, false);
    assert.deepStrictEqual(visitedKinds, [
      'CAMPAIGN_PROVIDED_DECK:deckPolicy.providedDeck',
      'ENCOUNTER_OPPONENT_DECK:Encounter "template-s1-e1" opponentDeck',
    ]);
    assert.ok(
      customRes.errors.some((e) =>
        e.includes('deckPolicy.providedDeck: Option A rule violated on starter')
      )
    );

    // Invalid providedDeck alone (29 cards + unknown ID) fails even without customRosterValidator
    const brokenProvided = cloneTemplate();
    brokenProvided.deckPolicy.providedDeck = {
      id: 'broken-starter',
      name: 'Broken Starter',
      cards: [{ cardId: 'missing-starter-card', quantity: 1 }],
    };
    const brokenRes = validateCampaignDefinition(brokenProvided, {
      cardCatalog: OFFICIAL_SET_1_CARDS,
    });
    assert.strictEqual(brokenRes.valid, false);
    assert.ok(brokenRes.errors.some((e) => e.includes('deckPolicy.providedDeck')));
  });

  test('StoryProgressService protects malformed recovery data, enforces FIFO retention limit, handles write errors, and isolates storage', () => {
    const store = new MemoryStoryStore();
    store.setItem(SAVED_DECKS_STORAGE_KEY, '{"sentinel":"saved-decks"}');
    store.setItem(EXISTING_SETTINGS_STORAGE_KEY, '{"sentinel":"settings"}');

    let tick = 0;
    const service = new StoryProgressService({
      store,
      isPersistent: true,
      nowFn: () => `2026-11-28T08:30:0${tick++}.000Z`,
    });

    // 1. Victory, defeat, monotonic replay, and flag overwrite / reset semantics
    const v1 = service.recordEncounterVictory({
      campaignId: 'camp-alpha',
      contentVersion: '1.0.0',
      encounterId: 's1-e1',
      completedStageId: 'stage-1',
      rewardIds: ['badge-s1'],
      setFlags: { route: 'cautious', intact_flag: true },
      turnCount: 8,
    });
    assert.strictEqual(v1.success, true);
    assert.deepStrictEqual(v1.newlyClaimedRewardIds, ['badge-s1']);

    // Flag overwrite via Object.assign preserves unrelated keys
    service.recordEncounterVictory({
      campaignId: 'camp-alpha',
      contentVersion: '1.0.0',
      encounterId: 's1-e1',
      completedStageId: 'stage-1',
      rewardIds: ['badge-s1'],
      setFlags: { route: 'aggressive' },
      turnCount: 6,
    });
    const alphaProg = service.getCampaignProgress('camp-alpha');
    assert.strictEqual(alphaProg?.flags.route, 'aggressive');
    assert.strictEqual(alphaProg?.flags.intact_flag, true);
    assert.strictEqual(alphaProg?.encounterStats['s1-e1'].bestTurnCount, 6);

    // Explicit resetCampaignProgress clears only target campaign
    service.recordEncounterVictory({
      campaignId: 'camp-beta',
      contentVersion: '1.0.0',
      encounterId: 'b1-e1',
    });
    service.resetCampaignProgress('camp-beta');
    assert.strictEqual(service.getCampaignProgress('camp-beta'), null);
    assert.ok(service.getCampaignProgress('camp-alpha') !== null);

    // 2. Malformed primary + malformed recovery key: preserves malformed recovery evidence!
    store.setItem(STORY_PROGRESS_STORAGE_KEY, '{primary-corrupt');
    store.setItem(STORY_PROGRESS_RECOVERY_KEY, '{corrupt-recovery-evidence');
    const recoveredBoth = service.loadAll();
    assert.strictEqual(recoveredBoth.recovered, true);
    assert.strictEqual(recoveredBoth.recoveryPreserved, true);
    assert.strictEqual(recoveredBoth.preservedMalformedRecovery, true);
    const entriesAfterBoth = service.getRecoveryEntries();
    assert.strictEqual(entriesAfterBoth.length, 2);
    assert.strictEqual(entriesAfterBoth[0].rawPayload, '{corrupt-recovery-evidence');
    assert.strictEqual(entriesAfterBoth[1].rawPayload, '{primary-corrupt');

    // 3. Recovery works cleanly and subsequent victory persists normally
    const afterRec = service.recordEncounterVictory({
      campaignId: 'camp-alpha',
      contentVersion: '1.0.0',
      encounterId: 's1-e2',
    });
    assert.strictEqual(afterRec.success, true);
    assert.deepStrictEqual(service.getCampaignProgress('camp-alpha')?.completedEncounterIds, ['s1-e2']);

    // 4. Bounded FIFO retention limit (STORY_PROGRESS_MAX_RECOVERY_ENTRIES = 5)
    for (let i = 1; i <= 5; i++) {
      store.setItem(STORY_PROGRESS_STORAGE_KEY, `{"broken":${i}}`);
      service.loadAll();
    }
    const bounded = service.getRecoveryEntries();
    assert.strictEqual(bounded.length, STORY_PROGRESS_MAX_RECOVERY_ENTRIES);
    // Oldest entries ('{corrupt-recovery-evidence', '{primary-corrupt') evicted; latest 5 kept
    assert.deepStrictEqual(
      bounded.map((e) => e.rawPayload),
      ['{"broken":1}', '{"broken":2}', '{"broken":3}', '{"broken":4}', '{"broken":5}']
    );

    // 5. Storage write failures do not throw and accurately report failure
    const failingStore: StoryKeyValueStore = {
      getItem: (k) => (k === STORY_PROGRESS_STORAGE_KEY ? '{corrupt-write-fail' : null),
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
      removeItem: () => {},
    };
    const failingService = new StoryProgressService({ store: failingStore, isPersistent: true });
    const failLoad = failingService.loadAll();
    assert.strictEqual(failLoad.recovered, true);
    assert.strictEqual(failLoad.recoveryPreserved, false);
    assert.ok(failLoad.recoveryError?.includes('QuotaExceededError'));
    const failSave = failingService.recordEncounterDefeat({
      campaignId: 'camp-alpha',
      contentVersion: '1.0.0',
      encounterId: 's1-e1',
    });
    assert.strictEqual(failSave.success, false);
    assert.strictEqual(failSave.isPersistent, false);

    // Existing unrelated keys remain completely untouched
    assert.strictEqual(store.getItem(SAVED_DECKS_STORAGE_KEY), '{"sentinel":"saved-decks"}');
    assert.strictEqual(store.getItem(EXISTING_SETTINGS_STORAGE_KEY), '{"sentinel":"settings"}');
  });

  test('probeBrowserStorage cleans up __bw_story_probe__, falls back safely on write or remove failures, and never touches unrelated keys', () => {
    // 1. Success & cleanup
    const cleanStore = new MemoryStoryStore();
    cleanStore.setItem(SAVED_DECKS_STORAGE_KEY, 'keep-me');
    const okRes = probeBrowserStorage(cleanStore);
    assert.strictEqual(okRes.isPersistent, true);
    assert.strictEqual(okRes.store, cleanStore);
    assert.strictEqual(cleanStore.getItem(STORY_STORAGE_PROBE_KEY), null);
    assert.strictEqual(cleanStore.getItem(SAVED_DECKS_STORAGE_KEY), 'keep-me');

    // 2. Write failure falls back to MemoryStoryStore cleanly
    const writeFailStore: StoryKeyValueStore = {
      getItem: (k) => (k === SAVED_DECKS_STORAGE_KEY ? 'keep-me' : null),
      setItem: () => {
        throw new Error('SecurityError');
      },
      removeItem: () => {},
    };
    const wfRes = probeBrowserStorage(writeFailStore);
    assert.strictEqual(wfRes.isPersistent, false);
    assert.ok(wfRes.store instanceof MemoryStoryStore);
    assert.ok(wfRes.probeError?.includes('SecurityError'));

    // 3. Removal failure falls back cleanly after attempting finally cleanup
    let removeAttempted = false;
    const underlying = new Map<string, string>([[SAVED_DECKS_STORAGE_KEY, 'keep-me']]);
    const removeFailStore: StoryKeyValueStore = {
      getItem: (k) => underlying.get(k) ?? null,
      setItem: (k, v) => {
        underlying.set(k, v);
      },
      removeItem: () => {
        removeAttempted = true;
        throw new Error('RemoveBlocked');
      },
    };
    const rfRes = probeBrowserStorage(removeFailStore);
    assert.strictEqual(removeAttempted, true);
    assert.strictEqual(rfRes.isPersistent, false);
    assert.ok(rfRes.store instanceof MemoryStoryStore);
    assert.ok(rfRes.probeError?.includes('RemoveBlocked'));
    assert.strictEqual(underlying.get(SAVED_DECKS_STORAGE_KEY), 'keep-me');

    // 4. Null/undefined storage falls back to MemoryStoryStore
    const nullRes = probeBrowserStorage(null);
    assert.strictEqual(nullRes.isPersistent, false);
    assert.ok(nullRes.store instanceof MemoryStoryStore);
  });

  test('CampaignRegistry registers valid campaigns, rejects duplicates/invalid definitions, and lists sorted by order', () => {
    const registry = new CampaignRegistry();
    const c2 = cloneTemplate();
    c2.id = 'camp-two';
    c2.order = 2;
    const c1 = cloneTemplate();
    c1.id = 'camp-one';
    c1.order = 1;

    assert.strictEqual(registry.register(c2, { cardCatalog: OFFICIAL_SET_1_CARDS }).registered, true);
    assert.strictEqual(registry.register(c1, { cardCatalog: OFFICIAL_SET_1_CARDS }).registered, true);
    assert.strictEqual(registry.register(c1, { cardCatalog: OFFICIAL_SET_1_CARDS }).registered, false);

    const invalid = cloneTemplate();
    invalid.id = '';
    assert.strictEqual(registry.register(invalid, { cardCatalog: OFFICIAL_SET_1_CARDS }).registered, false);

    const listed = registry.listAll();
    assert.deepStrictEqual(
      listed.map((c) => c.id),
      ['camp-one', 'camp-two']
    );
    assert.strictEqual(registry.getById('camp-one')?.order, 1);
    assert.strictEqual(registry.unregister('camp-two'), true);
    assert.strictEqual(registry.has('camp-two'), false);
  });

  test('storyAssetResolver provides deterministic fallbacks for missing portraits, backdrops, and audio cues', () => {
    const withExpr: StoryCharacter = {
      id: 'avery',
      name: 'Avery Chen',
      title: 'Floor Coordinator',
      department: 'TECH',
      role: 'ALLY',
      linkedCardId: 'bw-s1-001',
      portraits: {
        default: '/assets/story/avery_default.png',
        alarmed: '/assets/story/avery_alarmed.png',
      },
    };
    assert.strictEqual(resolveCharacterPortrait(withExpr, 'alarmed').sourceTier, 'PORTRAIT_EXPRESSION');
    assert.strictEqual(resolveCharacterPortrait(withExpr, 'missing_expr').sourceTier, 'PORTRAIT_DEFAULT');

    const withLinkedOnly: StoryCharacter = { ...withExpr, portraits: undefined };
    const linkedRes = resolveCharacterPortrait(withLinkedOnly, 'default');
    assert.strictEqual(linkedRes.sourceTier, 'LINKED_CARD_ART');
    assert.ok(linkedRes.src && linkedRes.src.includes('bw-s1-001'));

    const monogramOnly: StoryCharacter = {
      id: 'gatekeeper',
      name: 'The Gatekeeper',
      title: 'Warden',
      department: 'ADMIN',
      role: 'BOSS',
    };
    const monoRes = resolveCharacterPortrait(monogramOnly);
    assert.strictEqual(monoRes.sourceTier, 'MONOGRAM_FALLBACK');
    assert.strictEqual(monoRes.src, null);
    assert.strictEqual(monoRes.monogram, 'TG');

    assert.strictEqual(resolveStageBackdrop(undefined, 'FILM_STUDIO').sourceTier, 'THEME_GRADIENT_FALLBACK');
    assert.strictEqual(resolveStageBackdrop('/assets/story/bg.jpg', 'FILM_STUDIO').sourceTier, 'CUSTOM_BACKDROP');
    assert.deepStrictEqual(resolveStoryMusicCue('unknown-cue', 'MAIN_MENU'), {
      kind: 'MUSIC_TRACK_ID',
      value: 'MAIN_MENU',
    });
    assert.deepStrictEqual(resolveStorySfxCue('POLICY_PLAY'), {
      kind: 'SFX_EVENT_ID',
      value: 'POLICY_PLAY',
    });
    assert.deepStrictEqual(resolveStorySfxCue('missing-sfx'), {
      kind: 'FALLBACK_NONE',
      value: null,
    });
  });
});
