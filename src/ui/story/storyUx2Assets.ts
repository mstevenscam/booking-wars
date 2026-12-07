/**
 * BOOKING WARS — Story Mode UX 2.0 Asset & Atmosphere Resolver
 *
 * Maps the canonical "Fall of the Booking Centre" campaign characters,
 * stages, and signature encounters to the approved UX 2.0 illustrated
 * assets under `/assets/story/ux2/` while preserving:
 * - Matt (`matt-supervisor`) on `/assets/story/matt_default.png`
 * - The 5 unrepresented character IDs on their existing SVGs
 * - All external/alternate campaigns with zero UX 2.0 asset leakage
 */

import type { StoryCharacter, StoryEncounter } from './schema';
import type { ResolvedPortrait } from './storyAssetResolver';
import { resolveCharacterPortrait } from './storyAssetResolver';
import type { CampaignProgressEvaluation } from './storyProgression';
import { resolvePublicAssetUrl } from '../utils/publicAssetUrl';

export const STORY_UX2_CAMPAIGN_ID = 'fall-of-the-booking-centre';

export const STORY_UX2_ENVIRONMENTS = {
  bookingCentreHero: '/assets/story/ux2/env_booking_centre.jpg',
  semesterJourneyMap: '/assets/story/ux2/map_semester_journey.jpg',
  bossEncounterEva: '/assets/story/ux2/boss_encounter_eva.jpg',
  encounterEquipmentEmergencyArt: '/assets/story/ux2/encounter_equipment_emergency_art.jpg',
} as const;

export const STORY_UX2_PORTRAIT_OVERRIDES: Readonly<Record<string, string>> = {
  'first-year-student': '/assets/story/ux2/portraits/first_year_student.jpg',
  'ignite-rep': '/assets/story/ux2/portraits/ignite_rep.jpg',
  'security-guard': '/assets/story/ux2/portraits/security_guard.jpg',
  'senior-work-study': '/assets/story/ux2/portraits/senior_work_study.jpg',
  'megan-naylor': '/assets/story/ux2/portraits/megan_naylor.jpg',
  'michael-gilman': '/assets/story/ux2/portraits/michael_gilman.jpg',
  'susan-murry': '/assets/story/ux2/portraits/susan_murry.jpg',
  'garret-kerr': '/assets/story/ux2/portraits/garret_kerr.jpg',
  'vicky-kao': '/assets/story/ux2/portraits/vicky_kao.jpg',
  'parking-enforcement': '/assets/story/ux2/portraits/parking_enforcement.jpg',
  'thesis-student': '/assets/story/ux2/portraits/thesis_student.jpg',
  'eva-producer': '/assets/story/ux2/portraits/eva_producer.jpg',
  'jeff-winch': '/assets/story/ux2/portraits/jeff_winch.jpg',
} as const;

export interface StoryUx2MapNodeMeta {
  stageId: string;
  xPercent: number;
  yPercent: number;
  shortLabel: string;
  zoneLabel: string;
}

export const STORY_UX2_STAGE_MAP_NODES: readonly StoryUx2MapNodeMeta[] = [
  {
    stageId: 'stage-01-first-shift',
    xPercent: 22,
    yPercent: 78,
    shortLabel: 'Booking Counter',
    zoneLabel: 'Window 1',
  },
  {
    stageId: 'stage-02-work-study-revolt',
    xPercent: 39,
    yPercent: 64,
    shortLabel: 'Gear Cage',
    zoneLabel: 'Intake Bay',
  },
  {
    stageId: 'stage-03-silent-systems',
    xPercent: 18,
    yPercent: 43,
    shortLabel: 'Folly Room',
    zoneLabel: 'Audio Bench',
  },
  {
    stageId: 'stage-04-iron-decree',
    xPercent: 51,
    yPercent: 46,
    shortLabel: 'Manager Office',
    zoneLabel: 'Main Desk',
  },
  {
    stageId: 'stage-05-chaos-division',
    xPercent: 72,
    yPercent: 66,
    shortLabel: 'Soundstage A',
    zoneLabel: 'Studio Floor',
  },
  {
    stageId: 'stage-06-war-of-departments',
    xPercent: 35,
    yPercent: 25,
    shortLabel: 'Loading Dock',
    zoneLabel: 'Winter Curb',
  },
  {
    stageId: 'stage-07-final-audit',
    xPercent: 82,
    yPercent: 30,
    shortLabel: 'Screening Room',
    zoneLabel: 'Shorts Screening',
  },
  {
    stageId: 'stage-08-battle-for-booking-centre',
    xPercent: 60,
    yPercent: 12,
    shortLabel: 'Exam Hall',
    zoneLabel: 'Final Clearance',
  },
] as const;

export interface BookingCentreAtmosphere {
  phaseKey: 'EARLY_SHIFT' | 'MIDTERM_RUSH' | 'SCREENING_CRUNCH' | 'CLEARANCE_TRIUMPH';
  statusLabel: string;
  shiftBadge: string;
  overlayGradient: string;
  badgeClassName: string;
}

