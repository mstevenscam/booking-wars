/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Card Compatibility Validator (Stage 3A: Application-Level Validation Pipeline)
 * 
 * Strict Reliability & Rules Guarantees:
 * 1. Wraps engine validateImportedCard() without inventing new or arbitrary game rules.
 * 2. Strict Zero-Eval Security: Rejects executable code, script tokens, and javascript: protocols.
 * 3. Categorizes cards deterministically:
 *    - VALID_PLAYABLE: Full schema compliance, legal gameplay stats, safe for deck & match.
 *    - INCOMPLETE_DRAFT: Draft card missing essential gameplay fields (name, cost, stamina).
 *    - INVALID_INCOMPATIBLE: Malformed, script injection, corrupted types/values. Never playable.
 *    - ID_COLLISION: Collision with built-in cards or reserved keywords.
 * 4. Resolves ability catalog references against canonical CANONICAL_ABILITY_CATALOG.
 * 5. Diagnostic reporting for missing archive records and missing artwork scans.
 */

import { PlayableCardDefinition } from './types';
import { normalizeCardRarity, isSupervisorCard } from './cardAccessors';
import { archiveStorage, ArchiveStorage } from './storage';
import { CardDefinition, CardType } from '../../engine/state';
import { 
  validateImportedCard, 
  ImportValidationResult 
} from '../../engine/card_importer';
import { 
  CANONICAL_ABILITY_CATALOG, 
  OFFICIAL_ABILITIES_CATALOG,
  AbilityDefinition 
} from '../../engine/abilities';
import { SECRET_CARD_IDS } from '../secretCards';

export type CardValidationCategory =
  | 'VALID_PLAYABLE'
  | 'INCOMPLETE_DRAFT'
  | 'INVALID_INCOMPATIBLE'
  | 'ID_COLLISION';

export interface CardCompatibilityReport {
  category: CardValidationCategory;
  isPlayable: boolean;
  errors: string[];
  warnings: string[];
  hasArchiveRecord: boolean;
  hasArtwork: boolean;
  archiveRecordStatus: 'FOUND' | 'MISSING' | 'NOT_APPLICABLE';
  artworkStatus: 'RESOLVED' | 'MISSING' | 'NOT_APPLICABLE';
  collisionDetected: boolean;
  collidingId?: string;
  engineCardDefinition?: CardDefinition;
}

export const BUILT_IN_CARD_IDS = new Set<string>([
  // Official Set 1 (bw-s1-001 through bw-s1-026)
  'bw-s1-001',
  'bw-s1-002',
  'bw-s1-003',
  'bw-s1-004',
  'bw-s1-005',
  'bw-s1-006',
  'bw-s1-007',
  'bw-s1-008',
  'bw-s1-009',
  'bw-s1-010',
  'bw-s1-011',
  'bw-s1-012',
  'bw-s1-013',
  'bw-s1-014',
  'bw-s1-015',
  'bw-s1-016',
  'bw-s1-017',
  'bw-s1-018',
  'bw-s1-019',
  'bw-s1-020',
  'bw-s1-021',
  'bw-s1-022',
  'bw-s1-023',
  'bw-s1-024',
  'bw-s1-025',
  'bw-s1-026',
]);

export const RESERVED_SYSTEM_IDS = new Set<string>([
  'p1',
  'p2',
  'CONFIG_D',
  'CONFIG_E',
  'CONFIG_A',
  'CONFIG_B',
  'CONFIG_C',
  'MASTER_KEY',
]);

export class CardCompatibilityValidator {
  private storage: ArchiveStorage;

  constructor(customStorage?: ArchiveStorage) {
    this.storage = customStorage || archiveStorage;
  }

