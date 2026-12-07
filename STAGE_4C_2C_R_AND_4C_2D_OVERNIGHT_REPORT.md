# BOOKING WARS — OVERNIGHT ENGINEERING REPORT
## Stage 4C-2C-R Regression Remediation + Stage 4C-2D Readiness Investigation

**Project:** BOOKING WARS: The Battle for the Booking Centre  
**Workspace:** `/Users/stevensm/antigravity/Booking-Wars`  
**Date:** November 16, 2026  
**Assignment Type:** Controlled Test Remediation (Phase 1) followed by Strictly Read-Only Investigation (Phase 2)  
**Governing Directives:** `AGENTS.md` and `MULTI_AGENT_ENGINEERING_PROTOCOL.md`  

---

# EXECUTIVE SUMMARY

This overnight assignment was conducted in two strictly controlled phases:

1. **Phase 1 (Stage 4C-2C-R Test-Only Remediation):**  
   Closed all three test coverage gaps identified in the Stage 4C-2C Post-Implementation Audit by adding comprehensive regression tests to `src/ui/archive/tests/stage4c_2c_expansion.test.ts`.  
   **Zero production source files were modified.** The project test suite expanded from **700 tests across 224 suites** to **703 tests across 225 suites** (100% pass rate). TypeScript type checks and production bundle builds passed with zero errors.

2. **Phase 2 (Stage 4C-2D Readiness Investigation):**  
   Conducted a strictly read-only architecture investigation into synthetic AI fallback cards, legal AI deck construction, and AI difficulty boundaries.  
   **Findings:** The synthetic fallback cards (`compliance_security_key`, `strict_audit_checklist`) exist solely within `createStandardComplianceRoster()` in `src/ui/archive/matchBridge.ts` because the legacy 15-card collection was mathematically incapable of supplying 30 cards under the 2-copy limit. With the official collection expanded to 22 cards (41 tournament copies), synthetic fallbacks can be eliminated cleanly and replaced by official built-in cards without affecting human player collections or saved decks.

---

# PART 1 — PHASE 1 RESULTS (STAGE 4C-2C-R)

### 1.1 Physical Backups & Pre-Work Baseline
- **Pre-Work Backup Location:** `/tmp/booking_wars_pre_stage_4c2cr_20261116_155755` (98 files)
- **Post-Work Backup Location:** `/tmp/booking_wars_post_stage_4c2cr_20261116_160318` (98 files)
- **Baseline Test Suite Count:** 700 passed, 0 failed across 224 suites.
- **Baseline TypeScript & Build:** `npx tsc --noEmit` exit 0, `npm run build` exit 0.

### 1.2 Exact Test Additions
Modified solely `src/ui/archive/tests/stage4c_2c_expansion.test.ts` (+288 lines) by adding Section 8 with three dedicated behavioral tests:

