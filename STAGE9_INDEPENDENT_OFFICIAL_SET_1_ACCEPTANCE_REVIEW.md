# BOOKING WARS — STAGE 9 INDEPENDENT OFFICIAL SET 1 ACCEPTANCE REVIEW
## Independent Read-Only Verification of Workstream A, Workstream C & Set 1 Structure

**Project:** BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE  
**Workspace:** `/Users/stevensm/antigravity/Booking-Wars`  
**Role:** Independent Read-Only Design Acceptance Reviewer (`stage9-design-reviewer`)  
**Date:** November 23, 2026  
**Mode:** Strictly Read-Only (`0` source code, card definition, IndexedDB, `localStorage`, artwork, or Git modifications)  
**Deliverable:** [STAGE9_INDEPENDENT_OFFICIAL_SET_1_ACCEPTANCE_REVIEW.md](./STAGE9_INDEPENDENT_OFFICIAL_SET_1_ACCEPTANCE_REVIEW.md)

---

## 1. EXECUTIVE SUMMARY & PER-AREA VERDICTS

| Acceptance Area | Independent Verdict | Summary Basis |
| :--- | :---: | :--- |
| **1. Imported Collection Acceptance (Workstream A)** | **`ACCEPT`** *(with documented `webview_browser` IndexedDB raw-ID limitation)* | Source-code pathway (`storage.getAllPlayableCards()` → `cardCompatibilityValidator.validate()` → `cardBridge.getImportedCards()` → `matchBridge.ts:1218` → `aiDeckBuilder.filterEligibleCards()`) and live `http://localhost:3000/` counts (`79` Archive Scans, `74` Playable Variations, `64` Runtime/Collection/Deck Builder/AI Pool, `10` excluded variations, `10` zero-variation scans) are independently verified and non-conflated. |
| **2. Official Set 1 Technical Compatibility & Proposal Acceptance (Workstream C)** | **`ACCEPT WITH CORRECTIONS`** | The Workstream C audit (`36_CARD_COMPATIBILITY_MATRIX`, `CORRECTED_PROPOSAL`, `UNRESOLVED_DESIGN_DECISIONS`) accurately exposes all 12 false technical claims in the original proposal, preserves all 8 Stage 7 abilities without redefinition, accurately audits all 5 keywords, preserves all 12 `HOLD` decisions (`Q1–Q8`, `E-23`, `E-25`, `E-27`, `E-28`), and leaves `src/` 100% untouched (`diff -rq` exit code 0). Minor proposal/master-plan cleanups and Director rulings (`D1–D11`, `S1–S3`) remain open before implementation. |
| **3. Structural Acceptance** | **`ACCEPT`** | `5` Supervisors + `14` Characters (`11` `WORK_STUDY`, `3` `FACULTY`) + `6` Equipment + `7` Incidents + `4` Policies = **`36` brand-new Official Set 1 cards** (`bw-s1-001`–`bw-s1-036`), pairing with `64` Imported cards for the **`100`-card** long-term target (`Implementation Authorization: NOT GRANTED`). |

---

## 2. VERIFICATION OF ZERO SOURCE CODE & DATABASE MODIFICATIONS

- **Direct Filesystem Diff:** Executed `diff -rq src /tmp/booking_wars_stage8_final_post_backup/src` — exited with code **`0`** and zero diff output.
- **Stage 7 `HOLD` & Engine Integrity:** `src/engine/` remains 100% identical to the Stage 8 post-backup snapshot. All 12 `HOLD` decisions (`Q1–Q8`, `E-23`, `E-25`, `E-27`, `E-28`) are untouched in code and tests.

---

## 3. AREA 1 VERDICT: IMPORTED COLLECTION ACCEPTANCE (WORKSTREAM A) — `ACCEPT`

