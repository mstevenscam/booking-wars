/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Centralized Global Game Animation Speed & Combat Timing System
 *
 * Pure, deterministic timing profiles driven by:
 * - User's persisted `combatSpeed` setting ('extra_slow' | 'slow' | 'normal' | 'fast' | 'instant')
 * - OS/browser `prefers-reduced-motion: reduce` preference
 *
 * Guarantees:
 * - Zero new dependencies; safe in SSR/Node test environments.
 * - Extra Slow (0.25×) & Slow (0.5×) give deliberate visibility into every action & cascade.
 * - Normal (1.0×) preserves the standard cinematic pacing.
 * - Fast (2.0× / 0.65× duration) keeps gameplay crisp and understandable.
 * - Off ('instant') & Reduced-Motion modes minimize movement while preserving readable outcome feedback.
 */

import { normalizeCombatSpeed, type CombatSpeed } from '../settingsService';

export { normalizeCombatSpeed, type CombatSpeed };

export interface CombatSpeedMeta {
  value: CombatSpeed;
  label: string;
  multiplierLabel: string;
  speedMultiplier: number;
  durationScale: number;
  description: string;
}

export const COMBAT_SPEED_META: readonly CombatSpeedMeta[] = [
  {
    value: 'extra_slow',
    label: 'Extra Slow',
    multiplierLabel: '0.25×',
    speedMultiplier: 0.25,
    durationScale: 4.0,
    description: 'Watch every action.',
  },
  {
    value: 'slow',
    label: 'Slow',
    multiplierLabel: '0.5×',
    speedMultiplier: 0.5,
    durationScale: 2.0,
    description: 'Relaxed animation pacing.',
  },
  {
    value: 'normal',
    label: 'Normal',
    multiplierLabel: '1.0×',
    speedMultiplier: 1.0,
    durationScale: 1.0,
    description: 'Standard animation pacing.',
  },
  {
    value: 'fast',
    label: 'Fast',
    multiplierLabel: '2.0×',
    speedMultiplier: 2.0,
    durationScale: 0.65,
    description: 'Accelerated animations.',
  },
  {
    value: 'instant',
    label: 'Off',
    multiplierLabel: 'Off',
    speedMultiplier: 0,
    durationScale: 0.2,
    description: 'Skip animations.',
  },
] as const;

export function getCombatSpeedMeta(speed: CombatSpeed): CombatSpeedMeta {
  const normalized = normalizeCombatSpeed(speed, 'normal');
  return COMBAT_SPEED_META.find((item) => item.value === normalized) ?? COMBAT_SPEED_META[2];
}

export interface CombatTimingProfile {
  speed: CombatSpeed;
  reducedMotion: boolean;
  isInstant: boolean;
  /** Duration multiplier for timeouts & CSS animation durations (4.0 extra_slow, 2.0 slow, 1.0 normal, 0.65 fast, 0.2 instant) */
  scale: number;
  /** Logical animation speed multiplier for 3D continuous interpolation (0.25 extra_slow, 0.5 slow, 1.0 normal, 2.0 fast, 0 off/reduced) */
  speedMultiplier: number;

  // AI Attack 5-stage choreography
  aiAttackPrepMs: number;
  aiAttackTelegraphMs: number;
  aiAttackStrikeToImpactMs: number;
  aiAttackLungeDurationMs: number;
  aiAttackRecoveryMs: number;
  /** Exact timestamp (from t=0) when authoritative onExecuteAttack() executes for AI */
  aiAttackImpactAtMs: number;
  /** Exact timestamp when AI attack lock releases */
  aiAttackTotalLockMs: number;

  // Player Attack choreography (player already aimed, so snappy prep -> strike -> impact -> recovery)
  playerAttackPrepMs: number;
  playerAttackStrikeToImpactMs: number;
  playerAttackLungeDurationMs: number;
  playerAttackRecoveryMs: number;
  /** Exact timestamp (from t=0) when authoritative onExecuteAttack() executes for Player */
  playerAttackImpactAtMs: number;
  /** Exact timestamp when Player attack lock releases */
  playerAttackTotalLockMs: number;

  // Shared impact & state-reaction durations
  boardShudderMs: number;
  impactBurstMs: number;
  damageRecoilMs: number;
  defeatExitMs: number;
  moraleReactionMs: number;
  damagePopupTtlMs: number;
  counterPopupStaggerMs: number;
  bufferToHpStaggerMs: number;

