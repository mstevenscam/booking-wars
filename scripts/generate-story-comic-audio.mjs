#!/usr/bin/env node
/**
 * Offline story-comic voice generator (ElevenLabs TTS via plain fetch).
 * Usage: node --env-file=.env scripts/generate-story-comic-audio.mjs
 * - Reads ELEVENLABS_API_KEY from process env only. Never prints or writes it.
 * - Writes static mp3s + manifest.json into public/assets/audio/story/s2-e1/.
 * - Skips clips whose SHA-1 {text, voiceId, modelId, settings} is unchanged and file exists.
 * Keep CAST in sync with src/ui/story/comic/voiceCast.ts.
 */
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile, stat } from 'node:fs/promises';
import path from 'node:path';

const OUT_DIR = path.resolve('public/assets/audio/story/s2-e1');
const MANIFEST = path.join(OUT_DIR, 'manifest.json');
const MODEL_ID = 'eleven_multilingual_v2';
const OUTPUT_FORMAT = 'mp3_44100_128';
const API = 'https://api.elevenlabs.io/v1';

const NARRATOR = { stability: 0.5, similarity_boost: 0.75, style: 0.25, use_speaker_boost: true };
const CHARACTER = { stability: 0.4, similarity_boost: 0.75, style: 0.35, use_speaker_boost: true };
const CAST = {
  narrator: { voiceId: 'JBFqnCBsd6RMkjVDRZzb', voiceName: 'George', settings: NARRATOR },
  'matt-supervisor': { voiceId: 'iP95p4xoKVk53GoZ742B', voiceName: 'Chris', settings: CHARACTER },
  'senior-work-study': { voiceId: 'bIHbv24MWmeRgasZH58o', voiceName: 'Will', settings: CHARACTER },
};

const CLIPS = [
  { id: 's2-e1-narrator-01', speakerId: 'narrator', text: 'Morning rush at the Humber HAMS Booking Centre. Fourteen camera kits have just hit the return chute \u2014 and first-period class starts in twelve minutes.' },
  { id: 's2-e1-sws-01', speakerId: 'senior-work-study', text: "Fourteen camera returns in the chute and class starts in twelve minutes. Let's see if you actually inspect batteries or just wave the scanner over plastic." },
  { id: 's2-e1-matt-01', speakerId: 'matt-supervisor', text: 'Verify every serial tag, Rookie. Speed without accuracy creates missing-kit tickets by noon.' },
  { id: 's2-e1-narrator-02', speakerId: 'narrator', text: 'Clipboards ready, scanners live. Check your shift roster \u2014 the Opening Shift Handoff begins now.' },
];

const apiKey = process.env.ELEVENLABS_API_KEY;
if (!apiKey) {
  console.error('ELEVENLABS_API_KEY missing from environment (run with --env-file=.env).');
  process.exit(1);
}
const headers = { 'xi-api-key': apiKey };

async function usage(label) {
  const r = await fetch(`${API}/user/subscription`, { headers });
  if (!r.ok) { console.log(`${label}: usage unavailable (HTTP ${r.status})`); return null; }
  const s = await r.json();
  console.log(`${label}: tier=${s.tier} characters=${s.character_count}/${s.character_limit}`);
  return s.character_count;
}

function hashClip(clip, v) {
  return createHash('sha1').update(JSON.stringify({ text: clip.text, voiceId: v.voiceId, modelId: MODEL_ID, settings: v.settings })).digest('hex');
}

