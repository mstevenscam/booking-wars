import React from 'react';
import { CheckCircle2, ChevronRight, Crown, Lock } from 'lucide-react';
import type { CampaignDefinition, StoryEncounter, StoryStage } from '../schema';
import type { StoryEncounterProgressState, StoryNodeStatus } from '../storyProgression';
import { resolveEncounterFeatureArt, resolveStoryUx2Portrait } from '../storyUx2Assets';
import { StoryPortraitImg } from './StoryPortraitImg';

export interface EncounterCardTileProps {
  campaign: CampaignDefinition;
  stage: StoryStage;
  encounter: StoryEncounter;
  encProg: StoryEncounterProgressState;
  index: number;
  isLastInStage: boolean;
  badgeLabel: string;
  difficultyLabel: string;
  onSelectEncounter: (stage: StoryStage, encounter: StoryEncounter) => void;
}

export function getEncounterStatusBadgeMeta(status: StoryNodeStatus): {
  label: string;
  className: string;
} {
  switch (status) {
    case 'CURRENT':
      return {
        label: 'CURRENT',
        className: 'bg-amber-500/20 text-amber-300 border-amber-400/60',
      };
    case 'AVAILABLE':
      return {
        label: 'AVAILABLE',
        className: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/40',
      };
    case 'COMPLETED':
      return {
        label: 'COMPLETED',
        className: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
      };
    case 'LOCKED':
    default:
      return {
        label: 'LOCKED',
        className: 'bg-slate-800/80 text-slate-400 border-slate-700/80',
      };
  }
}

/**
 * Collectible-card-style Encounter row and bespoke Boss Showcase tile.
 * Preserves all Story Mode `data-testid` / `data-status` / `story-boss-banner` contracts.
 */
