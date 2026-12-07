# BOOKING WARS — STAGE 8 REMAINING WORK & FUTURE-WORK BACKLOG

**Project:** BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE  
**Workspace:** `/Users/stevensm/antigravity/Booking-Wars`  
**Date:** 2026-11-23  
**Important Boundary:** Nothing listed below was implemented in Stage 8. Every item below requires explicit future Director authorization before implementation.

---

## 1. Stage 8 Documented Limitations & Blocked Items

1. **10 Missing Official Card `.jpg` Artwork Files (`BLOCKED` Content Gap — Confirmed Unrecoverable Locally):**
   - Exhaustive searches across the workspace and all 69 `/tmp/booking_wars_*` / `/tmp/bw_*` backups (verified independently in `STAGE8_ARTWORK_RECOVERY_REPORT.md` and `STAGE8_SUBAGENT_ARTWORK_INVESTIGATION.md`) confirmed that these 10 files were never written to disk:
     `freelance_grip.jpg`, `audit_intern.jpg`, `prof_hendershot.jpg`, `senior_archivist.jpg`, `asset_drone.jpg`, `assistant_booking_coord.jpg`, `shotgun_boom_rig.jpg`, `lost_key_fob.jpg`, `double_booked_4b.jpg`, `emergency_coffee_stash.jpg`.
   - All 10 cards render cleanly via procedural SVG `<CardArtFallback />` in 2D (`CardView` + `BoardMinionTile`) and procedural canvas badges in 3D, and all registry paths/aliases are already wired so dropping future `1024×1024` `.jpg` files into `public/assets/cards/art/` will activate them automatically.
2. **Interactive Manual `FRIENDLY_SUPERVISOR` Targeting Modal (`BLOCKED` in Normal Gameplay):**
   - Live browser Gate 5 verified `Assistant Booking Coordinator` (`Happy Vicky`) auto-resolving `+2 Player Health` on deploy, and automated unit test `closure_acceptance_repairs.test.ts` (Test 3) verifies the underlying manual-target handler. However, zero cards in the approved 41-card pool set `requiresManualTarget: true` with `FRIENDLY_SUPERVISOR`, so an interactive manual `FRIENDLY_SUPERVISOR` prompt cannot trigger in normal gameplay unless a future approved card uses it.
3. **`UNDEAD SPENCER FRONT` (`10`-Shift `9/9` Imported Character) (`BLOCKED` in Current Live IndexedDB):**
   - Read-only Gate 6 verification on `http://localhost:3000/` confirmed the user's current live IndexedDB archive (`79` Historical Card Scans / `74` Digital Playable Variations) links `UNDEAD SPENCER FRONT.png` only to **`UNDEAD SPENCER`** (`1`-Shift Tech Policy). The historical Nov 20 `10`-Shift `9/9` character variation no longer exists in live IndexedDB.
4. **Height-Constrained Viewports (`<= 800px` Height: `1366×768`, `1280×800`, `1280×720`, `1024×768`, `900×700`):**
   - On desktop/laptop viewports with `<= 800px` height, the bottom hand fan overlaps the lower edge of the player bay row (documented honestly in `STAGE8_RESPONSIVE_VERIFICATION.md`; intentionally left un-shrunk in Stage 8 to preserve card legibility).

---

## 2. Frozen Director `HOLD` Decisions (Untouched in Stage 8)

All nine Director `HOLD` decisions (`Q1–Q8` and `E-28` from Stage 7 Gate 1) remain frozen and unchanged pending future designer sign-off.

---

## 3. Gameplay Text / Effect Observations Noted During Live Stage 8 Testing (Requires Future Design Review)

1. **`Assistant Booking Coordinator` (`bw-c-019`, *Happy Vicky*):** Printed card text states `"Restore 4 Player Health to your Supervisor"`, whereas live Gate 5 gameplay applied `+2 Player Health` (`19 → 21`). Needs designer decision on whether printed text or engine payload should be aligned.
2. **Imported `UNDEAD SPENCER` (`1`-Shift Policy in `Random 1`):** During Gate 7 (Tiers 4 & 5), playing `UNDEAD SPENCER` cleanly authorized `ACTIVE POLICY: UNDEAD SPENCER`, but friendly characters on board stayed at base Health (`2/2`, `4/4`) instead of visibly gaining `+2 Health this turn`. Needs future imported-card effect audit.

---

## 4. Separate Future-Work Backlog from Parallel Read-Only Sub-Agent Investigations

> All items below originate from the four strictly read-only Stage 8 parallel investigations. They are **outside Stage 8 scope** and prioritized for future commercial-polish / engineering stages.

### A. Artwork & Fallback Polish (from [STAGE8_SUBAGENT_ARTWORK_INVESTIGATION.md](file:///Users/stevensm/antigravity/Booking-Wars/STAGE8_SUBAGENT_ARTWORK_INVESTIGATION.md))
- **P1 — Generate or Supply the 10 Missing `1024×1024` `.jpg` Illustrations:** Place into `public/assets/cards/art/` with explicit Director authorization.
- **P2 — Reset `imageError` in `CardView.tsx:125` on `resolvedArtUrl` Change:** Match `BoardMinionTile.tsx:71-73` so reused `<CardView>` instances (e.g., `CardInspectorModal`) never get stuck in fallback mode.
- **P2 — Add Missing Lucide Icon Mappings in `CardView.tsx:60-78`:** Map `'UserCheck'`, `'Key'`, `'CalendarX'`, `'Cable'`, `'Radio'`, and `'AlertTriangle'` in `getIconComponent()` so fallback cards show specific icons rather than generic `Sparkles`.

