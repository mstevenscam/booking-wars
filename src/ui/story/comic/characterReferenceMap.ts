/**
 * Animated Comic Story Mode — Canonical Character Visual Reference Map
 *
 * Maps all 19 Story Mode characters (`FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN.characters`)
 * to verified grounded visual assets in `public/assets/story/`, while explicitly
 * marking `recruit-protagonist` as `SILENT_POV` and unillustrated characters as
 * `MISSING_VISUAL_REF` so comic scenes never invent unverified faces.
 */

import type { ComicCharacterInset } from './comicSchema';

export type CharacterVisualStatus = 'VERIFIED' | 'SILENT_POV' | 'MISSING_VISUAL_REF';

export type CharacterVisualSourceKind =
  | 'CANONICAL_PNG_AND_COMIC_PANEL'
  | 'UX2_PORTRAIT_AND_COMIC_PANEL'
  | 'GOOGLE_FLOW_CANONICAL'
  | 'UX2_CANONICAL_PORTRAIT'
  | 'SILENT_POV'
  | 'MISSING_VISUAL_REF';

export interface CharacterVisualReference {
  characterId: string;
  displayName: string;
  status: CharacterVisualStatus;
  sourceKind: CharacterVisualSourceKind;
  /** Verified runtime portrait under `/assets/story/...` (`null` for SILENT_POV / MISSING_VISUAL_REF). */
  primaryPortraitSrc: string | null;
  /** Optional CSS object-position to keep faces framed near upper-center inside spotlight cards. */
  defaultObjectPosition?: string;
  /** Verified full-panel or feature-art appearances under `/assets/story/...`. */
  scenePanelRefs?: readonly string[];
  /** Original Google Flow design revision source path where applicable. */
  designSourceRef?: string;
  notes?: string;
}

