# Gameplay, Engine Rules, Cards, Abilities & AI Audit
## BOOKING WARS — Full-Game QA Review (2026-12-03)

---

## 1. Core Engine State Machine & Rules Stress Findings

The pure TypeScript engine (`src/engine/state.ts`, `turn_manager.ts`, `actions.ts`, `combat.ts`, `abilities.ts`, `booking_queue.ts`, `card_importer.ts`) maintains strict isolation (**0 React/DOM/storage imports verified** by Agent H).

### Key Stress Scenarios Verified
- **Phase Loop & Suspension (`SHIFT_START -> CLOCK_OUT`):** Fixed critical P0 `QA-BUG-01` where resolving a mid-`SHIFT_START` `pendingDecision` left `currentPhase === 'SHIFT_START'`, causing `advanceToNextPhase` to re-run `START_OF_SHIFT` buffs and queue countdowns twice. Confirmed across multi-turn transitions AND nested double-suspensions (`START_OF_SHIFT` -> `CAPACITY_TRIAGE` -> `OPERATIONAL_ACTION`).
- **Full-Board Capacity Triage (`MAX_BATTLEFIELD_CAPACITY = 10`):** Fixed `QA-BUG-03` & `QA-BUG-04` so `RETIRE_EXISTING` reuses the vacated `slotId` (eliminating duplicate `slot_9` UI/bridge collisions) and `REROUTE_TO_HAND` / `RETIRE_EXISTING` / `DISCARD` share `buildCardFromTicket` preserving `cardType`, `isWorkStudy`, `subtype`, `isSupervisor`, `isUnique`, and `rarity`.
- **Execution Guards:** `MAX_TRIGGER_DEPTH = 10` and `MAX_EXECUTION_BUDGET = 50` enforce deterministic FIFO queueing cleanly; self-damage cards (`ABILITY_DEADLINE_CRUNCH`, `ABILITY_OVERTIME_DRAW`) block casting AND queueing at `<= 2` Supervisor Health and safely fizzle if HP drops while queued.
- **`Laminated Pass Holder` (`ABILITY_DIVINE_LANYARD`) Shield Lifecycle:** Fixed `QA-BUG-02` and Agent H's `DEFECT-QA-H-01` by tracking `shieldConsumed?: boolean` directly on the Equipment `CardInstance` and promoting any second unconsumed lanyard on multi-lanyard hosts. Consumed shields stay consumed through `Gear Requisition`; unconsumed shields on single, multi-lanyard, or silenced hosts transfer cleanly.
- **Retaliation & Silence Interaction:** Fixed `QA-BUG-05` (`Shockproof Flight Case` retaliating on lethal hits before SBA), `QA-BUG-06` (`DESTROY_EQUIPMENT` on a silenced host now suppresses `ON_CLOCK_OUT` departure triggers), and `QA-BUG-07` (`SILENCE_CHARACTER` clears & suppresses `UNTIL_NEXT_TURN_START` buffs like `Triple-Shot Espresso`).

---

## 2. Official Set 1 (26 Cards) & 8 New Abilities Matrix

All **26 Official Set 1 cards** (`src/ui/officialSet1.ts`) pass `CardCompatibilityValidator` & `CardBridge` conversion:

