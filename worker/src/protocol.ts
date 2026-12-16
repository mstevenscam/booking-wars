/**
 * BOOKING WARS — Shared Online Multiplayer Wire Protocol & Constants
 * Shared between Cloudflare Worker Durable Objects (worker/) and browser client (src/ui/multiplayer/).
 */

import type { GameState, PlayerId } from '../../src/engine/state.js';
import type { GameEngineAction } from '../../src/engine/actions.js';
import type { PlayableCardDefinition } from '../../src/ui/archive/types.js';

export const TURN_DURATION_MS = 90_000;
export const RECONNECT_GRACE_MS = 60_000;
export const MAX_MESSAGE_BYTES = 16_384;
export const LOBBY_EMOTE_COOLDOWN_MS = 3_000;
export const LOBBY_CHAT_COOLDOWN_MS = 1_500;
export const LOBBY_CHAT_MAX_CHARS = 180;
export const MAX_LOBBY_FEED_ITEMS = 30;
export const MATCH_EMOTE_COOLDOWN_MS = 4_000;

export const TOP_FIVE_LEADERBOARD_BADGES = [
  'Top Trick Vic',
  'MattPat',
  "Susan Boom'n",
  'Hams Legend',
  '#1 work study',
] as const;

export function getTopFiveLeaderboardBadge(rank: number | null | undefined): string | null {
  if (typeof rank !== 'number' || !Number.isInteger(rank) || rank < 1 || rank > 5) {
    return null;
  }
  return TOP_FIVE_LEADERBOARD_BADGES[rank - 1];
}

export const IN_MATCH_QUICK_EMOTES: readonly string[] = [
  'Nice shift!',
  'Hold the phone!',
  'Smooth booking!',
  "Clock's ticking!",
  'Good game!',
];

export interface PlayerAccountProfile {
  playerId: string;
  displayTag: string;
  rating: number;
  wins: number;
  losses: number;
  draws: number;
  currentStreak: number;
  bestStreak: number;
  favoriteSupervisorId?: string | null;
  slotHighScore: number;
  slotJackpots: number;
  shiftTokens?: number;
  createdAt: number;
  lastSeenAt: number;
}

export interface LeaderboardEntry {
  rank: number;
  topBadge: string | null;
  playerId: string;
  displayTag: string;
  rating: number;
  wins: number;
  losses: number;
  draws: number;
  winRate: number;
  currentStreak: number;
  bestStreak: number;
  favoriteSupervisorId?: string | null;
  slotHighScore: number;
  slotJackpots: number;
}

export interface MatchRecordSummary {
  matchId: string;
  opponentTag: string;
  opponentPlayerId: string;
  outcome: 'WIN' | 'LOSS' | 'DRAW';
  finishReason: string;
  turns: number;
  ratingDelta: number;
  localSupervisorId?: string | null;
  opponentSupervisorId?: string | null;
  endedAt: number;
}

export interface CloudSaveEnvelope {
  schemaVersion: 1;
  updatedAt: number;
  storyProgressRaw: string | null;
  savedDecksRaw: string | null;
  secretCardsRaw: string | null;
  settingsRaw: string | null;
  openingIntroSeenRaw: string | null;
  selectedMpDeckId: string | null;
}

export interface PostMatchRatingSummary {
  ratingBefore: number;
  ratingAfter: number;
  ratingDelta: number;
  wins: number;
  losses: number;
  draws: number;
  currentStreak: number;
  bestStreak: number;
  leaderboardRank: number | null;
  topBadge: string | null;
  tokensAwarded?: number;
  shiftTokensAfter?: number;
}

export interface MatchQuickEmoteEvent {
  id: string;
  fromPlayerId: PlayerId;
  fromName: string;
  emoteIndex: number;
  text: string;
  timestamp: number;
}

export type MultiplayerBattlefieldTheme = 'FILM_STUDIO' | 'RENTAL_CENTRE' | 'CHRISTMAS_FANTASY';

export const PRESET_LOBBY_EMOTES: readonly string[] = [
  "Shift's open — who wants a match?",
  'Bring your best deck!',
  'Good luck, have fun!',
  'Great match, GG!',
  'Front desk is ready!',
];

export interface MultiplayerDeckEntry {
  cardId: string;
  quantity: number;
}

export interface MultiplayerDeckSubmission {
  deckId: string;
  deckName: string;
  cards: MultiplayerDeckEntry[];
}

export type LobbyPlayerStatus = 'IN_LOBBY' | 'SEARCHING' | 'IN_MATCH';

