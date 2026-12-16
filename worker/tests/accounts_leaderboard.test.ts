/**
 * BOOKING WARS — D1 Accounts, Auth, Cloud Saves, Leaderboard, Match Records,
 * Lobby Duplicate-Name Eviction, and In-Match Quick Emotes Behavioral Test Suite.
 */

import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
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

const workerDefault = (await import('../src/index.js')).default;
const { GlobalLobbyDO } = await import('../src/GlobalLobbyDO.js');
const { MatchRoomDO } = await import('../src/MatchRoomDO.js');
const {
  normalizeGameTag,
  validateFourDigitPin,
  recordCompletedMatch,
  getLeaderboard,
  extractSaveTelemetrySummary,
  recordPlayerSession,
  verifyAdminKey,
} = await import('../src/d1AccountService.js');
const {
  IN_MATCH_QUICK_EMOTES,
  MATCH_EMOTE_COOLDOWN_MS,
  TOP_FIVE_LEADERBOARD_BADGES,
} = await import('../src/protocol.js');
const { createDefaultStarterDeck } = await import('../../src/ui/archive/savedDeckService.js');

const __dirname = dirname(fileURLToPath(import.meta.url));
const MIGRATION_SQL = readFileSync(
  resolve(__dirname, '../migrations/0001_accounts_saves_leaderboard.sql'),
  'utf8'
);
const MIGRATION_002_SQL = readFileSync(
  resolve(__dirname, '../migrations/0002_player_telemetry.sql'),
  'utf8'
);
const MIGRATION_003_SQL = readFileSync(
  resolve(__dirname, '../migrations/0003_live_cards_and_packs.sql'),
  'utf8'
);
const MIGRATION_004_SQL = readFileSync(
  resolve(__dirname, '../migrations/0004_shift_tokens_and_unlocks.sql'),
  'utf8'
);

// ============================================================================
// FAITHFUL IN-MEMORY D1 SHIM BACKED BY node:sqlite
// ============================================================================

class SqliteD1Shim {
  public readonly sqlite: DatabaseSync;

  constructor() {
    this.sqlite = new DatabaseSync(':memory:');
    this.sqlite.exec('PRAGMA foreign_keys = ON;');
    this.sqlite.exec(MIGRATION_SQL);
    this.sqlite.exec(MIGRATION_002_SQL);
    this.sqlite.exec(MIGRATION_003_SQL);
    this.sqlite.exec(MIGRATION_004_SQL);
  }

  prepare(query: string): D1PreparedStatement {
    return new SqliteD1PreparedStatement(this.sqlite, query, []);
  }

  async batch<T = unknown>(statements: D1PreparedStatement[]): Promise<D1Result<T>[]> {
    const results: D1Result<T>[] = [];
    for (const stmt of statements) {
      results.push(await stmt.all<T>());
    }
    return results;
  }

  async exec(query: string): Promise<D1ExecResult> {
    const started = Date.now();
    this.sqlite.exec(query);
    return { count: 1, duration: Date.now() - started };
  }
}

class SqliteD1PreparedStatement implements D1PreparedStatement {
  private readonly sqlite: DatabaseSync;
  private readonly query: string;
  private readonly bindings: unknown[];

  constructor(sqlite: DatabaseSync, query: string, bindings: unknown[]) {
    this.sqlite = sqlite;
    this.query = query;
    this.bindings = bindings;
  }

  bind(...values: unknown[]): D1PreparedStatement {
    const normalized = values.map((v) => (v === undefined ? null : v));
    return new SqliteD1PreparedStatement(this.sqlite, this.query, normalized);
  }

  async first<T = unknown>(colName?: string): Promise<T | null> {
    const stmt = this.sqlite.prepare(this.query);
    const row = stmt.get(...(this.bindings as any[])) as Record<string, unknown> | undefined;
    if (!row) return null;
    if (colName) {
      return (row[colName] as T) ?? null;
    }
    return row as T;
  }

  async run<T = Record<string, unknown>>(): Promise<D1Result<T>> {
    const stmt = this.sqlite.prepare(this.query);
    const info = stmt.run(...(this.bindings as any[]));
    return {
      results: [],
      success: true,
      meta: {
        changes: Number(info.changes ?? 0),
        last_row_id: Number(info.lastInsertRowid ?? 0),
        changed_db: Number(info.changes ?? 0) > 0,
      },
    };
  }

  async all<T = Record<string, unknown>>(): Promise<D1Result<T>> {
    const stmt = this.sqlite.prepare(this.query);
    const rows = stmt.all(...(this.bindings as any[])) as T[];
    return {
      results: rows,
      success: true,
      meta: {
        rows_read: rows.length,
      },
    };
  }

  async raw<T = unknown[]>(): Promise<T[]> {
    const rows = (await this.all<Record<string, unknown>>()).results;
    return rows.map((r) => Object.values(r)) as T[];
  }
}

// ============================================================================
// WEBSOCKET & DURABLE OBJECT HARNESS
// ============================================================================

class MockWebSocket {
  public readyState = 1;
  public sent: string[] = [];
  private attachment: unknown = null;
  private peer: MockWebSocket | null = null;
  private ownerCloseHandler: ((ws: MockWebSocket, code: number, reason: string) => void) | null = null;
  public onclose: ((ev: { code: number; reason: string }) => void) | null = null;
  public onmessage: ((ev: { data: string }) => void) | null = null;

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
  constructor(public readonly request: string, public readonly response: string) {}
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

class DoSqliteStorage {
  private sqlite = new DatabaseSync(':memory:');
  public exec<T = Record<string, unknown>>(query: string, ...bindings: unknown[]): SqlStorageCursor<T> {
    const q = query.trim();
    if (/^(CREATE|DELETE|INSERT|UPDATE)/i.test(q) && !/RETURNING/i.test(q)) {
      if (bindings.length === 0 && q.includes(';')) {
        this.sqlite.exec(q);
        return { toArray: () => [], one: () => undefined as any, rowsRead: 0, rowsWritten: 0 } as any;
      }
      const info = this.sqlite.prepare(q).run(...(bindings.map((b) => (b === undefined ? null : b)) as any[]));
      return {
        toArray: () => [],
        one: () => undefined as any,
        rowsRead: 0,
        rowsWritten: Number(info.changes ?? 0),
      } as any;
    }
    const rows = this.sqlite
      .prepare(q)
      .all(...(bindings.map((b) => (b === undefined ? null : b)) as any[])) as T[];
    return {
      toArray: () => rows,
      one: () => rows[0],
      rowsRead: rows.length,
      rowsWritten: 0,
      [Symbol.iterator]: () => rows[Symbol.iterator](),
    };
  }
}

class MockDurableObjectState {
  public readonly sql = new DoSqliteStorage();
  public alarmAt: number | null = null;
  private sockets = new Set<MockWebSocket>();
  public ownerInstance: any = null;
  private waitUntilPromises: Promise<unknown>[] = [];

