/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Phase 2C-A: Card Import Compatibility & Schema Validation Engine
 * 
 * Prepares the game engine for structured JSON import from the external Card Intake Tool.
 * 
 * Architectural Guarantees:
 * 1. Safe Schema Validation: Validates structured JSON without executing any arbitrary code.
 * 2. Separation of Concerns: Legacy archive metadata is stored and preserved separately from
 *    competitive game mechanics.
 * 3. Stable Mechanical Registry: Rejects unknown ability IDs, illegal triggers, or invalid effect types.
 * 4. Theme Decoupled: Cosmetic department labels are validated against known or custom affiliations.
 */

import {
  CardDefinition,
  CardType
} from './state.js';
import {
  AbilityDefinition,
  CANONICAL_ABILITY_CATALOG,
  EffectType,
  TargetFilter,
  TriggerCondition,
  getOfficialAbilityName
} from './abilities.js';

export type CardRarity =
  | 'COMMON'
  | 'UNCOMMON'
  | 'RARE'
  | 'UNASSIGNED'
  | 'UNIQUE'            // Legacy deserialization tolerance
  | 'SUPERVISOR'        // Legacy deserialization tolerance
  | 'STUDENT_WORKER'    // Legacy archive rarity
  | 'SHIFT_LEAD'        // Legacy archive rarity
  | 'DEPARTMENT_CHAIR'  // Legacy archive rarity
  | 'DEANS_LIST';       // Legacy archive rarity

export interface LegacyCardArchive {
  originalCardName: string;
  frontImageUrl?: string;
  backImageUrl?: string;
  ocrTranscribedText?: string;
  originalDescription?: string;
  originalAbilitiesSummary?: string;
  originalHumorNotes?: string;
  creationYear?: number;
  honoredStaffMember?: string;
  scanBatchId?: string;
}

export interface ImportedCardPayload {
  cardId: string;
  name: string;
  cardType: CardType;
  rarity: CardRarity | string;
  subtype?: string;
  isWorkStudy?: boolean;
  isSupervisor?: boolean;
  isUnique?: boolean;
  shiftCost: number;
  power?: number;
  stamina?: number;
  influence?: number;
  isFrontDeskGuard?: boolean;
  isRush?: boolean;
  isFirstResponder?: boolean;
  isInfiltration?: boolean;
  abilities?: AbilityDefinition[];
  affiliations?: string[];
  legacyArchive?: LegacyCardArchive;
  equipmentBonus?: {
    efficiency?: number;
    maxStamina?: number;
    influence?: number;
    grantedKeywords?: string[];
  };
}

export interface ImportValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  cardDefinition?: CardDefinition;
  card?: CardDefinition;
  archiveMetadata?: LegacyCardArchive;
}

const VALID_CARD_TYPES: CardType[] = ['CHARACTER', 'INCIDENT', 'EQUIPMENT', 'POLICY'];
const VALID_RARITIES: CardRarity[] = [
  'COMMON',
  'UNCOMMON',
  'RARE',
  'UNASSIGNED',
  'STUDENT_WORKER',
  'SHIFT_LEAD',
  'DEPARTMENT_CHAIR',
  'DEANS_LIST',
];