export interface EncounterFeatureArt {
  src: string;
  alt: string;
  variant: 'EVA_BOSS' | 'EQUIPMENT_EMERGENCY';
}

export function isUx2IllustratedCampaign(campaignId: string): boolean {
  return campaignId === STORY_UX2_CAMPAIGN_ID;
}

/**
 * Resolves a character portrait with UX 2.0 illustrated busts applied cleanly
 * for the canonical Booking Centre campaign while preserving Matt (`matt_default.png`),
 * the 5 unrepresented SVGs, and all alternate campaigns untouched.
 */
export function resolveStoryUx2Portrait(
  campaignId: string,
  character: StoryCharacter,
  expression = 'default'
): ResolvedPortrait {
  const base = resolveCharacterPortrait(character, expression);
  if (!isUx2IllustratedCampaign(campaignId)) {
    return base;
  }
  const ux2Src = STORY_UX2_PORTRAIT_OVERRIDES[character.id];
  if (!ux2Src) {
    return base;
  }
  return {
    ...base,
    src: resolvePublicAssetUrl(ux2Src),
  };
}

/**
 * Computes environmental atmosphere tokens for the Living Booking Centre hero
 * driven directly by verified campaign progression.
 */
export function resolveBookingCentreAtmosphere(
  evaluation: Pick<CampaignProgressEvaluation, 'completedStageCount' | 'isCampaignCompleted'>
): BookingCentreAtmosphere {
  if (evaluation.isCampaignCompleted) {
    return {
      phaseKey: 'CLEARANCE_TRIUMPH',
      statusLabel: 'Semester Cleared · Final Sign-Off Complete',
      shiftBadge: 'Final Clearance · Signed',
      overlayGradient:
        'linear-gradient(105deg, rgba(8, 12, 20, 0.92) 0%, rgba(11, 16, 26, 0.72) 52%, rgba(20, 32, 24, 0.45) 100%)',
      badgeClassName: 'border-emerald-400/55 bg-emerald-950/65 text-emerald-200',
    };
  }
  if (evaluation.completedStageCount >= 6) {
    return {
      phaseKey: 'SCREENING_CRUNCH',
      statusLabel: 'Shorts Screening Week · Peak Desk Volume',
      shiftBadge: 'Shift 7–8 · Screening Crunch',
      overlayGradient:
        'linear-gradient(105deg, rgba(10, 12, 20, 0.94) 0%, rgba(20, 14, 22, 0.78) 52%, rgba(36, 18, 22, 0.48) 100%)',
      badgeClassName: 'border-rose-400/55 bg-rose-950/65 text-rose-200',
    };
  }
  if (evaluation.completedStageCount >= 3) {
    return {
      phaseKey: 'MIDTERM_RUSH',
      statusLabel: 'Midterm Production Wave · Studios Running Hot',
      shiftBadge: 'Shift 4–6 · Midterm Rush',
      overlayGradient:
        'linear-gradient(105deg, rgba(9, 13, 22, 0.93) 0%, rgba(16, 20, 30, 0.76) 52%, rgba(36, 26, 16, 0.44) 100%)',
      badgeClassName: 'border-amber-400/55 bg-amber-950/65 text-amber-200',
    };
  }
  return {
    phaseKey: 'EARLY_SHIFT',
    statusLabel: 'Opening Semester Shift · Counter Live',
    shiftBadge: 'Shift 1–3 · Opening Desk',
    overlayGradient:
      'linear-gradient(105deg, rgba(8, 11, 19, 0.93) 0%, rgba(13, 18, 29, 0.74) 52%, rgba(22, 28, 38, 0.42) 100%)',
    badgeClassName: 'border-[#d4af37]/55 bg-[#19150b]/75 text-[#f3d678]',
  };
}

/**
 * Returns approved bespoke encounter illustration when available for an encounter.
 */
export function resolveEncounterFeatureArt(
  campaignId: string,
  encounter: Pick<StoryEncounter, 'id'>
): EncounterFeatureArt | null {
  if (!isUx2IllustratedCampaign(campaignId)) {
    return null;
  }
  if (encounter.id === 's7-e3-boss-auditor') {
    return {
      src: resolvePublicAssetUrl(STORY_UX2_ENVIRONMENTS.bossEncounterEva),
      alt: 'Eva surrounded by phones, clipboards, and Shorts Screening stage lights',
      variant: 'EVA_BOSS',
    };
  }
  if (encounter.id === 's1-e1-unusual-welcome') {
    return {
      src: resolvePublicAssetUrl(STORY_UX2_ENVIRONMENTS.encounterEquipmentEmergencyArt),
      alt: 'First-Year Student hurrying to the Booking Centre counter with unsigned paperwork',
      variant: 'EQUIPMENT_EMERGENCY',
    };
  }
  return null;
}
