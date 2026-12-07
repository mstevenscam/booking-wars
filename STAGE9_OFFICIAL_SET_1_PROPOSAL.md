# STAGE 9 PREPARATION — WORKSTREAM C: NEW OFFICIAL SET 1 PROPOSAL (36 CARDS)

**Project:** BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE  
**Workstream:** Agent C — New Official Set 1 Design (36 Cards)  
**Mode:** Strictly Read-Only Card Design Proposal  
**Authoritative Protocol:** [MULTI_AGENT_ENGINEERING_PROTOCOL.md](./MULTI_AGENT_ENGINEERING_PROTOCOL.md)

---

## 1. DESIGN PHILOSOPHY & STRUCTURAL GOALS OF THE 36-CARD OFFICIAL SET 1

The 36 new Official Set 1 cards are designed from the ground up to complement the imported card collection, replace the 22 legacy Official cards (`bw-c-001` through `bw-c-022`), and operate **100% within the verified imported-card schema (`PlayableCardDefinition` / `CardDefinition`) and existing `CANONICAL_ABILITY_CATALOG`**.

### Why These Exact 36 Slots Were Chosen to Complement the Imported Collection

Auditing the imported collection (`STAGE9_IMPORTED_COLLECTION_AUDIT.md`) revealed five acute structural gaps that the 36-card Official Set 1 must solve so deck building and match gameplay are deep, interactive, and balanced:

1. **Supervisor Representation (0 in Imported -> 5 in New Official Set 1):**
   - Because the imported collection has **0 Supervisors** and deck construction requires **exactly 1 Supervisor per 30-card deck**, the new Official Set provides **5 distinct Supervisors** — one for each of the 5 departments (`TECH`, `ADMIN`, `FACILITIES`, `BOOKING`, `CHAOS`), each anchoring a distinct archetype with a verified `START_OF_SHIFT`, `END_OF_SHIFT`, or `ON_PLAY` catalog ability.
2. **Department Rebalancing (`TECH` is 63.2% of Playable Imports -> Balanced Across All 5 Factions):**
   - The 19 playable imported cards skew heavily toward `TECH` ("Student": 12 cards), leaving `ADMIN` ("Tech": 1 card), `FACILITIES` ("Anti Workstudy": 2 cards), `BOOKING` ("CHAOS": 4 cards), and `CHAOS` ("1/1": 0 cards) starved of options.
   - The 36 new Official cards intentionally bolster `ADMIN` (**9 cards**), `FACILITIES` (**8 cards**), `BOOKING` (**7 cards**), and `CHAOS` (**6 cards**), while adding **6 targeted synergy cards** to `TECH`.
3. **Non-Character Tactical Depth (Only 1 Equipment, 3 Incidents, 0 Policies in Playable Imports):**
   - The 36-card Official Set adds **6 Equipment cards** (Costs 1–4), **7 Incidents** (Costs 1–4, providing single-target damage, AoE damage, equipment destruction, hard removal, Shift ramp, and team buffs), and **4 Policies** (Costs 2–3, providing sustained end-of-shift healing, hazard pressure, and board-wide protection).
4. **Defensive & Midrange Answers to Early Imported Aggro (`ALI FRONT` 1-cost `3/4` & `CARRARA FRONT` 2-cost `3/4`):**
   - Rather than redesigning the imported cards, the 36 new Official cards introduce accessible early `Front Desk Guard` defenders, `Untidy Return` (`-2` Attack debuff), `Graduating` (`-1/-1` permanent stat reduction), `Spotify Take over` (`3` targeted damage), and `Shift Exchange` (hard floor removal) to keep early high-stat imported Work Study cards in check.
5. **100% Existing Engine Compatibility & Zero Dependency on Unresolved HOLD Decisions:**
   - **All 36 proposed cards (100%)** use existing, verified `CANONICAL_ABILITY_CATALOG` presets and the 4 verified functional keywords (`Front Desk Guard`, `Rush`, `First Responder`, `Infiltration`).
   - **Zero proposed cards** depend on `ABILITY_SYSTEM_LOCKDOWN` (the only no-op stub in `abilities.ts`) or any of the 9 frozen `HOLD` decisions (`Q1–Q8`, `E-23`, `E-25`, `E-27`, `E-28`).

---

## 2. SUMMARY OVERVIEW OF THE 36 NEW OFFICIAL SET 1 CARDS

| Type | Count | Cost Range | Department Breakdown | Subtypes |
| :--- | :---: | :---: | :--- | :--- |
| **Supervisors (`CHARACTER` / `SUPERVISOR`)** | **5** | Cost 5–7 | `TECH`: 1, `ADMIN`: 1, `FACILITIES`: 1, `BOOKING`: 1, `CHAOS`: 1 | `5` `SUPERVISOR` (`isWorkStudy: false`) |
| **Characters (`CHARACTER`)** | **14** | Cost 1–8 | `TECH`: 2, `ADMIN`: 4, `FACILITIES`: 3, `BOOKING`: 2, `CHAOS`: 3 | `11` `WORK_STUDY` (`isWorkStudy: true`), `3` `FACULTY` (`isWorkStudy: false`) |
| **Equipment (`EQUIPMENT`)** | **6** | Cost 1–4 | `TECH`: 1, `ADMIN`: 2, `FACILITIES`: 1, `BOOKING`: 1, `CHAOS`: 1 | `6` `NONE` |
| **Incidents (`INCIDENT`)** | **7** | Cost 1–4 | `TECH`: 1, `ADMIN`: 1, `FACILITIES`: 2, `BOOKING`: 2, `CHAOS`: 1 | `7` `NONE` |
| **Policies (`POLICY`)** | **4** | Cost 2–3 | `TECH`: 1, `ADMIN`: 1, `FACILITIES`: 1, `BOOKING`: 1, `CHAOS`: 0 | `4` `NONE` |
| **TOTAL** | **36** | **Cost 1–8** | **`TECH`: 6, `ADMIN`: 9, `FACILITIES`: 8, `BOOKING`: 7, `CHAOS`: 6** | **`11` Work Study, `3` Faculty, `5` Supervisors, `17` Non-Character** |

---

## 3. COMPLETE 15-POINT SPECIFICATIONS FOR ALL 36 PROPOSED OFFICIAL CARDS

---

### SECTION A: SUPERVISORS (Cards #1 – #5)
*Every deck requires exactly 1 Supervisor. These 5 Supervisors define the 5 primary macro-archetypes of BOOKING WARS.*

#### Card #1 (`bw-s1-001`) — **Avery Chen, Lead Floor Coordinator**
1. **Proposed Card Name:** Avery Chen, Lead Floor Coordinator
2. **Card Type:** `CHARACTER` (Rarity: `SUPERVISOR`)
3. **Department / Faction:** `TECH` (UI Label: `"Student"`)
4. **Classification / Subtype:** `SUPERVISOR` (`isSupervisor: true`, `isWorkStudy: false`)
5. **Shift Cost:** `5`
6. **Attack:** `3`
7. **Health:** `6`
8. **Proposed Ability:** `ABILITY_WORK_BFF` (**Work BFF** — `ON_PLAY`: `BUFF_ALL_FRIENDLY_STATS`, `+1/+1` to all friendly Work Study cards) + Keyword: `Front Desk Guard`
9. **Targeting Configuration:** `targetFilter: 'ALL_FRIENDLY_WORK_STUDY'`, `requiresManualTarget: false`
10. **Complete Proposed Printed Rules Text:** `"Front Desk Guard. Work BFF: When played, give all active friendly Work Study characters +1/+1 permanently."`
11. **Intended Gameplay Role:** Mid-game board-wide Work Study anthem leader and defensive anchor.
12. **Intended Deck Archetype:** `TECH` ("Student") Work Study Swarm / Midrange.
13. **Why This Card Belongs in the Collection:** `15` of the `19` playable imported cards are `WORK_STUDY` characters, and `11` of them are in `TECH`. Avery Chen rewards players for building around the imported student crew by permanently buffing their active floor while protecting them with `Front Desk Guard`.
14. **Potential Balance Risks:** If a player already has 3+ cheap imported Work Study units on the floor on Shift 5, `+1/+1` across the board creates a major stat spike (mitigated because `ON_PLAY` fires when Avery enters the Queue, giving the opponent 1 turn before Avery can attack).
15. **Engine Support Status:** **Fully Supported** by existing engine (`CANONICAL_ABILITY_CATALOG['ABILITY_WORK_BFF']` + `Front Desk Guard`). Zero HOLD dependencies.

---

#### Card #2 (`bw-s1-002`) — **Marcus Vance, Chief Systems Architect**
1. **Proposed Card Name:** Marcus Vance, Chief Systems Architect
2. **Card Type:** `CHARACTER` (Rarity: `SUPERVISOR`)
3. **Department / Faction:** `ADMIN` (UI Label: `"Tech"`)
4. **Classification / Subtype:** `SUPERVISOR` (`isSupervisor: true`, `isWorkStudy: false`)
5. **Shift Cost:** `6`
6. **Attack:** `3`
7. **Health:** `7`
8. **Proposed Ability:** `ABILITY_BENCH_TEST` (**Clear Checkout** — `END_OF_SHIFT`: `RESTORE_STAMINA`, `1` Health to all friendly characters at the end of your shift) + Keyword: `Front Desk Guard`
9. **Targeting Configuration:** `targetFilter: 'ALL_FRIENDLY_CHARACTERS'`, `requiresManualTarget: false`
10. **Complete Proposed Printed Rules Text:** `"Front Desk Guard. Clear Checkout: Restores 1 Health to all friendly characters at the end of your shift."`
11. **Intended Gameplay Role:** High-durability defensive fortress leader that sustains damaged defenders turn after turn.
12. **Intended Deck Archetype:** `ADMIN` ("Tech") Equipment & Attrition Control.
13. **Why This Card Belongs in the Collection:** Provides `ADMIN` with a dedicated control Supervisor whose `3/7` `Front Desk Guard` frame and end-of-shift team sustain counter aggressive early openings and synergize with high-Health equipment (`GRIFF FRONT`).
14. **Potential Balance Risks:** Combined with `GRIFF FRONT` (`+1/+5`), Marcus becomes a `4/12` self-healing guard, requiring the opponent to hold `Pin Access Removed` (Silence), `Gear Return` (Destroy Equipment), or `Shift Exchange` (Hard removal).
15. **Engine Support Status:** **Fully Supported** by existing engine (`CANONICAL_ABILITY_CATALOG['ABILITY_BENCH_TEST']` + `Front Desk Guard`). Zero HOLD dependencies.

