/**
 * BOOKING WARS — Multiplayer WebSocket Clients (Lobby + Authoritative Remote Match)
 */

import {
  reapplyGameStateDescriptors,
  type CombatTarget,
  type GameState,
  type PlayerId,
} from '../../engine/state';
import type { AbilityTarget } from '../../engine/abilities';
import {
  LOBBY_CHAT_MAX_CHARS,
  PRESET_LOBBY_EMOTES,
  type LobbyChallenge,
  type LobbyClientMessage,
  type LobbyFeedEntry,
  type LobbyServerMessage,
  type MatchActionPayload,
  type MatchClientMessage,
  type MatchQuickEmoteEvent,
  type MatchServerMessage,
  type MatchStatePayload,
  type MultiplayerBattlefieldTheme,
  type MultiplayerDeckSubmission,
  type OnlinePlayerSummary,
} from '../../../worker/src/protocol';
import {
  validateMultiplayerDeck,
  type MultiplayerDeckValidationResult,
} from '../../../worker/src/catalog';
import { convertEngineToVisualState } from '../archive/matchBridge';
import type { SavedDeck } from '../archive/savedDeckService';
import type { VisualGameState } from '../types';
import { defaultMockController } from '../mock_controller';
import { settingsService } from '../settingsService';
import { accountClient } from './accountClient';

export type LobbyConnectionStatus = 'DISCONNECTED' | 'CONNECTING' | 'CONNECTED' | 'OFFLINE';

export interface LobbyClientState {
  connectionStatus: LobbyConnectionStatus;
  clientId: string | null;
  players: OnlinePlayerSummary[];
  activeMatchCount: number;
  incomingChallenges: LobbyChallenge[];
  outgoingChallenges: LobbyChallenge[];
  feed: LobbyFeedEntry[];
  presets: readonly string[];
  lastError: string | null;
  serverTimeOffsetMs: number;
}

export function toMultiplayerDeckSubmission(deck: SavedDeck): MultiplayerDeckSubmission {
  return {
    deckId: deck.id,
    deckName: deck.name,
    cards: deck.cards.map((c) => ({ cardId: c.cardId, quantity: c.quantity })),
  };
}

export function validateDeckForMultiplayerClient(deck: SavedDeck): MultiplayerDeckValidationResult {
  return validateMultiplayerDeck(toMultiplayerDeckSubmission(deck));
}

export type MatchFoundEvent = Extract<LobbyServerMessage, { type: 'MATCH_FOUND' }>;

export interface WebSocketLike {
  readonly readyState: number;
  send(data: string): void;
  close(code?: number, reason?: string): void;
  onopen: ((ev: unknown) => void) | null;
  onmessage: ((ev: { data: unknown }) => void) | null;
  onerror: ((ev: unknown) => void) | null;
  onclose: ((ev: { code?: number; reason?: string }) => void) | null;
}

export type WebSocketFactory = (url: string) => WebSocketLike;

const defaultWebSocketFactory: WebSocketFactory = (url: string) => {
  return new WebSocket(url) as unknown as WebSocketLike;
};

export class MultiplayerLobbyClient {
  private ws: WebSocketLike | null = null;
  private serverUrl = '';
  private displayName = 'Operator';
  private deck: MultiplayerDeckSubmission | null = null;
  private intentionalClose = false;
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private reconnectAttempt = 0;

  private state: LobbyClientState = {
    connectionStatus: 'DISCONNECTED',
    clientId: null,
    players: [],
    activeMatchCount: 0,
    incomingChallenges: [],
    outgoingChallenges: [],
    feed: [],
    presets: PRESET_LOBBY_EMOTES,
    lastError: null,
    serverTimeOffsetMs: 0,
  };

  private stateListeners = new Set<(state: LobbyClientState) => void>();
  private matchFoundListeners = new Set<(event: MatchFoundEvent) => void>();
  private wsFactory: WebSocketFactory;

  constructor(wsFactory: WebSocketFactory = defaultWebSocketFactory) {
    this.wsFactory = wsFactory;
  }

  public getState(): LobbyClientState {
    return this.state;
  }

