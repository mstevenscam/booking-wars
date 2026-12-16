/**
 * BOOKING WARS — Cloudflare D1 Live Cards, Packs & Art Asset Service
 *
 * Manages dynamic live cards, packs, and WebP/PNG/JPEG art assets in D1, and
 * synchronizes published live cards into the shared multiplayer catalog.
 * Zero external npm dependencies.
 */

import type { PlayableCardDefinition } from '../../src/ui/archive/types.js';
import { isSupervisorCard } from '../../src/ui/archive/cardAccessors.js';
import { resolveCardArtwork } from '../../src/ui/archive/cardArtworkRegistry.js';
import { OFFICIAL_SET_1_CARDS } from '../../src/ui/officialSet1.js';
import {
  convertSharedPlayableToEngineDef,
  getSharedMultiplayerPlayableCard,
  isBuiltInMultiplayerCardId,
  setLiveMultiplayerCards,
} from './catalog.js';
import type {
  LiveCardPackDeliveryMode,
  LiveCardPackSummary,
  LiveCardRecord,
  LiveCardsCatalogResponse,
  SlotPrizePoolCard,
  SlotPrizeReelItem,
  SlotPrizeSpinResult,
} from './protocol.js';

export const LIVE_CATALOG_CACHE_TTL_MS = 30_000;
export const MAX_LIVE_ASSET_BASE64_LEN = 360_000;

const ALLOWED_IMAGE_CONTENT_TYPES = new Set([
  'image/webp',
  'image/png',
  'image/jpeg',
]);

const VALID_ID_RE = /^[a-zA-Z0-9._:-]{2,80}$/;

let lastSyncedAt = 0;
let lastSyncedDb: D1Database | null = null;

interface LivePackRow {
  pack_id: string;
  name: string;
  description: string;
  delivery_mode: string;
  status: string;
  published_at: number | null;
  created_at: number;
  updated_at: number;
  card_count?: number;
}

interface LiveCardRow {
  playable_card_id: string;
  pack_id: string | null;
  definition_json: string;
  front_asset_id: string | null;
  back_asset_id: string | null;
  status: string;
  version: number;
  published_at: number | null;
  created_at: number;
  updated_at: number;
}

interface LiveAssetRow {
  asset_id: string;
  content_type: string;
  data_base64: string;
  byte_size: number;
  created_at: number;
}

export type LiveCardServiceFailure = {
  ok: false;
  status: number;
  code: string;
  error: string;
};

function normalizeOrigin(apiOrigin: string): string {
  return (apiOrigin || '').replace(/\/+$/, '');
}

function buildArtUrl(apiOrigin: string, assetId: string | null): string | null {
  if (!assetId) return null;
  const origin = normalizeOrigin(apiOrigin);
  return `${origin}/api/live-cards/art/${encodeURIComponent(assetId)}`;
}

function mapPackRow(row: LivePackRow): LiveCardPackSummary {
  const deliveryMode: LiveCardPackDeliveryMode =
    row.delivery_mode === 'LOCKED_PACK' ? 'LOCKED_PACK' : 'DIRECT';
  const status: 'DRAFT' | 'PUBLISHED' =
    row.status === 'PUBLISHED' ? 'PUBLISHED' : 'DRAFT';
  return {
    packId: row.pack_id,
    name: row.name,
    description: row.description ?? '',
    deliveryMode,
    status,
    cardCount: Number(row.card_count ?? 0),
    publishedAt: row.published_at ?? null,
    createdAt: Number(row.created_at),
    updatedAt: Number(row.updated_at),
  };
}

function mapCardRow(row: LiveCardRow, apiOrigin: string): LiveCardRecord | null {
  let definition: PlayableCardDefinition;
  try {
    definition = JSON.parse(row.definition_json) as PlayableCardDefinition;
  } catch {
    return null;
  }
  const status: 'DRAFT' | 'PUBLISHED' =
    row.status === 'PUBLISHED' ? 'PUBLISHED' : 'DRAFT';
  return {
    playableCardId: row.playable_card_id,
    packId: row.pack_id ?? null,
    definition,
    frontArtUrl: buildArtUrl(apiOrigin, row.front_asset_id),
    backArtUrl: buildArtUrl(apiOrigin, row.back_asset_id),
    status,
    version: Number(row.version ?? 1),
    publishedAt: row.published_at ?? null,
    updatedAt: Number(row.updated_at),
  };
}

export function invalidateLiveCatalogCache(): void {
  lastSyncedAt = 0;
  lastSyncedDb = null;
}

/**
 * Synchronizes published live cards from D1 into the in-memory multiplayer catalog.
 * Uses a 30-second cache per D1 binding unless `force = true`.
 */
export async function syncLiveCatalogFromD1(db: D1Database, force = false): Promise<void> {
  const now = Date.now();
  if (
    !force &&
    lastSyncedDb === db &&
    lastSyncedAt > 0 &&
    now - lastSyncedAt < LIVE_CATALOG_CACHE_TTL_MS
  ) {
    return;
  }

  try {
    const res = await db
      .prepare("SELECT definition_json FROM live_cards WHERE status = 'PUBLISHED'")
      .all<{ definition_json: string }>();

    const defs: PlayableCardDefinition[] = [];
    for (const row of res.results ?? []) {
      if (!row?.definition_json) continue;
      try {
        const parsed = JSON.parse(row.definition_json) as PlayableCardDefinition;
        if (parsed && typeof parsed === 'object') {
          defs.push(parsed);
        }
      } catch {
        // Skip malformed definition JSON safely
      }
    }

    setLiveMultiplayerCards(defs);
    lastSyncedAt = Date.now();
    lastSyncedDb = db;
  } catch {
    // Non-fatal when migration 0003 is not yet applied or D1 is transiently unavailable
  }
}