export interface OnlinePlayerSummary {
  clientId: string;
  playerId?: string;
  displayName: string;
  status: LobbyPlayerStatus;
  deckName: string;
  supervisorCardId?: string;
  supervisorName?: string;
  matchId?: string;
  joinedAt: number;
  rating?: number;
  wins?: number;
  losses?: number;
  currentStreak?: number;
  leaderboardRank?: number | null;
  topBadge?: string | null;
  slotHighScore?: number;
}

export interface LobbyChallenge {
  challengeId: string;
  fromClientId: string;
  fromName: string;
  fromDeckName: string;
  toClientId: string;
  toName: string;
  createdAt: number;
}

export interface LobbyFeedEntry {
  id: string;
  timestamp: number;
  kind: 'SYSTEM' | 'EMOTE' | 'CHAT' | 'MATCH';
  actorName?: string;
  text: string;
}

export type LobbyClientMessage =
  | {
      type: 'HELLO';
      displayName: string;
      deck: MultiplayerDeckSubmission;
      sessionToken?: string;
    }
  | {
      type: 'UPDATE_PROFILE';
      displayName: string;
      deck: MultiplayerDeckSubmission;
      sessionToken?: string;
    }
  | {
      type: 'JOIN_QUEUE';
      deck?: MultiplayerDeckSubmission;
    }
  | {
      type: 'LEAVE_QUEUE';
    }
  | {
      type: 'SEND_CHALLENGE';
      targetClientId: string;
      deck?: MultiplayerDeckSubmission;
    }
  | {
      type: 'RESPOND_CHALLENGE';
      challengeId: string;
      accept: boolean;
      deck?: MultiplayerDeckSubmission;
    }
  | {
      type: 'CANCEL_CHALLENGE';
      challengeId: string;
    }
  | {
      type: 'SEND_EMOTE';
      emoteIndex: number;
    }
  | {
      type: 'SEND_CHAT';
      text: string;
    }
  | {
      type: 'PING';
      ts?: number;
    };

export type LobbyServerMessage =
  | {
      type: 'WELCOME';
      clientId: string;
      serverTime: number;
    }
  | {
      type: 'LOBBY_SNAPSHOT';
      players: OnlinePlayerSummary[];
      activeMatchCount: number;
      incomingChallenges: LobbyChallenge[];
      outgoingChallenges: LobbyChallenge[];
      feed: LobbyFeedEntry[];
      presets: readonly string[];
      serverTime: number;
    }
  | {
      type: 'CHALLENGE_RECEIVED';
      challenge: LobbyChallenge;
    }
  | {
      type: 'CHALLENGE_UPDATED';
      challengeId: string;
      status: 'DECLINED' | 'CANCELLED' | 'EXPIRED' | 'ACCEPTED';
      reason?: string;
    }
  | {
      type: 'MATCH_FOUND';
      matchId: string;
      playerId: PlayerId;
      playerToken: string;
      opponentName: string;
      battlefieldTheme: MultiplayerBattlefieldTheme;
      source: 'QUICK_MATCH' | 'CHALLENGE';
    }
  | {
      type: 'ERROR';
      code: string;
      message: string;
    }
  | {
      type: 'PONG';
      ts?: number;
      serverTime: number;
    };

export type WireGameEngineAction = GameEngineAction extends infer T
  ? T extends GameEngineAction
    ? Omit<T, 'playerId'> & { playerId?: PlayerId }
    : never
  : never;

export type MatchActionPayload =
  | { kind: 'ADVANCE_PHASE' }
  | { kind: 'GAME_ACTION'; action: WireGameEngineAction };

export type MatchClientMessage =
  | { type: 'SYNC' }
  | { type: 'ENGINE_ACTION'; payload: MatchActionPayload }
  | { type: 'CONCEDE' }
  | { type: 'REQUEST_REMATCH' }
  | { type: 'SEND_MATCH_EMOTE'; emoteIndex: number }
  | { type: 'PING'; ts?: number };

export interface MatchStatePayload {
  matchId: string;
  gameState: GameState;
  localPlayerId: PlayerId;
  localPlayerName: string;
  opponentPlayerName: string;
  localSupervisorCardId?: string;
  opponentSupervisorCardId?: string;
  localTopBadge?: string | null;
  opponentTopBadge?: string | null;
  postMatchSummary?: PostMatchRatingSummary | null;
  battlefieldTheme: MultiplayerBattlefieldTheme;
  turnDeadlineAt: number | null;
  opponentConnected: boolean;
  opponentReconnectDeadlineAt: number | null;
  rematchRequestedBy: PlayerId[];
  finishReason: string | null;
  serverTime: number;
}

