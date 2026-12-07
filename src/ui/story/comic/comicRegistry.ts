import {
  ComicScene,
  ComicDialogueLike,
  dialogueToFallbackScene,
} from './comicSchema';
import { S2_E1_OPENING_COMIC_SCENE } from './s2e1OpeningShiftHandoff';
import { CAMPAIGN_ROLLOUT_COMIC_SCENES } from './campaignComicScenes';

const COMIC_SCENES: readonly ComicScene[] = [
  S2_E1_OPENING_COMIC_SCENE,
  ...CAMPAIGN_ROLLOUT_COMIC_SCENES,
];

const COMIC_SCENE_INDEX: ReadonlyMap<string, ComicScene> = new Map(
  COMIC_SCENES.map((scene) => [`${scene.encounterId}:${scene.kind}`, scene])
);

export function registerableComicScenes(): readonly ComicScene[] {
  return COMIC_SCENES;
}

/**
 * Returns the authored comic scene for an encounter/kind, else a fallback scene
 * built from `fallbackDialogue` when supplied, else undefined (static briefing).
 */
export function getEncounterComicScene(
  encounterId: string,
  kind: ComicScene['kind'] = 'PRE',
  fallbackDialogue?: ComicDialogueLike | null
): ComicScene | undefined {
  const found = COMIC_SCENE_INDEX.get(`${encounterId}:${kind}`);
  if (found) return found;
  if (fallbackDialogue && fallbackDialogue.lines.length > 0) {
    return dialogueToFallbackScene(fallbackDialogue, encounterId, kind);
  }
  return undefined;
}
