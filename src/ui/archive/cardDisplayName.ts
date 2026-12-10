/**
 * BOOKING WARS — Non-Destructive Playable Card Display Name Cleanup (QA-005)
 *
 * Cleans raw scan filename suffixes (" FRONT", " copy", obvious filename typos)
 * and distinguishes the 5 duplicate Permanent Imported card name pairs using
 * their existing canonical card attributes (Shift cost, ability, or Supervisor
 * role) without mutating playableCardId, archive records, saved decks, stats,
 * or gameplay mechanics.
 */

export const IMPORTED_CARD_DISPLAY_NAME_OVERRIDES: Readonly<Record<string, string>> = {
  // Duplicate pair 1: BRAIN (6 Shift 4/5 vs 3 Shift 3/4)
  'play-1795454044682-revcf': 'BRAIN (6 Shift)',
  'play-1795460874897-n13ue': 'BRAIN (3 Shift)',

  // Duplicate pair 2: Fishing Vicky (Staging Order 1 vs Troubleshooting)
  'play-1795456325299-bxams': 'Fishing Vicky (Staging Order)',
  'play-1795460248386-0s8k6': 'Fishing Vicky (Troubleshooting)',

  // Duplicate pair 3: IMPOSTER MATT (Snow Day vs Timbits)
  'play-1795456374520-02iuj': 'IMPOSTER MATT (Snow Day)',
  'play-1795460377662-lz6ze': 'IMPOSTER MATT (Timbits)',

  // Duplicate pair 4: Spider mom (Gaffer Tape Patch vs Graduating)
  'play-1795456347873-6uoaa': 'Spider Mom (Gaffer Tape)',
  'play-1795460290939-43ldt': 'Spider Mom (Graduating)',

  // Duplicate pair 5: VR MATT (Admin Supervisor vs 10-Shift Tech Character)
  'play-1795456290785-5s55u': 'VR MATT (Supervisor)',
  'play-1795460211769-7byjd': 'VR MATT (10 Shift)',

  // Filename typo & copy suffix
  'play-1795460754838-n740n': 'TIMS EQUIPMENT',
};

/**
 * Returns the clean player-facing display name for a playable card.
 * Pure, deterministic, and non-destructive: leaves card IDs and underlying
 * archive records completely untouched.
 */
export function formatPlayableCardDisplayName(
  playableCardId: string | null | undefined,
  rawName: string | null | undefined
): string {
  const id = (playableCardId || '').trim();
  if (id && Object.prototype.hasOwnProperty.call(IMPORTED_CARD_DISPLAY_NAME_OVERRIDES, id)) {
    return IMPORTED_CARD_DISPLAY_NAME_OVERRIDES[id];
  }
  const trimmed = (rawName || '').trim();
  if (!trimmed) return 'Untitled Card';
  // Strip raw scan filename suffix " FRONT" (case-insensitive)
  const stripped = trimmed.replace(/\s+FRONT$/i, '').trim();
  return stripped || trimmed;
}
