# BOOKING WARS — STAGE 9 OFFICIAL SET 1 DESIGN MASTER PLAN
## Full Official Set 1 Redesign: 64 Imported + 36 New Official = 100 Cards *(Superseded Target: `69` Imported + `31` Official Set 1 = `100`)*

> [!IMPORTANT]
> **COLLECTION TARGET REVISED BY DIRECTOR DECISION (2026-11-24):**  
> All **`69`** unique imported source-card candidates (including `TIMS EQUIPTMENT copy`, `IMPOSTER MATT`, `ROB FRONT`, `Cebastian Roberts FRONT`, and `DYLAN FRONT`) are unconditionally retained. Accordingly, the Stage 9 Set 1 target is revised from `64 + 36 = 100` to **`69` Retained Imported + `31` Official Set 1 = `100` Total Playable Cards**.  
> See **[`STAGE9_REVISED_69_PLUS_31_COLLECTION_PLAN.md`](./STAGE9_REVISED_69_PLUS_31_COLLECTION_PLAN.md)** for the recalculated 31-card Official Set 1 composition (`5` Supervisors, `9` Non-Sup Characters, `6` Equipment, `7` Incidents, `4` Policies), updated dependency sequence, and open Director decisions. Historical sections below remain intact for traceability.

**Project:** BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE  
**Stage:** Stage 9 Design Preparation (Post-Stage 8 Planning)  
**Mode:** Strictly Read-Only Research, Audit, Card Design & Balance Proposals (`Implementation Authorization: NOT GRANTED`)  
**Authoritative Protocol:** [MULTI_AGENT_ENGINEERING_PROTOCOL.md](./MULTI_AGENT_ENGINEERING_PROTOCOL.md) & [AGENTS.md](./AGENTS.md)

### Coordinate Workstream Deliverables
1. **Workstream A (Initial Nov 20 Snapshot Audit — Superseded):** [STAGE9_IMPORTED_COLLECTION_AUDIT.md](./STAGE9_IMPORTED_COLLECTION_AUDIT.md)
2. **Workstream A — Final Imported Playability Reconciliation (Authoritative):** [STAGE9_IMPORTED_CARD_PLAYABILITY_RECONCILIATION.md](./STAGE9_IMPORTED_CARD_PLAYABILITY_RECONCILIATION.md) & [STAGE9_IMPORTED_COLLECTION_64_CARD_MATRIX.md](./STAGE9_IMPORTED_COLLECTION_64_CARD_MATRIX.md)
3. **Workstream B (Card Creation System & Schema Audit):** [STAGE9_CARD_CREATION_SCHEMA_AUDIT.md](./STAGE9_CARD_CREATION_SCHEMA_AUDIT.md)
4. **Workstream C — Original Proposal (Superseded by Compatibility Audit):** [STAGE9_OFFICIAL_SET_1_PROPOSAL.md](./STAGE9_OFFICIAL_SET_1_PROPOSAL.md)
5. **Workstream C — 36-Card Technical Compatibility Audit, Corrected Proposal & Unresolved Decisions (Authoritative — Awaiting Director Approval):**
   - [STAGE9_OFFICIAL_SET_1_36_CARD_COMPATIBILITY_MATRIX.md](./STAGE9_OFFICIAL_SET_1_36_CARD_COMPATIBILITY_MATRIX.md)
   - [STAGE9_OFFICIAL_SET_1_CORRECTED_PROPOSAL.md](./STAGE9_OFFICIAL_SET_1_CORRECTED_PROPOSAL.md)
   - [STAGE9_OFFICIAL_SET_1_UNRESOLVED_DESIGN_DECISIONS.md](./STAGE9_OFFICIAL_SET_1_UNRESOLVED_DESIGN_DECISIONS.md)
6. **Workstream D (Collection-Wide Balance Review):** [STAGE9_COLLECTION_BALANCE_REVIEW.md](./STAGE9_COLLECTION_BALANCE_REVIEW.md)
7. **Independent Read-Only Design Acceptance Review:** [STAGE9_INDEPENDENT_OFFICIAL_SET_1_ACCEPTANCE_REVIEW.md](./STAGE9_INDEPENDENT_OFFICIAL_SET_1_ACCEPTANCE_REVIEW.md)

---

## 0. STAGE 9 FACTUAL CORRECTIONS & FINAL AUDIT ADDENDUM (`2026-11-23`)