/** Parse MPEG audio duration. Uses Xing/Info frame count when present, else walks frames (CBR/VBR safe). */
export function mp3DurationMs(buf) {
  let pos = 0;
  if (buf.length > 10 && buf.toString('latin1', 0, 3) === 'ID3') {
    pos = 10 + ((buf[6] & 0x7f) << 21 | (buf[7] & 0x7f) << 14 | (buf[8] & 0x7f) << 7 | (buf[9] & 0x7f));
  }
  const BR1 = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320];
  const BR2 = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160];
  const SR = { 3: [44100, 48000, 32000], 2: [22050, 24000, 16000], 0: [11025, 12000, 8000] };
  let samples = 0, frames = 0, xingFrames = null, sampleRate = 44100, spf = 1152;
  while (pos + 4 <= buf.length) {
    if (buf[pos] !== 0xff || (buf[pos + 1] & 0xe0) !== 0xe0) { pos++; continue; }
    const ver = (buf[pos + 1] >> 3) & 3, layer = (buf[pos + 1] >> 1) & 3;
    const bi = buf[pos + 2] >> 4, si = (buf[pos + 2] >> 2) & 3, pad = (buf[pos + 2] >> 1) & 1;
    if (ver === 1 || layer !== 1 || bi === 0 || bi === 15 || si === 3) { pos++; continue; }
    const mpeg1 = ver === 3;
    const br = (mpeg1 ? BR1 : BR2)[bi] * 1000;
    sampleRate = SR[ver][si];
    spf = mpeg1 ? 1152 : 576;
    const len = Math.floor((mpeg1 ? 144 : 72) * br / sampleRate) + pad;
    if (frames === 0) {
      const mono = ((buf[pos + 3] >> 6) & 3) === 3;
      const off = pos + 4 + (mpeg1 ? (mono ? 17 : 32) : (mono ? 9 : 17));
      const tag = buf.toString('latin1', off, off + 4);
      if ((tag === 'Xing' || tag === 'Info') && (buf[off + 7] & 1)) { xingFrames = buf.readUInt32BE(off + 8); }
      if (tag === 'Xing' || tag === 'Info') { pos += len; continue; }
    }
    frames++; samples += spf; pos += len;
  }
  const total = xingFrames ?? frames;
  return Math.round(total * spf / sampleRate * 1000);
}

async function main() {
  await mkdir(OUT_DIR, { recursive: true });
  let manifest = { episode: 's2-e1', encounterId: 's2-e1-walkout-dawn', modelId: MODEL_ID, outputFormat: OUTPUT_FORMAT, clips: {} };
  try { manifest = { ...manifest, ...JSON.parse(await readFile(MANIFEST, 'utf8')) }; } catch { /* first run */ }

  const before = await usage('ElevenLabs usage before');
  for (const clip of CLIPS) {
    const v = CAST[clip.speakerId];
    const file = path.join(OUT_DIR, `${clip.id}.mp3`);
    const hash = hashClip(clip, v);
    const existing = manifest.clips[clip.id];
    let fileOk = false;
    try { fileOk = (await stat(file)).size > 0; } catch { /* missing */ }
    if (existing && existing.hash === hash && fileOk) { console.log(`skip (unchanged): ${clip.id}`); continue; }

    const res = await fetch(`${API}/text-to-speech/${v.voiceId}?output_format=${OUTPUT_FORMAT}`, {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json', Accept: 'audio/mpeg' },
      body: JSON.stringify({ text: clip.text, model_id: MODEL_ID, voice_settings: v.settings }),
    });
    if (!res.ok) { console.error(`FAILED ${clip.id}: HTTP ${res.status} ${(await res.text()).slice(0, 160)}`); process.exitCode = 1; continue; }
    const buf = Buffer.from(await res.arrayBuffer());
    await writeFile(file, buf);
    const durationMs = mp3DurationMs(buf);
    manifest.clips[clip.id] = {
      file: `${clip.id}.mp3`, speakerId: clip.speakerId, voiceId: v.voiceId, voiceName: v.voiceName,
      text: clip.text, characters: clip.text.length, bytes: buf.length, durationMs, durationMethod: 'mpeg-header', hash,
    };
    console.log(`generated: ${clip.id} bytes=${buf.length} durationMs=${durationMs}`);
  }
  await writeFile(MANIFEST, JSON.stringify(manifest, null, 2) + '\n');
  const after = await usage('ElevenLabs usage after');
  if (before != null && after != null) console.log(`characters consumed this run: ${after - before}`);
}

/* ------------------------------------------------------------------ */
/* Campaign mode: node --import tsx --env-file=.env scripts/generate-story-comic-audio.mjs --campaign */
/* Bounded by live Free-Tier quota minus a 300-char safety floor. S2-E1 pilot files are never touched. */
/* ------------------------------------------------------------------ */
const SAFETY_FLOOR = 300;
const STORY_DIR = path.resolve('public/assets/audio/story');
const CAMPAIGN_MANIFEST = path.join(STORY_DIR, 'campaign-manifest.json');
const TS_MANIFEST = path.resolve('src/ui/story/comic/campaignAudioManifest.ts');
const PILOT_ENCOUNTER = 's2-e1-walkout-dawn';
const SHARED_CLOSE_ID = 'shared:narrator-ready';
const SHARED_CLOSE_TEXT = 'Review your deployment roster \u2014 shift engagement ready.';

