/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Pure display sorting helper shared across Collection & Deck Builder catalogs.
 * Never mutates card definitions or input arrays.
 */

import type { GameViewCard } from '../types';
import type { ArenaSelectOption } from '../components/ui/ArenaSelect';

export type CardSortOption =
  | 'DEFAULT'
  | 'NAME_ASC'
  | 'SHIFT_ASC'
  | 'ATTACK_DESC'
  | 'HEALTH_DESC';

export const CARD_SORT_OPTIONS: ReadonlyArray<ArenaSelectOption> = [
  { value: 'DEFAULT', label: 'Order: Default Catalog' },
  { value: 'NAME_ASC', label: 'Sort: Name (A–Z)' },
  { value: 'SHIFT_ASC', label: 'Sort: Shift Cost (Low → High)' },
  { value: 'ATTACK_DESC', label: 'Sort: Attack (High → Low)' },
  { value: 'HEALTH_DESC', label: 'Sort: Health (High → Low)' },
];

export function sortGameViewCards(
  cards: ReadonlyArray<GameViewCard>,
  sortBy: CardSortOption
): GameViewCard[] {
  if (sortBy === 'DEFAULT') {
    return [...cards];
  }
  const copy = [...cards];
  copy.sort((a, b) => {
    switch (sortBy) {
      case 'NAME_ASC':
        return a.name.localeCompare(b.name);
      case 'SHIFT_ASC': {
        const diff = (Number(a.shiftCost) || 0) - (Number(b.shiftCost) || 0);
        return diff !== 0 ? diff : a.name.localeCompare(b.name);
      }
      case 'ATTACK_DESC': {
        const atkA = Number(a.attack ?? a.efficiency ?? 0);
        const atkB = Number(b.attack ?? b.efficiency ?? 0);
        const diff = atkB - atkA;
        return diff !== 0 ? diff : a.name.localeCompare(b.name);
      }
      case 'HEALTH_DESC': {
        const hpA = Number(a.health ?? a.stamina ?? 0);
        const hpB = Number(b.health ?? b.stamina ?? 0);
        const diff = hpB - hpA;
        return diff !== 0 ? diff : a.name.localeCompare(b.name);
      }
      default:
        return 0;
    }
  });
  return copy;
}