#### Test 1: Attack Tracker Turn Reset (`8.1`)
- **Location:** `stage4c_2c_expansion.test.ts:720-798`
- **Behavior Tested:**
  1. Deploys a Work Study (*Marcus, Audio Specialist*).
  2. Attaches *High-Gain Shotgun Boom Rig* (grants `First Responder`), awakening unit immediately.
  3. Verifies attack eligibility against opposing Morale.
  4. Executes attack; verifies `canAttack === false` and `hasAttackedThisTurn === true`.
  5. Advances game through full multi-turn phase lifecycle:
     - P1 `OPERATIONAL_ACTION` $\rightarrow$ `CLOCK_OUT` cleanup $\rightarrow$ P2 `SHIFT_START`.
     - P2 `SHIFT_START` through `SHIFT_BUDGETING` and `ADMINISTRATIVE_DRAW` $\rightarrow$ P2 `OPERATIONAL_ACTION`.
     - P2 `OPERATIONAL_ACTION` $\rightarrow$ `CLOCK_OUT` cleanup $\rightarrow$ P1 `SHIFT_START` (Turn 2).
     - P1 `SHIFT_START` executes `executeShiftStart(state)`.
  6. Asserts `hasAttackedThisTurn === false` (tracker successfully reset upon beginning player's next shift).
  7. Asserts `canAttack === true` (unit readied for attacks in the new turn).

#### Test 2: Trip Hazard Blocks Equipment Awakening (`8.2`)
- **Location:** `stage4c_2c_expansion.test.ts:800-863`
- **Behavior Tested:**
  1. Establishes opposing *Trip Hazard Zone* policy (`c_stand_forest` with keyword `Obstruction`).
  2. Deploys friendly Work Study during current turn (`enteredTurn === state.currentTurn`).
  3. Attaches *High-Gain Shotgun Boom Rig*.
  4. Confirms `isFirstResponder === true` is granted by the equipment.
  5. Confirms unit `canAttack === false` (awakening suppressed by opposing Trip Hazard policy).
  6. Confirms `getLegalAttackTargets()` returns `null`.
  7. Confirms `hasAttackedThisTurn` remains `false`, and unrelated keywords (`isInfiltration`, `isFrontDeskGuard`) are untouched.

#### Test 3: Equipment Keyword Detachment & Multi-Stacking (`8.3`)
- **Location:** `stage4c_2c_expansion.test.ts:865-998`
- **Behavior Tested:**
  1. Deploys host with intrinsic `Front Desk Guard` (*Assistant Booking Coordinator*).
  2. Equips *High-Gain Shotgun Boom Rig*: grants `First Responder`, preserves intrinsic Guard.
  3. Equips *Lost Master Key Fob*: grants `Infiltration`, preserves `First Responder` and intrinsic Guard.
  4. Detaches *High-Gain Shotgun Boom Rig* via canonical `DESTROY_EQUIPMENT` ability (`ABILITY_WORKAROUND` / *Gear Return*):
     - Boom Rig routes to Breakroom.
     - `First Responder` is removed (`isFirstResponder === false`).
     - *Lost Master Key Fob* remains attached; `Infiltration` is retained (`isInfiltration === true`).
     - Intrinsic Guard remains intact (`isFrontDeskGuard === true`).
  5. Detaches *Lost Master Key Fob* via `ABILITY_WORKAROUND`:
     - Key Fob routes to Breakroom.
     - `Infiltration` is removed (`isInfiltration === false`).
     - Intrinsic Guard remains intact (`isFrontDeskGuard === true`).
  6. Verifies recalculation idempotence and confirms `activeKeywords` contains no duplicate entries.

### 1.3 Verification Gates
- **Full Test Suite:**
  ```bash
  node --import tsx --test $(find src -name "*.test.ts")
  ```
  - **Result:** 703 passing, 0 failing across 225 suites (100% pass rate).
- **TypeScript Strict Compilation:**
  ```bash
  npx tsc --noEmit
  ```
  - **Result:** Exit code 0, 0 diagnostic errors.
- **Production Bundle Build:**
  ```bash
  npm run build
  ```
  - **Result:** Exit code 0, clean build output in `dist/`.
- **Changed Files:**
  - `src/ui/archive/tests/stage4c_2c_expansion.test.ts` (ONLY file modified).
  - **Production source files modified:** NONE.

---

# PART 2 — PHASE 2 FINDINGS (STAGE 4C-2D READINESS INVESTIGATION)

### 2.1 Synthetic Fallback Cards Investigation

#### 1. Identified Synthetic Definitions
- **`compliance_security_key`:** "Brass Security Master Key", `EQUIPMENT`, Cost: 2, 1/1, no abilities.
- **`strict_audit_checklist`:** "Overdue Fine Schedule", `POLICY`, Cost: 1, 0/0, no abilities.

#### 2. Complete Codebase Occurrence Audit
| File Path | Line(s) | Context / Role |
|---|---|---|
| `src/ui/archive/matchBridge.ts` | 282–315 | Defined inline inside `createStandardComplianceRoster()` to pad AI deck from 27 to 30 cards. |
| `src/ui/archive/aiOpponent.ts` | 144 | Listed in `scorePolicyValue()` table (`'strict_audit_checklist': 4`) alongside official `c_strict_audit`. |
| `src/ui/archive/tests/stage4c_2c_expansion.test.ts` | 705–709 | Regression test asserting neither card exists in official `CARD_LIBRARY`. |

#### 3. Answers to Required Audit Questions
1. **Why do these fallback cards exist?**  
   Under the original 15-card built-in collection (2 Supervisors + 13 non-Supervisors), taking Maya (Supervisor) and 2 copies of all 13 non-Supervisors yielded only 27 cards. Because match initialization strictly requires 30 cards under `validateDeck()`, the author added 2 copies of `compliance_security_key` and 1 copy of `strict_audit_checklist` to reach 30.
2. **Which systems currently depend on them?**  
   Only `createStandardComplianceRoster()`. No engine rule, combat calculation, queue logic, or UI component depends on them.
3. **Are they visible to the player?**  
   Yes, when played by the AI during a live match. If the AI deploys `compliance_security_key` onto a minion or enacts `strict_audit_checklist`, the human player sees uncollectible cards with placeholder artwork on the opponent's side. Neither card is visible in the Deck Builder or Card Collection screens.
4. **Can they enter an AI deck?**  
   Yes. They are automatically injected into the AI's deck whenever `LiveGameController.initializeMatch()` is invoked without an explicit `p2Roster`.
5. **Can they enter a match?**  
   Yes, in every single-player match against the default AI compliance roster.
6. **Are they required for legacy compatibility?**  
   No. They are transient objects instantiated on the fly in memory; they are not saved in IndexedDB and do not exist in saved deck templates.
7. **What would break if they were removed?**  
   Nothing breaks, provided `createStandardComplianceRoster()` is updated to supply official cards from the expanded collection so that the deck length remains exactly 30.
8. **Can they safely be replaced by official built-in cards?**  
   Yes. With 20 official non-Supervisors now in `CARD_LIBRARY`, selecting 14 pairs + 1 single copy + Maya produces a 100% legal, 30-card deck of pure official cards.

---

### 2.2 Legal AI Deck Construction Architecture

#### 1. Current Pipeline
```mermaid
flowchart TD
    Launch[Match Launch Request] --> CheckP2{p2Roster provided?}
    CheckP2 -->|Yes| Validate[validateRosterForMatch]
    CheckP2 -->|No| ComplianceRoster[createStandardComplianceRoster]
    ComplianceRoster --> Maya[1x Maya Warden Supervisor]
    ComplianceRoster --> BuiltIns[13 Built-in Pairs = 26 cards]
    ComplianceRoster --> Fallback[3x Synthetic Fallback Cards]
    Fallback --> Deck30[30-Card Engine Deck]
    Validate --> Deck30
    Deck30 --> Engine[createInitialGameState]
    Engine --> Shuffle[Seeded Mulberry32 PRNG Shuffle]
```

#### 2. Card Pool Comparison: Human vs AI
- **Human Player Deck Builder:** Selects from `CARD_LIBRARY` (22 official cards) + imported physical cards from local IndexedDB archive. Validated by `validateRosterForMatch()`: 30 cards, $\le 1$ Supervisor, $\le 2$ copies per non-Supervisor.
- **AI Opponent Roster:** Uses hardcoded `standardIds` in `createStandardComplianceRoster()` + synthetic cards.
- **Conclusion:** The AI currently does **NOT** use the same card pool as the human player due to the three synthetic cards. Replacing lines 282–315 with official cards will harmonize both players onto the exact same pool.

#### 3. Proposed Official AI Roster (Compliance Roster)
Maya Warden is the Department Head of Facilities (`Anti Workstudy`). An official 30-card compliance deck can be constructed using exclusively built-in cards:

| Card Role | Template ID | Card Name | Department | Copies | Total |
|---|---|---|---|---|---|
| **Supervisor** | `maya_warden` | Maya, Equipment Warden | Facilities | 1 | 1 |
| **Work Study** | `broadcast_camera` | Broadcast 4K Camera Rig | Facilities | 2 | 2 |
| **Work Study** | `marcus_audio` | Marcus, Audio Specialist | Facilities | 2 | 2 |
| **Work Study** | `freelance_grip` | Experienced Freelance Grip | Facilities | 2 | 2 |
| **Work Study** | `audit_intern` | First-Year Audit Intern | Admin | 2 | 2 |
| **Work Study** | `senior_archivist` | Senior Records Archivist | Admin | 2 | 2 |
| **Work Study** | `asset_tag_drone` | Autonomous Asset Tag Drone | Admin | 2 | 2 |
| **Work Study** | `assistant_booking_coord` | Assistant Booking Coordinator | Booking | 2 | 2 |
| **Work Study** | `sarah_cable` | Sarah, Cable Wrangler | Tech | 2 | 2 |
| **Equipment** | `gaffer_tape` | Gaffer Tape (Half-Roll) | Facilities | 2 | 2 |
| **Equipment** | `admin_walkie_talkie` | Admin Walkie-Talkie (Channel 3) | Admin | 2 | 2 |
| **Equipment** | `shotgun_boom_rig` | High-Gain Shotgun Boom Rig | Tech | 2 | 2 |
| **Equipment** | `lost_key_fob` | Lost Master Key Fob | Facilities | 2 | 2 |
| **Policy** | `c_stand_forest` | Century Stand Forest | Facilities | 2 | 2 |
| **Policy** | `emergency_override` | Emergency Equipment Override | Facilities | 2 | 2 |
| **Webco** | `overdue_equipment_red_notice`| Overdue Equipment Red Notice | Booking | 1 | 1 |
| **TOTAL** | — | — | — | — | **30** |

*All 15 definitions above exist in `CARD_LIBRARY`. All copy limits ($\le 1$ Supervisor, $\le 2$ non-Supervisor) are strictly satisfied.*

---

### 2.3 AI Behavior, Decision Logic & Difficulty Boundaries

#### 1. Current Architecture in `src/ui/archive/aiOpponent.ts`
The AI currently executes via `executeAIOpponentTurn()` using a deterministic priority cascade (max 15 actions per turn):
1. **Phase Advance:** Advances `SHIFT_START` $\rightarrow$ `OPERATIONAL_ACTION`.
2. **Pending Decisions:** Inline resolution of `ABILITY_TARGET_SELECTION` (hits highest-stamina enemy) and `EQUIPMENT_ATTACHMENT_SELECTION`.
3. **Character Deployment:** Sorts affordable hand characters by efficiency descending (`b.efficiency - a.efficiency`), deploys to first available slot (`0..4`).
4. **Equipment Deployment:** Deploys equipment to the highest-stamina friendly host having $< 2$ attachments.
5. **Policy Enactment:** Evaluates policies via `scorePolicyValue()`. Only plays policy if its score exceeds current active policy.
6. **Incident Execution:** Evaluates incidents via `scoreIncidentBenefit()`. Plays if net benefit $> 0$.
7. **Combat Execution:** Calls `getLegalAttackTargets()`. Prioritizes Front Desk Guards (lowest stamina first to secure kills), then unprotected units, then direct Morale.
8. **Booking Queue:** Queues cards with baseCost $\ge 3$ when unaffordable immediately or queue escrow is cheaper.
9. **End Turn:** Concludes via `advancePhase()` through `CLOCK_OUT`.

#### 2. Separation of Concerns
To protect stability, AI development must be separated into three distinct boundaries:

| Category | Description | Stage Scope |
|---|---|---|
| **Category 1: Deck Legality & Fallback Removal** | Replace synthetic cards in `createStandardComplianceRoster()` with official cards. Cleanup dead code in `aiOpponent.ts`. | **Stage 4C-2D (Immediate Target)** |
| **Category 2: Tactical Heuristic Refinements** | Optimize target selection for the seven new cards (e.g. prioritize bouncing high-cost units with *Double-Booked Studio 4B*, targeting long-duration queue tickets with *Overdue Equipment Red Notice*). | Stage 4C-2E (Optional Refinement) |
| **Category 3: Selectable Difficulty Tiers** | Implement the 5 approved difficulty tiers (*First Year*, *Second Year*, *Third Year*, *Fourth Year*, *THESIS Defence*) with distinct deck recipes, search depths, and decision randomness. | Stage 4C-3 (Major Feature Stage) |

---

# PART 3 — PROPOSED STAGE 4C-2D IMPLEMENTATION PLAN

### 3.1 Objective
Eliminate synthetic fallback cards (`compliance_security_key`, `strict_audit_checklist`) from BOOKING WARS and transition the AI opponent to an official, 30-card tournament-legal deck constructed exclusively from the shared 22-card built-in library.

### 3.2 Explicit Inclusions
- Update `createStandardComplianceRoster()` in `src/ui/archive/matchBridge.ts` to use only official cards from `CARD_LIBRARY`.
- Remove synthetic definitions and the padding block (`lines 275-316` of `matchBridge.ts`).
- Remove `'strict_audit_checklist': 4` reference in `src/ui/archive/aiOpponent.ts`.
- Author dedicated test suite `src/ui/archive/tests/stage4c_2d_ai_deck.test.ts` verifying roster legality, official card provenance, and match initialization.

### 3.3 Explicit Exclusions
- NO changes to human player deck builder, saved deck schemas, or IndexedDB storage.
- NO difficulty tier implementation (deferred to Stage 4C-3).
- NO heuristic rewrites or tactical redesign of `aiOpponent.ts`.
- NO changes to core engine mechanics in `src/engine/`.
- NO package dependencies or git operations.

### 3.4 Proposed File Scope
| File Path | Nature of Modification |
|---|---|
| `src/ui/archive/matchBridge.ts` | Update `createStandardComplianceRoster()` to official 30-card composition; remove synthetic definitions. |
| `src/ui/archive/aiOpponent.ts` | Remove dead `strict_audit_checklist` score entry from `scorePolicyValue()`. |
| New: `src/ui/archive/tests/stage4c_2d_ai_deck.test.ts` | Comprehensive regression suite validating official 30-card AI deck construction and match simulation. |

### 3.5 Verification & Acceptance Criteria
1. `createStandardComplianceRoster()` produces exactly 30 cards.
2. Every card in the roster resolves to an official card in `CARD_LIBRARY`.
3. Exactly 1 Supervisor card (`maya_warden`) is present.
4. No card definition exceeds 2 copies.
5. Zero occurrences of `compliance_security_key` or `strict_audit_checklist` remain in runtime code.
6. Match initialization against AI succeeds with 100% official cards.
7. Full test suite passes with 0 regressions.
8. TypeScript (`npx tsc --noEmit`) and build (`npm run build`) exit with 0 errors.

---

# PART 4 — FINAL COMPLIANCE DECLARATION

- **Files Modified Tonight:**  
  `src/ui/archive/tests/stage4c_2c_expansion.test.ts` (Authorized Phase 1 test file ONLY).
- **Files Inspected Only (Phase 2):**  
  `src/ui/archive/matchBridge.ts`, `src/ui/archive/aiOpponent.ts`, `src/engine/state.ts`, `src/engine/abilities.ts`, `src/engine/turn_manager.ts`, `src/engine/combat.ts`, `src/ui/mock_controller.ts`.
- **Scope Boundary Compliance:**  
  100% compliant. No production code was modified. No persistent data or IndexedDB was touched. No unapproved files were changed.
- **Verification Gates Status:**  
  All gates passed: 703 tests passing (225 suites), TypeScript clean, production bundle build succeeded.
- **Unresolved Issues:**  
  None. All three audit coverage gaps are resolved with passing tests.

---

# FINAL STOP CONDITION

Phase 1 remediation and Phase 2 read-only investigations are complete.  
In accordance with user instructions and protocol directives, **execution has stopped**.  
Stage 4C-2D has **NOT** been implemented. Awaiting user review and authorization.
