# Test Coverage Matrix — BOOKING WARS QA (2026-12-03)

---

## 1. Automated Verification Inventory (Post-Final-Edit Execution)

| Suite / Command | Files Covered | Tests | Suites | Pass | Fail | Status |
|---|---|---|---|---|---|---|
| **`npm test` (Registered Project Gate)** | 20 registered files (`archive.test.ts`, `abilities_remediation.test.ts`, `story_stage1..6d`, `story_narrative_reboot.test.ts`, `stage5_imported_gameplay_integration.test.ts`, `post_stage6d_polish_regression.test.ts`) | **233** | **40** | **233** | **0** | **PASS (100%)** |
| **New QA Behavioral Regression Suite** | `src/ui/archive/tests/full_game_qa_regressions_20261203.test.ts` | **9** | **1** | **9** | **0** | **PASS (100%)** |
| **8 New Abilities & Temp Intern** | `eight_new_abilities.test.ts` (16/16), `temp_intern_token.test.ts` (4/4) | **20** | **2** | **20** | **0** | **PASS (100%)** |
| **Story UX 2.0 & Animation Phases 1–3** | `story_ux2_living_booking_centre.test.ts` (5/5), `phase1_attack_choreography_and_pacing.test.ts` (7/7), `phase2_policy_lifecycle_and_queue.test.ts` (6/6), `phase3_abilities_spells_equipment_vfx.test.ts` (6/6) | **24** | **4** | **24** | **0** | **PASS (100%)** |
| **AI & Difficulty Suites (4 Files)** | `ai_difficulty.test.ts`, `ai_deck_construction.test.ts`, `ai_action_dispatcher.test.ts`, `phase3c_workstream_c_ai_scoring.test.ts` | **70** | **14** | **70** | **0** | **PASS (100%)** |
| **Focused Engine Suites** | `phase_1b_equipment_gear_return.test.ts`, `phase_2c_a_final_continuation.test.ts`, `remediation_ws_a_divine_lanyard.test.ts` (+ `eight_new_abilities.test.ts` combined run = 67/67) | **67** | **20** | **67** | **0** | **PASS (100%)** *(incl. 16 from `eight_new_abilities`)* |
| **Settings & New Game Config** | `ds2b_settings_screen.test.ts` (4/4), `new_game_configuration.test.ts` (8/8) | **12** | **5** | **12** | **0** | **PASS (100%)** |
| **3D Performance Telemetry** | `src/ui/components/battlefield3d/tests/gate4b6_performance_responsiveness.test.ts` *(run by Agent H)* | **5** | **1** | **5** | **0** | **PASS (100%)** |
| **TypeScript Static Check** | `npx tsc --noEmit` | — | — | — | **0 errs** | **PASS** |
| **Vite Production Bundle** | `npm run build` | — | — | — | **Clean** | **PASS (`dist/` in 555ms)** |

---

## 2. New Behavioral Regression Coverage Added Today (`full_game_qa_regressions_20261203.test.ts`)

1. **`QA-BUG-01`**: Verifies `SHIFT_START` suspension with active `Marcus Vance` + queued `Check the Schedule` + waiting ticket executes `START_OF_SHIFT` and queue countdown strictly once through `RESOLVE_DECK_SELECTION` -> `advanceToNextPhase` -> `OPERATIONAL_ACTION`.
2. **`QA-BUG-02` & `DEFECT-QA-H-01`**: Verifies `Gear Requisition` stealing a consumed `Laminated Pass Holder` keeps `hasFirstDamageShield === false`, whereas stealing an unconsumed `Laminated Pass Holder` off a dual-lanyard host transfers `hasFirstDamageShield === true` cleanly without stripping the remaining lanyard's shield.
3. **`QA-BUG-03` & `QA-BUG-04`**: Verifies 10-slot Capacity Triage `RETIRE_EXISTING` reuses the vacated `slotId` (`slot_0`, 10 unique slots) and `REROUTE_TO_HAND` preserves `cardType: 'CHARACTER'` and `isWorkStudy: true`, triggering `BATTLEFIELD_FULL` rejection on a full board.
4. **`QA-BUG-05`**: Verifies `Shockproof Flight Case` (`bw-s1-015`) deals 1 retaliation damage to the attacker when its host takes lethal combat damage.
5. **`QA-BUG-06` & `QA-BUG-07`**: Verifies `Pin Lockout` (`SILENCE_CHARACTER`) clears `Triple-Shot Espresso` (`Redbull Chug`) `temporaryBuffAttack`/`Health` buffs, and `Equipment Recall Notice` (`DESTROY_EQUIPMENT`) on the silenced host suppresses `Stand-In Crew` `ON_CLOCK_OUT` token summoning.
6. **`QA-BUG-08`**: Verifies Equipment carrying `ABILITY_EXECUTIVE_EXEMPTION` (`ON_PLAY`) resolves the front Booking Queue ticket upon attachment.
7. **`QA-BUG-09` & `QA-BUG-10`**: Verifies `prevalidateIncidentPlayTargets` and `convertEngineToVisualState().unplayableHandCardIds` block `Deadline Crunch` and `Overtime Draw` at `<= 2` HP, and `FRIENDLY_WORK_STUDY` maps to `targetFilter: 'FRIENDLY_CHARACTER'`.
8. **AI & Deck Builder Regressions**: Verifies empty-deck `DRAW_CARDS` scores `0`, targeted Equipment without legal `ON_PLAY` targets is skipped, `THESIS_DEFENCE` evaluates Guard attacks `>= 3`, and `COORDINATOR` preserves Character core counts cleanly.
9. **UI & Archive Regressions**: Verifies `CardInspectorModal` renders `Supervisor` (not `Work Study`) for `bw-s1-001` (`Avery Chen`), and `CardCollectionController.releaseLeasedArtwork()` prevents double release on delete + dispose.

---

## 3. Unregistered Historical / Legacy Tests (Not Registered in `npm test`, Preserved Untouched)

Spot-checking unregistered legacy test files revealed expected stale assertions (not production regressions; kept unmodified per QA scope):
- **`card_collection_persistence.test.ts` (3 failures in mixed check):** Expects legacy **22** built-in cards (+1 = `23`) instead of current **26** Official Set 1 cards (+1 = `27`), and passes `dave_maestro` fixture without `source: 'OFFICIAL'` to `CardInspectorModal`.
- **`cardCollection.test.ts` (2 failures observed by Agent H):** Asserts deprecated `'UNIQUE'` rarity instead of `'RARE'` + `isUnique`.
- **Previously classified 132 legacy failures across `src/ui/archive/tests/`:** Stem from Official Set 1 re-balancing, Department display name updates (`TECH -> Student`, etc.), and introduction of Direct Strike — not from Dec 2–3 workstreams.

---

## 4. Residual Gaps (Manual / Hardware-Dependent Checks Not Automated Here)

- Mobile touch-drag pointer simulation (`375×812`) in live browser.
- Automated visual screenshot diffing of 3D WebGL badge/shield pixel offsets (`🛡 SHIELD` position & `0`-Shift canvas rendering verified via code inspection & clean WebGL launch, without a unit test mocking HTML5 2D canvas context).
- Long-soak WebGL context loss recovery under 25+ high-resolution imported card scans.