  public setWebSocketAutoResponse(): void {}

  public waitUntil(promise: Promise<unknown>): void {
    this.waitUntilPromises.push(promise);
  }

  public async flushWaitUntil(): Promise<void> {
    while (this.waitUntilPromises.length > 0) {
      const batch = this.waitUntilPromises.splice(0, this.waitUntilPromises.length);
      await Promise.all(batch);
    }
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

function createFullHarness(opts?: { adminDashboardKey?: string | undefined }) {
  const db = new SqliteD1Shim();
  const rooms = new Map<string, { state: MockDurableObjectState; do: any }>();
  let lobbyPair: { state: MockDurableObjectState; do: any } | null = null;

  const env: any = {
    BOOKING_WARS_DB: db,
    ADMIN_DASHBOARD_KEY:
      opts && 'adminDashboardKey' in opts ? opts.adminDashboardKey : 'test-admin-secret-2026',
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

  async function api(path: string, init: RequestInit = {}) {
    const req = new Request(`https://arena.local${path}`, init);
    const res = await workerDefault.fetch(req, env);
    const json = res.status === 204 ? null : await res.json();
    return { status: res.status, headers: res.headers, json };
  }

  async function connectLobbyClient(opts: { displayName: string; deck: any; sessionToken?: string }) {
    const lobby = env.GLOBAL_LOBBY.getByName('global-lobby');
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

    const send = async (msg: any) => {
      await lobby.webSocketMessage(capturedServer, JSON.stringify(msg));
    };

    await send({
      type: 'HELLO',
      displayName: opts.displayName,
      deck: opts.deck,
      ...(opts.sessionToken ? { sessionToken: opts.sessionToken } : {}),
    });
    return { client: capturedClient, server: capturedServer, send, lobby };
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

    const send = async (msg: any) => {
      await room.webSocketMessage(capturedServer, JSON.stringify(msg));
    };
    return { resp, client: capturedClient, server: capturedServer, send, room, roomState: rooms.get(matchId)!.state };
  }

  return { db, env, rooms, api, connectLobbyClient, connectMatchClient, getLobbyState: () => lobbyPair!.state };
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

describe('Booking Wars D1 Accounts, Leaderboard, Lobby Dedupe & Match Emotes', () => {
  test('1. Tag normalization, 4-digit PIN rules, CORS, and 503 when D1 unbound', async () => {
    assert.deepEqual(normalizeGameTag('  Top   Vic  '), {
      valid: true,
      displayTag: 'Top Vic',
      tagNormalized: 'top vic',
    });
    assert.equal(normalizeGameTag('ab').valid, false);
    assert.equal(normalizeGameTag('1234567890123456789').valid, false);
    assert.equal(normalizeGameTag('Bad@Tag!').valid, false);

    assert.equal(validateFourDigitPin('0429'), true);
    assert.equal(validateFourDigitPin('123'), false);
    assert.equal(validateFourDigitPin('12345'), false);
    assert.equal(validateFourDigitPin('12ab'), false);

    // CORS preflight
    const optRes = await workerDefault.fetch(
      new Request('https://arena.local/api/auth/login', { method: 'OPTIONS' }),
      {} as any
    );
    assert.equal(optRes.status, 204);
    assert.ok(optRes.headers.get('Access-Control-Allow-Headers')?.includes('Authorization'));
    assert.ok(optRes.headers.get('Access-Control-Allow-Methods')?.includes('PUT'));

    // Unbound D1 returns 503
    const unboundRes = await workerDefault.fetch(
      new Request('https://arena.local/api/leaderboard'),
      {} as any
    );
    assert.equal(unboundRes.status, 503);
  });

  test('2. Register, case-insensitive tag uniqueness, PBKDF2 non-plaintext storage, and session lifecycle', async () => {
    const h = createFullHarness();

    const preCheck = await h.api('/api/auth/check-tag?tag=Top%20Vic');
    assert.equal(preCheck.status, 200);
    assert.equal(preCheck.json.valid, true);
    assert.equal(preCheck.json.available, true);

    // Bad PIN rejected
    const badPin = await h.api('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ displayTag: 'Top Vic', pin: '12a4' }),
    });
    assert.equal(badPin.status, 400);
    assert.equal(badPin.json.code, 'INVALID_PIN');

    const initialSave = {
      schemaVersion: 1,
      updatedAt: 1700000000000,
      storyProgressRaw: '{"chapter":2}',
      savedDecksRaw: '[]',
      secretCardsRaw: null,
      settingsRaw: '{"sound":true}',
      openingIntroSeenRaw: '1',
      selectedMpDeckId: 'deck-starter',
    };

    const reg = await h.api('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ displayTag: '  Top   Vic  ', pin: '4821', initialSave }),
    });
    assert.equal(reg.status, 201);
    assert.equal(reg.json.ok, true);
    assert.equal(reg.json.profile.displayTag, 'Top Vic');
    assert.match(reg.json.recoveryCode, /^BW-[A-Z0-9]{4}-[A-Z0-9]{4}$/);
    assert.equal(reg.json.saveSynced, true);
    assert.equal(reg.json.rank, 1);
    assert.equal(reg.json.topBadge, 'Top Trick Vic');

    // Verify PIN and session token are NOT stored in plaintext in D1
    const rawPlayer = h.db.sqlite
      .prepare('SELECT pin_hash, pin_salt, recovery_hash FROM players WHERE player_id = ?')
      .get(reg.json.profile.playerId) as any;
    assert.notEqual(rawPlayer.pin_hash, '4821');
    assert.equal(rawPlayer.pin_salt.length, 32);
    assert.ok(!String(rawPlayer.pin_hash).includes('4821'));
    assert.ok(!String(rawPlayer.recovery_hash).includes(reg.json.recoveryCode));

    const rawSession = h.db.sqlite
      .prepare('SELECT token_hash FROM sessions WHERE player_id = ?')
      .get(reg.json.profile.playerId) as any;
    assert.notEqual(rawSession.token_hash, reg.json.sessionToken);

    // Duplicate tag (case-insensitive) fails with 409
    const postCheck = await h.api('/api/auth/check-tag?tag=top%20vic');
    assert.equal(postCheck.json.available, false);

    const dup = await h.api('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ displayTag: 'TOP VIC', pin: '9999' }),
    });
    assert.equal(dup.status, 409);
    assert.equal(dup.json.code, 'TAG_TAKEN');

    // /api/auth/me works with Bearer token, fails after logout
    const meOk = await h.api('/api/auth/me', {
      headers: { Authorization: `Bearer ${reg.json.sessionToken}` },
    });
    assert.equal(meOk.status, 200);
    assert.equal(meOk.json.profile.displayTag, 'Top Vic');

    await h.api('/api/auth/logout', {
      method: 'POST',
      headers: { Authorization: `Bearer ${reg.json.sessionToken}` },
    });
    const meAfterLogout = await h.api('/api/auth/me', {
      headers: { Authorization: `Bearer ${reg.json.sessionToken}` },
    });
    assert.equal(meAfterLogout.status, 401);
  });

  test('3. Brute-force 5-attempt lockout (429) and Recovery Code PIN reset + code rotation', async () => {
    const h = createFullHarness();

    const reg = await h.api('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ displayTag: 'HamsPlayer', pin: '1357' }),
    });
    const oldRecoveryCode = reg.json.recoveryCode;
    const oldToken = reg.json.sessionToken;

    // 5 failed attempts -> 401 each, 5th locks for 15 minutes
    for (let i = 0; i < 5; i++) {
      const fail = await h.api('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ displayTag: 'hamsplayer', pin: '0000' }),
      });
      assert.equal(fail.status, 401);
    }

    // 6th attempt even with CORRECT PIN is blocked with 429
    const locked = await h.api('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ displayTag: 'HamsPlayer', pin: '1357' }),
    });
    assert.equal(locked.status, 429);
    assert.equal(locked.json.code, 'ACCOUNT_LOCKED');
    assert.ok(locked.json.retryAfterSec > 0);

    // Recover PIN with recoveryCode -> rotates recoveryCode, clears lockout, revokes old session
    const rec = await h.api('/api/auth/recover', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        displayTag: 'HamsPlayer',
        recoveryCode: oldRecoveryCode,
        newPin: '2468',
      }),
    });
    assert.equal(rec.status, 200);
    assert.equal(rec.json.ok, true);
    assert.notEqual(rec.json.recoveryCode, oldRecoveryCode);

    // Old session revoked
    const oldMe = await h.api('/api/auth/me', {
      headers: { Authorization: `Bearer ${oldToken}` },
    });
    assert.equal(oldMe.status, 401);

    // Old recovery code no longer works
    const reuseRecovery = await h.api('/api/auth/recover', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        displayTag: 'HamsPlayer',
        recoveryCode: oldRecoveryCode,
        newPin: '1111',
      }),
    });
    assert.equal(reuseRecovery.status, 401);

    // Login with new PIN works immediately
    const loginNew = await h.api('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ displayTag: 'HamsPlayer', pin: '2468' }),
    });
    assert.equal(loginNew.status, 200);
    assert.equal(loginNew.json.ok, true);
  });

  test('4. Cloud save roundtrip and 256 KB size enforcement', async () => {
    const h = createFullHarness();
    const reg = await h.api('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ displayTag: 'CloudSaver', pin: '2222' }),
    });
    const token = reg.json.sessionToken;

    const emptyGet = await h.api('/api/save', {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(emptyGet.status, 200);
    assert.equal(emptyGet.json.save, null);

    const envelope = {
      schemaVersion: 1,
      updatedAt: 1700000123456,
      storyProgressRaw: '{"cleared":["act1"]}',
      savedDecksRaw: '[{"id":"d1"}]',
      secretCardsRaw: '["bw-sec-01"]',
      settingsRaw: '{"sfx":0.8}',
      openingIntroSeenRaw: 'true',
      selectedMpDeckId: 'd1',
    };

    const putRes = await h.api('/api/save', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(envelope),
    });
    assert.equal(putRes.status, 200);
    assert.equal(putRes.json.ok, true);
    assert.ok(typeof putRes.json.updatedAt === 'number');

    const getRes = await h.api('/api/save', {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(getRes.status, 200);
    assert.deepEqual(getRes.json.save, envelope);

    // Oversized payload (> 262_144 bytes) rejected with 413
    const tooBig = await h.api('/api/save', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        ...envelope,
        savedDecksRaw: 'x'.repeat(270_000),
      }),
    });
    assert.equal(tooBig.status, 413);
  });

  test('5. Elo K=24 floor 100, streaks, idempotency, unlinked guest, exact Top 5 badges & slot high scores', async () => {
    const h = createFullHarness();
    const players: Array<{ id: string; tag: string; token: string }> = [];

    for (let i = 1; i <= 6; i++) {
      const reg = await h.api('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ displayTag: `Player_${i}`, pin: `100${i}` }),
      });
      players.push({ id: reg.json.profile.playerId, tag: reg.json.profile.displayTag, token: reg.json.sessionToken });
    }

    // Equal 1000 vs 1000: K=24 -> +12 / -12
    const m1 = await recordCompletedMatch(h.db as any, {
      matchId: 'mp-elo-1',
      p1: { accountId: players[0].id, name: players[0].tag, supervisorId: 'bw-s1-001' },
      p2: { accountId: players[1].id, name: players[1].tag, supervisorId: 'bw-s1-002' },
      winner: 'p1',
      finishReason: 'Shift Target Reached',
      turns: 7,
    });
    assert.ok(m1 && m1.p1 && m1.p2);
    assert.equal(m1.p1.ratingBefore, 1000);
    assert.equal(m1.p1.ratingAfter, 1012);
    assert.equal(m1.p1.ratingDelta, 12);
    assert.equal(m1.p1.currentStreak, 1);
    assert.equal(m1.p2.ratingAfter, 988);
    assert.equal(m1.p2.ratingDelta, -12);
    assert.equal(m1.p2.currentStreak, 0);

    // Idempotency: calling again with same matchId returns null and does not double-count
    const m1Dup = await recordCompletedMatch(h.db as any, {
      matchId: 'mp-elo-1',
      p1: { accountId: players[0].id, name: players[0].tag },
      p2: { accountId: players[1].id, name: players[1].tag },
      winner: 'p1',
      finishReason: 'Shift Target Reached',
      turns: 7,
    });
    assert.equal(m1Dup, null);

    // Elo floor 100 test: set Player_6 to rating 100 and lose
    h.db.sqlite.prepare('UPDATE players SET rating = 100 WHERE player_id = ?').run(players[5].id);
    const mFloor = await recordCompletedMatch(h.db as any, {
      matchId: 'mp-floor-1',
      p1: { accountId: players[0].id, name: players[0].tag },
      p2: { accountId: players[5].id, name: players[5].tag },
      winner: 'p1',
      finishReason: 'Concede',
      turns: 4,
    });
    assert.equal(mFloor?.p2?.ratingAfter, 100);

    // Unlinked guest opponent: updates linked player's record/wins, ratingDelta=0
    const mGuest = await recordCompletedMatch(h.db as any, {
      matchId: 'mp-guest-1',
      p1: { accountId: players[2].id, name: players[2].tag, supervisorId: 'bw-s1-003' },
      p2: { name: 'GuestBob', supervisorId: 'bw-s1-001' },
      winner: 'p1',
      finishReason: 'Guest Match',
      turns: 5,
    });
    assert.equal(mGuest?.p1?.ratingDelta, 0);
    assert.equal(mGuest?.p1?.wins, 1);
    assert.equal(mGuest?.p2, undefined);

    // Explicitly arrange distinct ratings for players 1..6 and verify exact Top 5 badges
    const targetRatings = [1400, 1300, 1200, 1100, 1050, 900];
    players.forEach((p, idx) => {
      h.db.sqlite.prepare('UPDATE players SET rating = ? WHERE player_id = ?').run(targetRatings[idx], p.id);
    });

    const pvpLb = await h.api(`/api/leaderboard?mode=pvp&limit=10`, {
      headers: { Authorization: `Bearer ${players[5].token}` },
    });
    assert.equal(pvpLb.status, 200);
    assert.equal(pvpLb.json.entries.length, 6);
    assert.deepEqual(
      pvpLb.json.entries.map((e: any) => e.topBadge),
      [...TOP_FIVE_LEADERBOARD_BADGES, null]
    );
    assert.equal(pvpLb.json.entries[0].topBadge, 'Top Trick Vic');
    assert.equal(pvpLb.json.entries[1].topBadge, 'MattPat');
    assert.equal(pvpLb.json.entries[2].topBadge, "Susan Boom'n");
    assert.equal(pvpLb.json.entries[3].topBadge, 'Hams Legend');
    assert.equal(pvpLb.json.entries[4].topBadge, '#1 work study');
    assert.equal(pvpLb.json.entries[5].topBadge, null);
    assert.equal(pvpLb.json.selfStanding.rank, 6);

    // Slot high score monotonic GREATEST + cap
    const s1 = await h.api('/api/slot-score', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${players[5].token}`,
      },
      body: JSON.stringify({ score: 999999, jackpots: 12 }),
    });
    assert.equal(s1.json.slotHighScore, 50000);
    assert.equal(s1.json.slotJackpots, 12);

    const s2 = await h.api('/api/slot-score', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${players[5].token}`,
      },
      body: JSON.stringify({ score: 250, jackpots: 1 }),
    });
    assert.equal(s2.json.slotHighScore, 50000);
    assert.equal(s2.json.slotJackpots, 12);

    const slotLb = await h.api('/api/leaderboard?mode=slot&limit=10');
    assert.equal(slotLb.json.entries[0].playerId, players[5].id);
    assert.equal(slotLb.json.entries[0].topBadge, null); // Rank 6 in PvP!
    const topVicInSlot = slotLb.json.entries.find((e: any) => e.playerId === players[0].id);
    assert.equal(topVicInSlot.topBadge, 'Top Trick Vic');

    // Public profile endpoint omits sensitive fields
    const pub = await h.api(`/api/players/${encodeURIComponent(players[0].id)}`);
    assert.equal(pub.status, 200);
    assert.equal(pub.json.topBadge, 'Top Trick Vic');
    assert.equal(pub.json.profile.pin_hash, undefined);
    assert.equal(pub.json.profile.pin_salt, undefined);
    assert.ok(pub.json.recentMatches.length >= 2);
  });

  test('6. GlobalLobbyDO duplicate-name/account eviction, verified stats, MatchRoomDO quick emotes (4s cooldown) & D1 match completion', async () => {
    const h = createFullHarness();
    const deck = makeStarterSubmission();

    const regA = await h.api('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ displayTag: 'LobbyAce', pin: '1111' }),
    });
    const regB = await h.api('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ displayTag: 'LobbyPro', pin: '2222' }),
    });

    // Connect Alice Tab 1
    const aTab1 = await h.connectLobbyClient({
      displayName: 'WrongNameShouldBeIgnored',
      deck,
      sessionToken: regA.json.sessionToken,
    });
    // Connect Alice Tab 2 with same account/name -> evicts Tab 1
    const aTab2 = await h.connectLobbyClient({
      displayName: 'LobbyAce',
      deck,
      sessionToken: regA.json.sessionToken,
    });

    assert.equal(aTab1.server.readyState, 3, 'Older duplicate lobby socket must be closed');
    assert.equal(aTab2.server.readyState, 1, 'Newer lobby socket stays open');
    const replacedErr = aTab1.server.parsedSent().find((m) => m.type === 'ERROR' && m.code === 'SESSION_REPLACED');
    assert.ok(replacedErr);

    const snapAfterDedupe = aTab2.server.parsedSent().filter((m) => m.type === 'LOBBY_SNAPSHOT').pop();
    const aceMatches = snapAfterDedupe.players.filter((p: any) => p.displayName === 'LobbyAce');
    assert.equal(aceMatches.length, 1);
    assert.equal(aceMatches[0].playerId, regA.json.profile.playerId);
    assert.equal(aceMatches[0].topBadge, 'Top Trick Vic');

    // Guest duplicate name eviction
    const g1 = await h.connectLobbyClient({ displayName: 'GuestSame', deck });
    const g2 = await h.connectLobbyClient({ displayName: '  guestSame ', deck });
    assert.equal(g1.server.readyState, 3);
    assert.equal(g2.server.readyState, 1);
    g2.client.close(1000, 'leave');

    // Connect Player B and queue both authenticated players
    const bConn = await h.connectLobbyClient({
      displayName: 'LobbyPro',
      deck,
      sessionToken: regB.json.sessionToken,
    });

    await aTab2.send({ type: 'JOIN_QUEUE', deck });
    await bConn.send({ type: 'JOIN_QUEUE', deck });

    const aFound = aTab2.server.parsedSent().find((m) => m.type === 'MATCH_FOUND');
    const bFound = bConn.server.parsedSent().find((m) => m.type === 'MATCH_FOUND');
    assert.ok(aFound && bFound);

    const p1Found = aFound.playerId === 'p1' ? aFound : bFound;
    const p2Found = aFound.playerId === 'p2' ? aFound : bFound;
    const p1Token = aFound.playerId === 'p1' ? regA.json.sessionToken : regB.json.sessionToken;

    const m1 = await h.connectMatchClient(p1Found.matchId, p1Found.playerToken);
    const m2 = await h.connectMatchClient(p2Found.matchId, p2Found.playerToken);

    // Initial state carries topBadge
    const initState = m1.server.parsedSent().filter((m) => m.type === 'MATCH_STATE').pop();
    assert.ok('localTopBadge' in initState);
    assert.ok('opponentTopBadge' in initState);

    // Quick emote broadcast + 4s cooldown
    await m1.send({ type: 'SEND_MATCH_EMOTE', emoteIndex: 2 });
    const emote1 = m1.server.parsedSent().find((m) => m.type === 'MATCH_EMOTE');
    const emote2 = m2.server.parsedSent().find((m) => m.type === 'MATCH_EMOTE');
    assert.ok(emote1 && emote2);
    assert.equal(emote1.emote.text, IN_MATCH_QUICK_EMOTES[2]);
    assert.equal(emote2.emote.fromPlayerId, 'p1');

    // Immediate second emote is rate limited
    await m1.send({ type: 'SEND_MATCH_EMOTE', emoteIndex: 0 });
    const rateLimited = m1.server.parsedSent().find((m) => m.type === 'ERROR' && m.code === 'RATE_LIMITED');
    assert.ok(rateLimited);

    // Invalid emote index rejected
    await m2.send({ type: 'SEND_MATCH_EMOTE', emoteIndex: 99 });
    const invalidEmote = m2.server.parsedSent().find((m) => m.type === 'ERROR' && m.code === 'INVALID_EMOTE');
    assert.ok(invalidEmote);

    // Simulate cooldown elapsed and send another emote
    const rawRow = m1.roomState.sql.exec<{ payload: string }>('SELECT payload FROM match_state WHERE id = 1').one();
    const rec = JSON.parse(rawRow.payload);
    rec.players.p1.lastEmoteAt = Date.now() - (MATCH_EMOTE_COOLDOWN_MS + 100);
    m1.roomState.sql.exec('INSERT OR REPLACE INTO match_state (id, payload) VALUES (1, ?)', JSON.stringify(rec));

    await m1.send({ type: 'SEND_MATCH_EMOTE', emoteIndex: 4 });
    const allEmotes = m2.server.parsedSent().filter((m) => m.type === 'MATCH_EMOTE');
    assert.equal(allEmotes.length, 2);
    assert.equal(allEmotes[1].emote.text, IN_MATCH_QUICK_EMOTES[4]);

    // Concede triggers D1 recordCompletedMatch and broadcasts postMatchSummary
    await m2.send({ type: 'CONCEDE' });
    const postStateP1 = m1.server.parsedSent().filter((m) => m.type === 'MATCH_STATE').pop();
    const postStateP2 = m2.server.parsedSent().filter((m) => m.type === 'MATCH_STATE').pop();
    assert.equal(postStateP1.gameState.status, 'COMPLETED');
    assert.ok(postStateP1.postMatchSummary);
    assert.equal(postStateP1.postMatchSummary.ratingDelta, 12);
    assert.equal(postStateP1.postMatchSummary.ratingAfter, 1012);
    assert.equal(postStateP1.postMatchSummary.topBadge, 'Top Trick Vic');
    assert.ok(postStateP2.postMatchSummary);
    assert.equal(postStateP2.postMatchSummary.ratingDelta, -12);

    // /api/records returns the recorded match for P1
    const recordsRes = await h.api('/api/records?limit=10', {
      headers: { Authorization: `Bearer ${p1Token}` },
    });
    assert.equal(recordsRes.status, 200);
    assert.equal(recordsRes.json.records.length, 1);
    assert.equal(recordsRes.json.records[0].matchId, p1Found.matchId);
    assert.equal(recordsRes.json.records[0].outcome, 'WIN');
    assert.equal(recordsRes.json.records[0].ratingDelta, 12);
  });

  test('7. extractSaveTelemetrySummary & save/register summary column syncing', async () => {
    // Primary StoryProgressPayloadV1 + SavedDeckStoragePayload + SecretCardUnlockPayloadV1
    const realSummary = extractSaveTelemetrySummary({
      schemaVersion: 1,
      updatedAt: Date.now(),
      storyProgressRaw: JSON.stringify({
        version: 1,
        savedAt: '2026-12-16T00:00:00.000Z',
        activeCampaignId: 'fall-of-the-booking-centre',
        campaigns: {
          'fall-of-the-booking-centre': {
            completedStageIds: ['stage-01-first-shift', 'stage-02-work-study-revolt'],
            completedEncounterIds: [
              's1-e1-unusual-welcome',
              's1-e2-broken-reception',
              's1-e3-boss-gatekeeper',
              's2-e1-walkout-dawn',
              's3-e1-broken-network',
              's1-e1-unusual-welcome', // duplicate ignored
            ],
          },
        },
      }),
      savedDecksRaw: JSON.stringify({
        version: 1,
        activeDeckId: 'd1',
        decks: [
          { id: 'd1', name: 'Front Desk Control', cards: [{ cardId: 'c1', quantity: 2 }] },
          { id: 'd2', name: 'Studio Overtime', cards: [{ cardId: 'c2', quantity: 2 }] },
        ],
      }),
      secretCardsRaw: JSON.stringify({
        version: 1,
        unlockedCardIds: ['bw-sec-01', 'bw-sec-02', 'bw-sec-01'],
      }),
      settingsRaw: null,
      openingIntroSeenRaw: null,
      selectedMpDeckId: 'd1',
    });

    assert.equal(realSummary.storyEncountersCleared, 5);
    assert.equal(realSummary.storyHighestStage, 3);
    assert.equal(realSummary.storyCompletedEncounterIds.length, 5);
    assert.equal(realSummary.savedDeckCount, 2);
    assert.deepEqual(realSummary.savedDeckNames, ['Front Desk Control', 'Studio Overtime']);
    assert.equal(realSummary.secretCardsCount, 2);

    // Legacy / alternative object & record shapes + corrupt JSON safety
    const altSummary = extractSaveTelemetrySummary({
      schemaVersion: 1,
      updatedAt: Date.now(),
      storyProgressRaw: JSON.stringify({
        campaigns: {
          alt: {
            completedEncounters: {
              's4-e1-enforcement-wing': true,
              's5-e2-experimental-ops': { wins: 1 },
              's6-e1-skipped': false,
            },
            stageId: 'stage-6',
          },
        },
      }),
      savedDecksRaw: JSON.stringify([{ id: 'solo', name: 'Solo Deck' }]),
      secretCardsRaw: 'not-valid-json{{{',
      settingsRaw: null,
      openingIntroSeenRaw: null,
      selectedMpDeckId: null,
    });

    assert.equal(altSummary.storyEncountersCleared, 2);
    assert.equal(altSummary.storyHighestStage, 6);
    assert.equal(altSummary.savedDeckCount, 1);
    assert.deepEqual(altSummary.savedDeckNames, ['Solo Deck']);
    assert.equal(altSummary.secretCardsCount, 0);

    // Register with initialSave writes summary columns to players
    const h = createFullHarness();
    const reg = await h.api('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        displayTag: 'StoryHero',
        pin: '4321',
        initialSave: {
          schemaVersion: 1,
          updatedAt: Date.now(),
          storyProgressRaw: JSON.stringify({
            campaigns: {
              main: {
                completedEncounterIds: ['s1-e1-unusual-welcome', 's2-e1-walkout-dawn'],
              },
            },
          }),
          savedDecksRaw: JSON.stringify({
            version: 1,
            decks: [{ id: 'd1', name: 'Story Starter' }],
          }),
          secretCardsRaw: JSON.stringify({ unlockedCardIds: ['bw-sec-01'] }),
          settingsRaw: null,
          openingIntroSeenRaw: '1',
          selectedMpDeckId: 'd1',
        },
      }),
    });
    assert.equal(reg.status, 201);

    const rowAfterReg = h.db.sqlite
      .prepare(
        `SELECT story_encounters_cleared, story_highest_stage, saved_deck_count, secret_cards_count
         FROM players WHERE player_id = ?`
      )
      .get(reg.json.profile.playerId) as any;
    assert.equal(rowAfterReg.story_encounters_cleared, 2);
    assert.equal(rowAfterReg.story_highest_stage, 2);
    assert.equal(rowAfterReg.saved_deck_count, 1);
    assert.equal(rowAfterReg.secret_cards_count, 1);

    // PUT /api/save updates summary columns
    const putSave = await h.api('/api/save', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${reg.json.sessionToken}`,
      },
      body: JSON.stringify({
        schemaVersion: 1,
        updatedAt: Date.now(),
        storyProgressRaw: JSON.stringify({
          campaigns: {
            main: {
              completedEncounterIds: [
                's1-e1-unusual-welcome',
                's2-e1-walkout-dawn',
                's7-e1-hall-records',
              ],
            },
          },
        }),
        savedDecksRaw: JSON.stringify({
          version: 1,
          decks: [
            { id: 'd1', name: 'Story Starter' },
            { id: 'd2', name: 'Final Audit' },
          ],
        }),
        secretCardsRaw: JSON.stringify(['bw-sec-01', 'bw-sec-02', 'bw-sec-03']),
        settingsRaw: null,
        openingIntroSeenRaw: '1',
        selectedMpDeckId: 'd2',
      }),
    });
    assert.equal(putSave.status, 200);

    const rowAfterPut = h.db.sqlite
      .prepare(
        `SELECT story_encounters_cleared, story_highest_stage, saved_deck_count, secret_cards_count
         FROM players WHERE player_id = ?`
      )
      .get(reg.json.profile.playerId) as any;
    assert.equal(rowAfterPut.story_encounters_cleared, 3);
    assert.equal(rowAfterPut.story_highest_stage, 7);
    assert.equal(rowAfterPut.saved_deck_count, 2);
    assert.equal(rowAfterPut.secret_cards_count, 3);
  });

  test('8. recordPlayerSession & POST /api/telemetry/session track online time, logs, and clamp bounds', async () => {
    const h = createFullHarness();
    const reg = await h.api('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ displayTag: 'TimeTracker', pin: '5678' }),
    });
    const token = reg.json.sessionToken;
    const playerId = reg.json.profile.playerId;

    // Invalid token rejected with 401
    const unauth = await h.api('/api/telemetry/session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sessionToken: 'bad-token',
        source: 'APP',
        startedAt: Date.now() - 60_000,
        endedAt: Date.now(),
      }),
    });
    assert.equal(unauth.status, 401);

    // Sub-5s session is ignored (not recorded)
    const now = Date.now();
    const tooShort = await h.api('/api/telemetry/session', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        source: 'APP',
        startedAt: now - 3000,
        endedAt: now,
        lastActivity: 'Title Screen',
      }),
    });
    assert.equal(tooShort.status, 200);
    assert.equal(tooShort.json.recorded, false);
    assert.equal(tooShort.json.durationSeconds, 0);

    // Valid Bearer session (120s)
    const validBearer = await h.api('/api/telemetry/session', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        source: 'STORY',
        startedAt: now - 120_000,
        endedAt: now,
        lastActivity: 'Story Mode',
      }),
    });
    assert.equal(validBearer.status, 200);
    assert.equal(validBearer.json.recorded, true);
    assert.equal(validBearer.json.durationSeconds, 120);

    // Keepalive beacon style (body.sessionToken) with >14400s clamped to 14400s
    const beaconClamped = await h.api('/api/telemetry/session', {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify({
        sessionToken: token,
        source: 'ARCHIVE',
        startedAt: now - 50_000_000,
        endedAt: now,
        lastActivity: 'Archive Builder',
      }),
    });
    assert.equal(beaconClamped.status, 200);
    assert.equal(beaconClamped.json.recorded, true);
    assert.equal(beaconClamped.json.durationSeconds, 14400);

    const playerRow = h.db.sqlite
      .prepare(
        `SELECT total_online_seconds, session_count, last_session_seconds, last_activity
         FROM players WHERE player_id = ?`
      )
      .get(playerId) as any;
    assert.equal(playerRow.total_online_seconds, 14520);
    assert.equal(playerRow.session_count, 2);
    assert.equal(playerRow.last_session_seconds, 14400);
    assert.equal(playerRow.last_activity, 'Archive Builder');

    const logCount = h.db.sqlite
      .prepare('SELECT COUNT(*) AS cnt FROM player_session_logs WHERE player_id = ?')
      .get(playerId) as any;
    assert.equal(logCount.cnt, 2);

    // Direct call with non-existent player returns recorded: false
    const missingRes = await recordPlayerSession(h.db as any, {
      playerId: 'non-existent-id',
      source: 'APP',
      startedAt: now - 60_000,
      endedAt: now,
    });
    assert.equal(missingRes.recorded, false);
  });

  test('9. Admin telemetry & player detail endpoints enforce X-Admin-Key, strip hashes, and aggregate insights', async () => {
    // 503 when ADMIN_DASHBOARD_KEY is unconfigured
    const unconfiguredHarness = createFullHarness({ adminDashboardKey: undefined });
    const unconfRes = await unconfiguredHarness.api('/api/admin/telemetry', {
      headers: { 'X-Admin-Key': 'anything' },
    });
    assert.equal(unconfRes.status, 503);
    assert.equal(unconfRes.json.code, 'ADMIN_KEY_UNCONFIGURED');

    assert.equal(verifyAdminKey(null, 'secret'), false);
    assert.equal(verifyAdminKey('', 'secret'), false);
    assert.equal(verifyAdminKey('secret', ''), false);
    assert.equal(verifyAdminKey('secret', undefined), false);
    assert.equal(verifyAdminKey('wrong', 'secret'), false);
    assert.equal(verifyAdminKey('secret', 'secret'), true);

    const h = createFullHarness({ adminDashboardKey: 'booking-admin-key-99' });

    // CORS preflight includes X-Admin-Key
    const preflight = await workerDefault.fetch(
      new Request('https://arena.local/api/admin/telemetry', { method: 'OPTIONS' }),
      h.env
    );
    assert.equal(preflight.status, 204);
    assert.ok(preflight.headers.get('Access-Control-Allow-Headers')?.includes('X-Admin-Key'));

    // 401 when X-Admin-Key is missing or wrong
    const missingKey = await h.api('/api/admin/telemetry');
    assert.equal(missingKey.status, 401);
    const wrongKey = await h.api('/api/admin/telemetry', {
      headers: { 'X-Admin-Key': 'wrong-key' },
    });
    assert.equal(wrongKey.status, 401);

    // Seed two players, pre-0002 save fallback, match record, session log, and live lobby presence
    const reg1 = await h.api('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        displayTag: 'AdminAce',
        pin: '1234',
        initialSave: {
          schemaVersion: 1,
          updatedAt: Date.now(),
          storyProgressRaw: JSON.stringify({
            campaigns: {
              main: {
                completedEncounterIds: ['s1-e1-unusual-welcome', 's4-e1-enforcement-wing'],
              },
            },
          }),
          savedDecksRaw: JSON.stringify({ version: 1, decks: [{ id: 'd1', name: 'Ace Deck' }] }),
          secretCardsRaw: JSON.stringify({ unlockedCardIds: ['bw-sec-01', 'bw-sec-02'] }),
          settingsRaw: null,
          openingIntroSeenRaw: null,
          selectedMpDeckId: 'd1',
        },
      }),
    });
    const reg2 = await h.api('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ displayTag: 'LegacySavePlayer', pin: '5555' }),
    });

    // Simulate pre-0002 save where player_saves has payload_json but players summary columns are 0
    h.db.sqlite
      .prepare('INSERT INTO player_saves (player_id, payload_json, save_version, updated_at) VALUES (?, ?, 1, ?)')
      .run(
        reg2.json.profile.playerId,
        JSON.stringify({
          schemaVersion: 1,
          updatedAt: 1700000500000,
          storyProgressRaw: JSON.stringify({
            campaigns: { c1: { completedEncounterIds: ['s1-e1-unusual-welcome', 's2-e2-picket-line'] } },
          }),
          savedDecksRaw: JSON.stringify([{ id: 'legacy-1', name: 'Legacy Deck' }]),
          secretCardsRaw: JSON.stringify(['bw-sec-03']),
          settingsRaw: null,
          openingIntroSeenRaw: null,
          selectedMpDeckId: null,
        }),
        1700000500000
      );

    await recordCompletedMatch(h.db as any, {
      matchId: 'mp-admin-1',
      p1: { accountId: reg1.json.profile.playerId, name: 'AdminAce', supervisorId: 'bw-s1-001' },
      p2: { accountId: reg2.json.profile.playerId, name: 'LegacySavePlayer', supervisorId: 'bw-s1-002' },
      winner: 'p1',
      finishReason: 'Shift Target Reached',
      turns: 9,
    });

    const now = Date.now();
    await recordPlayerSession(h.db as any, {
      playerId: reg1.json.profile.playerId,
      source: 'APP',
      startedAt: now - 90_000,
      endedAt: now,
      lastActivity: 'Deck Archive',
    });

    // Connect AdminAce to lobby so live presence shows up
    const deck = makeStarterSubmission();
    const lobbyConn = await h.connectLobbyClient({
      displayName: 'AdminAce',
      deck,
      sessionToken: reg1.json.sessionToken,
    });
    await lobbyConn.send({ type: 'JOIN_QUEUE', deck });

    const telemetryRes = await h.api('/api/admin/telemetry', {
      headers: { 'X-Admin-Key': 'booking-admin-key-99' },
    });
    assert.equal(telemetryRes.status, 200);
    assert.equal(telemetryRes.json.ok, true);

    const { telemetry } = telemetryRes.json;
    assert.equal(telemetry.overview.totalPlayers, 2);
    assert.equal(telemetry.overview.liveOnlineCount, 1);
    assert.equal(telemetry.overview.liveSearchingCount, 1);
    assert.equal(telemetry.overview.totalMatches, 1);
    assert.equal(telemetry.overview.avgMatchTurns, 9);
    assert.equal(telemetry.overview.totalOnlineSeconds, 90);
    assert.equal(telemetry.overview.avgOnlineSeconds, 45);

    // Never expose sensitive hash fields anywhere in payload
    const serialized = JSON.stringify(telemetry);
    assert.ok(!serialized.includes('pin_hash'));
    assert.ok(!serialized.includes('pin_salt'));
    assert.ok(!serialized.includes('recovery_hash'));
    assert.ok(!serialized.includes('pinHash'));
    assert.ok(!serialized.includes('pinSalt'));
    assert.ok(!serialized.includes('recoveryHash'));

    // Rank & Top 5 badges + live status + pre-0002 fallback
    assert.equal(telemetry.players.length, 2);
    const aceRow = telemetry.players[0];
    const legacyRow = telemetry.players[1];
    assert.equal(aceRow.displayTag, 'AdminAce');
    assert.equal(aceRow.rank, 1);
    assert.equal(aceRow.topBadge, 'Top Trick Vic');
    assert.equal(aceRow.liveStatus, 'SEARCHING');
    assert.equal(aceRow.storyHighestStage, 4);
    assert.equal(aceRow.storyEncountersCleared, 2);
    assert.equal(aceRow.savedDeckCount, 1);
    assert.equal(aceRow.secretCardsCount, 2);

    assert.equal(legacyRow.displayTag, 'LegacySavePlayer');
    assert.equal(legacyRow.rank, 2);
    assert.equal(legacyRow.topBadge, 'MattPat');
    assert.equal(legacyRow.storyHighestStage, 2);
    assert.equal(legacyRow.storyEncountersCleared, 2);
    assert.equal(legacyRow.savedDeckCount, 1);
    assert.equal(legacyRow.secretCardsCount, 1);

    // Insights
    assert.equal(telemetry.insights.storyStageFunnel.length, 8);
    assert.equal(telemetry.insights.storyStageFunnel[0].playersReached, 2); // stage >= 1
    assert.equal(telemetry.insights.storyStageFunnel[1].playersReached, 2); // stage >= 2
    assert.equal(telemetry.insights.storyStageFunnel[3].playersReached, 1); // stage >= 4
    assert.equal(telemetry.insights.storyStageFunnel[4].playersReached, 0); // stage >= 5
    assert.equal(telemetry.insights.supervisorStats.length, 2);
    assert.deepEqual(telemetry.insights.finishReasons, [{ reason: 'Shift Target Reached', count: 1 }]);
    assert.equal(telemetry.insights.dailyActivity.length, 14);
    const todayBucket = telemetry.insights.dailyActivity[13];
    assert.equal(todayBucket.newPlayers, 2);
    assert.equal(todayBucket.activeSessions, 1);
    assert.equal(todayBucket.matchesPlayed, 1);

    // Player detail endpoint: 401 bad key, 404 unknown id, 200 valid id
    const badDetailAuth = await h.api(`/api/admin/players/${reg1.json.profile.playerId}`, {
      headers: { 'X-Admin-Key': 'nope' },
    });
    assert.equal(badDetailAuth.status, 401);

    const notFoundDetail = await h.api('/api/admin/players/missing-player-id', {
      headers: { 'X-Admin-Key': 'booking-admin-key-99' },
    });
    assert.equal(notFoundDetail.status, 404);

    const detailRes = await h.api(`/api/admin/players/${encodeURIComponent(reg1.json.profile.playerId)}`, {
      headers: { 'X-Admin-Key': 'booking-admin-key-99' },
    });
    assert.equal(detailRes.status, 200);
    const { detail } = detailRes.json;
    assert.equal(detail.player.displayTag, 'AdminAce');
    assert.equal(detail.player.liveStatus, 'SEARCHING');
    assert.equal(detail.recentMatches.length, 1);
    assert.equal(detail.recentSessions.length, 1);
    assert.equal(detail.recentSessions[0].source, 'APP');
    assert.deepEqual(detail.storyCompletedEncounterIds, [
      's1-e1-unusual-welcome',
      's4-e1-enforcement-wing',
    ]);
    assert.deepEqual(detail.savedDeckNames, ['Ace Deck']);
    assert.ok(typeof detail.saveUpdatedAt === 'number');
  });

  test('10. GlobalLobbyDO.getLivePresenceSnapshot & handleDisconnect record LOBBY session time in D1', async () => {
    const h = createFullHarness();
    const deck = makeStarterSubmission();

    const reg = await h.api('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ displayTag: 'LobbyTimer', pin: '2468' }),
    });

    const conn = await h.connectLobbyClient({
      displayName: 'LobbyTimer',
      deck,
      sessionToken: reg.json.sessionToken,
    });

    // Live snapshot shows player IN_LOBBY
    const snapBefore = await conn.lobby.getLivePresenceSnapshot();
    assert.equal(snapBefore.length, 1);
    assert.equal(snapBefore[0].playerId, reg.json.profile.playerId);
    assert.equal(snapBefore[0].displayName, 'LobbyTimer');
    assert.equal(snapBefore[0].status, 'IN_LOBBY');

    // Backdate joinedAt by 45 seconds in attachment so disconnect records 45s into D1
    const att = conn.server.deserializeAttachment() as any;
    att.joinedAt = Date.now() - 45_000;
    conn.server.serializeAttachment(att);

    conn.client.close(1000, 'Leaving lobby');
    await h.getLobbyState().flushWaitUntil();

    const snapAfter = await conn.lobby.getLivePresenceSnapshot();
    assert.equal(snapAfter.length, 0);

    const playerRow = h.db.sqlite
      .prepare('SELECT total_online_seconds, session_count, last_activity FROM players WHERE player_id = ?')
      .get(reg.json.profile.playerId) as any;
    assert.ok(playerRow.total_online_seconds >= 45);
    assert.equal(playerRow.session_count, 1);
    assert.equal(playerRow.last_activity, 'Online Lobby');

    const logRow = h.db.sqlite
      .prepare('SELECT source, duration_seconds FROM player_session_logs WHERE player_id = ?')
      .get(reg.json.profile.playerId) as any;
    assert.equal(logRow.source, 'LOBBY');
    assert.ok(logRow.duration_seconds >= 45);
  });
});