| ID | Card | Type | Cost / Stats | Ability ID / Effect | Status After QA Fixes |
|---|---|---|---|---|---|
| `bw-s1-001` | Avery Chen, Floor Coordinator | Char (Sup) | 5c 3/6 Guard | `ABILITY_WORK_BFF` (`ON_PLAY` +1/+1) | **PASS** (Fixed `CardInspectorModal` badge showing `WORK STUDY` instead of `SUPERVISOR`) |
| `bw-s1-002` | Marcus Vance, Systems Architect | Char (Sup) | 6c 3/7 Guard | `ABILITY_BENCH_TEST` (`START_OF_SHIFT` +1/+1) | **PASS** (Protected from double-trigger by `QA-BUG-01` fix) |
| `bw-s1-003` | Evelyn Frost, Cage Marshal | Char (Sup) | 5c 4/5 Guard | `ABILITY_CAGE_LOCKDOWN` (`ON_DEPLOY` +0/+2 EOT) | **PASS** |
| `bw-s1-004` | Sloane Mercer, Lead Scheduler | Char (Sup) | 5c 3/5 | `ABILITY_FAST_TRACK` (`ON_DEPLOY` queue -1 turn) | **PASS** *(Minor note: tickets reduced to 0 resolve at next Shift Start)* |
| `bw-s1-005` | Zeke Sterling, Chaos Director | Char (Sup) | 6c 5/5 Rush | `ABILITY_EXPOSÉ_REPORT` (`ON_DEPLOY` 2 enemy sup dmg) | **PASS** |
| `bw-s1-006` | Cage Barcode Runner | Char (WS) | 2c 2/2 | `ABILITY_EXPRESS_CHECKOUT` (`ON_DEPLOY` draw 1) | **PASS** (Preserves `WORK_STUDY` across Triage after `QA-BUG-03`/`04` fix) |
| `bw-s1-007` | Waitlist Courier | Char (WS) | 2c 2/2 Rush+Inf | *(None)* | **PASS** |
| `bw-s1-008` | Prof Julian Vance | Char (Fac) | 4c 3/5 | `ABILITY_FIELD_PROMOTION` (`ON_DEPLOY` +1/+1 perm) | **PASS** |
| `bw-s1-009` | Prof Helena Thorne | Char (Fac) | 6c 5/6 FR | `ABILITY_UNATTENDED_RODENT` (`ON_CLOCK_OUT` 2 random enemy/sup) | **PASS** |
| `bw-s1-010` | Laminated Pass Holder | Equip | 1c +0/+1 | `ABILITY_DIVINE_LANYARD` (First Damage Shield) | **PASS** (`QA-BUG-02` & `DEFECT-QA-H-01` fixed & verified) |
| `bw-s1-011` | Sandbagged C-Stand Harness | Equip | 2c +1/+2 | `Front Desk Guard` | **PASS** |
| `bw-s1-012` | Coiled XLR Boom Lead | Equip | 2c +1/+1 | `ABILITY_RABBIT_IN_A_HAT` (`ON_SPELL_CAST` +1/+0 perm) | **PASS** |
| `bw-s1-013` | Master Override Keycard | Equip | 3c +2/+1 Inf | `ABILITY_FAST_TRACK` | **PASS** |
| `bw-s1-014` | Expedited Dolly Rig | Equip | 2c +1/+2 | `ABILITY_EXPRESS_CHECKOUT` | **PASS** |
| `bw-s1-015` | Shockproof Flight Case | Equip | 2c +0/+3 | `ABILITY_HEAVY_FLIGHT_CASE` (`ON_DAMAGE_TAKEN` 1 dmg attacker) | **PASS** (`QA-BUG-05` fixed for lethal hits) |
| `bw-s1-016` | Triple-Shot Espresso | Incident | 1c | `ABILITY_REDBULL_CHUG` (`+2/+3 UNTIL_NEXT_TURN_START`) | **PASS** (`QA-BUG-07` fixed under Silence) |
| `bw-s1-017` | Peer Coaching Session | Incident | 2c | `ABILITY_HELPING_HAND` (`+2/+2` perm Work Study) | **PASS** (`QA-BUG-10` `matchBridge` filter fixed) |
| `bw-s1-018` | Equipment Recall Notice | Incident | 1c | `ABILITY_WORKAROUND` (`DESTROY_EQUIPMENT`) | **PASS** (`QA-BUG-06` fixed; multi-equip UI picker deferred) |
| `bw-s1-019` | Schedule Bottleneck | Incident | 1c | `ABILITY_RESERVATION_HOLD` (`+1` enemy queue turn) | **PASS** |
| `bw-s1-020` | Pin Lockout | Incident | 2c | `ABILITY_FADER_CORRODER` (`SILENCE_CHARACTER`) | **PASS** (`QA-BUG-07` fixed) |
| `bw-s1-021` | Emergency Shift Extension | Incident | 1c | `ABILITY_BUDGET_REALLOCATION` (`+2` temp Shift) | **PASS** |
| `bw-s1-022` | Emergency Power Surge | Incident | 4c | `ABILITY_DISCIPLINARY_DISMISSAL` (`DESTROY_CHARACTER`) | **PASS** |
| `bw-s1-023` | Priority Queue Override | Policy | 3c | `ABILITY_EXECUTIVE_EXEMPTION` (`ON_PLAY` resolve front ticket) | **PASS** (`QA-BUG-08` fixed for Equipment carrying this too) |
| `bw-s1-024` | Equipment Sign-Out Mandate | Policy | 2c | `ABILITY_STRICT_AUDIT` (+1 opposing deploy tax) | **PASS** |
| `bw-s1-025` | Mandatory Coffee Break | Policy | 2c | `ABILITY_VAC_TIME` (`END_OF_SHIFT` +1 P-HP) | **PASS** |
| `bw-s1-026` | Weekend Overtime Mandate | Policy | 3c | `ABILITY_RABBIT_IN_A_HAT` (`ON_SPELL_CAST` +1/+0 perm) | **PASS** |

