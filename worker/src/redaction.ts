/**
 * BOOKING WARS — Server-Side Fog-of-War State Redaction
 *
 * Strips hidden information (opponent hand contents, deck contents/order for both players,
 * opponent DECK_CARD_SELECTION candidates, unplayed cardRegistry entries, and opponent draw
 * card names in historyLog) before sending GameState to a client.
 */

import type { CardDefinition, CardInstance, GameState, PlayerId } from '../../src/engine/state.js';

export const REDACTED_CARD_DEF_ID = 'hidden_card';

function createRedactedCardInstance(
  ownerId: PlayerId,
  zone: 'HAND' | 'DECK',
  index: number
): CardInstance {
  return {
    instanceId: `hidden_${ownerId}_${zone.toLowerCase()}_${index}`,
    cardDefId: REDACTED_CARD_DEF_ID,
    ownerId,
    currentZone: zone,
    baseCost: 0,
    currentCost: 0,
    canQueueDiscount: false,
    isReroutedFromQueue: false,
    efficiency: 0,
    stamina: 0,
    maxStamina: 0,
    temporaryStaminaBuffer: 0,
    hasOnDeployAbility: false,
    isFrontDeskGuard: false,
    isRush: false,
    cardType: 'CHARACTER',
  };
}

function collectPublicDefIds(state: GameState, viewerId: PlayerId): Set<string> {
  const ids = new Set<string>();
  const viewer = state.players[viewerId];

  for (const card of viewer.hand) {
    if (card?.cardDefId) ids.add(card.cardDefId);
  }

  for (const pid of ['p1', 'p2'] as PlayerId[]) {
    const player = state.players[pid];
    for (const slot of player.battlefield) {
      if (slot?.card?.cardDefId) ids.add(slot.card.cardDefId);
      if (Array.isArray(slot?.card?.attachments)) {
        for (const eq of slot.card.attachments) {
          if (eq?.cardDefId) ids.add(eq.cardDefId);
        }
      }
    }
    for (const card of player.breakroom) {
      if (card?.cardDefId) ids.add(card.cardDefId);
    }
    for (const ticket of player.queue) {
      if (ticket?.cardId) ids.add(ticket.cardId);
      if (ticket?.cardInstance?.cardDefId) ids.add(ticket.cardInstance.cardDefId);
    }
    if (player.activePolicy?.cardDefId) {
      ids.add(player.activePolicy.cardDefId);
    }
  }

  if (state.pendingDecision) {
    if (state.pendingDecision.type === 'DECK_CARD_SELECTION' && state.pendingDecision.playerId === viewerId) {
      for (const c of state.pendingDecision.candidateCards || []) {
        if (c?.cardDefId) ids.add(c.cardDefId);
      }
    }
  }

  return ids;
}

export function redactGameStateForPlayer(state: GameState, viewerId: PlayerId): GameState {
  const cloned = JSON.parse(JSON.stringify(state)) as GameState;
  const opponentId: PlayerId = viewerId === 'p1' ? 'p2' : 'p1';
  const oppLabel = opponentId === 'p1' ? 'P1' : 'P2';
  const publicIds = collectPublicDefIds(cloned, viewerId);

  // 1. Strip opponent's hand identities (preserve exact count)
  cloned.players[opponentId].hand = cloned.players[opponentId].hand.map((_, idx) =>
    createRedactedCardInstance(opponentId, 'HAND', idx)
  );

  // 2. Strip deck order & identities for BOTH players (preserve exact deck count)
  for (const pid of ['p1', 'p2'] as PlayerId[]) {
    cloned.players[pid].deck = cloned.players[pid].deck.map((_, idx) =>
      createRedactedCardInstance(pid, 'DECK', idx)
    );
  }

  // 3. Strip opponent-only DECK_CARD_SELECTION candidates
  if (
    cloned.pendingDecision &&
    cloned.pendingDecision.type === 'DECK_CARD_SELECTION' &&
    cloned.pendingDecision.playerId === opponentId
  ) {
    cloned.pendingDecision.candidateCards = [];
  }

  // 4. Prune cardRegistry to only cards already visible/public to this viewer
  if (cloned.cardRegistry) {
    const filteredRegistry: Record<string, CardDefinition> = {};
    for (const defId of publicIds) {
      if (cloned.cardRegistry[defId]) {
        filteredRegistry[defId] = cloned.cardRegistry[defId];
      }
    }
    cloned.cardRegistry = filteredRegistry;
  }

  // 5. Redact opponent card-draw names in historyLog
  if (Array.isArray(cloned.historyLog)) {
    const drawPrefix = new RegExp(`^(Player ${oppLabel} drew )(.+?)(\\.|\\s+via\\s+\\[|$)`, 'i');
    cloned.historyLog = cloned.historyLog.map((line) => {
      if (typeof line !== 'string') return line;
      const match = line.match(drawPrefix);
      if (!match) return line;
      return `${match[1]}a card${match[3]}${line.slice(match[0].length)}`;
    });
  }

  return cloned;
}
