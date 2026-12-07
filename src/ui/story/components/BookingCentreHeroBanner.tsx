import React from 'react';
import { Crown, Info, Play, Sparkles } from 'lucide-react';
import type { CampaignDefinition, StoryCharacter, StoryEncounter, StoryStage } from '../schema';
import type { ResolvedPortrait } from '../storyAssetResolver';
import type { CampaignProgressEvaluation } from '../storyProgression';
import {
  STORY_UX2_ENVIRONMENTS,
  isUx2IllustratedCampaign,
  resolveBookingCentreAtmosphere,
  resolveEncounterFeatureArt,
  resolveStoryUx2Portrait,
} from '../storyUx2Assets';
import { StoryPortraitImg } from './StoryPortraitImg';
import { resolvePublicAssetUrl } from '../../utils/publicAssetUrl';

export interface BookingCentreHeroBannerProps {
  campaign: CampaignDefinition;
  evaluation: CampaignProgressEvaluation;
  recommendedTarget: { stage: StoryStage; encounter: StoryEncounter } | null;
  recommendedOpponent?: StoryCharacter;
  recommendedOpponentPortrait: ResolvedPortrait | null;
  guideCharacter: StoryCharacter | null;
  guidePortrait: ResolvedPortrait | null;
  guideCheckInQuote: string | null;
  isSynopsisOpen: boolean;
  onToggleSynopsis: () => void;
  onContinueCampaign: () => void;
  formatActDisplayTitle: (actLabel?: string, actTitles?: Record<string, string>) => string;
  formatDifficultyLabel: (difficulty: StoryEncounter['difficulty']) => string;
}

/**
 * Story Home Hero — "The Living Booking Centre".
 * Integrates the illustrated Booking Centre hero backdrop (`env_booking_centre.jpg`)
 * with progressive semester atmosphere, the single primary Continue CTA spotlight card,
 * and the optional Guide Check-In companion strip for canonical campaigns.
 */
