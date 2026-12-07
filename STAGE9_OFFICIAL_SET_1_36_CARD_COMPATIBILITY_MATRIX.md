# BOOKING WARS — STAGE 9 OFFICIAL SET 1: 36-CARD TECHNICAL COMPATIBILITY MATRIX
## Exhaustive Card-by-Card Source Code Audit (`bw-s1-001` through `bw-s1-036`)

**Project:** BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE  
**Workstream:** Stage 9 Workstream C — Official Set 1 36-Card Technical Compatibility Audit  
**Mode:** Strictly Read-Only Code & Data Audit (`Implementation Authorization: NONE`)  
**Date:** November 23, 2026  
**Authoritative Protocol:** [MULTI_AGENT_ENGINEERING_PROTOCOL.md](./MULTI_AGENT_ENGINEERING_PROTOCOL.md) & [AGENTS.md](./AGENTS.md)

---

## 1. EXECUTIVE SUMMARY & CRITICAL AUDIT FINDINGS

We audited all **36 proposed Official Set 1 cards (`bw-s1-001` through `bw-s1-036`)** in [STAGE9_OFFICIAL_SET_1_PROPOSAL.md](./STAGE9_OFFICIAL_SET_1_PROPOSAL.md) (and the accompanying schema assumptions in [STAGE9_CARD_CREATION_SCHEMA_AUDIT.md](./STAGE9_CARD_CREATION_SCHEMA_AUDIT.md)) directly against the actual production TypeScript source code and test suites:
- [src/engine/abilities.ts](./src/engine/abilities.ts) (`CANONICAL_ABILITY_CATALOG` lines `192–619`, `ALL_OFFICIAL_ABILITIES_CATALOG` lines `635–948`, `isTargetLegal` lines `1137–1381`, `resolveAbilityEffect` lines `1533–2315`, `collectTriggerCandidates` lines `2426–2548`)
- [src/engine/actions.ts](./src/engine/actions.ts) (`validateAction` lines `191–653`, `executeAction` lines `659–1274`)
- [src/engine/turn_manager.ts](./src/engine/turn_manager.ts) (`normalizeIncidentSteps` lines `196–220`, `executeShiftStart` lines `502–584`, `resolveQueueResolution` lines `601–1320`, `executeClockOut` lines `1395–1538`)
- [src/engine/combat.ts](./src/engine/combat.ts) (`getLegalAttackTargets` lines `64–116`, `executeAttack` lines `265–337`, `completeSuspendedCombat` lines `354–491`)
- [src/engine/state.ts](./src/engine/state.ts) (`CardDefinition` lines `36–60`, `CardInstance` lines `91–148`, `recalculateKeywords` lines `1066–1098`, `recalculateCharacterStats` lines `1121–1186`)
- [src/engine/card_importer.ts](./src/engine/card_importer.ts) (`VALID_RARITIES` line `82`, `VALID_TRIGGERS` lines `83–86`, `VALID_EFFECTS` lines `87–92`, `VALID_TARGET_FILTERS` lines `93–99`)
- [src/ui/archive/cardCompatibilityValidator.ts](./src/ui/archive/cardCompatibilityValidator.ts) (`validate` lines `119–391`)
- [src/ui/archive/CreatePlayableCardModal.tsx](./src/ui/archive/CreatePlayableCardModal.tsx) (`ALL_OFFICIAL_ABILITIES_CATALOG` dropdown line `30` & `398–430`, `handleSubmit` lines `157–209`)
- [src/ui/archive/cardBridge.ts](./src/ui/archive/cardBridge.ts) (`convertPlayableToEngineCardDefinition` lines `283–295`, `convertBuiltInToEngineCardDefinition` lines `301–393`)
- [src/ui/archive/matchBridge.ts](./src/ui/archive/matchBridge.ts) (`validateRosterForMatch` lines `152–290`, `convertEngineToVisualState` lines `350–780`)
- Verified behavioral test suites: [src/engine/tests/gate2_corrective_abilities.test.ts](./src/engine/tests/gate2_corrective_abilities.test.ts), [src/engine/tests/gate2_capability_repair.test.ts](./src/engine/tests/gate2_capability_repair.test.ts), [src/engine/tests/stage7_gate4_spell_equip_repairs.test.ts](./src/engine/tests/stage7_gate4_spell_equip_repairs.test.ts), [src/engine/tests/stage7_gate5_approved_cards.test.ts](./src/engine/tests/stage7_gate5_approved_cards.test.ts), [src/engine/tests/official_ability_renaming.test.ts](./src/engine/tests/official_ability_renaming.test.ts), and [src/ui/archive/tests/cardBridge.test.ts](./src/ui/archive/tests/cardBridge.test.ts).

### 1.1 Major Root-Cause Discovery: Why the Original 36-Card Proposal Claimed "100% Supported"
The original [STAGE9_OFFICIAL_SET_1_PROPOSAL.md](./STAGE9_OFFICIAL_SET_1_PROPOSAL.md) (and [STAGE9_CARD_CREATION_SCHEMA_AUDIT.md](./STAGE9_CARD_CREATION_SCHEMA_AUDIT.md)) **fabricated or hallucinated an entirely different `src/engine/abilities.ts` catalog** instead of reading the real source file!Specifically, the proposal cited non-existent line numbers (`abilities.ts:352-363`, `abilities.ts:816-824`, `abilities.ts:914-939`, `turn_manager.ts:363-387`) and cited **15 ability IDs that do NOT exist anywhere in `CANONICAL_ABILITY_CATALOG`**:
1. `ABILITY_STAGE_HAZARD` (**Does not exist in `abilities.ts`**; proposed on `bw-s1-003`, `bw-s1-025`, `bw-s1-034`)
2. `ABILITY_CLIPBOARD_AUDIT` (**Does not exist in `abilities.ts`**; proposed on `bw-s1-004`)
3. `ABILITY_OVERLOAD_CIRCUIT` (**Does not exist in `abilities.ts`**; proposed on `bw-s1-005`, `bw-s1-031`)
4. `ABILITY_INTERN_SURGE` (**Does not exist in `abilities.ts`** — and no `SUMMON_TOKEN` effect exists anywhere in the engine; proposed on `bw-s1-007`)
5. `ABILITY_CABLE_TANGLE` (**Does not exist in `abilities.ts`** — and no negative `DEBUFF_TARGET_ATTACK` effect exists in `BUFF_STAT`; proposed on `bw-s1-008`)
6. `ABILITY_CABLE_WHIP` (**Does not exist in `abilities.ts`**; proposed on `bw-s1-011`)
7. `ABILITY_GAFFER_PATCH` (**Does not exist in `abilities.ts`** — actual ID is `ABILITY_GAFFER_TAPE_PATCH`; proposed on `bw-s1-012`)
8. `ABILITY_RED_TAPE` (**Does not exist in `abilities.ts`** — actual ID is `ABILITY_BUREAUCRATIC_RED_TAPE`, which is frozen HOLD Q2 `Late Fines`; proposed on `bw-s1-013`)
9. `ABILITY_MORALE_BOOST` (**Does not exist in `abilities.ts`** — actual `+1 Attack` team buff on attack is `ABILITY_ROLLING_SOUND` / `Pin Over ride`; proposed on `bw-s1-016`)
10. `ABILITY_FIRST_AID_KIT` (**Does not exist in `abilities.ts`** — actual Supervisor heal is `ABILITY_SUPERVISOR_COUNSEL` / `Happy Vicky`; proposed on `bw-s1-017`)
11. `ABILITY_FEEDBACK_SPIKE` (**Does not exist in `abilities.ts`** — actual `Spotify Take over` ID is `ABILITY_SHORT_CIRCUIT`; proposed on `bw-s1-018`, `bw-s1-029`)
12. `ABILITY_EMERGENCY_STASH` (**Does not exist in `abilities.ts`** — actual `Timmy Run` ID is `ABILITY_CAGE_LOCKDOWN`; proposed on `bw-s1-019`, `bw-s1-030`)
13. `ABILITY_CONFISCATE_GEAR` (**Does not exist in `abilities.ts`** — actual `Gear Return` ID is `ABILITY_WORKAROUND`; proposed on `bw-s1-027`)
14. `ABILITY_DOUBLE_BOOKED` (**Does not exist in `abilities.ts`** — actual `Shift Help` IDs are `ABILITY_EMERGENCY_FUNDING` (`+1`) and `ABILITY_BUDGET_REALLOCATION` (`+2`); proposed on `bw-s1-028`)
15. `ABILITY_FALSE_FIRE_ALARM` (**Does not exist in `abilities.ts`** — actual `Shift Exchange` ID is `ABILITY_DISCIPLINARY_DISMISSAL`; proposed on `bw-s1-032`)

