/**
 * BOOKING WARS — Story Mode Campaign Runtime Validator (Stage 1.1 Hardened)
 *
 * Zero-dependency pure-TypeScript validator enforcing schemaVersion,
 * required fields, enum values, unique IDs, cross-references, unlock DAG
 * cycle detection, explicit catalog-verification completeness, and custom
 * roster validation across EVERY supplied fixed roster (including
 * `deckPolicy.providedDeck` and `FIXED_ROSTER` encounters).
 */

import {
  CampaignDefinition,
  STORY_CAMPAIGN_SCHEMA_VERSION,
  StoryDeckCardEntry,
  StoryDialogueSequence,
  StoryEncounter,
  StoryStage,
  VALID_AI_DIFFICULTIES,
  VALID_BATTLEFIELD_THEMES,
  VALID_DEPARTMENTS,
} from './schema';

export interface CatalogCardLookupEntry {
  playableCardId: string;
  isSupervisor?: boolean;
  subtype?: string;
}

export type ValidationCompleteness = 'COMPLETE' | 'INCOMPLETE_CATALOG';

export interface RosterValidationTarget {
  kind: 'CAMPAIGN_PROVIDED_DECK' | 'ENCOUNTER_OPPONENT_DECK';
  label: string;
  deckName: string;
  deckId?: string;
  encounter?: StoryEncounter;
}

export interface CampaignValidationOptions {
  /** Authoritative card catalog (e.g. OFFICIAL_SET_1_CARDS) for card existence & 1-Supervisor checks. */
  cardCatalog?: readonly CatalogCardLookupEntry[];
  /**
   * When false/omitted (default), supplied fixed rosters fail validation if `cardCatalog` is missing
   * so unverified rosters are never reported fully legal. Set true only when structural-only
   * checking is explicitly desired (`completeness` still reports `'INCOMPLETE_CATALOG'`).
   */
  allowIncompleteCatalog?: boolean;
  /** Applied to every supplied fixed roster (`deckPolicy.providedDeck` and `FIXED_ROSTER` encounters). */
  customRosterValidator?: (
    target: RosterValidationTarget,
    cards: StoryDeckCardEntry[]
  ) => string[];
}

export interface CampaignValidationResult {
  valid: boolean;
  catalogVerified: boolean;
  completeness: ValidationCompleteness;
  errors: string[];
  warnings: string[];
}

const isNonEmptyString = (value: unknown): value is string =>
  typeof value === 'string' && value.trim().length > 0;

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function pushUnique(list: string[], message: string): void {
  if (!list.includes(message)) {
    list.push(message);
  }
}

function validateSuppliedFixedRoster(
  target: RosterValidationTarget,
  cards: unknown,
  allowNonStandard: boolean,
  catalogMap: Map<string, CatalogCardLookupEntry> | null,
  customRosterValidator: CampaignValidationOptions['customRosterValidator'],
  errors: string[]
): { skippedCatalogChecks: boolean } {
  const label = target.label;

  if (!Array.isArray(cards) || cards.length === 0) {
    pushUnique(errors, `${label}: roster must be a non-empty array of card entries.`);
    return { skippedCatalogChecks: false };
  }

  let totalCards = 0;
  let supervisorCount = 0;
  const seenCounts = new Map<string, number>();

  for (let i = 0; i < cards.length; i++) {
    const entry = cards[i];
    if (!isPlainObject(entry) || !isNonEmptyString(entry.cardId)) {
      pushUnique(errors, `${label}: card entry [${i}] is missing a valid cardId.`);
      continue;
    }
    const qty = entry.quantity;
    if (typeof qty !== 'number' || !Number.isInteger(qty) || qty <= 0) {
      pushUnique(errors, `${label}: card "${entry.cardId}" must have a positive integer quantity.`);
      continue;
    }

    const nextCount = (seenCounts.get(entry.cardId) ?? 0) + qty;
    seenCounts.set(entry.cardId, nextCount);
    totalCards += qty;

    if (!allowNonStandard && nextCount > 2) {
      pushUnique(
        errors,
        `${label}: card "${entry.cardId}" exceeds maximum 2 copies (found ${nextCount}).`
      );
    }

    if (catalogMap) {
      const cardDef = catalogMap.get(entry.cardId);
      if (!cardDef) {
        pushUnique(
          errors,
          `${label}: card "${entry.cardId}" does not exist in the provided card catalog.`
        );
      } else if (cardDef.isSupervisor || cardDef.subtype === 'SUPERVISOR') {
        supervisorCount += qty;
      }
    }
  }

  if (!allowNonStandard && totalCards !== 30) {
    pushUnique(errors, `${label}: roster must contain exactly 30 cards (found ${totalCards}).`);
  }

  const skippedCatalogChecks = !allowNonStandard && catalogMap === null;
  if (!allowNonStandard && catalogMap && supervisorCount !== 1) {
    pushUnique(
      errors,
      `${label}: roster must contain exactly 1 Supervisor card (found ${supervisorCount}).`
    );
  }

  if (customRosterValidator && Array.isArray(cards)) {
    const customErrors = customRosterValidator(target, cards as StoryDeckCardEntry[]);
    for (const err of customErrors) {
      if (!isNonEmptyString(err)) continue;
      const prefixed = err.startsWith(label) ? err : `${label}: ${err}`;
      pushUnique(errors, prefixed);
    }
  }

  return { skippedCatalogChecks };
}

