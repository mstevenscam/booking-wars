/**
 * BOOKING WARS — Cloudflare Worker Entry Router
 */

import { GlobalLobbyDO, type Env } from './GlobalLobbyDO.js';
import { MatchRoomDO } from './MatchRoomDO.js';
import {
  checkTagAvailability,
  claimStoryVictoryToken,
  getAdminPlayerDetail,
  getAdminTelemetry,
  getLeaderboard,
  getPlayerMatchRecords,
  getPlayerSave,
  getPublicPlayerProfile,
  grantDailyCheckInTokenIfEligible,
  loginPlayer,
  logoutSession,
  recordPlayerSession,
  recoverPlayerPin,
  registerPlayer,
  reportSlotHighScore,
  resolveSession,
  upsertPlayerSave,
  verifyAdminKey,
} from './d1AccountService.js';
import {
  deleteLiveCard,
  deleteLivePack,
  executeSlotPrizeSpin,
  getAdminLiveCardsCatalog,
  getLiveCardAsset,
  getPublicLiveCardsCatalog,
  publishLivePack,
  setLiveCardStatus,
  upsertLiveCard,
  upsertLivePack,
} from './liveCardService.js';
import type { LiveLobbyPresenceEntry } from './protocol.js';

export { GlobalLobbyDO, MatchRoomDO };

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Admin-Key',
};

const MATCH_ID_RE = /^mp-[a-zA-Z0-9_-]{4,32}$/;

function jsonResponse(
  payload: unknown,
  status = 200,
  extraHeaders?: Record<string, string>
): Response {
  return Response.json(payload, {
    status,
    headers: extraHeaders ? { ...CORS_HEADERS, ...extraHeaders } : CORS_HEADERS,
  });
}

function decodePathSegment(raw: string): string | null {
  if (!raw) return null;
  try {
    const decoded = decodeURIComponent(raw).trim();
    return decoded || null;
  } catch {
    return null;
  }
}

function extractBearerToken(request: Request): string | null {
  const header = request.headers.get('Authorization');
  if (!header) return null;
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  return match ? match[1].trim() || null : null;
}

async function readJsonBody(request: Request): Promise<Record<string, unknown> | null> {
  try {
    const parsed = await request.json();
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return null;
    }
    return parsed as Record<string, unknown>;
  } catch {
    return null;
  }
}

async function requireAuthenticatedSession(request: Request, db: D1Database) {
  const token = extractBearerToken(request);
  if (!token) return null;
  return resolveSession(db, token);
}

async function fetchLiveLobbyPresence(env: Env): Promise<LiveLobbyPresenceEntry[]> {
  try {
    return await env.GLOBAL_LOBBY.getByName('global-lobby').getLivePresenceSnapshot();
  } catch {
    return [];
  }
}