export const STORY_CHARACTER_REFERENCE_MAP: Readonly<Record<string, CharacterVisualReference>> = {
  'recruit-protagonist': {
    characterId: 'recruit-protagonist',
    displayName: 'Rookie',
    status: 'SILENT_POV',
    sourceKind: 'SILENT_POV',
    primaryPortraitSrc: null,
    notes: 'First-person implied Rookie POV; never renders a character portrait or speaks voiced audio.',
  },
  'matt-supervisor': {
    characterId: 'matt-supervisor',
    displayName: 'Matt',
    status: 'VERIFIED',
    sourceKind: 'CANONICAL_PNG_AND_COMIC_PANEL',
    primaryPortraitSrc: '/assets/story/matt_default.png',
    defaultObjectPosition: '50% 18%',
    scenePanelRefs: [
      '/assets/story/comic/s2-e1/panel-04-matt-directive.jpg',
      '/assets/story/comic/s2-e1/panel-02-counter-handoff.jpg',
    ],
  },
  'senior-work-study': {
    characterId: 'senior-work-study',
    displayName: 'Senior Work-Study',
    status: 'VERIFIED',
    sourceKind: 'UX2_PORTRAIT_AND_COMIC_PANEL',
    primaryPortraitSrc: '/assets/story/ux2/portraits/senior_work_study.jpg',
    defaultObjectPosition: '50% 20%',
    scenePanelRefs: [
      '/assets/story/comic/s2-e1/panel-03-senior-challenge.jpg',
      '/assets/story/comic/s2-e1/panel-02-counter-handoff.jpg',
    ],
  },
  'vicky-kao': {
    characterId: 'vicky-kao',
    displayName: 'Vicky Kao',
    status: 'VERIFIED',
    sourceKind: 'GOOGLE_FLOW_CANONICAL',
    primaryPortraitSrc: '/assets/story/comic/shared/flow/vicky_kao_flow.jpg',
    defaultObjectPosition: '50% 18%',
    designSourceRef: 'design_assets/story_mode_ux2_concepts/revisions/vicky_kao_revised_flow.jpg',
  },
  'eva-producer': {
    characterId: 'eva-producer',
    displayName: 'Eva',
    status: 'VERIFIED',
    sourceKind: 'GOOGLE_FLOW_CANONICAL',
    primaryPortraitSrc: '/assets/story/comic/shared/flow/eva_producer_flow.jpg',
    defaultObjectPosition: '50% 18%',
    scenePanelRefs: ['/assets/story/ux2/boss_encounter_eva.jpg'],
    designSourceRef: 'design_assets/story_mode_ux2_concepts/revisions/eva_portrait_revised_flow.jpg',
  },
  'jeff-winch': {
    characterId: 'jeff-winch',
    displayName: 'Jeff Winch',
    status: 'VERIFIED',
    sourceKind: 'GOOGLE_FLOW_CANONICAL',
    primaryPortraitSrc: '/assets/story/comic/shared/flow/jeff_winch_flow.jpg',
    defaultObjectPosition: '50% 18%',
    designSourceRef: 'design_assets/story_mode_ux2_concepts/revisions/jeff_winch_revised_flow_v2.jpg',
  },
  'first-year-student': {
    characterId: 'first-year-student',
    displayName: 'First-Year Student',
    status: 'VERIFIED',
    sourceKind: 'UX2_CANONICAL_PORTRAIT',
    primaryPortraitSrc: '/assets/story/ux2/portraits/first_year_student.jpg',
    defaultObjectPosition: '50% 20%',
    scenePanelRefs: ['/assets/story/ux2/encounter_equipment_emergency_art.jpg'],
  },
  'ignite-rep': {
    characterId: 'ignite-rep',
    displayName: 'Ignite',
    status: 'VERIFIED',
    sourceKind: 'UX2_CANONICAL_PORTRAIT',
    primaryPortraitSrc: '/assets/story/ux2/portraits/ignite_rep.jpg',
    defaultObjectPosition: '50% 20%',
  },
  'security-guard': {
    characterId: 'security-guard',
    displayName: 'Security Guard',
    status: 'VERIFIED',
    sourceKind: 'UX2_CANONICAL_PORTRAIT',
    primaryPortraitSrc: '/assets/story/ux2/portraits/security_guard.jpg',
    defaultObjectPosition: '50% 20%',
  },
  'megan-naylor': {
    characterId: 'megan-naylor',
    displayName: 'Megan Naylor',
    status: 'VERIFIED',
    sourceKind: 'UX2_CANONICAL_PORTRAIT',
    primaryPortraitSrc: '/assets/story/ux2/portraits/megan_naylor.jpg',
    defaultObjectPosition: '50% 20%',
  },
  'michael-gilman': {
    characterId: 'michael-gilman',
    displayName: 'Michael Gilman',
    status: 'VERIFIED',
    sourceKind: 'UX2_CANONICAL_PORTRAIT',
    primaryPortraitSrc: '/assets/story/ux2/portraits/michael_gilman.jpg',
    defaultObjectPosition: '50% 20%',
  },
  'susan-murry': {
    characterId: 'susan-murry',
    displayName: 'Susan Murry',
    status: 'VERIFIED',
    sourceKind: 'UX2_CANONICAL_PORTRAIT',
    primaryPortraitSrc: '/assets/story/ux2/portraits/susan_murry.jpg',
    defaultObjectPosition: '50% 20%',
  },
  'garret-kerr': {
    characterId: 'garret-kerr',
    displayName: 'Garret Kerr',
    status: 'VERIFIED',
    sourceKind: 'UX2_CANONICAL_PORTRAIT',
    primaryPortraitSrc: '/assets/story/ux2/portraits/garret_kerr.jpg',
    defaultObjectPosition: '50% 20%',
  },
  'parking-enforcement': {
    characterId: 'parking-enforcement',
    displayName: 'Parking Enforcement',
    status: 'VERIFIED',
    sourceKind: 'UX2_CANONICAL_PORTRAIT',
    primaryPortraitSrc: '/assets/story/ux2/portraits/parking_enforcement.jpg',
    defaultObjectPosition: '50% 20%',
  },
  'thesis-student': {
    characterId: 'thesis-student',
    displayName: 'Fourth-Year Thesis Student',
    status: 'VERIFIED',
    sourceKind: 'UX2_CANONICAL_PORTRAIT',
    primaryPortraitSrc: '/assets/story/ux2/portraits/thesis_student.jpg',
    defaultObjectPosition: '50% 20%',
  },
  'cage-technologist': {
    characterId: 'cage-technologist',
    displayName: 'Cage Technologist',
    status: 'MISSING_VISUAL_REF',
    sourceKind: 'MISSING_VISUAL_REF',
    primaryPortraitSrc: null,
    notes: 'Used in s3-e1-broken-network; staged with environment framing only (no invented face).',
  },
  's5-studio-clash': {
    characterId: 's5-studio-clash',
    displayName: 'Media Comm & Film Prod',
    status: 'MISSING_VISUAL_REF',
    sourceKind: 'MISSING_VISUAL_REF',
    primaryPortraitSrc: null,
    scenePanelRefs: ['/assets/story/comic/shared/prop-studio-overtime-clash.jpg'],
    notes: 'Composite boss encounter wrapper in s5-e3-boss-jester; uses prop-studio-overtime-clash.jpg with zero invented faces.',
  },
  'media-comm-lead': {
    characterId: 'media-comm-lead',
    displayName: 'Media Comm Lead',
    status: 'MISSING_VISUAL_REF',
    sourceKind: 'MISSING_VISUAL_REF',
    primaryPortraitSrc: null,
    scenePanelRefs: ['/assets/story/comic/shared/prop-studio-overtime-clash.jpg'],
    notes: 'Speaker in s5-e3-boss-jester; staged on studio overtime prop showdown plate with no invented portrait.',
  },
  'film-prod-lead': {
    characterId: 'film-prod-lead',
    displayName: 'Film Prod Lead',
    status: 'MISSING_VISUAL_REF',
    sourceKind: 'MISSING_VISUAL_REF',
    primaryPortraitSrc: null,
    scenePanelRefs: ['/assets/story/comic/shared/prop-studio-overtime-clash.jpg'],
    notes: 'Speaker in s5-e3-boss-jester; staged on studio overtime prop showdown plate with no invented portrait.',
  },
};

export function getCharacterVisualReference(characterId: string): CharacterVisualReference | undefined {
  return STORY_CHARACTER_REFERENCE_MAP[characterId];
}

/**
 * Builds a grounded `ComicCharacterInset` only when the character has a verified
 * visual reference. Returns `undefined` for `SILENT_POV` and `MISSING_VISUAL_REF`.
 */
export function buildCharacterInset(
  characterId: string,
  side: 'LEFT' | 'RIGHT',
  labelOverride?: string
): ComicCharacterInset | undefined {
  const ref = STORY_CHARACTER_REFERENCE_MAP[characterId];
  if (!ref || ref.status !== 'VERIFIED' || !ref.primaryPortraitSrc) {
    return undefined;
  }
  return {
    src: ref.primaryPortraitSrc,
    alt: `${ref.displayName} portrait`,
    side,
    objectPosition: ref.defaultObjectPosition ?? '50% 20%',
    label: labelOverride ?? ref.displayName,
  };
}
