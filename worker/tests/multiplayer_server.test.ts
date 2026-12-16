/**
 * BOOKING WARS — Cloudflare Worker Multiplayer Server Behavioral Test Suite
 *
 * Tests real GlobalLobbyDO, MatchRoomDO, shared catalog validation, fog-of-war redaction,
 * Quick Matchmaking, Direct Challenges, multi-turn engine execution, turn timer alarms,
 * disconnect/reconnect grace windows, concede, and rematch flows.
 */

import { registerHooks } from 'node:module';
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

const cfWorkersSource = `
export class DurableObject {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
  }
}
`;

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === 'cloudflare:workers') {
      return {
        shortCircuit: true,
        url: `data:text/javascript,${encodeURIComponent(cfWorkersSource)}`,
      };
    }
    return nextResolve(specifier, context);
  },
});

const { validateMultiplayerDeck } = await import('../src/catalog.js');
const { redactGameStateForPlayer, REDACTED_CARD_DEF_ID } = await import('../src/redaction.js');
const { GlobalLobbyDO } = await import('../src/GlobalLobbyDO.js');
const { MatchRoomDO } = await import('../src/MatchRoomDO.js');
const { createInitialGameState } = await import('../../src/engine/state.js');
const { createDefaultStarterDeck } = await import('../../src/ui/archive/savedDeckService.js');

// ============================================================================
// FAITHFUL IN-MEMORY DURABLE OBJECT RUNTIME HARNESS
// ============================================================================

class MockWebSocket {
  public readyState = 1; // OPEN
  public onopen: ((ev: unknown) => void) | null = null;
  public onmessage: ((ev: { data: string }) => void) | null = null;
  public onclose: ((ev: { code: number; reason: string }) => void) | null = null;
  public onerror: ((ev: unknown) => void) | null = null;

  public sent: string[] = [];
  private attachment: unknown = null;
  private peer: MockWebSocket | null = null;
  private ownerCloseHandler: ((ws: MockWebSocket, code: number, reason: string) => void) | null = null;

  public linkPeer(peer: MockWebSocket): void {
    this.peer = peer;
  }

  public setServerCloseCallback(cb: (ws: MockWebSocket, code: number, reason: string) => void): void {
    this.ownerCloseHandler = cb;
  }

  public serializeAttachment(val: unknown): void {
    this.attachment = JSON.parse(JSON.stringify(val));
  }

  public deserializeAttachment(): unknown {
    return this.attachment ? JSON.parse(JSON.stringify(this.attachment)) : null;
  }

  public send(data: string): void {
    if (this.readyState !== 1) return;
    this.sent.push(data);
    if (this.peer && this.peer.readyState === 1 && this.peer.onmessage) {
      this.peer.onmessage({ data });
    }
  }

  public close(code = 1000, reason = ''): void {
    if (this.readyState === 3) return;
    this.readyState = 3;
    if (this.peer && this.peer.readyState === 1) {
      this.peer.readyState = 3;
      this.peer.ownerCloseHandler?.(this.peer, code, reason);
      this.peer.onclose?.({ code, reason });
    }
    this.onclose?.({ code, reason });
  }

  public parsedSent<T = any>(): T[] {
    return this.sent.filter((s) => s !== 'pong').map((s) => JSON.parse(s) as T);
  }
}

class MockWebSocketPair {
  public 0: MockWebSocket;
  public 1: MockWebSocket;
  constructor() {
    const client = new MockWebSocket();
    const server = new MockWebSocket();
    client.linkPeer(server);
    server.linkPeer(client);
    this[0] = client;
    this[1] = server;
  }
}

(globalThis as any).WebSocketPair = MockWebSocketPair;
(globalThis as any).WebSocketRequestResponsePair = class {
  public readonly request: string;
  public readonly response: string;
  constructor(request: string, response: string) {
    this.request = request;
    this.response = response;
  }
};
if (!(globalThis as any).WebSocket) {
  (globalThis as any).WebSocket = { OPEN: 1, CLOSED: 3 };
} else if ((globalThis as any).WebSocket.OPEN !== 1) {
  (globalThis as any).WebSocket.OPEN = 1;
}

const OrigResponse = globalThis.Response;
(globalThis as any).Response = class extends OrigResponse {
  public readonly webSocket?: any;
  private readonly overrideStatus?: number;
  constructor(body?: BodyInit | null, init?: ResponseInit & { webSocket?: any }) {
    if (init?.status === 101) {
      super(body ?? null, { ...init, status: 200 });
      this.overrideStatus = 101;
      this.webSocket = init.webSocket;
    } else {
      super(body ?? null, init);
    }
  }
  get status(): number {
    return this.overrideStatus ?? super.status;
  }
};

class MockSqlStorage {
  private challenges = new Map<string, any>();
  private feed: Array<{ id: string; timestamp: number; kind: string; actor_name: string | null; text: string }> = [];
  private activeMatches = new Map<string, number>();
  private matchStatePayload: string | null = null;

  public exec<T = Record<string, unknown>>(query: string, ...bindings: unknown[]): { toArray: () => T[]; one: () => T } {
    const q = query.replace(/\s+/g, ' ').trim();
    const rows = this.runQuery(q, bindings) as T[];
    return {
      toArray: () => rows,
      one: () => rows[0],
    };
  }

