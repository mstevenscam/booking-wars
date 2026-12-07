# STAGE 9 PREPARATION — WORKSTREAM D: COLLECTION-WIDE BALANCE REVIEW

**Project:** BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE  
**Workstream:** Agent D — Balance and Collection-Wide Review  
**Mode:** Strictly Read-Only Balance & Meta Evaluation  
**Authoritative Protocol:** [MULTI_AGENT_ENGINEERING_PROTOCOL.md](./MULTI_AGENT_ENGINEERING_PROTOCOL.md)

---

## 1. EXECUTIVE SUMMARY & TWO-SCENARIO EVALUATION FRAMEWORK

Per the Stage 9 Preparation directive, we independently evaluated the proposed **36-card Official Set 1** (`STAGE9_OFFICIAL_SET_1_PROPOSAL.md`) alongside the imported collection (`STAGE9_IMPORTED_COLLECTION_AUDIT.md`).

Because Workstream A verified that the live IndexedDB currently contains **64 Historical Scans (`archive_records`)** of which **19 are converted into `PlayableCardDefinition` records** and **45 are unconverted scans awaiting conversion**, this balance review evaluates both collection states:

1. **Scenario A — Immediate Playable Collection (`55` Playable Cards):**
   - `19` Existing Playable Imported Cards + `36` New Official Set 1 Cards = **`55` Playable Cards** (`5` Supervisors + `50` Non-Supervisors = up to `100` main-deck copies across 50 unique titles, over 3x the 15-unique-card minimum required for a legal 30-card deck).
2. **Scenario B — Full Target Collection (`100` Playable Cards):**
   - `19` Existing Playable Imported Cards + `45` Remaining Archive Scans (once converted via `CreatePlayableCardModal.tsx` following the Section 8 conversion budget) + `36` New Official Set 1 Cards = **`100` Playable Cards**.

All evaluations distinguish **mathematical curve/stat analysis** from **verified engine execution rules** (`1`-turn Booking Queue deployment delay, `4`-slot active floor & queue capacity limit, `Front Desk Guard` targeting enforcement, and end-of-shift temporary buff cleanup).

---

## 2. TOTAL SHIFT COST CURVE ANALYSIS

### 2.1 Cost Curve Breakdown (19 Playable Imported + 36 New Official + 45 Target Scan Conversions = 100 Cards)

