/**
 * Animated Comic Story Mode — Full Campaign Rollout Scenes (23 Encounters)
 *
 * Pulls all stage `introSequence` (on encounter 1 of each stage) and encounter
 * `preMatchDialogue` lines directly verbatim from `FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN`
 * (`campaign.ts`), pairs them with grounded campus environments and verified
 * `characterReferenceMap` portraits, and binds audio via `getGeneratedCampaignClip`
 * so `PENDING_QUOTA` clips degrade cleanly to timed captions with zero 404s.
 *
 * Note: `s2-e1-walkout-dawn` remains pinned to `S2_E1_OPENING_COMIC_SCENE`.
 */

import { FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN } from '../campaigns/fall-of-the-booking-centre/campaign';
import type { StoryDialogueLine, StoryEncounter, StoryStage } from '../schema';
import type { ComicBeat, ComicCamera, ComicEntrance, ComicPanel, ComicScene } from './comicSchema';
import { buildCharacterInset } from './characterReferenceMap';
import { getCampaignNarratorText, getGeneratedCampaignClip } from './campaignAudioManifest';

const ENV = {
  bookingCentre: '/assets/story/ux2/env_booking_centre.jpg',
  equipmentEmergency: '/assets/story/ux2/encounter_equipment_emergency_art.jpg',
  evaBoss: '/assets/story/ux2/boss_encounter_eva.jpg',
  chute: '/assets/story/comic/s2-e1/panel-01-establishing-chute.jpg',
  counterHandoff: '/assets/story/comic/s2-e1/panel-02-counter-handoff.jpg',
  seniorPanel: '/assets/story/comic/s2-e1/panel-03-senior-challenge.jpg',
  mattPanel: '/assets/story/comic/s2-e1/panel-04-matt-directive.jpg',
  soundstage: '/assets/story/comic/shared/env-soundstage-overload.jpg',
  deadWeekNight: '/assets/story/comic/shared/env-dead-week-night.jpg',
  loadingDock: '/assets/story/comic/shared/env-loading-dock-van.jpg',
  shortsScreening: '/assets/story/comic/shared/env-shorts-screening.jpg',
  studioClashProp: '/assets/story/comic/shared/prop-studio-overtime-clash.jpg',
} as const;

const CROPPED_PLATES: ReadonlySet<string> = new Set([ENV.soundstage, ENV.studioClashProp]);

const CAM_PUSH_WIDE: ComicCamera = { fromScale: 1.0, toScale: 1.14, fromX: 0, toX: -2, fromY: 0, toY: -2 };
const CAM_PAN_RIGHT_TO_LEFT: ComicCamera = { fromScale: 1.12, toScale: 1.12, fromX: 4, toX: -4, fromY: 0, toY: 0 };
const CAM_CHALLENGE_RIGHT: ComicCamera = { fromScale: 1.04, toScale: 1.15, fromX: 3, toX: -2, fromY: 0, toY: -1 };
const CAM_DIRECTIVE_LEFT: ComicCamera = { fromScale: 1.02, toScale: 1.16, fromX: -2, toX: 2, fromY: 0, toY: -2 };
const CAM_WIDE_PULL: ComicCamera = { fromScale: 1.14, toScale: 1.03, fromX: -2, toX: 1, fromY: -1, toY: 0 };

interface EncounterVisualSpec {
  establishingBg: string;
  introBg?: string;
  introUseFullMattPanel?: boolean;
  challengeBg: string;
  challengeUseFullSeniorPanel?: boolean;
  responseBg: string;
  responseUseFullMattPanel?: boolean;
  /** Optional 4th wide closing panel for boss/showcase pacing. */
  closingWideBg?: string;
}

