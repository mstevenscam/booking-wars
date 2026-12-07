/**
 * Sound Effect Assignment Registry (SFX Version 2 — Downloaded Sound Library)
 *
 * Central maintainable registry mapping gameplay events, Shift Length 1–10 tiers,
 * ability IDs, and individual card template IDs to downloaded WAV assets in
 * `public/assets/audio/effect/`.
 *
 * Preserves full traceability to original filenames and provides safe fallbacks
 * without mutating engine or card definitions.
 */

import { normalizeShiftLevel, getShiftWeightTier, type ShiftWeightTier } from './sfxSynth';

export type SfxCategory =
  | 'CARD_DEPLOYMENT'
  | 'CHARACTER_COMBAT'
  | 'CARD_MECHANICS'
  | 'GAME_EVENTS'
  | 'UNUSED';

export type SfxEventId =
  | 'CARD_DEPLOY_LIGHT'
  | 'CARD_DEPLOY_MEDIUM'
  | 'CARD_DEPLOY_HEAVY'
  | 'CARD_DEPLOY_SIGNATURE'
  | 'SUPERVISOR_DEPLOY'
  | 'ATTACK_INITIATE'
  | 'ATTACK_INITIATE_HEAVY'
  | 'ATTACK_IMPACT'
  | 'ATTACK_IMPACT_HEAVY'
  | 'SHIELD_BLOCK'
  | 'CHARACTER_DEFEAT'
  | 'EQUIPMENT_ATTACH'
  | 'EQUIPMENT_DESTROY'
  | 'INCIDENT_PLAY'
  | 'POLICY_PLAY'
  | 'HEAL'
  | 'BUFF'
  | 'DEBUFF'
  | 'SHIELD_APPLY'
  | 'DIRECT_STRIKE'
  | 'TURN_START'
  | 'MATCH_VICTORY'
  | 'MATCH_DEFEAT';

export interface SfxLibraryAsset {
  assetId: string;
  filename: string;
  assetPath: string;
  descriptiveName: string;
  category: SfxCategory;
  durationSec: number;
  sampleRate: number;
  channels: number;
  fileSizeBytes: number;
  used: boolean;
  notes: string;
}

export interface SfxPlaybackSpec {
  soundId: string;
  assetId: string;
  assetPath: string;
  filename: string;
  descriptiveName: string;
  eventId: SfxEventId;
  gain: number;
  playbackRate: number;
  offsetSec: number;
  maxDurationSec: number;
  fadeOutSec: number;
  reason: string;
}

export interface CardSfxContext {
  templateId?: string | null;
  cardType?: 'CHARACTER' | 'EQUIPMENT' | 'INCIDENT' | 'POLICY' | string;
  shiftCost?: number;
  isSupervisor?: boolean;
  abilityId?: string | null;
  abilityName?: string | null;
}

const EFFECT_BASE_PATH = '/assets/audio/effect';

/**
 * Complete inventory of all 29 downloaded WAV files in `public/assets/audio/effect/`.
 * Original filenames are preserved verbatim.
 */