  public subscribe(listener: (state: LobbyClientState) => void): () => void {
    this.stateListeners.add(listener);
    listener(this.state);
    return () => {
      this.stateListeners.delete(listener);
    };
  }

  public onMatchFound(listener: (event: MatchFoundEvent) => void): () => void {
    this.matchFoundListeners.add(listener);
    return () => {
      this.matchFoundListeners.delete(listener);
    };
  }

  public connect(params: {
    serverUrl: string;
    displayName: string;
    deck: MultiplayerDeckSubmission | null;
  }): void {
    this.serverUrl = params.serverUrl.replace(/\/+$/, '');
    this.displayName = params.displayName.trim().slice(0, 24) || 'Operator';
    this.deck = params.deck;
    this.intentionalClose = false;
    this.reconnectAttempt = 0;
    this.openSocket();
  }

  public disconnect(): void {
    this.intentionalClose = true;
    this.clearTimers();
    this.closeCurrentSocket('Left lobby');
    this.updateState({
      connectionStatus: 'DISCONNECTED',
      clientId: null,
      players: [],
      incomingChallenges: [],
      outgoingChallenges: [],
    });
  }

  public updateProfile(displayName: string, deck: MultiplayerDeckSubmission | null): void {
    this.displayName = displayName.trim().slice(0, 24) || 'Operator';
    this.deck = deck;
    if (this.deck) {
      this.send({
        type: 'UPDATE_PROFILE',
        displayName: this.displayName,
        deck: this.deck,
        sessionToken: accountClient.getToken() ?? undefined,
      });
    }
  }

  public joinQueue(deck?: MultiplayerDeckSubmission): void {
    if (deck) this.deck = deck;
    this.updateState({ lastError: null });
    this.send({ type: 'JOIN_QUEUE', deck: this.deck ?? undefined });
  }

  public leaveQueue(): void {
    this.send({ type: 'LEAVE_QUEUE' });
  }

  public sendChallenge(targetClientId: string, deck?: MultiplayerDeckSubmission): void {
    if (deck) this.deck = deck;
    this.updateState({ lastError: null });
    this.send({
      type: 'SEND_CHALLENGE',
      targetClientId,
      deck: this.deck ?? undefined,
    });
  }

  public respondChallenge(challengeId: string, accept: boolean, deck?: MultiplayerDeckSubmission): void {
    if (deck) this.deck = deck;
    this.updateState({ lastError: null });
    this.send({
      type: 'RESPOND_CHALLENGE',
      challengeId,
      accept,
      deck: this.deck ?? undefined,
    });
  }

  public cancelChallenge(challengeId: string): void {
    this.send({ type: 'CANCEL_CHALLENGE', challengeId });
  }

  public sendEmote(emoteIndex: number): void {
    this.updateState({ lastError: null });
    this.send({ type: 'SEND_EMOTE', emoteIndex });
  }

  public sendChat(text: string): void {
    const cleaned = text.trim().slice(0, LOBBY_CHAT_MAX_CHARS);
    if (!cleaned) return;
    this.updateState({ lastError: null });
    this.send({ type: 'SEND_CHAT', text: cleaned });
  }

