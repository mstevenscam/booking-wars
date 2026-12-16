/**
 * BOOKING WARS — Authoritative Match Room Durable Object
 *
 * Executes pure TypeScript src/engine/ rules as the authoritative referee, enforces
 * server-stamped player ownership, redacts hidden opponent state, manages 90s turn timers
 * and 60s reconnect grace windows via DO alarms, and persists every mutation to SQLite.
 */

import { DurableObject } from 'cloudflare:workers';
import {
  createInitialGameState,
  reapplyGameStateDescriptors,
  type GameState,
  type MatchStatus,
  type PlayerId,
} from '../../src/engine/state.js';
import { executeAction, type GameEngineAction } from '../../src/engine/actions.js';
import { advanceToNextPhase } from '../../src/engine/turn_manager.js';
import {
  IN_MATCH_QUICK_EMOTES,
  MATCH_EMOTE_COOLDOWN_MS,
  MAX_MESSAGE_BYTES,
  RECONNECT_GRACE_MS,
  TURN_DURATION_MS,
  type MatchClientMessage,
  type MatchQuickEmoteEvent,
  type MatchServerMessage,
  type MultiplayerBattlefieldTheme,
  type MultiplayerDeckSubmission,
  type PostMatchRatingSummary,
} from './protocol.js';
import { getSharedWorkStudyCardIds, validateMultiplayerDeck } from './catalog.js';
import { recordCompletedMatch } from './d1AccountService.js';
import {
  syncLiveCatalogFromD1,
  validatePlayerLockedLiveCardOwnership,
} from './liveCardService.js';
import { redactGameStateForPlayer } from './redaction.js';
import type { GlobalLobbyDO } from './GlobalLobbyDO.js';

export interface Env {
  GLOBAL_LOBBY: DurableObjectNamespace<GlobalLobbyDO>;
  MATCH_ROOM: DurableObjectNamespace<MatchRoomDO>;
  BOOKING_WARS_DB?: D1Database;
}

export interface InitMatchParams {
  matchId: string;
  battlefieldTheme: MultiplayerBattlefieldTheme;
  prngSeed: number;
  p1: {
    name: string;
    token: string;
    deck: MultiplayerDeckSubmission;
    accountId?: string;
    topBadge?: string | null;
  };
  p2: {
    name: string;
    token: string;
    deck: MultiplayerDeckSubmission;
    accountId?: string;
    topBadge?: string | null;
  };
}

interface StoredPlayerMeta {
  name: string;
  token: string;
  deck: MultiplayerDeckSubmission;
  supervisorCardId?: string;
  accountId?: string;
  topBadge?: string | null;
  lastEmoteAt?: number;
  connected: boolean;
  disconnectDeadlineAt: number | null;
}

interface PersistedMatchRecord {
  matchId: string;
  battlefieldTheme: MultiplayerBattlefieldTheme;
  gameState: GameState;
  players: Record<PlayerId, StoredPlayerMeta>;
  turnDeadlineAt: number | null;
  rematchRequestedBy: PlayerId[];
  finishReason: string | null;
  lobbyNotified: boolean;
  postMatchSummaries?: Partial<Record<PlayerId, PostMatchRatingSummary>>;
  roundNumber?: number;
  createdAt: number;
  updatedAt: number;
}

interface MatchSocketAttachment {
  playerId: PlayerId;
}

function randomUint32(): number {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return buf[0];
}

function sendJson(ws: WebSocket, msg: MatchServerMessage): void {
  try {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
    }
  } catch {
    // Socket closing/closed
  }
}

