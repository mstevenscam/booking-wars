/**
 * BOOKING WARS — Pure Campaign Progression Evaluator (Stage 3A)
 *
 * Deterministic, side-effect-free campaign state evaluation:
 * - Intersects stored completion IDs with active campaign definitions (version-safe)
 * - Enforces stage unlock rules (Stage 1 open; later stages require boss completion / unlockRule)
 * - Enforces linear intra-stage encounter gating (Encounter 1 -> Encounter 2 -> Boss)
 * - Identifies the single CURRENT encounter & stage for "Continue Campaign"
 * - Computes replay-safe victory outcomes without duplicating rewards or regressing progress
 */

import { CampaignDefinition, StoryEncounter, StoryReward, StoryStage } from './schema';
import { CampaignProgressRecord } from './storyProgressService';
import { isRandomProgressionCampaign } from './storyRandomProgression';

export type StoryNodeStatus = 'LOCKED' | 'AVAILABLE' | 'CURRENT' | 'COMPLETED';

export interface StoryEncounterProgressState {
  stageId: string;
  encounterId: string;
  orderIndex: number;
  isBoss: boolean;
  isUnlocked: boolean;
  isCompleted: boolean;
  isReplayable: boolean;
  status: StoryNodeStatus;
  lockReason?: string;
}

export interface StoryStageProgressState {
  stageId: string;
  order: number;
  actLabel?: string;
  isUnlocked: boolean;
  isCompleted: boolean;
  status: StoryNodeStatus;
  completedEncounterCount: number;
  totalEncounterCount: number;
  lockReason?: string;
  encounters: StoryEncounterProgressState[];
}

export type NextEncounterRecommendation =
  | {
      status: 'AVAILABLE';
      stageId: string;
      encounterId: string;
      stage: StoryStage;
      encounter: StoryEncounter;
    }
  | {
      status: 'CAMPAIGN_COMPLETED';
      completedStageCount: number;
      completedEncounterCount: number;
    };

export interface CampaignProgressEvaluation {
  campaignId: string;
  completedStageIds: string[];
  completedEncounterIds: string[];
  completedStageCount: number;
  totalStageCount: number;
  completedEncounterCount: number;
  totalEncounterCount: number;
  completedRequiredEncounterCount: number;
  requiredEncounterCount: number;
  completionPercent: number;
  isCampaignCompleted: boolean;
  currentStageId: string | null;
  currentEncounterId: string | null;
  recommended: NextEncounterRecommendation;
  stages: StoryStageProgressState[];
}

export interface VictoryOutcomePlan {
  encounterId: string;
  stageId: string;
  isReplay: boolean;
  completedStageId?: string;
  newlyClaimedRewardIds: string[];
  newlyUnlockedCardIds: string[];
  unlocksNextStageId?: string;
  completesCampaign: boolean;
}

export function getStoryCustomDeckId(campaignId: string): string {
  return `story_custom_${campaignId}`;
}

export function getCampaignStarterPoolIds(campaign: CampaignDefinition): string[] {
  const explicit = campaign.deckPolicy.starterCardPoolIds;
  if (Array.isArray(explicit) && explicit.length > 0) {
    return Array.from(new Set(explicit));
  }
  const provided = campaign.deckPolicy.providedDeck?.cards ?? [];
  return Array.from(new Set(provided.map((c) => c.cardId)));
}