  private openSocket(): void {
    this.clearTimers();
    this.closeCurrentSocket('Reconnect');

    this.updateState({ connectionStatus: 'CONNECTING', lastError: null });

    let socket: WebSocketLike;
    try {
      socket = this.wsFactory(`${this.serverUrl}/ws/lobby`);
    } catch {
      this.updateState({
        connectionStatus: 'OFFLINE',
        lastError: 'Unable to reach Arena Server.',
      });
      this.scheduleReconnect();
      return;
    }

    this.ws = socket;
    socket.onopen = () => {
      if (this.ws !== socket) return;
      this.reconnectAttempt = 0;
      this.updateState({ connectionStatus: 'CONNECTED', lastError: null });
      const sessionToken = accountClient.getToken() ?? undefined;
      if (this.deck) {
        this.send({
          type: 'HELLO',
          displayName: this.displayName,
          deck: this.deck,
          sessionToken,
        });
      } else {
        this.send({
          type: 'HELLO',
          displayName: this.displayName,
          deck: { deckId: 'none', deckName: 'No Deck Selected', cards: [] },
          sessionToken,
        });
      }
      this.pingTimer = setInterval(() => {
        if (this.ws === socket && socket.readyState === 1) {
          socket.send('ping');
        }
      }, 45_000);
    };

    socket.onmessage = (ev) => {
      if (this.ws !== socket) return;
      if (typeof ev.data !== 'string') return;
      if (ev.data === 'pong') return;
      let msg: LobbyServerMessage;
      try {
        msg = JSON.parse(ev.data) as LobbyServerMessage;
      } catch {
        return;
      }
      this.handleServerMessage(msg);
    };

    socket.onerror = () => {
      if (this.ws !== socket) return;
      if (this.state.connectionStatus === 'CONNECTING') {
        this.updateState({
          connectionStatus: 'OFFLINE',
          lastError: 'Arena Server is currently unreachable.',
        });
      }
    };

    socket.onclose = () => {
      if (this.ws !== socket) return;
      this.clearTimers();
      this.ws = null;
      if (this.intentionalClose) {
        this.updateState({ connectionStatus: 'DISCONNECTED' });
        return;
      }
      this.updateState({
        connectionStatus: 'OFFLINE',
        lastError:
          this.state.lastError || 'Disconnected from Arena Server. Retrying connection...',
      });
      this.scheduleReconnect();
    };
  }

  private handleServerMessage(msg: LobbyServerMessage): void {
    switch (msg.type) {
      case 'WELCOME':
        this.updateState({
          clientId: msg.clientId,
          serverTimeOffsetMs: msg.serverTime - Date.now(),
        });
        return;

      case 'LOBBY_SNAPSHOT':
        this.updateState({
          players: msg.players,
          activeMatchCount: msg.activeMatchCount,
          incomingChallenges: msg.incomingChallenges,
          outgoingChallenges: msg.outgoingChallenges,
          feed: msg.feed,
          presets: msg.presets,
          serverTimeOffsetMs: msg.serverTime - Date.now(),
        });
        return;

      case 'CHALLENGE_RECEIVED':
        this.updateState({
          incomingChallenges: [
            msg.challenge,
            ...this.state.incomingChallenges.filter(
              (c) => c.challengeId !== msg.challenge.challengeId
            ),
          ],
        });
        return;

      case 'CHALLENGE_UPDATED':
        this.updateState({
          incomingChallenges: this.state.incomingChallenges.filter(
            (c) => c.challengeId !== msg.challengeId
          ),
          outgoingChallenges: this.state.outgoingChallenges.filter(
            (c) => c.challengeId !== msg.challengeId
          ),
          lastError:
            msg.status === 'DECLINED' || msg.status === 'EXPIRED'
              ? msg.reason || null
              : this.state.lastError,
        });
        return;

      case 'MATCH_FOUND':
        for (const listener of this.matchFoundListeners) {
          listener(msg);
        }
        return;

      case 'ERROR':
        if (msg.code === 'SESSION_REPLACED') {
          this.intentionalClose = true;
          this.clearTimers();
          this.closeCurrentSocket('Session replaced');
          this.updateState({
            connectionStatus: 'DISCONNECTED',
            lastError: msg.message,
          });
          return;
        }
        this.updateState({ lastError: msg.message });
        return;

      case 'PONG':
        this.updateState({ serverTimeOffsetMs: msg.serverTime - Date.now() });
        return;
    }
  }

  private send(msg: LobbyClientMessage): void {
    if (!this.ws || this.ws.readyState !== 1) return;
    try {
      this.ws.send(JSON.stringify(msg));
    } catch {
      // Ignore
    }
  }

  private scheduleReconnect(): void {
    if (this.intentionalClose) return;
    const delay = Math.min(10_000, 1_500 * Math.pow(1.5, this.reconnectAttempt));
    this.reconnectAttempt++;
    this.reconnectTimer = setTimeout(() => {
      if (!this.intentionalClose) {
        this.openSocket();
      }
    }, delay);
  }