  // Serialized AI pacing & per-action presentation holds
  aiInterActionDelayMs: number;
  aiRetryDelayMs: number;
  aiSummonHoldMs: number;
  aiEquipHoldMs: number;
  aiSpellBannerMs: number;
  aiSpellHoldMs: number;
  aiDirectStrikeHoldMs: number;
  aiDecisionHoldMs: number;
  aiQueueHoldMs: number;

  // Non-blocking cues & centralized board presentation durations
  abilityCueTtlMs: number;
  summonRevealMs: number;
  equipPulseMs: number;
  directStrikeBoltMs: number;
  policyEnactMs: number;
  policyRepealMs: number;
  slotReactionTtlMs: number;
  equipCalloutTtlMs: number;
  queueDisruptMs: number;
}

/**
 * Scales a baseline "normal" duration (in ms) cleanly using the active timing profile.
 */
export function scaleAnimationDurationMs(
  normalMs: number,
  timing: Pick<CombatTimingProfile, 'scale' | 'isInstant'>,
  minInstantMs: number = 0
): number {
  if (timing.isInstant) {
    return minInstantMs;
  }
  return Math.max(minInstantMs, Math.round(normalMs * timing.scale));
}

/**
 * Safely detects `(prefers-reduced-motion: reduce)` in browser environments.
 * Returns `false` in Node/SSR environments.
 */
export function detectPrefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

/**
 * Computes the complete timing profile for a given combatSpeed and reducedMotion state.
 */