> [!IMPORTANT]
> **STATUS: CORRECTED 36-CARD PROPOSAL IS AWAITING DIRECTOR DESIGN APPROVAL (IMPLEMENTATION NOT AUTHORIZED).**  
> The historical sections below (`Sections 1–8`) are preserved unaltered for traceability, but **two major factual corrections** established by the strictly read-only Workstream A and Workstream C final evidence audits supersede earlier claims in this document:
>
> ### Factual Correction 1 — Imported Collection Playability (`Workstream A`)
> - **Supersedes:** Both the Nov 20 claim of "`19` playable / `45` unconverted" (`Section 1` & `Section 5`) and the earlier imprecise assumption that all `74` archive variations enter gameplay.
> - **Verified Live State (`2026-11-23` on `http://localhost:3000/`, run `817e37bd`, `0` writes, `0` console errors):**
>   - `Archive -> Historical Card Scans`: **`79`** (`69` with variations, `10` with `0` variations).
>   - `Archive -> Digital Playable Variations`: **`74`** (`64` scans × 1 variation + `5` scans × 2 variations).
>   - **Valid Playable Imported Cards (`Card Collection`, `Deck Builder`, and `AI Deck Pool`):** **EXACTLY `64`** (`Total Collection = 86` = `22` Official + **`64` Imported**). The Director's **`64` imported playable cards** baseline (`64 Imported + 36 Official Set 1 = 100 Total`) is **verified exact**.
>   - **Exact `10` Filtered-Out Archive Variations (`74 - 64 = 10`):** `BRAIN` (6-cost Var 1), `DARIK CHAOS`, `DRE FRONT`, `DYLAN WRAY FRONT`, `RYANN WITCH`, `STERN CARRARA`, `SPIDER LEV`, `IMPOSTER MATT` (Var 1 & Var 2), and `TAYA CHAOS` are present in `playable_definitions` (`Archive`) but excluded by `cardCompatibilityValidator.validate()` / `validateImportedCard()`. Raw per-record IndexedDB error strings could not be extracted because `webview_browser` blocks `page.evaluate` / `indexedDB`.
> - **Authoritative Reports:** [STAGE9_IMPORTED_CARD_PLAYABILITY_RECONCILIATION.md](./STAGE9_IMPORTED_CARD_PLAYABILITY_RECONCILIATION.md) and [STAGE9_IMPORTED_COLLECTION_64_CARD_MATRIX.md](./STAGE9_IMPORTED_COLLECTION_64_CARD_MATRIX.md).
>
> ### Factual Correction 2 — Official Set 1 Technical Compatibility (`Workstream C`)
> - **Supersedes:** The original claim in `Section 4` and `Section 8` of "`100% Engine Compatibility (36 of 36 Proposed Official Cards)`".
> - **Code-Verified Audit Results (`src/engine/abilities.ts`, `actions.ts`, `combat.ts`, `turn_manager.ts`, `CreatePlayableCardModal.tsx`):**
>   - The original proposal cited **15 non-existent ability IDs** across 20 cards and misrepresented **8 real canonical ability IDs** (`ABILITY_WORK_BFF`, `ABILITY_ACTING_STUDENT`, `ABILITY_GRADUATING`, `ABILITY_RABBIT_IN_A_HAT`, `ABILITY_REDBULL_CHUG`, `ABILITY_VAC_TIME`, `ABILITY_DIVINE_LANYARD`, `ABILITY_DOUBLE_BOOKED`).
>   - **Honest 36-Card Dispositions:** **`2` `COMPATIBLE`**, **`7` `CORRECT TEXT`**, **`16` `REASSIGN EXISTING ABILITY`**, **`11` `NEW MECHANIC REQUIRED`** (`D1–D11`), **`0` standalone `UNRESOLVED`**.
>   - **Keyword Reality:** `Front Desk Guard`, `Rush`, `First Responder`, and `Infiltration` execute in `src/engine/combat.ts`; `Tenured Immunity` is a visual/schema tag only (`HOLD Q8`) with zero runtime engine branches.
>   - **All 12 Director `HOLD` Decisions Preserved Untouched:** `Q1–Q8`, `E-23`, `E-25`, `E-27`, `E-28`.
>   - **Structure Preserved:** `5` Supervisors, `14` Characters, `6` Equipment, `7` Incidents, `4` Policies = `36` brand-new Official Set 1 cards.
> - **Authoritative Reports (Awaiting Director Approval):** [STAGE9_OFFICIAL_SET_1_36_CARD_COMPATIBILITY_MATRIX.md](./STAGE9_OFFICIAL_SET_1_36_CARD_COMPATIBILITY_MATRIX.md), [STAGE9_OFFICIAL_SET_1_CORRECTED_PROPOSAL.md](./STAGE9_OFFICIAL_SET_1_CORRECTED_PROPOSAL.md), and [STAGE9_OFFICIAL_SET_1_UNRESOLVED_DESIGN_DECISIONS.md](./STAGE9_OFFICIAL_SET_1_UNRESOLVED_DESIGN_DECISIONS.md).

---

## 1. HISTORICAL NOTE: INITIAL NOV 20 SNAPSHOT VS. LIVE COLLECTION

> [!IMPORTANT]
> **SECTION 9 STOP-CONDITION FINDING — 64 HISTORICAL SCANS vs. 19 PLAYABLE DEFINITIONS:**  
> Per Section 3 (Agent A) and Section 9 (Stop Conditions) of the Director's instructions (*"Determine whether all 64 are fully imported playable definitions or whether some are only archived scans awaiting conversion. Do not assume that 64 archived images automatically means 64 playable cards. Stop and report rather than guessing if: The imported collection does not actually contain 64 card definitions"*), we verified the exact live IndexedDB (`BookingWarsArchiveDB`) inventory:
> - **`archive_records` (Historical Archive Scans):** **`64` records** (`62.7 MB` footprint across `archive_binaries` and `derived_thumbnails`).
> - **`playable_definitions` (Converted Playable Imported Cards):** **`19` records** (`19` `VALID_PLAYABLE`, `0` `INCOMPLETE_DRAFT`).
> - **Unconverted Archive Scans:** **`45` records** in `archive_records` are raw uploaded scan images that have **not yet had a `PlayableCardDefinition` created** via `CreatePlayableCardModal.tsx`.

---

## 2. CONFIRMATION OF WHICH IMPORTED CARDS ARE ACTUALLY PLAYABLE TODAY

