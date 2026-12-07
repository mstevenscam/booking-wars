# BOOKING WARS — STAGE 9 OFFICIAL SET 1: CORRECTED 36-CARD PROPOSAL & DESIGN-LEVEL BALANCE REVIEW
## Authoritative Code-Verified Revision of `bw-s1-001` through `bw-s1-036`

**Project:** BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE  
**Workstream:** Stage 9 Workstream C — Corrected 36-Card Official Set 1 Proposal  
**Mode:** Strictly Read-Only Design Revision (`Implementation Authorization: NONE`)  
**Date:** November 23, 2026  
**Companion Audit Matrix:** [STAGE9_OFFICIAL_SET_1_36_CARD_COMPATIBILITY_MATRIX.md](./STAGE9_OFFICIAL_SET_1_36_CARD_COMPATIBILITY_MATRIX.md)  
**Companion Decision Register:** [STAGE9_OFFICIAL_SET_1_UNRESOLVED_DESIGN_DECISIONS.md](./STAGE9_OFFICIAL_SET_1_UNRESOLVED_DESIGN_DECISIONS.md)  
**Authoritative Protocol:** [MULTI_AGENT_ENGINEERING_PROTOCOL.md](./MULTI_AGENT_ENGINEERING_PROTOCOL.md) & [AGENTS.md](./AGENTS.md)

---

## 1. EXECUTIVE SUMMARY & GUIDING REVISION PRINCIPLES

Following the card-by-card source code audit in [STAGE9_OFFICIAL_SET_1_36_CARD_COMPATIBILITY_MATRIX.md](./STAGE9_OFFICIAL_SET_1_36_CARD_COMPATIBILITY_MATRIX.md), this document presents the **Corrected 36-Card Official Set 1 Proposal (`bw-s1-001` through `bw-s1-036`)**.

### Strict Revision Rules Applied
1. **36-Card Structure Preserved (100%):**
   - **`5` Supervisors** (`1` per Department: `TECH`, `ADMIN`, `FACILITIES`, `BOOKING`, `CHAOS`)
   - **`14` Additional Characters** (`11` `WORK_STUDY`, `3` `FACULTY`)
   - **`6` Equipment Cards** (`Costs 1–4`)
   - **`7` Incident (Webco) Cards** (`Costs 1–4`)
   - **`4` Policy Cards** (`Costs 2–3`)
   - **Department Totals:** `TECH`: 6, `ADMIN`: 9, `FACILITIES`: 8, `BOOKING`: 7, `CHAOS`: 6 (**36 Cards Total**, combining with the **64 Imported Playable Cards** for the **100-Card Official Set 1**).