### B. Master Card Registry & Data Integrity (from [STAGE8_SUBAGENT_CARD_REGISTRY_AUDIT.md](file:///Users/stevensm/antigravity/Booking-Wars/STAGE8_SUBAGENT_CARD_REGISTRY_AUDIT.md))
- **P1 — Add `c_stand_forest` (`Trip Hazard Zone`) to `CANONICAL_ABILITY_CATALOG`:** Currently hardcoded in `actions.ts:775,809` without a catalog entry.
- **P1 — Deduplicate `name` Collisions in `CANONICAL_ABILITY_CATALOG`:** `'Gaffer Tape Patch'` and `'Shift Help'` shadow secondary entries during name-based lookup in `cardBridge.ts:318`.
- **P2 — Imported Character `maxHealth`/`maxStamina` & Rarity Normalization:** `cardCompatibilityValidator.ts:358-377` omits `maxHealth`/`maxStamina` on imported `CHARACTER` definitions, and `normalizeRarity('RARE') → 'SUPERVISOR'` (`L442`) could conflict if an imported `RARE` card sets `isWorkStudy: true`.

### C. First-Time Player Experience & Commercial UX Polish (from [STAGE8_SUBAGENT_PLAYER_UX_AUDIT.md](file:///Users/stevensm/antigravity/Booking-Wars/STAGE8_SUBAGENT_PLAYER_UX_AUDIT.md))
- **P0 — Fix Department Display Name Contradictions (`UX-C01`, `CardView.tsx:91-110`):** `getDepartmentDisplayName` maps `CHAOS → "1/1"`, `TECH → "Student"`, `ADMIN → "Tech"`, `FACILITIES → "Anti Workstudy"`, `BOOKING → "CHAOS"`, contradicting raw department badges on `BoardMinionTile` and Deck Builder, and `CardView.tsx:104` labels all `CHARACTER` cards (including Supervisors/Faculty) `"Work Study"`.
- **P0 — Fix `Prof. Hendershot` Hardcoded `isExhausted: true` (`UX-C02`, `mock_controller.ts:225`):** Removes the misleading `"ON BREAK"` lock overlay in Collection and Deck Builder.
- **P0 — Fix Main Menu Mock Demo State Bleed & Accidental Demo Mode Entry (`UX-C05`):** Stop showing fake Turn 4 (`24/30` vs `19/30`) stats and `"Resume Battlefield Shift"` when no match is active or after a match ends.
- **P1 — Wire Remaining Settings Controls (`UX-C03`):** Wire `sfxEnabled`, `ambientAudio`, `combatSpeed`, `foilShimmer`, and `handoffCurtain` (5 of 6 settings currently unwired).
- **P1 — Surface AI Non-Combat Actions & Render Combat Log (`UX-C04`):** Trigger banner/toast feedback when AI plays Incidents/Policies/Equipment, and wire `showCombatLog` / `state.recentCombatLog`.
- **P1 — Standardize Health Stat Color & Live Rarity (`UX-C06..C08`):** Align Ruby Red (`CardView`) vs Emerald Green (`BoardMinionTile`) Health medallions, preserve live non-Supervisor rarities in `matchBridge.ts:453`, and improve `QueueConveyor` `RESERVE` discoverability and hand-fan click overlap.
- **P2 — Remove Prototype / Dev Chrome (`UX-C10`):** Hide `V1 Visual`, `[DEMO MODE]`, `Reset Demo`, `Sim Diagnostics` cheat drawer, and Phase 1B `CommandCenterScreen` from player-facing builds.

### D. Technical Debt & Performance Architecture (from [STAGE8_SUBAGENT_TECHNICAL_DEBT_AUDIT.md](file:///Users/stevensm/antigravity/Booking-Wars/STAGE8_SUBAGENT_TECHNICAL_DEBT_AUDIT.md))
- **Phase 1 (Highest Immediate Impact) — Lazy-Load Optional 3D Arena (`Battlefield3DCanvas`):** Decouple static `three` / `@react-three/fiber` imports from the default 2D bundle (`dist/assets/index-*.js` is currently `1,976.37 kB` raw / `500.08 kB` gzip) and audit 4 unused `package.json` dependencies (`@react-three/drei`, `motion`, `express`, `dotenv`).
- **Phase 2 — Main-Thread Re-Render Isolation & Timer Cleanup in `BattlefieldScreen.tsx`:** Stabilize inline props defeating `React.memo` during `pointermove` attack aiming, and track/clear all 26 `setTimeout` chains on unmount/match reset.
- **Phase 3 — Complete 3D GPU Material & Texture Disposal Hygiene:** Add eviction/disposal to `equipmentTextureCache` / `imageElementCache`, dispose per-popup `DamageBadge3D` materials, share `TacticalBaySocket` materials at module scope, remove 4 dead materials in `TabletopPlinth.tsx`, and dispose `useMemo` materials on unmount in `EquipmentBadge`, `environments/`, and `props/`.
- **Phase 4 — Incremental Modularization of `BattlefieldScreen.tsx` (`2,775` lines) & `matchBridge.ts` (`1,885` lines):** Extract cohesive sub-hooks/sub-components while preserving existing regression test contracts.