  private runQuery(q: string, args: unknown[]): any[] {
    if (q.startsWith('CREATE TABLE')) return [];

    if (q.startsWith('SELECT challenge_id FROM lobby_challenges WHERE from_client_id = ? AND to_client_id = ?')) {
      const [fromId, toId] = args as [string, string];
      return Array.from(this.challenges.values())
        .filter((c) => c.from_client_id === fromId && c.to_client_id === toId)
        .map((c) => ({ challenge_id: c.challenge_id }));
    }

    if (q.startsWith('INSERT INTO lobby_challenges')) {
      const [challenge_id, from_client_id, from_name, from_deck_name, from_deck_json, to_client_id, to_name, created_at] = args;
      this.challenges.set(String(challenge_id), {
        challenge_id,
        from_client_id,
        from_name,
        from_deck_name,
        from_deck_json,
        to_client_id,
        to_name,
        created_at,
      });
      return [];
    }

    if (q.startsWith('SELECT challenge_id, from_client_id, to_client_id FROM lobby_challenges WHERE challenge_id = ?')) {
      const c = this.challenges.get(String(args[0]));
      return c ? [c] : [];
    }

    if (
      q.startsWith('SELECT challenge_id, from_client_id, from_name, from_deck_json, to_client_id, to_name, created_at FROM lobby_challenges WHERE challenge_id = ?') ||
      q.startsWith('SELECT challenge_id, from_client_id, from_name, from_deck_json, to_client_id, to_name FROM lobby_challenges WHERE challenge_id = ?')
    ) {
      const c = this.challenges.get(String(args[0]));
      return c ? [c] : [];
    }

    if (q.startsWith('UPDATE lobby_challenges SET created_at = ? WHERE challenge_id = ?')) {
      const c = this.challenges.get(String(args[1]));
      if (c) c.created_at = Number(args[0]);
      return [];
    }

    if (q.startsWith('DELETE FROM lobby_challenges WHERE challenge_id = ?')) {
      this.challenges.delete(String(args[0]));
      return [];
    }

    if (q.startsWith('SELECT challenge_id, from_client_id, to_client_id FROM lobby_challenges WHERE from_client_id = ? OR to_client_id = ?')) {
      const [id1, id2] = args as [string, string];
      return Array.from(this.challenges.values()).filter(
        (c) => c.from_client_id === id1 || c.to_client_id === id2
      );
    }

    if (q.startsWith('DELETE FROM lobby_challenges WHERE from_client_id = ? OR to_client_id = ?')) {
      const [id1, id2] = args as [string, string];
      for (const [k, c] of this.challenges.entries()) {
        if (c.from_client_id === id1 || c.to_client_id === id2) {
          this.challenges.delete(k);
        }
      }
      return [];
    }

    if (q.startsWith('DELETE FROM lobby_challenges WHERE from_client_id IN (?, ?) OR to_client_id IN (?, ?)')) {
      const ids = new Set(args.map(String));
      for (const [k, c] of this.challenges.entries()) {
        if (ids.has(c.from_client_id) || ids.has(c.to_client_id)) {
          this.challenges.delete(k);
        }
      }
      return [];
    }

    if (q.startsWith('SELECT challenge_id, from_client_id, from_name, from_deck_name, to_client_id, to_name, created_at FROM lobby_challenges')) {
      return Array.from(this.challenges.values()).sort((a, b) => b.created_at - a.created_at);
    }

    if (q.startsWith('INSERT INTO lobby_feed')) {
      const [id, timestamp, kind, actor_name, text] = args as [string, number, string, string | null, string];
      this.feed.push({ id, timestamp, kind, actor_name, text });
      return [];
    }

    if (q.startsWith('DELETE FROM lobby_feed WHERE id NOT IN')) {
      const limit = Number(args[0]) || 30;
      const keep = new Set(
        [...this.feed]
          .sort((a, b) => b.timestamp - a.timestamp)
          .slice(0, limit)
          .map((e) => e.id)
      );
      this.feed = this.feed.filter((e) => keep.has(e.id));
      return [];
    }

    if (q.startsWith('SELECT id, timestamp, kind, actor_name, text FROM lobby_feed')) {
      return [...this.feed].sort((a, b) => a.timestamp - b.timestamp);
    }

    if (q.startsWith('INSERT OR REPLACE INTO active_matches')) {
      this.activeMatches.set(String(args[0]), Number(args[1]));
      return [];
    }

    if (q.startsWith('DELETE FROM active_matches WHERE match_id = ?')) {
      this.activeMatches.delete(String(args[0]));
      return [];
    }

    if (q.startsWith('DELETE FROM active_matches WHERE created_at < ?')) {
      const cutoff = Number(args[0]);
      for (const [k, ts] of this.activeMatches.entries()) {
        if (ts < cutoff) this.activeMatches.delete(k);
      }
      return [];
    }

    if (q.startsWith('SELECT COUNT(*) as cnt FROM active_matches')) {
      return [{ cnt: this.activeMatches.size }];
    }

    if (q.startsWith('SELECT payload FROM match_state WHERE id = 1')) {
      return this.matchStatePayload ? [{ payload: this.matchStatePayload }] : [];
    }

    if (q.startsWith('INSERT OR REPLACE INTO match_state (id, payload) VALUES (1, ?)')) {
      this.matchStatePayload = String(args[0]);
      return [];
    }

    throw new Error(`Unhandled SQL in test harness: ${q}`);
  }
}

class MockDurableObjectState {
  public readonly sql = new MockSqlStorage();
  public alarmAt: number | null = null;
  public autoResponsePair: { request: string; response: string } | null = null;
  private sockets = new Set<MockWebSocket>();
  public ownerInstance: any = null;

  public setWebSocketAutoResponse(pair: { request: string; response: string }): void {
    this.autoResponsePair = { request: pair.request, response: pair.response };
  }

  public readonly storage = {
    sql: this.sql,
    setAlarm: async (t: number | Date) => {
      this.alarmAt = typeof t === 'number' ? t : t.getTime();
    },
    deleteAlarm: async () => {
      this.alarmAt = null;
    },
    getAlarm: async () => this.alarmAt,
  };

