# BOOKING WARS — STAGE 8 BASELINE & GATE 0 AUDIT (`STAGE8_BASELINE.md`)

**Project:** BOOKING WARS: The Battle for the Booking Centre  
**Workspace:** `/Users/stevensm/antigravity/Booking-Wars`  
**Captured At:** `2026-11-23T18:00:36Z` (`2026-11-23T13:00:36-05:00`)  
**Pre-Stage-8 Physical Backup:** `/tmp/booking_wars_stage8_pre_backup/` *(verified intact: excludes `node_modules` & `dist`; contains `src/`, 12 card art `.jpg`s in `public/assets/cards/art/`, and all 57 root `.md` files)*  
**Live Dev Server (`http://localhost:3000/`):** Running cleanly (`c1f08d11-f933-451b-ae00-5c88ad14d326/task-25636`, Vite `v8.3.8`)

---

## 1. VERIFIED AUTOMATED & BUILD BASELINE (GATE 0 READ-ONLY EXECUTION)

| Check | Command | Exact Result |
|---|---|---|
| **Full Automated Test Suite** | `node --import tsx --test "src/**/tests/**/*.test.ts"` | **1,129 / 1,129 PASS** across **370 suites** (`0` fail, `0` cancelled, `0` skipped, `2,237.75ms`) |
| **TypeScript Type Check** | `npx tsc --noEmit` | **0 errors** (exit code `0`) |
| **Production Build** | `npm run build` | **PASS** (`473ms`; `dist/index.html` `1.00 kB`, `index-CCi1uZIq.css` `231.14 kB`, `web-CVcSNKK7.js` `392.10 kB`, `index-89OZF_bg.js` `1,975.61 kB` / `499.98 kB` gzip) |

---

## 2. GOVERNING DECISIONS, REPAIRS COMPLETED & UNDOCUMENTED WORK

### Completed Prior to Stage 8 (Documented in Stage 7 / Root Reports)
- **Stage 7 Gates 2–6 (`STAGE_7_FINAL_IMPLEMENTATION_REPORT.md`):**
  - **Decision A (Polished 2D Default + Retained 3D Toggle):** 2D Board is the default view mode; `2D BOARD / 3D ARENA` toggle and all 3D themes (`Film Studio`, `Rental Centre`, `Christmas Fantasy`) are retained over canonical shared state, with upgraded 6-light illumination and persistent canvas texture caching.
  - **Decision B (`DOODLE FRONT` Option 1A):** Normalized `SELF -> ANY_FRIENDLY_CHARACTER` manual targeting while keeping `ABILITY_COFFEE_BREAK` payload and printed text untouched (`Q1` details remain frozen on `HOLD`).
  - **Decision C (`Q8` Partial Approval):** Initial `Dave, Patch Bay Maestro` (`bw-c-001`) `+2` staminaBuffer, `First-Year Audit Intern` (`bw-c-010`) `2/3` Health, and `Prof. Hendershot` (`bw-c-011`) `3/5` Health preserved through `cardBridge` -> engine -> `recalculateCharacterStats`.
  - **Stage 7 Gate 4 (`E-1..E-30`):** 24 defects repaired, 2 verified intact, 4 explicitly frozen on `HOLD` (`E-23`, `E-25`, `E-27`, `E-28`).
  - **Stage 7 Gate 6 Independent Review (`hydrogen-stage7-gate6`):** `ACCEPT` (`12/12 PASS`, baseline at Stage 7 close: `1,126 / 1,126` tests across `369` suites).

### Completed Post-Stage 7 But Not Yet Documented in the 6 Canonical Root Reports (Gate 1 Target)
- **Final Gameplay Acceptance Audit Browser Pass A (`2026-11-20T19:39Z–20:09Z`, `0ffa11b1`):**
  - Inventoried live Collection & Archive (`41` playable cards = `22` Official + `19` Imported including newly active `ANIME LIGHT METER`; `64` historical scans / `62.7 MB` IndexedDB).
  - Played 2D Main-Menu Match #1 (`bw-match-1476`, `Audit Random Match 1`, `FIRST_YEAR`, `FILM_STUDIO`, Turns 1–7 until `DOODLE FRONT` soft-lock) and Match #2 (`bw-match-1066`, `Audit Random Match 2`, `TECHNOLOGIST`, `RENTAL_CENTRE`, Turns 1–12 to `SHIFT CITATION` Defeat `0–21 HP`).
  - Exposed: (a) `.battlefield-table-tilted` Chromium 2D pointer-click no-op on `START SHIFT`, `END TURN`, `RESERVE`, 2D bays, and `QueueConveyor` tickets; (b) `DOODLE FRONT` raw ID prompt `play-1794936285427-ydpie`; (c) legacy imported Work Study cards (e.g. `DIANA`) missing `isWorkStudy: true` for `ANIME LIGHT METER`.
