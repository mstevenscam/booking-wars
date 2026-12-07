# Overnight Code Quality Report (Work Package H)

## Low-risk changes made
1. `CardView.tsx`: image-error reset effect; 6 icon mappings (also normalised mixed line endings to LF in that file).
2. `savedDeckService.ts`: guarded storage read.
No visual design, gameplay, or engine changes. Verified by tsc (0 errors) and archive suite (665/665); no visual browser check performed.

## Technical-debt guide (from structure, not a rewrite)
Priority order, for `BattlefieldScreen.tsx` and `matchBridge.ts` (not opened in depth by me; recommendations are general):
1. Extract pure helpers/selectors (view-model derivation) from `BattlefieldScreen.tsx` into hooks/modules with unit tests — lowest risk.
2. Split `matchBridge.ts` by concern (match lifecycle, action dispatch, AI scheduling, persistence), keeping the public API as a facade; sequential edits per AGENTS.md shared-interface rule.
3. Isolate overlays/modals and animation/effect state into components.
4. Add behavioral tests around each extraction before moving code.
5. Replace remaining silent `catch {}` blocks with logged, user-surfaced warnings.
