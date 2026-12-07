/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Battlefield 3D State Adapter Hook
 *
 * Consumes immutable VisualGameState snapshots from matchBridge.ts
 * and projects derived presentation properties for 3D scene elements.
 *
 * Guarantees:
 * - Pure visual projection: does NOT mutate incoming game state.
 * - Authoritative source: game engine remains sole authority.
 * - Stage A capacity: independently calculates player and opponent capacity (5 to 10).
 */

import { useMemo } from 'react';
import { VisualGameState, BattlefieldSlotView, TurnPhase, BattlefieldTheme } from '../../../types';

export interface Battlefield3DDerivedState {
  matchId: string;
  turnNumber: number;
  activePhase: TurnPhase;
  activePlayerSide: 'PLAYER' | 'OPPONENT';
  isMatchFinished: boolean;
  winner: 'PLAYER' | 'OPPONENT' | null;
  theme: BattlefieldTheme;
  // Independent capacities
  playerCapacity: number;     // 5 to 10 visible bays
  opponentCapacity: number;   // 5 to 10 visible bays
  maxCapacity: number;        // Framing reference: max(playerCapacity, opponentCapacity)
  // Immutable slot arrays
  playerSlots: ReadonlyArray<BattlefieldSlotView>;
  opponentSlots: ReadonlyArray<BattlefieldSlotView>;
  // Summary counts
  playerOccupiedCount: number;
  opponentOccupiedCount: number;
  playerHealth: number;
  maxPlayerHealth: number;
  opponentHealth: number;
  maxOpponentHealth: number;
  playerShiftAvailable: number;
  opponentShiftAvailable: number;
}

export function useBattlefield3DState(state: VisualGameState): Battlefield3DDerivedState {
  return useMemo(() => {
    const playerSlots: BattlefieldSlotView[] = state.player?.battlefield ?? [];
    const opponentSlots: BattlefieldSlotView[] = state.opponent?.battlefield ?? [];

    const playerCapacity = Math.max(5, Math.min(10, playerSlots.length));
    const opponentCapacity = Math.max(5, Math.min(10, opponentSlots.length));
    const maxCapacity = Math.max(playerCapacity, opponentCapacity);

    const playerOccupiedCount = playerSlots.filter((s: BattlefieldSlotView) => Boolean(s.character)).length;
    const opponentOccupiedCount = opponentSlots.filter((s: BattlefieldSlotView) => Boolean(s.character)).length;

    const playerHealth = state.player?.playerHealth ?? state.player?.morale ?? 30;
    const maxPlayerHealth = state.player?.maxPlayerHealth ?? state.player?.maxMorale ?? 30;

    const opponentHealth = state.opponent?.playerHealth ?? state.opponent?.morale ?? 30;
    const maxOpponentHealth = state.opponent?.maxPlayerHealth ?? state.opponent?.maxMorale ?? 30;

    const playerShiftAvailable = state.player?.shiftAvailable ?? 0;
    const opponentShiftAvailable = state.opponent?.shiftAvailable ?? 0;

    const theme: BattlefieldTheme = state.battlefieldTheme ?? 'FILM_STUDIO';

    return {
      matchId: state.matchId,
      turnNumber: state.turnNumber,
      activePhase: state.activePhase,
      activePlayerSide: state.activePlayerSide,
      isMatchFinished: state.isMatchFinished,
      winner: state.winner,
      theme,
      playerCapacity,
      opponentCapacity,
      maxCapacity,
      playerSlots,
      opponentSlots,
      playerOccupiedCount,
      opponentOccupiedCount,
      playerHealth,
      maxPlayerHealth,
      opponentHealth,
      maxOpponentHealth,
      playerShiftAvailable,
      opponentShiftAvailable,
    };
  }, [state]);
}
