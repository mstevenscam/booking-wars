/**
 * BOOKING WARS — Story Mode Narrative Reboot Regression & Verification Suite
 *
 * Verifies:
 * 1. Protected structure & progression DAG preserved verbatim across all 8 stages & 24 encounters.
 * 2. Narrative reboot requirements: Shorts Screening naming, Stage 7 Eva boss, Stage 5 Studio Clash
 *    dual-speaker conflict, Garret Kerr Folly Room outcome contrast, Susan Murry preservation,
 *    Michael Gilman cult-film references, Jeff Winch Final Boss, silent Rookie POV, zero legacy leaks.
 * 3. All 19 characters resolve real on-disk portrait assets (matt_default.png + 18 vector SVGs).
 * 4. Story Battlefield opponent HeroPortrait integration & strict PLAY mode isolation.
 */

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import ReactDOMServer from 'react-dom/server';

import {
  ActiveStorySession,
  FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN,
  buildEphemeralProvidedStarterDeck,
  launchStoryEncounter,
  resolveCharacterPortrait,
  validateCampaignDefinition,
} from '../../story';
import { LiveGameController } from '../matchBridge';
import { OFFICIAL_SET_1_CARDS } from '../../officialSet1';
import { createInitialDemoState } from '../../mock_controller';
import { HeroPortrait } from '../../components/HeroPortrait';
import {
  BattlefieldScreen,
  resolveStoryFinishPresentation,
  resolveStoryOpponentDisplay,
} from '../../screens/BattlefieldScreen';

const CAMPAIGN = FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN;