export function getCardUnlockHintMap(
  campaign: CampaignDefinition,
  progress?: CampaignProgressRecord | null
): Record<string, { label: string; encounterId?: string; stageId?: string }> {
  if (isRandomProgressionCampaign(progress)) {
    const rp = progress!.randomProgression!;
    const hints: Record<string, { label: string; encounterId?: string; stageId?: string }> = {};
    for (const [encounterId, cardIds] of Object.entries(rp.encounterRewardBatches)) {
      for (const cardId of cardIds) {
        if (!hints[cardId]) {
          hints[cardId] = {
            label: 'Win Story Encounters to Unlock',
            encounterId,
          };
        }
      }
    }
    return hints;
  }

  const hints: Record<string, { label: string; encounterId?: string; stageId?: string }> = {};
  for (const stage of campaign.stages) {
    for (const enc of stage.encounters) {
      for (const reward of enc.rewards ?? []) {
        if (reward.type === 'CARD_UNLOCK') {
          for (const cardId of reward.cardIds) {
            if (!hints[cardId]) {
              hints[cardId] = {
                label: `${stage.title}: ${enc.title}`,
                encounterId: enc.id,
                stageId: stage.id,
              };
            }
          }
        }
      }
    }
    for (const reward of stage.rewards ?? []) {
      if (reward.type === 'CARD_UNLOCK') {
        for (const cardId of reward.cardIds) {
          if (!hints[cardId]) {
            hints[cardId] = {
              label: `Clear ${stage.title}`,
              stageId: stage.id,
            };
          }
        }
      }
    }
  }
  for (const reward of campaign.completionRewards ?? []) {
    if (reward.type === 'CARD_UNLOCK') {
      for (const cardId of reward.cardIds) {
        if (!hints[cardId]) {
          hints[cardId] = { label: 'Complete Campaign' };
        }
      }
    }
  }
  return hints;
}

function collectUnlockedCardIdsFromRewards(
  campaign: CampaignDefinition,
  rewardIds: Set<string>,
  allOfficialIds: readonly string[],
  includeCompletionFullPool: boolean
): string[] {
  const unlocked = new Set<string>(getCampaignStarterPoolIds(campaign));
  const addRewards = (rewards?: StoryReward[]) => {
    for (const r of rewards ?? []) {
      if (r.type === 'CARD_UNLOCK' && rewardIds.has(r.id)) {
        for (const cid of r.cardIds) unlocked.add(cid);
      }
    }
  };
  for (const stage of campaign.stages) {
    addRewards(stage.rewards);
    for (const enc of stage.encounters) {
      addRewards(enc.rewards);
    }
  }
  addRewards(campaign.completionRewards);
  if (includeCompletionFullPool && campaign.deckPolicy.fullUnlockOnCompletion) {
    for (const cid of allOfficialIds) unlocked.add(cid);
  }
  return Array.from(unlocked);
}

/**
 * Computes the complete retroactive unlock set for a campaign save (including starter pool,
 * claimed rewardIds, and any already-cleared encounters/stages from pre-Stage-4 saves).
 */
export function reconcileRetroactiveUnlocks(
  campaign: CampaignDefinition,
  progress?: CampaignProgressRecord | null,
  officialCardIds: readonly string[] = []
): { unlockedCardIds: string[]; missingRewardIds: string[]; changed: boolean } {
  const evaluation = evaluateCampaignProgress(campaign, progress);
  const completedEncSet = new Set(evaluation.completedEncounterIds);
  const completedStageSet = new Set(evaluation.completedStageIds);
  const claimedRewardSet = new Set(progress?.unlockedRewardIds ?? []);
  const missingRewardIds: string[] = [];

  for (const stage of campaign.stages) {
    for (const enc of stage.encounters) {
      if (completedEncSet.has(enc.id)) {
        for (const r of enc.rewards ?? []) {
          if (!claimedRewardSet.has(r.id)) {
            claimedRewardSet.add(r.id);
            missingRewardIds.push(r.id);
          }
        }
      }
    }
    if (completedStageSet.has(stage.id)) {
      for (const r of stage.rewards ?? []) {
        if (!claimedRewardSet.has(r.id)) {
          claimedRewardSet.add(r.id);
          missingRewardIds.push(r.id);
        }
      }
    }
  }
  if (evaluation.isCampaignCompleted) {
    for (const r of campaign.completionRewards ?? []) {
      if (!claimedRewardSet.has(r.id)) {
        claimedRewardSet.add(r.id);
        missingRewardIds.push(r.id);
      }
    }
  }

  const derived = collectUnlockedCardIdsFromRewards(
    campaign,
    claimedRewardSet,
    officialCardIds,
    evaluation.isCampaignCompleted
  );
  const combined = new Set<string>([...(progress?.unlockedCardIds ?? []), ...derived]);
  const existingSet = new Set(progress?.unlockedCardIds ?? []);
  const changed =
    missingRewardIds.length > 0 ||
    Array.from(combined).some((id) => !existingSet.has(id));

  return {
    unlockedCardIds: Array.from(combined),
    missingRewardIds,
    changed,
  };
}

