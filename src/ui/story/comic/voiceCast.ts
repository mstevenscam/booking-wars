/**
 * BOOKING WARS — Story comic voice casting table.
 * Pure data (no secrets, no network). Voice IDs are verified ElevenLabs premade voices.
 * The generation script (scripts/generate-story-comic-audio.mjs) mirrors these IDs/settings.
 * One voice + model + settings per character; never change between clips.
 */

export interface VoiceSettings {
  stability: number;
  similarity_boost: number;
  style: number;
  use_speaker_boost: boolean;
}

export interface VoiceCastEntry {
  speakerId: string;
  displayName: string;
  /** null = silent (implied POV, no audio is ever generated). */
  voiceId: string | null;
  voiceName: string | null;
  modelId: string;
  settings: VoiceSettings;
  speakingStyle: string;
}

export const STORY_TTS_MODEL_ID = 'eleven_multilingual_v2';

const NARRATOR_SETTINGS: VoiceSettings = { stability: 0.5, similarity_boost: 0.75, style: 0.25, use_speaker_boost: true };
const CHARACTER_SETTINGS: VoiceSettings = { stability: 0.4, similarity_boost: 0.75, style: 0.35, use_speaker_boost: true };

function entry(
  speakerId: string,
  displayName: string,
  voiceId: string | null,
  voiceName: string | null,
  speakingStyle: string,
  settings: VoiceSettings = CHARACTER_SETTINGS,
): VoiceCastEntry {
  return { speakerId, displayName, voiceId, voiceName, modelId: STORY_TTS_MODEL_ID, settings, speakingStyle };
}

export const STORY_VOICE_CAST: Readonly<Record<string, VoiceCastEntry>> = {
  narrator: entry('narrator', 'Narrator', 'JBFqnCBsd6RMkjVDRZzb', 'George', 'Warm, confident, restrained storyteller with dry workplace-comedy timing.', NARRATOR_SETTINGS),
  'matt-supervisor': entry('matt-supervisor', 'Matt', 'iP95p4xoKVk53GoZ742B', 'Chris', 'Dry, practical, clipped supervisor with calm authority.'),
  'senior-work-study': entry('senior-work-study', 'Senior Work-Study', 'bIHbv24MWmeRgasZH58o', 'Will', 'Younger, smug, casual and teasing.'),
  'recruit-protagonist': entry('recruit-protagonist', 'Rookie', null, null, 'Silent implied POV.'),
  rookie: entry('rookie', 'Rookie', null, null, 'Silent implied POV.'),
  'megan-naylor': entry('megan-naylor', 'Megan Naylor', 'cgSgspJ2msm6clMCkdW9', 'Jessica', 'Cheerful and polite with an edge.'),
  'michael-gilman': entry('michael-gilman', 'Michael Gilman', 'CwhRBWXzGAHq8TQ4Fs17', 'Roger', 'Deadpan and slow.'),
  'susan-murry': entry('susan-murry', 'Susan Murry', 'XrExE9yKIg1WjnnlVkGX', 'Matilda', 'Brisk and harried.'),
  'garret-kerr': entry('garret-kerr', 'Garret Kerr', 'cjVigY5qzO86Huf0OWal', 'Eric', 'Technical and calm.'),
  'vicky-kao': entry('vicky-kao', 'Vicky Kao', 'Xb7hH8MSUJpSbSDYk0k2', 'Alice', 'Precise and clear.'),
  'eva-producer': entry('eva-producer', 'Eva', 'FGY2WhTYpPnrIDTdsKH5', 'Laura', 'Energetic and quirky.'),
  'jeff-winch': entry('jeff-winch', 'Jeff Winch', 'pqHfZKP75CvOlQylNhV4', 'Bill', 'Senior academic gravitas.'),
  'first-year-student': entry('first-year-student', 'First-Year Student', 'IKne3meq5aSn9XLyUdCD', 'Charlie', 'Eager and nervous.'),
  'ignite-rep': entry('ignite-rep', 'Ignite Rep', 'TX3LPaxmHKxFdv7VOQHJ', 'Liam', 'Salesy and upbeat.'),
  'security-guard': entry('security-guard', 'Security Guard', 'nPczCjzI2devNBz1zQrb', 'Brian', 'Gruff, slow and comforting.'),
  'cage-technologist': entry('cage-technologist', 'Cage Technologist', 'SAz9YHcvj6GT2YYXdXww', 'River', 'Neutral and clinical.'),
  'parking-enforcement': entry('parking-enforcement', 'Parking Enforcement', 'pNInz6obpgDQGcFmaJgB', 'Adam', 'Officious and firm.'),
  'media-comm-lead': entry('media-comm-lead', 'Media Comm Lead', 'onwK4e9ZLuTAKqWW03F9', 'Daniel', 'Formal broadcaster.'),
  'film-prod-lead': entry('film-prod-lead', 'Film Prod Lead', 'N2lVS1w4EtoT3dr4eOWO', 'Callum', 'Husky trickster.'),
  'thesis-student': entry('thesis-student', 'Thesis Student', 'SOYHLrjzK2X1ezoPC6cr', 'Harry', 'Frazzled and intense.'),
};

export function resolveVoiceCastEntry(speakerId: string): VoiceCastEntry | null {
  return STORY_VOICE_CAST[speakerId] ?? null;
}

/** True only when the speaker has a real voice (Rookie / unknown speakers are silent). */
export function hasVoice(speakerId: string): boolean {
  return resolveVoiceCastEntry(speakerId)?.voiceId != null;
}