export const SFX_LIBRARY_ASSETS: readonly SfxLibraryAsset[] = [
  {
    assetId: 'av_alliance_arrows_impact',
    filename: 'AV_AllianceArrows_Impact.wav',
    assetPath: `${EFFECT_BASE_PATH}/AV_AllianceArrows_Impact.wav`,
    descriptiveName: 'Light Wooden Contact (Alliance Arrows)',
    category: 'CARD_DEPLOYMENT',
    durationSec: 0.90,
    sampleRate: 48000,
    channels: 2,
    fileSizeBytes: 172304,
    used: true,
    notes: 'Crisp light woody/feathered contact; scaled for Shift 1–3 deployments.',
  },
  {
    assetId: 'av_horde_arrows_impact',
    filename: 'AV_HordeArrows_Impact.wav',
    assetPath: `${EFFECT_BASE_PATH}/AV_HordeArrows_Impact.wav`,
    descriptiveName: 'Punchy Impact Volley (Horde Arrows)',
    category: 'CHARACTER_COMBAT',
    durationSec: 1.29,
    sampleRate: 48000,
    channels: 2,
    fileSizeBytes: 248672,
    used: true,
    notes: 'Fuller wooden impact; used for Shift 4–6 deployments and standard attack impacts.',
  },
  {
    assetId: 'av_ballista_launch',
    filename: 'AV_Ballista_Launch.wav',
    assetPath: `${EFFECT_BASE_PATH}/AV_Ballista_Launch.wav`,
    descriptiveName: 'Mechanical Tension Latch (Ballista Launch)',
    category: 'CARD_MECHANICS',
    durationSec: 1.42,
    sampleRate: 48000,
    channels: 2,
    fileSizeBytes: 272408,
    used: true,
    notes: 'Mechanical wooden/metallic latch snap; default Equipment attachment sound.',
  },
  {
    assetId: 'av_ballista_bolt_1',
    filename: 'AV_BallistaBolt_Launch_1.wav',
    assetPath: `${EFFECT_BASE_PATH}/AV_BallistaBolt_Launch_1.wav`,
    descriptiveName: 'Attack Whoosh Variant 1 (Ballista Bolt 1)',
    category: 'CHARACTER_COMBAT',
    durationSec: 2.42,
    sampleRate: 48000,
    channels: 2,
    fileSizeBytes: 463896,
    used: true,
    notes: 'Fast whistling air-slice whoosh for attack launch pool.',
  },
  {
    assetId: 'av_ballista_bolt_2',
    filename: 'AV_BallistaBolt_Launch_2.wav',
    assetPath: `${EFFECT_BASE_PATH}/AV_BallistaBolt_Launch_2.wav`,
    descriptiveName: 'Attack Whoosh Variant 2 (Ballista Bolt 2)',
    category: 'CHARACTER_COMBAT',
    durationSec: 2.50,
    sampleRate: 48000,
    channels: 2,
    fileSizeBytes: 479600,
    used: true,
    notes: 'Brighter breathy air-slice whoosh for attack launch pool.',
  },
  {
    assetId: 'av_ballista_bolt_3',
    filename: 'AV_BallistaBolt_Launch_3.wav',
    assetPath: `${EFFECT_BASE_PATH}/AV_BallistaBolt_Launch_3.wav`,
    descriptiveName: 'Attack Whoosh Variant 3 (Ballista Bolt 3)',
    category: 'CHARACTER_COMBAT',
    durationSec: 2.30,
    sampleRate: 48000,
    channels: 2,
    fileSizeBytes: 441044,
    used: true,
    notes: 'Deeper punchy bolt whoosh for attack launch pool.',
  },
  {
    assetId: 'av_catapult_launch',
    filename: 'AV_Catapult_Launch.wav',
    assetPath: `${EFFECT_BASE_PATH}/AV_Catapult_Launch.wav`,
    descriptiveName: 'Heavy Mechanical Clamp (Catapult Launch)',
    category: 'CARD_MECHANICS',
    durationSec: 1.06,
    sampleRate: 48000,
    channels: 2,
    fileSizeBytes: 204124,
    used: true,
    notes: 'Heavy wooden/iron clamp; used for Shockproof Flight Case and subtle Turn Advance.',
  },
  {
    assetId: 'mecha_illidan_impact',
    filename: 'HeroSkin_MechaIllidan_10l_SocketIn_FX_Impact_Sound.wav',
    assetPath: `${EFFECT_BASE_PATH}/HeroSkin_MechaIllidan_10l_SocketIn_FX_Impact_Sound.wav`,
    descriptiveName: 'Signature Battlefield Crash (Mecha Socket Impact)',
    category: 'CARD_DEPLOYMENT',
    durationSec: 2.75,
    sampleRate: 48000,
    channels: 2,
    fileSizeBytes: 528244,
    used: true,
    notes: 'Massive hydraulic/metallic slam for Shift 10 deployment, Direct Strike, and Emergency Power Surge.',
  },
  {
    assetId: 'dragon_wing_flap',
    filename: 'Dragon_Wing_Flap_Large_Attack_Underlay.wav',
    assetPath: `${EFFECT_BASE_PATH}/Dragon_Wing_Flap_Large_Attack_Underlay.wav`,
    descriptiveName: 'Heavy Air-Displacement Lunge (Dragon Wing Flap)',
    category: 'CHARACTER_COMBAT',
    durationSec: 2.17,
    sampleRate: 48000,
    channels: 1,
    fileSizeBytes: 208248,
    used: true,
    notes: 'Large leathery air rush for heavy/Supervisor attack launches.',
  },
  {
    assetId: 'four_hooves_attack',
    filename: 'FourHooves_C_Attack.wav',
    assetPath: `${EFFECT_BASE_PATH}/FourHooves_C_Attack.wav`,
    descriptiveName: 'Rapid Courier Sprint (Four Hooves)',
    category: 'CARD_DEPLOYMENT',
    durationSec: 1.48,
    sampleRate: 48000,
    channels: 1,
    fileSizeBytes: 142052,
    used: true,
    notes: 'Rapid percussive gallop assigned to Waitlist Courier (Rush + Infiltration).',
  },
  {
    assetId: 'ice_elemental_attack',
    filename: 'IceElemental_Underlay_Attack.wav',
    assetPath: `${EFFECT_BASE_PATH}/IceElemental_Underlay_Attack.wav`,
    descriptiveName: 'Crystalline Shield / Shatter (Ice Elemental)',
    category: 'CARD_MECHANICS',
    durationSec: 2.38,
    sampleRate: 48000,
    channels: 1,
    fileSizeBytes: 228514,
    used: true,
    notes: 'Crisp crystalline deflect/shatter for Shield Block, Shield Apply, and Equipment Destroy.',
  },
  {
    assetId: 'rock_elemental_attack',
    filename: 'RockElemental_Underlay_Attack.wav',
    assetPath: `${EFFECT_BASE_PATH}/RockElemental_Underlay_Attack.wav`,
    descriptiveName: 'Heavy Stone Slam (Rock Elemental)',
    category: 'CARD_DEPLOYMENT',
    durationSec: 1.78,
    sampleRate: 48000,
    channels: 1,
    fileSizeBytes: 171158,
    used: true,
    notes: 'Heavy granite crunch for Shift 7–9 deployments and heavy attack impacts.',
  },
  {
    assetId: 'underwater_scooter_attack',
    filename: 'Underwater_Scooter_Underlay_Attack.wav',
    assetPath: `${EFFECT_BASE_PATH}/Underwater_Scooter_Underlay_Attack.wav`,
    descriptiveName: 'Motorized Mechanical Rig (Scooter Propulsion)',
    category: 'CARD_MECHANICS',
    durationSec: 2.29,
    sampleRate: 48000,
    channels: 1,
    fileSizeBytes: 220300,
    used: true,
    notes: 'Whirring mechanical propulsion assigned to Expedited Dolly Rig.',
  },
  {
    assetId: 'voidwalker_attack',
    filename: 'Voidwalker_Underlay_Attack.wav',
    assetPath: `${EFFECT_BASE_PATH}/Voidwalker_Underlay_Attack.wav`,
    descriptiveName: 'Clock-Out Dissipation (Voidwalker)',
    category: 'CHARACTER_COMBAT',
    durationSec: 3.92,
    sampleRate: 48000,
    channels: 1,
    fileSizeBytes: 376526,
    used: true,
    notes: 'Hollow ghostly fade-out assigned to character defeat / clock-out.',
  },
  {
    assetId: 'stinger_ace_hunter_kreen',
    filename: 'AceHunterKreen_Play_Stinger.wav',
    assetPath: `${EFFECT_BASE_PATH}/AceHunterKreen_Play_Stinger.wav`,
    descriptiveName: 'Urgent Incident Brass (Ace Hunter Kreen)',
    category: 'CARD_MECHANICS',
    durationSec: 6.41,
    sampleRate: 48000,
    channels: 2,
    fileSizeBytes: 1230764,
    used: true,
    notes: 'Dramatic tense brass/strings; trimmed for Incident authorization and Prof Helena Thorne.',
  },
  {
    assetId: 'stinger_akali',
    filename: 'Akali_Play_Stinger.wav',
    assetPath: `${EFFECT_BASE_PATH}/Akali_Play_Stinger.wav`,
    descriptiveName: 'Commanding Supervisor Drums (Akali)',
    category: 'CARD_DEPLOYMENT',
    durationSec: 6.11,
    sampleRate: 48000,
    channels: 2,
    fileSizeBytes: 1172992,
    used: true,
    notes: 'Heavy war-drums; default Supervisor arrival and Evelyn Frost (Cage Marshal).',
  },
  {
    assetId: 'stinger_akama_prime',
    filename: 'AkamaPrime_Play_Stinger.wav',
    assetPath: `${EFFECT_BASE_PATH}/AkamaPrime_Play_Stinger.wav`,
    descriptiveName: 'Heroic Victory Fanfare (Akama Prime)',
    category: 'GAME_EVENTS',
    durationSec: 6.79,
    sampleRate: 48000,
    channels: 2,
    fileSizeBytes: 1304044,
    used: true,
    notes: 'Triumphant ascending orchestral brass fanfare for Match Victory.',
  },
  {
    assetId: 'stinger_akama',
    filename: 'Akama_Play_Stinger.wav',
    assetPath: `${EFFECT_BASE_PATH}/Akama_Play_Stinger.wav`,
    descriptiveName: 'Tactical Debuff Sting (Akama)',
    category: 'CARD_MECHANICS',
    durationSec: 6.04,
    sampleRate: 48000,
    channels: 2,
    fileSizeBytes: 1159356,
    used: true,
    notes: 'Stealthy edgy tension sting for debuffs, silences, and schedule holds.',
  },
  {
    assetId: 'stinger_alar',
    filename: 'Alar_Play_Stinger.wav',
    assetPath: `${EFFECT_BASE_PATH}/Alar_Play_Stinger.wav`,
    descriptiveName: 'Restorative Shimmer Surge (Alar)',
    category: 'CARD_MECHANICS',
    durationSec: 6.05,
    sampleRate: 48000,
    channels: 2,
    fileSizeBytes: 1162628,
    used: true,
    notes: 'Bright choral/bell surge for healing and morale restoration.',
  },
  {
    assetId: 'stinger_alexstrasza',
    filename: 'Alexstrasza_Play_Stinger.wav',
    assetPath: `${EFFECT_BASE_PATH}/Alexstrasza_Play_Stinger.wav`,
    descriptiveName: 'Executive Brass Arrival (Alexstrasza)',
    category: 'CARD_DEPLOYMENT',
    durationSec: 8.79,
    sampleRate: 48000,
    channels: 2,
    fileSizeBytes: 1686764,
    used: true,
    notes: 'Majestic soaring horns assigned to Sloane Mercer, Lead Scheduler.',
  },
  {
    assetId: 'stinger_altruis',
    filename: 'Altruis_Play_Stinger.wav',
    assetPath: `${EFFECT_BASE_PATH}/Altruis_Play_Stinger.wav`,
    descriptiveName: 'Aggressive Chaos Brass (Altruis)',
    category: 'CARD_DEPLOYMENT',
    durationSec: 5.94,
    sampleRate: 48000,
    channels: 2,
    fileSizeBytes: 1140524,
    used: true,
    notes: 'Dark intense brass drive assigned to Zeke Sterling, Chaos Director.',
  },
  {
    assetId: 'stinger_amara',
    filename: 'Amara_Play_Stinger.wav',
    assetPath: `${EFFECT_BASE_PATH}/Amara_Play_Stinger.wav`,
    descriptiveName: 'Uplifting Rally Swell (Amara)',
    category: 'CARD_MECHANICS',
    durationSec: 5.59,
    sampleRate: 48000,
    channels: 2,
    fileSizeBytes: 1073324,
    used: true,
    notes: 'Warm radiant brass/strings for stat buffs and Avery Chen, Floor Coordinator.',
  },
  {
    assetId: 'stinger_amet',
    filename: 'Amet_Play_Stinger.wav',
    assetPath: `${EFFECT_BASE_PATH}/Amet_Play_Stinger.wav`,
    descriptiveName: 'Institutional Policy Decree (Amet)',
    category: 'CARD_MECHANICS',
    durationSec: 7.29,
    sampleRate: 48000,
    channels: 2,
    fileSizeBytes: 1400716,
    used: true,
    notes: 'Grand stately horn fanfare for Policy activations and Marcus Vance, Systems Architect.',
  },
  {
    assetId: 'stinger_amikwe',
    filename: 'Amikwe_Play_Stinger.wav',
    assetPath: `${EFFECT_BASE_PATH}/Amikwe_Play_Stinger.wav`,
    descriptiveName: 'Somber Match Defeat (Amikwe)',
    category: 'GAME_EVENTS',
    durationSec: 9.73,
    sampleRate: 48000,
    channels: 2,
    fileSizeBytes: 1868028,
    used: true,
    notes: 'Deep somber descending strings and brass for Match Defeat.',
  },
  {
    assetId: 'underwater_attack_1',
    filename: 'Underwater_Attack_Underlay_1.wav',
    assetPath: `${EFFECT_BASE_PATH}/Underwater_Attack_Underlay_1.wav`,
    descriptiveName: 'Sub-Aquatic Surge 1 (Unused)',
    category: 'UNUSED',
    durationSec: 3.52,
    sampleRate: 48000,
    channels: 2,
    fileSizeBytes: 676244,
    used: false,
    notes: 'Muffled underwater bubble surge; thematic mismatch for sandstone booking centre.',
  },
  {
    assetId: 'underwater_attack_2',
    filename: 'Underwater_Attack_Underlay_2.wav',
    assetPath: `${EFFECT_BASE_PATH}/Underwater_Attack_Underlay_2.wav`,
    descriptiveName: 'Sub-Aquatic Surge 2 (Unused)',
    category: 'UNUSED',
    durationSec: 3.83,
    sampleRate: 48000,
    channels: 2,
    fileSizeBytes: 735436,
    used: false,
    notes: 'Deep watery splash-surge; thematic mismatch for indoor tabletop.',
  },
  {
    assetId: 'underwater_attack_3',
    filename: 'Underwater_Attack_Underlay_3.wav',
    assetPath: `${EFFECT_BASE_PATH}/Underwater_Attack_Underlay_3.wav`,
    descriptiveName: 'Sub-Aquatic Surge 3 (Unused)',
    category: 'UNUSED',
    durationSec: 3.95,
    sampleRate: 48000,
    channels: 2,
    fileSizeBytes: 759044,
    used: false,
    notes: 'Deep aquatic bubble-boom; thematic mismatch for BOOKING WARS.',
  },
  {
    assetId: 'stinger_anka',
    filename: 'Anka_Play_Stinger.wav',
    assetPath: `${EFFECT_BASE_PATH}/Anka_Play_Stinger.wav`,
    descriptiveName: 'Creepy Pizzicato Suspense (Unused)',
    category: 'UNUSED',
    durationSec: 7.75,
    sampleRate: 48000,
    channels: 2,
    fileSizeBytes: 1488776,
    used: false,
    notes: 'Too spooky/horror-themed for standard office gameplay; kept auditionable.',
  },
  {
    assetId: 'stinger_arch_witch_willow',
    filename: 'ArchWitchWillow_Play_Stinger.wav',
    assetPath: `${EFFECT_BASE_PATH}/ArchWitchWillow_Play_Stinger.wav`,
    descriptiveName: 'Gothic Witch Swirl (Unused)',
    category: 'UNUSED',
    durationSec: 7.74,
    sampleRate: 48000,
    channels: 2,
    fileSizeBytes: 1486140,
    used: false,
    notes: 'Dark supernatural horror motif clashes with warm sandstone-and-brass aesthetic.',
  },
] as const;