function isPlayableSupervisor(def: PlayableCardDefinition): boolean {
  const meta = def as PlayableCardDefinition & { subtype?: string; isSupervisor?: boolean };
  return (
    isSupervisorCard({
      rarity: def.rarity,
      subtype: meta.subtype,
      isSupervisor: meta.isSupervisor,
    }) ||
    (def.source !== 'OFFICIAL' &&
      meta.isSupervisor === undefined &&
      !meta.subtype &&
      String(def.rarity || '').trim().toUpperCase() === 'SUPERVISOR')
  );
}

function cryptoRandomInt(maxExclusive: number): number {
  if (maxExclusive <= 1) return 0;
  const buf = new Uint32Array(1);
  const limit = Math.floor(0x100000000 / maxExclusive) * maxExclusive;
  let val = 0;
  do {
    crypto.getRandomValues(buf);
    val = buf[0];
  } while (val >= limit);
  return val % maxExclusive;
}

function toLiveReelItem(card: LiveCardRecord, isNewPrize: boolean): SlotPrizeReelItem {
  return {
    cardId: card.playableCardId,
    name: card.definition.displayName,
    imageUrl: card.frontArtUrl || resolveCardArtwork(card.playableCardId) || '',
    isSupervisor: isPlayableSupervisor(card.definition),
    ...(isNewPrize ? { isNewPrize: true } : {}),
  };
}

export async function getPlayerUnlockedLiveCardIds(
  db: D1Database,
  playerId: string
): Promise<Set<string>> {
  const cleanId = typeof playerId === 'string' ? playerId.trim() : '';
  if (!cleanId) return new Set();
  const res = await db
    .prepare('SELECT playable_card_id FROM player_unlocked_live_cards WHERE player_id = ?')
    .bind(cleanId)
    .all<{ playable_card_id: string }>();
  const set = new Set<string>();
  for (const row of res.results ?? []) {
    if (row?.playable_card_id) {
      set.add(row.playable_card_id);
    }
  }
  return set;
}

export async function getLockedPackCardIds(db: D1Database): Promise<Set<string>> {
  const res = await db
    .prepare(
      `SELECT c.playable_card_id
       FROM live_cards c
       JOIN live_card_packs p ON p.pack_id = c.pack_id
       WHERE c.status = 'PUBLISHED'
         AND p.status = 'PUBLISHED'
         AND p.delivery_mode = 'LOCKED_PACK'`
    )
    .all<{ playable_card_id: string }>();
  const set = new Set<string>();
  for (const row of res.results ?? []) {
    if (row?.playable_card_id) {
      set.add(row.playable_card_id);
    }
  }
  return set;
}

export async function validatePlayerLockedLiveCardOwnership(
  db: D1Database,
  playerId: string | null | undefined,
  deckCards: ReadonlyArray<{ cardId: string; quantity: number }>
): Promise<string | null> {
  if (!db || !Array.isArray(deckCards) || deckCards.length === 0) return null;
  const lockedIds = await getLockedPackCardIds(db);
  if (lockedIds.size === 0) return null;

  const unlockedIds = playerId
    ? await getPlayerUnlockedLiveCardIds(db, playerId)
    : new Set<string>();

  for (const entry of deckCards) {
    if (!entry || Number(entry.quantity) <= 0 || typeof entry.cardId !== 'string') continue;
    const cardId = entry.cardId.trim();
    if (!cardId) continue;
    if (lockedIds.has(cardId) && !unlockedIds.has(cardId)) {
      let displayName = getSharedMultiplayerPlayableCard(cardId)?.displayName;
      if (!displayName) {
        const row = await db
          .prepare('SELECT definition_json FROM live_cards WHERE playable_card_id = ?')
          .bind(cardId)
          .first<{ definition_json: string }>();
        if (row?.definition_json) {
          try {
            const parsed = JSON.parse(row.definition_json) as { displayName?: string };
            if (parsed?.displayName) displayName = parsed.displayName;
          } catch {
            // Ignore malformed JSON
          }
        }
      }
      return `Card '${displayName || cardId}' must be unlocked via Booking Centre Slots Prize Spin before using it online.`;
    }
  }
  return null;
}

async function buildLiveCardsCatalog(
  db: D1Database,
  apiOrigin: string,
  includeDrafts: boolean,
  viewerPlayerId?: string | null
): Promise<LiveCardsCatalogResponse> {
  const packSql = includeDrafts
    ? `SELECT p.*, (SELECT COUNT(*) FROM live_cards c WHERE c.pack_id = p.pack_id) AS card_count
       FROM live_card_packs p
       ORDER BY p.updated_at DESC, p.created_at DESC`
    : `SELECT p.*, (SELECT COUNT(*) FROM live_cards c WHERE c.pack_id = p.pack_id AND c.status = 'PUBLISHED') AS card_count
       FROM live_card_packs p
       WHERE p.status = 'PUBLISHED'
       ORDER BY p.updated_at DESC, p.created_at DESC`;

  const cardSql = includeDrafts
    ? `SELECT * FROM live_cards ORDER BY updated_at DESC, created_at DESC`
    : `SELECT * FROM live_cards WHERE status = 'PUBLISHED' ORDER BY updated_at DESC, created_at DESC`;

  const [packRes, cardRes] = await Promise.all([
    db.prepare(packSql).all<LivePackRow>(),
    db.prepare(cardSql).all<LiveCardRow>(),
  ]);

  const packs = (packRes.results ?? []).map(mapPackRow);
  const allMappedCards: LiveCardRecord[] = [];
  for (const row of cardRes.results ?? []) {
    const mapped = mapCardRow(row, apiOrigin);
    if (mapped) {
      allMappedCards.push(mapped);
    }
  }

  let catalogVersion = 0;
  for (const p of packs) {
    if (p.updatedAt > catalogVersion) catalogVersion = p.updatedAt;
  }
  for (const c of allMappedCards) {
    if (c.updatedAt > catalogVersion) catalogVersion = c.updatedAt;
  }

  if (includeDrafts) {
    return {
      catalogVersion,
      packs,
      cards: allMappedCards,
    };
  }

  const packById = new Map<string, LiveCardPackSummary>(packs.map((p) => [p.packId, p]));
  const unlockedSet = viewerPlayerId
    ? await getPlayerUnlockedLiveCardIds(db, viewerPlayerId)
    : new Set<string>();

  const cards: LiveCardRecord[] = [];
  const prizePoolCards: SlotPrizePoolCard[] = [];

  for (const mapped of allMappedCards) {
    const pack = mapped.packId ? packById.get(mapped.packId) : undefined;
    if (pack && pack.deliveryMode === 'LOCKED_PACK') {
      if (viewerPlayerId && unlockedSet.has(mapped.playableCardId)) {
        cards.push(mapped);
      } else {
        prizePoolCards.push({
          playableCardId: mapped.playableCardId,
          name: mapped.definition.displayName,
          frontArtUrl: mapped.frontArtUrl,
          isSupervisor: isPlayableSupervisor(mapped.definition),
          packId: pack.packId,
          packName: pack.name,
        });
      }
    } else {
      cards.push(mapped);
    }
  }

  return {
    catalogVersion,
    packs,
    cards,
    prizePoolCards,
    ...(viewerPlayerId ? { unlockedLiveCardIds: Array.from(unlockedSet) } : {}),
  };
}