function validateDialogueSequence(
  seq: unknown,
  contextLabel: string,
  characterIds: Set<string>,
  stageIds: Set<string>,
  dialogueIds: Set<string>,
  errors: string[]
): void {
  if (!isPlainObject(seq)) {
    pushUnique(errors, `${contextLabel}: dialogue sequence must be an object.`);
    return;
  }
  const typed = seq as unknown as StoryDialogueSequence;
  if (!isNonEmptyString(typed.id)) {
    pushUnique(errors, `${contextLabel}: dialogue sequence is missing a non-empty id.`);
  } else if (dialogueIds.has(typed.id)) {
    pushUnique(errors, `${contextLabel}: duplicate dialogue sequence id "${typed.id}".`);
  } else {
    dialogueIds.add(typed.id);
  }

  if (!Array.isArray(typed.lines) || typed.lines.length === 0) {
    pushUnique(
      errors,
      `${contextLabel}: dialogue sequence "${typed.id || '?'}" must have at least one line.`
    );
  } else {
    typed.lines.forEach((line, idx) => {
      if (!isPlainObject(line) || !isNonEmptyString(line.text)) {
        pushUnique(errors, `${contextLabel}: line [${idx}] must have non-empty text.`);
      } else if (line.speakerId !== undefined && !characterIds.has(line.speakerId)) {
        pushUnique(
          errors,
          `${contextLabel}: line [${idx}] references unknown speakerId "${line.speakerId}".`
        );
      }
    });
  }

  if (typed.choice !== undefined) {
    if (
      !isPlainObject(typed.choice) ||
      !Array.isArray(typed.choice.options) ||
      typed.choice.options.length === 0
    ) {
      pushUnique(errors, `${contextLabel}: dialogue choice must contain at least one option.`);
    } else {
      for (const opt of typed.choice.options) {
        if (!isNonEmptyString(opt.id) || !isNonEmptyString(opt.label)) {
          pushUnique(errors, `${contextLabel}: choice option must have non-empty id and label.`);
        }
        if (opt.jumpToStageId && !stageIds.has(opt.jumpToStageId)) {
          pushUnique(
            errors,
            `${contextLabel}: choice "${opt.id}" jumps to unknown stageId "${opt.jumpToStageId}".`
          );
        }
      }
    }
  }
}

function detectStageUnlockCycles(stages: StoryStage[], errors: string[]): void {
  const deps = new Map<string, string[]>();
  for (const stage of stages) {
    const reqs = [
      ...(stage.unlockRule?.requiresCompletedStageIds ?? []),
      ...(stage.unlockRule?.requiresAnyCompletedStageIds ?? []),
    ];
    deps.set(stage.id, reqs);
  }

  const state = new Map<string, 'UNVISITED' | 'VISITING' | 'VISITED'>();
  const visit = (id: string, stack: string[]) => {
    const curr = state.get(id) ?? 'UNVISITED';
    if (curr === 'VISITING') {
      pushUnique(errors, `Stage unlock cycle detected: ${[...stack, id].join(' -> ')}.`);
      return;
    }
    if (curr === 'VISITED') return;

    state.set(id, 'VISITING');
    for (const dep of deps.get(id) ?? []) {
      if (deps.has(dep)) {
        visit(dep, [...stack, id]);
      }
    }
    state.set(id, 'VISITED');
  };

  for (const stage of stages) {
    visit(stage.id, []);
  }
}