const ASSET_BY_ID = new Map<string, SfxLibraryAsset>(
  SFX_LIBRARY_ASSETS.map((a) => [a.assetId, a])
);

export function getLibraryAssetById(assetId: string): SfxLibraryAsset | undefined {
  return ASSET_BY_ID.get(assetId);
}

function makeSpec(
  soundId: string,
  assetId: string,
  eventId: SfxEventId,
  opts: {
    gain: number;
    playbackRate?: number;
    offsetSec?: number;
    maxDurationSec: number;
    fadeOutSec?: number;
    reason: string;
  }
): SfxPlaybackSpec {
  const asset = ASSET_BY_ID.get(assetId);
  if (!asset) {
    throw new Error(`Unknown SFX assetId: ${assetId}`);
  }
  return {
    soundId,
    assetId: asset.assetId,
    assetPath: asset.assetPath,
    filename: asset.filename,
    descriptiveName: asset.descriptiveName,
    eventId,
    gain: opts.gain,
    playbackRate: opts.playbackRate ?? 1.0,
    offsetSec: opts.offsetSec ?? 0,
    maxDurationSec: opts.maxDurationSec,
    fadeOutSec: opts.fadeOutSec ?? 0.14,
    reason: opts.reason,
  };
}

/** Randomized pool for standard character attack launches to avoid repetition. */
export const ATTACK_LAUNCH_POOL: readonly SfxPlaybackSpec[] = [
  makeSpec('attack_launch_1', 'av_ballista_bolt_1', 'ATTACK_INITIATE', {
    gain: 0.62,
    playbackRate: 1.05,
    offsetSec: 0.02,
    maxDurationSec: 0.68,
    fadeOutSec: 0.16,
    reason: 'Standard attack launch variant 1 (whistling air whoosh)',
  }),
  makeSpec('attack_launch_2', 'av_ballista_bolt_2', 'ATTACK_INITIATE', {
    gain: 0.64,
    playbackRate: 1.04,
    offsetSec: 0.02,
    maxDurationSec: 0.68,
    fadeOutSec: 0.16,
    reason: 'Standard attack launch variant 2 (brighter air whoosh)',
  }),
  makeSpec('attack_launch_3', 'av_ballista_bolt_3', 'ATTACK_INITIATE', {
    gain: 0.60,
    playbackRate: 1.02,
    offsetSec: 0.01,
    maxDurationSec: 0.68,
    fadeOutSec: 0.16,
    reason: 'Standard attack launch variant 3 (punchier bolt whoosh)',
  }),
];

