/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Phase 1: Authoritative Combat State-Delta & Defeat Detection Utilities
 *
 * Pure TypeScript presentation helpers that compute exact damage, buffer,
 * shield-block, morale, and defeat transitions by comparing authoritative
 * pre-action and post-action VisualGameState snapshots.
 *
 * Fixes:
 * - Heavy Rigging (-1 incoming damage) popup accuracy
 * - Divine Lanyard (hasFirstDamageShield) SHIELDED feedback on both defender & attacker
 * - ON_ATTACK / START_OF_COMBAT buff accuracy
 * - Outer-slot (slotIndex >= 5) defeat detection when dynamic slot count shrinks
 */

import type {
  AbilityCueCategory,
  AttachedEquipmentView,
  BattlefieldSlotView,
  GameViewCard,
  VisualGameState,
} from '../types';

export type SpellVisualFamily =
  | 'DESTROY'
  | 'DAMAGE'
  | 'AOE'
  | 'BUFF'
  | 'HEAL'
  | 'DEBUFF_CONTROL'
  | 'GEAR_DISRUPT'
  | 'QUEUE_DISRUPT'
  | 'SHIFT_SURGE'
  | 'POLICY_SEAL';

export interface SpellVisualProfile {
  family: SpellVisualFamily;
  bannerTitle: string;
  badgeText: string;
  animClass: string;
  surfaceClass: string;
  accentTextClass: string;
  iconBgClass: string;
}

export type EquipmentVisualStyle = 'SHIELD' | 'GUARD' | 'OFFENSE' | 'UTILITY';

export interface EquipmentVisualProfile {
  style: EquipmentVisualStyle;
  accentLabel: string;
  ringClass: string;
  calloutClass: string;
}

export interface EquipmentAttachEvent {
  slotKey: string;
  equipmentName: string;
  statText: string;
  style: EquipmentVisualStyle;
  isPlayer: boolean;
}

export interface ComputedCombatPopup {
  targetKey: string;
  text: string;
  kind: 'hp' | 'buf' | 'morale';
  isBuffer?: boolean;
  delayOffsetMs: number;
}

export interface DefeatedMinionEntry {
  card: GameViewCard;
  slotIndex: number;
  isPlayer: boolean;
}

export interface BattlefieldDiffResult {
  damagedSlotKeys: Set<string>;
  defeatedMinions: Record<string, DefeatedMinionEntry>;
  bouncedSlotKeys: Set<string>;
  buffedSlotKeys: Set<string>;
  healedSlotKeys: Set<string>;
  silencedSlotKeys: Set<string>;
  shieldedSlotKeys: Set<string>;
  newlyEquipped: Record<string, EquipmentAttachEvent>;
  newlyDetached: Record<string, string[]>;
  playerMoraleDelta: number;
  opponentMoraleDelta: number;
}

export interface AttackOutcomeDelta {
  popups: ComputedCombatPopup[];
  defenderImpactType: 'CLASH' | 'BUFFER' | 'MORALE';
  defenderShieldBlocked: boolean;
  attackerShieldBlocked: boolean;
  defenderDefeated: boolean;
  attackerDefeated: boolean;
}

function findUnitBySlotOrId(
  slots: BattlefieldSlotView[],
  slotIndex: number,
  instanceId?: string
): GameViewCard | null {
  const bySlot = slots.find((s) => s.slotIndex === slotIndex)?.character ?? null;
  if (bySlot && (!instanceId || bySlot.id === instanceId)) {
    return bySlot;
  }
  if (instanceId) {
    const byId = slots.find((s) => s.character?.id === instanceId)?.character ?? null;
    if (byId) return byId;
  }
  return null;
}

function hasHeavyRiggingKeyword(card: GameViewCard | null | undefined): boolean {
  if (!card) return false;
  if (card.abilityName && card.abilityName.toLowerCase().includes('heavy rigging')) return true;
  return Array.isArray(card.keywords) && card.keywords.some((kw) => {
    const lower = kw.toLowerCase();
    return lower.includes('heavy rigging') || lower.includes('sandbag mastery');
  });
}