| Shift Cost | 19 Existing Playable Imported Cards | 36 Proposed New Official Set 1 Cards | **Combined Immediate Playable Pool (55 Cards)** | Recommended Budget for 45 Remaining Archive Scans | **Full Target Collection (100 Cards)** | Target % of 100-Card Set |
| :-: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Cost 1** | **3** (`DIANA`, `ALI FRONT`, `BOOKING CENTER BABY FRONT`) | **5** (`Lobby Check-In Monitor`, `Double-Shift Trainee`, `Laminated Pass Holder`, `Triple-Shot Espresso Run`, `Emergency Sub Requisition`) | **8** (14.5%) | **+5** (`3` Characters, `1` Equipment, `1` Incident) | **13** | **13.0%** |
| **Cost 2** | **3** (`ROB AMBROSE AUDU`, `DYLAN WRAY`, `CARRARA FRONT`) | **11** (`Overnight Return Clerk`, `Boom Pole Accompanist`, `Cage Barcode Scanner`, `Waitlist Scalper`, `Coiled XLR Boom Lead`, `Ergonomic Utility Harness`, `Mandatory Gear Recall`, `Booth Monitor Blowout`, `Breakroom Donut Drop`, `Mandatory Rest Period Policy`, `Wellness Stipend Directive`) | **14** (25.5%) | **+9** (`5` Characters, `2` Equipment, `2` Incidents) | **23** | **23.0%** |
| **Cost 3** | **4** (`TOBY FRONT`, `ELIZA FRONT`, `JAMES FRONT`, `DOODLE FRONT`) | **8** (`Switchboard Triage Tech`, `Overdue Gear Collector`, `Ghost-Shift Sub`, `Calibration Signal Generator`, `Master Override Keycard`, `Breaker Panel Short`, `Unannounced Safety Inspection`, `Peer Mentorship Charter`) | **12** (21.8%) | **+10** (`6` Characters, `1` Equipment, `2` Incidents, `1` Policy) | **22** | **22.0%** |
| **Cost 4** | **4** (`STERN CARRARA FRONT`, `JENNA DODMAN FRONT`, `GRIFF FRONT`, `ANIME LIGHT METER`) | **4** (`Prof. Julian Vance`, `Greenroom Barista Intern`, `Stabilized Gimbal Rig`, `Administrative Expulsion Notice`) | **8** (14.5%) | **+8** (`5` Characters, `1` Equipment, `1` Incident, `1` Policy) | **16** | **16.0%** |
| **Cost 5** | **1** (`NOLAN RYAN`) | **3** (`Avery Chen [Sup]`, `Sloane Mercer [Sup]`, `Server Rack Custodian`) | **4** (7.3%) | **+6** (`4` Characters, `1` Incident, `1` Policy) | **10** | **10.0%** |
| **Cost 6** | **3** (`DRE FRONT`, `LASERS FRONT`, `AUDIO DISTRUPTION TOBIAS`) | **2** (`Marcus Vance [Sup]`, `Dean Evelyn Frost [Sup]`) | **5** (9.1%) | **+3** (`2` Characters, `1` Equipment) | **8** | **8.0%** |
| **Cost 7** | **0** | **2** (`Director Zeke [Sup]`, `Prof. Arthur Pendelton`) | **2** (3.6%) | **+2** (`2` Characters) | **4** | **4.0%** |
| **Cost 8+** | **1** (`UNDEAD SPENCER FRONT` [Cost 10]) | **1** (`Prof. Helena Thorne` [Cost 8]) | **2** (3.6%) | **+2** (`1` Cost-8 Character, `1` Cost-9 Character) | **4** | **4.0%** |
| **TOTAL** | **19** | **36** | **55** (100%) | **+45** | **100** | **100.0%** |

### 2.2 Curve Assessment
- **Early Game (Costs 1–2):** The 19 playable imported cards had only 6 early-game cards (and only 1 interactive spell). The 36-card Official Set adds **16 early-game options** (5 at Cost 1, 11 at Cost 2), including defensive `Front Desk Guard` blockers (`Lobby Check-In Monitor`), Attack debuffs (`Overnight Return Clerk`), targeted 3-damage removal (`Booth Monitor Blowout`), and cantrips (`Cage Barcode Scanner`).
- **Mid Game (Costs 3–5):** Smooth bell curve peaking at Costs 2–3 (`26` of `55` immediate cards) and tapering cleanly through Costs 4–5 (`12` of `55` immediate cards).
- **Late Game (Costs 6–10):** Fills the previously empty Cost 7 and Cost 8 slots (`Director Zeke`, `Prof. Arthur Pendelton`, `Prof. Helena Thorne`) so players ramping toward Cost 10 `UNDEAD SPENCER FRONT` have intermediate defensive and board-stabilizing milestones.

---

## 3. CARD-TYPE & SUBTYPE DISTRIBUTION

| Card Type / Subtype | 19 Playable Imported Cards | 36 Proposed Official Cards | **Immediate Playable Pool (55 Cards)** | Recommended Budget for 45 Remaining Scans | **Full Target Collection (100 Cards)** |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **Supervisors (`CHARACTER` / `SUPERVISOR`)** | **0** (0.0%) | **5** (13.9%) | **5** (9.1%) | **+0 to +2** (Optional alt Supervisors) | **5 – 7** (5–7%) |
| **Work Study (`CHARACTER` / `WORK_STUDY`)** | **15** (78.9%) | **11** (30.6%) | **26** (47.3%) | **+24** | **50** (50.0%) |
| **Faculty (`CHARACTER` / `FACULTY`)** | **0** (0.0%) | **3** (8.3%) | **3** (5.5%) | **+4** | **7** (7.0%) |
| **Equipment (`EQUIPMENT`)** | **1** (5.3%) | **6** (16.7%) | **7** (12.7%) | **+6** | **13** (13.0%) |
| **Incidents (`INCIDENT` / Webco)** | **3** (15.8%) | **7** (19.4%) | **10** (18.2%) | **+8** | **18** (18.0%) |
| **Policies (`POLICY`)** | **0** (0.0%) | **4** (11.1%) | **4** (7.3%) | **+3** | **7** (7.0%) |
| **TOTAL** | **19** | **36** | **55** | **+45** | **100** |