export const EncounterCardTile: React.FC<EncounterCardTileProps> = ({
  campaign,
  stage,
  encounter,
  encProg,
  index,
  isLastInStage,
  badgeLabel,
  difficultyLabel,
  onSelectEncounter,
}) => {
  const isLocked = !encProg.isUnlocked || encProg.status === 'LOCKED';
  const isCurrent = encProg.status === 'CURRENT';
  const isCompleted = encProg.status === 'COMPLETED';
  const isBoss = encounter.kind === 'BOSS';
  const opponent = campaign.characters[encounter.opponentCharacterId];
  const portrait = opponent ? resolveStoryUx2Portrait(campaign.id, opponent) : null;
  const featureArt = resolveEncounterFeatureArt(campaign.id, encounter);
  const isEvaBoss = featureArt?.variant === 'EVA_BOSS';

  return (
    <div key={encounter.id} className="relative pl-7">
      {/* Vertical aged-brass spine segment */}
      {!isLastInStage && (
        <span
          aria-hidden="true"
          className="absolute left-[9px] top-7 bottom-[-14px] w-px bg-gradient-to-b from-[#d4af37]/45 via-[#d4af37]/25 to-[#d4af37]/15"
        />
      )}
      {/* Node marker on spine */}
      <span
        aria-hidden="true"
        className={[
          'absolute left-[3px] top-6 w-3.5 h-3.5 rounded-full border flex items-center justify-center z-10',
          isBoss
            ? isLocked
              ? 'bg-[#2a0c12] border-[#d4af37]/45'
              : isEvaBoss
                ? 'bg-[#16333d] border-[#e7c86e] shadow-[0_0_10px_rgba(231,200,110,0.5)]'
                : 'bg-[#7f1d1d] border-[#e7c86e] shadow-[0_0_10px_rgba(212,175,55,0.45)]'
            : isCurrent
              ? 'bg-[#e5c158] border-[#fef08a] story-next-beacon shadow-[0_0_10px_rgba(212,175,55,0.55)]'
              : isCompleted
                ? 'bg-emerald-950 border-emerald-400/70'
                : 'bg-[#0e121b] border-slate-600',
        ].join(' ')}
      />

      <button
        type="button"
        disabled={isLocked}
        onClick={() => {
          if (!isLocked) {
            onSelectEncounter(stage, encounter);
          }
        }}
        data-testid={`story-encounter-btn-${encounter.id}`}
        data-status={encProg.status}
        data-encounter-kind={encounter.kind}
        aria-label={`${encounter.title} — ${badgeLabel}`}
        className={[
          'w-full text-left rounded-xl story-ux2-encounter-card relative overflow-hidden flex items-center justify-between gap-3 transition-all duration-150 motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f2d488]',
          isBoss
            ? isEvaBoss
              ? 'px-4 py-3.5 min-h-[84px] story-boss-banner story-ux2-eva-showcase'
              : 'px-4 py-3.5 min-h-[84px] story-boss-banner'
            : 'px-4 py-3 min-h-[68px] border',
          isLocked
            ? isBoss
              ? 'opacity-65 cursor-not-allowed'
              : 'bg-[#0b0f17]/75 border-white/[0.06] opacity-55 cursor-not-allowed'
            : isCurrent
              ? isBoss
                ? 'cursor-pointer ring-1 ring-[#e7c86e]/75 hover:-translate-y-0.5 shadow-[0_0_24px_rgba(212,175,55,0.2)]'
                : 'bg-[#1a2030] border-[#e7c86e]/75 hover:border-[#f3d678] hover:-translate-y-0.5 shadow-[0_0_22px_rgba(212,175,55,0.18)] cursor-pointer'
              : isCompleted
                ? isBoss
                  ? 'cursor-pointer hover:brightness-110 hover:-translate-y-0.5'
                  : 'bg-[#101521]/90 border-emerald-500/35 hover:border-emerald-400/70 hover:-translate-y-0.5 cursor-pointer'
                : isBoss
                  ? 'cursor-pointer hover:brightness-110 hover:-translate-y-0.5'
                  : 'bg-[#121723] border-white/15 hover:border-[#d4af37]/55 hover:-translate-y-0.5 cursor-pointer',
        ].join(' ')}
      >
        {/* Subtle right-side atmospheric art slice for signature encounters */}
        {featureArt && (
          <img
            src={featureArt.src}
            alt=""
            aria-hidden="true"
            className="hidden sm:block absolute right-0 top-0 bottom-0 w-44 h-full object-cover object-center opacity-22 pointer-events-none [mask-image:linear-gradient(to_left,black,transparent)]"
          />
        )}

        <div className="relative z-10 flex items-center gap-3 min-w-0">
          {portrait && opponent && (
            <StoryPortraitImg
              portrait={portrait}
              alt={`${opponent.name} portrait`}
              className={[
                'rounded-lg shrink-0 shadow-md',
                isBoss
                  ? 'w-12 h-14 border border-[#e7c86e]/75 text-xs'
                  : 'w-11 h-12 border border-[#d4af37]/30 text-xs',
              ].join(' ')}
            />
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              {isBoss ? (
                <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-[0.14em] text-[#e7c86e]">
                  <Crown className="w-3 h-3" aria-hidden="true" />
                  <span>{isEvaBoss ? 'Shorts Screening Boss' : 'Boss'}</span>
                </span>
              ) : (
                <span className="text-[11px] font-semibold text-[#c8a84b]">{index + 1}.</span>
              )}
              <span
                className={[
                  'truncate',
                  isBoss
                    ? 'story-serif-title text-base font-bold text-[#f6efe2]'
                    : 'text-sm font-semibold text-[#f3efe6]',
                ].join(' ')}
              >
                {encounter.title}
              </span>
            </div>

            <div className="text-xs text-slate-300/90 truncate mt-0.5">
              {opponent ? opponent.name : 'Unknown Challenger'}
              <span className="mx-1.5 text-slate-600">·</span>
              <span>{difficultyLabel}</span>
              {isLocked && encProg.lockReason && (
                <>
                  <span className="mx-1.5 text-slate-600 hidden sm:inline">·</span>
                  <span className="hidden sm:inline text-slate-500">{encProg.lockReason}</span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="relative z-10 flex items-center gap-2 shrink-0">
          {isCurrent ? (
            <span className="px-2.5 py-1 rounded-md bg-[#d4af37]/25 border border-[#e7c86e]/75 text-[#fef08a] text-[10px] font-black uppercase tracking-wider shadow-sm">
              {isBoss ? 'Challenge' : 'Next Up'}
            </span>
          ) : isCompleted ? (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-950/75 border border-emerald-500/40 text-[10.5px] font-bold text-emerald-300">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
              <span>Cleared · Replay</span>
            </span>
          ) : isLocked ? (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-900/80 border border-slate-700/70 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
              <Lock className="w-3 h-3 text-slate-500" aria-hidden="true" />
              <span className="hidden sm:inline">Locked</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#1a150b]/80 border border-[#d4af37]/40 text-xs font-semibold text-[#e7c86e]">
              <span>Play</span>
              <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
            </span>
          )}
        </div>
      </button>
    </div>
  );
};