export const EQUIPMENT_STYLE_PROFILES: Record<EquipmentVisualStyle, EquipmentVisualProfile> = {
  SHIELD: {
    style: 'SHIELD',
    accentLabel: 'SHIELD GEAR',
    ringClass: 'border-sky-300 shadow-[0_0_24px_rgba(56,189,248,0.85)]',
    calloutClass: 'bg-sky-950/95 border-sky-300 text-sky-100',
  },
  GUARD: {
    style: 'GUARD',
    accentLabel: 'GUARD RIG',
    ringClass: 'border-amber-300 shadow-[0_0_24px_rgba(251,191,36,0.85)]',
    calloutClass: 'bg-amber-950/95 border-amber-300 text-amber-100',
  },
  OFFENSE: {
    style: 'OFFENSE',
    accentLabel: 'TACTICAL RIG',
    ringClass: 'border-rose-400 shadow-[0_0_24px_rgba(244,63,94,0.85)]',
    calloutClass: 'bg-rose-950/95 border-rose-400 text-rose-100',
  },
  UTILITY: {
    style: 'UTILITY',
    accentLabel: 'FIELD GEAR',
    ringClass: 'border-emerald-300 shadow-[0_0_24px_rgba(52,211,153,0.85)]',
    calloutClass: 'bg-emerald-950/95 border-emerald-300 text-emerald-100',
  },
};

export function getEquipmentVisualProfile(style: EquipmentVisualStyle): EquipmentVisualProfile {
  return EQUIPMENT_STYLE_PROFILES[style] || EQUIPMENT_STYLE_PROFILES.UTILITY;
}

/**
 * Classifies an equipment card or attached item into a distinct visual style.
 */
export function classifyEquipmentVisualStyle(
  item:
    | GameViewCard
    | {
        name: string;
        abilityName?: string;
        abilityText?: string;
        grantedKeywords?: string[];
        keywords?: string[];
        attackBonus?: number;
        healthBonus?: number;
      }
): EquipmentVisualProfile {
  const name = (item.name || '').toLowerCase();
  const ability = `${(item as any).abilityName || ''} ${(item as any).abilityText || ''} ${(item as any).abilityDesc || ''}`.toLowerCase();
  const kws = [
    ...((item as any).grantedKeywords || []),
    ...((item as any).keywords || []),
  ]
    .join(' ')
    .toLowerCase();

  if (
    name.includes('lanyard') ||
    name.includes('pass holder') ||
    name.includes('flight case') ||
    ability.includes('divine lanyard') ||
    ability.includes('first damage') ||
    ability.includes('absorb') ||
    ability.includes('shield')
  ) {
    return {
      style: 'SHIELD',
      accentLabel: 'SHIELD GEAR',
      ringClass: 'border-sky-300 shadow-[0_0_24px_rgba(56,189,248,0.85)]',
      calloutClass: 'bg-sky-950/95 border-sky-300 text-sky-100',
    };
  }

  if (
    name.includes('c-stand') ||
    name.includes('harness') ||
    kws.includes('guard') ||
    ability.includes('guard')
  ) {
    return {
      style: 'GUARD',
      accentLabel: 'GUARD RIG',
      ringClass: 'border-amber-300 shadow-[0_0_24px_rgba(251,191,36,0.85)]',
      calloutClass: 'bg-amber-950/95 border-amber-300 text-amber-100',
    };
  }

  if (
    name.includes('keycard') ||
    name.includes('boom') ||
    name.includes('xlr') ||
    kws.includes('infiltration') ||
    ((item as any).attackBonus ?? (item as any).attack ?? 0) >= 2
  ) {
    return {
      style: 'OFFENSE',
      accentLabel: 'TACTICAL RIG',
      ringClass: 'border-rose-400 shadow-[0_0_24px_rgba(244,63,94,0.85)]',
      calloutClass: 'bg-rose-950/95 border-rose-400 text-rose-100',
    };
  }

  return {
    style: 'UTILITY',
    accentLabel: 'FIELD GEAR',
    ringClass: 'border-emerald-300 shadow-[0_0_24px_rgba(52,211,153,0.85)]',
    calloutClass: 'bg-emerald-950/95 border-emerald-300 text-emerald-100',
  };
}

/**
 * Classifies any Incident or Policy spell into one of 10 distinct visual families.
 */