  private closeCurrentSocket(reason: string): void {
    const old = this.ws;
    if (!old) return;
    this.ws = null;
    old.onopen = null;
    old.onmessage = null;
    old.onerror = null;
    old.onclose = null;
    try {
      old.close(1000, reason);
    } catch {
      // Ignore
    }
  }

  private clearTimers(): void {
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private updateState(partial: Partial<LobbyClientState>): void {
    this.state = { ...this.state, ...partial };
    for (const listener of this.stateListeners) {
      listener(this.state);
    }
  }
}

export interface RemoteMatchConnectionStatus {
  connected: boolean;
  reconnecting: boolean;
  lastRejectedReason: string | null;
  serverTimeOffsetMs: number;
}

export class RemoteMatchController {
  private ws: WebSocketLike | null = null;
  private wsFactory: WebSocketFactory;
  private serverUrl = '';
  private matchId = '';
  private playerToken = '';
  private localPlayerId: PlayerId = 'p1';
  private intentionalClose = false;
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private reconnectAttempt = 0;

  private engineState: GameState | null = null;
  private visualState: VisualGameState = defaultMockController.getState();
  private latestMeta: Omit<MatchStatePayload, 'gameState'> | null = null;
  private status: RemoteMatchConnectionStatus = {
    connected: false,
    reconnecting: false,
    lastRejectedReason: null,
    serverTimeOffsetMs: 0,
  };

  private listeners = new Set<(state: VisualGameState) => void>();
  private statusListeners = new Set<(status: RemoteMatchConnectionStatus) => void>();
  private rematchListeners = new Set<(localPlayerId: PlayerId) => void>();
  private matchEmoteListeners = new Set<(emote: MatchQuickEmoteEvent) => void>();

  constructor(wsFactory: WebSocketFactory = defaultWebSocketFactory) {
    this.wsFactory = wsFactory;
  }

  public getState(): VisualGameState {
    return this.visualState;
  }

  public getEngineState(): GameState | null {
    return this.engineState;
  }

  public getConnectionStatus(): RemoteMatchConnectionStatus {
    return this.status;
  }

  public getLocalPlayerId(): PlayerId {
    return this.localPlayerId;
  }