---

## 4. DEPARTMENT / FACTION DISTRIBUTION

| Department (`Department` / UI Label) | 19 Playable Imported Cards | 36 Proposed Official Cards | **Immediate Playable Pool (55 Cards)** | Recommended Budget for 45 Remaining Scans | **Full Target Collection (100 Cards)** |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **`TECH` (`"Student"`)** | **12** (63.2%) | **6** (16.7%) | **18** (32.7%) | **+4** | **22** (22.0%) |
| **`ADMIN` (`"Tech"`)** | **1** (5.3%) | **9** (25.0%) | **10** (18.2%) | **+10** | **20** (20.0%) |
| **`FACILITIES` (`"Anti Workstudy"`)** | **2** (10.5%) | **8** (22.2%) | **10** (18.2%) | **+10** | **20** (20.0%) |
| **`BOOKING` (`"CHAOS"`)** | **4** (21.1%) | **7** (19.4%) | **11** (20.0%) | **+9** | **20** (20.0%) |
| **`CHAOS` (`"1/1"`)** | **0** (0.0%) | **6** (16.7%) | **6** (10.9%) | **+12** | **18** (18.0%) |
| **TOTAL** | **19** | **36** | **55** | **+45** | **100** |

### Faction Identity Assessment
- In the 19 playable imported cards, `TECH` accounted for **63.2%** of all cards while `ADMIN`, `FACILITIES`, and `CHAOS` had 0–2 cards each.
- With the 36 new Official cards, every department immediately reaches critical mass (`TECH`: 18, `BOOKING`: 11, `ADMIN`: 10, `FACILITIES`: 10, `CHAOS`: 6), and converting the remaining 45 scans with an emphasis on `ADMIN`, `FACILITIES`, `BOOKING`, and `CHAOS` brings all five departments to an even **18–22 cards each**.

---

## 5. ATTACK, HEALTH & ABILITY DISTRIBUTION ANALYSIS