export function classifySpellVisualFamily(card: GameViewCard): SpellVisualProfile {
  if (card.cardType === 'POLICY') {
    return {
      family: 'POLICY_SEAL',
      bannerTitle: 'POLICY AUTHORIZATION',
      badgeText: 'DIRECTIVE ENACTED',
      animClass: 'anim-spell-policy',
      surfaceClass: 'from-amber-950 via-stone-900 to-amber-950 border-amber-400 shadow-[0_0_40px_rgba(245,158,11,0.85)]',
      accentTextClass: 'text-amber-300',
      iconBgClass: 'bg-amber-500/20 border-amber-300 text-amber-300',
    };
  }

  const effect = (card.abilityEffectType || '').toUpperCase();
  const abilityId = (card.abilityId || '').toUpperCase();
  const filter = (card.abilityTargetFilter || '').toUpperCase();
  const text = `${card.name || ''} ${card.abilityName || ''} ${card.abilityDesc || ''}`.toLowerCase();

  if (
    effect === 'DESTROY_CHARACTER' ||
    abilityId === 'ABILITY_DISCIPLINARY_DISMISSAL' ||
    text.includes('power surge') ||
    text.includes('dismissal') ||
    text.includes('destroy target character')
  ) {
    return {
      family: 'DESTROY',
      bannerTitle: 'CRITICAL OVERLOAD',
      badgeText: 'TERMINATION',
      animClass: 'anim-spell-destroy',
      surfaceClass: 'from-red-950 via-slate-950 to-orange-950 border-red-400 shadow-[0_0_44px_rgba(239,68,68,0.9)]',
      accentTextClass: 'text-red-300',
      iconBgClass: 'bg-red-500/25 border-red-400 text-red-300',
    };
  }

  if (
    effect === 'DESTROY_EQUIPMENT' ||
    abilityId === 'ABILITY_WORKAROUND' ||
    abilityId === 'ABILITY_GEAR_REQUISITION' ||
    text.includes('recall notice') ||
    text.includes('destroy') && text.includes('equipment') ||
    text.includes('requisition')
  ) {
    return {
      family: 'GEAR_DISRUPT',
      bannerTitle: 'EQUIPMENT DISRUPTION',
      badgeText: 'GEAR RECALL',
      animClass: 'anim-spell-gear',
      surfaceClass: 'from-orange-950 via-slate-900 to-amber-950 border-orange-400 shadow-[0_0_38px_rgba(251,146,60,0.85)]',
      accentTextClass: 'text-orange-300',
      iconBgClass: 'bg-orange-500/20 border-orange-300 text-orange-300',
    };
  }

  if (
    effect === 'DISRUPT_QUEUE' ||
    effect === 'CANCEL_QUEUE_TICKET' ||
    effect === 'ADVANCE_ALL_QUEUES' ||
    abilityId === 'ABILITY_RESERVATION_HOLD' ||
    text.includes('bottleneck') ||
    text.includes('queue')
  ) {
    return {
      family: 'QUEUE_DISRUPT',
      bannerTitle: 'SCHEDULE DISRUPTION',
      badgeText: 'QUEUE IMPACT',
      animClass: 'anim-spell-queue',
      surfaceClass: 'from-amber-950 via-slate-900 to-rose-950 border-amber-400 shadow-[0_0_38px_rgba(245,158,11,0.85)]',
      accentTextClass: 'text-amber-300',
      iconBgClass: 'bg-amber-500/20 border-amber-300 text-amber-300',
    };
  }

  if (
    effect === 'SILENCE_CHARACTER' ||
    effect === 'EXHAUST_CHARACTER' ||
    effect === 'RETURN_TO_HAND' ||
    abilityId === 'ABILITY_FADER_CORRODER' ||
    abilityId === 'ABILITY_MANDATORY_REVIEW' ||
    text.includes('lockout') ||
    text.includes('silence') ||
    text.includes('return')
  ) {
    return {
      family: 'DEBUFF_CONTROL',
      bannerTitle: 'CONTROL INTERFERENCE',
      badgeText: 'LOCKOUT / CONTROL',
      animClass: 'anim-spell-debuff',
      surfaceClass: 'from-purple-950 via-slate-950 to-indigo-950 border-purple-400 shadow-[0_0_40px_rgba(168,85,247,0.85)]',
      accentTextClass: 'text-purple-300',
      iconBgClass: 'bg-purple-500/25 border-purple-300 text-purple-300',
    };
  }

  if (
    effect === 'MODIFY_SHIFT' ||
    effect === 'DRAW_CARDS' ||
    abilityId === 'ABILITY_BUDGET_REALLOCATION' ||
    abilityId === 'ABILITY_CHECK_THE_SCHEDULE' ||
    abilityId === 'ABILITY_OVERTIME_DRAW' ||
    text.includes('shift extension') ||
    text.includes('draw ') ||
    text.includes('schedule')
  ) {
    return {
      family: 'SHIFT_SURGE',
      bannerTitle: 'OPERATIONS SURGE',
      badgeText: 'SHIFT / INTEL',
      animClass: 'anim-spell-shift',
      surfaceClass: 'from-cyan-950 via-slate-900 to-sky-950 border-cyan-400 shadow-[0_0_38px_rgba(34,211,238,0.85)]',
      accentTextClass: 'text-cyan-300',
      iconBgClass: 'bg-cyan-500/20 border-cyan-300 text-cyan-300',
    };
  }

  if (
    effect === 'HEAL_STAMINA' ||
    effect === 'HEAL_HEALTH' ||
    effect === 'HEAL_PLAYER_HEALTH' ||
    effect === 'HEAL_MORALE' ||
    text.includes('heal') ||
    text.includes('restore') ||
    text.includes('patch')
  ) {
    return {
      family: 'HEAL',
      bannerTitle: 'RESTORATIVE CARE',
      badgeText: 'RECOVERY',
      animClass: 'anim-spell-heal',
      surfaceClass: 'from-emerald-950 via-slate-900 to-teal-950 border-emerald-400 shadow-[0_0_38px_rgba(16,185,129,0.85)]',
      accentTextClass: 'text-emerald-300',
      iconBgClass: 'bg-emerald-500/20 border-emerald-300 text-emerald-300',
    };
  }

  if (
    effect === 'BUFF_STAT' ||
    abilityId === 'ABILITY_REDBULL_CHUG' ||
    abilityId === 'ABILITY_HELPING_HAND' ||
    text.includes('espresso') ||
    text.includes('coaching') ||
    text.includes('+')
  ) {
    return {
      family: 'BUFF',
      bannerTitle: 'PERFORMANCE BOOST',
      badgeText: 'STAT UPLIFT',
      animClass: 'anim-spell-buff',
      surfaceClass: 'from-emerald-950 via-amber-950/90 to-slate-900 border-emerald-400 shadow-[0_0_38px_rgba(52,211,153,0.85)]',
      accentTextClass: 'text-emerald-300',
      iconBgClass: 'bg-emerald-500/20 border-emerald-300 text-emerald-300',
    };
  }

  if (
    (effect === 'DAMAGE' && (filter.startsWith('ALL_') || text.includes('all '))) ||
    abilityId === 'ABILITY_HOT_LIGHTS' ||
    text.includes('hot lights')
  ) {
    return {
      family: 'AOE',
      bannerTitle: 'AREA INCIDENT',
      badgeText: 'ROW SWEEP',
      animClass: 'anim-spell-aoe',
      surfaceClass: 'from-rose-950 via-orange-950 to-slate-950 border-orange-400 shadow-[0_0_42px_rgba(249,115,22,0.9)]',
      accentTextClass: 'text-orange-300',
      iconBgClass: 'bg-orange-500/25 border-orange-300 text-orange-300',
    };
  }

  return {
    family: 'DAMAGE',
    bannerTitle: 'TACTICAL INCIDENT',
    badgeText: 'DIRECT IMPACT',
    animClass: 'anim-spell-damage',
    surfaceClass: 'from-rose-950 via-slate-900 to-red-950 border-rose-400 shadow-[0_0_40px_rgba(244,63,94,0.85)]',
    accentTextClass: 'text-rose-300',
    iconBgClass: 'bg-rose-500/20 border-rose-300 text-rose-300',
  };
}

