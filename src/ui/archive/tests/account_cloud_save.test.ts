/**
 * BOOKING WARS — Client Auth, Cloud Save Sync & RemoteMatchController Tests
 */

import { describe, test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import 'fake-indexeddb/auto';

import { createInitialGameState } from '../../../engine/state';
import { createDefaultStarterDeck, STARTER_DECK_ID } from '../savedDeckService';
import { validateMultiplayerDeck } from '../../../../worker/src/catalog';
import { redactGameStateForPlayer } from '../../../../worker/src/redaction';
import {
  getTopFiveLeaderboardBadge,
  type CloudSaveEnvelope,
  type MatchQuickEmoteEvent,
  type PlayerAccountProfile,
  type PostMatchRatingSummary,
} from '../../../../worker/src/protocol';
import {
  getArenaHttpBaseUrl,
  isAuthOfflineDismissed,
  loadAuthSessionToken,
  saveAuthSessionToken,
  setAuthOfflineDismissed,
  setMultiplayerServerUrlOverride,
} from '../../multiplayer/config';
import {
  CLOUD_SAVE_LOCAL_KEYS,
  applyCloudSaveSnapshot,
  cancelScheduledCloudSync,
  collectLocalSaveSnapshot,
  detectSaveConflict,
  flushCloudSyncNow,
  scheduleCloudSync,
  summarizeSaveSnapshot,
} from '../../multiplayer/cloudSaveService';
import { AccountClient, accountClient } from '../../multiplayer/accountClient';
import {
  MultiplayerLobbyClient,
  RemoteMatchController,
  playMatchFoundAlert,
  type WebSocketLike,
} from '../../multiplayer/multiplayerClient';

class MockLocalStorage implements Storage {
  private map = new Map<string, string>();
  public get length(): number {
    return this.map.size;
  }
  public clear(): void {
    this.map.clear();
  }
  public getItem(key: string): string | null {
    return this.map.has(key) ? this.map.get(key)! : null;
  }
  public key(index: number): string | null {
    return Array.from(this.map.keys())[index] ?? null;
  }
  public removeItem(key: string): void {
    this.map.delete(key);
  }
  public setItem(key: string, value: string): void {
    this.map.set(key, String(value));
  }
}

function makeStarterEngineDeck() {
  const starter = createDefaultStarterDeck();
  const res = validateMultiplayerDeck({
    deckId: starter.id,
    deckName: starter.name,
    cards: starter.cards.map((c) => ({ cardId: c.cardId, quantity: c.quantity })),
  });
  assert.equal(res.valid, true);
  return res.cardDefinitions;
}

function makeStoryPayloadRaw(completedEncounterIds: string[], savedAt = '2026-12-15T12:00:00.000Z'): string {
  return JSON.stringify({
    version: 1,
    savedAt,
    activeCampaignId: 'first_year_orientation',
    campaigns: {
      first_year_orientation: {
        campaignId: 'first_year_orientation',
        lastPlayedContentVersion: '1.0.0',
        startedAt: '2026-12-15T11:00:00.000Z',
        updatedAt: savedAt,
        completedStageIds: completedEncounterIds.length > 0 ? ['stage_1'] : [],
        completedEncounterIds,
        unlockedRewardIds: [],
        flags: {},
        encounterStats: {},
      },
    },
  });
}

function makeStarterOnlyDecksRaw(savedAt = '2026-12-15T12:00:00.000Z'): string {
  const starter = createDefaultStarterDeck();
  return JSON.stringify({
    version: 1,
    activeDeckId: STARTER_DECK_ID,
    decks: [starter],
    savedAt,
  });
}

function makeCustomDecksRaw(deckCount = 2, savedAt = '2026-12-15T12:00:00.000Z'): string {
  const starter = createDefaultStarterDeck();
  const decks = [starter];
  for (let i = 1; i < deckCount; i++) {
    decks.push({
      ...starter,
      id: `custom_deck_${i}`,
      name: `Custom Roster ${i}`,
    });
  }
  return JSON.stringify({
    version: 1,
    activeDeckId: decks[decks.length - 1].id,
    decks,
    savedAt,
  });
}

function makeSecretCardsRaw(unlockedCardIds: string[], updatedAt = '2026-12-15T12:00:00.000Z'): string {
  return JSON.stringify({
    version: 1,
    unlockedCardIds,
    unlockedAtById: Object.fromEntries(unlockedCardIds.map((id) => [id, updatedAt])),
    updatedAt,
  });
}

const originalLocalStorage = (globalThis as { localStorage?: Storage }).localStorage;
const originalFetch = globalThis.fetch;

afterEach(() => {
  if (originalLocalStorage === undefined) {
    delete (globalThis as { localStorage?: Storage }).localStorage;
  } else {
    (globalThis as { localStorage?: Storage }).localStorage = originalLocalStorage;
  }
  globalThis.fetch = originalFetch;
});

describe('Account Auth, Cloud Save Sync & Match Polish', () => {
  test('1. config helpers derive HTTP base URL and manage new auth keys without touching legacy keys', () => {
    const store = new MockLocalStorage();
    (globalThis as { localStorage?: Storage }).localStorage = store;

    store.setItem('booking_wars_mp_player_name_v1', 'Legacy Operator');
    setMultiplayerServerUrlOverride('wss://arena.example.workers.dev/');
    assert.equal(getArenaHttpBaseUrl(), 'https://arena.example.workers.dev');

    setMultiplayerServerUrlOverride('ws://localhost:8787/');
    assert.equal(getArenaHttpBaseUrl(), 'http://localhost:8787');
    setMultiplayerServerUrlOverride(null);

    assert.equal(loadAuthSessionToken(), null);
    saveAuthSessionToken('  tok-abc-123  ');
    assert.equal(loadAuthSessionToken(), 'tok-abc-123');
    assert.equal(store.getItem('booking_wars_auth_session_v1'), 'tok-abc-123');

    assert.equal(isAuthOfflineDismissed(), false);
    setAuthOfflineDismissed(true);
    assert.equal(isAuthOfflineDismissed(), true);
    assert.equal(store.getItem('booking_wars_auth_offline_dismissed_v1'), '1');

    saveAuthSessionToken(null);
    setAuthOfflineDismissed(false);
    assert.equal(loadAuthSessionToken(), null);
    assert.equal(isAuthOfflineDismissed(), false);
    assert.equal(store.getItem('booking_wars_mp_player_name_v1'), 'Legacy Operator');
  });

  test('2. collectLocalSaveSnapshot reads exact localStorage keys without altering unrelated keys', () => {
    const store = new MockLocalStorage();
    (globalThis as { localStorage?: Storage }).localStorage = store;

    const storyRaw = makeStoryPayloadRaw(['enc_1', 'enc_2']);
    const decksRaw = makeCustomDecksRaw(2);
    const secretsRaw = makeSecretCardsRaw(['secret_card_1']);
    const settingsRaw = JSON.stringify({ sfxEnabled: false, combatSpeed: 'fast' });

    store.setItem(CLOUD_SAVE_LOCAL_KEYS.storyProgress, storyRaw);
    store.setItem(CLOUD_SAVE_LOCAL_KEYS.savedDecks, decksRaw);
    store.setItem(CLOUD_SAVE_LOCAL_KEYS.secretCards, secretsRaw);
    store.setItem(CLOUD_SAVE_LOCAL_KEYS.settings, settingsRaw);
    store.setItem(CLOUD_SAVE_LOCAL_KEYS.openingIntroSeen, '1');
    store.setItem(CLOUD_SAVE_LOCAL_KEYS.selectedMpDeckId, 'custom_deck_1');
    store.setItem('booking_wars_mp_player_name_v1', 'Alex');

    const snapshot = collectLocalSaveSnapshot();
    assert.equal(snapshot.schemaVersion, 1);
    assert.equal(snapshot.storyProgressRaw, storyRaw);
    assert.equal(snapshot.savedDecksRaw, decksRaw);
    assert.equal(snapshot.secretCardsRaw, secretsRaw);
    assert.equal(snapshot.settingsRaw, settingsRaw);
    assert.equal(snapshot.openingIntroSeenRaw, '1');
    assert.equal(snapshot.selectedMpDeckId, 'custom_deck_1');
  });

  test('3. summarizeSaveSnapshot distinguishes default starter-only local state from meaningful progress', () => {
    const emptySummary = summarizeSaveSnapshot(null);
    assert.deepEqual(emptySummary, {
      storyEncountersCompleted: 0,
      deckCount: 0,
      secretCardCount: 0,
      hasProgress: false,
    });

    const starterOnlyEnvelope: CloudSaveEnvelope = {
      schemaVersion: 1,
      updatedAt: 1000,
      storyProgressRaw: makeStoryPayloadRaw([]),
      savedDecksRaw: makeStarterOnlyDecksRaw(),
      secretCardsRaw: makeSecretCardsRaw([]),
      settingsRaw: null,
      openingIntroSeenRaw: '1',
      selectedMpDeckId: STARTER_DECK_ID,
    };
    const starterSummary = summarizeSaveSnapshot(starterOnlyEnvelope);
    assert.equal(starterSummary.storyEncountersCompleted, 0);
    assert.equal(starterSummary.deckCount, 1);
    assert.equal(starterSummary.secretCardCount, 0);
    assert.equal(starterSummary.hasProgress, false);

    const progressedEnvelope: CloudSaveEnvelope = {
      schemaVersion: 1,
      updatedAt: 2000,
      storyProgressRaw: makeStoryPayloadRaw(['enc_1', 'enc_2']),
      savedDecksRaw: makeCustomDecksRaw(3),
      secretCardsRaw: makeSecretCardsRaw(['sec_1', 'sec_2']),
      settingsRaw: null,
      openingIntroSeenRaw: '1',
      selectedMpDeckId: 'custom_deck_2',
    };
    const progressedSummary = summarizeSaveSnapshot(progressedEnvelope);
    assert.equal(progressedSummary.storyEncountersCompleted, 2);
    assert.equal(progressedSummary.deckCount, 3);
    assert.equal(progressedSummary.secretCardCount, 2);
    assert.equal(progressedSummary.hasProgress, true);
  });

  test('4. detectSaveConflict returns NOOP, AUTO_APPLY_CLOUD, AUTO_UPLOAD_LOCAL, and PROMPT_USER accurately', () => {
    const emptyLocal: CloudSaveEnvelope = {
      schemaVersion: 1,
      updatedAt: 100,
      storyProgressRaw: null,
      savedDecksRaw: makeStarterOnlyDecksRaw(),
      secretCardsRaw: null,
      settingsRaw: null,
      openingIntroSeenRaw: '1',
      selectedMpDeckId: STARTER_DECK_ID,
    };

    const progressedA: CloudSaveEnvelope = {
      schemaVersion: 1,
      updatedAt: 200,
      storyProgressRaw: makeStoryPayloadRaw(['enc_1'], '2026-12-15T10:00:00.000Z'),
      savedDecksRaw: makeCustomDecksRaw(2, '2026-12-15T10:00:00.000Z'),
      secretCardsRaw: makeSecretCardsRaw(['sec_1'], '2026-12-15T10:00:00.000Z'),
      settingsRaw: JSON.stringify({ combatSpeed: 'normal' }),
      openingIntroSeenRaw: '1',
      selectedMpDeckId: 'custom_deck_1',
    };

    const progressedAWithDifferentTimestamps: CloudSaveEnvelope = {
      ...progressedA,
      updatedAt: 999999,
      storyProgressRaw: makeStoryPayloadRaw(['enc_1'], '2026-12-16T01:00:00.000Z'),
      savedDecksRaw: makeCustomDecksRaw(2, '2026-12-16T01:00:00.000Z'),
      secretCardsRaw: JSON.stringify({
        version: 1,
        unlockedCardIds: ['sec_1'],
        unlockedAtById: { sec_1: '2026-12-15T10:00:00.000Z' },
        updatedAt: '2026-12-16T01:00:00.000Z',
      }),
    };

    const progressedB: CloudSaveEnvelope = {
      ...progressedA,
      updatedAt: 500,
      storyProgressRaw: makeStoryPayloadRaw(['enc_1', 'enc_2', 'enc_3']),
    };

    // Both empty / starter-only -> NOOP
    assert.equal(detectSaveConflict(emptyLocal, null), 'NOOP');
    assert.equal(detectSaveConflict(emptyLocal, emptyLocal), 'NOOP');

    // Starter-only local vs non-empty cloud -> AUTO_APPLY_CLOUD
    assert.equal(detectSaveConflict(emptyLocal, progressedA), 'AUTO_APPLY_CLOUD');

    // Progressed local vs empty/null cloud -> AUTO_UPLOAD_LOCAL
    assert.equal(detectSaveConflict(progressedA, null), 'AUTO_UPLOAD_LOCAL');
    assert.equal(detectSaveConflict(progressedA, emptyLocal), 'AUTO_UPLOAD_LOCAL');

    // Identical progressed content (ignoring timestamps) -> NOOP
    assert.equal(detectSaveConflict(progressedA, progressedAWithDifferentTimestamps), 'NOOP');

    // Divergent progressed local & cloud -> PROMPT_USER
    assert.equal(detectSaveConflict(progressedA, progressedB), 'PROMPT_USER');
  });

  test('5. applyCloudSaveSnapshot restores keys cleanly without touching unrelated keys or IndexedDB, and is SSR-safe', async () => {
    // SSR-safe when localStorage is undefined
    delete (globalThis as { localStorage?: Storage }).localStorage;
    assert.doesNotThrow(() => {
      applyCloudSaveSnapshot({
        schemaVersion: 1,
        updatedAt: 100,
        storyProgressRaw: '{"version":1}',
        savedDecksRaw: null,
        secretCardsRaw: null,
        settingsRaw: null,
        openingIntroSeenRaw: null,
        selectedMpDeckId: null,
      });
    });

    const store = new MockLocalStorage();
    (globalThis as { localStorage?: Storage }).localStorage = store;
    store.setItem('booking_wars_mp_player_name_v1', 'KeepMe');
    store.setItem('booking_wars_auth_session_v1', 'session-keep');
    store.setItem(CLOUD_SAVE_LOCAL_KEYS.settings, '{"sfxEnabled":true}');
    store.setItem(CLOUD_SAVE_LOCAL_KEYS.openingIntroSeen, '1');

    const dbNamesBefore = await indexedDB.databases();

    const cloud: CloudSaveEnvelope = {
      schemaVersion: 1,
      updatedAt: 500,
      storyProgressRaw: makeStoryPayloadRaw(['enc_1']),
      savedDecksRaw: makeCustomDecksRaw(2),
      secretCardsRaw: makeSecretCardsRaw(['sec_1']),
      settingsRaw: null, // null cloud fields remove stale prior-browser entries
      openingIntroSeenRaw: null, // opening intro flag remains intact when null
      selectedMpDeckId: 'custom_deck_1',
    };

    applyCloudSaveSnapshot(cloud);

    assert.equal(store.getItem(CLOUD_SAVE_LOCAL_KEYS.storyProgress), cloud.storyProgressRaw);
    assert.equal(store.getItem(CLOUD_SAVE_LOCAL_KEYS.savedDecks), cloud.savedDecksRaw);
    assert.equal(store.getItem(CLOUD_SAVE_LOCAL_KEYS.secretCards), cloud.secretCardsRaw);
    assert.equal(store.getItem(CLOUD_SAVE_LOCAL_KEYS.settings), null);
    assert.equal(store.getItem(CLOUD_SAVE_LOCAL_KEYS.openingIntroSeen), '1');
    assert.equal(store.getItem(CLOUD_SAVE_LOCAL_KEYS.selectedMpDeckId), 'custom_deck_1');
    assert.equal(store.getItem('booking_wars_mp_player_name_v1'), 'KeepMe');
    assert.equal(store.getItem('booking_wars_auth_session_v1'), 'session-keep');

    const dbNamesAfter = await indexedDB.databases();
    assert.deepEqual(dbNamesAfter, dbNamesBefore);
  });

  test('6. getTopFiveLeaderboardBadge returns exact ordered badges for ranks 1-5 and null otherwise', () => {
    assert.equal(getTopFiveLeaderboardBadge(1), 'Top Trick Vic');
    assert.equal(getTopFiveLeaderboardBadge(2), 'MattPat');
    assert.equal(getTopFiveLeaderboardBadge(3), "Susan Boom'n");
    assert.equal(getTopFiveLeaderboardBadge(4), 'Hams Legend');
    assert.equal(getTopFiveLeaderboardBadge(5), '#1 work study');

    assert.equal(getTopFiveLeaderboardBadge(0), null);
    assert.equal(getTopFiveLeaderboardBadge(6), null);
    assert.equal(getTopFiveLeaderboardBadge(-1), null);
    assert.equal(getTopFiveLeaderboardBadge(1.5), null);
    assert.equal(getTopFiveLeaderboardBadge(null), null);
    assert.equal(getTopFiveLeaderboardBadge(undefined), null);
  });

  test('7. RemoteMatchController processes MATCH_EMOTE, sendMatchEmote, badges, and postMatchSummary cleanly', () => {
    const sentMessages: any[] = [];
    const mockSocket: WebSocketLike = {
      readyState: 1,
      send: (data: string) => sentMessages.push(JSON.parse(data)),
      close: () => {},
      onopen: null,
      onmessage: null,
      onerror: null,
      onclose: null,
    };

    const controller = new RemoteMatchController(() => mockSocket);
    const receivedEmotes: MatchQuickEmoteEvent[] = [];
    const unsub = controller.subscribeMatchEmote((e) => receivedEmotes.push(e));

    controller.connect({
      serverUrl: 'wss://example.workers.dev',
      matchId: 'mp-emote-1',
      playerId: 'p1',
      playerToken: 'tok-p1',
    });

    controller.sendMatchEmote(2);
    assert.deepEqual(sentMessages.pop(), { type: 'SEND_MATCH_EMOTE', emoteIndex: 2 });

    const emoteEvent: MatchQuickEmoteEvent = {
      id: 'em-1',
      fromPlayerId: 'p2',
      fromName: 'Rival',
      emoteIndex: 4,
      text: 'Good game!',
      timestamp: Date.now(),
    };
    mockSocket.onmessage?.({
      data: JSON.stringify({ type: 'MATCH_EMOTE', emote: emoteEvent }),
    });
    assert.equal(receivedEmotes.length, 1);
    assert.deepEqual(receivedEmotes[0], emoteEvent);

    const deck = makeStarterEngineDeck();
    const state = createInitialGameState({
      matchId: 'mp-emote-1',
      config: 'CONFIG_D',
      p1Deck: deck,
      p2Deck: deck,
      prngSeed: 42,
      shuffleDecks: false,
    });
    state.status = 'COMPLETED';
    state.result = {
      winner: 'p1',
      loser: 'p2',
      winReason: 'MORALE_ZERO',
      turnCompleted: 4,
    };

    const summary: PostMatchRatingSummary = {
      ratingBefore: 1000,
      ratingAfter: 1018,
      ratingDelta: 18,
      wins: 3,
      losses: 1,
      draws: 0,
      currentStreak: 2,
      bestStreak: 2,
      leaderboardRank: 1,
      topBadge: 'Top Trick Vic',
    };

    mockSocket.onmessage?.({
      data: JSON.stringify({
        type: 'MATCH_STATE',
        matchId: 'mp-emote-1',
        gameState: redactGameStateForPlayer(state, 'p1'),
        localPlayerId: 'p1',
        localPlayerName: 'Vic',
        opponentPlayerName: 'Matt',
        localTopBadge: 'Top Trick Vic',
        opponentTopBadge: 'MattPat',
        postMatchSummary: summary,
        battlefieldTheme: 'FILM_STUDIO',
        turnDeadlineAt: null,
        opponentConnected: true,
        opponentReconnectDeadlineAt: null,
        rematchRequestedBy: [],
        finishReason: 'MORALE_ZERO',
        serverTime: Date.now(),
      }),
    });

    const visual = controller.getState();
    assert.equal(visual.multiplayer?.localTopBadge, 'Top Trick Vic');
    assert.equal(visual.multiplayer?.opponentTopBadge, 'MattPat');
    assert.deepEqual(visual.multiplayer?.postMatchSummary, summary);

    unsub();
    controller.disconnect();
  });

  test('8. AccountClient bootstrapSession, login conflict flow, and playMatchFoundAlert SSR safety', async () => {
    const store = new MockLocalStorage();
    (globalThis as { localStorage?: Storage }).localStorage = store;
    saveAuthSessionToken('stale-token');

    const profile: PlayerAccountProfile = {
      playerId: 'plr_1',
      displayTag: 'VicOperator',
      rating: 1040,
      wins: 4,
      losses: 1,
      draws: 0,
      currentStreak: 3,
      bestStreak: 3,
      slotHighScore: 42,
      slotJackpots: 2,
      createdAt: 1000,
      lastSeenAt: 2000,
    };

    const cloudSave: CloudSaveEnvelope = {
      schemaVersion: 1,
      updatedAt: 5555,
      storyProgressRaw: makeStoryPayloadRaw(['enc_1', 'enc_2']),
      savedDecksRaw: makeCustomDecksRaw(2),
      secretCardsRaw: makeSecretCardsRaw(['sec_1']),
      settingsRaw: null,
      openingIntroSeenRaw: '1',
      selectedMpDeckId: 'custom_deck_1',
    };

    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/api/auth/me')) {
        return new Response(JSON.stringify({ ok: false, code: 'UNAUTHORIZED', error: 'Expired' }), {
          status: 401,
        });
      }
      if (url.endsWith('/api/auth/login')) {
        return new Response(
          JSON.stringify({
            ok: true,
            sessionToken: 'fresh-token',
            profile,
            rank: 1,
            topBadge: 'Top Trick Vic',
            cloudSave,
          }),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }) as typeof fetch;

    const client = new AccountClient();
    await client.bootstrapSession();
    assert.equal(client.getSnapshot().status, 'SIGNED_OUT');
    assert.equal(loadAuthSessionToken(), null);

    // Local has starter-only state -> login auto-applies cloud save
    store.setItem(CLOUD_SAVE_LOCAL_KEYS.savedDecks, makeStarterOnlyDecksRaw());
    const loginRes = await client.login('VicOperator', '1234');
    assert.equal(loginRes.ok, true);
    if (loginRes.ok) {
      assert.equal(loginRes.conflictDecision, 'AUTO_APPLY_CLOUD');
    }
    assert.equal(client.getSnapshot().status, 'SIGNED_IN');
    assert.equal(client.getSnapshot().topBadge, 'Top Trick Vic');
    assert.equal(store.getItem(CLOUD_SAVE_LOCAL_KEYS.storyProgress), cloudSave.storyProgressRaw);
    assert.equal(store.getItem(CLOUD_SAVE_LOCAL_KEYS.savedDecks), cloudSave.savedDecksRaw);

    // playMatchFoundAlert is a safe no-op in Node/SSR
    assert.doesNotThrow(() => playMatchFoundAlert());

    // LobbyClient sends sessionToken on HELLO and UPDATE_PROFILE when available
    const lobbySent: any[] = [];
    const lobbySocket: WebSocketLike = {
      readyState: 1,
      send: (d: string) => {
        if (d !== 'ping') lobbySent.push(JSON.parse(d));
      },
      close: () => {},
      onopen: null,
      onmessage: null,
      onerror: null,
      onclose: null,
    };
    const lobby = new MultiplayerLobbyClient(() => lobbySocket);
    const starter = createDefaultStarterDeck();
    lobby.connect({
      serverUrl: 'wss://example.workers.dev',
      displayName: 'VicOperator',
      deck: {
        deckId: starter.id,
        deckName: starter.name,
        cards: starter.cards.map((c) => ({ cardId: c.cardId, quantity: c.quantity })),
      },
    });
    lobbySocket.onopen?.({});
    assert.equal(lobbySent[0].type, 'HELLO');
    assert.equal(lobbySent[0].sessionToken, undefined); // singleton accountClient is signed out; property exists safely
    lobby.disconnect();
  });

  test('9. AccountClient register, PROMPT_USER conflict resolution, leaderboard/records, flushCloudSyncNow, and Lobby sessionToken', async () => {
    const store = new MockLocalStorage();
    (globalThis as { localStorage?: Storage }).localStorage = store;

    const profile: PlayerAccountProfile = {
      playerId: 'plr_9',
      displayTag: 'MattPat',
      rating: 1120,
      wins: 8,
      losses: 2,
      draws: 1,
      currentStreak: 4,
      bestStreak: 5,
      slotHighScore: 30,
      slotJackpots: 1,
      createdAt: 1000,
      lastSeenAt: 2000,
    };

    const localProgressed: CloudSaveEnvelope = {
      schemaVersion: 1,
      updatedAt: 100,
      storyProgressRaw: makeStoryPayloadRaw(['enc_local']),
      savedDecksRaw: makeCustomDecksRaw(2),
      secretCardsRaw: null,
      settingsRaw: null,
      openingIntroSeenRaw: '1',
      selectedMpDeckId: 'custom_deck_1',
    };
    const cloudProgressed: CloudSaveEnvelope = {
      schemaVersion: 1,
      updatedAt: 200,
      storyProgressRaw: makeStoryPayloadRaw(['enc_cloud_1', 'enc_cloud_2']),
      savedDecksRaw: makeCustomDecksRaw(3),
      secretCardsRaw: makeSecretCardsRaw(['sec_cloud']),
      settingsRaw: null,
      openingIntroSeenRaw: '1',
      selectedMpDeckId: 'custom_deck_2',
    };

    const putBodies: string[] = [];
    let authHeaderSeen: string | null = null;

    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const headers = (init?.headers ?? {}) as Record<string, string>;
      if (headers['Authorization']) {
        authHeaderSeen = headers['Authorization'];
      }
      if (url.endsWith('/api/auth/register')) {
        return new Response(
          JSON.stringify({
            ok: true,
            sessionToken: 'reg-token-9',
            recoveryCode: 'BW-REC-9999',
            profile,
            rank: 2,
            topBadge: 'MattPat',
            saveSynced: true,
          }),
          { status: 201 }
        );
      }
      if (url.endsWith('/api/auth/login')) {
        return new Response(
          JSON.stringify({
            ok: true,
            sessionToken: 'login-token-9',
            profile,
            rank: 2,
            topBadge: 'MattPat',
            cloudSave: cloudProgressed,
          }),
          { status: 200 }
        );
      }
      if (url.endsWith('/api/save') && init?.method === 'PUT') {
        putBodies.push(String(init.body));
        return new Response(JSON.stringify({ ok: true, updatedAt: 9999 }), { status: 200 });
      }
      if (url.includes('/api/leaderboard')) {
        return new Response(
          JSON.stringify({
            ok: true,
            entries: [
              {
                rank: 2,
                topBadge: 'MattPat',
                playerId: profile.playerId,
                displayTag: profile.displayTag,
                rating: profile.rating,
                wins: profile.wins,
                losses: profile.losses,
                draws: profile.draws,
                winRate: 0.72,
                currentStreak: 4,
                bestStreak: 5,
                slotHighScore: 30,
                slotJackpots: 1,
              },
            ],
            selfStanding: null,
          }),
          { status: 200 }
        );
      }
      if (url.includes('/api/records')) {
        return new Response(
          JSON.stringify({
            ok: true,
            records: [
              {
                matchId: 'mp-1',
                opponentTag: 'Rival',
                opponentPlayerId: 'plr_2',
                outcome: 'WIN',
                finishReason: 'MORALE_ZERO',
                turns: 7,
                ratingDelta: 16,
                endedAt: 5000,
              },
            ],
          }),
          { status: 200 }
        );
      }
      if (url.includes('/api/players/plr_9')) {
        return new Response(
          JSON.stringify({
            ok: true,
            profile,
            rank: 2,
            topBadge: 'MattPat',
            recentMatches: [],
          }),
          { status: 200 }
        );
      }
      if (url.endsWith('/api/slot-score')) {
        return new Response(JSON.stringify({ ok: true, slotHighScore: 60, slotJackpots: 3 }), {
          status: 200,
        });
      }
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }) as typeof fetch;

    const client = new AccountClient();
    const reg = await client.register('MattPat', '4321', localProgressed);
    assert.equal(reg.ok, true);
    if (reg.ok) {
      assert.equal(reg.recoveryCode, 'BW-REC-9999');
      assert.equal(reg.topBadge, 'MattPat');
    }

    // Login with divergent local save -> PROMPT_USER
    const loginRes = await client.login('MattPat', '4321', localProgressed);
    assert.equal(loginRes.ok, true);
    if (loginRes.ok) {
      assert.equal(loginRes.conflictDecision, 'PROMPT_USER');
    }
    assert.ok(client.getSnapshot().pendingConflict !== null);

    // Resolve with UPLOAD_LOCAL
    const resolveUpload = await client.resolveConflict('UPLOAD_LOCAL');
    assert.equal(resolveUpload.ok, true);
    assert.equal(client.getSnapshot().pendingConflict, null);
    assert.equal(putBodies.length, 1);
    assert.equal(authHeaderSeen, 'Bearer login-token-9');

    // Leaderboard, records, player profile, slot high score
    const lb = await client.fetchLeaderboard('pvp', 10);
    assert.equal(lb.entries.length, 1);
    assert.equal(lb.entries[0].topBadge, 'MattPat');

    const recs = await client.fetchMatchRecords(10);
    assert.equal(recs.length, 1);
    assert.equal(recs[0].outcome, 'WIN');

    const publicProf = await client.fetchPlayerProfile('plr_9');
    assert.equal(publicProf?.rank, 2);
    assert.equal(publicProf?.topBadge, 'MattPat');

    await client.reportSlotHighScore(60, 3);
    assert.equal(client.getSnapshot().profile?.slotHighScore, 60);
    assert.equal(client.getSnapshot().profile?.slotJackpots, 3);

    // Test singleton accountClient + flushCloudSyncNow + LobbyClient sessionToken
    await accountClient.register('MattPat', '4321');
    store.setItem(CLOUD_SAVE_LOCAL_KEYS.storyProgress, localProgressed.storyProgressRaw!);
    const flushed = await flushCloudSyncNow();
    assert.equal(flushed, true);

    const lobbySent: any[] = [];
    const lobbySocket: WebSocketLike = {
      readyState: 1,
      send: (d: string) => {
        if (d !== 'ping') lobbySent.push(JSON.parse(d));
      },
      close: () => {},
      onopen: null,
      onmessage: null,
      onerror: null,
      onclose: null,
    };
    const lobby = new MultiplayerLobbyClient(() => lobbySocket);
    const starter = createDefaultStarterDeck();
    const deckSub = {
      deckId: starter.id,
      deckName: starter.name,
      cards: starter.cards.map((c) => ({ cardId: c.cardId, quantity: c.quantity })),
    };
    lobby.connect({
      serverUrl: 'wss://example.workers.dev',
      displayName: 'MattPat',
      deck: deckSub,
    });
    lobbySocket.onopen?.({});
    assert.equal(lobbySent[0].type, 'HELLO');
    assert.equal(lobbySent[0].sessionToken, 'reg-token-9');

    lobby.updateProfile('MattPat', deckSub);
    assert.equal(lobbySent[1].type, 'UPDATE_PROFILE');
    assert.equal(lobbySent[1].sessionToken, 'reg-token-9');

    lobby.disconnect();
    await accountClient.logout();
    await client.logout();
    assert.equal(client.getSnapshot().status, 'SIGNED_OUT');
  });

  test('10. SESSION_REPLACED halts lobby reconnect loop cleanly & recoverPin runs cloudSave conflict resolution', async () => {
    // Part A: SESSION_REPLACED halts reconnect without looping
    let connectCount = 0;
    const sockets: Array<WebSocketLike & { close: () => void }> = [];
    const lobby = new MultiplayerLobbyClient(() => {
      connectCount += 1;
      let state = 1;
      const sock: WebSocketLike = {
        get readyState() {
          return state;
        },
        send: () => {},
        close: () => {
          state = 3;
        },
        onopen: null,
        onmessage: null,
        onerror: null,
        onclose: null,
      };
      sockets.push(sock as WebSocketLike & { close: () => void });
      return sock;
    });

    const starter = createDefaultStarterDeck();
    lobby.connect({
      serverUrl: 'wss://example.workers.dev',
      displayName: 'TopOp',
      deck: {
        deckId: starter.id,
        deckName: starter.name,
        cards: starter.cards.map((c) => ({ cardId: c.cardId, quantity: c.quantity })),
      },
    });
    assert.equal(connectCount, 1);
    const activeSocket = sockets[0];
    activeSocket.onopen?.({});

    activeSocket.onmessage?.({
      data: JSON.stringify({
        type: 'ERROR',
        code: 'SESSION_REPLACED',
        message: 'Another lobby connection opened with your Game Tag.',
      }),
    });

    // Even if onclose fires afterwards, state must remain DISCONNECTED and never reschedule connect
    activeSocket.onclose?.({});
    assert.equal(lobby.getState().connectionStatus, 'DISCONNECTED');
    assert.equal(connectCount, 1);
    lobby.disconnect();

    // Part B: recoverPin conflict detection preserves existing cloud save vs PROMPT_USER
    const store = new MockLocalStorage();
    (globalThis as { localStorage?: Storage }).localStorage = store;
    const origFetch = globalThis.fetch;

    const cloudSave: CloudSaveEnvelope = {
      schemaVersion: 1,
      updatedAt: 9999,
      storyProgressRaw: makeStoryPayloadRaw(['enc_1', 'enc_2']),
      savedDecksRaw: makeCustomDecksRaw(2),
      secretCardsRaw: null,
      settingsRaw: null,
      openingIntroSeenRaw: '1',
      selectedMpDeckId: 'custom_deck_1',
    };

    const recoveredProfile: PlayerAccountProfile = {
      playerId: 'plr_rec',
      displayTag: 'RecoveredOp',
      rating: 1120,
      wins: 6,
      losses: 2,
      draws: 0,
      currentStreak: 2,
      bestStreak: 3,
      slotHighScore: 30,
      slotJackpots: 1,
      createdAt: 1000,
      lastSeenAt: 2000,
    };

    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          ok: true,
          sessionToken: 'rec-token',
          recoveryCode: 'BW-NEW1-CODE',
          profile: recoveredProfile,
          rank: 2,
          topBadge: 'MattPat',
          cloudSave,
        }),
        { status: 200 }
      )) as typeof fetch;

    try {
      const client = new AccountClient();

      // Empty browser -> AUTO_APPLY_CLOUD restores story & decks
      const resAuto = await client.recoverPin('RecoveredOp', 'BW-OLD1-CODE', '4321');
      assert.equal(resAuto.ok, true);
      if (resAuto.ok) {
        assert.equal(resAuto.conflictDecision, 'AUTO_APPLY_CLOUD');
        assert.equal(store.getItem(CLOUD_SAVE_LOCAL_KEYS.storyProgress), cloudSave.storyProgressRaw);
      }

      // Progressed local save -> PROMPT_USER preserves pendingConflict without overwriting
      store.setItem(CLOUD_SAVE_LOCAL_KEYS.storyProgress, makeStoryPayloadRaw(['enc_9']));
      const resConflict = await client.recoverPin('RecoveredOp', 'BW-NEW1-CODE', '4321');
      assert.equal(resConflict.ok, true);
      if (resConflict.ok) {
        assert.equal(resConflict.conflictDecision, 'PROMPT_USER');
        assert.ok(client.getSnapshot().pendingConflict);
      }
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  test('11. Stale socket onclose/onerror after disconnect or reconnect never clobbers new socket state on Lobby or RemoteMatchController', () => {
    const starter = createDefaultStarterDeck();
    const deckSub = {
      deckId: starter.id,
      deckName: starter.name,
      cards: starter.cards.map((c) => ({ cardId: c.cardId, quantity: c.quantity })),
    };

    // Part A: MultiplayerLobbyClient
    const lobbySockets: Array<{ sock: WebSocketLike; sent: string[] }> = [];
    const lobby = new MultiplayerLobbyClient(() => {
      const sent: string[] = [];
      const sock: WebSocketLike = {
        readyState: 1,
        send: (data: string) => sent.push(data),
        close: () => {},
        onopen: null,
        onmessage: null,
        onerror: null,
        onclose: null,
      };
      lobbySockets.push({ sock, sent });
      return sock;
    });

    lobby.connect({
      serverUrl: 'wss://example.workers.dev',
      displayName: 'OpOne',
      deck: deckSub,
    });
    const lobbySock1 = lobbySockets[0].sock;
    const savedLobby1OnClose = lobbySock1.onclose;
    const savedLobby1OnError = lobbySock1.onerror;
    lobbySock1.onopen?.({});
    assert.equal(lobby.getState().connectionStatus, 'CONNECTED');

    // Reconnect (replaces lobbySock1 with lobbySock2)
    lobby.connect({
      serverUrl: 'wss://example.workers.dev',
      displayName: 'OpOne',
      deck: deckSub,
    });
    assert.equal(lobbySockets.length, 2);
    // Handlers on old socket were detached before close()
    assert.equal(lobbySock1.onopen, null);
    assert.equal(lobbySock1.onmessage, null);
    assert.equal(lobbySock1.onerror, null);
    assert.equal(lobbySock1.onclose, null);

    const lobbySock2 = lobbySockets[1].sock;
    lobbySock2.onopen?.({});
    assert.equal(lobby.getState().connectionStatus, 'CONNECTED');

    // Simulate delayed async onerror / onclose firing from saved handler references of lobbySock1
    savedLobby1OnError?.({});
    savedLobby1OnClose?.({ code: 1006 });
    assert.equal(lobby.getState().connectionStatus, 'CONNECTED');
    assert.equal(lobby.getState().lastError, null);
    assert.equal(lobbySockets.length, 2);

    // New socket still sends messages cleanly
    lobby.sendChat('Still connected');
    assert.equal(lobbySockets[1].sent.some((m) => m.includes('Still connected')), true);

    // Disconnect detaches handlers on lobbySock2 and ignores delayed close
    const savedLobby2OnClose = lobbySock2.onclose;
    lobby.disconnect();
    assert.equal(lobbySock2.onclose, null);
    savedLobby2OnClose?.({});
    assert.equal(lobby.getState().connectionStatus, 'DISCONNECTED');

    // Part B: RemoteMatchController
    const matchSockets: Array<{ sock: WebSocketLike; sent: string[] }> = [];
    const controller = new RemoteMatchController(() => {
      const sent: string[] = [];
      const sock: WebSocketLike = {
        readyState: 1,
        send: (data: string) => sent.push(data),
        close: () => {},
        onopen: null,
        onmessage: null,
        onerror: null,
        onclose: null,
      };
      matchSockets.push({ sock, sent });
      return sock;
    });

    controller.connect({
      serverUrl: 'wss://example.workers.dev',
      matchId: 'mp-race-1',
      playerId: 'p1',
      playerToken: 'tok-1',
    });
    const matchSock1 = matchSockets[0].sock;
    const savedMatch1OnClose = matchSock1.onclose;
    const savedMatch1OnError = matchSock1.onerror;
    matchSock1.onopen?.({});
    assert.equal(controller.getConnectionStatus().connected, true);

    // Reconnect with new socket
    controller.connect({
      serverUrl: 'wss://example.workers.dev',
      matchId: 'mp-race-1',
      playerId: 'p1',
      playerToken: 'tok-2',
    });
    assert.equal(matchSockets.length, 2);
    assert.equal(matchSock1.onopen, null);
    assert.equal(matchSock1.onmessage, null);
    assert.equal(matchSock1.onerror, null);
    assert.equal(matchSock1.onclose, null);

    const matchSock2 = matchSockets[1].sock;
    matchSock2.onopen?.({});
    assert.equal(controller.getConnectionStatus().connected, true);
    assert.equal(controller.getConnectionStatus().reconnecting, false);

    // Delayed async close/error from matchSock1 must NOT disconnect or trigger reconnecting on matchSock2
    savedMatch1OnError?.({});
    savedMatch1OnClose?.({ code: 1006 });
    assert.equal(controller.getConnectionStatus().connected, true);
    assert.equal(controller.getConnectionStatus().reconnecting, false);

    controller.sendMatchEmote(1);
    assert.equal(matchSockets[1].sent.some((m) => m.includes('SEND_MATCH_EMOTE')), true);

    const savedMatch2OnClose = matchSock2.onclose;
    controller.disconnect();
    assert.equal(matchSock2.onclose, null);
    savedMatch2OnClose?.({});
    assert.equal(controller.getConnectionStatus().connected, false);
    assert.equal(controller.getConnectionStatus().reconnecting, false);
  });

  test('12. AccountClient authEpoch prevents stale bootstrapSession/refreshProfile 401 from wiping newer login and logout cancels scheduled cloud sync', async (t) => {
    const store = new MockLocalStorage();
    (globalThis as { localStorage?: Storage }).localStorage = store;
    saveAuthSessionToken('expired-boot-token');

    const profile: PlayerAccountProfile = {
      playerId: 'plr_epoch',
      displayTag: 'EpochOp',
      rating: 1200,
      wins: 10,
      losses: 2,
      draws: 0,
      currentStreak: 3,
      bestStreak: 4,
      slotHighScore: 50,
      slotJackpots: 2,
      createdAt: 1000,
      lastSeenAt: 2000,
    };

    let resolveBootstrapMe!: (res: Response) => void;
    const bootstrapMePromise = new Promise<Response>((resolve) => {
      resolveBootstrapMe = resolve;
    });

    let resolveRefreshMe!: (res: Response) => void;
    const refreshMePromise = new Promise<Response>((resolve) => {
      resolveRefreshMe = resolve;
    });

    let meCalls = 0;
    let cloudPutCalls = 0;
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith('/api/auth/me')) {
        meCalls += 1;
        return meCalls === 1 ? bootstrapMePromise : refreshMePromise;
      }
      if (url.endsWith('/api/auth/login')) {
        return new Response(
          JSON.stringify({
            ok: true,
            sessionToken: 'fresh-login-token',
            profile,
            rank: 1,
            topBadge: 'Top Trick Vic',
            cloudSave: null,
          }),
          { status: 200 }
        );
      }
      if (url.endsWith('/api/save') && init?.method === 'PUT') {
        cloudPutCalls += 1;
        return new Response(JSON.stringify({ ok: true, updatedAt: 12345 }), { status: 200 });
      }
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }) as typeof fetch;

    const client = new AccountClient();
    const bootTask = client.bootstrapSession();

    // User logs in while bootstrapSession /api/auth/me is still in-flight
    const loginRes = await client.login('EpochOp', '1234');
    assert.equal(loginRes.ok, true);
    assert.equal(client.getSnapshot().status, 'SIGNED_IN');
    assert.equal(client.getSnapshot().token, 'fresh-login-token');
    assert.equal(loadAuthSessionToken(), 'fresh-login-token');

    // Now the stale bootstrapSession request fails with 401
    resolveBootstrapMe(
      new Response(JSON.stringify({ ok: false, error: 'Expired' }), { status: 401 })
    );
    await bootTask;

    // Newer login session MUST remain completely intact
    assert.equal(client.getSnapshot().status, 'SIGNED_IN');
    assert.equal(client.getSnapshot().token, 'fresh-login-token');
    assert.equal(client.getSnapshot().profile?.playerId, 'plr_epoch');
    assert.equal(loadAuthSessionToken(), 'fresh-login-token');

    // Start refreshProfile() then logout before it resolves with 401
    const refreshTask = client.refreshProfile();
    await client.logout();
    assert.equal(client.getSnapshot().status, 'SIGNED_OUT');
    assert.equal(loadAuthSessionToken(), null);

    // Log in again before stale refreshProfile resolves with 401
    await client.login('EpochOp', '1234');
    assert.equal(client.getSnapshot().status, 'SIGNED_IN');
    resolveRefreshMe(
      new Response(JSON.stringify({ ok: false, error: 'Expired' }), { status: 401 })
    );
    await refreshTask;
    assert.equal(client.getSnapshot().status, 'SIGNED_IN');
    assert.equal(loadAuthSessionToken(), 'fresh-login-token');

    // Test logout cancels pending scheduled cloud sync on singleton accountClient
    t.mock.timers.enable({ apis: ['setTimeout'] });
    try {
      await accountClient.login('EpochOp', '1234');
      assert.equal(accountClient.getSnapshot().status, 'SIGNED_IN');

      scheduleCloudSync('deck_builder');
      await accountClient.logout();
      assert.equal(accountClient.getSnapshot().status, 'SIGNED_OUT');

      // Advance past the 2000ms debounce window; cancelled timer must NOT upload
      t.mock.timers.tick(2_500);
      await Promise.resolve();
      assert.equal(cloudPutCalls, 0);
    } finally {
      cancelScheduledCloudSync();
      t.mock.timers.reset();
    }
  });

  test('13. applyCloudSaveSnapshot removes null cloud keys and cancels pending scheduleCloudSync timer', async (t) => {
    const store = new MockLocalStorage();
    (globalThis as { localStorage?: Storage }).localStorage = store;

    store.setItem(CLOUD_SAVE_LOCAL_KEYS.storyProgress, makeStoryPayloadRaw(['old_enc']));
    store.setItem(CLOUD_SAVE_LOCAL_KEYS.savedDecks, makeCustomDecksRaw(3));
    store.setItem(CLOUD_SAVE_LOCAL_KEYS.secretCards, makeSecretCardsRaw(['old_sec']));
    store.setItem(CLOUD_SAVE_LOCAL_KEYS.settings, JSON.stringify({ sfxEnabled: false }));
    store.setItem(CLOUD_SAVE_LOCAL_KEYS.selectedMpDeckId, 'custom_deck_2');
    store.setItem(CLOUD_SAVE_LOCAL_KEYS.openingIntroSeen, '1');
    store.setItem('booking_wars_mp_player_name_v1', 'OperatorKeep');

    let putCalls = 0;
    const origFetch = globalThis.fetch;
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith('/api/save') && init?.method === 'PUT') {
        putCalls += 1;
      }
      return new Response(JSON.stringify({ ok: true, updatedAt: 999 }), { status: 200 });
    }) as typeof fetch;

    t.mock.timers.enable({ apis: ['setTimeout'] });
    try {
      scheduleCloudSync('pending_edit');

      applyCloudSaveSnapshot({
        schemaVersion: 1,
        updatedAt: 2000,
        storyProgressRaw: null,
        savedDecksRaw: null,
        secretCardsRaw: null,
        settingsRaw: null,
        openingIntroSeenRaw: null,
        selectedMpDeckId: null,
      });

      assert.equal(store.getItem(CLOUD_SAVE_LOCAL_KEYS.storyProgress), null);
      assert.equal(store.getItem(CLOUD_SAVE_LOCAL_KEYS.savedDecks), null);
      assert.equal(store.getItem(CLOUD_SAVE_LOCAL_KEYS.secretCards), null);
      assert.equal(store.getItem(CLOUD_SAVE_LOCAL_KEYS.settings), null);
      assert.equal(store.getItem(CLOUD_SAVE_LOCAL_KEYS.selectedMpDeckId), null);
      // openingIntroSeen remains intact when null; unrelated MP name remains intact
      assert.equal(store.getItem(CLOUD_SAVE_LOCAL_KEYS.openingIntroSeen), '1');
      assert.equal(store.getItem('booking_wars_mp_player_name_v1'), 'OperatorKeep');

      // Cancelled timer must not fire even after debounce window elapses
      t.mock.timers.tick(3_000);
      await Promise.resolve();
      assert.equal(putCalls, 0);
    } finally {
      cancelScheduledCloudSync();
      t.mock.timers.reset();
      globalThis.fetch = origFetch;
    }
  });
});
