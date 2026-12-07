/**
 * BOOKING WARS — Story Mode Stage 2 Campaign Tests
 *
 * Validates "The Fall of the Booking Centre" (8 stages, 3 acts, 24 encounters):
 * - Structural & narrative integrity (acts, bosses, unique dialogue IDs, linear unlock DAG)
 * - Canonical single-Department enum compliance on all characters
 * - Complete Official Set 1 catalog + matchBridge validation for providedDeck and all 24 rosters
 * - Default campaignRegistry discovery
 * - HYBRID deck policy contract (valid saved deck preserved; missing/invalid falls back to providedDeck)
 */

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import { OFFICIAL_SET_1_CARDS } from '../../officialSet1';
import { validateRosterForMatch } from '../matchBridge';
import {
  FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN,
  MemoryStoryStore,
  StoryDeckCardEntry,
  StoryProgressService,
  campaignRegistry,
  validateCampaignDefinition,
} from '../../story';

const CANONICAL_DEPARTMENTS = new Set(['TECH', 'BOOKING', 'FACILITIES', 'ADMIN', 'CHAOS']);

function countCards(entries: readonly StoryDeckCardEntry[]): number {
  return entries.reduce((sum, entry) => sum + entry.quantity, 0);
}

function toSavedDeckShape(id: string, name: string, cards: readonly StoryDeckCardEntry[]) {
  return {
    id,
    name,
    cards: cards.map((c) => ({ cardId: c.cardId, quantity: c.quantity })),
    createdAt: '2026-11-28T00:00:00Z',
    updatedAt: '2026-11-28T00:00:00Z',
  };
}

async function resolveHybridDeck(
  savedDeck: { id: string; name: string; cards: StoryDeckCardEntry[]; createdAt: string; updatedAt: string } | null,
  providedDeck: { id: string; name: string; cards: StoryDeckCardEntry[] },
): Promise<{ source: 'SAVED_DECK' | 'PROVIDED_STARTER'; deckId: string; cardCount: number }> {
  if (savedDeck) {
    const check = await validateRosterForMatch(savedDeck);
    if (check.errors.length === 0) {
      return {
        source: 'SAVED_DECK',
        deckId: savedDeck.id,
        cardCount: countCards(savedDeck.cards),
      };
    }
  }
  return {
    source: 'PROVIDED_STARTER',
    deckId: providedDeck.id,
    cardCount: countCards(providedDeck.cards),
  };
}