export async function getPublicLiveCardsCatalog(
  db: D1Database,
  apiOrigin: string,
  viewerPlayerId?: string | null
): Promise<LiveCardsCatalogResponse> {
  return buildLiveCardsCatalog(db, apiOrigin, false, viewerPlayerId);
}

export async function getAdminLiveCardsCatalog(
  db: D1Database,
  apiOrigin: string
): Promise<LiveCardsCatalogResponse> {
  return buildLiveCardsCatalog(db, apiOrigin, true);
}

export async function executeSlotPrizeSpin(
  db: D1Database,
  apiOrigin: string,
  playerId: string,
  deckCardIds?: string[]
): Promise<LiveCardServiceFailure | { ok: true; result: SlotPrizeSpinResult }> {
  const [lockedRowsRes, unlockedIds] = await Promise.all([
    db
      .prepare(
        `SELECT c.*
         FROM live_cards c
         JOIN live_card_packs p ON p.pack_id = c.pack_id
         WHERE c.status = 'PUBLISHED'
           AND p.status = 'PUBLISHED'
           AND p.delivery_mode = 'LOCKED_PACK'
         ORDER BY c.updated_at DESC, c.created_at DESC`
      )
      .all<LiveCardRow>(),
    getPlayerUnlockedLiveCardIds(db, playerId),
  ]);

  const unowned: LiveCardRecord[] = [];
  for (const row of lockedRowsRes.results ?? []) {
    if (unlockedIds.has(row.playable_card_id)) continue;
    const mapped = mapCardRow(row, apiOrigin);
    if (mapped) {
      unowned.push(mapped);
    }
  }

  if (unowned.length === 0) {
    return {
      ok: false,
      status: 409,
      code: 'NO_PRIZE_CARDS',
      error: 'You already unlocked all available prize cards!',
    };
  }

  const spendRes = await db
    .prepare(
      `UPDATE players
       SET shift_tokens = shift_tokens - 1
       WHERE player_id = ? AND shift_tokens >= 1`
    )
    .bind(playerId)
    .run();

  if ((spendRes.meta?.changes ?? 0) !== 1) {
    return {
      ok: false,
      status: 400,
      code: 'INSUFFICIENT_TOKENS',
      error: 'Play a match to earn a Shift Token before spinning for prizes.',
    };
  }

  const stateRow = await db
    .prepare('SELECT shift_tokens, slot_pity_misses FROM players WHERE player_id = ?')
    .bind(playerId)
    .first<{ shift_tokens: number; slot_pity_misses: number }>();

  const remainingTokens = Number(stateRow?.shift_tokens ?? 0);
  const slotPityMisses = Number(stateRow?.slot_pity_misses ?? 0);

  // Hidden server fairness: 22% base prize hit rate + guaranteed unlock by 5th spin
  const roll = cryptoRandomInt(100);
  const won = roll < 22 || slotPityMisses >= 4;

  if (won) {
    const remainingPool = [...unowned];
    let winCard: LiveCardRecord | null = null;

    while (remainingPool.length > 0) {
      const idx = cryptoRandomInt(remainingPool.length);
      const candidate = remainingPool[idx];
      const insertRes = await db
        .prepare(
          `INSERT OR IGNORE INTO player_unlocked_live_cards (
            player_id, playable_card_id, unlocked_at, source
          ) VALUES (?, ?, ?, 'SLOT_PRIZE')`
        )
        .bind(playerId, candidate.playableCardId, Date.now())
        .run();

      if (Number(insertRes.meta?.changes ?? 0) === 1) {
        winCard = candidate;
        break;
      }
      remainingPool.splice(idx, 1);
    }

    if (!winCard) {
      await db
        .prepare('UPDATE players SET shift_tokens = shift_tokens + 1 WHERE player_id = ?')
        .bind(playerId)
        .run();
      return {
        ok: false,
        status: 409,
        code: 'NO_PRIZE_CARDS',
        error: 'You already unlocked all available prize cards!',
      };
    }

    await db
      .prepare('UPDATE players SET slot_pity_misses = 0 WHERE player_id = ?')
      .bind(playerId)
      .run();

    const winItem = toLiveReelItem(winCard, true);
    return {
      ok: true,
      result: {
        won: true,
        remainingTokens,
        unlockedCard: winCard,
        reelCards: [winItem, winItem, winItem],
      },
    };
  }

  await db
    .prepare('UPDATE players SET slot_pity_misses = slot_pity_misses + 1 WHERE player_id = ?')
    .bind(playerId)
    .run();

  const reelPool: SlotPrizeReelItem[] = [];
  const seenIds = new Set<string>();

  for (const card of unowned) {
    if (!seenIds.has(card.playableCardId)) {
      seenIds.add(card.playableCardId);
      reelPool.push(toLiveReelItem(card, true));
    }
  }

  if (Array.isArray(deckCardIds) && deckCardIds.length > 0) {
    await syncLiveCatalogFromD1(db);
    for (const rawId of deckCardIds) {
      if (typeof rawId !== 'string') continue;
      const cardId = rawId.trim();
      if (!cardId || seenIds.has(cardId)) continue;
      const playable = getSharedMultiplayerPlayableCard(cardId);
      if (!playable) continue;
      seenIds.add(cardId);
      reelPool.push({
        cardId,
        name: playable.displayName,
        imageUrl: resolveCardArtwork(cardId) || '',
        isSupervisor: isPlayableSupervisor(playable),
      });
    }
  }

  if (reelPool.length < 3) {
    for (const official of OFFICIAL_SET_1_CARDS) {
      if (seenIds.has(official.playableCardId)) continue;
      seenIds.add(official.playableCardId);
      reelPool.push({
        cardId: official.playableCardId,
        name: official.displayName,
        imageUrl: resolveCardArtwork(official.playableCardId) || '',
        isSupervisor: isPlayableSupervisor(official),
      });
      if (reelPool.length >= 6) break;
    }
  }

  const i0 = reelPool[cryptoRandomInt(reelPool.length)];
  const i1 = reelPool[cryptoRandomInt(reelPool.length)];
  let i2 = reelPool[cryptoRandomInt(reelPool.length)];
  if (i0.cardId === i1.cardId && i1.cardId === i2.cardId) {
    const alternatives = reelPool.filter((item) => item.cardId !== i0.cardId);
    if (alternatives.length > 0) {
      i2 = alternatives[cryptoRandomInt(alternatives.length)];
    }
  }

  return {
    ok: true,
    result: {
      won: false,
      remainingTokens,
      unlockedCard: null,
      reelCards: [i0, i1, i2],
    },
  };
}