export function resolveUnlockedStoryCardIds(
  campaign: CampaignDefinition,
  progress?: CampaignProgressRecord | null,
  eligibleCardIds: readonly string[] = []
): string[] {
  if (isRandomProgressionCampaign(progress)) {
    const rp = progress!.randomProgression!;
    const evaluation = evaluateCampaignProgress(campaign, progress);
    const unlocked = new Set<string>([
      ...rp.initialUnlockedCardIds,
      ...(progress?.unlockedCardIds ?? []),
    ]);

    const claimedOrClearedEncs = new Set<string>([
      ...rp.claimedRewardEncounterIds,
      ...evaluation.completedEncounterIds,
    ]);
    for (const encId of claimedOrClearedEncs) {
      const batch = rp.encounterRewardBatches[encId];
      if (Array.isArray(batch)) {
        for (const cid of batch) {
          unlocked.add(cid);
        }
      }
    }

    if (rp.collectionCompleted || evaluation.isCampaignCompleted) {
      for (const cid of rp.eligibleCardIds) unlocked.add(cid);
      for (const cid of eligibleCardIds) unlocked.add(cid);
    }

    return Array.from(unlocked);
  }
  return reconcileRetroactiveUnlocks(campaign, progress, eligibleCardIds).unlockedCardIds;
}

function getOrderedStages(campaign: CampaignDefinition): StoryStage[] {
  return [...campaign.stages].sort((a, b) => a.order - b.order);
}

/**
 * Returns the encounters required to complete `stage`.
 * Optional encounters never block stage completion when a BOSS or STANDARD encounter exists.
 * If a stage contains only `OPTIONAL` encounters, all encounters in that stage are required
 * as a fallback so the stage remains completable.
 */
function getRequiredEncountersForStage(stage: StoryStage): StoryEncounter[] {
  if (stage.encounters.length === 0) return [];
  const nonOptional = stage.encounters.filter((enc) => enc.kind !== 'OPTIONAL');
  return nonOptional.length > 0 ? nonOptional : [...stage.encounters];
}

function isStageFinishedByEncounters(
  stage: StoryStage,
  validCompletedEncounterSet: ReadonlySet<string>
): boolean {
  const required = getRequiredEncountersForStage(stage);
  return required.length > 0 && required.every((enc) => validCompletedEncounterSet.has(enc.id));
}

/**
 * Required stages determine campaign completion. If a campaign consists solely of
 * `isOptional: true` stages (all-optional fallback), all non-empty stages are treated
 * as required so completion semantics remain well-defined.
 */
function getRequiredStagesForCompletion(orderedStages: readonly StoryStage[]): StoryStage[] {
  const nonOptional = orderedStages.filter((stage) => !stage.isOptional);
  return nonOptional.length > 0 ? nonOptional : [...orderedStages];
}

function isCampaignClearedByStages(
  orderedStages: readonly StoryStage[],
  completedStageSet: ReadonlySet<string>
): boolean {
  const requiredStages = getRequiredStagesForCompletion(orderedStages);
  return (
    requiredStages.length > 0 &&
    requiredStages.every((stage) => completedStageSet.has(stage.id))
  );
}

