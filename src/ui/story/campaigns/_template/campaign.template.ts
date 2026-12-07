/**
 * BOOKING WARS — Blank Reusable Campaign Authoring Template (Stage 1 Foundation)
 *
 * Data-only template for authoring future Story Mode campaigns.
 * Intentionally contains NO Stage 2 campaign narrative or 24-encounter content.
 */

import {
  CampaignDefinition,
  STORY_CAMPAIGN_SCHEMA_VERSION,
  defineCampaign,
} from '../../schema';

export const BLANK_CAMPAIGN_TEMPLATE: CampaignDefinition = defineCampaign({
  schemaVersion: STORY_CAMPAIGN_SCHEMA_VERSION,
  id: 'template-campaign-slug',
  contentVersion: '1.0.0',
  order: 99,
  status: 'DRAFT',
  title: 'Untitled Campaign',
  subtitle: 'Optional Campaign Subtitle',
  synopsis: 'Replace with a concise one-paragraph premise for this campaign.',
  difficultyBand: 'STANDARD',
  estimatedMinutes: 30,
  presentation: {
    defaultBattlefieldTheme: 'RENTAL_CENTRE',
    accentTheme: 'BOOKING',
    hubMusicTrack: 'MAIN_MENU',
    victoryStinger: 'MATCH_VICTORY',
  },
  deckPolicy: {
    mode: 'HYBRID',
    allowArchiveImportedCards: true,
  },
  // Optional campaign identity & guide configuration:
  // - Omit `guideCharacterId` / `guideConfig` cleanly for a no-guide campaign.
  // - Set `guideCharacterId` to a key in `characters` (role: 'ALLY' | 'NARRATOR')
  //   to enable a campaign guide across check-in, briefings, and defeat commentary.
  playerTitle: 'Challenger',
  actTitles: {
    'ACT I': 'Act I — Opening Act',
  },
  // guideCharacterId: 'template-guide',
  // guideConfig: {
  //   setupTitle: 'Campaign Check-In',
  //   setupWelcome: 'Welcome! Enter your name to begin this campaign.',
  //   legacyWelcome: 'Welcome back! Register your name once to preserve existing progress.',
  //   completionCheckIn: 'Campaign complete!',
  //   defaultDefeatLine: 'Regroup, refine your deck, and challenge the stage again.',
  // },
  characters: {
    // Optional guide character example (uncomment along with guideCharacterId above):
    // 'template-guide': {
    //   id: 'template-guide',
    //   name: 'Campaign Guide',
    //   title: 'Shift Advisor',
    //   department: 'BOOKING',
    //   role: 'ALLY',
    // },
    'template-protagonist': {
      id: 'template-protagonist',
      name: 'New Recruit',
      title: 'Work-Study Recruit',
      department: 'BOOKING',
      role: 'PROTAGONIST',
    },
    'template-opponent': {
      id: 'template-opponent',
      name: 'Placeholder Opponent',
      title: 'Shift Challenger',
      department: 'ADMIN',
      role: 'OPPONENT',
    },
  },
  stages: [
    {
      id: 'template-stage-01',
      order: 1,
      actLabel: 'ACT I',
      title: 'Stage 1 Placeholder',
      locationName: 'Grand Booking Hall',
      summary: 'Replace with the tactical and narrative goal of Stage 1.',
      // Optional guide check-in quote shown on the hub while this stage is active:
      // guideCheckIn: 'Prepare your 30-card roster before entering Stage 1.',
      encounters: [
        {
          id: 'template-s1-e1',
          title: 'Opening Encounter',
          kind: 'STANDARD',
          opponentCharacterId: 'template-opponent',
          difficulty: 'FIRST_YEAR',
          opponentDeck: {
            strategy: 'FIXED_ROSTER',
            deckName: 'Template Legal 30-Card Roster',
            cards: [
              { cardId: 'bw-s1-002', quantity: 1 },
              { cardId: 'bw-s1-006', quantity: 2 },
              { cardId: 'bw-s1-007', quantity: 2 },
              { cardId: 'bw-s1-008', quantity: 2 },
              { cardId: 'bw-s1-010', quantity: 2 },
              { cardId: 'bw-s1-011', quantity: 2 },
              { cardId: 'bw-s1-014', quantity: 2 },
              { cardId: 'bw-s1-016', quantity: 2 },
              { cardId: 'bw-s1-017', quantity: 2 },
              { cardId: 'bw-s1-018', quantity: 2 },
              { cardId: 'bw-s1-019', quantity: 2 },
              { cardId: 'bw-s1-021', quantity: 2 },
              { cardId: 'bw-s1-024', quantity: 2 },
              { cardId: 'bw-s1-025', quantity: 2 },
              { cardId: 'bw-s1-012', quantity: 1 },
              { cardId: 'bw-s1-015', quantity: 1 },
              { cardId: 'bw-s1-020', quantity: 1 },
            ],
          },
          preMatchDialogue: {
            id: 'template-s1-e1-pre',
            lines: [
              {
                speakerId: 'template-opponent',
                position: 'RIGHT',
                text: 'Placeholder opening line.',
              },
            ],
          },
          postVictoryDialogue: {
            id: 'template-s1-e1-win',
            lines: [
              {
                speakerId: 'template-protagonist',
                position: 'LEFT',
                text: 'Placeholder victory line.',
              },
            ],
          },
        },
      ],
      rewards: [],
    },
  ],
});