  public subscribe(listener: (state: VisualGameState) => void): () => void {
    this.listeners.add(listener);
    listener(this.visualState);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public subscribeStatus(listener: (status: RemoteMatchConnectionStatus) => void): () => void {
    this.statusListeners.add(listener);
    listener(this.status);
    return () => {
      this.statusListeners.delete(listener);
    };
  }

  public onRematchStarted(listener: (localPlayerId: PlayerId) => void): () => void {
    this.rematchListeners.add(listener);
    return () => {
      this.rematchListeners.delete(listener);
    };
  }

  public subscribeMatchEmote(listener: (emote: MatchQuickEmoteEvent) => void): () => void {
    this.matchEmoteListeners.add(listener);
    return () => {
      this.matchEmoteListeners.delete(listener);
    };
  }

  public sendMatchEmote(emoteIndex: number): void {
    this.send({ type: 'SEND_MATCH_EMOTE', emoteIndex });
  }

  public connect(params: {
    serverUrl: string;
    matchId: string;
    playerId: PlayerId;
    playerToken: string;
    localPlayerName?: string;
    opponentName?: string;
    battlefieldTheme?: MultiplayerBattlefieldTheme;
  }): void {
    this.serverUrl = params.serverUrl.replace(/\/+$/, '');
    this.matchId = params.matchId;
    this.playerToken = params.playerToken;
    this.localPlayerId = params.playerId;
    this.intentionalClose = false;
    this.reconnectAttempt = 0;

    // Reset visible state to an active waiting shell until first MATCH_STATE arrives
    this.visualState = {
      ...defaultMockController.getState(),
      matchId: params.matchId,
      battlefieldTheme: params.battlefieldTheme || 'FILM_STUDIO',
      multiplayer: {
        mode: 'ONLINE',
        localPlayerId: params.playerId,
        localPlayerName: params.localPlayerName || 'You',
        opponentPlayerName: params.opponentName || 'Opponent',
        localTopBadge: null,
        opponentTopBadge: null,
        postMatchSummary: null,
        turnDeadlineAt: null,
        opponentConnected: true,
        opponentReconnectDeadlineAt: null,
        rematchRequestedBySelf: false,
        rematchRequestedByOpponent: false,
        finishReason: null,
      },
    };
    this.notify();
    this.openSocket();
  }

  public disconnect(): void {
    this.intentionalClose = true;
    this.clearTimers();
    this.closeCurrentSocket('Left match');
    this.engineState = null;
    this.latestMeta = null;
    this.updateStatus({ connected: false, reconnecting: false });
  }

  public advancePhase(): { success: boolean; error?: string } {
    return this.sendEnginePayload({ kind: 'ADVANCE_PHASE' });
  }

  public playCard(
    cardInstanceId: string,
    targetSlotIndex: number,
    targetHostInstanceId?: string
  ): boolean {
    return this.sendEnginePayload({
      kind: 'GAME_ACTION',
      action: {
        type: 'PLAY_CARD',
        cardInstanceId,
        targetSlotIndex,
        targetHostInstanceId,
      },
    }).success;
  }

  public executeAttack(attackerSlot: number, targetSlot: number | 'SUPERVISOR'): boolean {
    if (!this.engineState) return false;
    const findSlotByIndex = (slots: any[], idx: number) =>
      slots.find(
        (s) =>
          s.slotId === `slot_${idx}` ||
          (typeof s.slotIndex === 'number' && s.slotIndex === idx)
      );

    const selfId = this.localPlayerId;
    const oppId: PlayerId = selfId === 'p1' ? 'p2' : 'p1';
    const attackerUnit = findSlotByIndex(this.engineState.players[selfId].battlefield, attackerSlot);
    if (!attackerUnit?.card) return false;

    let combatTarget: CombatTarget;
    if (targetSlot === 'SUPERVISOR') {
      combatTarget = { type: 'MORALE', targetPlayerId: oppId };
    } else {
      const defenderUnit = findSlotByIndex(this.engineState.players[oppId].battlefield, targetSlot);
      if (!defenderUnit?.card) return false;
      combatTarget = {
        type: 'CHARACTER',
        characterInstanceId: defenderUnit.card.instanceId,
      };
    }

    return this.sendEnginePayload({
      kind: 'GAME_ACTION',
      action: {
        type: 'DECLARE_ATTACK',
        attackerInstanceId: attackerUnit.card.instanceId,
        target: combatTarget,
      },
    }).success;
  }

  public resolvePendingDecision(targetInstanceId: string): boolean {
    if (!this.engineState || !this.engineState.pendingDecision) return false;
    const decision = this.engineState.pendingDecision;
    const selfId = this.localPlayerId;
    const oppId: PlayerId = selfId === 'p1' ? 'p2' : 'p1';

    if (decision.type === 'ABILITY_TARGET_SELECTION') {
      let resolvedId = targetInstanceId;
      if (targetInstanceId === 'OPPONENT_SUPERVISOR') {
        resolvedId = oppId;
      } else if (targetInstanceId === 'PLAYER_SUPERVISOR') {
        resolvedId = selfId;
      }

      let target: AbilityTarget | undefined;
      if (Array.isArray(decision.allowedTargets)) {
        const option = decision.allowedTargets.find((opt) => {
          if (opt.target.type === 'CHARACTER') {
            return opt.target.characterInstanceId === resolvedId;
          }
          if (opt.target.type === 'QUEUE_TICKET') {
            return opt.target.ticketId === resolvedId;
          }
          if (opt.target.type === 'SUPERVISOR') {
            return opt.target.playerId === resolvedId;
          }
          if (opt.target.type === 'EQUIPMENT') {
            return (
              opt.target.equipmentInstanceId === resolvedId ||
              opt.target.hostInstanceId === resolvedId
            );
          }
          return false;
        });
        if (option) target = option.target;
      }

      if (!target) {
        if (resolvedId === 'p1' || resolvedId === 'p2') {
          target = { type: 'SUPERVISOR', playerId: resolvedId };
        } else {
          target = { type: 'CHARACTER', characterInstanceId: resolvedId };
        }
      }

      return this.sendEnginePayload({
        kind: 'GAME_ACTION',
        action: {
          type: 'RESOLVE_ABILITY_TARGET',
          target,
        },
      }).success;
    }

    if (decision.type === 'DECK_CARD_SELECTION') {
      return this.sendEnginePayload({
        kind: 'GAME_ACTION',
        action: {
          type: 'RESOLVE_DECK_SELECTION',
          chosenInstanceId: targetInstanceId,
        },
      }).success;
    }

    if (decision.type === 'EQUIPMENT_ATTACHMENT_SELECTION') {
      return this.sendEnginePayload({
        kind: 'GAME_ACTION',
        action: {
          type: 'SELECT_EQUIPMENT_HOST',
          hostInstanceId: targetInstanceId,
        },
      }).success;
    }

    if (decision.type === 'CAPACITY_TRIAGE') {
      const triageDecision =
        targetInstanceId === 'REROUTE_TO_HAND'
          ? ({ type: 'REROUTE_TO_HAND' } as const)
          : targetInstanceId === 'DISCARD_TO_BREAKROOM'
            ? ({ type: 'DISCARD_TO_BREAKROOM' } as const)
            : ({ type: 'RETIRE_EXISTING', boardUnitId: targetInstanceId } as const);

      return this.sendEnginePayload({
        kind: 'GAME_ACTION',
        action: {
          type: 'RESOLVE_TRIAGE',
          ticketId: decision.ticketId,
          decision: triageDecision,
        },
      }).success;
    }

    return false;
  }

  public queueCard(cardInstanceId: string, queueDuration: number): boolean {
    return this.sendEnginePayload({
      kind: 'GAME_ACTION',
      action: {
        type: 'QUEUE_CARD',
        cardInstanceId,
        queueDuration,
      },
    }).success;
  }

  public directStrike(): boolean {
    return this.sendEnginePayload({
      kind: 'GAME_ACTION',
      action: { type: 'DIRECT_STRIKE' },
    }).success;
  }

  public overtimeDraw(): boolean {
    return this.sendEnginePayload({
      kind: 'GAME_ACTION',
      action: { type: 'OVERTIME_DRAW' },
    }).success;
  }

  public expediteTicket(_ticketId: string): void {
    this.sendEnginePayload({
      kind: 'GAME_ACTION',
      action: { type: 'USE_MASTER_KEY' },
    });
  }

  public concede(): void {
    this.send({ type: 'CONCEDE' });
  }

  public requestRematch(): void {
    this.send({ type: 'REQUEST_REMATCH' });
  }

  public applyServerPayload(payload: MatchStatePayload): void {
    const restored = reapplyGameStateDescriptors(payload.gameState);
    this.engineState = restored;
    this.localPlayerId = payload.localPlayerId;
    const { gameState: _omit, ...meta } = payload;
    this.latestMeta = meta;

    const projected = convertEngineToVisualState(
      restored,
      undefined,
      undefined,
      undefined,
      payload.battlefieldTheme,
      {
        localPlayerId: payload.localPlayerId,
        localPlayerName: payload.localPlayerName,
        opponentPlayerName: payload.opponentPlayerName,
        localSupervisorCardId: payload.localSupervisorCardId,
        opponentSupervisorCardId: payload.opponentSupervisorCardId,
      }
    );

    const offset = payload.serverTime - Date.now();
    const adjustTimestamp = (ts: number | null): number | null =>
      ts === null ? null : ts - offset;

    projected.multiplayer = {
      mode: 'ONLINE',
      localPlayerId: payload.localPlayerId,
      localPlayerName: payload.localPlayerName,
      opponentPlayerName: payload.opponentPlayerName,
      localTopBadge: payload.localTopBadge ?? null,
      opponentTopBadge: payload.opponentTopBadge ?? null,
      postMatchSummary: payload.postMatchSummary ?? null,
      turnDeadlineAt: adjustTimestamp(payload.turnDeadlineAt),
      opponentConnected: payload.opponentConnected,
      opponentReconnectDeadlineAt: adjustTimestamp(payload.opponentReconnectDeadlineAt),
      rematchRequestedBySelf: payload.rematchRequestedBy.includes(payload.localPlayerId),
      rematchRequestedByOpponent: payload.rematchRequestedBy.some(
        (id) => id !== payload.localPlayerId
      ),
      finishReason: payload.finishReason,
    };

    this.visualState = projected;
    this.updateStatus({ serverTimeOffsetMs: offset, lastRejectedReason: null });
    this.notify();
  }

  private sendEnginePayload(payload: MatchActionPayload): { success: boolean; error?: string } {
    if (!this.ws || this.ws.readyState !== 1) {
      return { success: false, error: 'Not connected to match server.' };
    }
    this.send({ type: 'ENGINE_ACTION', payload });
    return { success: true };
  }

  private openSocket(): void {
    this.clearTimers();
    this.closeCurrentSocket('Reconnect');

    const url = `${this.serverUrl}/ws/match/${encodeURIComponent(this.matchId)}?token=${encodeURIComponent(this.playerToken)}`;
    let socket: WebSocketLike;
    try {
      socket = this.wsFactory(url);
    } catch {
      this.updateStatus({ connected: false, reconnecting: true });
      this.scheduleReconnect();
      return;
    }

    this.ws = socket;
    socket.onopen = () => {
      if (this.ws !== socket) return;
      this.reconnectAttempt = 0;
      this.updateStatus({ connected: true, reconnecting: false, lastRejectedReason: null });
      this.send({ type: 'SYNC' });
      this.pingTimer = setInterval(() => {
        if (this.ws === socket && socket.readyState === 1) {
          socket.send('ping');
        }
      }, 45_000);
    };

    socket.onmessage = (ev) => {
      if (this.ws !== socket) return;
      if (typeof ev.data !== 'string') return;
      if (ev.data === 'pong') return;
      let msg: MatchServerMessage;
      try {
        msg = JSON.parse(ev.data) as MatchServerMessage;
      } catch {
        return;
      }
      switch (msg.type) {
        case 'MATCH_STATE':
          this.applyServerPayload(msg);
          return;
        case 'MATCH_EMOTE':
          for (const listener of this.matchEmoteListeners) {
            try {
              listener(msg.emote);
            } catch {
              // Ignore subscriber error
            }
          }
          return;
        case 'ACTION_REJECTED':
          this.updateStatus({ lastRejectedReason: msg.message });
          return;
        case 'REMATCH_STARTED':
          this.localPlayerId = msg.localPlayerId;
          for (const listener of this.rematchListeners) {
            listener(msg.localPlayerId);
          }
          return;
        case 'ERROR':
          this.updateStatus({ lastRejectedReason: msg.message });
          return;
        case 'PONG':
          this.updateStatus({ serverTimeOffsetMs: msg.serverTime - Date.now() });
          return;
      }
    };

    socket.onerror = () => {
      if (this.ws !== socket) return;
    };

    socket.onclose = () => {
      if (this.ws !== socket) return;
      this.clearTimers();
      this.ws = null;
      if (this.intentionalClose) {
        this.updateStatus({ connected: false, reconnecting: false });
        return;
      }
      this.updateStatus({ connected: false, reconnecting: true });
      this.scheduleReconnect();
    };
  }

  private send(msg: MatchClientMessage): void {
    if (!this.ws || this.ws.readyState !== 1) return;
    try {
      this.ws.send(JSON.stringify(msg));
    } catch {
      // Ignore
    }
  }

  private scheduleReconnect(): void {
    if (this.intentionalClose) return;
    const delay = Math.min(8_000, 1_000 * Math.pow(1.5, this.reconnectAttempt));
    this.reconnectAttempt++;
    this.reconnectTimer = setTimeout(() => {
      if (!this.intentionalClose) {
        this.openSocket();
      }
    }, delay);
  }

  private closeCurrentSocket(reason: string): void {
    const old = this.ws;
    if (!old) return;
    this.ws = null;
    old.onopen = null;
    old.onmessage = null;
    old.onerror = null;
    old.onclose = null;
    try {
      old.close(1000, reason);
    } catch {
      // Ignore
    }
  }

  private clearTimers(): void {
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private notify(): void {
    for (const listener of this.listeners) {
      listener(this.visualState);
    }
  }

  private updateStatus(partial: Partial<RemoteMatchConnectionStatus>): void {
    this.status = { ...this.status, ...partial };
    for (const listener of this.statusListeners) {
      listener(this.status);
    }
  }
}

export const remoteMatchController = new RemoteMatchController();

let matchAlertAudioCtx: AudioContext | null = null;
let matchAlertTitleTimer: ReturnType<typeof setTimeout> | null = null;
let matchAlertOriginalTitle: string | null = null;
let matchAlertFocusCleanup: (() => void) | null = null;

export function playMatchFoundAlert(): void {
  try {
    if (typeof window === 'undefined') return;

    // 1. Two-tone crisp Booking Centre bell chime (gated by settingsService)
    const settings = settingsService.getSettings();
    if (!settings.masterMuted && settings.sfxEnabled) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        if (!matchAlertAudioCtx) {
          matchAlertAudioCtx = new AudioCtx();
        }
        if (matchAlertAudioCtx.state === 'suspended') {
          void matchAlertAudioCtx.resume().catch(() => {});
        }
        const gainScale = Math.max(0.05, Math.min(1, settings.sfxVolume ?? 0.65));
        const now = matchAlertAudioCtx.currentTime;

        const playBellTone = (freq: number, startOffset: number, duration: number, peak: number) => {
          if (!matchAlertAudioCtx) return;
          const osc = matchAlertAudioCtx.createOscillator();
          const amp = matchAlertAudioCtx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, now + startOffset);
          amp.gain.setValueAtTime(0.0001, now + startOffset);
          amp.gain.linearRampToValueAtTime(peak * gainScale, now + startOffset + 0.012);
          amp.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + duration);
          osc.connect(amp);
          amp.connect(matchAlertAudioCtx.destination);
          osc.start(now + startOffset);
          osc.stop(now + startOffset + duration + 0.02);
        };

        playBellTone(880, 0, 0.28, 0.22);
        playBellTone(1318.51, 0.11, 0.38, 0.24);
      }
    }