const ENCOUNTER_VISUAL_SPECS: Readonly<Record<string, EncounterVisualSpec>> = {
  // Stage 1 — Opening Shift (Front Booking Counter & Key Window)
  's1-e1-unusual-welcome': {
    establishingBg: ENV.bookingCentre,
    introBg: ENV.mattPanel,
    introUseFullMattPanel: true,
    challengeBg: ENV.equipmentEmergency,
    responseBg: ENV.mattPanel,
    responseUseFullMattPanel: true,
  },
  's1-e2-broken-reception': {
    establishingBg: ENV.bookingCentre,
    challengeBg: ENV.chute,
    responseBg: ENV.mattPanel,
    responseUseFullMattPanel: true,
  },
  's1-e3-boss-gatekeeper': {
    establishingBg: ENV.deadWeekNight,
    challengeBg: ENV.bookingCentre,
    responseBg: ENV.mattPanel,
    responseUseFullMattPanel: true,
    closingWideBg: ENV.bookingCentre,
  },

  // Stage 2 — Check-In Protocol (s2-e1 pinned in s2e1OpeningShiftHandoff.ts)
  's2-e2-picket-line': {
    establishingBg: ENV.chute,
    challengeBg: ENV.bookingCentre,
    responseBg: ENV.mattPanel,
    responseUseFullMattPanel: true,
  },
  's2-e3-boss-kestrel': {
    establishingBg: ENV.bookingCentre,
    challengeBg: ENV.bookingCentre,
    responseBg: ENV.mattPanel,
    responseUseFullMattPanel: true,
    closingWideBg: ENV.chute,
  },

  // Stage 3 — Soundstage Overload (Studio Bench & Folly Room Corridor)
  's3-e1-broken-network': {
    establishingBg: ENV.soundstage,
    introBg: ENV.soundstage,
    challengeBg: ENV.chute, // cage-technologist is MISSING_VISUAL_REF: rack/chute plate only
    responseBg: ENV.soundstage,
  },
  's3-e2-security-override': {
    establishingBg: ENV.soundstage,
    challengeBg: ENV.bookingCentre,
    responseBg: ENV.soundstage,
  },
  's3-e3-boss-hex': {
    establishingBg: ENV.soundstage,
    challengeBg: ENV.soundstage,
    responseBg: ENV.mattPanel,
    responseUseFullMattPanel: true,
    closingWideBg: ENV.soundstage,
  },

  // Stage 4 — The Management Check-In (Main Booking Desk & Manager Office)
  's4-e1-enforcement-wing': {
    establishingBg: ENV.bookingCentre,
    introBg: ENV.mattPanel,
    introUseFullMattPanel: true,
    challengeBg: ENV.equipmentEmergency,
    responseBg: ENV.bookingCentre,
  },
  's4-e2-tribunal-shifts': {
    establishingBg: ENV.chute,
    challengeBg: ENV.seniorPanel,
    challengeUseFullSeniorPanel: true,
    responseBg: ENV.mattPanel,
    responseUseFullMattPanel: true,
  },
  's4-e3-boss-voss': {
    establishingBg: ENV.bookingCentre,
    challengeBg: ENV.bookingCentre,
    responseBg: ENV.mattPanel,
    responseUseFullMattPanel: true,
    closingWideBg: ENV.bookingCentre,
  },

  // Stage 5 — Studio Overtime (Loading Dock & Soundstage A)
  's5-e1-unstable-wing': {
    establishingBg: ENV.loadingDock,
    introBg: ENV.loadingDock,
    challengeBg: ENV.soundstage,
    responseBg: ENV.loadingDock,
  },
  's5-e2-experimental-ops': {
    establishingBg: ENV.loadingDock,
    challengeBg: ENV.loadingDock,
    responseBg: ENV.loadingDock,
  },
  's5-e3-boss-jester': {
    establishingBg: ENV.soundstage,
    challengeBg: ENV.studioClashProp, // media-comm-lead & film-prod-lead MISSING_VISUAL_REF: prop plate only
    responseBg: ENV.soundstage,
    closingWideBg: ENV.studioClashProp,
  },

  // Stage 6 — Dead Week Crunch (East Wing Hall & Return Cage)
  's6-e1-divided-front': {
    establishingBg: ENV.deadWeekNight,
    introBg: ENV.deadWeekNight,
    challengeBg: ENV.deadWeekNight,
    responseBg: ENV.mattPanel,
    responseUseFullMattPanel: true,
  },
  's6-e2-broken-alliance': {
    establishingBg: ENV.deadWeekNight,
    challengeBg: ENV.bookingCentre,
    responseBg: ENV.deadWeekNight,
  },
  's6-e3-boss-marshal': {
    establishingBg: ENV.deadWeekNight,
    challengeBg: ENV.deadWeekNight,
    responseBg: ENV.mattPanel,
    responseUseFullMattPanel: true,
    closingWideBg: ENV.deadWeekNight,
  },

  // Stage 7 — Shorts Screening Crisis (Screening Room Booth & Dispatch Desk)
  's7-e1-hall-records': {
    establishingBg: ENV.shortsScreening,
    introBg: ENV.shortsScreening,
    challengeBg: ENV.shortsScreening,
    responseBg: ENV.shortsScreening,
  },
  's7-e2-audit-tribunal': {
    establishingBg: ENV.shortsScreening,
    challengeBg: ENV.shortsScreening,
    responseBg: ENV.shortsScreening,
  },
  's7-e3-boss-auditor': {
    establishingBg: ENV.shortsScreening,
    challengeBg: ENV.evaBoss,
    responseBg: ENV.shortsScreening,
    closingWideBg: ENV.bookingCentre,
  },

  // Stage 8 — The Final Clearance (Examination Hall & Main Cage)
  's8-e1-last-defenders': {
    establishingBg: ENV.bookingCentre,
    introBg: ENV.mattPanel,
    introUseFullMattPanel: true,
    challengeBg: ENV.chute,
    responseBg: ENV.mattPanel,
    responseUseFullMattPanel: true,
  },
  's8-e2-original-order': {
    establishingBg: ENV.chute,
    challengeBg: ENV.bookingCentre,
    responseBg: ENV.mattPanel,
    responseUseFullMattPanel: true,
  },
  's8-e3-boss-first-registrar': {
    establishingBg: ENV.bookingCentre,
    challengeBg: ENV.shortsScreening,
    responseBg: ENV.mattPanel,
    responseUseFullMattPanel: true,
    closingWideBg: ENV.bookingCentre,
  },
};