function collectValidSets(
  campaign: CampaignDefinition,
  progress?: Pick<
    CampaignProgressRecord,
    'completedEncounterIds' | 'completedStageIds' | 'unlockedRewardIds' | 'flags'
  > | null
): {
  validCompletedEncounterIds: string[];
  validCompletedEncounterSet: Set<string>;
  validCompletedStageIds: string[];
  validCompletedStageSet: Set<string>;
  validUnlockedRewardSet: Set<string>;
  flags: Record<string, string | boolean | number>;
} {
  const orderedStages = getOrderedStages(campaign);
  const campaignEncounterIds = new Set<string>();
  const campaignRewardIds = new Set<string>(
    (campaign.completionRewards ?? []).map((reward) => reward.id)
  );

  for (const stage of orderedStages) {
    for (const reward of stage.rewards ?? []) {
      campaignRewardIds.add(reward.id);
    }
    for (const enc of stage.encounters) {
      campaignEncounterIds.add(enc.id);
      for (const reward of enc.rewards ?? []) {
        campaignRewardIds.add(reward.id);
      }
    }
  }

  const validCompletedEncounterSet = new Set<string>();
  const validCompletedEncounterIds: string[] = [];
  for (const encId of progress?.completedEncounterIds ?? []) {
    if (campaignEncounterIds.has(encId) && !validCompletedEncounterSet.has(encId)) {
      validCompletedEncounterSet.add(encId);
      validCompletedEncounterIds.push(encId);
    }
  }

  // Stage completion is derived from valid completed encounters (Boss / required clears)
  // so partial regular-encounter wins or stale unknown IDs never falsely unlock later stages.
  const validCompletedStageSet = new Set<string>();
  const validCompletedStageIds: string[] = [];
  for (const stage of orderedStages) {
    if (isStageFinishedByEncounters(stage, validCompletedEncounterSet)) {
      validCompletedStageSet.add(stage.id);
      validCompletedStageIds.push(stage.id);
    }
  }

  const validUnlockedRewardSet = new Set<string>();
  for (const rewardId of progress?.unlockedRewardIds ?? []) {
    if (campaignRewardIds.has(rewardId)) {
      validUnlockedRewardSet.add(rewardId);
    }
  }

  return {
    validCompletedEncounterIds,
    validCompletedEncounterSet,
    validCompletedStageIds,
    validCompletedStageSet,
    validUnlockedRewardSet,
    flags: progress?.flags ?? {},
  };
}

export function evaluateStageUnlock(
  campaign: CampaignDefinition,
  stage: StoryStage,
  validCompletedStageSet: ReadonlySet<string>,
  flags: Readonly<Record<string, string | boolean | number>>
): { unlocked: boolean; lockReason?: string } {
  const rule = stage.unlockRule;
  if (!rule) {
    return { unlocked: true };
  }

  const stageTitleById = new Map(campaign.stages.map((s) => [s.id, s.title]));

  if (rule.requiresCompletedStageIds && rule.requiresCompletedStageIds.length > 0) {
    for (const reqId of rule.requiresCompletedStageIds) {
      if (!validCompletedStageSet.has(reqId)) {
        const reqTitle = stageTitleById.get(reqId) ?? reqId;
        return {
          unlocked: false,
          lockReason: `Complete ${reqTitle} to unlock.`,
        };
      }
    }
  }

  if (rule.requiresAnyCompletedStageIds && rule.requiresAnyCompletedStageIds.length > 0) {
    const anyDone = rule.requiresAnyCompletedStageIds.some((reqId) => validCompletedStageSet.has(reqId));
    if (!anyDone) {
      const names = rule.requiresAnyCompletedStageIds.map((id) => stageTitleById.get(id) ?? id);
      return {
        unlocked: false,
        lockReason: `Complete one of: ${names.join(', ')}.`,
      };
    }
  }

  if (typeof rule.minCompletedStages === 'number' && validCompletedStageSet.size < rule.minCompletedStages) {
    return {
      unlocked: false,
      lockReason: `Requires ${rule.minCompletedStages} completed stages.`,
    };
  }

  if (rule.requiresFlags) {
    for (const [flagKey, expectedValue] of Object.entries(rule.requiresFlags)) {
      if (flags[flagKey] !== expectedValue) {
        return {
          unlocked: false,
          lockReason: `Requires campaign condition: ${flagKey}.`,
        };
      }
    }
  }

  return { unlocked: true };
}