2. **Never Redefine an Existing Ability ID:**
   - Every reference to an existing entry in `CANONICAL_ABILITY_CATALOG` ([src/engine/abilities.ts:192-619](./src/engine/abilities.ts#L192-L619)) uses its **exact, real, tested trigger, target filter, primary/secondary values, duration, and expiration**.
   - None of the 8 Stage 7 Gate 2 abilities (`ABILITY_WORK_BFF`, `ABILITY_ACTING_STUDENT`, `ABILITY_GRADUATING`, `ABILITY_RABBIT_IN_A_HAT`, `ABILITY_REDBULL_CHUG`, `ABILITY_VAC_TIME`, `ABILITY_HELPING_HAND`, `ABILITY_TIMBITS`) or legacy presets (`ABILITY_DIVINE_LANYARD`, `ABILITY_BENCH_TEST`, `ABILITY_CAGE_LOCKDOWN`, `ABILITY_SHORT_CIRCUIT`, `ABILITY_WORKAROUND`, `ABILITY_DISCIPLINARY_DISMISSAL`, `ABILITY_SUPERVISOR_COUNSEL`, `ABILITY_GAFFER_TAPE_PATCH`, `ABILITY_EMERGENCY_FUNDING`, `ABILITY_BUDGET_REALLOCATION`) are redefined.
3. **100% Honest Rules Text (Exact Duration, Expiration & Target Restrictions):**
   - Temporary turn-end buffs (`UNTIL_END_OF_TURN`, e.g. `ABILITY_WORK_BFF`, `ABILITY_CAGE_LOCKDOWN`, `ABILITY_ROLLING_SOUND`) explicitly state **"this turn"** (expiring at `CLOCK_OUT`).
   - Next-turn-start buffs (`UNTIL_NEXT_TURN_START`, e.g. `ABILITY_REDBULL_CHUG`) explicitly state **"until the start of your next turn"** (expiring at the controller's next `SHIFT_START`).
   - Permanent buffs (`PERMANENT`, e.g. `ABILITY_BENCH_TEST`, `ABILITY_ACTING_STUDENT`, `ABILITY_GRADUATING`, `ABILITY_TIMBITS`, `ABILITY_RABBIT_IN_A_HAT`) explicitly state **"permanently"**.
   - Target restrictions (`ANY_FRIENDLY_CHARACTER`, `ANY_ENEMY_CHARACTER`, `FRIENDLY_WORK_STUDY`, `RANDOM_FRIENDLY_WORK_STUDY`, `ANOTHER_RANDOM_FRIENDLY_CHARACTER`, `ENEMY_EQUIPMENT`) are stated verbatim in the printed text.
4. **Transparent Separation of Engine-Ready Cards vs. Cards Requiring Director Decisions (`NEW MECHANIC REQUIRED`):**
   - For the **25 cards** (`2 COMPATIBLE + 7 CORRECT TEXT + 16 REASSIGN EXISTING ABILITY`) whose gameplay role is cleanly served by an existing ability in `CANONICAL_ABILITY_CATALOG`, the specification below provides their **immediately executable, 100% code-verified canonical configuration**.
   - For the **11 cards** classified as **`NEW MECHANIC REQUIRED`** (`bw-s1-003`, `bw-s1-005`, `bw-s1-007`, `bw-s1-008`, `bw-s1-013`, `bw-s1-015`, `bw-s1-025`, `bw-s1-031`, `bw-s1-033`, `bw-s1-034`, `bw-s1-035`) — plus the **3 `FACULTY` cards** (`bw-s1-015`, `bw-s1-018`, `bw-s1-019`) whose proposed `Tenured Immunity` keyword is frozen under **HOLD Q8** — we do **NOT** force a silent downgrade or pretend unimplemented mechanics exist. Instead, each of those 11 cards presents:
     - **Path A (Original Design Intent — New Mechanic Required; Requires Director Approval):** The exact new `abilityId` / `EffectType` / engine rule that would need to be authorized.
     - **Path B (Zero-Engine-Edit Canonical Alternative — Works Today in `src/engine/abilities.ts`):** The closest verified canonical ability in `CANONICAL_ABILITY_CATALOG` that works right now with zero engine modifications.
5. **All 12 Frozen HOLD Decisions Preserved Untouched:**
   - `Q1` (`DOODLE FRONT`), `Q2` (`Late Fines`), `Q3` (`Forest of Century Stands`), `Q4` (`Maya` self-rebate), `Q5` (Equipment host eligibility), `Q6` (`Double-Booked` / `Emergency Coffee Stash` / `Dark Roast` target scope), `Q7` (`Broadcast 4K Camera Rig` text), `Q8` (remaining signature abilities: `Ablative`, `Tenured Immunity`, `Rapid Solder`), `E-23`, `E-25`, `E-27`, and `E-28` (`Fast Track` immediate queue resolution) remain strictly untouched.

---

## 2. CORRECTED 36-CARD SPECIFICATIONS (`bw-s1-001` – `bw-s1-036`)

---

### SECTION A: SUPERVISORS (Cards #1 – #5)

#### Card #1 (`bw-s1-001`) — **Avery Chen, Lead Floor Coordinator**
- **Disposition:** **`CORRECT TEXT`** (100% Engine Compatible Today)
- **Card Type & Rarity:** `CHARACTER` (`rarity: 'SUPERVISOR'`)
- **Department:** `TECH` (`"Student"`)
- **Classification / Subtype:** `SUPERVISOR` (`isSupervisor: true`, `isWorkStudy: false`, `subtype: 'SUPERVISOR'`)
- **Shift Cost / Stats:** Cost `5` · Attack `3` / Health `6` (`3/6`)
- **Keywords:** `['Front Desk Guard']` (`isFrontDeskGuard: true`)
- **Canonical Ability (`abilities.ts:565-575`):**
  - `abilityId: 'ABILITY_WORK_BFF'`
  - `abilityName: 'WORK BFF'`
  - `trigger: 'ON_PLAY'` (fires when played from hand; first play of this card instance only via `hasBeenPlayedBefore`)
  - `effectType: 'BUFF_STAT'`, `primaryValue: 1`, `secondaryValue: 1`, `duration: 'UNTIL_END_OF_TURN'`
  - `targetFilter: 'ALL_FRIENDLY_CHARACTERS'`, `requiresManualTarget: false`
- **Corrected Printed Rules Text:**
  > `"Front Desk Guard. WORK BFF: When played from hand for the first time, give all friendly characters on the battlefield +1/+1 this turn (expires at Clock Out)."`
- **Exact Runtime Behavior:** When Avery Chen is deployed from hand, she enters `active.battlefield` as a `3/6` `Front Desk Guard` and immediately triggers `ON_PLAY`, granting all friendly characters on the battlefield (including herself -> `4/7` on her entry turn) `+1` temporary Attack and `+1` temporary Health buffer until `CLOCK_OUT`.
- **Optional Director Decision Note (`Decision D11`):** If the Director prefers Avery Chen to grant a **permanent `+1/+1` to friendly Work Study characters only**, a new catalog entry (`ABILITY_WORK_STUDY_ANTHEM`) would be required so `ABILITY_WORK_BFF` is not redefined.

---

#### Card #2 (`bw-s1-002`) — **Marcus Vance, Chief Systems Architect**
- **Disposition:** **`CORRECT TEXT`** (100% Engine Compatible Today)
- **Card Type & Rarity:** `CHARACTER` (`rarity: 'SUPERVISOR'`)
- **Department:** `ADMIN` (`"Tech"`)
- **Classification / Subtype:** `SUPERVISOR` (`isSupervisor: true`, `isWorkStudy: false`, `subtype: 'SUPERVISOR'`)
- **Shift Cost / Stats:** Cost `6` · Attack `3` / Health `7` (`3/7`)
- **Keywords:** `['Front Desk Guard']` (`isFrontDeskGuard: true`)
- **Canonical Ability (`abilities.ts:234-244`):**
  - `abilityId: 'ABILITY_BENCH_TEST'`
  - `abilityName: 'Troubleshooting'`
  - `trigger: 'START_OF_SHIFT'`
  - `effectType: 'BUFF_STAT'`, `primaryValue: 1`, `secondaryValue: 1`, `duration: 'PERMANENT'`
  - `targetFilter: 'RANDOM_FRIENDLY_CHARACTER'`, `requiresManualTarget: false`
- **Corrected Printed Rules Text:**
  > `"Front Desk Guard. Troubleshooting: At the start of your shift, give a random friendly character on the battlefield +1/+1 permanently."`
- **Exact Runtime Behavior:** High-durability `3/7` `Front Desk Guard` Supervisor that permanently upgrades a random friendly character on the battlefield (including himself if he is your only character) by `+1/+1` at the start of each of your shifts (`executeShiftStart`).

---

#### Card #3 (`bw-s1-003`) — **Dean Evelyn Frost, Compliance Director**
- **Disposition:** **`NEW MECHANIC REQUIRED`** (**Director Decision D1**)
- **Card Type & Rarity:** `CHARACTER` (`rarity: 'SUPERVISOR'`)
- **Department:** `FACILITIES` (`"Anti Workstudy"`)
- **Classification / Subtype:** `SUPERVISOR` (`isSupervisor: true`, `isWorkStudy: false`, `subtype: 'SUPERVISOR'`)
- **Shift Cost / Stats:** Cost `6` · Attack `4` / Health `6` (`4/6`)
- **Keywords:** `[]` (or `['Front Desk Guard']` under Path B)
- **Why Flagged:** The proposed `ABILITY_STAGE_HAZARD` (*Tangled Sandbag*) does not exist in `src/engine/abilities.ts`.
- **Path A (Original Intent — New Catalog Entry Required; Requires Director Approval):**
  - Register `ABILITY_STAGE_HAZARD` (`name: 'Tangled Sandbag'`, `trigger: 'END_OF_SHIFT'`, `targetFilter: 'RANDOM_ENEMY_CHARACTER'`, `effectType: 'DAMAGE'`, `primaryValue: 1`) in `CANONICAL_ABILITY_CATALOG` and `ALL_OFFICIAL_ABILITIES_CATALOG`.
  - **Printed Rules Text (Path A):** `"Tangled Sandbag: At the end of your shift, deal 1 damage to a random opposing character (or to enemy Player Health if the opponent controls no characters)."` *(Note: In `abilities.ts:1726-1731`, `DAMAGE` with `RANDOM_ENEMY_CHARACTER` automatically deals splash damage to `opponent.playerHealth` when `opponent.battlefield` is empty!).*
- **Path B (Zero-Engine-Edit Canonical Alternative — Works Today):**
  - Use **`ABILITY_HEAVY_FLIGHT_CASE` (`Rapid Return` — `abilities.ts:288-296`)**: `trigger: 'ON_DAMAGE_TAKEN'`, `targetFilter: 'ATTACKER'`, `effectType: 'DAMAGE'`, `primaryValue: 1`.
  - **Printed Rules Text (Path B):** `"Rapid Return: Whenever this character takes damage, deal 1 damage to the attacker."`

---

#### Card #4 (`bw-s1-004`) — **Sloane Mercer, Master Scheduler**
- **Disposition:** **`REASSIGN EXISTING ABILITY`** (**Director Decision D2** for repeatable `START_OF_SHIFT` draw vs existing canonical ability)
- **Card Type & Rarity:** `CHARACTER` (`rarity: 'SUPERVISOR'`)
- **Department:** `BOOKING` (`"CHAOS"`)
- **Classification / Subtype:** `SUPERVISOR` (`isSupervisor: true`, `isWorkStudy: false`, `subtype: 'SUPERVISOR'`)
- **Shift Cost / Stats:** Cost `5` · Attack `3` / Health `5` (`3/5`)
- **Keywords:** `[]`
- **Canonical Ability Assignment (Works Today — `abilities.ts:599-609`):**
  - `abilityId: 'ABILITY_RABBIT_IN_A_HAT'`
  - `abilityName: 'Rabbit in a Hat'`
  - `trigger: 'ON_SPELL_CAST'`
  - `effectType: 'BUFF_STAT'`, `primaryValue: 1`, `secondaryValue: 0`, `duration: 'PERMANENT'`
  - `targetFilter: 'ALL_FRIENDLY_CHARACTERS'`, `requiresManualTarget: false`
- **Corrected Printed Rules Text (Canonical Assignment):**
  > `"Rabbit in a Hat: Whenever you cast an Incident spell, give all friendly characters on the battlefield +1 Attack permanently."`
- **Alternative Canonical Option (Immediate Draw on Deploy):**
  - `abilityId: 'ABILITY_EXPRESS_CHECKOUT'` (`Express Checkout` — `ON_DEPLOY`: *"On Deploy, draw 1 card."*).
- **Optional New-Mechanic Path (`Decision D2`):** If the Director wants repeatable `START_OF_SHIFT: Draw 1 card` (`ABILITY_CLIPBOARD_AUDIT`), a new catalog preset can be registered when authorized.

---

#### Card #5 (`bw-s1-005`) — **Director Zeke "The Void" Sterling**
- **Disposition:** **`NEW MECHANIC REQUIRED`** (**Director Decision D3**)
- **Card Type & Rarity:** `CHARACTER` (`rarity: 'SUPERVISOR'`)
- **Department:** `CHAOS` (`"1/1"`)
- **Classification / Subtype:** `SUPERVISOR` (`isSupervisor: true`, `isWorkStudy: false`, `subtype: 'SUPERVISOR'`)
- **Shift Cost / Stats:** Cost `7` · Attack `5` / Health `6` (`5/6`; or `5/8` if using `ABILITY_HOT_LIGHTS` under Path B)
- **Keywords:** `['Rush']` (`isRush: true` — can attack opposing characters immediately on the turn he is deployed from hand, but cannot attack enemy Player Health on his entry turn).
- **Why Flagged:** The proposed `ABILITY_OVERLOAD_CIRCUIT` (*Lost the Key*, 1-damage enemy-only AoE) does not exist in `src/engine/abilities.ts`.
- **Path A (Original Intent — New Catalog Entry Required; Requires Director Approval):**
  - Register `ABILITY_OVERLOAD_CIRCUIT` (`name: 'Lost the Key'`, `trigger: 'ON_PLAY'`, `targetFilter: 'ALL_ENEMY_CHARACTERS'`, `effectType: 'DAMAGE'`, `primaryValue: 1`) in `CANONICAL_ABILITY_CATALOG` (`resolveAbilityEffect` at `abilities.ts:1617-1620` already executes `DAMAGE` on `ALL_ENEMY_CHARACTERS`).
  - **Printed Rules Text (Path A):** `"Rush (May attack opposing characters immediately on the turn it is deployed). Lost the Key: When played from hand, deal 1 damage to all opposing characters."`
- **Path B (Zero-Engine-Edit Canonical Alternative — Works Today):**
  - Use **`ABILITY_HOT_LIGHTS` (`Cap Stone Order` — `abilities.ts:332-340`)**: `trigger: 'ON_PLAY'`, `targetFilter: 'ALL_CHARACTERS'`, `effectType: 'DAMAGE'`, `primaryValue: 2` (with base stats `5/8` so Zeke enters at `5/6` after his own 2-damage AoE wave), OR **`ABILITY_EXPOSÉ_REPORT` (`Boss Dirt`)**: `ON_DEPLOY`: Deal `2` damage to the enemy Supervisor.
  - **Printed Rules Text (Path B — `Cap Stone Order`):** `"Rush. Cap Stone Order: When played from hand, deal 2 damage to all characters on the battlefield (including this character)."`

---

### SECTION B: CHARACTERS — WORK STUDY & FACULTY (Cards #6 – #19)

#### Card #6 (`bw-s1-006`) — **Lobby Check-In Monitor**
- **Disposition:** **`CORRECT TEXT`** (100% Engine Compatible Today)
- **Card Type & Rarity:** `CHARACTER` (`rarity: 'COMMON'`)
- **Department:** `ADMIN` (`"Tech"`)
- **Classification / Subtype:** `WORK_STUDY` (`isWorkStudy: true`, `subtype: 'WORK_STUDY'`)
- **Shift Cost / Stats:** Cost `1` · Attack `1` / Health `3` (`1/3`)
- **Keywords:** `['Front Desk Guard']` (`isFrontDeskGuard: true`)
- **Canonical Ability (`abilities.ts:394-402`):**
  - `abilityId: 'ABILITY_DIVINE_LANYARD'`
  - `abilityName: 'Successful scan'`
  - `trigger: 'ON_DEPLOY'`, `targetFilter: 'SELF'`, `effectType: 'BUFF_STAT'`, `primaryValue: 0`, `requiresManualTarget: false`
- **Corrected Printed Rules Text:**
  > `"Front Desk Guard. Successful scan: On Deploy, gain a shield that blocks the first incoming damage."`
- **Exact Runtime Behavior:** Enters at `1/3` with `isFrontDeskGuard = true` and `hasFirstDamageShield = true`. Does not grant a `+1` Health buffer. Absorbs the first positive combat or spell damage hit completely (`0` damage taken), then takes normal damage against its `3` Health on subsequent hits.

---

#### Card #7 (`bw-s1-007`) — **Double-Shift Trainee**
- **Disposition:** **`NEW MECHANIC REQUIRED`** (**Director Decision D4**)
- **Card Type & Rarity:** `CHARACTER` (`rarity: 'COMMON'`)
- **Department:** `TECH` (`"Student"`)
- **Classification / Subtype:** `WORK_STUDY` (`isWorkStudy: true`, `subtype: 'WORK_STUDY'`)
- **Shift Cost / Stats:** Cost `1` · Attack `1` / Health `1` (`1/1`; or `1/2` under Path B)
- **Keywords:** `[]`
- **Why Flagged:** Neither `ABILITY_INTERN_SURGE` (*Shadowing*) nor `SUMMON_TOKEN` exists anywhere in `src/engine/abilities.ts`.
- **Path A (Original Intent — New Engine Effect & Catalog Entry Required; Requires Director Approval):**
  - Implement `SUMMON_TOKEN` in `resolveAbilityEffect` and register `ABILITY_INTERN_SURGE` (`ON_PLAY` or `ON_DEPLOY`: summon a `1/1` Work Study Intern to the battlefield or Booking Queue).
  - **Printed Rules Text (Path A):** `"Shadowing: When played, summon a 1/1 Work Study Intern."`
- **Path B (Zero-Engine-Edit Canonical Alternative — Works Today):**
  - Use **`ABILITY_GRADUATING` (`Graduating` — `abilities.ts:543-553`)**: `trigger: 'ON_CLOCK_OUT'`, `targetFilter: 'RANDOM_FRIENDLY_CHARACTER'`, `effectType: 'BUFF_STAT'`, `primaryValue: 1`, `secondaryValue: 2`, `duration: 'PERMANENT'`.
  - **Printed Rules Text (Path B):** `"Graduating: When this character clocks out, give a random surviving friendly character on the battlefield +1/+2 permanently."` *(Fits a 1-cost `1/1` or `1/2` Work Study trainee perfectly and puts the real, verified `ABILITY_GRADUATING` preset onto a flagship `TECH` 1-drop!).*

---

#### Card #8 (`bw-s1-008`) — **Overnight Return Clerk**
- **Disposition:** **`NEW MECHANIC REQUIRED`** (**Director Decision D5**)
- **Card Type & Rarity:** `CHARACTER` (`rarity: 'COMMON'`)
- **Department:** `FACILITIES` (`"Anti Workstudy"`)
- **Classification / Subtype:** `WORK_STUDY` (`isWorkStudy: true`, `subtype: 'WORK_STUDY'`)
- **Shift Cost / Stats:** Cost `2` · Attack `2` / Health `2` (`2/2`)
- **Keywords:** `[]`
- **Why Flagged:** Neither `ABILITY_CABLE_TANGLE` (*Untidy Return*) nor negative enemy Attack reduction (`DEBUFF_TARGET_ATTACK`) exists in `src/engine/abilities.ts` (`BUFF_STAT` only applies positive values to `friendly.battlefield`).
- **Path A (Original Intent — New Engine Effect & Catalog Entry Required; Requires Director Approval):**
  - Add enemy Attack debuff support to `BUFF_STAT` (or `DEBUFF_STAT`) with end-of-turn cleanup and register `ABILITY_CABLE_TANGLE` (`ON_PLAY`, `ANY_ENEMY_CHARACTER`, `-2` Attack this turn, `requiresManualTarget: true`).
  - **Printed Rules Text (Path A):** `"Untidy Return: When played from hand, reduce a target opposing character's Attack by 2 this turn (requires an opposing character on the battlefield to play from hand)."`
- **Path B (Zero-Engine-Edit Canonical Alternative — Works Today):**
  - Use **`ABILITY_RESERVATION_HOLD` (`Pending Approval` — `abilities.ts:204-212`)**: `trigger: 'ON_PLAY'`, `targetFilter: 'PENDING_QUEUE_TICKET'`, `effectType: 'DISRUPT_QUEUE'`, `primaryValue: 1`, `requiresManualTarget: true`, OR **`ABILITY_FADER_CORRODER` (`Fader Corroder` — `abilities.ts:474-483`)**: `trigger: 'ON_PLAY'`, `targetFilter: 'ANY_ENEMY_CHARACTER'`, `effectType: 'SILENCE_CHARACTER'`, `secondaryValue: 1` (silences and exhausts target enemy character).
  - **Printed Rules Text (Path B — `Fader Corroder`):** `"Fader Corroder: When played from hand, silence a target opposing character and exhaust them (requires an opposing character on the battlefield to play from hand)."`

---

#### Card #9 (`bw-s1-009`) — **Boom Pole Accompanist**
- **Disposition:** **`CORRECT TEXT`** (100% Engine Compatible Today)
- **Card Type & Rarity:** `CHARACTER` (`rarity: 'COMMON'`)
- **Department:** `TECH` (`"Student"`)
- **Classification / Subtype:** `WORK_STUDY` (`isWorkStudy: true`, `subtype: 'WORK_STUDY'`)
- **Shift Cost / Stats:** Cost `2` · Attack `2` / Health `2` (`2/2`)
- **Keywords:** `[]`
- **Canonical Ability (`abilities.ts:554-564`):**
  - `abilityId: 'ABILITY_ACTING_STUDENT'`
  - `abilityName: 'Acting Student'`
  - `trigger: 'START_OF_COMBAT'`
  - `effectType: 'BUFF_STAT'`, `primaryValue: 2`, `secondaryValue: 2`, `duration: 'PERMANENT'`
  - `targetFilter: 'ANOTHER_RANDOM_FRIENDLY_CHARACTER'`, `requiresManualTarget: false`
- **Corrected Printed Rules Text:**
  > `"Acting Student: Start of Combat — Whenever this character declares an attack, give another random friendly character on the battlefield +2/+2 permanently."`
- **Exact Runtime Behavior:** Whenever Boom Pole Accompanist attacks, `START_OF_COMBAT` (`combat.ts:300-306`) automatically selects another random living friendly character on your battlefield (`s.card.instanceId !== sourceInstanceId`) and permanently grants it `+2` Attack and `+2` Health before combat damage resolves. Never buffs itself; safely does nothing if attacking alone.
- *(Note: If the Director prefers a manual on-deploy buff instead, `ABILITY_FIELD_PROMOTION` / `Extra Pin` gives a target friendly character `+1/+1` permanently on `ON_DEPLOY`).*

---

#### Card #10 (`bw-s1-010`) — **Cage Barcode Scanner**
- **Disposition:** **`CORRECT TEXT`** (100% Engine Compatible Today)
- **Card Type & Rarity:** `CHARACTER` (`rarity: 'COMMON'`)
- **Department:** `ADMIN` (`"Tech"`)
- **Classification / Subtype:** `WORK_STUDY` (`isWorkStudy: true`, `subtype: 'WORK_STUDY'`)
- **Shift Cost / Stats:** Cost `2` · Attack `2` / Health `3` (`2/3`)
- **Keywords:** `[]`
- **Canonical Ability (`abilities.ts:213-221`):**
  - `abilityId: 'ABILITY_EXPRESS_CHECKOUT'`
  - `abilityName: 'Express Checkout'`
  - `trigger: 'ON_DEPLOY'`, `targetFilter: 'SELF'`, `effectType: 'DRAW_CARDS'`, `primaryValue: 1`, `requiresManualTarget: false`
- **Corrected Printed Rules Text:**
  > `"Express Checkout: On Deploy, draw 1 card."`
- **Exact Runtime Behavior:** Fires `ON_DEPLOY` whether deployed directly from hand (`actions.ts:871`) or resolved from the Booking Queue (`turn_manager.ts:1064`), drawing 1 card (respecting the 8-card hand cap).

---

#### Card #11 (`bw-s1-011`) — **Waitlist Scalper**
- **Disposition:** **`REASSIGN EXISTING ABILITY`** (100% Engine Compatible Today)
- **Card Type & Rarity:** `CHARACTER` (`rarity: 'UNCOMMON'`)
- **Department:** `BOOKING` (`"CHAOS"`)
- **Classification / Subtype:** `WORK_STUDY` (`isWorkStudy: true`, `subtype: 'WORK_STUDY'`)
- **Shift Cost / Stats:** Cost `2` · Attack `3` / Health `1` (`3/1`)
- **Keywords:** `['Infiltration']` (`isInfiltration: true` — attacks bypass opposing `Front Desk Guard` characters)
- **Canonical Ability Assignment (`abilities.ts:310-318`):**
  - `abilityId: 'ABILITY_EXPOSÉ_REPORT'`
  - `abilityName: 'Boss Dirt'`
  - `trigger: 'ON_DEPLOY'`, `targetFilter: 'ENEMY_SUPERVISOR'`, `effectType: 'DAMAGE'`, `primaryValue: 2`, `requiresManualTarget: false`
- **Corrected Printed Rules Text:**
  > `"Infiltration (Attacks ignore Front Desk Guard). Boss Dirt: On Deploy, deal 2 damage to the enemy Supervisor's Player Health."`
- **Exact Runtime Behavior:** Replacing the non-existent `ABILITY_CABLE_WHIP` with canonical `ABILITY_EXPOSÉ_REPORT` (**Boss Dirt**) delivers immediate 2-damage face burn on deployment (whether played from hand or deployed from the Booking Queue) while deploying a `3/1` `Infiltration` threat that bypasses Guards on subsequent turns.

---

#### Card #12 (`bw-s1-012`) — **Switchboard Triage Tech**
- **Disposition:** **`REASSIGN EXISTING ABILITY`** (100% Engine Compatible Today — ID Typo Corrected)
- **Card Type & Rarity:** `CHARACTER` (`rarity: 'COMMON'`)
- **Department:** `ADMIN` (`"Tech"`)
- **Classification / Subtype:** `WORK_STUDY` (`isWorkStudy: true`, `subtype: 'WORK_STUDY'`)
- **Shift Cost / Stats:** Cost `3` · Attack `2` / Health `4` (`2/4`)
- **Keywords:** `['Front Desk Guard']` (`isFrontDeskGuard: true`)
- **Canonical Ability (`abilities.ts:224-233`):**
  - `abilityId: 'ABILITY_GAFFER_TAPE_PATCH'` *(corrected from typo `ABILITY_GAFFER_PATCH`)*
  - `abilityName: 'Gaffer Tape Patch'` *(corrected from non-existent `Booked Out`)*
  - `trigger: 'ON_DEPLOY'`, `targetFilter: 'ANY_FRIENDLY_CHARACTER'`, `effectType: 'HEAL_STAMINA'`, `primaryValue: 3`, `requiresManualTarget: true`
- **Corrected Printed Rules Text:**
  > `"Front Desk Guard. Gaffer Tape Patch: On Deploy, restore 3 Health to a target friendly character."`
- **Exact Runtime Behavior:** Deploys as a `2/4` `Front Desk Guard` and triggers `ON_DEPLOY`, opening target selection to restore up to `3` Health (clamped to `maxHealth`) to any friendly character on the battlefield (if deployed onto an empty friendly board, it can target itself at `4/4` so it never blocks deployment!).

---

#### Card #13 (`bw-s1-013`) — **Overdue Gear Collector**
- **Disposition:** **`NEW MECHANIC REQUIRED`** (**Director Decision D6**)
- **Card Type & Rarity:** `CHARACTER` (`rarity: 'UNCOMMON'`)
- **Department:** `FACILITIES` (`"Anti Workstudy"`)
- **Classification / Subtype:** `WORK_STUDY` (`isWorkStudy: true`, `subtype: 'WORK_STUDY'`)
- **Shift Cost / Stats:** Cost `3` · Attack `3` / Health `3` (`3/3`)
- **Keywords:** `[]`
- **Why Flagged:** `ABILITY_RED_TAPE` (*No Renewal*) does not exist in `src/engine/abilities.ts`, `ABILITY_BUREAUCRATIC_RED_TAPE` (*Late Fines*) is frozen under **HOLD Q2**, and `ON_ATTACK` has no `DEFENDER` target filter or negative Attack reduction effect.
- **Path A (Original Intent — New Engine Effect & Catalog Entry Required; Requires Director Approval):**
  - Add `defenderSlot` to `TriggerContext`, add a `'DEFENDER'` target filter + negative temporary Attack modifier to `BUFF_STAT`, and register `ABILITY_RED_TAPE` (`ON_ATTACK`, `DEFENDER`, `-1` Attack this turn).
  - **Printed Rules Text (Path A):** `"No Renewal: Whenever this character attacks an opposing character, reduce that defender's Attack by 1 this turn before combat damage is dealt."`
- **Path B (Zero-Engine-Edit Canonical Alternative — Works Today):**
  - Use **`ABILITY_HEAVY_FLIGHT_CASE` (`Rapid Return` — `abilities.ts:288-296`)**: `trigger: 'ON_DAMAGE_TAKEN'`, `targetFilter: 'ATTACKER'`, `effectType: 'DAMAGE'`, `primaryValue: 1` (deals 1 extra retaliation damage whenever damaged in combat!), OR **`ABILITY_ROLLING_SOUND` (`Pin Over ride` — `abilities.ts:321-331`)**: `trigger: 'ON_ATTACK'`, `targetFilter: 'ALL_FRIENDLY_CHARACTERS'`, `effectType: 'BUFF_STAT'`, `primaryValue: 1`, `duration: 'UNTIL_END_OF_TURN'` (grants `+1` Attack to all friendly characters, including itself -> attacks as a `4/3` this turn!).
  - **Printed Rules Text (Path B — `Pin Over ride`):** `"Pin Over ride: Whenever this character attacks, all friendly characters on the battlefield gain +1 Attack this turn (expires at Clock Out)."`

---

#### Card #14 (`bw-s1-014`) — **Ghost-Shift Sub**
- **Disposition:** **`REASSIGN EXISTING ABILITY`** (100% Engine Compatible Today)
- **Card Type & Rarity:** `CHARACTER` (`rarity: 'UNCOMMON'`)
- **Department:** `CHAOS` (`"1/1"`)
- **Classification / Subtype:** `WORK_STUDY` (`isWorkStudy: true`, `subtype: 'WORK_STUDY'`)
- **Shift Cost / Stats:** Cost `3` · Attack `3` / Health `2` (`3/2`)
- **Keywords:** `['Infiltration']` (`isInfiltration: true`)
- **Canonical Ability Assignment (`abilities.ts:446-453, 804-811`):**
  - `abilityId: 'ABILITY_EMERGENCY_FUNDING'` *(corrected from `ABILITY_FAST_TRACK`, which is queue countdown `-1`)*
  - `abilityName: 'Shift Help'`
  - `trigger: 'ON_PLAY'`, `targetFilter: 'SELF'`, `effectType: 'MODIFY_SHIFT'`, `primaryValue: 1`, `requiresManualTarget: false`
- **Corrected Printed Rules Text:**
  > `"Infiltration. Shift Help: When played from hand, gain 1 temporary Shift Hour this turn (unspent temporary Shift expires at Clock Out)."`
- **Exact Runtime Behavior:** Costs 3 Shift to play from hand, deploys a `3/2` `Infiltration` character onto the battlefield, and immediately refunds `+1` temporary Shift Hour via `ABILITY_EMERGENCY_FUNDING` (`Shift Help`), with zero dependency on HOLD E-28 (`Fast Track`).

---

#### Card #15 (`bw-s1-015`) — **Prof. Julian Vance, Acoustic Inspector**
- **Disposition:** **`NEW MECHANIC REQUIRED`** (**Director Decision D7** & **HOLD Q8**)
- **Card Type & Rarity:** `CHARACTER` (`rarity: 'UNCOMMON'`)
- **Department:** `FACILITIES` (`"Anti Workstudy"`)
- **Classification / Subtype:** `FACULTY` (`subtype: 'FACULTY'`, `isWorkStudy: false` — derived automatically from `"Prof."` in `displayName` in `cardCompatibilityValidator.ts:338` and `cardBridge.ts:340` without needing the `Tenured Immunity` keyword!)
- **Shift Cost / Stats:** Cost `4` · Attack `3` / Health `4` (`3/4`)
- **Keywords:** `[]` *(Omit `'Tenured Immunity'` while HOLD Q8 is frozen so players are not misled by a non-functional immunity badge; `"Prof."` in the name already classifies the card as `FACULTY` / `isWorkStudy: false`!).*
- **Why Flagged:** The proposal attempted to redefine `ABILITY_GRADUATING` (which is an approved Stage 7 Gate 2 `ON_CLOCK_OUT` `+1/+2` friendly deathrattle buff) into an `ON_PLAY` `-1/-1` enemy stat-shrinking debuff, and the engine does not support negative `-1/-1` `BUFF_STAT` values.
- **Path A (Original Intent — New Engine Effect & Catalog Entry Required; Requires Director Approval):**
  - Implement negative stat modification in `BUFF_STAT` (with SBA Clock Out when `health <= 0`) under a **new** ability ID `ABILITY_ACADEMIC_PROBATION` (`name: 'Academic Probation'`, `ON_PLAY` or `ON_DEPLOY`, `ANY_ENEMY_CHARACTER`, `-1/-1` permanently), leaving `ABILITY_GRADUATING` untouched.
  - **Printed Rules Text (Path A):** `"Academic Probation: On Deploy, give a target opposing character -1/-1 permanently."`
- **Path B (Zero-Engine-Edit Canonical Alternative — Works Today):**
  - Assign **`ABILITY_ROOT_CAUSE_ANALYSIS` (`Pin Access Removed` — `abilities.ts:343-352`)**: `trigger: 'ON_DEPLOY'`, `targetFilter: 'ANY_ENEMY_CHARACTER'`, `effectType: 'SILENCE_CHARACTER'`, `primaryValue: 0`, `requiresManualTarget: true`.
  - **Printed Rules Text (Path B — `Pin Access Removed`):** `"Pin Access Removed: On Deploy, silence a target opposing character (removes all abilities, keywords, equipment bonuses, and temporary buffs)."` *(Because `ABILITY_ROOT_CAUSE_ANALYSIS` uses `trigger: 'ON_DEPLOY'`, Prof. Julian Vance can also be played onto an empty enemy board without `actions.ts:350` blocking him!).*

---

#### Card #16 (`bw-s1-016`) — **Greenroom Barista Intern**
- **Disposition:** **`REASSIGN EXISTING ABILITY`** (100% Engine Compatible Today)
- **Card Type & Rarity:** `CHARACTER` (`rarity: 'UNCOMMON'`)
- **Department:** `BOOKING` (`"CHAOS"`)
- **Classification / Subtype:** `WORK_STUDY` (`isWorkStudy: true`, `subtype: 'WORK_STUDY'`)
- **Shift Cost / Stats:** Cost `4` · Attack `3` / Health `4` (`3/4`)
- **Keywords:** `[]`
- **Canonical Ability Assignment (`abilities.ts:321-331`):**
  - `abilityId: 'ABILITY_ROLLING_SOUND'` *(replaces non-existent `ABILITY_MORALE_BOOST` / `Pay day`)*
  - `abilityName: 'Pin Over ride'`
  - `trigger: 'ON_ATTACK'`, `targetFilter: 'ALL_FRIENDLY_CHARACTERS'`, `effectType: 'BUFF_STAT'`, `primaryValue: 1`, `secondaryValue: 0`, `duration: 'UNTIL_END_OF_TURN'`, `requiresManualTarget: false`
- **Corrected Printed Rules Text:**
  > `"Pin Over ride: Whenever this character attacks, all friendly characters on the battlefield gain +1 Attack this turn (expires at Clock Out)."`
- **Exact Runtime Behavior:** Whenever Greenroom Barista Intern declares an attack (`combat.ts:308-314`), `ON_ATTACK` resolves before combat damage is calculated, giving every friendly character on the battlefield (including Greenroom Barista Intern herself -> attacks for `4`!) `+1` temporary Attack until `CLOCK_OUT`.
- *(Alternative Canonical Option: `ABILITY_TIMBITS` / `Timbits` — `END_OF_SHIFT`: *"At the end of your turn, give a random friendly Work Study character +1 Attack permanently."*).*

---

#### Card #17 (`bw-s1-017`) — **Server Rack Custodian**
- **Disposition:** **`REASSIGN EXISTING ABILITY`** (100% Engine Compatible Today)
- **Card Type & Rarity:** `CHARACTER` (`rarity: 'UNCOMMON'`)
- **Department:** `ADMIN` (`"Tech"`)
- **Classification / Subtype:** `WORK_STUDY` (`isWorkStudy: true`, `subtype: 'WORK_STUDY'`)
- **Shift Cost / Stats:** Cost `5` · Attack `3` / Health `6` (`3/6`)
- **Keywords:** `['Front Desk Guard']` (`isFrontDeskGuard: true`)
- **Canonical Ability Assignment (`abilities.ts:455-462, 778-784`):**
  - `abilityId: 'ABILITY_SUPERVISOR_COUNSEL'` *(replaces non-existent `ABILITY_FIRST_AID_KIT`)*
  - `abilityName: 'Happy Vicky'`
  - `trigger: 'ON_DEPLOY'`, `targetFilter: 'FRIENDLY_SUPERVISOR'`, `effectType: 'HEAL_MORALE'`, `primaryValue: 4`, `requiresManualTarget: false`
- **Corrected Printed Rules Text:**
  > `"Front Desk Guard. Happy Vicky: On Deploy, restore 4 Player Health to your Supervisor."`
- **Exact Runtime Behavior:** Enters the battlefield as a `3/6` `Front Desk Guard` and restores `4` Player Health (clamped to `maxPlayerHealth` = `30`) on deployment (`ON_DEPLOY`, working both from hand and from the Booking Queue).

---

#### Card #18 (`bw-s1-018`) — **Prof. Arthur Pendelton, Safety Marshal**
- **Disposition:** **`REASSIGN EXISTING ABILITY`** (100% Engine Compatible Today once ID corrected; `Tenured Immunity` omitted per **HOLD Q8**)
- **Card Type & Rarity:** `CHARACTER` (`rarity: 'RARE'`)
- **Department:** `CHAOS` (`"1/1"`)
- **Classification / Subtype:** `FACULTY` (`subtype: 'FACULTY'`, `isWorkStudy: false` via `"Prof."` prefix)
- **Shift Cost / Stats:** Cost `7` · Attack `5` / Health `6` (`5/6`)
- **Keywords:** `[]` *(Omit `'Tenured Immunity'` while HOLD Q8 is frozen).*
- **Canonical Ability (`abilities.ts:245-254, 638-645`):**
  - `abilityId: 'ABILITY_SHORT_CIRCUIT'` *(corrected from non-existent `ABILITY_FEEDBACK_SPIKE`)*
  - `abilityName: 'Spotify Take over'`
  - `trigger: 'ON_PLAY'`, `targetFilter: 'ANY_ENEMY_CHARACTER'`, `effectType: 'DAMAGE'`, `primaryValue: 3`, `requiresManualTarget: true`
- **Corrected Printed Rules Text:**
  > `"Spotify Take over: When played from hand, deal 3 damage to a target opposing character (requires an opposing character on the battlefield to play from hand)."`
- **Exact Runtime Behavior:** When played from hand while the opponent controls at least 1 character (`actions.ts:350-359`), Prof. Pendelton enters the battlefield as a `5/6` `FACULTY` character and pauses for manual target selection (`ABILITY_TARGET_SELECTION`) to deal `3` damage to a chosen opposing character. (If the opponent's battlefield is empty, he can be queued via `QUEUE_CARD`).

---

#### Card #19 (`bw-s1-019`) — **Prof. Helena Thorne, Archival Sovereign**
- **Disposition:** **`REASSIGN EXISTING ABILITY`** (100% Engine Compatible Today once ID corrected; `Tenured Immunity` omitted per **HOLD Q8**)
- **Card Type & Rarity:** `CHARACTER` (`rarity: 'RARE'`)
- **Department:** `CHAOS` (`"1/1"`)
- **Classification / Subtype:** `FACULTY` (`subtype: 'FACULTY'`, `isWorkStudy: false` via `"Prof."` prefix)
- **Shift Cost / Stats:** Cost `8` · Attack `6` / Health `8` (`6/8`)
- **Keywords:** `['Front Desk Guard']` (`isFrontDeskGuard: true`; omit `'Tenured Immunity'` while HOLD Q8 is frozen)
- **Canonical Ability (`abilities.ts:297-307, 720-728`):**
  - `abilityId: 'ABILITY_CAGE_LOCKDOWN'` *(corrected from non-existent `ABILITY_EMERGENCY_STASH`)*
  - `abilityName: 'Timmy Run'`
  - `trigger: 'ON_DEPLOY'`, `targetFilter: 'ALL_FRIENDLY_CHARACTERS'`, `effectType: 'BUFF_STAT'`, `primaryValue: 0`, `secondaryValue: 2`, `duration: 'UNTIL_END_OF_TURN'`, `requiresManualTarget: false`
- **Corrected Printed Rules Text:**
  > `"Front Desk Guard. Timmy Run: On Deploy, give all friendly characters on the battlefield +2 Health this turn (expires at Clock Out)."`
- **Exact Runtime Behavior:** Enters as a `6/8` `Front Desk Guard` `FACULTY` character and immediately grants all friendly characters on the battlefield (including herself -> `6/10` on her deploy turn) `+2` temporary Health buffer (`temporaryStaminaBuffer += 2`) until `CLOCK_OUT`, allowing existing ready teammates to take favorable combat trades that turn.

---

### SECTION C: EQUIPMENT (Cards #20 – #25)

#### Card #20 (`bw-s1-020`) — **Laminated Pass Holder**
- **Disposition:** **`COMPATIBLE`** (100% Engine Compatible Today)
- **Card Type & Rarity:** `EQUIPMENT` (`rarity: 'COMMON'`)
- **Department:** `ADMIN` (`"Tech"`)
- **Classification / Subtype:** `NONE` (`isWorkStudy: false`)
- **Shift Cost / Bonuses:** Cost `1` · `+0` Attack / `+1` Health (`equipmentBonus: { efficiency: 0, maxStamina: 1, attack: 0, health: 1 }`)
- **Keywords:** `[]`
- **Canonical Ability (`abilities.ts:394-402`):**
  - `abilityId: 'ABILITY_DIVINE_LANYARD'`
  - `abilityName: 'Successful scan'`
  - `trigger: 'ON_DEPLOY'`, `targetFilter: 'SELF'`, `effectType: 'BUFF_STAT'`, `primaryValue: 0`
- **Corrected Printed Rules Text:**
  > `"Attach to an active friendly character (+0/+1). Successful scan: Grants the equipped character a shield that blocks the first incoming damage."`
- **Exact Runtime Behavior:** Attaches to a friendly character on the battlefield (`< 2` attachments), granting `+0/+1` and calling `grantFirstDamageShield(hostSlot.card, card.instanceId)` (`actions.ts:759-761`, `turn_manager.ts:889-891`).

---

#### Card #21 (`bw-s1-021`) — **Coiled XLR Boom Lead**
- **Disposition:** **`REASSIGN EXISTING ABILITY`** (100% Engine Compatible Today)
- **Card Type & Rarity:** `EQUIPMENT` (`rarity: 'COMMON'`)
- **Department:** `TECH` (`"Student"`)
- **Classification / Subtype:** `NONE` (`isWorkStudy: false`)
- **Shift Cost / Bonuses:** Cost `2` · `+2` Attack / `+0` Health (`equipmentBonus: { efficiency: 2, maxStamina: 0, attack: 2, health: 0 }`)
- **Keywords:** `[]`
- **Canonical Ability Assignment (`abilities.ts:213-221`):**
  - `abilityId: 'ABILITY_EXPRESS_CHECKOUT'` *(replaces `ABILITY_RABBIT_IN_A_HAT`, which is `ON_SPELL_CAST` `+1` team Attack, not Draw 1)*
  - `abilityName: 'Express Checkout'`
  - `trigger: 'ON_DEPLOY'`, `targetFilter: 'SELF'`, `effectType: 'DRAW_CARDS'`, `primaryValue: 1`, `requiresManualTarget: false`
- **Corrected Printed Rules Text:**
  > `"Attach to an active friendly character (+2/+0). Express Checkout: When equipped, draw 1 card."`
- **Exact Runtime Behavior:** Attaches to a living friendly character (`+2/+0`) and dispatches `ON_DEPLOY` (`actions.ts:798-807` when played from hand; `turn_manager.ts:893-901` when resolved from Booking Queue), drawing `1` card (`stage7_gate4_spell_equip_repairs.test.ts:255-289` Test `E-17`).

---

#### Card #22 (`bw-s1-022`) — **Ergonomic Utility Harness**
- **Disposition:** **`COMPATIBLE`** (100% Engine Compatible Today)
- **Card Type & Rarity:** `EQUIPMENT` (`rarity: 'COMMON'`)
- **Department:** `FACILITIES` (`"Anti Workstudy"`)
- **Classification / Subtype:** `NONE` (`isWorkStudy: false`)
- **Shift Cost / Bonuses:** Cost `2` · `+1` Attack / `+2` Health (`equipmentBonus: { efficiency: 1, maxStamina: 2, attack: 1, health: 2, grantedKeywords: ['Front Desk Guard'] }`)
- **Keywords:** `['Front Desk Guard']`
- **Canonical Ability:** `abilityId: null` (Keyword Grant: `Front Desk Guard`, or `abilityId: 'ABILITY_FRONT_DESK_GUARD'` / `Staging Order 1`)
- **Corrected Printed Rules Text:**
  > `"Attach to an active friendly character (+1/+2). Grants the equipped character Front Desk Guard."`
- **Exact Runtime Behavior:** Grants `+1` Attack, `+2` Health, and `isFrontDeskGuard = true` to the equipped host character via `recalculateCharacterStats` and `recalculateKeywords` (`state.ts:1066-1168`).

---

#### Card #23 (`bw-s1-023`) — **Calibration Signal Generator**
- **Disposition:** **`CORRECT TEXT`** (100% Engine Compatible Today)
- **Card Type & Rarity:** `EQUIPMENT` (`rarity: 'UNCOMMON'`)
- **Department:** `ADMIN` (`"Tech"`)
- **Classification / Subtype:** `NONE` (`isWorkStudy: false`)
- **Shift Cost / Bonuses:** Cost `3` · `+1` Attack / `+3` Health (`equipmentBonus: { efficiency: 1, maxStamina: 3, attack: 1, health: 3 }`)
- **Keywords:** `[]`
- **Canonical Ability (`abilities.ts:234-244`):**
  - `abilityId: 'ABILITY_BENCH_TEST'`
  - `abilityName: 'Troubleshooting'`
  - `trigger: 'START_OF_SHIFT'`, `targetFilter: 'RANDOM_FRIENDLY_CHARACTER'`, `effectType: 'BUFF_STAT'`, `primaryValue: 1`, `secondaryValue: 1`, `duration: 'PERMANENT'`, `requiresManualTarget: false`
- **Corrected Printed Rules Text:**
  > `"Attach to an active friendly character (+1/+3). Troubleshooting: At the start of your shift, give a random friendly character on the battlefield +1/+1 permanently."`
- **Exact Runtime Behavior:** Grants `+1/+3` to the host character and triggers at `START_OF_SHIFT` (`collectTriggerCandidates` at `abilities.ts:2489-2501` iterates `slot.card.attachments`), giving a random friendly character on the battlefield `+1/+1` permanently at the start of every shift while the host is alive and unsilenced.

---

#### Card #24 (`bw-s1-024`) — **Master Override Keycard**
- **Disposition:** **`REASSIGN EXISTING ABILITY`** (100% Engine Compatible Today)
- **Card Type & Rarity:** `EQUIPMENT` (`rarity: 'UNCOMMON'`)
- **Department:** `BOOKING` (`"CHAOS"`)
- **Classification / Subtype:** `NONE` (`isWorkStudy: false`)
- **Shift Cost / Bonuses:** Cost `3` · `+2` Attack / `+1` Health (`equipmentBonus: { efficiency: 2, maxStamina: 1, attack: 2, health: 1 }`)
- **Keywords:** `[]`
- **Canonical Ability Assignment (`abilities.ts:446-453, 804-811`):**
  - `abilityId: 'ABILITY_EMERGENCY_FUNDING'` *(replaces `ABILITY_FAST_TRACK`, which reduces queue countdowns instead of granting `+1` temporary Shift)*
  - `abilityName: 'Shift Help'`
  - `trigger: 'ON_PLAY'`, `targetFilter: 'SELF'`, `effectType: 'MODIFY_SHIFT'`, `primaryValue: 1`, `requiresManualTarget: false`
- **Corrected Printed Rules Text:**
  > `"Attach to an active friendly character (+2/+1). Shift Help: When equipped from hand, gain 1 temporary Shift Hour this turn."`
- **Exact Runtime Behavior:** Costs 3 Shift to equip onto a friendly character (`+2/+1`) and immediately dispatches `ON_PLAY` (`actions.ts:788-796`), refunding `+1` temporary Shift Hour this turn (`abilities.ts:1166-1188, 1974-1980`).

---

#### Card #25 (`bw-s1-025`) — **Stabilized Gimbal Rig**
- **Disposition:** **`NEW MECHANIC REQUIRED`** (**Director Decision D1 / D8**)
- **Card Type & Rarity:** `EQUIPMENT` (`rarity: 'RARE'`)
- **Department:** `CHAOS` (`"1/1"`)
- **Classification / Subtype:** `NONE` (`isWorkStudy: false`)
- **Shift Cost / Bonuses:** Cost `4` · `+3` Attack / `+2` Health (`equipmentBonus: { efficiency: 3, maxStamina: 2, attack: 3, health: 2 }`)
- **Keywords:** `[]`
- **Why Flagged:** The proposed `ABILITY_STAGE_HAZARD` (*Tangled Sandbag*) does not exist in `src/engine/abilities.ts`.
- **Path A (Original Intent — New Catalog Entry Required; Requires Director Approval):**
  - Register `ABILITY_STAGE_HAZARD` (`END_OF_SHIFT`, `DAMAGE: 1`, `RANDOM_ENEMY_CHARACTER`) in `CANONICAL_ABILITY_CATALOG` (`collectTriggerCandidates` at `abilities.ts:2489-2501` already dispatches `END_OF_SHIFT` on attached `EQUIPMENT`).
  - **Printed Rules Text (Path A):** `"Attach to an active friendly character (+3/+2). Tangled Sandbag: At the end of your shift, deal 1 damage to a random opposing character (or to enemy Player Health if the opponent controls no characters)."`
- **Path B (Zero-Engine-Edit Canonical Alternative — Works Today):**
  - Use **`ABILITY_UNATTENDED_RODENT` (`NO shift coverage` — `abilities.ts:365-373`)**: `trigger: 'ON_CLOCK_OUT'`, `targetFilter: 'RANDOM_ENEMY_CHARACTER'`, `effectType: 'DAMAGE'`, `primaryValue: 2` (explicitly verified on attached `EQUIPMENT` in [stage7_gate4_spell_equip_repairs.test.ts:371-415](./src/engine/tests/stage7_gate4_spell_equip_repairs.test.ts#L371-L415) Test `E-26`!), OR **`ABILITY_TIMBITS` (`Timbits` — `abilities.ts:576-586`)**: `END_OF_SHIFT`, `+1` Attack permanently to a random friendly Work Study.
  - **Printed Rules Text (Path B — `NO shift coverage`):** `"Attach to an active friendly character (+3/+2). NO shift coverage: When the equipped character clocks out (or this Equipment is destroyed), deal 2 damage to a random opposing character (or to enemy Player Health if the opponent controls no characters)."`

---

### SECTION D: INCIDENTS / WEBCO SPELLS (Cards #26 – #32)

#### Card #26 (`bw-s1-026`) — **Triple-Shot Espresso Run**
- **Disposition:** **`CORRECT TEXT`** (100% Engine Compatible Today)
- **Card Type & Rarity:** `INCIDENT` (`rarity: 'COMMON'`)
- **Department:** `BOOKING` (`"CHAOS"`)
- **Classification / Subtype:** `NONE` (`isWorkStudy: false`)
- **Shift Cost:** Cost `1` *(Note: See Section 3 Balance Review regarding Cost `1` vs Cost `2` for `+2/+3` until next turn)*
- **Keywords:** `[]`
- **Canonical Ability (`abilities.ts:587-598`):**
  - `abilityId: 'ABILITY_REDBULL_CHUG'`
  - `abilityName: 'Redbull Chug'`
  - `trigger: 'ON_PLAY'`, `targetFilter: 'ANY_FRIENDLY_CHARACTER'`, `effectType: 'BUFF_STAT'`, `primaryValue: 2`, `secondaryValue: 3`, `duration: 'UNTIL_NEXT_TURN_START'`, `requiresManualTarget: true`
- **Corrected Printed Rules Text:**
  > `"Redbull Chug: Give a target friendly character +2 Attack and +3 Health until the start of your next turn."`
- **Exact Runtime Behavior:** Targets a friendly character on `friendly.battlefield` (`ANY_FRIENDLY_CHARACTER`) and grants `+2` Attack and `+3` Health until the start of the controller's next turn (`executeShiftStart` in `turn_manager.ts:518-555`), clamping `health` safely to a minimum of `1` on expiration so expiry never kills a surviving character. Cannot target enemy characters and does not reduce Health by 1.

---

#### Card #27 (`bw-s1-027`) — **Mandatory Gear Recall**
- **Disposition:** **`REASSIGN EXISTING ABILITY`** (100% Engine Compatible Today — Canonical ID Assigned)
- **Card Type & Rarity:** `INCIDENT` (`rarity: 'UNCOMMON'`)
- **Department:** `FACILITIES` (`"Anti Workstudy"`)
- **Classification / Subtype:** `NONE` (`isWorkStudy: false`)
- **Shift Cost:** Cost `2`
- **Keywords:** `[]`
- **Canonical Ability (`abilities.ts:353-362, 647-654`):**
  - `abilityId: 'ABILITY_WORKAROUND'` *(corrected from non-existent `ABILITY_CONFISCATE_GEAR`)*
  - `abilityName: 'Gear Return'`
  - `trigger: 'ON_PLAY'`, `targetFilter: 'ENEMY_EQUIPMENT'`, `effectType: 'DESTROY_EQUIPMENT'`, `primaryValue: 0`, `requiresManualTarget: true`
- **Corrected Printed Rules Text:**
  > `"Gear Return: Destroy an attached Equipment card on a target opposing character and remove its stat and keyword bonuses."`
- **Exact Runtime Behavior:** Requires at least 1 opposing character on the battlefield to have attached Equipment (`prevalidateIncidentPlayTargets`), prompts target selection, destroys the attached Equipment to the opponent's Breakroom, recalculates the host's stats and keywords, and triggers the destroyed Equipment's `ON_CLOCK_OUT` if present (`stage7_gate4_spell_equip_repairs.test.ts:135-181`).

---

#### Card #28 (`bw-s1-028`) — **Emergency Sub Requisition**
- **Disposition:** **`REASSIGN EXISTING ABILITY`** (100% Engine Compatible Today — Canonical ID Assigned)
- **Card Type & Rarity:** `INCIDENT` (`rarity: 'UNCOMMON'`)
- **Department:** `TECH` (`"Student"`)
- **Classification / Subtype:** `NONE` (`isWorkStudy: false`)
- **Shift Cost:** Cost `1`
- **Keywords:** `[]`
- **Canonical Ability (`abilities.ts:267-276`):**
  - `abilityId: 'ABILITY_BUDGET_REALLOCATION'` *(corrected from non-existent `ABILITY_DOUBLE_BOOKED`)*
  - `abilityName: 'Shift Help'`
  - `trigger: 'ON_PLAY'`, `targetFilter: 'SELF'`, `effectType: 'MODIFY_SHIFT'`, `primaryValue: 2`, `secondaryValue: -1`, `requiresManualTarget: false`
- **Corrected Printed Rules Text:**
  > `"Shift Help: Spend 1 Shift to gain 2 temporary Shift Hours this turn (net +1 temporary Shift this turn; expires at Clock Out)."`
- **Exact Runtime Behavior:** Costs 1 Shift and grants `+2` temporary Shift Hours (`friendly.temporaryShift += 2`, `friendly.currentShift += 2` at `abilities.ts:1975-1980`) for a net gain of `+1` spendable Shift Hour this turn.

---

#### Card #29 (`bw-s1-029`) — **Booth Monitor Blowout**
- **Disposition:** **`REASSIGN EXISTING ABILITY`** (100% Engine Compatible Today — Canonical ID Assigned)
- **Card Type & Rarity:** `INCIDENT` (`rarity: 'COMMON'`)
- **Department:** `ADMIN` (`"Tech"`)
- **Classification / Subtype:** `NONE` (`isWorkStudy: false`)
- **Shift Cost:** Cost `2`
- **Keywords:** `[]`
- **Canonical Ability (`abilities.ts:245-254, 638-645`):**
  - `abilityId: 'ABILITY_SHORT_CIRCUIT'` *(corrected from non-existent `ABILITY_FEEDBACK_SPIKE`)*
  - `abilityName: 'Spotify Take over'`
  - `trigger: 'ON_PLAY'`, `targetFilter: 'ANY_ENEMY_CHARACTER'`, `effectType: 'DAMAGE'`, `primaryValue: 3`, `requiresManualTarget: true`
- **Corrected Printed Rules Text:**
  > `"Spotify Take over: Deal 3 damage to a target opposing character."`
- **Exact Runtime Behavior:** Requires at least 1 opposing character on the battlefield (`ANY_ENEMY_CHARACTER`), opens target selection, and deals `3` damage to the chosen opposing character.

---

#### Card #30 (`bw-s1-030`) — **Breakroom Donut Drop**
- **Disposition:** **`REASSIGN EXISTING ABILITY`** (100% Engine Compatible Today — Canonical ID & Duration Clarified)
- **Card Type & Rarity:** `INCIDENT` (`rarity: 'COMMON'`)
- **Department:** `CHAOS` (`"1/1"`)
- **Classification / Subtype:** `NONE` (`isWorkStudy: false`)
- **Shift Cost:** Cost `2`
- **Keywords:** `[]`
- **Canonical Ability (`abilities.ts:297-307, 720-728`):**
  - `abilityId: 'ABILITY_CAGE_LOCKDOWN'` *(corrected from non-existent `ABILITY_EMERGENCY_STASH`)*
  - `abilityName: 'Timmy Run'`
  - `trigger: 'ON_DEPLOY'` (normalized to Incident step in `normalizeIncidentSteps`), `targetFilter: 'ALL_FRIENDLY_CHARACTERS'`, `effectType: 'BUFF_STAT'`, `primaryValue: 0`, `secondaryValue: 2`, `duration: 'UNTIL_END_OF_TURN'`, `requiresManualTarget: false`
- **Corrected Printed Rules Text:**
  > `"Timmy Run: Give all friendly characters on the battlefield +2 Health this turn (absorbs damage during your turn and expires at Clock Out)."`
- **Exact Runtime Behavior:** Grants `+2` temporary Health buffer (`temporaryStaminaBuffer += 2`, `health += 2`, `maxHealth += 2`) to all friendly characters on `friendly.battlefield` for the remainder of the current turn (`UNTIL_END_OF_TURN`), expiring at `CLOCK_OUT` (`turn_manager.ts:1450-1497`). Ideal for protecting friendly attackers during same-turn combat trades.

---

#### Card #31 (`bw-s1-031`) — **Breaker Panel Short**
- **Disposition:** **`NEW MECHANIC REQUIRED`** (**Director Decision D3**)
- **Card Type & Rarity:** `INCIDENT` (`rarity: 'UNCOMMON'`)
- **Department:** `FACILITIES` (`"Anti Workstudy"`)
- **Classification / Subtype:** `NONE` (`isWorkStudy: false`)
- **Shift Cost:** Cost `3` (or Cost `2` if using `ABILITY_HOT_LIGHTS` under Path B)
- **Keywords:** `[]`
- **Why Flagged:** `ABILITY_OVERLOAD_CIRCUIT` (*Lost the Key*, 1-damage enemy-only AoE) does not exist in `src/engine/abilities.ts`.
- **Path A (Original Intent — New Catalog Entry Required; Requires Director Approval):**
  - Register `ABILITY_OVERLOAD_CIRCUIT` (`name: 'Lost the Key'`, `trigger: 'ON_PLAY'`, `targetFilter: 'ALL_ENEMY_CHARACTERS'`, `effectType: 'DAMAGE'`, `primaryValue: 1`) in `CANONICAL_ABILITY_CATALOG`.
  - **Printed Rules Text (Path A):** `"Lost the Key: Deal 1 damage to all opposing characters on the battlefield."`
- **Path B (Zero-Engine-Edit Canonical Alternative — Works Today):**
  - Use **`ABILITY_HOT_LIGHTS` (`Cap Stone Order` — `abilities.ts:332-340`)**: `trigger: 'ON_PLAY'`, `targetFilter: 'ALL_CHARACTERS'`, `effectType: 'DAMAGE'`, `primaryValue: 2` (replaces legacy `bw-c-005` *Projector Bulb Catastrophe* as the official Set 1 board sweeper!).
  - **Printed Rules Text (Path B — `Cap Stone Order`):** `"Cap Stone Order: Deal 2 damage to all characters on the battlefield."`

---

#### Card #32 (`bw-s1-032`) — **Administrative Expulsion Notice**
- **Disposition:** **`REASSIGN EXISTING ABILITY`** (100% Engine Compatible Today — Canonical ID Assigned)
- **Card Type & Rarity:** `INCIDENT` (`rarity: 'RARE'`)
- **Department:** `BOOKING` (`"CHAOS"`)
- **Classification / Subtype:** `NONE` (`isWorkStudy: false`)
- **Shift Cost:** Cost `4`
- **Keywords:** `[]`
- **Canonical Ability (`abilities.ts:464-472, 673-681`):**
  - `abilityId: 'ABILITY_DISCIPLINARY_DISMISSAL'` *(corrected from non-existent `ABILITY_FALSE_FIRE_ALARM`)*
  - `abilityName: 'Shift Exchange'`
  - `trigger: 'ON_PLAY'`, `targetFilter: 'ANY_ENEMY_CHARACTER'`, `effectType: 'DESTROY_CHARACTER'`, `primaryValue: 0`, `requiresManualTarget: true`
- **Corrected Printed Rules Text:**
  > `"Shift Exchange: Remove a target opposing character from the battlefield to the Breakroom."`
- **Exact Runtime Behavior:** Pre-validates that at least 1 opposing character exists on `opponent.battlefield`, opens target selection, and retires the chosen enemy character (and any attached equipment) directly to its owner's Breakroom (`abilities.ts:2152-2200`).

---

### SECTION E: POLICIES (Cards #33 – #36)

#### Card #33 (`bw-s1-033`) — **Mandatory Rest Period Policy**
- **Disposition:** **`NEW MECHANIC REQUIRED`** (**Director Decision D9**)
- **Card Type & Rarity:** `POLICY` (`rarity: 'UNCOMMON'`)
- **Department:** `ADMIN` (`"Tech"`)
- **Classification / Subtype:** `NONE` (`isWorkStudy: false`)
- **Shift Cost:** Cost `2`
- **Keywords:** `[]`
- **Why Flagged:** The proposal assigned `ABILITY_BENCH_TEST` while claiming it was *"Clear Checkout: At the end of each of your shifts, restore 1 Health to all active friendly characters."* In reality, `HEAL_STAMINA` (`abilities.ts:1766-1795`) has **no `ALL_FRIENDLY` branch**, and `ABILITY_BENCH_TEST` is **`Troubleshooting`** (`START_OF_SHIFT`: Give a random friendly character `+1/+1` permanently).
- **Path A (Original Intent — New Engine Branch & Catalog Entry Required; Requires Director Approval):**
  - Add an `ALL_FRIENDLY` branch to `HEAL_STAMINA` in `abilities.ts:1769` and register `ABILITY_CLEAR_CHECKOUT` (`name: 'Clear Checkout'`, `trigger: 'END_OF_SHIFT'`, `targetFilter: 'ALL_FRIENDLY_CHARACTERS'`, `effectType: 'HEAL_STAMINA'`, `primaryValue: 1`).
  - **Printed Rules Text (Path A):** `"Ongoing Policy — Clear Checkout: At the end of each of your shifts, restore 1 Health to all friendly characters on the battlefield (replaces any active Policy you control)."`
- **Path B (Zero-Engine-Edit Canonical Alternative — Works Today):**
  - Use **`ABILITY_BENCH_TEST` (`Troubleshooting` — `abilities.ts:234-244`)** with its **real** canonical behavior (`START_OF_SHIFT`: give a random friendly character `+1/+1` permanently, which fires every turn from `activePlayer.activePolicy` via `abilities.ts:2526-2534`!).
  - **Printed Rules Text (Path B — `Troubleshooting`):** `"Ongoing Policy — Troubleshooting: At the start of each of your shifts, give a random friendly character on the battlefield +1/+1 permanently (replaces any active Policy you control)."`

---

#### Card #34 (`bw-s1-034`) — **Unannounced Safety Inspection**
- **Disposition:** **`NEW MECHANIC REQUIRED`** (**Director Decision D1 / D10**)
- **Card Type & Rarity:** `POLICY` (`rarity: 'UNCOMMON'`)
- **Department:** `FACILITIES` (`"Anti Workstudy"`)
- **Classification / Subtype:** `NONE` (`isWorkStudy: false`)
- **Shift Cost:** Cost `3`
- **Keywords:** `[]`
- **Why Flagged:** The proposed `ABILITY_STAGE_HAZARD` (*Tangled Sandbag*) does not exist in `src/engine/abilities.ts`.
- **Path A (Original Intent — New Catalog Entry Required; Requires Director Approval):**
  - Register `ABILITY_STAGE_HAZARD` (`END_OF_SHIFT`, `DAMAGE: 1`, `RANDOM_ENEMY_CHARACTER`) in `CANONICAL_ABILITY_CATALOG` (`collectTriggerCandidates` at `abilities.ts:2526-2534` already dispatches `END_OF_SHIFT` on `activePlayer.activePolicy`).
  - **Printed Rules Text (Path A):** `"Ongoing Policy — Tangled Sandbag: At the end of each of your shifts, deal 1 damage to a random opposing character, or to enemy Player Health if the opponent controls no characters (replaces any active Policy you control)."`
- **Path B (Zero-Engine-Edit Canonical Alternative — Works Today):**
  - Use **`ABILITY_STRICT_AUDIT` (`Strict Audit Checklist` — `abilities.ts:520-528`)**, which is already wired into `calculateDeployTax()` at [src/engine/actions.ts:176-182](./src/engine/actions.ts#L176-L182) (`activePolicy.abilities?.some(a => a.name === 'Strict Audit Checklist')`) and verified by `SCEN-POL-03` in [gate2_capability_repair.test.ts:502-543](./src/engine/tests/gate2_capability_repair.test.ts#L502-L543)!
  - **Printed Rules Text (Path B — `Strict Audit Checklist`):** `"Ongoing Policy — Strict Audit Checklist: While active, opposing character deployments from hand cost +1 additional Shift (replaces any active Policy you control)."`

---

#### Card #35 (`bw-s1-035`) — **Peer Mentorship Charter**
- **Disposition:** **`NEW MECHANIC REQUIRED`** (**Director Decision D11**)
- **Card Type & Rarity:** `POLICY` (`rarity: 'RARE'`)
- **Department:** `TECH` (`"Student"`)
- **Classification / Subtype:** `NONE` (`isWorkStudy: false`)
- **Shift Cost:** Cost `3`
- **Keywords:** `[]`
- **Why Flagged:** The proposal assigned `ABILITY_WORK_BFF` while claiming it permanently gives all friendly Work Study characters `+1/+1`. In reality, `ABILITY_WORK_BFF` is a one-shot `ON_PLAY` `+1/+1` buff to all friendly characters **for 1 turn only (`UNTIL_END_OF_TURN`)** — which leaves the Policy sitting in `activePolicy` doing nothing on subsequent turns.
- **Path A (Original Intent — New Catalog Entry & Target Filter Required; Requires Director Approval):**
  - Add `'ALL_FRIENDLY_WORK_STUDY'` to `TargetFilter` / `BUFF_STAT` and register `ABILITY_PEER_MENTORSHIP` (`ON_PLAY` or `END_OF_SHIFT`, `+1/+1` `PERMANENT` to all friendly Work Study characters), without altering `ABILITY_WORK_BFF`.
  - **Printed Rules Text (Path A):** `"Policy — Peer Mentorship: When enacted, give all friendly Work Study characters on the battlefield +1/+1 permanently."`
- **Path B (Zero-Engine-Edit Canonical Alternative — Works Today):**
  - Use **`ABILITY_TIMBITS` (`Timbits` — `abilities.ts:576-586`)**: `trigger: 'END_OF_SHIFT'`, `targetFilter: 'RANDOM_FRIENDLY_WORK_STUDY'`, `effectType: 'BUFF_STAT'`, `primaryValue: 1`, `secondaryValue: 0`, `duration: 'PERMANENT'`. Because `collectTriggerCandidates` (`abilities.ts:2526-2534`) dispatches `END_OF_SHIFT` on `activePlayer.activePolicy`, `ABILITY_TIMBITS` works as a **true ongoing Work Study Policy** today!
  - **Printed Rules Text (Path B — `Timbits`):** `"Ongoing Policy — Timbits: At the end of each of your turns, give a random friendly Work Study character on the battlefield +1 Attack permanently (replaces any active Policy you control)."`

---

#### Card #36 (`bw-s1-036`) — **Wellness Stipend Directive**
- **Disposition:** **`REASSIGN EXISTING ABILITY`** (100% Engine Compatible Today — Text Corrected to Ongoing `END_OF_SHIFT` Behavior)
- **Card Type & Rarity:** `POLICY` (`rarity: 'UNCOMMON'`)
- **Department:** `BOOKING` (`"CHAOS"`)
- **Classification / Subtype:** `NONE` (`isWorkStudy: false`)
- **Shift Cost:** Cost `2`
- **Keywords:** `[]`
- **Canonical Ability (`abilities.ts:610-618`):**
  - `abilityId: 'ABILITY_VAC_TIME'`
  - `abilityName: 'Vac Time'`
  - `trigger: 'END_OF_SHIFT'`, `targetFilter: 'FRIENDLY_SUPERVISOR'`, `effectType: 'HEAL_PLAYER_HEALTH'`, `primaryValue: 1`, `requiresManualTarget: false`
- **Corrected Printed Rules Text:**
  > `"Ongoing Policy — Vac Time: At the end of each of your turns, restore 1 Player Health to your Supervisor (replaces any active Policy you control)."`
- **Exact Runtime Behavior:** While active in `activePlayer.activePolicy`, triggers `ABILITY_VAC_TIME` at `END_OF_SHIFT` (`turn_manager.ts:1401-1406`, `abilities.ts:2526-2534`), restoring `+1` Player Health (capped at `30`) at the end of every one of the controller's turns.

---

## 3. PRELIMINARY DESIGN-LEVEL BALANCE REVIEW (DESIGN ESTIMATES VS. VERIFIED ENGINE/MATCH EVIDENCE)

Per the Stage 9 Workstream C directive, this section provides a rigorous **Preliminary Design-Level Balance Review** of the corrected 36-card Official Set 1 alongside the live 64-card imported collection ([STAGE9_IMPORTED_CARD_PLAYABILITY_RECONCILIATION.md](./STAGE9_IMPORTED_CARD_PLAYABILITY_RECONCILIATION.md)).

> [!IMPORTANT]
> **Strict Distinction Between Design-Level Mathematical Estimates and Verified Match Evidence:**
> - **Verified Engine & Match Facts:** Derived from actual code execution (`src/engine/*.ts`), automated test suites (`src/engine/tests/*.test.ts`), and the November 23, 2026 live browser telemetry (`c59c6e7e-8c50-4c4f-b8c2-f39ca9d96200` and `74fce559-6913-420d-8b1f-f5abec79325b`).
> - **Design-Level Estimates:** Mathematical stat-budget calculations, turn-to-kill projections, and multi-card synergy curves that require empirical playtesting once Stage 9 implementation is authorized.

---

### 3.1 Shift Cost vs. Attack & Health Stat Curve (Corrected for Direct Hand Deployment vs. Queue Discounting)
- **Verified Engine Rule ([src/engine/actions.ts:688-888, 1030-1064](./src/engine/actions.ts#L688-L888), [src/engine/booking_queue.ts:29-42](./src/engine/booking_queue.ts#L29-L42)):**
  - The original proposal falsely assumed every character played from hand waits 1 turn in the Booking Queue. In reality:
    1. **Direct Hand Deployment (`PLAY_CARD` / `DEPLOY_CARD`):** Pays full `currentCost`, places the character **immediately onto `battlefield`** with summoning sickness (`canAttack: false` unless `isRush` or `isFirstResponder`), and fires **both `ON_PLAY` and `ON_DEPLOY` immediately**.
    2. **Booking Queue Reservation (`QUEUE_CARD`):** Pays a discounted Shift cost (`max(0, baseCost - queueDuration)`, where `queueDuration` is `1..4` turns), places a ticket in `queue` (`max 3`), and deploys onto `battlefield` when `remainingTurns` hits `0` at `SHIFT_START`, firing **`ON_DEPLOY` only** (not `ON_PLAY`).
- **Design-Level Stat Benchmark:**
  - Under direct deployment with summoning sickness, the standard vanilla stat budget is $\text{Attack} + \text{Health} \approx (2 \times \text{Shift Cost}) + 1$:
    - **Cost 1:** `3–4` total stats (`1/2`, `2/2`, `1/3`).
    - **Cost 2:** `5` total stats (`2/3`, `3/2`).
    - **Cost 3:** `7` total stats (`3/4`).
    - **Cost 4:** `9` total stats (`4/5`, `5/4`).
    - **Cost 5:** `10–11` total stats (`5/5`, `4/6`).
  - Across the 19 characters (`5` Supervisors + `14` Characters) in the 36-card set, characters carrying high-impact abilities (`Draw 1`, `Restore 3–4`, `Deal 2–3`, `Silence`, `First-Damage Shield`) appropriately pay a **1-to-3 stat point tax** below the vanilla benchmark.

---

### 3.2 `Front Desk Guard` Density & Pacing
- **Proposed `Front Desk Guard` Count in the 36-Card Set:** **7 Cards** (`6` Characters + `1` Equipment):
  - **Cost 1:** `Lobby Check-In Monitor` (`bw-s1-006`, `1/3` Guard + `Successful scan` first-damage shield)
  - **Cost 2:** `Ergonomic Utility Harness` (`bw-s1-022`, `+1/+2` Equipment granting Guard)
  - **Cost 3:** `Switchboard Triage Tech` (`bw-s1-012`, `2/4` Guard + `Gaffer Tape Patch` heal 3)
  - **Cost 5:** `Avery Chen [Sup]` (`bw-s1-001`, `3/6` Guard) & `Server Rack Custodian` (`bw-s1-017`, `3/6` Guard + `Happy Vicky` heal 4 Player Health)
  - **Cost 6:** `Marcus Vance [Sup]` (`bw-s1-002`, `3/7` Guard + `Troubleshooting` `+1/+1`/turn)
  - **Cost 8:** `Prof. Helena Thorne` (`bw-s1-019`, `6/8` Guard + `Timmy Run` `+2` team Health buffer this turn)
- **Design-Level Balance Assessment:**
  - `7` Guard sources out of `36` cards (`19.4%`), concentrated primarily in `ADMIN` (`4`) and defensive midrange (`TECH`/`FACILITIES`/`CHAOS`: `1` each), provides reliable anti-aggro stabilization at Costs 1, 2, 3, 5, 6, and 8.
  - **Counterplay Verification:** Opposing decks have three clean answers to `Front Desk Guard` walls:
    1. **`Infiltration` Bypass (`combat.ts:79, 97`):** `Waitlist Scalper` (`bw-s1-011`, Cost 2 `3/1` Infiltration) and `Ghost-Shift Sub` (`bw-s1-014`, Cost 3 `3/2` Infiltration) ignore Guards completely.
    2. **Silence (`abilities.ts:2032`):** Imported or Official `Pin Access Removed` (`ABILITY_ROOT_CAUSE_ANALYSIS`) / `Fader Corroder` strips `isFrontDeskGuard = false` and `hasFirstDamageShield = false`.
    3. **Hard Removal & Gear Destruction:** `Administrative Expulsion Notice` (`bw-s1-032`, Cost 4 `Shift Exchange`) removes any Guard regardless of Health/Shield, and `Mandatory Gear Recall` (`bw-s1-027`, Cost 2 `Gear Return`) strips `Ergonomic Utility Harness` and imported `GRIFF FRONT`.

---

### 3.3 Repeated & Board-Wide Stat Buffs
- **Actual Engine Buff Taxonomy (`abilities.ts:1841-1945`):**
  1. **Temporary Turn-End Team Buffs (`UNTIL_END_OF_TURN`, expiring at `CLOCK_OUT`):**
     - `ABILITY_WORK_BFF` (`Avery Chen` `bw-s1-001`): `+1/+1` to all friendly characters on first play only.
     - `ABILITY_ROLLING_SOUND` (`Pin Over ride` on `Greenroom Barista Intern` `bw-s1-016`): `+1/+0` to all friendly characters when attacking.
     - `ABILITY_CAGE_LOCKDOWN` (`Timmy Run` on `Prof. Helena Thorne` `bw-s1-019` & `Breakroom Donut Drop` `bw-s1-030`): `+0/+2` temporary Health buffer to all friendly characters this turn.
     - *Balance Finding:* Because all three expire at `CLOCK_OUT` of the active player's turn, they **cannot permanently snowball** a board across multiple turns. Instead, they reward tactical same-turn combat trades and lethal pushes.
  2. **Until-Next-Turn-Start Single-Target Buff (`UNTIL_NEXT_TURN_START`, expiring at controller's next `SHIFT_START`):**
     - `ABILITY_REDBULL_CHUG` (`Triple-Shot Espresso Run` `bw-s1-026`): `+2/+3` to a target friendly character until next turn start.
     - *Balance Finding (Cost `1` Risk Alert):* At **Cost `1`**, granting `+2` Attack and `+3` Health through the opponent's turn (effectively healing up to `3` combat damage via the safe expiry clamp in `turn_manager.ts:536-547`!) is **significantly above curve** (in `gate2_capability_repair.test.ts:951`, `Redbull Chug` was tested at Cost `2`). **Recommendation:** Consider pricing `Triple-Shot Espresso Run` (`bw-s1-026`) at **Cost `2`** (or monitor closely in playtesting if kept at Cost `1`).
  3. **Permanent Single-Target & Triggered Buffs (`PERMANENT`):**
     - `ABILITY_ACTING_STUDENT` (`Boom Pole Accompanist` `bw-s1-009`, Cost 2 `2/2`): Grants `+2/+2` permanently to *another* random friendly character on attack (`START_OF_COMBAT`).
     - *Balance Finding (`bw-s1-009` Risk Alert):* Because `ABILITY_ACTING_STUDENT` grants **`+2/+2` permanently** (not `+1/+2` as the original proposal author assumed!) every time `Boom Pole Accompanist` attacks, if the player has a 1-drop on Turn 1, deploys `Boom Pole Accompanist` (`2/2`) on Turn 2, and attacks with `Boom Pole Accompanist` on Turn 3, a random teammate permanently gains `+2/+2` (`4` stats) per attack! Its `2/2` body is fragile (dying to almost any 2-drop in combat when it attacks), which naturally caps it at 1 trigger in most games.
     - `ABILITY_BENCH_TEST` (`Troubleshooting` on `Marcus Vance` `bw-s1-002` & `Calibration Signal Generator` `bw-s1-023`): `+1/+1` permanently to a random friendly character at `START_OF_SHIFT`. Strong incremental value over 3+ turns, balanced by random target selection.
     - `ABILITY_RABBIT_IN_A_HAT` (`Sloane Mercer` `bw-s1-004`, Cost 5 `3/5`): `+1` Attack permanently to all friendly characters whenever you cast an `INCIDENT`. Rewards dedicated spell-tempo decks while `5` Health keeps Sloane removable.

---

### 3.4 Repeatable Card Draw
- **Verified Draw Sources in the Corrected 36-Card Set:**
  - `Cage Barcode Scanner` (`bw-s1-010`, Cost 2 `2/3` Character with `ABILITY_EXPRESS_CHECKOUT`: `ON_DEPLOY` Draw 1).
  - `Coiled XLR Boom Lead` (`bw-s1-021`, Cost 2 `+2/+0` Equipment with `ABILITY_EXPRESS_CHECKOUT`: `ON_DEPLOY` Draw 1 when equipped).
- **Design-Level Balance Assessment:**
  - Replacing the non-existent `ABILITY_CLIPBOARD_AUDIT` (`START_OF_SHIFT` repeatable draw) on `Sloane Mercer` with `ABILITY_RABBIT_IN_A_HAT` (or one-shot `ABILITY_EXPRESS_CHECKOUT`) prevents runaway passive fatigue/hand-cap overflow (hand size is strictly capped at `8` cards in `state.ts`, burning excess draws to `breakroom` at `abilities.ts:1964-1968`, and `30`-card decks hit burnout fatigue quickly if drawing 2 cards per turn).
  - Having two 2-Shift cantrips (`Cage Barcode Scanner` and `Coiled XLR Boom Lead`) plus imported 5-Shift `NOLAN RYAN` provides smooth deck cycling without early fatigue.

---

### 3.5 Player Health (Supervisor Morale) Recovery
- **Verified Player Health Recovery Sources in the Corrected 36-Card Set:**
  - `Server Rack Custodian` (`bw-s1-017`, Cost 5 `3/6` Guard with `ABILITY_SUPERVISOR_COUNSEL` / `Happy Vicky`: `ON_DEPLOY` Restore `4` Player Health; max 2 copies = up to `8` Player Health per deck).
  - `Wellness Stipend Directive` (`bw-s1-036`, Cost 2 Policy with `ABILITY_VAC_TIME`: `END_OF_SHIFT` Restore `1` Player Health at the end of each of your turns while active in `activePolicy`).
- **Design-Level Balance Assessment:**
  - Starting Player Health is `30` (clamped at `maxPlayerHealth: 30` in `abilities.ts:1822`).
  - Because each player has only **1 `activePolicy` slot** (`state.ts:191`), two copies of `Wellness Stipend Directive` cannot stack simultaneously (`+1` Player Health per turn maximum), and enacting another Policy repeals `Wellness Stipend Directive`. Thus, lifegain stabilizes against burn without creating infinite stall loops.

---

### 3.6 Equipment Stat Bonuses and Attached Triggers
- **Verified Equipment Rules (`actions.ts:306-325, 749-810`, `state.ts:1066-1186`):**
  - Maximum `2` Equipment attachments per host character (`MAX_EQUIPMENT_REACHED`).
  - Silencing the host character (`SILENCE_CHARACTER`) suppresses all attached Equipment stat bonuses, granted keywords, first-damage shields, and triggered abilities (`state.ts:1128-1171, 1506-1513`).
  - Destroying or retiring the host character moves all attached Equipment to `breakroom` (`cleanupCharacterAttachments`), creating classic 2-for-1 risk.
- **Equipment Curve Across the 6 Official Equipment Cards:**
  - **Cost 1:** `Laminated Pass Holder` (`+0/+1` + `Successful scan` 1-hit damage shield) — high utility, zero offensive inflation.
  - **Cost 2:** `Coiled XLR Boom Lead` (`+2/+0` + `Express Checkout` Draw 1) & `Ergonomic Utility Harness` (`+1/+2` + `Front Desk Guard`).
  - **Cost 3:** `Calibration Signal Generator` (`+1/+3` + `Troubleshooting` `START_OF_SHIFT` `+1/+1` random friendly) & `Master Override Keycard` (`+2/+1` + `Shift Help` `+1` temporary Shift on hand-equip -> net 2-Shift cost on Turn 3+).
  - **Cost 4:** `Stabilized Gimbal Rig` (`+3/+2` + `NO shift coverage` `ON_CLOCK_OUT` 2 random enemy damage under Path B, or `Tangled Sandbag` under Path A) — offensive counterpart to imported `GRIFF FRONT`.

---

### 3.7 Single-Target Removal and AoE Board Clears
- **Single-Target Removal:**
  - `Booth Monitor Blowout` (`bw-s1-029`, Cost 2 `INCIDENT`, `ABILITY_SHORT_CIRCUIT`: `3` damage to target opposing character) — cleanly answers early 3-Health units (`2/3`, `3/3`, `4/3`) and finishes off damaged 4–6 Health units.
  - `Prof. Arthur Pendelton` (`bw-s1-018`, Cost 7 `5/6` `CHARACTER`, `ABILITY_SHORT_CIRCUIT`: `3` damage to target opposing character on `ON_PLAY`) — late-game 2-for-1 tempo swing.
  - `Administrative Expulsion Notice` (`bw-s1-032`, Cost 4 `INCIDENT`, `ABILITY_DISCIPLINARY_DISMISSAL` / `Shift Exchange`: retire target opposing character to Breakroom) — unconditional hard removal at 4 Shift, essential for answering 6–9 Health threats and equipped Supervisors.
- **AoE Board Clears:**
  - In the live imported collection ([STAGE9_IMPORTED_CARD_PLAYABILITY_RECONCILIATION.md:147, 158](./STAGE9_IMPORTED_CARD_PLAYABILITY_RECONCILIATION.md#L147)), both `BOOKING CENTER BABY FRONT` (Cost 4 Incident) and `DRE FRONT` (Cost 6 `4/5` Character) carry `ABILITY_HOT_LIGHTS` (`Cap Stone Order`: `2` damage to all characters).
  - Adding a 1-damage enemy-only sweeper on `Breaker Panel Short` (`bw-s1-031`, Cost 3) and `Director Zeke` (`bw-s1-005`, Cost 7) under Path A (or `Cap Stone Order` under Path B) ensures wide swarm boards have reliable counterplay without invalidating 3+ Health midrange characters.

---

### 3.8 Shift Ramp & Temporary Resource Acceleration
- **Verified Ramp Cards in the 36-Card Set:**
  - `Emergency Sub Requisition` (`bw-s1-028`, Cost 1 `INCIDENT`, `ABILITY_BUDGET_REALLOCATION` / `Shift Help`: Spend 1 Shift -> Gain 2 temporary Shift Hours = **net `+1` temporary Shift Hour** at the cost of 1 card from hand).
  - `Ghost-Shift Sub` (`bw-s1-014`, Cost 3 `3/2` Character, `ABILITY_EMERGENCY_FUNDING` / `Shift Help`: Spend 3 Shift -> Gain 1 temporary Shift Hour = net 2 Shift on Turn 3+).
  - `Master Override Keycard` (`bw-s1-024`, Cost 3 `+2/+1` Equipment, `ABILITY_EMERGENCY_FUNDING` / `Shift Help`: Spend 3 Shift -> Gain 1 temporary Shift Hour = net 2 Shift on Turn 3+).
- **Design-Level Balance Assessment:**
  - Because `temporaryShift` expires at `CLOCK_OUT` ([turn_manager.ts:1509](./src/engine/turn_manager.ts#L1509)) and does **not** increase permanent `baseShiftCapacity`, `Emergency Sub Requisition` functions like a 1-turn ritual (+1 net Shift for 1 card), allowing a 5-cost Supervisor on Turn 4 without snowballing mana on future turns.
  - Furthermore, the engine's built-in **Booking Queue (`QUEUE_CARD`)** already allows any player to reserve a card `1..4` turns in advance for a `-1` to `-4` Shift discount (`calculateQueueCost` in `booking_queue.ts:29-42`), so `+1` temporary Shift burst is harmonious with the core resource economy.

---

### 3.9 Supervisor Durability (`bw-s1-001` – `bw-s1-005`)
- **Verified Supervisor Rules (`matchBridge.ts:209-211, 251-253, 271-273`):**
  - Every tournament-legal 30-card deck contains **at most 1 Supervisor card** (`supervisorCount <= 1`). Unlike player heroes (whose life total is `playerHealth: 30`), a Supervisor card is a **1-of flagship `CHARACTER` card** drawn and deployed onto the battlefield like a legendary commander.
- **Supervisor Stat & Cost Breakdown:**
  - `Avery Chen` (`TECH`, Cost 5 `3/6` Guard, `4/7` on entry turn via `WORK BFF`)
  - `Sloane Mercer` (`BOOKING`, Cost 5 `3/5`, `Rabbit in a Hat` `+1` team Attack per spell)
  - `Marcus Vance` (`ADMIN`, Cost 6 `3/7` Guard, `Troubleshooting` `+1/+1` random friendly at `START_OF_SHIFT`)
  - `Dean Evelyn Frost` (`FACILITIES`, Cost 6 `4/6`)
  - `Director Zeke` (`CHAOS`, Cost 7 `5/6` `Rush`)
- **Design-Level Balance Assessment:**
  - Having `5` to `7` Health on Costs 5–7 ensures that a player's singleton Supervisor cannot be one-shot by a single 2-Shift `Spotify Take over` (`3` damage) or `Cap Stone Order` (`2` damage), requiring either a 4-Shift hard removal spell (`Shift Exchange`), a silence (`Pin Access Removed`), or multi-unit combat to remove.

---

### 3.10 Interaction with the Live 64-Card Imported Collection (Reconciled Nov 23 State)
- **Crucial Update from [STAGE9_IMPORTED_CARD_PLAYABILITY_RECONCILIATION.md](./STAGE9_IMPORTED_CARD_PLAYABILITY_RECONCILIATION.md):**
  - The original balance review ([STAGE9_COLLECTION_BALANCE_REVIEW.md](./STAGE9_COLLECTION_BALANCE_REVIEW.md)) focused on Nov 20 stat outliers `ALI FRONT` (`1` Shift `3/4`) and `CARRARA FRONT` (`2` Shift `3/4`).
  - As verified in the live November 23 `http://localhost:3000/` reconciliation ([STAGE9_IMPORTED_CARD_PLAYABILITY_RECONCILIATION.md:25, 142, 151, 154, 178, 189](./STAGE9_IMPORTED_CARD_PLAYABILITY_RECONCILIATION.md#L25)), **the Director already rebalanced `ALI FRONT` to `2` Shift `2/2`, `CARRARA FRONT` to `3` Shift `3/4`, `DIANA` to `3` Shift `3/4`, `JENNA DODMAN FRONT` to `2` Shift `3/2`, and `ROB AMBROSE AUDU FRONT` to `5` Shift `5/5`!**
  - Meanwhile, the live 64-card imported collection contains **new high-stat early hockey-card Work Study characters** verified in live matches ([STAGE9_IMPORTED_CARD_PLAYABILITY_RECONCILIATION.md:167-173](./STAGE9_IMPORTED_CARD_PLAYABILITY_RECONCILIATION.md#L167-L173)):
    - **`hockeycard tess`** (`1` Shift `2/4` Vanilla `TECH` Work Study — `6` stats at Cost 1)
    - **`hockeycard Marielle`** (`2` Shift `2/6` Vanilla `TECH` Work Study — `8` stats at Cost 2)
    - **`hockeycard PARSA`** (`2` Shift `4/2` Vanilla `TECH` Work Study — `4` Attack at Cost 2)
    - **`hockeycard PAIGE`** (`3` Shift `4/6` Vanilla `TECH` Work Study — `10` stats at Cost 3, deployed by AI in `74fce559`!)
    - **`hockeycard BRAD`** (`4` Shift `5/5` Vanilla `TECH` Work Study — `10` stats at Cost 4)
  - **How the Corrected 36-Card Official Set 1 Interacts with These Live Imported Cards:**
    1. **Answering High-Health Early Imports (`hockeycard tess` `2/4`, `hockeycard Marielle` `2/6`, `hockeycard PAIGE` `4/6`):**
       - `Lobby Check-In Monitor` (`1` Shift `1/3` Guard + `Successful scan`) absorbs `hockeycard PARSA`'s `4`-damage first swing for 0 damage and kills `4/2` PARSA on the second exchange.
       - `Booth Monitor Blowout` (`2` Shift `3` damage) + combat trades bring down `2/4` and `2/6` blockers.
       - `Administrative Expulsion Notice` (`4` Shift `Shift Exchange` hard removal) cleanly answers `4/6` `hockeycard PAIGE` or `5/5` `hockeycard BRAD` regardless of their high Health pools.
    2. **Preventing Unchecked Permanent Work-Study Snowballing:**
       - Because the live imported pool has high-Health Work Study bodies (`2/4` at Cost 1, `2/6` at Cost 2, `4/6` at Cost 3), the fact that `Avery Chen`'s `ABILITY_WORK_BFF` is a **1-turn temporary `+1/+1` burst (`UNTIL_END_OF_TURN`)** rather than a permanent `+1/+1` buff is actually a **major balance safeguard** — preventing `2/6` and `4/6` imported Work Study units from becoming permanent `4/8` and `6/8` walls on Turn 5!

---

## 4. COMPLETE CORRECTED 36-CARD TRACEABILITY TABLE

| # | Card ID | Card Name | Type | Dept (`UI Label`) | Subtype | Cost | Stats / Bonus | Canonical `abilityId` & `abilityName` (Works Today) | Keywords | Disposition & Director Decision Ref |
| :-: | :--- | :--- | :--- | :--- | :--- | :-: | :---: | :--- | :--- | :--- |
| **1** | `bw-s1-001` | **Avery Chen, Lead Floor Coordinator** | `CHARACTER` | `TECH` (`Student`) | `SUPERVISOR` | **5** | `3/6` | `ABILITY_WORK_BFF` (`WORK BFF` — `ON_PLAY`: `+1/+1` to all friendly chars this turn, 1st play) | `Front Desk Guard` | **`CORRECT TEXT`** *(Optional Decision D11)* |
| **2** | `bw-s1-002` | **Marcus Vance, Chief Systems Architect** | `CHARACTER` | `ADMIN` (`Tech`) | `SUPERVISOR` | **6** | `3/7` | `ABILITY_BENCH_TEST` (`Troubleshooting` — `START_OF_SHIFT`: `+1/+1` random friendly perm) | `Front Desk Guard` | **`CORRECT TEXT`** |
| **3** | `bw-s1-003` | **Dean Evelyn Frost, Compliance Director** | `CHARACTER` | `FACILITIES` (`Anti Workstudy`) | `SUPERVISOR` | **6** | `4/6` | *Path A:* New `ABILITY_STAGE_HAZARD` (`END_OF_SHIFT` 1 random dmg)<br>*Path B:* `ABILITY_HEAVY_FLIGHT_CASE` (`Rapid Return` — `ON_DAMAGE_TAKEN` 1 dmg to attacker) | — | **`NEW MECHANIC REQUIRED`** (**Decision D1**) |
| **4** | `bw-s1-004` | **Sloane Mercer, Master Scheduler** | `CHARACTER` | `BOOKING` (`CHAOS`) | `SUPERVISOR` | **5** | `3/5` | `ABILITY_RABBIT_IN_A_HAT` (`Rabbit in a Hat` — `ON_SPELL_CAST`: `+1` ATK to all friendly chars perm) | — | **`REASSIGN EXISTING ABILITY`** *(Optional Decision D2)* |
| **5** | `bw-s1-005` | **Director Zeke "The Void" Sterling** | `CHARACTER` | `CHAOS` (`1/1`) | `SUPERVISOR` | **7** | `5/6` *(or `5/8`)* | *Path A:* New `ABILITY_OVERLOAD_CIRCUIT` (`ON_PLAY` 1 enemy AoE)<br>*Path B:* `ABILITY_HOT_LIGHTS` (`Cap Stone Order` — `ON_PLAY` 2 AoE all chars) | `Rush` | **`NEW MECHANIC REQUIRED`** (**Decision D3**) |
| **6** | `bw-s1-006` | **Lobby Check-In Monitor** | `CHARACTER` | `ADMIN` (`Tech`) | `WORK_STUDY` | **1** | `1/3` | `ABILITY_DIVINE_LANYARD` (`Successful scan` — `ON_DEPLOY`: Block first incoming damage) | `Front Desk Guard` | **`CORRECT TEXT`** |
| **7** | `bw-s1-007` | **Double-Shift Trainee** | `CHARACTER` | `TECH` (`Student`) | `WORK_STUDY` | **1** | `1/1` *(or `1/2`)* | *Path A:* New `ABILITY_INTERN_SURGE` (`SUMMON_TOKEN` 1/1 Intern)<br>*Path B:* `ABILITY_GRADUATING` (`Graduating` — `ON_CLOCK_OUT`: `+1/+2` random friendly perm) | — | **`NEW MECHANIC REQUIRED`** (**Decision D4**) |
| **8** | `bw-s1-008` | **Overnight Return Clerk** | `CHARACTER` | `FACILITIES` (`Anti Workstudy`) | `WORK_STUDY` | **2** | `2/2` | *Path A:* New `ABILITY_CABLE_TANGLE` (`ON_PLAY` `-2` enemy ATK this turn)<br>*Path B:* `ABILITY_FADER_CORRODER` (`Fader Corroder` — `ON_PLAY`: Silence & exhaust enemy) | — | **`NEW MECHANIC REQUIRED`** (**Decision D5**) |
| **9** | `bw-s1-009` | **Boom Pole Accompanist** | `CHARACTER` | `TECH` (`Student`) | `WORK_STUDY` | **2** | `2/2` | `ABILITY_ACTING_STUDENT` (`Acting Student` — `START_OF_COMBAT`: `+2/+2` another random friendly perm) | — | **`CORRECT TEXT`** |
| **10** | `bw-s1-010` | **Cage Barcode Scanner** | `CHARACTER` | `ADMIN` (`Tech`) | `WORK_STUDY` | **2** | `2/3` | `ABILITY_EXPRESS_CHECKOUT` (`Express Checkout` — `ON_DEPLOY`: Draw 1 card) | — | **`CORRECT TEXT`** |
| **11** | `bw-s1-011` | **Waitlist Scalper** | `CHARACTER` | `BOOKING` (`CHAOS`) | `WORK_STUDY` | **2** | `3/1` | `ABILITY_EXPOSÉ_REPORT` (`Boss Dirt` — `ON_DEPLOY`: Deal 2 damage to enemy Supervisor) | `Infiltration` | **`REASSIGN EXISTING ABILITY`** |
| **12** | `bw-s1-012` | **Switchboard Triage Tech** | `CHARACTER` | `ADMIN` (`Tech`) | `WORK_STUDY` | **3** | `2/4` | `ABILITY_GAFFER_TAPE_PATCH` (`Gaffer Tape Patch` — `ON_DEPLOY`: Restore 3 Health to friendly char) | `Front Desk Guard` | **`REASSIGN EXISTING ABILITY`** |
| **13** | `bw-s1-013` | **Overdue Gear Collector** | `CHARACTER` | `FACILITIES` (`Anti Workstudy`) | `WORK_STUDY` | **3** | `3/3` | *Path A:* New `ABILITY_RED_TAPE` (`ON_ATTACK` `-1` defender ATK)<br>*Path B:* `ABILITY_ROLLING_SOUND` (`Pin Over ride` — `ON_ATTACK`: `+1` team ATK this turn) | — | **`NEW MECHANIC REQUIRED`** (**Decision D6**) |
| **14** | `bw-s1-014` | **Ghost-Shift Sub** | `CHARACTER` | `CHAOS` (`1/1`) | `WORK_STUDY` | **3** | `3/2` | `ABILITY_EMERGENCY_FUNDING` (`Shift Help` — `ON_PLAY`: Gain 1 temporary Shift Hour this turn) | `Infiltration` | **`REASSIGN EXISTING ABILITY`** |
| **15** | `bw-s1-015` | **Prof. Julian Vance, Acoustic Inspector** | `CHARACTER` | `FACILITIES` (`Anti Workstudy`) | `FACULTY` | **4** | `3/4` | *Path A:* New `ABILITY_ACADEMIC_PROBATION` (`-1/-1` perm)<br>*Path B:* `ABILITY_ROOT_CAUSE_ANALYSIS` (`Pin Access Removed` — `ON_DEPLOY`: Silence enemy) | *(Omit `Tenured Immunity` per HOLD Q8)* | **`NEW MECHANIC REQUIRED`** (**Decision D7 & HOLD Q8**) |
| **16** | `bw-s1-016` | **Greenroom Barista Intern** | `CHARACTER` | `BOOKING` (`CHAOS`) | `WORK_STUDY` | **4** | `3/4` | `ABILITY_ROLLING_SOUND` (`Pin Over ride` — `ON_ATTACK`: `+1` Attack to all friendly chars this turn) | — | **`REASSIGN EXISTING ABILITY`** |
| **17** | `bw-s1-017` | **Server Rack Custodian** | `CHARACTER` | `ADMIN` (`Tech`) | `WORK_STUDY` | **5** | `3/6` | `ABILITY_SUPERVISOR_COUNSEL` (`Happy Vicky` — `ON_DEPLOY`: Restore 4 Player Health to Supervisor) | `Front Desk Guard` | **`REASSIGN EXISTING ABILITY`** |
| **18** | `bw-s1-018` | **Prof. Arthur Pendelton, Safety Marshal** | `CHARACTER` | `CHAOS` (`1/1`) | `FACULTY` | **7** | `5/6` | `ABILITY_SHORT_CIRCUIT` (`Spotify Take over` — `ON_PLAY`: Deal 3 damage to opposing character) | *(Omit `Tenured Immunity` per HOLD Q8)* | **`REASSIGN EXISTING ABILITY`** (**HOLD Q8**) |
| **19** | `bw-s1-019` | **Prof. Helena Thorne, Archival Sovereign** | `CHARACTER` | `CHAOS` (`1/1`) | `FACULTY` | **8** | `6/8` | `ABILITY_CAGE_LOCKDOWN` (`Timmy Run` — `ON_DEPLOY`: Give all friendly chars `+2` Health this turn) | `Front Desk Guard` *(Omit `Tenured Immunity` per HOLD Q8)* | **`REASSIGN EXISTING ABILITY`** (**HOLD Q8**) |
| **20** | `bw-s1-020` | **Laminated Pass Holder** | `EQUIPMENT` | `ADMIN` (`Tech`) | `NONE` | **1** | `+0/+1` | `ABILITY_DIVINE_LANYARD` (`Successful scan` — Grants first-damage shield to equipped host) | — | **`COMPATIBLE`** |
| **21** | `bw-s1-021` | **Coiled XLR Boom Lead** | `EQUIPMENT` | `TECH` (`Student`) | `NONE` | **2** | `+2/+0` | `ABILITY_EXPRESS_CHECKOUT` (`Express Checkout` — `ON_DEPLOY`: Draw 1 card when equipped) | — | **`REASSIGN EXISTING ABILITY`** |
| **22** | `bw-s1-022` | **Ergonomic Utility Harness** | `EQUIPMENT` | `FACILITIES` (`Anti Workstudy`) | `NONE` | **2** | `+1/+2` | `null` (Keyword Grant: `Front Desk Guard` via `grantedKeywords`) | `Front Desk Guard` | **`COMPATIBLE`** |
| **23** | `bw-s1-023` | **Calibration Signal Generator** | `EQUIPMENT` | `ADMIN` (`Tech`) | `NONE` | **3** | `+1/+3` | `ABILITY_BENCH_TEST` (`Troubleshooting` — `START_OF_SHIFT`: `+1/+1` random friendly perm) | — | **`CORRECT TEXT`** |
| **24** | `bw-s1-024` | **Master Override Keycard** | `EQUIPMENT` | `BOOKING` (`CHAOS`) | `NONE` | **3** | `+2/+1` | `ABILITY_EMERGENCY_FUNDING` (`Shift Help` — `ON_PLAY`: Gain 1 temporary Shift Hour when equipped) | — | **`REASSIGN EXISTING ABILITY`** |
| **25** | `bw-s1-025` | **Stabilized Gimbal Rig** | `EQUIPMENT` | `CHAOS` (`1/1`) | `NONE` | **4** | `+3/+2` | *Path A:* New `ABILITY_STAGE_HAZARD` (`END_OF_SHIFT` 1 random dmg)<br>*Path B:* `ABILITY_UNATTENDED_RODENT` (`NO shift coverage` — `ON_CLOCK_OUT` 2 random enemy dmg) | — | **`NEW MECHANIC REQUIRED`** (**Decision D1/D8**) |
| **26** | `bw-s1-026` | **Triple-Shot Espresso Run** | `INCIDENT` | `BOOKING` (`CHAOS`) | `NONE` | **1** *(or 2)* | — | `ABILITY_REDBULL_CHUG` (`Redbull Chug` — `ON_PLAY`: Give friendly char `+2/+3` until next turn) | — | **`CORRECT TEXT`** |
| **27** | `bw-s1-027` | **Mandatory Gear Recall** | `INCIDENT` | `FACILITIES` (`Anti Workstudy`) | `NONE` | **2** | — | `ABILITY_WORKAROUND` (`Gear Return` — `ON_PLAY`: Destroy attached Equipment on enemy character) | — | **`REASSIGN EXISTING ABILITY`** |
| **28** | `bw-s1-028` | **Emergency Sub Requisition** | `INCIDENT` | `TECH` (`Student`) | `NONE` | **1** | — | `ABILITY_BUDGET_REALLOCATION` (`Shift Help` — `ON_PLAY`: Gain 2 temporary Shift Hours this turn) | — | **`REASSIGN EXISTING ABILITY`** |
| **29** | `bw-s1-029` | **Booth Monitor Blowout** | `INCIDENT` | `ADMIN` (`Tech`) | `NONE` | **2** | — | `ABILITY_SHORT_CIRCUIT` (`Spotify Take over` — `ON_PLAY`: Deal 3 damage to opposing character) | — | **`REASSIGN EXISTING ABILITY`** |
| **30** | `bw-s1-030` | **Breakroom Donut Drop** | `INCIDENT` | `CHAOS` (`1/1`) | `NONE` | **2** | — | `ABILITY_CAGE_LOCKDOWN` (`Timmy Run` — `ON_PLAY`: Give all friendly chars `+2` Health this turn) | — | **`REASSIGN EXISTING ABILITY`** |
| **31** | `bw-s1-031` | **Breaker Panel Short** | `INCIDENT` | `FACILITIES` (`Anti Workstudy`) | `NONE` | **3** *(or 2)* | — | *Path A:* New `ABILITY_OVERLOAD_CIRCUIT` (`ON_PLAY` 1 enemy AoE)<br>*Path B:* `ABILITY_HOT_LIGHTS` (`Cap Stone Order` — `ON_PLAY` 2 AoE all characters) | — | **`NEW MECHANIC REQUIRED`** (**Decision D3**) |
| **32** | `bw-s1-032` | **Administrative Expulsion Notice** | `INCIDENT` | `BOOKING` (`CHAOS`) | `NONE` | **4** | — | `ABILITY_DISCIPLINARY_DISMISSAL` (`Shift Exchange` — `ON_PLAY`: Remove opposing character to Breakroom) | — | **`REASSIGN EXISTING ABILITY`** |
| **33** | `bw-s1-033` | **Mandatory Rest Period Policy** | `POLICY` | `ADMIN` (`Tech`) | `NONE` | **2** | — | *Path A:* New `ABILITY_CLEAR_CHECKOUT` (`END_OF_SHIFT` heal 1 all friendlies)<br>*Path B:* `ABILITY_BENCH_TEST` (`Troubleshooting` — `START_OF_SHIFT` `+1/+1` random friendly perm) | — | **`NEW MECHANIC REQUIRED`** (**Decision D9**) |
| **34** | `bw-s1-034` | **Unannounced Safety Inspection** | `POLICY` | `FACILITIES` (`Anti Workstudy`) | `NONE` | **3** | — | *Path A:* New `ABILITY_STAGE_HAZARD` (`END_OF_SHIFT` 1 random dmg)<br>*Path B:* `ABILITY_STRICT_AUDIT` (`Strict Audit Checklist` — `+1` Shift enemy deploy tax) | — | **`NEW MECHANIC REQUIRED`** (**Decision D1/D10**) |
| **35** | `bw-s1-035` | **Peer Mentorship Charter** | `POLICY` | `TECH` (`Student`) | `NONE` | **3** | — | *Path A:* New `ABILITY_PEER_MENTORSHIP` (`+1/+1` all friendly Work Study perm)<br>*Path B:* `ABILITY_TIMBITS` (`Timbits` — `END_OF_SHIFT`: `+1` ATK random friendly Work Study perm) | — | **`NEW MECHANIC REQUIRED`** (**Decision D11**) |
| **36** | `bw-s1-036` | **Wellness Stipend Directive** | `POLICY` | `BOOKING` (`CHAOS`) | `NONE` | **2** | — | `ABILITY_VAC_TIME` (`Vac Time` — `END_OF_SHIFT`: Gain `+1` Player Health at the end of each of your turns) | — | **`REASSIGN EXISTING ABILITY`** |
