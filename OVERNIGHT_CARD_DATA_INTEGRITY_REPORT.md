# Overnight Card Data Integrity Report (Work Package E)

## Executed
- `CardView.tsx`: added `useEffect(() => setImageError(false), [resolvedArtUrl])` so reused instances (e.g. CardInspectorModal) recover from fallback state. Added Lucide mappings for `UserCheck, Key, CalendarX, Cable, Radio, AlertTriangle` (verified by test: each maps to its component; unknown -> Sparkles).
- Stage 9 Workstream A figures incorporated as given (79 scans / 74 playable variations / 64 valid playable / 10 filtered). Not re-measured by me.

## Findings (code reading, not execution)
- `cardCompatibilityValidator.ts:358-377`: engine `CardDefinition` omits `maxHealth`/`maxStamina`. Engine `abilities.ts` (lines ~1785, 2053) reads `maxHealth ?? maxStamina` and backfills, so omission is non-breaking; left unchanged (no confirmed bug). `stamina` is set to health for CHARACTERs.
- `VALID_EFFECTS` in `src/engine/card_importer.ts`: `GRANT_DAMAGE_SHIELD` / `RANDOM_CHAOS_EFFECT` finding is Worker 1's file; NOT modified. Recommend Worker 1 confirm whether imported cards using these are quarantined (HOLD) vs. accepted.
- No card stats, abilities, text, or HOLD items (Q1-Q8, E-23/25/27/28) touched.

## Test evidence
`node --import tsx --test src/ui/archive/tests/overnight_integrity_and_recovery.test.ts`: 8/8 pass.