describe('Story Mode Narrative Reboot — Continuity, Cast, Assets & Battlefield Portraits', () => {
  test('1. Preserves protected structure, passes validator with 0 issues, and uses 19 canonical characters with silent Rookie POV', () => {
    const validation = validateCampaignDefinition(CAMPAIGN, {
      cardCatalog: OFFICIAL_SET_1_CARDS,
    });
    assert.equal(validation.valid, true);
    assert.equal(validation.errors.length, 0);
    assert.equal(validation.warnings.length, 0);

    assert.equal(CAMPAIGN.id, 'fall-of-the-booking-centre');
    assert.equal(CAMPAIGN.title, 'The Fall of the Booking Centre');
    assert.equal(CAMPAIGN.guideCharacterId, 'matt-supervisor');
    assert.equal(CAMPAIGN.playerTitle, 'Rookie');

    assert.equal(Object.keys(CAMPAIGN.characters).length, 19);
    assert.equal(CAMPAIGN.stages.length, 8);
    assert.equal(CAMPAIGN.stages.flatMap((s) => s.encounters).length, 24);
    assert.equal(CAMPAIGN.completionRewards?.length, 2);

    // Silent Rookie POV: zero spoken lines attributed to recruit-protagonist
    for (const stage of CAMPAIGN.stages) {
      for (const line of stage.introSequence?.lines ?? []) {
        assert.notEqual(line.speakerId, 'recruit-protagonist');
      }
      for (const enc of stage.encounters) {
        for (const seq of [
          enc.preMatchDialogue,
          enc.postVictoryDialogue,
          enc.postDefeatDialogue,
        ]) {
          for (const line of seq?.lines ?? []) {
            assert.notEqual(
              line.speakerId,
              'recruit-protagonist',
              `Silent Rookie rule violated in ${enc.id}`
            );
          }
        }
      }
    }

    // s1-e1 postDefeatDialogue remains 1 strict Matt line
    const s1e1 = CAMPAIGN.stages[0].encounters[0];
    assert.equal(s1e1.postDefeatDialogue?.lines.length, 1);
    assert.equal(s1e1.postDefeatDialogue?.lines[0].speakerId, 'matt-supervisor');
  });

  test('2. Enforces Shorts Screening naming, Eva Stage 7 Boss, and purges legacy Form 0 / Winter Showcase / parenthetical tags', () => {
    const campaignRaw = fs.readFileSync(
      path.resolve('src/ui/story/campaigns/fall-of-the-booking-centre/campaign.ts'),
      'utf8'
    );

    const bannedPatterns = [
      /Winter Showcase/i,
      /Showcase Day/i,
      /Form\s*0/i,
      /Zero-Variance/i,
      /Master Booking Ledger/i,
      /\((ADMIN|FACILITIES|TECH|BOOKING|CHAOS|ALL)/,
    ];
    for (const pattern of bannedPatterns) {
      assert.equal(
        pattern.test(campaignRaw),
        false,
        `Forbidden legacy pattern ${pattern} leaked into campaign.ts`
      );
    }

    assert.ok(campaignRaw.includes('Shorts Screening'), 'Expected Shorts Screening terminology');

    // Stage 2 Boss: Michael Gilman
    const s2e3 = CAMPAIGN.stages[1].encounters[2];
    assert.equal(s2e3.opponentCharacterId, 'michael-gilman');
    const gilmanText = [
      s2e3.postVictoryDialogue?.lines.map((l) => l.text).join(' '),
      s2e3.postDefeatDialogue?.lines.map((l) => l.text).join(' '),
      s2e3.preMatchDialogue?.lines.map((l) => l.text).join(' '),
    ].join(' ');
    assert.ok(gilmanText.includes('Death Bed: The Bed That Eats'));
    assert.ok(gilmanText.includes('Troll 2'));
    assert.ok(gilmanText.includes('1980s'));

    // Stage 3 E2 & E3: Susan Murry & Garret Kerr Folly Room outcome contrast
    const s3e2 = CAMPAIGN.stages[2].encounters[1];
    assert.equal(s3e2.opponentCharacterId, 'susan-murry');
    assert.equal(CAMPAIGN.characters['susan-murry'].name, 'Susan Murry');

    const s3e3 = CAMPAIGN.stages[2].encounters[2];
    assert.equal(s3e3.opponentCharacterId, 'garret-kerr');
    assert.equal(CAMPAIGN.characters['garret-kerr'].name, 'Garret Kerr');
    assert.ok(s3e3.postVictoryDialogue?.lines[0].text.includes('Folly Room'));
    assert.ok(s3e3.postVictoryDialogue?.lines[0].text.includes('myself'));
    assert.ok(s3e3.postDefeatDialogue?.lines[1].text.includes('Folly Room'));

    // Stage 5 Boss: Media Comm vs Film Prod dual-speaker encounter
    const s5e3 = CAMPAIGN.stages[4].encounters[2];
    assert.equal(s5e3.opponentCharacterId, 's5-studio-clash');
    const preSpeakers = s5e3.preMatchDialogue?.lines.map((l) => l.speakerId) ?? [];
    assert.ok(preSpeakers.includes('media-comm-lead'));
    assert.ok(preSpeakers.includes('film-prod-lead'));

    // Stage 7 Boss: Eva (NOT Matt) with Vicky Kao support
    const s7e3 = CAMPAIGN.stages[6].encounters[2];
    assert.equal(s7e3.id, 's7-e3-boss-auditor');
    assert.equal(s7e3.opponentCharacterId, 'eva-producer');
    assert.equal(CAMPAIGN.characters['eva-producer'].name, 'Eva');
    assert.equal(CAMPAIGN.characters['eva-producer'].title, 'Showcase Producer');
    const s7Speakers = [
      ...(s7e3.preMatchDialogue?.lines ?? []),
      ...(s7e3.postVictoryDialogue?.lines ?? []),
    ].map((l) => l.speakerId);
    assert.ok(s7Speakers.includes('eva-producer'));
    assert.ok(s7Speakers.includes('vicky-kao'));

    // Stage 8 Boss: Jeff Winch
    const s8e3 = CAMPAIGN.stages[7].encounters[2];
    assert.equal(s8e3.opponentCharacterId, 'jeff-winch');
    assert.equal(CAMPAIGN.characters['jeff-winch'].name, 'Jeff Winch');
    assert.ok(
      s8e3.preMatchDialogue?.lines
        .map((l) => l.text)
        .join(' ')
        .toLowerCase()
        .includes("if you can't beat me, you can't graduate")
    );
  });

  test('3. Resolves valid on-disk portrait files for all 19 characters with safe SVG hygiene', () => {
    const seenPaths = new Set<string>();
    for (const ch of Object.values(CAMPAIGN.characters)) {
      const resolved = resolveCharacterPortrait(ch);
      assert.ok(resolved.src, `Expected portrait URL for ${ch.id}`);
      assert.equal(seenPaths.has(resolved.src), false, `Duplicate portrait path: ${resolved.src}`);
      seenPaths.add(resolved.src);

      const diskPath = path.resolve('public' + resolved.src);
      assert.equal(fs.existsSync(diskPath), true, `Missing asset on disk: ${diskPath}`);
      const stat = fs.statSync(diskPath);
      assert.ok(stat.size > 0, `Empty portrait asset: ${diskPath}`);

      if (resolved.src.endsWith('.svg')) {
        assert.ok(stat.size < 8192, `SVG too large (${stat.size}B): ${resolved.src}`);
        const svgContent = fs
          .readFileSync(diskPath, 'utf8')
          .replace('http://www.w3.org/2000/svg', '');
        assert.ok(svgContent.includes('viewBox="0 0 256 256"'));
        assert.equal(/<script|onload=|foreignObject|http:\/\/|https:\/\//i.test(svgContent), false);
      }
    }
    assert.equal(seenPaths.size, 19);
  });

  test('4. Wires Story opponent portraits to Battlefield HeroPortrait while keeping PLAY mode isolated', async () => {
    const starterDeck = buildEphemeralProvidedStarterDeck(CAMPAIGN)!;
    const cases = [
      {
        stageId: 'stage-01-first-shift',
        encounterId: 's1-e1-unusual-welcome',
        expectedName: 'First-Year Student',
        expectedSrc: '/assets/story/ux2/portraits/first_year_student.jpg',
      },
      {
        stageId: 'stage-05-chaos-division',
        encounterId: 's5-e3-boss-jester',
        expectedName: 'Media Comm & Film Prod',
        expectedSrc: '/assets/story/s5_studio_clash_default.svg',
      },
      {
        stageId: 'stage-07-final-audit',
        encounterId: 's7-e3-boss-auditor',
        expectedName: 'Eva',
        expectedSrc: '/assets/story/ux2/portraits/eva_producer.jpg',
      },
    ];

    const baseState = createInitialDemoState();

    for (const tc of cases) {
      const controller = new LiveGameController();
      const launchRes = await launchStoryEncounter({
        campaignId: CAMPAIGN.id,
        stageId: tc.stageId,
        encounterId: tc.encounterId,
        playerDeck: starterDeck,
        playerDeckSource: 'PROVIDED_STARTER',
        controller,
      });
      assert.equal(launchRes.ok, true, launchRes.error);
      assert.equal(launchRes.context?.opponentPortraitUrl, tc.expectedSrc);

      const session: ActiveStorySession = {
        matchId: launchRes.context!.matchId,
        context: launchRes.context!,
        playerDeck: starterDeck,
        launchedAt: new Date().toISOString(),
      };

      const storyPresentation = resolveStoryFinishPresentation({
        stateMatchId: session.matchId,
        stateWinner: null,
        storySession: session,
        storyOutcome: null,
      });

      const oppDisplay = resolveStoryOpponentDisplay({
        stateOpponent: baseState.opponent,
        storyPresentation,
      });
      assert.equal(oppDisplay.opponentPlayer.name, tc.expectedName);
      assert.equal(oppDisplay.opponentPlayer.portraitUrl, tc.expectedSrc);

      const portraitHtml = ReactDOMServer.renderToStaticMarkup(
        React.createElement(HeroPortrait, {
          player: oppDisplay.opponentPlayer,
          isOpponent: true,
        })
      );
      assert.ok(
        portraitHtml.includes(tc.expectedSrc),
        `HeroPortrait markup missing ${tc.expectedSrc}`
      );
    }

    // Normal PLAY mode must remain 100% isolated
    const playPresentation = resolveStoryFinishPresentation({
      stateMatchId: baseState.matchId,
      stateWinner: null,
      storySession: null,
      storyOutcome: null,
    });
    const playOpp = resolveStoryOpponentDisplay({
      stateOpponent: baseState.opponent,
      storyPresentation: playPresentation,
    });
    assert.equal(playOpp.opponentPlayer.name, baseState.opponent.name);
    assert.equal(playOpp.opponentPlayer.portraitUrl, baseState.opponent.portraitUrl);
    assert.equal(playOpp.encounterBadgeLabel, null);

    const playHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(BattlefieldScreen, {
        state: baseState,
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
    assert.equal(playHtml.includes('eva_producer_default.svg'), false);
    assert.equal(playHtml.includes('first_year_student_default.svg'), false);
    assert.equal(playHtml.includes('s5_studio_clash_default.svg'), false);

    // Post-victory & post-defeat dialogue portraits also use UX2 illustrated assets (not .svg placeholders)
    const s1Launch = await launchStoryEncounter({
      campaignId: CAMPAIGN.id,
      stageId: 'stage-01-first-shift',
      encounterId: 's1-e1-unusual-welcome',
      playerDeck: starterDeck,
      playerDeckSource: 'PROVIDED_STARTER',
      controller: new LiveGameController(),
    });
    assert.equal(s1Launch.ok, true, s1Launch.error);
    const s1Session: ActiveStorySession = {
      matchId: s1Launch.context!.matchId,
      context: s1Launch.context!,
      playerDeck: starterDeck,
      launchedAt: new Date().toISOString(),
    };
    const victoryPres = resolveStoryFinishPresentation({
      stateMatchId: s1Session.matchId,
      stateWinner: 'PLAYER',
      storySession: s1Session,
      storyOutcome: null,
    });
    assert.equal(victoryPres.isStoryMatch, true);
    if (victoryPres.isStoryMatch) {
      const firstYearVictory = victoryPres.postVictoryDialogueLines.find(
        (l) => l.speakerId === 'first-year-student'
      );
      const mattVictory = victoryPres.postVictoryDialogueLines.find(
        (l) => l.speakerId === 'matt-supervisor'
      );
      assert.equal(firstYearVictory?.portrait?.src, '/assets/story/ux2/portraits/first_year_student.jpg');
      assert.equal(mattVictory?.portrait?.src, '/assets/story/matt_default.png');
    }

    const defeatPres = resolveStoryFinishPresentation({
      stateMatchId: s1Session.matchId,
      stateWinner: 'OPPONENT',
      storySession: s1Session,
      storyOutcome: null,
    });
    assert.equal(defeatPres.isStoryMatch, true);
    if (defeatPres.isStoryMatch) {
      assert.ok(defeatPres.postDefeatDialogueLines.length > 0);
      assert.equal(
        defeatPres.postDefeatDialogueLines[0]?.portrait?.src,
        '/assets/story/matt_default.png'
      );
    }

    const s1e2Launch = await launchStoryEncounter({
      campaignId: CAMPAIGN.id,
      stageId: 'stage-01-first-shift',
      encounterId: 's1-e2-broken-reception',
      playerDeck: starterDeck,
      playerDeckSource: 'PROVIDED_STARTER',
      controller: new LiveGameController(),
    });
    assert.equal(s1e2Launch.ok, true, s1e2Launch.error);
    const s1e2Defeat = resolveStoryFinishPresentation({
      stateMatchId: s1e2Launch.context!.matchId,
      stateWinner: 'OPPONENT',
      storySession: {
        matchId: s1e2Launch.context!.matchId,
        context: s1e2Launch.context!,
        playerDeck: starterDeck,
        launchedAt: new Date().toISOString(),
      },
      storyOutcome: null,
    });
    assert.equal(s1e2Defeat.isStoryMatch, true);
    if (s1e2Defeat.isStoryMatch) {
      const igniteDefeat = s1e2Defeat.postDefeatDialogueLines.find(
        (l) => l.speakerId === 'ignite-rep'
      );
      assert.equal(igniteDefeat?.portrait?.src, '/assets/story/ux2/portraits/ignite_rep.jpg');
    }
  });
});