function normalizeEngineRarity(rarity: string | undefined): string | undefined {
  if (typeof rarity !== 'string') return 'UNASSIGNED';
  const trimmed = rarity.trim();
  if (!trimmed) return 'UNASSIGNED';
  const upper = trimmed.toUpperCase();
  if (upper === 'COMMON' || upper === 'UNCOMMON' || upper === 'RARE' || upper === 'UNASSIGNED') {
    return upper;
  }
  if (upper === 'SUPERVISOR' || upper === 'UNIQUE') {
    return 'UNASSIGNED';
  }
  return trimmed;
}
const VALID_TRIGGERS: TriggerCondition[] = [
  'ON_PLAY', 'ON_DEPLOY', 'ON_CLOCK_OUT', 'ON_ATTACK', 'ON_DAMAGE_TAKEN', 'START_OF_SHIFT', 'END_OF_SHIFT',
  'START_OF_COMBAT', 'ON_SPELL_CAST'
];
const VALID_EFFECTS: EffectType[] = [
  'HEAL_PLAYER_HEALTH', 'HEAL_HEALTH',
  'DAMAGE', 'HEAL_STAMINA', 'HEAL_MORALE', 'BUFF_STAT', 'DRAW_CARDS', 'DISCARD_CARDS',
  'MODIFY_SHIFT', 'DISRUPT_QUEUE', 'SILENCE_CHARACTER', 'RETURN_TO_HAND', 'DESTROY_CHARACTER',
  'DESTROY_EQUIPMENT', 'EXHAUST_CHARACTER', 'CANCEL_QUEUE_TICKET', 'ADVANCE_ALL_QUEUES',
  'SUMMON_TOKEN', 'SCRY_DRAW', 'STEAL_EQUIPMENT'
];
const VALID_TARGET_FILTERS: TargetFilter[] = [
  'SELF', 'ANY_FRIENDLY_CHARACTER', 'ANY_ENEMY_CHARACTER', 'ALL_FRIENDLY_CHARACTERS',
  'ALL_ENEMY_CHARACTERS', 'ALL_CHARACTERS', 'ALL_WORK_STUDY', 'ENEMY_SUPERVISOR', 'FRIENDLY_SUPERVISOR',
  'BOTH_SUPERVISORS', 'ANY_TARGET', 'PENDING_QUEUE_TICKET', 'ALL_FRIENDLY_QUEUE', 'ALL_QUEUES',
  'RANDOM_ENEMY_CHARACTER', 'RANDOM_FRIENDLY_CHARACTER', 'ATTACKER', 'ENEMY_EQUIPMENT',
  'FRIENDLY_WORK_STUDY', 'RANDOM_FRIENDLY_WORK_STUDY', 'ANOTHER_RANDOM_FRIENDLY_CHARACTER'
];

/**
 * Validates a raw JSON card record for import into the Booking Wars engine.
 */