Furthermore, the original proposal misunderstood the core deployment architecture of Booking Wars:
- In [src/engine/actions.ts:688-888](./src/engine/actions.ts#L688-L888), playing a `CHARACTER` via `PLAY_CARD` / `DEPLOY_CARD` deploys it **directly onto `active.battlefield`** ( firing both `ON_PLAY` at line `857` and `ON_DEPLOY` at line `871`), whereas queueing a card via `QUEUE_CARD` (lines `1030-1064`) places a ticket in `active.queue` (`BOOKING_QUEUE`) to resolve after `1..4` turns during `SHIFT_START` (firing `ON_DEPLOY` at [turn_manager.ts:1064](./src/engine/turn_manager.ts#L1064)). Characters played from hand do **not** automatically wait 1 turn in the Booking Queue unless the player chooses `QUEUE_CARD`!
- In [src/engine/state.ts:191](./src/engine/state.ts#L191) and [src/engine/actions.ts:716-724](./src/engine/actions.ts#L716-L724), each player has **1 single `activePolicy: CardInstance | null` slot** (not an `activePolicies` array), and enacting a new Policy repeals the previous active Policy to the Breakroom.

---

### 1.2 Summary Disposition Counts Across All 36 Proposed Cards

| Recommended Disposition | Card Count | Card IDs (`bw-s1-001` .. `bw-s1-036`) |
| :--- | :---: | :--- |
| **`COMPATIBLE`** *(Works as proposed with exact canonical ID, trigger, target, and text)* | **2** | `bw-s1-020` (*Laminated Pass Holder*), `bw-s1-022` (*Ergonomic Utility Harness*) |
| **`CORRECT TEXT`** *(Proposed ability ID exists and works on this card type, but printed rules text/timing/duration in proposal misstated its real canonical behavior)* | **7** | `bw-s1-001` (*Avery Chen*), `bw-s1-002` (*Marcus Vance*), `bw-s1-006` (*Lobby Check-In Monitor*), `bw-s1-009` (*Boom Pole Accompanist*), `bw-s1-010` (*Cage Barcode Scanner*), `bw-s1-023` (*Calibration Signal Generator*), `bw-s1-026` (*Triple-Shot Espresso Run*) |
| **`REASSIGN EXISTING ABILITY`** *(Proposed ability ID was a non-existent alias or mismatched ID, OR a canonical ability in `CANONICAL_ABILITY_CATALOG` cleanly fulfills the card's role with accurate text)* | **16** | `bw-s1-004` (*Sloane Mercer*), `bw-s1-011` (*Waitlist Scalper*), `bw-s1-012` (*Switchboard Triage Tech*), `bw-s1-014` (*Ghost-Shift Sub*), `bw-s1-016` (*Greenroom Barista Intern*), `bw-s1-017` (*Server Rack Custodian*), `bw-s1-018` (*Prof. Arthur Pendelton*), `bw-s1-019` (*Prof. Helena Thorne*), `bw-s1-021` (*Coiled XLR Boom Lead*), `bw-s1-024` (*Master Override Keycard*), `bw-s1-027` (*Mandatory Gear Recall*), `bw-s1-028` (*Emergency Sub Requisition*), `bw-s1-029` (*Booth Monitor Blowout*), `bw-s1-030` (*Breakroom Donut Drop*), `bw-s1-032` (*Administrative Expulsion Notice*), `bw-s1-036` (*Wellness Stipend Directive*) |
| **`NEW MECHANIC REQUIRED`** *(Proposed effect — token summoning, attack reduction debuff, permanent `-1/-1` shrink, 1-damage enemy-only AoE, end-of-shift random enemy hazard ping, or end-of-shift team heal — does NOT exist in `CANONICAL_ABILITY_CATALOG` or `resolveAbilityEffect` and requires Director decision)* | **11** | `bw-s1-003` (*Dean Evelyn Frost*), `bw-s1-005` (*Director Zeke "The Void" Sterling*), `bw-s1-007` (*Double-Shift Trainee*), `bw-s1-008` (*Overnight Return Clerk*), `bw-s1-013` (*Overdue Gear Collector*), `bw-s1-015` (*Prof. Julian Vance*), `bw-s1-025` (*Stabilized Gimbal Rig*), `bw-s1-031` (*Breaker Panel Short*), `bw-s1-033` (*Mandatory Rest Period Policy*), `bw-s1-034` (*Unannounced Safety Inspection*), `bw-s1-035` (*Peer Mentorship Charter*) |
| **`UNRESOLVED`** *(Blocked solely by an unresolved HOLD without a new-mechanic or reassignment path)* | **0** *(Note: All 11 `NEW MECHANIC REQUIRED` cards and the 3 `FACULTY` cards carrying `Tenured Immunity` are also cross-listed in `STAGE9_OFFICIAL_SET_1_UNRESOLVED_DESIGN_DECISIONS.md` for Director ruling).* | *See `NEW MECHANIC REQUIRED` above and `STAGE9_OFFICIAL_SET_1_UNRESOLVED_DESIGN_DECISIONS.md`.* |
| **TOTAL AUDITED** | **36** | **`bw-s1-001` through `bw-s1-036`** |

---

## 2. MANDATORY AUDIT OF THE 8 SPECIFIC ABILITY CONFLICTS

Per the assignment directive (*"Do not redefine an existing ability ID to mean something different from its approved and tested implementation"*), we audited the 8 specific abilities below against [src/engine/abilities.ts](./src/engine/abilities.ts) and [src/engine/tests/gate2_corrective_abilities.test.ts](./src/engine/tests/gate2_corrective_abilities.test.ts):

| # | Ability ID | What `STAGE9_OFFICIAL_SET_1_PROPOSAL.md` Claimed | Actual Authoritative Definition in `src/engine/abilities.ts` | Verified Engine Execution & Tests | Conflict Verdict |
| :-: | :--- | :--- | :--- | :--- | :--- |
| **1** | `ABILITY_WORK_BFF` | Claimed: `ON_PLAY`, `BUFF_ALL_FRIENDLY_STATS`, `targetFilter: 'ALL_FRIENDLY_WORK_STUDY'`, *"Give all friendly Work Study cards +1/+1 permanently."* (Used on `bw-s1-001` & `bw-s1-035`). | [abilities.ts:565-575](./src/engine/abilities.ts#L565-L575): `name: 'WORK BFF'`, `trigger: 'ON_PLAY'`, `targetFilter: 'ALL_FRIENDLY_CHARACTERS'`, `effectType: 'BUFF_STAT'`, `primaryValue: 1`, `secondaryValue: 1`, `duration: 'UNTIL_END_OF_TURN'`, `customDescription: 'When played for the first time, give all friendly cards +1/+1 for this turn.'` | [abilities.ts:1892-1901](./src/engine/abilities.ts#L1892-L1901) checks `sourceRes.card.hasBeenPlayedBefore`, sets it to `true`, and buffs **all friendly characters** (not just Work Study) by **`+1/+1` until end of turn** (`temporaryEfficiencyBuffer` / `temporaryStaminaBuffer`, expiring at Clock Out). Verified by `gate2_corrective_abilities.test.ts` Tests `D.1–D.6` (`lines 975-1234`). | **SEVERE CONFLICT:** Not permanent, and targets `ALL_FRIENDLY_CHARACTERS` (not `ALL_FRIENDLY_WORK_STUDY`), firing on first play only. Also, on a `POLICY` (`bw-s1-035`), `resolveAbilitySource()` ([state.ts:1309-1371](./src/engine/state.ts#L1309-L1371)) does not inspect `player.activePolicy`, so `hasBeenPlayedBefore` is not tracked on Policies. |
| **2** | `ABILITY_ACTING_STUDENT` | Claimed: `ON_PLAY`, `MODIFY_TARGET_STATS`, `targetFilter: 'FRIENDLY_WORK_STUDY'`, `requiresManualTarget: true`, *"When played, give a friendly Work Study character on the floor +1/+2 permanently."* (Used on `bw-s1-009`). | [abilities.ts:554-564](./src/engine/abilities.ts#L554-L564): `name: 'Acting Student'`, `trigger: 'START_OF_COMBAT'`, `targetFilter: 'ANOTHER_RANDOM_FRIENDLY_CHARACTER'`, `effectType: 'BUFF_STAT'`, `primaryValue: 2`, `secondaryValue: 2`, `duration: 'PERMANENT'`, `customDescription: 'Start of Combat: Give another random card on the battlefield +2/+2.'` | Dispatched in [combat.ts:300-306](./src/engine/combat.ts#L300-L306) when the character declares an attack (`START_OF_COMBAT`). Resolves automatically via seeded PRNG (`nextRandom`) in [abilities.ts:1906-1915](./src/engine/abilities.ts#L1906-L1915) to give **another random friendly character `+2/+2` permanently** (never self). Verified by `gate2_corrective_abilities.test.ts` Tests `C.1–C.3` (`lines 919-970`). | **SEVERE CONFLICT:** Proposal confused `ABILITY_ACTING_STUDENT` (`START_OF_COMBAT`, random other friendly `+2/+2`) with a manual `ON_PLAY` `+1/+2` Work Study buff. |
| **3** | `ABILITY_GRADUATING` | Claimed: `ON_PLAY`, `MODIFY_TARGET_STATS`, `targetFilter: 'ANY_CHARACTER'`, `requiresManualTarget: true`, *"When played, give a target character -1/-1 permanently."* (Used on `bw-s1-015`). | [abilities.ts:543-553](./src/engine/abilities.ts#L543-L553): `name: 'Graduating'`, `trigger: 'ON_CLOCK_OUT'`, `targetFilter: 'RANDOM_FRIENDLY_CHARACTER'`, `effectType: 'BUFF_STAT'`, `primaryValue: 1`, `secondaryValue: 2`, `duration: 'PERMANENT'`, `customDescription: 'When this card dies, give a friendly card on the battlefield +1/+2.'` | Dispatched in [turn_manager.ts:143-157](./src/engine/turn_manager.ts#L143-L157) when the character clocks out (`0` Health). Uses departing snapshot and gives a **random surviving friendly character `+1/+2` permanently** ([abilities.ts:1926-1935](./src/engine/abilities.ts#L1926-L1935)). Verified by `gate2_corrective_abilities.test.ts` Tests `B.1–B.3` (`lines 860-914`). Furthermore, `applyBuffToSlot` ([abilities.ts:1849-1882](./src/engine/abilities.ts#L1849-L1882)) checks `if (effBuff > 0)` and `if (staBuff > 0)`, so **negative stat debuffs (`-1/-1`) are completely ignored by `BUFF_STAT`!** | **TOTAL CONFLICT:** `ABILITY_GRADUATING` is a friendly deathrattle (`+1/+2`), not an `ON_PLAY` `-1/-1` debuff, and the engine has no `-1/-1` stat-reduction effect. |
| **4** | `ABILITY_RABBIT_IN_A_HAT` | Claimed: `ON_PLAY`, `DRAW_CARDS`, `targetFilter: 'NONE'`, *"Draw 1 card when equipped."* (Used on Equipment `bw-s1-021`). | [abilities.ts:599-609](./src/engine/abilities.ts#L599-L609): `name: 'Rabbit in a Hat'`, `trigger: 'ON_SPELL_CAST'`, `targetFilter: 'ALL_FRIENDLY_CHARACTERS'`, `effectType: 'BUFF_STAT'`, `primaryValue: 1`, `secondaryValue: 0`, `duration: 'PERMANENT'`, `customDescription: 'Whenever you cast a spell, give your cards on the battlefield +1 Attack.'` | Dispatched in [turn_manager.ts:263-269](./src/engine/turn_manager.ts#L263-L269) (`finalizeIncidentResolution`) whenever an `INCIDENT` finishes resolving. Also inspects attached equipment in `collectTriggerCandidates` ([abilities.ts:2489-2500](./src/engine/abilities.ts#L2489-L2500))! Does **not** draw cards (explicitly tested in `gate2_corrective_abilities.test.ts:13` *"no draw"* and Tests `G.1–G.3` `lines 1545-1600`). | **TOTAL CONFLICT:** `ABILITY_RABBIT_IN_A_HAT` is an `ON_SPELL_CAST` `+1 Attack` team anthem, NOT an `ON_PLAY` card draw ability (`ABILITY_EXPRESS_CHECKOUT` is the `ON_DEPLOY` Draw 1 ability). |
| **5** | `ABILITY_REDBULL_CHUG` | Claimed: `ON_PLAY`, `MODIFY_TARGET_STATS`, `targetFilter: 'ANY_CHARACTER'`, *"Give a target character +2 Attack and -1 Health this shift (or finish off a 1-Health enemy)."* (Used on Incident `bw-s1-026`). | [abilities.ts:587-598](./src/engine/abilities.ts#L587-L598): `name: 'Redbull Chug'`, `trigger: 'ON_PLAY'`, `targetFilter: 'ANY_FRIENDLY_CHARACTER'`, `effectType: 'BUFF_STAT'`, `primaryValue: 2`, `secondaryValue: 3`, `duration: 'UNTIL_NEXT_TURN_START'`, `requiresManualTarget: true`, `customDescription: 'Give a friendly card +2/+3 until next turn.'` | Targets **`ANY_FRIENDLY_CHARACTER` only** (cannot target enemies) and grants **`+2 Attack` and `+3 Health` until the start of the controller's next turn** (`UNTIL_NEXT_TURN_START`, expiring in [turn_manager.ts:518-555](./src/engine/turn_manager.ts#L518-L555) with a safe minimum-1-HP clamp so expiry never kills the character). Verified by `gate2_corrective_abilities.test.ts` Tests `F.1–F.8` (`lines 1285-1540`). | **TOTAL CONFLICT:** `ABILITY_REDBULL_CHUG` is a friendly-only `+2/+3` buff until next turn start, NOT an `ANY_CHARACTER` `+2/-1` buff/ping. |
| **6** | `ABILITY_VAC_TIME` | Claimed: `ON_PLAY`, `RESTORE_STAMINA`, `targetFilter: 'FRIENDLY_SUPERVISOR'`, `primaryValue: 3`, *"When enacted, restore 3 Health to your Player Health."* (Used on Policy `bw-s1-036`). | [abilities.ts:610-618](./src/engine/abilities.ts#L610-L618): `name: 'Vac Time'`, `trigger: 'END_OF_SHIFT'`, `targetFilter: 'FRIENDLY_SUPERVISOR'`, `effectType: 'HEAL_PLAYER_HEALTH'`, `primaryValue: 1`, `customDescription: 'At the end of your turn, gain +1 Player Health.'` | Dispatched at `END_OF_SHIFT` in [turn_manager.ts:1401-1406](./src/engine/turn_manager.ts#L1401-L1406). Because `collectTriggerCandidates` ([abilities.ts:2526-2534](./src/engine/abilities.ts#L2526-L2534)) inspects `activePlayer.activePolicy`, a `POLICY` with `ABILITY_VAC_TIME` **does** work as an ongoing Policy, healing **`+1` Player Health at the end of each of your turns** (not `+3` on `ON_PLAY`). Verified in `gate2_capability_repair.test.ts:1040-1070`. | **TRIGGER & VALUE CONFLICT:** `ABILITY_VAC_TIME` is an `END_OF_SHIFT` `+1` Player Health heal (ongoing on Character/Equipment/Policy), whereas `ON_DEPLOY` `+4` Player Health is `ABILITY_SUPERVISOR_COUNSEL` (*Happy Vicky*). |
| **7** | `ABILITY_DIVINE_LANYARD` | Claimed: `PASSIVE_AURA`, `APPLY_BUFFER`, `primaryValue: 1`, *"On CHARACTER, grants a +1 Health buffer on play and blocks the first incoming damage."* (Used on `bw-s1-006` & `bw-s1-020`). | [abilities.ts:394-402](./src/engine/abilities.ts#L394-L402): `name: 'Successful scan'`, `trigger: 'ON_DEPLOY'`, `targetFilter: 'SELF'`, `effectType: 'BUFF_STAT'`, `primaryValue: 0`, `customDescription: 'Block the first incoming damage.'` | When `ABILITY_DIVINE_LANYARD` resolves in `BUFF_STAT` ([abilities.ts:1885-1888](./src/engine/abilities.ts#L1885-L1888)) or when an Equipment with `ABILITY_DIVINE_LANYARD` is attached ([actions.ts:759-761](./src/engine/actions.ts#L759-L761), [turn_manager.ts:889-891](./src/engine/turn_manager.ts#L889-L891)), it calls `grantFirstDamageShield(card)` (`hasFirstDamageShield = true`). Because `primaryValue: 0` and `secondaryValue: undefined`, **it grants `+0` Health buffer** — it strictly blocks the first incoming damage instance (`combat.ts:414-424`, `abilities.ts:1638-1642, 1697-1701`). | **TEXT / BUFFER CONFLICT:** Works on both `CHARACTER` (`ON_DEPLOY`) and `EQUIPMENT` (on attach), but grants **only** the first-damage shield (`hasFirstDamageShield = true`), NOT a `+1` Health buffer. |
| **8** | `ABILITY_DOUBLE_BOOKED` | Claimed: Exists in `OFFICIAL_ABILITIES_CATALOG` as `ABILITY_DOUBLE_BOOKED` (**Shift Help** — `ON_PLAY`: `GAIN_TEMP_SHIFT`, `+2` temporary Shift). (Used on `bw-s1-028`). | **No key named `ABILITY_DOUBLE_BOOKED` exists in `CANONICAL_ABILITY_CATALOG`!** Instead, `abilities.ts` has two `Shift Help` entries:<br>1. `ABILITY_EMERGENCY_FUNDING` ([abilities.ts:446-453, 804-811](./src/engine/abilities.ts#L446-L453)): `name: 'Shift Help'`, `ON_PLAY`, `MODIFY_SHIFT`, `primaryValue: 1` (*"Gain 1 temporary Shift Hour this turn."* — in `OFFICIAL_ABILITIES_CATALOG`).<br>2. `ABILITY_BUDGET_REALLOCATION` ([abilities.ts:267-276](./src/engine/abilities.ts#L267-L276)): `name: 'Shift Help'`, `ON_PLAY`, `MODIFY_SHIFT`, `primaryValue: 2`, `secondaryValue: -1` (*"Gain temporary Shift resources."* — in `CANONICAL_ABILITY_CATALOG`). | If a card uses `abilityId: 'ABILITY_DOUBLE_BOOKED'`, `cardCompatibilityValidator.ts:249` logs a warning (`Ability ID 'ABILITY_DOUBLE_BOOKED' is not found in canonical catalog; card will deploy without this ability`) and **strips the ability completely**! Using `ABILITY_BUDGET_REALLOCATION` grants `+2` temporary Shift (`abilities.ts:1974-1980`), while `ABILITY_EMERGENCY_FUNDING` grants `+1` temporary Shift. | **MISSING ID CONFLICT:** Must use `ABILITY_BUDGET_REALLOCATION` (for `+2` temp Shift) or `ABILITY_EMERGENCY_FUNDING` (for `+1` temp Shift), never `ABILITY_DOUBLE_BOOKED`. |

---

## 3. MANDATORY KEYWORD AUDIT (ALL 5 PROPOSED KEYWORDS)

We verified all 5 keywords used in the 36-card proposal (`Front Desk Guard`, `Rush`, `First Responder`, `Infiltration`, `Tenured Immunity`) across schema definitions, `CreatePlayableCardModal.tsx`, `cardCompatibilityValidator.ts`, `cardBridge.ts`, `state.ts`, `combat.ts`, and `actions.ts`:

| Keyword | 1. Present in Current Card Schema? | 2. Available in Creation UI (`CreatePlayableCardModal.tsx`)? | 3. Actual Runtime Behavior in Engine | 4. Eligible Card Types | 5. How Represented in Printed Text & `keywords[]` | 6. Existing Automated Tests |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **`Front Desk Guard`** | **Yes:** `isFrontDeskGuard?: boolean` on `CardDefinition` ([state.ts:50](./src/engine/state.ts#L50)) and `CardInstance` ([state.ts:115](./src/engine/state.ts#L115)); `isGuard?: boolean` on `GameViewCard`. | **Yes:** Free-text comma-separated `Keywords` input ([CreatePlayableCardModal.tsx:373-384](./src/ui/archive/CreatePlayableCardModal.tsx#L373-L384)); any keyword containing `'guard'` (case-insensitive) sets `isFrontDeskGuard: true` in `cardCompatibilityValidator.ts:257` and `cardBridge.ts:308`. Also normalized from `'Staging Order 1'` in `state.ts:1052-1054`. | In [combat.ts:75-106](./src/engine/combat.ts#L75-L106), if the defending player controls any living character with `isFrontDeskGuard === true`, attackers without `Infiltration` cannot attack non-Guard characters or Player Health (`TARGET_PROTECTED_BY_GUARD`). When on `EQUIPMENT` (`grantedKeywords`), `recalculateKeywords()` ([state.ts:1077-1097](./src/engine/state.ts#L1077-L1097)) grants `isFrontDeskGuard = true` to the host character while unsilenced and removes it when detached/destroyed. | `CHARACTER` (intrinsic) and `EQUIPMENT` (grants to host via `equipmentBonus.grantedKeywords`). Ignored on `INCIDENT` and `POLICY`. | Stored in `keywords: ['Front Desk Guard']`; rendered as metallic badge in `CardView.tsx:354-359` and blue `GUARD` shield pill on artwork (`CardView.tsx:309-314`). | [combat.test.ts:399-593](./src/engine/tests/combat.test.ts#L399-L593), [stage7_gate4_spell_equip_repairs.test.ts:371-415](./src/engine/tests/stage7_gate4_spell_equip_repairs.test.ts#L371-L415). |
| **`Rush`** | **Yes:** `isRush?: boolean` on `CardDefinition` ([state.ts:51](./src/engine/state.ts#L51)) and `CardInstance` ([state.ts:116](./src/engine/state.ts#L116)). | **Yes:** Entered in comma-separated `Keywords` input; any keyword containing `'rush'` (case-insensitive) sets `isRush: true` in `cardCompatibilityValidator.ts:258` and `cardBridge.ts:310`. | When deployed to `battlefield` from hand ([actions.ts:833-840](./src/engine/actions.ts#L833-L840)), sets `slot.canAttack = true` (unless opponent controls `Forest of Century Stands` / `Trip Hazard Zone`). On its deploy turn (`enteredTurn === state.currentTurn`), [combat.ts:80-95](./src/engine/combat.ts#L80-L95) sets `eligibleForMorale = false`, allowing it to attack **enemy characters immediately**, but rejecting attacks on enemy Player Health (`ATTACKER_CANNOT_ATTACK_MORALE`). *(Note: If deployed from the Booking Queue at `SHIFT_START`, `turn_manager.ts:1056` sets `canAttack: false`).* | `CHARACTER` (intrinsic) and `EQUIPMENT` (`recalculateKeywords` grants `isRush` to host, though `actions.ts:773-781` only auto-readies newly deployed hosts for `isFirstResponder`, not `isRush`). | Stored in `keywords: ['Rush']`; rendered as keyword badge in `CardView.tsx:354-359` and included in `abilityDesc`. | [combat.test.ts:641-698](./src/engine/tests/combat.test.ts#L641-L698). |
| **`First Responder`** | **Yes:** `isFirstResponder?: boolean` on `CardDefinition` ([state.ts:52](./src/engine/state.ts#L52)) and `CardInstance` ([state.ts:117](./src/engine/state.ts#L117)). | **Yes:** Entered in comma-separated `Keywords` input; any keyword containing `'first responder'` (case-insensitive) sets `isFirstResponder: true` in `cardCompatibilityValidator.ts:259` and `cardBridge.ts:311`. | When deployed from hand ([actions.ts:833](./src/engine/actions.ts#L833)) or granted via Equipment on the host's deploy turn before attacking ([actions.ts:773-781](./src/engine/actions.ts#L773-L781)), sets `slot.canAttack = true` (unless suppressed by `Trip Hazard Zone`). In [combat.ts:87-89](./src/engine/combat.ts#L87-L89), `eligibleForMorale = true`, allowing immediate attacks against **either enemy characters OR enemy Player Health** on the turn it enters play. | `CHARACTER` (intrinsic) and `EQUIPMENT` (grants to host and readies newly deployed host via `actions.ts:773-781`). | Stored in `keywords: ['First Responder']`; rendered as keyword badge in `CardView.tsx:354-359`. | [combat.test.ts:700-733](./src/engine/tests/combat.test.ts#L700-L733), [gate2_capability_repair.test.ts:143-190](./src/engine/tests/gate2_capability_repair.test.ts#L143-L190). |
| **`Infiltration`** | **Yes:** `isInfiltration?: boolean` on `CardDefinition` ([state.ts:53](./src/engine/state.ts#L53)) and `CardInstance` ([state.ts:118](./src/engine/state.ts#L118)). | **Yes:** Entered in comma-separated `Keywords` input; any keyword containing `'infiltration'` (case-insensitive) sets `isInfiltration: true` in `cardCompatibilityValidator.ts:260` and `cardBridge.ts:312`. | In [combat.ts:79, 97](./src/engine/combat.ts#L79), when `attackerSlot.card.isInfiltration === true`, the attacker completely ignores opposing `Front Desk Guard` restrictions (`if (activeGuards.length > 0 && !hasInfiltration)` is bypassed), allowing it to attack any enemy character or enemy Player Health directly. | `CHARACTER` (intrinsic) and `EQUIPMENT` (grants `isInfiltration = true` to host via `recalculateKeywords` in `state.ts:1096`). | Stored in `keywords: ['Infiltration']`; rendered as keyword badge in `CardView.tsx:354-359`. | [combat.test.ts:596-638](./src/engine/tests/combat.test.ts#L596-L638), [stage7_gate4_spell_equip_repairs.test.ts:148-181](./src/engine/tests/stage7_gate4_spell_equip_repairs.test.ts#L148-L181). |
| **`Tenured Immunity`** | **Classification Only (No Combat/Targeting Flag):** Not a boolean field on `CardDefinition` or `CardInstance`. Used only in `cardCompatibilityValidator.ts:338` and `cardBridge.ts:340` to classify a `CHARACTER` as `subtype: 'FACULTY'`, `isWorkStudy: false`. | **Partial (Caveat in `CreatePlayableCardModal.tsx`):** Can be typed into `Keywords`, **but** [CreatePlayableCardModal.tsx:167-168, 193](./src/ui/archive/CreatePlayableCardModal.tsx#L167-L168) hardcodes `isWorkStudy: true, subtype: 'WORK_STUDY'` on every non-Supervisor `CHARACTER` saved through the modal! If saved via the modal, `isWorkStudy: true` + `Tenured Immunity` triggers only if `subtype` is not conflicting, or overrides `isFaculty` check unless `isWorkStudy` is omitted. | **Zero protective/immunity effect at runtime — Frozen under HOLD Q8!** Specifically verified by negative guard test in [stage7_gate5_approved_cards.test.ts:231-238](./src/engine/tests/stage7_gate5_approved_cards.test.ts#L231-L238) (`Prof. Hendershot must remain targetable until Tenured Immunity is approved`). Its **only** runtime effect today is setting `subtype: 'FACULTY', isWorkStudy: false` on built-in cards (or imported cards without explicit `isWorkStudy: true`), which makes the character ineligible for Work-Study-only buffs (`Helping Hand`, `Timbits`). | `CHARACTER` (`FACULTY` subtype). | Stored in `keywords: ['Tenured Immunity']`. Must **never** be described in printed rules text as granting spell/ability immunity unless HOLD Q8 is resolved by the Director. | [stage7_gate5_approved_cards.test.ts:231-238](./src/engine/tests/stage7_gate5_approved_cards.test.ts#L231-L238), [gate2_corrective_abilities.test.ts:469-471](./src/engine/tests/gate2_corrective_abilities.test.ts#L469-L471). |

---

## 4. COMPLETE 20-FIELD TECHNICAL COMPATIBILITY MATRIX FOR ALL 36 PROPOSED CARDS (`bw-s1-001` – `bw-s1-036`)

---

### SECTION A: SUPERVISORS (Cards #1 – #5)

#### Card #1 — `bw-s1-001`: **Avery Chen, Lead Floor Coordinator**
1. **Proposed Card ID:** `bw-s1-001`
2. **Proposed Name:** Avery Chen, Lead Floor Coordinator
3. **Card Type:** `CHARACTER` (Rarity: `SUPERVISOR`)
4. **Department:** `TECH` (UI Label: `"Student"`)
5. **Classification / Subtype:** `SUPERVISOR` (`isSupervisor: true`, `isWorkStudy: false`, `subtype: 'SUPERVISOR'`)
6. **Shift Cost:** `5`
7. **Attack and Health / Equipment Bonuses:** Attack `3`, Health `6` (`3/6`)
8. **Proposed Ability ID:** `ABILITY_WORK_BFF` (+ Keyword: `Front Desk Guard`)
9. **Actual Canonical Ability Definition (`src/engine/abilities.ts:565-575`):**
   - `abilityId: 'ABILITY_WORK_BFF'`, `name: 'WORK BFF'`, `trigger: 'ON_PLAY'`, `targetFilter: 'ALL_FRIENDLY_CHARACTERS'`, `effectType: 'BUFF_STAT'`, `primaryValue: 1`, `secondaryValue: 1`, `duration: 'UNTIL_END_OF_TURN'`, `customDescription: 'When played for the first time, give all friendly cards +1/+1 for this turn.'`
10. **Actual Trigger:** `ON_PLAY` (fires immediately when played from hand in `actions.ts:857`; does not fire if deployed via Booking Queue).
11. **Actual Effect and Target Behavior:** In `abilities.ts:1891-1905`, checks if `sourceCard.hasBeenPlayedBefore` is falsy; marks `hasBeenPlayedBefore = true`, and loops over `friendly.battlefield` (`ALL_FRIENDLY_CHARACTERS` — **including Avery Chen herself**, since Avery is pushed onto `active.battlefield` at `actions.ts:834` *before* `ON_PLAY` dispatches at line `857`!), granting `+1` Attack (`temporaryEfficiencyBuffer`) and `+1` Health (`temporaryStaminaBuffer`). Targets **all** friendly characters, not just Work Study characters.
12. **Actual Duration and Expiration:** `UNTIL_END_OF_TURN` (`isTemporary = true`). Expires at the end of the turn during `completeClockOutCleanup` ([turn_manager.ts:1451-1497](./src/engine/turn_manager.ts#L1451-L1497)). It is **NOT permanent**.
13. **Works on This Card Type (`CHARACTER` / `SUPERVISOR`)?** **Yes.** `resolveAbilitySource` finds Avery on `BATTLEFIELD`, tracks `hasBeenPlayedBefore = true`, and buffs all friendly characters on the battlefield.
14. **Proposed Target Filter Valid?** **Mismatched in Proposal:** Proposal claimed `targetFilter: 'ALL_FRIENDLY_WORK_STUDY'` (which does not exist in `TargetFilter` at `abilities.ts:78-98`!). The actual catalog `targetFilter` is `'ALL_FRIENDLY_CHARACTERS'`, which is valid.
15. **Printed Rules Text Accurately Describes Effect?** **No.** Proposal printed text claimed *"give all active friendly Work Study characters +1/+1 permanently"*, whereas the actual engine gives **all friendly characters on the battlefield `+1/+1` for this turn (when played for the first time)**.
16. **Representable by Existing Creation Schema?** **Yes**, using `abilityId: 'ABILITY_WORK_BFF'`, `abilityName: 'WORK BFF'`, and `keywords: ['Front Desk Guard']`.
17. **Existing Engine Pathways Execute Effect Correctly?** **Yes**, executes `ABILITY_WORK_BFF` (`+1/+1` until end of turn to all friendly characters on first play) + `isFrontDeskGuard: true`.
18. **Existing Tests / Evidence:** [gate2_corrective_abilities.test.ts:975-1234](./src/engine/tests/gate2_corrective_abilities.test.ts#L975-L1234) (`D.1–D.6`).
19. **Conflicts with Approved Mechanics or HOLD Decisions:** Direct conflict with the approved Stage 7 Gate 2 specification of `ABILITY_WORK_BFF` (`UNTIL_END_OF_TURN` on `ALL_FRIENDLY_CHARACTERS`, first play only). Zero HOLD conflicts.
20. **Recommended Disposition:** **`CORRECT TEXT`** — Keep `ABILITY_WORK_BFF` + `Front Desk Guard` on Avery Chen, and correct her printed rules text to match the real engine behavior: *"Front Desk Guard. WORK BFF: When played for the first time, give all friendly characters +1/+1 for this turn."* *(If a permanent Work-Study-only team anthem is desired instead, that requires Director approval for a new mechanic).*

---

#### Card #2 — `bw-s1-002`: **Marcus Vance, Chief Systems Architect**
1. **Proposed Card ID:** `bw-s1-002`
2. **Proposed Name:** Marcus Vance, Chief Systems Architect
3. **Card Type:** `CHARACTER` (Rarity: `SUPERVISOR`)
4. **Department:** `ADMIN` (UI Label: `"Tech"`)
5. **Classification / Subtype:** `SUPERVISOR` (`isSupervisor: true`, `isWorkStudy: false`, `subtype: 'SUPERVISOR'`)
6. **Shift Cost:** `6`
7. **Attack and Health / Equipment Bonuses:** Attack `3`, Health `7` (`3/7`)
8. **Proposed Ability ID:** `ABILITY_BENCH_TEST` (+ Keyword: `Front Desk Guard`)
9. **Actual Canonical Ability Definition (`src/engine/abilities.ts:234-244`):**
   - `abilityId: 'ABILITY_BENCH_TEST'`, `name: 'Troubleshooting'`, `trigger: 'START_OF_SHIFT'`, `targetFilter: 'RANDOM_FRIENDLY_CHARACTER'`, `effectType: 'BUFF_STAT'`, `primaryValue: 1`, `secondaryValue: 1`, `duration: 'PERMANENT'`, `customDescription: 'Give a random friendly character +1/+1 at the start of your shift.'`
10. **Actual Trigger:** `START_OF_SHIFT` (fires at the start of the owner's turn in `executeShiftStart` at `turn_manager.ts:558`).
11. **Actual Effect and Target Behavior:** In `abilities.ts:1926-1935`, picks one random living friendly character on `friendly.battlefield` using deterministic Mulberry32 PRNG (`nextRandom`) and grants **`+1` Attack and `+1` Health permanently** (`permanentPromotionEfficiency += 1`, `permanentPromotionStamina += 1`). It does **NOT** heal all friendly characters for 1 Health at `END_OF_SHIFT` ("Clear Checkout" does not exist in `abilities.ts`).
12. **Actual Duration and Expiration:** `PERMANENT` (persists across turns and survives Clock Out).
13. **Works on This Card Type (`CHARACTER` / `SUPERVISOR`)?** **Yes.** While Marcus Vance is alive on the battlefield, his `START_OF_SHIFT` trigger fires at the start of every one of his controller's shifts.
14. **Proposed Target Filter Valid?** **Mismatched in Proposal:** Proposal claimed `targetFilter: 'ALL_FRIENDLY_CHARACTERS'`. The actual catalog `targetFilter` on `ABILITY_BENCH_TEST` is `'RANDOM_FRIENDLY_CHARACTER'`, which is valid.
15. **Printed Rules Text Accurately Describes Effect?** **No.** Proposal text claimed *"Clear Checkout: Restores 1 Health to all friendly characters at the end of your shift"*, whereas `ABILITY_BENCH_TEST` is actually **`Troubleshooting`: *"Give a random friendly character +1/+1 at the start of your shift."***
16. **Representable by Existing Creation Schema?** **Yes**, with `abilityId: 'ABILITY_BENCH_TEST'`, `abilityName: 'Troubleshooting'`, and `keywords: ['Front Desk Guard']`.
17. **Existing Engine Pathways Execute Effect Correctly?** **Yes**, `ABILITY_BENCH_TEST` is fully implemented and tested.
18. **Existing Tests / Evidence:** [official_ability_renaming.test.ts:385-393](./src/engine/tests/official_ability_renaming.test.ts#L385-L393).
19. **Conflicts with Approved Mechanics or HOLD Decisions:** Proposal misquoted `ABILITY_BENCH_TEST`'s official name (`Troubleshooting`) and effect. Zero HOLD conflicts.
20. **Recommended Disposition:** **`CORRECT TEXT`** — Keep `ABILITY_BENCH_TEST` (**Troubleshooting**) + `Front Desk Guard` on Marcus Vance, and update his printed text to: *"Front Desk Guard. Troubleshooting: At the start of your shift, give a random friendly character +1/+1 permanently."*

---

#### Card #3 — `bw-s1-003`: **Dean Evelyn Frost, Compliance Director**
1. **Proposed Card ID:** `bw-s1-003`
2. **Proposed Name:** Dean Evelyn Frost, Compliance Director
3. **Card Type:** `CHARACTER` (Rarity: `SUPERVISOR`)
4. **Department:** `FACILITIES` (UI Label: `"Anti Workstudy"`)
5. **Classification / Subtype:** `SUPERVISOR` (`isSupervisor: true`, `isWorkStudy: false`, `subtype: 'SUPERVISOR'`)
6. **Shift Cost:** `6`
7. **Attack and Health / Equipment Bonuses:** Attack `4`, Health `6` (`4/6`)
8. **Proposed Ability ID:** `ABILITY_STAGE_HAZARD` (*Tangled Sandbag*)
9. **Actual Canonical Ability Definition (`src/engine/abilities.ts`):**
   - **`ABILITY_STAGE_HAZARD` DOES NOT EXIST** in `CANONICAL_ABILITY_CATALOG` or `ALL_OFFICIAL_ABILITIES_CATALOG`!
   - Furthermore, there is **no `END_OF_SHIFT` damage ability** anywhere in `CANONICAL_ABILITY_CATALOG`. The only `RANDOM_ENEMY_CHARACTER` damage ability in the catalog is `ABILITY_UNATTENDED_RODENT` (**NO shift coverage** — [abilities.ts:365-373](./src/engine/abilities.ts#L365-L373): `trigger: 'ON_CLOCK_OUT'`, `targetFilter: 'RANDOM_ENEMY_CHARACTER'`, `effectType: 'DAMAGE'`, `primaryValue: 2`), and the only reactive 1-damage ability is `ABILITY_HEAVY_FLIGHT_CASE` (**Rapid Return** — [abilities.ts:288-296](./src/engine/abilities.ts#L288-L296): `trigger: 'ON_DAMAGE_TAKEN'`, `targetFilter: 'ATTACKER'`, `effectType: 'DAMAGE'`, `primaryValue: 1`).
10. **Actual Trigger:** None (`ABILITY_STAGE_HAZARD` is undefined).
11. **Actual Effect and Target Behavior:** If validated via `cardCompatibilityValidator.ts:249`, `ABILITY_STAGE_HAZARD` is rejected as an unknown ability ID and stripped (`abilities: []`), turning Dean Evelyn Frost into a vanilla `4/6` with no ability!
12. **Actual Duration and Expiration:** N/A.
13. **Works on This Card Type?** **No** (ability ID does not exist).
14. **Proposed Target Filter Valid?** `'RANDOM_ENEMY_CHARACTER'` is a valid `TargetFilter` in `abilities.ts:92` and `resolveAbilityEffect` (`abilities.ts:1724-1762`), **but** no catalog ability pairs `END_OF_SHIFT` + `DAMAGE` + `RANDOM_ENEMY_CHARACTER`.
15. **Printed Rules Text Accurately Describes Effect?** **No** (describes an unimplemented catalog entry).
16. **Representable by Existing Creation Schema?** **No** — cannot select `"Tangled Sandbag"` or `ABILITY_STAGE_HAZARD` in `CreatePlayableCardModal.tsx` or `cardBridge.ts`.
17. **Existing Engine Pathways Execute Effect Correctly?** While `turn_manager.ts:1401` dispatches `END_OF_SHIFT` and `abilities.ts:1724` resolves `DAMAGE` on `RANDOM_ENEMY_CHARACTER` (splashing to enemy Player Health if 0 enemy units exist!), no canonical catalog entry exists for it.
18. **Existing Tests / Evidence:** `OFFICIAL_ABILITIES_CATALOG` verification in [official_ability_renaming.test.ts:35-68](./src/engine/tests/official_ability_renaming.test.ts#L35-L68) confirms only 25+8=33 official presets exist.
19. **Conflicts with Approved Mechanics or HOLD Decisions:** Invents a non-existent catalog ability ID (`ABILITY_STAGE_HAZARD`). Zero HOLD conflicts.
20. **Recommended Disposition:** **`NEW MECHANIC REQUIRED`** — Requires Director decision in `STAGE9_OFFICIAL_SET_1_UNRESOLVED_DESIGN_DECISIONS.md`: either **(Option A)** approve registering `ABILITY_STAGE_HAZARD` (`END_OF_SHIFT`, `DAMAGE: 1`, `RANDOM_ENEMY_CHARACTER`) in `CANONICAL_ABILITY_CATALOG`, OR **(Option B)** reassign Dean Evelyn Frost to an existing canonical ability such as `ABILITY_HEAVY_FLIGHT_CASE` (**Rapid Return**: *"Whenever this character takes damage, deal 1 damage to the attacker"*) or `ABILITY_EXPOSÉ_REPORT` (**Boss Dirt**: *"On Deploy: Deal 2 damage to the enemy Supervisor"*).

---

#### Card #4 — `bw-s1-004`: **Sloane Mercer, Master Scheduler**
1. **Proposed Card ID:** `bw-s1-004`
2. **Proposed Name:** Sloane Mercer, Master Scheduler
3. **Card Type:** `CHARACTER` (Rarity: `SUPERVISOR`)
4. **Department:** `BOOKING` (UI Label: `"CHAOS"`)
5. **Classification / Subtype:** `SUPERVISOR` (`isSupervisor: true`, `isWorkStudy: false`, `subtype: 'SUPERVISOR'`)
6. **Shift Cost:** `5`
7. **Attack and Health / Equipment Bonuses:** Attack `3`, Health `5` (`3/5`)
8. **Proposed Ability ID:** `ABILITY_CLIPBOARD_AUDIT` (*Equipment Audit*)
9. **Actual Canonical Ability Definition (`src/engine/abilities.ts`):**
   - **`ABILITY_CLIPBOARD_AUDIT` DOES NOT EXIST** in `CANONICAL_ABILITY_CATALOG` or `ALL_OFFICIAL_ABILITIES_CATALOG`!
   - The actual card-draw abilities in `CANONICAL_ABILITY_CATALOG` are:
     1. `ABILITY_EXPRESS_CHECKOUT` (**Express Checkout** — [abilities.ts:213-221](./src/engine/abilities.ts#L213-L221): `trigger: 'ON_DEPLOY'`, `targetFilter: 'SELF'`, `effectType: 'DRAW_CARDS'`, `primaryValue: 1`, `customDescription: 'Draw 1 card.'`)
     2. `ABILITY_MYSTERY_USB_DRIVE` (**Random Spotify Playlist** — [abilities.ts:374-382](./src/engine/abilities.ts#L374-L382): `trigger: 'ON_DEPLOY'`, `targetFilter: 'SELF'`, `effectType: 'DRAW_CARDS'`, `primaryValue: 1`)
10. **Actual Trigger:** None (`ABILITY_CLIPBOARD_AUDIT` is undefined; existing draw abilities use `ON_DEPLOY`).
11. **Actual Effect and Target Behavior:** With `ABILITY_CLIPBOARD_AUDIT`, validation strips the unknown ability and deploys Sloane as a vanilla `3/5`.
12. **Actual Duration and Expiration:** Instantaneous on `ON_DEPLOY` if using `ABILITY_EXPRESS_CHECKOUT`.
13. **Works on This Card Type?** **No** with `ABILITY_CLIPBOARD_AUDIT`; **Yes** if reassigned to `ABILITY_EXPRESS_CHECKOUT` or `ABILITY_RABBIT_IN_A_HAT` (`ON_SPELL_CAST`: give friendly characters `+1` Attack permanently).
14. **Proposed Target Filter Valid?** **No** — `'NONE'` is NOT a valid `TargetFilter` in [src/engine/abilities.ts:78-98](./src/engine/abilities.ts#L78-L98) or [src/engine/card_importer.ts:93-99](./src/engine/card_importer.ts#L93-L99)! Draw abilities in `abilities.ts` use `targetFilter: 'SELF'`, which `resolveAutoTargetForAbility` and `isTargetLegal` (`abilities.ts:1166-1172`) resolve safely.
15. **Printed Rules Text Accurately Describes Effect?** **No** (describes a non-existent `START_OF_SHIFT` draw ability).
16. **Representable by Existing Creation Schema?** **No** with `ABILITY_CLIPBOARD_AUDIT`; **Yes** if reassigned to `ABILITY_EXPRESS_CHECKOUT` or `ABILITY_RABBIT_IN_A_HAT`.
17. **Existing Engine Pathways Execute Effect Correctly?** Only if reassigned to an existing canonical ability (`ABILITY_EXPRESS_CHECKOUT` or `ABILITY_RABBIT_IN_A_HAT`), or if a new `START_OF_SHIFT` draw ability is approved.
18. **Existing Tests / Evidence:** [abilities.test.ts:66-76](./src/engine/tests/abilities.test.ts#L66-L76), [gate2_corrective_abilities.test.ts:1545-1600](./src/engine/tests/gate2_corrective_abilities.test.ts#L1545-L1600).
19. **Conflicts with Approved Mechanics or HOLD Decisions:** Invents a non-existent ability ID (`ABILITY_CLIPBOARD_AUDIT`) and non-existent target filter (`'NONE'`). Zero HOLD conflicts.
20. **Recommended Disposition:** **`REASSIGN EXISTING ABILITY`** — For a spell-centric `BOOKING` Supervisor, reassign Sloane Mercer to **`ABILITY_RABBIT_IN_A_HAT` (`Rabbit in a Hat` — `ON_SPELL_CAST`: *"Whenever you cast an Incident spell, give your characters on the battlefield +1 Attack permanently"*)** or **`ABILITY_EXPRESS_CHECKOUT` (`Express Checkout` — `ON_DEPLOY`: *"When deployed, draw 1 card"*)**. *(Alternatively, if repeatable `START_OF_SHIFT` Draw 1 is desired, it is listed as a Director decision option in `STAGE9_OFFICIAL_SET_1_UNRESOLVED_DESIGN_DECISIONS.md`).*

---

#### Card #5 — `bw-s1-005`: **Director Zeke "The Void" Sterling**
1. **Proposed Card ID:** `bw-s1-005`
2. **Proposed Name:** Director Zeke "The Void" Sterling
3. **Card Type:** `CHARACTER` (Rarity: `SUPERVISOR`)
4. **Department:** `CHAOS` (UI Label: `"1/1"`)
5. **Classification / Subtype:** `SUPERVISOR` (`isSupervisor: true`, `isWorkStudy: false`, `subtype: 'SUPERVISOR'`)
6. **Shift Cost:** `7`
7. **Attack and Health / Equipment Bonuses:** Attack `5`, Health `6` (`5/6`)
8. **Proposed Ability ID:** `ABILITY_OVERLOAD_CIRCUIT` (*Lost the Key*) + Keyword: `Rush`
9. **Actual Canonical Ability Definition (`src/engine/abilities.ts`):**
   - **`ABILITY_OVERLOAD_CIRCUIT` DOES NOT EXIST** in `CANONICAL_ABILITY_CATALOG` or `ALL_OFFICIAL_ABILITIES_CATALOG`!
   - The only AoE damage ability in `CANONICAL_ABILITY_CATALOG` is `ABILITY_HOT_LIGHTS` (**Cap Stone Order** — [abilities.ts:332-340](./src/engine/abilities.ts#L332-L340): `trigger: 'ON_PLAY'`, `targetFilter: 'ALL_CHARACTERS'`, `effectType: 'DAMAGE'`, `primaryValue: 2`, `customDescription: 'Deal 2 damage to all characters on the battlefield.'`).
   - **Critical Engine Detail on `ABILITY_HOT_LIGHTS` on a `CHARACTER`:** In [actions.ts:834-861](./src/engine/actions.ts#L834-L861), a `CHARACTER` played from hand is pushed onto `active.battlefield` at line `834` **before** `dispatchTriggers(state, 'ON_PLAY', ...)` runs at line `857`. Therefore, a `CHARACTER` with `ABILITY_HOT_LIGHTS` (`ALL_CHARACTERS`) deals `2` damage to **all** characters on the battlefield **including itself** upon entry (reducing a `5/6` to `5/4`), as documented in [STAGE_7_CARD_MECHANICS_AUDIT.md:210](./STAGE_7_CARD_MECHANICS_AUDIT.md#L210) for `DRE FRONT`!
10. **Actual Trigger:** None (`ABILITY_OVERLOAD_CIRCUIT` is undefined).
11. **Actual Effect and Target Behavior:** Unknown ability ID is stripped by `cardCompatibilityValidator.ts`.
12. **Actual Duration and Expiration:** N/A.
13. **Works on This Card Type?** Keyword `Rush` works (`isRush: true`, allowing Zeke to attack an enemy character immediately on the turn he is deployed from hand), **but** `ABILITY_OVERLOAD_CIRCUIT` does not exist.
14. **Proposed Target Filter Valid?** `'ALL_ENEMY_CHARACTERS'` is a valid `TargetFilter` in `abilities.ts:83` and `resolveAbilityEffect` (`abilities.ts:1617-1620` handles one-sided enemy AoE damage!), **but** no entry in `CANONICAL_ABILITY_CATALOG` uses `DAMAGE` + `ALL_ENEMY_CHARACTERS`.
15. **Printed Rules Text Accurately Describes Effect?** **No** (references non-existent `Lost the Key` / `ABILITY_OVERLOAD_CIRCUIT`, and proposal note at line 143 erroneously claimed Zeke has a 1-turn Booking Queue delay when played from hand, contradicting `Rush`).
16. **Representable by Existing Creation Schema?** **No** without either adding `ABILITY_OVERLOAD_CIRCUIT` or reassigning to an existing ability (`ABILITY_HOT_LIGHTS` or `ABILITY_SHORT_CIRCUIT`).
17. **Existing Engine Pathways Execute Effect Correctly?** `resolveAbilityEffect` (`abilities.ts:1617-1620`) already supports `effectType: 'DAMAGE'` with `targetFilter: 'ALL_ENEMY_CHARACTERS'`, and `Rush` (`combat.ts:91-95`) works on deploy from hand, but the catalog entry `ABILITY_OVERLOAD_CIRCUIT` is missing.
18. **Existing Tests / Evidence:** [combat.test.ts:641-698](./src/engine/tests/combat.test.ts#L641-L698) (`Rush`), [gate2_capability_repair.test.ts:548-587](./src/engine/tests/gate2_capability_repair.test.ts#L548-L587) (`ABILITY_HOT_LIGHTS`).
19. **Conflicts with Approved Mechanics or HOLD Decisions:** Invents non-existent ability ID `ABILITY_OVERLOAD_CIRCUIT`. Zero HOLD conflicts.
20. **Recommended Disposition:** **`NEW MECHANIC REQUIRED`** — Flagged for Director decision in `STAGE9_OFFICIAL_SET_1_UNRESOLVED_DESIGN_DECISIONS.md`: either **(Option A)** approve adding `ABILITY_OVERLOAD_CIRCUIT` (`ON_PLAY`, `DAMAGE: 1`, `ALL_ENEMY_CHARACTERS`) to `CANONICAL_ABILITY_CATALOG`, OR **(Option B)** reassign Director Zeke to existing `ABILITY_HOT_LIGHTS` (**Cap Stone Order**: `2` damage to all characters, increasing base Health to `5/8` so he survives his own `2`-damage entry wave at `5/6`) or `ABILITY_DISCIPLINARY_DISMISSAL` (**Shift Exchange**: destroy target enemy character on play).

---

### SECTION B: CHARACTERS — WORK STUDY & FACULTY (Cards #6 – #19)

#### Card #6 — `bw-s1-006`: **Lobby Check-In Monitor**
1. **Proposed Card ID:** `bw-s1-006`
2. **Proposed Name:** Lobby Check-In Monitor
3. **Card Type:** `CHARACTER` (Rarity: `COMMON`)
4. **Department:** `ADMIN` (UI Label: `"Tech"`)
5. **Classification / Subtype:** `WORK_STUDY` (`isWorkStudy: true`, `subtype: 'WORK_STUDY'`)
6. **Shift Cost:** `1`
7. **Attack and Health / Equipment Bonuses:** Attack `1`, Health `3` (`1/3`)
8. **Proposed Ability ID:** `ABILITY_DIVINE_LANYARD` (**Successful scan**) + Keyword: `Front Desk Guard`
9. **Actual Canonical Ability Definition (`src/engine/abilities.ts:394-402`):**
   - `abilityId: 'ABILITY_DIVINE_LANYARD'`, `name: 'Successful scan'`, `trigger: 'ON_DEPLOY'`, `targetFilter: 'SELF'`, `effectType: 'BUFF_STAT'`, `primaryValue: 0`, `customDescription: 'Block the first incoming damage.'`
10. **Actual Trigger:** `ON_DEPLOY` (fires whenever the character enters the battlefield, whether played directly from hand at `actions.ts:871` or deployed from the Booking Queue at `turn_manager.ts:1064`).
11. **Actual Effect and Target Behavior:** When `resolveAbilityEffect` executes `BUFF_STAT` for `ABILITY_DIVINE_LANYARD` on `SELF` ([abilities.ts:1885-1888](./src/engine/abilities.ts#L1885-L1888)), it calls `grantFirstDamageShield(slot.card, sourceInstanceId)` (`hasFirstDamageShield = true`). Because `primaryValue` is `0` and `secondaryValue` is `undefined`, it does **not** grant a `+1` Health buffer (`staminaBuffer` remains `0`). The character enters at `1/3` with `isFrontDeskGuard = true` and `hasFirstDamageShield = true`, absorbing the first positive combat or spell damage instance (`0` damage taken).
12. **Actual Duration and Expiration:** Shield persists until consumed by the first positive incoming damage event (`consumeFirstDamageShield` in `combat.ts:415` or `abilities.ts:1639, 1698`) or removed by Silence (`state.ts:1170`).
13. **Works on This Card Type (`CHARACTER`)?** **Yes.** `ON_DEPLOY` with `targetFilter: 'SELF'` resolves `{ type: 'CHARACTER', characterInstanceId: sourceInstanceId }` (`abilities.ts:2401`) and grants `hasFirstDamageShield = true` to the character on the battlefield.
14. **Proposed Target Filter Valid?** **Yes** (`'SELF'`, automatic).
15. **Printed Rules Text Accurately Describes Effect?** **Partially Inaccurate:** Proposal printed text claimed *"Enters with a +1 Health buffer and blocks the first incoming damage."* In reality, `ABILITY_DIVINE_LANYARD` grants `+0` Health buffer and **only** blocks the first incoming damage.
16. **Representable by Existing Creation Schema?** **Yes**, via `abilityId: 'ABILITY_DIVINE_LANYARD'`, `abilityName: 'Successful scan'`, and `keywords: ['Front Desk Guard']`.
17. **Existing Engine Pathways Execute Effect Correctly?** **Yes.**
18. **Existing Tests / Evidence:** [gate2_capability_repair.test.ts:233-348](./src/engine/tests/gate2_capability_repair.test.ts#L233-L348).
19. **Conflicts with Approved Mechanics or HOLD Decisions:** Zero HOLD conflicts; only the erroneous `"+1 Health buffer"` phrase in the proposed card text needs removal.
20. **Recommended Disposition:** **`CORRECT TEXT`** — Keep `bw-s1-006` with `ABILITY_DIVINE_LANYARD` + `Front Desk Guard`, and correct the printed rules text to: *"Front Desk Guard. Successful scan: On Deploy, gain a shield that blocks the first incoming damage."*

---

#### Card #7 — `bw-s1-007`: **Double-Shift Trainee**
1. **Proposed Card ID:** `bw-s1-007`
2. **Proposed Name:** Double-Shift Trainee
3. **Card Type:** `CHARACTER` (Rarity: `COMMON`)
4. **Department:** `TECH` (UI Label: `"Student"`)
5. **Classification / Subtype:** `WORK_STUDY` (`isWorkStudy: true`, `subtype: 'WORK_STUDY'`)
6. **Shift Cost:** `1`
7. **Attack and Health / Equipment Bonuses:** Attack `1`, Health `1` (`1/1`)
8. **Proposed Ability ID:** `ABILITY_INTERN_SURGE` (*Shadowing*)
9. **Actual Canonical Ability Definition (`src/engine/abilities.ts`):**
   - **`ABILITY_INTERN_SURGE` DOES NOT EXIST** in `CANONICAL_ABILITY_CATALOG` or `ALL_OFFICIAL_ABILITIES_CATALOG`!
   - Furthermore, **`SUMMON_TOKEN` DOES NOT EXIST** in `EffectType` ([abilities.ts:57-74](./src/engine/abilities.ts#L57-L74)), `VALID_EFFECTS` ([card_importer.ts:87-92](./src/engine/card_importer.ts#L87-L92)), or `resolveAbilityEffect`! There is zero token-summoning code anywhere in the Booking Wars engine.
10. **Actual Trigger:** None (`ABILITY_INTERN_SURGE` is undefined).
11. **Actual Effect and Target Behavior:** Unknown ability ID is stripped by `cardCompatibilityValidator.ts`, leaving a vanilla 1-cost `1/1`.
12. **Actual Duration and Expiration:** N/A.
13. **Works on This Card Type?** **No** (mechanic does not exist).
14. **Proposed Target Filter Valid?** **No** (`'NONE'` is not a valid `TargetFilter` in `abilities.ts:78-98`).
15. **Printed Rules Text Accurately Describes Effect?** **No** (describes an unimplemented token-summoning mechanic).
16. **Representable by Existing Creation Schema?** **No.**
17. **Existing Engine Pathways Execute Effect Correctly?** **No** — token generation into `queue` or `battlefield` is not implemented in `abilities.ts`.
18. **Existing Tests / Evidence:** `EffectType` union in [src/engine/abilities.ts:57-74](./src/engine/abilities.ts#L57-L74).
19. **Conflicts with Approved Mechanics or HOLD Decisions:** Invents a non-existent `SUMMON_TOKEN` engine effect and `ABILITY_INTERN_SURGE` ID. Zero HOLD conflicts.
20. **Recommended Disposition:** **`NEW MECHANIC REQUIRED`** — Flagged in `STAGE9_OFFICIAL_SET_1_UNRESOLVED_DESIGN_DECISIONS.md` for Director ruling: either **(Option A)** approve implementing a new `SUMMON_TOKEN` effect and `ABILITY_INTERN_SURGE`, OR **(Option B)** reassign `bw-s1-007` to an existing 1-cost Work Study synergy ability such as `ABILITY_GRADUATING` (**Graduating** — `ON_CLOCK_OUT`: *"When this card clocks out, give a random friendly character on the battlefield +1/+2 permanently"*) or `ABILITY_FAST_TRACK` (**Fast Track** — `ON_DEPLOY`: *"Reduce the countdown of all tickets currently in your Booking Queue by 1 turn"*).

---

#### Card #8 — `bw-s1-008`: **Overnight Return Clerk**
1. **Proposed Card ID:** `bw-s1-008`
2. **Proposed Name:** Overnight Return Clerk
3. **Card Type:** `CHARACTER` (Rarity: `COMMON`)
4. **Department:** `FACILITIES` (UI Label: `"Anti Workstudy"`)
5. **Classification / Subtype:** `WORK_STUDY` (`isWorkStudy: true`, `subtype: 'WORK_STUDY'`)
6. **Shift Cost:** `2`
7. **Attack and Health / Equipment Bonuses:** Attack `2`, Health `2` (`2/2`)
8. **Proposed Ability ID:** `ABILITY_CABLE_TANGLE` (*Untidy Return*)
9. **Actual Canonical Ability Definition (`src/engine/abilities.ts`):**
   - **`ABILITY_CABLE_TANGLE` DOES NOT EXIST** in `CANONICAL_ABILITY_CATALOG` or `ALL_OFFICIAL_ABILITIES_CATALOG`!
   - Furthermore, **`DEBUFF_TARGET_ATTACK` DOES NOT EXIST** in `EffectType` ([abilities.ts:57-74](./src/engine/abilities.ts#L57-L74)). In `resolveAbilityEffect` (`case 'BUFF_STAT'` at [abilities.ts:1849-1882](./src/engine/abilities.ts#L1849-L1882)), `applyBuffToSlot` explicitly checks `if (effBuff > 0)` and `if (staBuff > 0)`, and only searches `friendly.battlefield` (`abilities.ts:1937`)! Therefore, the engine currently has **zero support for reducing an enemy character's Attack**!
10. **Actual Trigger:** None (`ABILITY_CABLE_TANGLE` is undefined).
11. **Actual Effect and Target Behavior:** Unknown ability ID is stripped by `cardCompatibilityValidator.ts`, leaving a vanilla 2-cost `2/2`.
12. **Actual Duration and Expiration:** N/A.
13. **Works on This Card Type?** **No** (mechanic does not exist).
14. **Proposed Target Filter Valid?** `'ANY_ENEMY_CHARACTER'` is a valid `TargetFilter`, but `BUFF_STAT` at `abilities.ts:1937` only looks up `friendly.battlefield.find(...)` and ignores `effBuff <= 0`.
15. **Printed Rules Text Accurately Describes Effect?** **No** (describes an unimplemented enemy Attack-debuff mechanic).
16. **Representable by Existing Creation Schema?** **No.**
17. **Existing Engine Pathways Execute Effect Correctly?** **No.**
18. **Existing Tests / Evidence:** [src/engine/abilities.ts:1841-1946](./src/engine/abilities.ts#L1841-L1946) (`BUFF_STAT` implementation).
19. **Conflicts with Approved Mechanics or HOLD Decisions:** Invents a non-existent `DEBUFF_TARGET_ATTACK` effect and `ABILITY_CABLE_TANGLE` ID. Zero HOLD conflicts.
20. **Recommended Disposition:** **`NEW MECHANIC REQUIRED`** — Flagged in `STAGE9_OFFICIAL_SET_1_UNRESOLVED_DESIGN_DECISIONS.md` for Director ruling: either **(Option A)** approve implementing enemy Attack debuffs in `BUFF_STAT` + `ABILITY_CABLE_TANGLE`, OR **(Option B)** reassign `bw-s1-008` to an existing canonical disruption ability such as `ABILITY_FADER_CORRODER` (**Fader Corroder** — `ON_PLAY`: *"Silence target enemy character and exhaust them"*) or `ABILITY_RESERVATION_HOLD` (**Pending Approval** — `ON_PLAY`: *"Delay target opposing queue ticket by +1 turn"*).

---

#### Card #9 — `bw-s1-009`: **Boom Pole Accompanist**
1. **Proposed Card ID:** `bw-s1-009`
2. **Proposed Name:** Boom Pole Accompanist
3. **Card Type:** `CHARACTER` (Rarity: `COMMON`)
4. **Department:** `TECH` (UI Label: `"Student"`)
5. **Classification / Subtype:** `WORK_STUDY` (`isWorkStudy: true`, `subtype: 'WORK_STUDY'`)
6. **Shift Cost:** `2`
7. **Attack and Health / Equipment Bonuses:** Attack `2`, Health `2` (`2/2`)
8. **Proposed Ability ID:** `ABILITY_ACTING_STUDENT` (**Acting Student**)
9. **Actual Canonical Ability Definition (`src/engine/abilities.ts:554-564`):**
   - `abilityId: 'ABILITY_ACTING_STUDENT'`, `name: 'Acting Student'`, `trigger: 'START_OF_COMBAT'`, `targetFilter: 'ANOTHER_RANDOM_FRIENDLY_CHARACTER'`, `effectType: 'BUFF_STAT'`, `primaryValue: 2`, `secondaryValue: 2`, `duration: 'PERMANENT'`, `customDescription: 'Start of Combat: Give another random card on the battlefield +2/+2.'`
10. **Actual Trigger:** `START_OF_COMBAT` (fires when this character declares an attack in `combat.ts:300-306`, **not** `ON_PLAY`).
11. **Actual Effect and Target Behavior:** Automatically selects **another random living friendly character** on `friendly.battlefield` (`s.card.instanceId !== sourceInstanceId`, [abilities.ts:1906-1915](./src/engine/abilities.ts#L1906-L1915)) and grants **`+2` Attack and `+2` Health permanently**. Does not require manual targeting (`requiresManualTarget` is falsy) and can buff any other friendly character on the battlefield (not restricted to Work Study). If attacking alone, safely logs `"had no other friendly characters to buff"`.
12. **Actual Duration and Expiration:** `PERMANENT`.
13. **Works on This Card Type (`CHARACTER`)?** **Yes.**
14. **Proposed Target Filter Valid?** **Mismatched in Proposal:** Proposal claimed `targetFilter: 'FRIENDLY_WORK_STUDY'`, `requiresManualTarget: true`. The actual canonical ability uses `targetFilter: 'ANOTHER_RANDOM_FRIENDLY_CHARACTER'`, `requiresManualTarget: false`, which is valid and tested.
15. **Printed Rules Text Accurately Describes Effect?** **No.** Proposal text claimed *"When played, give a friendly Work Study character on the floor +1/+2 permanently"*, whereas `ABILITY_ACTING_STUDENT` actually does: *"Start of Combat: Whenever this character attacks, give another random friendly character on the battlefield +2/+2 permanently."* *(Note: If an `ON_DEPLOY` manual `+1/+1` friendly buff is preferred on a 2-drop, `ABILITY_FIELD_PROMOTION` / `Extra Pin` does `ON_DEPLOY`: Give a friendly character `+1/+1` permanently).*
16. **Representable by Existing Creation Schema?** **Yes**, via `abilityId: 'ABILITY_ACTING_STUDENT'`, `abilityName: 'Acting Student'`.
17. **Existing Engine Pathways Execute Effect Correctly?** **Yes.**
18. **Existing Tests / Evidence:** [gate2_corrective_abilities.test.ts:919-970](./src/engine/tests/gate2_corrective_abilities.test.ts#L919-L970) (`C.1–C.3`).
19. **Conflicts with Approved Mechanics or HOLD Decisions:** Proposal text contradicted the approved Stage 7 Gate 2 specification of `ABILITY_ACTING_STUDENT`. Zero HOLD conflicts.
20. **Recommended Disposition:** **`CORRECT TEXT`** — Keep `ABILITY_ACTING_STUDENT` (**Acting Student**) on `bw-s1-009` and correct its printed rules text to: *"Acting Student: Start of Combat — Whenever this character declares an attack, give another random friendly character on the battlefield +2/+2 permanently."* *(Or, if an immediate deploy buff is preferred, use `ABILITY_FIELD_PROMOTION` / `Extra Pin`: *"On Deploy: Give a target friendly character +1/+1 permanently."*).*

---

#### Card #10 — `bw-s1-010`: **Cage Barcode Scanner**
1. **Proposed Card ID:** `bw-s1-010`
2. **Proposed Name:** Cage Barcode Scanner
3. **Card Type:** `CHARACTER` (Rarity: `COMMON`)
4. **Department:** `ADMIN` (UI Label: `"Tech"`)
5. **Classification / Subtype:** `WORK_STUDY` (`isWorkStudy: true`, `subtype: 'WORK_STUDY'`)
6. **Shift Cost:** `2`
7. **Attack and Health / Equipment Bonuses:** Attack `2`, Health `3` (`2/3`)
8. **Proposed Ability ID:** `ABILITY_EXPRESS_CHECKOUT` (**Express Checkout**)
9. **Actual Canonical Ability Definition (`src/engine/abilities.ts:213-221`):**
   - `abilityId: 'ABILITY_EXPRESS_CHECKOUT'`, `name: 'Express Checkout'`, `trigger: 'ON_DEPLOY'`, `targetFilter: 'SELF'`, `effectType: 'DRAW_CARDS'`, `primaryValue: 1`, `customDescription: 'Draw 1 card.'`
10. **Actual Trigger:** `ON_DEPLOY`. **Important Timing Distinction:** In [actions.ts:871](./src/engine/actions.ts#L871) and [turn_manager.ts:1064](./src/engine/turn_manager.ts#L1064), `ON_DEPLOY` fires **both** when a character is deployed directly from hand (`PLAY_CARD` / `DEPLOY_CARD`) **and** when it resolves onto the battlefield from the Booking Queue (`QUEUE_CARD` expiration)!
11. **Actual Effect and Target Behavior:** Draws `1` card from `friendly.deck` into `friendly.hand` (burning to `breakroom` if `hand.length >= 8`, or applying burnout fatigue if `deck.length === 0`, [abilities.ts:1948-1972](./src/engine/abilities.ts#L1948-L1972)).
12. **Actual Duration and Expiration:** Instantaneous one-shot draw on deployment.
13. **Works on This Card Type (`CHARACTER`)?** **Yes.**
14. **Proposed Target Filter Valid?** Proposal listed `targetFilter: 'NONE'`, whereas the actual catalog definition uses `targetFilter: 'SELF'` (`requiresManualTarget: false`), which is valid and automatic.
15. **Printed Rules Text Accurately Describes Effect?** **Minor Correction Needed:** Proposal printed text said *"Draw 1 card when this character deploys from the Booking Queue"*, implying it only draws if queued. In the engine (`actions.ts:871`), `ON_DEPLOY` triggers whenever the character deploys to the battlefield (whether played directly from hand or resolved from the Booking Queue).
16. **Representable by Existing Creation Schema?** **Yes**, via `abilityId: 'ABILITY_EXPRESS_CHECKOUT'`, `abilityName: 'Express Checkout'`.
17. **Existing Engine Pathways Execute Effect Correctly?** **Yes.**
18. **Existing Tests / Evidence:** [abilities.test.ts:66-76, 272-357](./src/engine/tests/abilities.test.ts#L66-L76).
19. **Conflicts with Approved Mechanics or HOLD Decisions:** Zero conflicts.
20. **Recommended Disposition:** **`CORRECT TEXT`** — Keep `ABILITY_EXPRESS_CHECKOUT` on `bw-s1-010` and update printed text to: *"Express Checkout: On Deploy, draw 1 card."*

---

#### Card #11 — `bw-s1-011`: **Waitlist Scalper**
1. **Proposed Card ID:** `bw-s1-011`
2. **Proposed Name:** Waitlist Scalper
3. **Card Type:** `CHARACTER` (Rarity: `UNCOMMON`)
4. **Department:** `BOOKING` (UI Label: `"CHAOS"`)
5. **Classification / Subtype:** `WORK_STUDY` (`isWorkStudy: true`, `subtype: 'WORK_STUDY'`)
6. **Shift Cost:** `2`
7. **Attack and Health / Equipment Bonuses:** Attack `3`, Health `1` (`3/1`)
8. **Proposed Ability ID:** `ABILITY_CABLE_WHIP` (*Late Return*) + Keyword: `Infiltration`
9. **Actual Canonical Ability Definition (`src/engine/abilities.ts`):**
   - **`ABILITY_CABLE_WHIP` DOES NOT EXIST** in `CANONICAL_ABILITY_CATALOG` or `ALL_OFFICIAL_ABILITIES_CATALOG`!
   - Searching `abilities.ts` confirms there are two canonical abilities that fit this aggressive burn/attack slot:
     1. `ABILITY_EXPOSÉ_REPORT` (**Boss Dirt** — [abilities.ts:310-318](./src/engine/abilities.ts#L310-L318): `trigger: 'ON_DEPLOY'`, `targetFilter: 'ENEMY_SUPERVISOR'`, `effectType: 'DAMAGE'`, `primaryValue: 2`, `customDescription: 'Deal 2 damage to enemy Supervisor.'`)
     2. `ABILITY_ROLLING_SOUND` (**Pin Over ride** — [abilities.ts:321-331](./src/engine/abilities.ts#L321-L331): `trigger: 'ON_ATTACK'`, `targetFilter: 'ALL_FRIENDLY_CHARACTERS'`, `effectType: 'BUFF_STAT'`, `primaryValue: 1`, `secondaryValue: 0`, `duration: 'UNTIL_END_OF_TURN'`, `customDescription: 'Whenever this character attacks, friendly characters gain +1 Power this turn.'`)
10. **Actual Trigger:** None (`ABILITY_CABLE_WHIP` is undefined).
11. **Actual Effect and Target Behavior:** Unknown ability ID is stripped by `cardCompatibilityValidator.ts`.
12. **Actual Duration and Expiration:** N/A.
13. **Works on This Card Type?** Keyword `Infiltration` works (`isInfiltration: true`), **but** `ABILITY_CABLE_WHIP` does not exist.
14. **Proposed Target Filter Valid?** `'ENEMY_SUPERVISOR'` is valid (`ABILITY_EXPOSÉ_REPORT` uses it), or `'ALL_FRIENDLY_CHARACTERS'` (`ABILITY_ROLLING_SOUND` uses it on `ON_ATTACK`).
15. **Printed Rules Text Accurately Describes Effect?** **No** (references non-existent `Late Return` / `ABILITY_CABLE_WHIP`).
16. **Representable by Existing Creation Schema?** **Yes, once reassigned** to `ABILITY_EXPOSÉ_REPORT` (**Boss Dirt**) or `ABILITY_ROLLING_SOUND` (**Pin Over ride**).
17. **Existing Engine Pathways Execute Effect Correctly?** Both `ABILITY_EXPOSÉ_REPORT` (`2` damage to enemy Player Health on deploy) and `ABILITY_ROLLING_SOUND` (`+1` Attack to all friendly characters on attack, including self before combat damage is calculated in `combat.ts:308-314` — which also makes Waitlist Scalper hit for `4` damage when attacking face!) are 100% implemented and verified.
18. **Existing Tests / Evidence:** [abilities.test.ts:122-130](./src/engine/tests/abilities.test.ts#L122-L130) (`ABILITY_EXPOSÉ_REPORT`), [official_ability_renaming.test.ts:461-470](./src/engine/tests/official_ability_renaming.test.ts#L461-L470).
19. **Conflicts with Approved Mechanics or HOLD Decisions:** Invents non-existent ability ID `ABILITY_CABLE_WHIP`. Zero HOLD conflicts.
20. **Recommended Disposition:** **`REASSIGN EXISTING ABILITY`** — Reassign `bw-s1-011` (*Waitlist Scalper*) to **`ABILITY_EXPOSÉ_REPORT` (`Boss Dirt` — `ON_DEPLOY`: *"Infiltration. Boss Dirt: On Deploy, deal 2 damage to the enemy Supervisor."*)** (or `ABILITY_ROLLING_SOUND` / `Pin Over ride`).

---

#### Card #12 — `bw-s1-012`: **Switchboard Triage Tech**
1. **Proposed Card ID:** `bw-s1-012`
2. **Proposed Name:** Switchboard Triage Tech
3. **Card Type:** `CHARACTER` (Rarity: `COMMON`)
4. **Department:** `ADMIN` (UI Label: `"Tech"`)
5. **Classification / Subtype:** `WORK_STUDY` (`isWorkStudy: true`, `subtype: 'WORK_STUDY'`)
6. **Shift Cost:** `3`
7. **Attack and Health / Equipment Bonuses:** Attack `2`, Health `4` (`2/4`)
8. **Proposed Ability ID:** `ABILITY_GAFFER_PATCH` (*Booked Out*) + Keyword: `Front Desk Guard`
9. **Actual Canonical Ability Definition (`src/engine/abilities.ts:224-233`):**
   - **`ABILITY_GAFFER_PATCH` DOES NOT EXIST** — the actual canonical ability ID is **`ABILITY_GAFFER_TAPE_PATCH`** (`name: 'Gaffer Tape Patch'`, `trigger: 'ON_DEPLOY'`, `targetFilter: 'ANY_FRIENDLY_CHARACTER'`, `effectType: 'HEAL_STAMINA'`, `primaryValue: 3`, `requiresManualTarget: true`, `customDescription: 'Restore 3 Health to target friendly character.'`).
10. **Actual Trigger:** `ON_DEPLOY` (fires when deployed from hand or Booking Queue). Note that because `ABILITY_GAFFER_TAPE_PATCH` has `trigger: 'ON_DEPLOY'` (not `ON_PLAY`), `actions.ts:350` does **not** block playing Switchboard Triage Tech onto an empty board — when deployed, `dispatchTriggers(state, 'ON_DEPLOY', ...)` finds Switchboard Triage Tech itself on `friendly.battlefield` (at `4/4` full health) plus any other friendly characters!
11. **Actual Effect and Target Behavior:** Prompts the player to select a friendly character on the battlefield (`ANY_FRIENDLY_CHARACTER`) and restores up to `3` Health, clamped to `maxHealth` ([abilities.ts:1785-1792](./src/engine/abilities.ts#L1785-L1792)).
12. **Actual Duration and Expiration:** Permanent Health restoration (up to `maxHealth`).
13. **Works on This Card Type (`CHARACTER`)?** **Yes**, once the typo ID `ABILITY_GAFFER_PATCH` is corrected to `ABILITY_GAFFER_TAPE_PATCH`.
14. **Proposed Target Filter Valid?** **Yes** (`'ANY_FRIENDLY_CHARACTER'`, `requiresManualTarget: true`).
15. **Printed Rules Text Accurately Describes Effect?** Proposal used a non-existent ability name (`Booked Out` instead of `Gaffer Tape Patch`) and said `When played` instead of `On Deploy`.
16. **Representable by Existing Creation Schema?** **Yes**, via `abilityId: 'ABILITY_GAFFER_TAPE_PATCH'`, `abilityName: 'Gaffer Tape Patch'`, and `keywords: ['Front Desk Guard']`.
17. **Existing Engine Pathways Execute Effect Correctly?** **Yes.**
18. **Existing Tests / Evidence:** [official_ability_renaming.test.ts:53, 581-606](./src/engine/tests/official_ability_renaming.test.ts#L53).
19. **Conflicts with Approved Mechanics or HOLD Decisions:** Note that HOLD Q6 applies only to `bw-c-022` (*Emergency Coffee Stash*), whose printed text said *"target friendly Work Study"*. Using `ABILITY_GAFFER_TAPE_PATCH` on a new Character whose text explicitly says *"target friendly character"* has zero HOLD conflicts.
20. **Recommended Disposition:** **`REASSIGN EXISTING ABILITY`** — Correct the misspelled ability ID from `ABILITY_GAFFER_PATCH` (`Booked Out`) to the canonical **`ABILITY_GAFFER_TAPE_PATCH` (`Gaffer Tape Patch`)**, with printed text: *"Front Desk Guard. Gaffer Tape Patch: On Deploy, restore 3 Health to target friendly character."*

---

#### Card #13 — `bw-s1-013`: **Overdue Gear Collector**
1. **Proposed Card ID:** `bw-s1-013`
2. **Proposed Name:** Overdue Gear Collector
3. **Card Type:** `CHARACTER` (Rarity: `UNCOMMON`)
4. **Department:** `FACILITIES` (UI Label: `"Anti Workstudy"`)
5. **Classification / Subtype:** `WORK_STUDY` (`isWorkStudy: true`, `subtype: 'WORK_STUDY'`)
6. **Shift Cost:** `3`
7. **Attack and Health / Equipment Bonuses:** Attack `3`, Health `3` (`3/3`)
8. **Proposed Ability ID:** `ABILITY_RED_TAPE` (*No Renewal*)
9. **Actual Canonical Ability Definition (`src/engine/abilities.ts`):**
   - **`ABILITY_RED_TAPE` DOES NOT EXIST** in `CANONICAL_ABILITY_CATALOG`!
   - The similarly named `ABILITY_BUREAUCRATIC_RED_TAPE` ([abilities.ts:278-285](./src/engine/abilities.ts#L278-L285)) is **`Late Fines`** (`START_OF_SHIFT`, `MODIFY_SHIFT: 0`), which is **frozen under HOLD Q2**!
   - Furthermore, as noted on Card #8, the engine has **no `DEBUFF_TARGET_ATTACK` effect** and no way to target the defending character specifically during `ON_ATTACK` (`TriggerContext` at [abilities.ts:137-145](./src/engine/abilities.ts#L137-L145) records `attackerSlot`, not `defenderSlot`, when `ON_ATTACK` dispatches in [combat.ts:308-314](./src/engine/combat.ts#L308-L314)).
   - However, the engine **does** have `ABILITY_HEAVY_RIGGING` (**Heavy Rigging** — [abilities.ts:502-510](./src/engine/abilities.ts#L502-L510): *"Takes 1 less damage from all attacks"*), which is implemented in `getIncomingDamageReduction()` at [combat.ts:339-349](./src/engine/combat.ts#L339-L349) (`card.abilities?.some(a => a.name === 'Heavy Rigging')`) and reduces incoming combat damage by `1` both when attacking and when defending!
10. **Actual Trigger:** None (`ABILITY_RED_TAPE` is undefined).
11. **Actual Effect and Target Behavior:** Unknown ability ID is stripped by `cardCompatibilityValidator.ts`.
12. **Actual Duration and Expiration:** N/A.
13. **Works on This Card Type?** **No** with `ABILITY_RED_TAPE`.
14. **Proposed Target Filter Valid?** **No** — during `ON_ATTACK`, `ANY_ENEMY_CHARACTER` with `requiresManualTarget: false` falls back in `resolveAutoTargetForAbility` ([abilities.ts:2423](./src/engine/abilities.ts#L2423)) to `{ type: 'NONE' }`, which fizzles in `isTargetLegal`!
15. **Printed Rules Text Accurately Describes Effect?** **No** (describes an unimplemented defender-debuff trigger).
16. **Representable by Existing Creation Schema?** **No** with `ABILITY_RED_TAPE`.
17. **Existing Engine Pathways Execute Effect Correctly?** **No** — neither `ABILITY_RED_TAPE` nor `ON_ATTACK` defender-attack-reduction exists.
18. **Existing Tests / Evidence:** [combat.ts:308-314, 339-349](./src/engine/tests/combat.test.ts).
19. **Conflicts with Approved Mechanics or HOLD Decisions:** Invents non-existent `ABILITY_RED_TAPE` (and touches the naming domain of HOLD Q2 `ABILITY_BUREAUCRATIC_RED_TAPE`).
20. **Recommended Disposition:** **`NEW MECHANIC REQUIRED`** — Flagged in `STAGE9_OFFICIAL_SET_1_UNRESOLVED_DESIGN_DECISIONS.md` for Director ruling: either **(Option A)** approve implementing an `ON_ATTACK` defender Attack-reduction mechanic (`ABILITY_RED_TAPE`), OR **(Option B)** reassign `bw-s1-013` to an existing canonical ability such as `ABILITY_ROLLING_SOUND` (**Pin Over ride** — `ON_ATTACK`: *"Whenever this character attacks, friendly characters gain +1 Attack this turn"*) or `ABILITY_HEAVY_FLIGHT_CASE` (**Rapid Return** — `ON_DAMAGE_TAKEN`: *"Whenever this character takes damage, deal 1 damage to the attacker"*).

---

#### Card #14 — `bw-s1-014`: **Ghost-Shift Sub**
1. **Proposed Card ID:** `bw-s1-014`
2. **Proposed Name:** Ghost-Shift Sub
3. **Card Type:** `CHARACTER` (Rarity: `UNCOMMON`)
4. **Department:** `CHAOS` (UI Label: `"1/1"`)
5. **Classification / Subtype:** `WORK_STUDY` (`isWorkStudy: true`, `subtype: 'WORK_STUDY'`)
6. **Shift Cost:** `3`
7. **Attack and Health / Equipment Bonuses:** Attack `3`, Health `2` (`3/2`)
8. **Proposed Ability ID:** `ABILITY_FAST_TRACK` (*Fast Track*) + Keyword: `Infiltration`
9. **Actual Canonical Ability Definition (`src/engine/abilities.ts:194-202`):**
   - `abilityId: 'ABILITY_FAST_TRACK'`, `name: 'Fast Track'`, `trigger: 'ON_DEPLOY'`, `targetFilter: 'ALL_FRIENDLY_QUEUE'`, `effectType: 'DISRUPT_QUEUE'`, `primaryValue: -1`, `customDescription: 'Reduce the countdown of all tickets currently in your Booking Queue by 1 turn.'`
   - **Why the Proposal Was Wrong:** The proposal claimed `ABILITY_FAST_TRACK` is `ON_PLAY: GAIN_TEMP_SHIFT (+1 temporary Shift point this turn)`. In reality, `ABILITY_FAST_TRACK` reduces friendly Booking Queue ticket countdowns by `1` turn (which is also subject to **HOLD E-28** when reducing tickets to `0`!), whereas **`+1` temporary Shift Hour on `ON_PLAY` is `ABILITY_EMERGENCY_FUNDING` (`Shift Help` — [abilities.ts:446-453](./src/engine/abilities.ts#L446-L453))!**
10. **Actual Trigger:** `ABILITY_FAST_TRACK` is `ON_DEPLOY`; `ABILITY_EMERGENCY_FUNDING` (`Shift Help`) is `ON_PLAY`.
11. **Actual Effect and Target Behavior:**
    - If left as `ABILITY_FAST_TRACK`: reduces `remainingTurns` of all tickets in `friendly.queue` by `1` (down to `0`, waiting until next `SHIFT_START` per HOLD E-28).
    - If reassigned to `ABILITY_EMERGENCY_FUNDING` (**Shift Help**): on `ON_PLAY`, grants `+1` temporary Shift Hour (`friendly.temporaryShift += 1`, `friendly.currentShift += 1` at [abilities.ts:1975-1980](./src/engine/abilities.ts#L1975-L1980)), which matches the proposal's exact intended design (*"When played, gain 1 temporary Shift point this turn"*) with zero HOLD E-28 dependency!
12. **Actual Duration and Expiration:** Temporary Shift expires at `CLOCK_OUT` ([turn_manager.ts:1509](./src/engine/turn_manager.ts#L1509)).
13. **Works on This Card Type (`CHARACTER`)?** **Yes** (`ABILITY_EMERGENCY_FUNDING` on a `CHARACTER` is explicitly tested in [abilities.test.ts:280-314](./src/engine/tests/abilities.test.ts#L280-L314)!).
14. **Proposed Target Filter Valid?** `ABILITY_EMERGENCY_FUNDING` uses `targetFilter: 'SELF'` (`requiresManualTarget: false`), which is valid on a `CHARACTER`.
15. **Printed Rules Text Accurately Describes Effect?** Proposal text described `ABILITY_EMERGENCY_FUNDING` (**Shift Help**) while mistakenly labeling it `Fast Track` (`ABILITY_FAST_TRACK`).
16. **Representable by Existing Creation Schema?** **Yes**, by selecting `ABILITY_EMERGENCY_FUNDING` (**Shift Help**) + `keywords: ['Infiltration']`.
17. **Existing Engine Pathways Execute Effect Correctly?** **Yes.**
18. **Existing Tests / Evidence:** [abilities.test.ts:280-314](./src/engine/tests/abilities.test.ts#L280-L314), [official_ability_renaming.test.ts:404-412](./src/engine/tests/official_ability_renaming.test.ts#L404-L412).
19. **Conflicts with Approved Mechanics or HOLD Decisions:** Using `ABILITY_FAST_TRACK` would touch HOLD E-28 and do the wrong effect; reassigning to `ABILITY_EMERGENCY_FUNDING` (**Shift Help**) avoids HOLD E-28 completely and executes the exact intended `+1` temporary Shift rebate.
20. **Recommended Disposition:** **`REASSIGN EXISTING ABILITY`** — Reassign `bw-s1-014` (*Ghost-Shift Sub*) from `ABILITY_FAST_TRACK` to **`ABILITY_EMERGENCY_FUNDING` (`Shift Help`)**, with printed text: *"Infiltration. Shift Help: When played, gain 1 temporary Shift Hour this turn."*

---

#### Card #15 — `bw-s1-015`: **Prof. Julian Vance, Acoustic Inspector**
1. **Proposed Card ID:** `bw-s1-015`
2. **Proposed Name:** Prof. Julian Vance, Acoustic Inspector
3. **Card Type:** `CHARACTER` (Rarity: `UNCOMMON`)
4. **Department:** `FACILITIES` (UI Label: `"Anti Workstudy"`)
5. **Classification / Subtype:** `FACULTY` (`subtype: 'FACULTY'`, `isWorkStudy: false`)
6. **Shift Cost:** `4`
7. **Attack and Health / Equipment Bonuses:** Attack `3`, Health `4` (`3/4`)
8. **Proposed Ability ID:** `ABILITY_GRADUATING` (**Graduating**) + Keyword: `Tenured Immunity`
9. **Actual Canonical Ability Definition (`src/engine/abilities.ts:543-553`):**
   - `abilityId: 'ABILITY_GRADUATING'`, `name: 'Graduating'`, `trigger: 'ON_CLOCK_OUT'`, `targetFilter: 'RANDOM_FRIENDLY_CHARACTER'`, `effectType: 'BUFF_STAT'`, `primaryValue: 1`, `secondaryValue: 2`, `duration: 'PERMANENT'`, `customDescription: 'When this card dies, give a friendly card on the battlefield +1/+2.'`
10. **Actual Trigger:** `ON_CLOCK_OUT` (when this character's Health reaches `<= 0` and it moves to the Breakroom).
11. **Actual Effect and Target Behavior:** Gives a **random surviving friendly character on the battlefield `+1/+2` permanently** ([abilities.ts:1926-1935](./src/engine/abilities.ts#L1926-L1935)). It does **NOT** give a target character `-1/-1` on `ON_PLAY`! Furthermore, as proven in Section 2, `BUFF_STAT` ignores negative numbers (`if (effBuff > 0)` / `if (staBuff > 0)`), so no `-1/-1` stat-shrinking mechanic exists in the engine.
12. **Actual Duration and Expiration:** `ABILITY_GRADUATING`'s `+1/+2` deathrattle buff is `PERMANENT`.
13. **Works on This Card Type (`CHARACTER` / `FACULTY`)?** `ABILITY_GRADUATING` works on a `CHARACTER` as an `ON_CLOCK_OUT` `+1/+2` friendly buff, **not** as an `ON_PLAY` `-1/-1` enemy debuff.
14. **Proposed Target Filter Valid?** Proposal claimed `targetFilter: 'ANY_CHARACTER'`, `requiresManualTarget: true` (`'ANY_CHARACTER'` is not even a valid `TargetFilter` in `abilities.ts:78-98`!). Actual `ABILITY_GRADUATING` uses `'RANDOM_FRIENDLY_CHARACTER'`, automatic.
15. **Printed Rules Text Accurately Describes Effect?** **No.** Proposal text claimed *"Tenured Immunity. Graduating: When played, give a target character -1/-1 permanently"*, which completely redefines `ABILITY_GRADUATING` and uses the unresolved HOLD Q8 keyword `Tenured Immunity`.
16. **Representable by Existing Creation Schema?** Only if `ABILITY_GRADUATING` keeps its real `ON_CLOCK_OUT` (`+1/+2` to a random friendly character) behavior or if Prof. Julian Vance is reassigned to an existing disruption ability (`ABILITY_ROOT_CAUSE_ANALYSIS` / `Pin Access Removed`, or `ABILITY_FADER_CORRODER` / `Fader Corroder`). Also note that in `CreatePlayableCardModal.tsx:168`, saving a non-Supervisor character currently hardcodes `isWorkStudy: true, subtype: 'WORK_STUDY'`, which conflicts with `Prof.` in `cardCompatibilityValidator.ts:316` unless `subtype: 'FACULTY', isWorkStudy: false` is set in code (`CARD_LIBRARY`).
17. **Existing Engine Pathways Execute Effect Correctly?** **No** for `-1/-1` stat reduction (not implemented in engine); **No** for `Tenured Immunity` spell protection (frozen under HOLD Q8).
18. **Existing Tests / Evidence:** [gate2_corrective_abilities.test.ts:860-914](./src/engine/tests/gate2_corrective_abilities.test.ts#L860-L914) (`ABILITY_GRADUATING`), [stage7_gate5_approved_cards.test.ts:231-238](./src/engine/tests/stage7_gate5_approved_cards.test.ts#L231-L238) (`Tenured Immunity` HOLD Q8 guard).
19. **Conflicts with Approved Mechanics or HOLD Decisions:**
    1. Redefines `ABILITY_GRADUATING` (violating Stage 7 Gate 2 and directive rule *"Do not redefine an existing ability ID"*).
    2. Includes keyword `Tenured Immunity`, which is frozen under **HOLD Q8**.
20. **Recommended Disposition:** **`NEW MECHANIC REQUIRED`** — Flagged in `STAGE9_OFFICIAL_SET_1_UNRESOLVED_DESIGN_DECISIONS.md` for Director ruling:
    - Never redefine `ABILITY_GRADUATING`.
    - Either **(Option A)** reassign `bw-s1-015` (*Prof. Julian Vance*) to existing canonical disruption ability **`ABILITY_ROOT_CAUSE_ANALYSIS` (`Pin Access Removed` — `ON_DEPLOY`: *"Silence target enemy character, removing all abilities, keywords, and temporary/equipment bonuses"*)** (or keep real `ABILITY_GRADUATING` `ON_CLOCK_OUT`: `+1/+2` to a random friendly character on a Work Study senior), OR **(Option B)** approve a new ability ID (e.g., `ABILITY_ACADEMIC_PROBATION`) for permanent `-1/-1` stat reduction.
    - Also confirm whether `FACULTY` cards should omit the `Tenured Immunity` keyword badge (relying on `"Prof."` / `subtype: 'FACULTY'` for non-Work-Study classification) while HOLD Q8 remains frozen.

---

#### Card #16 — `bw-s1-016`: **Greenroom Barista Intern**
1. **Proposed Card ID:** `bw-s1-016`
2. **Proposed Name:** Greenroom Barista Intern
3. **Card Type:** `CHARACTER` (Rarity: `UNCOMMON`)
4. **Department:** `BOOKING` (UI Label: `"CHAOS"`)
5. **Classification / Subtype:** `WORK_STUDY` (`isWorkStudy: true`, `subtype: 'WORK_STUDY'`)
6. **Shift Cost:** `4`
7. **Attack and Health / Equipment Bonuses:** Attack `3`, Health `4` (`3/4`)
8. **Proposed Ability ID:** `ABILITY_MORALE_BOOST` (*Pay day*)
9. **Actual Canonical Ability Definition (`src/engine/abilities.ts`):**
   - **`ABILITY_MORALE_BOOST` DOES NOT EXIST** in `CANONICAL_ABILITY_CATALOG` or `ALL_OFFICIAL_ABILITIES_CATALOG`!
   - The actual canonical abilities in `abilities.ts` that buff friendly characters' Attack are:
     1. `ABILITY_WORK_BFF` (**WORK BFF** — [abilities.ts:565-575](./src/engine/abilities.ts#L565-L575): `ON_PLAY`, `ALL_FRIENDLY_CHARACTERS`, `+1/+1` `UNTIL_END_OF_TURN` when played for the first time)
     2. `ABILITY_ROLLING_SOUND` (**Pin Over ride** — [abilities.ts:321-331](./src/engine/abilities.ts#L321-L331): `ON_ATTACK`, `ALL_FRIENDLY_CHARACTERS`, `+1/+0` `UNTIL_END_OF_TURN`, *"Whenever this character attacks, friendly characters gain +1 Power this turn."*)
     3. `ABILITY_TIMBITS` (**Timbits** — [abilities.ts:576-586](./src/engine/abilities.ts#L576-L586): `END_OF_SHIFT`, `RANDOM_FRIENDLY_WORK_STUDY`, `+1/+0` `PERMANENT`, *"At the end of your turn, give one Work Study card +1 Attack."*)
10. **Actual Trigger:** None (`ABILITY_MORALE_BOOST` is undefined).
11. **Actual Effect and Target Behavior:** Unknown ability ID is stripped by `cardCompatibilityValidator.ts`.
12. **Actual Duration and Expiration:** If reassigned to `ABILITY_ROLLING_SOUND` (**Pin Over ride**) or `ABILITY_WORK_BFF` (**WORK BFF**), the `+1` Attack buff lasts `UNTIL_END_OF_TURN` (`temporaryEfficiencyBuffer`, expiring at Clock Out). If reassigned to `ABILITY_TIMBITS`, the `+1` Attack buff is `PERMANENT`.
13. **Works on This Card Type (`CHARACTER`)?** **Yes**, once reassigned to `ABILITY_ROLLING_SOUND`, `ABILITY_WORK_BFF`, or `ABILITY_TIMBITS`.
14. **Proposed Target Filter Valid?** `'ALL_FRIENDLY_CHARACTERS'` is valid (`ABILITY_ROLLING_SOUND` and `ABILITY_WORK_BFF` both use it).
15. **Printed Rules Text Accurately Describes Effect?** **No** (references non-existent `Pay day` / `ABILITY_MORALE_BOOST`).
16. **Representable by Existing Creation Schema?** **Yes, once reassigned** to `ABILITY_ROLLING_SOUND` (`Pin Over ride`), `ABILITY_WORK_BFF` (`WORK BFF`), or `ABILITY_TIMBITS` (`Timbits`).
17. **Existing Engine Pathways Execute Effect Correctly?** **Yes** for all three canonical alternatives.
18. **Existing Tests / Evidence:** [official_ability_renaming.test.ts:39, 132](./src/engine/tests/official_ability_renaming.test.ts#L39), [gate2_corrective_abilities.test.ts:1239-1280](./src/engine/tests/gate2_corrective_abilities.test.ts#L1239-L1280).
19. **Conflicts with Approved Mechanics or HOLD Decisions:** Invents non-existent ability ID `ABILITY_MORALE_BOOST`. Zero HOLD conflicts.
20. **Recommended Disposition:** **`REASSIGN EXISTING ABILITY`** — Reassign `bw-s1-016` (*Greenroom Barista Intern*) to **`ABILITY_ROLLING_SOUND` (`Pin Over ride` — `ON_ATTACK`: *"Whenever this character attacks, all friendly characters gain +1 Attack this turn"*)** or **`ABILITY_TIMBITS` (`Timbits` — `END_OF_SHIFT`: *"At the end of your turn, give a random friendly Work Study character +1 Attack permanently"*)**.

---

#### Card #17 — `bw-s1-017`: **Server Rack Custodian**
1. **Proposed Card ID:** `bw-s1-017`
2. **Proposed Name:** Server Rack Custodian
3. **Card Type:** `CHARACTER` (Rarity: `UNCOMMON`)
4. **Department:** `ADMIN` (UI Label: `"Tech"`)
5. **Classification / Subtype:** `WORK_STUDY` (`isWorkStudy: true`, `subtype: 'WORK_STUDY'`)
6. **Shift Cost:** `5`
7. **Attack and Health / Equipment Bonuses:** Attack `3`, Health `6` (`3/6`)
8. **Proposed Ability ID:** `ABILITY_FIRST_AID_KIT` (*First Aid Kit*) + Keyword: `Front Desk Guard`
9. **Actual Canonical Ability Definition (`src/engine/abilities.ts:455-462`):**
   - **`ABILITY_FIRST_AID_KIT` DOES NOT EXIST** in `CANONICAL_ABILITY_CATALOG` or `ALL_OFFICIAL_ABILITIES_CATALOG`!
   - The actual canonical ability that restores Player Health on deployment is **`ABILITY_SUPERVISOR_COUNSEL` (`Happy Vicky` — [abilities.ts:455-462, 778-784](./src/engine/abilities.ts#L455-L462): `trigger: 'ON_DEPLOY'`, `targetFilter: 'FRIENDLY_SUPERVISOR'`, `effectType: 'HEAL_MORALE'`, `primaryValue: 4`, `customDescription: 'Restore 4 Player Health to your Supervisor.'`)** (or `ABILITY_VAC_TIME`, which heals `+1` Player Health at `END_OF_SHIFT`).
10. **Actual Trigger:** `ABILITY_SUPERVISOR_COUNSEL` uses `ON_DEPLOY`.
11. **Actual Effect and Target Behavior:** Restores `4` Player Health (`playerHealth` / `morale`, clamped to `maxPlayerHealth` = `30`, [abilities.ts:1797-1838](./src/engine/abilities.ts#L1797-L1838)) to the controller when deployed.
12. **Actual Duration and Expiration:** Permanent Player Health restoration (up to `30`).
13. **Works on This Card Type (`CHARACTER`)?** **Yes**, once reassigned to `ABILITY_SUPERVISOR_COUNSEL` (**Happy Vicky**).
14. **Proposed Target Filter Valid?** **Yes** (`'FRIENDLY_SUPERVISOR'`, automatic).
15. **Printed Rules Text Accurately Describes Effect?** Proposal used non-existent name `First Aid Kit` and value `3`; canonical `ABILITY_SUPERVISOR_COUNSEL` is **`Happy Vicky`** and restores **`4` Player Health** on deploy (without needing a custom `abilityPrimaryValue` override).
16. **Representable by Existing Creation Schema?** **Yes**, via `abilityId: 'ABILITY_SUPERVISOR_COUNSEL'`, `abilityName: 'Happy Vicky'`, and `keywords: ['Front Desk Guard']`.
17. **Existing Engine Pathways Execute Effect Correctly?** **Yes.**
18. **Existing Tests / Evidence:** [abilities.test.ts:103-120](./src/engine/tests/abilities.test.ts#L103-L120), [official_ability_renaming.test.ts:394-402](./src/engine/tests/official_ability_renaming.test.ts#L394-L402).
19. **Conflicts with Approved Mechanics or HOLD Decisions:** Invents non-existent ability ID `ABILITY_FIRST_AID_KIT`. Zero HOLD conflicts.
20. **Recommended Disposition:** **`REASSIGN EXISTING ABILITY`** — Reassign `bw-s1-017` (*Server Rack Custodian*) from non-existent `ABILITY_FIRST_AID_KIT` to canonical **`ABILITY_SUPERVISOR_COUNSEL` (`Happy Vicky`)** + `Front Desk Guard`, with printed text: *"Front Desk Guard. Happy Vicky: On Deploy, restore 4 Player Health to your Supervisor."*

---

#### Card #18 — `bw-s1-018`: **Prof. Arthur Pendelton, Safety Marshal**
1. **Proposed Card ID:** `bw-s1-018`
2. **Proposed Name:** Prof. Arthur Pendelton, Safety Marshal
3. **Card Type:** `CHARACTER` (Rarity: `RARE`)
4. **Department:** `CHAOS` (UI Label: `"1/1"`)
5. **Classification / Subtype:** `FACULTY` (`subtype: 'FACULTY'`, `isWorkStudy: false`)
6. **Shift Cost:** `7`
7. **Attack and Health / Equipment Bonuses:** Attack `5`, Health `6` (`5/6`)
8. **Proposed Ability ID:** `ABILITY_FEEDBACK_SPIKE` (**Spotify Take over**) + Keyword: `Tenured Immunity`
9. **Actual Canonical Ability Definition (`src/engine/abilities.ts:245-254`):**
   - **`ABILITY_FEEDBACK_SPIKE` DOES NOT EXIST** — the actual canonical ability ID for **Spotify Take over** is **`ABILITY_SHORT_CIRCUIT`** ([abilities.ts:245-254, 638-645](./src/engine/abilities.ts#L245-L254): `abilityId: 'ABILITY_SHORT_CIRCUIT'`, `name: 'Spotify Take over'`, `trigger: 'ON_PLAY'`, `targetFilter: 'ANY_ENEMY_CHARACTER'`, `effectType: 'DAMAGE'`, `primaryValue: 3`, `requiresManualTarget: true`, `customDescription: 'Deal 3 damage to an opposing character.'`).
10. **Actual Trigger:** `ON_PLAY` (fires when played from hand).
    - **CRITICAL ENGINE CONSTRAINT ON `CHARACTER` CARDS WITH MANUAL-TARGET `ON_PLAY` ABILITIES ([src/engine/actions.ts:349-368](./src/engine/actions.ts#L349-L368)):**
      In `validateAction` (`actions.ts:350-359`), for any non-Incident card with an `ON_PLAY` ability where `requiresManualTarget === true`, if `getLegalAbilityTargets` returns `0` targets (i.e., the opponent's battlefield is empty!), **`validateAction` REJECTS playing the character from hand with `INSUFFICIENT_LEGAL_TARGETS`!**
      - That contrasts with the proposal's false claim at line 392 (*"If no characters are on the floor, the ON_PLAY target resolves safely with no target"*). In reality, `actions.ts:350-359` only allows a manual-target character to be played on an empty enemy board if the ability's trigger is `ON_DEPLOY` (which checks targets in `dispatchTriggers` at `abilities.ts:2881` and fizzles safely while still deploying the character!), whereas an `ON_PLAY` manual-target ability blocks playing the character altogether when 0 targets exist!
      - Alternatively, if Prof. Pendelton uses `ABILITY_SHORT_CIRCUIT` (`ON_PLAY`), players can only play him from hand when the opponent controls at least 1 active enemy character (or queue him via `QUEUE_CARD`); OR if he uses `ABILITY_MYSTERY_USB_DRIVE` / `ABILITY_EXPOSÉ_REPORT` (`ON_DEPLOY`, `requiresManualTarget: false`), he can always be played onto an empty board.
11. **Actual Effect and Target Behavior:** `ABILITY_SHORT_CIRCUIT` deals `3` damage to a manually selected opposing character (`ANY_ENEMY_CHARACTER`, **not** `ANY_CHARACTER`).
12. **Actual Duration and Expiration:** Permanent damage reduction.
13. **Works on This Card Type (`CHARACTER`)?** **Yes**, with `abilityId: 'ABILITY_SHORT_CIRCUIT'` (subject to the `actions.ts:350` pre-validation rule that an opposing character must be on the battlefield to play him from hand).
14. **Proposed Target Filter Valid?** **Mismatched in Proposal:** Proposal claimed `targetFilter: 'ANY_CHARACTER'` (which does not exist in `TargetFilter`). Actual `ABILITY_SHORT_CIRCUIT` uses `'ANY_ENEMY_CHARACTER'`, which is valid.
15. **Printed Rules Text Accurately Describes Effect?** Proposal text said *"deals 3 damage to a target character"* (any character) and included `Tenured Immunity` (HOLD Q8). Actual `ABILITY_SHORT_CIRCUIT` targets **an opposing character** (`ANY_ENEMY_CHARACTER`).
16. **Representable by Existing Creation Schema?** **Yes**, once `abilityId` is corrected from `ABILITY_FEEDBACK_SPIKE` to `ABILITY_SHORT_CIRCUIT`.
17. **Existing Engine Pathways Execute Effect Correctly?** **Yes** (`ABILITY_SHORT_CIRCUIT` executes 3 damage to target opposing character).
18. **Existing Tests / Evidence:** [official_ability_renaming.test.ts:287-310](./src/engine/tests/official_ability_renaming.test.ts#L287-L310).
19. **Conflicts with Approved Mechanics or HOLD Decisions:** Uses non-existent ID `ABILITY_FEEDBACK_SPIKE` and includes `Tenured Immunity` (frozen under **HOLD Q8**).
20. **Recommended Disposition:** **`REASSIGN EXISTING ABILITY`** — Correct `abilityId` from `ABILITY_FEEDBACK_SPIKE` to canonical **`ABILITY_SHORT_CIRCUIT` (`Spotify Take over`)**, update printed text to *"Spotify Take over: When played, deal 3 damage to target opposing character (requires an opposing character on the battlefield to play from hand)"*, and flag the `Tenured Immunity` keyword under HOLD Q8 in `STAGE9_OFFICIAL_SET_1_UNRESOLVED_DESIGN_DECISIONS.md`.

---

#### Card #19 — `bw-s1-019`: **Prof. Helena Thorne, Archival Sovereign**
1. **Proposed Card ID:** `bw-s1-019`
2. **Proposed Name:** Prof. Helena Thorne, Archival Sovereign
3. **Card Type:** `CHARACTER` (Rarity: `RARE`)
4. **Department:** `CHAOS` (UI Label: `"1/1"`)
5. **Classification / Subtype:** `FACULTY` (`subtype: 'FACULTY'`, `isWorkStudy: false`)
6. **Shift Cost:** `8`
7. **Attack and Health / Equipment Bonuses:** Attack `6`, Health `8` (`6/8`)
8. **Proposed Ability ID:** `ABILITY_EMERGENCY_STASH` (**Timmy Run**) + Keywords: `Front Desk Guard`, `Tenured Immunity`
9. **Actual Canonical Ability Definition (`src/engine/abilities.ts:297-307`):**
   - **`ABILITY_EMERGENCY_STASH` DOES NOT EXIST** — the actual canonical ability ID for **Timmy Run** is **`ABILITY_CAGE_LOCKDOWN`** ([abilities.ts:297-307, 720-728](./src/engine/abilities.ts#L297-L307): `abilityId: 'ABILITY_CAGE_LOCKDOWN'`, `name: 'Timmy Run'`, `trigger: 'ON_DEPLOY'`, `targetFilter: 'ALL_FRIENDLY_CHARACTERS'`, `effectType: 'BUFF_STAT'`, `primaryValue: 0`, `secondaryValue: 2`, `duration: 'UNTIL_END_OF_TURN'`, `customDescription: 'Give all friendly characters +2 Health this turn.'`).
10. **Actual Trigger:** `ON_DEPLOY` (fires when Prof. Helena Thorne enters the battlefield from hand or Booking Queue).
11. **Actual Effect and Target Behavior:** Grants **`+2` temporary Health buffer (`temporaryStaminaBuffer += 2`, `stamina += 2`, `maxStamina += 2`) to all friendly characters on the battlefield (including Prof. Helena Thorne herself!) for this turn** ([abilities.ts:1865-1882](./src/engine/abilities.ts#L1865-L1882)).
12. **Actual Duration and Expiration:** **`UNTIL_END_OF_TURN`**! At the end of the turn (`completeClockOutCleanup` in [turn_manager.ts:1450-1497](./src/engine/turn_manager.ts#L1450-L1497)), `temporaryStaminaBuffer` resets to `0` and `maxStamina` / `stamina` clamp back down to base `maxStamina` (`abilities.test.ts:573-608`).
    - **Critical Gameplay Note:** Because `ABILITY_CAGE_LOCKDOWN` expires at the end of the **active player's current turn (`CLOCK_OUT`)**, the `+2` Health buffer protects friendly characters during **combat trades on your own turn**, and any damage absorbed by the `+2` buffer is effectively healed when the buffer expires at Clock Out (`min(curHp, baseMax)`), **but** the buffer does NOT persist into the opponent's turn!
13. **Works on This Card Type (`CHARACTER`)?** **Yes**, once `abilityId` is corrected to `ABILITY_CAGE_LOCKDOWN`.
14. **Proposed Target Filter Valid?** **Yes** (`'ALL_FRIENDLY_CHARACTERS'`, automatic).
15. **Printed Rules Text Accurately Describes Effect?** Proposal text omitted `"this turn"` (*"When played, grants a +2 Health buffer to all active friendly characters"*), whereas `ABILITY_CAGE_LOCKDOWN` is `ON_DEPLOY` and lasts **this turn** (`UNTIL_END_OF_TURN`). Also includes `Tenured Immunity` (HOLD Q8).
16. **Representable by Existing Creation Schema?** **Yes**, via `abilityId: 'ABILITY_CAGE_LOCKDOWN'`, `abilityName: 'Timmy Run'`, and `keywords: ['Front Desk Guard']`.
17. **Existing Engine Pathways Execute Effect Correctly?** **Yes.**
18. **Existing Tests / Evidence:** [abilities.test.ts:573-608](./src/engine/tests/abilities.test.ts#L573-L608), [official_ability_renaming.test.ts:338-346](./src/engine/tests/official_ability_renaming.test.ts#L338-L346).
19. **Conflicts with Approved Mechanics or HOLD Decisions:** Uses non-existent ID `ABILITY_EMERGENCY_STASH` and includes `Tenured Immunity` (frozen under **HOLD Q8**).
20. **Recommended Disposition:** **`REASSIGN EXISTING ABILITY`** — Correct `abilityId` from `ABILITY_EMERGENCY_STASH` to canonical **`ABILITY_CAGE_LOCKDOWN` (`Timmy Run`)**, update printed text to *"Front Desk Guard. Timmy Run: On Deploy, give all friendly characters +2 Health this turn"*, and flag `Tenured Immunity` under HOLD Q8.

---

### SECTION C: EQUIPMENT (Cards #20 – #25)

#### Card #20 — `bw-s1-020`: **Laminated Pass Holder**
1. **Proposed Card ID:** `bw-s1-020`
2. **Proposed Name:** Laminated Pass Holder
3. **Card Type:** `EQUIPMENT` (Rarity: `COMMON`)
4. **Department:** `ADMIN` (UI Label: `"Tech"`)
5. **Classification / Subtype:** `NONE` (`isWorkStudy: false`, `subtype: undefined`)
6. **Shift Cost:** `1`
7. **Attack and Health / Equipment Bonuses:** `+0` Attack, `+1` Health (`equipmentBonus: { efficiency: 0, maxStamina: 1, attack: 0, health: 1 }`)
8. **Proposed Ability ID:** `ABILITY_DIVINE_LANYARD` (**Successful scan**)
9. **Actual Canonical Ability Definition (`src/engine/abilities.ts:394-402`):**
   - `abilityId: 'ABILITY_DIVINE_LANYARD'`, `name: 'Successful scan'`, `trigger: 'ON_DEPLOY'`, `targetFilter: 'SELF'`, `effectType: 'BUFF_STAT'`, `primaryValue: 0`, `customDescription: 'Block the first incoming damage.'`
10. **Actual Trigger:** On `EQUIPMENT` attachment, [actions.ts:759-761](./src/engine/actions.ts#L759-L761), [actions.ts:1217-1219](./src/engine/actions.ts#L1217-L1219), [turn_manager.ts:889-891](./src/engine/turn_manager.ts#L889-L891), and [state.ts:1173-1178](./src/engine/state.ts#L1173-L1178) explicitly check `card.abilities?.some(a => a.abilityId === 'ABILITY_DIVINE_LANYARD')` and call `grantFirstDamageShield(hostSlot.card, card.instanceId)`.
11. **Actual Effect and Target Behavior:** Attaches to a target living friendly character on the battlefield (`< 2` existing attachments, [actions.ts:306-325](./src/engine/actions.ts#L306-L325)), increases the host's `maxHealth` and `health` by `+1`, and grants `hasFirstDamageShield = true` (`firstDamageShieldGrantedBy = card.instanceId`), blocking the first positive incoming combat or spell damage dealt to the host character.
12. **Actual Duration and Expiration:** `+0/+1` stat bonus persists while attached and unsilenced; first-damage shield persists until consumed by a positive damage hit (`firstDamageShieldGrantedBy = 'CONSUMED'`), or until the host is silenced or the equipment is destroyed.
13. **Works on This Card Type (`EQUIPMENT`)?** **Yes — 100% verified.**
14. **Proposed Target Filter Valid?** **Yes** (Equipment host selection targets any living friendly character on the battlefield with `< 2` attachments; ability `targetFilter: 'SELF'`).
15. **Printed Rules Text Accurately Describes Effect?** **Yes:** *"Attach to an active friendly character (+0/+1). Successful scan: Blocks the first incoming damage dealt to the equipped character."*
16. **Representable by Existing Creation Schema?** **Yes** (`cardType: 'EQUIPMENT'`, `shiftCost: 1`, `efficiency: 0`, `stamina: 1`, `abilityId: 'ABILITY_DIVINE_LANYARD'`, `abilityName: 'Successful scan'`).
17. **Existing Engine Pathways Execute Effect Correctly?** **Yes.**
18. **Existing Tests / Evidence:** [gate2_capability_repair.test.ts:233-348](./src/engine/tests/gate2_capability_repair.test.ts#L233-L348) (`SCEN-EQ-03` & `SCEN-EQ-04`).
19. **Conflicts with Approved Mechanics or HOLD Decisions:** Zero conflicts (respects HOLD Q5 / E-23 by allowing attachment to any friendly character, matching current engine).
20. **Recommended Disposition:** **`COMPATIBLE`** — Works 100% as proposed with zero changes required.

---

#### Card #21 — `bw-s1-021`: **Coiled XLR Boom Lead**
1. **Proposed Card ID:** `bw-s1-021`
2. **Proposed Name:** Coiled XLR Boom Lead
3. **Card Type:** `EQUIPMENT` (Rarity: `COMMON`)
4. **Department:** `TECH` (UI Label: `"Student"`)
5. **Classification / Subtype:** `NONE` (`isWorkStudy: false`, `subtype: undefined`)
6. **Shift Cost:** `2`
7. **Attack and Health / Equipment Bonuses:** `+2` Attack, `+0` Health (`equipmentBonus: { efficiency: 2, maxStamina: 0, attack: 2, health: 0 }`)
8. **Proposed Ability ID:** `ABILITY_RABBIT_IN_A_HAT` (**Rabbit in a Hat**)
9. **Actual Canonical Ability Definition (`src/engine/abilities.ts:599-609`):**
   - `abilityId: 'ABILITY_RABBIT_IN_A_HAT'`, `name: 'Rabbit in a Hat'`, `trigger: 'ON_SPELL_CAST'`, `targetFilter: 'ALL_FRIENDLY_CHARACTERS'`, `effectType: 'BUFF_STAT'`, `primaryValue: 1`, `secondaryValue: 0`, `duration: 'PERMANENT'`, `customDescription: 'Whenever you cast a spell, give your cards on the battlefield +1 Attack.'`
10. **Actual Trigger:** `ON_SPELL_CAST` (**NOT** `ON_PLAY`!).
11. **Actual Effect and Target Behavior:**
    - The proposal author mistakenly thought `ABILITY_RABBIT_IN_A_HAT` was `ON_PLAY: DRAW_CARDS (Draw 1 card when equipped)`.
    - In reality, if an `EQUIPMENT` card carries `ABILITY_RABBIT_IN_A_HAT`, `collectTriggerCandidates` ([abilities.ts:2489-2501](./src/engine/abilities.ts#L2489-L2501)) iterates `slot.card.attachments` during `ON_SPELL_CAST` and triggers `ABILITY_RABBIT_IN_A_HAT` whenever the player casts an `INCIDENT` spell, giving all friendly characters `+1` Attack permanently!
    - Conversely, if the card is meant to **Draw 1 card when equipped (`ON_DEPLOY`)**, the actual canonical ability for that is **`ABILITY_EXPRESS_CHECKOUT` (`Express Checkout` — [abilities.ts:213-221](./src/engine/abilities.ts#L213-L221): `trigger: 'ON_DEPLOY'`, `targetFilter: 'SELF'`, `effectType: 'DRAW_CARDS'`, `primaryValue: 1`)**, which is explicitly tested on `EQUIPMENT` in [stage7_gate4_spell_equip_repairs.test.ts:255-289](./src/engine/tests/stage7_gate4_spell_equip_repairs.test.ts#L255-L289) (`test('E-17: Equipment ON_PLAY and ON_DEPLOY triggers dispatch upon attachment')`)!
12. **Actual Duration and Expiration:** `+2/+0` stat bonus persists while attached; `ABILITY_EXPRESS_CHECKOUT` draws 1 card immediately upon attachment (both hand-equip at `actions.ts:798-807` and queue-equip at `turn_manager.ts:893-901`).
13. **Works on This Card Type (`EQUIPMENT`)?** **Yes** — both `ABILITY_EXPRESS_CHECKOUT` (cantrip draw 1 on equip) and `ABILITY_RABBIT_IN_A_HAT` (`ON_SPELL_CAST` +1 team Attack while equipped) work on `EQUIPMENT`, but they do completely different things!
14. **Proposed Target Filter Valid?** `ABILITY_EXPRESS_CHECKOUT` uses `'SELF'` (which `isTargetLegal` at `abilities.ts:1167-1188` explicitly permits for `EQUIPMENT` non-character-targeting effects like `DRAW_CARDS`!).
15. **Printed Rules Text Accurately Describes Effect?** **No** — proposal text said *"Rabbit in a hat: Draw 1 card when equipped"*, conflating `Rabbit in a Hat` with `Express Checkout`.
16. **Representable by Existing Creation Schema?** **Yes**, by selecting `ABILITY_EXPRESS_CHECKOUT` (**Express Checkout**) for the cantrip draw effect.
17. **Existing Engine Pathways Execute Effect Correctly?** **Yes — 100% verified by Test E-17.**
18. **Existing Tests / Evidence:** [stage7_gate4_spell_equip_repairs.test.ts:255-289](./src/engine/tests/stage7_gate4_spell_equip_repairs.test.ts#L255-L289) (`E-17: Equipment ON_PLAY and ON_DEPLOY triggers dispatch upon attachment` — literally tests `ABILITY_EXPRESS_CHECKOUT` on an `EQUIPMENT` card!).
19. **Conflicts with Approved Mechanics or HOLD Decisions:** Proposal redefined `ABILITY_RABBIT_IN_A_HAT` as a card-draw ability. Reassigning to `ABILITY_EXPRESS_CHECKOUT` resolves the conflict completely.
20. **Recommended Disposition:** **`REASSIGN EXISTING ABILITY`** — Reassign `bw-s1-021` (*Coiled XLR Boom Lead*) from `ABILITY_RABBIT_IN_A_HAT` to **`ABILITY_EXPRESS_CHECKOUT` (`Express Checkout`)**, with printed text: *"Attach to an active friendly character (+2/+0). Express Checkout: When equipped, draw 1 card."*

---

#### Card #22 — `bw-s1-022`: **Ergonomic Utility Harness**
1. **Proposed Card ID:** `bw-s1-022`
2. **Proposed Name:** Ergonomic Utility Harness
3. **Card Type:** `EQUIPMENT` (Rarity: `COMMON`)
4. **Department:** `FACILITIES` (UI Label: `"Anti Workstudy"`)
5. **Classification / Subtype:** `NONE` (`isWorkStudy: false`, `subtype: undefined`)
6. **Shift Cost:** `2`
7. **Attack and Health / Equipment Bonuses:** `+1` Attack, `+2` Health (`equipmentBonus: { efficiency: 1, maxStamina: 2, attack: 1, health: 2, grantedKeywords: ['Front Desk Guard'] }`)
8. **Proposed Ability ID:** `null` (Keyword Grant: `Front Desk Guard`)
9. **Actual Canonical Ability Definition (`src/engine/state.ts:1049-1098`):**
   - Uses `keywords: ['Front Desk Guard']` (or `abilityId: 'ABILITY_FRONT_DESK_GUARD'` / `Staging Order 1`). In `cardCompatibilityValidator.ts:285-292` and `cardBridge.ts:382-389`, `keywords` on an `EQUIPMENT` card are placed into `equipmentBonus.grantedKeywords`.
10. **Actual Trigger:** Continuous keyword grant while attached (`recalculateKeywords` in [state.ts:1066-1098](./src/engine/state.ts#L1066-L1098), called on attach in [actions.ts:762](./src/engine/actions.ts#L762) and on detach/destroy in [abilities.ts:2072](./src/engine/abilities.ts#L2072)).
11. **Actual Effect and Target Behavior:** Grants the equipped friendly host character `+1` Attack, `+2` Health, and `isFrontDeskGuard = true`. When the equipment is destroyed (`DESTROY_EQUIPMENT`) or the host is silenced (`SILENCE_CHARACTER`), `recalculateCharacterStats` and `recalculateKeywords` strip `+1/+2` and `isFrontDeskGuard` cleanly.
12. **Actual Duration and Expiration:** Continuous while attached and unsilenced.
13. **Works on This Card Type (`EQUIPMENT`)?** **Yes — 100% verified.**
14. **Proposed Target Filter Valid?** **Yes** (attaches to any living friendly character on the battlefield with `< 2` attachments).
15. **Printed Rules Text Accurately Describes Effect?** **Yes:** *"Attach to an active friendly character (+1/+2). Grants the equipped character Front Desk Guard."*
16. **Representable by Existing Creation Schema?** **Yes** (`cardType: 'EQUIPMENT'`, `shiftCost: 2`, `efficiency: 1`, `stamina: 2`, `keywords: ['Front Desk Guard']`, `abilityId: null`).
17. **Existing Engine Pathways Execute Effect Correctly?** **Yes.**
18. **Existing Tests / Evidence:** [stage7_gate4_spell_equip_repairs.test.ts:371-415](./src/engine/tests/stage7_gate4_spell_equip_repairs.test.ts#L371-L415), [cardBridge.test.ts:717-743](./src/ui/archive/tests/cardBridge.test.ts#L717-L743).
19. **Conflicts with Approved Mechanics or HOLD Decisions:** Zero conflicts.
20. **Recommended Disposition:** **`COMPATIBLE`** — Works 100% as proposed with zero changes required.

---

#### Card #23 — `bw-s1-023`: **Calibration Signal Generator**
1. **Proposed Card ID:** `bw-s1-023`
2. **Proposed Name:** Calibration Signal Generator
3. **Card Type:** `EQUIPMENT` (Rarity: `UNCOMMON`)
4. **Department:** `ADMIN` (UI Label: `"Tech"`)
5. **Classification / Subtype:** `NONE` (`isWorkStudy: false`, `subtype: undefined`)
6. **Shift Cost:** `3`
7. **Attack and Health / Equipment Bonuses:** `+1` Attack, `+3` Health (`equipmentBonus: { efficiency: 1, maxStamina: 3, attack: 1, health: 3 }`)
8. **Proposed Ability ID:** `ABILITY_BENCH_TEST` (**Troubleshooting**)
9. **Actual Canonical Ability Definition (`src/engine/abilities.ts:234-244`):**
   - `abilityId: 'ABILITY_BENCH_TEST'`, `name: 'Troubleshooting'`, `trigger: 'START_OF_SHIFT'`, `targetFilter: 'RANDOM_FRIENDLY_CHARACTER'`, `effectType: 'BUFF_STAT'`, `primaryValue: 1`, `secondaryValue: 1`, `duration: 'PERMANENT'`, `customDescription: 'Give a random friendly character +1/+1 at the start of your shift.'`
10. **Actual Trigger:** `START_OF_SHIFT`.
    - **Does `START_OF_SHIFT` fire on attached `EQUIPMENT` in the actual engine?** **YES!** In `collectTriggerCandidates` ([src/engine/abilities.ts:2489-2501](./src/engine/abilities.ts#L2489-L2501)), for non-specific triggers (`START_OF_SHIFT`, `END_OF_SHIFT`, `ON_SPELL_CAST`), the engine loops over every `slot` in `activePlayer.battlefield` and iterates `slot.card.attachments`, adding `{ slot, sourceCard: eq, hostCard: slot.card, ownerId: activePlayer.id, ability: ab }` to `candidates`! And `evaluateAbilitySourceSuppression` ([state.ts:1471-1516](./src/engine/state.ts#L1471-L1516)) verifies that the host character is alive on the battlefield and unsilenced!
11. **Actual Effect and Target Behavior:** While attached to an unsilenced living friendly character, at the start of each of the owner's shifts (`START_OF_SHIFT`), `ABILITY_BENCH_TEST` (**Troubleshooting**) gives a **random friendly character on the battlefield `+1/+1` permanently**. (It does **not** heal all friendly characters for 1 Health at `END_OF_SHIFT`).
12. **Actual Duration and Expiration:** `+1/+3` equipment bonus lasts while attached; each triggered `+1/+1` buff at `START_OF_SHIFT` is `PERMANENT` on the recipient character.
13. **Works on This Card Type (`EQUIPMENT`)?** **Yes!**
14. **Proposed Target Filter Valid?** Proposal stated `'ALL_FRIENDLY_CHARACTERS'`; actual `ABILITY_BENCH_TEST` uses `'RANDOM_FRIENDLY_CHARACTER'`, which is valid and automatic.
15. **Printed Rules Text Accurately Describes Effect?** **No** — proposal text claimed *"Clear Checkout: Restores 1 Health to all friendly characters at the end of your shift"*, whereas `ABILITY_BENCH_TEST` is **`Troubleshooting`: *"At the start of your shift, give a random friendly character +1/+1 permanently."***
16. **Representable by Existing Creation Schema?** **Yes**, via `abilityId: 'ABILITY_BENCH_TEST'`, `abilityName: 'Troubleshooting'`.
17. **Existing Engine Pathways Execute Effect Correctly?** **Yes** (`abilities.ts:2489-2501` dispatches `START_OF_SHIFT` on attached equipment).
18. **Existing Tests / Evidence:** [official_ability_renaming.test.ts:385-393](./src/engine/tests/official_ability_renaming.test.ts#L385-L393), [abilities.ts:2489-2501](./src/engine/abilities.ts#L2489-L2501).
19. **Conflicts with Approved Mechanics or HOLD Decisions:** Zero HOLD conflicts; only the misquoted ability name/text for `ABILITY_BENCH_TEST` needs correction.
20. **Recommended Disposition:** **`CORRECT TEXT`** — Keep `ABILITY_BENCH_TEST` (**Troubleshooting**) on `bw-s1-023` (*Calibration Signal Generator*) and update printed text to: *"Attach to an active friendly character (+1/+3). Troubleshooting: At the start of your shift, give a random friendly character +1/+1 permanently."*

---

#### Card #24 — `bw-s1-024`: **Master Override Keycard**
1. **Proposed Card ID:** `bw-s1-024`
2. **Proposed Name:** Master Override Keycard
3. **Card Type:** `EQUIPMENT` (Rarity: `UNCOMMON`)
4. **Department:** `BOOKING` (UI Label: `"CHAOS"`)
5. **Classification / Subtype:** `NONE` (`isWorkStudy: false`, `subtype: undefined`)
6. **Shift Cost:** `3`
7. **Attack and Health / Equipment Bonuses:** `+2` Attack, `+1` Health (`equipmentBonus: { efficiency: 2, maxStamina: 1, attack: 2, health: 1 }`)
8. **Proposed Ability ID:** `ABILITY_FAST_TRACK` (*Fast Track*)
9. **Actual Canonical Ability Definition (`src/engine/abilities.ts:194-202` vs `446-453`):**
   - Just like Card #14 (*Ghost-Shift Sub*), the proposal claimed `ABILITY_FAST_TRACK` grants `+1` temporary Shift point this turn when equipped.
   - In reality, `ABILITY_FAST_TRACK` is `ON_DEPLOY: DISRUPT_QUEUE (-1 turn to all friendly queue tickets)`, whereas **`ABILITY_EMERGENCY_FUNDING` (`Shift Help` — [abilities.ts:446-453](./src/engine/abilities.ts#L446-L453)) is `ON_PLAY: MODIFY_SHIFT (+1 temporary Shift Hour this turn)`**!
10. **Actual Trigger:** When `ABILITY_EMERGENCY_FUNDING` (`trigger: 'ON_PLAY'`) is placed on an `EQUIPMENT` card, [actions.ts:788-796](./src/engine/actions.ts#L788-L796) (`E-17: Dispatch Equipment ON_PLAY and ON_DEPLOY triggers upon attachment`) dispatches `ON_PLAY` with `sourceInstanceId: card.instanceId`, `sourceCardType: 'EQUIPMENT'`, `hostInstanceId: hostSlot.card.instanceId`!
11. **Actual Effect and Target Behavior:** In `isTargetLegal` ([abilities.ts:1166-1188](./src/engine/abilities.ts#L1166-L1188)), `targetFilter: 'SELF'` for a non-character-targeting effect (`MODIFY_SHIFT`) on `sourceCardType === 'EQUIPMENT'` returns `true`, and `resolveAbilityEffect` ([abilities.ts:1974-1980](./src/engine/abilities.ts#L1974-L1980)) grants `+1` temporary Shift Hour to the active player!
12. **Actual Duration and Expiration:** `+2/+1` stat bonus persists while attached; `+1` temporary Shift Hour expires at `CLOCK_OUT`.
13. **Works on This Card Type (`EQUIPMENT`)?** **Yes**, both `ABILITY_EMERGENCY_FUNDING` (`+1` temp Shift on hand-equip) and `ABILITY_FAST_TRACK` (`-1` queue countdown on equip) work on `EQUIPMENT`, with `ABILITY_EMERGENCY_FUNDING` matching the card's intended `+1` temporary Shift rebate without touching HOLD E-28.
14. **Proposed Target Filter Valid?** `ABILITY_EMERGENCY_FUNDING` uses `targetFilter: 'SELF'`, which is valid for `MODIFY_SHIFT` on `EQUIPMENT` (`abilities.ts:1166-1188`).
15. **Printed Rules Text Accurately Describes Effect?** Proposal text described `ABILITY_EMERGENCY_FUNDING` (**Shift Help**) while mislabeling it `Fast Track`.
16. **Representable by Existing Creation Schema?** **Yes**, via `abilityId: 'ABILITY_EMERGENCY_FUNDING'`, `abilityName: 'Shift Help'`.
17. **Existing Engine Pathways Execute Effect Correctly?** **Yes** (`actions.ts:788-796` + `abilities.ts:1166-1188, 1974-1980`).
18. **Existing Tests / Evidence:** [stage7_gate4_spell_equip_repairs.test.ts:255-289](./src/engine/tests/stage7_gate4_spell_equip_repairs.test.ts#L255-L289) (`E-17`), [official_ability_renaming.test.ts:404-412](./src/engine/tests/official_ability_renaming.test.ts#L404-L412).
19. **Conflicts with Approved Mechanics or HOLD Decisions:** Reassigning from `ABILITY_FAST_TRACK` to `ABILITY_EMERGENCY_FUNDING` (**Shift Help**) avoids HOLD E-28 and matches the card's intended `+1` Shift rebate.
20. **Recommended Disposition:** **`REASSIGN EXISTING ABILITY`** — Reassign `bw-s1-024` (*Master Override Keycard*) from `ABILITY_FAST_TRACK` to **`ABILITY_EMERGENCY_FUNDING` (`Shift Help`)**, with printed text: *"Attach to an active friendly character (+2/+1). Shift Help: When equipped from hand, gain 1 temporary Shift Hour this turn."*

---

#### Card #25 — `bw-s1-025`: **Stabilized Gimbal Rig**
1. **Proposed Card ID:** `bw-s1-025`
2. **Proposed Name:** Stabilized Gimbal Rig
3. **Card Type:** `EQUIPMENT` (Rarity: `RARE`)
4. **Department:** `CHAOS` (UI Label: `"1/1"`)
5. **Classification / Subtype:** `NONE` (`isWorkStudy: false`, `subtype: undefined`)
6. **Shift Cost:** `4`
7. **Attack and Health / Equipment Bonuses:** `+3` Attack, `+2` Health (`equipmentBonus: { efficiency: 3, maxStamina: 2, attack: 3, health: 2 }`)
8. **Proposed Ability ID:** `ABILITY_STAGE_HAZARD` (*Tangled Sandbag*)
9. **Actual Canonical Ability Definition (`src/engine/abilities.ts`):**
   - As proven on Card #3 (*Dean Evelyn Frost*), **`ABILITY_STAGE_HAZARD` DOES NOT EXIST** in `CANONICAL_ABILITY_CATALOG` or `ALL_OFFICIAL_ABILITIES_CATALOG`!
10. **Actual Trigger:** None (`ABILITY_STAGE_HAZARD` is undefined).
11. **Actual Effect and Target Behavior:** Unknown ability ID is stripped by `cardCompatibilityValidator.ts`, leaving a vanilla `+3/+2` Equipment card.
    - Note: If reassigned to an existing `END_OF_SHIFT` or `ON_CLOCK_OUT` ability in `CANONICAL_ABILITY_CATALOG` — such as **`ABILITY_TIMBITS`** (`END_OF_SHIFT`: *"At the end of your turn, give a random friendly Work Study character +1 Attack permanently"*) or **`ABILITY_UNATTENDED_RODENT`** (**NO shift coverage** — `ON_CLOCK_OUT`: *"When this equipment or its host clocks out, deal 2 damage to a random enemy character"*, which is explicitly tested on `EQUIPMENT` in [stage7_gate4_spell_equip_repairs.test.ts:371-415](./src/engine/tests/stage7_gate4_spell_equip_repairs.test.ts#L371-L415) Test `E-26`!) — it executes 100% in the current engine!
12. **Actual Duration and Expiration:** `+3/+2` persists while attached.
13. **Works on This Card Type (`EQUIPMENT`)?** **No** with non-existent `ABILITY_STAGE_HAZARD`; **Yes** if `ABILITY_STAGE_HAZARD` is added or if reassigned to `ABILITY_UNATTENDED_RODENT` / `ABILITY_TIMBITS`.
14. **Proposed Target Filter Valid?** `'RANDOM_ENEMY_CHARACTER'` is valid in `abilities.ts`, but `ABILITY_STAGE_HAZARD` is missing from the catalog.
15. **Printed Rules Text Accurately Describes Effect?** **No** (references unimplemented `Tangled Sandbag`).
16. **Representable by Existing Creation Schema?** **No** with `ABILITY_STAGE_HAZARD`.
17. **Existing Engine Pathways Execute Effect Correctly?** `collectTriggerCandidates` (`abilities.ts:2489-2501`) does dispatch `END_OF_SHIFT` abilities on attached `EQUIPMENT`, and `turn_manager.ts:160-177` + `abilities.ts:2074-2084` dispatches `ON_CLOCK_OUT` on attached `EQUIPMENT`, so either a newly registered `ABILITY_STAGE_HAZARD` or existing `ABILITY_UNATTENDED_RODENT` / `ABILITY_TIMBITS` works on `EQUIPMENT`.
18. **Existing Tests / Evidence:** [stage7_gate4_spell_equip_repairs.test.ts:371-415](./src/engine/tests/stage7_gate4_spell_equip_repairs.test.ts#L371-L415) (`E-26` equipment `ON_CLOCK_OUT`), [abilities.ts:2489-2501](./src/engine/abilities.ts#L2489-L2501).
19. **Conflicts with Approved Mechanics or HOLD Decisions:** Invents non-existent ability ID `ABILITY_STAGE_HAZARD`. Zero HOLD conflicts.
20. **Recommended Disposition:** **`NEW MECHANIC REQUIRED`** — Flagged in `STAGE9_OFFICIAL_SET_1_UNRESOLVED_DESIGN_DECISIONS.md` for Director ruling: either **(Option A)** approve registering `ABILITY_STAGE_HAZARD` (`END_OF_SHIFT`, `DAMAGE: 1`, `RANDOM_ENEMY_CHARACTER`) in `CANONICAL_ABILITY_CATALOG`, OR **(Option B)** reassign `bw-s1-025` (*Stabilized Gimbal Rig*) to existing canonical **`ABILITY_UNATTENDED_RODENT` (`NO shift coverage` — `ON_CLOCK_OUT`: *"Attach to an active friendly character (+3/+2). NO shift coverage: When the equipped character clocks out (or this gear is destroyed), deal 2 damage to a random enemy character."*)** or **`ABILITY_TIMBITS`**.

---

### SECTION D: INCIDENTS / WEBCO SPELLS (Cards #26 – #32)

#### Card #26 — `bw-s1-026`: **Triple-Shot Espresso Run**
1. **Proposed Card ID:** `bw-s1-026`
2. **Proposed Name:** Triple-Shot Espresso Run
3. **Card Type:** `INCIDENT` (Rarity: `COMMON`)
4. **Department:** `BOOKING` (UI Label: `"CHAOS"`)
5. **Classification / Subtype:** `NONE` (`isWorkStudy: false`, `subtype: undefined`)
6. **Shift Cost:** `1`
7. **Attack and Health / Equipment Bonuses:** `0 / 0` (Incident spell)
8. **Proposed Ability ID:** `ABILITY_REDBULL_CHUG` (**Redbull Chug**)
9. **Actual Canonical Ability Definition (`src/engine/abilities.ts:587-598`):**
   - `abilityId: 'ABILITY_REDBULL_CHUG'`, `name: 'Redbull Chug'`, `trigger: 'ON_PLAY'`, `targetFilter: 'ANY_FRIENDLY_CHARACTER'`, `effectType: 'BUFF_STAT'`, `primaryValue: 2`, `secondaryValue: 3`, `duration: 'UNTIL_NEXT_TURN_START'`, `requiresManualTarget: true`, `customDescription: 'Give a friendly card +2/+3 until next turn.'`
10. **Actual Trigger:** `ON_PLAY` (normalized and executed as an Incident step in `beginIncidentResolution` / `continueIncidentResolution` at [turn_manager.ts:196-497](./src/engine/turn_manager.ts#L196-L497)).
11. **Actual Effect and Target Behavior:**
    - Pre-validates via `prevalidateIncidentPlayTargets` ([turn_manager.ts:226-244](./src/engine/turn_manager.ts#L226-L244)) that at least 1 living **friendly** character exists on `friendly.battlefield` (`ANY_FRIENDLY_CHARACTER`).
    - Opens `ABILITY_TARGET_SELECTION` for a friendly character and grants **`+2` Attack (`temporaryBuffAttack`) and `+3` Health (`temporaryBuffHealth`)** until the start of the controller's next turn (`UNTIL_NEXT_TURN_START`).
    - **It does NOT deal `-1` Health and CANNOT target enemy characters!**
12. **Actual Duration and Expiration:** `UNTIL_NEXT_TURN_START` — persists through the current turn's `CLOCK_OUT` and the opponent's entire turn, expiring at the start of the controller's next turn (`executeShiftStart` in [turn_manager.ts:518-555](./src/engine/turn_manager.ts#L518-L555)) with a safe minimum-1-Health clamp so expiry never kills a surviving character.
13. **Works on This Card Type (`INCIDENT`)?** **Yes — 100% verified on `INCIDENT` in `gate2_capability_repair.test.ts:936-995`!**
14. **Proposed Target Filter Valid?** **Mismatched in Proposal:** Proposal claimed `targetFilter: 'ANY_CHARACTER'` (which does not exist). Actual `ABILITY_REDBULL_CHUG` uses `'ANY_FRIENDLY_CHARACTER'`, `requiresManualTarget: true`, which is valid.
15. **Printed Rules Text Accurately Describes Effect?** **No.** Proposal text claimed *"Redbull Chug: Give a target character +2 Attack and -1 Health this shift"*, whereas `ABILITY_REDBULL_CHUG` actually does: *"Redbull Chug: Give a target friendly character +2/+3 until the start of your next turn."*
16. **Representable by Existing Creation Schema?** **Yes**, via `abilityId: 'ABILITY_REDBULL_CHUG'`, `abilityName: 'Redbull Chug'`.
17. **Existing Engine Pathways Execute Effect Correctly?** **Yes.**
18. **Existing Tests / Evidence:** [gate2_corrective_abilities.test.ts:1285-1540](./src/engine/tests/gate2_corrective_abilities.test.ts#L1285-L1540) (`F.1–F.8`), [gate2_capability_repair.test.ts:936-995](./src/engine/tests/gate2_capability_repair.test.ts#L936-L995).
19. **Conflicts with Approved Mechanics or HOLD Decisions:** Proposal text contradicted the approved Stage 7 Gate 2 specification of `ABILITY_REDBULL_CHUG`. Zero HOLD conflicts. *(Balance note: `+2/+3` until next turn start is priced at `2` Shift in `gate2_capability_repair.test.ts:951`; at `1` Shift it is very strong, so see Balance Review in `STAGE9_OFFICIAL_SET_1_CORRECTED_PROPOSAL.md`).*
20. **Recommended Disposition:** **`CORRECT TEXT`** — Keep `ABILITY_REDBULL_CHUG` (**Redbull Chug**) on `bw-s1-026` (*Triple-Shot Espresso Run*), and correct the printed rules text to: *"Redbull Chug: Give a target friendly character +2 Attack and +3 Health until the start of your next turn."*

---

#### Card #27 — `bw-s1-027`: **Mandatory Gear Recall**
1. **Proposed Card ID:** `bw-s1-027`
2. **Proposed Name:** Mandatory Gear Recall
3. **Card Type:** `INCIDENT` (Rarity: `UNCOMMON`)
4. **Department:** `FACILITIES` (UI Label: `"Anti Workstudy"`)
5. **Classification / Subtype:** `NONE` (`isWorkStudy: false`, `subtype: undefined`)
6. **Shift Cost:** `2`
7. **Attack and Health / Equipment Bonuses:** `0 / 0` (Incident spell)
8. **Proposed Ability ID:** `ABILITY_CONFISCATE_GEAR` (**Gear Return**)
9. **Actual Canonical Ability Definition (`src/engine/abilities.ts:353-362`):**
   - **`ABILITY_CONFISCATE_GEAR` DOES NOT EXIST** — the actual canonical ability ID for **Gear Return** is **`ABILITY_WORKAROUND`** ([abilities.ts:353-362, 647-654](./src/engine/abilities.ts#L353-L362): `abilityId: 'ABILITY_WORKAROUND'`, `name: 'Gear Return'`, `trigger: 'ON_PLAY'`, `targetFilter: 'ENEMY_EQUIPMENT'`, `effectType: 'DESTROY_EQUIPMENT'`, `primaryValue: 0`, `requiresManualTarget: true`, `customDescription: 'Destroy or disable an opposing Gear or Equipment card.'`).
10. **Actual Trigger:** `ON_PLAY` (Incident step).
11. **Actual Effect and Target Behavior:**
    - Pre-validates via `prevalidateIncidentPlayTargets` (`turn_manager.ts:226-244`) that at least 1 opposing character on `opponent.battlefield` has an attached Equipment card (`getLegalAbilityTargets` for `'ENEMY_EQUIPMENT'` at [abilities.ts:1398-1411](./src/engine/abilities.ts#L1398-L1411)). If the opponent has 0 attached Equipment, playing the card is cleanly blocked (and dimmed in `HandFan` per Defect E-1 repair).
    - When cast, prompts the player to select an enemy equipped character (`matchBridge.ts:688-713` maps `ENEMY_EQUIPMENT` targets onto their host battlefield slot per Defect E-13 repair), removes the targeted Equipment (`destroyedEq`) to its owner's `breakroom` ([abilities.ts:2059-2095](./src/engine/abilities.ts#L2059-L2095)), calls `recalculateCharacterStats` and `recalculateKeywords` on the host, and dispatches `ON_CLOCK_OUT` if the destroyed equipment had one.
    - **Precision Note:** If an enemy character has 2 attached Equipment items (`max 2` per host), `DESTROY_EQUIPMENT` destroys the **1 targeted Equipment attachment** (`hostSlot.card.attachments.splice(eqIdx, 1)`), not "all attached equipment" at once.
12. **Actual Duration and Expiration:** Permanent equipment destruction to Breakroom.
13. **Works on This Card Type (`INCIDENT`)?** **Yes — 100% verified on `INCIDENT` in `stage7_gate4_spell_equip_repairs.test.ts:135-181`!**
14. **Proposed Target Filter Valid?** **Yes** (`'ENEMY_EQUIPMENT'`, `requiresManualTarget: true`).
15. **Printed Rules Text Accurately Describes Effect?** Minor precision adjustment: destroys **an** attached equipment card on a target enemy character (rather than "all attached equipment").
16. **Representable by Existing Creation Schema?** **Yes**, once `abilityId` is corrected from `ABILITY_CONFISCATE_GEAR` to **`ABILITY_WORKAROUND`** (`abilityName: 'Gear Return'`).
17. **Existing Engine Pathways Execute Effect Correctly?** **Yes.**
18. **Existing Tests / Evidence:** [stage7_gate4_spell_equip_repairs.test.ts:135-181](./src/engine/tests/stage7_gate4_spell_equip_repairs.test.ts#L135-L181) (`E-13`), [official_ability_renaming.test.ts:528-578](./src/engine/tests/official_ability_renaming.test.ts#L528-L578).
19. **Conflicts with Approved Mechanics or HOLD Decisions:** Uses non-existent ID `ABILITY_CONFISCATE_GEAR`; zero HOLD conflicts once corrected to `ABILITY_WORKAROUND`.
20. **Recommended Disposition:** **`REASSIGN EXISTING ABILITY`** — Correct `abilityId` from `ABILITY_CONFISCATE_GEAR` to canonical **`ABILITY_WORKAROUND` (`Gear Return`)**, with printed text: *"Gear Return: Destroy an attached Equipment card on a target enemy character and remove its stat and keyword bonuses."*

---

#### Card #28 — `bw-s1-028`: **Emergency Sub Requisition**
1. **Proposed Card ID:** `bw-s1-028`
2. **Proposed Name:** Emergency Sub Requisition
3. **Card Type:** `INCIDENT` (Rarity: `UNCOMMON`)
4. **Department:** `TECH` (UI Label: `"Student"`)
5. **Classification / Subtype:** `NONE` (`isWorkStudy: false`, `subtype: undefined`)
6. **Shift Cost:** `1`
7. **Attack and Health / Equipment Bonuses:** `0 / 0` (Incident spell)
8. **Proposed Ability ID:** `ABILITY_DOUBLE_BOOKED` (**Shift Help**)
9. **Actual Canonical Ability Definition (`src/engine/abilities.ts:267-276` & `446-453`):**
   - As proven in Section 2 (#8), **`ABILITY_DOUBLE_BOOKED` DOES NOT EXIST** in `CANONICAL_ABILITY_CATALOG`!
   - Instead, `CANONICAL_ABILITY_CATALOG` has two **Shift Help** entries:
     1. **`ABILITY_BUDGET_REALLOCATION`** ([abilities.ts:267-276](./src/engine/abilities.ts#L267-L276)): `name: 'Shift Help'`, `trigger: 'ON_PLAY'`, `targetFilter: 'SELF'`, `effectType: 'MODIFY_SHIFT'`, `primaryValue: 2`, `secondaryValue: -1`, `customDescription: 'Gain temporary Shift resources.'` -> Grants **`+2` temporary Shift Hours** (`friendly.temporaryShift += 2`, `friendly.currentShift += 2` at [abilities.ts:1975-1980](./src/engine/abilities.ts#L1975-L1980); note `secondaryValue: -1` is unused in `MODIFY_SHIFT`).
     2. **`ABILITY_EMERGENCY_FUNDING`** ([abilities.ts:446-453, 804-811](./src/engine/abilities.ts#L446-L453)): `name: 'Shift Help'`, `trigger: 'ON_PLAY'`, `targetFilter: 'SELF'`, `effectType: 'MODIFY_SHIFT'`, `primaryValue: 1`, `customDescription: 'Gain 1 temporary Shift Hour this turn.'` -> Grants **`+1` temporary Shift Hour** (and is the entry in `OFFICIAL_ABILITIES_CATALOG`).
   - **Important Nuance in `cardBridge.ts:316-321` for Built-In Cards:** When `convertBuiltInToEngineCardDefinition` looks up a built-in card by `builtIn.abilityName` (`"Shift Help"`), `Object.values(CANONICAL_ABILITY_CATALOG).find(a => a.name.trim().toLowerCase() === 'shift help')` matches the **first** entry in `CANONICAL_ABILITY_CATALOG` with `name: 'Shift Help'`, which is **`ABILITY_BUDGET_REALLOCATION` (`primaryValue: 2`)** at line `267`! Meanwhile, for imported cards (`cardCompatibilityValidator.ts:249`), it looks up strictly by `card.abilityId` (`CANONICAL_ABILITY_CATALOG[card.abilityId]`). Therefore, setting `abilityId: 'ABILITY_BUDGET_REALLOCATION'` and `abilityName: 'Shift Help'` makes both pipelines resolve to **`+2` temporary Shift Hours** identically!
10. **Actual Trigger:** `ON_PLAY` (Incident step).
11. **Actual Effect and Target Behavior:** Resolves `MODIFY_SHIFT` with `targetFilter: 'SELF'` (`resolveAutoTargetForAbility` at `abilities.ts:2394-2401` returns `{ type: 'NONE' }` for `INCIDENT` + `MODIFY_SHIFT`, which `isTargetLegal` at `abilities.ts:1167-1172` accepts!), granting `+2` temporary Shift Hours (`friendly.temporaryShift += 2`, `friendly.currentShift += 2`). At Cost `1`, spending 1 Shift to gain 2 temporary Shift nets **`+1` temporary Shift Hour** this turn.
12. **Actual Duration and Expiration:** Unspent temporary Shift expires at `CLOCK_OUT` ([turn_manager.ts:1509](./src/engine/turn_manager.ts#L1509)).
13. **Works on This Card Type (`INCIDENT`)?** **Yes**, once `abilityId` is set to `ABILITY_BUDGET_REALLOCATION` (for `+2` Shift gain / net `+1` at Cost 1).
14. **Proposed Target Filter Valid?** Proposal stated `'NONE'`; actual catalog uses `'SELF'`, which auto-resolves to `{ type: 'NONE' }` on an `INCIDENT`.
15. **Printed Rules Text Accurately Describes Effect?** **Yes**, once paired with `ABILITY_BUDGET_REALLOCATION` (*"Shift Help: Spend 1 Shift to gain 2 temporary Shift Hours this turn (net +1 Shift this turn)."*).
16. **Representable by Existing Creation Schema?** Validated in `cardCompatibilityValidator.ts` via `abilityId: 'ABILITY_BUDGET_REALLOCATION'`; note that in `CreatePlayableCardModal.tsx`, selecting `"Shift Help"` from the dropdown selects `ABILITY_EMERGENCY_FUNDING` (`+1`), unless `abilityPrimaryValue: 2` or `ABILITY_BUDGET_REALLOCATION` is used.
17. **Existing Engine Pathways Execute Effect Correctly?** **Yes.**
18. **Existing Tests / Evidence:** [official_ability_renaming.test.ts:404-412](./src/engine/tests/official_ability_renaming.test.ts#L404-L412).
19. **Conflicts with Approved Mechanics or HOLD Decisions:** Uses non-existent ID `ABILITY_DOUBLE_BOOKED`; zero HOLD conflicts once corrected to `ABILITY_BUDGET_REALLOCATION`.
20. **Recommended Disposition:** **`REASSIGN EXISTING ABILITY`** — Replace non-existent `ABILITY_DOUBLE_BOOKED` with canonical **`ABILITY_BUDGET_REALLOCATION` (`Shift Help`, `primaryValue: 2`)**.

---

#### Card #29 — `bw-s1-029`: **Booth Monitor Blowout**
1. **Proposed Card ID:** `bw-s1-029`
2. **Proposed Name:** Booth Monitor Blowout
3. **Card Type:** `INCIDENT` (Rarity: `COMMON`)
4. **Department:** `ADMIN` (UI Label: `"Tech"`)
5. **Classification / Subtype:** `NONE` (`isWorkStudy: false`, `subtype: undefined`)
6. **Shift Cost:** `2`
7. **Attack and Health / Equipment Bonuses:** `0 / 0` (Incident spell)
8. **Proposed Ability ID:** `ABILITY_FEEDBACK_SPIKE` (**Spotify Take over**)
9. **Actual Canonical Ability Definition (`src/engine/abilities.ts:245-254`):**
   - **`ABILITY_FEEDBACK_SPIKE` DOES NOT EXIST** — the actual canonical ability ID for **Spotify Take over** is **`ABILITY_SHORT_CIRCUIT`** ([abilities.ts:245-254, 638-645](./src/engine/abilities.ts#L245-L254): `abilityId: 'ABILITY_SHORT_CIRCUIT'`, `name: 'Spotify Take over'`, `trigger: 'ON_PLAY'`, `targetFilter: 'ANY_ENEMY_CHARACTER'`, `effectType: 'DAMAGE'`, `primaryValue: 3`, `requiresManualTarget: true`, `customDescription: 'Deal 3 damage to an opposing character.'`).
10. **Actual Trigger:** `ON_PLAY` (Incident step).
11. **Actual Effect and Target Behavior:** Pre-validates that at least 1 opposing character exists on `opponent.battlefield` (`ANY_ENEMY_CHARACTER`), opens target selection, and deals `3` damage to the chosen opposing character (respecting `hasFirstDamageShield` and triggering `ON_DAMAGE_TAKEN` and SBA Clock Out if lethal).
12. **Actual Duration and Expiration:** Permanent damage reduction.
13. **Works on This Card Type (`INCIDENT`)?** **Yes — 100% verified on `INCIDENT` in `stage7_gate4_spell_equip_repairs.test.ts:196-234`!**
14. **Proposed Target Filter Valid?** Proposal stated `'ANY_CHARACTER'`; actual `ABILITY_SHORT_CIRCUIT` uses `'ANY_ENEMY_CHARACTER'`, `requiresManualTarget: true`, which is valid (and prevents players/AI from accidentally shooting their own friendly characters!).
15. **Printed Rules Text Accurately Describes Effect?** Should specify *"an opposing character"* (`"Spotify Take over: Deal 3 damage to target opposing character."`) to match `ANY_ENEMY_CHARACTER`.
16. **Representable by Existing Creation Schema?** **Yes**, via `abilityId: 'ABILITY_SHORT_CIRCUIT'`, `abilityName: 'Spotify Take over'`.
17. **Existing Engine Pathways Execute Effect Correctly?** **Yes.**
18. **Existing Tests / Evidence:** [stage7_gate4_spell_equip_repairs.test.ts:196-234](./src/engine/tests/stage7_gate4_spell_equip_repairs.test.ts#L196-L234), [official_ability_renaming.test.ts:287-310](./src/engine/tests/official_ability_renaming.test.ts#L287-L310).
19. **Conflicts with Approved Mechanics or HOLD Decisions:** Uses non-existent ID `ABILITY_FEEDBACK_SPIKE`; zero HOLD conflicts once corrected to `ABILITY_SHORT_CIRCUIT`.
20. **Recommended Disposition:** **`REASSIGN EXISTING ABILITY`** — Correct `abilityId` from `ABILITY_FEEDBACK_SPIKE` to canonical **`ABILITY_SHORT_CIRCUIT` (`Spotify Take over`)**, with printed text: *"Spotify Take over: Deal 3 damage to target opposing character."*

---

#### Card #30 — `bw-s1-030`: **Breakroom Donut Drop**
1. **Proposed Card ID:** `bw-s1-030`
2. **Proposed Name:** Breakroom Donut Drop
3. **Card Type:** `INCIDENT` (Rarity: `COMMON`)
4. **Department:** `CHAOS` (UI Label: `"1/1"`)
5. **Classification / Subtype:** `NONE` (`isWorkStudy: false`, `subtype: undefined`)
6. **Shift Cost:** `2`
7. **Attack and Health / Equipment Bonuses:** `0 / 0` (Incident spell)
8. **Proposed Ability ID:** `ABILITY_EMERGENCY_STASH` (**Timmy Run**)
9. **Actual Canonical Ability Definition (`src/engine/abilities.ts:297-307`):**
   - **`ABILITY_EMERGENCY_STASH` DOES NOT EXIST** — the actual canonical ability ID for **Timmy Run** is **`ABILITY_CAGE_LOCKDOWN`** ([abilities.ts:297-307, 720-728](./src/engine/abilities.ts#L297-L307): `abilityId: 'ABILITY_CAGE_LOCKDOWN'`, `name: 'Timmy Run'`, `trigger: 'ON_DEPLOY'`, `targetFilter: 'ALL_FRIENDLY_CHARACTERS'`, `effectType: 'BUFF_STAT'`, `primaryValue: 0`, `secondaryValue: 2`, `duration: 'UNTIL_END_OF_TURN'`, `customDescription: 'Give all friendly characters +2 Health this turn.'`).
10. **Actual Trigger:** `ON_DEPLOY` in catalog, which `normalizeIncidentSteps` ([turn_manager.ts:196-220](./src/engine/turn_manager.ts#L196-L220)) normalizes into an immediate effect step when cast as an `INCIDENT`!
11. **Actual Effect and Target Behavior:** Gives all friendly characters currently on `friendly.battlefield` **`+2` temporary Health buffer (`temporaryStaminaBuffer += 2`, `health += 2`, `maxHealth += 2`) for this turn (`UNTIL_END_OF_TURN`)**.
12. **Actual Duration and Expiration:** **`UNTIL_END_OF_TURN`** — expires at the end of the current turn during `completeClockOutCleanup` ([turn_manager.ts:1450-1497](./src/engine/turn_manager.ts#L1450-L1497)), clamping `health` to base `maxHealth`.
    - **Crucial Gameplay Warning:** The proposal (line 630) claimed *"allowing a wide board to survive Cap Stone Order (DRE FRONT's 2-damage AoE)"*. Because `ABILITY_CAGE_LOCKDOWN` expires at `CLOCK_OUT` of **your own turn**, casting `Breakroom Donut Drop` on your turn does **NOT** protect your board against `Cap Stone Order` on the **opponent's** turn! Instead, `+2` Health buffer this turn protects your friendly characters while they make **combat trades on your current turn** (absorbing up to 2 retaliation damage per character before expiring at Clock Out)!
13. **Works on This Card Type (`INCIDENT`)?** **Yes**, once `abilityId` is corrected to `ABILITY_CAGE_LOCKDOWN`.
14. **Proposed Target Filter Valid?** **Yes** (`'ALL_FRIENDLY_CHARACTERS'`, automatic).
15. **Printed Rules Text Accurately Describes Effect?** Must explicitly state **"this turn"** (*"Timmy Run: Give all friendly characters +2 Health this turn."*) so players know the buffer expires at Clock Out.
16. **Representable by Existing Creation Schema?** **Yes**, via `abilityId: 'ABILITY_CAGE_LOCKDOWN'`, `abilityName: 'Timmy Run'`.
17. **Existing Engine Pathways Execute Effect Correctly?** **Yes.**
18. **Existing Tests / Evidence:** [abilities.test.ts:573-608](./src/engine/tests/abilities.test.ts#L573-L608), [official_ability_renaming.test.ts:338-346](./src/engine/tests/official_ability_renaming.test.ts#L338-L346).
19. **Conflicts with Approved Mechanics or HOLD Decisions:** Uses non-existent ID `ABILITY_EMERGENCY_STASH`; zero HOLD conflicts once corrected to `ABILITY_CAGE_LOCKDOWN`.
20. **Recommended Disposition:** **`REASSIGN EXISTING ABILITY`** — Correct `abilityId` from `ABILITY_EMERGENCY_STASH` to canonical **`ABILITY_CAGE_LOCKDOWN` (`Timmy Run`)**, and update printed text to: *"Timmy Run: Give all active friendly characters +2 Health this turn."*

---

#### Card #31 — `bw-s1-031`: **Breaker Panel Short**
1. **Proposed Card ID:** `bw-s1-031`
2. **Proposed Name:** Breaker Panel Short
3. **Card Type:** `INCIDENT` (Rarity: `UNCOMMON`)
4. **Department:** `FACILITIES` (UI Label: `"Anti Workstudy"`)
5. **Classification / Subtype:** `NONE` (`isWorkStudy: false`, `subtype: undefined`)
6. **Shift Cost:** `3`
7. **Attack and Health / Equipment Bonuses:** `0 / 0` (Incident spell)
8. **Proposed Ability ID:** `ABILITY_OVERLOAD_CIRCUIT` (*Lost the Key*)
9. **Actual Canonical Ability Definition (`src/engine/abilities.ts`):**
   - As proven on Card #5 (*Director Zeke*), **`ABILITY_OVERLOAD_CIRCUIT` DOES NOT EXIST** in `CANONICAL_ABILITY_CATALOG` or `ALL_OFFICIAL_ABILITIES_CATALOG`!
   - The only AoE damage ability in `CANONICAL_ABILITY_CATALOG` is `ABILITY_HOT_LIGHTS` (**Cap Stone Order** — `ON_PLAY`, `ALL_CHARACTERS`, `DAMAGE: 2`, deals 2 damage to all characters on both sides).
10. **Actual Trigger:** None (`ABILITY_OVERLOAD_CIRCUIT` is undefined).
11. **Actual Effect and Target Behavior:** Unknown ability ID is stripped by `cardCompatibilityValidator.ts`, leaving an Incident with `abilities: []` that spends 3 Shift and does nothing!
12. **Actual Duration and Expiration:** N/A.
13. **Works on This Card Type (`INCIDENT`)?** **No** with non-existent `ABILITY_OVERLOAD_CIRCUIT`.
14. **Proposed Target Filter Valid?** `'ALL_ENEMY_CHARACTERS'` is supported in `resolveAbilityEffect` (`abilities.ts:1617-1620`), **but** no entry in `CANONICAL_ABILITY_CATALOG` pairs `DAMAGE` + `ALL_ENEMY_CHARACTERS`.
15. **Printed Rules Text Accurately Describes Effect?** **No** (references non-existent `Lost the Key` / `ABILITY_OVERLOAD_CIRCUIT`).
16. **Representable by Existing Creation Schema?** **No** without adding `ABILITY_OVERLOAD_CIRCUIT` to `CANONICAL_ABILITY_CATALOG` (or reassigning to `ABILITY_HOT_LIGHTS`).
17. **Existing Engine Pathways Execute Effect Correctly?** `resolveAbilityEffect` (`abilities.ts:1617-1620`) already executes `DAMAGE` on `ALL_ENEMY_CHARACTERS`, but the catalog preset does not exist.
18. **Existing Tests / Evidence:** [abilities.ts:1617-1620](./src/engine/abilities.ts#L1617-L1620), [official_ability_renaming.test.ts:35-68](./src/engine/tests/official_ability_renaming.test.ts#L35-L68).
19. **Conflicts with Approved Mechanics or HOLD Decisions:** Invents non-existent ability ID `ABILITY_OVERLOAD_CIRCUIT`. Zero HOLD conflicts.
20. **Recommended Disposition:** **`NEW MECHANIC REQUIRED`** — Flagged in `STAGE9_OFFICIAL_SET_1_UNRESOLVED_DESIGN_DECISIONS.md` for Director ruling: either **(Option A)** approve registering `ABILITY_OVERLOAD_CIRCUIT` (**Lost the Key** — `ON_PLAY`, `DAMAGE: 1`, `ALL_ENEMY_CHARACTERS`) in `CANONICAL_ABILITY_CATALOG`, OR **(Option B)** reassign `bw-s1-031` (*Breaker Panel Short*) to existing canonical **`ABILITY_HOT_LIGHTS` (`Cap Stone Order` — `ON_PLAY`: *"Deal 2 damage to all characters on the battlefield"* at Cost 2 or 3)** or **`ABILITY_MYSTERY_USB_DRIVE`** / **`ABILITY_SHORT_CIRCUIT`**.

---

#### Card #32 — `bw-s1-032`: **Administrative Expulsion Notice**
1. **Proposed Card ID:** `bw-s1-032`
2. **Proposed Name:** Administrative Expulsion Notice
3. **Card Type:** `INCIDENT` (Rarity: `RARE`)
4. **Department:** `BOOKING` (UI Label: `"CHAOS"`)
5. **Classification / Subtype:** `NONE` (`isWorkStudy: false`, `subtype: undefined`)
6. **Shift Cost:** `4`
7. **Attack and Health / Equipment Bonuses:** `0 / 0` (Incident spell)
8. **Proposed Ability ID:** `ABILITY_FALSE_FIRE_ALARM` (**Shift Exchange**)
9. **Actual Canonical Ability Definition (`src/engine/abilities.ts:464-472`):**
   - **`ABILITY_FALSE_FIRE_ALARM` DOES NOT EXIST** — the actual canonical ability ID for **Shift Exchange** is **`ABILITY_DISCIPLINARY_DISMISSAL`** ([abilities.ts:464-472, 673-681](./src/engine/abilities.ts#L464-L472): `abilityId: 'ABILITY_DISCIPLINARY_DISMISSAL'`, `name: 'Shift Exchange'`, `trigger: 'ON_PLAY'`, `targetFilter: 'ANY_ENEMY_CHARACTER'`, `effectType: 'DESTROY_CHARACTER'`, `primaryValue: 0`, `requiresManualTarget: true`, `customDescription: 'Remove an opposing character from the battlefield.'`).
10. **Actual Trigger:** `ON_PLAY` (Incident step).
11. **Actual Effect and Target Behavior:** Pre-validates that at least 1 opposing character exists on `opponent.battlefield` (`ANY_ENEMY_CHARACTER`), prompts the player to select an opposing character, removes that character from `battlefield` to its owner's `breakroom` ([abilities.ts:2152-2200](./src/engine/abilities.ts#L2152-L2200)), detaches any attached equipment to `breakroom`, and dispatches `ON_CLOCK_OUT` for the retired character and any departing equipment. (Note: Proposal line 663 mistakenly wrote `RETURN_TO_QUEUE`, whereas the actual engine `effectType` is `DESTROY_CHARACTER`).
12. **Actual Duration and Expiration:** Permanent retirement to Breakroom.
13. **Works on This Card Type (`INCIDENT`)?** **Yes — 100% verified.**
14. **Proposed Target Filter Valid?** **Yes** (`'ANY_ENEMY_CHARACTER'`, `requiresManualTarget: true`).
15. **Printed Rules Text Accurately Describes Effect?** **Yes:** *"Shift Exchange: Remove a target opposing character from the battlefield."*
16. **Representable by Existing Creation Schema?** **Yes**, once `abilityId` is corrected from `ABILITY_FALSE_FIRE_ALARM` to **`ABILITY_DISCIPLINARY_DISMISSAL`** (`abilityName: 'Shift Exchange'`).
17. **Existing Engine Pathways Execute Effect Correctly?** **Yes.**
18. **Existing Tests / Evidence:** [official_ability_renaming.test.ts:311-321](./src/engine/tests/official_ability_renaming.test.ts#L311-L321).
19. **Conflicts with Approved Mechanics or HOLD Decisions:** Uses non-existent ID `ABILITY_FALSE_FIRE_ALARM`; zero HOLD conflicts once corrected to `ABILITY_DISCIPLINARY_DISMISSAL`.
20. **Recommended Disposition:** **`REASSIGN EXISTING ABILITY`** — Correct `abilityId` from `ABILITY_FALSE_FIRE_ALARM` to canonical **`ABILITY_DISCIPLINARY_DISMISSAL` (`Shift Exchange`)**.

---

### SECTION E: POLICIES (Cards #33 – #36)

> **Engine Verification of `POLICY` Cards ([src/engine/actions.ts:716-747](./src/engine/actions.ts#L716-L747), [src/engine/turn_manager.ts:940-1010](./src/engine/turn_manager.ts#L940-L1010), [src/engine/abilities.ts:2525-2544](./src/engine/abilities.ts#L2525-L2544)):**
> - Each player has **1 single `activePolicy: CardInstance | null` slot** ([state.ts:191](./src/engine/state.ts#L191)). Enacting a new Policy repeals the player's previous `activePolicy` and moves it to `breakroom`.
> - When played from hand (`actions.ts:726`), the engine dispatches `ON_PLAY` triggers on `active.activePolicy`. When resolved from the Booking Queue (`turn_manager.ts:991`), the engine dispatches `ON_DEPLOY` triggers on `ticketOwner.activePolicy`.
> - While in `activePlayer.activePolicy`, `collectTriggerCandidates` (`abilities.ts:2525-2535`) inspects `activePlayer.activePolicy.abilities` for every non-specific turn/event trigger: **`START_OF_SHIFT`**, **`END_OF_SHIFT`**, and **`ON_SPELL_CAST`**!

---

#### Card #33 — `bw-s1-033`: **Mandatory Rest Period Policy**
1. **Proposed Card ID:** `bw-s1-033`
2. **Proposed Name:** Mandatory Rest Period Policy
3. **Card Type:** `POLICY` (Rarity: `UNCOMMON`)
4. **Department:** `ADMIN` (UI Label: `"Tech"`)
5. **Classification / Subtype:** `NONE` (`isWorkStudy: false`, `subtype: undefined`)
6. **Shift Cost:** `2`
7. **Attack and Health / Equipment Bonuses:** `0 / 0` (Policy)
8. **Proposed Ability ID:** `ABILITY_BENCH_TEST` (**Troubleshooting**)
9. **Actual Canonical Ability Definition (`src/engine/abilities.ts:234-244`):**
   - `abilityId: 'ABILITY_BENCH_TEST'`, `name: 'Troubleshooting'`, `trigger: 'START_OF_SHIFT'`, `targetFilter: 'RANDOM_FRIENDLY_CHARACTER'`, `effectType: 'BUFF_STAT'`, `primaryValue: 1`, `secondaryValue: 1`, `duration: 'PERMANENT'`, `customDescription: 'Give a random friendly character +1/+1 at the start of your shift.'`
10. **Actual Trigger:** `START_OF_SHIFT` (dispatched for `activePlayer.activePolicy` during `executeShiftStart` at [turn_manager.ts:558](./src/engine/turn_manager.ts#L558) and [abilities.ts:2526-2534](./src/engine/abilities.ts#L2526-L2534)).
11. **Actual Effect and Target Behavior:**
    - Just like Cards #2 and #23, the proposal author mistakenly thought `ABILITY_BENCH_TEST` was *"Clear Checkout — END_OF_SHIFT: Restore 1 Health to all friendly characters at the end of your shift."*
    - In reality, **there is NO `ALL_FRIENDLY_CHARACTERS` heal ability anywhere in `src/engine/abilities.ts`**! In fact, `case 'HEAL_HEALTH': case 'HEAL_STAMINA':` ([abilities.ts:1766-1795](./src/engine/abilities.ts#L1766-L1795)) **only** handles `if (target.type === 'CHARACTER' || target.type === 'SELF')` — it has **no `ALL_FRIENDLY` loop at all**!
    - What `ABILITY_BENCH_TEST` actually does on an active `POLICY` is trigger at **`START_OF_SHIFT`** and give a **random friendly character on the battlefield `+1/+1` permanently**!
12. **Actual Duration and Expiration:** Ongoing while `Mandatory Rest Period Policy` remains the player's `activePolicy`; each `+1/+1` buff granted at `START_OF_SHIFT` is `PERMANENT`.
13. **Works on This Card Type (`POLICY`)?** `ABILITY_BENCH_TEST` works 100% on a `POLICY` as an ongoing `START_OF_SHIFT` `+1/+1` random friendly buff, **not** as an `END_OF_SHIFT` team-wide heal.
14. **Proposed Target Filter Valid?** Proposal stated `'ALL_FRIENDLY_CHARACTERS'`; actual `ABILITY_BENCH_TEST` uses `'RANDOM_FRIENDLY_CHARACTER'`, which is valid.
15. **Printed Rules Text Accurately Describes Effect?** **No** — describes an unimplemented `END_OF_SHIFT` team-wide heal (`Clear Checkout`) that does not exist in `abilities.ts`.
16. **Representable by Existing Creation Schema?** **Yes** if using `ABILITY_BENCH_TEST`'s real behavior (`Troubleshooting`), or **No** if an `END_OF_SHIFT` team-wide heal is required.
17. **Existing Engine Pathways Execute Effect Correctly?** **No** for team-wide character healing (`HEAL_STAMINA` at `abilities.ts:1769` lacks an `ALL_FRIENDLY` branch!); **Yes** for `ABILITY_BENCH_TEST`'s actual `START_OF_SHIFT` `+1/+1` random friendly buff.
18. **Existing Tests / Evidence:** [abilities.ts:1766-1795, 2526-2534](./src/engine/abilities.ts#L1766-L1795).
19. **Conflicts with Approved Mechanics or HOLD Decisions:** Proposal misquoted `ABILITY_BENCH_TEST` and assumed an `ALL_FRIENDLY` branch in `HEAL_STAMINA` that does not exist in `abilities.ts`. Zero HOLD conflicts.
20. **Recommended Disposition:** **`NEW MECHANIC REQUIRED`** — Flagged in `STAGE9_OFFICIAL_SET_1_UNRESOLVED_DESIGN_DECISIONS.md` for Director ruling: either **(Option A)** use `ABILITY_BENCH_TEST`'s real ongoing effect on `bw-s1-033` (*"Ongoing Policy — Troubleshooting: At the start of each of your shifts, give a random friendly character +1/+1 permanently"*), OR **(Option B)** approve implementing an `ALL_FRIENDLY` loop in `HEAL_STAMINA` and a new `ABILITY_CLEAR_CHECKOUT` ability.

---

#### Card #34 — `bw-s1-034`: **Unannounced Safety Inspection**
1. **Proposed Card ID:** `bw-s1-034`
2. **Proposed Name:** Unannounced Safety Inspection
3. **Card Type:** `POLICY` (Rarity: `UNCOMMON`)
4. **Department:** `FACILITIES` (UI Label: `"Anti Workstudy"`)
5. **Classification / Subtype:** `NONE` (`isWorkStudy: false`, `subtype: undefined`)
6. **Shift Cost:** `3`
7. **Attack and Health / Equipment Bonuses:** `0 / 0` (Policy)
8. **Proposed Ability ID:** `ABILITY_STAGE_HAZARD` (*Tangled Sandbag*)
9. **Actual Canonical Ability Definition (`src/engine/abilities.ts`):**
   - As proven on Cards #3 and #25, **`ABILITY_STAGE_HAZARD` DOES NOT EXIST** in `CANONICAL_ABILITY_CATALOG` or `ALL_OFFICIAL_ABILITIES_CATALOG`!
   - Notably, `CANONICAL_ABILITY_CATALOG` **does** have an unused `FACILITIES` / `ADMIN` ongoing tax Policy preset already wired into `actions.ts:176-182` and tested in `gate2_capability_repair.test.ts:502-543`: **`ABILITY_STRICT_AUDIT` (`Strict Audit Checklist` — [abilities.ts:520-528](./src/engine/abilities.ts#L520-L528): *"Opponents must pay +1 Shift to deploy characters while this Policy is active"*!)**
10. **Actual Trigger:** None (`ABILITY_STAGE_HAZARD` is undefined).
11. **Actual Effect and Target Behavior:** Unknown ability ID is stripped by `cardCompatibilityValidator.ts`, leaving a blank Policy.
12. **Actual Duration and Expiration:** N/A.
13. **Works on This Card Type (`POLICY`)?** **No** with non-existent `ABILITY_STAGE_HAZARD`; **Yes** if `ABILITY_STAGE_HAZARD` is added or if reassigned to existing `ABILITY_STRICT_AUDIT`.
14. **Proposed Target Filter Valid?** `'RANDOM_ENEMY_CHARACTER'` is valid in `abilities.ts`, but `ABILITY_STAGE_HAZARD` is missing from the catalog.
15. **Printed Rules Text Accurately Describes Effect?** **No** (references non-existent `Tangled Sandbag` / `ABILITY_STAGE_HAZARD`).
16. **Representable by Existing Creation Schema?** **No** with `ABILITY_STAGE_HAZARD`.
17. **Existing Engine Pathways Execute Effect Correctly?** `collectTriggerCandidates` (`abilities.ts:2526-2534`) does dispatch `END_OF_SHIFT` abilities on `activePlayer.activePolicy`, so if `ABILITY_STAGE_HAZARD` is added to the catalog it will work; alternatively, `ABILITY_STRICT_AUDIT` already works on `activePolicy` today (`actions.ts:176-182`).
18. **Existing Tests / Evidence:** [gate2_capability_repair.test.ts:502-543](./src/engine/tests/gate2_capability_repair.test.ts#L502-L543) (`SCEN-POL-03: Strict Audit Checklist tax applies via activePolicy`).
19. **Conflicts with Approved Mechanics or HOLD Decisions:** Invents non-existent ability ID `ABILITY_STAGE_HAZARD`. Zero HOLD conflicts.
20. **Recommended Disposition:** **`NEW MECHANIC REQUIRED`** — Flagged in `STAGE9_OFFICIAL_SET_1_UNRESOLVED_DESIGN_DECISIONS.md` for Director ruling: either **(Option A)** approve registering `ABILITY_STAGE_HAZARD` (`END_OF_SHIFT`, `DAMAGE: 1`, `RANDOM_ENEMY_CHARACTER`) in `CANONICAL_ABILITY_CATALOG`, OR **(Option B)** reassign `bw-s1-034` (*Unannounced Safety Inspection*) to existing canonical Policy ability **`ABILITY_STRICT_AUDIT` (`Strict Audit Checklist`: *"Ongoing Policy — Strict Audit Checklist: Opposing character deployments cost +1 additional Shift."* — verified in `SCEN-POL-03`)**.

---

#### Card #35 — `bw-s1-035`: **Peer Mentorship Charter**
1. **Proposed Card ID:** `bw-s1-035`
2. **Proposed Name:** Peer Mentorship Charter
3. **Card Type:** `POLICY` (Rarity: `RARE`)
4. **Department:** `TECH` (UI Label: `"Student"`)
5. **Classification / Subtype:** `NONE` (`isWorkStudy: false`, `subtype: undefined`)
6. **Shift Cost:** `3`
7. **Attack and Health / Equipment Bonuses:** `0 / 0` (Policy)
8. **Proposed Ability ID:** `ABILITY_WORK_BFF` (**WORK BFF**)
9. **Actual Canonical Ability Definition (`src/engine/abilities.ts:565-575`):**
   - `abilityId: 'ABILITY_WORK_BFF'`, `name: 'WORK BFF'`, `trigger: 'ON_PLAY'`, `targetFilter: 'ALL_FRIENDLY_CHARACTERS'`, `effectType: 'BUFF_STAT'`, `primaryValue: 1`, `secondaryValue: 1`, `duration: 'UNTIL_END_OF_TURN'`, `customDescription: 'When played for the first time, give all friendly cards +1/+1 for this turn.'`
   - **Compare with Existing Ongoing Work-Study Policy Ability `ABILITY_TIMBITS` ([abilities.ts:576-586](./src/engine/abilities.ts#L576-L586)):**
     - `ABILITY_WORK_BFF` is a **one-shot `ON_PLAY` `+1/+1` buff for 1 turn (`UNTIL_END_OF_TURN`)** to all friendly characters — meaning once the turn ends at Clock Out, a `POLICY` with `ABILITY_WORK_BFF` sits in `activePolicy` doing **nothing** on future turns (effectively acting as a one-shot Incident that also overwrites your active Policy slot!).
     - Moreover, if a `POLICY` with `ABILITY_WORK_BFF` is queued in the Booking Queue (`QUEUE_CARD`), when it expires at `SHIFT_START` ([turn_manager.ts:990-998](./src/engine/turn_manager.ts#L990-L998)), the engine dispatches `ON_DEPLOY` (not `ON_PLAY`), so `ABILITY_WORK_BFF` does not even fire if the Policy was queued!
     - By contrast, **`ABILITY_TIMBITS`** (`trigger: 'END_OF_SHIFT'`, `targetFilter: 'RANDOM_FRIENDLY_WORK_STUDY'`, `effectType: 'BUFF_STAT'`, `primaryValue: 1`, `secondaryValue: 0`, `duration: 'PERMANENT'`, *"At the end of your turn, give one Work Study card +1 Attack permanently"*) or **`ABILITY_RABBIT_IN_A_HAT`** (`trigger: 'ON_SPELL_CAST'`, *"Whenever you cast an Incident spell, give your characters on the battlefield +1 Attack permanently"*) are **genuine ongoing abilities** that fire every turn/spell while the `POLICY` is in `activePolicy`!
10. **Actual Trigger:** `ON_PLAY` (fires once when enacted from hand; never fires again).
11. **Actual Effect and Target Behavior:** Gives all friendly characters on `friendly.battlefield` `+1/+1` **for this turn only** (`UNTIL_END_OF_TURN`), not `+1/+1` permanently to Work Study characters.
12. **Actual Duration and Expiration:** Expires at the end of the turn (`CLOCK_OUT`), leaving a dead Policy in `activePolicy`.
13. **Works on This Card Type (`POLICY`)?** Fires once on `ON_PLAY` for 1 turn, then does nothing as an ongoing Policy.
14. **Proposed Target Filter Valid?** Proposal claimed `'ALL_FRIENDLY_WORK_STUDY'` (does not exist); actual `ABILITY_WORK_BFF` uses `'ALL_FRIENDLY_CHARACTERS'`.
15. **Printed Rules Text Accurately Describes Effect?** **No** — proposal claimed *"When enacted, give all active friendly Work Study characters +1/+1 permanently"*, whereas `ABILITY_WORK_BFF` is temporary (`UNTIL_END_OF_TURN`) and hits all friendly characters once.
16. **Representable by Existing Creation Schema?** Only if reassigned to an ongoing ability (`ABILITY_TIMBITS` or `ABILITY_RABBIT_IN_A_HAT`) or if its temporary 1-turn `WORK BFF` behavior is accepted.
17. **Existing Engine Pathways Execute Effect Correctly?** **No** for a permanent `+1/+1` Work Study anthem (does not exist in `CANONICAL_ABILITY_CATALOG`); **Yes** for `ABILITY_TIMBITS` (`END_OF_SHIFT`: give a random friendly Work Study `+1` Attack permanently) or `ABILITY_RABBIT_IN_A_HAT` (`ON_SPELL_CAST`: give all friendly characters `+1` Attack permanently).
18. **Existing Tests / Evidence:** [gate2_corrective_abilities.test.ts:975-1280](./src/engine/tests/gate2_corrective_abilities.test.ts#L975-L1280) (`ABILITY_WORK_BFF` & `ABILITY_TIMBITS`).
19. **Conflicts with Approved Mechanics or HOLD Decisions:** Proposal redefined `ABILITY_WORK_BFF` as a permanent Work Study anthem. Zero HOLD conflicts.
20. **Recommended Disposition:** **`NEW MECHANIC REQUIRED`** — Flagged in `STAGE9_OFFICIAL_SET_1_UNRESOLVED_DESIGN_DECISIONS.md` for Director ruling: either **(Option A)** reassign `bw-s1-035` (*Peer Mentorship Charter*) to existing canonical ongoing Work Study Policy ability **`ABILITY_TIMBITS` (`Timbits` — `END_OF_SHIFT`: *"Ongoing Policy — Timbits: At the end of each of your turns, give a random friendly Work Study character +1 Attack permanently"*)**, OR **(Option B)** approve a new catalog ability (`ABILITY_PEER_MENTORSHIP`) that permanently buffs all friendly Work Study characters `+1/+1`.

---

#### Card #36 — `bw-s1-036`: **Wellness Stipend Directive**
1. **Proposed Card ID:** `bw-s1-036`
2. **Proposed Name:** Wellness Stipend Directive
3. **Card Type:** `POLICY` (Rarity: `UNCOMMON`)
4. **Department:** `BOOKING` (UI Label: `"CHAOS"`)
5. **Classification / Subtype:** `NONE` (`isWorkStudy: false`, `subtype: undefined`)
6. **Shift Cost:** `2`
7. **Attack and Health / Equipment Bonuses:** `0 / 0` (Policy)
8. **Proposed Ability ID:** `ABILITY_VAC_TIME` (**Vac Time**)
9. **Actual Canonical Ability Definition (`src/engine/abilities.ts:610-618`):**
   - `abilityId: 'ABILITY_VAC_TIME'`, `name: 'Vac Time'`, `trigger: 'END_OF_SHIFT'`, `targetFilter: 'FRIENDLY_SUPERVISOR'`, `effectType: 'HEAL_PLAYER_HEALTH'`, `primaryValue: 1`, `customDescription: 'At the end of your turn, gain +1 Player Health.'`
10. **Actual Trigger:** `END_OF_SHIFT` (**NOT** `ON_PLAY`!).
11. **Actual Effect and Target Behavior:**
    - Because `collectTriggerCandidates` ([abilities.ts:2526-2534](./src/engine/abilities.ts#L2526-L2534)) inspects `activePlayer.activePolicy` during `END_OF_SHIFT`, a `POLICY` with `ABILITY_VAC_TIME` is actually a **true ongoing Policy** that restores **`+1` Player Health to your Supervisor at the end of every one of your turns** (clamped to `maxPlayerHealth` = `30`, [abilities.ts:1818-1828](./src/engine/abilities.ts#L1818-L1828))!
    - The proposal author mistakenly thought `ABILITY_VAC_TIME` was a one-shot `ON_PLAY: Restore 3 Player Health` ability, when in fact `ABILITY_VAC_TIME`'s real engine implementation (`END_OF_SHIFT: +1 Player Health every turn`) is **much better suited to an ongoing `POLICY` card**!
12. **Actual Duration and Expiration:** Ongoing at the end of every one of the controller's shifts while `Wellness Stipend Directive` remains in `activePolicy`.
13. **Works on This Card Type (`POLICY`)?** **Yes — 100% verified via `collectTriggerCandidates` (`abilities.ts:2526-2534`)!**
14. **Proposed Target Filter Valid?** **Yes** (`'FRIENDLY_SUPERVISOR'`, automatic).
15. **Printed Rules Text Accurately Describes Effect?** **No** — proposal text claimed *"When enacted, restore 3 Health to your Player Health"*, whereas `ABILITY_VAC_TIME` on a `POLICY` actually does: *"Ongoing Policy — Vac Time: At the end of each of your turns, restore 1 Player Health to your Supervisor."*
16. **Representable by Existing Creation Schema?** **Yes**, via `abilityId: 'ABILITY_VAC_TIME'`, `abilityName: 'Vac Time'`.
17. **Existing Engine Pathways Execute Effect Correctly?** **Yes.**
18. **Existing Tests / Evidence:** [gate2_capability_repair.test.ts:1040-1070](./src/engine/tests/gate2_capability_repair.test.ts#L1040-L1070), [abilities.ts:2526-2534](./src/engine/abilities.ts#L2526-L2534).
19. **Conflicts with Approved Mechanics or HOLD Decisions:** Proposal misquoted `ABILITY_VAC_TIME`'s trigger and value; zero HOLD conflicts.
20. **Recommended Disposition:** **`REASSIGN EXISTING ABILITY`** *(or `CORRECT TEXT` on `ABILITY_VAC_TIME`)* — Keep `ABILITY_VAC_TIME` (**Vac Time**) on `bw-s1-036` (*Wellness Stipend Directive*) and update its printed text to match its true ongoing `END_OF_SHIFT` Policy behavior: *"Ongoing Policy — Vac Time: At the end of each of your turns, gain +1 Player Health."*

---

## 5. SUMMARY VERIFICATION TABLE OF ALL 36 CARDS (`bw-s1-001` – `bw-s1-036`)

| Card ID | Proposed Name | Type / Subtype | Cost / Stats | Proposed `abilityId` | Actual Status of Proposed `abilityId` | Recommended Disposition | Corrected / Assigned `abilityId` (or Director Decision Ref) |
| :--- | :--- | :--- | :---: | :--- | :--- | :--- | :--- |
| `bw-s1-001` | **Avery Chen, Lead Floor Coordinator** | `CHARACTER` / `SUPERVISOR` | 5 SH `3/6` | `ABILITY_WORK_BFF` | Exists (`ON_PLAY`, `ALL_FRIENDLY_CHARACTERS`, `+1/+1` `UNTIL_END_OF_TURN`, 1st play only) | **`CORRECT TEXT`** | `ABILITY_WORK_BFF` (**WORK BFF**) + `Front Desk Guard` (Text corrected to temporary `+1/+1` to all friendly characters) |
| `bw-s1-002` | **Marcus Vance, Chief Systems Architect** | `CHARACTER` / `SUPERVISOR` | 6 SH `3/7` | `ABILITY_BENCH_TEST` | Exists (`START_OF_SHIFT`, `RANDOM_FRIENDLY_CHARACTER`, `+1/+1` `PERMANENT`) | **`CORRECT TEXT`** | `ABILITY_BENCH_TEST` (**Troubleshooting**) + `Front Desk Guard` (Text corrected to `START_OF_SHIFT` `+1/+1` random friendly) |
| `bw-s1-003` | **Dean Evelyn Frost, Compliance Director** | `CHARACTER` / `SUPERVISOR` | 6 SH `4/6` | `ABILITY_STAGE_HAZARD` | **Does Not Exist** in `abilities.ts` | **`NEW MECHANIC REQUIRED`** | **Decision D1:** New `ABILITY_STAGE_HAZARD` (`END_OF_SHIFT` 1 random dmg) OR existing `ABILITY_HEAVY_FLIGHT_CASE` (**Rapid Return**) |
| `bw-s1-004` | **Sloane Mercer, Master Scheduler** | `CHARACTER` / `SUPERVISOR` | 5 SH `3/5` | `ABILITY_CLIPBOARD_AUDIT` | **Does Not Exist** in `abilities.ts` | **`REASSIGN EXISTING ABILITY`** | `ABILITY_RABBIT_IN_A_HAT` (**Rabbit in a Hat** — `ON_SPELL_CAST` `+1` team ATK) or `ABILITY_EXPRESS_CHECKOUT` (**Decision D2**) |
| `bw-s1-005` | **Director Zeke "The Void" Sterling** | `CHARACTER` / `SUPERVISOR` | 7 SH `5/6` | `ABILITY_OVERLOAD_CIRCUIT` | **Does Not Exist** in `abilities.ts` | **`NEW MECHANIC REQUIRED`** | **Decision D3:** New `ABILITY_OVERLOAD_CIRCUIT` (1 enemy AoE) OR existing `ABILITY_HOT_LIGHTS` (**Cap Stone Order**) + `Rush` |
| `bw-s1-006` | **Lobby Check-In Monitor** | `CHARACTER` / `WORK_STUDY` | 1 SH `1/3` | `ABILITY_DIVINE_LANYARD` | Exists (`ON_DEPLOY`, `SELF`, grants `hasFirstDamageShield = true`, `+0` buffer) | **`CORRECT TEXT`** | `ABILITY_DIVINE_LANYARD` (**Successful scan**) + `Front Desk Guard` (Text corrected: blocks first damage, no `+1` buffer) |
| `bw-s1-007` | **Double-Shift Trainee** | `CHARACTER` / `WORK_STUDY` | 1 SH `1/1` | `ABILITY_INTERN_SURGE` | **Does Not Exist** (`SUMMON_TOKEN` unimplemented) | **`NEW MECHANIC REQUIRED`** | **Decision D4:** New `SUMMON_TOKEN` effect OR existing `ABILITY_GRADUATING` (**Graduating** `ON_CLOCK_OUT` `+1/+2`) |
| `bw-s1-008` | **Overnight Return Clerk** | `CHARACTER` / `WORK_STUDY` | 2 SH `2/2` | `ABILITY_CABLE_TANGLE` | **Does Not Exist** (Negative Attack debuff unimplemented) | **`NEW MECHANIC REQUIRED`** | **Decision D5:** New enemy Attack debuff OR existing `ABILITY_FADER_CORRODER` (**Fader Corroder**) / `ABILITY_RESERVATION_HOLD` |
| `bw-s1-009` | **Boom Pole Accompanist** | `CHARACTER` / `WORK_STUDY` | 2 SH `2/2` | `ABILITY_ACTING_STUDENT` | Exists (`START_OF_COMBAT`, `ANOTHER_RANDOM_FRIENDLY_CHARACTER`, `+2/+2` `PERMANENT`) | **`CORRECT TEXT`** | `ABILITY_ACTING_STUDENT` (**Acting Student** — text corrected to `START_OF_COMBAT` random teammate `+2/+2`) |
| `bw-s1-010` | **Cage Barcode Scanner** | `CHARACTER` / `WORK_STUDY` | 2 SH `2/3` | `ABILITY_EXPRESS_CHECKOUT` | Exists (`ON_DEPLOY`, `SELF`, `DRAW_CARDS: 1`) | **`CORRECT TEXT`** | `ABILITY_EXPRESS_CHECKOUT` (**Express Checkout** — text clarified: fires on deploy from hand or queue) |
| `bw-s1-011` | **Waitlist Scalper** | `CHARACTER` / `WORK_STUDY` | 2 SH `3/1` | `ABILITY_CABLE_WHIP` | **Does Not Exist** in `abilities.ts` | **`REASSIGN EXISTING ABILITY`** | `ABILITY_EXPOSÉ_REPORT` (**Boss Dirt** — `ON_DEPLOY`: 2 dmg to enemy Supervisor) + `Infiltration` |
| `bw-s1-012` | **Switchboard Triage Tech** | `CHARACTER` / `WORK_STUDY` | 3 SH `2/4` | `ABILITY_GAFFER_PATCH` | Typo ID — actual ID is `ABILITY_GAFFER_TAPE_PATCH` | **`REASSIGN EXISTING ABILITY`** | `ABILITY_GAFFER_TAPE_PATCH` (**Gaffer Tape Patch** — `ON_DEPLOY`: Restore 3 Health to friendly character) + `Front Desk Guard` |
| `bw-s1-013` | **Overdue Gear Collector** | `CHARACTER` / `WORK_STUDY` | 3 SH `3/3` | `ABILITY_RED_TAPE` | **Does Not Exist** (and `ABILITY_BUREAUCRATIC_RED_TAPE` is HOLD Q2) | **`NEW MECHANIC REQUIRED`** | **Decision D6:** New `ON_ATTACK` enemy debuff OR existing `ABILITY_ROLLING_SOUND` (**Pin Over ride**) / `ABILITY_HEAVY_FLIGHT_CASE` |
| `bw-s1-014` | **Ghost-Shift Sub** | `CHARACTER` / `WORK_STUDY` | 3 SH `3/2` | `ABILITY_FAST_TRACK` | Mismatched ID (`ABILITY_FAST_TRACK` is queue `-1`; `+1` temp Shift is `ABILITY_EMERGENCY_FUNDING`) | **`REASSIGN EXISTING ABILITY`** | `ABILITY_EMERGENCY_FUNDING` (**Shift Help** — `ON_PLAY`: Gain 1 temporary Shift Hour this turn) + `Infiltration` |
| `bw-s1-015` | **Prof. Julian Vance, Acoustic Inspector** | `CHARACTER` / `FACULTY` | 4 SH `3/4` | `ABILITY_GRADUATING` | Conflict (`ABILITY_GRADUATING` is `ON_CLOCK_OUT` `+1/+2`, NOT `-1/-1`) + HOLD Q8 (`Tenured Immunity`) | **`NEW MECHANIC REQUIRED`** | **Decision D7:** Reassign to `ABILITY_ROOT_CAUSE_ANALYSIS` (**Pin Access Removed**) OR new `-1/-1` debuff; omit `Tenured Immunity` per HOLD Q8 |
| `bw-s1-016` | **Greenroom Barista Intern** | `CHARACTER` / `WORK_STUDY` | 4 SH `3/4` | `ABILITY_MORALE_BOOST` | **Does Not Exist** in `abilities.ts` | **`REASSIGN EXISTING ABILITY`** | `ABILITY_ROLLING_SOUND` (**Pin Over ride** — `ON_ATTACK`: `+1` Attack to all friendly characters this turn) |
| `bw-s1-017` | **Server Rack Custodian** | `CHARACTER` / `WORK_STUDY` | 5 SH `3/6` | `ABILITY_FIRST_AID_KIT` | **Does Not Exist** — actual ID is `ABILITY_SUPERVISOR_COUNSEL` | **`REASSIGN EXISTING ABILITY`** | `ABILITY_SUPERVISOR_COUNSEL` (**Happy Vicky** — `ON_DEPLOY`: Restore 4 Player Health to your Supervisor) + `Front Desk Guard` |
| `bw-s1-018` | **Prof. Arthur Pendelton, Safety Marshal** | `CHARACTER` / `FACULTY` | 7 SH `5/6` | `ABILITY_FEEDBACK_SPIKE` | **Does Not Exist** — actual ID is `ABILITY_SHORT_CIRCUIT` (+ HOLD Q8 `Tenured Immunity`) | **`REASSIGN EXISTING ABILITY`** | `ABILITY_SHORT_CIRCUIT` (**Spotify Take over** — `ON_PLAY`: Deal 3 damage to an opposing character); omit `Tenured Immunity` per HOLD Q8 |
| `bw-s1-019` | **Prof. Helena Thorne, Archival Sovereign** | `CHARACTER` / `FACULTY` | 8 SH `6/8` | `ABILITY_EMERGENCY_STASH` | **Does Not Exist** — actual ID is `ABILITY_CAGE_LOCKDOWN` (+ HOLD Q8 `Tenured Immunity`) | **`REASSIGN EXISTING ABILITY`** | `ABILITY_CAGE_LOCKDOWN` (**Timmy Run** — `ON_DEPLOY`: Give all friendly characters `+2` Health this turn) + `Front Desk Guard` |
| `bw-s1-020` | **Laminated Pass Holder** | `EQUIPMENT` / `NONE` | 1 SH `+0/+1` | `ABILITY_DIVINE_LANYARD` | Exists & verified on `EQUIPMENT` (`grantFirstDamageShield`) | **`COMPATIBLE`** | `ABILITY_DIVINE_LANYARD` (**Successful scan**) |
| `bw-s1-021` | **Coiled XLR Boom Lead** | `EQUIPMENT` / `NONE` | 2 SH `+2/+0` | `ABILITY_RABBIT_IN_A_HAT` | Conflict (`ABILITY_RABBIT_IN_A_HAT` is `ON_SPELL_CAST` `+1` ATK, NOT Draw 1) | **`REASSIGN EXISTING ABILITY`** | `ABILITY_EXPRESS_CHECKOUT` (**Express Checkout** — `ON_DEPLOY`: Draw 1 card when equipped, verified by Test E-17) |
| `bw-s1-022` | **Ergonomic Utility Harness** | `EQUIPMENT` / `NONE` | 2 SH `+1/+2` | `Front Desk Guard` (Keyword) | Exists & verified on `EQUIPMENT` (`grantedKeywords`) | **`COMPATIBLE`** | Keyword Grant: `Front Desk Guard` (`abilityId: null`) |
| `bw-s1-023` | **Calibration Signal Generator** | `EQUIPMENT` / `NONE` | 3 SH `+1/+3` | `ABILITY_BENCH_TEST` | Exists & fires on attached `EQUIPMENT` (`START_OF_SHIFT` `+1/+1` random friendly) | **`CORRECT TEXT`** | `ABILITY_BENCH_TEST` (**Troubleshooting** — text corrected to `START_OF_SHIFT` `+1/+1` to a random friendly character) |
| `bw-s1-024` | **Master Override Keycard** | `EQUIPMENT` / `NONE` | 3 SH `+2/+1` | `ABILITY_FAST_TRACK` | Mismatched ID (`+1` temp Shift is `ABILITY_EMERGENCY_FUNDING`) | **`REASSIGN EXISTING ABILITY`** | `ABILITY_EMERGENCY_FUNDING` (**Shift Help** — `ON_PLAY`: Gain 1 temporary Shift Hour this turn when equipped) |
| `bw-s1-025` | **Stabilized Gimbal Rig** | `EQUIPMENT` / `NONE` | 4 SH `+3/+2` | `ABILITY_STAGE_HAZARD` | **Does Not Exist** in `abilities.ts` | **`NEW MECHANIC REQUIRED`** | **Decision D1/D8:** New `ABILITY_STAGE_HAZARD` OR existing `ABILITY_UNATTENDED_RODENT` (**NO shift coverage** — `ON_CLOCK_OUT` 2 random dmg, verified by Test E-26) |
| `bw-s1-026` | **Triple-Shot Espresso Run** | `INCIDENT` / `NONE` | 1 SH — | `ABILITY_REDBULL_CHUG` | Exists (`ON_PLAY`, `ANY_FRIENDLY_CHARACTER`, `+2/+3` `UNTIL_NEXT_TURN_START`) | **`CORRECT TEXT`** | `ABILITY_REDBULL_CHUG` (**Redbull Chug** — text corrected to `+2/+3` to a friendly character until next turn start) |
| `bw-s1-027` | **Mandatory Gear Recall** | `INCIDENT` / `NONE` | 2 SH — | `ABILITY_CONFISCATE_GEAR` | **Does Not Exist** — actual ID is `ABILITY_WORKAROUND` | **`REASSIGN EXISTING ABILITY`** | `ABILITY_WORKAROUND` (**Gear Return** — `ON_PLAY`: Destroy an attached Equipment card on an opposing character) |
| `bw-s1-028` | **Emergency Sub Requisition** | `INCIDENT` / `NONE` | 1 SH — | `ABILITY_DOUBLE_BOOKED` | **Does Not Exist** — actual `+2` Shift ID is `ABILITY_BUDGET_REALLOCATION` | **`REASSIGN EXISTING ABILITY`** | `ABILITY_BUDGET_REALLOCATION` (**Shift Help** — `ON_PLAY`: Gain 2 temporary Shift Hours this turn) |
| `bw-s1-029` | **Booth Monitor Blowout** | `INCIDENT` / `NONE` | 2 SH — | `ABILITY_FEEDBACK_SPIKE` | **Does Not Exist** — actual ID is `ABILITY_SHORT_CIRCUIT` | **`REASSIGN EXISTING ABILITY`** | `ABILITY_SHORT_CIRCUIT` (**Spotify Take over** — `ON_PLAY`: Deal 3 damage to target opposing character) |
| `bw-s1-030` | **Breakroom Donut Drop** | `INCIDENT` / `NONE` | 2 SH — | `ABILITY_EMERGENCY_STASH` | **Does Not Exist** — actual ID is `ABILITY_CAGE_LOCKDOWN` | **`REASSIGN EXISTING ABILITY`** | `ABILITY_CAGE_LOCKDOWN` (**Timmy Run** — `ON_PLAY`: Give all friendly characters `+2` Health this turn) |
| `bw-s1-031` | **Breaker Panel Short** | `INCIDENT` / `NONE` | 3 SH — | `ABILITY_OVERLOAD_CIRCUIT` | **Does Not Exist** in `abilities.ts` | **`NEW MECHANIC REQUIRED`** | **Decision D3:** New `ABILITY_OVERLOAD_CIRCUIT` (1 enemy AoE) OR existing `ABILITY_HOT_LIGHTS` (**Cap Stone Order** — 2 AoE dmg to all characters) |
| `bw-s1-032` | **Administrative Expulsion Notice** | `INCIDENT` / `NONE` | 4 SH — | `ABILITY_FALSE_FIRE_ALARM` | **Does Not Exist** — actual ID is `ABILITY_DISCIPLINARY_DISMISSAL` | **`REASSIGN EXISTING ABILITY`** | `ABILITY_DISCIPLINARY_DISMISSAL` (**Shift Exchange** — `ON_PLAY`: Remove target opposing character from the battlefield) |
| `bw-s1-033` | **Mandatory Rest Period Policy** | `POLICY` / `NONE` | 2 SH — | `ABILITY_BENCH_TEST` | Exists as `START_OF_SHIFT` `+1/+1` random friendly (no `ALL_FRIENDLY` heal exists in `HEAL_STAMINA`) | **`NEW MECHANIC REQUIRED`** | **Decision D9:** Use real `ABILITY_BENCH_TEST` (**Troubleshooting** ongoing `START_OF_SHIFT` `+1/+1` random friendly) OR implement new `ALL_FRIENDLY` heal |
| `bw-s1-034` | **Unannounced Safety Inspection** | `POLICY` / `NONE` | 3 SH — | `ABILITY_STAGE_HAZARD` | **Does Not Exist** in `abilities.ts` | **`NEW MECHANIC REQUIRED`** | **Decision D1/D10:** New `ABILITY_STAGE_HAZARD` OR existing Policy ability `ABILITY_STRICT_AUDIT` (**Strict Audit Checklist**: `+1` Shift enemy deploy tax) |
| `bw-s1-035` | **Peer Mentorship Charter** | `POLICY` / `NONE` | 3 SH — | `ABILITY_WORK_BFF` | Conflict (`ABILITY_WORK_BFF` is 1-turn `ON_PLAY` `+1/+1` to all friendlies, not ongoing/permanent Work Study anthem) | **`NEW MECHANIC REQUIRED`** | **Decision D11:** Reassign to ongoing Work Study Policy `ABILITY_TIMBITS` (**Timbits** — `END_OF_SHIFT` `+1` ATK to a Work Study) OR implement new permanent Work Study anthem |
| `bw-s1-036` | **Wellness Stipend Directive** | `POLICY` / `NONE` | 2 SH — | `ABILITY_VAC_TIME` | Exists (`END_OF_SHIFT`, `FRIENDLY_SUPERVISOR`, `HEAL_PLAYER_HEALTH: 1` every turn while Policy is active) | **`REASSIGN EXISTING ABILITY`** | `ABILITY_VAC_TIME` (**Vac Time** — text corrected to ongoing `END_OF_SHIFT`: *"At the end of each of your turns, gain +1 Player Health."*) |