- **Phase 6 Surgical Repairs (`sonnet-audit-fixer`, `Claude Sonnet 5.5`):**
  - Modified `src/index.css` (flattened `.battlefield-table-tilted` to `transform: none`), `EndTurnButton.tsx`, `QueueConveyor.tsx`, `BattlefieldScreen.tsx`, `matchBridge.ts`, `cardCompatibilityValidator.ts`, and added `src/ui/archive/tests/final_audit_repairs.test.ts` (**3/3 pass**, bringing baseline from `1,126 / 369` to **`1,129 / 370`**).
- **Final Gameplay Acceptance Audit Browser Pass B (`2026-11-20T20:16Z–21:07Z`, `db5ff22a`):**
  - Launched 2D Main-Menu Match #3 (`bw-match-7174`, `Audit Coverage Match 3`, `FIRST_YEAR`, `CHRISTMAS_FANTASY`, 24 turns + 2 retry shifts to **`SHIFT VICTORY` `25–0 HP`**), with `0` console/page errors.
  - Verified normal `.click()` pointer activation on `START SHIFT`, `RESERVE`, `END TURN`, `DOODLE FRONT` 2D bay target (`Select target for DOODLE FRONT`), `ANIME LIGHT METER` on `DIANA` (`1/2 -> 3/4`) and `Audit Intern` (`2/2 -> 4/4`), `Emergency Equipment Override` resolving active `#BK-p1_2`, and `Overdue Equipment Red Notice` directly in 2D Board.
  - Advanced live-play coverage to **40 / 41** cards (`22 / 22` Official + `18 / 19` Imported), leaving only `UNDEAD SPENCER FRONT` drawn in hand but not yet deployed live.
- **Documentation Gap:** The 6 root audit reports (`FRESH_MATCH_GAMEPLAY_TEST_REPORT.md`, `CARD_GAMEPLAY_VERIFICATION_MATRIX.md`, `GAMEPLAY_MECHANICS_COVERAGE.md`, `MODEL_USAGE_AND_HANDOFF_LOG.md`, `OVERNIGHT_IMPLEMENTATION_REPORT.md`, `OVERNIGHT_REMAINING_WORK.md`) still reflect the `2026-11-20` pre-Pass-A/B state (`40` cards, `30/40` live, `1,108` tests). Gate 1 closes this gap.

---

## 3. CURRENT CARD, DECK, ARTWORK & VERIFICATION INVENTORY

### A. Card Collection Inventory (41 Total Playable Cards)
- **Official Built-In Cards (`CARD_LIBRARY` in `src/ui/mock_controller.ts`): `22` cards** (`bw-c-001` through `bw-c-022`).
- **Imported Physical Archive Cards (live IndexedDB `BookingWarsArchiveDB`): `19` cards:**
  1. `TOBY FRONT` (`play-1794932777141-46f01`)
  2. `ROB AMBROSE AUDU FRONT` (`play-1794936160651-l42m8`)
  3. `STERN CARRARA FRONT` (`play-1794936230690-ifpu0`)
  4. `DOODLE FRONT` (`play-1794936285427-ydpie`)
  5. `DRE FRONT` (`play-1794936323138-bhvy5`)
  6. `DIANA` (`play-1794936333201-6c73d`)
  7. `GRIFF FRONT` (`play-1794936364100-rqhv3`)
  8. `DYLAN WRAY FRONT` (`play-1794947942127-163c3`)
  9. `ELIZA FRONT` (`play-1794947957202-xu7nh`)
  10. `JAMES FRONT` (`play-1794947964629-vllp9`)
  11. `NOLAN RYAN` (`play-1794948004988-xfteo`)
  12. `ALI FRONT` (`play-1794948136285-6zqov`)
  13. `CARRARA FRONT` (`play-1794948152723-5r8xm`)
  14. `JENNA DODMAN FRONT` (`play-1794948166020-ghdwq`)
  15. `LASERS FRONT` (`play-1794948176870-qp99q`)
  16. `UNDEAD SPENCER FRONT` (`play-1794948211131-49jl7`)
  17. `ANIME LIGHT METER` (`play-1795099793550-v6cen`)
  18. `BOOKING CENTER BABY FRONT` (`play-1795099823926-ldmhe`)
  19. `AUDIO DISTRUPTION TOBIAS` (`play-1795099940950-6mu8i`)
- **User-Created Additional Drafts:** `0`.

### B. Clean-Profile Default Starter Deck (`src/ui/archive/savedDeckService.ts:106-126`)
- Function: `createDefaultStarterDeck()` -> `id: 'starter_deck_av_crew'`, `name: 'AV Shift Roster (Default)'`.
- **Current Broken Composition (`18` total cards — FAILS 30-card validation):**
  - `dave_maestro` ×1 (Supervisor)
  - `sarah_cable` ×2, `broadcast_camera` ×2, `marcus_audio` ×2, `bulb_catastrophe` ×2, `gaffer_tape` ×2, `freelance_grip` ×2, `emergency_override` ×1, `asset_tag_drone` ×2, `c_stand_forest` ×2