function bgAlreadyFramesSpeaker(imageSrc: string, characterId?: string): boolean {
  if (imageSrc === ENV.mattPanel || imageSrc === ENV.counterHandoff || imageSrc === ENV.seniorPanel) {
    return true;
  }
  if (imageSrc === ENV.equipmentEmergency && characterId === 'first-year-student') {
    return true;
  }
  if (imageSrc === ENV.evaBoss && characterId === 'eva-producer') {
    return true;
  }
  return false;
}

function makePanel(
  id: string,
  imageSrc: string,
  alt: string,
  entrance: ComicEntrance,
  camera: ComicCamera,
  opts: { emphasis?: boolean; characterId?: string; insetSide?: 'LEFT' | 'RIGHT' } = {}
): ComicPanel {
  const objectPosition = CROPPED_PLATES.has(imageSrc) ? '50% 88%' : undefined;
  const characterInset =
    opts.characterId && opts.insetSide && !bgAlreadyFramesSpeaker(imageSrc, opts.characterId)
      ? buildCharacterInset(opts.characterId, opts.insetSide)
      : undefined;
  return {
    id,
    imageSrc,
    alt,
    entrance,
    camera,
    ...(opts.emphasis ? { emphasis: true } : {}),
    ...(objectPosition ? { objectPosition } : {}),
    ...(characterInset ? { characterInset } : {}),
  };
}

function estimateHoldMs(text: string, clipDurationMs?: number): number {
  if (typeof clipDurationMs === 'number' && clipDurationMs > 0) {
    return Math.max(2400, Math.round(clipDurationMs + 450));
  }
  return Math.max(2800, Math.min(8200, Math.round(text.length * 46)));
}

function speakerDisplayName(speakerId?: string): string | undefined {
  if (!speakerId) return undefined;
  const ch = FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN.characters[speakerId];
  return ch ? ch.name : speakerId;
}

function makeDialogueBeat(
  id: string,
  panelId: string,
  line: StoryDialogueLine,
  clipId: string,
  motionMs: number,
  anchorOverride?: 'TOP_LEFT' | 'TOP_RIGHT' | 'TOP_CENTER',
  sideOverride?: 'LEFT' | 'RIGHT' | 'CENTER'
): ComicBeat {
  const clip = getGeneratedCampaignClip(clipId);
  const side = sideOverride ?? line.position ?? (line.speakerId === 'matt-supervisor' ? 'LEFT' : 'RIGHT');
  const anchor =
    anchorOverride ?? (side === 'RIGHT' ? 'TOP_LEFT' : side === 'LEFT' ? 'TOP_RIGHT' : 'TOP_CENTER');
  return {
    id,
    panelId,
    kind: line.speakerId ? 'BALLOON' : 'CAPTION',
    speakerId: line.speakerId,
    speakerName: speakerDisplayName(line.speakerId),
    text: line.text,
    ...(clip ? { audioSrc: clip.src } : {}),
    side,
    anchor,
    holdMs: estimateHoldMs(line.text, clip?.durationMs),
    motionMs,
  };
}

function makeNarratorBeat(
  id: string,
  panelId: string,
  clipId: string,
  fallbackText: string,
  motionMs: number
): ComicBeat {
  const text = getCampaignNarratorText(clipId) ?? fallbackText;
  const clip = getGeneratedCampaignClip(clipId);
  return {
    id,
    panelId,
    kind: 'CAPTION',
    speakerName: 'Narrator',
    text,
    ...(clip ? { audioSrc: clip.src } : {}),
    holdMs: estimateHoldMs(text, clip?.durationMs),
    motionMs,
  };
}