function authorizeAdminRequest(request: Request, env: Env): Response | null {
  if (!env.ADMIN_DASHBOARD_KEY) {
    return jsonResponse(
      {
        ok: false,
        code: 'ADMIN_KEY_UNCONFIGURED',
        error: 'Admin dashboard secret not configured.',
      },
      503
    );
  }
  if (!verifyAdminKey(request.headers.get('X-Admin-Key'), env.ADMIN_DASHBOARD_KEY)) {
    return jsonResponse(
      {
        ok: false,
        code: 'UNAUTHORIZED',
        error: 'Invalid admin access key.',
      },
      401
    );
  }
  return null;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    const url = new URL(request.url);
    const { pathname } = url;

    if (pathname === '/health' || pathname === '/api/info') {
      return jsonResponse({
        ok: true,
        service: 'booking-wars-arena',
        timestamp: Date.now(),
      });
    }

    if (pathname === '/ws/lobby') {
      const stub = env.GLOBAL_LOBBY.getByName('global-lobby');
      return stub.fetch(request);
    }

    if (pathname.startsWith('/ws/match/')) {
      const matchId = pathname.slice('/ws/match/'.length).replace(/\/+$/, '');
      if (!MATCH_ID_RE.test(matchId)) {
        return new Response('Invalid match ID', { status: 400, headers: CORS_HEADERS });
      }
      const stub = env.MATCH_ROOM.getByName(matchId);
      return stub.fetch(request);
    }

    if (pathname.startsWith('/api/')) {
      if (request.method === 'GET' && pathname === '/api/live-cards') {
        const db = env.BOOKING_WARS_DB;
        const token = db ? extractBearerToken(request) : null;
        const viewerSession = db && token ? await resolveSession(db, token) : null;
        const viewerPlayerId = viewerSession?.profile.playerId ?? null;
        const catalog = db
          ? await getPublicLiveCardsCatalog(db, url.origin, viewerPlayerId)
          : { catalogVersion: 0, packs: [], cards: [] };
        return jsonResponse(
          { ok: true, catalog },
          200,
          { 'Cache-Control': viewerPlayerId ? 'private, no-store' : 'public, max-age=30' }
        );
      }

      if (request.method === 'GET' && pathname.startsWith('/api/live-cards/art/')) {
        const rawAssetId = pathname.slice('/api/live-cards/art/'.length).replace(/\/+$/, '');
        const assetId = decodePathSegment(rawAssetId);
        if (!assetId || !env.BOOKING_WARS_DB) {
          return new Response('Not found', { status: 404, headers: CORS_HEADERS });
        }
        const asset = await getLiveCardAsset(env.BOOKING_WARS_DB, assetId);
        if (!asset) {
          return new Response('Not found', { status: 404, headers: CORS_HEADERS });
        }
        return new Response(asset.bytes as unknown as BodyInit, {
          status: 200,
          headers: {
            ...CORS_HEADERS,
            'Content-Type': asset.contentType,
            'Cache-Control': 'public, max-age=31536000, immutable',
          },
        });
      }

      if (pathname === '/api/admin/live-cards' || pathname.startsWith('/api/admin/live-cards/')) {
        const authErr = authorizeAdminRequest(request, env);
        if (authErr) return authErr;

        const db = env.BOOKING_WARS_DB;
        if (!db) {
          return jsonResponse(
            {
              ok: false,
              code: 'DB_UNAVAILABLE',
              error: 'Account database is not bound on this Worker.',
            },
            503
          );
        }

        if (request.method === 'GET' && pathname === '/api/admin/live-cards') {
          const catalog = await getAdminLiveCardsCatalog(db, url.origin);
          return jsonResponse({ ok: true, catalog }, 200);
        }

        if (request.method === 'POST' && pathname === '/api/admin/live-cards/packs') {
          const body = await readJsonBody(request);
          if (!body) {
            return jsonResponse({ ok: false, code: 'INVALID_JSON', error: 'Invalid JSON body.' }, 400);
          }
          const res = await upsertLivePack(db, {
            packId: body.packId,
            name: body.name,
            description: body.description,
            deliveryMode: body.deliveryMode,
            status: body.status,
          });
          if (!res.ok) {
            return jsonResponse({ ok: false, code: res.code, error: res.error }, res.status);
          }
          return jsonResponse({ ok: true, pack: res.pack }, 200);
        }

        const publishPackMatch = /^\/api\/admin\/live-cards\/packs\/([^/]+)\/publish\/?$/.exec(pathname);
        if (request.method === 'POST' && publishPackMatch) {
          const packId = decodePathSegment(publishPackMatch[1]);
          if (!packId) {
            return jsonResponse({ ok: false, code: 'INVALID_PACK_ID', error: 'Pack ID required.' }, 400);
          }
          let publish = true;
          const rawText = await request.text();
          if (rawText.trim()) {
            try {
              const parsed = JSON.parse(rawText) as Record<string, unknown>;
              if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
                return jsonResponse({ ok: false, code: 'INVALID_JSON', error: 'Invalid JSON body.' }, 400);
              }
              if (typeof parsed.publish === 'boolean') {
                publish = parsed.publish;
              } else if (typeof parsed.status === 'string') {
                publish = parsed.status.trim().toUpperCase() === 'PUBLISHED';
              }
            } catch {
              return jsonResponse({ ok: false, code: 'INVALID_JSON', error: 'Invalid JSON body.' }, 400);
            }
          }
          const res = await publishLivePack(db, packId, publish);
          if (!res.ok) {
            return jsonResponse({ ok: false, code: res.code, error: res.error }, res.status);
          }
          return jsonResponse({ ok: true, pack: res.pack, updatedCards: res.updatedCards }, 200);
        }

        const deletePackMatch = /^\/api\/admin\/live-cards\/packs\/([^/]+)\/?$/.exec(pathname);
        if (request.method === 'DELETE' && deletePackMatch) {
          const packId = decodePathSegment(deletePackMatch[1]);
          if (!packId) {
            return jsonResponse({ ok: false, code: 'INVALID_PACK_ID', error: 'Pack ID required.' }, 400);
          }
          const res = await deleteLivePack(db, packId);
          if (!res.ok) {
            return jsonResponse({ ok: false, code: res.code, error: res.error }, res.status);
          }
          return jsonResponse({ ok: true }, 200);
        }

        if (request.method === 'POST' && pathname === '/api/admin/live-cards/cards') {
          const body = await readJsonBody(request);
          if (!body) {
            return jsonResponse({ ok: false, code: 'INVALID_JSON', error: 'Invalid JSON body.' }, 400);
          }
          const res = await upsertLiveCard(
            db,
            {
              playableCardId: body.playableCardId,
              packId: body.packId,
              definition: body.definition,
              status: body.status,
              frontImageBase64: body.frontImageBase64,
              frontContentType: body.frontContentType,
              backImageBase64: body.backImageBase64,
              backContentType: body.backContentType,
            },
            url.origin
          );
          if (!res.ok) {
            return jsonResponse({ ok: false, code: res.code, error: res.error }, res.status);
          }
          return jsonResponse({ ok: true, card: res.card }, 200);
        }

        const cardStatusMatch = /^\/api\/admin\/live-cards\/cards\/([^/]+)\/status\/?$/.exec(pathname);
        if (request.method === 'POST' && cardStatusMatch) {
          const cardId = decodePathSegment(cardStatusMatch[1]);
          if (!cardId) {
            return jsonResponse({ ok: false, code: 'INVALID_CARD_ID', error: 'Card ID required.' }, 400);
          }
          const body = await readJsonBody(request);
          if (!body) {
            return jsonResponse({ ok: false, code: 'INVALID_JSON', error: 'Invalid JSON body.' }, 400);
          }
          const res = await setLiveCardStatus(
            db,
            cardId,
            { status: body.status, packId: body.packId },
            url.origin
          );
          if (!res.ok) {
            return jsonResponse({ ok: false, code: res.code, error: res.error }, res.status);
          }
          return jsonResponse({ ok: true, card: res.card }, 200);
        }

        const deleteCardMatch = /^\/api\/admin\/live-cards\/cards\/([^/]+)\/?$/.exec(pathname);
        if (request.method === 'DELETE' && deleteCardMatch) {
          const cardId = decodePathSegment(deleteCardMatch[1]);
          if (!cardId) {
            return jsonResponse({ ok: false, code: 'INVALID_CARD_ID', error: 'Card ID required.' }, 400);
          }
          const res = await deleteLiveCard(db, cardId);
          if (!res.ok) {
            return jsonResponse({ ok: false, code: res.code, error: res.error }, res.status);
          }
          return jsonResponse({ ok: true }, 200);
        }

        return new Response('Not found', { status: 404, headers: CORS_HEADERS });
      }

      const db = env.BOOKING_WARS_DB;
      if (!db) {
        return jsonResponse(
          {
            ok: false,
            code: 'DB_UNAVAILABLE',
            error: 'Account database is not bound on this Worker.',
          },
          503
        );
      }

      if (request.method === 'GET' && pathname === '/api/auth/check-tag') {
        const tag = url.searchParams.get('tag') ?? '';
        const res = await checkTagAvailability(db, tag);
        return jsonResponse(res, 200);
      }

      if (request.method === 'POST' && pathname === '/api/auth/register') {
        const body = await readJsonBody(request);
        if (!body) {
          return jsonResponse({ ok: false, code: 'INVALID_JSON', error: 'Invalid JSON body.' }, 400);
        }
        const res = await registerPlayer(db, {
          displayTag: body.displayTag,
          pin: body.pin,
          initialSave: body.initialSave,
        });
        if (!res.ok) {
          return jsonResponse({ ok: false, code: res.code, error: res.error }, res.status);
        }
        return jsonResponse(res, 201);
      }

      if (request.method === 'POST' && pathname === '/api/auth/login') {
        const body = await readJsonBody(request);
        if (!body) {
          return jsonResponse({ ok: false, code: 'INVALID_JSON', error: 'Invalid JSON body.' }, 400);
        }
        const res = await loginPlayer(db, {
          displayTag: body.displayTag,
          pin: body.pin,
        });
        if (!res.ok) {
          return jsonResponse(
            {
              ok: false,
              code: res.code,
              error: res.error,
              ...(res.retryAfterSec !== undefined ? { retryAfterSec: res.retryAfterSec } : {}),
              ...(res.lockedUntil !== undefined ? { lockedUntil: res.lockedUntil } : {}),
            },
            res.status
          );
        }
        return jsonResponse(res, 200);
      }

      if (request.method === 'POST' && pathname === '/api/auth/recover') {
        const body = await readJsonBody(request);
        if (!body) {
          return jsonResponse({ ok: false, code: 'INVALID_JSON', error: 'Invalid JSON body.' }, 400);
        }
        const res = await recoverPlayerPin(db, {
          displayTag: body.displayTag,
          recoveryCode: body.recoveryCode,
          newPin: body.newPin,
        });
        if (!res.ok) {
          return jsonResponse({ ok: false, code: res.code, error: res.error }, res.status);
        }
        return jsonResponse(res, 200);
      }

      if (request.method === 'GET' && pathname === '/api/auth/me') {
        const session = await requireAuthenticatedSession(request, db);
        if (!session) {
          return jsonResponse(
            { ok: false, code: 'UNAUTHORIZED', error: 'Invalid or expired session.' },
            401
          );
        }
        const daily = await grantDailyCheckInTokenIfEligible(db, session.profile.playerId);
        session.profile.shiftTokens = daily.shiftTokens;
        return jsonResponse({
          ok: true,
          profile: session.profile,
          rank: session.rank,
          topBadge: session.topBadge,
        });
      }

      if (request.method === 'POST' && pathname === '/api/auth/logout') {
        const token = extractBearerToken(request);
        if (token) {
          await logoutSession(db, token);
        }
        return jsonResponse({ ok: true });
      }

      if (request.method === 'GET' && pathname === '/api/save') {
        const session = await requireAuthenticatedSession(request, db);
        if (!session) {
          return jsonResponse(
            { ok: false, code: 'UNAUTHORIZED', error: 'Sign in to access cloud saves.' },
            401
          );
        }
        const save = await getPlayerSave(db, session.profile.playerId);
        return jsonResponse({ ok: true, save });
      }

      if (request.method === 'PUT' && pathname === '/api/save') {
        const session = await requireAuthenticatedSession(request, db);
        if (!session) {
          return jsonResponse(
            { ok: false, code: 'UNAUTHORIZED', error: 'Sign in to save to the cloud.' },
            401
          );
        }
        const body = await readJsonBody(request);
        if (!body) {
          return jsonResponse({ ok: false, code: 'INVALID_JSON', error: 'Invalid JSON body.' }, 400);
        }
        const payload = body.save !== undefined ? body.save : body;
        const saveRes = await upsertPlayerSave(db, session.profile.playerId, payload);
        if (!saveRes.ok) {
          return jsonResponse(
            { ok: false, code: saveRes.code, error: saveRes.error },
            saveRes.status
          );
        }
        return jsonResponse({
          ok: true,
          updatedAt: saveRes.updatedAt,
          save: saveRes.save,
        });
      }

      if (request.method === 'GET' && pathname === '/api/leaderboard') {
        const mode = url.searchParams.get('mode') === 'slot' ? 'slot' : 'pvp';
        const limitParam = Number(url.searchParams.get('limit') ?? 25);
        const token = extractBearerToken(request);
        const viewerSession = token ? await resolveSession(db, token) : null;
        const result = await getLeaderboard(db, {
          mode,
          limit: limitParam,
          viewerPlayerId: viewerSession?.profile.playerId,
        });
        return jsonResponse({
          ok: true,
          mode: result.mode,
          entries: result.entries,
          selfStanding: result.selfStanding,
        });
      }

      if (request.method === 'GET' && pathname === '/api/records') {
        const session = await requireAuthenticatedSession(request, db);
        if (!session) {
          return jsonResponse(
            { ok: false, code: 'UNAUTHORIZED', error: 'Sign in to view match records.' },
            401
          );
        }
        const limitParam = Number(url.searchParams.get('limit') ?? 20);
        const records = await getPlayerMatchRecords(
          db,
          session.profile.playerId,
          Number.isFinite(limitParam) ? limitParam : 20
        );
        return jsonResponse({ ok: true, records });
      }

      if (request.method === 'GET' && pathname.startsWith('/api/players/')) {
        const rawId = pathname.slice('/api/players/'.length).replace(/\/+$/, '');
        if (!rawId) {
          return jsonResponse({ ok: false, code: 'INVALID_PLAYER', error: 'Player ID required.' }, 400);
        }
        let playerId = rawId;
        try {
          playerId = decodeURIComponent(rawId);
        } catch {
          return jsonResponse({ ok: false, code: 'INVALID_PLAYER', error: 'Invalid player ID.' }, 400);
        }
        const pub = await getPublicPlayerProfile(db, playerId);
        if (!pub) {
          return jsonResponse({ ok: false, code: 'NOT_FOUND', error: 'Player not found.' }, 404);
        }
        return jsonResponse({ ok: true, ...pub });
      }

      if (request.method === 'POST' && pathname === '/api/slot-score') {
        const session = await requireAuthenticatedSession(request, db);
        if (!session) {
          return jsonResponse(
            { ok: false, code: 'UNAUTHORIZED', error: 'Sign in to submit high scores.' },
            401
          );
        }
        const body = await readJsonBody(request);
        if (!body) {
          return jsonResponse({ ok: false, code: 'INVALID_JSON', error: 'Invalid JSON body.' }, 400);
        }
        const res = await reportSlotHighScore(
          db,
          session.profile.playerId,
          body.score,
          body.jackpots
        );
        return jsonResponse({
          ok: true,
          slotHighScore: res.slotHighScore,
          slotJackpots: res.slotJackpots,
        });
      }

      if (request.method === 'POST' && pathname === '/api/slots/prize-spin') {
        const session = await requireAuthenticatedSession(request, db);
        if (!session) {
          return jsonResponse(
            { ok: false, code: 'UNAUTHORIZED', error: 'Sign in to spin for slot prizes.' },
            401
          );
        }
        let deckCardIds: string[] | undefined;
        const rawText = await request.text();
        if (rawText.trim()) {
          let parsed: unknown;
          try {
            parsed = JSON.parse(rawText);
          } catch {
            return jsonResponse({ ok: false, code: 'INVALID_JSON', error: 'Invalid JSON body.' }, 400);
          }
          if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
            return jsonResponse({ ok: false, code: 'INVALID_JSON', error: 'Invalid JSON body.' }, 400);
          }
          const bodyObj = parsed as Record<string, unknown>;
          if (Array.isArray(bodyObj.deckCardIds)) {
            deckCardIds = bodyObj.deckCardIds.filter((id): id is string => typeof id === 'string');
          }
        }
        const res = await executeSlotPrizeSpin(
          db,
          url.origin,
          session.profile.playerId,
          deckCardIds
        );
        if (!res.ok) {
          return jsonResponse({ ok: false, code: res.code, error: res.error }, res.status);
        }
        return jsonResponse({ ok: true, result: res.result }, 200);
      }

      if (request.method === 'POST' && pathname === '/api/tokens/story-win') {
        const session = await requireAuthenticatedSession(request, db);
        if (!session) {
          return jsonResponse(
            { ok: false, code: 'UNAUTHORIZED', error: 'Sign in to claim story victory tokens.' },
            401
          );
        }
        const body = await readJsonBody(request);
        if (!body) {
          return jsonResponse({ ok: false, code: 'INVALID_JSON', error: 'Invalid JSON body.' }, 400);
        }
        const res = await claimStoryVictoryToken(db, session.profile.playerId, {
          matchId: body.matchId,
          encounterId: body.encounterId,
        });
        if (!res.ok) {
          return jsonResponse({ ok: false, code: res.code, error: res.error }, res.status);
        }
        return jsonResponse(
          { ok: true, awarded: res.awarded, shiftTokens: res.shiftTokens },
          200
        );
      }

      if (request.method === 'POST' && pathname === '/api/telemetry/session') {
        const body = await readJsonBody(request);
        const bearerToken = extractBearerToken(request);
        const bodyToken =
          body && typeof body.sessionToken === 'string' && body.sessionToken.trim()
            ? body.sessionToken.trim()
            : null;
        const token = bearerToken ?? bodyToken;
        const session = token ? await resolveSession(db, token) : null;
        if (!session) {
          return jsonResponse(
            { ok: false, code: 'UNAUTHORIZED', error: 'Invalid or expired session.' },
            401
          );
        }

        const now = Date.now();
        const endedAt =
          body && typeof body.endedAt === 'number' && Number.isFinite(body.endedAt)
            ? body.endedAt
            : now;
        const startedAt =
          body && typeof body.startedAt === 'number' && Number.isFinite(body.startedAt)
            ? body.startedAt
            : body && typeof body.durationSeconds === 'number' && Number.isFinite(body.durationSeconds)
              ? endedAt - Math.max(0, body.durationSeconds) * 1000
              : endedAt;
        const source =
          body && typeof body.source === 'string' && body.source.trim()
            ? body.source.trim()
            : 'APP';
        const lastActivity =
          body && typeof body.lastActivity === 'string' && body.lastActivity.trim()
            ? body.lastActivity.trim()
            : null;

        const res = await recordPlayerSession(db, {
          playerId: session.profile.playerId,
          source,
          startedAt,
          endedAt,
          lastActivity,
        });
        return jsonResponse({
          ok: true,
          recorded: res.recorded,
          durationSeconds: res.durationSeconds,
        });
      }

      if (request.method === 'GET' && pathname === '/api/admin/telemetry') {
        const authErr = authorizeAdminRequest(request, env);
        if (authErr) return authErr;

        const livePresence = await fetchLiveLobbyPresence(env);
        const telemetry = await getAdminTelemetry(db, livePresence);
        return jsonResponse({ ok: true, telemetry }, 200);
      }

      if (request.method === 'GET' && pathname.startsWith('/api/admin/players/')) {
        const authErr = authorizeAdminRequest(request, env);
        if (authErr) return authErr;

        const rawId = pathname.slice('/api/admin/players/'.length).replace(/\/+$/, '');
        if (!rawId) {
          return jsonResponse({ ok: false, code: 'INVALID_PLAYER', error: 'Player ID required.' }, 400);
        }
        let playerId = rawId;
        try {
          playerId = decodeURIComponent(rawId);
        } catch {
          return jsonResponse({ ok: false, code: 'INVALID_PLAYER', error: 'Invalid player ID.' }, 400);
        }

        const livePresence = await fetchLiveLobbyPresence(env);
        const detail = await getAdminPlayerDetail(db, playerId, livePresence);
        if (!detail) {
          return jsonResponse({ ok: false, code: 'NOT_FOUND', error: 'Player not found.' }, 404);
        }
        return jsonResponse({ ok: true, detail }, 200);
      }
    }

    return new Response('Not found', { status: 404, headers: CORS_HEADERS });
  },
};