const ttsText = (t) => t.replace(/&/g, 'and');
export const narratorOpenText = (stage, enc) => `At the ${stage.locationName.replace(/&/g, 'and')}: ${enc.title}.`;

async function readSubscription() {
  const r = await fetch(`${API}/user/subscription`, { headers });
  if (!r.ok) throw new Error(`subscription HTTP ${r.status}`);
  const s = await r.json();
  return { tier: s.tier, character_count: s.character_count, character_limit: s.character_limit, remaining: s.character_limit - s.character_count };
}

async function campaignMain() {
  const { FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN: campaign } = await import('../src/ui/story/campaigns/fall-of-the-booking-centre/campaign.ts');
  const { resolveVoiceCastEntry } = await import('../src/ui/story/comic/voiceCast.ts');
  const pilot = JSON.parse(await readFile(MANIFEST, 'utf8')).clips;

  // 1. Build deterministic clip list grouped per encounter, chronological.
  const sharedClip = { clipId: SHARED_CLOSE_ID, encounterId: 'shared', speakerId: 'narrator', text: SHARED_CLOSE_TEXT, rel: 'shared/narrator-ready.mp3' };
  const groups = [{ encounterId: 'shared', clips: [sharedClip] }];
  const encounterMeta = [];
  for (const stage of campaign.stages) {
    stage.encounters.forEach((enc, idx) => {
      const clips = [];
      const push = (key, speakerId, text) => clips.push({ clipId: `${enc.id}:${key}`, encounterId: enc.id, speakerId, text, rel: `${enc.id}/${key.replace(':', '-')}.mp3` });
      if (enc.id === PILOT_ENCOUNTER) {
        // Pilot clips are reused untouched; only the stage intro line (not in pilot) is new.
        stage.introSequence?.lines.forEach((l, i) => push(`intro:${i}`, l.speakerId, l.text));
      } else {
        push('narrator-open', 'narrator', narratorOpenText(stage, enc));
        if (idx === 0) stage.introSequence?.lines.forEach((l, i) => push(`intro:${i}`, l.speakerId, l.text));
        enc.preMatchDialogue.lines.forEach((l, i) => push(`pre:${i}`, l.speakerId, l.text));
      }
      groups.push({ encounterId: enc.id, clips });
      encounterMeta.push({ stage, enc });
    });
  }

  // 2. Existing manifest for dedupe.
  let prev = { clips: {} };
  try { prev = JSON.parse(await readFile(CAMPAIGN_MANIFEST, 'utf8')); } catch { /* first run */ }

  const needsGen = async (c) => {
    const v = resolveVoiceCastEntry(c.speakerId);
    if (!v || !v.voiceId) return { skip: 'SILENT' };
    c.voice = v;
    c.hash = createHash('sha1').update(JSON.stringify({ text: ttsText(c.text), voiceId: v.voiceId, modelId: MODEL_ID, settings: v.settings })).digest('hex');
    const old = prev.clips?.[c.clipId];
    let ok = false;
    try { ok = (await stat(path.join(STORY_DIR, c.rel))).size > 0; } catch { /* missing */ }
    return { skip: old && old.status === 'GENERATED' && old.hash === c.hash && ok ? 'UNCHANGED' : null };
  };

  const before = await readSubscription();
  const maxChars = Math.max(0, before.remaining - SAFETY_FLOOR);
  console.log(`quota before: ${before.character_count}/${before.character_limit} remaining=${before.remaining} maxCharsToSpend=${maxChars}`);

  const results = {};
  let spent = 0, totalNeeded = 0, stopped = false, stopReason = null;
  for (const g of groups) {
    const pending = [];
    for (const c of g.clips) { const n = await needsGen(c); c.state = n.skip; if (!n.skip) pending.push(c); }
    const need = pending.reduce((a, c) => a + ttsText(c.text).length, 0);
    totalNeeded += need;
    const fits = !stopped && spent + need <= maxChars;
    if (!fits && need > 0 && !stopped) { stopped = true; stopReason = `encounter ${g.encounterId} needs ${need} chars; only ${maxChars - spent} budget left`; }
    for (const c of g.clips) {
      if (c.state === 'SILENT') { results[c.clipId] = { clipId: c.clipId, encounterId: c.encounterId, status: 'SILENT', speakerId: c.speakerId, text: c.text }; continue; }
      if (c.state === 'UNCHANGED') { results[c.clipId] = { ...prev.clips[c.clipId] }; continue; }
      if (!fits) { results[c.clipId] = { clipId: c.clipId, encounterId: c.encounterId, status: 'PENDING_QUOTA', speakerId: c.speakerId, voiceId: c.voice.voiceId, text: c.text, characters: ttsText(c.text).length, hash: c.hash }; continue; }
      const abs = path.join(STORY_DIR, c.rel);
      await mkdir(path.dirname(abs), { recursive: true });
      const res = await fetch(`${API}/text-to-speech/${c.voice.voiceId}?output_format=${OUTPUT_FORMAT}`, {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json', Accept: 'audio/mpeg' },
        body: JSON.stringify({ text: ttsText(c.text), model_id: MODEL_ID, voice_settings: c.voice.settings }),
      });
      if (!res.ok) {
        console.error(`FAILED ${c.clipId}: HTTP ${res.status}`);
        stopped = true; stopReason = `TTS HTTP ${res.status} on ${c.clipId}`; process.exitCode = 1;
        results[c.clipId] = { clipId: c.clipId, encounterId: c.encounterId, status: 'PENDING_QUOTA', speakerId: c.speakerId, voiceId: c.voice.voiceId, text: c.text, characters: ttsText(c.text).length, hash: c.hash };
        continue;
      }
      const buf = Buffer.from(await res.arrayBuffer());
      await writeFile(abs, buf);
      spent += ttsText(c.text).length;
      results[c.clipId] = {
        clipId: c.clipId, encounterId: c.encounterId, status: 'GENERATED', src: `/assets/audio/story/${c.rel}`,
        speakerId: c.speakerId, voiceId: c.voice.voiceId, voiceName: c.voice.voiceName, text: c.text,
        characters: ttsText(c.text).length, bytes: buf.length, durationMs: mp3DurationMs(buf), hash: c.hash,
      };
      console.log(`generated ${c.clipId} (${buf.length} B, ${results[c.clipId].durationMs} ms)`);
    }
  }

  // 3. Pilot aliases (S2-E1 files untouched) + shared closer aliases + narrator text for every encounter.
  const pilotAlias = (clipId, encounterId, pilotKey) => {
    const p = pilot[pilotKey];
    results[clipId] = { clipId, encounterId, status: 'GENERATED', aliasOf: `pilot:${pilotKey}`, src: `/assets/audio/story/s2-e1/${p.file}`, speakerId: p.speakerId, voiceId: p.voiceId, voiceName: p.voiceName, text: p.text, characters: p.characters, bytes: p.bytes, durationMs: p.durationMs, hash: p.hash };
  };
  pilotAlias(`${PILOT_ENCOUNTER}:narrator-open`, PILOT_ENCOUNTER, 's2-e1-narrator-01');
  pilotAlias(`${PILOT_ENCOUNTER}:pre:0`, PILOT_ENCOUNTER, 's2-e1-sws-01');
  pilotAlias(`${PILOT_ENCOUNTER}:pre:1`, PILOT_ENCOUNTER, 's2-e1-matt-01');
  pilotAlias(`${PILOT_ENCOUNTER}:narrator-close`, PILOT_ENCOUNTER, 's2-e1-narrator-02');
  const shared = results[SHARED_CLOSE_ID];
  for (const { enc } of encounterMeta) {
    if (enc.id === PILOT_ENCOUNTER) continue;
    const id = `${enc.id}:narrator-close`;
    results[id] = shared.status === 'GENERATED'
      ? { ...shared, clipId: id, encounterId: enc.id, aliasOf: SHARED_CLOSE_ID }
      : { clipId: id, encounterId: enc.id, status: 'PENDING_QUOTA', aliasOf: SHARED_CLOSE_ID, speakerId: 'narrator', text: SHARED_CLOSE_TEXT };
  }

  const after = await readSubscription();
  const clipList = Object.values(results);
  const generated = clipList.filter((c) => c.status === 'GENERATED');
  const pendingList = clipList.filter((c) => c.status === 'PENDING_QUOTA');
  const pendingChars = pendingList.filter((c) => !c.aliasOf).reduce((a, c) => a + (c.characters ?? 0), 0);
  const fullyVoiced = encounterMeta.filter(({ enc }) => clipList.filter((c) => c.encounterId === enc.id).every((c) => c.status === 'GENERATED' || c.status === 'SILENT')).map(({ enc }) => enc.id);

  const manifest = {
    schema: 1, campaignId: campaign.id, modelId: MODEL_ID, outputFormat: OUTPUT_FORMAT,
    licenseStatus: 'FREE_TIER_NON_COMMERCIAL_PREVIEW',
    quota: { before, after, safetyFloor: SAFETY_FLOOR, maxCharsToSpend: maxChars, charsSpentThisRun: spent, observedDelta: after.character_count - before.character_count },
    totals: { generatedClips: generated.length, pendingQuotaClips: pendingList.length, pendingUniqueChars: pendingChars, shortfallChars: Math.max(0, pendingChars - Math.max(0, maxChars - spent)), stopReason },
    fullyVoicedEncounters: fullyVoiced,
    clips: results,
  };
  await writeFile(CAMPAIGN_MANIFEST, JSON.stringify(manifest, null, 2) + '\n');

  // 4. Typed TS manifest for the UI (no secrets: only public paths/text).
  const slim = {};
  for (const c of clipList) {
    slim[c.clipId] = { clipId: c.clipId, encounterId: c.encounterId, status: c.status, speakerId: c.speakerId, text: c.text, ...(c.status === 'GENERATED' ? { src: c.src, durationMs: c.durationMs } : {}) };
  }
  const narratorText = {};
  for (const c of clipList) if (c.speakerId === 'narrator') narratorText[c.clipId] = c.text;
  const ts = `/* AUTO-GENERATED by scripts/generate-story-comic-audio.mjs --campaign. Do not edit by hand. */
export type CampaignClipStatus = 'GENERATED' | 'PENDING_QUOTA' | 'SILENT';
export interface CampaignAudioClip { clipId: string; encounterId: string; status: CampaignClipStatus; speakerId: string; text: string; src?: string; durationMs?: number; }
export interface CampaignAudioManifest {
  licenseStatus: 'FREE_TIER_NON_COMMERCIAL_PREVIEW';
  generatedClipCount: number;
  pendingQuotaClipCount: number;
  fullyVoicedEncounters: readonly string[];
  clips: Readonly<Record<string, CampaignAudioClip>>;
}
export const CAMPAIGN_AUDIO_MANIFEST: CampaignAudioManifest = ${JSON.stringify({ licenseStatus: manifest.licenseStatus, generatedClipCount: generated.length, pendingQuotaClipCount: pendingList.length, fullyVoicedEncounters: fullyVoiced, clips: slim }, null, 2)};

const NARRATOR_TEXT: Readonly<Record<string, string>> = ${JSON.stringify(narratorText, null, 2)};

/** Returns the playable clip only when status === 'GENERATED'. */
export function getGeneratedCampaignClip(clipId: string): { src: string; durationMs: number; speakerId: string } | undefined {
  const c = CAMPAIGN_AUDIO_MANIFEST.clips[clipId];
  if (!c || c.status !== 'GENERATED' || !c.src || typeof c.durationMs !== 'number') return undefined;
  return { src: c.src, durationMs: c.durationMs, speakerId: c.speakerId };
}

/** Canonical narrator open/close caption text for every encounter, including PENDING_QUOTA ones. */
export function getCampaignNarratorText(clipId: string): string | undefined {
  return NARRATOR_TEXT[clipId];
}
`;
  await writeFile(TS_MANIFEST, ts);

  console.log(`quota after: ${after.character_count}/${after.character_limit} (observed delta ${after.character_count - before.character_count}, script-counted spend ${spent})`);
  console.log(`generated clips=${generated.length} pending=${pendingList.length} pendingUniqueChars=${pendingChars} fullyVoiced=${fullyVoiced.length}: ${fullyVoiced.join(', ')}`);
  if (stopReason) console.log(`stopped: ${stopReason}`);
}

const runner = process.argv.includes('--campaign') ? campaignMain : main;
runner().catch((e) => { console.error('Generation failed:', e && e.message ? e.message : 'unknown error'); process.exit(1); });