### 8 New Tactical Expansion Abilities & `TEMP INTERN` Token
All **8 new abilities** (`eight_new_abilities.test.ts` 16/16 pass) & **`TEMP INTERN` token lifecycle** (`temp_intern_token.test.ts` 4/4 pass) verified cleanly:
1. `ABILITY_DOUBLE_BOOKED_RUSH` (Trample overflow — verified w/ shield & mitigation)
2. `ABILITY_CABLE_WHIP` (Cleave — numeric `slotId` sort ignoring empty gaps)
3. `ABILITY_DEADLINE_CRUNCH` (4 enemy + 2 recoil — blocked at `<= 2 HP` in engine, queue, `unplayableHandCardIds`, and AI)
4. `ABILITY_COFFEE_RUN` (Lifesteal — combat attack, defense & Supervisor hit)
5. `ABILITY_STAND_IN_CREW` (Summons strict `1/1` `TEMP INTERN` sampling Work Study artwork dynamically, exiled cleanly across clock-out/destroy/bounce/retire)
6. `ABILITY_CHECK_THE_SCHEDULE` (`SCRY_DRAW` top 2 — verified end-to-end including queued `SHIFT_START` suspension via `QA-BUG-01` fix)
7. `ABILITY_OVERTIME_DRAW` (Pay 2 HP, draw 2 — blocked at `<= 2 HP` across engine, `unplayableHandCardIds`, and AI)
8. `ABILITY_GEAR_REQUISITION` (`STEAL_EQUIPMENT` — verified single, consumed, multi-lanyard, and silenced-host transfer via `QA-BUG-02` & `DEFECT-QA-H-01` fixes)

---

## 3. AI Opponent & 6-Tier Simulation Telemetry

### Pre-Fix Findings (432 Matches Simulated by Agent F)
- Empty-deck `DRAW_CARDS` caused self-lethal fatigue suicides (`P0`).
- `PLAY_EQUIPMENT` lacked `hasAllRequiredOnPlayTargets` causing illegal-action stalls (`P1`).
- `scoreIncidentBenefit` diverged from `prevalidateIncidentPlayTargets` (`P1`).
- `fillCoordinator` crammed defensive Equipment (`40%`), and `fillDepartmentHead`/`fillThesisDefence` used non-transitive `prng.next()` comparators inside `.sort()`.
- Upper Tiers 4–6 dropped in win rate relative to Tier 3 because `THESIS_DEFENCE` used `>` on `tradeEvaluationThreshold: 3` (refusing Guard trades) and `sequenceOptimization` wasted early tempo on empty-queue `Executive Exemption` / full-HP `Vac Time`.

### Post-Fix Verification (72 Headless `STEP` Matches Across 12 Seeds × 6 Tiers vs `P1` `TECHNOLOGIST`)
- **All 72 matches finished cleanly:** **0 loop stalls**, **0 illegal-action stalls**, **0 empty-deck fatigue self-kills**.
- Win rate progression going second (`P2` vs `P1` going first on identical symmetric Standard Compliance Rosters):
  - `FIRST_YEAR` (Level 1): **0 / 12 wins (0%)**, 0 stalls (forgiving beginner behavior confirmed)
  - `WORK_STUDY` (Level 2): **3 / 12 wins (25%)**, 0 stalls
  - `TECHNOLOGIST` (Level 3): **3 / 12 wins (25%)**, 0 stalls
  - `COORDINATOR` (Level 4): **3 / 12 wins (25%)**, 0 stalls
  - `DEPARTMENT_HEAD` (Level 5): **3 / 12 wins (25%)**, 0 stalls
  - `THESIS_DEFENCE` (Level 6): **3 / 12 wins (25%)**, 0 stalls
- *(Note: Going second in Booking Wars' progressive Shift + Direct Strike tempo creates a strong first-player advantage on mirror starter decks; implementing lookahead & `batch`/`step` parity in `aiOpponent.ts` is documented in `FEATURE_AND_ABILITY_RECOMMENDATIONS.md` to further differentiate Levels 4–6.)*