export type MatchServerMessage =
  | ({ type: 'MATCH_STATE' } & MatchStatePayload)
  | {
      type: 'MATCH_EMOTE';
      emote: MatchQuickEmoteEvent;
    }
  | {
      type: 'ACTION_REJECTED';
      code: string;
      message: string;
    }
  | {
      type: 'REMATCH_STARTED';
      matchId: string;
      localPlayerId: PlayerId;
    }
  | {
      type: 'ERROR';
      code: string;
      message: string;
    }
  | {
      type: 'PONG';
      ts?: number;
      serverTime: number;
    };

export interface LiveLobbyPresenceEntry {
  playerId?: string;
  displayName: string;
  status: LobbyPlayerStatus;
  joinedAt: number;
  matchId?: string;
}

export interface AdminTelemetryOverview {
  totalPlayers: number;
  newPlayers24h: number;
  newPlayers7d: number;
  activePlayers24h: number;
  activePlayers7d: number;
  liveOnlineCount: number;
  liveInLobbyCount: number;
  liveSearchingCount: number;
  liveInMatchCount: number;
  totalMatches: number;
  matches24h: number;
  avgMatchTurns: number;
  totalOnlineSeconds: number;
  avgOnlineSeconds: number;
}

export interface AdminPlayerRow {
  playerId: string;
  displayTag: string;
  rank: number | null;
  topBadge: string | null;
  rating: number;
  wins: number;
  losses: number;
  draws: number;
  winRate: number;
  currentStreak: number;
  bestStreak: number;
  favoriteSupervisorId?: string | null;
  slotHighScore: number;
  slotJackpots: number;
  totalOnlineSeconds: number;
  sessionCount: number;
  lastSessionSeconds: number;
  storyEncountersCleared: number;
  storyHighestStage: number;
  savedDeckCount: number;
  secretCardsCount: number;
  lastActivity?: string | null;
  createdAt: number;
  lastSeenAt: number;
  liveStatus?: LobbyPlayerStatus | null;
  liveMatchId?: string | null;
}

export interface AdminSessionLogEntry {
  id: string;
  source: string;
  startedAt: number;
  endedAt: number;
  durationSeconds: number;
}

export interface AdminMetaInsights {
  storyStageFunnel: Array<{ stage: number; playersReached: number }>;
  supervisorStats: Array<{
    supervisorCardId: string;
    matches: number;
    wins: number;
    winRate: number;
  }>;
  finishReasons: Array<{ reason: string; count: number }>;
  dailyActivity: Array<{
    dayKey: string;
    newPlayers: number;
    activeSessions: number;
    matchesPlayed: number;
  }>;
}

export interface AdminTelemetryResponse {
  generatedAt: number;
  overview: AdminTelemetryOverview;
  players: AdminPlayerRow[];
  insights: AdminMetaInsights;
}

export interface AdminPlayerDetail {
  player: AdminPlayerRow;
  recentMatches: MatchRecordSummary[];
  recentSessions: AdminSessionLogEntry[];
  storyCompletedEncounterIds: string[];
  savedDeckNames: string[];
  saveUpdatedAt: number | null;
}

export type LiveCardPackDeliveryMode = 'DIRECT' | 'LOCKED_PACK';

export interface LiveCardPackSummary {
  packId: string;
  name: string;
  description: string;
  deliveryMode: LiveCardPackDeliveryMode;
  status: 'DRAFT' | 'PUBLISHED';
  cardCount: number;
  publishedAt: number | null;
  createdAt: number;
  updatedAt: number;
}

export interface LiveCardRecord {
  playableCardId: string;
  packId: string | null;
  definition: PlayableCardDefinition;
  frontArtUrl: string | null;
  backArtUrl: string | null;
  status: 'DRAFT' | 'PUBLISHED';
  version: number;
  publishedAt: number | null;
  updatedAt: number;
}

export interface SlotPrizePoolCard {
  playableCardId: string;
  name: string;
  frontArtUrl: string | null;
  isSupervisor: boolean;
  packId: string | null;
  packName: string | null;
}

export interface LiveCardsCatalogResponse {
  catalogVersion: number;
  packs: LiveCardPackSummary[];
  cards: LiveCardRecord[];
  prizePoolCards?: SlotPrizePoolCard[];
  unlockedLiveCardIds?: string[];
}

export interface SlotPrizeReelItem {
  cardId: string;
  name: string;
  imageUrl: string;
  isSupervisor: boolean;
  isNewPrize?: boolean;
}

export interface SlotPrizeSpinResult {
  won: boolean;
  remainingTokens: number;
  unlockedCard: LiveCardRecord | null;
  reelCards: [SlotPrizeReelItem, SlotPrizeReelItem, SlotPrizeReelItem];
}