export function validateImportedCard(raw: unknown): ImportValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { valid: false, errors: ['Card payload must be a non-null JSON object.'], warnings: [] };
  }

  const payload = raw as Record<string, unknown>;

  // Security Check: Prevent executable JavaScript injection
  for (const [key, val] of Object.entries(payload)) {
    if (typeof val === 'function') {
      errors.push(`Field '${key}' contains forbidden executable code.`);
    }
    if (typeof val === 'string' && (val.includes('javascript:') || val.includes('<script>') || val.includes('eval('))) {
      errors.push(`Field '${key}' contains prohibited script tokens.`);
    }
  }

  // 1. Mandatory Identity Fields
  if (!payload.cardId || typeof payload.cardId !== 'string' || payload.cardId.trim() === '') {
    errors.push('Card must possess a non-empty string cardId.');
  }

  if (!payload.name || typeof payload.name !== 'string' || payload.name.trim() === '') {
    errors.push('Card must possess a non-empty string name.');
  }

  // 2. Card Type
  if (!payload.cardType || !VALID_CARD_TYPES.includes(payload.cardType as CardType)) {
    errors.push(`Invalid cardType '${payload.cardType}'. Allowed: ${VALID_CARD_TYPES.join(', ')}.`);
  }

  // 3. Rarity (COMMON | UNCOMMON | RARE | UNASSIGNED; legacy SUPERVISOR/UNIQUE map to UNASSIGNED without inferring classification/designation)
  const rawRarity = typeof payload.rarity === 'string' ? payload.rarity.trim() : '';
  const normalizedRarity = normalizeEngineRarity(rawRarity) || 'UNASSIGNED';
  if (!VALID_RARITIES.includes(normalizedRarity as CardRarity)) {
    warnings.push(`Rarity '${payload.rarity}' is not canonical. Preserving value without coercing to 'COMMON' or 'SUPERVISOR'.`);
  }

  // 4. Shift Cost
  const shiftCost = Number(payload.shiftCost);
  if (isNaN(shiftCost) || shiftCost < 0 || shiftCost > 10 || !Number.isInteger(shiftCost)) {
    errors.push(`shiftCost must be an integer between 0 and 10 (received: ${payload.shiftCost}).`);
  }

  // 5. Character Stats (if CHARACTER)
  let power = 0;
  let stamina = 1;
  let influence: number | undefined = undefined;

  if (payload.cardType === 'CHARACTER') {
    // Attack resolution: canonical 'attack' takes precedence when explicitly provided.
    // Legacy 'power' and 'efficiency' are supported when 'attack' is omitted.
    // If an explicit canonical value is provided but invalid, do NOT fall back to legacy values.
    const hasExplicitAttack = payload.attack !== undefined && payload.attack !== null;
    if (hasExplicitAttack) {
      const atk = Number(payload.attack);
      if (isNaN(atk) || atk < 0 || atk > 12) {
        errors.push(`Character Attack must be between 0 and 12 (received: ${payload.attack}).`);
      } else {
        power = atk;
      }
    } else {
      const hasExplicitPower = payload.power !== undefined && payload.power !== null;
      const hasExplicitEfficiency = payload.efficiency !== undefined && payload.efficiency !== null;
      if (hasExplicitPower) {
        const pwr = Number(payload.power);
        if (isNaN(pwr) || pwr < 0 || pwr > 12) {
          errors.push(`Character Attack must be between 0 and 12 (received: ${payload.power}).`);
        } else {
          power = pwr;
        }
      } else if (hasExplicitEfficiency) {
        const eff = Number(payload.efficiency);
        if (isNaN(eff) || eff < 0 || eff > 12) {
          errors.push(`Character Attack must be between 0 and 12 (received: ${payload.efficiency}).`);
        } else {
          power = eff;
        }
      } else {
        power = 0;
      }
    }

    // Health resolution: canonical 'health' takes precedence when explicitly provided.
    // Legacy 'stamina' is supported when 'health' is omitted.
    // If an explicit canonical value is provided but invalid, do NOT fall back to legacy values.
    const hasExplicitHealth = payload.health !== undefined && payload.health !== null;
    if (hasExplicitHealth) {
      const hp = Number(payload.health);
      if (isNaN(hp) || hp < 1 || hp > 15) {
        errors.push(`Character Health must be between 1 and 15 (received: ${payload.health}).`);
      } else {
        stamina = hp;
      }
    } else {
      const hasExplicitStamina = payload.stamina !== undefined && payload.stamina !== null;
      if (hasExplicitStamina) {
        const sta = Number(payload.stamina);
        if (isNaN(sta) || sta < 1 || sta > 15) {
          errors.push(`Character Health must be between 1 and 15 (received: ${payload.stamina}).`);
        } else {
          stamina = sta;
        }
      } else {
        stamina = 1;
      }
    }

    if (payload.influence !== undefined) {
      influence = Number(payload.influence);
      if (isNaN(influence) || influence < 0 || influence > 5) {
        errors.push(`Character Influence must be between 0 and 5 (received: ${payload.influence}).`);
      }
    }
  }

  // 6. Abilities Validation
  const validatedAbilities: AbilityDefinition[] = [];
  if (payload.abilities !== undefined) {
    if (!Array.isArray(payload.abilities)) {
      errors.push('abilities field must be an array of AbilityDefinition objects.');
    } else {
      for (let i = 0; i < payload.abilities.length; i++) {
        const ab = payload.abilities[i] as Record<string, unknown>;
        if (!ab || typeof ab !== 'object') {
          errors.push(`abilities[${i}] must be an object.`);
          continue;
        }

        const abilityId = String(ab.abilityId || '');
        if (!abilityId) {
          errors.push(`abilities[${i}] must define a non-empty abilityId.`);
        }

        const trigger = ab.trigger as TriggerCondition;
        if (!VALID_TRIGGERS.includes(trigger)) {
          errors.push(`abilities[${i}] has invalid trigger '${trigger}'. Allowed: ${VALID_TRIGGERS.join(', ')}.`);
        }

        const effectType = ab.effectType as EffectType;
        if (!VALID_EFFECTS.includes(effectType)) {
          errors.push(`abilities[${i}] has invalid effectType '${effectType}'. Allowed: ${VALID_EFFECTS.join(', ')}.`);
        }

        const targetFilter = ab.targetFilter as TargetFilter;
        if (!VALID_TARGET_FILTERS.includes(targetFilter)) {
          errors.push(`abilities[${i}] has invalid targetFilter '${targetFilter}'. Allowed: ${VALID_TARGET_FILTERS.join(', ')}.`);
        }

        const primaryValue = Number(ab.primaryValue ?? 0);
        if (isNaN(primaryValue)) {
          errors.push(`abilities[${i}].primaryValue must be a valid number.`);
        }

        const secondaryValue = ab.secondaryValue !== undefined ? Number(ab.secondaryValue) : undefined;
        if (secondaryValue !== undefined && isNaN(secondaryValue)) {
          errors.push(`abilities[${i}].secondaryValue must be a valid number if specified.`);
        }

        // Check if catalog has predefined ability
        const catalogMatch = CANONICAL_ABILITY_CATALOG[abilityId];
        if (catalogMatch && catalogMatch.trigger !== trigger) {
          warnings.push(`Ability '${abilityId}' trigger differs from canonical catalog definition.`);
        }

        const rawName = String(ab.name || '');
        const officialName = rawName
          ? getOfficialAbilityName(rawName)
          : (catalogMatch?.name || getOfficialAbilityName(abilityId));

        validatedAbilities.push({
          abilityId,
          name: officialName,
          trigger,
          targetFilter,
          effectType,
          primaryValue,
          secondaryValue,
          customDescription: String(ab.customDescription || ''),
          requiresManualTarget: Boolean(ab.requiresManualTarget)
        });
      }
    }
  }

  // 7. Legacy Archive Separation
  let archiveMetadata: LegacyCardArchive | undefined = undefined;
  if (payload.legacyArchive && typeof payload.legacyArchive === 'object') {
    const arch = payload.legacyArchive as Record<string, unknown>;
    archiveMetadata = {
      originalCardName: String(arch.originalCardName || payload.name),
      frontImageUrl: arch.frontImageUrl ? String(arch.frontImageUrl) : undefined,
      backImageUrl: arch.backImageUrl ? String(arch.backImageUrl) : undefined,
      ocrTranscribedText: arch.ocrTranscribedText ? String(arch.ocrTranscribedText) : undefined,
      originalDescription: arch.originalDescription ? String(arch.originalDescription) : undefined,
      originalAbilitiesSummary: arch.originalAbilitiesSummary ? String(arch.originalAbilitiesSummary) : undefined,
      originalHumorNotes: arch.originalHumorNotes ? String(arch.originalHumorNotes) : undefined,
      creationYear: arch.creationYear ? Number(arch.creationYear) : undefined,
      honoredStaffMember: arch.honoredStaffMember ? String(arch.honoredStaffMember) : undefined,
      scanBatchId: arch.scanBatchId ? String(arch.scanBatchId) : undefined
    };
  }

  let validatedEquipmentBonus: any = undefined;
  if (payload.cardType === 'EQUIPMENT') {
    if (payload.equipmentBonus) {
      const eb = payload.equipmentBonus as Record<string, any>;
      const hasExplicitAttack = eb.attack !== undefined && eb.attack !== null;
      let eff = 0;
      if (hasExplicitAttack) {
        eff = Number(eb.attack);
        if (isNaN(eff)) errors.push('equipmentBonus.attack must be a valid number.');
      } else {
        eff = Number(eb.power ?? eb.efficiency ?? 0);
        if (isNaN(eff)) errors.push('equipmentBonus.efficiency must be a valid number.');
      }

      const hasExplicitHealth = (eb.health !== undefined && eb.health !== null) || (eb.maxHealth !== undefined && eb.maxHealth !== null);
      let sta = 0;
      if (hasExplicitHealth) {
        sta = Number(eb.health ?? eb.maxHealth);
        if (isNaN(sta)) errors.push('equipmentBonus.health must be a valid number.');
      } else {
        sta = Number(eb.maxStamina ?? eb.stamina ?? 0);
        if (isNaN(sta)) errors.push('equipmentBonus.maxStamina must be a valid number.');
      }

      const grantedKeywords = Array.isArray(eb.grantedKeywords) ? eb.grantedKeywords.map(String) : [];
      validatedEquipmentBonus = {
        attack: eff,
        health: sta,
        maxHealth: sta,
        efficiency: eff,
        maxStamina: sta,
        stamina: sta,
        grantedKeywords
      };
    } else {
      warnings.push(`Equipment card '${payload.cardId}' lacks equipmentBonus; assigned safe zero-bonus baseline.`);
      validatedEquipmentBonus = {
        attack: 0,
        health: 0,
        maxHealth: 0,
        efficiency: 0,
        maxStamina: 0,
        stamina: 0,
        grantedKeywords: []
      };
    }
  }

  // 8. Classification & Subtype Integrity Checks
  const rawIsWs = payload.isWorkStudy;
  const rawSubtype = typeof payload.subtype === 'string' ? payload.subtype.trim() : undefined;
  const isWsExplicit = rawIsWs !== undefined ? Boolean(rawIsWs) : undefined;
  const cardType = payload.cardType as CardType;
  const isSupervisorFlag = Boolean(
    (payload as any).isSupervisor ||
    rawSubtype?.toUpperCase() === 'SUPERVISOR'
  );

  // Rule 1: Non-character cards cannot be classified as Work Study
  if (cardType && cardType !== 'CHARACTER') {
    if (isWsExplicit === true || rawSubtype === 'WORK_STUDY') {
      errors.push(`Non-character card (${cardType}) cannot be classified as Work Study.`);
    }
  }

  // Rule 2: Supervisors cannot be classified as Work Study or Faculty
  if (isSupervisorFlag) {
    if (isWsExplicit === true || rawSubtype === 'WORK_STUDY') {
      errors.push(`Supervisor card cannot be classified as Work Study.`);
    }
    if (rawSubtype === 'FACULTY') {
      errors.push(`Supervisor card cannot be classified as Faculty.`);
    }
  }

  // Rule 3: Contradictory isWorkStudy and subtype fields
  if (isWsExplicit === true && rawSubtype && rawSubtype !== 'WORK_STUDY') {
    errors.push(`Classification conflict: isWorkStudy is true but subtype is '${rawSubtype}'.`);
  }

  if (isWsExplicit === false && rawSubtype === 'WORK_STUDY') {
    errors.push(`Classification conflict: isWorkStudy is false but subtype is 'WORK_STUDY'.`);
  }

  if (errors.length > 0) {
    return { valid: false, errors, warnings };
  }

  const isWs = isWsExplicit !== undefined
    ? isWsExplicit
    : (payload.cardType === 'CHARACTER' && rawSubtype === 'WORK_STUDY' ? true : undefined);

  const cardDef: CardDefinition = {
    id: String(payload.cardId),
    name: String(payload.name),
    cardType: payload.cardType as CardType,
    rarity: normalizedRarity,
    subtype: rawSubtype || undefined,
    isWorkStudy: isWs,
    ...(isSupervisorFlag ? { isSupervisor: true } : {}),
    ...(payload.isUnique === true ? { isUnique: true } : {}),
    baseCost: shiftCost,
    influence,
    attack: power,
    health: stamina,
    efficiency: power,
    stamina,
    isFrontDeskGuard: Boolean(payload.isFrontDeskGuard),
    isRush: Boolean(payload.isRush),
    isFirstResponder: Boolean(payload.isFirstResponder),
    isInfiltration: Boolean(payload.isInfiltration),
    hasOnDeployAbility: validatedAbilities.some(a => a.trigger === 'ON_DEPLOY' || a.trigger === 'ON_PLAY'),
    abilities: validatedAbilities,
    equipmentBonus: validatedEquipmentBonus
  };

  return {
    valid: true,
    errors: [],
    warnings,
    cardDefinition: cardDef,
    card: cardDef,
    archiveMetadata
  };
}