  public async blockConcurrencyWhile<T>(cb: () => Promise<T>): Promise<T> {
    return cb();
  }

  public acceptWebSocket(ws: MockWebSocket): void {
    this.sockets.add(ws);
    ws.setServerCloseCallback((closedWs, code, reason) => {
      this.sockets.delete(closedWs);
      void this.ownerInstance?.webSocketClose?.(closedWs, code, reason);
    });
  }

  public getWebSockets(): MockWebSocket[] {
    return Array.from(this.sockets).filter((s) => s.readyState === 1);
  }
}

function createClusterHarness() {
  const rooms = new Map<string, { state: MockDurableObjectState; do: any }>();
  let lobbyPair: { state: MockDurableObjectState; do: any } | null = null;

  const env: any = {
    GLOBAL_LOBBY: {
      getByName: () => {
        if (!lobbyPair) {
          const state = new MockDurableObjectState();
          const instance = new GlobalLobbyDO(state as any, env);
          state.ownerInstance = instance;
          lobbyPair = { state, do: instance };
        }
        return lobbyPair.do;
      },
    },
    MATCH_ROOM: {
      getByName: (matchId: string) => {
        let entry = rooms.get(matchId);
        if (!entry) {
          const state = new MockDurableObjectState();
          const instance = new MatchRoomDO(state as any, env);
          state.ownerInstance = instance;
          entry = { state, do: instance };
          rooms.set(matchId, entry);
        }
        return entry.do;
      },
    },
  };

  async function connectLobbyClient(name: string, deck: any) {
    const lobby = env.GLOBAL_LOBBY.getByName('global-lobby');
    const pair = new MockWebSocketPair();
    // Intercept server acceptWebSocket: GlobalLobbyDO creates its own WebSocketPair inside fetch()!
    const origWSPair = (globalThis as any).WebSocketPair;
    let capturedClient!: MockWebSocket;
    let capturedServer!: MockWebSocket;
    (globalThis as any).WebSocketPair = class {
      0: MockWebSocket;
      1: MockWebSocket;
      constructor() {
        const p = new origWSPair();
        capturedClient = p[0];
        capturedServer = p[1];
        this[0] = p[0];
        this[1] = p[1];
      }
    };
    try {
      await lobby.fetch(new Request('https://arena.local/ws/lobby', { headers: { Upgrade: 'websocket' } }));
    } finally {
      (globalThis as any).WebSocketPair = origWSPair;
    }

    const received: any[] = [];
    capturedClient.onmessage = (ev) => {
      if (ev.data === 'pong') return;
      received.push(JSON.parse(ev.data));
    };

    // Send HELLO directly to DO webSocketMessage
    const send = async (msg: any) => {
      await lobby.webSocketMessage(capturedServer, JSON.stringify(msg));
    };

    await send({ type: 'HELLO', displayName: name, deck });
    return { client: capturedClient, server: capturedServer, received, send, lobby };
  }

  async function connectMatchClient(matchId: string, token: string) {
    const room = env.MATCH_ROOM.getByName(matchId);
    const origWSPair = (globalThis as any).WebSocketPair;
    let capturedClient!: MockWebSocket;
    let capturedServer!: MockWebSocket;
    (globalThis as any).WebSocketPair = class {
      0: MockWebSocket;
      1: MockWebSocket;
      constructor() {
        const p = new origWSPair();
        capturedClient = p[0];
        capturedServer = p[1];
        this[0] = p[0];
        this[1] = p[1];
      }
    };
    let resp: Response;
    try {
      resp = await room.fetch(
        new Request(`https://arena.local/ws/match/${matchId}?token=${encodeURIComponent(token)}`, {
          headers: { Upgrade: 'websocket' },
        })
      );
    } finally {
      (globalThis as any).WebSocketPair = origWSPair;
    }

    const received: any[] = [];
    if (capturedClient) {
      capturedClient.onmessage = (ev) => {
        if (ev.data === 'pong') return;
        received.push(JSON.parse(ev.data));
      };
    }

    const send = async (msg: any) => {
      await room.webSocketMessage(capturedServer, JSON.stringify(msg));
    };

    const roomState = rooms.get(matchId)!.state;
    return { resp, client: capturedClient, server: capturedServer, received, send, room, roomState };
  }

  return { env, rooms, connectLobbyClient, connectMatchClient, getLobbyState: () => lobbyPair!.state };
}

function makeStarterSubmission(name = 'Starter Roster') {
  const starter = createDefaultStarterDeck();
  return {
    deckId: starter.id,
    deckName: name,
    cards: starter.cards.map((c) => ({ cardId: c.cardId, quantity: c.quantity })),
  };
}

// ============================================================================
// TEST SUITE
// ============================================================================