### 5.1 Character Attack & Health Curve Benchmarks
Because BOOKING WARS uses a **1-turn Booking Queue delay** (`bookingQueue` -> `activeBookingZone` at the start of the owner's next Shift) and a **30 Player Health** pool:
- **Standard Vanilla Stat Budget:** $\text{Attack} + \text{Health} \approx (2 \times \text{Shift Cost}) + 1$ (e.g., Cost 1 = `1/2` [3], Cost 2 = `2/3` [5], Cost 3 = `3/4` [7], Cost 4 = `4/5` [9]).
- **Ability / Keyword Stat Tax:** Characters with impactful abilities (`Draw 1`, `Restore 3`, `Deal 3`, `-1/-1`, `Front Desk Guard` + `Successful scan`) trade `1` to `3` total stat points for their immediate or recurring effect.

### 5.2 Complete Coverage of the Canonical Ability Catalog
Across the **55 immediate playable cards** (`19` Playable Imported + `36` Proposed Official), **28 of the 29 official abilities** in `ALL_OFFICIAL_ABILITIES_CATALOG` are represented:
- **Represented (28 / 29):**
  - **Offensive (7):** `Cap Stone Order`, `Spotify Take over`, `NO shift coverage`, `Lost the Key`, `Late Return`, `Tangled Sandbag`, `Redbull Chug`
  - **Defensive (7):** `Red bull` (on `DOODLE FRONT`), `Successful scan`, `Timmy Run`, `Booked Out`, `Clear Checkout`, `First Aid Kit`, `Vac Time`
  - **Support (9):** `Express Checkout`, `Fast Track`, `Shadowing`, `Shift Help`, `Equipment Audit`, `Pay day`, `Helping Hand`, `Acting student`, `Work BFF`, `Rabbit in a hat`
  - **Disruption (6):** `Untidy Return`, `Pin Access Removed`, `Gear Return`, `Shift Exchange`, `No Renewal`, `Graduating`
- **Intentionally Excluded (1 / 29):**
  - `ABILITY_SYSTEM_LOCKDOWN` (**Stop Threat** — `"Enemy Incidents cost 1 more Shift while active"`): Excluded because it is currently a no-op stub in [src/engine/abilities.ts](./src/engine/abilities.ts#L942-L944).

---

## 6. OVERPOWERED & UNDERPOWERED OUTLIERS IN THE 19 IMPORTED CARDS (AND HOW THE 36 OFFICIAL CARDS BALANCE THEM)

Because Section 6 of the directive states *"Do not redesign the 64 imported cards as part of this assignment. Use the actual imported cards as balance references,"* we audited the stat outliers among the 19 playable imported cards and verified how the 36 Official cards provide natural in-game counterplay and synergy:

### 6.1 Overpowered Imported Outliers & Official Counterplay
1. **`ALI FRONT` (1-Shift `3/4` Vanilla `TECH` Work Study — 7 stats for 1 Shift) & `CARRARA FRONT` (2-Shift `3/4` Vanilla `TECH` Work Study — 7 stats for 2 Shift):**
   - **Why It Is a Risk:** A Turn-1 `3/4` has the stats of a 3-drop (`TOBY FRONT`) 2 turns early. Left unchecked, 2 copies of `ALI FRONT` + `CARRARA FRONT` overwhelm any slow deck.
   - **How the 36 Official Cards Counter It:**
     - **Turn-1 Blocker:** `Lobby Check-In Monitor` (1-Shift `1/3` `Front Desk Guard` + `Successful scan`) enters with a `+1` Health buffer (`1/4` effective) and blocks the first incoming hit completely (`hasLanyardProtection`), stonewalling `ALI FRONT` for two full combat turns for 1 Shift!
     - **Turn-2 Attack Debuff:** `Overnight Return Clerk` (2-Shift `2/2` with `Untidy Return`) reduces `ALI FRONT`'s Attack from `3` to `1` on Turn 2, allowing free trades.
     - **Turn-2 Removal:** `Booth Monitor Blowout` (2-Shift `Spotify Take over`, 3 damage) + any 1-damage ping (`Triple-Shot Espresso Run` `-1` Health or `Breaker Panel Short` 1 AoE) removes a `3/4` cleanly.
     - **Turn-3 Combat Advantage:** `Overdue Gear Collector` (3-Shift `3/3` with `No Renewal`) attacks into a `3/4`, reduces its Attack to `2` before combat damage, and survives at `3/1`.
2. **`GRIFF FRONT` (4-Shift `+1/+5` `ADMIN` Equipment with `Front Desk Guard` + `Successful scan`):**
   - **Why It Is a Risk:** Grants `+6` total stats (`+1` Attack, `+5` Health), `Front Desk Guard`, and a first-hit damage shield for 4 Shift.
   - **How the 36 Official Cards Counter It:**
     - `Mandatory Gear Recall` (2-Shift `INCIDENT` with `Gear Return` / `ABILITY_CONFISCATE_GEAR`) destroys all attached equipment on an enemy character and strips `+1/+5`, `Front Desk Guard`, and `hasLanyardProtection` for a `+2` Shift tempo advantage.
     - Imported `BOOKING CENTER BABY FRONT` (1-Shift `Pin Access Removed`) and Official `Administrative Expulsion Notice` (4-Shift `Shift Exchange`) also answer an equipped threat directly.

### 6.2 Underpowered / Redundant Imported Cards & Official Synergy Rescue
1. **`DIANA` (1-Shift `1/2` Vanilla), `ROB AMBROSE AUDU FRONT` (2-Shift `1/2` Vanilla), `JENNA DODMAN FRONT` (4-Shift `2/3` Vanilla), `AUDIO DISTRUPTION TOBIAS` (6-Shift `2/3` with `NO shift coverage`):**
   - **Why They Struggle Alone:** Severely below the baseline stat curve compared to `ALI FRONT` (`3/4` at Cost 1) and `STERN CARRARA FRONT` (`4/3` at Cost 4 with the exact same `NO shift coverage` ability as 6-cost `AUDIO DISTRUPTION TOBIAS`).
   - **How the 36 Official Cards Rescue `WORK_STUDY` Cards:**
     - Because all four carry `isWorkStudy: true`, they benefit from `Avery Chen` (`+1/+1` to all Work Study), `Peer Mentorship Charter` (`+1/+1` to all Work Study), `Boom Pole Accompanist` (`+1/+2` to a Work Study), and imported `ANIME LIGHT METER` (`+2/+2` to a Work Study).
   - **Future Stage 9 Note for the Director (No Action Taken Now):** If the Director authorizes imported-card tuning in a future stage, `ALI FRONT` (Cost 1 -> Cost 3 or stats `3/4` -> `2/2`), `JENNA DODMAN FRONT` (stats `2/3` -> `4/5` or Cost 4 -> Cost 2), and `AUDIO DISTRUPTION TOBIAS` (Cost 6 -> Cost 3 or stats `2/3` -> `5/4`) would be the top three imported stat-curve normalizations.

---

## 7. VERIFIED DECK-BUILDING ARCHETYPES & SYNERGY MATRIX

With the **55 immediate playable cards** (`19` Playable Imported + `36` New Official) and the **100-card full target pool**, players can construct **5 distinct, competitive 30-card archetypes** (each meeting the exact `1 Supervisor + 29 non-Supervisor cards, max 2 copies per title, >= 15 unique titles` rule):

| Archetype | Flagship Supervisor | Core Synergy Package (Imported + New Official) | Primary Win Condition | Natural Counter Archetype |
| :--- | :--- | :--- | :--- | :--- |
| **1. `TECH` Work Study Swarm** | **Avery Chen, Lead Floor Coordinator** (`bw-s1-001`) | `Double-Shift Trainee`, `ALI FRONT`, `CARRARA FRONT`, `Boom Pole Accompanist`, `TOBY/ELIZA/JAMES FRONT`, `ANIME LIGHT METER`, `Peer Mentorship Charter`, `Breakroom Donut Drop` | Flood the 4 floor slots with Work Study units and apply permanent `+1/+1` (`Work BFF`) and `+2/+2` (`Helping Hand`) buffs. | **`FACILITIES` Hazard Control** (`Breaker Panel Short`, `DRE FRONT`, `Dean Evelyn Frost`, `Unannounced Safety Inspection`). |
| **2. `ADMIN` Fortress & Equipment Control** | **Marcus Vance, Chief Systems Architect** (`bw-s1-002`) | `Lobby Check-In Monitor`, `Cage Barcode Scanner`, `Switchboard Triage Tech`, `Server Rack Custodian`, `GRIFF FRONT`, `Laminated Pass Holder`, `Calibration Signal Generator`, `Mandatory Rest Period Policy` | Lock down the floor behind `Front Desk Guard` + `Successful scan` shields and heal all friendly units by `2+` Health at the end of every shift. | **`BOOKING` Tempo & Removal** (`Administrative Expulsion Notice`, `BOOKING CENTER BABY FRONT` Silence) & **`FACILITIES`** (`Mandatory Gear Recall`). |
| **3. `FACILITIES` Anti-Workstudy Attrition** | **Dean Evelyn Frost, Compliance Director** (`bw-s1-003`) | `Overnight Return Clerk`, `Overdue Gear Collector`, `STERN CARRARA FRONT`, `Prof. Julian Vance`, `NOLAN RYAN`, `Mandatory Gear Recall`, `Breaker Panel Short`, `Unannounced Safety Inspection` | Debuff enemy Attack (`Untidy Return`, `No Renewal`), shrink enemy stats (`Graduating`), destroy equipment (`Gear Return`), and grind boards down with end-of-shift hazards. | **`CHAOS` Big Ramp** (`Prof. Helena Thorne`, `UNDEAD SPENCER FRONT` out-scaling 1-damage pings). |
| **4. `BOOKING` Tempo & Infiltration Burn** | **Sloane Mercer, Master Scheduler** (`bw-s1-004`) | `Waitlist Scalper`, `Ghost-Shift Sub`, `Greenroom Barista Intern`, `BOOKING CENTER BABY FRONT`, `Triple-Shot Espresso Run`, `Master Override Keycard`, `Administrative Expulsion Notice` | Draw extra cards every shift with Sloane, bypass enemy `Front Desk Guard` units with `Infiltration` + `Pay day` (`+1` team Attack) + `Triple-Shot Espresso Run` (`+2` Attack), and silence/expel blockers. | **`ADMIN` Lifegain & Guards** (`Server Rack Custodian` `+3` Player Health, `Wellness Stipend Directive` `+3` Player Health, `Booth Monitor Blowout`). |
| **5. `CHAOS` Ramp & Late-Game Titans** | **Director Zeke "The Void" Sterling** (`bw-s1-005`) | `Emergency Sub Requisition` (`+1` net Shift ramp), `Breakroom Donut Drop`, `DRE FRONT`, `Stabilized Gimbal Rig`, `Prof. Arthur Pendelton`, `Prof. Helena Thorne`, `UNDEAD SPENCER FRONT` | Use Shift ramp and mid-game board wipes (`DRE FRONT`, `Director Zeke`) to deploy 7–10 Shift titans (`Prof. Pendelton`, `Prof. Thorne`, `UNDEAD SPENCER FRONT`). | **`TECH` / `BOOKING` Fast Aggro** pressuring Player Health before Shift 6–8. |

---

## 8. PLAYTESTING PRIORITIES BEFORE FINAL STAGE 9 LOCK-IN

While all 36 proposed Official cards use already-verified `CANONICAL_ABILITY_CATALOG` mechanics, the following **5 specific interactions** should be playtested in live match simulations once Stage 9 implementation is authorized:

1. **Double Work Study Anthem Stacking (`Avery Chen` + `Peer Mentorship Charter`):** Verify whether two copies of `Peer Mentorship Charter` + `Avery Chen` (`+3/+3` permanent buff across a 4-unit Work Study floor) close out matches too quickly against `FACILITIES` control if `Breaker Panel Short` (`1` AoE damage) is drawn after Shift 3.
2. **1-Shift `Emergency Sub Requisition` (`ABILITY_DOUBLE_BOOKED`, spend 1 -> gain 2 Shift):** Verify whether ramping out a 5-cost Supervisor (`Avery Chen` or `Sloane Mercer`) on Shift 4 (or a 6-cost `DRE FRONT` on Shift 5) feels fair when it costs an extra card from hand.
3. **End-of-Shift Healing Stacking (`Marcus Vance` + `Calibration Signal Generator` + `Mandatory Rest Period Policy`):** Verify whether restoring `3` Health to all friendly characters at the end of every shift stalls midrange mirrors excessively when neither player runs `Administrative Expulsion Notice` or `Mandatory Gear Recall`.
4. **4-Shift `Administrative Expulsion Notice` (`ABILITY_FALSE_FIRE_ALARM`):** Confirm that 4 Shift is the sweet spot for unconditional single-target removal (punishing 6–10 Shift single-body investments without invalidating 3–4 Shift midrange threats).
5. **Conversion Budget for the Remaining 45 Historical Scans:** When the Director converts the remaining 45 archived scans in `archive_records` into `PlayableCardDefinition` records, following the Section 2–4 budget (`4` `TECH`, `10` `ADMIN`, `10` `FACILITIES`, `9` `BOOKING`, `12` `CHAOS`; weighted toward Costs 2–5 with `~28` Characters, `6` Equipment, `8` Incidents, `3` Policies) will preserve the 100-card cost and faction equilibrium.