/**
 * Evaluates full campaign progression across all stages and encounters, highlighting
 * the single next unlocked incomplete encounter as `CURRENT`.
 */
export function evaluateCampaignProgress(
  campaign: CampaignDefinition,
  progress?: CampaignProgressRecord | null
): CampaignProgressEvaluation {
  const orderedStages = getOrderedStages(campaign);
  const {
    validCompletedEncounterIds,
    validCompletedEncounterSet,
    validCompletedStageIds,
    validCompletedStageSet,
    flags,
  } = collectValidSets(campaign, progress);

  let currentStageId: string | null = null;
  let currentEncounterId: string | null = null;
  let recommended: NextEncounterRecommendation | null = null;

  const stageStates: StoryStageProgressState[] = [];

  const requiredStageIdSet = new Set(
    getRequiredStagesForCompletion(orderedStages).map((stage) => stage.id)
  );
  let requiredEncounterCount = 0;
  let completedRequiredEncounterCount = 0;

  for (const stage of orderedStages) {
    const unlockCheck = evaluateStageUnlock(campaign, stage, validCompletedStageSet, flags);
    const stageCompleted = validCompletedStageSet.has(stage.id);
    const stageIsRequiredForCampaign = requiredStageIdSet.has(stage.id);
    const stageRequiredEncounterIdSet = new Set(
      getRequiredEncountersForStage(stage).map((enc) => enc.id)
    );
    const encounterStates: StoryEncounterProgressState[] = [];
    let stageCompletedEncCount = 0;
    let lastRequiredEncounter: StoryEncounter | null = null;

    stage.encounters.forEach((encounter, idx) => {
      const isCompleted = validCompletedEncounterSet.has(encounter.id);
      if (isCompleted) {
        stageCompletedEncCount += 1;
      }

      const isOptionalEnc = encounter.kind === 'OPTIONAL';
      let encUnlocked = unlockCheck.unlocked;
      let encLockReason = unlockCheck.lockReason;

      // Required encounters gate linearly on the previous required encounter in the stage.
      // OPTIONAL encounters unlock when the parent stage unlocks and never block bosses/required nodes.
      if (unlockCheck.unlocked && !isOptionalEnc && lastRequiredEncounter) {
        if (!validCompletedEncounterSet.has(lastRequiredEncounter.id)) {
          encUnlocked = false;
          encLockReason = `Clear ${lastRequiredEncounter.title} first.`;
        }
      }

      if (!isOptionalEnc) {
        lastRequiredEncounter = encounter;
      }

      const countsAsRequiredTarget =
        stageIsRequiredForCampaign && stageRequiredEncounterIdSet.has(encounter.id);

      if (countsAsRequiredTarget) {
        requiredEncounterCount += 1;
        if (isCompleted) {
          completedRequiredEncounterCount += 1;
        }
      }

      let status: StoryNodeStatus;
      if (!encUnlocked) {
        status = 'LOCKED';
      } else if (isCompleted) {
        status = 'COMPLETED';
      } else if (!recommended && countsAsRequiredTarget) {
        status = 'CURRENT';
        currentStageId = stage.id;
        currentEncounterId = encounter.id;
        recommended = {
          status: 'AVAILABLE',
          stageId: stage.id,
          encounterId: encounter.id,
          stage,
          encounter,
        };
      } else {
        status = 'AVAILABLE';
      }

      encounterStates.push({
        stageId: stage.id,
        encounterId: encounter.id,
        orderIndex: idx,
        isBoss: encounter.kind === 'BOSS',
        isUnlocked: encUnlocked,
        isCompleted,
        isReplayable: isCompleted,
        status,
        lockReason: encUnlocked ? undefined : encLockReason,
      });
    });

    const stageStatus: StoryNodeStatus = !unlockCheck.unlocked
      ? 'LOCKED'
      : stageCompleted
        ? 'COMPLETED'
        : currentStageId === stage.id
          ? 'CURRENT'
          : 'AVAILABLE';

    stageStates.push({
      stageId: stage.id,
      order: stage.order,
      actLabel: stage.actLabel,
      isUnlocked: unlockCheck.unlocked,
      isCompleted: stageCompleted,
      status: stageStatus,
      completedEncounterCount: stageCompletedEncCount,
      totalEncounterCount: stage.encounters.length,
      lockReason: unlockCheck.unlocked ? undefined : unlockCheck.lockReason,
      encounters: encounterStates,
    });
  }

  const totalEncounterCount = orderedStages.reduce((sum, s) => sum + s.encounters.length, 0);
  const completedEncounterCount = validCompletedEncounterIds.length;
  const completedStageCount = validCompletedStageIds.length;
  const totalStageCount = orderedStages.length;

  const isCampaignCompleted = isCampaignClearedByStages(orderedStages, validCompletedStageSet);

  const finalRecommendation: NextEncounterRecommendation =
    isCampaignCompleted || !recommended
      ? {
          status: 'CAMPAIGN_COMPLETED',
          completedStageCount,
          completedEncounterCount,
        }
      : recommended;

  return {
    campaignId: campaign.id,
    completedStageIds: validCompletedStageIds,
    completedEncounterIds: validCompletedEncounterIds,
    completedStageCount,
    totalStageCount,
    completedEncounterCount,
    totalEncounterCount,
    completedRequiredEncounterCount,
    requiredEncounterCount,
    completionPercent:
      requiredEncounterCount > 0
        ? Math.round((completedRequiredEncounterCount / requiredEncounterCount) * 100)
        : 0,
    isCampaignCompleted,
    currentStageId: isCampaignCompleted ? null : currentStageId,
    currentEncounterId: isCampaignCompleted ? null : currentEncounterId,
    recommended: finalRecommendation,
    stages: stageStates,
  };
}