All **19** converted `PlayableCardDefinition` records in `playable_definitions` pass `cardCompatibilityValidator.validate()` (`playableStatus: 'VALID_PLAYABLE'`) and convert cleanly into engine `CardDefinition` objects via `convertPlayableToEngineCardDefinition()` in [src/ui/archive/cardBridge.ts](./src/ui/archive/cardBridge.ts#L106-L154):

| # | Playable ID | Card Name | Type | Dept (`UI Label`) | Subtype | Cost | Stats | Ability (`abilityId`) | Status |
| :-: | :--- | :--- | :--- | :--- | :--- | :-: | :-: | :--- | :--- |
| **1** | `play-1794932777141-46f01` | **TOBY FRONT** | `CHARACTER` | `TECH` (`Student`) | `WORK_STUDY` | 3 | `3/4` | *None (Vanilla)* | `VALID_PLAYABLE` |
| **2** | `play-1794936160651-l42m8` | **ROB AMBROSE AUDU FRONT** | `CHARACTER` | `TECH` (`Student`) | `WORK_STUDY` | 2 | `1/2` | *None (Vanilla)* | `VALID_PLAYABLE` |
| **3** | `play-1794936230690-ifpu0` | **STERN CARRARA FRONT** | `CHARACTER` | `FACILITIES` (`Anti Workstudy`) | `WORK_STUDY` | 4 | `4/3` | `NO shift coverage` (`ABILITY_UNATTENDED_RODENT`) | `VALID_PLAYABLE` |
| **4** | `play-1794936285427-ydpie` | **DOODLE FRONT** | `INCIDENT` | `BOOKING` (`CHAOS`) | `NONE` | 3 | — | `Red bull` (`ABILITY_COFFEE_BREAK`) *(HOLD Q1)* | `VALID_PLAYABLE` |
| **5** | `play-1794936323138-bhvy5` | **DRE FRONT** | `CHARACTER` | `BOOKING` (`CHAOS`) | `WORK_STUDY` | 6 | `4/5` | `Cap Stone Order` (`ABILITY_HOT_LIGHTS`) | `VALID_PLAYABLE` |
| **6** | `play-1794936333201-6c73d` | **DIANA** | `CHARACTER` | `TECH` (`Student`) | `WORK_STUDY` | 1 | `1/2` | *None (Vanilla)* | `VALID_PLAYABLE` |
| **7** | `play-1794936364100-rqhv3` | **GRIFF FRONT** | `EQUIPMENT` | `ADMIN` (`Tech`) | `NONE` | 4 | `+1/+5` | `Front Desk Guard` + `Successful scan` (`ABILITY_DIVINE_LANYARD`) | `VALID_PLAYABLE` |
| **8** | `play-1794947942127-163c3` | **DYLAN WRAY FRONT** | `CHARACTER` | `TECH` (`Student`) | `WORK_STUDY` | 2 | `2/2` | *None (Vanilla)* | `VALID_PLAYABLE` |
| **9** | `play-1794947957202-xu7nh` | **ELIZA FRONT** | `CHARACTER` | `TECH` (`Student`) | `WORK_STUDY` | 3 | `3/4` | *None (Vanilla)* | `VALID_PLAYABLE` |
| **10** | `play-1794947964629-vllp9` | **JAMES FRONT** | `CHARACTER` | `TECH` (`Student`) | `WORK_STUDY` | 3 | `3/4` | *None (Vanilla)* | `VALID_PLAYABLE` |
| **11** | `play-1794948004988-xfteo` | **NOLAN RYAN** | `CHARACTER` | `FACILITIES` (`Anti Workstudy`) | `WORK_STUDY` | 5 | `4/3` | `Express Checkout` (`ABILITY_EXPRESS_CHECKOUT`) | `VALID_PLAYABLE` |
| **12** | `play-1794948136285-6zqov` | **ALI FRONT** | `CHARACTER` | `TECH` (`Student`) | `WORK_STUDY` | 1 | `3/4` | *None (Vanilla)* | `VALID_PLAYABLE` |
| **13** | `play-1794948152723-5r8xm` | **CARRARA FRONT** | `CHARACTER` | `TECH` (`Student`) | `WORK_STUDY` | 2 | `3/4` | *None (Vanilla)* | `VALID_PLAYABLE` |
| **14** | `play-1794948166020-ghdwq` | **JENNA DODMAN FRONT** | `CHARACTER` | `TECH` (`Student`) | `WORK_STUDY` | 4 | `2/3` | *None (Vanilla)* | `VALID_PLAYABLE` |
| **15** | `play-1794948176870-qp99q` | **LASERS FRONT** | `CHARACTER` | `TECH` (`Student`) | `WORK_STUDY` | 6 | `5/5` | *None (Vanilla)* | `VALID_PLAYABLE` |
| **16** | `play-1794948211131-49jl7` | **UNDEAD SPENCER FRONT** | `CHARACTER` | `BOOKING` (`CHAOS`) | `WORK_STUDY` | 10 | `9/9` | *None (Vanilla)* | `VALID_PLAYABLE` |
| **17** | `play-1795099793550-v6cen` | **ANIME LIGHT METER** | `INCIDENT` | `TECH` (`Student`) | `NONE` | 4 | — | `Helping Hand` (`ABILITY_HELPING_HAND`) | `VALID_PLAYABLE` |
| **18** | `play-1795099823926-ldmhe` | **BOOKING CENTER BABY FRONT** | `INCIDENT` | `BOOKING` (`CHAOS`) | `NONE` | 1 | — | `Pin Access Removed` (`ABILITY_ROOT_CAUSE_ANALYSIS`) | `VALID_PLAYABLE` |
| **19** | `play-1795099940950-6mu8i` | **AUDIO DISTRUPTION TOBIAS** | `CHARACTER` | `TECH` (`Student`) | `WORK_STUDY` | 6 | `2/3` | `NO shift coverage` (`ABILITY_UNATTENDED_RODENT`) | `VALID_PLAYABLE` |

*(Full 15-column inventory details are documented in [STAGE9_IMPORTED_COLLECTION_AUDIT.md](./STAGE9_IMPORTED_COLLECTION_AUDIT.md)).*

---

## 3. VERIFIED CARD CREATION SCHEMA AND DROPDOWN OPTIONS

From [STAGE9_CARD_CREATION_SCHEMA_AUDIT.md](./STAGE9_CARD_CREATION_SCHEMA_AUDIT.md), the authoritative schema used by `CreatePlayableCardModal.tsx`, `cardCompatibilityValidator.ts`, `cardBridge.ts`, and `abilities.ts` supports:

- **Card Types (`CardType`):** `'CHARACTER'` (`"Work Study"`), `'INCIDENT'` (`"Webco (spell)"`), `'EQUIPMENT'` (`"Equipment"`), `'POLICY'` (`"Policy"`).
- **Departments (`Department`):** `'TECH'` (`"Student"`), `'ADMIN'` (`"Tech"`), `'FACILITIES'` (`"Anti Workstudy"`), `'BOOKING'` (`"CHAOS"`), `'CHAOS'` (`"1/1"`).
- **Rarities (`CardRarity`):** `'COMMON'`, `'UNCOMMON'`, `'RARE'`, `'SUPERVISOR'`.
- **Character Classifications (`subtype` / `isWorkStudy`):**
  - `'SUPERVISOR'` (`rarity === 'SUPERVISOR'`, `isSupervisor: true`, `isWorkStudy: false`)
  - `'FACULTY'` (`subtype === 'FACULTY'` or `Prof.` / `Tenured Immunity`, `isWorkStudy: false`)
  - `'WORK_STUDY'` (`isWorkStudy: true`, default for all non-Supervisor, non-Faculty `CHARACTER` cards)
- **Stat Bounds:** `shiftCost: 0..10`; `attack: 0..10` (`0..12` in engine); `health: 1..15` (`0..15` on `EQUIPMENT`).
- **Functional Keywords (4):** `Front Desk Guard`, `Rush`, `First Responder`, `Infiltration` (plus classification keyword `Tenured Immunity`).
- **Ability Triggers (7):** `ON_PLAY`, `ON_DEPLOY`, `ON_ATTACK`, `ON_CLOCK_OUT`, `START_OF_SHIFT`, `END_OF_SHIFT`, `PASSIVE_AURA`.
- **Target Filters (14):** `NONE`, `SELF`, `ANY_CHARACTER`, `ANY_FRIENDLY_CHARACTER`, `ANY_ENEMY_CHARACTER`, `FRIENDLY_WORK_STUDY`, `ENEMY_SUPERVISOR`, `FRIENDLY_SUPERVISOR`, `ALL_CHARACTERS`, `ALL_FRIENDLY_CHARACTERS`, `ALL_ENEMY_CHARACTERS`, `ALL_FRIENDLY_WORK_STUDY`, `RANDOM_ENEMY_CHARACTER`, `ENEMY_EQUIPMENT`.
- **Canonical Abilities (`CANONICAL_ABILITY_CATALOG`):** 29 Official Presets (`21` in `OFFICIAL_ABILITIES_CATALOG` + `8` in `NEW_OFFICIAL_ABILITIES_CATALOG`) + 8 legacy/equipment/policy keys. All except `ABILITY_SYSTEM_LOCKDOWN` execute real state transitions in `executeAbility()`.

---

## 4. THE PROPOSED 36-CARD OFFICIAL SET 1 & TRACEABILITY TABLE

Every card in the proposed 36-card Official Set 1 is brand-new (0 carry-overs from the 22 original Official cards), obeys the exact schema above, and is 100% supported by the existing engine with zero dependency on unresolved HOLD decisions.

*(Complete 15-field card specifications for all 36 cards are in [STAGE9_OFFICIAL_SET_1_PROPOSAL.md](./STAGE9_OFFICIAL_SET_1_PROPOSAL.md)).*

### Required 36-Card Traceability Table (Section 8)

| # | Card ID | Card Name | Type | Department (`UI Label`) | Subtype | Cost | Stats (`ATK/HP`) | Ability (`abilityId`) & Keywords | Targeting (`targetFilter` / Manual?) | Archetype / Role | Engine Support |
| :-: | :--- | :--- | :--- | :--- | :--- | :-: | :-: | :--- | :--- | :--- | :--- |
| **1** | `bw-s1-001` | **Avery Chen, Lead Floor Coordinator** | `CHARACTER` | `TECH` (`Student`) | `SUPERVISOR` | **5** | `3/6` | `Work BFF` (`ABILITY_WORK_BFF`), `Front Desk Guard` | `ALL_FRIENDLY_WORK_STUDY` (Auto) | Work Study Swarm Supervisor | **100% Supported** |
| **2** | `bw-s1-002` | **Marcus Vance, Chief Systems Architect** | `CHARACTER` | `ADMIN` (`Tech`) | `SUPERVISOR` | **6** | `3/7` | `Clear Checkout` (`ABILITY_BENCH_TEST`), `Front Desk Guard` | `ALL_FRIENDLY_CHARACTERS` (Auto) | Fortress & Sustain Supervisor | **100% Supported** |
| **3** | `bw-s1-003` | **Dean Evelyn Frost, Compliance Director** | `CHARACTER` | `FACILITIES` (`Anti Workstudy`) | `SUPERVISOR` | **6** | `4/6` | `Tangled Sandbag` (`ABILITY_STAGE_HAZARD`) | `RANDOM_ENEMY_CHARACTER` (Auto) | Attrition & Hazard Supervisor | **100% Supported** |
| **4** | `bw-s1-004` | **Sloane Mercer, Master Scheduler** | `CHARACTER` | `BOOKING` (`CHAOS`) | `SUPERVISOR` | **5** | `3/5` | `Equipment Audit` (`ABILITY_CLIPBOARD_AUDIT`) | `NONE` (Auto) | Card-Advantage Tempo Supervisor | **100% Supported** |
| **5** | `bw-s1-005` | **Director Zeke "The Void" Sterling** | `CHARACTER` | `CHAOS` (`1/1`) | `SUPERVISOR` | **7** | `5/6` | `Lost the Key` (`ABILITY_OVERLOAD_CIRCUIT`), `Rush` | `ALL_ENEMY_CHARACTERS` (Auto) | Big Ramp & Sweeper Supervisor | **100% Supported** |
| **6** | `bw-s1-006` | **Lobby Check-In Monitor** | `CHARACTER` | `ADMIN` (`Tech`) | `WORK_STUDY` | **1** | `1/3` | `Successful scan` (`ABILITY_DIVINE_LANYARD`), `Front Desk Guard` | `SELF` (Auto) | Turn-1 Anti-Aggro Guard | **100% Supported** |
| **7** | `bw-s1-007` | **Double-Shift Trainee** | `CHARACTER` | `TECH` (`Student`) | `WORK_STUDY` | **1** | `1/1` | `Shadowing` (`ABILITY_INTERN_SURGE`) | `NONE` (Auto) | Turn-1 Token Swarm Generator | **100% Supported** |
| **8** | `bw-s1-008` | **Overnight Return Clerk** | `CHARACTER` | `FACILITIES` (`Anti Workstudy`) | `WORK_STUDY` | **2** | `2/2` | `Untidy Return` (`ABILITY_CABLE_TANGLE`) | `ANY_ENEMY_CHARACTER` (**Manual**) | Early Attack Debuffer (`-2` ATK) | **100% Supported** |
| **9** | `bw-s1-009` | **Boom Pole Accompanist** | `CHARACTER` | `TECH` (`Student`) | `WORK_STUDY` | **2** | `2/2` | `Acting student` (`ABILITY_ACTING_STUDENT`) | `FRIENDLY_WORK_STUDY` (**Manual**) | Work Study Buffer (`+1/+2`) | **100% Supported** |
| **10** | `bw-s1-010` | **Cage Barcode Scanner** | `CHARACTER` | `ADMIN` (`Tech`) | `WORK_STUDY` | **2** | `2/3` | `Express Checkout` (`ABILITY_EXPRESS_CHECKOUT`) | `NONE` (Auto) | Early Cantrip (`ON_DEPLOY` Draw 1) | **100% Supported** |
| **11** | `bw-s1-011` | **Waitlist Scalper** | `CHARACTER` | `BOOKING` (`CHAOS`) | `WORK_STUDY` | **2** | `3/1` | `Late Return` (`ABILITY_CABLE_WHIP`), `Infiltration` | `ENEMY_SUPERVISOR` (Auto) | Evasive Face Burn Attacker | **100% Supported** |
| **12** | `bw-s1-012` | **Switchboard Triage Tech** | `CHARACTER` | `ADMIN` (`Tech`) | `WORK_STUDY` | **3** | `2/4` | `Booked Out` (`ABILITY_GAFFER_PATCH`), `Front Desk Guard` | `ANY_FRIENDLY_CHARACTER` (**Manual**) | Field Medic (`+3` Heal) & Guard | **100% Supported** |
| **13** | `bw-s1-013` | **Overdue Gear Collector** | `CHARACTER` | `FACILITIES` (`Anti Workstudy`) | `WORK_STUDY` | **3** | `3/3` | `No Renewal` (`ABILITY_RED_TAPE`) | `ANY_ENEMY_CHARACTER` (Auto on attack) | Combat Trade Specialist (`-1` ATK) | **100% Supported** |
| **14** | `bw-s1-014` | **Ghost-Shift Sub** | `CHARACTER` | `CHAOS` (`1/1`) | `WORK_STUDY` | **3** | `3/2` | `Fast Track` (`ABILITY_FAST_TRACK`), `Infiltration` | `NONE` (Auto) | Shift Rebate Tempo (`+1` Shift) | **100% Supported** |
| **15** | `bw-s1-015` | **Prof. Julian Vance, Acoustic Inspector** | `CHARACTER` | `FACILITIES` (`Anti Workstudy`) | `FACULTY` | **4** | `3/4` | `Graduating` (`ABILITY_GRADUATING`), `Tenured Immunity` | `ANY_CHARACTER` (**Manual**) | Permanent Stat Shrinker (`-1/-1`) | **100% Supported** |
| **16** | `bw-s1-016` | **Greenroom Barista Intern** | `CHARACTER` | `BOOKING` (`CHAOS`) | `WORK_STUDY` | **4** | `3/4` | `Pay day` (`ABILITY_MORALE_BOOST`) | `ALL_FRIENDLY_CHARACTERS` (Auto) | Team Attack Burst (`+1` ATK) | **100% Supported** |
| **17** | `bw-s1-017` | **Server Rack Custodian** | `CHARACTER` | `ADMIN` (`Tech`) | `WORK_STUDY` | **5** | `3/6` | `First Aid Kit` (`ABILITY_FIRST_AID_KIT`), `Front Desk Guard` | `FRIENDLY_SUPERVISOR` (Auto) | Mid-Game Stabilizer (`+3` Player HP) | **100% Supported** |
| **18** | `bw-s1-018` | **Prof. Arthur Pendelton, Safety Marshal** | `CHARACTER` | `CHAOS` (`1/1`) | `FACULTY` | **7** | `5/6` | `Spotify Take over` (`ABILITY_FEEDBACK_SPIKE`), `Tenured Immunity` | `ANY_CHARACTER` (**Manual**) | Heavy Removal Body (`3` Damage) | **100% Supported** |
| **19** | `bw-s1-019` | **Prof. Helena Thorne, Archival Sovereign** | `CHARACTER` | `CHAOS` (`1/1`) | `FACULTY` | **8** | `6/8` | `Timmy Run` (`ABILITY_EMERGENCY_STASH`), `Front Desk Guard`, `Tenured Immunity` | `ALL_FRIENDLY_CHARACTERS` (Auto) | Apex Defensive Finisher (`+2` Buffer) | **100% Supported** |
| **20** | `bw-s1-020` | **Laminated Pass Holder** | `EQUIPMENT` | `ADMIN` (`Tech`) | `NONE` | **1** | `+0/+1` | `Successful scan` (`ABILITY_DIVINE_LANYARD`) | Host: `ANY_FRIENDLY_CHARACTER` (**Manual**) | Cheap Damage-Shield Attachment | **100% Supported** |
| **21** | `bw-s1-021` | **Coiled XLR Boom Lead** | `EQUIPMENT` | `TECH` (`Student`) | `NONE` | **2** | `+2/+0` | `Rabbit in a hat` (`ABILITY_RABBIT_IN_A_HAT`) | Host: `ANY_FRIENDLY_CHARACTER` (**Manual**) | Cantrip Attack Attachment (`Draw 1`) | **100% Supported** |
| **22** | `bw-s1-022` | **Ergonomic Utility Harness** | `EQUIPMENT` | `FACILITIES` (`Anti Workstudy`) | `NONE` | **2** | `+1/+2` | Keyword Grant: `Front Desk Guard` | Host: `ANY_FRIENDLY_CHARACTER` (**Manual**) | Guard-Granting Harness | **100% Supported** |
| **23** | `bw-s1-023` | **Calibration Signal Generator** | `EQUIPMENT` | `ADMIN` (`Tech`) | `NONE` | **3** | `+1/+3` | `Clear Checkout` (`ABILITY_BENCH_TEST`) | Host: `ANY_FRIENDLY_CHARACTER` (**Manual**) | End-of-Shift Team Heal Rig | **100% Supported** |
| **24** | `bw-s1-024` | **Master Override Keycard** | `EQUIPMENT` | `BOOKING` (`CHAOS`) | `NONE` | **3** | `+2/+1` | `Fast Track` (`ABILITY_FAST_TRACK`) | Host: `ANY_FRIENDLY_CHARACTER` (**Manual**) | Shift-Rebate Tempo Attachment | **100% Supported** |
| **25** | `bw-s1-025` | **Stabilized Gimbal Rig** | `EQUIPMENT` | `CHAOS` (`1/1`) | `NONE` | **4** | `+3/+2` | `Tangled Sandbag` (`ABILITY_STAGE_HAZARD`) | Host: `ANY_FRIENDLY_CHARACTER` (**Manual**) | Heavy Offensive Siege Rig | **100% Supported** |
| **26** | `bw-s1-026` | **Triple-Shot Espresso Run** | `INCIDENT` | `BOOKING` (`CHAOS`) | `NONE` | **1** | — | `Redbull Chug` (`ABILITY_REDBULL_CHUG`) | `ANY_CHARACTER` (**Manual**) | Combat Trick / 1-HP Ping (`+2/-1`) | **100% Supported** |
| **27** | `bw-s1-027` | **Mandatory Gear Recall** | `INCIDENT` | `FACILITIES` (`Anti Workstudy`) | `NONE` | **2** | — | `Gear Return` (`ABILITY_CONFISCATE_GEAR`) | `ENEMY_EQUIPMENT` (**Manual**) | Equipment Destruction Counter | **100% Supported** |
| **28** | `bw-s1-028` | **Emergency Sub Requisition** | `INCIDENT` | `TECH` (`Student`) | `NONE` | **1** | — | `Shift Help` (`ABILITY_DOUBLE_BOOKED`) | `NONE` (Auto) | Ritual Burst Ramp (Spend 1 -> Gain 2) | **100% Supported** |
| **29** | `bw-s1-029` | **Booth Monitor Blowout** | `INCIDENT` | `ADMIN` (`Tech`) | `NONE` | **2** | — | `Spotify Take over` (`ABILITY_FEEDBACK_SPIKE`) | `ANY_CHARACTER` (**Manual**) | Core Single-Target Removal (`3` Dmg) | **100% Supported** |
| **30** | `bw-s1-030` | **Breakroom Donut Drop** | `INCIDENT` | `CHAOS` (`1/1`) | `NONE` | **2** | — | `Timmy Run` (`ABILITY_EMERGENCY_STASH`) | `ALL_FRIENDLY_CHARACTERS` (Auto) | Proactive Board Buffer (`+2` Buffer) | **100% Supported** |
| **31** | `bw-s1-031` | **Breaker Panel Short** | `INCIDENT` | `FACILITIES` (`Anti Workstudy`) | `NONE` | **3** | — | `Lost the Key` (`ABILITY_OVERLOAD_CIRCUIT`) | `ALL_ENEMY_CHARACTERS` (Auto) | One-Sided Enemy Sweeper (`1` AoE) | **100% Supported** |
| **32** | `bw-s1-032` | **Administrative Expulsion Notice** | `INCIDENT` | `BOOKING` (`CHAOS`) | `NONE` | **4** | — | `Shift Exchange` (`ABILITY_FALSE_FIRE_ALARM`) | `ANY_ENEMY_CHARACTER` (**Manual**) | Unconditional Hard Floor Removal | **100% Supported** |
| **33** | `bw-s1-033` | **Mandatory Rest Period Policy** | `POLICY` | `ADMIN` (`Tech`) | `NONE` | **2** | — | `Clear Checkout` (`ABILITY_BENCH_TEST`) | `ALL_FRIENDLY_CHARACTERS` (Auto) | Ongoing End-of-Shift Team Heal (`1`) | **100% Supported** |
| **34** | `bw-s1-034` | **Unannounced Safety Inspection** | `POLICY` | `FACILITIES` (`Anti Workstudy`) | `NONE` | **3** | — | `Tangled Sandbag` (`ABILITY_STAGE_HAZARD`) | `RANDOM_ENEMY_CHARACTER` (Auto) | Ongoing End-of-Shift Hazard (`1`) | **100% Supported** |
| **35** | `bw-s1-035` | **Peer Mentorship Charter** | `POLICY` | `TECH` (`Student`) | `NONE` | **3** | — | `Work BFF` (`ABILITY_WORK_BFF`) | `ALL_FRIENDLY_WORK_STUDY` (Auto) | Work Study Anthem Policy (`+1/+1`) | **100% Supported** |
| **36** | `bw-s1-036` | **Wellness Stipend Directive** | `POLICY` | `BOOKING` (`CHAOS`) | `NONE` | **2** | — | `Vac Time` (`ABILITY_VAC_TIME`) | `FRIENDLY_SUPERVISOR` (Auto) | Player Health Recovery Policy (`+3`) | **100% Supported** |

---

## 5. COMPLETE 100-CARD COLLECTION BREAKDOWN

| Collection Segment | Verified Count Today | Target Count in 100-Card Architecture | Status & Role |
| :--- | :---: | :---: | :--- |
| **1. Converted Playable Imported Cards (`playable_definitions`)** | **19** | **19** | Validated & active (`15` Work Study Characters, `1` Equipment, `3` Incidents). |
| **2. Remaining Historical Archive Scans (`archive_records`)** | **45** *(raw scans)* | **45** *(converted to `playable_definitions`)* | Present in `archive_records`; awaiting user/Director conversion via `CreatePlayableCardModal.tsx`. |
| **3. New Official Set 1 (`bw-s1-001` .. `bw-s1-036`)** | **36** *(proposed)* | **36** | Replaces the 22 legacy Official cards (`bw-c-001`..`bw-c-022`). |
| **TOTAL COLLECTION** | **55 Playable + 45 Raw Scans = 100 Records** | **100 Total Playable Cards** | **64 Imported + 36 New Official = 100 Cards.** |

---

## 6. COST CURVE AND CARD-TYPE DISTRIBUTION

| Shift Cost | 19 Playable Imports | 36 New Official Set 1 | **Immediate 55-Card Pool** | 45 Scan Conversion Budget | **Full 100-Card Target** |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **Cost 1** | 3 | 5 | **8** (14.5%) | +5 | **13** (13.0%) |
| **Cost 2** | 3 | 11 | **14** (25.5%) | +9 | **23** (23.0%) |
| **Cost 3** | 4 | 8 | **12** (21.8%) | +10 | **22** (22.0%) |
| **Cost 4** | 4 | 4 | **8** (14.5%) | +8 | **16** (16.0%) |
| **Cost 5** | 1 | 3 | **4** (7.3%) | +6 | **10** (10.0%) |
| **Cost 6** | 3 | 2 | **5** (9.1%) | +3 | **8** (8.0%) |
| **Cost 7** | 0 | 2 | **2** (3.6%) | +2 | **4** (4.0%) |
| **Cost 8–10** | 1 | 1 | **2** (3.6%) | +2 | **4** (4.0%) |
| **Total** | **19** | **36** | **55** | **+45** | **100** |

| Card Type | 19 Playable Imports | 36 New Official Set 1 | **Immediate 55-Card Pool** | 45 Scan Conversion Budget | **Full 100-Card Target** |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **Supervisors** | 0 | 5 | **5** (9.1%) | +0 | **5** (5.0%) |
| **Characters (Work Study & Faculty)** | 15 | 14 (`11` WS, `3` Fac) | **29** (52.7%) | +28 (`24` WS, `4` Fac) | **57** (57.0%) |
| **Equipment** | 1 | 6 | **7** (12.7%) | +6 | **13** (13.0%) |
| **Incidents (Webco)** | 3 | 7 | **10** (18.2%) | +8 | **18** (18.0%) |
| **Policies** | 0 | 4 | **4** (7.3%) | +3 | **7** (7.0%) |
| **Total** | **19** | **36** | **55** | **+45** | **100** |

---

## 7. DEPARTMENT / FACTION DISTRIBUTION

| Department (`Enum` / UI Display Label) | 19 Playable Imports | 36 New Official Set 1 | **Immediate 55-Card Pool** | 45 Scan Conversion Budget | **Full 100-Card Target** |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **`TECH` (`"Student"`)** | 12 | 6 | **18** (32.7%) | +4 | **22** (22.0%) |
| **`ADMIN` (`"Tech"`)** | 1 | 9 | **10** (18.2%) | +10 | **20** (20.0%) |
| **`FACILITIES` (`"Anti Workstudy"`)** | 2 | 8 | **10** (18.2%) | +10 | **20** (20.0%) |
| **`BOOKING` (`"CHAOS"`)** | 4 | 7 | **11** (20.0%) | +9 | **20** (20.0%) |
| **`CHAOS` (`"1/1"`)** | 0 | 6 | **6** (10.9%) | +12 | **18** (18.0%) |
| **Total** | **19** | **36** | **55** | **+45** | **100** |

---

## 8. ABILITY DISTRIBUTION AND ENGINE COMPATIBILITY

- **100% Engine Compatibility (36 of 36 Proposed Official Cards):** Every proposed card maps to a verified, working `abilityId` in `CANONICAL_ABILITY_CATALOG` ([src/engine/abilities.ts](./src/engine/abilities.ts)) and uses triggers already wired in `actions.ts`, `combat.ts`, and `turn_manager.ts`.
- **28 of 29 Official Catalog Presets Active Across the Collection:** All 21 presets in `OFFICIAL_ABILITIES_CATALOG` (except the no-op stub `ABILITY_SYSTEM_LOCKDOWN`) and all 8 presets in `NEW_OFFICIAL_ABILITIES_CATALOG` are utilized with purposeful gameplay roles.
- **Zero Dependency on Frozen HOLD Mechanics:** None of the 36 proposed cards rely on `Q1–Q8`, `E-23`, `E-25`, `E-27`, or `E-28`.

---

## 9. BALANCE FINDINGS AND RISKS

1. **Counterplay to Imported Turn-1/Turn-2 Stat Outliers (`ALI FRONT` 1-cost `3/4` & `CARRARA FRONT` 2-cost `3/4`):**
   - Addressed without altering imported cards via `Lobby Check-In Monitor` (1-cost `1/3` `Front Desk Guard` + `Successful scan` 1-hit shield), `Overnight Return Clerk` (2-cost `2/2` with `-2` Attack debuff), `Booth Monitor Blowout` (2-cost `3` damage), and `Overdue Gear Collector` (3-cost `3/3` with `-1` Attack on attack).
2. **Counterplay to Imported 4-Cost Equipment Outlier (`GRIFF FRONT` `+1/+5` Guard):**
   - Addressed via `Mandatory Gear Recall` (2-cost `Gear Return` equipment destruction), `Administrative Expulsion Notice` (4-cost `Shift Exchange` hard removal), and imported `BOOKING CENTER BABY FRONT` (1-cost `Pin Access Removed` Silence).
3. **Synergy Rescue for Under-Statted Imported Work Study Characters (`DIANA`, `ROB AMBROSE AUDU`, `JENNA DODMAN`, `AUDIO DISTRUPTION TOBIAS`):**
   - Supported via Work Study anthem cards (`Avery Chen`, `Peer Mentorship Charter`, `Boom Pole Accompanist`, and imported `ANIME LIGHT METER`).

---

## 10. UNRESOLVED QUESTIONS REQUIRING DIRECTOR DECISIONS

Before any Stage 9 implementation work is authorized in the future, the Director should decide:

1. **Conversion of the 45 Unconverted Historical Archive Scans (`archive_records` -> `playable_definitions`):**
   - Currently, `64` scans exist in `archive_records`, of which `19` are converted into `PlayableCardDefinition` records and `45` are unconverted raw scan records.
   - **Decision Needed:** Would you like to convert the remaining 45 historical scans manually via `CreatePlayableCardModal.tsx`, or should a future Stage 9 task inspect the 45 unconverted `archive_records` titles and propose draft `PlayableCardDefinition` stat blocks for your approval?
2. **Existing Imported Card Stat Outliers (`ALI FRONT`, `JENNA DODMAN FRONT`, `AUDIO DISTRUPTION TOBIAS`) & Triple Clones (`TOBY` / `ELIZA` / `JAMES FRONT`):**
   - **Decision Needed:** Should the 19 existing `PlayableCardDefinition` records remain 100% untouched as historical artifacts, or would you like optional balance adjustments proposed for `ALI FRONT` (1-cost `3/4`), `JENNA DODMAN FRONT` (4-cost `2/3`), and `AUDIO DISTRUPTION TOBIAS` (6-cost `2/3`)?
3. **Artwork Assignment for the 36 New Official Set 1 Cards:**
   - **Decision Needed:** When the 36 new Official cards replace the 22 legacy Official cards in `CARD_LIBRARY`, should they reuse existing artwork assets in `public/assets/cards/` or be paired with dedicated new artwork / archive scans?
4. **Saved User Decks referencing Legacy Official Card IDs (`bw-c-001` .. `bw-c-022`):**
   - **Decision Needed:** When replacing the 22 legacy Official cards in Stage 9, should `bw-s1-001`..`bw-s1-036` use new IDs (with a clean deck-migration prompt for any saved deck containing `bw-c-*`) or map the first 22 IDs?

---

## 11. OPTIONAL ENGINE & UI SCHEMA ENHANCEMENTS (SEPARATED FROM EXISTING CAPABILITIES)

All 36 proposed Official Set 1 cards work **today** with zero engine changes. However, Workstream B identified **3 small, high-value schema/UI polish items** that can be included if authorized in Stage 9:

1. **Expose All 29 Official Abilities in `CreatePlayableCardModal.tsx:30`:**
   - Change the import in [src/ui/archive/CreatePlayableCardModal.tsx](./src/ui/archive/CreatePlayableCardModal.tsx#L30) from `OFFICIAL_ABILITIES_CATALOG` (21 presets) to `ALL_OFFICIAL_ABILITIES_CATALOG` (29 presets) so the 8 newer official abilities (`Helping Hand`, `Graduating`, `Acting student`, `Work BFF`, `Timbits`, `Redbull Chug`, `Rabbit in a hat`, `Vac Time`) are selectable in the UI dropdown when converting the remaining 45 archive scans.
2. **Add `'RARE'` to `VALID_RARITIES` in `src/engine/card_importer.ts:24`:**
   - Currently `VALID_RARITIES` in `card_importer.ts:24` only lists `['COMMON', 'UNCOMMON', 'SUPERVISOR']`, forcing `cardCompatibilityValidator.ts:442` to map `'RARE'` to `'SUPERVISOR'` during engine import validation. Adding `'RARE'` directly removes that workaround.
3. **Add an Optional Classification (`Work Study` vs `Faculty`) Selector in `CreatePlayableCardModal.tsx`:**
   - Allows creators converting the remaining 45 archive scans to explicitly mark a `CHARACTER` as `WORK_STUDY` or `FACULTY` without relying on `"Prof."` in the card name.

---

## 12. RECOMMENDED FUTURE IMPLEMENTATION SEQUENCE (WHEN AUTHORIZED)

When Stage 8 is formally closed and the Director grants Stage 9 implementation authorization:

1. **Phase 9.1 — Pre-Work Backup & Schema Alignment:**
   - Create Stage 9 physical backup in `/tmp/`.
   - Update `CreatePlayableCardModal.tsx:30` to use `ALL_OFFICIAL_ABILITIES_CATALOG` and add `'RARE'` to `VALID_RARITIES` in `src/engine/card_importer.ts`.
2. **Phase 9.2 — Convert Remaining 45 Historical Archive Scans (64 Total Playable Imported Cards):**
   - Audit the 45 unconverted `HistoricalCardArchive` records in `archive_records` and convert them into `PlayableCardDefinition` records following the Section 6–7 cost and department budget (`64` playable imported cards total).
3. **Phase 9.3 — Implement the 36-Card Official Set 1 (`CARD_LIBRARY` & `BUILT_IN_CARD_IDS`):**
   - Replace the 22 legacy Official cards in `src/ui/mock_controller.ts` (`CARD_LIBRARY`), `src/ui/archive/cardCompatibilityValidator.ts` (`BUILT_IN_CARD_IDS`), and `src/ui/archive/cardBridge.ts` with the 36 approved Official Set 1 cards (`64 Imported + 36 Official = 100 Playable Cards`).
4. **Phase 9.4 — Automated Regression Suite & Live Match Balance Verification:**
   - Execute full Vitest regression suite, `npx tsc --noEmit`, `npm run build`, and live 5-archetype AI match simulations across the 100-card pool.
