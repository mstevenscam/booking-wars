/**
 * BOOKING WARS — Live Cards, Packs, WebP Art Assets & Tournament Legality Behavioral Tests
 */

import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { describe, test, beforeEach } from 'node:test';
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
  clearLiveMultiplayerCards,
  validateMultiplayerDeck,
} = await import('../src/catalog.js');
const {
  executeSlotPrizeSpin,
  invalidateLiveCatalogCache,
  syncLiveCatalogFromD1,
  validatePlayerLockedLiveCardOwnership,
  MAX_LIVE_ASSET_BASE64_LEN,
} = await import('../src/liveCardService.js');
const { recordCompletedMatch } = await import('../src/d1AccountService.js');
const { createDefaultStarterDeck } = await import('../../src/ui/archive/savedDeckService.js');

const __dirname = dirname(fileURLToPath(import.meta.url));
const MIGRATION_001_SQL = readFileSync(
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

// Small valid 1x1 WebP RIFF header + VP8L payload in base64
const SAMPLE_WEBP_BASE64 = 'UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=';
const SAMPLE_ALT_WEBP_BASE64 = 'UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA';

// ============================================================================
// FAITHFUL IN-MEMORY D1 SHIM BACKED BY node:sqlite
// ============================================================================

class SqliteD1Shim {
  public readonly sqlite: DatabaseSync;

  constructor() {
    this.sqlite = new DatabaseSync(':memory:');
    this.sqlite.exec('PRAGMA foreign_keys = ON;');
    this.sqlite.exec(MIGRATION_001_SQL);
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
// MINIMAL WEBSOCKET + DO HARNESS FOR LOBBY / MATCH SYNC VERIFICATION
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

  public setWebSocketAutoResponse(): void {}
  public waitUntil(): void {}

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

const ADMIN_KEY = 'live-cards-admin-secret-2026';

function createHarness(opts?: { adminDashboardKey?: string | undefined; withDb?: boolean }) {
  const db = opts?.withDb === false ? undefined : new SqliteD1Shim();
  const rooms = new Map<string, { state: MockDurableObjectState; do: any }>();
  let lobbyPair: { state: MockDurableObjectState; do: any } | null = null;

  const env: any = {
    ...(db ? { BOOKING_WARS_DB: db } : {}),
    ADMIN_DASHBOARD_KEY:
      opts && 'adminDashboardKey' in opts ? opts.adminDashboardKey : ADMIN_KEY,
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
    const contentType = res.headers.get('Content-Type') || '';
    const json =
      res.status !== 204 && contentType.includes('application/json') ? await res.json() : null;
    return { res, status: res.status, headers: res.headers, json };
  }

  async function connectLobbyClient(displayName: string, deck: any, sessionToken?: string) {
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
      displayName,
      deck,
      ...(sessionToken ? { sessionToken } : {}),
    });
    return { client: capturedClient, server: capturedServer, send, lobby };
  }

  return { db, env, api, connectLobbyClient };
}

function makeValidLiveCardDef(playableCardId: string, overrides: Record<string, unknown> = {}) {
  return {
    playableCardId,
    archiveId: null,
    displayName: 'Midnight Dispatcher',
    variationName: 'Live Expansion',
    cardType: 'CHARACTER',
    rarity: 'UNCOMMON',
    department: 'AV SERVICES',
    shiftCost: 2,
    attack: 3,
    health: 4,
    maxHealth: 4,
    efficiency: 3,
    stamina: 4,
    maxStamina: 4,
    keywords: ['Rush'],
    abilityId: null,
    abilityName: null,
    abilityDesc: null,
    flavor: 'Always on standby for late bookings.',
    isActive: true,
    ...overrides,
  };
}

function build29BuiltInCardsPlusOneLive(liveCardId: string) {
  const starter = createDefaultStarterDeck();
  const entries = starter.cards.map((c) => ({ cardId: c.cardId, quantity: c.quantity }));
  // Reduce the last non-supervisor entry with quantity >= 1 by 1 so total built-in = 29
  let decremented = false;
  for (let i = entries.length - 1; i >= 0; i--) {
    if (entries[i].quantity > 0 && i > 0) {
      entries[i].quantity -= 1;
      decremented = true;
      break;
    }
  }
  assert.ok(decremented);
  const cleaned = entries.filter((e) => e.quantity > 0);
  cleaned.push({ cardId: liveCardId, quantity: 1 });
  return {
    deckId: 'deck-live-mix',
    deckName: 'Live Expansion Roster',
    cards: cleaned,
  };
}

// ============================================================================
// TEST SUITE
// ============================================================================

describe('Booking Wars Live Cards, Packs, Assets & Tournament Legality', () => {
  beforeEach(() => {
    clearLiveMultiplayerCards();
    invalidateLiveCatalogCache();
  });

  test('1. Enforces 503 (unconfigured) and 401 (unauthorized) on all /api/admin/live-cards* routes', async () => {
    const adminRoutes: Array<{ method: string; path: string; body?: unknown }> = [
      { method: 'GET', path: '/api/admin/live-cards' },
      { method: 'POST', path: '/api/admin/live-cards/packs', body: { name: 'Alpha Pack' } },
      { method: 'POST', path: '/api/admin/live-cards/packs/pack-1/publish', body: { publish: true } },
      { method: 'DELETE', path: '/api/admin/live-cards/packs/pack-1' },
      {
        method: 'POST',
        path: '/api/admin/live-cards/cards',
        body: { playableCardId: 'live-001', definition: makeValidLiveCardDef('live-001') },
      },
      {
        method: 'POST',
        path: '/api/admin/live-cards/cards/live-001/status',
        body: { status: 'PUBLISHED' },
      },
      { method: 'DELETE', path: '/api/admin/live-cards/cards/live-001' },
    ];

    const unconfigured = createHarness({ adminDashboardKey: undefined });
    for (const r of adminRoutes) {
      const res = await unconfigured.api(r.path, {
        method: r.method,
        ...(r.body
          ? {
              headers: { 'Content-Type': 'application/json', 'X-Admin-Key': ADMIN_KEY },
              body: JSON.stringify(r.body),
            }
          : { headers: { 'X-Admin-Key': ADMIN_KEY } }),
      });
      assert.equal(res.status, 503, `Expected 503 on ${r.method} ${r.path}`);
      assert.equal(res.json.code, 'ADMIN_KEY_UNCONFIGURED');
    }

    const configured = createHarness({ adminDashboardKey: ADMIN_KEY });
    for (const r of adminRoutes) {
      const missingKeyRes = await configured.api(r.path, {
        method: r.method,
        ...(r.body
          ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(r.body) }
          : {}),
      });
      assert.equal(missingKeyRes.status, 401, `Expected 401 without key on ${r.method} ${r.path}`);
      assert.equal(missingKeyRes.json.code, 'UNAUTHORIZED');

      const wrongKeyRes = await configured.api(r.path, {
        method: r.method,
        headers: {
          ...(r.body ? { 'Content-Type': 'application/json' } : {}),
          'X-Admin-Key': 'wrong-admin-key',
        },
        ...(r.body ? { body: JSON.stringify(r.body) } : {}),
      });
      assert.equal(wrongKeyRes.status, 401, `Expected 401 with wrong key on ${r.method} ${r.path}`);
    }
  });

  test('2. Pack & card creation with WebP asset, publish visibility, binary serving, and asset replacement cleanup', async () => {
    const h = createHarness();
    const adminHeaders = {
      'Content-Type': 'application/json',
      'X-Admin-Key': ADMIN_KEY,
    };

    // Unbound D1 public GET /api/live-cards gracefully returns empty catalog
    const unboundHarness = createHarness({ withDb: false });
    const unboundPublic = await unboundHarness.api('/api/live-cards');
    assert.equal(unboundPublic.status, 200);
    assert.deepEqual(unboundPublic.json, {
      ok: true,
      catalog: { catalogVersion: 0, packs: [], cards: [] },
    });

    // Create draft pack
    const packRes = await h.api('/api/admin/live-cards/packs', {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        packId: 'pack-night-shift',
        name: 'Night Shift Expansion',
        description: 'Late-night booking centre specialists.',
        deliveryMode: 'DIRECT',
      }),
    });
    assert.equal(packRes.status, 200);
    assert.equal(packRes.json.ok, true);
    assert.equal(packRes.json.pack.status, 'DRAFT');
    assert.equal(packRes.json.pack.deliveryMode, 'DIRECT');

    // Create draft card inside pack with WebP front + back art
    const cardRes = await h.api('/api/admin/live-cards/cards', {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        playableCardId: 'live-night-001',
        packId: 'pack-night-shift',
        definition: makeValidLiveCardDef('live-night-001'),
        frontImageBase64: SAMPLE_WEBP_BASE64,
        frontContentType: 'image/webp',
        backImageBase64: SAMPLE_ALT_WEBP_BASE64,
        backContentType: 'image/webp',
      }),
    });
    assert.equal(cardRes.status, 200);
    assert.equal(cardRes.json.ok, true);
    assert.equal(cardRes.json.card.status, 'DRAFT');
    assert.equal(cardRes.json.card.version, 1);
    assert.ok(cardRes.json.card.frontArtUrl.startsWith('https://arena.local/api/live-cards/art/'));
    assert.ok(cardRes.json.card.backArtUrl.startsWith('https://arena.local/api/live-cards/art/'));

    // Public catalog returns ONLY published items (still empty)
    const pubBefore = await h.api('/api/live-cards');
    assert.equal(pubBefore.status, 200);
    assert.equal(pubBefore.headers.get('Cache-Control'), 'public, max-age=30');
    assert.equal(pubBefore.json.catalog.packs.length, 0);
    assert.equal(pubBefore.json.catalog.cards.length, 0);

    // Admin catalog returns drafts
    const adminBefore = await h.api('/api/admin/live-cards', {
      headers: { 'X-Admin-Key': ADMIN_KEY },
    });
    assert.equal(adminBefore.status, 200);
    assert.equal(adminBefore.json.catalog.packs.length, 1);
    assert.equal(adminBefore.json.catalog.packs[0].cardCount, 1);
    assert.equal(adminBefore.json.catalog.cards.length, 1);

    // Publish pack -> publishes pack + all cards in pack
    const pubPackRes = await h.api('/api/admin/live-cards/packs/pack-night-shift/publish', {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({ publish: true }),
    });
    assert.equal(pubPackRes.status, 200);
    assert.equal(pubPackRes.json.pack.status, 'PUBLISHED');
    assert.equal(pubPackRes.json.updatedCards, 1);

    // Public catalog now returns published pack and card
    const pubAfter = await h.api('/api/live-cards');
    assert.equal(pubAfter.status, 200);
    assert.ok(pubAfter.json.catalog.catalogVersion > 0);
    assert.equal(pubAfter.json.catalog.packs.length, 1);
    assert.equal(pubAfter.json.catalog.cards.length, 1);
    assert.equal(pubAfter.json.catalog.cards[0].playableCardId, 'live-night-001');

    // Binary art endpoint returns exact WebP bytes and immutable Cache-Control
    const frontArtPath = new URL(pubAfter.json.catalog.cards[0].frontArtUrl).pathname;
    const artRes = await h.api(frontArtPath);
    assert.equal(artRes.status, 200);
    assert.equal(artRes.headers.get('Content-Type'), 'image/webp');
    assert.equal(artRes.headers.get('Cache-Control'), 'public, max-age=31536000, immutable');
    const fetchedBytes = new Uint8Array(await artRes.res.arrayBuffer());
    const expectedBytes = Uint8Array.from(Buffer.from(SAMPLE_WEBP_BASE64, 'base64'));
    assert.deepEqual(fetchedBytes, expectedBytes);

    // Replacing front image deletes superseded asset row and increments version
    const updateRes = await h.api('/api/admin/live-cards/cards', {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        playableCardId: 'live-night-001',
        packId: 'pack-night-shift',
        definition: makeValidLiveCardDef('live-night-001', { displayName: 'Midnight Dispatcher v2' }),
        frontImageBase64: SAMPLE_ALT_WEBP_BASE64,
        frontContentType: 'image/webp',
      }),
    });
    assert.equal(updateRes.status, 200);
    assert.equal(updateRes.json.card.version, 2);

    const oldArtRes = await h.api(frontArtPath);
    assert.equal(oldArtRes.status, 404);

    const assetCount = h.db!.sqlite
      .prepare('SELECT COUNT(*) AS cnt FROM live_card_assets')
      .get() as { cnt: number };
    assert.equal(assetCount.cnt, 2);
  });

  test('3. Rejects built-in ID collisions (409), oversized assets (413), and invalid inputs (400)', async () => {
    const h = createHarness();
    const adminHeaders = {
      'Content-Type': 'application/json',
      'X-Admin-Key': ADMIN_KEY,
    };

    // Built-in ID collision
    const collisionRes = await h.api('/api/admin/live-cards/cards', {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        playableCardId: 'bw-s1-001',
        definition: makeValidLiveCardDef('bw-s1-001'),
      }),
    });
    assert.equal(collisionRes.status, 409);
    assert.equal(collisionRes.json.code, 'BUILTIN_ID_COLLISION');

    // Oversized image (> 360_000 base64 chars)
    const oversizedBase64 = 'A'.repeat(MAX_LIVE_ASSET_BASE64_LEN + 4);
    const oversizedRes = await h.api('/api/admin/live-cards/cards', {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        playableCardId: 'live-oversized-001',
        definition: makeValidLiveCardDef('live-oversized-001'),
        frontImageBase64: oversizedBase64,
        frontContentType: 'image/webp',
      }),
    });
    assert.equal(oversizedRes.status, 413);
    assert.equal(oversizedRes.json.code, 'ASSET_TOO_LARGE');

    // Invalid content type
    const badMimeRes = await h.api('/api/admin/live-cards/cards', {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        playableCardId: 'live-badmime-001',
        definition: makeValidLiveCardDef('live-badmime-001'),
        frontImageBase64: SAMPLE_WEBP_BASE64,
        frontContentType: 'image/gif',
      }),
    });
    assert.equal(badMimeRes.status, 400);
    assert.equal(badMimeRes.json.code, 'INVALID_ASSET');

    // Invalid card definition (missing department)
    const badDefRes = await h.api('/api/admin/live-cards/cards', {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        playableCardId: 'live-baddef-001',
        definition: { displayName: 'Broken', cardType: 'CHARACTER', department: '' },
      }),
    });
    assert.equal(badDefRes.status, 400);
    assert.equal(badDefRes.json.code, 'INVALID_CARD_DEFINITION');
  });

  test('4. Unpublishing & deleting cards/packs removes from public catalog and cleans up orphaned assets', async () => {
    const h = createHarness();
    const adminHeaders = {
      'Content-Type': 'application/json',
      'X-Admin-Key': ADMIN_KEY,
    };

    await h.api('/api/admin/live-cards/packs', {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        packId: 'pack-cleanup',
        name: 'Cleanup Pack',
        deliveryMode: 'LOCKED_PACK',
      }),
    });

    const c1 = await h.api('/api/admin/live-cards/cards', {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        playableCardId: 'live-clean-1',
        packId: 'pack-cleanup',
        definition: makeValidLiveCardDef('live-clean-1'),
        frontImageBase64: SAMPLE_WEBP_BASE64,
        frontContentType: 'image/webp',
      }),
    });
    const frontUrl = c1.json.card.frontArtUrl;

    await h.api('/api/admin/live-cards/cards', {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        playableCardId: 'live-clean-2',
        packId: 'pack-cleanup',
        definition: makeValidLiveCardDef('live-clean-2', { displayName: 'Late Shift Tech' }),
      }),
    });

    // Publish pack -> LOCKED_PACK cards are excluded from public cards and placed in prizePoolCards
    await h.api('/api/admin/live-cards/packs/pack-cleanup/publish', {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({ publish: true }),
    });
    const pubPackCatalog = await h.api('/api/live-cards');
    assert.equal(pubPackCatalog.json.catalog.cards.length, 0);
    assert.equal(pubPackCatalog.json.catalog.prizePoolCards.length, 2);

    // Unpublish pack -> removed from public catalog
    const unpubRes = await h.api('/api/admin/live-cards/packs/pack-cleanup/publish', {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({ publish: false }),
    });
    assert.equal(unpubRes.status, 200);
    assert.equal(unpubRes.json.pack.status, 'DRAFT');
    assert.equal((await h.api('/api/live-cards')).json.catalog.packs.length, 0);
    assert.equal((await h.api('/api/live-cards')).json.catalog.cards.length, 0);

    // Publish individual card via /status, then delete card -> cleans up asset
    const statusRes = await h.api('/api/admin/live-cards/cards/live-clean-1/status', {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({ status: 'PUBLISHED' }),
    });
    assert.equal(statusRes.status, 200);
    assert.equal((await h.api('/api/live-cards')).json.catalog.cards.length, 1);

    const delCardRes = await h.api('/api/admin/live-cards/cards/live-clean-1', {
      method: 'DELETE',
      headers: { 'X-Admin-Key': ADMIN_KEY },
    });
    assert.equal(delCardRes.status, 200);
    assert.equal((await h.api('/api/live-cards')).json.catalog.cards.length, 0);
    assert.equal((await h.api(new URL(frontUrl).pathname)).status, 404);

    const remainingAssets = h.db!.sqlite
      .prepare('SELECT COUNT(*) AS cnt FROM live_card_assets')
      .get() as { cnt: number };
    assert.equal(remainingAssets.cnt, 0);

    // Publish pack again (with live-clean-2), then delete pack -> unlinks live-clean-2 & removes pack
    await h.api('/api/admin/live-cards/packs/pack-cleanup/publish', {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({ publish: true }),
    });
    const delPackRes = await h.api('/api/admin/live-cards/packs/pack-cleanup', {
      method: 'DELETE',
      headers: { 'X-Admin-Key': ADMIN_KEY },
    });
    assert.equal(delPackRes.status, 200);

    const packRow = h.db!.sqlite
      .prepare('SELECT pack_id FROM live_card_packs WHERE pack_id = ?')
      .get('pack-cleanup');
    assert.equal(packRow, undefined);

    const unlinkedCardRow = h.db!.sqlite
      .prepare('SELECT pack_id FROM live_cards WHERE playable_card_id = ?')
      .get('live-clean-2') as { pack_id: string | null };
    assert.equal(unlinkedCardRow.pack_id, null);
  });

  test('5. syncLiveCatalogFromD1 makes published live cards tournament-legal in GlobalLobbyDO & MatchRoomDO', async () => {
    const h = createHarness();
    const adminHeaders = {
      'Content-Type': 'application/json',
      'X-Admin-Key': ADMIN_KEY,
    };

    const liveId = 'live-tourney-001';
    await h.api('/api/admin/live-cards/cards', {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        playableCardId: liveId,
        definition: makeValidLiveCardDef(liveId, {
          displayName: 'Tournament Coordinator',
          shiftCost: 3,
          attack: 4,
          health: 4,
          maxHealth: 4,
        }),
        status: 'DRAFT',
      }),
    });

    const mixedDeck = build29BuiltInCardsPlusOneLive(liveId);

    // Draft card must NOT be tournament-legal
    await syncLiveCatalogFromD1(h.db as unknown as D1Database, true);
    const draftValidation = validateMultiplayerDeck(mixedDeck);
    assert.equal(draftValidation.valid, false);

    // Publish card via status endpoint -> now tournament-legal after syncLiveCatalogFromD1
    await h.api(`/api/admin/live-cards/cards/${liveId}/status`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({ status: 'PUBLISHED' }),
    });

    await syncLiveCatalogFromD1(h.db as unknown as D1Database);
    const pubValidation = validateMultiplayerDeck(mixedDeck);
    assert.equal(pubValidation.valid, true, `Expected valid deck, got: ${pubValidation.errors.join('; ')}`);
    assert.equal(pubValidation.cardDefinitions.length, 30);
    assert.ok(pubValidation.cardDefinitions.some((d) => d.id === liveId));

    // Verify GlobalLobbyDO automatically syncs from D1 and accepts a mixed live+built-in deck in JOIN_QUEUE
    clearLiveMultiplayerCards();
    invalidateLiveCatalogCache();

    const p1 = await h.connectLobbyClient('LiveTester1', mixedDeck);
    await p1.send({ type: 'JOIN_QUEUE', deck: mixedDeck });

    const msgs = p1.client.parsedSent();
    assert.ok(!msgs.some((m) => m.type === 'ERROR'), `Unexpected lobby error: ${JSON.stringify(msgs)}`);

    // Verify MatchRoomDO.initMatch also auto-syncs from D1 when starting a match with live cards
    clearLiveMultiplayerCards();
    invalidateLiveCatalogCache();

    const room = h.env.MATCH_ROOM.getByName('mp-live-test-01');
    const initRes = await room.initMatch({
      matchId: 'mp-live-test-01',
      battlefieldTheme: 'FILM_STUDIO',
      prngSeed: 42,
      p1: { name: 'LiveTester1', token: 'tok-1', deck: mixedDeck },
      p2: { name: 'LiveTester2', token: 'tok-2', deck: mixedDeck },
    });
    assert.equal(initRes.ok, true);
  });

  test('6. Daily check-in Shift Token idempotency across register, login, recover, and /api/auth/me without leaking internal fields', async () => {
    const h = createHarness();

    // Register grants +1 daily token immediately
    const reg = await h.api('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ displayTag: 'DailySpinner', pin: '1234' }),
    });
    assert.equal(reg.status, 201);
    assert.equal(reg.json.profile.shiftTokens, 1);
    assert.equal(reg.json.profile.slot_pity_misses, undefined);
    assert.equal(reg.json.profile.last_daily_token_day, undefined);

    const playerId = reg.json.profile.playerId;
    const token = reg.json.sessionToken;

    // Same-day /api/auth/me, login, and recover must NOT grant a second token
    const meSameDay = await h.api('/api/auth/me', {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(meSameDay.status, 200);
    assert.equal(meSameDay.json.profile.shiftTokens, 1);

    const loginSameDay = await h.api('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ displayTag: 'DailySpinner', pin: '1234' }),
    });
    assert.equal(loginSameDay.status, 200);
    assert.equal(loginSameDay.json.profile.shiftTokens, 1);

    // Simulate previous UTC day check-in -> /api/auth/me awards +1
    h.db!.sqlite
      .prepare('UPDATE players SET last_daily_token_day = ? WHERE player_id = ?')
      .run('2020-01-01', playerId);

    const meNextDay = await h.api('/api/auth/me', {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(meNextDay.status, 200);
    assert.equal(meNextDay.json.profile.shiftTokens, 2);

    // Simulate previous UTC day again -> recover awards +1
    h.db!.sqlite
      .prepare('UPDATE players SET last_daily_token_day = ? WHERE player_id = ?')
      .run('2020-01-02', playerId);

    const recoverNextDay = await h.api('/api/auth/recover', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        displayTag: 'DailySpinner',
        recoveryCode: reg.json.recoveryCode,
        newPin: '5678',
      }),
    });
    assert.equal(recoverNextDay.status, 200);
    assert.equal(recoverNextDay.json.profile.shiftTokens, 3);

    // Admin telemetry & public profile must NEVER leak slot_pity_misses or last_daily_token_day
    const adminTel = await h.api('/api/admin/telemetry', {
      headers: { 'X-Admin-Key': ADMIN_KEY },
    });
    assert.equal(adminTel.status, 200);
    assert.ok(!JSON.stringify(adminTel.json).includes('slot_pity_misses'));
    assert.ok(!JSON.stringify(adminTel.json).includes('last_daily_token_day'));

    const adminDetail = await h.api(`/api/admin/players/${encodeURIComponent(playerId)}`, {
      headers: { 'X-Admin-Key': ADMIN_KEY },
    });
    assert.equal(adminDetail.status, 200);
    assert.ok(!JSON.stringify(adminDetail.json).includes('slot_pity_misses'));
    assert.ok(!JSON.stringify(adminDetail.json).includes('last_daily_token_day'));
  });

  test('7. Online match grants +2 winner / +1 loser tokens with PostMatchRatingSummary and Story win claims are idempotent & capped at 10/UTC day', async () => {
    const h = createHarness();

    const reg1 = await h.api('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ displayTag: 'TokenWinner', pin: '1111' }),
    });
    const reg2 = await h.api('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ displayTag: 'TokenRunner', pin: '2222' }),
    });
    const p1Id = reg1.json.profile.playerId;
    const p2Id = reg2.json.profile.playerId;
    const p1Token = reg1.json.sessionToken;

    // Both start with 1 token from registration daily check-in
    const summary = await recordCompletedMatch(h.db as unknown as D1Database, {
      matchId: 'mp-token-01',
      p1: { accountId: p1Id, name: 'TokenWinner', supervisorId: 'bw-s1-001' },
      p2: { accountId: p2Id, name: 'TokenRunner', supervisorId: 'bw-s1-002' },
      winner: 'p1',
      finishReason: 'Shift Target Reached',
      turns: 6,
    });
    assert.ok(summary?.p1 && summary?.p2);
    assert.equal(summary.p1.tokensAwarded, 2);
    assert.equal(summary.p1.shiftTokensAfter, 3);
    assert.equal(summary.p2.tokensAwarded, 1);
    assert.equal(summary.p2.shiftTokensAfter, 2);

    // Draw grants +1 to each
    const drawSummary = await recordCompletedMatch(h.db as unknown as D1Database, {
      matchId: 'mp-token-draw',
      p1: { accountId: p1Id, name: 'TokenWinner' },
      p2: { accountId: p2Id, name: 'TokenRunner' },
      winner: null,
      finishReason: 'Draw',
      turns: 10,
    });
    assert.equal(drawSummary?.p1?.tokensAwarded, 1);
    assert.equal(drawSummary?.p1?.shiftTokensAfter, 4);
    assert.equal(drawSummary?.p2?.tokensAwarded, 1);
    assert.equal(drawSummary?.p2?.shiftTokensAfter, 3);

    // Story win token claims: requires auth, validates input, idempotent per matchId, capped at 10/UTC day
    const unauthStory = await h.api('/api/tokens/story-win', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ matchId: 'story-m1', encounterId: 's1-e1' }),
    });
    assert.equal(unauthStory.status, 401);

    const badStory = await h.api('/api/tokens/story-win', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${p1Token}` },
      body: JSON.stringify({ matchId: '', encounterId: 's1-e1' }),
    });
    assert.equal(badStory.status, 400);

    const story1 = await h.api('/api/tokens/story-win', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${p1Token}` },
      body: JSON.stringify({ matchId: 'story-m1', encounterId: 's1-e1' }),
    });
    assert.equal(story1.status, 200);
    assert.equal(story1.json.awarded, 1);
    assert.equal(story1.json.shiftTokens, 5);

    // Duplicate matchId -> awarded: 0, no extra token
    const story1Dup = await h.api('/api/tokens/story-win', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${p1Token}` },
      body: JSON.stringify({ matchId: 'story-m1', encounterId: 's1-e1' }),
    });
    assert.equal(story1Dup.status, 200);
    assert.equal(story1Dup.json.awarded, 0);
    assert.equal(story1Dup.json.shiftTokens, 5);

    // Claim 9 more distinct story wins (10 total today) -> 11th hits daily cap
    for (let i = 2; i <= 10; i++) {
      const claim = await h.api('/api/tokens/story-win', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${p1Token}` },
        body: JSON.stringify({ matchId: `story-m${i}`, encounterId: `s1-e${i}` }),
      });
      assert.equal(claim.status, 200);
      assert.equal(claim.json.awarded, 1);
      assert.equal(claim.json.shiftTokens, 4 + i);
    }

    const cappedClaim = await h.api('/api/tokens/story-win', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${p1Token}` },
      body: JSON.stringify({ matchId: 'story-m11', encounterId: 's2-e1' }),
    });
    assert.equal(cappedClaim.status, 200);
    assert.equal(cappedClaim.json.awarded, 0);
    assert.equal(cappedClaim.json.shiftTokens, 14);
  });

  test('8. LOCKED_PACK hiding, PvP ownership rejection, hidden fairness 5th-spin guarantee, and post-unlock catalog/PvP legality', async () => {
    const h = createHarness();
    const adminHeaders = {
      'Content-Type': 'application/json',
      'X-Admin-Key': ADMIN_KEY,
    };

    // Create 1 DIRECT pack card and 1 LOCKED_PACK card
    await h.api('/api/admin/live-cards/packs', {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        packId: 'pack-direct',
        name: 'Direct Expansion',
        deliveryMode: 'DIRECT',
        status: 'PUBLISHED',
      }),
    });
    await h.api('/api/admin/live-cards/cards', {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        playableCardId: 'live-direct-001',
        packId: 'pack-direct',
        definition: makeValidLiveCardDef('live-direct-001', { displayName: 'Direct Intern' }),
        status: 'PUBLISHED',
      }),
    });

    await h.api('/api/admin/live-cards/packs', {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        packId: 'pack-vault',
        name: 'Booking Vault',
        deliveryMode: 'LOCKED_PACK',
        status: 'PUBLISHED',
      }),
    });
    await h.api('/api/admin/live-cards/cards', {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        playableCardId: 'live-vault-001',
        packId: 'pack-vault',
        definition: makeValidLiveCardDef('live-vault-001', { displayName: 'Vault Dispatcher' }),
        frontImageBase64: SAMPLE_WEBP_BASE64,
        frontContentType: 'image/webp',
        status: 'PUBLISHED',
      }),
    });

    // Register two players (each starts with 1 daily token)
    const regOwner = await h.api('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ displayTag: 'VaultHunter', pin: '3333' }),
    });
    const regOther = await h.api('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ displayTag: 'RivalPlayer', pin: '4444' }),
    });
    const ownerId = regOwner.json.profile.playerId;
    const ownerToken = regOwner.json.sessionToken;
    const otherId = regOther.json.profile.playerId;
    const otherToken = regOther.json.sessionToken;

    // Anonymous and unowned catalog: live-direct-001 is in cards, live-vault-001 is ONLY in prizePoolCards
    const anonCat = await h.api('/api/live-cards');
    assert.equal(anonCat.status, 200);
    assert.equal(anonCat.headers.get('Cache-Control'), 'public, max-age=30');
    assert.deepEqual(
      anonCat.json.catalog.cards.map((c: any) => c.playableCardId),
      ['live-direct-001']
    );
    assert.equal(anonCat.json.catalog.prizePoolCards.length, 1);
    assert.equal(anonCat.json.catalog.prizePoolCards[0].playableCardId, 'live-vault-001');
    assert.equal(anonCat.json.catalog.prizePoolCards[0].name, 'Vault Dispatcher');
    assert.equal(anonCat.json.catalog.prizePoolCards[0].packId, 'pack-vault');
    assert.equal(anonCat.json.catalog.prizePoolCards[0].packName, 'Booking Vault');

    const unownedCat = await h.api('/api/live-cards', {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    assert.equal(unownedCat.headers.get('Cache-Control'), 'private, no-store');
    assert.deepEqual(unownedCat.json.catalog.unlockedLiveCardIds, []);
    assert.deepEqual(
      unownedCat.json.catalog.cards.map((c: any) => c.playableCardId),
      ['live-direct-001']
    );
    assert.equal(unownedCat.json.catalog.prizePoolCards.length, 1);

    // Unowned player & guest rejected in GlobalLobbyDO + MatchRoomDO when submitting LOCKED_PACK card
    const lockedDeck = build29BuiltInCardsPlusOneLive('live-vault-001');
    const legalDeck = build29BuiltInCardsPlusOneLive('live-direct-001');

    const lobbyOwner = await h.connectLobbyClient('VaultHunter', lockedDeck, ownerToken);
    await lobbyOwner.send({ type: 'JOIN_QUEUE', deck: lockedDeck });
    const queueErr = lobbyOwner.server.parsedSent().find((m) => m.type === 'ERROR');
    assert.equal(queueErr?.code, 'LOCKED_CARD_UNOWNED');

    const lobbyOther = await h.connectLobbyClient('RivalPlayer', legalDeck, otherToken);
    const otherSnap = lobbyOther.server.parsedSent().filter((m) => m.type === 'LOBBY_SNAPSHOT').pop();
    const otherClientId = otherSnap.players.find((p: any) => p.displayName === 'RivalPlayer').clientId;

    await lobbyOwner.send({ type: 'SEND_CHALLENGE', targetClientId: otherClientId, deck: lockedDeck });
    const chalErr = lobbyOwner.server.parsedSent().filter((m) => m.type === 'ERROR').pop();
    assert.equal(chalErr?.code, 'LOCKED_CARD_UNOWNED');

    // Also test RESPOND_CHALLENGE rejects unowned locked deck
    const ownerSnap = lobbyOwner.server.parsedSent().filter((m) => m.type === 'LOBBY_SNAPSHOT').pop();
    const ownerClientId = ownerSnap.players.find((p: any) => p.displayName === 'VaultHunter').clientId;
    await lobbyOther.send({ type: 'SEND_CHALLENGE', targetClientId: ownerClientId, deck: legalDeck });
    const incomingChal = lobbyOwner.server.parsedSent().find((m) => m.type === 'CHALLENGE_RECEIVED');
    assert.ok(incomingChal);
    await lobbyOwner.send({
      type: 'RESPOND_CHALLENGE',
      challengeId: incomingChal.challenge.challengeId,
      accept: true,
      deck: lockedDeck,
    });
    const respondErr = lobbyOwner.server.parsedSent().filter((m) => m.type === 'ERROR').pop();
    assert.equal(respondErr?.code, 'LOCKED_CARD_UNOWNED');

    // Unauthenticated prize spin returns 401
    const unauthSpin = await h.api('/api/slots/prize-spin', { method: 'POST' });
    assert.equal(unauthSpin.status, 401);

    // Also test MatchRoomDO.initMatch rejects unowned locked card
    const badRoom = h.env.MATCH_ROOM.getByName('mp-locked-reject');
    await assert.rejects(
      () =>
        badRoom.initMatch({
          matchId: 'mp-locked-reject',
          battlefieldTheme: 'FILM_STUDIO',
          prngSeed: 99,
          p1: { name: 'VaultHunter', token: 't1', deck: lockedDeck, accountId: ownerId },
          p2: { name: 'RivalPlayer', token: 't2', deck: legalDeck, accountId: otherId },
        }),
      /LOCKED_CARD_UNOWNED/
    );

    // 0 tokens -> rejected with 400 INSUFFICIENT_TOKENS
    h.db!.sqlite.prepare('UPDATE players SET shift_tokens = 0 WHERE player_id = ?').run(ownerId);
    const zeroSpin = await h.api('/api/slots/prize-spin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ownerToken}` },
      body: JSON.stringify({ deckCardIds: ['bw-s1-001', 'bw-s1-007', 'bw-s1-008'] }),
    });
    assert.equal(zeroSpin.status, 400);
    assert.equal(zeroSpin.json.code, 'INSUFFICIENT_TOKENS');

    // Give 5 tokens and spin up to 5 times; pity guarantee ensures unlock by 5th spin
    h.db!.sqlite
      .prepare('UPDATE players SET shift_tokens = 5, slot_pity_misses = 0 WHERE player_id = ?')
      .run(ownerId);

    let wonSpin: any = null;
    let spinsTaken = 0;
    for (let i = 0; i < 5; i++) {
      const spin = await h.api('/api/slots/prize-spin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ownerToken}` },
        body: JSON.stringify({ deckCardIds: ['bw-s1-001', 'bw-s1-007', 'bw-s1-008'] }),
      });
      assert.equal(spin.status, 200);
      spinsTaken++;
      assert.ok(!JSON.stringify(spin.json).includes('slot_pity_misses'));
      assert.equal(spin.json.result.remainingTokens, 5 - spinsTaken);
      assert.equal(spin.json.result.reelCards.length, 3);
      if (spin.json.result.won) {
        wonSpin = spin.json.result;
        assert.equal(spin.json.result.unlockedCard.playableCardId, 'live-vault-001');
        assert.equal(spin.json.result.reelCards[0].cardId, 'live-vault-001');
        assert.equal(spin.json.result.reelCards[1].cardId, 'live-vault-001');
        assert.equal(spin.json.result.reelCards[2].cardId, 'live-vault-001');
        break;
      } else {
        assert.equal(spin.json.result.unlockedCard, null);
        const [r0, r1, r2] = spin.json.result.reelCards;
        assert.ok(
          !(r0.cardId === r1.cardId && r1.cardId === r2.cardId),
          'Miss spin must never show 3 identical cards'
        );
      }
    }
    assert.ok(wonSpin, 'Hidden fairness must guarantee unlock within 5 spins');

    // Explicit test of pity >= 4 determinism: reset unlock, set slot_pity_misses = 4, 1 token -> guaranteed win!
    h.db!.sqlite.prepare('DELETE FROM player_unlocked_live_cards WHERE player_id = ?').run(ownerId);
    h.db!.sqlite
      .prepare('UPDATE players SET shift_tokens = 1, slot_pity_misses = 4 WHERE player_id = ?')
      .run(ownerId);
    const pitySpin = await h.api('/api/slots/prize-spin', {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    assert.equal(pitySpin.status, 200);
    assert.equal(pitySpin.json.result.won, true);
    assert.equal(pitySpin.json.result.remainingTokens, 0);
    assert.equal(pitySpin.json.result.unlockedCard.playableCardId, 'live-vault-001');

    // Verify slot_pity_misses reset to 0 after win
    const pityRow = h.db!.sqlite
      .prepare('SELECT slot_pity_misses FROM players WHERE player_id = ?')
      .get(ownerId) as { slot_pity_misses: number };
    assert.equal(pityRow.slot_pity_misses, 0);

    // Spinning again when all locked cards are owned -> 409 NO_PRIZE_CARDS without spending tokens
    h.db!.sqlite.prepare('UPDATE players SET shift_tokens = 2 WHERE player_id = ?').run(ownerId);
    const allOwnedSpin = await h.api('/api/slots/prize-spin', {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    assert.equal(allOwnedSpin.status, 409);
    assert.equal(allOwnedSpin.json.code, 'NO_PRIZE_CARDS');
    const tokensAfterNoPrize = h.db!.sqlite
      .prepare('SELECT shift_tokens FROM players WHERE player_id = ?')
      .get(ownerId) as { shift_tokens: number };
    assert.equal(tokensAfterNoPrize.shift_tokens, 2);

    // Authenticated catalog for owner now includes live-vault-001 in cards and empty prizePoolCards
    const ownedCat = await h.api('/api/live-cards', {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    assert.equal(ownedCat.status, 200);
    assert.equal(ownedCat.headers.get('Cache-Control'), 'private, no-store');
    assert.deepEqual(ownedCat.json.catalog.unlockedLiveCardIds, ['live-vault-001']);
    assert.equal(ownedCat.json.catalog.prizePoolCards.length, 0);
    assert.ok(ownedCat.json.catalog.cards.some((c: any) => c.playableCardId === 'live-vault-001'));

    // Rival still cannot see live-vault-001 in cards or use it in PvP
    const rivalCat = await h.api('/api/live-cards', {
      headers: { Authorization: `Bearer ${otherToken}` },
    });
    assert.deepEqual(rivalCat.json.catalog.unlockedLiveCardIds, []);
    assert.equal(rivalCat.json.catalog.prizePoolCards.length, 1);

    // Owner CAN now queue and start a MatchRoomDO match using live-vault-001!
    lobbyOwner.server.sent.length = 0;
    await lobbyOwner.send({ type: 'JOIN_QUEUE', deck: lockedDeck });
    const ownerQueueErr = lobbyOwner.server.parsedSent().find((m) => m.type === 'ERROR');
    assert.equal(ownerQueueErr, undefined);

    const okRoom = h.env.MATCH_ROOM.getByName('mp-locked-ok');
    const okInit = await okRoom.initMatch({
      matchId: 'mp-locked-ok',
      battlefieldTheme: 'FILM_STUDIO',
      prngSeed: 77,
      p1: { name: 'VaultHunter', token: 't1', deck: lockedDeck, accountId: ownerId },
      p2: { name: 'RivalPlayer', token: 't2', deck: legalDeck, accountId: otherId },
    });
    assert.equal(okInit.ok, true);
  });

  test('9. PUBLISHED card inside DRAFT LOCKED_PACK is NOT falsely blocked, and concurrent prize spin unlock race retries or refunds token', async () => {
    const h = createHarness();
    const adminHeaders = {
      'Content-Type': 'application/json',
      'X-Admin-Key': ADMIN_KEY,
    };

    // 1. Create a DRAFT LOCKED_PACK pack, and publish a card inside it while pack remains DRAFT
    await h.api('/api/admin/live-cards/packs', {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        packId: 'pack-draft-locked',
        name: 'Draft Vault Pack',
        deliveryMode: 'LOCKED_PACK',
        status: 'DRAFT',
      }),
    });
    await h.api('/api/admin/live-cards/cards', {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        playableCardId: 'live-draft-pack-card',
        packId: 'pack-draft-locked',
        definition: makeValidLiveCardDef('live-draft-pack-card', { displayName: 'Draft Vault Operator' }),
        status: 'PUBLISHED',
      }),
    });

    // Public catalog includes the published card in cards (not prizePoolCards)
    const pubCat = await h.api('/api/live-cards');
    assert.equal(pubCat.status, 200);
    assert.ok(pubCat.json.catalog.cards.some((c: any) => c.playableCardId === 'live-draft-pack-card'));
    assert.equal(pubCat.json.catalog.prizePoolCards.length, 0);

    // Ownership validation must NOT block this card
    const mixedDeck = build29BuiltInCardsPlusOneLive('live-draft-pack-card');
    const lockErr = await validatePlayerLockedLiveCardOwnership(
      h.db as unknown as D1Database,
      null,
      mixedDeck.cards
    );
    assert.equal(lockErr, null);

    // GlobalLobbyDO and MatchRoomDO must accept it for an unauthenticated/un-unlocked player
    const lobbyGuest = await h.connectLobbyClient('DraftPackUser', mixedDeck);
    await lobbyGuest.send({ type: 'JOIN_QUEUE', deck: mixedDeck });
    assert.equal(lobbyGuest.server.parsedSent().some((m) => m.type === 'ERROR'), false);

    const room = h.env.MATCH_ROOM.getByName('mp-draft-locked-ok');
    const initRes = await room.initMatch({
      matchId: 'mp-draft-locked-ok',
      battlefieldTheme: 'FILM_STUDIO',
      prngSeed: 123,
      p1: { name: 'DraftPackUser', token: 't1', deck: mixedDeck },
      p2: { name: 'DraftPackUser2', token: 't2', deck: mixedDeck },
    });
    assert.equal(initRes.ok, true);

    // 2. Concurrent prize spin unlock race:
    // Publish a real LOCKED_PACK with 1 card and give player 1 token + pity=4 (guaranteed win)
    await h.api('/api/admin/live-cards/packs', {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        packId: 'pack-race-vault',
        name: 'Race Vault',
        deliveryMode: 'LOCKED_PACK',
        status: 'PUBLISHED',
      }),
    });
    await h.api('/api/admin/live-cards/cards', {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        playableCardId: 'live-race-001',
        packId: 'pack-race-vault',
        definition: makeValidLiveCardDef('live-race-001', { displayName: 'Race Card One' }),
        status: 'PUBLISHED',
      }),
    });

    const reg = await h.api('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ displayTag: 'RaceSpinner', pin: '7777' }),
    });
    const playerId = reg.json.profile.playerId;
    h.db!.sqlite
      .prepare('UPDATE players SET shift_tokens = 1, slot_pity_misses = 4 WHERE player_id = ?')
      .run(playerId);

    // Wrap D1 prepare so right when executeSlotPrizeSpin attempts INSERT OR IGNORE,
    // a concurrent unlock of live-race-001 lands first -> changes = 0 -> token refunded + 409 NO_PRIZE_CARDS
    const realDb = h.db!;
    let injectedRace = false;
    const racingDb = {
      prepare(query: string) {
        const stmt = realDb.prepare(query);
        if (!injectedRace && query.includes('INSERT OR IGNORE INTO player_unlocked_live_cards')) {
          return {
            bind(...args: unknown[]) {
              const bound = stmt.bind(...args);
              return {
                first: bound.first.bind(bound),
                all: bound.all.bind(bound),
                raw: bound.raw.bind(bound),
                bind: bound.bind.bind(bound),
                async run() {
                  if (!injectedRace) {
                    injectedRace = true;
                    realDb.sqlite
                      .prepare(
                        `INSERT OR IGNORE INTO player_unlocked_live_cards (
                          player_id, playable_card_id, unlocked_at, source
                        ) VALUES (?, ?, ?, 'SLOT_PRIZE')`
                      )
                      .run(playerId, 'live-race-001', Date.now());
                  }
                  return bound.run();
                },
              };
            },
          };
        }
        return stmt;
      },
    } as unknown as D1Database;

    const raceRes = await executeSlotPrizeSpin(racingDb, 'https://arena.local', playerId);
    assert.equal(raceRes.ok, false);
    if (!raceRes.ok) {
      assert.equal(raceRes.status, 409);
      assert.equal(raceRes.code, 'NO_PRIZE_CARDS');
    }
    const tokenRowAfterRefund = realDb.sqlite
      .prepare('SELECT shift_tokens FROM players WHERE player_id = ?')
      .get(playerId) as { shift_tokens: number };
    assert.equal(tokenRowAfterRefund.shift_tokens, 1, 'Spent shift token must be refunded when concurrent race leaves no prize cards');

    // Also test 2-card pool where first selected card collides concurrently -> retries and unlocks 2nd card!
    await h.api('/api/admin/live-cards/cards', {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        playableCardId: 'live-race-002',
        packId: 'pack-race-vault',
        definition: makeValidLiveCardDef('live-race-002', { displayName: 'Race Card Two' }),
        status: 'PUBLISHED',
      }),
    });
    realDb.sqlite.prepare('DELETE FROM player_unlocked_live_cards WHERE player_id = ?').run(playerId);
    realDb.sqlite
      .prepare('UPDATE players SET shift_tokens = 1, slot_pity_misses = 4 WHERE player_id = ?')
      .run(playerId);

    let firstAttempt = true;
    const retryDb = {
      prepare(query: string) {
        const stmt = realDb.prepare(query);
        if (firstAttempt && query.includes('INSERT OR IGNORE INTO player_unlocked_live_cards')) {
          return {
            bind(...args: unknown[]) {
              const bound = stmt.bind(...args);
              return {
                first: bound.first.bind(bound),
                all: bound.all.bind(bound),
                raw: bound.raw.bind(bound),
                bind: bound.bind.bind(bound),
                async run() {
                  if (firstAttempt) {
                    firstAttempt = false;
                    const chosenCardId = String(args[1]);
                    realDb.sqlite
                      .prepare(
                        `INSERT OR IGNORE INTO player_unlocked_live_cards (
                          player_id, playable_card_id, unlocked_at, source
                        ) VALUES (?, ?, ?, 'SLOT_PRIZE')`
                      )
                      .run(playerId, chosenCardId, Date.now());
                  }
                  return bound.run();
                },
              };
            },
          };
        }
        return stmt;
      },
    } as unknown as D1Database;

    const retryRes = await executeSlotPrizeSpin(retryDb, 'https://arena.local', playerId);
    assert.equal(retryRes.ok, true);
    if (retryRes.ok) {
      assert.equal(retryRes.result.won, true);
      assert.ok(retryRes.result.unlockedCard !== null);
      assert.equal(retryRes.result.remainingTokens, 0);
    }
  });
});