export async function upsertLivePack(
  db: D1Database,
  input: {
    packId?: unknown;
    name?: unknown;
    description?: unknown;
    deliveryMode?: unknown;
    status?: unknown;
  }
): Promise<LiveCardServiceFailure | { ok: true; pack: LiveCardPackSummary }> {
  const rawName = typeof input.name === 'string' ? input.name.trim() : '';
  if (rawName.length < 2 || rawName.length > 60) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_PACK_NAME',
      error: 'Pack name must be between 2 and 60 characters.',
    };
  }

  const description =
    typeof input.description === 'string' ? input.description.trim().slice(0, 500) : '';

  const deliveryModeRaw =
    input.deliveryMode === undefined || input.deliveryMode === null || input.deliveryMode === ''
      ? 'DIRECT'
      : String(input.deliveryMode).trim().toUpperCase();
  if (deliveryModeRaw !== 'DIRECT' && deliveryModeRaw !== 'LOCKED_PACK') {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_DELIVERY_MODE',
      error: "deliveryMode must be 'DIRECT' or 'LOCKED_PACK'.",
    };
  }
  const deliveryMode = deliveryModeRaw as LiveCardPackDeliveryMode;

  let packId = '';
  if (typeof input.packId === 'string' && input.packId.trim()) {
    packId = input.packId.trim();
    if (!VALID_ID_RE.test(packId)) {
      return {
        ok: false,
        status: 400,
        code: 'INVALID_PACK_ID',
        error: 'Pack ID must be 2–80 URL-safe characters.',
      };
    }
  } else {
    packId = `pack-${crypto.randomUUID().slice(0, 12)}`;
  }

  const existing = await db
    .prepare('SELECT * FROM live_card_packs WHERE pack_id = ?')
    .bind(packId)
    .first<LivePackRow>();

  let nextStatus: 'DRAFT' | 'PUBLISHED';
  if (input.status !== undefined && input.status !== null && input.status !== '') {
    const statusRaw = String(input.status).trim().toUpperCase();
    if (statusRaw !== 'DRAFT' && statusRaw !== 'PUBLISHED') {
      return {
        ok: false,
        status: 400,
        code: 'INVALID_STATUS',
        error: "status must be 'DRAFT' or 'PUBLISHED'.",
      };
    }
    nextStatus = statusRaw;
  } else {
    nextStatus = existing?.status === 'PUBLISHED' ? 'PUBLISHED' : 'DRAFT';
  }

  const now = Date.now();
  const createdAt = existing ? Number(existing.created_at) : now;
  const publishedAt =
    nextStatus === 'PUBLISHED' ? (existing?.published_at ?? now) : null;

  if (existing) {
    await db
      .prepare(
        `UPDATE live_card_packs
         SET name = ?, description = ?, delivery_mode = ?, status = ?, published_at = ?, updated_at = ?
         WHERE pack_id = ?`
      )
      .bind(rawName, description, deliveryMode, nextStatus, publishedAt, now, packId)
      .run();
  } else {
    await db
      .prepare(
        `INSERT INTO live_card_packs (
          pack_id, name, description, delivery_mode, status, published_at, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(packId, rawName, description, deliveryMode, nextStatus, publishedAt, createdAt, now)
      .run();
  }

  const countRow = await db
    .prepare('SELECT COUNT(*) AS cnt FROM live_cards WHERE pack_id = ?')
    .bind(packId)
    .first<{ cnt: number }>();

  invalidateLiveCatalogCache();

  return {
    ok: true,
    pack: {
      packId,
      name: rawName,
      description,
      deliveryMode,
      status: nextStatus,
      cardCount: Number(countRow?.cnt ?? 0),
      publishedAt,
      createdAt,
      updatedAt: now,
    },
  };
}

export async function publishLivePack(
  db: D1Database,
  packId: string,
  publish: boolean
): Promise<LiveCardServiceFailure | { ok: true; pack: LiveCardPackSummary; updatedCards: number }> {
  const cleanId = typeof packId === 'string' ? packId.trim() : '';
  if (!cleanId) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_PACK_ID',
      error: 'Pack ID is required.',
    };
  }

  const existing = await db
    .prepare('SELECT * FROM live_card_packs WHERE pack_id = ?')
    .bind(cleanId)
    .first<LivePackRow>();
  if (!existing) {
    return {
      ok: false,
      status: 404,
      code: 'PACK_NOT_FOUND',
      error: 'Pack not found.',
    };
  }

  const now = Date.now();
  const nextStatus: 'DRAFT' | 'PUBLISHED' = publish ? 'PUBLISHED' : 'DRAFT';
  const packPublishedAt = publish ? (existing.published_at ?? now) : null;

  await db
    .prepare(
      'UPDATE live_card_packs SET status = ?, published_at = ?, updated_at = ? WHERE pack_id = ?'
    )
    .bind(nextStatus, packPublishedAt, now, cleanId)
    .run();

  const cardsUpdate = publish
    ? await db
        .prepare(
          `UPDATE live_cards
           SET status = 'PUBLISHED', published_at = COALESCE(published_at, ?), updated_at = ?
           WHERE pack_id = ?`
        )
        .bind(now, now, cleanId)
        .run()
    : await db
        .prepare(
          `UPDATE live_cards
           SET status = 'DRAFT', published_at = NULL, updated_at = ?
           WHERE pack_id = ?`
        )
        .bind(now, cleanId)
        .run();

  const countRow = await db
    .prepare('SELECT COUNT(*) AS cnt FROM live_cards WHERE pack_id = ?')
    .bind(cleanId)
    .first<{ cnt: number }>();

  invalidateLiveCatalogCache();

  return {
    ok: true,
    pack: mapPackRow({
      ...existing,
      status: nextStatus,
      published_at: packPublishedAt,
      updated_at: now,
      card_count: Number(countRow?.cnt ?? 0),
    }),
    updatedCards: Number(cardsUpdate.meta?.changes ?? 0),
  };
}

export async function deleteLivePack(
  db: D1Database,
  packId: string
): Promise<LiveCardServiceFailure | { ok: true }> {
  const cleanId = typeof packId === 'string' ? packId.trim() : '';
  if (!cleanId) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_PACK_ID',
      error: 'Pack ID is required.',
    };
  }

  const existing = await db
    .prepare('SELECT pack_id FROM live_card_packs WHERE pack_id = ?')
    .bind(cleanId)
    .first<{ pack_id: string }>();
  if (!existing) {
    return {
      ok: false,
      status: 404,
      code: 'PACK_NOT_FOUND',
      error: 'Pack not found.',
    };
  }

  await db
    .prepare('UPDATE live_cards SET pack_id = NULL, updated_at = ? WHERE pack_id = ?')
    .bind(Date.now(), cleanId)
    .run();
  await db.prepare('DELETE FROM live_card_packs WHERE pack_id = ?').bind(cleanId).run();

  invalidateLiveCatalogCache();
  return { ok: true };
}

interface ParsedAssetData {
  contentType: string;
  dataBase64: string;
  byteSize: number;
}

function parseAndValidateAsset(
  rawBase64: unknown,
  rawContentType: unknown
): LiveCardServiceFailure | { ok: true; asset: ParsedAssetData } {
  if (typeof rawBase64 !== 'string') {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_ASSET',
      error: 'Image asset payload must be a base64 string.',
    };
  }

  let dataPart = rawBase64.trim();
  let detectedType: string | null = null;
  const dataUriMatch = /^data:([^;,]+);base64,(.+)$/is.exec(dataPart);
  if (dataUriMatch) {
    detectedType = dataUriMatch[1].trim().toLowerCase();
    dataPart = dataUriMatch[2];
  }

  const cleanBase64 = dataPart.replace(/\s+/g, '');
  if (!cleanBase64) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_ASSET',
      error: 'Image asset data cannot be empty.',
    };
  }

  if (cleanBase64.length > MAX_LIVE_ASSET_BASE64_LEN) {
    return {
      ok: false,
      status: 413,
      code: 'ASSET_TOO_LARGE',
      error: `Image base64 exceeds ${MAX_LIVE_ASSET_BASE64_LEN} character limit.`,
    };
  }

  let contentType: string;
  if (rawContentType !== undefined && rawContentType !== null) {
    if (typeof rawContentType !== 'string' || !rawContentType.trim()) {
      return {
        ok: false,
        status: 400,
        code: 'INVALID_ASSET',
        error: 'Image contentType must be image/webp, image/png, or image/jpeg.',
      };
    }
    contentType = rawContentType.trim().toLowerCase();
  } else {
    contentType = detectedType ?? 'image/webp';
  }

  if (!ALLOWED_IMAGE_CONTENT_TYPES.has(contentType)) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_ASSET',
      error: 'Image contentType must be image/webp, image/png, or image/jpeg.',
    };
  }

  let byteSize = 0;
  try {
    const decoded = atob(cleanBase64);
    byteSize = decoded.length;
  } catch {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_ASSET',
      error: 'Malformed base64 image payload.',
    };
  }

  if (byteSize <= 0) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_ASSET',
      error: 'Decoded image payload is empty.',
    };
  }

  return {
    ok: true,
    asset: {
      contentType,
      dataBase64: cleanBase64,
      byteSize,
    },
  };
}

async function cleanupOrphanAsset(db: D1Database, assetId: string | null | undefined): Promise<void> {
  if (!assetId) return;
  const stillReferenced = await db
    .prepare(
      'SELECT playable_card_id FROM live_cards WHERE front_asset_id = ? OR back_asset_id = ? LIMIT 1'
    )
    .bind(assetId, assetId)
    .first<{ playable_card_id: string }>();
  if (!stillReferenced) {
    await db.prepare('DELETE FROM live_card_assets WHERE asset_id = ?').bind(assetId).run();
  }
}

function normalizeLiveCardDefinition(
  rawDef: Record<string, unknown>,
  playableCardId: string,
  nowIso: string,
  existingCreatedAt?: string
): LiveCardServiceFailure | { ok: true; definition: PlayableCardDefinition } {
  const displayName =
    typeof rawDef.displayName === 'string' ? rawDef.displayName.trim() : '';
  const cardType =
    typeof rawDef.cardType === 'string' ? rawDef.cardType.trim() : '';
  const department =
    typeof rawDef.department === 'string' ? rawDef.department.trim() : '';

  if (!displayName || !cardType || !department) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_CARD_DEFINITION',
      error: 'Card definition requires non-empty displayName, cardType, and department.',
    };
  }

  const shiftCost = Number(rawDef.shiftCost);
  if (!Number.isFinite(shiftCost) || shiftCost < 0) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_CARD_DEFINITION',
      error: 'Card definition requires a valid non-negative shiftCost.',
    };
  }

  const attackNum =
    rawDef.attack !== undefined && rawDef.attack !== null ? Number(rawDef.attack) : undefined;
  const healthNum =
    rawDef.health !== undefined && rawDef.health !== null ? Number(rawDef.health) : undefined;
  const maxHealthNum =
    rawDef.maxHealth !== undefined && rawDef.maxHealth !== null
      ? Number(rawDef.maxHealth)
      : undefined;

  const efficiency =
    rawDef.efficiency !== undefined && rawDef.efficiency !== null && Number.isFinite(Number(rawDef.efficiency))
      ? Number(rawDef.efficiency)
      : attackNum !== undefined && Number.isFinite(attackNum)
        ? attackNum
        : 0;
  const stamina =
    rawDef.stamina !== undefined && rawDef.stamina !== null && Number.isFinite(Number(rawDef.stamina))
      ? Number(rawDef.stamina)
      : healthNum !== undefined && Number.isFinite(healthNum)
        ? healthNum
        : 0;
  const maxStamina =
    rawDef.maxStamina !== undefined && rawDef.maxStamina !== null && Number.isFinite(Number(rawDef.maxStamina))
      ? Number(rawDef.maxStamina)
      : maxHealthNum !== undefined && Number.isFinite(maxHealthNum)
        ? maxHealthNum
        : stamina;

  const keywords = Array.isArray(rawDef.keywords)
    ? rawDef.keywords.map((k) => String(k).trim()).filter(Boolean)
    : [];

  const normalized: PlayableCardDefinition = {
    ...(rawDef as unknown as PlayableCardDefinition),
    playableCardId,
    archiveId:
      typeof rawDef.archiveId === 'string' && rawDef.archiveId.trim()
        ? rawDef.archiveId.trim()
        : null,
    displayName,
    variationName:
      typeof rawDef.variationName === 'string' && rawDef.variationName.trim()
        ? rawDef.variationName.trim()
        : 'Live Release',
    cardType: cardType as PlayableCardDefinition['cardType'],
    rarity: (
      typeof rawDef.rarity === 'string' && rawDef.rarity.trim()
        ? rawDef.rarity.trim()
        : 'COMMON'
    ) as PlayableCardDefinition['rarity'],
    department: department as PlayableCardDefinition['department'],
    shiftCost,
    ...(attackNum !== undefined && Number.isFinite(attackNum) ? { attack: attackNum } : {}),
    ...(healthNum !== undefined && Number.isFinite(healthNum) ? { health: healthNum } : {}),
    ...(maxHealthNum !== undefined && Number.isFinite(maxHealthNum)
      ? { maxHealth: maxHealthNum }
      : {}),
    efficiency,
    stamina,
    maxStamina,
    keywords,
    abilityId:
      typeof rawDef.abilityId === 'string' && rawDef.abilityId.trim()
        ? rawDef.abilityId.trim()
        : null,
    abilityName:
      typeof rawDef.abilityName === 'string' && rawDef.abilityName.trim()
        ? rawDef.abilityName.trim()
        : null,
    abilityDesc:
      typeof rawDef.abilityDesc === 'string' && rawDef.abilityDesc.trim()
        ? rawDef.abilityDesc.trim()
        : null,
    flavor: typeof rawDef.flavor === 'string' ? rawDef.flavor : '',
    isUnique: rawDef.isUnique === true,
    isActive: rawDef.isActive !== false,
    source: rawDef.source === 'OFFICIAL' ? 'OFFICIAL' : 'IMPORTED',
    createdAt:
      existingCreatedAt ??
      (typeof rawDef.createdAt === 'string' && rawDef.createdAt ? rawDef.createdAt : nowIso),
    updatedAt: nowIso,
  };

  try {
    convertSharedPlayableToEngineDef(normalized);
  } catch (err) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_CARD_DEFINITION',
      error: err instanceof Error ? err.message : 'Card failed engine validation.',
    };
  }

  return { ok: true, definition: normalized };
}

export async function upsertLiveCard(
  db: D1Database,
  params: {
    playableCardId?: unknown;
    packId?: unknown;
    definition?: unknown;
    status?: unknown;
    frontImageBase64?: unknown;
    frontContentType?: unknown;
    backImageBase64?: unknown;
    backContentType?: unknown;
  },
  apiOrigin = ''
): Promise<LiveCardServiceFailure | { ok: true; card: LiveCardRecord }> {
  const rawDef = params.definition;
  if (!rawDef || typeof rawDef !== 'object' || Array.isArray(rawDef)) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_CARD_DEFINITION',
      error: 'definition object is required.',
    };
  }
  const defObj = rawDef as Record<string, unknown>;

  let playableCardId = '';
  if (typeof params.playableCardId === 'string' && params.playableCardId.trim()) {
    playableCardId = params.playableCardId.trim();
  } else if (typeof defObj.playableCardId === 'string' && defObj.playableCardId.trim()) {
    playableCardId = defObj.playableCardId.trim();
  } else {
    playableCardId = `live-${crypto.randomUUID().slice(0, 12)}`;
  }

  if (!VALID_ID_RE.test(playableCardId)) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_CARD_ID',
      error: 'playableCardId must be 2–80 URL-safe characters.',
    };
  }

  if (isBuiltInMultiplayerCardId(playableCardId)) {
    return {
      ok: false,
      status: 409,
      code: 'BUILTIN_ID_COLLISION',
      error: `Card ID '${playableCardId}' collides with a built-in catalog card.`,
    };
  }

  const existing = await db
    .prepare('SELECT * FROM live_cards WHERE playable_card_id = ?')
    .bind(playableCardId)
    .first<LiveCardRow>();

  let existingCreatedAtIso: string | undefined;
  if (existing) {
    try {
      const prevDef = JSON.parse(existing.definition_json) as { createdAt?: string };
      if (typeof prevDef?.createdAt === 'string' && prevDef.createdAt) {
        existingCreatedAtIso = prevDef.createdAt;
      }
    } catch {
      // Ignore parse error
    }
  }

  const now = Date.now();
  const nowIso = new Date(now).toISOString();

  const defResult = normalizeLiveCardDefinition(
    defObj,
    playableCardId,
    nowIso,
    existingCreatedAtIso
  );
  if (!defResult.ok) return defResult;

  let nextStatus: 'DRAFT' | 'PUBLISHED';
  if (params.status !== undefined && params.status !== null && params.status !== '') {
    const statusRaw = String(params.status).trim().toUpperCase();
    if (statusRaw !== 'DRAFT' && statusRaw !== 'PUBLISHED') {
      return {
        ok: false,
        status: 400,
        code: 'INVALID_STATUS',
        error: "status must be 'DRAFT' or 'PUBLISHED'.",
      };
    }
    nextStatus = statusRaw;
  } else {
    nextStatus = existing?.status === 'PUBLISHED' ? 'PUBLISHED' : 'DRAFT';
  }

  let nextPackId: string | null = existing?.pack_id ?? null;
  if ('packId' in params && params.packId !== undefined) {
    if (params.packId === null || params.packId === '') {
      nextPackId = null;
    } else if (typeof params.packId === 'string' && params.packId.trim()) {
      const candidatePackId = params.packId.trim();
      const packExists = await db
        .prepare('SELECT pack_id FROM live_card_packs WHERE pack_id = ?')
        .bind(candidatePackId)
        .first<{ pack_id: string }>();
      if (!packExists) {
        return {
          ok: false,
          status: 404,
          code: 'PACK_NOT_FOUND',
          error: 'Specified packId does not exist.',
        };
      }
      nextPackId = candidatePackId;
    } else {
      return {
        ok: false,
        status: 400,
        code: 'INVALID_PACK_ID',
        error: 'packId must be a valid string or null.',
      };
    }
  }

  let frontAssetParsed: ParsedAssetData | null = null;
  let clearFrontAsset = false;
  if (params.frontImageBase64 !== undefined) {
    if (params.frontImageBase64 === null || params.frontImageBase64 === '') {
      clearFrontAsset = true;
    } else {
      const parsed = parseAndValidateAsset(params.frontImageBase64, params.frontContentType);
      if (!parsed.ok) return parsed;
      frontAssetParsed = parsed.asset;
    }
  }

  let backAssetParsed: ParsedAssetData | null = null;
  let clearBackAsset = false;
  if (params.backImageBase64 !== undefined) {
    if (params.backImageBase64 === null || params.backImageBase64 === '') {
      clearBackAsset = true;
    } else {
      const parsed = parseAndValidateAsset(params.backImageBase64, params.backContentType);
      if (!parsed.ok) return parsed;
      backAssetParsed = parsed.asset;
    }
  }

  const insertedAssetIds: string[] = [];
  const supersededAssetIds: string[] = [];

  let nextFrontAssetId: string | null = existing?.front_asset_id ?? null;
  let nextBackAssetId: string | null = existing?.back_asset_id ?? null;

  try {
    if (frontAssetParsed) {
      const assetId = `asset-${crypto.randomUUID()}`;
      await db
        .prepare(
          `INSERT INTO live_card_assets (asset_id, content_type, data_base64, byte_size, created_at)
           VALUES (?, ?, ?, ?, ?)`
        )
        .bind(
          assetId,
          frontAssetParsed.contentType,
          frontAssetParsed.dataBase64,
          frontAssetParsed.byteSize,
          now
        )
        .run();
      insertedAssetIds.push(assetId);
      if (existing?.front_asset_id) {
        supersededAssetIds.push(existing.front_asset_id);
      }
      nextFrontAssetId = assetId;
    } else if (clearFrontAsset) {
      if (existing?.front_asset_id) {
        supersededAssetIds.push(existing.front_asset_id);
      }
      nextFrontAssetId = null;
    }

    if (backAssetParsed) {
      const assetId = `asset-${crypto.randomUUID()}`;
      await db
        .prepare(
          `INSERT INTO live_card_assets (asset_id, content_type, data_base64, byte_size, created_at)
           VALUES (?, ?, ?, ?, ?)`
        )
        .bind(
          assetId,
          backAssetParsed.contentType,
          backAssetParsed.dataBase64,
          backAssetParsed.byteSize,
          now
        )
        .run();
      insertedAssetIds.push(assetId);
      if (existing?.back_asset_id) {
        supersededAssetIds.push(existing.back_asset_id);
      }
      nextBackAssetId = assetId;
    } else if (clearBackAsset) {
      if (existing?.back_asset_id) {
        supersededAssetIds.push(existing.back_asset_id);
      }
      nextBackAssetId = null;
    }

    const definitionJson = JSON.stringify(defResult.definition);
    const nextVersion = existing ? Number(existing.version ?? 1) + 1 : 1;
    const publishedAt =
      nextStatus === 'PUBLISHED' ? (existing?.published_at ?? now) : null;

    if (existing) {
      await db
        .prepare(
          `UPDATE live_cards
           SET pack_id = ?, definition_json = ?, front_asset_id = ?, back_asset_id = ?,
               status = ?, version = ?, published_at = ?, updated_at = ?
           WHERE playable_card_id = ?`
        )
        .bind(
          nextPackId,
          definitionJson,
          nextFrontAssetId,
          nextBackAssetId,
          nextStatus,
          nextVersion,
          publishedAt,
          now,
          playableCardId
        )
        .run();
    } else {
      await db
        .prepare(
          `INSERT INTO live_cards (
            playable_card_id, pack_id, definition_json, front_asset_id, back_asset_id,
            status, version, published_at, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(
          playableCardId,
          nextPackId,
          definitionJson,
          nextFrontAssetId,
          nextBackAssetId,
          nextStatus,
          nextVersion,
          publishedAt,
          now,
          now
        )
        .run();
    }

    for (const oldId of supersededAssetIds) {
      await cleanupOrphanAsset(db, oldId);
    }

    invalidateLiveCatalogCache();

    return {
      ok: true,
      card: {
        playableCardId,
        packId: nextPackId,
        definition: defResult.definition,
        frontArtUrl: buildArtUrl(apiOrigin, nextFrontAssetId),
        backArtUrl: buildArtUrl(apiOrigin, nextBackAssetId),
        status: nextStatus,
        version: nextVersion,
        publishedAt,
        updatedAt: now,
      },
    };
  } catch (err) {
    for (const newId of insertedAssetIds) {
      await cleanupOrphanAsset(db, newId).catch(() => {});
    }
    throw err;
  }
}