function validateRewardsList(
  rewards: unknown,
  contextLabel: string,
  seenRewardIds: Set<string>,
  catalogMap: Map<string, unknown> | null,
  errors: string[]
): void {
  if (rewards === undefined) return;
  if (!Array.isArray(rewards)) {
    pushUnique(errors, `${contextLabel}: rewards must be an array.`);
    return;
  }
  for (const r of rewards) {
    if (!isPlainObject(r) || !isNonEmptyString(r.id)) {
      pushUnique(errors, `${contextLabel}: reward entry must have a non-empty id.`);
      continue;
    }
    if (seenRewardIds.has(r.id)) {
      pushUnique(errors, `${contextLabel}: duplicate reward id "${r.id}".`);
    } else {
      seenRewardIds.add(r.id);
    }
    if (r.type === 'CARD_UNLOCK') {
      if (!isNonEmptyString(r.label)) {
        pushUnique(errors, `${contextLabel}: CARD_UNLOCK "${r.id}" must have a non-empty label.`);
      }
      if (!Array.isArray(r.cardIds) || r.cardIds.length === 0 || !r.cardIds.every((id) => isNonEmptyString(id))) {
        pushUnique(errors, `${contextLabel}: CARD_UNLOCK "${r.id}" must specify a non-empty cardIds array.`);
      } else if (catalogMap) {
        for (const cid of r.cardIds) {
          if (!catalogMap.has(cid)) {
            pushUnique(errors, `${contextLabel}: CARD_UNLOCK "${r.id}" references unknown cardId "${cid}".`);
          }
        }
      }
    }
  }
}