describe('Story Mode Stage 2 — The Fall of the Booking Centre', () => {
  test('campaign has 3 acts, 8 stages, 24 encounters (16 standard + 8 bosses), and linear unlock DAG', () => {
    const campaign = FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN;
    assert.equal(campaign.id, 'fall-of-the-booking-centre');
    assert.equal(campaign.status, 'AVAILABLE');
    assert.equal(campaign.stages.length, 8);

    const allEncounters = campaign.stages.flatMap((stage) => stage.encounters);
    assert.equal(allEncounters.length, 24);

    const standardCount = allEncounters.filter((enc) => enc.kind === 'STANDARD').length;
    const bossCount = allEncounters.filter((enc) => enc.kind === 'BOSS').length;
    assert.equal(standardCount, 16);
    assert.equal(bossCount, 8);

    // Verify 3 encounters per stage ending in a BOSS and sequential order 1..8
    campaign.stages.forEach((stage, idx) => {
      assert.equal(stage.order, idx + 1);
      assert.equal(stage.encounters.length, 3);
      assert.equal(stage.encounters[0].kind, 'STANDARD');
      assert.equal(stage.encounters[1].kind, 'STANDARD');
      assert.equal(stage.encounters[2].kind, 'BOSS');

      if (idx === 0) {
        assert.equal(stage.actLabel, 'ACT I');
        assert.equal(stage.unlockRule, undefined);
      } else {
        const expectedPrevId = campaign.stages[idx - 1].id;
        assert.deepEqual(stage.unlockRule?.requiresCompletedStageIds, [expectedPrevId]);
      }
    });

    // Verify Act grouping (Stages 1-2 Act I, 3-5 Act II, 6-8 Act III)
    assert.deepEqual(
      campaign.stages.map((s) => s.actLabel),
      ['ACT I', 'ACT I', 'ACT II', 'ACT II', 'ACT II', 'ACT III', 'ACT III', 'ACT III'],
    );
  });

  test('all characters use canonical single Department enum and dialogue IDs are globally unique', () => {
    const campaign = FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN;

    for (const character of Object.values(campaign.characters)) {
      assert.ok(
        CANONICAL_DEPARTMENTS.has(character.department),
        `Character ${character.id} has non-canonical department: ${character.department}`,
      );
    }

    const dialogueIds = new Set<string>();
    for (const stage of campaign.stages) {
      if (stage.introSequence) {
        assert.equal(
          dialogueIds.has(stage.introSequence.id),
          false,
          `Duplicate dialogue ID: ${stage.introSequence.id}`,
        );
        dialogueIds.add(stage.introSequence.id);
      }
      for (const enc of stage.encounters) {
        for (const beat of [enc.preMatchDialogue, enc.postVictoryDialogue, enc.postDefeatDialogue]) {
          if (beat) {
            assert.equal(
              dialogueIds.has(beat.id),
              false,
              `Duplicate dialogue ID: ${beat.id}`,
            );
            dialogueIds.add(beat.id);
          }
        }
      }
    }
  });

  test('passes validateCampaignDefinition and validateRosterForMatch on providedDeck + all 24 encounters', async () => {
    const campaign = FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN;

    const visitedTargets: string[] = [];
    const validation = validateCampaignDefinition(campaign, {
      cardCatalog: OFFICIAL_SET_1_CARDS,
      customRosterValidator: (target) => {
        visitedTargets.push(target.kind);
        return [];
      },
    });

    assert.equal(validation.valid, true, `Validation errors: ${validation.errors.join('; ')}`);
    assert.equal(validation.catalogVerified, true);
    assert.equal(validation.completeness, 'COMPLETE');
    assert.deepEqual(validation.errors, []);
    assert.deepEqual(validation.warnings, []);
    assert.equal(visitedTargets.length, 25);

    // Explicitly verify providedDeck + each of the 24 encounter rosters via matchBridge
    assert.ok(campaign.deckPolicy.providedDeck);
    assert.equal(countCards(campaign.deckPolicy.providedDeck.cards), 30);
    const starterCheck = await validateRosterForMatch(
      toSavedDeckShape(
        campaign.deckPolicy.providedDeck.id,
        campaign.deckPolicy.providedDeck.name,
        campaign.deckPolicy.providedDeck.cards,
      ),
    );
    assert.deepEqual(starterCheck.errors, [], `providedDeck invalid: ${starterCheck.errors.join('; ')}`);

    for (const stage of campaign.stages) {
      for (const enc of stage.encounters) {
        assert.equal(enc.opponentDeck.strategy, 'FIXED_ROSTER');
        if (enc.opponentDeck.strategy === 'FIXED_ROSTER') {
          assert.equal(
            countCards(enc.opponentDeck.cards),
            30,
            `Encounter ${enc.id} does not have 30 cards`,
          );
          const res = await validateRosterForMatch(
            toSavedDeckShape(enc.id, enc.opponentDeck.deckName, enc.opponentDeck.cards),
          );
          assert.deepEqual(res.errors, [], `Encounter ${enc.id} invalid: ${res.errors.join('; ')}`);
        }
      }
    }
  });

  test('is automatically registered in campaignRegistry and discoverable by ID', () => {
    const found = campaignRegistry.getById('fall-of-the-booking-centre');
    assert.ok(found, 'Expected fall-of-the-booking-centre to be registered in campaignRegistry');
    assert.equal(found.title, 'The Fall of the Booking Centre');
    assert.ok(
      campaignRegistry.listAll().some((entry) => entry.id === 'fall-of-the-booking-centre'),
      'Expected campaignRegistry.listAll() to include fall-of-the-booking-centre',
    );
  });

  test('enforces HYBRID deckPolicy without mutating saved decks', async () => {
    const { deckPolicy } = FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN;
    assert.equal(deckPolicy.mode, 'HYBRID');
    assert.equal(deckPolicy.allowArchiveImportedCards, true);
    assert.ok(deckPolicy.providedDeck);

    const validSavedDeck = toSavedDeckShape(
      'player_saved_01',
      'Player Custom Deck',
      deckPolicy.providedDeck.cards,
    );
    const invalidSavedDeck = toSavedDeckShape(
      'player_incomplete_02',
      'Incomplete Draft',
      deckPolicy.providedDeck.cards.slice(0, 5),
    );

    const resolvedValid = await resolveHybridDeck(validSavedDeck, deckPolicy.providedDeck);
    assert.equal(resolvedValid.source, 'SAVED_DECK');
    assert.equal(resolvedValid.deckId, 'player_saved_01');
    assert.equal(resolvedValid.cardCount, 30);

    const resolvedMissing = await resolveHybridDeck(null, deckPolicy.providedDeck);
    assert.equal(resolvedMissing.source, 'PROVIDED_STARTER');
    assert.equal(resolvedMissing.deckId, 'story_starter_fall_bc');
    assert.equal(resolvedMissing.cardCount, 30);

    const resolvedInvalid = await resolveHybridDeck(invalidSavedDeck, deckPolicy.providedDeck);
    assert.equal(resolvedInvalid.source, 'PROVIDED_STARTER');
    assert.equal(resolvedInvalid.deckId, 'story_starter_fall_bc');
    // Saved incomplete deck remains untouched
    assert.equal(countCards(invalidSavedDeck.cards), 9);
  });

  test('tracks progress cleanly across campaign stages in isolated StoryProgressService', () => {
    const store = new MemoryStoryStore();
    const service = new StoryProgressService({ store });
    const campaign = FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN;

    const result = service.recordEncounterVictory({
      campaignId: campaign.id,
      contentVersion: campaign.contentVersion,
      encounterId: campaign.stages[0].encounters[0].id,
      completedStageId: campaign.stages[0].id,
      rewardIds: campaign.stages[0].rewards?.map((r) => r.id),
    });
    assert.equal(result.success, true);

    const loaded = service.getCampaignProgress(campaign.id);
    assert.ok(loaded);
    assert.deepEqual(loaded.completedEncounterIds, ['s1-e1-unusual-welcome']);
    assert.deepEqual(loaded.completedStageIds, ['stage-01-first-shift']);
  });
});