/** Default playback spec for every gameplay SFX event. */
export const SFX_EVENT_DEFAULTS: Record<SfxEventId, SfxPlaybackSpec> = {
  CARD_DEPLOY_LIGHT: makeSpec('deploy_light', 'av_alliance_arrows_impact', 'CARD_DEPLOY_LIGHT', {
    gain: 0.48,
    playbackRate: 1.12,
    offsetSec: 0.01,
    maxDurationSec: 0.44,
    fadeOutSec: 0.12,
    reason: 'Shift 1–3 light unassuming wooden contact',
  }),
  CARD_DEPLOY_MEDIUM: makeSpec('deploy_medium', 'av_horde_arrows_impact', 'CARD_DEPLOY_MEDIUM', {
    gain: 0.68,
    playbackRate: 1.02,
    offsetSec: 0.01,
    maxDurationSec: 0.72,
    fadeOutSec: 0.14,
    reason: 'Shift 4–6 medium substantial card deployment',
  }),
  CARD_DEPLOY_HEAVY: makeSpec('deploy_heavy', 'rock_elemental_attack', 'CARD_DEPLOY_HEAVY', {
    gain: 0.86,
    playbackRate: 0.96,
    offsetSec: 0.01,
    maxDurationSec: 1.25,
    fadeOutSec: 0.2,
    reason: 'Shift 7–9 heavy granite/stone arrival',
  }),
  CARD_DEPLOY_SIGNATURE: makeSpec('deploy_signature', 'mecha_illidan_impact', 'CARD_DEPLOY_SIGNATURE', {
    gain: 0.95,
    playbackRate: 1.0,
    offsetSec: 0,
    maxDurationSec: 2.15,
    fadeOutSec: 0.28,
    reason: 'Shift 10 signature battlefield crash',
  }),
  SUPERVISOR_DEPLOY: makeSpec('supervisor_default', 'stinger_akali', 'SUPERVISOR_DEPLOY', {
    gain: 0.68,
    playbackRate: 1.0,
    offsetSec: 0.38,
    maxDurationSec: 3.2,
    fadeOutSec: 0.45,
    reason: 'Default commanding percussion arrival for Supervisors',
  }),
  ATTACK_INITIATE: ATTACK_LAUNCH_POOL[0],
  ATTACK_INITIATE_HEAVY: makeSpec('attack_launch_heavy', 'dragon_wing_flap', 'ATTACK_INITIATE_HEAVY', {
    gain: 0.78,
    playbackRate: 1.0,
    offsetSec: 0.01,
    maxDurationSec: 0.92,
    fadeOutSec: 0.2,
    reason: 'Heavy air-displacement lunge for Shift >= 6 or Supervisor attacks',
  }),
  ATTACK_IMPACT: makeSpec('attack_impact', 'av_horde_arrows_impact', 'ATTACK_IMPACT', {
    gain: 0.78,
    playbackRate: 1.04,
    offsetSec: 0.01,
    maxDurationSec: 0.68,
    fadeOutSec: 0.14,
    reason: 'Punchy combat impact synchronized with lunge hit frame',
  }),
  ATTACK_IMPACT_HEAVY: makeSpec('attack_impact_heavy', 'rock_elemental_attack', 'ATTACK_IMPACT_HEAVY', {
    gain: 0.88,
    playbackRate: 0.95,
    offsetSec: 0.01,
    maxDurationSec: 0.9,
    fadeOutSec: 0.18,
    reason: 'Heavy stone-crunch impact for high-damage strikes',
  }),
  SHIELD_BLOCK: makeSpec('shield_block', 'ice_elemental_attack', 'SHIELD_BLOCK', {
    gain: 0.72,
    playbackRate: 1.06,
    offsetSec: 0.04,
    maxDurationSec: 0.9,
    fadeOutSec: 0.18,
    reason: 'Crystalline deflect for Buffer / Divine Lanyard absorption',
  }),
  CHARACTER_DEFEAT: makeSpec('character_defeat', 'voidwalker_attack', 'CHARACTER_DEFEAT', {
    gain: 0.7,
    playbackRate: 1.04,
    offsetSec: 0.04,
    maxDurationSec: 1.45,
    fadeOutSec: 0.35,
    reason: 'Hollow spectral dissipation on character defeat / clock-out',
  }),
  EQUIPMENT_ATTACH: makeSpec('equipment_attach', 'av_ballista_launch', 'EQUIPMENT_ATTACH', {
    gain: 0.74,
    playbackRate: 1.02,
    offsetSec: 0.01,
    maxDurationSec: 0.85,
    fadeOutSec: 0.16,
    reason: 'Mechanical tension snap & metallic/wooden latch for Equipment',
  }),
  EQUIPMENT_DESTROY: makeSpec('equipment_destroy', 'ice_elemental_attack', 'EQUIPMENT_DESTROY', {
    gain: 0.78,
    playbackRate: 0.92,
    offsetSec: 0.04,
    maxDurationSec: 1.05,
    fadeOutSec: 0.2,
    reason: 'Hardware shatter for Equipment recall/destruction',
  }),
  INCIDENT_PLAY: makeSpec('incident_default', 'stinger_ace_hunter_kreen', 'INCIDENT_PLAY', {
    gain: 0.62,
    playbackRate: 1.02,
    offsetSec: 0.02,
    maxDurationSec: 1.65,
    fadeOutSec: 0.35,
    reason: 'Urgent dramatic brass hit for Incident authorization',
  }),
  POLICY_PLAY: makeSpec('policy_default', 'stinger_amet', 'POLICY_PLAY', {
    gain: 0.64,
    playbackRate: 1.0,
    offsetSec: 0.08,
    maxDurationSec: 2.15,
    fadeOutSec: 0.4,
    reason: 'Stately institutional horn decree for Policy activation',
  }),
  HEAL: makeSpec('heal_restorative', 'stinger_alar', 'HEAL', {
    gain: 0.62,
    playbackRate: 1.04,
    offsetSec: 0.06,
    maxDurationSec: 1.85,
    fadeOutSec: 0.38,
    reason: 'Bright shimmering choral/bell surge for healing & morale restore',
  }),
  BUFF: makeSpec('buff_uplift', 'stinger_amara', 'BUFF', {
    gain: 0.58,
    playbackRate: 1.04,
    offsetSec: 0.08,
    maxDurationSec: 1.55,
    fadeOutSec: 0.35,
    reason: 'Warm uplifting brass swell for stat buffs',
  }),
  DEBUFF: makeSpec('debuff_tactical', 'stinger_akama', 'DEBUFF', {
    gain: 0.6,
    playbackRate: 1.02,
    offsetSec: 0.22,
    maxDurationSec: 1.45,
    fadeOutSec: 0.32,
    reason: 'Stealthy tense minor sting for debuffs, silences, and audits',
  }),
  SHIELD_APPLY: makeSpec('shield_apply', 'ice_elemental_attack', 'SHIELD_APPLY', {
    gain: 0.62,
    playbackRate: 1.12,
    offsetSec: 0.04,
    maxDurationSec: 0.82,
    fadeOutSec: 0.18,
    reason: 'Bright crystalline shimmer for protective shield application',
  }),
  DIRECT_STRIKE: makeSpec('direct_strike', 'mecha_illidan_impact', 'DIRECT_STRIKE', {
    gain: 0.96,
    playbackRate: 1.0,
    offsetSec: 0,
    maxDurationSec: 1.95,
    fadeOutSec: 0.28,
    reason: 'Signature heavy hydraulic/metallic smash for Direct Strike',
  }),
  TURN_START: makeSpec('turn_advance', 'av_catapult_launch', 'TURN_START', {
    gain: 0.28,
    playbackRate: 1.25,
    offsetSec: 0.02,
    maxDurationSec: 0.35,
    fadeOutSec: 0.1,
    reason: 'Subtle wooden desk ratchet for shift/turn handover',
  }),
  MATCH_VICTORY: makeSpec('match_victory', 'stinger_akama_prime', 'MATCH_VICTORY', {
    gain: 0.74,
    playbackRate: 1.0,
    offsetSec: 0.24,
    maxDurationSec: 5.5,
    fadeOutSec: 0.6,
    reason: 'Heroic ascending orchestral brass fanfare for Match Victory',
  }),
  MATCH_DEFEAT: makeSpec('match_defeat', 'stinger_amikwe', 'MATCH_DEFEAT', {
    gain: 0.72,
    playbackRate: 1.0,
    offsetSec: 0.04,
    maxDurationSec: 5.5,
    fadeOutSec: 0.65,
    reason: 'Somber descending strings and brass for Match Defeat',
  }),
};