export function validateCampaignDefinition(
  raw: unknown,
  options: CampaignValidationOptions = {}
): CampaignValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!isPlainObject(raw)) {
    return {
      valid: false,
      catalogVerified: false,
      completeness: 'INCOMPLETE_CATALOG',
      errors: ['Campaign definition must be a plain object.'],
      warnings,
    };
  }

  const campaign = raw as unknown as CampaignDefinition;
  const catalogMap = options.cardCatalog
    ? new Map(options.cardCatalog.map((c) => [c.playableCardId, c]))
    : null;
  let skippedCatalogRosterCount = 0;

  if (campaign.schemaVersion !== STORY_CAMPAIGN_SCHEMA_VERSION) {
    pushUnique(
      errors,
      `Unsupported schemaVersion "${String(campaign.schemaVersion)}"; expected ${STORY_CAMPAIGN_SCHEMA_VERSION}.`
    );
  }
  if (!isNonEmptyString(campaign.id)) {
    pushUnique(errors, 'Campaign must specify a non-empty id.');
  }
  if (!isNonEmptyString(campaign.contentVersion)) {
    pushUnique(errors, 'Campaign must specify a non-empty contentVersion.');
  }
  if (!isNonEmptyString(campaign.title)) {
    pushUnique(errors, 'Campaign must specify a non-empty title.');
  }
  if (!isNonEmptyString(campaign.synopsis)) {
    pushUnique(errors, 'Campaign must specify a non-empty synopsis.');
  }

  if (!isPlainObject(campaign.presentation)) {
    pushUnique(errors, 'Campaign presentation object is required.');
  } else if (!VALID_BATTLEFIELD_THEMES.includes(campaign.presentation.defaultBattlefieldTheme)) {
    pushUnique(
      errors,
      `Invalid defaultBattlefieldTheme "${String(campaign.presentation.defaultBattlefieldTheme)}".`
    );
  }

  if (!isPlainObject(campaign.deckPolicy)) {
    pushUnique(errors, 'Campaign deckPolicy object is required.');
  } else {
    if (!['HYBRID', 'PLAYER_CHOICE', 'PRECON_ONLY'].includes(campaign.deckPolicy.mode)) {
      pushUnique(errors, `Invalid deckPolicy.mode "${String(campaign.deckPolicy.mode)}".`);
    }
    if (campaign.deckPolicy.providedDeck !== undefined) {
      if (!isPlainObject(campaign.deckPolicy.providedDeck)) {
        pushUnique(errors, 'deckPolicy.providedDeck must be an object.');
      } else {
        const providedRes = validateSuppliedFixedRoster(
          {
            kind: 'CAMPAIGN_PROVIDED_DECK',
            label: 'deckPolicy.providedDeck',
            deckId: campaign.deckPolicy.providedDeck.id,
            deckName: campaign.deckPolicy.providedDeck.name || 'Provided Starter Deck',
          },
          campaign.deckPolicy.providedDeck.cards,
          false,
          catalogMap,
          options.customRosterValidator,
          errors
        );
        if (providedRes.skippedCatalogChecks) skippedCatalogRosterCount += 1;
      }
    }
    if (campaign.deckPolicy.starterCardPoolIds !== undefined) {
      if (
        !Array.isArray(campaign.deckPolicy.starterCardPoolIds) ||
        campaign.deckPolicy.starterCardPoolIds.length === 0 ||
        !campaign.deckPolicy.starterCardPoolIds.every((id) => isNonEmptyString(id))
      ) {
        pushUnique(errors, 'deckPolicy.starterCardPoolIds must be a non-empty string array.');
      } else {
        const starterPoolSet = new Set(campaign.deckPolicy.starterCardPoolIds);
        if (catalogMap) {
          for (const cid of starterPoolSet) {
            if (!catalogMap.has(cid)) {
              pushUnique(errors, `deckPolicy.starterCardPoolIds references unknown cardId "${cid}".`);
            }
          }
        }
        if (campaign.deckPolicy.providedDeck && Array.isArray(campaign.deckPolicy.providedDeck.cards)) {
          for (const entry of campaign.deckPolicy.providedDeck.cards) {
            if (!starterPoolSet.has(entry.cardId)) {
              pushUnique(
                errors,
                `deckPolicy.providedDeck card "${entry.cardId}" is missing from deckPolicy.starterCardPoolIds.`
              );
            }
          }
        }
      }
    }
  }

  const seenRewardIds = new Set<string>();
  validateRewardsList(campaign.completionRewards, 'Campaign completionRewards', seenRewardIds, catalogMap, errors);

  const characterIds = new Set<string>();
  if (!isPlainObject(campaign.characters)) {
    pushUnique(errors, 'Campaign characters map is required.');
  } else {
    for (const [key, char] of Object.entries(campaign.characters)) {
      if (!isPlainObject(char)) {
        pushUnique(errors, `Character "${key}" must be an object.`);
        continue;
      }
      if (!isNonEmptyString(char.id) || char.id !== key) {
        pushUnique(errors, `Character key "${key}" must match character.id ("${String(char.id)}").`);
      }
      if (!isNonEmptyString(char.name)) {
        pushUnique(errors, `Character "${key}" must have a non-empty name.`);
      }
      if (!VALID_DEPARTMENTS.includes(char.department)) {
        pushUnique(errors, `Character "${key}" has invalid department "${String(char.department)}".`);
      }
      characterIds.add(key);
    }
  }

  if (campaign.guideCharacterId !== undefined) {
    if (!isNonEmptyString(campaign.guideCharacterId)) {
      pushUnique(errors, 'Campaign guideCharacterId must be a non-empty string when supplied.');
    } else if (!characterIds.has(campaign.guideCharacterId)) {
      pushUnique(
        errors,
        `Campaign guideCharacterId "${campaign.guideCharacterId}" references unknown character.`
      );
    }
  }

  if (campaign.playerTitle !== undefined && !isNonEmptyString(campaign.playerTitle)) {
    pushUnique(errors, 'Campaign playerTitle must be a non-empty string when supplied.');
  }

  if (campaign.actTitles !== undefined) {
    if (!isPlainObject(campaign.actTitles)) {
      pushUnique(errors, 'Campaign actTitles must be an object mapping act keys to titles.');
    } else {
      for (const [actKey, actTitle] of Object.entries(campaign.actTitles)) {
        if (!isNonEmptyString(actKey) || !isNonEmptyString(actTitle)) {
          pushUnique(
            errors,
            `Campaign actTitles entry "${actKey}" must map to a non-empty string title.`
          );
        }
      }
    }
  }

  if (campaign.guideConfig !== undefined) {
    if (!isPlainObject(campaign.guideConfig)) {
      pushUnique(errors, 'Campaign guideConfig must be an object when supplied.');
    } else {
      for (const field of [
        'setupTitle',
        'setupWelcome',
        'legacyWelcome',
        'completionCheckIn',
        'defaultDefeatLine',
      ] as const) {
        const val = campaign.guideConfig[field];
        if (val !== undefined && !isNonEmptyString(val)) {
          pushUnique(errors, `Campaign guideConfig.${field} must be a non-empty string when supplied.`);
        }
      }
    }
  }

  if (!Array.isArray(campaign.stages) || campaign.stages.length === 0) {
    pushUnique(errors, 'Campaign must define at least one stage.');
  } else {
    const stageIds = new Set<string>();
    const encounterIds = new Set<string>();
    const dialogueIds = new Set<string>();

    for (let i = 0; i < campaign.stages.length; i++) {
      const stage = campaign.stages[i];
      if (!isPlainObject(stage) || !isNonEmptyString(stage.id)) {
        pushUnique(errors, `Stage [${i}] is missing a valid id.`);
        continue;
      }
      if (stageIds.has(stage.id)) {
        pushUnique(errors, `Duplicate stage id "${stage.id}".`);
      } else {
        stageIds.add(stage.id);
      }
    }

    for (const stage of campaign.stages) {
      if (!isPlainObject(stage) || !isNonEmptyString(stage.id)) continue;

      if (!isNonEmptyString(stage.title)) {
        pushUnique(errors, `Stage "${stage.id}" must have a non-empty title.`);
      }
      if (stage.guideCheckIn !== undefined && !isNonEmptyString(stage.guideCheckIn)) {
        pushUnique(errors, `Stage "${stage.id}" guideCheckIn must be a non-empty string when supplied.`);
      }
      if (
        stage.presentation?.battlefieldTheme &&
        !VALID_BATTLEFIELD_THEMES.includes(stage.presentation.battlefieldTheme)
      ) {
        pushUnique(
          errors,
          `Stage "${stage.id}" has invalid battlefieldTheme "${String(stage.presentation.battlefieldTheme)}".`
        );
      }
      if (stage.unlockRule) {
        for (const reqId of stage.unlockRule.requiresCompletedStageIds ?? []) {
          if (!stageIds.has(reqId)) {
            pushUnique(errors, `Stage "${stage.id}" requires unknown stageId "${reqId}".`);
          }
        }
        for (const reqId of stage.unlockRule.requiresAnyCompletedStageIds ?? []) {
          if (!stageIds.has(reqId)) {
            pushUnique(errors, `Stage "${stage.id}" requiresAny unknown stageId "${reqId}".`);
          }
        }
      }

      if (stage.introSequence) {
        validateDialogueSequence(
          stage.introSequence,
          `Stage "${stage.id}" intro`,
          characterIds,
          stageIds,
          dialogueIds,
          errors
        );
      }
      if (stage.outroSequence) {
        validateDialogueSequence(
          stage.outroSequence,
          `Stage "${stage.id}" outro`,
          characterIds,
          stageIds,
          dialogueIds,
          errors
        );
      }

      if (!Array.isArray(stage.encounters) || stage.encounters.length === 0) {
        pushUnique(errors, `Stage "${stage.id}" must define at least one encounter.`);
        continue;
      }

      for (const enc of stage.encounters) {
        if (!isPlainObject(enc) || !isNonEmptyString(enc.id)) {
          pushUnique(errors, `Stage "${stage.id}" contains an encounter with an invalid id.`);
          continue;
        }
        if (encounterIds.has(enc.id)) {
          pushUnique(errors, `Duplicate encounter id "${enc.id}".`);
        } else {
          encounterIds.add(enc.id);
        }

        if (!characterIds.has(enc.opponentCharacterId)) {
          pushUnique(
            errors,
            `Encounter "${enc.id}" references unknown opponentCharacterId "${String(enc.opponentCharacterId)}".`
          );
        }
        if (!VALID_AI_DIFFICULTIES.includes(enc.difficulty)) {
          pushUnique(
            errors,
            `Encounter "${enc.id}" has invalid AIDifficulty "${String(enc.difficulty)}".`
          );
        }
        if (enc.battlefieldTheme && !VALID_BATTLEFIELD_THEMES.includes(enc.battlefieldTheme)) {
          pushUnique(
            errors,
            `Encounter "${enc.id}" has invalid battlefieldTheme "${String(enc.battlefieldTheme)}".`
          );
        }

        if (!isPlainObject(enc.opponentDeck)) {
          pushUnique(errors, `Encounter "${enc.id}" is missing opponentDeck.`);
        } else if (enc.opponentDeck.strategy === 'FIXED_ROSTER') {
          const allowNonStandard = Boolean(enc.bossConfig?.allowNonStandardDeck);
          const encRes = validateSuppliedFixedRoster(
            {
              kind: 'ENCOUNTER_OPPONENT_DECK',
              label: `Encounter "${enc.id}" opponentDeck`,
              deckName: enc.opponentDeck.deckName || enc.title,
              encounter: enc,
            },
            enc.opponentDeck.cards,
            allowNonStandard,
            catalogMap,
            options.customRosterValidator,
            errors
          );
          if (encRes.skippedCatalogChecks) skippedCatalogRosterCount += 1;
        } else if (enc.opponentDeck.strategy === 'AI_GENERATED') {
          if (
            enc.opponentDeck.preferredDepartment &&
            !VALID_DEPARTMENTS.includes(enc.opponentDeck.preferredDepartment)
          ) {
            pushUnique(
              errors,
              `Encounter "${enc.id}" has invalid preferredDepartment "${String(enc.opponentDeck.preferredDepartment)}".`
            );
          }
          warnings.push(
            `Encounter "${enc.id}" uses AI_GENERATED deck strategy; built-in campaigns should prefer FIXED_ROSTER for clean-DB guarantees.`
          );
        } else {
          pushUnique(errors, `Encounter "${enc.id}" has unsupported opponentDeck strategy.`);
        }

        if (
          enc.bossConfig?.opponentStartingMorale !== undefined ||
          enc.bossConfig?.playerStartingMorale !== undefined
        ) {
          warnings.push(
            `Encounter "${enc.id}" specifies custom starting morale (Phase 2+ extension; standard 30 Player Health applies in Phase 1).`
          );
        }

        if (enc.preMatchDialogue) {
          validateDialogueSequence(
            enc.preMatchDialogue,
            `Encounter "${enc.id}" preMatch`,
            characterIds,
            stageIds,
            dialogueIds,
            errors
          );
        }
        if (enc.postVictoryDialogue) {
          validateDialogueSequence(
            enc.postVictoryDialogue,
            `Encounter "${enc.id}" postVictory`,
            characterIds,
            stageIds,
            dialogueIds,
            errors
          );
        }
        if (enc.postDefeatDialogue) {
          validateDialogueSequence(
            enc.postDefeatDialogue,
            `Encounter "${enc.id}" postDefeat`,
            characterIds,
            stageIds,
            dialogueIds,
            errors
          );
        }
      }
    }

    detectStageUnlockCycles(campaign.stages, errors);
    for (const stage of campaign.stages) {
      validateRewardsList(stage.rewards, `Stage "${stage.id}"`, seenRewardIds, catalogMap, errors);
      if (Array.isArray(stage.encounters)) {
        for (const enc of stage.encounters) {
          validateRewardsList(enc.rewards, `Encounter "${enc.id}"`, seenRewardIds, catalogMap, errors);
        }
      }
    }
  }

  const hasSkippedCatalogChecks = skippedCatalogRosterCount > 0;
  const completeness: ValidationCompleteness = hasSkippedCatalogChecks
    ? 'INCOMPLETE_CATALOG'
    : 'COMPLETE';
  const catalogVerified = !hasSkippedCatalogChecks;

  if (hasSkippedCatalogChecks) {
    const incompleteMsg =
      `Incomplete roster validation: skipped card existence and 1-Supervisor checks for ${skippedCatalogRosterCount} fixed roster(s) because options.cardCatalog was omitted.`;
    if (options.allowIncompleteCatalog) {
      pushUnique(warnings, incompleteMsg);
    } else {
      pushUnique(errors, incompleteMsg);
    }
  }

  return {
    valid: errors.length === 0,
    catalogVerified,
    completeness,
    errors,
    warnings,
  };
}