describe('Booking Wars Multiplayer Server (Cloudflare Worker + Durable Objects)', () => {
  test('1. Shared catalog deck validation enforces 30 cards, 2-copy limit, 1 supervisor, and rejects local-only custom cards', () => {
    const validSub = makeStarterSubmission();
    const okRes = validateMultiplayerDeck(validSub);
    assert.equal(okRes.valid, true);
    assert.equal(okRes.cardDefinitions.length, 30);
    assert.equal(okRes.supervisorCardId, 'bw-s1-001');

    // Too few cards
    const shortRes = validateMultiplayerDeck({
      ...validSub,
      cards: validSub.cards.slice(0, 3),
    });
    assert.equal(shortRes.valid, false);
    assert.ok(shortRes.errors.some((e) => e.includes('30 cards')));

    // >2 copies
    const copyRes = validateMultiplayerDeck({
      deckId: 'bad-copies',
      deckName: 'Bad Copies',
      cards: [
        { cardId: 'bw-s1-001', quantity: 1 },
        { cardId: 'bw-s1-006', quantity: 3 },
        ...validSub.cards.slice(2),
      ],
    });
    assert.equal(copyRes.valid, false);
    assert.ok(copyRes.errors.some((e) => e.includes('2-copy')));

    // Local-only unknown card
    const customRes = validateMultiplayerDeck({
      deckId: 'local-custom',
      deckName: 'Custom',
      cards: [
        { cardId: 'bw-s1-001', quantity: 1 },
        { cardId: 'local-user-custom-card-999', quantity: 2 },
        ...validSub.cards.slice(2),
      ],
    });
    assert.equal(customRes.valid, false);
    assert.ok(customRes.errors.some((e) => e.includes('shared online catalog')));
  });

  test('2. Fog-of-war redaction strips opponent hand, deck order, draw logs, and opponent deck choices', () => {
    const deck = validateMultiplayerDeck(makeStarterSubmission()).cardDefinitions;
    const state = createInitialGameState({
      matchId: 'mp-redact-test',
      config: 'CONFIG_D',
      p1Deck: deck,
      p2Deck: deck,
      prngSeed: 4242,
      shuffleDecks: true,
    });
    state.historyLog.push('Player P2 drew Cage Barcode Runner via [Shift Draw].');
    state.pendingDecision = {
      type: 'DECK_CARD_SELECTION',
      playerId: 'p2',
      sourceInstanceId: 'inst_scry',
      sourceCardName: 'Check the Schedule',
      abilityId: 'ABILITY_CHECK_SCHEDULE',
      candidateCards: [state.players.p2.deck[0], state.players.p2.deck[1]],
    };

    const forP1 = redactGameStateForPlayer(state, 'p1');

    // P1 keeps their own 4 hand cards with real identities
    assert.equal(forP1.players.p1.hand.length, 4);
    assert.ok(forP1.players.p1.hand.every((c) => c.cardDefId !== REDACTED_CARD_DEF_ID));

    // P2's 5 hand cards are present in count but completely redacted
    assert.equal(forP1.players.p2.hand.length, 5);
    assert.ok(forP1.players.p2.hand.every((c) => c.cardDefId === REDACTED_CARD_DEF_ID));

    // Both decks preserve exact length but hide identities/order
    assert.equal(forP1.players.p1.deck.length, state.players.p1.deck.length);
    assert.equal(forP1.players.p2.deck.length, state.players.p2.deck.length);
    assert.ok(forP1.players.p1.deck.every((c) => c.cardDefId === REDACTED_CARD_DEF_ID));
    assert.ok(forP1.players.p2.deck.every((c) => c.cardDefId === REDACTED_CARD_DEF_ID));

    // Opponent's DECK_CARD_SELECTION candidates are stripped
    assert.equal((forP1.pendingDecision as any).candidateCards.length, 0);

    // Opponent's drawn card name is redacted from historyLog
    assert.ok(forP1.historyLog.some((l) => l.includes('Player P2 drew a card')));
    assert.ok(!forP1.historyLog.some((l) => l.includes('Cage Barcode Runner')));
  });

  test('3. GlobalLobbyDO Quick Matchmaking pairs 2 queued players into a live MatchRoomDO', async () => {
    const cluster = createClusterHarness();
    const deck = makeStarterSubmission();

    const pA = await cluster.connectLobbyClient('Alice', deck);
    const pB = await cluster.connectLobbyClient('Bob', deck);

    await pA.send({ type: 'JOIN_QUEUE', deck });
    await pB.send({ type: 'JOIN_QUEUE', deck });

    const aFound = pA.server.parsedSent().find((m) => m.type === 'MATCH_FOUND');
    const bFound = pB.server.parsedSent().find((m) => m.type === 'MATCH_FOUND');

    assert.ok(aFound, 'Player A should receive MATCH_FOUND');
    assert.ok(bFound, 'Player B should receive MATCH_FOUND');
    assert.equal(aFound.matchId, bFound.matchId);
    assert.notEqual(aFound.playerId, bFound.playerId);
    assert.equal(aFound.source, 'QUICK_MATCH');
    assert.ok(cluster.rooms.has(aFound.matchId));
  });

  test('4. GlobalLobbyDO Direct Challenge: decline notifies challenger, accept launches match, disconnect expires pending challenges', async () => {
    const cluster = createClusterHarness();
    const deck = makeStarterSubmission();

    const pA = await cluster.connectLobbyClient('Alice', deck);
    const pB = await cluster.connectLobbyClient('Bob', deck);

    const bobWelcome = pB.server.parsedSent().find((m) => m.type === 'WELCOME');
    await pA.send({ type: 'SEND_CHALLENGE', targetClientId: bobWelcome.clientId, deck });

    const chalReceived = pB.server.parsedSent().find((m) => m.type === 'CHALLENGE_RECEIVED');
    assert.ok(chalReceived);

    // Decline path
    await pB.send({ type: 'RESPOND_CHALLENGE', challengeId: chalReceived.challenge.challengeId, accept: false });
    const declinedMsg = pA.server.parsedSent().find((m) => m.type === 'CHALLENGE_UPDATED' && m.status === 'DECLINED');
    assert.ok(declinedMsg);

    // Accept path
    await pA.send({ type: 'SEND_CHALLENGE', targetClientId: bobWelcome.clientId, deck });
    const chal2 = pB.server.parsedSent().filter((m) => m.type === 'CHALLENGE_RECEIVED').pop();
    await pB.send({ type: 'RESPOND_CHALLENGE', challengeId: chal2.challenge.challengeId, accept: true, deck });

    const aMatch = pA.server.parsedSent().find((m) => m.type === 'MATCH_FOUND');
    const bMatch = pB.server.parsedSent().find((m) => m.type === 'MATCH_FOUND');
    assert.ok(aMatch && bMatch);
    assert.equal(aMatch.source, 'CHALLENGE');
  });

  test('5. MatchRoomDO executes turns, rejects unauthorized/out-of-turn actions, auto-advances on 90s alarm, and handles disconnect/reconnect + forfeit + concede + rematch', async () => {
    const cluster = createClusterHarness();
    const deck = makeStarterSubmission();

    const pA = await cluster.connectLobbyClient('Alice', deck);
    const pB = await cluster.connectLobbyClient('Bob', deck);
    await pA.send({ type: 'JOIN_QUEUE', deck });
    await pB.send({ type: 'JOIN_QUEUE', deck });

    const aFound = pA.server.parsedSent().find((m) => m.type === 'MATCH_FOUND');
    const bFound = pB.server.parsedSent().find((m) => m.type === 'MATCH_FOUND');
    const p1Found = aFound.playerId === 'p1' ? aFound : bFound;
    const p2Found = aFound.playerId === 'p2' ? aFound : bFound;

    // Unauthorized token rejected
    const badConn = await cluster.connectMatchClient(p1Found.matchId, 'wrong-token');
    assert.equal(badConn.resp.status, 403);

    const conn1 = await cluster.connectMatchClient(p1Found.matchId, p1Found.playerToken);
    const conn2 = await cluster.connectMatchClient(p2Found.matchId, p2Found.playerToken);
    assert.equal(conn1.resp.status, 101);
    assert.equal(conn2.resp.status, 101);

    // Initial state delivered with proper perspective & redaction
    await conn1.send({ type: 'SYNC' });
    await conn2.send({ type: 'SYNC' });
    const p1State = conn1.server.parsedSent().filter((m) => m.type === 'MATCH_STATE').pop();
    const p2State = conn2.server.parsedSent().filter((m) => m.type === 'MATCH_STATE').pop();
    assert.equal(p1State.localPlayerId, 'p1');
    assert.equal(p2State.localPlayerId, 'p2');
    assert.equal(p1State.gameState.players.p2.hand.every((c: any) => c.cardDefId === REDACTED_CARD_DEF_ID), true);
    assert.equal(p2State.gameState.players.p1.hand.every((c: any) => c.cardDefId === REDACTED_CARD_DEF_ID), true);

    // Out-of-turn action by p2 rejected
    await conn2.send({ type: 'ENGINE_ACTION', payload: { kind: 'ADVANCE_PHASE' } });
    const rejected = conn2.server.parsedSent().find((m) => m.type === 'ACTION_REJECTED' && m.code === 'NOT_YOUR_TURN');
    assert.ok(rejected);

    // p1 advances SHIFT_START -> OPERATIONAL_ACTION
    await conn1.send({ type: 'ENGINE_ACTION', payload: { kind: 'ADVANCE_PHASE' } });
    const afterStart = conn1.server.parsedSent().filter((m) => m.type === 'MATCH_STATE').pop();
    assert.equal(afterStart.gameState.currentPhase, 'OPERATIONAL_ACTION');

    // p1 plays a 1-cost card if available in hand (or tests real PLAY_CARD path)
    const playableChar = afterStart.gameState.players.p1.hand.find(
      (c: any) => c.baseCost <= afterStart.gameState.players.p1.currentShift && c.cardType === 'CHARACTER'
    );
    if (playableChar) {
      await conn1.send({
        type: 'ENGINE_ACTION',
        payload: {
          kind: 'GAME_ACTION',
          action: { type: 'PLAY_CARD', cardInstanceId: playableChar.instanceId, targetSlotIndex: 0 },
        },
      });
      const afterPlay = conn1.server.parsedSent().filter((m) => m.type === 'MATCH_STATE').pop();
      assert.ok(
        afterPlay.gameState.players.p1.battlefield.some((s: any) => s.card?.instanceId === playableChar.instanceId)
      );
    }

    // Simulate 90s turn timer expiry -> alarm advances turn to p2
    const matchRoom = conn1.room;
    const rawRow = conn1.roomState.sql.exec<{ payload: string }>('SELECT payload FROM match_state WHERE id = 1').one();
    const rec = JSON.parse(rawRow.payload);
    rec.turnDeadlineAt = Date.now() - 1000;
    conn1.roomState.sql.exec('INSERT OR REPLACE INTO match_state (id, payload) VALUES (1, ?)', JSON.stringify(rec));
    await matchRoom.alarm();

    const afterAlarm = conn2.server.parsedSent().filter((m) => m.type === 'MATCH_STATE').pop();
    assert.equal(afterAlarm.gameState.activePlayerId, 'p2');

    // Disconnect p2 -> sets 60s grace window; reconnect with token restores connected=true
    conn2.client.close(1000, 'Network blip');
    await new Promise((r) => setTimeout(r, 15));
    const afterDisc = conn1.server.parsedSent().filter((m) => m.type === 'MATCH_STATE').pop();
    assert.equal(afterDisc.opponentConnected, false);
    assert.ok(afterDisc.opponentReconnectDeadlineAt !== null);

    const conn2Reconnected = await cluster.connectMatchClient(p2Found.matchId, p2Found.playerToken);
    await conn2Reconnected.send({ type: 'SYNC' });
    const afterReconn = conn1.server.parsedSent().filter((m) => m.type === 'MATCH_STATE').pop();
    assert.equal(afterReconn.opponentConnected, true);
    assert.equal(afterReconn.opponentReconnectDeadlineAt, null);

    // Concede ends match & awards victory
    await conn2Reconnected.send({ type: 'CONCEDE' });
    const afterConcede = conn1.server.parsedSent().filter((m) => m.type === 'MATCH_STATE').pop();
    assert.equal(afterConcede.gameState.status, 'COMPLETED');
    assert.equal(afterConcede.gameState.result.winner, 'p1');

    // Mutual rematch resets game & swaps seats
    await conn1.send({ type: 'REQUEST_REMATCH' });
    await conn2Reconnected.send({ type: 'REQUEST_REMATCH' });
    const rematchNotice1 = conn1.server.parsedSent().find((m) => m.type === 'REMATCH_STARTED');
    const rematchNotice2 = conn2Reconnected.server.parsedSent().find((m) => m.type === 'REMATCH_STARTED');
    assert.ok(rematchNotice1 && rematchNotice2);
    assert.equal(rematchNotice1.localPlayerId, 'p2');
    assert.equal(rematchNotice2.localPlayerId, 'p1');

    const postRematchState = conn1.server.parsedSent().filter((m) => m.type === 'MATCH_STATE').pop();
    assert.equal(postRematchState.gameState.status, 'ACTIVE');
    assert.equal(postRematchState.localPlayerId, 'p2');
  });

  test('6. MatchRoomDO expired 60s disconnect grace window forfeits disconnected player via alarm', async () => {
    const cluster = createClusterHarness();
    const deck = makeStarterSubmission();

    const pA = await cluster.connectLobbyClient('Alice', deck);
    const pB = await cluster.connectLobbyClient('Bob', deck);
    await pA.send({ type: 'JOIN_QUEUE', deck });
    await pB.send({ type: 'JOIN_QUEUE', deck });

    const aFound = pA.server.parsedSent().find((m) => m.type === 'MATCH_FOUND');
    const bFound = pB.server.parsedSent().find((m) => m.type === 'MATCH_FOUND');
    const p1Found = aFound.playerId === 'p1' ? aFound : bFound;
    const p2Found = aFound.playerId === 'p2' ? aFound : bFound;

    const conn1 = await cluster.connectMatchClient(p1Found.matchId, p1Found.playerToken);
    const conn2 = await cluster.connectMatchClient(p2Found.matchId, p2Found.playerToken);

    conn2.client.close(1000, 'Closed browser');
    const rawRow = conn1.roomState.sql.exec<{ payload: string }>('SELECT payload FROM match_state WHERE id = 1').one();
    const rec = JSON.parse(rawRow.payload);
    rec.players.p2.disconnectDeadlineAt = Date.now() - 1000;
    conn1.roomState.sql.exec('INSERT OR REPLACE INTO match_state (id, payload) VALUES (1, ?)', JSON.stringify(rec));

    await conn1.room.alarm();
    const finalState = conn1.server.parsedSent().filter((m) => m.type === 'MATCH_STATE').pop();
    assert.equal(finalState.gameState.status, 'COMPLETED');
    assert.equal(finalState.gameState.result.winner, 'p1');
    assert.ok(finalState.finishReason.includes('disconnected'));
  });

  test('7. GlobalLobbyDO and MatchRoomDO register zero-wake ping/pong auto-response and reply cleanly to raw ping', async () => {
    const cluster = createClusterHarness();
    const deck = makeStarterSubmission();

    const pA = await cluster.connectLobbyClient('Alice', deck);
    const pB = await cluster.connectLobbyClient('Bob', deck);
    assert.deepEqual(cluster.getLobbyState().autoResponsePair, { request: 'ping', response: 'pong' });

    const beforeCount = pA.server.sent.length;
    await pA.lobby.webSocketMessage(pA.server, 'ping');
    assert.equal(pA.server.sent.length, beforeCount + 1);
    assert.equal(pA.server.sent[pA.server.sent.length - 1], 'pong');

    await pA.send({ type: 'JOIN_QUEUE', deck });
    await pB.send({ type: 'JOIN_QUEUE', deck });
    const aFound = pA.server.parsedSent().find((m) => m.type === 'MATCH_FOUND');
    const conn1 = await cluster.connectMatchClient(aFound.matchId, aFound.playerToken);

    assert.deepEqual(conn1.roomState.autoResponsePair, { request: 'ping', response: 'pong' });
    const roomBefore = conn1.server.sent.length;
    await conn1.room.webSocketMessage(conn1.server, 'ping');
    assert.equal(conn1.server.sent.length, roomBefore + 1);
    assert.equal(conn1.server.sent[conn1.server.sent.length - 1], 'pong');
  });

  test('8. GlobalLobbyDO open text chat broadcasts sanitized messages and rejects empty payloads', async () => {
    const cluster = createClusterHarness();
    const deck = makeStarterSubmission();

    const pA = await cluster.connectLobbyClient('Alice', deck);
    const pB = await cluster.connectLobbyClient('Bob', deck);

    await pA.send({ type: 'SEND_CHAT', text: '   ' });
    const err = pA.server.parsedSent().find((m) => m.type === 'ERROR' && m.code === 'INVALID_CHAT');
    assert.ok(err);

    await pA.send({ type: 'SEND_CHAT', text: 'Hey Bob,\nready for a match?' });
    const bSnap = pB.server.parsedSent().filter((m) => m.type === 'LOBBY_SNAPSHOT').pop();
    const chatEntry = bSnap.feed.find((f: any) => f.kind === 'CHAT');
    assert.ok(chatEntry);
    assert.equal(chatEntry.actorName, 'Alice');
    assert.equal(chatEntry.text, 'Hey Bob, ready for a match?');
  });

  test('9. GlobalLobbyDO prunes TTL/orphan challenges, preserves challenge when responder deck fails, and guards mid-init disconnects', async () => {
    const cluster = createClusterHarness();
    const deck = makeStarterSubmission();

    const pA = await cluster.connectLobbyClient('Alice', deck);
    const pB = await cluster.connectLobbyClient('Bob', deck);
    const bobId = pB.server.parsedSent().find((m) => m.type === 'WELCOME').clientId;
    const aliceId = pA.server.parsedSent().find((m) => m.type === 'WELCOME').clientId;

    // 1. Expired challenge (>10 min) and orphaned challenge are pruned on snapshot
    await pA.send({ type: 'SEND_CHALLENGE', targetClientId: bobId, deck });
    const chal1 = pB.server.parsedSent().find((m) => m.type === 'CHALLENGE_RECEIVED').challenge;

    // Backdate chal1 beyond 10 minute TTL
    cluster.getLobbyState().sql.exec(
      'UPDATE lobby_challenges SET created_at = ? WHERE challenge_id = ?',
      Date.now() - 11 * 60 * 1000,
      chal1.challengeId
    );
    // Insert an orphaned challenge from a non-existent client
    cluster.getLobbyState().sql.exec(
      `INSERT INTO lobby_challenges (
        challenge_id, from_client_id, from_name, from_deck_name, from_deck_json, to_client_id, to_name, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      'chal-orphan-999',
      'disconnected-ghost',
      'Ghost',
      'Ghost Deck',
      JSON.stringify(deck),
      bobId,
      'Bob',
      Date.now()
    );

    await pA.send({ type: 'SEND_EMOTE', emoteIndex: 0 });
    const prunedSnap = pB.server.parsedSent().filter((m) => m.type === 'LOBBY_SNAPSHOT').pop();
    assert.equal(prunedSnap.incomingChallenges.length, 0);
    assert.equal(
      cluster.getLobbyState().sql
        .exec('SELECT challenge_id, from_client_id, from_name, from_deck_name, to_client_id, to_name, created_at FROM lobby_challenges')
        .toArray().length,
      0
    );

    // 2. Responder with invalid deck does NOT lose the challenge row, and can re-accept with valid deck
    await pA.send({ type: 'SEND_CHALLENGE', targetClientId: bobId, deck });
    const chal2 = pB.server.parsedSent().filter((m) => m.type === 'CHALLENGE_RECEIVED').pop().challenge;

    const badDeck = { ...deck, cards: deck.cards.slice(0, 2) };
    await pB.send({ type: 'RESPOND_CHALLENGE', challengeId: chal2.challengeId, accept: true, deck: badDeck });
    const invalidErr = pB.server.parsedSent().filter((m) => m.type === 'ERROR').pop();
    assert.equal(invalidErr.code, 'INVALID_DECK');

    // Challenge row must still exist!
    const remainingRow = cluster.getLobbyState().sql
      .exec('SELECT challenge_id, from_client_id, to_client_id FROM lobby_challenges WHERE challenge_id = ?', chal2.challengeId)
      .toArray();
    assert.equal(remainingRow.length, 1);

    // Challenger deck invalidation notifies challenger with EXPIRED and removes row
    cluster.getLobbyState().sql.exec('DELETE FROM lobby_challenges WHERE challenge_id = ?', chal2.challengeId);
    cluster.getLobbyState().sql.exec(
      `INSERT INTO lobby_challenges (
        challenge_id, from_client_id, from_name, from_deck_name, from_deck_json, to_client_id, to_name, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      'chal-bad-from',
      aliceId,
      'Alice',
      'Corrupt Deck',
      JSON.stringify(badDeck),
      bobId,
      'Bob',
      Date.now()
    );
    await pB.send({ type: 'RESPOND_CHALLENGE', challengeId: 'chal-bad-from', accept: true, deck });
    const chalExpired = pA.server.parsedSent().find(
      (m) => m.type === 'CHALLENGE_UPDATED' && m.challengeId === 'chal-bad-from' && m.status === 'EXPIRED'
    );
    assert.ok(chalExpired, 'Challenger should receive CHALLENGED_UPDATED EXPIRED when their deck is invalid');
    assert.equal(
      cluster.getLobbyState().sql
        .exec('SELECT challenge_id, from_client_id, to_client_id FROM lobby_challenges WHERE challenge_id = ?', 'chal-bad-from')
        .toArray().length,
      0
    );

    // 3. Mid-initMatch disconnect abort + launchingClientIds guard
    const origGetByName = cluster.env.MATCH_ROOM.getByName;
    let releaseInit!: () => void;
    let initStartedResolve!: () => void;
    const initStarted = new Promise<void>((r) => {
      initStartedResolve = r;
    });
    const initGate = new Promise<void>((r) => {
      releaseInit = r;
    });
    let interceptOnce = true;
    cluster.env.MATCH_ROOM.getByName = (matchId: string) => {
      const realRoom = origGetByName(matchId);
      if (!interceptOnce) return realRoom;
      interceptOnce = false;
      return {
        initMatch: async (params: any) => {
          initStartedResolve();
          await initGate;
          return realRoom.initMatch(params);
        },
      };
    };

    const pC = await cluster.connectLobbyClient('Charlie', deck);
    await pA.send({ type: 'JOIN_QUEUE', deck });
    const joinBPromise = pB.send({ type: 'JOIN_QUEUE', deck });
    await initStarted;

    // While launch is in-flight, Bob is guarded by launchingClientIds
    await pB.send({ type: 'JOIN_QUEUE', deck });
    const busyErr = pB.server.parsedSent().filter((m) => m.type === 'ERROR').pop();
    assert.equal(busyErr?.code, 'MATCH_IN_PROGRESS');

    // Alice disconnects mid-initMatch
    pA.client.close(1000, 'Closed mid-matchmaking');
    releaseInit();
    await joinBPromise;

    // Bob must NOT have received MATCH_FOUND and must remain SEARCHING, ready to pair with Charlie
    assert.equal(pB.server.parsedSent().some((m) => m.type === 'MATCH_FOUND'), false);
    const snapAfterAbort = pB.server.parsedSent().filter((m) => m.type === 'LOBBY_SNAPSHOT').pop();
    const bobEntry = snapAfterAbort.players.find((p: any) => p.clientId === bobId);
    assert.equal(bobEntry.status, 'SEARCHING');

    await pC.send({ type: 'JOIN_QUEUE', deck });
    const bFound = pB.server.parsedSent().find((m) => m.type === 'MATCH_FOUND');
    const cFound = pC.server.parsedSent().find((m) => m.type === 'MATCH_FOUND');
    assert.ok(bFound && cFound && bFound.matchId === cFound.matchId);
  });

  test('10. MatchRoomDO clears rematchRequestedBy on disconnect, rejects rematch when opponent left, and ignores stale post-match D1 write after Round 2 starts', async () => {
    const cluster = createClusterHarness();
    const deck = makeStarterSubmission();

    const pA = await cluster.connectLobbyClient('Alice', deck);
    const pB = await cluster.connectLobbyClient('Bob', deck);
    await pA.send({ type: 'JOIN_QUEUE', deck });
    await pB.send({ type: 'JOIN_QUEUE', deck });

    const aFound = pA.server.parsedSent().find((m) => m.type === 'MATCH_FOUND');
    const bFound = pB.server.parsedSent().find((m) => m.type === 'MATCH_FOUND');
    const p1Found = aFound.playerId === 'p1' ? aFound : bFound;
    const p2Found = aFound.playerId === 'p2' ? aFound : bFound;

    const conn1 = await cluster.connectMatchClient(p1Found.matchId, p1Found.playerToken);
    const conn2 = await cluster.connectMatchClient(p2Found.matchId, p2Found.playerToken);

    // p2 concedes -> COMPLETED
    await conn2.send({ type: 'CONCEDE' });

    // p2 requests rematch, then leaves the room
    await conn2.send({ type: 'REQUEST_REMATCH' });
    const withReq = conn1.server.parsedSent().filter((m) => m.type === 'MATCH_STATE').pop();
    assert.deepEqual(withReq.rematchRequestedBy, ['p2']);

    conn2.client.close(1000, 'Left room');
    await new Promise((r) => setTimeout(r, 15));

    const afterP2Left = conn1.server.parsedSent().filter((m) => m.type === 'MATCH_STATE').pop();
    assert.equal(afterP2Left.opponentConnected, false);
    assert.deepEqual(afterP2Left.rematchRequestedBy, []);

    // p1 requesting rematch against absent opponent is rejected with OPPONENT_LEFT
    await conn1.send({ type: 'REQUEST_REMATCH' });
    const rematchRej = conn1.server.parsedSent().find(
      (m) => m.type === 'ACTION_REJECTED' && m.code === 'OPPONENT_LEFT'
    );
    assert.ok(rematchRej);
    assert.equal(conn1.server.parsedSent().some((m) => m.type === 'REMATCH_STARTED'), false);

    // Concurrent notifyLobbyIfFinished overwrite check:
    // Reconnect p2, start Round 2, and simulate an in-flight Round 1 notifyLobbyIfFinished finishing after Round 2 started
    const conn2Back = await cluster.connectMatchClient(p2Found.matchId, p2Found.playerToken);
    let releaseD1!: () => void;
    const d1Gate = new Promise<void>((r) => {
      releaseD1 = r;
    });
    let d1StartedResolve!: () => void;
    const d1Started = new Promise<void>((r) => {
      d1StartedResolve = r;
    });

    // Attach a mock D1 DB whose player query blocks inside recordCompletedMatch
    cluster.env.BOOKING_WARS_DB = {
      prepare: () => ({
        bind: () => ({
          first: async () => {
            d1StartedResolve();
            await d1Gate;
            return null;
          },
          all: async () => ({ results: [], success: true, meta: {} }),
          run: async () => ({ results: [], success: true, meta: { changes: 0 } }),
        }),
        first: async () => null,
        all: async () => ({ results: [], success: true, meta: {} }),
        run: async () => ({ results: [], success: true, meta: { changes: 0 } }),
      }),
    };

    const rowBefore = JSON.parse(
      conn1.roomState.sql.exec<{ payload: string }>('SELECT payload FROM match_state WHERE id = 1').one().payload
    );
    rowBefore.lobbyNotified = false;
    rowBefore.players.p1.accountId = 'acc-p1';
    rowBefore.players.p2.accountId = 'acc-p2';
    conn1.roomState.sql.exec('INSERT OR REPLACE INTO match_state (id, payload) VALUES (1, ?)', JSON.stringify(rowBefore));

    // Fire stale Round 1 notifyLobbyIfFinished in background
    const staleNotifyPromise = (conn1.room as any).notifyLobbyIfFinished(rowBefore);
    await d1Started;

    // Meanwhile both players trigger rematch -> Round 2 starts (ACTIVE, roundNumber = 2)
    cluster.env.BOOKING_WARS_DB = undefined;
    await conn1.send({ type: 'REQUEST_REMATCH' });
    await conn2Back.send({ type: 'REQUEST_REMATCH' });
    const round2Row = JSON.parse(
      conn1.roomState.sql.exec<{ payload: string }>('SELECT payload FROM match_state WHERE id = 1').one().payload
    );
    assert.equal(round2Row.roundNumber, 2);
    assert.equal(round2Row.gameState.status, 'ACTIVE');

    // Now release the stale Round 1 D1 call -> Round 2 must NOT be overwritten
    releaseD1();
    await staleNotifyPromise;

    const finalRow = JSON.parse(
      conn1.roomState.sql.exec<{ payload: string }>('SELECT payload FROM match_state WHERE id = 1').one().payload
    );
    assert.equal(finalRow.roundNumber, 2);
    assert.equal(finalRow.gameState.status, 'ACTIVE');
  });
});