export class MatchRoomDO extends DurableObject<Env> {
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
        CREATE TABLE IF NOT EXISTS match_state (
          id INTEGER PRIMARY KEY CHECK (id = 1),
          payload TEXT NOT NULL
        );
      `);
    });
  }

  async initMatch(params: InitMatchParams): Promise<{ ok: boolean }> {
    if (this.env.BOOKING_WARS_DB) await syncLiveCatalogFromD1(this.env.BOOKING_WARS_DB);
    const p1Val = validateMultiplayerDeck(params.p1.deck);
    if (!p1Val.valid) {
      throw new Error(`Player 1 deck invalid: ${p1Val.errors.join('; ')}`);
    }
    const p2Val = validateMultiplayerDeck(params.p2.deck);
    if (!p2Val.valid) {
      throw new Error(`Player 2 deck invalid: ${p2Val.errors.join('; ')}`);
    }
    if (this.env.BOOKING_WARS_DB) {
      const p1LockErr = await validatePlayerLockedLiveCardOwnership(
        this.env.BOOKING_WARS_DB,
        params.p1.accountId,
        params.p1.deck.cards
      );
      if (p1LockErr) {
        throw new Error(`LOCKED_CARD_UNOWNED: ${p1LockErr}`);
      }
      const p2LockErr = await validatePlayerLockedLiveCardOwnership(
        this.env.BOOKING_WARS_DB,
        params.p2.accountId,
        params.p2.deck.cards
      );
      if (p2LockErr) {
        throw new Error(`LOCKED_CARD_UNOWNED: ${p2LockErr}`);
      }
    }

    const now = Date.now();
    const gameState = createInitialGameState({
      matchId: params.matchId,
      config: 'CONFIG_D',
      p1Deck: p1Val.cardDefinitions,
      p2Deck: p2Val.cardDefinitions,
      prngSeed: params.prngSeed,
      shuffleDecks: true,
      tempInternArtworkPool: getSharedWorkStudyCardIds(),
    });

    const record: PersistedMatchRecord = {
      matchId: params.matchId,
      battlefieldTheme: params.battlefieldTheme,
      gameState,
      players: {
        p1: {
          name: params.p1.name,
          token: params.p1.token,
          deck: params.p1.deck,
          supervisorCardId: p1Val.supervisorCardId,
          accountId: params.p1.accountId,
          topBadge: params.p1.topBadge ?? null,
          lastEmoteAt: 0,
          connected: false,
          disconnectDeadlineAt: now + RECONNECT_GRACE_MS,
        },
        p2: {
          name: params.p2.name,
          token: params.p2.token,
          deck: params.p2.deck,
          supervisorCardId: p2Val.supervisorCardId,
          accountId: params.p2.accountId,
          topBadge: params.p2.topBadge ?? null,
          lastEmoteAt: 0,
          connected: false,
          disconnectDeadlineAt: now + RECONNECT_GRACE_MS,
        },
      },
      turnDeadlineAt: now + TURN_DURATION_MS,
      rematchRequestedBy: [],
      finishReason: null,
      lobbyNotified: false,
      roundNumber: 1,
      createdAt: now,
      updatedAt: now,
    };

    this.saveRecord(record);
    await this.scheduleNextAlarm(record);
    return { ok: true };
  }

  async fetch(request: Request): Promise<Response> {
    if (request.headers.get('Upgrade') !== 'websocket') {
      return new Response('Expected WebSocket upgrade', { status: 426 });
    }

    const url = new URL(request.url);
    const token = url.searchParams.get('token')?.trim() || '';
    const record = this.loadRecord();
    if (!record) {
      return new Response('Match not found', { status: 404 });
    }

    let playerId: PlayerId | null = null;
    if (token && token === record.players.p1.token) {
      playerId = 'p1';
    } else if (token && token === record.players.p2.token) {
      playerId = 'p2';
    }
    if (!playerId) {
      return new Response('Unauthorized match token', { status: 403 });
    }

    // Close any previous socket held by the same player (e.g. browser refresh reconnect)
    for (const existingWs of this.ctx.getWebSockets()) {
      const existingAtt = this.getAttachment(existingWs);
      if (existingAtt?.playerId === playerId) {
        try {
          existingWs.close(1000, 'Replaced by reconnecting session');
        } catch {
          // Ignore
        }
      }
    }

    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ playerId } satisfies MatchSocketAttachment);

    record.players[playerId].connected = true;
    record.players[playerId].disconnectDeadlineAt = null;
    record.updatedAt = Date.now();
    this.saveRecord(record);
    await this.scheduleNextAlarm(record);

    this.broadcastMatchState(record);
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

    let parsed: MatchClientMessage;
    try {
      parsed = JSON.parse(raw) as MatchClientMessage;
    } catch {
      sendJson(ws, { type: 'ERROR', code: 'INVALID_JSON', message: 'Malformed JSON payload.' });
      return;
    }

    const att = this.getAttachment(ws);
    if (!att) {
      sendJson(ws, { type: 'ERROR', code: 'UNAUTHORIZED', message: 'Unauthenticated match socket.' });
      return;
    }

    if (parsed.type === 'PING') {
      sendJson(ws, { type: 'PONG', ts: parsed.ts, serverTime: Date.now() });
      return;
    }

    const record = this.loadRecord();
    if (!record) {
      sendJson(ws, { type: 'ERROR', code: 'MATCH_MISSING', message: 'Match state unavailable.' });
      return;
    }

    const playerId = att.playerId;

    if (parsed.type === 'SYNC') {
      sendJson(ws, this.buildStateMessageFor(record, playerId));
      return;
    }

    if (parsed.type === 'SEND_MATCH_EMOTE') {
      const rawIdx = Number(parsed.emoteIndex);
      const idx = Number.isInteger(rawIdx) ? rawIdx : -1;
      if (idx < 0 || idx >= IN_MATCH_QUICK_EMOTES.length) {
        sendJson(ws, { type: 'ERROR', code: 'INVALID_EMOTE', message: 'Unknown quick emote.' });
        return;
      }
      const now = Date.now();
      const lastEmoteAt = record.players[playerId].lastEmoteAt ?? 0;
      if (now - lastEmoteAt < MATCH_EMOTE_COOLDOWN_MS) {
        sendJson(ws, {
          type: 'ERROR',
          code: 'RATE_LIMITED',
          message: 'Please wait a moment before sending another quick emote.',
        });
        return;
      }
      record.players[playerId].lastEmoteAt = now;
      record.updatedAt = now;
      this.saveRecord(record);

      const emote: MatchQuickEmoteEvent = {
        id: `emote-${crypto.randomUUID().slice(0, 8)}`,
        fromPlayerId: playerId,
        fromName: record.players[playerId].name,
        emoteIndex: idx,
        text: IN_MATCH_QUICK_EMOTES[idx],
        timestamp: now,
      };
      for (const sock of this.ctx.getWebSockets()) {
        if (sock.readyState !== WebSocket.OPEN) continue;
        sendJson(sock, { type: 'MATCH_EMOTE', emote });
      }
      return;
    }

    if (parsed.type === 'CONCEDE') {
      if (record.gameState.status !== 'ACTIVE') {
        sendJson(ws, { type: 'ACTION_REJECTED', code: 'MATCH_COMPLETED', message: 'Match has already ended.' });
        return;
      }
      const winnerId: PlayerId = playerId === 'p1' ? 'p2' : 'p1';
      record.gameState.status = 'COMPLETED';
      record.gameState.result = {
        winner: winnerId,
        loser: playerId,
        winReason: `${record.players[playerId].name} conceded the shift.`,
        turnCompleted: record.gameState.currentTurn,
      };
      record.gameState.historyLog.push(`${record.players[playerId].name} conceded.`);
      record.finishReason = `${record.players[playerId].name} conceded.`;
      record.turnDeadlineAt = null;
      record.updatedAt = Date.now();

      this.saveRecord(record);
      await this.scheduleNextAlarm(record);
      this.broadcastMatchState(record);
      await this.notifyLobbyIfFinished(record);
      return;
    }

    if (parsed.type === 'REQUEST_REMATCH') {
      if (record.gameState.status !== 'COMPLETED') {
        sendJson(ws, { type: 'ACTION_REJECTED', code: 'MATCH_STILL_ACTIVE', message: 'Finish the match before requesting a rematch.' });
        return;
      }
      const oppId: PlayerId = playerId === 'p1' ? 'p2' : 'p1';
      if (!record.players[oppId].connected) {
        sendJson(ws, {
          type: 'ACTION_REJECTED',
          code: 'OPPONENT_LEFT',
          message: 'Opponent has already left the match room.',
        });
        return;
      }
      if (!record.rematchRequestedBy.includes(playerId)) {
        record.rematchRequestedBy.push(playerId);
      }

      if (record.rematchRequestedBy.includes('p1') && record.rematchRequestedBy.includes('p2')) {
        const oldP1 = record.players.p1;
        const oldP2 = record.players.p2;
        if (this.env.BOOKING_WARS_DB) await syncLiveCatalogFromD1(this.env.BOOKING_WARS_DB);
        const p1Val = validateMultiplayerDeck(oldP2.deck);
        const p2Val = validateMultiplayerDeck(oldP1.deck);
        if (!p1Val.valid || !p2Val.valid) {
          sendJson(ws, { type: 'ERROR', code: 'REMATCH_INVALID_DECK', message: 'Unable to start rematch due to invalid deck.' });
          return;
        }
        if (this.env.BOOKING_WARS_DB) {
          const p1LockErr = await validatePlayerLockedLiveCardOwnership(
            this.env.BOOKING_WARS_DB,
            oldP2.accountId,
            oldP2.deck.cards
          );
          const p2LockErr = await validatePlayerLockedLiveCardOwnership(
            this.env.BOOKING_WARS_DB,
            oldP1.accountId,
            oldP1.deck.cards
          );
          if (p1LockErr || p2LockErr) {
            sendJson(ws, {
              type: 'ERROR',
              code: 'LOCKED_CARD_UNOWNED',
              message: p1LockErr || p2LockErr || 'Locked card ownership required.',
            });
            return;
          }
        }

        const latest = this.loadRecord();
        if (
          !latest ||
          latest.gameState.status !== 'COMPLETED' ||
          (latest.roundNumber ?? 1) !== (record.roundNumber ?? 1)
        ) {
          return;
        }
        if (!latest.players.p1.connected || !latest.players.p2.connected) {
          latest.rematchRequestedBy = latest.rematchRequestedBy.filter(
            (pid) => latest.players[pid].connected
          );
          latest.updatedAt = Date.now();
          this.saveRecord(latest);
          this.broadcastMatchState(latest);
          sendJson(ws, {
            type: 'ACTION_REJECTED',
            code: 'OPPONENT_LEFT',
            message: 'Opponent has already left the match room.',
          });
          return;
        }

        const latestP1 = latest.players.p1;
        const latestP2 = latest.players.p2;

        // Swap seats for fairness on rematch while keeping each player's token
        const newSeed = randomUint32();
        const nextGameState = createInitialGameState({
          matchId: latest.matchId,
          config: 'CONFIG_D',
          p1Deck: p1Val.cardDefinitions,
          p2Deck: p2Val.cardDefinitions,
          prngSeed: newSeed,
          shuffleDecks: true,
          tempInternArtworkPool: getSharedWorkStudyCardIds(),
        });

        const nextP1Meta: StoredPlayerMeta = {
          ...latestP2,
          supervisorCardId: p1Val.supervisorCardId,
          lastEmoteAt: 0,
          disconnectDeadlineAt: latestP2.connected ? null : Date.now() + RECONNECT_GRACE_MS,
        };
        const nextP2Meta: StoredPlayerMeta = {
          ...latestP1,
          supervisorCardId: p2Val.supervisorCardId,
          lastEmoteAt: 0,
          disconnectDeadlineAt: latestP1.connected ? null : Date.now() + RECONNECT_GRACE_MS,
        };

        latest.gameState = nextGameState;
        latest.players = { p1: nextP1Meta, p2: nextP2Meta };
        latest.rematchRequestedBy = [];
        latest.finishReason = null;
        latest.lobbyNotified = false;
        latest.postMatchSummaries = undefined;
        latest.roundNumber = (latest.roundNumber ?? 1) + 1;
        latest.turnDeadlineAt = Date.now() + TURN_DURATION_MS;
        latest.updatedAt = Date.now();

        // Update socket attachments to reflect swapped seats
        for (const sock of this.ctx.getWebSockets()) {
          const sockAtt = this.getAttachment(sock);
          if (sockAtt) {
            const swappedId: PlayerId = sockAtt.playerId === 'p1' ? 'p2' : 'p1';
            sock.serializeAttachment({ playerId: swappedId } satisfies MatchSocketAttachment);
            sendJson(sock, {
              type: 'REMATCH_STARTED',
              matchId: latest.matchId,
              localPlayerId: swappedId,
            });
          }
        }

        this.saveRecord(latest);
        await this.scheduleNextAlarm(latest);
        this.broadcastMatchState(latest);
        return;
      }

      record.updatedAt = Date.now();
      this.saveRecord(record);
      this.broadcastMatchState(record);
      return;
    }

    if (parsed.type === 'ENGINE_ACTION') {
      if (record.gameState.status !== 'ACTIVE') {
        sendJson(ws, { type: 'ACTION_REJECTED', code: 'MATCH_COMPLETED', message: 'Match is already completed.' });
        return;
      }

      const expectedActor: PlayerId = record.gameState.pendingDecision
        ? record.gameState.pendingDecision.playerId
        : record.gameState.activePlayerId;

      if (playerId !== expectedActor) {
        sendJson(ws, {
          type: 'ACTION_REJECTED',
          code: 'NOT_YOUR_TURN',
          message: 'Wait for your opponent to act.',
        });
        return;
      }

      const prevActive = record.gameState.activePlayerId;
      const prevTurn = record.gameState.currentTurn;
      const prevPhase = record.gameState.currentPhase;

      let success = false;
      let errCode = 'ILLEGAL_ACTION';
      let errMessage = 'Action could not be executed.';

      if (parsed.payload?.kind === 'ADVANCE_PHASE') {
        const res = advanceToNextPhase(record.gameState);
        success = res.success;
        if (!res.success && res.error) {
          errMessage = res.error;
        }
      } else if (parsed.payload?.kind === 'GAME_ACTION' && parsed.payload.action) {
        // Server strictly overwrites playerId with authenticated socket playerId
        const stampedAction = {
          ...parsed.payload.action,
          playerId,
        } as GameEngineAction;
        const res = executeAction(record.gameState, stampedAction);
        success = res.success;
        if (!res.success) {
          errCode = res.code || 'ILLEGAL_ACTION';
          errMessage = res.error || 'Illegal action.';
        }
      } else {
        errCode = 'INVALID_ACTION_PAYLOAD';
        errMessage = 'Malformed action payload.';
      }

      if (!success) {
        sendJson(ws, { type: 'ACTION_REJECTED', code: errCode, message: errMessage });
        return;
      }

      const statusAfter = (record.gameState as { status: MatchStatus }).status;
      if (statusAfter === 'COMPLETED') {
        record.turnDeadlineAt = null;
        if (!record.finishReason && record.gameState.result) {
          record.finishReason = record.gameState.result.winReason;
        }
      } else if (
        record.gameState.activePlayerId !== prevActive ||
        record.gameState.currentTurn !== prevTurn ||
        (prevPhase === 'SHIFT_START' && record.gameState.currentPhase === 'OPERATIONAL_ACTION')
      ) {
        record.turnDeadlineAt = Date.now() + TURN_DURATION_MS;
      }

      record.updatedAt = Date.now();
      this.saveRecord(record);
      await this.scheduleNextAlarm(record);
      this.broadcastMatchState(record);
      await this.notifyLobbyIfFinished(record);
      return;
    }
  }

  async webSocketClose(ws: CFWebSocket, code: number, reason: string): Promise<void> {
    await this.handleSocketDisconnect(ws);
    try {
      ws.close(code >= 1000 && code < 5000 && ![1004, 1005, 1006, 1015].includes(code) ? code : 1000, reason);
    } catch {
      // Ignore
    }
  }

  async webSocketError(ws: CFWebSocket): Promise<void> {
    await this.handleSocketDisconnect(ws);
  }

  async alarm(): Promise<void> {
    const record = this.loadRecord();
    if (!record || record.gameState.status !== 'ACTIVE') {
      return;
    }

    const now = Date.now();
    let changed = false;

    // 1. Check reconnect grace expiry first
    for (const pid of ['p1', 'p2'] as PlayerId[]) {
      const meta = record.players[pid];
      if (!meta.connected && meta.disconnectDeadlineAt !== null && now >= meta.disconnectDeadlineAt) {
        const oppId: PlayerId = pid === 'p1' ? 'p2' : 'p1';
        record.gameState.status = 'COMPLETED';
        record.gameState.result = {
          winner: oppId,
          loser: pid,
          winReason: `${meta.name} disconnected and did not return within 60 seconds.`,
          turnCompleted: record.gameState.currentTurn,
        };
        record.gameState.historyLog.push(`${meta.name} forfeited due to disconnect timeout.`);
        record.finishReason = `${meta.name} disconnected.`;
        record.turnDeadlineAt = null;
        changed = true;
        break;
      }
    }

    // 2. Check turn timer expiry
    if (record.gameState.status === 'ACTIVE' && record.turnDeadlineAt !== null && now >= record.turnDeadlineAt) {
      const timedOutActor: PlayerId = record.gameState.pendingDecision
        ? record.gameState.pendingDecision.playerId
        : record.gameState.activePlayerId;

      record.gameState.historyLog.push(
        `Turn timer expired for ${record.players[timedOutActor].name}; shift auto-advanced.`
      );

      // Safely resolve any pending decision blocking phase progression
      for (let guard = 0; guard < 6 && record.gameState.status === 'ACTIVE'; guard++) {
        if (record.gameState.pendingDecision) {
          this.autoResolvePendingDecision(record.gameState);
          changed = true;
          continue;
        }
        const beforeActor = record.gameState.activePlayerId;
        const adv = advanceToNextPhase(record.gameState);
        changed = true;
        if (!adv.success) break;
        if (record.gameState.activePlayerId !== beforeActor && !record.gameState.pendingDecision) {
          break;
        }
      }

      if (record.gameState.status === 'ACTIVE') {
        record.turnDeadlineAt = now + TURN_DURATION_MS;
      } else {
        record.turnDeadlineAt = null;
        if (!record.finishReason && record.gameState.result) {
          record.finishReason = record.gameState.result.winReason;
        }
      }
    }

    if (changed) {
      record.updatedAt = now;
      this.saveRecord(record);
      await this.scheduleNextAlarm(record);
      this.broadcastMatchState(record);
      await this.notifyLobbyIfFinished(record);
    } else {
      await this.scheduleNextAlarm(record);
    }
  }

  private async handleSocketDisconnect(ws: CFWebSocket): Promise<void> {
    const att = this.getAttachment(ws);
    if (!att) return;

    // Only mark disconnected if no other active socket holds this playerId
    const stillHasOpenSocket = this.ctx.getWebSockets().some((sock) => {
      if (sock === ws || sock.readyState !== WebSocket.OPEN) return false;
      const otherAtt = this.getAttachment(sock);
      return otherAtt?.playerId === att.playerId;
    });
    if (stillHasOpenSocket) return;

    const record = this.loadRecord();
    if (!record) return;

    record.players[att.playerId].connected = false;
    if (record.gameState.status === 'ACTIVE') {
      record.players[att.playerId].disconnectDeadlineAt = Date.now() + RECONNECT_GRACE_MS;
    } else if (
      record.gameState.status === 'COMPLETED' &&
      record.rematchRequestedBy.includes(att.playerId)
    ) {
      record.rematchRequestedBy = record.rematchRequestedBy.filter((pid) => pid !== att.playerId);
    }
    record.updatedAt = Date.now();
    this.saveRecord(record);
    await this.scheduleNextAlarm(record);
    this.broadcastMatchState(record);
  }

  private autoResolvePendingDecision(state: GameState): void {
    const dec = state.pendingDecision;
    if (!dec) return;
    if (dec.type === 'CAPACITY_TRIAGE') {
      const hasDiscard = dec.allowedOptions.some((o) => o.type === 'DISCARD_TO_BREAKROOM' && o.isAvailable);
      const hasReroute = dec.allowedOptions.some((o) => o.type === 'REROUTE_TO_HAND' && o.isAvailable);
      if (hasDiscard) {
        executeAction(state, {
          type: 'RESOLVE_TRIAGE',
          playerId: dec.playerId,
          ticketId: dec.ticketId,
          decision: { type: 'DISCARD_TO_BREAKROOM' },
        });
      } else if (hasReroute) {
        executeAction(state, {
          type: 'RESOLVE_TRIAGE',
          playerId: dec.playerId,
          ticketId: dec.ticketId,
          decision: { type: 'REROUTE_TO_HAND' },
        });
      } else {
        const firstSlot = state.players[dec.playerId].battlefield[0];
        if (firstSlot) {
          executeAction(state, {
            type: 'RESOLVE_TRIAGE',
            playerId: dec.playerId,
            ticketId: dec.ticketId,
            decision: { type: 'RETIRE_EXISTING', boardUnitId: firstSlot.card.instanceId },
          });
        }
      }
      return;
    }

    if (dec.type === 'ABILITY_TARGET_SELECTION' && dec.allowedTargets.length > 0) {
      executeAction(state, {
        type: 'RESOLVE_ABILITY_TARGET',
        playerId: dec.playerId,
        target: dec.allowedTargets[0].target,
      });
      return;
    }

    if (dec.type === 'EQUIPMENT_ATTACHMENT_SELECTION' && dec.eligibleHostInstanceIds.length > 0) {
      executeAction(state, {
        type: 'SELECT_EQUIPMENT_HOST',
        playerId: dec.playerId,
        hostInstanceId: dec.eligibleHostInstanceIds[0],
      });
      return;
    }

    if (dec.type === 'DECK_CARD_SELECTION' && dec.candidateCards.length > 0) {
      executeAction(state, {
        type: 'RESOLVE_DECK_SELECTION',
        playerId: dec.playerId,
        chosenInstanceId: dec.candidateCards[0].instanceId,
      });
      return;
    }

    if (dec.type === 'COMBAT_TARGET_SELECTION' && dec.allowedTargets.length > 0) {
      executeAction(state, {
        type: 'RESOLVE_COMBAT_TARGET',
        playerId: dec.playerId,
        target: dec.allowedTargets[0].target,
      });
      return;
    }

    state.pendingDecision = null;
  }

  private async scheduleNextAlarm(record: PersistedMatchRecord): Promise<void> {
    if (record.gameState.status !== 'ACTIVE') {
      await this.ctx.storage.deleteAlarm();
      return;
    }

    const candidates: number[] = [];
    if (record.turnDeadlineAt !== null) {
      candidates.push(record.turnDeadlineAt);
    }
    for (const pid of ['p1', 'p2'] as PlayerId[]) {
      const meta = record.players[pid];
      if (!meta.connected && meta.disconnectDeadlineAt !== null) {
        candidates.push(meta.disconnectDeadlineAt);
      }
    }

    if (candidates.length === 0) {
      await this.ctx.storage.deleteAlarm();
      return;
    }
    const nextAt = Math.min(...candidates);
    await this.ctx.storage.setAlarm(nextAt);
  }

  private async notifyLobbyIfFinished(record: PersistedMatchRecord): Promise<void> {
    if (record.gameState.status !== 'COMPLETED' || record.lobbyNotified) return;
    record.lobbyNotified = true;
    this.saveRecord(record);

    const rawWinner = record.gameState.result?.winner;
    const winnerId: PlayerId | null =
      rawWinner === 'p1' || rawWinner === 'p2' ? rawWinner : null;
    const finishReason =
      record.finishReason ||
      record.gameState.result?.winReason ||
      'Match completed.';

    if (this.env.BOOKING_WARS_DB) {
      try {
        const round = record.roundNumber ?? 1;
        const matchRecordId = round > 1 ? `${record.matchId}-r${round}` : record.matchId;
        const summaries = await recordCompletedMatch(this.env.BOOKING_WARS_DB, {
          matchId: matchRecordId,
          p1: {
            accountId: record.players.p1.accountId,
            name: record.players.p1.name,
            supervisorId: record.players.p1.supervisorCardId ?? null,
          },
          p2: {
            accountId: record.players.p2.accountId,
            name: record.players.p2.name,
            supervisorId: record.players.p2.supervisorCardId ?? null,
          },
          winner: winnerId,
          finishReason,
          turns: record.gameState.currentTurn,
          endedAt: record.updatedAt,
        });
        if (summaries) {
          const latest = this.loadRecord();
          if (latest && (latest.roundNumber ?? 1) === (record.roundNumber ?? 1)) {
            latest.postMatchSummaries = summaries;
            if (summaries.p1) {
              latest.players.p1.topBadge = summaries.p1.topBadge;
            }
            if (summaries.p2) {
              latest.players.p2.topBadge = summaries.p2.topBadge;
            }
            this.saveRecord(latest);
            this.broadcastMatchState(latest);
          }
        }
      } catch {
        // Non-fatal if D1 persistence fails
      }
    }

    const summaryText =
      winnerId === 'p1' || winnerId === 'p2'
        ? `${record.players[winnerId].name} defeated ${record.players[winnerId === 'p1' ? 'p2' : 'p1'].name}!`
        : `${record.players.p1.name} vs ${record.players.p2.name} ended in a draw.`;

    try {
      const lobby = this.env.GLOBAL_LOBBY.getByName('global-lobby');
      await lobby.reportMatchFinished(record.matchId, summaryText);
    } catch {
      // Non-fatal if lobby notification fails
    }
  }

  private buildStateMessageFor(record: PersistedMatchRecord, playerId: PlayerId): MatchServerMessage {
    const oppId: PlayerId = playerId === 'p1' ? 'p2' : 'p1';
    const selfMeta = record.players[playerId];
    const oppMeta = record.players[oppId];

    return {
      type: 'MATCH_STATE',
      matchId: record.matchId,
      gameState: redactGameStateForPlayer(record.gameState, playerId),
      localPlayerId: playerId,
      localPlayerName: selfMeta.name,
      opponentPlayerName: oppMeta.name,
      localSupervisorCardId: selfMeta.supervisorCardId,
      opponentSupervisorCardId: oppMeta.supervisorCardId,
      localTopBadge: selfMeta.topBadge ?? null,
      opponentTopBadge: oppMeta.topBadge ?? null,
      postMatchSummary: record.postMatchSummaries?.[playerId] ?? null,
      battlefieldTheme: record.battlefieldTheme,
      turnDeadlineAt: record.turnDeadlineAt,
      opponentConnected: oppMeta.connected,
      opponentReconnectDeadlineAt: oppMeta.disconnectDeadlineAt,
      rematchRequestedBy: [...record.rematchRequestedBy],
      finishReason: record.finishReason,
      serverTime: Date.now(),
    };
  }

  private broadcastMatchState(record: PersistedMatchRecord): void {
    for (const sock of this.ctx.getWebSockets()) {
      if (sock.readyState !== WebSocket.OPEN) continue;
      const att = this.getAttachment(sock);
      if (!att) continue;
      sendJson(sock, this.buildStateMessageFor(record, att.playerId));
    }
  }

  private loadRecord(): PersistedMatchRecord | null {
    const rows = this.ctx.storage.sql
      .exec<{ payload: string }>('SELECT payload FROM match_state WHERE id = 1')
      .toArray();
    if (rows.length === 0) return null;
    try {
      const parsed = JSON.parse(rows[0].payload) as PersistedMatchRecord;
      if (parsed && parsed.gameState) {
        reapplyGameStateDescriptors(parsed.gameState);
      }
      return parsed;
    } catch {
      return null;
    }
  }

  private saveRecord(record: PersistedMatchRecord): void {
    this.ctx.storage.sql.exec(
      'INSERT OR REPLACE INTO match_state (id, payload) VALUES (1, ?)',
      JSON.stringify(record)
    );
  }

  private getAttachment(ws: CFWebSocket): MatchSocketAttachment | null {
    try {
      const att = ws.deserializeAttachment() as MatchSocketAttachment | null;
      return att && (att.playerId === 'p1' || att.playerId === 'p2') ? att : null;
    } catch {
      return null;
    }
  }
}
