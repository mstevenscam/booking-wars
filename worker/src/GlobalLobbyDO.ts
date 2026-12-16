/**
 * BOOKING WARS — Global Lobby Durable Object
 *
 * Manages live online player presence, Quick Matchmaking queue, Direct Challenges,
 * preset lobby announcements, and MatchRoomDO initialization with WebSocket Hibernation + SQLite.
 */

import { DurableObject } from 'cloudflare:workers';
import {
  LOBBY_CHAT_COOLDOWN_MS,
  LOBBY_CHAT_MAX_CHARS,
  LOBBY_EMOTE_COOLDOWN_MS,
  MAX_LOBBY_FEED_ITEMS,
  MAX_MESSAGE_BYTES,
  PRESET_LOBBY_EMOTES,
  type LiveLobbyPresenceEntry,
  type LobbyChallenge,
  type LobbyClientMessage,
  type LobbyFeedEntry,
  type LobbyPlayerStatus,
  type LobbyServerMessage,
  type MultiplayerBattlefieldTheme,
  type MultiplayerDeckSubmission,
  type OnlinePlayerSummary,
} from './protocol.js';
import { validateMultiplayerDeck } from './catalog.js';
import {
  getPublicPlayerProfile,
  recordPlayerSession,
  resolveSession,
} from './d1AccountService.js';
import {
  syncLiveCatalogFromD1,
  validatePlayerLockedLiveCardOwnership,
} from './liveCardService.js';
import type { MatchRoomDO } from './MatchRoomDO.js';

export interface Env {
  GLOBAL_LOBBY: DurableObjectNamespace<GlobalLobbyDO>;
  MATCH_ROOM: DurableObjectNamespace<MatchRoomDO>;
  BOOKING_WARS_DB?: D1Database;
  ADMIN_DASHBOARD_KEY?: string;
}

interface LobbyConnectionAttachment {
  clientId: string;
  playerId?: string;
  displayName: string;
  status: LobbyPlayerStatus;
  deck: MultiplayerDeckSubmission | null;
  supervisorCardId?: string;
  supervisorName?: string;
  matchId?: string;
  rating?: number;
  wins?: number;
  losses?: number;
  currentStreak?: number;
  leaderboardRank?: number | null;
  topBadge?: string | null;
  slotHighScore?: number;
  queuedAt: number | null;
  joinedAt: number;
  lastEmoteAt: number;
  lastChatAt: number;
}

const BATTLEFIELD_THEMES: readonly MultiplayerBattlefieldTheme[] = [
  'FILM_STUDIO',
  'RENTAL_CENTRE',
  'CHRISTMAS_FANTASY',
];

const CHALLENGE_TTL_MS = 10 * 60 * 1000;

function randomUint32(): number {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return buf[0];
}

function pickRandomTheme(): MultiplayerBattlefieldTheme {
  return BATTLEFIELD_THEMES[randomUint32() % BATTLEFIELD_THEMES.length];
}

function sanitizeDisplayName(raw: unknown): string {
  if (typeof raw !== 'string') return 'Operator';
  const cleaned = raw.replace(/[\r\n\t]+/g, ' ').trim().slice(0, 24);
  return cleaned.length > 0 ? cleaned : 'Operator';
}

function sendJson(ws: WebSocket, msg: LobbyServerMessage): void {
  try {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
    }
  } catch {
    // Socket already closing/closed
  }
}