export async function setLiveCardStatus(
  db: D1Database,
  playableCardId: string,
  input: { status?: unknown; packId?: unknown },
  apiOrigin = ''
): Promise<LiveCardServiceFailure | { ok: true; card: LiveCardRecord }> {
  const cleanId = typeof playableCardId === 'string' ? playableCardId.trim() : '';
  if (!cleanId) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_CARD_ID',
      error: 'playableCardId is required.',
    };
  }

  const existing = await db
    .prepare('SELECT * FROM live_cards WHERE playable_card_id = ?')
    .bind(cleanId)
    .first<LiveCardRow>();
  if (!existing) {
    return {
      ok: false,
      status: 404,
      code: 'CARD_NOT_FOUND',
      error: 'Live card not found.',
    };
  }

  let nextStatus: 'DRAFT' | 'PUBLISHED' =
    existing.status === 'PUBLISHED' ? 'PUBLISHED' : 'DRAFT';
  if (input.status !== undefined && input.status !== null && input.status !== '') {
    const raw = String(input.status).trim().toUpperCase();
    if (raw !== 'DRAFT' && raw !== 'PUBLISHED') {
      return {
        ok: false,
        status: 400,
        code: 'INVALID_STATUS',
        error: "status must be 'DRAFT' or 'PUBLISHED'.",
      };
    }
    nextStatus = raw;
  }

  let nextPackId: string | null = existing.pack_id ?? null;
  if ('packId' in input && input.packId !== undefined) {
    if (input.packId === null || input.packId === '') {
      nextPackId = null;
    } else if (typeof input.packId === 'string' && input.packId.trim()) {
      const candidatePackId = input.packId.trim();
      const packExists = await db
        .prepare('SELECT pack_id FROM live_card_packs WHERE pack_id = ?')
        .bind(candidatePackId)
        .first<{ pack_id: string }>();
      if (!packExists) {
        return {
          ok: false,
          status: 404,
          code: 'PACK_NOT_FOUND',
          error: 'Specified packId does not exist.',
        };
      }
      nextPackId = candidatePackId;
    } else {
      return {
        ok: false,
        status: 400,
        code: 'INVALID_PACK_ID',
        error: 'packId must be a valid string or null.',
      };
    }
  }

  const now = Date.now();
  const publishedAt =
    nextStatus === 'PUBLISHED' ? (existing.published_at ?? now) : null;

  await db
    .prepare(
      `UPDATE live_cards
       SET status = ?, pack_id = ?, published_at = ?, updated_at = ?
       WHERE playable_card_id = ?`
    )
    .bind(nextStatus, nextPackId, publishedAt, now, cleanId)
    .run();

  invalidateLiveCatalogCache();

  const updatedRow: LiveCardRow = {
    ...existing,
    status: nextStatus,
    pack_id: nextPackId,
    published_at: publishedAt,
    updated_at: now,
  };
  const mapped = mapCardRow(updatedRow, apiOrigin);
  if (!mapped) {
    return {
      ok: false,
      status: 500,
      code: 'CORRUPT_CARD_DEFINITION',
      error: 'Stored card definition could not be parsed.',
    };
  }
  return { ok: true, card: mapped };
}