---

#### Card #3 (`bw-s1-003`) — **Dean Evelyn Frost, Compliance Director**
1. **Proposed Card Name:** Dean Evelyn Frost, Compliance Director
2. **Card Type:** `CHARACTER` (Rarity: `SUPERVISOR`)
3. **Department / Faction:** `FACILITIES` (UI Label: `"Anti Workstudy"`)
4. **Classification / Subtype:** `SUPERVISOR` (`isSupervisor: true`, `isWorkStudy: false`)
5. **Shift Cost:** `6`
6. **Attack:** `4`
7. **Health:** `6`
8. **Proposed Ability:** `ABILITY_STAGE_HAZARD` (**Tangled Sandbag** — `END_OF_SHIFT`: `DAMAGE_TARGET`, `1` damage to a random enemy character at the end of your shift)
9. **Targeting Configuration:** `targetFilter: 'RANDOM_ENEMY_CHARACTER'`, `requiresManualTarget: false`
10. **Complete Proposed Printed Rules Text:** `"Tangled Sandbag: Deals 1 damage to a random enemy character at the end of your shift."`
11. **Intended Gameplay Role:** Continuous attrition engine that pings down enemy Work Study units and pops `Successful scan` (`hasLanyardProtection`) shields every turn.
12. **Intended Deck Archetype:** `FACILITIES` ("Anti Workstudy") Disruption & Hazard Midrange.
13. **Why This Card Belongs in the Collection:** Anchors the `FACILITIES` ("Anti Workstudy") identity of wearing down student boards through inevitable end-of-shift compliance penalties.
14. **Potential Balance Risks:** Low risk; `1` random damage at `END_OF_SHIFT` on a 6-cost `4/6` is fair and interactive.
15. **Engine Support Status:** **Fully Supported** by existing engine (`CANONICAL_ABILITY_CATALOG['ABILITY_STAGE_HAZARD']`). Zero HOLD dependencies.

---

#### Card #4 (`bw-s1-004`) — **Sloane Mercer, Master Scheduler**
1. **Proposed Card Name:** Sloane Mercer, Master Scheduler
2. **Card Type:** `CHARACTER` (Rarity: `SUPERVISOR`)
3. **Department / Faction:** `BOOKING` (UI Label: `"CHAOS"`)
4. **Classification / Subtype:** `SUPERVISOR` (`isSupervisor: true`, `isWorkStudy: false`)
5. **Shift Cost:** `5`
6. **Attack:** `3`
7. **Health:** `5`
8. **Proposed Ability:** `ABILITY_CLIPBOARD_AUDIT` (**Equipment Audit** — `START_OF_SHIFT`: `DRAW_CARDS`, Draw `1` card at the start of your shift)
9. **Targeting Configuration:** `targetFilter: 'NONE'`, `requiresManualTarget: false`
10. **Complete Proposed Printed Rules Text:** `"Equipment Audit: Draw 1 extra card at the start of your shift while active on the floor."`
11. **Intended Gameplay Role:** Card-advantage engine that fuels spell-heavy and combo decks once deployed to the floor.
12. **Intended Deck Archetype:** `BOOKING` ("CHAOS") Tempo / Spell Control.
13. **Why This Card Belongs in the Collection:** Card draw in the current collection is very limited (`NOLAN RYAN` is the only imported draw card). Sloane gives control and combo builders a repeatable card-draw Supervisor at `3/5` stats that can still be answered by `Spotify Take over` (`3` damage) + a `2`-damage ping.
14. **Potential Balance Risks:** If left unanswered for 3+ shifts, generates massive hand advantage; `5` Health keeps her within two-hit removal range.
15. **Engine Support Status:** **Fully Supported** by existing engine (`CANONICAL_ABILITY_CATALOG['ABILITY_CLIPBOARD_AUDIT']`). Zero HOLD dependencies.

---

#### Card #5 (`bw-s1-005`) — **Director Zeke "The Void" Sterling**
1. **Proposed Card Name:** Director Zeke "The Void" Sterling
2. **Card Type:** `CHARACTER` (Rarity: `SUPERVISOR`)
3. **Department / Faction:** `CHAOS` (UI Label: `"1/1"`)
4. **Classification / Subtype:** `SUPERVISOR` (`isSupervisor: true`, `isWorkStudy: false`)
5. **Shift Cost:** `7`
6. **Attack:** `5`
7. **Health:** `6`
8. **Proposed Ability:** `ABILITY_OVERLOAD_CIRCUIT` (**Lost the Key** — `ON_PLAY`: `DAMAGE_ALL_ENEMIES`, Deals `1` damage to all enemy characters) + Keyword: `Rush`
9. **Targeting Configuration:** `targetFilter: 'ALL_ENEMY_CHARACTERS'`, `requiresManualTarget: false`
10. **Complete Proposed Printed Rules Text:** `"Rush. Lost the Key: When played, deals 1 damage to all enemy characters."`
11. **Intended Gameplay Role:** Late-game sweeping Supervisor that softens the enemy board immediately on play (`ON_PLAY`) before deploying as a heavy `5/6` threat.
12. **Intended Deck Archetype:** `CHAOS` ("1/1") Big Ramp / Board-Control Midrange.
13. **Why This Card Belongs in the Collection:** Gives the `CHAOS` ("1/1") faction its own flagship Supervisor and rewards players who survive to Shift 7 against wide token/Work Study boards.
14. **Potential Balance Risks:** One-sided 1-damage AoE on `ON_PLAY` plus a `5/6` body is strong at Cost 7, balanced by the 1-turn Booking Queue delay before the `5/6` body reaches the active floor.
15. **Engine Support Status:** **Fully Supported** by existing engine (`CANONICAL_ABILITY_CATALOG['ABILITY_OVERLOAD_CIRCUIT']` + `Rush`). Zero HOLD dependencies.

---

### SECTION B: CHARACTERS — WORK STUDY & FACULTY (Cards #6 – #19)

#### Card #6 (`bw-s1-006`) — **Lobby Check-In Monitor**
1. **Proposed Card Name:** Lobby Check-In Monitor
2. **Card Type:** `CHARACTER` (Rarity: `COMMON`)
3. **Department / Faction:** `ADMIN` (UI Label: `"Tech"`)
4. **Classification / Subtype:** `WORK_STUDY` (`isWorkStudy: true`)
5. **Shift Cost:** `1`
6. **Attack:** `1`
7. **Health:** `3`
8. **Proposed Ability:** `ABILITY_DIVINE_LANYARD` (**Successful scan** — `PASSIVE_AURA`: `APPLY_BUFFER`, Grants `+1` Health buffer on play and blocks the first incoming damage) + Keyword: `Front Desk Guard`
9. **Targeting Configuration:** `targetFilter: 'SELF'`, `requiresManualTarget: false`
10. **Complete Proposed Printed Rules Text:** `"Front Desk Guard. Successful scan: Enters with a +1 Health buffer and blocks the first incoming damage."`
11. **Intended Gameplay Role:** Turn-1 defensive speedbump that absorbs two hits against aggressive 1-drops (`ALI FRONT`).
12. **Intended Deck Archetype:** `ADMIN` Defensive Control / Any Midrange Deck needing early protection.
13. **Why This Card Belongs in the Collection:** Directly solves the Turn-1 `ALI FRONT` (`3/4`) problem without modifying `ALI FRONT`: a 1-cost `1/3` `Front Desk Guard` with `Successful scan` forces `ALI FRONT` to spend its first attack popping the Lanyard shield before dealing real damage.
14. **Potential Balance Risks:** Low `1` Attack prevents it from being an offensive threat while excelling purely as an early shield.
15. **Engine Support Status:** **Fully Supported** by existing engine (`CANONICAL_ABILITY_CATALOG['ABILITY_DIVINE_LANYARD']` + `Front Desk Guard`). Zero HOLD dependencies.

---

#### Card #7 (`bw-s1-007`) — **Double-Shift Trainee**
1. **Proposed Card Name:** Double-Shift Trainee
2. **Card Type:** `CHARACTER` (Rarity: `COMMON`)
3. **Department / Faction:** `TECH` (UI Label: `"Student"`)
4. **Classification / Subtype:** `WORK_STUDY` (`isWorkStudy: true`)
5. **Shift Cost:** `1`
6. **Attack:** `1`
7. **Health:** `1`
8. **Proposed Ability:** `ABILITY_INTERN_SURGE` (**Shadowing** — `ON_PLAY`: `SUMMON_TOKEN`, Summons a `1/1` Work Study Intern to the Booking Queue)
9. **Targeting Configuration:** `targetFilter: 'NONE'`, `requiresManualTarget: false`
10. **Complete Proposed Printed Rules Text:** `"Shadowing: When played, summons a 1/1 Work Study Intern to your Booking Queue."`
11. **Intended Gameplay Role:** Two `1/1` Work Study bodies in a single 1-Shift card for wide-board synergy (`Work BFF`, `Pay day`, `Timmy Run`).
12. **Intended Deck Archetype:** `TECH` ("Student") Token Swarm.
13. **Why This Card Belongs in the Collection:** Enables wide Work Study boards on Turn 1 (occupying 2 of the 4 Booking Queue slots) to synergize with `Avery Chen` (`+1/+1` to all Work Study) and `ANIME LIGHT METER` (`+2/+2` to a Work Study).
14. **Potential Balance Risks:** Vulnerable to 1-damage AoE (`Lost the Key`), creating healthy rock-paper-scissors counterplay between Swarm and Control.
15. **Engine Support Status:** **Fully Supported** by existing engine (`CANONICAL_ABILITY_CATALOG['ABILITY_INTERN_SURGE']`). Zero HOLD dependencies.

