/**
 * BOOKING WARS — Story Mode Asset & Audio Fallback Resolver (Stage 1 Foundation)
 *
 * Resolves portraits, backdrops, and audio cues through deterministic fallback chains
 * so missing artwork or audio files can never prevent a campaign from loading.
 * Does not create or modify any artwork or audio files.
 */

import type { BattlefieldTheme, Department } from '../types';
import type { MusicTrackId } from '../audio/audioManager';
import type { SfxEventId } from '../audio/sfxRegistry';
import { SFX_EVENT_DEFAULTS } from '../audio/sfxRegistry';
import { resolveCardArtwork } from '../archive/cardArtworkRegistry';
import { resolvePublicAssetUrl } from '../utils/publicAssetUrl';
import type { StoryCharacter } from './schema';

export interface ResolvedPortrait {
  src: string | null;
  fallbackGradient: string;
  monogram: string;
  sourceTier: 'PORTRAIT_EXPRESSION' | 'PORTRAIT_DEFAULT' | 'LINKED_CARD_ART' | 'MONOGRAM_FALLBACK';
}

export interface ResolvedBackdrop {
  src: string | null;
  fallbackGradient: string;
  sourceTier: 'CUSTOM_BACKDROP' | 'THEME_GRADIENT_FALLBACK';
}

export interface ResolvedAudioCue {
  kind: 'MUSIC_TRACK_ID' | 'SFX_EVENT_ID' | 'CUSTOM_PATH' | 'FALLBACK_NONE';
  value: string | null;
}

const DEPARTMENT_GRADIENTS: Record<Department, string> = {
  TECH: 'from-amber-700 via-stone-900 to-amber-950',
  BOOKING: 'from-cyan-800 via-slate-900 to-cyan-950',
  FACILITIES: 'from-emerald-800 via-stone-900 to-emerald-950',
  ADMIN: 'from-rose-800 via-slate-900 to-rose-950',
  CHAOS: 'from-purple-800 via-slate-900 to-purple-950',
};

const THEME_BACKDROP_GRADIENTS: Record<BattlefieldTheme, string> = {
  RENTAL_CENTRE: 'from-amber-950 via-stone-900 to-slate-950',
  FILM_STUDIO: 'from-slate-900 via-zinc-900 to-amber-950',
  CHRISTMAS_FANTASY: 'from-emerald-950 via-slate-900 to-rose-950',
};

const KNOWN_MUSIC_TRACKS: readonly MusicTrackId[] = [
  'MAIN_MENU',
  'GAMEPLAY',
  'HALF_HEALTH',
  'VERY_LOW_HEALTH',
];

function computeMonogram(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'BW';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function resolveCharacterPortrait(
  character: StoryCharacter,
  expression = 'default'
): ResolvedPortrait {
  const fallbackGradient =
    character.avatarGradient || DEPARTMENT_GRADIENTS[character.department] || DEPARTMENT_GRADIENTS.ADMIN;
  const monogram = computeMonogram(character.name);

  const expressionSrc = character.portraits?.[expression];
  if (expressionSrc && expressionSrc.trim().length > 0) {
    return {
      src: resolvePublicAssetUrl(expressionSrc),
      fallbackGradient,
      monogram,
      sourceTier: expression === 'default' ? 'PORTRAIT_DEFAULT' : 'PORTRAIT_EXPRESSION',
    };
  }

  const defaultSrc = character.portraits?.default;
  if (defaultSrc && defaultSrc.trim().length > 0) {
    return {
      src: resolvePublicAssetUrl(defaultSrc),
      fallbackGradient,
      monogram,
      sourceTier: 'PORTRAIT_DEFAULT',
    };
  }

  if (character.linkedCardId) {
    const art = resolveCardArtwork(character.linkedCardId);
    if (art) {
      return {
        src: art,
        fallbackGradient,
        monogram,
        sourceTier: 'LINKED_CARD_ART',
      };
    }
  }

  return {
    src: null,
    fallbackGradient,
    monogram,
    sourceTier: 'MONOGRAM_FALLBACK',
  };
}

export function resolveStageBackdrop(
  backdropPath: string | undefined,
  theme: BattlefieldTheme = 'RENTAL_CENTRE'
): ResolvedBackdrop {
  const fallbackGradient = THEME_BACKDROP_GRADIENTS[theme] || THEME_BACKDROP_GRADIENTS.RENTAL_CENTRE;
  if (backdropPath && backdropPath.trim().length > 0) {
    return {
      src: resolvePublicAssetUrl(backdropPath),
      fallbackGradient,
      sourceTier: 'CUSTOM_BACKDROP',
    };
  }
  return {
    src: null,
    fallbackGradient,
    sourceTier: 'THEME_GRADIENT_FALLBACK',
  };
}

export function resolveStoryMusicCue(
  cue: MusicTrackId | string | undefined,
  fallbackTrack: MusicTrackId = 'MAIN_MENU'
): ResolvedAudioCue {
  if (!cue || cue.trim().length === 0) {
    return { kind: 'MUSIC_TRACK_ID', value: fallbackTrack };
  }
  if ((KNOWN_MUSIC_TRACKS as readonly string[]).includes(cue)) {
    return { kind: 'MUSIC_TRACK_ID', value: cue };
  }
  if (cue.startsWith('/assets/audio/')) {
    return { kind: 'CUSTOM_PATH', value: cue };
  }
  return { kind: 'MUSIC_TRACK_ID', value: fallbackTrack };
}

export function resolveStorySfxCue(cue: SfxEventId | string | undefined): ResolvedAudioCue {
  if (!cue || cue.trim().length === 0) {
    return { kind: 'FALLBACK_NONE', value: null };
  }
  if (Object.prototype.hasOwnProperty.call(SFX_EVENT_DEFAULTS, cue)) {
    return { kind: 'SFX_EVENT_ID', value: cue };
  }
  if (cue.startsWith('/assets/audio/')) {
    return { kind: 'CUSTOM_PATH', value: cue };
  }
  return { kind: 'FALLBACK_NONE', value: null };
}