export async function deleteLiveCard(
  db: D1Database,
  playableCardId: string
): Promise<LiveCardServiceFailure | { ok: true }> {
  const cleanId = typeof playableCardId === 'string' ? playableCardId.trim() : '';
  if (!cleanId) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_CARD_ID',
      error: 'playableCardId is required.',
    };
  }

  const existing = await db
    .prepare(
      'SELECT playable_card_id, front_asset_id, back_asset_id FROM live_cards WHERE playable_card_id = ?'
    )
    .bind(cleanId)
    .first<{
      playable_card_id: string;
      front_asset_id: string | null;
      back_asset_id: string | null;
    }>();
  if (!existing) {
    return {
      ok: false,
      status: 404,
      code: 'CARD_NOT_FOUND',
      error: 'Live card not found.',
    };
  }

  await db
    .prepare('DELETE FROM live_cards WHERE playable_card_id = ?')
    .bind(cleanId)
    .run();

  await cleanupOrphanAsset(db, existing.front_asset_id);
  await cleanupOrphanAsset(db, existing.back_asset_id);

  invalidateLiveCatalogCache();
  return { ok: true };
}

export async function getLiveCardAsset(
  db: D1Database,
  assetId: string
): Promise<{ bytes: Uint8Array; contentType: string } | null> {
  const cleanId = typeof assetId === 'string' ? assetId.trim() : '';
  if (!cleanId) return null;

  const row = await db
    .prepare('SELECT content_type, data_base64 FROM live_card_assets WHERE asset_id = ?')
    .bind(cleanId)
    .first<Pick<LiveAssetRow, 'content_type' | 'data_base64'>>();
  if (!row || !row.data_base64) return null;

  const binary = atob(row.data_base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return {
    bytes,
    contentType: row.content_type || 'image/webp',
  };
}