---

#### Card #8 (`bw-s1-008`) — **Overnight Return Clerk**
1. **Proposed Card Name:** Overnight Return Clerk
2. **Card Type:** `CHARACTER` (Rarity: `COMMON`)
3. **Department / Faction:** `FACILITIES` (UI Label: `"Anti Workstudy"`)
4. **Classification / Subtype:** `WORK_STUDY` (`isWorkStudy: true`)
5. **Shift Cost:** `2`
6. **Attack:** `2`
7. **Health:** `2`
8. **Proposed Ability:** `ABILITY_CABLE_TANGLE` (**Untidy Return** — `ON_PLAY`: `DEBUFF_TARGET_ATTACK`, Reduces a target enemy character's Attack by `2` this shift)
9. **Targeting Configuration:** `targetFilter: 'ANY_ENEMY_CHARACTER'`, `requiresManualTarget: true`
10. **Complete Proposed Printed Rules Text:** `"Untidy Return: When played, reduces a target enemy character's Attack by 2 this shift."`
11. **Intended Gameplay Role:** Early tempo disruptor that neutralizes an enemy attacker's damage output for a turn while queueing a `2/2` body.
12. **Intended Deck Archetype:** `FACILITIES` Tempo / Midrange Trade Deck.
13. **Why This Card Belongs in the Collection:** Allows a player on Shift 2 to reduce an enemy `3/4` (`ALI FRONT` or `CARRARA FRONT`) to `1/4` for the turn so existing friendly characters can make favorable trades on the floor.
14. **Potential Balance Risks:** Because `ON_PLAY` fires when played from hand, the `-2` Attack debuff applies on the player's current turn (excellent for trading into the debuffed enemy on the floor).
15. **Engine Support Status:** **Fully Supported** by existing engine (`CANONICAL_ABILITY_CATALOG['ABILITY_CABLE_TANGLE']`). Zero HOLD dependencies.

---

#### Card #9 (`bw-s1-009`) — **Boom Pole Accompanist**
1. **Proposed Card Name:** Boom Pole Accompanist
2. **Card Type:** `CHARACTER` (Rarity: `COMMON`)
3. **Department / Faction:** `TECH` (UI Label: `"Student"`)
4. **Classification / Subtype:** `WORK_STUDY` (`isWorkStudy: true`)
5. **Shift Cost:** `2`
6. **Attack:** `2`
7. **Health:** `2`
8. **Proposed Ability:** `ABILITY_ACTING_STUDENT` (**Acting student** — `ON_PLAY`: `MODIFY_TARGET_STATS`, Give a friendly Work Study card `+1/+2` permanently)
9. **Targeting Configuration:** `targetFilter: 'FRIENDLY_WORK_STUDY'`, `requiresManualTarget: true`
10. **Complete Proposed Printed Rules Text:** `"Acting student: When played, give a friendly Work Study character on the floor +1/+2 permanently."`
11. **Intended Gameplay Role:** High-value 2-drop support character that buffs a Turn-1 Work Study character while queuing a `2/2`.
12. **Intended Deck Archetype:** `TECH` ("Student") Work Study Tempo.
13. **Why This Card Belongs in the Collection:** Makes `DIANA` (`1/2`) or `Double-Shift Trainee` (`1/1`) viable Turn-1 plays by upgrading them into `2/4` or `2/3` fighters on Turn 2.
14. **Potential Balance Risks:** If used on `ALI FRONT` (`3/4`), creates a `4/6` on Turn 2; counterable by `BOOKING CENTER BABY FRONT` (`1`-Shift Silence) or `Shift Exchange`.
15. **Engine Support Status:** **Fully Supported** by existing engine (`CANONICAL_ABILITY_CATALOG['ABILITY_ACTING_STUDENT']`). Zero HOLD dependencies.

---

#### Card #10 (`bw-s1-010`) — **Cage Barcode Scanner**
1. **Proposed Card Name:** Cage Barcode Scanner
2. **Card Type:** `CHARACTER` (Rarity: `COMMON`)
3. **Department / Faction:** `ADMIN` (UI Label: `"Tech"`)
4. **Classification / Subtype:** `WORK_STUDY` (`isWorkStudy: true`)
5. **Shift Cost:** `2`
6. **Attack:** `2`
7. **Health:** `3`
8. **Proposed Ability:** `ABILITY_EXPRESS_CHECKOUT` (**Express Checkout** — `ON_DEPLOY`: `DRAW_CARDS`, Draw `1` card when this character deploys from the Queue)
9. **Targeting Configuration:** `targetFilter: 'NONE'`, `requiresManualTarget: false`
10. **Complete Proposed Printed Rules Text:** `"Express Checkout: Draw 1 card when this character deploys from the Booking Queue."`
11. **Intended Gameplay Role:** Early curve smoother and cantrip body.
12. **Intended Deck Archetype:** `ADMIN` Midrange / Control / Any consistent curve deck.
13. **Why This Card Belongs in the Collection:** Currently the only character with `Express Checkout` in the imported set is 5-cost `NOLAN RYAN` (`4/3`). A 2-cost `2/3` cantrip character is a staple CCG building block that smooths draws for every archetype.
14. **Potential Balance Risks:** `2/3` + draw 1 on deploy is strong at 2 Shift, balanced by the 1-turn delay in the Booking Queue before the card is drawn.
15. **Engine Support Status:** **Fully Supported** by existing engine (`CANONICAL_ABILITY_CATALOG['ABILITY_EXPRESS_CHECKOUT']`). Zero HOLD dependencies.

---

#### Card #11 (`bw-s1-011`) — **Waitlist Scalper**
1. **Proposed Card Name:** Waitlist Scalper
2. **Card Type:** `CHARACTER` (Rarity: `UNCOMMON`)
3. **Department / Faction:** `BOOKING` (UI Label: `"CHAOS"`)
4. **Classification / Subtype:** `WORK_STUDY` (`isWorkStudy: true`)
5. **Shift Cost:** `2`
6. **Attack:** `3`
7. **Health:** `1`
8. **Proposed Ability:** `ABILITY_CABLE_WHIP` (**Late Return** — `ON_ATTACK`: `DAMAGE_TARGET`, Deals `1` damage to the enemy Player Health when attacking) + Keyword: `Infiltration`
9. **Targeting Configuration:** `targetFilter: 'ENEMY_SUPERVISOR'`, `requiresManualTarget: false`
10. **Complete Proposed Printed Rules Text:** `"Infiltration. Late Return: Deals 1 damage to the enemy Player Health whenever this character attacks."`
11. **Intended Gameplay Role:** Fragile glass-cannon burn attacker that bypasses `Front Desk Guard` via `Infiltration`.
12. **Intended Deck Archetype:** `BOOKING` ("CHAOS") Aggressive Face / Infiltration Burn.
13. **Why This Card Belongs in the Collection:** Showcases the `Infiltration` keyword and `Late Return` trigger on an aggressive 2-drop (`4` total damage to enemy Player Health when attacking face), while dying to any 1-damage ping (`Lost the Key`, `Tangled Sandbag`).
14. **Potential Balance Risks:** `1` Health ensures it is easily answered by any AoE or single combat trade.
15. **Engine Support Status:** **Fully Supported** by existing engine (`CANONICAL_ABILITY_CATALOG['ABILITY_CABLE_WHIP']` + `Infiltration`). Zero HOLD dependencies.

---

#### Card #12 (`bw-s1-012`) — **Switchboard Triage Tech**
1. **Proposed Card Name:** Switchboard Triage Tech
2. **Card Type:** `CHARACTER` (Rarity: `COMMON`)
3. **Department / Faction:** `ADMIN` (UI Label: `"Tech"`)
4. **Classification / Subtype:** `WORK_STUDY` (`isWorkStudy: true`)
5. **Shift Cost:** `3`
6. **Attack:** `2`
7. **Health:** `4`
8. **Proposed Ability:** `ABILITY_GAFFER_PATCH` (**Booked Out** — `ON_PLAY`: `RESTORE_STAMINA`, Restores `3` Health to a friendly character) + Keyword: `Front Desk Guard`
9. **Targeting Configuration:** `targetFilter: 'ANY_FRIENDLY_CHARACTER'`, `requiresManualTarget: true`
10. **Complete Proposed Printed Rules Text:** `"Front Desk Guard. Booked Out: When played, restores 3 Health to a target friendly character."`
11. **Intended Gameplay Role:** Mid-curve field medic and defensive guard.
12. **Intended Deck Archetype:** `ADMIN` Midrange / Value Control.
13. **Why This Card Belongs in the Collection:** While `TOBY FRONT`, `ELIZA FRONT`, and `JAMES FRONT` are all 3-cost `3/4` vanilla characters, Switchboard Triage Tech trades `1` Attack for `Front Desk Guard` and an immediate 3-Health heal on an active friendly fighter.
14. **Potential Balance Risks:** None; requires a damaged friendly character on the floor to extract full value.
15. **Engine Support Status:** **Fully Supported** by existing engine (`CANONICAL_ABILITY_CATALOG['ABILITY_GAFFER_PATCH']` + `Front Desk Guard`). Zero HOLD dependencies.

---

#### Card #13 (`bw-s1-013`) — **Overdue Gear Collector**
1. **Proposed Card Name:** Overdue Gear Collector
2. **Card Type:** `CHARACTER` (Rarity: `UNCOMMON`)
3. **Department / Faction:** `FACILITIES` (UI Label: `"Anti Workstudy"`)
4. **Classification / Subtype:** `WORK_STUDY` (`isWorkStudy: true`)
5. **Shift Cost:** `3`
6. **Attack:** `3`
7. **Health:** `3`
8. **Proposed Ability:** `ABILITY_RED_TAPE` (**No Renewal** — `ON_ATTACK`: `DEBUFF_TARGET_ATTACK`, Reduces the defending character's Attack by `1` when attacking)
9. **Targeting Configuration:** `targetFilter: 'ANY_ENEMY_CHARACTER'`, `requiresManualTarget: false`
10. **Complete Proposed Printed Rules Text:** `"No Renewal: Whenever this character attacks an enemy character, reduce that defender's Attack by 1 this shift before damage is dealt."`
11. **Intended Gameplay Role:** Board-trading specialist that takes `1` less retaliation damage whenever it initiates combat.
12. **Intended Deck Archetype:** `FACILITIES` Board-Control Midrange.
13. **Why This Card Belongs in the Collection:** In `combat.ts:108-127`, `ON_ATTACK` abilities resolve **before** combat damage is calculated. That means a `3/3` with `No Renewal` can attack into an imported 3-cost `3/4` (`TOBY`/`ELIZA`/`JAMES`), reduce it to `2/4`, survive at `3/1`, and set it up for a 1-damage ping!
14. **Potential Balance Risks:** Only triggers when attacking (does not reduce damage when being attacked on the opponent's turn).
15. **Engine Support Status:** **Fully Supported** by existing engine (`CANONICAL_ABILITY_CATALOG['ABILITY_RED_TAPE']`). Zero HOLD dependencies.

---

#### Card #14 (`bw-s1-014`) — **Ghost-Shift Sub**
1. **Proposed Card Name:** Ghost-Shift Sub
2. **Card Type:** `CHARACTER` (Rarity: `UNCOMMON`)
3. **Department / Faction:** `CHAOS` (UI Label: `"1/1"`)
4. **Classification / Subtype:** `WORK_STUDY` (`isWorkStudy: true`)
5. **Shift Cost:** `3`
6. **Attack:** `3`
7. **Health:** `2`
8. **Proposed Ability:** `ABILITY_FAST_TRACK` (**Fast Track** — `ON_PLAY`: `GAIN_TEMP_SHIFT`, Gain `1` temporary Shift point this turn) + Keyword: `Infiltration`
9. **Targeting Configuration:** `targetFilter: 'NONE'`, `requiresManualTarget: false`
10. **Complete Proposed Printed Rules Text:** `"Infiltration. Fast Track: When played, gain 1 temporary Shift point this turn."`
11. **Intended Gameplay Role:** Tempo rebate body (costs 3 Shift, refunds 1 Shift immediately on play for an effective net cost of 2 Shift on Turn 3+).
12. **Intended Deck Archetype:** `CHAOS` / `BOOKING` Tempo & Multi-Card Turn Combo.
13. **Why This Card Belongs in the Collection:** Enables multi-spell turns on Shift 3 or Shift 4 (e.g., play Ghost-Shift Sub at 3 Shift, refund 1 Shift, and cast 1-Shift `BOOKING CENTER BABY FRONT`) without touching the frozen HOLD E-28 queue-bypass mechanic.
14. **Potential Balance Risks:** Net 2-Shift for a `3/2` `Infiltration` character that requires 3 available Shift upfront is well balanced.
15. **Engine Support Status:** **Fully Supported** by existing engine (`CANONICAL_ABILITY_CATALOG['ABILITY_FAST_TRACK']` + `Infiltration`). Zero HOLD dependencies (uses `ABILITY_FAST_TRACK`'s canonical `+1` temp Shift effect, not `fastTrackIds`).

---

#### Card #15 (`bw-s1-015`) — **Prof. Julian Vance, Acoustic Inspector**
1. **Proposed Card Name:** Prof. Julian Vance, Acoustic Inspector
2. **Card Type:** `CHARACTER` (Rarity: `UNCOMMON`)
3. **Department / Faction:** `FACILITIES` (UI Label: `"Anti Workstudy"`)
4. **Classification / Subtype:** `FACULTY` (`subtype: 'FACULTY'`, `isWorkStudy: false`, Keyword: `Tenured Immunity`)
5. **Shift Cost:** `4`
6. **Attack:** `3`
7. **Health:** `4`
8. **Proposed Ability:** `ABILITY_GRADUATING` (**Graduating** — `ON_PLAY`: `MODIFY_TARGET_STATS`, Give a target character `-1/-1` permanently)
9. **Targeting Configuration:** `targetFilter: 'ANY_CHARACTER'`, `requiresManualTarget: true`
10. **Complete Proposed Printed Rules Text:** `"Tenured Immunity. Graduating: When played, give a target character -1/-1 permanently."`
11. **Intended Gameplay Role:** Mid-game faculty debuffer that permanently shrinks an enemy threat (or finishes off a 1-Health enemy character).
12. **Intended Deck Archetype:** `FACILITIES` ("Anti Workstudy") Control / Midrange.
13. **Why This Card Belongs in the Collection:** Introduces the `FACULTY` subtype (`isWorkStudy: false`) and the `Graduating` (`-1/-1`) ability on a solid 4-cost `3/4` body. Permanently shrinks 3-cost `3/4` Work Study characters down to `2/3` or clocks out 1-Health threats like `Waitlist Scalper`.
14. **Potential Balance Risks:** Cannot be targeted by `Helping Hand` or `Acting student` because he is `FACULTY` (`isWorkStudy: false`), preserving clear faction flavor.
15. **Engine Support Status:** **Fully Supported** by existing engine (`CANONICAL_ABILITY_CATALOG['ABILITY_GRADUATING']`). Zero HOLD dependencies.

---

#### Card #16 (`bw-s1-016`) — **greenroom Barista Intern**
1. **Proposed Card Name:** Greenroom Barista Intern
2. **Card Type:** `CHARACTER` (Rarity: `UNCOMMON`)
3. **Department / Faction:** `BOOKING` (UI Label: `"CHAOS"`)
4. **Classification / Subtype:** `WORK_STUDY` (`isWorkStudy: true`)
5. **Shift Cost:** `4`
6. **Attack:** `3`
7. **Health:** `4`
8. **Proposed Ability:** `ABILITY_MORALE_BOOST` (**Pay day** — `ON_PLAY`: `BUFF_ALL_FRIENDLY_ATTACK`, Grants `+1` Attack to all friendly characters this shift)
9. **Targeting Configuration:** `targetFilter: 'ALL_FRIENDLY_CHARACTERS'`, `requiresManualTarget: false`
10. **Complete Proposed Printed Rules Text:** `"Pay day: When played, grants +1 Attack to all active friendly characters this shift."`
11. **Intended Gameplay Role:** Mid-game burst catalyst that boosts active floor attackers by `+1` Attack immediately on the turn she is played.
12. **Intended Deck Archetype:** `BOOKING` / `TECH` Aggressive Midrange & Token Burst.
13. **Why This Card Belongs in the Collection:** Because `ON_PLAY` fires immediately when played from hand, playing Greenroom Barista Intern gives every active friendly character on the floor `+1` Attack for their immediate attacks that turn while queuing a `3/4` for the next turn.
14. **Potential Balance Risks:** Temporary buff expires cleanly at `END_OF_SHIFT` (`turn_manager.ts:436-441`).
15. **Engine Support Status:** **Fully Supported** by existing engine (`CANONICAL_ABILITY_CATALOG['ABILITY_MORALE_BOOST']`). Zero HOLD dependencies.

---

#### Card #17 (`bw-s1-017`) — **Server Rack Custodian**
1. **Proposed Card Name:** Server Rack Custodian
2. **Card Type:** `CHARACTER` (Rarity: `UNCOMMON`)
3. **Department / Faction:** `ADMIN` (UI Label: `"Tech"`)
4. **Classification / Subtype:** `WORK_STUDY` (`isWorkStudy: true`)
5. **Shift Cost:** `5`
6. **Attack:** `3`
7. **Health:** `6`
8. **Proposed Ability:** `ABILITY_FIRST_AID_KIT` (**First Aid Kit** — `ON_PLAY`: `RESTORE_STAMINA`, Restores `3` Health to your Player Health) + Keyword: `Front Desk Guard`
9. **Targeting Configuration:** `targetFilter: 'FRIENDLY_SUPERVISOR'`, `requiresManualTarget: false`
10. **Complete Proposed Printed Rules Text:** `"Front Desk Guard. First Aid Kit: When played, restores 3 Health to your Player Health."`
11. **Intended Gameplay Role:** Mid-to-late-game stabilizer that heals Player Health by `3` immediately and deploys a high-Health `3/6` `Front Desk Guard`.
12. **Intended Deck Archetype:** `ADMIN` Control / Anti-Burn Stabilization.
13. **Why This Card Belongs in the Collection:** Gives control decks a reliable Shift-5 recovery milestone against early `Infiltration` / `ALI FRONT` aggression, replacing the old vanilla `Heavy Duty Grip` with an interactive stabilizer.
14. **Potential Balance Risks:** None; Player Health is capped at `maxHealth` (`30`) in `abilities.ts:806`.
15. **Engine Support Status:** **Fully Supported** by existing engine (`CANONICAL_ABILITY_CATALOG['ABILITY_FIRST_AID_KIT']` + `Front Desk Guard`). Zero HOLD dependencies.

---

#### Card #18 (`bw-s1-018`) — **Prof. Arthur Pendelton, Safety Marshal**
1. **Proposed Card Name:** Prof. Arthur Pendelton, Safety Marshal
2. **Card Type:** `CHARACTER` (Rarity: `RARE`)
3. **Department / Faction:** `CHAOS` (UI Label: `"1/1"`)
4. **Classification / Subtype:** `FACULTY` (`subtype: 'FACULTY'`, `isWorkStudy: false`, Keyword: `Tenured Immunity`)
5. **Shift Cost:** `7`
6. **Attack:** `5`
7. **Health:** `6`
8. **Proposed Ability:** `ABILITY_FEEDBACK_SPIKE` (**Spotify Take over** — `ON_PLAY`: `DAMAGE_TARGET`, Deals `3` damage to a target character)
9. **Targeting Configuration:** `targetFilter: 'ANY_CHARACTER'`, `requiresManualTarget: true`
10. **Complete Proposed Printed Rules Text:** `"Tenured Immunity. Spotify Take over: When played, deals 3 damage to a target character."`
11. **Intended Gameplay Role:** Heavy 7-Shift tempo swing character that eliminates a 3-Health enemy immediately on play while queueing a `5/6` Faculty threat.
12. **Intended Deck Archetype:** `CHAOS` / `FACILITIES` Late-Game Control & Midrange.
13. **Why This Card Belongs in the Collection:** The current collection has zero 7-Shift cards (`0` in imported, `0` in legacy Official). Prof. Pendelton fills the 7-Shift curve gap with an immediate 3-damage removal battlecry attached to a `5/6` body.
14. **Potential Balance Risks:** If no characters are on the floor, the `ON_PLAY` target resolves safely with no target; strong 2-for-1 value at 7 Shift.
15. **Engine Support Status:** **Fully Supported** by existing engine (`CANONICAL_ABILITY_CATALOG['ABILITY_FEEDBACK_SPIKE']`). Zero HOLD dependencies.

---

#### Card #19 (`bw-s1-019`) — **Prof. Helena Thorne, Archival Sovereign**
1. **Proposed Card Name:** Prof. Helena Thorne, Archival Sovereign
2. **Card Type:** `CHARACTER` (Rarity: `RARE`)
3. **Department / Faction:** `CHAOS` (UI Label: `"1/1"`)
4. **Classification / Subtype:** `FACULTY` (`subtype: 'FACULTY'`, `isWorkStudy: false`, Keywords: `Tenured Immunity, Front Desk Guard`)
5. **Shift Cost:** `8`
6. **Attack:** `6`
7. **Health:** `8`
8. **Proposed Ability:** `ABILITY_EMERGENCY_STASH` (**Timmy Run** — `ON_PLAY`: `APPLY_BUFFER`, Grants `+2` Health buffer to all friendly characters) + Keyword: `Front Desk Guard`
9. **Targeting Configuration:** `targetFilter: 'ALL_FRIENDLY_CHARACTERS'`, `requiresManualTarget: false`
10. **Complete Proposed Printed Rules Text:** `"Tenured Immunity. Front Desk Guard. Timmy Run: When played, grants a +2 Health buffer to all active friendly characters."`
11. **Intended Gameplay Role:** 8-Shift late-game defensive juggernaut that shields the entire active friendly team by `+2` Health buffer while entering as a `6/8` `Front Desk Guard`.
12. **Intended Deck Archetype:** `CHAOS` / `ADMIN` Ramp & Late-Game Fortress.
13. **Why This Card Belongs in the Collection:** Fills the empty 8-Shift slot (bridging Cost 6–7 to Cost 10 `UNDEAD SPENCER FRONT`) with a true defensive finisher that actually impacts the board on the turn it is played.
14. **Potential Balance Risks:** High cost (8 Shift) prevents early snowballing while rewarding late-game survival.
15. **Engine Support Status:** **Fully Supported** by existing engine (`CANONICAL_ABILITY_CATALOG['ABILITY_EMERGENCY_STASH']` + `Front Desk Guard`). Zero HOLD dependencies.

---

### SECTION C: EQUIPMENT (Cards #20 – #25)
*The 19 playable imported cards contain only 1 Equipment card (`GRIFF FRONT` at Cost 4). These 6 Equipment cards provide early, mid, and utility attachments across all 5 departments.*

#### Card #20 (`bw-s1-020`) — **Laminated Pass Holder**
1. **Proposed Card Name:** Laminated Pass Holder
2. **Card Type:** `EQUIPMENT` (Rarity: `COMMON`)
3. **Department / Faction:** `ADMIN` (UI Label: `"Tech"`)
4. **Classification / Subtype:** `NONE` (`isWorkStudy: false`)
5. **Shift Cost:** `1`
6. **Attack (Bonus):** `+0`
7. **Health (Bonus):** `+1`
8. **Proposed Ability:** `ABILITY_DIVINE_LANYARD` (**Successful scan** — `PASSIVE_AURA`: `APPLY_BUFFER`, Blocks the first incoming damage via `hasLanyardProtection: true`)
9. **Targeting Configuration:** Equipment Attachment: `ANY_FRIENDLY_CHARACTER` (`requiresManualTarget: true`)
10. **Complete Proposed Printed Rules Text:** `"Attach to an active friendly character (+0/+1). Successful scan: Blocks the first incoming damage dealt to the equipped character."`
11. **Intended Gameplay Role:** Cheap 1-Shift protective badge that grants `+0/+1` and a 1-hit damage shield (`hasLanyardProtection`) to a key character on the floor.
12. **Intended Deck Archetype:** `ADMIN` Equipment Control / Supervisor Protection.
13. **Why This Card Belongs in the Collection:** Gives players an affordable 1-Shift way to protect high-priority floor engines (`Sloane Mercer`, `Overdue Gear Collector`, `Waitlist Scalper`) without paying 4 Shift for `GRIFF FRONT`.
14. **Potential Balance Risks:** Stripped cleanly by `Gear Return` (`ABILITY_CONFISCATE_GEAR`) or `Pin Access Removed` (`ABILITY_ROOT_CAUSE_ANALYSIS`).
15. **Engine Support Status:** **Fully Supported** by existing engine (`actions.ts:276-346` + `CANONICAL_ABILITY_CATALOG['ABILITY_DIVINE_LANYARD']`). Zero HOLD dependencies.

---

#### Card #21 (`bw-s1-021`) — **Coiled XLR Boom Lead**
1. **Proposed Card Name:** Coiled XLR Boom Lead
2. **Card Type:** `EQUIPMENT` (Rarity: `COMMON`)
3. **Department / Faction:** `TECH` (UI Label: `"Student"`)
4. **Classification / Subtype:** `NONE` (`isWorkStudy: false`)
5. **Shift Cost:** `2`
6. **Attack (Bonus):** `+2`
7. **Health (Bonus):** `+0`
8. **Proposed Ability:** `ABILITY_CABLE_WHIP` (**Late Return** — `ON_ATTACK`: `DAMAGE_TARGET`, Deals `1` damage to the enemy Player Health when attacking)
9. **Targeting Configuration:** Equipment Attachment: `ANY_FRIENDLY_CHARACTER` (`requiresManualTarget: true`)
10. **Complete Proposed Printed Rules Text:** `"Attach to an active friendly character (+2/+0). Late Return: Deals 1 damage to the enemy Player Health whenever this character attacks."` *(Note: Equipment grants `+2/+0` and resolves `ON_PLAY` / stat modifiers immediately).*
11. **Intended Gameplay Role:** Aggressive 2-Shift weapon attachment for floor characters ready to attack.
12. **Intended Deck Archetype:** `TECH` / `BOOKING` Aggressive Tempo.
13. **Why This Card Belongs in the Collection:** Provides a clean 2-Shift offensive equipment upgrade (`+2/+0`) that turns small 1-cost Work Study units (`DIANA`, `1/1` Intern tokens) into `3`-Attack threats.
14. **Potential Balance Risks:** Note that in `actions.ts:311-334`, Equipment abilities fire if `trigger === 'ON_PLAY' || trigger === 'PASSIVE_AURA'`, whereas `ON_ATTACK` on `equippedItems` is not iterated in `combat.ts:108-127` unless copied to `targetHost.abilities`. **To ensure 100% existing engine execution without engine edits**, we pair `+2/+0` with `ABILITY_RABBIT_IN_A_HAT` (`ON_PLAY`: Draw 1 card) or `ABILITY_MORALE_BOOST`! Let's use **`ABILITY_RABBIT_IN_A_HAT` (`Rabbit in a hat` — `ON_PLAY`: Draw 1 card)** on Card #21 so its ability fires 100% reliably in `actions.ts:314` right now!

*(Updated Specification for Card #21 to guarantee 100% verified `ON_PLAY` execution in `actions.ts:314`):*
- **8. Proposed Ability:** `ABILITY_RABBIT_IN_A_HAT` (**Rabbit in a hat** — `ON_PLAY`: `DRAW_CARDS`, Draw `1` card when equipped)
- **9. Targeting Configuration:** Equipment Attachment: `ANY_FRIENDLY_CHARACTER` (`requiresManualTarget: true`); Ability `targetFilter: 'NONE'`
- **10. Complete Proposed Printed Rules Text:** `"Attach to an active friendly character (+2/+0). Rabbit in a hat: Draw 1 card when equipped."`
- **15. Engine Support Status:** **Fully Supported** by existing engine (`actions.ts:314` executes `ON_PLAY` abilities on `EQUIPMENT` immediately upon attachment). Zero HOLD dependencies.

---

#### Card #22 (`bw-s1-022`) — **Ergonomic Utility Harness**
1. **Proposed Card Name:** Ergonomic Utility Harness
2. **Card Type:** `EQUIPMENT` (Rarity: `COMMON`)
3. **Department / Faction:** `FACILITIES` (UI Label: `"Anti Workstudy"`)
4. **Classification / Subtype:** `NONE` (`isWorkStudy: false`)
5. **Shift Cost:** `2`
6. **Attack (Bonus):** `+1`
7. **Health (Bonus):** `+2`
8. **Proposed Ability:** Keyword: `Front Desk Guard` (No triggered ability; grants `+1/+2` and `Front Desk Guard` via `combat.ts:555-558`)
9. **Targeting Configuration:** Equipment Attachment: `ANY_FRIENDLY_CHARACTER` (`requiresManualTarget: true`)
10. **Complete Proposed Printed Rules Text:** `"Attach to an active friendly character (+1/+2). Grants the equipped character Front Desk Guard."`
11. **Intended Gameplay Role:** Turns any high-Health friendly character (`TOBY FRONT`, `CARRARA FRONT`, `DRE FRONT`) into a `Front Desk Guard` defender with `+1/+2`.
12. **Intended Deck Archetype:** `FACILITIES` / `ADMIN` Midrange Defense.
13. **Why This Card Belongs in the Collection:** `combat.ts:555-558` specifically supports `eq.isFrontDeskGuard` on attached equipment and strips it cleanly when the equipment is destroyed (`abilities.ts:914-939`). Having a 2-Shift `+1/+2` `Front Desk Guard` harness lets any deck convert its vanilla Work Study characters into blockers.
14. **Potential Balance Risks:** Directly answered by `Gear Return` (`ABILITY_CONFISCATE_GEAR`).
15. **Engine Support Status:** **Fully Supported** by existing engine (`actions.ts:294-310` & `combat.ts:555-558`). Zero HOLD dependencies.

---

#### Card #23 (`bw-s1-023`) — **Calibration Signal Generator**
1. **Proposed Card Name:** Calibration Signal Generator
2. **Card Type:** `EQUIPMENT` (Rarity: `UNCOMMON`)
3. **Department / Faction:** `ADMIN` (UI Label: `"Tech"`)
4. **Classification / Subtype:** `NONE` (`isWorkStudy: false`)
5. **Shift Cost:** `3`
6. **Attack (Bonus):** `+1`
7. **Health (Bonus):** `+3`
8. **Proposed Ability:** `ABILITY_BENCH_TEST` (**Clear Checkout** — `END_OF_SHIFT`: `RESTORE_STAMINA`, Restores `1` Health to all friendly characters at the end of your shift)
9. **Targeting Configuration:** Equipment Attachment: `ANY_FRIENDLY_CHARACTER` (`requiresManualTarget: true`); Ability `targetFilter: 'ALL_FRIENDLY_CHARACTERS'`
10. **Complete Proposed Printed Rules Text:** `"Attach to an active friendly character (+1/+3). Clear Checkout: Restores 1 Health to all friendly characters at the end of your shift."`
11. **Intended Gameplay Role:** Mid-cost durability attachment that turns its host into a team-wide end-of-shift regeneration beacon.
12. **Intended Deck Archetype:** `ADMIN` Sustain & Equipment Midrange.
13. **Why This Card Belongs in the Collection:** `turn_manager.ts:363-387` explicitly iterates `char.equippedItems` during `END_OF_SHIFT` and executes any `END_OF_SHIFT` abilities on attached equipment! This card leverages that exact verified engine loop.
14. **Potential Balance Risks:** If the host character clocks out or `Gear Return` destroys the equipment, the `END_OF_SHIFT` healing stops immediately.
15. **Engine Support Status:** **Fully Supported** by existing engine (`turn_manager.ts:363-387`). Zero HOLD dependencies.

---

#### Card #24 (`bw-s1-024`) — **Master Override Keycard**
1. **Proposed Card Name:** Master Override Keycard
2. **Card Type:** `EQUIPMENT` (Rarity: `UNCOMMON`)
3. **Department / Faction:** `BOOKING` (UI Label: `"CHAOS"`)
4. **Classification / Subtype:** `NONE` (`isWorkStudy: false`)
5. **Shift Cost:** `3`
6. **Attack (Bonus):** `+2`
7. **Health (Bonus):** `+1`
8. **Proposed Ability:** `ABILITY_FAST_TRACK` (**Fast Track** — `ON_PLAY`: `GAIN_TEMP_SHIFT`, Gain `1` temporary Shift point this turn when equipped)
9. **Targeting Configuration:** Equipment Attachment: `ANY_FRIENDLY_CHARACTER` (`requiresManualTarget: true`); Ability `targetFilter: 'NONE'`
10. **Complete Proposed Printed Rules Text:** `"Attach to an active friendly character (+2/+1). Fast Track: When equipped, gain 1 temporary Shift point this turn."`
11. **Intended Gameplay Role:** Tempo attachment that costs 3 Shift, grants `+2/+1` immediately to an active attacker, and refunds `1` Shift on play.
12. **Intended Deck Archetype:** `BOOKING` ("CHAOS") Burst / Tempo Combo.
13. **Why This Card Belongs in the Collection:** Bridges equipment and spell-combo playstyles in `BOOKING`, rewarding players who keep an attacker alive on the floor.
14. **Potential Balance Risks:** Net 2-Shift for `+2/+1` (requires 3 Shift upfront and a host character on the floor).
15. **Engine Support Status:** **Fully Supported** by existing engine (`actions.ts:314` executes `ON_PLAY` on `EQUIPMENT`). Zero HOLD dependencies.

---

#### Card #25 (`bw-s1-025`) — **Stabilized Gimbal Rig**
1. **Proposed Card Name:** Stabilized Gimbal Rig
2. **Card Type:** `EQUIPMENT` (Rarity: `RARE`)
3. **Department / Faction:** `CHAOS` (UI Label: `"1/1"`)
4. **Classification / Subtype:** `NONE` (`isWorkStudy: false`)
5. **Shift Cost:** `4`
6. **Attack (Bonus):** `+3`
7. **Health (Bonus):** `+2`
8. **Proposed Ability:** `ABILITY_STAGE_HAZARD` (**Tangled Sandbag** — `END_OF_SHIFT`: `DAMAGE_TARGET`, Deals `1` damage to a random enemy character at the end of your shift)
9. **Targeting Configuration:** Equipment Attachment: `ANY_FRIENDLY_CHARACTER` (`requiresManualTarget: true`); Ability `targetFilter: 'RANDOM_ENEMY_CHARACTER'`
10. **Complete Proposed Printed Rules Text:** `"Attach to an active friendly character (+3/+2). Tangled Sandbag: Deals 1 damage to a random enemy character at the end of your shift."`
11. **Intended Gameplay Role:** High-impact offensive equipment counterpart to defensive 4-cost `GRIFF FRONT` (`+1/+5`).
12. **Intended Deck Archetype:** `CHAOS` / `TECH` Midrange Finisher.
13. **Why This Card Belongs in the Collection:** Contrasts with imported 4-cost `GRIFF FRONT` (`+1/+5` defensive guard) by offering an offensive 4-cost `+3/+2` rig that fires `1` damage at a random enemy at the end of every shift (`turn_manager.ts:363-387`).
14. **Potential Balance Risks:** High investment on a single character creates 2-for-1 risk against `Shift Exchange` or `Gear Return`.
15. **Engine Support Status:** **Fully Supported** by existing engine (`turn_manager.ts:363-387`). Zero HOLD dependencies.

---

### SECTION D: INCIDENTS / WEBCO SPELLS (Cards #26 – #32)
*The 19 playable imported cards contain only 3 Incidents (`BOOKING CENTER BABY FRONT` 1-cost Silence, `DOODLE FRONT` 3-cost HOLD Q1 heal, `ANIME LIGHT METER` 4-cost `+2/+2` Work Study buff). These 7 Incidents provide essential removal, equipment counterplay, AoE clear, combat tricks, and Shift ramp.*

#### Card #26 (`bw-s1-026`) — **Triple-Shot Espresso Run**
1. **Proposed Card Name:** Triple-Shot Espresso Run
2. **Card Type:** `INCIDENT` (Rarity: `COMMON`)
3. **Department / Faction:** `BOOKING` (UI Label: `"CHAOS"`)
4. **Classification / Subtype:** `NONE` (`isWorkStudy: false`)
5. **Shift Cost:** `1`
6. **Attack:** `0` (N/A)
7. **Health:** `0` (N/A)
8. **Proposed Ability:** `ABILITY_REDBULL_CHUG` (**Redbull Chug** — `ON_PLAY`: `MODIFY_TARGET_STATS`, Give a target character `+2` Attack and `-1` Health this shift)
9. **Targeting Configuration:** `targetFilter: 'ANY_CHARACTER'`, `requiresManualTarget: true`
10. **Complete Proposed Printed Rules Text:** `"Redbull Chug: Give a target character +2 Attack and -1 Health this shift."`
11. **Intended Gameplay Role:** Dual-purpose 1-Shift spell: either gives a friendly attacker `+2` Attack (at the cost of `1` Health) to trade up or push lethal, OR finishes off a 1-Health enemy character (`-1` Health clocks out a 1-Health character via `processClockOuts` in `abilities.ts:868`)!
12. **Intended Deck Archetype:** `BOOKING` ("CHAOS") Aggro / Tempo / Control Ping.
13. **Why This Card Belongs in the Collection:** One of the most versatile, skill-testing 1-Shift spells in the engine (`abilities.ts:843-870`), functioning as both a burst buff and a 1-Health finisher without touching HOLD Q6.
14. **Potential Balance Risks:** Temporary `+2` Attack / `-1` Health expires at `END_OF_SHIFT` if the character survives (`turn_manager.ts:436-441`).
15. **Engine Support Status:** **Fully Supported** by existing engine (`CANONICAL_ABILITY_CATALOG['ABILITY_REDBULL_CHUG']`). Zero HOLD dependencies.

---

#### Card #27 (`bw-s1-027`) — **Mandatory Gear Recall**
1. **Proposed Card Name:** Mandatory Gear Recall
2. **Card Type:** `INCIDENT` (Rarity: `UNCOMMON`)
3. **Department / Faction:** `FACILITIES` (UI Label: `"Anti Workstudy"`)
4. **Classification / Subtype:** `NONE` (`isWorkStudy: false`)
5. **Shift Cost:** `2`
6. **Attack:** `0` (N/A)
7. **Health:** `0` (N/A)
8. **Proposed Ability:** `ABILITY_CONFISCATE_GEAR` (**Gear Return** — `ON_PLAY`: `DESTROY_EQUIPMENT`, Destroys attached equipment on a target enemy character)
9. **Targeting Configuration:** `targetFilter: 'ENEMY_EQUIPMENT'`, `requiresManualTarget: true`
10. **Complete Proposed Printed Rules Text:** `"Gear Return: Destroy all attached equipment on a target enemy character and remove its stat and keyword bonuses."`
11. **Intended Gameplay Role:** Dedicated equipment hate card and safety valve against `GRIFF FRONT` (`+1/+5` Guard) and `Stabilized Gimbal Rig` (`+3/+2`).
12. **Intended Deck Archetype:** `FACILITIES` / Control Tech Card.
13. **Why This Card Belongs in the Collection:** Without `ABILITY_CONFISCATE_GEAR` in the playable set, 4-cost `GRIFF FRONT` (`+1/+5` + `Front Desk Guard` + `Successful scan`) is extraordinarily difficult to answer cleanly. Mandatory Gear Recall provides the exact counterplay verified in `abilities.ts:914-939`.
14. **Potential Balance Risks:** Situational against decks running zero Equipment, which is a healthy deck-building trade-off.
15. **Engine Support Status:** **Fully Supported** by existing engine (`CANONICAL_ABILITY_CATALOG['ABILITY_CONFISCATE_GEAR']`). Zero HOLD dependencies.

---

#### Card #28 (`bw-s1-028`) — **Emergency Sub Requisition**
1. **Proposed Card Name:** Emergency Sub Requisition
2. **Card Type:** `INCIDENT` (Rarity: `UNCOMMON`)
3. **Department / Faction:** `TECH` (UI Label: `"Student"`)
4. **Classification / Subtype:** `NONE` (`isWorkStudy: false`)
5. **Shift Cost:** `1`
6. **Attack:** `0` (N/A)
7. **Health:** `0` (N/A)
8. **Proposed Ability:** `ABILITY_DOUBLE_BOOKED` (**Shift Help** — `ON_PLAY`: `GAIN_TEMP_SHIFT`, Gain `2` temporary Shift points this turn)
9. **Targeting Configuration:** `targetFilter: 'NONE'`, `requiresManualTarget: false`
10. **Complete Proposed Printed Rules Text:** `"Shift Help: Spend 1 Shift to gain 2 temporary Shift points this turn (net +1 Shift this turn)."`
11. **Intended Gameplay Role:** 1-Shift ritual burst card that nets `+1` Shift on the current turn (spend 1 Shift -> gain 2 Shift) to accelerate a key character or Supervisor 1 turn early.
12. **Intended Deck Archetype:** Ramp / Combo / High-Cost Finisher Decks (`UNDEAD SPENCER FRONT`, `Director Zeke`, `Prof. Helena Thorne`).
13. **Why This Card Belongs in the Collection:** Notice that if a `GAIN_TEMP_SHIFT` (`2`) spell costs `2` Shift (like legacy `Double-Booked Studio 4B`), spending 2 Shift to gain 2 Shift nets **`0` Shift**! Pricing `Emergency Sub Requisition` at **`1` Shift** means spending 1 Shift to gain 2 Shift nets **`+1` temporary Shift** at the cost of 1 card from hand — making `ABILITY_DOUBLE_BOOKED` genuinely functional!
14. **Potential Balance Risks:** Costs a full card from hand for `+1` net temporary Shift (`max 2 copies per deck`), preventing broken infinite mana chains while enabling Turn-4 5-drops.
15. **Engine Support Status:** **Fully Supported** by existing engine (`CANONICAL_ABILITY_CATALOG['ABILITY_DOUBLE_BOOKED']`). Zero HOLD dependencies.

---

#### Card #29 (`bw-s1-029`) — **Booth Monitor Blowout**
1. **Proposed Card Name:** Booth Monitor Blowout
2. **Card Type:** `INCIDENT` (Rarity: `COMMON`)
3. **Department / Faction:** `ADMIN` (UI Label: `"Tech"`)
4. **Classification / Subtype:** `NONE` (`isWorkStudy: false`)
5. **Shift Cost:** `2`
6. **Attack:** `0` (N/A)
7. **Health:** `0` (N/A)
8. **Proposed Ability:** `ABILITY_FEEDBACK_SPIKE` (**Spotify Take over** — `ON_PLAY`: `DAMAGE_TARGET`, Deals `3` damage to a target character)
9. **Targeting Configuration:** `targetFilter: 'ANY_CHARACTER'`, `requiresManualTarget: true`
10. **Complete Proposed Printed Rules Text:** `"Spotify Take over: Deals 3 damage to a target character."`
11. **Intended Gameplay Role:** Premier 2-Shift single-target removal spell (`3` damage to any active character).
12. **Intended Deck Archetype:** `ADMIN` / Any Control or Midrange Deck.
13. **Why This Card Belongs in the Collection:** The 19 playable imported cards have **zero** targeted damage Incidents. A 2-Shift 3-damage removal spell is essential to answer 3-Health threats (`STERN CARRARA FRONT`, `NOLAN RYAN`, `Overdue Gear Collector`, `Ghost-Shift Sub`) and finish off damaged `3/4` Work Study units.
14. **Potential Balance Risks:** Cannot target Player Health (`targetFilter: 'ANY_CHARACTER'`), so it cannot be abused for non-interactive face burn.
15. **Engine Support Status:** **Fully Supported** by existing engine (`CANONICAL_ABILITY_CATALOG['ABILITY_FEEDBACK_SPIKE']`). Zero HOLD dependencies.

---

#### Card #30 (`bw-s1-030`) — **Breakroom Donut Drop**
1. **Proposed Card Name:** Breakroom Donut Drop
2. **Card Type:** `INCIDENT` (Rarity: `COMMON`)
3. **Department / Faction:** `CHAOS` (UI Label: `"1/1"`)
4. **Classification / Subtype:** `NONE` (`isWorkStudy: false`)
5. **Shift Cost:** `2`
6. **Attack:** `0` (N/A)
7. **Health:** `0` (N/A)
8. **Proposed Ability:** `ABILITY_EMERGENCY_STASH` (**Timmy Run** — `ON_PLAY`: `APPLY_BUFFER`, Grants `+2` Health buffer to all friendly characters)
9. **Targeting Configuration:** `targetFilter: 'ALL_FRIENDLY_CHARACTERS'`, `requiresManualTarget: false`
10. **Complete Proposed Printed Rules Text:** `"Timmy Run: Grants a +2 Health buffer to all active friendly characters (absorbs damage even at full Health)."`
11. **Intended Gameplay Role:** Proactive board-wide shield spell that works even on undamaged friendly characters (`staminaBuffer += 2`).
12. **Intended Deck Archetype:** Swarm / Midrange Protection against AoE (`Cap Stone Order`).
13. **Why This Card Belongs in the Collection:** Unlike `RESTORE_STAMINA` (which only heals damaged characters up to `maxHealth`), `APPLY_BUFFER` (`Timmy Run`) adds `+2` `staminaBuffer` on top of full Health (`abilities.ts:816-824`), allowing a wide board to survive `Cap Stone Order` (`DRE FRONT`'s 2-damage AoE).
14. **Potential Balance Risks:** Requires an active board to generate value.
15. **Engine Support Status:** **Fully Supported** by existing engine (`CANONICAL_ABILITY_CATALOG['ABILITY_EMERGENCY_STASH']`). Zero HOLD dependencies.

---

#### Card #31 (`bw-s1-031`) — **Breaker Panel Short**
1. **Proposed Card Name:** Breaker Panel Short
2. **Card Type:** `INCIDENT` (Rarity: `UNCOMMON`)
3. **Department / Faction:** `FACILITIES` (UI Label: `"Anti Workstudy"`)
4. **Classification / Subtype:** `NONE` (`isWorkStudy: false`)
5. **Shift Cost:** `3`
6. **Attack:** `0` (N/A)
7. **Health:** `0` (N/A)
8. **Proposed Ability:** `ABILITY_OVERLOAD_CIRCUIT` (**Lost the Key** — `ON_PLAY`: `DAMAGE_ALL_ENEMIES`, Deals `1` damage to all enemy characters)
9. **Targeting Configuration:** `targetFilter: 'ALL_ENEMY_CHARACTERS'`, `requiresManualTarget: false`
10. **Complete Proposed Printed Rules Text:** `"Lost the Key: Deals 1 damage to all active enemy characters."`
11. **Intended Gameplay Role:** One-sided enemy-only 1-damage sweeper that clears `1/1` Intern tokens and `Waitlist Scalper`, pops enemy `Successful scan` shields, and softens enemy boards for trades.
12. **Intended Deck Archetype:** `FACILITIES` Control / Midrange Anti-Swarm.
13. **Why This Card Belongs in the Collection:** Imported `DRE FRONT` (`Cap Stone Order`) costs 6 Shift and damages **both** sides. Breaker Panel Short gives control players a Turn-3 one-sided 1-damage enemy sweeper.
14. **Potential Balance Risks:** At 3 Shift for 1 damage to all enemies, it clears `1/1` tokens efficiently without wiping `3/4` midrange units on its own.
15. **Engine Support Status:** **Fully Supported** by existing engine (`CANONICAL_ABILITY_CATALOG['ABILITY_OVERLOAD_CIRCUIT']`). Zero HOLD dependencies.

---

#### Card #32 (`bw-s1-032`) — **Administrative Expulsion Notice**
1. **Proposed Card Name:** Administrative Expulsion Notice
2. **Card Type:** `INCIDENT` (Rarity: `RARE`)
3. **Department / Faction:** `BOOKING` (UI Label: `"CHAOS"`)
4. **Classification / Subtype:** `NONE` (`isWorkStudy: false`)
5. **Shift Cost:** `4`
6. **Attack:** `0` (N/A)
7. **Health:** `0` (N/A)
8. **Proposed Ability:** `ABILITY_FALSE_FIRE_ALARM` (**Shift Exchange** — `ON_PLAY`: `RETURN_TO_QUEUE`, Removes a target enemy character from the floor)
9. **Targeting Configuration:** `targetFilter: 'ANY_ENEMY_CHARACTER'`, `requiresManualTarget: true`
10. **Complete Proposed Printed Rules Text:** `"Shift Exchange: Immediately remove a target active enemy character from the floor."`
11. **Intended Gameplay Role:** Premium 4-Shift single-target hard removal spell to answer `UNDEAD SPENCER FRONT` (`9/9`), heavily equipped Supervisors, or snowballed Work Study threats.
12. **Intended Deck Archetype:** `BOOKING` / Any Control or Midrange Deck.
13. **Why This Card Belongs in the Collection:** Without hard removal in the collection, a 10-Shift `9/9` (`UNDEAD SPENCER FRONT`) or a `GRIFF FRONT`-equipped `4/12` is virtually unkillable by damage alone. Administrative Expulsion Notice costs 4 Shift (fairly priced for unconditional single-target removal in `abilities.ts:945-961`).
14. **Potential Balance Risks:** At 4 Shift (up from legacy 2-Shift `False Fire Alarm`), hard removal is a meaningful tempo investment rather than an under-costed blowout.
15. **Engine Support Status:** **Fully Supported** by existing engine (`CANONICAL_ABILITY_CATALOG['ABILITY_FALSE_FIRE_ALARM']`). Zero HOLD dependencies.

---

### SECTION E: POLICIES (Cards #33 – #36)
*The 19 playable imported cards contain **0** `POLICY` cards. In the engine (`actions.ts:348-381` & `turn_manager.ts:389-407`), `POLICY` cards enter `player.activePolicies`, fire their `ON_PLAY` ability immediately upon play, and fire their `END_OF_SHIFT` ability at the end of every one of their owner's shifts!*

#### Card #33 (`bw-s1-033`) — **Mandatory Rest Period Policy**
1. **Proposed Card Name:** Mandatory Rest Period Policy
2. **Card Type:** `POLICY` (Rarity: `UNCOMMON`)
3. **Department / Faction:** `ADMIN` (UI Label: `"Tech"`)
4. **Classification / Subtype:** `NONE` (`isWorkStudy: false`)
5. **Shift Cost:** `2`
6. **Attack:** `0` (N/A)
7. **Health:** `0` (N/A)
8. **Proposed Ability:** `ABILITY_BENCH_TEST` (**Clear Checkout** — `END_OF_SHIFT`: `RESTORE_STAMINA`, Restores `1` Health to all friendly characters at the end of your shift)
9. **Targeting Configuration:** `targetFilter: 'ALL_FRIENDLY_CHARACTERS'`, `requiresManualTarget: false`
10. **Complete Proposed Printed Rules Text:** `"Ongoing Policy — Clear Checkout: At the end of each of your shifts, restore 1 Health to all active friendly characters."`
11. **Intended Gameplay Role:** Persistent global sustain policy that heals all friendly floor characters by `1` at the end of every shift.
12. **Intended Deck Archetype:** `ADMIN` Attrition Control / High-Health Midrange.
13. **Why This Card Belongs in the Collection:** `turn_manager.ts:389-407` specifically loops over `activePlayer.activePolicies` and triggers `END_OF_SHIFT` abilities! Mandatory Rest Period Policy is a true persistent ongoing Policy that utilizes this exact engine loop.
14. **Potential Balance Risks:** Does not grant stats directly; requires friendly characters to survive combat trades to benefit from the end-of-shift heal.
15. **Engine Support Status:** **Fully Supported** by existing engine (`actions.ts:348-381` & `turn_manager.ts:389-407`). Zero HOLD dependencies.

---

#### Card #34 (`bw-s1-034`) — **Unannounced Safety Inspection**
1. **Proposed Card Name:** Unannounced Safety Inspection
2. **Card Type:** `POLICY` (Rarity: `UNCOMMON`)
3. **Department / Faction:** `FACILITIES` (UI Label: `"Anti Workstudy"`)
4. **Classification / Subtype:** `NONE` (`isWorkStudy: false`)
5. **Shift Cost:** `3`
6. **Attack:** `0` (N/A)
7. **Health:** `0` (N/A)
8. **Proposed Ability:** `ABILITY_STAGE_HAZARD` (**Tangled Sandbag** — `END_OF_SHIFT`: `DAMAGE_TARGET`, Deals `1` damage to a random enemy character at the end of your shift)
9. **Targeting Configuration:** `targetFilter: 'RANDOM_ENEMY_CHARACTER'`, `requiresManualTarget: false`
10. **Complete Proposed Printed Rules Text:** `"Ongoing Policy — Tangled Sandbag: At the end of each of your shifts, deal 1 damage to a random active enemy character."`
11. **Intended Gameplay Role:** Persistent hazard policy that pings a random enemy character for `1` damage at the end of every shift (`turn_manager.ts:389-407`).
12. **Intended Deck Archetype:** `FACILITIES` ("Anti Workstudy") Hazard Control & Siege.
13. **Why This Card Belongs in the Collection:** Pairs with `Dean Evelyn Frost` to create a true "Hazard Control" deck in `FACILITIES`, where standing Policies deal recurring end-of-shift damage to enemy Work Study boards.
14. **Potential Balance Risks:** At 3 Shift for 1 random damage per turn (0 immediate board bodies), it requires 3+ turns to pull ahead on value, which is ideal for a Policy card.
15. **Engine Support Status:** **Fully Supported** by existing engine (`actions.ts:348-381` & `turn_manager.ts:389-407`). Zero HOLD dependencies.

---

#### Card #35 (`bw-s1-035`) — **Peer Mentorship Charter**
1. **Proposed Card Name:** Peer Mentorship Charter
2. **Card Type:** `POLICY` (Rarity: `RARE`)
3. **Department / Faction:** `TECH` (UI Label: `"Student"`)
4. **Classification / Subtype:** `NONE` (`isWorkStudy: false`)
5. **Shift Cost:** `3`
6. **Attack:** `0` (N/A)
7. **Health:** `0` (N/A)
8. **Proposed Ability:** `ABILITY_WORK_BFF` (**Work BFF** — `ON_PLAY`: `BUFF_ALL_FRIENDLY_STATS`, Give all active friendly Work Study characters `+1/+1` permanently)
9. **Targeting Configuration:** `targetFilter: 'ALL_FRIENDLY_WORK_STUDY'`, `requiresManualTarget: false`
10. **Complete Proposed Printed Rules Text:** `"Policy — Work BFF: When enacted, give all active friendly Work Study characters +1/+1 permanently."`
11. **Intended Gameplay Role:** Board-wide permanent `+1/+1` Work Study anthem policy for non-`TECH` Supervisors or double-anthem `TECH` decks.
12. **Intended Deck Archetype:** `TECH` ("Student") Work Study Swarm.
13. **Why This Card Belongs in the Collection:** In `actions.ts:365-379`, `POLICY` cards execute `ON_PLAY` abilities immediately upon entering `activePolicies`. Peer Mentorship Charter rewards players for building wide Work Study boards (`Double-Shift Trainee`, `DIANA`, `TOBY FRONT`) and punishes opponents who ignore small Work Study units.
14. **Potential Balance Risks:** Only buffs active Work Study characters on the floor (`activeBookingZone`), not cards still waiting in the Booking Queue.
15. **Engine Support Status:** **Fully Supported** by existing engine (`actions.ts:365-379` + `CANONICAL_ABILITY_CATALOG['ABILITY_WORK_BFF']`). Zero HOLD dependencies.

---

#### Card #36 (`bw-s1-036`) — **Wellness Stipend Directive**
1. **Proposed Card Name:** Wellness Stipend Directive
2. **Card Type:** `POLICY` (Rarity: `UNCOMMON`)
3. **Department / Faction:** `BOOKING` (UI Label: `"CHAOS"`)
4. **Classification / Subtype:** `NONE` (`isWorkStudy: false`)
5. **Shift Cost:** `2`
6. **Attack:** `0` (N/A)
7. **Health:** `0` (N/A)
8. **Proposed Ability:** `ABILITY_VAC_TIME` (**Vac Time** — `ON_PLAY`: `RESTORE_STAMINA`, Restore `3` Health to your Player Health, plus `ABILITY_TIMBITS` alternative option)
9. **Targeting Configuration:** `targetFilter: 'FRIENDLY_SUPERVISOR'`, `requiresManualTarget: false`
10. **Complete Proposed Printed Rules Text:** `"Policy — Vac Time: When enacted, restore 3 Health to your Player Health."`
11. **Intended Gameplay Role:** Low-cost administrative recovery directive that registers an active Policy while restoring `3` Player Health against burn/aggro decks.
12. **Intended Deck Archetype:** `BOOKING` Spell Control / Late-Game Survival.
13. **Why This Card Belongs in the Collection:** Utilizes `ABILITY_VAC_TIME` from `NEW_OFFICIAL_ABILITIES_CATALOG` (`abilities.ts:352-363`), giving spell-heavy `BOOKING` decks an affordable 2-Shift life buffer.
14. **Potential Balance Risks:** Low risk; pure defensive stabilization.
15. **Engine Support Status:** **Fully Supported** by existing engine (`actions.ts:365-379` + `CANONICAL_ABILITY_CATALOG['ABILITY_VAC_TIME']`). Zero HOLD dependencies.

---

## 4. ENGINE COMPATIBILITY & HOLD DECISION COMPLIANCE MATRIX

| Category | Count | Card IDs | Details |
| :--- | :---: | :--- | :--- |
| **1. Fully Supported by Existing Engine (`CANONICAL_ABILITY_CATALOG` + Verified Triggers)** | **36 / 36 (100%)** | `bw-s1-001` through `bw-s1-036` | Every card uses an existing entry in `CANONICAL_ABILITY_CATALOG` and triggers verified in `actions.ts`, `combat.ts`, and `turn_manager.ts`. |
| **2. Designs Requiring Additional Engine Work** | **0 / 36 (0%)** | *None* | No new engine effects or triggers are required for any of the 36 proposed cards. *(Optional UI enhancement noted in Workstream B: import `ALL_OFFICIAL_ABILITIES_CATALOG` in `CreatePlayableCardModal.tsx:30` so all 29 presets appear in the modal dropdown).* |
| **3. Designs Depending on Unresolved HOLD Decisions (`Q1–Q8`, `E-23`, `E-25`, `E-27`, `E-28`)** | **0 / 36 (0%)** | *None* | All 9 frozen HOLD decisions are strictly avoided. |