### 3.1 Independent Source-Code Pathway Verification
We directly inspected the production TypeScript pathway rather than relying on report summaries:
1. **No Alternate Scan-to-Card Pathway:** [`src/ui/archive/cardBridge.ts:123-142`](./src/ui/archive/cardBridge.ts#L123-L142) (`getImportedCards()`) loads exclusively from `this.storage.getAllPlayableCards()` and admits **only** records where `report.isPlayable && report.category === 'VALID_PLAYABLE'` from [`cardCompatibilityValidator.ts:240-360`](./src/ui/archive/cardCompatibilityValidator.ts#L240-L360). Raw `archive_records` scans cannot enter gameplay without a valid `PlayableCardDefinition`.
2. **Exact Validation Gate Mechanics:**
   - [`cardCompatibilityValidator.ts:249-252`](./src/ui/archive/cardCompatibilityValidator.ts#L249-L252) looks up `card.abilityId` in `CANONICAL_ABILITY_CATALOG` (missing IDs emit a warning and strip the ability).
   - [`cardCompatibilityValidator.ts:301-321`](./src/ui/archive/cardCompatibilityValidator.ts#L301-L321) rejects non-character or `SUPERVISOR` cards marked `isWorkStudy: true` / `subtype: 'WORK_STUDY'`, then invokes `validateImportedCard(enginePayload)` in [`src/engine/card_importer.ts:81-99`](./src/engine/card_importer.ts#L81-L99), which rejects any ability whose `effectType` is absent from `VALID_EFFECTS` (e.g., `RANDOM_CHAOS_EFFECT`, `GRANT_DAMAGE_SHIELD`) or whose `targetFilter` is absent from `VALID_TARGET_FILTERS`.
3. **Unified Collection / Deck Builder / AI Deck Pool:**
   - [`src/ui/archive/matchBridge.ts:1218`](./src/ui/archive/matchBridge.ts#L1218) passes `this.bridge.getCollectionCards({ loadArtwork: false })` directly into `aiDeckBuilder.constructDeck()`.
   - [`src/ui/archive/aiDeckBuilder.ts:355-416`](./src/ui/archive/aiDeckBuilder.ts#L355-L416) (`filterEligibleCards()`) admits all cards with valid `cardType` (`CHARACTER | EQUIPMENT | POLICY | INCIDENT`) and `department` (`TECH | ADMIN | FACILITIES | BOOKING | CHAOS`) unless `isActive === false`. Thus all `64` valid imported cards enter Collection, Deck Builder, and AI Deck Pool identically.

### 3.2 Count Reconciliation & Non-Conflation Check
Workstream A (`STAGE9_IMPORTED_CARD_PLAYABILITY_RECONCILIATION.md` & `STAGE9_IMPORTED_COLLECTION_64_CARD_MATRIX.md`) cleanly separates all four layers without conflation:
- **Archive Scans (`archive_records`):** `79` (`69` with variations + `10` with `0` variations: 8 card-back scans, `original.png`, `TIMS_EQUIPTMENT.png`).
- **Playable Definitions (`playable_definitions`):** `74` (`64` scans × 1 variation + `5` scans × 2 variations).
- **Runtime Collection / Card Collection / Deck Builder / AI Pool:** `64` (`Total Collection: 86` = `22` Official + `64` Imported).
- **Filtered-Out Variations (`74 - 64 = 10`):** `BRAIN` (Var 1), `DARIK CHAOS`, `DRE FRONT`, `DYLAN WRAY FRONT`, `RYANN WITCH`, `STERN CARRARA`, `SPIDER LEV`, `IMPOSTER MATT` (Var 1 & Var 2), and `TAYA CHAOS`.

### 3.3 Explicit Evidence Limitation (Honest Boundary)
Because `webview_browser` blocks `page.evaluate`, `window.indexedDB`, and direct `localStorage` reads:
- The `64`-card baseline count, card titles, stats, and `10` excluded variation titles are **established** from the live UI (`817e37bd`) and deterministic code trace.
- However, exact opaque `arch-*` / `play-*` IDs and exact per-record `validate()` error strings for `8` of the `10` excluded variations (those not explained by `RANDOM_CHAOS_EFFECT` / `GRANT_DAMAGE_SHIELD` missing from `VALID_EFFECTS`) are **inferred** as `SUPERVISOR + isWorkStudy` conflicts rather than dumped from raw IndexedDB records. Workstream A explicitly discloses this limitation rather than fabricating IDs.

---

## 4. AREA 2 VERDICT: OFFICIAL SET 1 TECHNICAL COMPATIBILITY & PROPOSAL ACCEPTANCE (WORKSTREAM C) — `ACCEPT WITH CORRECTIONS`

### 4.1 Verification of Original Proposal Errors Exposed by Workstream C
We independently verified against `src/engine/abilities.ts`, `actions.ts`, `combat.ts`, `state.ts`, `card_importer.ts`, and `CreatePlayableCardModal.tsx` that **all 12 technical corrections** in `STAGE9_OFFICIAL_SET_1_UNRESOLVED_DESIGN_DECISIONS.md` Section 2 are accurate:
- **15 Non-Existent Ability IDs Caught:** `ABILITY_STAGE_HAZARD`, `ABILITY_CLIPBOARD_AUDIT`, `ABILITY_OVERLOAD_CIRCUIT`, `ABILITY_INTERN_SURGE`, `ABILITY_CABLE_TANGLE`, `ABILITY_CABLE_WHIP`, `ABILITY_GAFFER_PATCH`, `ABILITY_RED_TAPE`, `ABILITY_MORALE_BOOST`, `ABILITY_FIRST_AID_KIT`, `ABILITY_FEEDBACK_SPIKE`, `ABILITY_EMERGENCY_STASH`, `ABILITY_CONFISCATE_GEAR`, `ABILITY_DOUBLE_BOOKED`, and `ABILITY_FALSE_FIRE_ALARM` do **not** exist in [`src/engine/abilities.ts:192-619`](./src/engine/abilities.ts#L192-L619).
- **`CreatePlayableCardModal.tsx:30` Corrected:** Already imports `ALL_OFFICIAL_ABILITIES_CATALOG` (not `OFFICIAL_ABILITIES_CATALOG`).
- **`CreatePlayableCardModal.tsx:167-168, 193` Bug Verified:** Confirmed `isWorkStudyCharacter = cardType === 'CHARACTER' && !isSupervisorCard` stamps `{ isWorkStudy: true, subtype: 'WORK_STUDY' }` onto all non-Supervisor characters saved in the UI modal, even `"Prof."` / `FACULTY` characters.
- **`cardBridge.ts:340-355` Verified:** Built-in `CARD_LIBRARY` Work Study classification uses a hardcoded 8-ID array `isCanonicalWorkStudy`, which would misclassify new `bw-s1-006`–`bw-s1-017` cards as `isWorkStudy: false` unless updated (Decision `S2`).
- **`TargetFilter` & `VALID_EFFECTS` Verified:** [`abilities.ts:78-98`](./src/engine/abilities.ts#L78-L98) and [`card_importer.ts:87-99`](./src/engine/card_importer.ts#L87-L99) do **not** include `'NONE'`, `'ANY_CHARACTER'`, `'ALL_FRIENDLY_WORK_STUDY'`, or `SUMMON_TOKEN`.
- **Core Engine Rules Verified:**
  - `activePolicy` is a single slot ([`actions.ts:716-724`](./src/engine/actions.ts#L716-L724)), not an array.
  - Non-Incident `ON_PLAY` manual-target abilities pre-validate targets and reject play when `0` legal targets exist ([`actions.ts:350-359`](./src/engine/actions.ts#L350-L359)).
  - `HEAL_STAMINA` ([`abilities.ts:1766-1795`](./src/engine/abilities.ts#L1766-L1795)) only handles `target.type === 'CHARACTER' || target.type === 'SELF'` (no `ALL_FRIENDLY` branch).
  - `BUFF_STAT` ([`abilities.ts:1848-1882`](./src/engine/abilities.ts#L1848-L1882)) checks `if (effBuff > 0)` and `if (staBuff > 0)` — negative stat debuffs are ignored.
  - `collectTriggerCandidates` ([`abilities.ts:2489-2540`](./src/engine/abilities.ts#L2489-L2540)) dispatches triggers on battlefield characters, attached `attachments`, and `activePlayer.activePolicy`.

### 4.2 Verification of the 8 Flagged Canonical Ability Conflicts
Verified directly against [`src/engine/abilities.ts:192-619`](./src/engine/abilities.ts#L192-L619):
1. `ABILITY_WORK_BFF` (`abilities.ts:565-575`): `ON_PLAY`, `ALL_FRIENDLY_CHARACTERS`, `BUFF_STAT +1/+1`, `UNTIL_END_OF_TURN`, first play only (`hasBeenPlayedBefore` checked at `abilities.ts:1892-1901`). Correctly preserved on `bw-s1-001`; `bw-s1-035` flagged under `D11`.
2. `ABILITY_ACTING_STUDENT` (`abilities.ts:554-564`): `START_OF_COMBAT`, `ANOTHER_RANDOM_FRIENDLY_CHARACTER`, `+2/+2` `PERMANENT`. Correctly updated on `bw-s1-009`.
3. `ABILITY_GRADUATING` (`abilities.ts:543-553`): `ON_CLOCK_OUT`, `RANDOM_FRIENDLY_CHARACTER`, `+1/+2` `PERMANENT`. Not redefined; `bw-s1-015` flagged under `D7` and `ABILITY_GRADUATING` offered as Path B on `bw-s1-007`.
4. `ABILITY_RABBIT_IN_A_HAT` (`abilities.ts:599-609`): `ON_SPELL_CAST`, `ALL_FRIENDLY_CHARACTERS`, `+1/+0` `PERMANENT`. Moved to `bw-s1-004`; `bw-s1-021` reassigned to `ABILITY_EXPRESS_CHECKOUT` (`ON_DEPLOY`, `DRAW_CARDS: 1`, `abilities.ts:213-221`).
5. `ABILITY_REDBULL_CHUG` (`abilities.ts:587-598`): `ON_PLAY`, `ANY_FRIENDLY_CHARACTER`, `+2/+3` `UNTIL_NEXT_TURN_START`, `requiresManualTarget: true`. Correctly updated on `bw-s1-026`.
6. `ABILITY_VAC_TIME` (`abilities.ts:610-618`): `END_OF_SHIFT`, `FRIENDLY_SUPERVISOR`, `HEAL_PLAYER_HEALTH: 1`. Correctly updated as ongoing Policy on `bw-s1-036`.
7. `ABILITY_DIVINE_LANYARD` (`abilities.ts:394-402`, `1885-1888`): `ON_DEPLOY`, `SELF`, `primaryValue: 0`, grants `hasFirstDamageShield` only (no `+1` Health buffer). Correctly updated on `bw-s1-006` and `bw-s1-020`.
8. `ABILITY_DOUBLE_BOOKED`: Absent from `CANONICAL_ABILITY_CATALOG`; `bw-s1-028` cleanly reassigned to `ABILITY_BUDGET_REALLOCATION` (`abilities.ts:267-276`, `MODIFY_SHIFT` `+2` temp Shift).

### 4.3 Keyword & Disposition Audit
- **Keywords (`combat.ts:75-106`, `cardCompatibilityValidator.ts:256-260`, `338`):** `Front Desk Guard`, `Rush`, `First Responder`, and `Infiltration` are fully implemented and accurately described. `Tenured Immunity` has zero runtime protection (`HOLD Q8`) and is appropriately omitted from printed rules text on `bw-s1-015`, `bw-s1-018`, and `bw-s1-019` (`"Prof."` prefix already sets `subtype: 'FACULTY'`, `isWorkStudy: false` in `cardBridge.ts:340` / `cardCompatibilityValidator.ts:338`).
- **36-Card Disposition Split:** `2` `COMPATIBLE` + `7` `CORRECT TEXT` + `16` `REASSIGN EXISTING ABILITY` + `11` `NEW MECHANIC REQUIRED` (`D1–D11`) = `36` cards.

### 4.4 Required Corrections / Open Items Found in Review
1. **`STAGE9_OFFICIAL_SET_1_DESIGN_MASTER_PLAN.md` Historical Body:** While Section 0 Addendum (`lines 23–47`) accurately supersedes them, `Sections 1–11` (`lines 50–268`) still display the obsolete Nov 20 numbers (`19` playable / `45` unconverted, `100% Engine Compatibility (36 of 36)`). Keep Section 0 as the authoritative summary or mark Sections 1–8 clearly as archived/superseded if shared directly with stakeholders.
2. **Card #22 (`bw-s1-022`, Ergonomic Utility Harness):** `STAGE9_OFFICIAL_SET_1_CORRECTED_PROPOSAL.md:431` mentions *"abilityId: null (Keyword Grant: Front Desk Guard, or abilityId: 'ABILITY_FRONT_DESK_GUARD' / Staging Order 1)"*. Recommend strictly using `abilityId: null` + `keywords: ['Front Desk Guard']`, because `ABILITY_FRONT_DESK_GUARD` (`abilities.ts:385-393`) is a `START_OF_SHIFT` no-op (`primaryValue: 0`) that does not itself grant `isFrontDeskGuard` (`recalculateKeywords` reads `grantedKeywords`).
3. **Balance Alert — Card #26 (`bw-s1-026`, Triple-Shot Espresso Run):** Correctly flagged in Workstream C Section 3.3 (`line 733`): `+2/+3` until next turn start (`ABILITY_REDBULL_CHUG`) at Cost `1` is above curve; recommend Director review of Cost `1` vs Cost `2`.
4. **Remaining Director Decisions (`D1–D11`, `S1–S3`, `HOLD Q8`):** The 11 `NEW MECHANIC REQUIRED` cards (`bw-s1-003`, `005`, `007`, `008`, `013`, `015`, `025`, `031`, `033`, `034`, `035`), the 3 schema fixes (`S1` `CreatePlayableCardModal.tsx` Faculty flag, `S2` `cardBridge.ts` Work Study default, `S3` `ABILITY_BUDGET_REALLOCATION` label), and `HOLD Q8` (`Tenured Immunity` on `bw-s1-015/018/019`) require explicit Director selection before any implementation begins.

---

## 5. AREA 3 VERDICT: STRUCTURAL ACCEPTANCE — `ACCEPT`

- **Official Set 1 Breakdown (`36` Brand-New Cards, `bw-s1-001`–`bw-s1-036`):**
  - `5` Supervisors (`bw-s1-001`–`005`, 1 per Department)
  - `14` Characters (`bw-s1-006`–`019`: `11` `WORK_STUDY`, `3` `FACULTY`)
  - `6` Equipment (`bw-s1-020`–`025`)
  - `7` Incidents (`bw-s1-026`–`032`)
  - `4` Policies (`bw-s1-033`–`036`)
  - **Total:** `5 + 14 + 6 + 7 + 4 = 36` Official Set 1 cards.
- **Long-Term Collection Target:** `64` Imported Playable Cards + `36` Official Set 1 Cards = **`100` Playable Cards**.
- **Scope Boundary:** This structural acceptance does **not** authorize implementation, code edits, or database changes.

---

## 6. FINAL RECOMMENDATION FOR DIRECTOR DESIGN APPROVAL

The **revised 36-card Official Set 1 package** ([STAGE9_OFFICIAL_SET_1_CORRECTED_PROPOSAL.md](./STAGE9_OFFICIAL_SET_1_CORRECTED_PROPOSAL.md), [STAGE9_OFFICIAL_SET_1_36_CARD_COMPATIBILITY_MATRIX.md](./STAGE9_OFFICIAL_SET_1_36_CARD_COMPATIBILITY_MATRIX.md), and [STAGE9_OFFICIAL_SET_1_UNRESOLVED_DESIGN_DECISIONS.md](./STAGE9_OFFICIAL_SET_1_UNRESOLVED_DESIGN_DECISIONS.md)) **IS READY to present to the Director for design approval**, provided:
1. It is presented alongside [STAGE9_OFFICIAL_SET_1_UNRESOLVED_DESIGN_DECISIONS.md](./STAGE9_OFFICIAL_SET_1_UNRESOLVED_DESIGN_DECISIONS.md) so the Director explicitly rules on **`D1–D11`** (Option A new mechanic vs Option B zero-engine-edit canonical alternative), **`S1–S3`** (creation/bridge schema fixes), and **`bw-s1-026`** Cost (`1` vs `2`).
2. `bw-s1-022` uses `abilityId: null` + `keywords: ['Front Desk Guard']`.
3. All `12` Stage 7 `HOLD` decisions (`Q1–Q8`, `E-23`, `E-25`, `E-27`, `E-28`) remain frozen unless explicitly unlocked by the Director.
