/**
 * Animated Comic Story Mode — data-driven schema (pure TypeScript, no UI deps).
 */
import type { StoryDialogueLine } from '../schema';

export type ComicBeatKind = 'CAPTION' | 'BALLOON' | 'REACTION';
export type ComicSide = 'LEFT' | 'RIGHT' | 'CENTER';
export type ComicEntrance = 'FADE' | 'PUSH' | 'SLAM' | 'SLIDE';

/** Camera keyframes in percent-based units: scale (1 = 100%), x/y translate in %. */
export interface ComicCamera {
  fromScale: number;
  toScale: number;
  fromX: number;
  toX: number;
  fromY: number;
  toY: number;
}

export interface ComicCharacterInset {
  /** Verified portrait asset path under /assets/story/... */
  src: string;
  alt: string;
  /** Which side of the comic stage the spotlight card anchors to. */
  side: 'LEFT' | 'RIGHT';
  /** Optional CSS object-position (defaults to '50% 20%' to frame faces cleanly). */
  objectPosition?: string;
  /** Optional compact nameplate badge inside the spotlight frame. */
  label?: string;
}

export interface ComicPanel {
  id: string;
  /** Local static image path; null/undefined renders a styled placeholder. */
  imageSrc?: string | null;
  alt: string;
  camera: ComicCamera;
  entrance: ComicEntrance;
  /** Extra emphasis (zoom pulse) applied to the panel when a BALLOON beat plays. */
  emphasis?: boolean;
  /** Optional CSS object-position for framing background plates cleanly (e.g. '50% 88%'). */
  objectPosition?: string;
  /** Optional grounded character portrait spotlight layered inside the panel clear of balloons. */
  characterInset?: ComicCharacterInset;
}

export interface ComicBeat {
  id: string;
  panelId: string;
  kind: ComicBeatKind;
  speakerId?: string;
  speakerName?: string;
  text: string;
  /** Local static clip, e.g. /assets/audio/story/s2-e1/s2-e1-sws-01.mp3 */
  audioSrc?: string;
  /** Balloon side / tail direction target (balloon tail points toward the speaker). */
  side?: ComicSide;
  /** Where the balloon sits in the frame (independent of tail direction) so faces stay clear. */
  anchor?: 'TOP_LEFT' | 'TOP_RIGHT' | 'TOP_CENTER';
  /** Hold time (ms, at normal speed) for beats without audio or when audio fails. */
  holdMs: number;
  /** Camera animation time for the panel (ms at normal speed). */
  motionMs: number;
}

export interface ComicScene {
  id: string;
  encounterId: string;
  kind: 'PRE' | 'POST_VICTORY' | 'POST_DEFEAT';
  title: string;
  panels: ComicPanel[];
  beats: ComicBeat[];
}

export interface ComicDialogueLike {
  id?: string;
  lines: ReadonlyArray<Pick<StoryDialogueLine, 'speakerId' | 'text' | 'position'>>;
}

const STATIC_CAMERA: ComicCamera = {
  fromScale: 1, toScale: 1.04, fromX: 0, toX: 0, fromY: 0, toY: 0,
};

/** Builds a simple image-less comic scene from plain dialogue (safe fallback). */
export function dialogueToFallbackScene(
  dialogue: ComicDialogueLike,
  encounterId = 'fallback',
  kind: ComicScene['kind'] = 'PRE'
): ComicScene {
  const panelId = `${encounterId}-fallback-panel`;
  return {
    id: dialogue.id ?? `${encounterId}-fallback`,
    encounterId,
    kind,
    title: 'Briefing',
    panels: [{ id: panelId, imageSrc: null, alt: 'Briefing', camera: STATIC_CAMERA, entrance: 'FADE' }],
    beats: dialogue.lines.map((line, i) => ({
      id: `${encounterId}-fallback-${i}`,
      panelId,
      kind: line.speakerId ? 'BALLOON' : 'CAPTION',
      speakerId: line.speakerId,
      speakerName: line.speakerId,
      text: line.text,
      side: line.position ?? 'CENTER',
      holdMs: Math.max(1800, line.text.length * 45),
      motionMs: 0,
    })),
  };
}

export function validateComicScene(scene: ComicScene): string[] {
  const errors: string[] = [];
  const ids = new Set(scene.panels.map((p) => p.id));
  if (scene.beats.length === 0) errors.push('scene has no beats');
  for (const b of scene.beats) {
    if (!ids.has(b.panelId)) errors.push(`beat ${b.id} references unknown panel ${b.panelId}`);
  }
  return errors;
}