/**
 * Deterministically returns the next unlocked, incomplete encounter in ascending
 * stage & encounter order, or `CAMPAIGN_COMPLETED` once all encounters are cleared.
 */
export function getNextRecommendedEncounter(
  campaign: CampaignDefinition,
  progress?: CampaignProgressRecord | null
): NextEncounterRecommendation {
  return evaluateCampaignProgress(campaign, progress).recommended;
}

/**
 * Computes the monotonic progression and reward outcome of winning `encounterId`.
 * Replay victories never duplicate already claimed rewards or mark rewards again.
 */
export function computeVictoryOutcome(
  campaign: CampaignDefinition,
  progress: CampaignProgressRecord | null | undefined,
  encounterId: string,
  eligibleCardIds: readonly string[] = []
): VictoryOutcomePlan {
  const orderedStages = getOrderedStages(campaign);
  const { validCompletedEncounterSet, validUnlockedRewardSet, flags } = collectValidSets(
    campaign,
    progress
  );

  let targetStage: StoryStage | undefined;
  let targetEncounter: StoryEncounter | undefined;
  for (const stage of orderedStages) {
    const found = stage.encounters.find((enc) => enc.id === encounterId);
    if (found) {
      targetStage = stage;
      targetEncounter = found;
      break;
    }
  }

  if (!targetStage || !targetEncounter) {
    throw new Error(`Encounter "${encounterId}" not found in campaign "${campaign.id}".`);
  }

  const isRandom = isRandomProgressionCampaign(progress);
  const rp = isRandom ? progress!.randomProgression! : null;
  const isReplay =
    validCompletedEncounterSet.has(encounterId) ||
    Boolean(rp && rp.claimedRewardEncounterIds.includes(encounterId));
  const nextCompletedEncounters = new Set(validCompletedEncounterSet);
  nextCompletedEncounters.add(encounterId);

  const stageNowComplete = isStageFinishedByEncounters(targetStage, nextCompletedEncounters);
  const nextCompletedStages = new Set<string>();
  for (const stage of orderedStages) {
    if (isStageFinishedByEncounters(stage, nextCompletedEncounters)) {
      nextCompletedStages.add(stage.id);
    }
  }

  const candidateRewardIds: string[] = [];
  for (const reward of targetEncounter.rewards ?? []) {
    if (isRandom && reward.type === 'CARD_UNLOCK') continue;
    candidateRewardIds.push(reward.id);
  }
  if (stageNowComplete) {
    for (const reward of targetStage.rewards ?? []) {
      if (isRandom && reward.type === 'CARD_UNLOCK') continue;
      candidateRewardIds.push(reward.id);
    }
  }

  const allCampaignCleared = isCampaignClearedByStages(orderedStages, nextCompletedStages);
  if (allCampaignCleared) {
    for (const reward of campaign.completionRewards ?? []) {
      if (isRandom && reward.type === 'CARD_UNLOCK') continue;
      candidateRewardIds.push(reward.id);
    }
  }

  const newlyClaimedRewardIds: string[] = [];
  const seenNew = new Set<string>();
  for (const rewardId of candidateRewardIds) {
    if (!validUnlockedRewardSet.has(rewardId) && !seenNew.has(rewardId)) {
      seenNew.add(rewardId);
      newlyClaimedRewardIds.push(rewardId);
    }
  }

  const prevUnlockedCardSet = new Set(
    resolveUnlockedStoryCardIds(campaign, progress, eligibleCardIds)
  );
  const candidateCardIds: string[] = [];
  if (isRandom && rp) {
    if (!isReplay) {
      const batch = rp.encounterRewardBatches[encounterId] ?? [];
      candidateCardIds.push(...batch);
      if (allCampaignCleared) {
        candidateCardIds.push(...rp.eligibleCardIds, ...eligibleCardIds);
      }
    }
  } else {
    const collectRewardCards = (rewards?: StoryReward[]) => {
      for (const r of rewards ?? []) {
        if (r.type === 'CARD_UNLOCK' && seenNew.has(r.id)) {
          candidateCardIds.push(...r.cardIds);
        }
      }
    };
    collectRewardCards(targetEncounter.rewards);
    if (stageNowComplete) collectRewardCards(targetStage.rewards);
    if (allCampaignCleared) {
      collectRewardCards(campaign.completionRewards);
      if (campaign.deckPolicy.fullUnlockOnCompletion) {
        candidateCardIds.push(...eligibleCardIds);
      }
    }
  }
  const newlyUnlockedCardIds: string[] = [];
  const seenNewCards = new Set<string>();
  for (const cid of candidateCardIds) {
    if (!prevUnlockedCardSet.has(cid) && !seenNewCards.has(cid)) {
      seenNewCards.add(cid);
      newlyUnlockedCardIds.push(cid);
    }
  }

  const prevEval = evaluateCampaignProgress(campaign, progress);
  const prevUnlockedStageSet = new Set(
    prevEval.stages.filter((s) => s.isUnlocked).map((s) => s.stageId)
  );

  let unlocksNextStageId: string | undefined;
  for (const stage of orderedStages) {
    if (!prevUnlockedStageSet.has(stage.id)) {
      const check = evaluateStageUnlock(campaign, stage, nextCompletedStages, flags);
      if (check.unlocked) {
        unlocksNextStageId = stage.id;
        break;
      }
    }
  }

  return {
    encounterId,
    stageId: targetStage.id,
    isReplay,
    completedStageId: stageNowComplete ? targetStage.id : undefined,
    newlyClaimedRewardIds,
    newlyUnlockedCardIds,
    unlocksNextStageId,
    completesCampaign: allCampaignCleared,
  };
}
