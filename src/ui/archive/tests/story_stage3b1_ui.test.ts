/**
 * BOOKING WARS — Story Mode Stage 3B.1 UI & Navigation Verification Tests
 *
 * Verifies:
 * 1. Real campaign act grouping (3 acts, 8 stages, 24 encounters) & progression rendering
 * 2. Locked encounters disabled & replay/current states driven strictly by evaluateCampaignProgress
 * 3. formatDeckFallbackNotice player-facing copy (zero internal enum leaks)
 * 4. ArenaCommandMenu STORY MODE button ordering & callback execution
 * 5. TopNavigation STORY_MODE tab rendering & callback execution
 * 6. StoryProgressService recovery consumption + read-only deck preservation
 * 7. Strict Stage 3B.1 isolation (no 3D/WebGL, no live match launch, no progress outcome writes)
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import ReactDOMServer from 'react-dom/server';
import {
  FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN,
  MemoryStoryStore,
  STORY_PROGRESS_STORAGE_KEY,
  StoryDeckFallbackReason,
  StoryDeckResolutionResult,
  StoryProgressService,
  evaluateCampaignProgress,
  resolveStoryPlayerDeck,
  validateExplicitStoryDeckChoice,
} from '../../story';
import {
  StoryModeScreen,
  formatBattlefieldThemeLabel,
  formatDeckFallbackNotice,
  formatDifficultyLabel,
  getRecommendedTargetForCampaign,
  groupStagesByAct,
} from '../../screens/StoryModeScreen';
import { ArenaCommandMenu } from '../../components/arena/ArenaCommandMenu';
import { TopNavigation } from '../../components/TopNavigation';
import { VisualScreenType } from '../../types';
import { STARTER_DECK_ID, SavedDeck } from '../savedDeckService';

function collectElements(node: unknown, out: React.ReactElement[] = []): React.ReactElement[] {
  if (!node) return out;
  if (Array.isArray(node)) {
    for (const child of node) collectElements(child, out);
    return out;
  }
  if (React.isValidElement(node)) {
    out.push(node);
    const props = node.props as Record<string, unknown>;
    if (props.children) collectElements(props.children, out);
  }
  return out;
}

function createReadOnlyDeckServiceStub(decks: SavedDeck[], activeDeckId: string | null) {
  return {
    getAllDecks: () => decks.map((d) => ({ ...d, cards: d.cards.map((c) => ({ ...c })) })),
    getDeck: (id: string) => {
      const found = decks.find((d) => d.id === id);
      return found ? { ...found, cards: found.cards.map((c) => ({ ...c })) } : null;
    },
    getActiveDeck: () => {
      const found = decks.find((d) => d.id === activeDeckId);
      return found ? { ...found, cards: found.cards.map((c) => ({ ...c })) } : null;
    },
    getActiveDeckId: () => activeDeckId,
  };
}

test('Stage 3B.1: groupStagesByAct maps 3 acts, 8 stages, and 24 encounters from canonical campaign', () => {
  const evaluation = evaluateCampaignProgress(FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN, null);
  const acts = groupStagesByAct(FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN, evaluation);

  assert.equal(acts.length, 3);
  assert.equal(acts[0].actTitle, 'Act I — The Rookie');
  assert.equal(acts[1].actTitle, 'Act II — Under Pressure');
  assert.equal(acts[2].actTitle, 'Act III — The Final Push');

  assert.equal(acts[0].stages.length, 2);
  assert.equal(acts[1].stages.length, 3);
  assert.equal(acts[2].stages.length, 3);

  const totalEncounters = acts.reduce(
    (sum, act) => sum + act.stages.reduce((s, st) => s + st.stage.encounters.length, 0),
    0
  );
  assert.equal(totalEncounters, 24);

  const rec = getRecommendedTargetForCampaign(FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN, evaluation);
  assert.ok(rec);
  assert.equal(rec.stage.id, 'stage-01-first-shift');
  assert.equal(rec.encounter.id, 's1-e1-unusual-welcome');
});

test('Stage 3B.1: StoryModeScreen renders fresh progress cleanly and disables locked encounters', () => {
  const store = new MemoryStoryStore();
  const progressService = new StoryProgressService({ store });
  const deckService = createReadOnlyDeckServiceStub([], STARTER_DECK_ID);

  const html = ReactDOMServer.renderToStaticMarkup(
    React.createElement(StoryModeScreen, {
      onNavigate: () => {},
      progressService,
      deckService,
    })
  );

  assert.ok(html.includes('The Fall of the Booking Centre'));
  assert.ok(html.includes('Act I — The Rookie'));
  assert.ok(html.includes('Act II — Under Pressure'));
  assert.ok(html.includes('Act III — The Final Push'));
  assert.ok(html.includes('0 / 24 Encounters'));
  assert.ok(html.includes('data-testid="story-continue-btn"'));

  // Stage 1 Encounter 1 is CURRENT and clickable; Encounters 2 & 3 are LOCKED & disabled
  const enc1BtnMatch = html.match(/<button[^>]*data-testid="story-encounter-btn-s1-e1-unusual-welcome"[^>]*>/);
  assert.ok(enc1BtnMatch, 'Missing Stage 1 Encounter 1 button');
  assert.ok(enc1BtnMatch[0].includes('data-status="CURRENT"'), 'Encounter 1 must have status CURRENT');
  assert.ok(!enc1BtnMatch[0].includes('disabled'), 'Encounter 1 must not be disabled');

  const enc2BtnMatch = html.match(/<button[^>]*data-testid="story-encounter-btn-s1-e2-broken-reception"[^>]*>/);
  assert.ok(enc2BtnMatch, 'Missing Stage 1 Encounter 2 button');
  assert.ok(enc2BtnMatch[0].includes('data-status="LOCKED"'), 'Encounter 2 must have status LOCKED');
  assert.ok(enc2BtnMatch[0].includes('disabled=""'), 'Locked Stage 1 Encounter 2 must render disabled');
  assert.ok(
    html.includes('data-testid="story-encounter-btn-s2-e1-walkout-dawn"'),
    'Act I includes Stage 2 in its 2-stage view'
  );
});

test('Stage 3B.1: StoryModeScreen reflects Stage 1 completion with Replay + Stage 2 unlocked', () => {
  const store = new MemoryStoryStore();
  const progressService = new StoryProgressService({ store });

  // Advance campaign through Stage 1 using Stage 3A persistence methods in isolated store
  for (const encounterId of [
    's1-e1-unusual-welcome',
    's1-e2-broken-reception',
    's1-e3-boss-gatekeeper',
  ]) {
    progressService.recordEncounterVictory({
      campaignId: FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN.id,
      contentVersion: FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN.contentVersion,
      encounterId,
      completedStageId: encounterId === 's1-e3-boss-gatekeeper' ? 'stage-01-first-shift' : undefined,
    });
  }

  const html = ReactDOMServer.renderToStaticMarkup(
    React.createElement(StoryModeScreen, {
      onNavigate: () => {},
      progressService,
      deckService: createReadOnlyDeckServiceStub([], STARTER_DECK_ID),
    })
  );

  assert.ok(html.includes('3 / 24 Encounters'));
  assert.ok(html.includes('1 / 8 Stages Cleared'));
  assert.ok(html.includes('Replay'));
  assert.ok(html.includes('The Opening Shift Handoff'));
});

test('Stage 3B.1: formatDeckFallbackNotice hides all internal enum codes and formats labels cleanly', () => {
  const reasons: StoryDeckFallbackReason[] = [
    'NONE',
    'EXPLICIT_STARTER_SELECTED',
    'PREFERRED_DECK_MISSING',
    'PREFERRED_DECK_INVALID',
    'SYSTEM_DEFAULT_ACTIVE_DECK',
    'NO_SAVED_DECKS',
    'ACTIVE_DECK_MISSING',
    'ACTIVE_DECK_INVALID',
    'PROVIDED_STARTER_UNAVAILABLE',
  ];

  for (const reason of reasons) {
    const mockResult: StoryDeckResolutionResult = {
      resolved: reason !== 'PROVIDED_STARTER_UNAVAILABLE',
      deck: null,
      source: null,
      usedFallback: reason !== 'NONE',
      fallbackReason: reason,
      requiresPlayerChoice: false,
      validationErrors: [],
    };
    const msg = formatDeckFallbackNotice(mockResult);
    if (msg !== null) {
      for (const internalToken of reasons) {
        assert.ok(
          !msg.includes(internalToken),
          `UI copy must never expose internal reason "${internalToken}"`
        );
      }
      assert.ok(msg.length > 10);
    }
  }

  assert.equal(formatDifficultyLabel('THESIS_DEFENCE'), 'Level 6 · Thesis Defence');
  assert.equal(formatBattlefieldThemeLabel('FILM_STUDIO'), 'Film Studio Soundstage');
});

test('Stage 3B.1: ArenaCommandMenu places STORY MODE below PLAY and fires onOpenStoryMode callback', () => {
  const calls: string[] = [];
  const props = {
    onPlay: () => calls.push('play'),
    onOpenStoryMode: () => calls.push('story'),
    onOpenDeckBuilder: () => calls.push('deck'),
    onOpenCollection: () => calls.push('collection'),
    onOpenHowToPlay: () => calls.push('howToPlay'),
    onOpenSettings: () => calls.push('settings'),
  };

  const html = ReactDOMServer.renderToStaticMarkup(React.createElement(ArenaCommandMenu, props));
  const idxPlay = html.indexOf('PLAY');
  const idxStory = html.indexOf('STORY MODE');
  const idxDeck = html.indexOf('DECK BUILDER');
  assert.ok(idxPlay > 0 && idxStory > idxPlay && idxDeck > idxStory, 'STORY MODE must sit between PLAY and DECK BUILDER');

  const tree = ArenaCommandMenu(props);
  const elements = collectElements(tree);
  const storyBtn = elements.find(
    (el) => (el.props as Record<string, unknown>)['data-testid'] === 'arena-cmd-story-mode'
  );
  assert.ok(storyBtn, 'Missing arena-cmd-story-mode button');
  (storyBtn.props as { onClick: () => void }).onClick();
  assert.deepEqual(calls, ['story']);
});

test('Stage 3B.1: TopNavigation renders Story Mode tab and switches to STORY_MODE', () => {
  const selected: VisualScreenType[] = [];
  const props = {
    activeScreen: 'MAIN_MENU' as VisualScreenType,
    onSelectScreen: (screen: VisualScreenType) => selected.push(screen),
    onResetDemo: () => {},
  };

  const html = ReactDOMServer.renderToStaticMarkup(React.createElement(TopNavigation, props));
  assert.ok(html.includes('Story Mode'));

  const tree = TopNavigation(props);
  const elements = collectElements(tree);
  const storyTab = elements.find(
    (el) => el.type === 'button' && (el.props as Record<string, unknown>).title === 'Story Mode'
  );
  assert.ok(storyTab, 'Missing Story Mode tab button in TopNavigation');
  (storyTab.props as { onClick: () => void }).onClick();
  assert.deepEqual(selected, ['STORY_MODE']);
});

test('Stage 3B.1: HYBRID deck selection & recovery event integration preserve saved decks', async () => {
  const store = new MemoryStoryStore();
  // Seed malformed primary JSON so StoryProgressService detects corruption & creates a recovery event
  store.setItem(STORY_PROGRESS_STORAGE_KEY, '{corrupt_json');
  const progressService = new StoryProgressService({ store });
  progressService.loadAll();

  const pendingBefore = progressService.getPendingRecoveryEvent();
  assert.ok(pendingBefore, 'Expected pending recovery event from corrupted primary JSON');
  const consumed = progressService.consumePendingRecoveryEvent();
  assert.ok(consumed);
  assert.equal(progressService.getPendingRecoveryEvent(), null);
  assert.equal(progressService.getRecoveryEntries().length, 1);

  // Read-only deck resolution & explicit selection via validateExplicitStoryDeckChoice + setPreferredPlayerDeckId
  const customDeck: SavedDeck = {
    id: 'custom_deck_1',
    name: 'Custom Studio Roster',
    cards: FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN.deckPolicy.providedDeck!.cards.map((c) => ({ ...c })),
    createdAt: '2026-11-30T00:00:00.000Z',
    updatedAt: '2026-11-30T00:00:00.000Z',
  };
  const deckService = createReadOnlyDeckServiceStub([customDeck], STARTER_DECK_ID);
  const alwaysValid = async (deck: SavedDeck) => ({
    valid: true,
    deckId: deck.id,
    deckName: deck.name,
    totalCards: 30,
    supervisorCount: 1,
    missingCardIds: [],
    draftCardIds: [],
    errors: [],
  });

  // Fresh player with system starter active receives Story starter offer
  const initialResolution = await resolveStoryPlayerDeck({
    campaign: FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN,
    preferredPlayerDeckId: null,
    deckService,
    rosterValidator: alwaysValid,
  });
  assert.equal(initialResolution.source, 'PROVIDED_STARTER');
  assert.equal(initialResolution.deck?.id, 'story_starter_fall_bc');

  // Explicit choice validates & persists preferredPlayerDeckId in Story store only
  const choice = await validateExplicitStoryDeckChoice({
    campaign: FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN,
    deckId: 'custom_deck_1',
    deckService,
    rosterValidator: alwaysValid,
  });
  assert.equal(choice.valid, true);
  progressService.setPreferredPlayerDeckId({
    campaignId: FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN.id,
    contentVersion: FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN.contentVersion,
    deckId: choice.deck!.id,
  });

  const savedRecord = progressService.getCampaignProgress(FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN.id);
  assert.equal(savedRecord?.preferredPlayerDeckId, 'custom_deck_1');
});

test('Stage 3B.1: StoryModeScreen maintains strict 2D and pre-launch isolation', () => {
  const src = fs.readFileSync(
    path.resolve(process.cwd(), 'src/ui/screens/StoryModeScreen.tsx'),
    'utf8'
  );

  for (const forbidden of [
    "from 'three'",
    '@react-three',
    '<canvas',
    'executeAppLaunchMatch',
    'launchStoryEncounter',
    'liveGameController',
    'recordEncounterVictory',
    'recordEncounterDefeat',
    'computeVictoryOutcome',
  ]) {
    assert.ok(!src.includes(forbidden), `StoryModeScreen.tsx must not reference "${forbidden}"`);
  }
});