function buildEncounterComicScene(
  stage: StoryStage,
  encounter: StoryEncounter,
  encounterIndex: number
): ComicScene {
  const spec = ENCOUNTER_VISUAL_SPECS[encounter.id];
  if (!spec) {
    throw new Error(`Missing visual spec for encounter ${encounter.id}`);
  }

  const panels: ComicPanel[] = [];
  const beats: ComicBeat[] = [];

  // Panel 1: Establishing wide location shot + Narrator opening caption
  const p1Id = `${encounter.id}-p1-establishing`;
  panels.push(
    makePanel(
      p1Id,
      spec.establishingBg,
      `${stage.locationName} — ${encounter.title}`,
      'FADE',
      encounterIndex % 2 === 0 ? CAM_PUSH_WIDE : CAM_PAN_RIGHT_TO_LEFT
    )
  );
  beats.push(
    makeNarratorBeat(
      `${encounter.id}-b-open`,
      p1Id,
      `${encounter.id}:narrator-open`,
      `At the ${stage.locationName}: ${encounter.title}.`,
      7500
    )
  );

  // Optional Stage Intro panel (on Encounter 1 of each stage)
  const introLines = encounterIndex === 0 && stage.introSequence ? stage.introSequence.lines : [];
  if (introLines.length > 0) {
    const pIntroId = `${encounter.id}-p2-stage-intro`;
    const firstIntroSpeaker = introLines[0].speakerId ?? 'matt-supervisor';
    panels.push(
      makePanel(
        pIntroId,
        spec.introBg ?? spec.establishingBg,
        `${stage.title} shift briefing`,
        'PUSH',
        CAM_DIRECTIVE_LEFT,
        {
          emphasis: true,
          ...(spec.introUseFullMattPanel
            ? {}
            : { characterId: firstIntroSpeaker, insetSide: 'LEFT' }),
        }
      )
    );
    introLines.forEach((line, idx) => {
      beats.push(
        makeDialogueBeat(
          `${encounter.id}-b-intro-${idx}`,
          pIntroId,
          line,
          `${encounter.id}:intro:${idx}`,
          idx === 0 ? 7800 : 5200,
          'TOP_RIGHT'
        )
      );
    });
  }

  // Pre-match dialogue lines (verbatim from campaign.ts)
  const preLines = encounter.preMatchDialogue?.lines ?? [];
  if (encounter.id === 's7-e3-boss-auditor' && preLines.length === 3) {
    // Special 4-panel boss showcase: P1 Booth Open -> P2 Eva Crash -> P3 Matt Overloaded -> P4 Vicky Kao + Close
    const pEvaId = `${encounter.id}-p2-eva`;
    panels.push(
      makePanel(pEvaId, spec.challengeBg, 'Eva surrounded by Shorts Screening comms', 'SLAM', CAM_CHALLENGE_RIGHT, {
        emphasis: true,
        characterId: preLines[0].speakerId,
        insetSide: 'RIGHT',
      })
    );
    beats.push(makeDialogueBeat(`${encounter.id}-b-pre-0`, pEvaId, preLines[0], `${encounter.id}:pre:0`, 8000, 'TOP_LEFT'));

    const pMattId = `${encounter.id}-p3-matt`;
    panels.push(
      makePanel(pMattId, spec.responseBg, 'Matt checking overloaded Screening Room updates', 'PUSH', CAM_DIRECTIVE_LEFT, {
        emphasis: true,
        characterId: preLines[1].speakerId,
        insetSide: 'LEFT',
      })
    );
    beats.push(makeDialogueBeat(`${encounter.id}-b-pre-1`, pMattId, preLines[1], `${encounter.id}:pre:1`, 7200, 'TOP_RIGHT'));

    const pVickyId = `${encounter.id}-p4-vicky`;
    panels.push(
      makePanel(pVickyId, spec.closingWideBg ?? ENV.bookingCentre, 'Vicky Kao steadies the dispatch desk', 'SLIDE', CAM_DIRECTIVE_LEFT, {
        emphasis: true,
        characterId: preLines[2].speakerId,
        insetSide: 'LEFT',
      })
    );
    beats.push(makeDialogueBeat(`${encounter.id}-b-pre-2`, pVickyId, preLines[2], `${encounter.id}:pre:2`, 7600, 'TOP_RIGHT'));
    beats.push(
      makeNarratorBeat(
        `${encounter.id}-b-close`,
        pVickyId,
        `${encounter.id}:narrator-close`,
        'Review your deployment roster — shift engagement ready.',
        0
      )
    );
  } else {
    // Split preLines into opponent challenge line(s) + final supervisor directive line
    const challengeLines = preLines.length > 1 ? preLines.slice(0, -1) : preLines;
    const responseLine = preLines.length > 1 ? preLines[preLines.length - 1] : undefined;

    if (challengeLines.length > 0) {
      const pChallengeId = `${encounter.id}-p-challenge`;
      const primaryOpponentSpeaker = challengeLines[0].speakerId;
      panels.push(
        makePanel(
          pChallengeId,
          spec.challengeBg,
          `${encounter.title} challenge`,
          encounter.kind === 'BOSS' ? 'SLAM' : 'SLIDE',
          CAM_CHALLENGE_RIGHT,
          {
            emphasis: true,
            ...(spec.challengeUseFullSeniorPanel
              ? {}
              : { characterId: primaryOpponentSpeaker, insetSide: 'RIGHT' }),
          }
        )
      );
      challengeLines.forEach((line, idx) => {
        // Align balloons to each crew's cart on prop-studio-overtime-clash.jpg:
        // media-comm-lead (pre:0, right ENG cart) -> TOP_RIGHT/RIGHT;
        // film-prod-lead (pre:1, left cinema lighting cart) -> TOP_LEFT/LEFT.
        const isStudioClash = encounter.id === 's5-e3-boss-jester';
        const anchor = isStudioClash ? (idx === 0 ? 'TOP_RIGHT' : 'TOP_LEFT') : 'TOP_LEFT';
        const sideOverride = isStudioClash ? (idx === 0 ? 'RIGHT' : 'LEFT') : undefined;
        beats.push(
          makeDialogueBeat(
            `${encounter.id}-b-pre-${idx}`,
            pChallengeId,
            line,
            `${encounter.id}:pre:${idx}`,
            idx === 0 ? 8000 : 5800,
            anchor,
            sideOverride
          )
        );
      });
    }

    const pResponseId = `${encounter.id}-p-response`;
    if (responseLine) {
      const preIdx = preLines.length - 1;
      panels.push(
        makePanel(
          pResponseId,
          spec.responseBg,
          `${encounter.title} supervisor directive`,
          'PUSH',
          CAM_DIRECTIVE_LEFT,
          {
            emphasis: true,
            ...(spec.responseUseFullMattPanel
              ? {}
              : { characterId: responseLine.speakerId, insetSide: 'LEFT' }),
          }
        )
      );
      beats.push(
        makeDialogueBeat(
          `${encounter.id}-b-pre-${preIdx}`,
          pResponseId,
          responseLine,
          `${encounter.id}:pre:${preIdx}`,
          7400,
          'TOP_RIGHT'
        )
      );
    }

    // Optional dedicated 4th wide closing panel when room allows (keeps total panels 3–4)
    if (spec.closingWideBg && panels.length < 4) {
      const pCloseId = `${encounter.id}-p-close`;
      panels.push(
        makePanel(pCloseId, spec.closingWideBg, `${encounter.title} shift engagement ready`, 'SLIDE', CAM_WIDE_PULL)
      );
      beats.push(
        makeNarratorBeat(
          `${encounter.id}-b-close`,
          pCloseId,
          `${encounter.id}:narrator-close`,
          'Review your deployment roster — shift engagement ready.',
          4500
        )
      );
    } else {
      const lastPanelId = panels[panels.length - 1].id;
      beats.push(
        makeNarratorBeat(
          `${encounter.id}-b-close`,
          lastPanelId,
          `${encounter.id}:narrator-close`,
          'Review your deployment roster — shift engagement ready.',
          0
        )
      );
    }
  }

  return {
    id: `${encounter.id}-opening-comic`,
    encounterId: encounter.id,
    kind: 'PRE',
    title: encounter.title,
    panels,
    beats,
  };
}

export const CAMPAIGN_ROLLOUT_COMIC_SCENES: readonly ComicScene[] =
  FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN.stages.flatMap((stage) =>
    stage.encounters
      .map((encounter, idx) => ({ encounter, idx }))
      .filter(({ encounter }) => encounter.id !== 's2-e1-walkout-dawn')
      .map(({ encounter, idx }) => buildEncounterComicScene(stage, encounter, idx))
  );