/**
 * Extracts a concise, player-readable outcome summary from an engine ability log line.
 */
export function formatAbilityCueSummary(eventText: string, abilityName?: string): string | undefined {
  if (!eventText) return undefined;
  const buffMatch = eventText.match(/\(([+-]\d+\/[+-]\d+)\)/);
  if (buffMatch) return buffMatch[1];

  const atkBuffMatch = eventText.match(/\+(\d+)\s*(?:Attack|ATK|Efficiency)/i);
  if (atkBuffMatch) return `+${atkBuffMatch[1]} ATK`;

  const dmgMatch = eventText.match(/(?:dealt|took|for|splash(?:ed)?)\s+(\d+)\s*(?:damage|HP|morale|Player Health)/i);
  if (dmgMatch) return `-${dmgMatch[1]} DMG`;

  const healMatch = eventText.match(/(?:healed|restored)\s+(\d+)\s*(?:HP|Health|Stamina|Morale|Player Health)/i);
  if (healMatch) return `+${healMatch[1]} HP`;

  const drawMatch = eventText.match(/drew\s+(\d+)\s*card/i);
  if (drawMatch) return `Draw ${drawMatch[1]}`;
  if (/drew\s+.+\s+via\s+\[/i.test(eventText)) return 'Draw 1';

  const shiftMatch = eventText.match(/\+(\d+)\s*(?:Temporary\s+)?Shift/i);
  if (shiftMatch) return `+${shiftMatch[1]} Shift`;

  if (/absorbed|Divine Lanyard/i.test(eventText) || abilityName === 'Divine Lanyard') return 'Shielded';
  if (/silenc/i.test(eventText)) return 'Silenced';
  if (/returned .+ to hand/i.test(eventText)) return 'Returned';
  if (/destroyed/i.test(eventText)) return 'Destroyed';
  if (/delayed|extended/i.test(eventText) && /queue|ticket/i.test(eventText)) return 'Queue +1t';
  if (/advanced|expedited|resolved/i.test(eventText) && /queue|ticket/i.test(eventText)) return 'Queue Fast-Track';
  if (/summoned/i.test(eventText)) return 'Summoned';
  if (/stole|requisition/i.test(eventText)) return 'Gear Stolen';

  return undefined;
}

/**
 * Classifies an ability trigger cue into a visual color/icon category.
 */
export function classifyAbilityCueCategory(
  eventText: string,
  abilityName?: string,
  effectType?: string
): AbilityCueCategory {
  const eff = (effectType || '').toUpperCase();
  const combined = `${abilityName || ''} ${eventText || ''}`.toLowerCase();

  if (eff === 'DAMAGE' || eff === 'DESTROY_CHARACTER' || /dealt \d+|splash|overflow|destroyed|damage/.test(combined)) {
    return 'DAMAGE';
  }
  if (eff.startsWith('HEAL') || /healed|restored|coffee run|vac time|gaffer tape/.test(combined)) {
    return 'HEAL';
  }
  if (eff === 'BUFF_STAT' || /buffed|\+\d+\/\+\d+|\+\d+ atk|rabbit in a hat|extra pin/.test(combined)) {
    return 'BUFF';
  }
  if (eff === 'SILENCE_CHARACTER' || eff === 'EXHAUST_CHARACTER' || eff === 'RETURN_TO_HAND' || eff === 'DESTROY_EQUIPMENT' || /silenc|exhaust|lockout|returned|stole/.test(combined)) {
    return 'DEBUFF';
  }
  if (eff === 'DRAW_CARDS' || /drew |draw \d|schedule|checkout/.test(combined)) {
    return 'DRAW';
  }
  if (/divine lanyard|shield|absorbed/.test(combined)) {
    return 'SHIELD';
  }
  if (eff === 'DISRUPT_QUEUE' || eff === 'CANCEL_QUEUE_TICKET' || eff === 'ADVANCE_ALL_QUEUES' || /queue|ticket|fast track|bottleneck/.test(combined)) {
    return 'QUEUE';
  }
  if (eff === 'MODIFY_SHIFT' || /shift/.test(combined)) {
    return 'RESOURCE';
  }
  return 'GENERAL';
}

function formatEquipmentStatDelta(item: AttachedEquipmentView | null, fallbackName: string): string {
  if (!item) return fallbackName;
  const parts: string[] = [];
  const atk = item.attackBonus ?? 0;
  const hp = item.healthBonus ?? 0;
  if (atk !== 0 || hp !== 0) {
    parts.push(`${atk >= 0 ? `+${atk}` : atk}/${hp >= 0 ? `+${hp}` : hp}`);
  }
  if (Array.isArray(item.grantedKeywords) && item.grantedKeywords.length > 0) {
    parts.push(item.grantedKeywords[0].toUpperCase());
  }
  return parts.length > 0 ? parts.join(' · ') : 'EQUIPPED';
}

/**
 * Compares pre- and post-state battlefields by iterating `prev` slots (not just `next`),
 * ensuring outer-slot (slotIndex >= 5) defeats are never skipped when the grid shrinks,
 * distinguishing bounce/return-to-hand from real defeat, and surfacing buff/heal/silence/
 * shield/equipment attach & detach transitions authoritatively.
 */
export function detectBattlefieldStateDiff(
  prev: VisualGameState,
  next: VisualGameState
): BattlefieldDiffResult {
  const damagedSlotKeys = new Set<string>();
  const defeatedMinions: Record<string, DefeatedMinionEntry> = {};
  const bouncedSlotKeys = new Set<string>();
  const buffedSlotKeys = new Set<string>();
  const healedSlotKeys = new Set<string>();
  const silencedSlotKeys = new Set<string>();
  const shieldedSlotKeys = new Set<string>();
  const newlyEquipped: Record<string, EquipmentAttachEvent> = {};
  const newlyDetached: Record<string, string[]> = {};

  const isReturnedToHand = (
    departed: GameViewCard,
    nextHand: GameViewCard[]
  ): boolean => {
    return nextHand.some((c) => c.id === departed.id);
  };

  const checkSide = (
    prevSlots: BattlefieldSlotView[],
    nextSlots: BattlefieldSlotView[],
    nextHand: GameViewCard[],
    prefix: 'opp' | 'player',
    isPlayer: boolean
  ) => {
    for (const prevSlot of prevSlots) {
      if (!prevSlot.character) continue;
      const prevChar = prevSlot.character;
      const slotKey = `${prefix}-${prevSlot.slotIndex}`;
      const nextSlot = nextSlots.find((s) => s.slotIndex === prevSlot.slotIndex);
      const nextChar = nextSlot?.character ?? null;

      if (!nextChar || nextChar.id !== prevChar.id) {
        const stillOnBoard = nextSlots.some((s) => s.character?.id === prevChar.id);
        if (!stillOnBoard) {
          if (isReturnedToHand(prevChar, nextHand)) {
            bouncedSlotKeys.add(slotKey);
          } else {
            defeatedMinions[slotKey] = {
              card: prevChar,
              slotIndex: prevSlot.slotIndex,
              isPlayer,
            };
          }
        }
        continue;
      }

      // Same unit remains in slot: diff stats, statuses, and equipment attachments
      const prevTotal = prevChar.stamina + (prevChar.staminaBuffer ?? 0);
      const nextTotal = nextChar.stamina + (nextChar.staminaBuffer ?? 0);
      if (nextTotal < prevTotal) {
        damagedSlotKeys.add(slotKey);
      }

      const prevAtk = prevChar.attack ?? prevChar.efficiency;
      const nextAtk = nextChar.attack ?? nextChar.efficiency;
      if (nextAtk > prevAtk || nextChar.maxStamina > prevChar.maxStamina) {
        buffedSlotKeys.add(slotKey);
      } else if (nextChar.stamina > prevChar.stamina) {
        healedSlotKeys.add(slotKey);
      }

      if (!prevChar.isSilenced && nextChar.isSilenced) {
        silencedSlotKeys.add(slotKey);
      }
      if (!prevChar.hasFirstDamageShield && nextChar.hasFirstDamageShield) {
        shieldedSlotKeys.add(slotKey);
      }

      // Equipment attach / detach diffing (covers hand play, AI play, Booking Queue & Gear Requisition)
      const prevItems = prevChar.equipmentItems || [];
      const nextItems = nextChar.equipmentItems || [];
      const prevNames = prevChar.attachments || prevItems.map((e) => e.name);
      const nextNames = nextChar.attachments || nextItems.map((e) => e.name);

      if (nextItems.length > prevItems.length || nextNames.length > prevNames.length) {
        const prevItemIds = new Set(prevItems.map((e) => e.id));
        const addedItem =
          nextItems.find((e) => !prevItemIds.has(e.id)) ||
          nextItems[nextItems.length - 1] ||
          null;
        const eqName = addedItem?.name || nextNames[nextNames.length - 1] || 'Equipment';
        const styleProfile = classifyEquipmentVisualStyle(
          addedItem || { name: eqName }
        );
        newlyEquipped[slotKey] = {
          slotKey,
          equipmentName: eqName,
          statText: formatEquipmentStatDelta(addedItem, eqName),
          style: styleProfile.style,
          isPlayer,
        };
      } else if (nextItems.length < prevItems.length || nextNames.length < prevNames.length) {
        const nextItemIds = new Set(nextItems.map((e) => e.id));
        const removed = prevItems
          .filter((e) => !nextItemIds.has(e.id))
          .map((e) => e.name);
        newlyDetached[slotKey] = removed.length > 0 ? removed : ['Equipment'];
      }
    }
  };

  checkSide(
    prev.opponent.battlefield,
    next.opponent.battlefield,
    next.opponent.hand,
    'opp',
    false
  );
  checkSide(
    prev.player.battlefield,
    next.player.battlefield,
    next.player.hand,
    'player',
    true
  );

  const prevPlayerHealth = prev.player.playerHealth ?? prev.player.morale;
  const nextPlayerHealth = next.player.playerHealth ?? next.player.morale;
  const prevOppHealth = prev.opponent.playerHealth ?? prev.opponent.morale;
  const nextOppHealth = next.opponent.playerHealth ?? next.opponent.morale;

  return {
    damagedSlotKeys,
    defeatedMinions,
    bouncedSlotKeys,
    buffedSlotKeys,
    healedSlotKeys,
    silencedSlotKeys,
    shieldedSlotKeys,
    newlyEquipped,
    newlyDetached,
    playerMoraleDelta: nextPlayerHealth - prevPlayerHealth,
    opponentMoraleDelta: nextOppHealth - prevOppHealth,
  };
}

/**
 * Computes authoritative combat popups & impact type from pre- vs post-attack VisualGameState.
 */
export function computeAttackOutcomeDelta(
  prevState: VisualGameState,
  nextState: VisualGameState,
  params: {
    attackerSide: 'PLAYER' | 'OPPONENT';
    attackerSlotIndex: number;
    targetSlot: number | 'SUPERVISOR';
    counterStaggerMs: number;
    bufferToHpStaggerMs: number;
  }
): AttackOutcomeDelta {
  const { attackerSide, attackerSlotIndex, targetSlot, counterStaggerMs, bufferToHpStaggerMs } = params;
  const popups: ComputedCombatPopup[] = [];

  const prevAttackerSide = attackerSide === 'PLAYER' ? prevState.player : prevState.opponent;
  const nextAttackerSide = attackerSide === 'PLAYER' ? nextState.player : nextState.opponent;
  const prevDefenderSide = attackerSide === 'PLAYER' ? prevState.opponent : prevState.player;
  const nextDefenderSide = attackerSide === 'PLAYER' ? nextState.opponent : nextState.player;

  const attackerKey = `${attackerSide === 'PLAYER' ? 'player' : 'opp'}-${attackerSlotIndex}`;
  const prevAttacker = findUnitBySlotOrId(prevAttackerSide.battlefield, attackerSlotIndex);
  const nextAttacker = prevAttacker
    ? findUnitBySlotOrId(nextAttackerSide.battlefield, attackerSlotIndex, prevAttacker.id)
    : null;

  // Direct attack against opposing Supervisor / Player Health
  if (targetSlot === 'SUPERVISOR') {
    const targetKey = attackerSide === 'PLAYER' ? 'opp-supervisor' : 'player-supervisor';
    const prevHealth = prevDefenderSide.playerHealth ?? prevDefenderSide.morale;
    const nextHealth = nextDefenderSide.playerHealth ?? nextDefenderSide.morale;
    const dealt = Math.max(0, prevHealth - nextHealth);

    if (dealt > 0) {
      popups.push({
        targetKey,
        text: `-${dealt} Player Health`,
        kind: 'morale',
        delayOffsetMs: 0,
      });
    } else {
      popups.push({
        targetKey,
        text: 'BLOCKED',
        kind: 'buf',
        isBuffer: true,
        delayOffsetMs: 0,
      });
    }

    return {
      popups,
      defenderImpactType: 'MORALE',
      defenderShieldBlocked: dealt === 0,
      attackerShieldBlocked: false,
      defenderDefeated: nextHealth <= 0,
      attackerDefeated: Boolean(prevAttacker && !nextAttacker),
    };
  }

  // Minion-vs-Minion Combat
  const targetKey = `${attackerSide === 'PLAYER' ? 'opp' : 'player'}-${targetSlot}`;
  const prevDefender = findUnitBySlotOrId(prevDefenderSide.battlefield, targetSlot);
  const nextDefender = prevDefender
    ? findUnitBySlotOrId(nextDefenderSide.battlefield, targetSlot, prevDefender.id)
    : null;

  const defenderDefeated = Boolean(prevDefender && !nextDefender);
  const attackerDefeated = Boolean(prevAttacker && !nextAttacker);

  let defenderShieldBlocked = false;
  let attackerShieldBlocked = false;
  let defenderImpactType: 'CLASH' | 'BUFFER' | 'MORALE' = 'CLASH';

  // 1. Defender damage / shield / buffer delta
  if (prevDefender) {
    const prevBuf = prevDefender.staminaBuffer ?? 0;
    const prevHp = prevDefender.stamina;
    const hadFirstShield = Boolean(prevDefender.hasFirstDamageShield);

    if (nextDefender) {
      const nextBuf = nextDefender.staminaBuffer ?? 0;
      const nextHp = nextDefender.stamina;
      const bufLoss = Math.max(0, prevBuf - nextBuf);
      const hpLoss = Math.max(0, prevHp - nextHp);
      const shieldConsumed = hadFirstShield && !nextDefender.hasFirstDamageShield;

      if (shieldConsumed && bufLoss === 0 && hpLoss === 0) {
        defenderShieldBlocked = true;
        defenderImpactType = 'BUFFER';
        popups.push({
          targetKey,
          text: 'SHIELDED',
          kind: 'buf',
          isBuffer: true,
          delayOffsetMs: 0,
        });
      } else {
        if (bufLoss > 0) {
          defenderImpactType = 'BUFFER';
          popups.push({
            targetKey,
            text: `-${bufLoss} BUF`,
            kind: 'buf',
            isBuffer: true,
            delayOffsetMs: 0,
          });
        }
        if (hpLoss > 0) {
          popups.push({
            targetKey,
            text: `-${hpLoss} HP`,
            kind: 'hp',
            delayOffsetMs: bufLoss > 0 ? bufferToHpStaggerMs : 0,
          });
        } else if (bufLoss === 0 && (prevAttacker?.efficiency ?? 0) > 0) {
          // Damage was fully mitigated (e.g., Heavy Rigging reduced 1 -> 0)
          defenderShieldBlocked = true;
          defenderImpactType = 'BUFFER';
          popups.push({
            targetKey,
            text: '0 DMG',
            kind: 'buf',
            isBuffer: true,
            delayOffsetMs: 0,
          });
        }
      }
    } else {
      // Defender defeated: compute mitigated lethal damage accurately
      const rawAttack = prevAttacker?.efficiency ?? prevHp;
      const mitigated = hasHeavyRiggingKeyword(prevDefender) ? Math.max(0, rawAttack - 1) : rawAttack;
      if (prevBuf > 0) {
        defenderImpactType = 'BUFFER';
        const absorbed = Math.min(prevBuf, Math.max(prevBuf, mitigated));
        popups.push({
          targetKey,
          text: `-${absorbed} BUF`,
          kind: 'buf',
          isBuffer: true,
          delayOffsetMs: 0,
        });
        const remainingDmg = Math.max(prevHp, mitigated - absorbed);
        popups.push({
          targetKey,
          text: `-${remainingDmg} HP`,
          kind: 'hp',
          delayOffsetMs: bufferToHpStaggerMs,
        });
      } else {
        const displayDmg = Math.max(prevHp, mitigated);
        popups.push({
          targetKey,
          text: `-${displayDmg} HP`,
          kind: 'hp',
          delayOffsetMs: 0,
        });
      }
    }
  }

  // 2. Attacker counter-strike delta (respects Divine Lanyard shield & Heavy Rigging!)
  if (prevAttacker && prevDefender && prevDefender.efficiency > 0) {
    const prevAtkBuf = prevAttacker.staminaBuffer ?? 0;
    const prevAtkHp = prevAttacker.stamina;
    const atkHadFirstShield = Boolean(prevAttacker.hasFirstDamageShield);

    if (nextAttacker) {
      const nextAtkBuf = nextAttacker.staminaBuffer ?? 0;
      const nextAtkHp = nextAttacker.stamina;
      const atkBufLoss = Math.max(0, prevAtkBuf - nextAtkBuf);
      const atkHpLoss = Math.max(0, prevAtkHp - nextAtkHp);
      const atkShieldConsumed = atkHadFirstShield && !nextAttacker.hasFirstDamageShield;

      if (atkShieldConsumed && atkBufLoss === 0 && atkHpLoss === 0) {
        attackerShieldBlocked = true;
        popups.push({
          targetKey: attackerKey,
          text: 'SHIELDED',
          kind: 'buf',
          isBuffer: true,
          delayOffsetMs: counterStaggerMs,
        });
      } else {
        if (atkBufLoss > 0) {
          popups.push({
            targetKey: attackerKey,
            text: `-${atkBufLoss} BUF`,
            kind: 'buf',
            isBuffer: true,
            delayOffsetMs: counterStaggerMs,
          });
        }
        if (atkHpLoss > 0) {
          popups.push({
            targetKey: attackerKey,
            text: `-${atkHpLoss} HP`,
            kind: 'hp',
            delayOffsetMs: counterStaggerMs + (atkBufLoss > 0 ? bufferToHpStaggerMs : 0),
          });
        }
      }
    } else {
      // Attacker died to counter-strike
      const rawCounter = prevDefender.efficiency;
      const mitigatedCounter = hasHeavyRiggingKeyword(prevAttacker) ? Math.max(0, rawCounter - 1) : rawCounter;
      if (prevAtkBuf > 0) {
        const absorbed = Math.min(prevAtkBuf, Math.max(prevAtkBuf, mitigatedCounter));
        popups.push({
          targetKey: attackerKey,
          text: `-${absorbed} BUF`,
          kind: 'buf',
          isBuffer: true,
          delayOffsetMs: counterStaggerMs,
        });
        const remainingCounter = Math.max(prevAtkHp, mitigatedCounter - absorbed);
        popups.push({
          targetKey: attackerKey,
          text: `-${remainingCounter} HP`,
          kind: 'hp',
          delayOffsetMs: counterStaggerMs + bufferToHpStaggerMs,
        });
      } else {
        const displayCounter = Math.max(prevAtkHp, mitigatedCounter);
        popups.push({
          targetKey: attackerKey,
          text: `-${displayCounter} HP`,
          kind: 'hp',
          delayOffsetMs: counterStaggerMs,
        });
      }
    }
  }

  return {
    popups,
    defenderImpactType,
    defenderShieldBlocked,
    attackerShieldBlocked,
    defenderDefeated,
    attackerDefeated,
  };
}