  /**
   * Synchronously validates a PlayableCardDefinition against engine schema,
   * security rules, ability catalogs, and identifier reserved lists.
   */
  public validate(
    card: PlayableCardDefinition,
    options?: {
      reservedIds?: Set<string>;
      existingPlayableIds?: Set<string>;
      allowOfficialPlayable?: boolean;
    }
  ): CardCompatibilityReport {
    const errors: string[] = [];
    const warnings: string[] = [];

    // 1. Structure Check
    if (!card || typeof card !== 'object') {
      return {
        category: 'INVALID_INCOMPATIBLE',
        isPlayable: false,
        errors: ['Card payload must be a non-null object.'],
        warnings: [],
        hasArchiveRecord: false,
        hasArtwork: false,
        archiveRecordStatus: 'NOT_APPLICABLE',
        artworkStatus: 'NOT_APPLICABLE',
        collisionDetected: false,
      };
    }

    // 2. Strict Security Inspection (Zero-Eval & Injection Rejection)
    for (const [key, val] of Object.entries(card)) {
      if (typeof val === 'function') {
        errors.push(`Field '${key}' contains forbidden executable code.`);
      }
      if (typeof val === 'string') {
        const lowerVal = val.toLowerCase();
        if (lowerVal.includes('javascript:') || lowerVal.includes('<script') || lowerVal.includes('eval(')) {
          errors.push(`Field '${key}' contains prohibited script tokens.`);
        }
      }
    }

    if (errors.length > 0) {
      return {
        category: 'INVALID_INCOMPATIBLE',
        isPlayable: false,
        errors,
        warnings,
        hasArchiveRecord: false,
        hasArtwork: false,
        archiveRecordStatus: 'NOT_APPLICABLE',
        artworkStatus: 'NOT_APPLICABLE',
        collisionDetected: false,
      };
    }

    // 3. Identifier & Collision Check
    const cardId = card.playableCardId;
    if (!cardId || typeof cardId !== 'string' || cardId.trim() === '') {
      return {
        category: 'INCOMPLETE_DRAFT',
        isPlayable: false,
        errors: ['Card must possess a non-empty string playableCardId.'],
        warnings,
        hasArchiveRecord: false,
        hasArtwork: false,
        archiveRecordStatus: 'NOT_APPLICABLE',
        artworkStatus: 'NOT_APPLICABLE',
        collisionDetected: false,
      };
    }

    const isOfficialPlayable = Boolean(options?.allowOfficialPlayable && card.source === 'OFFICIAL');
    const reserved = options?.reservedIds || BUILT_IN_CARD_IDS;
    if ((!isOfficialPlayable && (reserved.has(cardId) || SECRET_CARD_IDS.has(cardId))) || RESERVED_SYSTEM_IDS.has(cardId)) {
      return {
        category: 'ID_COLLISION',
        isPlayable: false,
        errors: [`Identifier '${cardId}' collides with a built-in card or reserved engine keyword.`],
        warnings,
        hasArchiveRecord: false,
        hasArtwork: false,
        archiveRecordStatus: 'NOT_APPLICABLE',
        artworkStatus: 'NOT_APPLICABLE',
        collisionDetected: true,
        collidingId: cardId,
      };
    }

    if (options?.existingPlayableIds && options.existingPlayableIds.has(cardId)) {
      return {
        category: 'ID_COLLISION',
        isPlayable: false,
        errors: [`Duplicate playableCardId detected: '${cardId}' is already registered in this session.`],
        warnings,
        hasArchiveRecord: false,
        hasArtwork: false,
        archiveRecordStatus: 'NOT_APPLICABLE',
        artworkStatus: 'NOT_APPLICABLE',
        collisionDetected: true,
        collidingId: cardId,
      };
    }

    // 4. Draft Completeness Check
    const name = card.displayName;
    const isMissingName = !name || typeof name !== 'string' || name.trim() === '';
    const isMissingCost = card.shiftCost === undefined || card.shiftCost === null || isNaN(Number(card.shiftCost));
    const cardHealthVal = card.health !== undefined && card.health !== null && !isNaN(Number(card.health))
      ? Number(card.health)
      : (card.stamina !== undefined && card.stamina !== null && !isNaN(Number(card.stamina)) ? Number(card.stamina) : undefined);
    const isMissingHealth = card.cardType === 'CHARACTER' && cardHealthVal === undefined;

    if (isMissingName || isMissingCost || isMissingHealth) {
      const draftIssues: string[] = [];
      if (isMissingName) draftIssues.push('Card is missing a displayName.');
      if (isMissingCost) draftIssues.push('Card is missing shiftCost.');
      if (isMissingHealth) draftIssues.push('Character card is missing health.');

      return {
        category: 'INCOMPLETE_DRAFT',
        isPlayable: false,
        errors: draftIssues,
        warnings: ['Card is an incomplete draft and cannot be deployed in matches until required fields are completed.'],
        hasArchiveRecord: false,
        hasArtwork: false,
        archiveRecordStatus: card.archiveId ? 'MISSING' : 'NOT_APPLICABLE',
        artworkStatus: card.archiveId ? 'MISSING' : 'NOT_APPLICABLE',
        collisionDetected: false,
      };
    }

    // 5. Adapt to engine ImportedCardPayload and invoke engine validateImportedCard()
    let matchedAbility: AbilityDefinition | undefined = undefined;
    if (card.abilityId) {
      const catalogById = CANONICAL_ABILITY_CATALOG[card.abilityId];
      if (catalogById) {
        matchedAbility = {
          ...catalogById,
          ...(card.abilityDesc && card.abilityDesc.trim() ? { customDescription: card.abilityDesc.trim() } : {}),
        };
      } else {
        warnings.push(`Ability ID '${card.abilityId}' is not found in canonical catalog; card will deploy without this ability.`);
      }
    } else if (card.abilityName && card.abilityName.trim()) {
      const normName = card.abilityName.trim().toLowerCase();
      const catalogByName = Object.values(CANONICAL_ABILITY_CATALOG).find(
        (a) => a.name.trim().toLowerCase() === normName
      );
      if (catalogByName) {
        matchedAbility = {
          ...catalogByName,
          ...(card.abilityDesc && card.abilityDesc.trim() ? { customDescription: card.abilityDesc.trim() } : {}),
        };
      } else {
        warnings.push(`Ability '${card.abilityName.trim()}' has no canonical catalog ID; card will deploy with authored ability text only.`);
      }
    }

    // Determine keyword flags from keywords array
    const keywords = Array.isArray(card.keywords) ? card.keywords.map(k => String(k).trim()) : [];
    const isFrontDeskGuard = keywords.some(k => k.toLowerCase().includes('guard'));
    const isRush = keywords.some(k => k.toLowerCase().includes('rush'));
    const isFirstResponder = keywords.some(k => k.toLowerCase().includes('first responder'));
    const isInfiltration = keywords.some(k => k.toLowerCase().includes('infiltration'));

    const cardAttack = card.attack !== undefined && card.attack !== null && !isNaN(Number(card.attack))
      ? Number(card.attack)
      : (Number(card.efficiency) || 0);
    const cardHealth = cardHealthVal ?? 0;
    const cardMaxHealth = card.maxHealth !== undefined && card.maxHealth !== null && !isNaN(Number(card.maxHealth))
      ? Number(card.maxHealth)
      : (card.maxStamina !== undefined && card.maxStamina !== null && !isNaN(Number(card.maxStamina)) ? Number(card.maxStamina) : cardHealth);

    const normalizedRarity = normalizeCardRarity(card.rarity) || 'UNASSIGNED';
    const rawIsWs = (card as any).isWorkStudy;
    const rawSubtype = typeof (card as any).subtype === 'string' ? (card as any).subtype.trim() : undefined;
    const isWsExplicit = rawIsWs !== undefined ? Boolean(rawIsWs) : undefined;
    const isSupervisor =
      isSupervisorCard({
        rarity: normalizedRarity,
        subtype: rawSubtype,
        isSupervisor: (card as any).isSupervisor,
      }) ||
      (card.source !== 'OFFICIAL' &&
        (card as any).isSupervisor === undefined &&
        !rawSubtype &&
        String(card.rarity || '').trim().toUpperCase() === 'SUPERVISOR');

    const enginePayload = {
      cardId: card.playableCardId,
      name: card.displayName,
      cardType: card.cardType,
      rarity: normalizedRarity,
      subtype: isSupervisor && !rawSubtype ? 'SUPERVISOR' : rawSubtype,
      isWorkStudy: rawIsWs,
      isSupervisor,
      isUnique: card.isUnique === true,
      shiftCost: card.shiftCost,
      power: card.cardType === 'CHARACTER' ? cardAttack : 0,
      stamina: card.cardType === 'CHARACTER' ? cardHealth : 1, // Incident/Equip default to 1 for importer pass
      isFrontDeskGuard,
      isRush,
      isFirstResponder,
      isInfiltration,
      abilities: matchedAbility ? [matchedAbility] : [],
      equipmentBonus: card.cardType === 'EQUIPMENT' ? {
        attack: cardAttack,
        health: cardHealth,
        maxHealth: cardMaxHealth,
        efficiency: cardAttack,
        maxStamina: cardMaxHealth,
        grantedKeywords: keywords,
      } : undefined,
    };

    // Classification conflict checks
    if (card.cardType !== 'CHARACTER') {
      if (isWsExplicit === true || rawSubtype === 'WORK_STUDY') {
        errors.push(`Non-character card (${card.cardType}) cannot be classified as Work Study.`);
      }
    }

    if (isSupervisor) {
      if (isWsExplicit === true || rawSubtype === 'WORK_STUDY') {
        errors.push(`Supervisor card cannot be classified as Work Study.`);
      }
      if (rawSubtype?.toUpperCase() === 'FACULTY') {
        errors.push(`Supervisor card cannot be classified as Faculty.`);
      }
    }

    if (isWsExplicit === true && rawSubtype && rawSubtype !== 'WORK_STUDY') {
      errors.push(`Classification conflict: isWorkStudy is true but subtype is '${rawSubtype}'.`);
    }

    if (isWsExplicit === false && rawSubtype === 'WORK_STUDY') {
      errors.push(`Classification conflict: isWorkStudy is false but subtype is 'WORK_STUDY'.`);
    }

    const engineResult: ImportValidationResult = validateImportedCard(enginePayload);

    if (!engineResult.valid || errors.length > 0) {
      return {
        category: 'INVALID_INCOMPATIBLE',
        isPlayable: false,
        errors: [...errors, ...engineResult.errors],
        warnings: [...warnings, ...engineResult.warnings],
        hasArchiveRecord: false,
        hasArtwork: false,
        archiveRecordStatus: card.archiveId ? 'MISSING' : 'NOT_APPLICABLE',
        artworkStatus: card.archiveId ? 'MISSING' : 'NOT_APPLICABLE',
        collisionDetected: false,
      };
    }

    // Determine authoritative Work Study classification
    const isFaculty = !isSupervisor && (
      rawSubtype?.toUpperCase() === 'FACULTY' ||
      keywords.includes('Tenured Immunity')
    );
    const isExplicitWorkStudy = rawIsWs === true || rawSubtype === 'WORK_STUDY';
    const isDefaultImportedWorkStudy = card.cardType === 'CHARACTER' && !isSupervisor && !isFaculty && isWsExplicit !== false && (!rawSubtype || rawSubtype === 'WORK_STUDY');
    const isWorkStudy = card.cardType === 'CHARACTER' && !isSupervisor && !isFaculty && (isExplicitWorkStudy || isDefaultImportedWorkStudy);
    const subtype = card.cardType === 'CHARACTER'
      ? (isSupervisor ? 'SUPERVISOR' : (isFaculty ? 'FACULTY' : (isWorkStudy ? 'WORK_STUDY' : (rawSubtype || undefined))))
      : undefined;

    // 6. Build the engine CardDefinition if valid
    const engineCardDefinition: CardDefinition = {
      id: card.playableCardId,
      name: card.displayName,
      cardType: card.cardType as CardType,
      rarity: normalizedRarity,
      isWorkStudy: isWorkStudy ? true : (isSupervisor || isFaculty ? false : undefined),
      ...(isSupervisor ? { isSupervisor: true } : {}),
      ...(card.isUnique === true ? { isUnique: true } : {}),
      subtype,
      baseCost: card.shiftCost,
      attack: card.cardType === 'CHARACTER' ? cardAttack : 0,
      health: card.cardType === 'CHARACTER' ? cardHealth : 0,
      efficiency: card.cardType === 'CHARACTER' ? cardAttack : 0,
      stamina: card.cardType === 'CHARACTER' ? cardHealth : 0,
      isFrontDeskGuard,
      isRush,
      isFirstResponder,
      isInfiltration,
      hasOnDeployAbility: matchedAbility ? (matchedAbility.trigger === 'ON_DEPLOY' || matchedAbility.trigger === 'ON_PLAY') : false,
      abilities: matchedAbility ? [matchedAbility] : [],
      ...( !matchedAbility && card.abilityName?.trim() ? { abilityName: card.abilityName.trim() } : {} ),
      ...( !matchedAbility && card.abilityDesc?.trim() ? { abilityDesc: card.abilityDesc.trim() } : {} ),
      equipmentBonus: enginePayload.equipmentBonus,
    };

    const hasArchiveRef = Boolean(card.archiveId && card.source !== 'OFFICIAL');
    return {
      category: 'VALID_PLAYABLE',
      isPlayable: true,
      errors: [],
      warnings: [...warnings, ...engineResult.warnings],
      hasArchiveRecord: hasArchiveRef,
      hasArtwork: hasArchiveRef,
      archiveRecordStatus: hasArchiveRef ? 'FOUND' : 'NOT_APPLICABLE',
      artworkStatus: hasArchiveRef ? 'RESOLVED' : 'NOT_APPLICABLE',
      collisionDetected: false,
      engineCardDefinition,
    };
  }