/**
 * Individual Card-ID Overrides (Official Set 1 signatures).
 * Applied only where card identity or mechanic genuinely warrants a bespoke sound.
 */
export const SFX_CARD_ID_OVERRIDES: Readonly<Record<string, SfxPlaybackSpec>> = {
  'bw-s1-001': makeSpec('supervisor_avery_chen', 'stinger_amara', 'SUPERVISOR_DEPLOY', {
    gain: 0.68,
    playbackRate: 1.0,
    offsetSec: 0.08,
    maxDurationSec: 3.2,
    fadeOutSec: 0.45,
    reason: 'Avery Chen (Floor Coordinator): radiant rallying brass for team +1/+1 buff',
  }),
  'bw-s1-002': makeSpec('supervisor_marcus_vance', 'stinger_amet', 'SUPERVISOR_DEPLOY', {
    gain: 0.68,
    playbackRate: 1.0,
    offsetSec: 0.08,
    maxDurationSec: 3.4,
    fadeOutSec: 0.45,
    reason: 'Marcus Vance (Systems Architect): stately institutional horn fanfare',
  }),
  'bw-s1-003': makeSpec('supervisor_evelyn_frost', 'stinger_akali', 'SUPERVISOR_DEPLOY', {
    gain: 0.7,
    playbackRate: 1.0,
    offsetSec: 0.38,
    maxDurationSec: 3.2,
    fadeOutSec: 0.45,
    reason: 'Evelyn Frost (Cage Marshal): commanding war-drum lockdown arrival',
  }),
  'bw-s1-004': makeSpec('supervisor_sloane_mercer', 'stinger_alexstrasza', 'SUPERVISOR_DEPLOY', {
    gain: 0.68,
    playbackRate: 1.0,
    offsetSec: 0.04,
    maxDurationSec: 3.6,
    fadeOutSec: 0.5,
    reason: 'Sloane Mercer (Lead Scheduler): soaring executive brass arrival',
  }),
  'bw-s1-005': makeSpec('supervisor_zeke_sterling', 'stinger_altruis', 'SUPERVISOR_DEPLOY', {
    gain: 0.7,
    playbackRate: 1.0,
    offsetSec: 0.1,
    maxDurationSec: 3.2,
    fadeOutSec: 0.45,
    reason: 'Zeke Sterling (Chaos Director): intense aggressive brass for Rush + Exposé',
  }),
  'bw-s1-007': makeSpec('card_waitlist_courier', 'four_hooves_attack', 'CARD_DEPLOY_LIGHT', {
    gain: 0.64,
    playbackRate: 1.06,
    offsetSec: 0.01,
    maxDurationSec: 0.85,
    fadeOutSec: 0.15,
    reason: 'Waitlist Courier: rapid percussive sprint for Rush + Infiltration',
  }),
  'bw-s1-009': makeSpec('card_helena_thorne', 'stinger_ace_hunter_kreen', 'CARD_DEPLOY_MEDIUM', {
    gain: 0.66,
    playbackRate: 1.0,
    offsetSec: 0.02,
    maxDurationSec: 2.5,
    fadeOutSec: 0.4,
    reason: 'Prof Helena Thorne: tense dramatic stinger for First Responder disruptor',
  }),
  'bw-s1-014': makeSpec('card_dolly_rig', 'underwater_scooter_attack', 'EQUIPMENT_ATTACH', {
    gain: 0.68,
    playbackRate: 1.05,
    offsetSec: 0.01,
    maxDurationSec: 1.15,
    fadeOutSec: 0.2,
    reason: 'Expedited Dolly Rig: whirring motorized mechanical rig',
  }),
  'bw-s1-015': makeSpec('card_flight_case', 'av_catapult_launch', 'EQUIPMENT_ATTACH', {
    gain: 0.78,
    playbackRate: 0.96,
    offsetSec: 0.02,
    maxDurationSec: 0.95,
    fadeOutSec: 0.16,
    reason: 'Shockproof Flight Case: heavy wooden/iron armored latch thump',
  }),
  'bw-s1-022': makeSpec('card_power_surge', 'mecha_illidan_impact', 'INCIDENT_PLAY', {
    gain: 0.9,
    playbackRate: 1.04,
    offsetSec: 0,
    maxDurationSec: 1.85,
    fadeOutSec: 0.25,
    reason: 'Emergency Power Surge: high-voltage metallic crash for hard removal',
  }),
};