- **Blocker Impact:** In a fresh/clean browser profile (`empty localStorage` + `empty IndexedDB`), `Start Match with Active Roster` or `Start a New Game` immediately rejects the starter deck with `Deck must contain exactly 30 cards (found 18)`.
- **Feasibility Check:** The 22 official built-in cards in `CARD_LIBRARY` include `2` Supervisors and `20` non-Supervisors (`>= 15` unique required), supplying up to `1 + 20×2 = 41` legal card slots — so a **30-card legal built-in starter deck** (`1` Supervisor + `29` non-Supervisors) is 100% constructible without imported scans or new UI features.

### C. Official Card Artwork Inventory & Registry Mismatches (`public/assets/cards/art/` & `cardArtworkRegistry.ts`)
- **Files Physically Present on Disk (`12` `.jpg`s):**
  `broadcast_4k_rig.jpg`, `century_stands.jpg`, `dark_roast_soundcraft.jpg`, `dave_maestro.jpg`, `emergency_override.jpg`, `industrial_gaffer_tape.jpg`, `marcus_audio.jpg`, `maya_warden.jpg`, `overdue_red_notice.jpg`, `projector_bulb_catastrophe.jpg`, `sarah_cable.jpg`, `walkie_talkie.jpg`.
- **Registered Artwork Paths Missing on Disk (`10` `.jpg`s — confirmed absent from workspace & all `/tmp/booking_wars_*` backups):**
  `freelance_grip.jpg`, `audit_intern.jpg`, `prof_hendershot.jpg`, `senior_archivist.jpg`, `asset_drone.jpg`, `assistant_booking_coord.jpg`, `shotgun_boom_rig.jpg`, `lost_key_fob.jpg`, `double_booked_4b.jpg`, `emergency_coffee_stash.jpg`.
- **7 Registry Key vs. `mock_controller.ts` `templateId` Mismatches:**
  - `broadcast_4k_rig` vs. `broadcast_camera` *(on-disk `.jpg` exists — alias unblocks real art!)*
  - `walkie_talkie` vs. `admin_walkie_talkie` *(on-disk `.jpg` exists — alias unblocks real art!)*
  - `dark_roast_soundcraft` vs. `coffee_spill` *(on-disk `.jpg` exists — alias unblocks real art!)*
  - `century_stands` vs. `c_stand_forest` *(on-disk `.jpg` exists — alias unblocks real art!)*
  - `asset_drone` vs. `asset_tag_drone` *(source `.jpg` missing/blocked)*
  - `double_booked_4b` vs. `double_booked_studio` *(source `.jpg` missing/blocked)*
  - `emergency_coffee_stash` vs. `red_bull_stash` *(source `.jpg` missing/blocked)*

### D. Existing Browser, Responsive & AI Coverage Gaps Entering Stage 8
- **Responsive Coverage:** Stage 7 Gate 3 measured 7 viewports (`1920×1080`, `1600×900`, `1440×900`, `1366×768`, `1280×720`, `1092×614`, `1024×768`) **before** Phase 6 modified `.battlefield-table-tilted` in `src/index.css`; `1280×800` and `900×700` were not in Stage 7's Gate 3 table, and real pointer `.click()` on `START SHIFT`/`END TURN`/`RESERVE` failed until Phase 6. Requires full Stage 8 Gate 4 re-verification on all 7 required viewports (`1920×1080`, `1440×900`, `1366×768`, `1280×800`, `1280×720`, `1024×768`, `900×700`).
- **Live Edge Cases (Unit-Tested Only — Gate 5 Target):** `CAPACITY_TRIAGE` at 10/10, dynamic bays `5–10` expansion/contraction, `FRIENDLY_SUPERVISOR` targeting, Burnout Fatigue from 0-card deck, Hand Cap 8 overdraw burn, Max-2-Equipment attachment rejection.
- **Card Coverage Gap (Gate 6 Target):** `40/41` played live (`UNDEAD SPENCER FRONT` drawn in hand only, not yet deployed live).
- **AI Tiers Live 2D Coverage (Gate 7 Target):** Tiers 1 (`First Year`) and 3 (`Technologist`) verified in Pass A/B; **Tiers 4 (`Coordinator`), 5 (`Department Head`), and 6 (`Thesis Defence`)** require live 2D browser acceptance runs.

---

## 4. INITIAL EXPOSED MODEL QUOTAS (AT STAGE 8 START)

Captured via Antigravity `swarm(action="models", all=true)` at `2026-11-23T12:56:20-05:00`:
- `gemini-4-argon-*` / `Orchestrator (Argon)`: **100%** remaining (resets `2026-11-30T17:52:13Z`)
- `gemini-4-neon-*` / `gemini-4-hydrogen-*` / `gemini-3.8-flash-*` / `Orchestrator (Neon)`: **90%** remaining (resets `2026-11-23T18:44:09Z`)
- `claude-opus-5-5-*` / `claude-sonnet-5-5-*`: **41%** remaining (resets `2026-11-27T14:38:46Z`)