  /**
   * Asynchronously validates a card definition including IndexedDB archive record
   * and original binary checks.
   */
  public async validateWithStorage(
    card: PlayableCardDefinition,
    options?: {
      reservedIds?: Set<string>;
      existingPlayableIds?: Set<string>;
      allowOfficialPlayable?: boolean;
    }
  ): Promise<CardCompatibilityReport> {
    const report = this.validate(card, options);
    if (!card.archiveId || card.source === 'OFFICIAL') {
      return report;
    }

    try {
      const record = await this.storage.getArchiveRecord(card.archiveId);
      if (!record) {
        report.hasArchiveRecord = false;
        report.archiveRecordStatus = 'MISSING';
        report.hasArtwork = false;
        report.artworkStatus = 'MISSING';
        report.warnings.push(`Archive metadata record '${card.archiveId}' was not found in local storage.`);
        return report;
      }

      report.hasArchiveRecord = true;
      report.archiveRecordStatus = 'FOUND';

      const binary = await this.storage.getArchiveBinary(card.archiveId);
      if (!binary) {
        report.hasArtwork = false;
        report.artworkStatus = 'MISSING';
        report.warnings.push(`Original card artwork binary is missing for archive '${card.archiveId}'. Fallback illustration will be used.`);
      } else {
        report.hasArtwork = true;
        report.artworkStatus = 'RESOLVED';
      }
    } catch (err: any) {
      report.warnings.push(`Could not verify archive storage: ${err?.message || err}`);
    }

    return report;
  }
}

// Global compatibility validator singleton
export const cardCompatibilityValidator = new CardCompatibilityValidator();
