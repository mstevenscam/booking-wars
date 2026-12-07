/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Battlefield 3D Action Bridge
 *
 * Routes 3D interaction events to the standard authoritative engine callbacks.
 *
 * Guarantees:
 * - 3D presentation contains NO gameplay mutation logic.
 * - All actions are serialized through standard handlers.
 * - Invalid or out-of-turn actions fail safely without corrupting state.
 */

export interface Battlefield3DActionBridge {
  onPlayCard: (cardId: string, targetSlot: number, targetHostInstanceId?: string) => boolean;
  onExecuteAttack: (attackerSlot: number, targetSlot: number | 'SUPERVISOR') => boolean;
  onAdvancePhase: () => void;
  onResolvePendingDecision?: (targetInstanceId: string) => boolean;
  onQueueCard?: (cardInstanceId: string, queueDuration: number) => boolean;
  onSelectSlot?: (side: 'PLAYER' | 'OPPONENT', slotIndex: number) => void;
}

export function createActionBridge3D(bridge: Battlefield3DActionBridge): Battlefield3DActionBridge {
  return {
    onPlayCard: (cardId, targetSlot, targetHostInstanceId) => {
      if (!cardId || typeof targetSlot !== 'number') return false;
      return bridge.onPlayCard(cardId, targetSlot, targetHostInstanceId);
    },
    onExecuteAttack: (attackerSlot, targetSlot) => {
      if (typeof attackerSlot !== 'number') return false;
      return bridge.onExecuteAttack(attackerSlot, targetSlot);
    },
    onAdvancePhase: () => {
      bridge.onAdvancePhase();
    },
    onResolvePendingDecision: (targetInstanceId) => {
      if (!bridge.onResolvePendingDecision || !targetInstanceId) return false;
      return bridge.onResolvePendingDecision(targetInstanceId);
    },
    onQueueCard: (cardInstanceId, queueDuration) => {
      if (!bridge.onQueueCard || !cardInstanceId) return false;
      return bridge.onQueueCard(cardInstanceId, queueDuration);
    },
    onSelectSlot: (side, slotIndex) => {
      if (bridge.onSelectSlot) {
        bridge.onSelectSlot(side, slotIndex);
      }
    },
  };
}