export class GlobalLobbyDO extends DurableObject<Env> {
  private launchingClientIds = new Set<string>();

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    if (
      typeof WebSocketRequestResponsePair !== 'undefined' &&
      typeof this.ctx.setWebSocketAutoResponse === 'function'
    ) {
      this.ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    }
    void ctx.blockConcurrencyWhile(async () => {
      this.ctx.storage.sql.exec(`
        CREATE TABLE IF NOT EXISTS lobby_challenges (
          challenge_id TEXT PRIMARY KEY,
          from_client_id TEXT NOT NULL,
          from_name TEXT NOT NULL,
          from_deck_name TEXT NOT NULL,
          from_deck_json TEXT NOT NULL,
          to_client_id TEXT NOT NULL,
          to_name TEXT NOT NULL,
          created_at INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS lobby_feed (
          id TEXT PRIMARY KEY,
          timestamp INTEGER NOT NULL,
          kind TEXT NOT NULL,
          actor_name TEXT,
          text TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS active_matches (
          match_id TEXT PRIMARY KEY,
          created_at INTEGER NOT NULL
        );
      `);
    });
  }

  async fetch(request: Request): Promise<Response> {
    if (request.headers.get('Upgrade') !== 'websocket') {
      return new Response('Expected WebSocket upgrade', { status: 426 });
    }

    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];

    const clientId = crypto.randomUUID();
    const attachment: LobbyConnectionAttachment = {
      clientId,
      displayName: `Operator-${clientId.slice(0, 4).toUpperCase()}`,
      status: 'IN_LOBBY',
      deck: null,
      queuedAt: null,
      joinedAt: Date.now(),
      lastEmoteAt: 0,
      lastChatAt: 0,
    };

    this.ctx.acceptWebSocket(server);
    server.serializeAttachment(attachment);

    sendJson(server, {
      type: 'WELCOME',
      clientId,
      serverTime: Date.now(),
    });
    this.broadcastSnapshot();

    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: CFWebSocket, message: string | ArrayBuffer): Promise<void> {
    const raw =
      typeof message === 'string'
        ? message
        : new TextDecoder().decode(message);

    if (raw === 'ping') {
      ws.send('pong');
      return;
    }

    if (raw.length > MAX_MESSAGE_BYTES) {
      sendJson(ws, { type: 'ERROR', code: 'PAYLOAD_TOO_LARGE', message: 'Message exceeds size limit.' });
      return;
    }

    let parsed: LobbyClientMessage;
    try {
      parsed = JSON.parse(raw) as LobbyClientMessage;
    } catch {
      sendJson(ws, { type: 'ERROR', code: 'INVALID_JSON', message: 'Malformed JSON payload.' });
      return;
    }

    if (!parsed || typeof parsed.type !== 'string') {
      sendJson(ws, { type: 'ERROR', code: 'INVALID_MESSAGE', message: 'Missing message type.' });
      return;
    }

    const att = this.getAttachment(ws);
    if (!att) {
      sendJson(ws, { type: 'ERROR', code: 'SESSION_MISSING', message: 'Lobby session unavailable.' });
      return;
    }

    switch (parsed.type) {
      case 'PING': {
        sendJson(ws, { type: 'PONG', ts: parsed.ts, serverTime: Date.now() });
        return;
      }

      case 'HELLO':
      case 'UPDATE_PROFILE': {
        if (typeof parsed.sessionToken === 'string') {
          const token = parsed.sessionToken.trim();
          const resolved =
            token && this.env.BOOKING_WARS_DB
              ? await resolveSession(this.env.BOOKING_WARS_DB, token)
              : null;
          if (resolved) {
            att.playerId = resolved.profile.playerId;
            att.displayName = resolved.profile.displayTag;
            att.rating = resolved.profile.rating;
            att.wins = resolved.profile.wins;
            att.losses = resolved.profile.losses;
            att.currentStreak = resolved.profile.currentStreak;
            att.leaderboardRank = resolved.rank;
            att.topBadge = resolved.topBadge;
            att.slotHighScore = resolved.profile.slotHighScore;
          } else {
            att.playerId = undefined;
            att.rating = undefined;
            att.wins = undefined;
            att.losses = undefined;
            att.currentStreak = undefined;
            att.leaderboardRank = null;
            att.topBadge = null;
            att.slotHighScore = undefined;
            att.displayName = sanitizeDisplayName(parsed.displayName);
          }
        } else if (!att.playerId) {
          att.displayName = sanitizeDisplayName(parsed.displayName);
        }

        if (this.env.BOOKING_WARS_DB) await syncLiveCatalogFromD1(this.env.BOOKING_WARS_DB);
        const deckRes = validateMultiplayerDeck(parsed.deck);
        if (parsed.deck) {
          att.deck = parsed.deck;
        }
        if (deckRes.valid) {
          att.supervisorCardId = deckRes.supervisorCardId;
          att.supervisorName = deckRes.supervisorName;
        }
        ws.serializeAttachment(att);
        this.evictDuplicateLobbySessions(ws, att);
        this.broadcastSnapshot();
        return;
      }

      case 'JOIN_QUEUE': {
        if (this.launchingClientIds.has(att.clientId)) {
          sendJson(ws, { type: 'ERROR', code: 'MATCH_IN_PROGRESS', message: 'Match launch is already in progress.' });
          return;
        }
        if (att.status === 'IN_MATCH') {
          sendJson(ws, { type: 'ERROR', code: 'ALREADY_IN_MATCH', message: 'Finish your current match first.' });
          return;
        }
        const deck = parsed.deck ?? att.deck;
        if (this.env.BOOKING_WARS_DB) await syncLiveCatalogFromD1(this.env.BOOKING_WARS_DB);
        const deckRes = validateMultiplayerDeck(deck);
        if (!deckRes.valid || !deck) {
          sendJson(ws, {
            type: 'ERROR',
            code: 'INVALID_DECK',
            message: deckRes.errors[0] || 'Select a legal 30-card shared-catalog deck first.',
          });
          return;
        }
        if (this.env.BOOKING_WARS_DB) {
          const lockErr = await validatePlayerLockedLiveCardOwnership(
            this.env.BOOKING_WARS_DB,
            att.playerId,
            deck.cards
          );
          if (lockErr) {
            sendJson(ws, {
              type: 'ERROR',
              code: 'LOCKED_CARD_UNOWNED',
              message: lockErr,
            });
            return;
          }
        }
        if (ws.readyState !== WebSocket.OPEN) return;
        if (this.launchingClientIds.has(att.clientId)) {
          sendJson(ws, { type: 'ERROR', code: 'MATCH_IN_PROGRESS', message: 'Match launch is already in progress.' });
          return;
        }
        const latestAtt = this.getAttachment(ws) ?? att;
        if (latestAtt.status === 'IN_MATCH') {
          sendJson(ws, { type: 'ERROR', code: 'ALREADY_IN_MATCH', message: 'Finish your current match first.' });
          return;
        }
        latestAtt.deck = deck;
        latestAtt.supervisorCardId = deckRes.supervisorCardId;
        latestAtt.supervisorName = deckRes.supervisorName;
        latestAtt.status = 'SEARCHING';
        latestAtt.queuedAt = latestAtt.queuedAt ?? Date.now();
        ws.serializeAttachment(latestAtt);

        const paired = await this.tryPairQueuedPlayers();
        if (!paired) {
          this.broadcastSnapshot();
        }
        return;
      }

      case 'LEAVE_QUEUE': {
        if (att.status === 'SEARCHING') {
          att.status = 'IN_LOBBY';
          att.queuedAt = null;
          ws.serializeAttachment(att);
          this.broadcastSnapshot();
        }
        return;
      }

      case 'SEND_CHALLENGE': {
        if (this.launchingClientIds.has(att.clientId)) {
          sendJson(ws, { type: 'ERROR', code: 'MATCH_IN_PROGRESS', message: 'Match launch is already in progress.' });
          return;
        }
        if (att.status === 'IN_MATCH') {
          sendJson(ws, { type: 'ERROR', code: 'ALREADY_IN_MATCH', message: 'You are currently in a match.' });
          return;
        }
        if (!parsed.targetClientId || parsed.targetClientId === att.clientId) {
          sendJson(ws, { type: 'ERROR', code: 'INVALID_TARGET', message: 'Cannot challenge yourself.' });
          return;
        }
        const deck = parsed.deck ?? att.deck;
        if (this.env.BOOKING_WARS_DB) await syncLiveCatalogFromD1(this.env.BOOKING_WARS_DB);
        const deckRes = validateMultiplayerDeck(deck);
        if (!deckRes.valid || !deck) {
          sendJson(ws, {
            type: 'ERROR',
            code: 'INVALID_DECK',
            message: deckRes.errors[0] || 'Select a legal 30-card shared-catalog deck first.',
          });
          return;
        }
        if (this.env.BOOKING_WARS_DB) {
          const lockErr = await validatePlayerLockedLiveCardOwnership(
            this.env.BOOKING_WARS_DB,
            att.playerId,
            deck.cards
          );
          if (lockErr) {
            sendJson(ws, {
              type: 'ERROR',
              code: 'LOCKED_CARD_UNOWNED',
              message: lockErr,
            });
            return;
          }
        }
        if (ws.readyState !== WebSocket.OPEN) return;
        if (this.launchingClientIds.has(att.clientId)) {
          sendJson(ws, { type: 'ERROR', code: 'MATCH_IN_PROGRESS', message: 'Match launch is already in progress.' });
          return;
        }
        const latestAtt = this.getAttachment(ws) ?? att;
        if (latestAtt.status === 'IN_MATCH') {
          sendJson(ws, { type: 'ERROR', code: 'ALREADY_IN_MATCH', message: 'You are currently in a match.' });
          return;
        }
        latestAtt.deck = deck;
        latestAtt.supervisorCardId = deckRes.supervisorCardId;
        latestAtt.supervisorName = deckRes.supervisorName;
        ws.serializeAttachment(latestAtt);

        const targetWs = this.findSocketByClientId(parsed.targetClientId);
        const targetAtt = targetWs ? this.getAttachment(targetWs) : null;
        if (!targetWs || !targetAtt || targetAtt.status === 'IN_MATCH' || this.launchingClientIds.has(targetAtt.clientId)) {
          sendJson(ws, {
            type: 'ERROR',
            code: 'TARGET_UNAVAILABLE',
            message: 'That player is no longer available in the lobby.',
          });
          return;
        }

        // Prune expired/orphaned challenges before duplicate check
        this.getAllChallenges();

        // Prevent duplicate challenge between same pair
        const existing = this.ctx.storage.sql
          .exec<{ challenge_id: string }>(
            'SELECT challenge_id FROM lobby_challenges WHERE from_client_id = ? AND to_client_id = ?',
            latestAtt.clientId,
            targetAtt.clientId
          )
          .toArray();
        if (existing.length > 0) {
          sendJson(ws, {
            type: 'ERROR',
            code: 'CHALLENGE_EXISTS',
            message: `You already have a pending challenge to ${targetAtt.displayName}.`,
          });
          return;
        }

        const challengeId = `chal-${crypto.randomUUID().slice(0, 8)}`;
        const createdAt = Date.now();
        this.ctx.storage.sql.exec(
          `INSERT INTO lobby_challenges (
            challenge_id, from_client_id, from_name, from_deck_name, from_deck_json, to_client_id, to_name, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          challengeId,
          latestAtt.clientId,
          latestAtt.displayName,
          deck.deckName || 'Online Deck',
          JSON.stringify(deck),
          targetAtt.clientId,
          targetAtt.displayName,
          createdAt
        );

        const challenge: LobbyChallenge = {
          challengeId,
          fromClientId: latestAtt.clientId,
          fromName: latestAtt.displayName,
          fromDeckName: deck.deckName || 'Online Deck',
          toClientId: targetAtt.clientId,
          toName: targetAtt.displayName,
          createdAt,
        };
        sendJson(targetWs, { type: 'CHALLENGE_RECEIVED', challenge });
        this.broadcastSnapshot();
        return;
      }

      case 'CANCEL_CHALLENGE': {
        const rows = this.ctx.storage.sql
          .exec<{ challenge_id: string; from_client_id: string; to_client_id: string }>(
            'SELECT challenge_id, from_client_id, to_client_id FROM lobby_challenges WHERE challenge_id = ?',
            parsed.challengeId
          )
          .toArray();
        const row = rows[0];
        if (!row || row.from_client_id !== att.clientId) return;

        this.ctx.storage.sql.exec('DELETE FROM lobby_challenges WHERE challenge_id = ?', row.challenge_id);
        const targetWs = this.findSocketByClientId(row.to_client_id);
        if (targetWs) {
          sendJson(targetWs, {
            type: 'CHALLENGE_UPDATED',
            challengeId: row.challenge_id,
            status: 'CANCELLED',
          });
        }
        this.broadcastSnapshot();
        return;
      }

      case 'RESPOND_CHALLENGE': {
        if (this.launchingClientIds.has(att.clientId)) {
          sendJson(ws, { type: 'ERROR', code: 'MATCH_IN_PROGRESS', message: 'Match launch is already in progress.' });
          return;
        }

        const rows = this.ctx.storage.sql
          .exec<{
            challenge_id: string;
            from_client_id: string;
            from_name: string;
            from_deck_json: string;
            to_client_id: string;
            to_name: string;
            created_at: number;
          }>(
            'SELECT challenge_id, from_client_id, from_name, from_deck_json, to_client_id, to_name, created_at FROM lobby_challenges WHERE challenge_id = ?',
            parsed.challengeId
          )
          .toArray();
        const row = rows[0];
        if (!row || row.to_client_id !== att.clientId) {
          sendJson(ws, { type: 'ERROR', code: 'CHALLENGE_NOT_FOUND', message: 'Challenge expired or missing.' });
          return;
        }

        if (Date.now() - row.created_at > CHALLENGE_TTL_MS) {
          this.ctx.storage.sql.exec('DELETE FROM lobby_challenges WHERE challenge_id = ?', row.challenge_id);
          sendJson(ws, {
            type: 'CHALLENGE_UPDATED',
            challengeId: row.challenge_id,
            status: 'EXPIRED',
            reason: 'Challenge expired.',
          });
          this.broadcastSnapshot();
          return;
        }

        const challengerWs = this.findSocketByClientId(row.from_client_id);
        const challengerAtt = challengerWs ? this.getAttachment(challengerWs) : null;

        if (!parsed.accept) {
          this.ctx.storage.sql.exec('DELETE FROM lobby_challenges WHERE challenge_id = ?', row.challenge_id);
          if (challengerWs) {
            sendJson(challengerWs, {
              type: 'CHALLENGE_UPDATED',
              challengeId: row.challenge_id,
              status: 'DECLINED',
              reason: `${att.displayName} declined your challenge.`,
            });
          }
          this.broadcastSnapshot();
          return;
        }

        if (att.status === 'IN_MATCH') {
          sendJson(ws, { type: 'ERROR', code: 'ALREADY_IN_MATCH', message: 'Finish your current match first.' });
          return;
        }

        if (!challengerWs || !challengerAtt || challengerAtt.status === 'IN_MATCH') {
          this.ctx.storage.sql.exec('DELETE FROM lobby_challenges WHERE challenge_id = ?', row.challenge_id);
          sendJson(ws, {
            type: 'CHALLENGE_UPDATED',
            challengeId: row.challenge_id,
            status: 'EXPIRED',
            reason: 'Challenger is no longer available.',
          });
          this.broadcastSnapshot();
          return;
        }

        if (this.launchingClientIds.has(challengerAtt.clientId) || this.launchingClientIds.has(att.clientId)) {
          sendJson(ws, {
            type: 'ERROR',
            code: 'PLAYER_BUSY',
            message: 'Player is currently starting another match.',
          });
          return;
        }

        this.launchingClientIds.add(att.clientId);
        this.launchingClientIds.add(challengerAtt.clientId);
        try {
          const targetDeck = parsed.deck ?? att.deck;
          if (this.env.BOOKING_WARS_DB) await syncLiveCatalogFromD1(this.env.BOOKING_WARS_DB);
          const targetDeckRes = validateMultiplayerDeck(targetDeck);
          if (!targetDeckRes.valid || !targetDeck) {
            sendJson(ws, {
              type: 'ERROR',
              code: 'INVALID_DECK',
              message: targetDeckRes.errors[0] || 'Select a legal 30-card shared-catalog deck first.',
            });
            return;
          }
          if (this.env.BOOKING_WARS_DB) {
            const targetLockErr = await validatePlayerLockedLiveCardOwnership(
              this.env.BOOKING_WARS_DB,
              att.playerId,
              targetDeck.cards
            );
            if (targetLockErr) {
              sendJson(ws, {
                type: 'ERROR',
                code: 'LOCKED_CARD_UNOWNED',
                message: targetLockErr,
              });
              return;
            }
          }

          if (challengerWs.readyState !== WebSocket.OPEN) {
            this.ctx.storage.sql.exec('DELETE FROM lobby_challenges WHERE challenge_id = ?', row.challenge_id);
            sendJson(ws, {
              type: 'CHALLENGE_UPDATED',
              challengeId: row.challenge_id,
              status: 'EXPIRED',
              reason: 'Challenger is no longer available.',
            });
            this.broadcastSnapshot();
            return;
          }

          const latestChallengerAtt = this.getAttachment(challengerWs) ?? challengerAtt;
          const latestTargetAtt = this.getAttachment(ws) ?? att;

          let challengerDeck: MultiplayerDeckSubmission | null = null;
          try {
            challengerDeck = JSON.parse(row.from_deck_json) as MultiplayerDeckSubmission;
          } catch {
            challengerDeck = latestChallengerAtt.deck;
          }
          const chalDeckRes = validateMultiplayerDeck(challengerDeck);
          if (!chalDeckRes.valid || !challengerDeck) {
            this.ctx.storage.sql.exec('DELETE FROM lobby_challenges WHERE challenge_id = ?', row.challenge_id);
            sendJson(ws, {
              type: 'ERROR',
              code: 'INVALID_DECK',
              message: 'Challenger deck is no longer valid.',
            });
            sendJson(challengerWs, {
              type: 'CHALLENGE_UPDATED',
              challengeId: row.challenge_id,
              status: 'EXPIRED',
              reason: 'Your challenged deck is no longer valid.',
            });
            this.broadcastSnapshot();
            return;
          }
          if (this.env.BOOKING_WARS_DB) {
            const chalLockErr = await validatePlayerLockedLiveCardOwnership(
              this.env.BOOKING_WARS_DB,
              latestChallengerAtt.playerId,
              challengerDeck.cards
            );
            if (chalLockErr) {
              this.ctx.storage.sql.exec('DELETE FROM lobby_challenges WHERE challenge_id = ?', row.challenge_id);
              sendJson(ws, {
                type: 'ERROR',
                code: 'LOCKED_CARD_UNOWNED',
                message: chalLockErr,
              });
              sendJson(challengerWs, {
                type: 'CHALLENGE_UPDATED',
                challengeId: row.challenge_id,
                status: 'EXPIRED',
                reason: chalLockErr,
              });
              this.broadcastSnapshot();
              return;
            }
          }

          if (ws.readyState !== WebSocket.OPEN || challengerWs.readyState !== WebSocket.OPEN) {
            this.broadcastSnapshot();
            return;
          }

          this.ctx.storage.sql.exec('DELETE FROM lobby_challenges WHERE challenge_id = ?', row.challenge_id);

          latestTargetAtt.deck = targetDeck;
          latestTargetAtt.supervisorCardId = targetDeckRes.supervisorCardId;
          latestTargetAtt.supervisorName = targetDeckRes.supervisorName;
          ws.serializeAttachment(latestTargetAtt);

          await this.launchMatchBetweenSockets(
            { ws: challengerWs, att: latestChallengerAtt, deck: challengerDeck },
            { ws, att: latestTargetAtt, deck: targetDeck },
            'CHALLENGE',
            { challengeId: row.challenge_id, challengerWs }
          );
          return;
        } finally {
          this.launchingClientIds.delete(att.clientId);
          this.launchingClientIds.delete(challengerAtt.clientId);
        }
      }

      case 'SEND_EMOTE': {
        const idx = Math.floor(Number(parsed.emoteIndex));
        if (!Number.isFinite(idx) || idx < 0 || idx >= PRESET_LOBBY_EMOTES.length) {
          sendJson(ws, { type: 'ERROR', code: 'INVALID_EMOTE', message: 'Unknown preset message.' });
          return;
        }
        const now = Date.now();
        if (now - att.lastEmoteAt < LOBBY_EMOTE_COOLDOWN_MS) {
          sendJson(ws, { type: 'ERROR', code: 'RATE_LIMITED', message: 'Please wait a moment before sending another greeting.' });
          return;
        }
        att.lastEmoteAt = now;
        ws.serializeAttachment(att);

        this.appendFeedEntry({
          id: `feed-${crypto.randomUUID().slice(0, 8)}`,
          timestamp: now,
          kind: 'EMOTE',
          actorName: att.displayName,
          text: PRESET_LOBBY_EMOTES[idx],
        });
        this.broadcastSnapshot();
        return;
      }

      case 'SEND_CHAT': {
        const cleaned =
          typeof parsed.text === 'string'
            ? parsed.text.replace(/[\r\n\t\u0000-\u001F\u007F]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, LOBBY_CHAT_MAX_CHARS)
            : '';
        if (!cleaned) {
          sendJson(ws, { type: 'ERROR', code: 'INVALID_CHAT', message: 'Enter a message to send.' });
          return;
        }
        const now = Date.now();
        if (now - (att.lastChatAt ?? 0) < LOBBY_CHAT_COOLDOWN_MS) {
          sendJson(ws, {
            type: 'ERROR',
            code: 'RATE_LIMITED',
            message: 'Please wait a moment before sending another message.',
          });
          return;
        }
        att.lastChatAt = now;
        ws.serializeAttachment(att);

        this.appendFeedEntry({
          id: `feed-${crypto.randomUUID().slice(0, 8)}`,
          timestamp: now,
          kind: 'CHAT',
          actorName: att.displayName,
          text: cleaned,
        });
        this.broadcastSnapshot();
        return;
      }
    }
  }

  async webSocketClose(ws: CFWebSocket, code: number, reason: string): Promise<void> {
    this.handleDisconnect(ws);
    try {
      ws.close(code >= 1000 && code < 5000 && ![1004, 1005, 1006, 1015].includes(code) ? code : 1000, reason);
    } catch {
      // Ignore already closed socket
    }
  }

  async webSocketError(ws: CFWebSocket): Promise<void> {
    this.handleDisconnect(ws);
  }

  /**
   * RPC invoked by Admin Telemetry API to capture live online lobby & match presence.
   */
  async getLivePresenceSnapshot(): Promise<LiveLobbyPresenceEntry[]> {
    const entries: LiveLobbyPresenceEntry[] = [];
    for (const sock of this.ctx.getWebSockets()) {
      if (sock.readyState !== WebSocket.OPEN) continue;
      const att = this.getAttachment(sock);
      if (!att) continue;
      entries.push({
        playerId: att.playerId,
        displayName: att.displayName,
        status: att.status,
        joinedAt: att.joinedAt,
        matchId: att.matchId,
      });
    }
    return entries;
  }

  /**
   * RPC invoked by MatchRoomDO when a match concludes so active match count and
   * lobby announcements stay accurate.
   */
  async reportMatchFinished(matchId: string, summaryText: string): Promise<void> {
    this.ctx.storage.sql.exec('DELETE FROM active_matches WHERE match_id = ?', matchId);
    if (summaryText && summaryText.trim()) {
      this.appendFeedEntry({
        id: `feed-${crypto.randomUUID().slice(0, 8)}`,
        timestamp: Date.now(),
        kind: 'MATCH',
        text: summaryText.trim(),
      });
    }

    for (const sock of this.ctx.getWebSockets()) {
      const att = this.getAttachment(sock);
      if (att && att.status === 'IN_MATCH' && att.matchId === matchId) {
        att.status = 'IN_LOBBY';
        att.matchId = undefined;
        if (att.playerId && this.env.BOOKING_WARS_DB) {
          try {
            const refreshed = await getPublicPlayerProfile(this.env.BOOKING_WARS_DB, att.playerId);
            if (refreshed) {
              att.displayName = refreshed.profile.displayTag;
              att.rating = refreshed.profile.rating;
              att.wins = refreshed.profile.wins;
              att.losses = refreshed.profile.losses;
              att.currentStreak = refreshed.profile.currentStreak;
              att.leaderboardRank = refreshed.rank;
              att.topBadge = refreshed.topBadge;
              att.slotHighScore = refreshed.profile.slotHighScore;
            }
          } catch {
            // Non-fatal if D1 lookup fails
          }
        }
        sock.serializeAttachment(att);
      }
    }
    this.broadcastSnapshot();
  }

  private cleanupChallengesForClient(clientId: string, reason: string): void {
    const affectedRows = this.ctx.storage.sql
      .exec<{ challenge_id: string; from_client_id: string; to_client_id: string }>(
        'SELECT challenge_id, from_client_id, to_client_id FROM lobby_challenges WHERE from_client_id = ? OR to_client_id = ?',
        clientId,
        clientId
      )
      .toArray();

    if (affectedRows.length > 0) {
      this.ctx.storage.sql.exec(
        'DELETE FROM lobby_challenges WHERE from_client_id = ? OR to_client_id = ?',
        clientId,
        clientId
      );
      for (const row of affectedRows) {
        const peerId = row.from_client_id === clientId ? row.to_client_id : row.from_client_id;
        const peerWs = this.findSocketByClientId(peerId);
        if (peerWs) {
          sendJson(peerWs, {
            type: 'CHALLENGE_UPDATED',
            challengeId: row.challenge_id,
            status: 'EXPIRED',
            reason,
          });
        }
      }
    }
  }

  private evictDuplicateLobbySessions(currentWs: CFWebSocket, currentAtt: LobbyConnectionAttachment): void {
    const targetNameNorm = currentAtt.displayName.trim().replace(/\s+/g, ' ').toLowerCase();
    for (const otherWs of this.ctx.getWebSockets()) {
      if (otherWs === currentWs || otherWs.readyState !== WebSocket.OPEN) continue;
      const otherAtt = this.getAttachment(otherWs);
      if (!otherAtt) continue;

      const otherNameNorm = otherAtt.displayName.trim().replace(/\s+/g, ' ').toLowerCase();
      const samePlayerId = Boolean(currentAtt.playerId && otherAtt.playerId === currentAtt.playerId);
      const sameName = otherNameNorm === targetNameNorm;

      if (samePlayerId || sameName) {
        this.cleanupChallengesForClient(
          otherAtt.clientId,
          `${otherAtt.displayName} reconnected in another session.`
        );
        sendJson(otherWs, {
          type: 'ERROR',
          code: 'SESSION_REPLACED',
          message: 'Another lobby connection opened with your Game Tag.',
        });
        try {
          otherWs.close(1000, 'Duplicate lobby session replaced');
        } catch {
          // Ignore close error
        }
      }
    }
  }

  private handleDisconnect(ws: CFWebSocket): void {
    const att = this.getAttachment(ws);
    if (!att) return;

    if (att.playerId && this.env.BOOKING_WARS_DB) {
      const now = Date.now();
      if (now - att.joinedAt >= 5000) {
        const sessionPromise = recordPlayerSession(this.env.BOOKING_WARS_DB, {
          playerId: att.playerId,
          source: 'LOBBY',
          startedAt: att.joinedAt,
          endedAt: now,
          lastActivity: att.status === 'IN_MATCH' ? 'Online Match' : 'Online Lobby',
        }).catch(() => {});
        if (typeof this.ctx.waitUntil === 'function') {
          this.ctx.waitUntil(sessionPromise);
        }
      }
    }

    this.cleanupChallengesForClient(att.clientId, `${att.displayName} disconnected from the lobby.`);
    this.broadcastSnapshot(ws);
  }

  private async tryPairQueuedPlayers(): Promise<boolean> {
    const queued: Array<{ ws: CFWebSocket; att: LobbyConnectionAttachment }> = [];
    for (const sock of this.ctx.getWebSockets()) {
      if (sock.readyState !== WebSocket.OPEN) continue;
      const att = this.getAttachment(sock);
      if (att && att.status === 'SEARCHING' && att.deck && !this.launchingClientIds.has(att.clientId)) {
        queued.push({ ws: sock, att });
      }
    }
    queued.sort((a, b) => (a.att.queuedAt ?? 0) - (b.att.queuedAt ?? 0));

    if (queued.length < 2) return false;

    const first = queued[0];
    const second = queued[1];
    this.launchingClientIds.add(first.att.clientId);
    this.launchingClientIds.add(second.att.clientId);
    try {
      await this.launchMatchBetweenSockets(
        { ws: first.ws, att: first.att, deck: first.att.deck! },
        { ws: second.ws, att: second.att, deck: second.att.deck! },
        'QUICK_MATCH'
      );
      return true;
    } finally {
      this.launchingClientIds.delete(first.att.clientId);
      this.launchingClientIds.delete(second.att.clientId);
    }
  }

  private async launchMatchBetweenSockets(
    a: { ws: CFWebSocket; att: LobbyConnectionAttachment; deck: MultiplayerDeckSubmission },
    b: { ws: CFWebSocket; att: LobbyConnectionAttachment; deck: MultiplayerDeckSubmission },
    source: 'QUICK_MATCH' | 'CHALLENGE',
    acceptedChallenge?: { challengeId: string; challengerWs: CFWebSocket }
  ): Promise<boolean> {
    const aFirst = (randomUint32() & 1) === 0;
    const p1Entry = aFirst ? a : b;
    const p2Entry = aFirst ? b : a;

    const matchId = `mp-${crypto.randomUUID().slice(0, 12)}`;
    const p1Token = crypto.randomUUID();
    const p2Token = crypto.randomUUID();
    const battlefieldTheme = pickRandomTheme();
    const prngSeed = randomUint32();

    const stub = this.env.MATCH_ROOM.getByName(matchId);
    await stub.initMatch({
      matchId,
      battlefieldTheme,
      prngSeed,
      p1: {
        name: p1Entry.att.displayName,
        token: p1Token,
        deck: p1Entry.deck,
        accountId: p1Entry.att.playerId,
        topBadge: p1Entry.att.topBadge ?? null,
      },
      p2: {
        name: p2Entry.att.displayName,
        token: p2Token,
        deck: p2Entry.deck,
        accountId: p2Entry.att.playerId,
        topBadge: p2Entry.att.topBadge ?? null,
      },
    });

    // Ensure both sockets are still open after async initMatch before mutating state or notifying
    if (a.ws.readyState !== WebSocket.OPEN || b.ws.readyState !== WebSocket.OPEN) {
      this.broadcastSnapshot();
      return false;
    }

    if (acceptedChallenge) {
      sendJson(acceptedChallenge.challengerWs, {
        type: 'CHALLENGE_UPDATED',
        challengeId: acceptedChallenge.challengeId,
        status: 'ACCEPTED',
      });
    }

    // Clean up any pending challenges involving either matched player
    this.ctx.storage.sql.exec(
      'DELETE FROM lobby_challenges WHERE from_client_id IN (?, ?) OR to_client_id IN (?, ?)',
      p1Entry.att.clientId,
      p2Entry.att.clientId,
      p1Entry.att.clientId,
      p2Entry.att.clientId
    );

    this.ctx.storage.sql.exec(
      'INSERT OR REPLACE INTO active_matches (match_id, created_at) VALUES (?, ?)',
      matchId,
      Date.now()
    );

    for (const [entry, playerId, token, oppName] of [
      [p1Entry, 'p1', p1Token, p2Entry.att.displayName] as const,
      [p2Entry, 'p2', p2Token, p1Entry.att.displayName] as const,
    ]) {
      entry.att.status = 'IN_MATCH';
      entry.att.queuedAt = null;
      entry.att.matchId = matchId;
      entry.ws.serializeAttachment(entry.att);

      sendJson(entry.ws, {
        type: 'MATCH_FOUND',
        matchId,
        playerId,
        playerToken: token,
        opponentName: oppName,
        battlefieldTheme,
        source,
      });
    }

    this.appendFeedEntry({
      id: `feed-${crypto.randomUUID().slice(0, 8)}`,
      timestamp: Date.now(),
      kind: 'MATCH',
      text: `${p1Entry.att.displayName} vs ${p2Entry.att.displayName} started a shift!`,
    });

    this.broadcastSnapshot();
    return true;
  }

  private appendFeedEntry(entry: LobbyFeedEntry): void {
    this.ctx.storage.sql.exec(
      'INSERT INTO lobby_feed (id, timestamp, kind, actor_name, text) VALUES (?, ?, ?, ?, ?)',
      entry.id,
      entry.timestamp,
      entry.kind,
      entry.actorName ?? null,
      entry.text
    );
    this.ctx.storage.sql.exec(
      `DELETE FROM lobby_feed WHERE id NOT IN (
        SELECT id FROM lobby_feed ORDER BY timestamp DESC LIMIT ?
      )`,
      MAX_LOBBY_FEED_ITEMS
    );
  }

  private getFeedEntries(): LobbyFeedEntry[] {
    const rows = this.ctx.storage.sql
      .exec<{
        id: string;
        timestamp: number;
        kind: 'SYSTEM' | 'EMOTE' | 'CHAT' | 'MATCH';
        actor_name: string | null;
        text: string;
      }>('SELECT id, timestamp, kind, actor_name, text FROM lobby_feed ORDER BY timestamp ASC')
      .toArray();
    return rows.map((r) => ({
      id: r.id,
      timestamp: r.timestamp,
      kind: r.kind,
      actorName: r.actor_name ?? undefined,
      text: r.text,
    }));
  }

  private getAllChallenges(): LobbyChallenge[] {
    const cutoff = Date.now() - CHALLENGE_TTL_MS;
    const openClientIds = new Set<string>();
    for (const sock of this.ctx.getWebSockets()) {
      if (sock.readyState !== WebSocket.OPEN) continue;
      const att = this.getAttachment(sock);
      if (att) {
        openClientIds.add(att.clientId);
      }
    }

    const rows = this.ctx.storage.sql
      .exec<{
        challenge_id: string;
        from_client_id: string;
        from_name: string;
        from_deck_name: string;
        to_client_id: string;
        to_name: string;
        created_at: number;
      }>(
        'SELECT challenge_id, from_client_id, from_name, from_deck_name, to_client_id, to_name, created_at FROM lobby_challenges ORDER BY created_at DESC'
      )
      .toArray();

    const active: LobbyChallenge[] = [];
    for (const r of rows) {
      if (
        r.created_at < cutoff ||
        !openClientIds.has(r.from_client_id) ||
        !openClientIds.has(r.to_client_id)
      ) {
        this.ctx.storage.sql.exec('DELETE FROM lobby_challenges WHERE challenge_id = ?', r.challenge_id);
        continue;
      }
      active.push({
        challengeId: r.challenge_id,
        fromClientId: r.from_client_id,
        fromName: r.from_name,
        fromDeckName: r.from_deck_name,
        toClientId: r.to_client_id,
        toName: r.to_name,
        createdAt: r.created_at,
      });
    }
    return active;
  }

  private getActiveMatchCount(): number {
    // Prune stale active matches older than 4 hours
    const cutoff = Date.now() - 4 * 60 * 60 * 1000;
    this.ctx.storage.sql.exec('DELETE FROM active_matches WHERE created_at < ?', cutoff);
    const row = this.ctx.storage.sql
      .exec<{ cnt: number }>('SELECT COUNT(*) as cnt FROM active_matches')
      .one();
    return Number(row?.cnt ?? 0);
  }

  private broadcastSnapshot(excludeWs?: WebSocket): void {
    const players: OnlinePlayerSummary[] = [];
    const activeSockets: Array<{ ws: CFWebSocket; att: LobbyConnectionAttachment }> = [];

    for (const sock of this.ctx.getWebSockets()) {
      if (sock === excludeWs || sock.readyState !== WebSocket.OPEN) continue;
      const att = this.getAttachment(sock);
      if (!att) continue;
      activeSockets.push({ ws: sock, att });
      players.push({
        clientId: att.clientId,
        playerId: att.playerId,
        displayName: att.displayName,
        status: att.status,
        deckName: att.deck?.deckName || 'No Deck Selected',
        supervisorCardId: att.supervisorCardId,
        supervisorName: att.supervisorName,
        matchId: att.matchId,
        joinedAt: att.joinedAt,
        rating: att.rating,
        wins: att.wins,
        losses: att.losses,
        currentStreak: att.currentStreak,
        leaderboardRank: att.leaderboardRank ?? null,
        topBadge: att.topBadge ?? null,
        slotHighScore: att.slotHighScore,
      });
    }

    const activeMatchCount = this.getActiveMatchCount();
    const challenges = this.getAllChallenges();
    const feed = this.getFeedEntries();
    const serverTime = Date.now();

    for (const { ws, att } of activeSockets) {
      sendJson(ws, {
        type: 'LOBBY_SNAPSHOT',
        players,
        activeMatchCount,
        incomingChallenges: challenges.filter((c) => c.toClientId === att.clientId),
        outgoingChallenges: challenges.filter((c) => c.fromClientId === att.clientId),
        feed,
        presets: PRESET_LOBBY_EMOTES,
        serverTime,
      });
    }
  }

  private findSocketByClientId(clientId: string): CFWebSocket | null {
    for (const sock of this.ctx.getWebSockets()) {
      if (sock.readyState !== WebSocket.OPEN) continue;
      const att = this.getAttachment(sock);
      if (att?.clientId === clientId) return sock;
    }
    return null;
  }

  private getAttachment(ws: CFWebSocket): LobbyConnectionAttachment | null {
    try {
      const att = ws.deserializeAttachment() as LobbyConnectionAttachment | null;
      return att && typeof att.clientId === 'string' ? att : null;
    } catch {
      return null;
    }
  }
}