export const BookingCentreHeroBanner: React.FC<BookingCentreHeroBannerProps> = ({
  campaign,
  evaluation,
  recommendedTarget,
  recommendedOpponent,
  recommendedOpponentPortrait,
  guideCharacter,
  guidePortrait,
  guideCheckInQuote,
  isSynopsisOpen,
  onToggleSynopsis,
  onContinueCampaign,
  formatActDisplayTitle,
  formatDifficultyLabel,
}) => {
  const isIllustrated = isUx2IllustratedCampaign(campaign.id);
  const atmosphere = resolveBookingCentreAtmosphere(evaluation);
  const featureArt =
    recommendedTarget && isIllustrated
      ? resolveEncounterFeatureArt(campaign.id, recommendedTarget.encounter)
      : null;

  const isBossSpotlight = recommendedTarget?.encounter.kind === 'BOSS';
  const spotlightPortrait =
    recommendedOpponent && recommendedOpponentPortrait
      ? resolveStoryUx2Portrait(campaign.id, recommendedOpponent)
      : null;

  return (
    <section
      data-testid={isIllustrated ? 'story-living-booking-centre-hero' : 'story-campaign-hero'}
      data-atmosphere-phase={atmosphere.phaseKey}
      className={[
        'rounded-2xl relative overflow-hidden',
        isIllustrated
          ? 'story-ux2-hero'
          : 'story-spotlight-surface',
      ].join(' ')}
    >
      {/* Approved Illustrated Environment Backdrop (Booking Centre campaign only) */}
      {isIllustrated && (
        <>
          <img
            src={resolvePublicAssetUrl(STORY_UX2_ENVIRONMENTS.bookingCentreHero)}
            alt="The HAMS Booking Centre desk illuminated by warm amber lamps and dual monitors"
            className="absolute inset-0 w-full h-full object-cover object-[center_45%] pointer-events-none select-none"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none"
            style={{ backgroundImage: atmosphere.overlayGradient }}
          />
          <div
            aria-hidden="true"
            className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#070a0f]/90 to-transparent pointer-events-none"
          />
        </>
      )}

      {/* Outer aged-brass corner ticks */}
      <span aria-hidden="true" className="pointer-events-none absolute top-3 left-3 w-3.5 h-3.5 border-t border-l border-[#d4af37]/55 z-10" />
      <span aria-hidden="true" className="pointer-events-none absolute top-3 right-3 w-3.5 h-3.5 border-t border-r border-[#d4af37]/55 z-10" />
      <span aria-hidden="true" className="pointer-events-none absolute bottom-3 left-3 w-3.5 h-3.5 border-b border-l border-[#d4af37]/55 z-10" />
      <span aria-hidden="true" className="pointer-events-none absolute bottom-3 right-3 w-3.5 h-3.5 border-b border-r border-[#d4af37]/55 z-10" />

      <div className="relative z-10 p-5 sm:p-6 lg:p-7 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        {/* LEFT COLUMN: Living Booking Centre Title, Shift Atmosphere, Progress & Guide Desk Log */}
        <div className="lg:col-span-7 space-y-4 min-w-0">
          <div className="space-y-2">
            {isIllustrated && (
              <div className="flex flex-wrap items-center gap-2">
                <span
                  data-testid="story-atmosphere-badge"
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10px] font-black uppercase tracking-[0.14em] ${atmosphere.badgeClassName}`}
                >
                  <Sparkles className="w-3 h-3 shrink-0" aria-hidden="true" />
                  <span>{atmosphere.shiftBadge}</span>
                </span>
                <span className="text-[11px] font-medium text-amber-100/80">
                  {atmosphere.statusLabel}
                </span>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="story-serif-title text-2xl sm:text-3xl lg:text-[32px] font-bold text-[#f6f1e6] tracking-wide leading-tight drop-shadow-[0_2px_10px_rgba(0,0,0,0.85)]">
                {campaign.title}
              </h1>
              <button
                type="button"
                onClick={onToggleSynopsis}
                aria-expanded={isSynopsisOpen}
                data-testid="story-intel-toggle"
                className="inline-flex items-center gap-1 rounded-md border border-[#d4af37]/35 bg-[#0d121c]/80 hover:border-[#e7c86e]/70 px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:text-[#f3efe6] transition-colors cursor-pointer"
              >
                <Info className="w-3 h-3 text-[#d4af37]" aria-hidden="true" />
                <span>Story Intel</span>
              </button>
            </div>

            {campaign.subtitle && (
              <p className="text-xs sm:text-sm text-slate-200/90 drop-shadow-[0_1px_6px_rgba(0,0,0,0.8)]">
                {campaign.subtitle}
              </p>
            )}
          </div>

          {isSynopsisOpen && (
            <div
              data-testid="story-intel-panel"
              className="rounded-xl border border-[#d4af37]/30 bg-[#0b1019]/90 px-4 py-3 text-xs sm:text-sm text-slate-200 leading-relaxed"
            >
              {campaign.synopsis}
            </div>
          )}

          {/* Campaign Progress Meter */}
          <div className="rounded-xl border border-white/10 bg-[#0a0e17]/75 px-4 py-3 space-y-2 max-w-xl">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-[#e7c86e] tabular-nums">
                {evaluation.completedEncounterCount} / {evaluation.totalEncounterCount} Encounters
              </span>
              <span className="text-slate-300 tabular-nums">
                {evaluation.completedStageCount} / {evaluation.totalStageCount} Stages Cleared · {evaluation.completionPercent}%
              </span>
            </div>
            <div
              className="w-full h-2.5 rounded-full bg-slate-950/90 border border-white/15 overflow-hidden"
              role="progressbar"
              aria-label="Campaign progress"
              aria-valuenow={evaluation.completionPercent}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div
                className="h-full bg-gradient-to-r from-[#8c7228] via-[#d4af37] to-[#f0d87e] transition-[width] duration-300"
                style={{ width: `${evaluation.completionPercent}%` }}
              />
            </div>
          </div>

          {/* Guide Check-In Strip (strictly data-driven; omitted cleanly on no-guide campaigns) */}
          {guideCharacter && guidePortrait && guideCheckInQuote && (
            <div
              data-testid="story-guide-checkin-banner"
              className="rounded-xl border border-purple-400/35 bg-[#0c101b]/82 px-3.5 py-3 flex items-start gap-3.5 max-w-xl"
            >
              <StoryPortraitImg
                portrait={guidePortrait}
                alt={`${guideCharacter.name} portrait`}
                className="w-14 h-14 sm:w-16 sm:h-16 rounded-full border-2 border-[#d4af37]/70 shadow-lg text-sm"
              />
              <div className="min-w-0 flex-1 space-y-1">
                <div className="text-[10px] font-black uppercase tracking-[0.14em] text-purple-200">
                  {guideCharacter.name}
                  {guideCharacter.title ? ` · ${guideCharacter.title}` : ''}
                </div>
                <p className="text-xs sm:text-[13px] text-[#efe8d9] italic leading-relaxed">
                  &ldquo;{guideCheckInQuote}&rdquo;
                </p>
              </div>
            </div>
          )}
        </div>

        {/* RIGHT COLUMN: Framed TCG Next Objective Spotlight Card (Single Primary CTA) */}
        <div className="lg:col-span-5">
          <div className="story-ux2-brass-card rounded-2xl p-5 relative overflow-hidden">
            {recommendedTarget ? (
              <div className="space-y-3.5 text-center">
                <div className="text-[10px] font-black uppercase tracking-[0.16em] text-[#d4af37]">
                  {formatActDisplayTitle(recommendedTarget.stage.actLabel, campaign.actTitles)} · Stage {recommendedTarget.stage.order} · Next Shift
                </div>

                {featureArt ? (
                  <div className="rounded-xl overflow-hidden border border-[#d4af37]/50 bg-[#080b12] relative aspect-[16/9] max-h-36 mx-auto">
                    <img
                      src={featureArt.src}
                      alt={featureArt.alt}
                      className="w-full h-full object-cover object-center"
                    />
                    {spotlightPortrait && recommendedOpponent && (
                      <StoryPortraitImg
                        portrait={spotlightPortrait}
                        alt={`${recommendedOpponent.name} portrait`}
                        className="absolute bottom-2 left-2 w-11 h-11 rounded-lg border-2 border-[#e7c86e]/80 shadow-lg text-xs"
                      />
                    )}
                  </div>
                ) : (
                  recommendedOpponent &&
                  spotlightPortrait && (
                    <div className="flex justify-center">
                      <StoryPortraitImg
                        portrait={spotlightPortrait}
                        alt={`${recommendedOpponent.name} portrait`}
                        className={[
                          'w-20 h-20 rounded-full border-2 shadow-[0_8px_24px_rgba(0,0,0,0.7)] text-lg',
                          isBossSpotlight
                            ? 'border-[#e7c86e] ring-2 ring-rose-700/60'
                            : 'border-[#d4af37]/75',
                        ].join(' ')}
                      />
                    </div>
                  )
                )}

                <div className="space-y-1">
                  {isBossSpotlight && (
                    <div className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-widest text-[#e7c86e]">
                      <Crown className="w-3 h-3" aria-hidden="true" />
                      <span>Stage Boss</span>
                    </div>
                  )}
                  <h2 className="story-serif-title text-xl font-bold text-[#f6efe2]">
                    {recommendedTarget.encounter.title}
                  </h2>
                  <p className="text-xs text-slate-300">
                    {recommendedOpponent ? `vs. ${recommendedOpponent.name}` : recommendedTarget.stage.title}
                    <span className="mx-1.5 text-slate-500">·</span>
                    <span>{formatDifficultyLabel(recommendedTarget.encounter.difficulty)}</span>
                  </p>
                </div>

                <button
                  type="button"
                  onClick={onContinueCampaign}
                  data-testid="story-continue-btn"
                  className="story-gold-cta w-full py-3 px-4 rounded-xl text-xs font-black uppercase tracking-[0.14em] inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-current" aria-hidden="true" />
                  <span>{isBossSpotlight ? 'CHALLENGE BOSS' : 'CONTINUE ADVENTURE'}</span>
                </button>
              </div>
            ) : (
              <div data-testid="story-campaign-complete-banner" className="space-y-4 text-center py-2">
                <div className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-[0.16em] text-emerald-300">
                  <Crown className="w-4 h-4" aria-hidden="true" />
                  <span>Campaign Completed</span>
                </div>
                <div className="space-y-1">
                  <h2 className="story-serif-title text-xl font-bold text-[#f6efe2]">
                    All Mandatory Stages Cleared
                  </h2>
                  <p className="text-xs text-slate-300">
                    Revisit any encounter or replay the campaign finale.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onContinueCampaign}
                  data-testid="story-continue-btn"
                  className="story-gold-cta w-full py-3 px-4 rounded-xl text-xs font-black uppercase tracking-[0.14em] inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-current" aria-hidden="true" />
                  <span>REPLAY FINALE</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