export function getCombatTimingProfile(
  speed: CombatSpeed = 'normal',
  reducedMotion: boolean = false
): CombatTimingProfile {
  const safeSpeed = normalizeCombatSpeed(speed, 'normal');

  if (reducedMotion) {
    const aiAttackPrepMs = 20;
    const aiAttackTelegraphMs = 60;
    const aiAttackStrikeToImpactMs = 20;
    const aiAttackRecoveryMs = 100;
    const aiAttackImpactAtMs = aiAttackPrepMs + aiAttackTelegraphMs + aiAttackStrikeToImpactMs;
    const aiAttackTotalLockMs = aiAttackImpactAtMs + aiAttackRecoveryMs;

    const playerAttackPrepMs = 0;
    const playerAttackStrikeToImpactMs = 20;
    const playerAttackRecoveryMs = 70;
    const playerAttackImpactAtMs = playerAttackPrepMs + playerAttackStrikeToImpactMs;
    const playerAttackTotalLockMs = playerAttackImpactAtMs + playerAttackRecoveryMs;

    return {
      speed: safeSpeed,
      reducedMotion: true,
      isInstant: true,
      scale: 0.15,
      speedMultiplier: 0,

      aiAttackPrepMs,
      aiAttackTelegraphMs,
      aiAttackStrikeToImpactMs,
      aiAttackLungeDurationMs: 60,
      aiAttackRecoveryMs,
      aiAttackImpactAtMs,
      aiAttackTotalLockMs,

      playerAttackPrepMs,
      playerAttackStrikeToImpactMs,
      playerAttackLungeDurationMs: 60,
      playerAttackRecoveryMs,
      playerAttackImpactAtMs,
      playerAttackTotalLockMs,

      boardShudderMs: 0,
      impactBurstMs: 140,
      damageRecoilMs: 100,
      defeatExitMs: 100,
      moraleReactionMs: 160,
      damagePopupTtlMs: 950,
      counterPopupStaggerMs: 40,
      bufferToHpStaggerMs: 40,

      aiInterActionDelayMs: 140,
      aiRetryDelayMs: 100,
      aiSummonHoldMs: 150,
      aiEquipHoldMs: 140,
      aiSpellBannerMs: 360,
      aiSpellHoldMs: 380,
      aiDirectStrikeHoldMs: 160,
      aiDecisionHoldMs: 120,
      aiQueueHoldMs: 120,

      abilityCueTtlMs: 950,
      summonRevealMs: 120,
      equipPulseMs: 120,
      directStrikeBoltMs: 120,
      policyEnactMs: 80,
      policyRepealMs: 60,
      slotReactionTtlMs: 102,
      equipCalloutTtlMs: 173,
      queueDisruptMs: 140,
    };
  }

  if (safeSpeed === 'instant') {
    const aiAttackPrepMs = 35;
    const aiAttackTelegraphMs = 65;
    const aiAttackStrikeToImpactMs = 45;
    const aiAttackRecoveryMs = 95;
    const aiAttackImpactAtMs = aiAttackPrepMs + aiAttackTelegraphMs + aiAttackStrikeToImpactMs;
    const aiAttackTotalLockMs = aiAttackImpactAtMs + aiAttackRecoveryMs;

    const playerAttackPrepMs = 0;
    const playerAttackStrikeToImpactMs = 40;
    const playerAttackRecoveryMs = 75;
    const playerAttackImpactAtMs = playerAttackPrepMs + playerAttackStrikeToImpactMs;
    const playerAttackTotalLockMs = playerAttackImpactAtMs + playerAttackRecoveryMs;

    return {
      speed: 'instant',
      reducedMotion: false,
      isInstant: true,
      scale: 0.2,
      speedMultiplier: 0,

      aiAttackPrepMs,
      aiAttackTelegraphMs,
      aiAttackStrikeToImpactMs,
      aiAttackLungeDurationMs: 120,
      aiAttackRecoveryMs,
      aiAttackImpactAtMs,
      aiAttackTotalLockMs,

      playerAttackPrepMs,
      playerAttackStrikeToImpactMs,
      playerAttackLungeDurationMs: 110,
      playerAttackRecoveryMs,
      playerAttackImpactAtMs,
      playerAttackTotalLockMs,

      boardShudderMs: 0,
      impactBurstMs: 160,
      damageRecoilMs: 120,
      defeatExitMs: 120,
      moraleReactionMs: 180,
      damagePopupTtlMs: 850,
      counterPopupStaggerMs: 45,
      bufferToHpStaggerMs: 45,

      aiInterActionDelayMs: 120,
      aiRetryDelayMs: 90,
      aiSummonHoldMs: 160,
      aiEquipHoldMs: 150,
      aiSpellBannerMs: 280,
      aiSpellHoldMs: 310,
      aiDirectStrikeHoldMs: 180,
      aiDecisionHoldMs: 110,
      aiQueueHoldMs: 110,

      abilityCueTtlMs: 800,
      summonRevealMs: 140,
      equipPulseMs: 140,
      directStrikeBoltMs: 150,
      policyEnactMs: 80,
      policyRepealMs: 60,
      slotReactionTtlMs: 136,
      equipCalloutTtlMs: 230,
      queueDisruptMs: 140,
    };
  }

  if (safeSpeed === 'fast') {
    const aiAttackPrepMs = 120;
    const aiAttackTelegraphMs = 180;
    const aiAttackStrikeToImpactMs = 145;
    const aiAttackRecoveryMs = 255;
    const aiAttackImpactAtMs = aiAttackPrepMs + aiAttackTelegraphMs + aiAttackStrikeToImpactMs;
    const aiAttackTotalLockMs = aiAttackImpactAtMs + aiAttackRecoveryMs;

    const playerAttackPrepMs = 60;
    const playerAttackStrikeToImpactMs = 135;
    const playerAttackRecoveryMs = 215;
    const playerAttackImpactAtMs = playerAttackPrepMs + playerAttackStrikeToImpactMs;
    const playerAttackTotalLockMs = playerAttackImpactAtMs + playerAttackRecoveryMs;

    return {
      speed: 'fast',
      reducedMotion: false,
      isInstant: false,
      scale: 0.65,
      speedMultiplier: 2.0,

      aiAttackPrepMs,
      aiAttackTelegraphMs,
      aiAttackStrikeToImpactMs,
      aiAttackLungeDurationMs: 360,
      aiAttackRecoveryMs,
      aiAttackImpactAtMs,
      aiAttackTotalLockMs,

      playerAttackPrepMs,
      playerAttackStrikeToImpactMs,
      playerAttackLungeDurationMs: 340,
      playerAttackRecoveryMs,
      playerAttackImpactAtMs,
      playerAttackTotalLockMs,

      boardShudderMs: 240,
      impactBurstMs: 340,
      damageRecoilMs: 300,
      defeatExitMs: 300,
      moraleReactionMs: 320,
      damagePopupTtlMs: 1100,
      counterPopupStaggerMs: 120,
      bufferToHpStaggerMs: 120,

      aiInterActionDelayMs: 340,
      aiRetryDelayMs: 210,
      aiSummonHoldMs: 460,
      aiEquipHoldMs: 380,
      aiSpellBannerMs: 680,
      aiSpellHoldMs: 720,
      aiDirectStrikeHoldMs: 400,
      aiDecisionHoldMs: 280,
      aiQueueHoldMs: 280,

      abilityCueTtlMs: 1100,
      summonRevealMs: 460,
      equipPulseMs: 360,
      directStrikeBoltMs: 360,
      policyEnactMs: 300,
      policyRepealMs: 250,
      slotReactionTtlMs: 442,
      equipCalloutTtlMs: 748,
      queueDisruptMs: 442,
    };
  }

  if (safeSpeed === 'slow') {
    const aiAttackPrepMs = 360;
    const aiAttackTelegraphMs = 560;
    const aiAttackStrikeToImpactMs = 440;
    const aiAttackRecoveryMs = 760;
    const aiAttackImpactAtMs = aiAttackPrepMs + aiAttackTelegraphMs + aiAttackStrikeToImpactMs;
    const aiAttackTotalLockMs = aiAttackImpactAtMs + aiAttackRecoveryMs;

    const playerAttackPrepMs = 190;
    const playerAttackStrikeToImpactMs = 400;
    const playerAttackRecoveryMs = 650;
    const playerAttackImpactAtMs = playerAttackPrepMs + playerAttackStrikeToImpactMs;
    const playerAttackTotalLockMs = playerAttackImpactAtMs + playerAttackRecoveryMs;

    return {
      speed: 'slow',
      reducedMotion: false,
      isInstant: false,
      scale: 2.0,
      speedMultiplier: 0.5,

      aiAttackPrepMs,
      aiAttackTelegraphMs,
      aiAttackStrikeToImpactMs,
      aiAttackLungeDurationMs: 1040,
      aiAttackRecoveryMs,
      aiAttackImpactAtMs,
      aiAttackTotalLockMs,

      playerAttackPrepMs,
      playerAttackStrikeToImpactMs,
      playerAttackLungeDurationMs: 960,
      playerAttackRecoveryMs,
      playerAttackImpactAtMs,
      playerAttackTotalLockMs,

      boardShudderMs: 640,
      impactBurstMs: 960,
      damageRecoilMs: 840,
      defeatExitMs: 840,
      moraleReactionMs: 900,
      damagePopupTtlMs: 2800,
      counterPopupStaggerMs: 360,
      bufferToHpStaggerMs: 320,

      aiInterActionDelayMs: 1040,
      aiRetryDelayMs: 300,
      aiSummonHoldMs: 1360,
      aiEquipHoldMs: 1120,
      aiSpellBannerMs: 1900,
      aiSpellHoldMs: 2000,
      aiDirectStrikeHoldMs: 1120,
      aiDecisionHoldMs: 840,
      aiQueueHoldMs: 840,

      abilityCueTtlMs: 2800,
      summonRevealMs: 1360,
      equipPulseMs: 1000,
      directStrikeBoltMs: 1000,
      policyEnactMs: 920,
      policyRepealMs: 760,
      slotReactionTtlMs: 1360,
      equipCalloutTtlMs: 2300,
      queueDisruptMs: 1360,
    };
  }

  if (safeSpeed === 'extra_slow') {
    const aiAttackPrepMs = 720;
    const aiAttackTelegraphMs = 1120;
    const aiAttackStrikeToImpactMs = 880;
    const aiAttackRecoveryMs = 1520;
    const aiAttackImpactAtMs = aiAttackPrepMs + aiAttackTelegraphMs + aiAttackStrikeToImpactMs;
    const aiAttackTotalLockMs = aiAttackImpactAtMs + aiAttackRecoveryMs;

    const playerAttackPrepMs = 380;
    const playerAttackStrikeToImpactMs = 800;
    const playerAttackRecoveryMs = 1300;
    const playerAttackImpactAtMs = playerAttackPrepMs + playerAttackStrikeToImpactMs;
    const playerAttackTotalLockMs = playerAttackImpactAtMs + playerAttackRecoveryMs;

    return {
      speed: 'extra_slow',
      reducedMotion: false,
      isInstant: false,
      scale: 4.0,
      speedMultiplier: 0.25,

      aiAttackPrepMs,
      aiAttackTelegraphMs,
      aiAttackStrikeToImpactMs,
      aiAttackLungeDurationMs: 2080,
      aiAttackRecoveryMs,
      aiAttackImpactAtMs,
      aiAttackTotalLockMs,

      playerAttackPrepMs,
      playerAttackStrikeToImpactMs,
      playerAttackLungeDurationMs: 1920,
      playerAttackRecoveryMs,
      playerAttackImpactAtMs,
      playerAttackTotalLockMs,

      boardShudderMs: 1280,
      impactBurstMs: 1920,
      damageRecoilMs: 1680,
      defeatExitMs: 1680,
      moraleReactionMs: 1800,
      damagePopupTtlMs: 5600,
      counterPopupStaggerMs: 720,
      bufferToHpStaggerMs: 640,

      aiInterActionDelayMs: 2080,
      aiRetryDelayMs: 300,
      aiSummonHoldMs: 2720,
      aiEquipHoldMs: 2240,
      aiSpellBannerMs: 3800,
      aiSpellHoldMs: 4000,
      aiDirectStrikeHoldMs: 2240,
      aiDecisionHoldMs: 1680,
      aiQueueHoldMs: 1680,

      abilityCueTtlMs: 5600,
      summonRevealMs: 2720,
      equipPulseMs: 2000,
      directStrikeBoltMs: 2000,
      policyEnactMs: 1840,
      policyRepealMs: 1520,
      slotReactionTtlMs: 2720,
      equipCalloutTtlMs: 4600,
      queueDisruptMs: 2720,
    };
  }

  // Default: 'normal' (1.0x cinematic, deliberate, readable pacing)
  const aiAttackPrepMs = 180;
  const aiAttackTelegraphMs = 280;
  const aiAttackStrikeToImpactMs = 220;
  const aiAttackRecoveryMs = 380;
  const aiAttackImpactAtMs = aiAttackPrepMs + aiAttackTelegraphMs + aiAttackStrikeToImpactMs;
  const aiAttackTotalLockMs = aiAttackImpactAtMs + aiAttackRecoveryMs;

  const playerAttackPrepMs = 95;
  const playerAttackStrikeToImpactMs = 200;
  const playerAttackRecoveryMs = 325;
  const playerAttackImpactAtMs = playerAttackPrepMs + playerAttackStrikeToImpactMs;
  const playerAttackTotalLockMs = playerAttackImpactAtMs + playerAttackRecoveryMs;

  return {
    speed: 'normal',
    reducedMotion: false,
    isInstant: false,
    scale: 1.0,
    speedMultiplier: 1.0,

    aiAttackPrepMs,
    aiAttackTelegraphMs,
    aiAttackStrikeToImpactMs,
    aiAttackLungeDurationMs: 520,
    aiAttackRecoveryMs,
    aiAttackImpactAtMs,
    aiAttackTotalLockMs,

    playerAttackPrepMs,
    playerAttackStrikeToImpactMs,
    playerAttackLungeDurationMs: 480,
    playerAttackRecoveryMs,
    playerAttackImpactAtMs,
    playerAttackTotalLockMs,

    boardShudderMs: 320,
    impactBurstMs: 480,
    damageRecoilMs: 420,
    defeatExitMs: 420,
    moraleReactionMs: 450,
    damagePopupTtlMs: 1400,
    counterPopupStaggerMs: 180,
    bufferToHpStaggerMs: 160,

    aiInterActionDelayMs: 520,
    aiRetryDelayMs: 300,
    aiSummonHoldMs: 680,
    aiEquipHoldMs: 560,
    aiSpellBannerMs: 950,
    aiSpellHoldMs: 1000,
    aiDirectStrikeHoldMs: 560,
    aiDecisionHoldMs: 420,
    aiQueueHoldMs: 420,

    abilityCueTtlMs: 1400,
    summonRevealMs: 680,
    equipPulseMs: 500,
    directStrikeBoltMs: 500,
    policyEnactMs: 460,
    policyRepealMs: 380,
    slotReactionTtlMs: 680,
    equipCalloutTtlMs: 1150,
    queueDisruptMs: 680,
  };
}