/**
 * Ability-ID Overrides mapped to canonical engine ability IDs.
 */
export const SFX_ABILITY_OVERRIDES: Readonly<Record<string, SfxEventId>> = {
  ABILITY_VAC_TIME: 'HEAL',
  ABILITY_DIVINE_LANYARD: 'SHIELD_APPLY',
  ABILITY_CAGE_LOCKDOWN: 'SHIELD_APPLY',
  ABILITY_WORKAROUND: 'EQUIPMENT_DESTROY',
  ABILITY_FADER_CORRODER: 'DEBUFF',
  ABILITY_STRICT_AUDIT: 'DEBUFF',
  ABILITY_RESERVATION_HOLD: 'DEBUFF',
  ABILITY_WORK_BFF: 'BUFF',
  ABILITY_BENCH_TEST: 'BUFF',
  ABILITY_FIELD_PROMOTION: 'BUFF',
  ABILITY_HELPING_HAND: 'BUFF',
  ABILITY_REDBULL_CHUG: 'BUFF',
  ABILITY_RABBIT_IN_A_HAT: 'BUFF',
  ABILITY_DISCIPLINARY_DISMISSAL: 'DIRECT_STRIKE',
};

/**
 * Resolves a graduated Shift Length 1–10 deployment spec using the downloaded library.
 * Shift 1–2 remain light & unassuming; Shift 4–6 gain fuller presence;
 * Shift 7–9 slam with heavy stone crunch; Shift 10 crashes with the signature impact.
 */
