import React from 'react';
import { CheckCircle2, Compass, Crown, Lock, MapPin } from 'lucide-react';
import type { CampaignDefinition, StoryStage } from '../schema';
import type { CampaignProgressEvaluation, StoryStageProgressState } from '../storyProgression';
import {
  STORY_UX2_ENVIRONMENTS,
  STORY_UX2_STAGE_MAP_NODES,
  isUx2IllustratedCampaign,
} from '../storyUx2Assets';
import { resolvePublicAssetUrl } from '../../utils/publicAssetUrl';

export interface SemesterJourneyMapProps {
  campaign: CampaignDefinition;
  evaluation: CampaignProgressEvaluation;
  selectedStageId: string | null;
  onSelectStage: (stage: StoryStage) => void;
}

/**
 * Interactive Eight-Stage Campus Diorama ("The Semester Journey").
 * Renders the approved cutaway map with live stage markers and an SVG
 * golden route trail wired strictly to `CampaignProgressEvaluation`.
 */
export const SemesterJourneyMap: React.FC<SemesterJourneyMapProps> = ({
  campaign,
  evaluation,
  selectedStageId,
  onSelectStage,
}) => {
  if (!isUx2IllustratedCampaign(campaign.id)) {
    return null;
  }

  const orderedStages = [...campaign.stages].sort((a, b) => a.order - b.order);
  const progById = new Map<string, StoryStageProgressState>(
    evaluation.stages.map((s) => [s.stageId, s])
  );
  const metaById = new Map(STORY_UX2_STAGE_MAP_NODES.map((m) => [m.stageId, m]));

  const nodes = orderedStages
    .map((stage) => {
      const progress = progById.get(stage.id);
      const meta = metaById.get(stage.id);
      if (!progress || !meta) return null;
      return { stage, progress, meta };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  if (nodes.length === 0) {
    return null;
  }

  return (
    <section
      data-testid="story-semester-journey-map"
      aria-label="Semester Journey Campus Map"
      className="story-ux2-map-frame rounded-2xl p-3.5 sm:p-4 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <div className="flex items-center gap-2">
          <Compass className="w-4 h-4 text-[#d4af37]" aria-hidden="true" />
          <h2 className="story-serif-title text-sm sm:text-base font-bold text-[#f3efe6]">
            The Semester Journey
          </h2>
          <span className="hidden md:inline text-xs text-slate-400">
            · Select any room on the campus map to inspect its encounters
          </span>
        </div>

        <div className="flex items-center gap-3 text-[10px] font-bold uppercase tracking-wider text-slate-300">
          <span className="inline-flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-emerald-400" aria-hidden="true" />
            Cleared
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-[#f0d87e]" aria-hidden="true" />
            Active
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-slate-500" aria-hidden="true" />
            Locked
          </span>
        </div>
      </div>

      {/* Desktop / Tablet Interactive Isometric Diorama Canvas (strict 16:9 aspect preservation) */}
      <div className="hidden sm:block relative rounded-xl overflow-hidden border border-[#d4af37]/30 bg-[#080c14] aspect-[16/9] w-full max-w-[820px] mx-auto">
        <img
          src={resolvePublicAssetUrl(STORY_UX2_ENVIRONMENTS.semesterJourneyMap)}
          alt="Connected eight-stage cutaway map of the Booking Centre, studios, loading dock, and screening hall"
          className="w-full h-full object-fill select-none pointer-events-none"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#070a0f]/55 via-transparent to-[#070a0f]/25 pointer-events-none"
        />

        {/* SVG Progression Path Overlay connecting Stages 1 -> 8 */}
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          aria-hidden="true"
          className="absolute inset-0 w-full h-full pointer-events-none"
        >
          {nodes.slice(0, -1).map((curr, idx) => {
            const next = nodes[idx + 1];
            const segmentLit = curr.progress.isCompleted || next.progress.isUnlocked;
            return (
              <line
                key={`${curr.stage.id}-${next.stage.id}`}
                x1={curr.meta.xPercent}
                y1={curr.meta.yPercent}
                x2={next.meta.xPercent}
                y2={next.meta.yPercent}
                stroke={segmentLit ? 'rgba(231, 200, 110, 0.72)' : 'rgba(148, 163, 184, 0.32)'}
                strokeWidth={segmentLit ? '0.65' : '0.45'}
                strokeDasharray={segmentLit ? undefined : '1.4 1.2'}
              />
            );
          })}
        </svg>

        {/* Positioned Stage Pins */}
        {nodes.map(({ stage, progress, meta }) => {
          const isCurrent = progress.status === 'CURRENT';
          const isCompleted = progress.isCompleted;
          const isLocked = !progress.isUnlocked || progress.status === 'LOCKED';
          const isSelected = selectedStageId === stage.id;
          const isFinalStage = stage.order === orderedStages.length;

          return (
            <button
              key={stage.id}
              type="button"
              onClick={() => onSelectStage(stage)}
              data-testid={`story-map-node-${stage.id}`}
              data-status={progress.status}
              aria-pressed={isSelected}
              aria-label={`Stage ${stage.order}: ${stage.title} (${meta.shortLabel}) — ${progress.status}`}
              style={{
                left: `${meta.xPercent}%`,
                top: `${meta.yPercent}%`,
              }}
              className="story-ux2-map-node group absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-1 cursor-pointer rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#f2d488]"
            >
              <span
                className={[
                  'w-8 h-8 rounded-full border-2 flex items-center justify-center text-xs font-black shadow-[0_4px_14px_rgba(0,0,0,0.85)] transition-transform duration-150 motion-reduce:transition-none group-hover:scale-110',
                  isSelected ? 'ring-2 ring-white/80 ring-offset-1 ring-offset-[#080c14]' : '',
                  isCurrent
                    ? 'bg-[#e5c158] border-[#fef08a] text-[#171003] story-next-beacon'
                    : isCompleted
                      ? 'bg-emerald-900/95 border-emerald-300 text-emerald-100'
                      : isLocked
                        ? 'bg-[#101520]/90 border-slate-500/80 text-slate-300'
                        : 'bg-[#132238]/95 border-cyan-300 text-cyan-100',
                ].join(' ')}
              >
                {isCompleted ? (
                  <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                ) : isLocked ? (
                  <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                ) : isFinalStage ? (
                  <Crown className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  stage.order
                )}
              </span>

              <span
                className={[
                  'px-2 py-0.5 rounded-md border text-[10px] font-bold tracking-wide whitespace-nowrap shadow-md',
                  isSelected
                    ? 'bg-[#1a150a]/95 border-[#e7c86e] text-[#fef08a]'
                    : isCurrent
                      ? 'bg-[#16130b]/95 border-[#d4af37]/80 text-[#f3d678]'
                      : isCompleted
                        ? 'bg-[#091815]/92 border-emerald-500/45 text-emerald-200'
                        : isLocked
                          ? 'bg-[#0b0f17]/88 border-white/15 text-slate-300'
                          : 'bg-[#0c1624]/92 border-cyan-400/55 text-cyan-100',
                ].join(' ')}
              >
                {stage.order}. {meta.shortLabel}
              </span>
            </button>
          );
        })}
      </div>

      {/* Compact Horizontal Stage Route Strip for Narrow Viewports */}
      <div className="sm:hidden flex items-center gap-2 overflow-x-auto pb-1">
        {nodes.map(({ stage, progress, meta }) => {
          const isCurrent = progress.status === 'CURRENT';
          const isCompleted = progress.isCompleted;
          const isSelected = selectedStageId === stage.id;
          return (
            <button
              key={stage.id}
              type="button"
              onClick={() => onSelectStage(stage)}
              data-testid={`story-map-mobile-node-${stage.id}`}
              data-status={progress.status}
              aria-pressed={isSelected}
              aria-label={`Stage ${stage.order}: ${stage.title} (${meta.shortLabel}) — ${progress.status}`}
              className={[
                'shrink-0 rounded-lg border px-2.5 py-1.5 text-left text-[11px] flex items-center gap-1.5 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f2d488]',
                isSelected
                  ? 'border-[#e7c86e] bg-[#1c170b] text-[#f6efe2]'
                  : isCurrent
                    ? 'border-[#d4af37]/65 bg-[#15120a] text-[#f3d678]'
                    : isCompleted
                      ? 'border-emerald-500/40 bg-emerald-950/30 text-emerald-200'
                      : 'border-white/15 bg-[#101521] text-slate-300',
              ].join(' ')}
            >
              {isCompleted ? (
                <CheckCircle2 className="w-3 h-3 shrink-0 text-emerald-300" aria-hidden="true" />
              ) : (
                <MapPin className="w-3 h-3 shrink-0" aria-hidden="true" />
              )}
              <span className="font-bold">{stage.order}. {meta.shortLabel}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
};