    // 2. Document title notification toggle (restored on focus or after 12s)
    if (typeof document !== 'undefined') {
      const alertTitle = 'Match Found! — Booking Wars';
      if (matchAlertOriginalTitle === null && document.title !== alertTitle) {
        matchAlertOriginalTitle = document.title;
      }
      if (matchAlertTitleTimer) {
        clearTimeout(matchAlertTitleTimer);
        matchAlertTitleTimer = null;
      }
      if (matchAlertFocusCleanup) {
        matchAlertFocusCleanup();
        matchAlertFocusCleanup = null;
      }

      document.title = alertTitle;

      const restoreTitle = () => {
        if (matchAlertTitleTimer) {
          clearTimeout(matchAlertTitleTimer);
          matchAlertTitleTimer = null;
        }
        if (matchAlertFocusCleanup) {
          matchAlertFocusCleanup();
          matchAlertFocusCleanup = null;
        }
        if (typeof document !== 'undefined' && matchAlertOriginalTitle !== null) {
          if (document.title === alertTitle) {
            document.title = matchAlertOriginalTitle;
          }
          matchAlertOriginalTitle = null;
        }
      };

      if (typeof window.addEventListener === 'function') {
        window.addEventListener('focus', restoreTitle, { once: true });
        matchAlertFocusCleanup = () => {
          if (typeof window.removeEventListener === 'function') {
            window.removeEventListener('focus', restoreTitle);
          }
        };
      }

      const timer = setTimeout(restoreTitle, 12_000);
      if (typeof (timer as unknown as { unref?: () => void })?.unref === 'function') {
        (timer as unknown as { unref: () => void }).unref();
      }
      matchAlertTitleTimer = timer;
    }
  } catch {
    // Safe no-op in SSR/Node or restricted environments
  }
}