export function resolveShiftDeploySpec(shiftCost: number): SfxPlaybackSpec {
  const level = normalizeShiftLevel(shiftCost);
  const tier: ShiftWeightTier = getShiftWeightTier(level);

  if (level >= 10) {
    return {
      ...SFX_EVENT_DEFAULTS.CARD_DEPLOY_SIGNATURE,
      soundId: 'deploy_shift_10',
      reason: 'Shift 10 signature battlefield crash',
    };
  }

  if (tier === 'HIGH') {
    // Shift 7, 8, 9 -> graduated Rock Elemental slam
    const t = (level - 7) / 2; // 0, 0.5, 1
    return {
      ...SFX_EVENT_DEFAULTS.CARD_DEPLOY_HEAVY,
      soundId: `deploy_shift_${level}`,
      gain: Number((0.8 + t * 0.12).toFixed(2)),
      playbackRate: Number((1.04 - t * 0.1).toFixed(2)),
      maxDurationSec: Number((1.05 + t * 0.35).toFixed(2)),
      reason: `Shift ${level} heavy stone deployment`,
    };
  }

  if (tier === 'MEDIUM') {
    // Shift 4, 5, 6 -> graduated Horde Arrows fuller wooden impact
    const t = (level - 4) / 2; // 0, 0.5, 1
    return {
      ...SFX_EVENT_DEFAULTS.CARD_DEPLOY_MEDIUM,
      soundId: `deploy_shift_${level}`,
      gain: Number((0.62 + t * 0.14).toFixed(2)),
      playbackRate: Number((1.06 - t * 0.08).toFixed(2)),
      maxDurationSec: Number((0.62 + t * 0.22).toFixed(2)),
      reason: `Shift ${level} medium wooden impact deployment`,
    };
  }

  // Shift 1, 2, 3 -> graduated Alliance Arrows light crisp contact
  const t = (level - 1) / 2; // 0, 0.5, 1
  return {
    ...SFX_EVENT_DEFAULTS.CARD_DEPLOY_LIGHT,
    soundId: `deploy_shift_${level}`,
    gain: Number((0.4 + t * 0.14).toFixed(2)),
    playbackRate: Number((1.16 - t * 0.1).toFixed(2)),
    maxDurationSec: Number((0.36 + t * 0.16).toFixed(2)),
    reason: `Shift ${level} light unassuming wooden contact`,
  };
}

let attackLaunchCursor = 0;

/**
 * Resolves a gameplay event into its playback spec, supporting deterministic or
 * rotating variant pools for repetitive actions like attack launches.
 */
export function resolveSfxForEvent(
  eventId: SfxEventId,
  variantIndex?: number
): SfxPlaybackSpec {
  if (eventId === 'ATTACK_INITIATE') {
    const idx =
      typeof variantIndex === 'number'
        ? Math.abs(Math.floor(variantIndex)) % ATTACK_LAUNCH_POOL.length
        : attackLaunchCursor++ % ATTACK_LAUNCH_POOL.length;
    return ATTACK_LAUNCH_POOL[idx];
  }
  return SFX_EVENT_DEFAULTS[eventId];
}

/**
 * Resolves an ability trigger cue (by canonical abilityId or trigger/event text)
 * into a playback spec, or null if no dedicated ability sound applies.
 */
export function resolveSfxForAbility(
  abilityId?: string | null,
  abilityNameOrText?: string | null
): SfxPlaybackSpec | null {
  if (abilityId && SFX_ABILITY_OVERRIDES[abilityId]) {
    return resolveSfxForEvent(SFX_ABILITY_OVERRIDES[abilityId]);
  }
  const text = (abilityNameOrText ?? '').toLowerCase();
  if (!text) return null;
  if (text.includes('divine lanyard') || text.includes('shield') || text.includes('buffer') || text.includes('lockdown')) {
    return resolveSfxForEvent('SHIELD_BLOCK');
  }
  if (text.includes('heal') || text.includes('vac time') || text.includes('coffee break') || text.includes('morale')) {
    return resolveSfxForEvent('HEAL');
  }
  if (text.includes('destroy') && text.includes('equipment')) {
    return resolveSfxForEvent('EQUIPMENT_DESTROY');
  }
  if (text.includes('silence') || text.includes('exhaust') || text.includes('audit') || text.includes('delay') || text.includes('hold')) {
    return resolveSfxForEvent('DEBUFF');
  }
  if (text.includes('+') || text.includes('buff') || text.includes('promotion') || text.includes('work bff') || text.includes('bench test') || text.includes('helping hand') || text.includes('espresso')) {
    return resolveSfxForEvent('BUFF');
  }
  return null;
}

/**
 * Resolves the authoritative SFX for playing any active card (Official Set 1 or Imported).
 * Priority order:
 *   1. Exact Card-ID Override (`templateId`)
 *   2. Card Type (`EQUIPMENT` -> attach, `POLICY` -> policy, `INCIDENT` -> ability override or incident)
 *   3. Supervisor Character -> `SUPERVISOR_DEPLOY`
 *   4. Standard Character -> Graduated Shift Length 1–10 deployment
 */
export function resolveSfxForCard(card: CardSfxContext): SfxPlaybackSpec {
  const templateId = card.templateId?.trim();
  if (templateId && SFX_CARD_ID_OVERRIDES[templateId]) {
    return SFX_CARD_ID_OVERRIDES[templateId];
  }

  const cardType = (card.cardType ?? 'CHARACTER').toUpperCase();
  if (cardType === 'EQUIPMENT') {
    return resolveSfxForEvent('EQUIPMENT_ATTACH');
  }
  if (cardType === 'POLICY') {
    return resolveSfxForEvent('POLICY_PLAY');
  }
  if (cardType === 'INCIDENT') {
    const abilityOverride = resolveSfxForAbility(card.abilityId, card.abilityName);
    if (abilityOverride) return abilityOverride;
    return resolveSfxForEvent('INCIDENT_PLAY');
  }

  if (card.isSupervisor) {
    return resolveSfxForEvent('SUPERVISOR_DEPLOY');
  }

  return resolveShiftDeploySpec(card.shiftCost ?? 2);
}

export function getAllAssignedSfxSpecs(): SfxPlaybackSpec[] {
  return [
    ...Object.values(SFX_EVENT_DEFAULTS),
    ...ATTACK_LAUNCH_POOL.slice(1),
    ...Object.values(SFX_CARD_ID_OVERRIDES),
  ];
}
